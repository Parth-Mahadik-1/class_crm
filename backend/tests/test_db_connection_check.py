import os
from pathlib import Path
from flask_migrate import upgrade as alembic_upgrade
import pytest

from app import create_app
from app.config import _normalize_database_url
from app.extensions import db
from check_db import check_database_connection, mask_database_url


def test_normalize_database_url_adds_sslmode_for_supabase_and_keeps_portable():
    direct = _normalize_database_url(
        "postgresql://postgres:Secret123@db.abcdefghijklmnop.supabase.co:5432/postgres"
    )
    assert direct == (
        "postgresql://postgres:Secret123@db.abcdefghijklmnop.supabase.co:5432/postgres?sslmode=require"
    )

    legacy_scheme = _normalize_database_url(
        "postgres://postgres.abc:Secret123@aws-0-ap-south-1.pooler.supabase.com:5432/postgres"
    )
    assert legacy_scheme is not None
    assert legacy_scheme.startswith("postgresql://")
    assert legacy_scheme.endswith("?sslmode=require")

    # Keeps explicit sslmode untouched and never alters local SQLite/Postgres URLs
    explicit = _normalize_database_url(
        "postgresql://postgres:pw@db.abc.supabase.co:5432/postgres?sslmode=verify-full"
    )
    assert explicit.endswith("?sslmode=verify-full")
    assert _normalize_database_url("sqlite:///class_crm.db") == "sqlite:///class_crm.db"


def test_env_example_structure_and_no_supabase_sdk_dependency():
    backend_dir = Path(__file__).resolve().parents[1]
    env_example = (backend_dir / ".env.example").read_text(encoding="utf-8")
    for key in (
        "SUPABASE_URL=",
        "SUPABASE_KEY=",
        "DATABASE_URL=",
        "SECRET_KEY=",
        "JWT_SECRET_KEY=",
        "FRONTEND_ORIGIN=",
    ):
        assert key in env_example

    pkg_lines = [
        line.strip().lower()
        for line in (backend_dir / "requirements.txt").read_text(encoding="utf-8").splitlines()
        if line.strip() and not line.strip().startswith("#")
    ]
    assert all("supabase" not in pkg for pkg in pkg_lines)


def test_mask_database_url_redacts_password_and_invalid_strings():
    masked = mask_database_url(
        "postgresql://postgres.abcref:SuperSecretPass99@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=require"
    )
    assert "SuperSecretPass99" not in masked
    assert (
        "postgres.abcref:***@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=require"
        in masked
    )

    invalid = mask_database_url("myktntdebxtebogwbffz")
    assert "myktntdebxtebogwbffz" not in invalid
    assert "invalid format" in invalid


def test_check_db_connection_diagnoses_missing_and_invalid_urls():
    missing = check_database_connection("")
    assert missing.ok is False
    assert "not set" in (missing.error_title or "").lower()

    bad = check_database_connection("myktntdebxtebogwbffz")
    assert bad.ok is False
    assert "myktntdebxtebogwbffz" not in bad.masked_target
    assert "valid sqlalchemy url" in (bad.error_title or "").lower()


def test_check_db_connection_reports_ssl_and_pooler_warnings_and_timeout_cleanly():
    res = check_database_connection(
        "postgresql://postgres:badpass@192.0.2.1:5432/postgres",
        connect_timeout_sec=1,
    )
    assert res.ok is False
    assert "badpass" not in res.masked_target
    assert any("sslmode=require" in w for w in res.warnings)
    assert res.error_title is not None
    assert res.error_hint is not None


def test_check_db_connection_passes_on_migrated_sqlite_database(tmp_path):
    db_file = tmp_path / "conn_ok.db"
    uri = f"sqlite:///{db_file}"

    pre_res = check_database_connection(uri)
    assert pre_res.ok is True
    assert pre_res.dialect == "sqlite"
    assert any("flask db upgrade" in w for w in pre_res.warnings)

    test_app = create_app("testing", test_config={"SQLALCHEMY_DATABASE_URI": uri})
    migrations_dir = Path(__file__).resolve().parents[1] / "migrations"
    with test_app.app_context():
        alembic_upgrade(directory=str(migrations_dir))
        db.session.remove()
        db.engine.dispose()

    post_res = check_database_connection(uri)
    assert post_res.ok is True
    assert post_res.warnings == []
    assert any("All 11 schema/migration tables" in c for c in post_res.checks)


@pytest.mark.skipif(
    os.environ.get("RUN_LIVE_SUPABASE_TEST") != "1",
    reason="Set RUN_LIVE_SUPABASE_TEST=1 to run live Supabase connectivity and RLS refusal check.",
)
def test_live_supabase_postgresql_and_rls_refusal():
    res = check_database_connection(check_supabase_api=True)
    assert res.ok, f"{res.error_title} — {res.error_hint}"
    assert res.dialect == "postgresql"
    assert not any("RLS is disabled" in w for w in res.warnings), res.warnings
