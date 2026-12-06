import uuid

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.models.audit import AuditLog
from app.models.proof_of_person import ProofVerificationEvent
from app.services.proof_of_person import (
    derive_member_secret,
    hotp,
    seconds_remaining,
    totp,
    verify_code,
)
from tests.conftest import TestingSessionLocal, csrf_headers, register_user

RFC_4226_SECRET = b"12345678901234567890"
RFC_4226_VECTORS = [
    "755224",
    "287082",
    "359152",
    "969429",
    "338314",
    "254676",
    "287922",
    "162583",
    "399871",
    "520489",
]


def test_rfc4226_hotp_test_vectors():
    for counter, expected in enumerate(RFC_4226_VECTORS):
        assert hotp(RFC_4226_SECRET, counter) == expected

    with pytest.raises(ValueError):
        hotp(RFC_4226_SECRET, -1)
    with pytest.raises(ValueError):
        hotp(RFC_4226_SECRET, 0, digits=11)


def test_totp_window_and_injected_time():
    secret = derive_member_secret("server-secret-key", "fam-1", "mem-1", 0)
    base_time = 1_700_000_020  # 1700000020 % 30 == 10 -> remaining = 20s
    assert seconds_remaining(at_time=base_time, step=30) == 20

    code_current = totp(secret, at_time=base_time, step=30)
    code_prev_1 = totp(secret, at_time=base_time - 30, step=30)
    code_next_1 = totp(secret, at_time=base_time + 30, step=30)
    code_prev_2 = totp(secret, at_time=base_time - 60, step=30)
    code_next_2 = totp(secret, at_time=base_time + 60, step=30)

    assert verify_code(secret, code_current, at_time=base_time, step=30) is True
    assert verify_code(secret, code_prev_1, at_time=base_time, step=30) is True
    assert verify_code(secret, code_next_1, at_time=base_time, step=30) is True
    assert verify_code(secret, code_prev_2, at_time=base_time, step=30) is False
    assert verify_code(secret, code_next_2, at_time=base_time, step=30) is False
    assert verify_code(secret, "abcdef", at_time=base_time, step=30) is False
    assert verify_code(secret, "12345", at_time=base_time, step=30) is False
    assert verify_code(secret, "123456", at_time=-1, step=30) is False
    assert verify_code(secret, 123456, at_time=base_time, step=30) is False  # type: ignore[arg-type]

    # Counter == 0 skips negative delta=-1 cleanly
    code_epoch = totp(secret, at_time=5, step=30)
    assert verify_code(secret, code_epoch, at_time=5, step=30) is True

    with pytest.raises(ValueError):
        totp(secret, at_time=base_time, step=0)
    with pytest.raises(ValueError):
        totp(secret, at_time=-1, step=30)
    with pytest.raises(ValueError):
        seconds_remaining(at_time=base_time, step=0)
    with pytest.raises(ValueError):
        derive_member_secret("", "fam-1", "mem-1", 0)


def _setup_two_member_family(client: TestClient):
    alice = register_user(client, "alice_pop@example.com", "Alice Proof")
    bob = register_user(client, "bob_pop@example.com", "Bob Proof")

    # Alice logs in and creates family, invites Bob
    client.cookies.clear()
    alice_login = client.post(
        "/api/auth/login",
        json={"email": "alice_pop@example.com", "password": "StrongPass123!"},
    ).json()
    alice_hdrs = csrf_headers(alice_login)
    fam = client.post("/api/families", json={"name": "Proof Family"}, headers=alice_hdrs).json()
    fid = fam["id"]

    inv_bob = client.post(
        f"/api/families/{fid}/invite",
        json={"email": "bob_pop@example.com", "role": "member"},
        headers=alice_hdrs,
    ).json()
    members = client.get(f"/api/families/{fid}/members").json()
    alice_member = next(m for m in members if m["user_id"] == alice["user"]["id"])
    bob_member = next(m for m in members if m["id"] == inv_bob["id"])
    return fid, alice_login, alice_member, bob, bob_member


