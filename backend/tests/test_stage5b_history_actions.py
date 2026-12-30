import uuid
import sqlalchemy as sa

from app.extensions import db
from app.models import ChangeHistory


def _login(client, login_id: str, password: str):
    return client.post(
        "/api/auth/login",
        json={"login_id": login_id, "password": password},
    )


def _csrf_headers(client) -> dict[str, str]:
    cookie = client.get_cookie("csrf_access_token", domain="localhost")
    return {"X-CSRF-TOKEN": cookie.value} if cookie else {}


def test_student_history_and_undo_flow(app, client, seed_users):
    assert _login(client, "admin01", "AdminPass123").status_code == 200
    headers = _csrf_headers(client)

    s1 = client.post("/api/admin/standards", headers=headers, json={"name": "10th B"}).get_json()["standard"]
    b1 = client.post("/api/admin/batches", headers=headers, json={"name": "Alpha", "standard_id": s1["id"]}).get_json()["batch"]

    # Create student
    c_resp = client.post(
        "/api/admin/students",
        headers=headers,
        json={
            "full_name": "Neha Joshi",
            "contact_number": "9800011122",
            "standard_id": s1["id"],
            "batch_id": b1["id"],
            "generate_password": False,
            "password": "CustomTemp1",
            "confirm_password": "CustomTemp1",
        },
    )
    assert c_resp.status_code == 201
    stu = c_resp.get_json()["student"]

    # Update student
    u_resp = client.put(
        f"/api/admin/students/{stu['id']}",
        headers=headers,
        json={
            "student_code": stu["student_code"],
            "login_id": "neha.updated",
            "full_name": "Neha K. Joshi",
            "contact_number": "9800011199",
            "standard_id": s1["id"],
            "batch_id": b1["id"],
            "is_active": True,
        },
    )
    assert u_resp.status_code == 200
    assert u_resp.get_json()["student"]["login_id"] == "neha.updated"

    # Deactivate student
    d_resp = client.patch(
        f"/api/admin/students/{stu['id']}/status",
        headers=headers,
        json={"is_active": False},
    )
    assert d_resp.status_code == 200

    # History has create, update, deactivate and NEVER contains passwords or hashes
    hist_resp = client.get(f"/api/admin/students/{stu['id']}/history")
    assert hist_resp.status_code == 200
    history = hist_resp.get_json()["history"]
    assert [h["action"] for h in history] == ["deactivate", "update", "create"]
    raw_text = hist_resp.get_data(as_text=True)
    assert "CustomTemp1" not in raw_text
    assert "password_hash" not in raw_text

    # Undo deactivate -> reactivates and records new 'undo' entry
    undo1 = client.post(f"/api/admin/students/{stu['id']}/undo", headers=headers)
    assert undo1.status_code == 200
    assert undo1.get_json()["student"]["is_active"] is True

    hist_after = client.get(f"/api/admin/students/{stu['id']}/history").get_json()["history"]
    assert hist_after[0]["action"] == "undo"


def test_staff_history_and_undo_flow(client, seed_users):
    assert _login(client, "admin01", "AdminPass123").status_code == 200
    headers = _csrf_headers(client)

    c_resp = client.post(
        "/api/admin/staff",
        headers=headers,
        json={
            "full_name": "Karan Patel",
            "contact_number": "9812345670",
            "email": "karan@institute.local",
            "designation": "Math Faculty",
        },
    )
    assert c_resp.status_code == 201
    stf = c_resp.get_json()["staff"]

    u_resp = client.put(
        f"/api/admin/staff/{stf['id']}",
        headers=headers,
        json={
            "staff_code": stf["staff_code"],
            "login_id": stf["login_id"],
            "full_name": "Karan R. Patel",
            "contact_number": "9812345679",
            "email": "karan@institute.local",
            "designation": "Lead Math Faculty",
            "is_active": True,
        },
    )
    assert u_resp.status_code == 200

    undo_resp = client.post(f"/api/admin/staff/{stf['id']}/undo", headers=headers)
    assert undo_resp.status_code == 200
    reverted = undo_resp.get_json()["staff"]
    assert reverted["full_name"] == "Karan Patel"
    assert reverted["designation"] == "Math Faculty"

    history = client.get(f"/api/admin/staff/{stf['id']}/history").get_json()["history"]
    assert [h["action"] for h in history] == ["undo", "update", "create"]


