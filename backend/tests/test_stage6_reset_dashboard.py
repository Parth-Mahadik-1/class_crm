import uuid
import sqlalchemy as sa

from app.extensions import db
from app.models import Staff, Student, User


def _login(client, login_id: str, password: str):
    return client.post(
        "/api/auth/login",
        json={"login_id": login_id, "password": password},
    )


def _csrf_headers(client) -> dict[str, str]:
    cookie = client.get_cookie("csrf_access_token", domain="localhost")
    return {"X-CSRF-TOKEN": cookie.value} if cookie else {}


def test_reset_password_and_stats_require_admin_and_csrf(client, seed_users):
    assert client.get("/api/admin/dashboard/stats").status_code == 401
    assert (
        client.post(f"/api/admin/students/{uuid.uuid4()}/reset-password").status_code
        == 401
    )
    assert (
        client.post(f"/api/admin/staff/{uuid.uuid4()}/reset-password").status_code
        == 401
    )

    assert _login(client, "stu-0001", "StudentPass123").status_code == 200
    assert client.get("/api/admin/dashboard/stats").status_code == 403
    client.post("/api/auth/logout")

    assert _login(client, "admin01", "AdminPass123").status_code == 200
    assert (
        client.post(f"/api/admin/students/{uuid.uuid4()}/reset-password").status_code
        == 401
    )


def test_student_reset_password_invalidates_old_password_and_session(app, client, seed_users):
    with app.app_context():
        stu_row = db.session.execute(
            sa.select(Student).where(Student.student_code == "STU-0001")
        ).scalar_one()
        student_id = str(stu_row.id)

    # 1. Student logs in and has an active valid session
    stu_client = app.test_client()
    assert _login(stu_client, "stu-0001", "StudentPass123").status_code == 200
    assert stu_client.get("/api/student/dashboard").status_code == 200

    # 2. Admin resets student password
    assert _login(client, "admin01", "AdminPass123").status_code == 200
    headers = _csrf_headers(client)
    reset_resp = client.post(
        f"/api/admin/students/{student_id}/reset-password",
        headers=headers,
    )
    assert reset_resp.status_code == 200
    body = reset_resp.get_json()
    assert body["student"]["must_change_password"] is True
    new_temp_pw = body["credentials"]["temporary_password"]
    assert new_temp_pw and new_temp_pw != "StudentPass123"

    # 3. Old student session immediately fails (old token_version)
    old_session_resp = stu_client.get("/api/student/dashboard")
    assert old_session_resp.status_code == 401
    assert old_session_resp.get_json()["error"]["code"] == "SESSION_REVOKED"

    # 4. Old password fails on login
    fresh_client = app.test_client()
    assert _login(fresh_client, "stu-0001", "StudentPass123").status_code == 401

    # 5. New temporary password succeeds, forces password change, then unlocks dashboard
    assert _login(fresh_client, "stu-0001", new_temp_pw).status_code == 200
    blocked = fresh_client.get("/api/student/dashboard")
    assert blocked.status_code == 403
    assert blocked.get_json()["error"]["code"] == "PASSWORD_CHANGE_REQUIRED"

    stu_csrf = _csrf_headers(fresh_client)
    cp = fresh_client.post(
        "/api/auth/change-password",
        headers=stu_csrf,
        json={
            "current_password": new_temp_pw,
            "new_password": "BrandNewStudent1",
            "confirm_password": "BrandNewStudent1",
        },
    )
    assert cp.status_code == 200
    assert fresh_client.get("/api/student/dashboard").status_code == 200


def test_staff_reset_password_invalidates_old_password_and_session(app, client, seed_users):
    with app.app_context():
        stf_row = db.session.execute(
            sa.select(Staff).where(Staff.staff_code == "STF-0001")
        ).scalar_one()
        staff_id = str(stf_row.id)

    stf_client = app.test_client()
    assert _login(stf_client, "stf-0001", "StaffPass123").status_code == 200
    assert stf_client.get("/api/staff/dashboard").status_code == 200

    assert _login(client, "admin01", "AdminPass123").status_code == 200
    headers = _csrf_headers(client)
    reset_resp = client.post(
        f"/api/admin/staff/{staff_id}/reset-password",
        headers=headers,
    )
    assert reset_resp.status_code == 200
    body = reset_resp.get_json()
    assert body["staff"]["must_change_password"] is True
    new_temp_pw = body["credentials"]["temporary_password"]
    assert new_temp_pw and new_temp_pw != "StaffPass123"

    # Old session rejected immediately
    assert stf_client.get("/api/staff/dashboard").status_code == 401

    # Old password fails, new temporary password logs in
    fresh_client = app.test_client()
    assert _login(fresh_client, "stf-0001", "StaffPass123").status_code == 401
    assert _login(fresh_client, "stf-0001", new_temp_pw).status_code == 200
    assert fresh_client.get("/api/staff/dashboard").status_code == 403


def test_dashboard_stats_match_database(app, client, seed_users):
    assert _login(client, "admin01", "AdminPass123").status_code == 200
    resp = client.get("/api/admin/dashboard/stats")
    assert resp.status_code == 200
    stats = resp.get_json()

    with app.app_context():
        expected_total_students = db.session.execute(
            sa.select(sa.func.count(Student.id))
        ).scalar_one()
        expected_active_students = db.session.execute(
            sa.select(sa.func.count(Student.id))
            .join(Student.user)
            .where(User.is_active.is_(True))
        ).scalar_one()
        expected_total_staff = db.session.execute(
            sa.select(sa.func.count(Staff.id))
        ).scalar_one()
        expected_active_staff = db.session.execute(
            sa.select(sa.func.count(Staff.id))
            .join(Staff.user)
            .where(User.is_active.is_(True))
        ).scalar_one()

    assert stats["total_students"] == expected_total_students == 3
    assert stats["active_students"] == expected_active_students == 2
    assert stats["total_staff"] == expected_total_staff == 1
    assert stats["active_staff"] == expected_active_staff == 1
    assert len(stats["recently_created_accounts"]) == 4
    assert "password_hash" not in resp.get_data(as_text=True)
