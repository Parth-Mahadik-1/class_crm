from pathlib import Path
from alembic.config import Config
from alembic.script import ScriptDirectory
from flask_migrate import upgrade as alembic_upgrade
import sqlalchemy as sa

from app import create_app
from app.extensions import db
from app.models import AdminProfile, User


def _login(client, login_id: str, password: str):
    return client.post(
        "/api/auth/login",
        json={"login_id": login_id, "password": password},
    )


def _csrf_headers(client) -> dict[str, str]:
    cookie = client.get_cookie("csrf_access_token", domain="localhost")
    return {"X-CSRF-TOKEN": cookie.value} if cookie else {}


def test_create_admin_requires_first_login_password_change_and_rejects_cli_password_arg(app):
    runner = app.test_cli_runner()

    # Passwords must never be accepted as CLI arguments
    bad_cli = runner.invoke(args=["create-admin", "--password", "StrongPass123"])
    assert bad_cli.exit_code != 0

    res = runner.invoke(
        args=["create-admin"],
        input="FreshAdmin\nInstitute Lead\nlead@class.local\nFirstPass123\nFirstPass123\n",
    )
    assert res.exit_code == 0, res.output
    assert "FirstPass123" not in res.output

    client = app.test_client()
    login_res = _login(client, "freshadmin", "FirstPass123")
    assert login_res.status_code == 200
    assert login_res.get_json()["user"]["must_change_password"] is True

    # Admin routes blocked until password is changed
    blocked = client.get("/api/admin/standards")
    assert blocked.status_code == 403
    assert blocked.get_json()["error"]["code"] == "PASSWORD_CHANGE_REQUIRED"

    # Change password succeeds and unlocks admin routes
    cp_res = client.post(
        "/api/auth/change-password",
        headers=_csrf_headers(client),
        json={
            "current_password": "FirstPass123",
            "new_password": "PersonalPass456",
            "confirm_password": "PersonalPass456",
        },
    )
    assert cp_res.status_code == 200
    assert cp_res.get_json()["user"]["must_change_password"] is False
    assert client.get("/api/admin/standards").status_code == 200


def test_admin_profile_change_login_id_and_password_rotate_old_sessions(app, seed_users):
    admin_old_session = app.test_client()
    admin_main_session = app.test_client()

    assert _login(admin_old_session, "admin01", "AdminPass123").status_code == 200
    assert _login(admin_main_session, "admin01", "AdminPass123").status_code == 200
    assert admin_old_session.get("/api/auth/me").status_code == 200

    # Student and Staff get 403 on admin login-id endpoint
    stu_client = app.test_client()
    assert _login(stu_client, "stu-0001", "StudentPass123").status_code == 200
    assert (
        stu_client.post(
            "/api/admin/profile/login-id",
            headers=_csrf_headers(stu_client),
            json={"login_id": "hijack", "current_password": "StudentPass123"},
        ).status_code
        == 403
    )

    # Wrong current password rejected without mutating login_id or token_version
    wrong_pw = admin_main_session.post(
        "/api/admin/profile/login-id",
        headers=_csrf_headers(admin_main_session),
        json={"login_id": "newadmin01", "current_password": "WrongPassword99"},
    )
    assert wrong_pw.status_code == 400
    assert wrong_pw.get_json()["error"]["code"] == "INVALID_CURRENT_PASSWORD"
    assert admin_old_session.get("/api/auth/me").status_code == 200

    # Duplicate login ID rejected (collision with student stu-0001)
    dup_res = admin_main_session.post(
        "/api/admin/profile/login-id",
        headers=_csrf_headers(admin_main_session),
        json={"login_id": "STU-0001", "current_password": "AdminPass123"},
    )
    assert dup_res.status_code == 409

    # Valid Admin Login ID change updates login_id, keeps current session alive, kills old sessions
    ok_res = admin_main_session.post(
        "/api/admin/profile/login-id",
        headers=_csrf_headers(admin_main_session),
        json={"login_id": "ClassHeadAdmin", "current_password": "AdminPass123"},
    )
    assert ok_res.status_code == 200
    assert ok_res.get_json()["user"]["login_id"] == "classheadadmin"
    assert admin_main_session.get("/api/auth/me").status_code == 200
    assert admin_old_session.get("/api/auth/me").status_code == 401

    # Old Login ID cannot authenticate; new Login ID works
    assert _login(app.test_client(), "admin01", "AdminPass123").status_code == 401
    second_session = app.test_client()
    assert _login(second_session, "classheadadmin", "AdminPass123").status_code == 200

    # Admin wrong current password on change-password fails; valid change rotates sessions again
    bad_cp = admin_main_session.post(
        "/api/auth/change-password",
        headers=_csrf_headers(admin_main_session),
        json={
            "current_password": "WrongPassword",
            "new_password": "NewAdminPass999",
            "confirm_password": "NewAdminPass999",
        },
    )
    assert bad_cp.status_code == 400

    good_cp = admin_main_session.post(
        "/api/auth/change-password",
        headers=_csrf_headers(admin_main_session),
        json={
            "current_password": "AdminPass123",
            "new_password": "NewAdminPass999",
            "confirm_password": "NewAdminPass999",
        },
    )
    assert good_cp.status_code == 200
    assert admin_main_session.get("/api/auth/me").status_code == 200
    assert second_session.get("/api/auth/me").status_code == 401