def test_standards_and_batches_edit_status_delete_move_block_and_undo(app, client, seed_users):
    assert _login(client, "admin01", "AdminPass123").status_code == 200
    headers = _csrf_headers(client)

    # Create two standards and batches
    s1 = client.post("/api/admin/standards", headers=headers, json={"name": "Std A"}).get_json()["standard"]
    s2 = client.post("/api/admin/standards", headers=headers, json={"name": "Std B"}).get_json()["standard"]
    s_unused = client.post("/api/admin/standards", headers=headers, json={"name": "Unused Std"}).get_json()["standard"]

    b1 = client.post("/api/admin/batches", headers=headers, json={"name": "Batch 1", "standard_id": s1["id"]}).get_json()["batch"]
    b_unused = client.post("/api/admin/batches", headers=headers, json={"name": "Unused Batch", "standard_id": s1["id"]}).get_json()["batch"]

    # Add student to s1 / b1
    stu = client.post(
        "/api/admin/students",
        headers=headers,
        json={
            "full_name": "Student One",
            "contact_number": "9811111111",
            "standard_id": s1["id"],
            "batch_id": b1["id"],
        },
    ).get_json()["student"]

    # Cannot delete used standard or used batch
    assert client.delete(f"/api/admin/standards/{s1['id']}", headers=headers).status_code == 409
    assert client.delete(f"/api/admin/batches/{b1['id']}", headers=headers).status_code == 409

    # Can delete unused batch and unused standard (and recorded in change_history)
    assert client.delete(f"/api/admin/batches/{b_unused['id']}", headers=headers).status_code == 200
    assert client.delete(f"/api/admin/standards/{s_unused['id']}", headers=headers).status_code == 200
    with app.app_context():
        del_entries = db.session.execute(
            sa.select(ChangeHistory).where(ChangeHistory.action == "delete")
        ).scalars().all()
        assert len(del_entries) == 2

    # Cannot move batch with students to another standard
    move_err = client.put(
        f"/api/admin/batches/{b1['id']}",
        headers=headers,
        json={"name": "Batch 1", "standard_id": s2["id"], "is_active": True},
    )
    assert move_err.status_code == 409

    # Edit standard & undo
    edit_std = client.put(
        f"/api/admin/standards/{s1['id']}",
        headers=headers,
        json={"name": "Std A Revised", "is_active": True},
    )
    assert edit_std.status_code == 200
    assert edit_std.get_json()["standard"]["name"] == "Std A Revised"

    undo_std = client.post(f"/api/admin/standards/{s1['id']}/undo", headers=headers)
    assert undo_std.status_code == 200
    assert undo_std.get_json()["standard"]["name"] == "Std A"

    # Deactivate batch -> cannot assign to NEW student, existing student keeps it
    deact_b = client.patch(
        f"/api/admin/batches/{b1['id']}/status",
        headers=headers,
        json={"is_active": False},
    )
    assert deact_b.status_code == 200

    new_stu_err = client.post(
        "/api/admin/students",
        headers=headers,
        json={
            "full_name": "New Student",
            "contact_number": "9811111112",
            "standard_id": s1["id"],
            "batch_id": b1["id"],
        },
    )
    assert new_stu_err.status_code == 422

    # Existing student can still be edited keeping their existing inactive batch
    edit_existing = client.put(
        f"/api/admin/students/{stu['id']}",
        headers=headers,
        json={
            "student_code": stu["student_code"],
            "login_id": stu["login_id"],
            "full_name": "Student One Updated",
            "contact_number": "9811111111",
            "standard_id": s1["id"],
            "batch_id": b1["id"],
            "is_active": True,
        },
    )
    assert edit_existing.status_code == 200


def test_export_sql_cli_and_read_only_queries(app, tmp_path):
    import pathlib
    import sqlite3

    runner = app.test_cli_runner()
    out_dir = tmp_path / "schema_export"
    res = runner.invoke(args=["export-sql", "--output-dir", str(out_dir)])
    assert res.exit_code == 0, res.output

    exported_files = {p.name for p in out_dir.glob("*.sql")}
    assert {
        "admin_profiles.sql",
        "attendance_records.sql",
        "batches.sql",
        "change_history.sql",
        "class_sessions.sql",
        "notifications.sql",
        "staff.sql",
        "standards.sql",
        "students.sql",
        "users.sql",
    }.issubset(exported_files)

    queries_dir = pathlib.Path(__file__).resolve().parents[1] / "database" / "queries"
    db_path = app.config["SQLALCHEMY_DATABASE_URI"].replace("sqlite:///", "")
    con = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
    try:
        for qf in sorted(queries_dir.glob("*.sql")):
            sql = qf.read_text(encoding="utf-8")
            assert "password_hash" not in sql.lower()
            assert sql.strip().lower().startswith("--") or sql.strip().lower().startswith("select")
            con.execute(sql).fetchall()
    finally:
        con.close()
