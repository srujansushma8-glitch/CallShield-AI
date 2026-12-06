import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.models.approval import ActionApproval
from tests.conftest import TestingSessionLocal, csrf_headers, register_user


def _setup_family_with_two_users(client: TestClient):
    alice = register_user(client, "alice_app@example.com", "Alice Requester")
    register_user(client, "bob_app@example.com", "Bob Guardian")

    client.cookies.clear()
    alice_login = client.post(
        "/api/auth/login",
        json={"email": "alice_app@example.com", "password": "StrongPass123!"},
    ).json()
    alice_hdrs = csrf_headers(alice_login)
    fam = client.post("/api/families", json={"name": "Guardian Family"}, headers=alice_hdrs).json()
    fid = fam["id"]

    client.post(
        f"/api/families/{fid}/invite",
        json={"email": "bob_app@example.com", "role": "member"},
        headers=alice_hdrs,
    )
    return fid, alice, alice_login


def test_approval_creation_validation_cooling_off_and_proceed(client: TestClient):
    fid, _alice, alice_login = _setup_family_with_two_users(client)
    alice_hdrs = csrf_headers(alice_login)

    # Reject 6-digit OTP patterns and 12+ digit card/account numbers in note
    for bad_note in (
        "My OTP code is 482910 please verify",
        "482910",
        "Card 4111 2222 3333 4444",
        "Account 123456789012",
        "Acct 1234-5678-9012-3456",
    ):
        resp = client.post(
            f"/api/families/{fid}/approvals",
            json={"action_type": "share_otp", "note": bad_note},
            headers=alice_hdrs,
        )
        assert resp.status_code == 422, bad_note
        assert "12+" in resp.text or "6-digit" in resp.text

    # Reject negative/zero or out-of-range amount
    bad_amt = client.post(
        f"/api/families/{fid}/approvals",
        json={"action_type": "money_transfer", "amount": "0", "note": "Zero transfer"},
        headers=alice_hdrs,
    )
    assert bad_amt.status_code == 422

    # High-risk action uses 10 min (600s) cooling off; other uses 2 min (120s)
    hi_resp = client.post(
        f"/api/families/{fid}/approvals",
        json={
            "action_type": "money_transfer",
            "amount": "250.50",
            "note": "Pay plumber invoice #42",
        },
        headers=alice_hdrs,
    )
    assert hi_resp.status_code == 201
    hi_data = hi_resp.json()
    assert hi_data["status"] == "pending"
    assert hi_data["can_proceed"] is False
    assert 590 <= hi_data["cooling_off_remaining_seconds"] <= 600

    other_resp = client.post(
        f"/api/families/{fid}/approvals",
        json={"action_type": "other", "note": "Verify vendor email change"},
        headers=alice_hdrs,
    )
    assert other_resp.status_code == 201
    other_data = other_resp.json()
    assert 110 <= other_data["cooling_off_remaining_seconds"] <= 120

    # Requester cannot approve or reject their own request -> 403
    assert (
        client.post(f"/api/approvals/{hi_data['id']}/approve", headers=alice_hdrs).status_code
        == 403
    )
    assert (
        client.post(f"/api/approvals/{hi_data['id']}/reject", headers=alice_hdrs).status_code == 403
    )

    # Bob logs in -> Bob cannot cancel Alice's request (403)
    client.cookies.clear()
    bob_login = client.post(
        "/api/auth/login",
        json={"email": "bob_app@example.com", "password": "StrongPass123!"},
    ).json()
    bob_hdrs = csrf_headers(bob_login)
    assert (
        client.post(f"/api/approvals/{hi_data['id']}/cancel", headers=bob_hdrs).status_code == 403
    )

    # Bob approves -> status is approved, but can_proceed is STILL False during cooling-off!
    approved = client.post(f"/api/approvals/{hi_data['id']}/approve", headers=bob_hdrs)
    assert approved.status_code == 200
    app_data = approved.json()
    assert app_data["status"] == "approved"
    assert app_data["approver_display_name"] == "Bob Guardian"
    assert app_data["can_proceed"] is False

    # Repeat approve/reject/cancel on decided request -> 409 Conflict (idempotent-safe)
    assert (
        client.post(f"/api/approvals/{hi_data['id']}/approve", headers=bob_hdrs).status_code == 409
    )
    assert (
        client.post(f"/api/approvals/{hi_data['id']}/reject", headers=bob_hdrs).status_code == 409
    )

    # Simulate cooling-off elapsed in DB -> server computes can_proceed=True
    db = TestingSessionLocal()
    try:
        row = db.query(ActionApproval).filter(ActionApproval.id == uuid.UUID(hi_data["id"])).first()
        assert row is not None
        row.cooling_off_until = datetime.now(timezone.utc) - timedelta(seconds=5)
        db.commit()
    finally:
        db.close()

    listed = client.get(f"/api/families/{fid}/approvals").json()
    hi_listed = next(item for item in listed["items"] if item["id"] == hi_data["id"])
    assert hi_listed["can_proceed"] is True
    assert hi_listed["cooling_off_remaining_seconds"] == 0

    # Also test optional None note normalization and >280 char validation
    from app.schemas.approval import validate_safe_approval_note

    assert validate_safe_approval_note(None) == ""
    with pytest.raises(ValueError):
        validate_safe_approval_note("x" * 281)

    # Bob rejects the other request -> status=rejected, can_proceed=False
    rej = client.post(f"/api/approvals/{other_data['id']}/reject", headers=bob_hdrs)
    assert rej.status_code == 200
    assert rej.json()["status"] == "rejected"
    assert rej.json()["can_proceed"] is False


