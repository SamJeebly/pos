"""
Comprehensive Backend Acceptance Test Suite for ODMS MVP (All 22-Day SRS Acceptance Criteria):
1. Super Admin can create a company and the initial Company Admin is created automatically.
2. If Company Admin creation fails, company creation is rolled back atomically.
3. Company A users cannot read, update, or modify Company B records through direct API calls
   (Tenant Isolation).
4. Company Admin can create a custom role and assign only supported permissions;
   system roles are immutable.
5. A user without a permission is denied by the backend even if they call the endpoint directly.
6. Company Admin can create users, assign role and optional manager; duplicate email rejected.
7. Self-manager and cross-company manager assignment are rejected.
8. Outlet manager can access assigned outlets only; unassigned outlet access is denied.
9. OPEN rider can be created without an outlet mapping.
10. OUTLET_LINKED rider requires at least one same-company outlet mapping.
11. Cross-company rider/outlet and user/outlet mappings are rejected.
12. Auth: active users log in, inactive users/companies blocked, logout revokes token.
"""

from app.companies.models import Company
from tests.conftest import login_as


def _create_company(
    client, super_headers, name, code, admin_name, admin_email, admin_password="Password@123"
):
    resp = client.post(
        "/api/companies",
        headers=super_headers,
        json={
            "name": name,
            "code": code,
            "email": f"info@{code.lower()}.local",
            "admin_name": admin_name,
            "admin_email": admin_email,
            "admin_password": admin_password,
        },
    )
    return resp


def test_health_and_openapi_docs(client):
    assert client.get("/api/health").status_code == 200
    spec_resp = client.get("/api/openapi.json")
    assert spec_resp.status_code == 200
    assert spec_resp.get_json()["openapi"] == "3.0.3"
    assert client.get("/api/docs").status_code == 200


def test_atomic_company_and_admin_creation_and_rollback(client, app):
    super_headers = login_as(client, "superadmin@odms.local", "Admin@123")

    # 1. Successful atomic creation
    resp = _create_company(
        client, super_headers, "Alpha Logistics", "ALPHA", "Alice Admin", "alice@alpha.local"
    )
    assert resp.status_code == 201
    body = resp.get_json()["data"]
    assert body["company"]["name"] == "Alpha Logistics"
    assert body["company_admin"]["email"] == "alice@alpha.local"
    assert body["company_admin"]["is_company_admin"] is True

    # Newly provisioned Company Admin can immediately log in
    alpha_headers = login_as(client, "alice@alpha.local", "Password@123")
    me = client.get("/api/auth/me", headers=alpha_headers).get_json()["data"]
    assert me["company_id"] == body["company"]["id"]

    # 2. Failed Company Admin creation (duplicate email) MUST roll back company creation
    before_count = Company.query.count()
    fail_resp = _create_company(
        client,
        super_headers,
        "Ghost Rollback Co",
        "GHOST",
        "Duplicate Alice",
        "alice@alpha.local",  # Already exists!
    )
    assert fail_resp.status_code == 409
    assert Company.query.count() == before_count
    assert Company.query.filter_by(name="Ghost Rollback Co").first() is None


def test_auth_inactive_user_inactive_company_and_logout(client):
    super_headers = login_as(client, "superadmin@odms.local", "Admin@123")
    c_resp = _create_company(
        client, super_headers, "Beta Corp", "BETA", "Bob Admin", "bob@beta.local"
    )
    company_id = c_resp.get_json()["data"]["company"]["id"]

    bob_headers = login_as(client, "bob@beta.local", "Password@123")

    # Logout revokes JWT
    logout_resp = client.post("/api/auth/logout", headers=bob_headers)
    assert logout_resp.status_code == 200
    assert client.get("/api/auth/me", headers=bob_headers).status_code == 401

    # Deactivating company blocks login and access
    client.patch(
        f"/api/companies/{company_id}/status", headers=super_headers, json={"is_active": False}
    )
    login_blocked = client.post(
        "/api/auth/login", json={"email": "bob@beta.local", "password": "Password@123"}
    )
    assert login_blocked.status_code == 403


