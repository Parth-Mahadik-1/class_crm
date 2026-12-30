from app import create_app
from app.extensions import db, limiter
from app.models import User


def _get_cookie_value(client, name: str) -> str | None:
    cookie = client.get_cookie(name, domain="localhost")
    return cookie.value if cookie else None


def _login(client, login_id: str, password: str):
    return client.post(
        "/api/auth/login",
        json={"login_id": login_id, "password": password},
    )


def test_login_success_sets_httponly_and_csrf_cookies(client, seed_users):
    resp = _login(client, "ADMIN01", "AdminPass123")
    assert resp.status_code == 200

    body = resp.get_json()
    assert body["user"]["login_id"] == "admin01"
    assert body["user"]["role"] == "admin"
    assert "password_hash" not in body["user"]
    assert "token_version" not in body["user"]
    assert "access_token" not in body

    access_cookie = client.get_cookie("access_token_cookie", domain="localhost")
    csrf_cookie = client.get_cookie("csrf_access_token", domain="localhost")
    assert access_cookie is not None
    assert access_cookie.http_only is True
    assert csrf_cookie is not None
    assert csrf_cookie.http_only is False


def test_login_wrong_password_and_unknown_user_share_generic_error(client, seed_users):
    r_wrong = _login(client, "admin01", "WrongPass999")
    r_unknown = _login(client, "nobody999", "WrongPass999")

    assert r_wrong.status_code == 401
    assert r_unknown.status_code == 401
    assert r_wrong.get_json()["error"]["message"] == r_unknown.get_json()["error"]["message"]
    assert r_wrong.get_json()["error"]["code"] == "INVALID_CREDENTIALS"


def test_inactive_account_cannot_log_in(client, seed_users):
    resp = _login(client, "stu-inactive", "InactivePass123")
    assert resp.status_code == 403
    assert resp.get_json()["error"]["code"] == "ACCOUNT_DEACTIVATED"


def test_unauthenticated_requests_return_401(client):
    for path in (
        "/api/auth/me",
        "/api/admin/dashboard",
        "/api/student/dashboard",
        "/api/staff/dashboard",
    ):
        resp = client.get(path)
        assert resp.status_code == 401, path

    resp_pw = client.post(
        "/api/auth/change-password",
        json={
            "current_password": "a",
            "new_password": "NewPassword1",
            "confirm_password": "NewPassword1",
        },
    )
    assert resp_pw.status_code == 401


def test_role_isolation_returns_403_and_allows_own_area(client, seed_users):
    # Student
    assert _login(client, "stu-0001", "StudentPass123").status_code == 200
    assert client.get("/api/student/dashboard").status_code == 200
    assert (
        client.get("/api/student/dashboard").get_json()["message"]
        == "Your account has been created successfully. Dashboard functionality will be available soon."
    )
    assert client.get("/api/admin/dashboard").status_code == 403
    assert client.get("/api/staff/dashboard").status_code == 403
    client.post("/api/auth/logout")

    # Staff
    assert _login(client, "stf-0001", "StaffPass123").status_code == 200
    assert client.get("/api/staff/dashboard").status_code == 200
    assert (
        client.get("/api/staff/dashboard").get_json()["message"]
        == "Your account has been created successfully. Dashboard functionality will be available soon."
    )
    assert client.get("/api/admin/dashboard").status_code == 403
    assert client.get("/api/student/dashboard").status_code == 403
    client.post("/api/auth/logout")

    # Admin
    assert _login(client, "admin01", "AdminPass123").status_code == 200
    assert client.get("/api/admin/dashboard").status_code == 200
    assert client.get("/api/student/dashboard").status_code == 403
    assert client.get("/api/staff/dashboard").status_code == 403


