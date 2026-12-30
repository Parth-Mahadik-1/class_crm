from datetime import date, timedelta
import uuid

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


def test_marking_sheet_security_all_batches_and_40_student_save(app, client, seed_users):
    # Auth & role protection
    assert client.get("/api/staff/marking-sheet").status_code == 401

    assert _login(client, "stu-0001", "StudentPass123").status_code == 200
    assert (
        client.get(f"/api/staff/marking-sheet?standard_id={uuid.uuid4()}").status_code
        == 403
    )
    client.post("/api/auth/logout")

    assert _login(client, "admin01", "AdminPass123").status_code == 200
    assert (
        client.get(f"/api/staff/marking-sheet?standard_id={uuid.uuid4()}").status_code
        == 404
    )
    client.post("/api/auth/logout")

    # Seed 40 students in a new standard/batch + a second batch in same standard
    with app.app_context():
        std = Standard(name="Grade 10")
        db.session.add(std)
        db.session.flush()
        b1 = Batch(name="Batch Alpha", standard_id=std.id)
        b2 = Batch(name="Batch Beta", standard_id=std.id)
        db.session.add_all([b1, b2])
        db.session.flush()

        batch_1_student_ids = []
        for idx in range(40):
            u = User(
                login_id=f"batch1-stu-{idx:02d}",
                role="student",
                is_active=True,
                must_change_password=False,
            )
            u.set_password("TempPass123")
            db.session.add(u)
            db.session.flush()
            st = Student(
                user_id=u.id,
                student_code=f"STU-B1-{idx:02d}",
                full_name=f"Batch One Student {idx:02d}",
                contact_number=f"98000000{idx:02d}",
                standard_id=std.id,
                batch_id=b1.id,
            )
            db.session.add(st)
            db.session.flush()
            batch_1_student_ids.append(str(st.id))

        u_b2 = User(
            login_id="batch2-stu-01",
            role="student",
            is_active=True,
            must_change_password=False,
        )
        u_b2.set_password("TempPass123")
        db.session.add(u_b2)
        db.session.flush()
        db.session.add(
            Student(
                user_id=u_b2.id,
                student_code="STU-B2-01",
                full_name="Batch Two Student",
                contact_number="9899999999",
                standard_id=std.id,
                batch_id=b2.id,
            )
        )
        db.session.commit()
        std_id = str(std.id)
        b1_id = str(b1.id)

    assert _login(client, "stf-0001", "StaffPass123").status_code == 200
    headers = _csrf_headers(client)
    today_str = date.today().isoformat()
    tomorrow_str = (date.today() + timedelta(days=1)).isoformat()

    # Rejects future date
    assert (
        client.get(
            f"/api/staff/marking-sheet?standard_id={std_id}&date={tomorrow_str}&label=Morning"
        ).status_code
        == 422
    )

    # All batches mode returns both batches grouped with default 'present'
    all_sheet = client.get(
        f"/api/staff/marking-sheet?standard_id={std_id}&date={today_str}&label=Morning"
    )
    assert all_sheet.status_code == 200
    all_data = all_sheet.get_json()
    assert len(all_data["batches"]) == 2
    assert len(all_data["batches"][0]["students"]) == 40
    assert all(s["status"] == "present" for s in all_data["batches"][0]["students"])
    assert all_data["batches"][0]["existing_session"] is None

    # Save 40 students with 3 absentees
    records_payload = [
        {"student_id": sid, "status": "absent" if i < 3 else "present"}
        for i, sid in enumerate(batch_1_student_ids)
    ]
    save_resp = client.post(
        "/api/staff/sessions",
        headers=headers,
        json={
            "batch_id": b1_id,
            "session_date": today_str,
            "label": "Morning",
            "records": records_payload,
        },
    )
    assert save_resp.status_code == 201
    assert save_resp.get_json()["session"]["counts"] == {
        "total": 40,
        "present": 37,
        "absent": 3,
        "late": 0,
    }

    # Reopening marking-sheet loads 'existing_session' + saved marks ("Already marked")
    reopen = client.get(
        f"/api/staff/marking-sheet?standard_id={std_id}&batch_id={b1_id}&date={today_str}&label=morning"
    )
    assert reopen.status_code == 200
    reopen_batch = reopen.get_json()["batches"][0]
    assert reopen_batch["existing_session"] is not None
    absent_count = sum(1 for s in reopen_batch["students"] if s["status"] == "absent")
    assert absent_count == 3


