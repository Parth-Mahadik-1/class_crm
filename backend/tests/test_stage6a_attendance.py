from datetime import date, timedelta
import logging
import pathlib
import sqlite3
import uuid

import sqlalchemy as sa

from app.extensions import db
from app.models import ChangeHistory, Staff, Student, User


def _login(client, login_id: str, password: str):
    return client.post(
        "/api/auth/login",
        json={"login_id": login_id, "password": password},
    )


def _csrf_headers(client) -> dict[str, str]:
    cookie = client.get_cookie("csrf_access_token", domain="localhost")
    return {"X-CSRF-TOKEN": cookie.value} if cookie else {}


def test_attendance_endpoints_enforce_auth_roles_and_csrf(app, client, seed_users):
    staff_paths = [
        "/api/staff/standards",
        "/api/staff/batches",
        f"/api/staff/batches/{uuid.uuid4()}/roster",
        "/api/staff/sessions",
        f"/api/staff/sessions/{uuid.uuid4()}",
    ]

    # Signed-out -> 401
    for p in staff_paths:
        assert client.get(p).status_code == 401
    assert client.post("/api/staff/sessions", json={}).status_code == 401
    assert client.get("/api/student/attendance").status_code == 401

    # Student -> 403 on all staff endpoints
    assert _login(client, "stu-0001", "StudentPass123").status_code == 200
    stu_headers = _csrf_headers(client)
    for p in staff_paths:
        assert client.get(p).status_code == 403
    assert client.post("/api/staff/sessions", headers=stu_headers, json={}).status_code == 403
    assert client.get("/api/student/attendance").status_code == 200
    client.post("/api/auth/logout")

    # Admin -> 403 on student attendance and staff placeholder dashboard, allowed on marking endpoints (Part 1 / Stage 6E)
    assert _login(client, "admin01", "AdminPass123").status_code == 200
    adm_headers = _csrf_headers(client)
    assert client.get("/api/staff/standards").status_code == 200
    assert client.get("/api/staff/batches").status_code == 200
    assert client.get("/api/staff/sessions").status_code == 200
    assert client.get("/api/staff/dashboard").status_code == 403
    assert client.post("/api/staff/sessions", headers=adm_headers, json={}).status_code == 422
    assert client.get("/api/student/attendance").status_code == 403
    client.post("/api/auth/logout")

    # Staff -> 403 on student attendance, 401 CSRF_ERROR when CSRF header omitted
    assert _login(client, "stf-0001", "StaffPass123").status_code == 200
    assert client.get("/api/student/attendance").status_code == 403
    csrf_resp = client.post("/api/staff/sessions", json={})
    assert csrf_resp.status_code == 401
    assert csrf_resp.get_json()["error"]["code"] == "CSRF_ERROR"


