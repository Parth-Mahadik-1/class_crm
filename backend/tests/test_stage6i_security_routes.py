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


def test_drilldown_endpoints_role_matrix_and_mismatched_ids(app, client, seed_users):
    with app.app_context():
        std1 = db.session.execute(
            sa.select(Standard).where(Standard.name == "10th")
        ).scalar_one()
        b1 = db.session.execute(
            sa.select(Batch).where(Batch.standard_id == std1.id, Batch.name == "Morning")
        ).scalar_one()

        std2 = Standard(name="12th")
        db.session.add(std2)
        db.session.flush()
        b2 = Batch(name="Evening", standard_id=std2.id)
        db.session.add(b2)
        db.session.commit()

        std1_id, std2_id = str(std1.id), str(std2.id)
        b1_id, b2_id = str(b1.id), str(b2.id)

    unknown_uuid = str(uuid.uuid4())

    protected_staff_or_admin = [
        "/api/staff/standards",
        f"/api/staff/batches?standard_id={std1_id}",
        f"/api/staff/marking-sheet?standard_id={std1_id}&batch_id={b1_id}",
        f"/api/staff/register?standard_id={std1_id}&batch_id={b1_id}",
        f"/api/staff/register/export?standard_id={std1_id}&batch_id={b1_id}&year=2026&month=12",
    ]
    admin_only = [
        "/api/admin/standards",
        f"/api/admin/batches?standard_id={std1_id}",
        f"/api/admin/students?standard_id={std1_id}&batch_id={b1_id}",
    ]

    # 1. Signed-out -> 401
    for path in protected_staff_or_admin + admin_only + ["/api/student/attendance"]:
        assert client.get(path).status_code == 401

    # 2. Student -> 403 on all staff/admin endpoints, 200 on own attendance
    assert _login(client, "stu-0001", "StudentPass123").status_code == 200
    for path in protected_staff_or_admin + admin_only:
        assert client.get(path).status_code == 403
    assert client.get("/api/student/attendance?period=month&date=2026-12-15").status_code == 200

    # 3. Staff -> 403 on admin & student endpoints, 200/404 on staff drill-down endpoints
    assert _login(client, "stf-0001", "StaffPass123").status_code == 200
    for path in admin_only + ["/api/student/attendance"]:
        assert client.get(path).status_code == 403
    assert client.get("/api/staff/standards").status_code == 200
    assert client.get(f"/api/staff/batches?standard_id={std1_id}").status_code == 200
    assert client.get(f"/api/staff/register?standard_id={std1_id}&batch_id={b1_id}").status_code == 200

    # Invalid & mismatched standard/batch IDs as Staff -> 422 / 404
    assert client.get("/api/staff/batches?standard_id=not-a-uuid").status_code == 422
    assert client.get(f"/api/staff/batches?standard_id={unknown_uuid}").status_code == 404
    assert client.get("/api/staff/register?standard_id=bad&batch_id=bad").status_code == 422
    assert (
        client.get(f"/api/staff/register?standard_id={std2_id}&batch_id={b1_id}").status_code
        == 404
    )
    assert (
        client.get(
            f"/api/staff/register/export?standard_id={std2_id}&batch_id={b1_id}&year=2026&month=12"
        ).status_code
        == 422
    )
    assert (
        client.get(f"/api/staff/marking-sheet?standard_id={std2_id}&batch_id={b1_id}").status_code
        == 404
    )

    # 4. Admin -> 200 on admin + marking/register endpoints, 403 on student & staff dashboard
    assert _login(client, "admin01", "AdminPass123").status_code == 200
    assert client.get("/api/student/attendance").status_code == 403
    assert client.get("/api/staff/dashboard").status_code == 403
    assert client.get(f"/api/admin/students?standard_id={std1_id}&batch_id={b1_id}").status_code == 200
    assert client.get(f"/api/staff/register?standard_id={std1_id}&batch_id={b1_id}").status_code == 200

    # Invalid & mismatched IDs on /api/admin/students -> 422 / 404
    assert client.get("/api/admin/students?standard_id=not-a-uuid").status_code == 422
    assert client.get(f"/api/admin/students?standard_id={unknown_uuid}").status_code == 404
    assert client.get(f"/api/admin/students?batch_id={unknown_uuid}").status_code == 404
    assert client.get(f"/api/admin/students?standard_id={std2_id}&batch_id={b1_id}").status_code == 404
    assert client.get(f"/api/admin/students?standard_id={std1_id}&batch_id={b2_id}").status_code == 404
