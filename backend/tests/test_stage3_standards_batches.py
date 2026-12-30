import uuid

from app.extensions import db
from app.models import AdminProfile, User


def _login(client, login_id: str, password: str):
    return client.post(
        "/api/auth/login",
        json={"login_id": login_id, "password": password},
    )


def _csrf_headers(client) -> dict[str, str]:
    cookie = client.get_cookie("csrf_access_token", domain="localhost")
    return {"X-CSRF-TOKEN": cookie.value} if cookie else {}


def test_standards_and_batches_require_auth_401(client):
    assert client.get("/api/admin/standards").status_code == 401
    assert client.post("/api/admin/standards", json={"name": "11th"}).status_code == 401
    assert client.get("/api/admin/batches").status_code == 401
    assert (
        client.post(
            "/api/admin/batches",
            json={"name": "Morning", "standard_id": str(uuid.uuid4())},
        ).status_code
        == 401
    )


def test_non_admins_get_403_on_standards_and_batches(client, seed_users):
    for login_id, password in (("stu-0001", "StudentPass123"), ("stf-0001", "StaffPass123")):
        assert _login(client, login_id, password).status_code == 200
        headers = _csrf_headers(client)

        assert client.get("/api/admin/standards").status_code == 403
        assert (
            client.post("/api/admin/standards", headers=headers, json={"name": "11th"}).status_code
            == 403
        )
        assert client.get("/api/admin/batches").status_code == 403
        assert (
            client.post(
                "/api/admin/batches",
                headers=headers,
                json={"name": "Morning", "standard_id": str(uuid.uuid4())},
            ).status_code
            == 403
        )
        client.post("/api/auth/logout")


def test_admin_pending_password_change_blocked_on_standards_and_batches(app, client):
    with app.app_context():
        pending_admin = User(
            login_id="admin-pending",
            role="admin",
            is_active=True,
            must_change_password=True,
        )
        pending_admin.set_password("TempAdmin123")
        db.session.add(pending_admin)
        db.session.flush()
        db.session.add(AdminProfile(user_id=pending_admin.id, full_name="Pending Admin"))
        db.session.commit()

    assert _login(client, "admin-pending", "TempAdmin123").status_code == 200
    resp = client.get("/api/admin/standards")
    assert resp.status_code == 403
    assert resp.get_json()["error"]["code"] == "PASSWORD_CHANGE_REQUIRED"


def test_csrf_required_for_creating_standard_and_batch(client, seed_users):
    assert _login(client, "admin01", "AdminPass123").status_code == 200
    assert client.post("/api/admin/standards", json={"name": "9th"}).status_code == 401
    assert (
        client.post(
            "/api/admin/batches",
            json={"name": "Evening", "standard_id": str(uuid.uuid4())},
        ).status_code
        == 401
    )


def test_admin_create_list_filter_and_duplicate_checks(client, seed_users):
    assert _login(client, "admin01", "AdminPass123").status_code == 200
    headers = _csrf_headers(client)

    # 1. Create standard 11th Science
    s_resp = client.post(
        "/api/admin/standards",
        headers=headers,
        json={"name": "  11th   Science  "},
    )
    assert s_resp.status_code == 201
    std_11 = s_resp.get_json()["standard"]
    assert std_11["name"] == "11th Science"
    assert std_11["is_active"] is True

    # 2. Duplicate standard rejected (case & whitespace insensitive)
    dup_s = client.post(
        "/api/admin/standards",
        headers=headers,
        json={"name": "11th science"},
    )
    assert dup_s.status_code == 409

    # 3. Create another standard 12th Science
    s2_resp = client.post(
        "/api/admin/standards",
        headers=headers,
        json={"name": "12th Science"},
    )
    assert s2_resp.status_code == 201
    std_12 = s2_resp.get_json()["standard"]

    # 4. Create batch under 11th Science
    b1_resp = client.post(
        "/api/admin/batches",
        headers=headers,
        json={"name": "Morning A", "standard_id": std_11["id"]},
    )
    assert b1_resp.status_code == 201
    batch_1 = b1_resp.get_json()["batch"]
    assert batch_1["standard_name"] == "11th Science"

    # 5. Duplicate batch under same standard rejected
    dup_b = client.post(
        "/api/admin/batches",
        headers=headers,
        json={"name": "morning a", "standard_id": std_11["id"]},
    )
    assert dup_b.status_code == 409

    # 6. Same batch name allowed under different standard
    b2_resp = client.post(
        "/api/admin/batches",
        headers=headers,
        json={"name": "Morning A", "standard_id": std_12["id"]},
    )
    assert b2_resp.status_code == 201

    # 7. Non-existent standard rejected with 404; invalid UUID rejected with 422
    assert (
        client.post(
            "/api/admin/batches",
            headers=headers,
            json={"name": "Night", "standard_id": str(uuid.uuid4())},
        ).status_code
        == 404
    )
    assert (
        client.post(
            "/api/admin/batches",
            headers=headers,
            json={"name": "Night", "standard_id": "not-a-uuid"},
        ).status_code
        == 422
    )

    # 8. List batches filtered by standard_id
    filtered = client.get(f"/api/admin/batches?standard_id={std_11['id']}")
    assert filtered.status_code == 200
    batches = filtered.get_json()["batches"]
    assert len(batches) == 1
    assert batches[0]["id"] == batch_1["id"]

    assert client.get("/api/admin/batches?standard_id=invalid").status_code == 422

    # 9. Standards list includes batches_count
    list_std = client.get("/api/admin/standards")
    assert list_std.status_code == 200
    by_name = {s["name"]: s for s in list_std.get_json()["standards"]}
    assert by_name["11th Science"]["batches_count"] == 1
    assert by_name["12th Science"]["batches_count"] == 1
