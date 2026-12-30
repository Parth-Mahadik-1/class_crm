from datetime import date
import time
import uuid

import sqlalchemy as sa

from app.extensions import db
from app.models import AttendanceRecord, Batch, Standard, Student


def _login(client, login_id: str, password: str):
    return client.post(
        "/api/auth/login",
        json={"login_id": login_id, "password": password},
    )


def _csrf_headers(client) -> dict[str, str]:
    cookie = client.get_cookie("csrf_access_token", domain="localhost")
    return {"X-CSRF-TOKEN": cookie.value} if cookie else {}


def test_admin_can_mark_attendance_and_marked_by_tracks_actor(
    app, client, seed_users
):
    with app.app_context():
        batch = db.session.execute(
            sa.select(Batch).where(Batch.name == "Morning")
        ).scalar_one()
        student = db.session.execute(
            sa.select(Student).where(Student.student_code == "STU-0001")
        ).scalar_one()
        std_id = str(batch.standard_id)
        batch_id = str(batch.id)
        student_id = str(student.id)

    # Admin still cannot open staff placeholder dashboard, but CAN use marking APIs
    assert _login(client, "admin01", "AdminPass123").status_code == 200
    admin_csrf = _csrf_headers(client)
    assert client.get("/api/staff/dashboard").status_code == 403
    assert client.get("/api/staff/standards").status_code == 200
    assert client.get(f"/api/staff/batches?date={date.today().isoformat()}").status_code == 200

    sheet_resp = client.get(
        f"/api/staff/marking-sheet?standard_id={std_id}&batch_id={batch_id}&date={date.today().isoformat()}&label=Morning"
    )
    assert sheet_resp.status_code == 200
    assert sheet_resp.get_json()["batches"][0]["existing_session"] is None

    # Save as Admin with expect_new=True
    save_resp = client.post(
        "/api/staff/sessions",
        headers=admin_csrf,
        json={
            "batch_id": batch_id,
            "session_date": date.today().isoformat(),
            "label": "Morning",
            "expect_new": True,
            "records": [{"student_id": student_id, "status": "absent"}],
        },
    )
    assert save_resp.status_code == 201
    session_updated_at = save_resp.get_json()["session"]["updated_at"]

    with app.app_context():
        rec = db.session.execute(
            sa.select(AttendanceRecord).where(
                AttendanceRecord.student_id == uuid.UUID(student_id)
            )
        ).scalar_one()
        assert rec.marked_by == seed_users["admin_id"]

    # Student still gets 403 on marking APIs
    assert _login(client, "stu-0001", "StudentPass123").status_code == 200
    assert client.get("/api/staff/standards").status_code == 403
    assert client.get("/api/staff/batches").status_code == 403
    assert (
        client.post(
            "/api/staff/sessions",
            headers=_csrf_headers(client),
            json={"batch_id": batch_id},
        ).status_code
        == 403
    )

    # Another user (staff) saves an edit -> marked_by becomes staff_id
    assert _login(client, "stf-0001", "StaffPass123").status_code == 200
    staff_csrf = _csrf_headers(client)

    # Stale expect_new=True after admin saved must warn (409 SESSION_MODIFIED_CONFLICT)
    conflict1 = client.post(
        "/api/staff/sessions",
        headers=staff_csrf,
        json={
            "batch_id": batch_id,
            "session_date": date.today().isoformat(),
            "label": "Morning",
            "expect_new": True,
            "records": [{"student_id": student_id, "status": "present"}],
        },
    )
    assert conflict1.status_code == 409
    assert conflict1.get_json()["error"]["code"] == "SESSION_MODIFIED_CONFLICT"

    # Sleep briefly so SQLite timestamp advances when staff saves
    time.sleep(0.02)
    staff_save = client.post(
        "/api/staff/sessions",
        headers=staff_csrf,
        json={
            "batch_id": batch_id,
            "session_date": date.today().isoformat(),
            "label": "Morning",
            "expected_updated_at": session_updated_at,
            "records": [{"student_id": student_id, "status": "late"}],
        },
    )
    assert staff_save.status_code == 200

    with app.app_context():
        rec = db.session.execute(
            sa.select(AttendanceRecord).where(
                AttendanceRecord.student_id == uuid.UUID(student_id)
            )
        ).scalar_one()
        assert rec.marked_by == seed_users["staff_id"]

    # Admin still holding old timestamp gets 409 conflict until force_overwrite=True
    assert _login(client, "admin01", "AdminPass123").status_code == 200
    admin_csrf = _csrf_headers(client)
    conflict2 = client.post(
        "/api/staff/sessions",
        headers=admin_csrf,
        json={
            "batch_id": batch_id,
            "session_date": date.today().isoformat(),
            "label": "Morning",
            "expected_updated_at": session_updated_at,
            "records": [{"student_id": student_id, "status": "present"}],
        },
    )
    assert conflict2.status_code == 409
    assert conflict2.get_json()["error"]["code"] == "SESSION_MODIFIED_CONFLICT"

    forced = client.post(
        "/api/staff/sessions",
        headers=admin_csrf,
        json={
            "batch_id": batch_id,
            "session_date": date.today().isoformat(),
            "label": "Morning",
            "expected_updated_at": session_updated_at,
            "force_overwrite": True,
            "records": [{"student_id": student_id, "status": "present"}],
        },
    )
    assert forced.status_code == 200