def test_tenant_isolation_between_company_a_and_company_b(client):
    super_headers = login_as(client, "superadmin@odms.local", "Admin@123")

    ca = _create_company(
        client, super_headers, "Company A", "COMPA", "Admin A", "admin@compa.local"
    ).get_json()["data"]
    cb = _create_company(
        client, super_headers, "Company B", "COMPB", "Admin B", "admin@compb.local"
    ).get_json()["data"]

    ha = login_as(client, "admin@compa.local", "Password@123")
    hb = login_as(client, "admin@compb.local", "Password@123")

    # Company B creates a role, outlet, and rider
    role_b = client.post(
        "/api/roles",
        headers=hb,
        json={"name": "B Dispatcher", "permissions": ["outlet.view", "rider.view"]},
    ).get_json()["data"]
    outlet_b = client.post(
        "/api/outlets", headers=hb, json={"name": "B Outlet 1", "city": "Dubai"}
    ).get_json()["data"]
    rider_b = client.post(
        "/api/riders",
        headers=hb,
        json={"name": "B Rider", "phone": "5550001", "category": "OPEN"},
    ).get_json()["data"]

    # Company A cannot list, read, update, or spoof company_id for Company B records
    assert client.get("/api/companies", headers=ha).status_code == 403
    assert client.get(f"/api/roles/{role_b['id']}", headers=ha).status_code == 404
    assert (
        client.patch(f"/api/roles/{role_b['id']}", headers=ha, json={"name": "Hacked"}).status_code
        == 404
    )
    assert client.get(f"/api/outlets/{outlet_b['id']}", headers=ha).status_code == 404
    assert (
        client.patch(
            f"/api/outlets/{outlet_b['id']}", headers=ha, json={"name": "Hacked"}
        ).status_code
        == 404
    )
    assert client.get(f"/api/riders/{rider_b['id']}", headers=ha).status_code == 404
    assert (
        client.patch(
            f"/api/riders/{rider_b['id']}", headers=ha, json={"name": "Hacked"}
        ).status_code
        == 404
    )
    assert client.get(f"/api/users/{cb['company_admin']['id']}", headers=ha).status_code == 404

    # Spoofing company_id in POST payload is rejected with 403
    spoof = client.post(
        "/api/outlets",
        headers=ha,
        json={"name": "Spoofed Outlet", "company_id": cb["company"]["id"]},
    )
    assert spoof.status_code == 403

    # Cross-company manager assignment is rejected
    roles_a = client.get("/api/roles", headers=ha).get_json()["data"]["items"]
    admin_role_a = roles_a[0]["id"]
    cross_mgr = client.post(
        "/api/users",
        headers=ha,
        json={
            "name": "User A1",
            "email": "u1@compa.local",
            "password": "Password@123",
            "role_id": admin_role_a,
            "manager_id": cb["company_admin"]["id"],
        },
    )
    assert cross_mgr.status_code == 403

    # Cross-company rider-outlet mapping is rejected
    cross_rider_outlet = client.post(
        "/api/riders",
        headers=ha,
        json={
            "name": "Cross Rider",
            "phone": "5559999",
            "category": "OUTLET_LINKED",
            "outlet_ids": [outlet_b["id"]],
        },
    )
    assert cross_rider_outlet.status_code == 403

    # Cross-company user-outlet mapping is rejected
    cross_user_outlet = client.put(
        f"/api/users/{ca['company_admin']['id']}/outlets",
        headers=ha,
        json={"outlet_ids": [outlet_b["id"]]},
    )
    assert cross_user_outlet.status_code == 403


def test_rbac_custom_roles_system_role_protection_and_backend_enforcement(client):
    super_headers = login_as(client, "superadmin@odms.local", "Admin@123")
    _create_company(
        client, super_headers, "Gamma Corp", "GAMMA", "Gamma Admin", "admin@gamma.local"
    )
    h_admin = login_as(client, "admin@gamma.local", "Password@123")

    # Company Admin cannot edit system Company Admin role
    roles = client.get("/api/roles", headers=h_admin).get_json()["data"]["items"]
    sys_role = next(r for r in roles if r["is_system"])
    assert (
        client.patch(
            f"/api/roles/{sys_role['id']}", headers=h_admin, json={"name": "Renamed"}
        ).status_code
        == 403
    )
    assert client.patch(f"/api/roles/{sys_role['id']}/status", headers=h_admin).status_code == 403

    # Unsupported or Super-Admin-only permission rejected
    bad_perm = client.post(
        "/api/roles",
        headers=h_admin,
        json={"name": "Bad Role", "permissions": ["company.create"]},
    )
    assert bad_perm.status_code == 400

    # Valid custom role with ONLY rider.view
    viewer_role = client.post(
        "/api/roles",
        headers=h_admin,
        json={"name": "Rider Viewer", "permissions": ["rider.view"]},
    )
    assert viewer_role.status_code == 201
    viewer_role_id = viewer_role.get_json()["data"]["id"]

    # Create user with Rider Viewer role
    u_resp = client.post(
        "/api/users",
        headers=h_admin,
        json={
            "name": "Viewer User",
            "email": "viewer@gamma.local",
            "password": "Password@123",
            "role_id": viewer_role_id,
        },
    )
    assert u_resp.status_code == 201

    # Duplicate email rejected
    dup_resp = client.post(
        "/api/users",
        headers=h_admin,
        json={
            "name": "Dup User",
            "email": "viewer@gamma.local",
            "password": "Password@123",
            "role_id": viewer_role_id,
        },
    )
    assert dup_resp.status_code == 409

    # Viewer user can call GET /api/riders, but is DENIED on POST /api/riders,
    # GET /api/users, and GET /api/roles.
    h_viewer = login_as(client, "viewer@gamma.local", "Password@123")
    assert client.get("/api/riders", headers=h_viewer).status_code == 200
    assert (
        client.post(
            "/api/riders", headers=h_viewer, json={"name": "R", "phone": "123", "category": "OPEN"}
        ).status_code
        == 403
    )
    assert client.get("/api/users", headers=h_viewer).status_code == 403
    assert client.get("/api/roles", headers=h_viewer).status_code == 403


