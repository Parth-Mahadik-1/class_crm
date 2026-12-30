import uuid
import sqlalchemy as sa

from app.extensions import db
from app.models import Staff, User


def _login(client, login_id: str, password: str):
    return client.post(
        "/api/auth/login",
        json={"login_id": login_id, "password": password},
    )


def _csrf_headers(client) -> dict[str, str]:
    cookie = client.get_cookie("csrf_access_token", domain="localhost")
    return {"X-CSRF-TOKEN": cookie.value} if cookie else {}


def test_staff_endpoints_require_admin_and_csrf(client, seed_users):
    assert client.get("/api/admin/staff").status_code == 401

    assert _login(client, "stf-0001", "StaffPass123").status_code == 200
    assert client.get("/api/admin/staff").status_code == 403
    client.post("/api/auth/logout")

    assert _login(client, "admin01", "AdminPass123").status_code == 200
    assert client.post("/api/admin/staff", json={"full_name": "No CSRF"}).status_code == 401


def test_staff_create_list_edit_status_and_login_flow(app, client, seed_users):
    assert _login(client, "admin01", "AdminPass123").status_code == 200
    headers = _csrf_headers(client)

    # Preview next code (seed_users already has STF-0001)
    preview = client.get("/api/admin/staff/next-code")
    assert preview.status_code == 200
    assert preview.get_json() == {"code": "STF-0002", "login_id": "stf-0002"}

    # Email is required for staff
    missing_email = client.post(
        "/api/admin/staff",
        headers=headers,
        json={
            "full_name": "No Email Staff",
            "contact_number": "9822200001",
        },
    )
    assert missing_email.status_code == 422

    # 1. Create staff member with auto-generated ID, login_id, and temp password
    create_resp = client.post(
        "/api/admin/staff",
        headers=headers,
        json={
            "full_name": "Vikram Desai",
            "date_of_birth": "1988-09-10",
            "gender": "male",
            "contact_number": "9822200002",
            "email": "vikram@institute.local",
            "address": "FC Road",
            "designation": "Chemistry Faculty",
            "generate_password": True,
            "is_active": True,
        },
    )
    assert create_resp.status_code == 201
    created = create_resp.get_json()
    stf = created["staff"]
    creds = created["credentials"]
    assert stf["staff_code"] == "STF-0002"
    assert creds["login_id"] == "stf-0002"
    assert len(creds["temporary_password"]) >= 10
    assert stf["must_change_password"] is True

    # 2. Search & status filter
    search_resp = client.get("/api/admin/staff?search=Vikram&status=active")
    assert search_resp.status_code == 200
    assert len(search_resp.get_json()["staff"]) == 1

    # 3. Duplicate staff_code rejected
    dup_resp = client.post(
        "/api/admin/staff",
        headers=headers,
        json={
            "staff_code": "STF-0002",
            "login_id": "unique-staff-login",
            "full_name": "Dup Staff",
            "contact_number": "9822200003",
            "email": "dup@institute.local",
        },
    )
    assert dup_resp.status_code == 409

    # 4. Edit staff without changing password or creating a new user
    with app.app_context():
        old_hash = db.session.get(User, uuid.UUID(stf["user_id"])).password_hash

    edit_resp = client.put(
        f"/api/admin/staff/{stf['id']}",
        headers=headers,
        json={
            "staff_code": "STF-0002",
            "login_id": "stf-0002",
            "full_name": "Vikram S. Desai",
            "contact_number": "9822200099",
            "email": "vikram.desai@institute.local",
            "designation": "Senior Chemistry Faculty",
            "is_active": True,
        },
    )
    assert edit_resp.status_code == 200
    assert edit_resp.get_json()["staff"]["designation"] == "Senior Chemistry Faculty"
    with app.app_context():
        assert db.session.get(User, uuid.UUID(stf["user_id"])).password_hash == old_hash

    # 5. Staff logs in with temporary password -> forced password change -> accesses staff dashboard
    client.post("/api/auth/logout")
    assert _login(client, "stf-0002", creds["temporary_password"]).status_code == 200
    assert client.get("/api/staff/dashboard").status_code == 403

    stf_csrf = _csrf_headers(client)
    cp = client.post(
        "/api/auth/change-password",
        headers=stf_csrf,
        json={
            "current_password": creds["temporary_password"],
            "new_password": "VikramNewPass1",
            "confirm_password": "VikramNewPass1",
        },
    )
    assert cp.status_code == 200
    assert client.get("/api/staff/dashboard").status_code == 200
    assert client.get("/api/admin/staff").status_code == 403
    assert client.get("/api/student/dashboard").status_code == 403

    # 6. Deactivate staff immediately revokes active session
    adm_client = app.test_client()
    assert _login(adm_client, "admin01", "AdminPass123").status_code == 200
    adm_headers = _csrf_headers(adm_client)
    deact = adm_client.patch(
        f"/api/admin/staff/{stf['id']}/status",
        headers=adm_headers,
        json={"is_active": False},
    )
    assert deact.status_code == 200
    assert deact.get_json()["staff"]["is_active"] is False

    assert client.get("/api/staff/dashboard").status_code in (401, 403)
    with app.app_context():
        assert (
            db.session.execute(
                sa.select(sa.func.count(Staff.id))
            ).scalar_one()
            == 2
        )