def test_batches_pending_first_ordering(app, client, seed_users):
    with app.app_context():
        std = db.session.execute(sa.select(Standard).where(Standard.name == "10th")).scalar_one()
        b_alpha = Batch(name="Alpha", standard_id=std.id)
        db.session.add(b_alpha)
        db.session.flush()
        stu = db.session.execute(sa.select(Student).where(Student.student_code == "STU-0001")).scalar_one()
        batch_morning_id = str(stu.batch_id)
        stu_id = str(stu.id)
        db.session.commit()

    assert _login(client, "staff" if False else "stf-0001", "StaffPass123").status_code == 200
    csrf = _csrf_headers(client)
    today = date.today().isoformat()

    # Mark Morning batch; Alpha stays Pending
    assert (
        client.post(
            "/api/staff/sessions",
            headers=csrf,
            json={
                "batch_id": batch_morning_id,
                "session_date": today,
                "label": "Morning",
                "records": [{"student_id": stu_id, "status": "present"}],
            },
        ).status_code
        == 201
    )

    batches = client.get(f"/api/staff/batches?date={today}").get_json()["batches"]
    assert batches[0]["name"] == "Alpha"
    assert batches[0]["marked_sessions_count"] == 0
    assert batches[-1]["name"] == "Morning"
    assert batches[-1]["marked_sessions_count"] >= 1


