import logging
import re
import uuid

import sqlalchemy as sa

from app import create_app
from app.extensions import db, limiter
from app.models import AdminProfile, Batch, Staff, Standard, Student, User


def _login(client, login_id: str, password: str):
    return client.post(
        "/api/auth/login",
        json={"login_id": login_id, "password": password},
    )


def _csrf_headers(client) -> dict[str, str]:
    cookie = client.get_cookie("csrf_access_token", domain="localhost")
    return {"X-CSRF-TOKEN": cookie.value} if cookie else {}


def _materialize_path(rule_str: str, ids: dict[str, str]) -> str:
    return (
        rule_str.replace("<uuid:standard_id>", ids["standard_id"])
        .replace("<uuid:batch_id>", ids["batch_id"])
        .replace("<uuid:student_id>", ids["student_id"])
        .replace("<uuid:staff_id>", ids["staff_id"])
        .replace("<uuid:session_id>", ids["session_id"])
        .replace("<uuid:notification_id>", ids["notification_id"])
    )


def test_every_protected_endpoint_across_all_roles(app, client, seed_users):
    with app.app_context():
        std = db.session.execute(sa.select(Standard).where(Standard.name == "10th")).scalar_one()
        batch = db.session.execute(sa.select(Batch).where(Batch.standard_id == std.id)).scalar_one()
        student = db.session.execute(
            sa.select(Student).where(Student.student_code == "STU-0001")
        ).scalar_one()
        staff = db.session.execute(
            sa.select(Staff).where(Staff.staff_code == "STF-0001")
        ).scalar_one()

        ids = {
            "standard_id": str(std.id),
            "batch_id": str(batch.id),
            "student_id": str(student.id),
            "staff_id": str(staff.id),
            "session_id": str(uuid.uuid4()),
            "notification_id": str(uuid.uuid4()),
        }

    # Collect every protected /api/* (rule, method) pair from url_map
    public_routes = {
        ("/api/health", "GET"),
        ("/api/auth/login", "POST"),
        ("/api/auth/logout", "POST"),
    }
    protected_endpoints: list[tuple[str, str]] = []
    for rule in app.url_map.iter_rules():
        if not rule.rule.startswith("/api/"):
            continue
        for method in sorted(rule.methods - {"HEAD", "OPTIONS"}):
            if (rule.rule, method) in public_routes:
                continue
            protected_endpoints.append((rule.rule, method))

    assert len(protected_endpoints) >= 40

    def _call(rule_str: str, method: str, with_csrf: bool):
        path = _materialize_path(rule_str, ids)
        headers = _csrf_headers(client) if (with_csrf and method != "GET") else {}
        kwargs = {"headers": headers}
        if method in {"POST", "PUT", "PATCH"}:
            kwargs["json"] = {}
        return getattr(client, method.lower())(path, **kwargs)

    # 1. Signed-out -> every protected endpoint returns 401
    for rule_str, method in protected_endpoints:
        resp = _call(rule_str, method, with_csrf=False)
        assert resp.status_code == 401, f"Signed-out {method} {rule_str} returned {resp.status_code}"

    # 2. Student -> 403 on all /api/admin/* and /api/staff/*; not 401/403 on student & shared auth/notifications
    assert _login(client, "stu-0001", "StudentPass123").status_code == 200
    for rule_str, method in protected_endpoints:
        resp = _call(rule_str, method, with_csrf=True)
        if rule_str.startswith("/api/admin/") or rule_str.startswith("/api/staff/"):
            assert resp.status_code == 403, f"Student {method} {rule_str} returned {resp.status_code}"
        else:
            assert resp.status_code not in {401, 403}, (
                f"Student {method} {rule_str} unexpectedly returned {resp.status_code}"
            )

    # 3. Staff -> 403 on all /api/admin/* and /api/student/*; not 401/403 on staff & shared auth/notifications
    assert _login(client, "stf-0001", "StaffPass123").status_code == 200
    for rule_str, method in protected_endpoints:
        resp = _call(rule_str, method, with_csrf=True)
        if rule_str.startswith("/api/admin/") or rule_str.startswith("/api/student/"):
            assert resp.status_code == 403, f"Staff {method} {rule_str} returned {resp.status_code}"
        else:
            assert resp.status_code not in {401, 403}, (
                f"Staff {method} {rule_str} unexpectedly returned {resp.status_code}"
            )

    # 4. Admin -> 403 on /api/student/* and /api/staff/dashboard; allowed on admin, staff attendance & notifications
    assert _login(client, "admin01", "AdminPass123").status_code == 200
    for rule_str, method in protected_endpoints:
        resp = _call(rule_str, method, with_csrf=True)
        if rule_str.startswith("/api/student/") or rule_str == "/api/staff/dashboard":
            assert resp.status_code == 403, f"Admin {method} {rule_str} returned {resp.status_code}"
        else:
            assert resp.status_code not in {401, 403}, (
                f"Admin {method} {rule_str} unexpectedly returned {resp.status_code}"
            )


