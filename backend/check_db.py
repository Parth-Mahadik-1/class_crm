"""Safe database connectivity & Supabase Data API refusal check.

Run from repo root or backend/:
    python backend\\check_db.py

Never prints raw DATABASE_URL passwords, SUPABASE_KEY, or Flask secrets.
"""

from __future__ import annotations

from dataclasses import dataclass, field
import json
import os
from pathlib import Path
import time
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlparse
from urllib.request import Request, urlopen

from dotenv import load_dotenv
import sqlalchemy as sa
from sqlalchemy.exc import ArgumentError, SQLAlchemyError


REQUIRED_TABLES = (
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
)


@dataclass
class DbCheckResult:
    ok: bool
    dialect: str | None
    masked_target: str
    latency_ms: float | None = None
    checks: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    error_title: str | None = None
    error_hint: str | None = None


def mask_database_url(raw_url: str) -> str:
    """Return a redacted representation of DATABASE_URL without any password."""
    url = raw_url.strip()
    if "://" not in url:
        return "<invalid format: missing '://'>"

    parsed = urlparse(url)
    if parsed.scheme.startswith("sqlite"):
        return f"{parsed.scheme}://{parsed.path or ':memory:'}"

    host = parsed.hostname or "<missing-host>"
    port = f":{parsed.port}" if parsed.port else ""
    db_path = parsed.path or ""
    user_part = f"{parsed.username}:***@" if parsed.username else ""
    query_part = f"?{parsed.query}" if parsed.query else ""
    return f"{parsed.scheme}://{user_part}{host}{port}{db_path}{query_part}"


def _normalize_url(raw_url: str) -> str:
    url = raw_url.strip()
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        lower_url = url.lower()
        if (".supabase.co" in lower_url or ".supabase.com" in lower_url) and "sslmode=" not in lower_url:
            sep = "&" if "?" in url else "?"
            url = f"{url}{sep}sslmode=require"
    return url


def _classify_connection_error(exc: Exception, parsed) -> tuple[str, str]:
    msg = str(exc).lower()
    host = (parsed.hostname or "").lower()

    if "password authentication failed" in msg:
        return (
            "Authentication failed (wrong database username or password).",
            "Verify the DB password in backend/.env. If the password contains @, #, :, /, ?, or %, "
            "percent-encode it and wrap DATABASE_URL in double quotes.",
        )

    if "tenant or user not found" in msg:
        return (
            "Supabase pooler rejected the project tenant/username.",
            "Copy the exact Session Pooler URI from Supabase Connect -> URI. The username must be "
            "'postgres.<project-ref>' and match your project's AWS pooler region.",
        )

    if (
        "could not translate host name" in msg
        or "name or service not known" in msg
        or "getaddrinfo failed" in msg
        or "network is unreachable" in msg
    ):
        hint = "Check internet connectivity and the hostname in DATABASE_URL."
        if host.startswith("db.") and host.endswith(".supabase.co"):
            hint = (
                "Direct Supabase hosts (db.<ref>.supabase.co) often require IPv6. "
                "Switch to Supabase's Session Pooler URI (pooler.supabase.com, port 5432) from Connect -> URI."
            )
        return ("DNS lookup or network route to the database host failed.", hint)

    if "timed out" in msg or "timeout expired" in msg:
        hint = "Database server did not respond in time (firewall, paused project, or blocked port)."
        if host.startswith("db.") and host.endswith(".supabase.co"):
            hint += " Try the Supabase Session Pooler URI on port 5432."
        return ("Connection timed out.", hint)

    if "ssl" in msg or "pg_hba.conf" in msg or "encryption" in msg:
        return (
            "SSL/TLS connection is required by the PostgreSQL server.",
            "Ensure '?sslmode=require' is included at the end of DATABASE_URL.",
        )

    if "does not exist" in msg and "database" in msg:
        return (
            "Target database does not exist.",
            "Check the database name path (for Supabase it should be '/postgres').",
        )

    return (
        f"Database connection failed ({type(exc).__name__}).",
        "Verify host, port, username, encoded password, and sslmode=require in backend/.env.",
    )