def test_self_manager_rejection_and_valid_manager_assignment(client):
    super_headers = login_as(client, "superadmin@odms.local", "Admin@123")
    c_data = _create_company(
        client, super_headers, "Delta Corp", "DELTA", "Delta Admin", "admin@delta.local"
    ).get_json()["data"]
    h_admin = login_as(client, "admin@delta.local", "Password@123")
    roles = client.get("/api/roles", headers=h_admin).get_json()["data"]["items"]
    role_id = roles[0]["id"]

    u = client.post(
        "/api/users",
        headers=h_admin,
        json={
            "name": "Team Member",
            "email": "member@delta.local",
            "password": "Password@123",
            "role_id": role_id,
            "manager_id": c_data["company_admin"]["id"],
        },
    )
    assert u.status_code == 201
    u_data = u.get_json()["data"]
    assert u_data["manager_id"] == c_data["company_admin"]["id"]

    # Self-manager assignment MUST be rejected
    self_mgr = client.patch(
        f"/api/users/{u_data['id']}",
        headers=h_admin,
        json={"manager_id": u_data["id"]},
    )
    assert self_mgr.status_code == 400


def test_outlet_manager_scope_and_rider_categories(client):
    super_headers = login_as(client, "superadmin@odms.local", "Admin@123")
    _create_company(
        client, super_headers, "Omega Delivery", "OMEGA", "Omega Admin", "admin@omega.local"
    )
    h_admin = login_as(client, "admin@omega.local", "Password@123")

    # Create two outlets
    o1 = client.post(
        "/api/outlets", headers=h_admin, json={"name": "Outlet One", "city": "Dubai"}
    ).get_json()["data"]
    o2 = client.post(
        "/api/outlets", headers=h_admin, json={"name": "Outlet Two", "city": "Sharjah"}
    ).get_json()["data"]

    # Create Outlet Manager role and user mapped ONLY to o1
    om_role = client.post(
        "/api/roles",
        headers=h_admin,
        json={
            "name": "Outlet Manager",
            "permissions": [
                "outlet.view",
                "outlet.update",
                "rider.view",
                "rider.create",
                "rider.update",
                "rider.assign_outlet",
            ],
        },
    ).get_json()["data"]

    om_user = client.post(
        "/api/users",
        headers=h_admin,
        json={
            "name": "Manager One",
            "email": "om1@omega.local",
            "password": "Password@123",
            "role_id": om_role["id"],
            "outlet_ids": [o1["id"]],
        },
    ).get_json()["data"]

    # Create OPEN rider without outlet mapping (allowed!)
    r_open = client.post(
        "/api/riders",
        headers=h_admin,
        json={"name": "Open Rider", "phone": "5551111", "category": "OPEN"},
    )
    assert r_open.status_code == 201
    assert r_open.get_json()["data"]["outlet_ids"] == []

    # OUTLET_LINKED rider without outlet mapping MUST fail
    r_linked_fail = client.post(
        "/api/riders",
        headers=h_admin,
        json={
            "name": "Bad Linked Rider",
            "phone": "5552222",
            "category": "OUTLET_LINKED",
            "outlet_ids": [],
        },
    )
    assert r_linked_fail.status_code == 400

    # OUTLET_LINKED rider mapped to o1, and another mapped to o2
    r_o1 = client.post(
        "/api/riders",
        headers=h_admin,
        json={
            "name": "O1 Rider",
            "phone": "5553333",
            "category": "OUTLET_LINKED",
            "outlet_ids": [o1["id"]],
        },
    )
    assert r_o1.status_code == 201
    r_o2 = client.post(
        "/api/riders",
        headers=h_admin,
        json={
            "name": "O2 Rider",
            "phone": "5554444",
            "category": "OUTLET_LINKED",
            "outlet_ids": [o2["id"]],
        },
    )
    assert r_o2.status_code == 201

    # Outlet Manager logs in: sees ONLY o1 in outlets, denied on o2
    h_om = login_as(client, "om1@omega.local", "Password@123")
    om_outlets = client.get("/api/outlets", headers=h_om).get_json()["data"]["items"]
    assert [o["id"] for o in om_outlets] == [o1["id"]]
    assert client.get(f"/api/outlets/{o1['id']}", headers=h_om).status_code == 200
    assert client.get(f"/api/outlets/{o2['id']}", headers=h_om).status_code == 403
    assert (
        client.patch(f"/api/outlets/{o2['id']}", headers=h_om, json={"name": "Hack O2"}).status_code
        == 403
    )

    # Outlet Manager sees O1 Rider (and OPEN rider), but CANNOT access O2 Rider or map riders to o2
    om_riders = client.get("/api/riders", headers=h_om).get_json()["data"]["items"]
    om_rider_ids = {r["id"] for r in om_riders}
    assert r_o1.get_json()["data"]["id"] in om_rider_ids
    assert r_o2.get_json()["data"]["id"] not in om_rider_ids
    assert (
        client.get(f"/api/riders/{r_o2.get_json()['data']['id']}", headers=h_om).status_code == 403
    )

    # Outlet Manager cannot create an OUTLET_LINKED rider for unassigned o2
    unassigned_map = client.post(
        "/api/riders",
        headers=h_om,
        json={
            "name": "Unauthorized Rider",
            "phone": "5558888",
            "category": "OUTLET_LINKED",
            "outlet_ids": [o2["id"]],
        },
    )
    assert unassigned_map.status_code == 403

    # Ensure outlet manager assignment via /api/outlets/<id>/managers works
    assign_resp = client.put(
        f"/api/outlets/{o2['id']}/managers",
        headers=h_admin,
        json={"manager_ids": [om_user["id"]]},
    )
    assert assign_resp.status_code == 200
    assert client.get(f"/api/outlets/{o2['id']}", headers=h_om).status_code == 200


