from datetime import date

import sqlalchemy as sa

from app.extensions import db
from app.models import Batch, Notification, Standard, Student


def _login(client, login_id: str, password: str):
    return client.post(
        "/api/auth/login",
        json={"login_id": login_id, "password": password},
    )


def _csrf_headers(client) -> dict[str, str]:
    cookie = client.get_cookie("csrf_access_token", domain="localhost")
    return {"X-CSRF-TOKEN": cookie.value} if cookie else {}


def test_profile_endpoint_returns_role_specific_fields_without_secrets(
    client, seed_users
):
    assert client.get("/api/auth/profile").status_code == 401

    # Admin profile
    assert _login(client, "admin01", "AdminPass123").status_code == 200
    resp = client.get("/api/auth/profile")
    assert resp.status_code == 200
    admin_profile = resp.get_json()["profile"]
    assert admin_profile["role"] == "admin"
    assert admin_profile["full_name"] == "Institute Admin"
    assert admin_profile["email"] == "admin@institute.local"
    assert "password_hash" not in admin_profile

    # Staff profile
    assert _login(client, "stf-0001", "StaffPass123").status_code == 200
    resp = client.get("/api/auth/profile")
    assert resp.status_code == 200
    staff_profile = resp.get_json()["profile"]
    assert staff_profile["role"] == "staff"
    assert staff_profile["code"] == "STF-0001"
    assert staff_profile["designation"] == "Physics Faculty"
    assert staff_profile["contact_number"] == "9876500001"
    assert "password_hash" not in staff_profile

    # Student profile
    assert _login(client, "stu-0001", "StudentPass123").status_code == 200
    resp = client.get("/api/auth/profile")
    assert resp.status_code == 200
    student_profile = resp.get_json()["profile"]
    assert student_profile["role"] == "student"
    assert student_profile["code"] == "STU-0001"
    assert student_profile["standard_name"] == "10th"
    assert student_profile["batch_name"] == "Morning"
    assert "password_hash" not in student_profile


def test_notifications_require_auth_csrf_and_strict_ownership(
    app, client, seed_users
):
    assert client.get("/api/notifications").status_code == 401
    assert client.post("/api/notifications/read-all").status_code == 401

    # Create a notification owned by student
    with app.app_context():
        n = Notification(
            user_id=seed_users["student_id"],
            title="Student Notice",
            message="Only student should see this.",
            dedup_key="test:student-only",
        )
        db.session.add(n)
        db.session.commit()
        student_notif_id = str(n.id)

    # Staff cannot see or mark student notification read, and CSRF is enforced
    assert _login(client, "stf-0001", "StaffPass123").status_code == 200
    staff_csrf = _csrf_headers(client)

    assert client.post("/api/notifications/read-all").status_code == 401  # CSRF_ERROR
    assert (
        client.post(
            f"/api/notifications/{student_notif_id}/read",
            headers=staff_csrf,
        ).status_code
        == 404
    )

    staff_list = client.get("/api/notifications").get_json()["notifications"]
    assert all(item["id"] != student_notif_id for item in staff_list)

    # Student sees and reads their own notification
    assert _login(client, "stu-0001", "StudentPass123").status_code == 200
    stu_csrf = _csrf_headers(client)
    stu_data = client.get("/api/notifications").get_json()
    assert stu_data["unread_count"] == 1
    assert stu_data["notifications"][0]["id"] == student_notif_id

    read_resp = client.post(
        f"/api/notifications/{student_notif_id}/read",
        headers=stu_csrf,
    )
    assert read_resp.status_code == 200
    assert read_resp.get_json()["notification"]["read_at"] is not None

    after_read = client.get("/api/notifications").get_json()
    assert after_read["unread_count"] == 0