def test_approval_cancel_expiry_pagination_and_idor(client: TestClient):
    fid, _alice, alice_login = _setup_family_with_two_users(client)
    alice_hdrs = csrf_headers(alice_login)

    # Create 5 requests and cancel the first one
    created_ids = []
    for idx in range(5):
        r = client.post(
            f"/api/families/{fid}/approvals",
            json={"action_type": "change_bank_details", "note": f"Request #{idx}"},
            headers=alice_hdrs,
        )
        assert r.status_code == 201
        created_ids.append(r.json()["id"])

    # Alice cancels request #0
    cancelled = client.post(f"/api/approvals/{created_ids[0]}/cancel", headers=alice_hdrs)
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"
    assert cancelled.json()["can_proceed"] is False
    # Repeat cancel -> 409
    assert (
        client.post(f"/api/approvals/{created_ids[0]}/cancel", headers=alice_hdrs).status_code
        == 409
    )

    # Expire request #1 directly in DB -> listing marks it expired, mutating returns 409
    db = TestingSessionLocal()
    try:
        row = (
            db.query(ActionApproval).filter(ActionApproval.id == uuid.UUID(created_ids[1])).first()
        )
        assert row is not None
        row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.commit()
    finally:
        db.close()

    # Bob tries to approve expired request -> 409
    client.cookies.clear()
    bob_login = client.post(
        "/api/auth/login",
        json={"email": "bob_app@example.com", "password": "StrongPass123!"},
    ).json()
    bob_hdrs = csrf_headers(bob_login)
    exp_resp = client.post(f"/api/approvals/{created_ids[1]}/approve", headers=bob_hdrs)
    assert exp_resp.status_code == 409
    assert "expired" in exp_resp.json()["detail"].lower()

    # Pagination newest first & bounds check
    p1 = client.get(f"/api/families/{fid}/approvals?page=1&page_size=2").json()
    p2 = client.get(f"/api/families/{fid}/approvals?page=2&page_size=2").json()
    assert p1["total"] == 5
    assert len(p1["items"]) == 2
    assert len(p2["items"]) == 2
    assert client.get(f"/api/families/{fid}/approvals?page=0").status_code == 422
    assert client.get(f"/api/families/{fid}/approvals?page_size=101").status_code == 422

    # Non-member Eve gets 404 (no IDOR) on all endpoints
    client.cookies.clear()
    eve = register_user(client, "eve_app@example.com", "Eve Outsider")
    eve_hdrs = csrf_headers(eve)
    assert (
        client.post(
            f"/api/families/{fid}/approvals",
            json={"action_type": "other", "note": "IDOR probe"},
            headers=eve_hdrs,
        ).status_code
        == 404
    )
    assert client.get(f"/api/families/{fid}/approvals").status_code == 404
    assert (
        client.post(f"/api/approvals/{created_ids[2]}/approve", headers=eve_hdrs).status_code == 404
    )
    assert (
        client.post(f"/api/approvals/{created_ids[2]}/reject", headers=eve_hdrs).status_code == 404
    )
    assert (
        client.post(f"/api/approvals/{created_ids[2]}/cancel", headers=eve_hdrs).status_code == 404
    )
    assert (
        client.post(f"/api/approvals/{uuid.uuid4()}/approve", headers=eve_hdrs).status_code == 404
    )


def test_approval_rate_limit_and_configurable_cooling_off(client: TestClient, monkeypatch):
    fid, _alice, alice_login = _setup_family_with_two_users(client)
    alice_hdrs = csrf_headers(alice_login)

    monkeypatch.setenv("APPROVAL_COOLING_OFF_DEFAULT_SECONDS", "45")
    monkeypatch.setenv("RATE_LIMIT_APPROVALS_PER_MINUTE", "2")
    get_settings.cache_clear()
    try:
        r1 = client.post(
            f"/api/families/{fid}/approvals",
            json={"action_type": "share_otp", "note": "Bank phone verify"},
            headers=alice_hdrs,
        )
        assert r1.status_code == 201
        assert 40 <= r1.json()["cooling_off_remaining_seconds"] <= 45

        r2 = client.post(
            f"/api/families/{fid}/approvals",
            json={"action_type": "other", "note": "Second request"},
            headers=alice_hdrs,
        )
        assert r2.status_code == 201

        r3 = client.post(
            f"/api/families/{fid}/approvals",
            json={"action_type": "other", "note": "Third request rate limited"},
            headers=alice_hdrs,
        )
        assert r3.status_code == 429
        assert "Retry-After" in r3.headers
    finally:
        monkeypatch.delenv("APPROVAL_COOLING_OFF_DEFAULT_SECONDS", raising=False)
        monkeypatch.delenv("RATE_LIMIT_APPROVALS_PER_MINUTE", raising=False)
        get_settings.cache_clear()