def test_csrf_enforced_on_all_protected_mutating_endpoints(app, client, seed_users):
    with app.app_context():
        std = db.session.execute(sa.select(Standard).where(Standard.name == "10th")).scalar_one()
        batch = db.session.execute(sa.select(Batch).where(Batch.standard_id == std.id)).scalar_one()
        student = db.session.execute(
            sa.select(Student).where(Student.student_code == "STU-0001")
        ).scalar_one()
        staff = db.session.execute(
            sa.select(Staff).where(Staff.staff_code == "STF-0001")
        ).scalar_one()
        ids = {
            "standard_id": str(std.id),
            "batch_id": str(batch.id),
            "student_id": str(student.id),
            "staff_id": str(staff.id),
            "session_id": str(uuid.uuid4()),
            "notification_id": str(uuid.uuid4()),
        }

    assert _login(client, "admin01", "AdminPass123").status_code == 200

    for rule in app.url_map.iter_rules():
        if not rule.rule.startswith("/api/"):
            continue
        if rule.rule in {"/api/auth/login", "/api/auth/logout"}:
            continue
        for method in sorted(rule.methods - {"HEAD", "OPTIONS", "GET"}):
            path = _materialize_path(rule.rule, ids)
            no_csrf = getattr(client, method.lower())(path, json={})
            assert no_csrf.status_code == 401
            assert no_csrf.get_json()["error"]["code"] == "CSRF_ERROR"

            bad_csrf = getattr(client, method.lower())(
                path,
                json={},
                headers={"X-CSRF-TOKEN": "tampered-csrf-value"},
            )
            assert bad_csrf.status_code == 401
            assert bad_csrf.get_json()["error"]["code"] == "CSRF_ERROR"


def test_login_rate_limit_enforced_with_json_error(tmp_path):
    db_file = tmp_path / "rate_limit.db"
    rl_app = create_app(
        "testing",
        test_config={
            "SQLALCHEMY_DATABASE_URI": f"sqlite:///{db_file}",
            "LOGIN_RATE_LIMIT": "3 per minute",
        },
    )
    with rl_app.app_context():
        limiter.reset()
        db.create_all()
        admin = User(login_id="rl_admin", role="admin", is_active=True, must_change_password=False)
        admin.set_password("AdminPass123")
        db.session.add(admin)
        db.session.flush()
        db.session.add(AdminProfile(user_id=admin.id, full_name="Rate Limit Admin"))
        db.session.commit()

    rl_client = rl_app.test_client()
    for _ in range(3):
        res = rl_client.post("/api/auth/login", json={"login_id": "rl_admin", "password": "wrong"})
        assert res.status_code == 401

    limited = rl_client.post("/api/auth/login", json={"login_id": "rl_admin", "password": "wrong"})
    assert limited.status_code == 429
    assert limited.get_json()["error"]["code"] == "RATE_LIMITED"

    with rl_app.app_context():
        db.session.remove()
        db.drop_all()
        db.engine.dispose()


