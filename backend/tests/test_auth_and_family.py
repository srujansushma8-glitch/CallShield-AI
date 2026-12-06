from fastapi.testclient import TestClient

from app.models.family import FamilyMember
from tests.conftest import TestingSessionLocal, csrf_headers, register_user


def test_health_endpoint(client: TestClient):
    resp = client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["database"] == "connected"


def test_register_login_logout_flow(client: TestClient):
    reg = register_user(client, "alice@example.com", "Alice Shield", "SuperSecurePass99!")
    assert reg["user"]["email"] == "alice@example.com"
    assert reg["csrf_token"]

    me_resp = client.get("/api/auth/me")
    assert me_resp.status_code == 200
    assert me_resp.json()["user"]["email"] == "alice@example.com"

    logout_resp = client.post("/api/auth/logout", headers={"X-CSRF-Token": reg["csrf_token"]})
    assert logout_resp.status_code == 200

    # Session must be invalidated immediately after logout
    after_logout = client.get("/api/auth/me")
    assert after_logout.status_code == 401

    login_resp = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "SuperSecurePass99!"},
    )
    assert login_resp.status_code == 200
    assert login_resp.json()["user"]["full_name"] == "Alice Shield"


def test_duplicate_registration_and_auth_failures(client: TestClient):
    register_user(client, "bob@example.com", "Bob", "StrongPass123!")
    dup = client.post(
        "/api/auth/register",
        json={"email": "bob@example.com", "full_name": "Bob 2", "password": "StrongPass123!"},
    )
    assert dup.status_code == 409

    bad_pw = client.post(
        "/api/auth/login",
        json={"email": "bob@example.com", "password": "WrongPassword1!"},
    )
    assert bad_pw.status_code == 401

    # Unauthenticated access blocked
    client.cookies.clear()
    assert client.get("/api/families").status_code == 401
    assert client.get("/api/scans").status_code == 401
    assert client.get("/api/analytics/overview").status_code == 401


def test_family_ownership_and_rbac_isolation(client: TestClient):
    # User A creates a family and adds a trusted contact
    owner = register_user(client, "owner@example.com", "Owner User")
    owner_hdrs = csrf_headers(owner)
    fam_resp = client.post(
        "/api/families",
        json={"name": "Miller Family", "description": "Household protection"},
        headers=owner_hdrs,
    )
    assert fam_resp.status_code == 201
    family_id = fam_resp.json()["id"]

    contact_resp = client.post(
        f"/api/families/{family_id}/contacts",
        json={
            "name": "Mom",
            "relationship_label": "Mother",
            "phone_number": "+1-555-0100",
            "verification_channel": "Known mobile callback",
        },
        headers=owner_hdrs,
    )
    assert contact_resp.status_code == 201

    # User B registers and tries to access User A's family -> MUST be 403
    client.cookies.clear()
    intruder = register_user(client, "intruder@example.com", "Intruder User")
    intruder_hdrs = csrf_headers(intruder)
    assert client.get(f"/api/families/{family_id}").status_code == 403
    assert client.get(f"/api/families/{family_id}/members").status_code == 403
    assert (
        client.post(
            f"/api/families/{family_id}/safe-word",
            json={"safe_phrase": "hacked phrase"},
            headers=intruder_hdrs,
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/families/{family_id}/verify",
            json={"method": "safe_word", "candidate_phrase": "test"},
            headers=intruder_hdrs,
        ).status_code
        == 403
    )

    # User A invites a non-admin member; member can view but cannot set safe-word
    client.cookies.clear()
    owner_login = client.post(
        "/api/auth/login",
        json={"email": "owner@example.com", "password": "StrongPass123!"},
    ).json()
    inv_resp = client.post(
        f"/api/families/{family_id}/invite",
        json={"email": "intruder@example.com", "role": "member"},
        headers=csrf_headers(owner_login),
    )
    assert inv_resp.status_code == 201

    client.cookies.clear()
    intruder_login = client.post(
        "/api/auth/login",
        json={"email": "intruder@example.com", "password": "StrongPass123!"},
    ).json()
    assert client.get(f"/api/families/{family_id}").status_code == 200
    assert (
        client.post(
            f"/api/families/{family_id}/safe-word",
            json={"safe_phrase": "unauthorized override"},
            headers=csrf_headers(intruder_login),
        ).status_code
        == 403
    )