def check_supabase_public_data_api_refusal(
    supabase_url: str,
    supabase_key: str,
    *,
    timeout_sec: int = 8,
) -> tuple[bool, str]:
    """Verify Supabase's public PostgREST Data API cannot read application rows (RLS blocks access)."""
    clean_url = supabase_url.strip().rstrip("/")
    clean_key = supabase_key.strip()
    if not clean_url or not clean_key or "YOUR_PROJECT_REF" in clean_url or "YOUR_" in clean_key:
        return True, "Skipped public Data API HTTP check (SUPABASE_URL/SUPABASE_KEY not configured)."

    endpoint = f"{clean_url}/rest/v1/users?select=id&limit=1"
    req = Request(
        endpoint,
        method="GET",
        headers={
            "apikey": clean_key,
            "Authorization": f"Bearer {clean_key}",
            "Accept": "application/json",
        },
    )
    try:
        with urlopen(req, timeout=timeout_sec) as resp:
            body = resp.read().decode("utf-8", errors="replace")
            rows = json.loads(body) if body.strip() else []
            if isinstance(rows, list) and len(rows) == 0:
                return True, "Public Data API returned 0 rows from 'users' (RLS blocking public access)."
            return False, (
                "Public Data API exposed data rows! Confirm you are using the publishable/anon key "
                "and run `flask db upgrade` so RLS is enabled with no public policies."
            )
    except HTTPError as err:
        if err.code in {401, 403, 404}:
            return True, f"Public Data API refused access (HTTP {err.code})."
        return False, f"Unexpected HTTP {err.code} from Supabase Data API."
    except URLError as err:
        return False, f"Could not reach SUPABASE_URL ({err.reason})."