def test_proof_of_person_end_to_end_rotation_and_history(client: TestClient):
    fid, alice_auth, alice_member, _bob, bob_member = _setup_two_member_family(client)
    alice_hdrs = csrf_headers(alice_auth)

    # Alice gets her own code (Cache-Control: no-store)
    me_resp = client.get(f"/api/families/{fid}/proof/me")
    assert me_resp.status_code == 200
    assert me_resp.headers.get("cache-control") == "no-store"
    me_data = me_resp.json()
    assert len(me_data["code"]) == 6
    assert me_data["code"].isdigit()
    assert 1 <= me_data["seconds_remaining"] <= 30
    assert me_data["step_seconds"] == 30
    alice_code = me_data["code"]

    # Bob logs in and verifies Alice's code
    client.cookies.clear()
    bob_login = client.post(
        "/api/auth/login",
        json={"email": "bob_pop@example.com", "password": "StrongPass123!"},
    ).json()
    bob_hdrs = csrf_headers(bob_login)

    # CSRF required on verify and rotate
    assert (
        client.post(
            f"/api/families/{fid}/proof/verify",
            json={"member_id": alice_member["id"], "code": alice_code},
        ).status_code
        == 403
    )
    assert client.post(f"/api/families/{fid}/proof/rotate").status_code == 403

    verify_ok = client.post(
        f"/api/families/{fid}/proof/verify",
        json={"member_id": alice_member["id"], "code": alice_code},
        headers=bob_hdrs,
    )
    assert verify_ok.status_code == 200
    v_data = verify_ok.json()
    assert v_data["verified"] is True
    assert v_data["member_display_name"] == "Alice Proof"

    # Alice rotates her secret -> old code must no longer work
    client.cookies.clear()
    alice_relogin = client.post(
        "/api/auth/login",
        json={"email": "alice_pop@example.com", "password": "StrongPass123!"},
    ).json()
    rot_resp = client.post(f"/api/families/{fid}/proof/rotate", headers=csrf_headers(alice_relogin))
    assert rot_resp.status_code == 200
    assert rot_resp.json()["rotation_counter"] == 1

    # Bob tries Alice's old code -> rejected
    client.cookies.clear()
    bob_relogin = client.post(
        "/api/auth/login",
        json={"email": "bob_pop@example.com", "password": "StrongPass123!"},
    ).json()
    bob_hdrs = csrf_headers(bob_relogin)

    verify_old = client.post(
        f"/api/families/{fid}/proof/verify",
        json={"member_id": alice_member["id"], "code": alice_code},
        headers=bob_hdrs,
    )
    assert verify_old.status_code == 200
    assert verify_old.json()["verified"] is False
    assert verify_old.json()["member_display_name"] is None

    # Wrong member (self or random UUID) returns identical generic failure message
    verify_self = client.post(
        f"/api/families/{fid}/proof/verify",
        json={"member_id": bob_member["id"], "code": "000000"},
        headers=bob_hdrs,
    )
    verify_unknown = client.post(
        f"/api/families/{fid}/proof/verify",
        json={"member_id": str(uuid.uuid4()), "code": "000000"},
        headers=bob_hdrs,
    )
    assert verify_self.status_code == 200
    assert verify_unknown.status_code == 200
    assert verify_self.json()["message"] == verify_old.json()["message"]
    assert verify_unknown.json()["message"] == verify_old.json()["message"]

    # History records events without storing submitted codes or secrets
    hist = client.get(f"/api/families/{fid}/proof/history?page=1&page_size=2")
    assert hist.status_code == 200
    hist_data = hist.json()
    assert hist_data["total"] == 4
    assert len(hist_data["items"]) == 2
    assert alice_code not in hist.text
    assert "000000" not in hist.text

    db = TestingSessionLocal()
    try:
        rows = db.query(ProofVerificationEvent).all()
        assert len(rows) == 4
        audit_rows = db.query(AuditLog).filter(AuditLog.family_id == uuid.UUID(fid)).all()
        for a in audit_rows:
            assert alice_code not in str(a.metadata_json)
            assert "000000" not in str(a.metadata_json)
    finally:
        db.close()

    # Non-existent family returns 404
    assert client.get(f"/api/families/{uuid.uuid4()}/proof/me").status_code == 404
    assert client.get(f"/api/families/{uuid.uuid4()}/proof/history").status_code == 404
    assert client.get(f"/api/families/{fid}/proof/history?page=0&page_size=200").status_code == 422
    assert alice_hdrs  # silence unused


def test_proof_cross_family_and_non_member_404_and_rate_limit(client: TestClient):
    fid, _alice_auth, alice_member, _bob, _bob_member = _setup_two_member_family(client)

    # Create a second family by Eve
    client.cookies.clear()
    eve = register_user(client, "eve_pop@example.com", "Eve Outsider")
    eve_hdrs = csrf_headers(eve)
    eve_fam = client.post("/api/families", json={"name": "Eve Family"}, headers=eve_hdrs).json()
    eve_fid = eve_fam["id"]

    # Non-member Eve gets 404 (not 403) on Family 1 proof endpoints
    assert client.get(f"/api/families/{fid}/proof/me").status_code == 404
    assert client.get(f"/api/families/{fid}/proof/history").status_code == 404
    assert client.post(f"/api/families/{fid}/proof/rotate", headers=eve_hdrs).status_code == 404
    assert (
        client.post(
            f"/api/families/{fid}/proof/verify",
            json={"member_id": alice_member["id"], "code": "123456"},
            headers=eve_hdrs,
        ).status_code
        == 404
    )

    # Cross-family member lookup inside Eve's own family returns generic failure (not Alice's name)
    cross_verify = client.post(
        f"/api/families/{eve_fid}/proof/verify",
        json={"member_id": alice_member["id"], "code": "123456"},
        headers=eve_hdrs,
    )
    assert cross_verify.status_code == 200
    assert cross_verify.json()["verified"] is False
    assert cross_verify.json()["member_display_name"] is None
    assert "Alice" not in cross_verify.text

    # Rate limit: 5 attempts per 5 min per caller+target, 6th returns 429 with Retry-After
    client.cookies.clear()
    bob_login = client.post(
        "/api/auth/login",
        json={"email": "bob_pop@example.com", "password": "StrongPass123!"},
    ).json()
    bob_hdrs = csrf_headers(bob_login)

    max_attempts = get_settings().rate_limit_proof_verify_max_attempts
    for _ in range(max_attempts):
        r = client.post(
            f"/api/families/{fid}/proof/verify",
            json={"member_id": alice_member["id"], "code": "999999"},
            headers=bob_hdrs,
        )
        assert r.status_code == 200

    blocked = client.post(
        f"/api/families/{fid}/proof/verify",
        json={"member_id": alice_member["id"], "code": "999999"},
        headers=bob_hdrs,
    )
    assert blocked.status_code == 429
    assert "Retry-After" in blocked.headers