def test_reset_admin_cli_prompt_only_temporary_password_and_session_revocation(app, seed_users):
    runner = app.test_cli_runner()

    # Rejects password CLI arguments
    bad_cli = runner.invoke(args=["reset-admin", "--password", "NewTempPass123"])
    assert bad_cli.exit_code != 0

    existing_session = app.test_client()
    assert _login(existing_session, "admin01", "AdminPass123").status_code == 200

    # Change login ID and set new temporary password interactively
    res = runner.invoke(
        args=["reset-admin"],
        input="admin01\ny\nRecoveredAdmin\ny\nTempReset789\nTempReset789\n",
    )
    assert res.exit_code == 0, res.output
    assert "TempReset789" not in res.output

    # Old session and old credentials are rejected
    assert existing_session.get("/api/auth/me").status_code == 401
    assert _login(app.test_client(), "admin01", "AdminPass123").status_code == 401

    # New temporary password logs in with must_change_password=True
    recovered_client = app.test_client()
    rec_login = _login(recovered_client, "recoveredadmin", "TempReset789")
    assert rec_login.status_code == 200
    assert rec_login.get_json()["user"]["must_change_password"] is True
    assert recovered_client.get("/api/admin/standards").status_code == 403


def test_migrations_upgrade_on_empty_db_and_rls_migration_targets_all_tables(tmp_path):
    empty_db = tmp_path / "fresh_migrated.db"
    migrated_app = create_app(
        "testing",
        test_config={"SQLALCHEMY_DATABASE_URI": f"sqlite:///{empty_db}"},
    )
    migrations_dir = Path(__file__).resolve().parents[1] / "migrations"

    with migrated_app.app_context():
        alembic_upgrade(directory=str(migrations_dir))
        inspector = sa.inspect(db.engine)
        tables = set(inspector.get_table_names())
        expected_tables = {
            "users",
            "admin_profiles",
            "standards",
            "batches",
            "students",
            "staff",
            "change_history",
            "class_sessions",
            "attendance_records",
            "notifications",
            "alembic_version",
        }
        assert expected_tables.issubset(tables)

    # Verify PostgreSQL RLS migration SQL covers every table
    rls_module_path = (
        migrations_dir / "versions" / "9f4c2a1b7d30_enable_rls_on_all_tables_postgresql.py"
    )
    rls_source = rls_module_path.read_text(encoding="utf-8")
    for tbl in expected_tables:
        assert f'"{tbl}"' in rls_source
    assert "ENABLE ROW LEVEL SECURITY" in rls_source

    # Confirm alembic script head is single head
    cfg = Config(str(migrations_dir / "alembic.ini"))
    cfg.set_main_option("script_location", str(migrations_dir))
    script = ScriptDirectory.from_config(cfg)
    assert len(script.get_heads()) == 1

    with migrated_app.app_context():
        db.session.remove()
        db.engine.dispose()
