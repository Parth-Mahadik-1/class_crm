import uuid
from unittest.mock import patch
import sqlalchemy as sa

from app.extensions import db
from app.models import Batch, Standard, Student, User


def _login(client, login_id: str, password: str):
    return client.post(
        "/api/auth/login",
        json={"login_id": login_id, "password": password},
    )


def _csrf_headers(client) -> dict[str, str]:
    cookie = client.get_cookie("csrf_access_token", domain="localhost")
    return {"X-CSRF-TOKEN": cookie.value} if cookie else {}


def _create_standard_and_batch(client, headers, std_name="11th", batch_name="Alpha"):
    s = client.post("/api/admin/standards", headers=headers, json={"name": std_name})
    assert s.status_code == 201
    std_id = s.get_json()["standard"]["id"]
    b = client.post(
        "/api/admin/batches",
        headers=headers,
        json={"name": batch_name, "standard_id": std_id},
    )
    assert b.status_code == 201
    return std_id, b.get_json()["batch"]["id"]


def test_student_endpoints_require_admin_and_csrf(client, seed_users):
    assert client.get("/api/admin/students").status_code == 401

    assert _login(client, "stu-0001", "StudentPass123").status_code == 200
    assert client.get("/api/admin/students").status_code == 403
    client.post("/api/auth/logout")

    assert _login(client, "admin01", "AdminPass123").status_code == 200
    assert (
        client.post(
            "/api/admin/students",
            json={"full_name": "No CSRF"},
        ).status_code
        == 401
    )


def test_create_list_search_filter_view_edit_and_status_student(app, client, seed_users):
    assert _login(client, "admin01", "AdminPass123").status_code == 200
    headers = _csrf_headers(client)

    std_11, batch_11 = _create_standard_and_batch(client, headers, "11th", "Morning")
    std_12, batch_12 = _create_standard_and_batch(client, headers, "12th", "Evening")

    # Preview next code (seed_users already has STU-0001..STU-0003)
    preview = client.get("/api/admin/students/next-code")
    assert preview.status_code == 200
    assert preview.get_json() == {"code": "STU-0004", "login_id": "stu-0004"}

    # 1. Create student with auto-generated ID, login_id, and secrets password
    create_resp = client.post(
        "/api/admin/students",
        headers=headers,
        json={
            "full_name": "Rohan Verma",
            "date_of_birth": "2008-05-14",
            "gender": "male",
            "contact_number": "9811122233",
            "email": "rohan@student.local",
            "address": "MG Road",
            "standard_id": std_11,
            "batch_id": batch_11,
            "generate_password": True,
            "is_active": True,
        },
    )
    assert create_resp.status_code == 201
    created_data = create_resp.get_json()
    stu = created_data["student"]
    creds = created_data["credentials"]
    assert stu["student_code"] == "STU-0004"
    assert creds["login_id"] == "stu-0004"
    assert len(creds["temporary_password"]) >= 10
    assert stu["must_change_password"] is True
    assert "password_hash" not in stu

    # 2. GET list/detail never returns password or hash
    detail = client.get(f"/api/admin/students/{stu['id']}").get_json()["student"]
    assert "temporary_password" not in detail
    assert "password_hash" not in detail

    # 3. Search, filter & pagination
    search_res = client.get("/api/admin/students?search=Rohan&page=1&per_page=5")
    assert search_res.status_code == 200
    assert len(search_res.get_json()["students"]) == 1

    filter_res = client.get(
        f"/api/admin/students?standard_id={std_11}&batch_id={batch_11}&status=active"
    )
    assert filter_res.status_code == 200
    assert len(filter_res.get_json()["students"]) == 1

    empty_filter = client.get(
        f"/api/admin/students?standard_id={std_12}&batch_id={batch_12}"
    )
    assert empty_filter.status_code == 200
    assert len(empty_filter.get_json()["students"]) == 0

    # 4. Edit student (moves to 12th/Evening; never creates new user or changes password)
    with app.app_context():
        old_hash = db.session.get(User, uuid.UUID(stu["user_id"])).password_hash

    edit_resp = client.put(
        f"/api/admin/students/{stu['id']}",
        headers=headers,
        json={
            "student_code": "STU-0004",
            "login_id": "stu-0004",
            "full_name": "Rohan K. Verma",
            "contact_number": "9811122244",
            "standard_id": std_12,
            "batch_id": batch_12,
            "is_active": True,
        },
    )
    assert edit_resp.status_code == 200
    edited = edit_resp.get_json()["student"]
    assert edited["full_name"] == "Rohan K. Verma"
    assert edited["standard_name"] == "12th"
    assert edited["batch_name"] == "Evening"
    assert edited["user_id"] == stu["user_id"]

    with app.app_context():
        assert db.session.get(User, uuid.UUID(stu["user_id"])).password_hash == old_hash

    # 5. Student logs in with temporary password, forced to change, then accesses dashboard
    client.post("/api/auth/logout")
    assert _login(client, "stu-0004", creds["temporary_password"]).status_code == 200
    assert client.get("/api/student/dashboard").status_code == 403

    stu_csrf = _csrf_headers(client)
    cp = client.post(
        "/api/auth/change-password",
        headers=stu_csrf,
        json={
            "current_password": creds["temporary_password"],
            "new_password": "RohanNewPass1",
            "confirm_password": "RohanNewPass1",
        },
    )
    assert cp.status_code == 200
    assert client.get("/api/student/dashboard").status_code == 200

    # 6. Admin deactivates student -> existing student session blocked immediately
    adm_client = app.test_client()
    assert _login(adm_client, "admin01", "AdminPass123").status_code == 200
    adm_headers = _csrf_headers(adm_client)
    deact = adm_client.patch(
        f"/api/admin/students/{stu['id']}/status",
        headers=adm_headers,
        json={"is_active": False},
    )
    assert deact.status_code == 200
    assert deact.get_json()["student"]["is_active"] is False

    # Existing student client immediately blocked
    blocked = client.get("/api/student/dashboard")
    assert blocked.status_code in (401, 403)