def check_database_connection(
    raw_url: str | None = None,
    *,
    connect_timeout_sec: int = 8,
    check_supabase_api: bool = False,
) -> DbCheckResult:
    """Validate DATABASE_URL syntax and run a live SELECT 1 + schema/RLS check."""
    if raw_url is None:
        env_path = Path(__file__).resolve().parent / ".env"
        load_dotenv(env_path)
        raw_url = os.environ.get("DATABASE_URL")

    if not raw_url or not raw_url.strip():
        return DbCheckResult(
            ok=False,
            dialect=None,
            masked_target="<not set>",
            error_title="DATABASE_URL is not set.",
            error_hint="Set DATABASE_URL in backend/.env (see backend/.env.example).",
        )

    normalized = _normalize_url(raw_url)
    masked = mask_database_url(normalized)

    if "://" not in normalized:
        return DbCheckResult(
            ok=False,
            dialect=None,
            masked_target=masked,
            error_title="DATABASE_URL is not a valid SQLAlchemy URL.",
            error_hint=(
                "Expected 'postgresql://postgres:<password>@db.<ref>.supabase.co:5432/postgres?sslmode=require' "
                "(or Session Pooler URI) or 'sqlite:///class_crm.db'. Wrap the value in quotes if password contains '#'."
            ),
        )

    try:
        sa_url = sa.engine.make_url(normalized)
    except ArgumentError:
        return DbCheckResult(
            ok=False,
            dialect=None,
            masked_target=masked,
            error_title="Could not parse DATABASE_URL.",
            error_hint=(
                "Check for unencoded special characters in the password (@, #, :, /, ?, %) "
                "and verify the full URI format."
            ),
        )

    parsed = urlparse(normalized)
    dialect = sa_url.get_dialect().name
    warnings: list[str] = []
    checks: list[str] = []

    if dialect == "postgresql":
        query_params = parse_qs(parsed.query)
        sslmode = (query_params.get("sslmode") or [""])[0].lower()
        if sslmode not in {"require", "verify-ca", "verify-full"}:
            warnings.append(
                "sslmode=require is missing from DATABASE_URL; Supabase requires SSL in production."
            )
        host_lower = (parsed.hostname or "").lower()
        if host_lower.startswith("db.") and host_lower.endswith(".supabase.co"):
            warnings.append(
                "Using direct Supabase host (may require IPv6). Switch to Session Pooler (*.pooler.supabase.com:5432) if DNS/connection fails."
            )

    connect_args = {}
    if dialect == "postgresql":
        connect_args["connect_timeout"] = connect_timeout_sec

    engine = sa.create_engine(
        normalized,
        pool_pre_ping=True,
        connect_args=connect_args,
    )

    try:
        t0 = time.perf_counter()
        with engine.connect() as conn:
            val = conn.execute(sa.text("SELECT 1")).scalar_one()
            assert val == 1
            latency_ms = (time.perf_counter() - t0) * 1000.0
            checks.append(f"SELECT 1 succeeded in {latency_ms:.1f} ms")

            inspector = sa.inspect(conn)
            existing_tables = set(inspector.get_table_names())
            missing_tables = [t for t in REQUIRED_TABLES if t not in existing_tables]
            if missing_tables:
                warnings.append(
                    "Database connected, but schema tables are missing "
                    f"({len(missing_tables)} missing, e.g. {missing_tables[0]}). Run `flask db upgrade`."
                )
            else:
                checks.append("All 11 schema/migration tables are present.")

            if dialect == "postgresql" and not missing_tables:
                rows = conn.execute(
                    sa.text(
                        "SELECT relname, relrowsecurity "
                        "FROM pg_class c "
                        "JOIN pg_namespace n ON n.oid = c.relnamespace "
                        "WHERE n.nspname = 'public' AND relkind = 'r' "
                        "AND relname = ANY(:tables)"
                    ),
                    {"tables": list(REQUIRED_TABLES)},
                ).fetchall()
                rls_off = [name for name, rls_on in rows if not rls_on]
                if rls_off:
                    warnings.append(
                        f"RLS is disabled on tables: {', '.join(sorted(rls_off))}. Run `flask db upgrade`."
                    )
                else:
                    checks.append("PostgreSQL Row Level Security (RLS) is enabled on all tables.")

                policy_count = conn.execute(
                    sa.text("SELECT count(*) FROM pg_policies WHERE schemaname = 'public'")
                ).scalar_one()
                if int(policy_count) == 0:
                    checks.append("Zero permissive public RLS policies found (public Data API blocked).")
                else:
                    warnings.append(
                        f"Found {policy_count} RLS policy/policies in public schema; review to ensure anon/authenticated stay blocked."
                    )

        if check_supabase_api and dialect == "postgresql":
            sb_url = os.environ.get("SUPABASE_URL", "")
            sb_key = os.environ.get("SUPABASE_KEY", "")
            if sb_url and sb_key:
                api_ok, api_msg = check_supabase_public_data_api_refusal(sb_url, sb_key)
                if api_ok:
                    checks.append(api_msg)
                else:
                    return DbCheckResult(
                        ok=False,
                        dialect=dialect,
                        masked_target=masked,
                        latency_ms=round(latency_ms, 2),
                        checks=checks,
                        warnings=warnings,
                        error_title="Public Data API exposure check failed.",
                        error_hint=api_msg,
                    )

        return DbCheckResult(
            ok=True,
            dialect=dialect,
            masked_target=masked,
            latency_ms=round(latency_ms, 2),
            checks=checks,
            warnings=warnings,
        )
    except (SQLAlchemyError, OSError) as exc:
        title, hint = _classify_connection_error(exc, parsed)
        return DbCheckResult(
            ok=False,
            dialect=dialect,
            masked_target=masked,
            warnings=warnings,
            error_title=title,
            error_hint=hint,
        )
    finally:
        engine.dispose()


def main() -> int:
    result = check_database_connection(check_supabase_api=True)
    print(f"Target : {result.masked_target}")
    print(f"Dialect: {result.dialect or 'unknown'}")

    if result.ok:
        print("Status : CONNECTED")
        for item in result.checks:
            print(f"  [PASS] {item}")
        for warn in result.warnings:
            print(f"  [WARN] {warn}")
        return 0

    print("Status : FAILED")
    print(f"  [ERR]  {result.error_title}")
    if result.error_hint:
        print(f"  [HINT] {result.error_hint}")
    for warn in result.warnings:
        print(f"  [WARN] {warn}")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