def test_admin_notified_on_account_creation_without_password_leak(
    client, seed_users
):
    assert _login(client, "admin01", "AdminPass123").status_code == 200
    csrf = _csrf_headers(client)

    # Find standard and batch ids
    stds = client.get("/api/admin/standards").get_json()["standards"]
    batches = client.get("/api/admin/batches").get_json()["batches"]

    create_resp = client.post(
        "/api/admin/students",
        headers=csrf,
        json={
            "full_name": "Kavya Nair",
            "contact_number": "9988776655",
            "standard_id": stds[0]["id"],
            "batch_id": batches[0]["id"],
            "login_id": "kavya.nair",
            "generate_password": False,
            "password": "TypedSecret99!",
            "confirm_password": "TypedSecret99!",
            "is_active": True,
        },
    )
    assert create_resp.status_code == 201

    notif_resp = client.get("/api/notifications")
    assert notif_resp.status_code == 200
    data = notif_resp.get_json()
    assert data["unread_count"] >= 1
    titles = [n["title"] for n in data["notifications"]]
    messages = " ".join(n["message"] for n in data["notifications"])
    assert "New Student Account Created" in titles
    assert "Kavya Nair" in messages
    assert "TypedSecret99!" not in messages

    # Mark all read
    read_all = client.post("/api/notifications/read-all", headers=csrf)
    assert read_all.status_code == 200
    assert client.get("/api/notifications").get_json()["unread_count"] == 0


def test_attendance_notifications_for_student_and_staff_no_duplicates(
    app, client, seed_users
):
    with app.app_context():
        batch = db.session.execute(
            sa.select(Batch).where(Batch.name == "Morning")
        ).scalar_one()
        student = db.session.execute(
            sa.select(Student).where(Student.student_code == "STU-0001")
        ).scalar_one()
        batch_id = str(batch.id)
        student_id = str(student.id)

    today_str = date.today().isoformat()

    # 1. Staff fetches notifications before marking today -> 1 unmarked batch notice
    assert _login(client, "stf-0001", "StaffPass123").status_code == 200
    staff_csrf = _csrf_headers(client)

    n1 = client.get("/api/notifications").get_json()
    unmarked = [n for n in n1["notifications"] if n["title"] == "Unmarked Batch Today"]
    assert len(unmarked) == 1

    # Refreshing again must NOT duplicate
    n2 = client.get("/api/notifications").get_json()
    unmarked2 = [n for n in n2["notifications"] if n["title"] == "Unmarked Batch Today"]
    assert len(unmarked2) == 1

    # 2. Staff marks STU-0001 absent today
    save1 = client.post(
        "/api/staff/sessions",
        headers=staff_csrf,
        json={
            "batch_id": batch_id,
            "session_date": today_str,
            "label": "Morning",
            "records": [{"student_id": student_id, "status": "absent"}],
        },
    )
    assert save1.status_code in (200, 201)

    # Refreshing staff notifications removes the unread unmarked notice for today
    n3 = client.get("/api/notifications").get_json()
    assert not any(
        n["title"] == "Unmarked Batch Today" for n in n3["notifications"]
    )

    # 3. Editing same session to late updates notification cleanly with no duplicate
    save2 = client.post(
        "/api/staff/sessions",
        headers=staff_csrf,
        json={
            "batch_id": batch_id,
            "session_date": today_str,
            "label": "Morning",
            "records": [{"student_id": student_id, "status": "late"}],
        },
    )
    assert save2.status_code in (200, 201)

    assert _login(client, "stu-0001", "StudentPass123").status_code == 200
    stu_data = client.get("/api/notifications").get_json()
    att_notifs = [
        n
        for n in stu_data["notifications"]
        if n["title"] in ("Marked Absent", "Marked Late")
    ]
    assert len(att_notifs) == 1
    assert att_notifs[0]["title"] == "Marked Late"

    # 4. Correcting student to present removes the absent/late notice
    assert _login(client, "stf-0001", "StaffPass123").status_code == 200
    staff_csrf = _csrf_headers(client)
    save3 = client.post(
        "/api/staff/sessions",
        headers=staff_csrf,
        json={
            "batch_id": batch_id,
            "session_date": today_str,
            "label": "Morning",
            "records": [{"student_id": student_id, "status": "present"}],
        },
    )
    assert save3.status_code in (200, 201)

    assert _login(client, "stu-0001", "StudentPass123").status_code == 200
    stu_after = client.get("/api/notifications").get_json()
    assert not any(
        n["title"] in ("Marked Absent", "Marked Late")
        for n in stu_after["notifications"]
    )