def test_staff_create_reopen_update_history_and_student_isolation(app, client, seed_users):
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

        # Second active staff member can also mark any batch
        stf2 = User(
            login_id="stf-0002",
            role="staff",
            is_active=True,
            must_change_password=False,
        )
        stf2.set_password("StaffTwo123")
        db.session.add(stf2)
        db.session.flush()
        db.session.add(
            Staff(
                user_id=stf2.id,
                staff_code="STF-0002",
                full_name="Second Staff",
                contact_number="9876500002",
                email="stf2@institute.local",
            )
        )
        db.session.commit()

    assert _login(client, "stf-0001", "StaffPass123").status_code == 200
    headers = _csrf_headers(client)

    stds = client.get("/api/staff/standards")
    assert stds.status_code == 200
    assert len(stds.get_json()["standards"]) == 1

    batches = client.get("/api/staff/batches")
    assert batches.status_code == 200
    assert batches.get_json()["batches"][0]["id"] == batch_id

    roster = client.get(f"/api/staff/batches/{batch_id}/roster")
    assert roster.status_code == 200
    roster_ids = {s["id"] for s in roster.get_json()["students"]}
    assert stu1_id in roster_ids

    today_str = date.today().isoformat()
    tomorrow_str = (date.today() + timedelta(days=1)).isoformat()

    # Future date rejected
    fut = client.post(
        "/api/staff/sessions",
        headers=headers,
        json={
            "batch_id": batch_id,
            "session_date": tomorrow_str,
            "label": "Morning",
            "records": [{"student_id": stu1_id, "status": "present"}],
        },
    )
    assert fut.status_code == 422

    # Duplicate student_id in payload rejected
    dup_stu = client.post(
        "/api/staff/sessions",
        headers=headers,
        json={
            "batch_id": batch_id,
            "session_date": today_str,
            "label": "Morning",
            "records": [
                {"student_id": stu1_id, "status": "present"},
                {"student_id": stu1_id, "status": "absent"},
            ],
        },
    )
    assert dup_stu.status_code == 422

    # Create session in one transaction
    create_resp = client.post(
        "/api/staff/sessions",
        headers=headers,
        json={
            "batch_id": batch_id,
            "session_date": today_str,
            "label": "Morning",
            "records": [
                {"student_id": stu1_id, "status": "present"},
                {"student_id": stu3_id, "status": "absent"},
            ],
        },
    )
    assert create_resp.status_code == 201
    created = create_resp.get_json()
    assert created["created"] is True
    session_id = created["session"]["id"]
    assert created["session"]["counts"] == {"total": 2, "present": 1, "absent": 1, "late": 0}

    # Saving the same session again (case-insensitive label) updates it instead of duplicating
    upsert_resp = client.post(
        "/api/staff/sessions",
        headers=headers,
        json={
            "batch_id": batch_id,
            "session_date": today_str,
            "label": "morning",
            "records": [
                {"student_id": stu1_id, "status": "late"},
                {"student_id": stu3_id, "status": "present"},
            ],
        },
    )
    assert upsert_resp.status_code == 200
    assert upsert_resp.get_json()["created"] is False
    assert upsert_resp.get_json()["session"]["id"] == session_id
    assert upsert_resp.get_json()["session"]["counts"] == {
        "total": 2,
        "present": 1,
        "absent": 0,
        "late": 1,
    }

    # Second staff member can open and update the session via PUT
    stf2_client = app.test_client()
    assert _login(stf2_client, "stf-0002", "StaffTwo123").status_code == 200
    stf2_headers = _csrf_headers(stf2_client)
    assert stf2_client.get(f"/api/staff/sessions/{session_id}").status_code == 200
    put_resp = stf2_client.put(
        f"/api/staff/sessions/{session_id}",
        headers=stf2_headers,
        json={
            "session_date": today_str,
            "label": "Morning",
            "records": [
                {"student_id": stu1_id, "status": "absent"},
                {"student_id": stu3_id, "status": "present"},
            ],
        },
    )
    assert put_resp.status_code == 200

    # Verify change_history recorded create + 2 updates for class_session
    with app.app_context():
        hist = (
            db.session.execute(
                sa.select(ChangeHistory)
                .where(
                    ChangeHistory.entity_type == "class_session",
                    ChangeHistory.entity_id == uuid.UUID(session_id),
                )
                .order_by(ChangeHistory.changed_at.asc())
            )
            .scalars()
            .all()
        )
        assert [h.action for h in hist] == ["create", "update", "update"]

    # Student views ONLY own attendance even if passing another student's ID in query
    stu_client = app.test_client()
    assert _login(stu_client, "stu-0001", "StudentPass123").status_code == 200
    for period in ("week", "month"):
        att_resp = stu_client.get(
            f"/api/student/attendance?period={period}&date={today_str}&student_id={stu3_id}"
        )
        assert att_resp.status_code == 200
        data = att_resp.get_json()
        assert len(data["records"]) == 1
        assert data["records"][0]["status"] == "absent"
        assert data["summary"]["absent"] == 1
        assert data["summary"]["attendance_percentage"] == 0.0


def test_request_timing_header_and_dev_logging(tmp_path, caplog):
    from app import create_app

    db_file = tmp_path / "timing.db"
    dev_app = create_app(
        "testing",
        test_config={
            "SQLALCHEMY_DATABASE_URI": f"sqlite:///{db_file}",
            "LOG_REQUEST_DURATION": True,
        },
    )
    with dev_app.app_context():
        db.create_all()
        c = dev_app.test_client()
        with caplog.at_level(logging.INFO):
            r = c.get("/api/health")
        assert r.status_code == 200
        assert "X-Response-Time-Ms" in r.headers
        assert any("/api/health" in rec.message and "ms" in rec.message for rec in caplog.records)
        db.session.remove()
        db.drop_all()
        db.engine.dispose()


def test_export_sql_and_new_attendance_queries(app, tmp_path):
    runner = app.test_cli_runner()
    out_dir = tmp_path / "schema_export"
    res = runner.invoke(args=["export-sql", "--output-dir", str(out_dir)])
    assert res.exit_code == 0, res.output

    exported = {p.name for p in out_dir.glob("*.sql")}
    assert "class_sessions.sql" in exported
    assert "attendance_records.sql" in exported

    queries_dir = pathlib.Path(__file__).resolve().parents[1] / "database" / "queries"
    db_path = app.config["SQLALCHEMY_DATABASE_URI"].replace("sqlite:///", "")
    con = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
    try:
        for q_name in ("class_sessions.sql", "attendance_records.sql"):
            sql = (queries_dir / q_name).read_text(encoding="utf-8")
            assert "password_hash" not in sql.lower()
            con.execute(sql).fetchall()
    finally:
        con.close()