def test_no_passwords_or_hashes_in_responses_or_logs(app, client, seed_users, caplog):
    caplog.set_level(logging.DEBUG)
    assert _login(client, "admin01", "AdminPass123").status_code == 200
    headers = _csrf_headers(client)

    with app.app_context():
        std = db.session.execute(sa.select(Standard).where(Standard.name == "10th")).scalar_one()
        batch = db.session.execute(sa.select(Batch).where(Batch.standard_id == std.id)).scalar_one()
        std_id, batch_id = str(std.id), str(batch.id)

    secret_custom_pw = "UniqueSecret99!"
    create_stu = client.post(
        "/api/admin/students",
        headers=headers,
        json={
            "full_name": "Neha Kulkarni",
            "contact_number": "9812345678",
            "student_code": "STU-0777",
            "login_id": "stu-0777",
            "standard_id": std_id,
            "batch_id": batch_id,
            "generate_password": False,
            "password": secret_custom_pw,
            "confirm_password": secret_custom_pw,
            "is_active": True,
        },
    )
    assert create_stu.status_code == 201
    new_stu_id = create_stu.get_json()["student"]["id"]

    # Non-create/reset read responses must never include password hashes or plain passwords
    inspect_paths = [
        "/api/auth/me",
        "/api/auth/profile",
        "/api/admin/dashboard/stats",
        "/api/admin/students",
        f"/api/admin/students/{new_stu_id}",
        f"/api/admin/students/{new_stu_id}/history",
        "/api/admin/staff",
        "/api/notifications",
    ]
    for path in inspect_paths:
        res = client.get(path)
        assert res.status_code == 200
        body = res.get_data(as_text=True)
        assert "password_hash" not in body
        assert "scrypt:" not in body
        assert "pbkdf2:" not in body
        assert "AdminPass123" not in body
        assert secret_custom_pw not in body

    # Application logs must never contain raw passwords, hashes, or temporary passwords
    log_text = "\n".join(rec.getMessage() for rec in caplog.records)
    assert "AdminPass123" not in log_text
    assert secret_custom_pw not in log_text
    assert "scrypt:" not in log_text
    assert "pbkdf2:" not in log_text
    assert "password_hash" not in log_text


def test_internal_errors_masked_and_cors_restricted(tmp_path):
    db_file = tmp_path / "cors_err.db"
    sec_app = create_app(
        "testing",
        test_config={
            "SQLALCHEMY_DATABASE_URI": f"sqlite:///{db_file}",
            "PROPAGATE_EXCEPTIONS": False,
            "FRONTEND_ORIGIN": "http://localhost:5173",
        },
    )

    @sec_app.get("/api/test-crash")
    def _crash():
        raise RuntimeError("SENSITIVE_DB_PASSWORD=supersecret")

    with sec_app.app_context():
        db.create_all()

    sec_client = sec_app.test_client()

    # Unhandled exception -> generic 500 JSON with zero internal leak
    crash_res = sec_client.get("/api/test-crash")
    assert crash_res.status_code == 500
    assert crash_res.get_json() == {
        "error": {
            "code": "INTERNAL_ERROR",
            "message": "An unexpected error occurred.",
        }
    }
    assert "SENSITIVE_DB_PASSWORD" not in crash_res.get_data(as_text=True)

    # Malformed JSON -> structured JSON 400 INVALID_JSON (never HTML)
    bad_json = sec_client.post(
        "/api/auth/login",
        data="{not valid json",
        content_type="application/json",
    )
    assert bad_json.status_code == 400
    assert bad_json.is_json
    assert bad_json.get_json()["error"]["code"] == "INVALID_JSON"

    # CORS allowed only for configured FRONTEND_ORIGIN
    allowed_cors = sec_client.open(
        "/api/health",
        method="OPTIONS",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert allowed_cors.headers.get("Access-Control-Allow-Origin") == "http://localhost:5173"
    assert allowed_cors.headers.get("Access-Control-Allow-Credentials") == "true"

    for disallowed_origin in ("https://evil.example.com", "http://127.0.0.1:5173"):
        blocked_cors = sec_client.open(
            "/api/health",
            method="OPTIONS",
            headers={
                "Origin": disallowed_origin,
                "Access-Control-Request-Method": "GET",
            },
        )
        assert blocked_cors.headers.get("Access-Control-Allow-Origin") is None

    with sec_app.app_context():
        db.session.remove()
        db.drop_all()
        db.engine.dispose()