def test_family_contacts_admin_vs_member_and_invitation_edge_cases(client: TestClient):
    admin = register_user(client, "fam_admin@example.com", "Family Admin")
    admin_hdrs = csrf_headers(admin)

    # Empty families list before creation
    assert client.get("/api/families").json() == []

    fam = client.post(
        "/api/families", json={"name": "Invite Edge Family"}, headers=admin_hdrs
    ).json()
    fid = fam["id"]

    # Invite duplicate active member (self) -> 409 Conflict
    dup_self = client.post(
        f"/api/families/{fid}/invite",
        json={"email": "fam_admin@example.com", "role": "member"},
        headers=admin_hdrs,
    )
    assert dup_self.status_code == 409

    # Invite an unregistered email -> status is "invited" until they register
    pending = client.post(
        f"/api/families/{fid}/invite",
        json={"email": "pending_rel@example.com", "role": "member", "display_name": "Aunt Sue"},
        headers=admin_hdrs,
    )
    assert pending.status_code == 201
    assert pending.json()["status"] == "invited"

    # Re-inviting an already pending email -> 409 Conflict
    dup_pending = client.post(
        f"/api/families/{fid}/invite",
        json={"email": "pending_rel@example.com", "role": "member"},
        headers=admin_hdrs,
    )
    assert dup_pending.status_code == 409

    # Re-invite a revoked member row -> reactivates cleanly (unregistered -> invited, registered -> active)
    db = TestingSessionLocal()
    try:
        member_row = (
            db.query(FamilyMember)
            .filter(FamilyMember.invited_email == "pending_rel@example.com")
            .first()
        )
        assert member_row is not None
        member_row.status = "revoked"
        db.commit()
    finally:
        db.close()

    reinvited = client.post(
        f"/api/families/{fid}/invite",
        json={"email": "pending_rel@example.com", "role": "member"},
        headers=admin_hdrs,
    )
    assert reinvited.status_code == 201
    assert reinvited.json()["status"] == "invited"

    # Admin adds contact & lists members/contacts
    contact = client.post(
        f"/api/families/{fid}/contacts",
        json={
            "name": "Uncle Ben",
            "relationship_label": "Uncle",
            "phone_number": "+1-555-0144",
            "verification_channel": "Saved mobile",
        },
        headers=admin_hdrs,
    ).json()
    assert len(client.get(f"/api/families/{fid}/members").json()) == 2
    assert len(client.get(f"/api/families/{fid}/contacts").json()) == 1

    # Register pending_rel@example.com -> automatically becomes active member of the family
    client.cookies.clear()
    member_auth = register_user(client, "pending_rel@example.com", "Aunt Sue")
    member_hdrs = csrf_headers(member_auth)
    assert any(f["id"] == fid for f in client.get("/api/families").json())

    # Member cannot delete a trusted contact -> 403 Forbidden
    member_del = client.delete(f"/api/families/{fid}/contacts/{contact['id']}", headers=member_hdrs)
    assert member_del.status_code == 403

    # Admin can delete existing contact -> 204, and deleting nonexistent contact -> 404
    client.cookies.clear()
    admin_relogin = client.post(
        "/api/auth/login", json={"email": "fam_admin@example.com", "password": "StrongPass123!"}
    )
    assert admin_relogin.status_code == 200
    admin_hdrs = csrf_headers(admin_relogin.json())
    assert (
        client.delete(
            f"/api/families/{fid}/contacts/00000000-0000-0000-0000-000000000000",
            headers=admin_hdrs,
        ).status_code
        == 404
    )
    assert (
        client.delete(
            f"/api/families/{fid}/contacts/{contact['id']}", headers=admin_hdrs
        ).status_code
        == 204
    )
    assert client.get(f"/api/families/{fid}/contacts").json() == []