def test_deactivation_takes_effect_immediately_on_existing_session(app, client, seed_users):
    assert _login(client, "stu-0001", "StudentPass123").status_code == 200
    assert client.get("/api/student/dashboard").status_code == 200

    with app.app_context():
        user = db.session.get(User, seed_users["student_id"])
        user.is_active = False
        db.session.commit()

    resp = client.get("/api/student/dashboard")
    assert resp.status_code == 403
    assert resp.get_json()["error"]["code"] == "ACCOUNT_DEACTIVATED"


def test_old_token_version_is_rejected_immediately(app, client, seed_users):
    assert _login(client, "stf-0001", "StaffPass123").status_code == 200
    assert client.get("/api/staff/dashboard").status_code == 200

    with app.app_context():
        user = db.session.get(User, seed_users["staff_id"])
        user.token_version += 1
        db.session.commit()

    resp = client.get("/api/staff/dashboard")
    assert resp.status_code == 401
    assert resp.get_json()["error"]["code"] == "SESSION_REVOKED"


def test_csrf_required_on_change_password(client, seed_users):
    assert _login(client, "stu-0001", "StudentPass123").status_code == 200

    resp = client.post(
        "/api/auth/change-password",
        json={
            "current_password": "StudentPass123",
            "new_password": "NewStudentPass1",
            "confirm_password": "NewStudentPass1",
        },
    )
    assert resp.status_code == 401
    assert resp.get_json()["error"]["code"] == "CSRF_ERROR"


def test_forced_password_change_flow_and_token_rotation(app, client, seed_users):
    assert _login(client, "stu-pending", "TempPass123").status_code == 200

    # Allowed: /me
    me_resp = client.get("/api/auth/me")
    assert me_resp.status_code == 200
    assert me_resp.get_json()["user"]["must_change_password"] is True

    # Blocked: dashboard until password changed
    dash_blocked = client.get("/api/student/dashboard")
    assert dash_blocked.status_code == 403
    assert dash_blocked.get_json()["error"]["code"] == "PASSWORD_CHANGE_REQUIRED"

    old_access_cookie = _get_cookie_value(client, "access_token_cookie")
    csrf_token = _get_cookie_value(client, "csrf_access_token")
    assert csrf_token

    # Wrong current password rejected
    bad_pw = client.post(
        "/api/auth/change-password",
        headers={"X-CSRF-TOKEN": csrf_token},
        json={
            "current_password": "WrongTempPassword1",
            "new_password": "BetterPassword1",
            "confirm_password": "BetterPassword1",
        },
    )
    assert bad_pw.status_code == 400

    # Valid password change succeeds, clears flag, rotates token_version, issues fresh cookie
    change_resp = client.post(
        "/api/auth/change-password",
        headers={"X-CSRF-TOKEN": csrf_token},
        json={
            "current_password": "TempPass123",
            "new_password": "BetterPassword1",
            "confirm_password": "BetterPassword1",
        },
    )
    assert change_resp.status_code == 200
    assert change_resp.get_json()["user"]["must_change_password"] is False

    # Dashboard now allowed with new cookie
    assert client.get("/api/student/dashboard").status_code == 200

    # Old cookie from before password change must be rejected (old token_version)
    client.set_cookie("access_token_cookie", old_access_cookie, domain="localhost")
    old_session_resp = client.get("/api/student/dashboard")
    assert old_session_resp.status_code == 401
    assert old_session_resp.get_json()["error"]["code"] == "SESSION_REVOKED"


def test_logout_clears_session(client, seed_users):
    assert _login(client, "admin01", "AdminPass123").status_code == 200
    assert client.get("/api/auth/me").status_code == 200

    logout_resp = client.post("/api/auth/logout")
    assert logout_resp.status_code == 200
    assert client.get("/api/auth/me").status_code == 401


def test_login_rate_limit(tmp_path):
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
        c = rl_app.test_client()
        for _ in range(3):
            r = _login(c, "nobody", "badpass")
            assert r.status_code == 401
        r4 = _login(c, "nobody", "badpass")
        assert r4.status_code == 429
        assert r4.get_json()["error"]["code"] == "RATE_LIMITED"
        db.session.remove()
        db.drop_all()