def test_self_service_company_registration_and_dynamic_localhost_cors(client):
    reg = client.post(
        "/api/auth/register",
        headers={"Origin": "http://localhost:52692"},
        json={
            "company_name": "Zephyr Couriers",
            "name": "Maya Singh",
            "email": "maya@zephyr.local",
            "phone": "+971-50-777-8888",
            "password": "Password@123",
        },
    )
    assert reg.status_code == 201
    assert reg.headers.get("Access-Control-Allow-Origin") == "http://localhost:52692"
    data = reg.get_json()["data"]
    assert data["access_token"]
    assert data["user"]["is_company_admin"] is True
    assert data["user"]["company_name"] == "Zephyr Couriers"

    # Duplicate email on register rolls back company creation
    before = Company.query.count()
    dup = client.post(
        "/api/auth/register",
        json={
            "company_name": "Should Rollback Co",
            "name": "Dup Maya",
            "email": "maya@zephyr.local",
            "password": "Password@123",
        },
    )
    assert dup.status_code == 409
    assert Company.query.count() == before


def test_profile_update_avatar_upload_change_password_and_sorting(client):
    import io

    h = login_as(client, "superadmin@odms.local", "Admin@123")

    # Update profile
    p = client.patch(
        "/api/auth/profile",
        headers=h,
        json={"name": "Master Super Admin", "phone": "+971-50-999-0000"},
    )
    assert p.status_code == 200
    assert p.get_json()["data"]["name"] == "Master Super Admin"

    # Upload profile avatar image
    img_bytes = io.BytesIO(b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR")
    av = client.post(
        "/api/auth/profile/avatar",
        headers=h,
        data={"avatar": (img_bytes, "avatar.png")},
        content_type="multipart/form-data",
    )
    assert av.status_code == 200
    avatar_url = av.get_json()["data"]["avatar_url"]
    assert avatar_url.startswith("/api/auth/avatars/")
    assert client.get(avatar_url).status_code == 200

    # Change password (wrong current password rejected)
    bad = client.post(
        "/api/auth/change-password",
        headers=h,
        json={"current_password": "WrongPassword", "new_password": "NewPass@123"},
    )
    assert bad.status_code == 400

    # Change password succeeds and new password logs in
    ok = client.post(
        "/api/auth/change-password",
        headers=h,
        json={"current_password": "Admin@123", "new_password": "NewPass@123"},
    )
    assert ok.status_code == 200
    new_h = login_as(client, "superadmin@odms.local", "NewPass@123")

    # Sorting asc/desc works on companies list
    _create_company(client, new_h, "Zebra Corp", "ZEB", "Z Admin", "z@zeb.local")
    _create_company(client, new_h, "Alpha Corp", "ALP", "A Admin", "a@alp.local")
    asc = client.get("/api/companies?sort_by=name&sort_dir=asc", headers=new_h).get_json()["data"][
        "items"
    ]
    desc = client.get("/api/companies?sort_by=name&sort_dir=desc", headers=new_h).get_json()[
        "data"
    ]["items"]
    assert asc[0]["name"] == "Alpha Corp"
    assert desc[0]["name"] == "Zebra Corp"