def test_duplicate_ids_and_transaction_rollback(app, client, seed_users):
    assert _login(client, "admin01", "AdminPass123").status_code == 200
    headers = _csrf_headers(client)

    std_a, batch_a = _create_standard_and_batch(client, headers, "9th", "Morning")
    std_b, batch_b = _create_standard_and_batch(client, headers, "8th", "Evening")

    # Mismatched batch & standard rejected cleanly with zero orphan User
    with app.app_context():
        users_before = db.session.execute(sa.select(sa.func.count(User.id))).scalar_one()

    mismatch = client.post(
        "/api/admin/students",
        headers=headers,
        json={
            "full_name": "Bad Batch Student",
            "contact_number": "9811100000",
            "standard_id": std_a,
            "batch_id": batch_b,
        },
    )
    assert mismatch.status_code == 422

    # Simulate unexpected DB failure during commit -> User rolled back and no internal details exposed!
    with patch.object(db.session, "commit", side_effect=RuntimeError("boom")):
        app.config["PROPAGATE_EXCEPTIONS"] = False
        fail_resp = client.post(
            "/api/admin/students",
            headers=headers,
            json={
                "student_code": "STU-9999",
                "login_id": "stu-9999",
                "full_name": "Rollback Student",
                "contact_number": "9811100001",
                "standard_id": std_a,
                "batch_id": batch_a,
            },
        )
        assert fail_resp.status_code == 500
        assert "boom" not in fail_resp.get_data(as_text=True)

    with app.app_context():
        users_after = db.session.execute(sa.select(sa.func.count(User.id))).scalar_one()
        assert users_after == users_before
        assert (
            db.session.execute(
                sa.select(User).where(User.login_id == "stu-9999")
            ).scalar_one_or_none()
            is None
        )

    # Duplicate explicit student_code and duplicate login_id return 409
    dup_code = client.post(
        "/api/admin/students",
        headers=headers,
        json={
            "student_code": "STU-0001",
            "login_id": "unique-login-1",
            "full_name": "Dup Code",
            "contact_number": "9811100002",
            "standard_id": std_a,
            "batch_id": batch_a,
        },
    )
    assert dup_code.status_code == 409

    dup_login = client.post(
        "/api/admin/students",
        headers=headers,
        json={
            "student_code": "STU-0099",
            "login_id": "STU-0001",
            "full_name": "Dup Login",
            "contact_number": "9811100003",
            "standard_id": std_a,
            "batch_id": batch_a,
        },
    )
    assert dup_login.status_code == 409


def test_auto_code_generation_recovers_from_race_collision(client, seed_users):
    assert _login(client, "admin01", "AdminPass123").status_code == 200
    headers = _csrf_headers(client)
    std_id, batch_id = _create_standard_and_batch(client, headers, "7th", "A")

    # Simulate preview_next_account_code returning an already-taken code on first attempt, then fresh code
    calls = [
        {"code": "STU-0001", "login_id": "stu-0001"},
        {"code": "STU-0004", "login_id": "stu-0004"},
    ]
    with patch(
        "app.services.credential_service.preview_next_account_code",
        side_effect=calls,
    ):
        resp = client.post(
            "/api/admin/students",
            headers=headers,
            json={
                "full_name": "Race Safe Student",
                "contact_number": "9811100004",
                "standard_id": std_id,
                "batch_id": batch_id,
            },
        )
    assert resp.status_code == 201
    assert resp.get_json()["student"]["student_code"] == "STU-0004"