def test_register_and_csv_export_security_bom_and_formula_neutralisation(
    app, client, seed_users, tmp_path
):
    import sqlite3
    from app.models import User

    with app.app_context():
        std = Standard(name="11th Commerce")
        db.session.add(std)
        db.session.flush()
        batch_b = Batch(name="B", standard_id=std.id)
        batch_other = Batch(name="A", standard_id=std.id)
        db.session.add_all([batch_b, batch_other])
        db.session.flush()

        # Student in batch B with formula-like name to test CSV injection neutralisation
        u1 = User(
            login_id="csv-stu-1",
            role="student",
            is_active=True,
            must_change_password=False,
        )
        u1.set_password("Pass1234!")
        u2 = User(
            login_id="csv-stu-2",
            role="student",
            is_active=True,
            must_change_password=False,
        )
        u2.set_password("Pass1234!")
        u_other = User(
            login_id="csv-stu-other",
            role="student",
            is_active=True,
            must_change_password=False,
        )
        u_other.set_password("Pass1234!")
        db.session.add_all([u1, u2, u_other])
        db.session.flush()

        s1 = Student(
            user_id=u1.id,
            student_code="STU-1001",
            full_name="=SUM(1,2)",
            contact_number="9900112233",
            standard_id=std.id,
            batch_id=batch_b.id,
        )
        s2 = Student(
            user_id=u2.id,
            student_code="STU-1002",
            full_name="@EvilFormula",
            contact_number="9900112234",
            standard_id=std.id,
            batch_id=batch_b.id,
        )
        s_other = Student(
            user_id=u_other.id,
            student_code="STU-9999",
            full_name="Other Batch Student",
            contact_number="9900112235",
            standard_id=std.id,
            batch_id=batch_other.id,
        )
        db.session.add_all([s1, s2, s_other])
        db.session.commit()

        std_id = str(std.id)
        batch_b_id = str(batch_b.id)
        batch_other_id = str(batch_other.id)
        s1_id, s2_id, s_other_id = str(s1.id), str(s2.id), str(s_other.id)

    # Unauthenticated & Student blocked
    assert client.get(f"/api/staff/register?batch_id={batch_b_id}").status_code == 401
    assert client.get(f"/api/staff/register/export?batch_id={batch_b_id}").status_code == 401
    assert _login(client, "stu-0001", "StudentPass123").status_code == 200
    assert client.get(f"/api/staff/register?batch_id={batch_b_id}").status_code == 403
    assert client.get(f"/api/staff/register/export?batch_id={batch_b_id}").status_code == 403

    # Staff marks 2 sessions in batch B and 1 in batch A in Dec 2026
    assert _login(client, "stf-0001", "StaffPass123").status_code == 200
    csrf = _csrf_headers(client)
    assert (
        client.post(
            "/api/staff/sessions",
            headers=csrf,
            json={
                "batch_id": batch_b_id,
                "session_date": "2026-12-01",
                "label": "Morning",
                "records": [
                    {"student_id": s1_id, "status": "present"},
                    {"student_id": s2_id, "status": "late"},
                ],
            },
        ).status_code
        == 201
    )
    assert (
        client.post(
            "/api/staff/sessions",
            headers=csrf,
            json={
                "batch_id": batch_b_id,
                "session_date": "2026-12-02",
                "label": "Evening",
                "records": [
                    {"student_id": s1_id, "status": "absent"},
                    {"student_id": s2_id, "status": "present"},
                ],
            },
        ).status_code
        == 201
    )
    assert (
        client.post(
            "/api/staff/sessions",
            headers=csrf,
            json={
                "batch_id": batch_other_id,
                "session_date": "2026-12-01",
                "label": "Morning",
                "records": [{"student_id": s_other_id, "status": "present"}],
            },
        ).status_code
        == 201
    )

    # Admin can open register and export CSV
    assert _login(client, "admin01", "AdminPass123").status_code == 200
    reg_resp = client.get(
        f"/api/staff/register?batch_id={batch_b_id}&period=month&date=2026-12-15"
    )
    assert reg_resp.status_code == 200
    reg = reg_resp.get_json()
    assert len(reg["sessions"]) == 2
    assert len(reg["rows"]) == 2
    row_s2 = next(r for r in reg["rows"] if r["student_code"] == "STU-1002")
    # 1 late + 1 present = 2 attended / 2 = 100.0%
    assert row_s2["percentage"] == 100.0
    assert row_s2["late"] == 1

    export_resp = client.get(
        f"/api/staff/register/export?standard_id={std_id}&batch_id={batch_b_id}&year=2026&month=12"
    )
    assert export_resp.status_code == 200
    assert "attendance_11th-commerce_B_2026-12.csv" in export_resp.headers.get(
        "Content-Disposition", ""
    )
    raw_bytes = export_resp.data
    assert raw_bytes.startswith(b"\xef\xbb\xbf")
    import csv, io

    parsed_rows = list(csv.reader(io.StringIO(raw_bytes.decode("utf-8-sig"))))
    assert parsed_rows[0] == ["Student Name", "01-12-2026 Morning", "02-12-2026 Evening"]
    assert ["'=SUM(1,2)", "P", "A"] in parsed_rows
    assert ["'@EvilFormula", "L", "P"] in parsed_rows
    assert "Other Batch Student" not in "\n".join(",".join(r) for r in parsed_rows)
    for forbidden_col in ("Student ID", "Present", "Absent", "Late", "Percentage"):
        assert forbidden_col not in parsed_rows[0]

    # Empty month -> 404 JSON "No attendance for this month", no CSV file
    empty_resp = client.get(
        f"/api/staff/register/export?standard_id={std_id}&batch_id={batch_b_id}&year=2026&month=11"
    )
    assert empty_resp.status_code == 404
    assert empty_resp.get_json()["error"]["message"] == "No attendance for this month"

    # Second session on 2026-12-02 with only s1 marked -> multi-session headers + blank cell for s2
    assert _login(client, "stf-0001", "StaffPass123").status_code == 200
    staff_csrf = _csrf_headers(client)
    assert (
        client.post(
            "/api/staff/sessions",
            headers=staff_csrf,
            json={
                "batch_id": batch_b_id,
                "session_date": "2026-12-02",
                "label": "Morning",
                "records": [{"student_id": s1_id, "status": "present"}],
            },
        ).status_code
        == 201
    )

    multi_resp = client.get(
        f"/api/staff/register/export?standard_id={std_id}&batch_id={batch_b_id}&year=2026&month=12"
    )
    assert multi_resp.status_code == 200
    multi_rows = list(csv.reader(io.StringIO(multi_resp.data.decode("utf-8-sig"))))
    assert multi_rows[0] == [
        "Student Name",
        "01-12-2026 Morning",
        "02-12-2026 Evening",
        "02-12-2026 Morning",
    ]
    assert ["'=SUM(1,2)", "P", "A", "P"] in multi_rows
    assert ["'@EvilFormula", "L", "P", ""] in multi_rows

    # CLI export-sql writes per-standard read-only SELECT queries
    schema_dir = tmp_path / "schema"
    att_dir = tmp_path / "attendance_queries"
    res = app.test_cli_runner().invoke(
        args=[
            "export-sql",
            "--output-dir",
            str(schema_dir),
            "--queries-dir",
            str(att_dir),
        ]
    )
    assert res.exit_code == 0, res.output
    std_sql_file = att_dir / "11th-commerce.sql"
    assert std_sql_file.exists()
    sql_txt = std_sql_file.read_text(encoding="utf-8")
    assert "password_hash" not in sql_txt.lower()
    assert sql_txt.strip().upper().startswith("-- AUTO-GENERATED")
    assert "FROM attendance_records" in sql_txt

    # Executing generated SQL on SQLite returns saved records for 11th Commerce
    db_path = app.config["SQLALCHEMY_DATABASE_URI"].replace("sqlite:///", "")
    con = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
    try:
        rows = con.execute(sql_txt).fetchall()
        assert len(rows) == 6  # 5 records in batch B + 1 record in batch A
    finally:
        con.close()