def test_student_attendance_summary_late_counted_and_isolation(app, client, seed_users):
    with app.app_context():
        stu1 = db.session.execute(
            sa.select(Student).where(Student.student_code == "STU-0001")
        ).scalar_one()
        stu3 = db.session.execute(
            sa.select(Student).where(Student.student_code == "STU-0003")
        ).scalar_one()
        stu1_id = str(stu1.id)
        stu3_id = str(stu3.id)
        batch_id = str(stu1.batch_id)

    today = date.today()
    yesterday = today - timedelta(days=1)

    # Staff marks 2 sessions on today & yesterday
    assert _login(client, "stf-0001", "StaffPass123").status_code == 200
    headers = _csrf_headers(client)

    assert (
        client.post(
            "/api/staff/sessions",
            headers=headers,
            json={
                "batch_id": batch_id,
                "session_date": yesterday.isoformat(),
                "label": "Morning",
                "records": [
                    {"student_id": stu1_id, "status": "present"},
                    {"student_id": stu3_id, "status": "absent"},
                ],
            },
        ).status_code
        == 201
    )
    assert (
        client.post(
            "/api/staff/sessions",
            headers=headers,
            json={
                "batch_id": batch_id,
                "session_date": today.isoformat(),
                "label": "Morning",
                "records": [
                    {"student_id": stu1_id, "status": "late"},
                    {"student_id": stu3_id, "status": "absent"},
                ],
            },
        ).status_code
        == 201
    )
    assert (
        client.post(
            "/api/staff/sessions",
            headers=headers,
            json={
                "batch_id": batch_id,
                "session_date": today.isoformat(),
                "label": "Evening",
                "records": [
                    {"student_id": stu1_id, "status": "absent"},
                    {"student_id": stu3_id, "status": "present"},
                ],
            },
        ).status_code
        == 201
    )
    client.post("/api/auth/logout")

    # Student 1 logs in: 1 present, 1 late, 1 absent -> 2/3 attended = 66.7%
    assert _login(client, "stu-0001", "StudentPass123").status_code == 200
    month_resp = client.get(
        f"/api/student/attendance?period=month&date={today.isoformat()}&student_id={stu3_id}"
    )
    assert month_resp.status_code == 200
    m_data = month_resp.get_json()
    assert m_data["summary"] == {
        "total_sessions": 3,
        "present": 1,
        "absent": 1,
        "late": 1,
        "attended": 2,
        "attendance_percentage": 66.7,
    }
    # Only marked sessions returned; unmarked days are NOT marked absent
    assert len(m_data["records"]) == 3

    # Staff updates Student 1's Evening mark from absent -> present -> Student sees 100.0%
    stf_client = app.test_client()
    assert _login(stf_client, "stf-0001", "StaffPass123").status_code == 200
    stf_headers = _csrf_headers(stf_client)
    assert (
        stf_client.post(
            "/api/staff/sessions",
            headers=stf_headers,
            json={
                "batch_id": batch_id,
                "session_date": today.isoformat(),
                "label": "Evening",
                "records": [
                    {"student_id": stu1_id, "status": "present"},
                    {"student_id": stu3_id, "status": "present"},
                ],
            },
        ).status_code
        == 200
    )

    refreshed = client.get(
        f"/api/student/attendance?period=month&date={today.isoformat()}"
    )
    assert refreshed.status_code == 200
    assert refreshed.get_json()["summary"]["attendance_percentage"] == 100.0
