from pathlib import Path
import re
import click
import sqlalchemy as sa
from flask import Flask
from flask.cli import with_appcontext

from app.extensions import db
from app.models import AdminProfile, Standard, User
from app.schemas.auth import validate_password_strength


def _validate_login_id_value(raw_login_id: str) -> str:
    normalized = " ".join(raw_login_id.strip().split()).lower()
    if len(normalized) < 3 or len(normalized) > 100 or " " in normalized:
        raise click.ClickException(
            "Login ID must be 3-100 characters without spaces."
        )
    return normalized


def register_cli_commands(app: Flask) -> None:
    """Register custom Flask CLI commands."""

    @app.cli.command("create-admin")
    @click.option("--login-id", prompt="Admin Login ID", help="Unique login ID (case-insensitive).")
    @click.option("--full-name", prompt="Full Name", help="Admin display name.")
    @click.option(
        "--email",
        prompt="Email (optional, press Enter to skip)",
        default="",
        show_default=False,
        help="Optional admin email address.",
    )
    @with_appcontext
    def create_admin_command(login_id: str, full_name: str, email: str) -> None:
        """Create an initial Admin user securely (must change password on first login)."""
        normalized_login = _validate_login_id_value(login_id)
        cleaned_name = " ".join(full_name.strip().split())
        cleaned_email = email.strip().lower() or None

        if len(cleaned_name) < 2 or len(cleaned_name) > 120:
            raise click.ClickException("Full name must be between 2 and 120 characters.")

        existing = db.session.execute(
            sa.select(User).where(sa.func.lower(User.login_id) == normalized_login)
        ).scalar_one_or_none()
        if existing is not None:
            raise click.ClickException(
                f"An account with login_id '{normalized_login}' already exists."
            )

        password = click.prompt(
            "Temporary Password",
            hide_input=True,
            confirmation_prompt=True,
        )
        password_error = validate_password_strength(password)
        if password_error:
            raise click.ClickException(password_error)

        user = User(
            login_id=normalized_login,
            role="admin",
            is_active=True,
            must_change_password=True,
            token_version=1,
        )
        user.set_password(password)
        db.session.add(user)
        db.session.flush()

        profile = AdminProfile(
            user_id=user.id,
            full_name=cleaned_name,
            email=cleaned_email,
        )
        db.session.add(profile)
        db.session.commit()

        click.echo(
            f"Admin account created successfully (login_id: {user.login_id}). "
            "Password must be changed on first sign-in."
        )

    @app.cli.command("reset-admin")
    @click.option(
        "--login-id",
        prompt="Existing Admin Login ID",
        help="Current Login ID of the Admin account to recover.",
    )
    @click.option(
        "--new-login-id",
        default=None,
        help="Optional new Login ID (3-100 chars, no spaces).",
    )
    @with_appcontext
    def reset_admin_command(login_id: str, new_login_id: str | None) -> None:
        """Reset an Admin password (temporary) and/or change Admin Login ID securely."""
        target_login = _validate_login_id_value(login_id)
        user = db.session.execute(
            sa.select(User).where(
                sa.func.lower(User.login_id) == target_login,
                User.role == "admin",
            )
        ).scalar_one_or_none()
        if user is None:
            raise click.ClickException(f"No Admin account found with login_id '{target_login}'.")

        changed_login = False
        changed_password = False

        if new_login_id is None and click.confirm(
            "Do you want to change the Admin Login ID?", default=False
        ):
            new_login_id = click.prompt("New Admin Login ID")

        if new_login_id is not None and new_login_id.strip():
            normalized_new = _validate_login_id_value(new_login_id)
            if normalized_new != user.login_id.lower():
                dup = db.session.execute(
                    sa.select(User.id).where(
                        sa.func.lower(User.login_id) == normalized_new,
                        User.id != user.id,
                    )
                ).scalar_one_or_none()
                if dup is not None:
                    raise click.ClickException(
                        f"Login ID '{normalized_new}' is already in use."
                    )
                user.login_id = normalized_new
                changed_login = True

        reset_pw = click.confirm(
            "Do you want to set a new temporary password?", default=True
        )
        if reset_pw:
            new_password = click.prompt(
                "New Temporary Password",
                hide_input=True,
                confirmation_prompt=True,
            )
            password_error = validate_password_strength(new_password)
            if password_error:
                raise click.ClickException(password_error)
            user.set_password(new_password)
            user.must_change_password = True
            changed_password = True

        if not changed_login and not changed_password:
            raise click.ClickException("No credential changes were requested.")

        user.token_version += 1
        db.session.commit()

        summary_parts = []
        if changed_login:
            summary_parts.append(f"login_id updated to '{user.login_id}'")
        if changed_password:
            summary_parts.append("temporary password set (change required at next login)")
        click.echo(
            "Admin credentials updated: "
            + ", ".join(summary_parts)
            + ". Existing sessions were invalidated."
        )

    @app.cli.command("export-sql")
    @click.option(
        "--output-dir",
        default=None,
        help="Target directory for exported per-table .sql files.",
    )
    @click.option(
        "--queries-dir",
        default=None,
        help="Target directory for exported per-standard attendance SELECT .sql queries.",
    )
    @with_appcontext
    def export_sql_command(
        output_dir: str | None,
        queries_dir: str | None,
    ) -> None:
        """Export one .sql schema file per table and one attendance SELECT query per standard."""
        base_db_dir = Path(__file__).resolve().parents[1] / "database"
        target_dir = Path(output_dir) if output_dir else base_db_dir / "schema"
        target_dir.mkdir(parents=True, exist_ok=True)

        # Remove stale schema files before re-exporting
        for old_file in target_dir.glob("*.sql"):
            old_file.unlink()

        header = (
            "-- Auto-generated from the live database by `flask export-sql`.\n"
            "-- Do NOT edit manually: Flask-Migrate migrations remain the source of truth.\n\n"
        )

        exported_count = 0
        if db.engine.dialect.name == "sqlite":
            with db.engine.connect() as conn:
                tables = conn.execute(
                    sa.text(
                        "SELECT name, sql FROM sqlite_master "
                        "WHERE type = 'table' AND name NOT LIKE 'sqlite_%' "
                        "AND name != 'alembic_version' "
                        "ORDER BY name"
                    )
                ).fetchall()

                for table_name, table_sql in tables:
                    if not table_sql:
                        continue
                    indexes = conn.execute(
                        sa.text(
                            "SELECT sql FROM sqlite_master "
                            "WHERE type = 'index' AND tbl_name = :tbl "
                            "AND sql IS NOT NULL ORDER BY name"
                        ),
                        {"tbl": table_name},
                    ).fetchall()

                    parts = [table_sql.rstrip(";") + ";"]
                    for (idx_sql,) in indexes:
                        parts.append(idx_sql.rstrip(";") + ";")

                    out_path = target_dir / f"{table_name}.sql"
                    out_path.write_text(header + "\n\n".join(parts) + "\n", encoding="utf-8")
                    exported_count += 1
        else:
            metadata = sa.MetaData()
            metadata.reflect(bind=db.engine)
            for table_name, table in sorted(metadata.tables.items()):
                if table_name == "alembic_version":
                    continue
                ddl = str(sa.schema.CreateTable(table).compile(db.engine)).strip() + ";"
                parts = [ddl]
                for index in sorted(table.indexes, key=lambda idx: idx.name or ""):
                    parts.append(
                        str(sa.schema.CreateIndex(index).compile(db.engine)).strip() + ";"
                    )
                out_path = target_dir / f"{table_name}.sql"
                out_path.write_text(header + "\n\n".join(parts) + "\n", encoding="utf-8")
                exported_count += 1

        click.echo(f"Exported {exported_count} schema files to {target_dir}")

        # Export one SELECT-only attendance query per standard into database/queries/attendance/
        if queries_dir is not None or output_dir is None:
            att_queries_dir = (
                Path(queries_dir)
                if queries_dir
                else base_db_dir / "queries" / "attendance"
            )
            att_queries_dir.mkdir(parents=True, exist_ok=True)
            for old_q in att_queries_dir.glob("*.sql"):
                old_q.unlink()

            standards = db.session.execute(
                sa.select(Standard.id, Standard.name).order_by(sa.func.lower(Standard.name).asc())
            ).all()
            used_slugs: set[str] = set()
            q_count = 0
            for std_row in standards:
                slug = re.sub(r"[^a-zA-Z0-9]+", "-", std_row.name.strip().lower()).strip("-") or "standard"
                if slug in used_slugs:
                    slug = f"{slug}-{str(std_row.id)[:8]}"
                used_slugs.add(slug)

                safe_name_comment = std_row.name.replace("\n", " ").replace("\r", " ")
                safe_name_sql = std_row.name.replace("'", "''")
                query_sql = (
                    f"-- Auto-generated read-only attendance query for standard: {safe_name_comment}\n"
                    f"-- Generated by `flask export-sql`. Uses attendance_records only.\n\n"
                    "SELECT\n"
                    "    cs.session_date,\n"
                    "    cs.label AS session_label,\n"
                    "    std.name AS standard_name,\n"
                    "    b.name AS batch_name,\n"
                    "    s.student_code,\n"
                    "    s.full_name AS student_name,\n"
                    "    ar.status,\n"
                    "    COALESCE(marker_stf.full_name, marker_adm.full_name, marker.login_id) AS marked_by,\n"
                    "    ar.marked_at\n"
                    "FROM attendance_records ar\n"
                    "JOIN class_sessions cs ON cs.id = ar.session_id\n"
                    "JOIN batches b ON b.id = cs.batch_id\n"
                    "JOIN standards std ON std.id = b.standard_id\n"
                    "JOIN students s ON s.id = ar.student_id\n"
                    "LEFT JOIN users marker ON marker.id = ar.marked_by\n"
                    "LEFT JOIN staff marker_stf ON marker_stf.user_id = marker.id\n"
                    "LEFT JOIN admin_profiles marker_adm ON marker_adm.user_id = marker.id\n"
                    f"WHERE std.name = '{safe_name_sql}'\n"
                    "ORDER BY cs.session_date DESC, b.name ASC, s.student_code ASC;\n"
                )
                (att_queries_dir / f"{slug}.sql").write_text(query_sql, encoding="utf-8")
                q_count += 1

            click.echo(
                f"Exported {q_count} attendance query files to {att_queries_dir}"
            )
