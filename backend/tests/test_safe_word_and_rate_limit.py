from fastapi.testclient import TestClient

from app.security.rate_limiter import SlidingWindowRateLimiter
from tests.conftest import csrf_headers, register_user


def test_safe_word_set_verify_rotate_and_no_secret_leak(client: TestClient):
    auth = register_user(client, "safeword@example.com", "Safe Word Admin")
    hdrs = csrf_headers(auth)
    fam = client.post("/api/families", json={"name": "Patel Family"}, headers=hdrs).json()
    fid = fam["id"]

    secret_phrase = "blue cedar lantern 42"
    set_resp = client.post(
        f"/api/families/{fid}/safe-word",
        json={"safe_phrase": secret_phrase, "hint": "Tree and light"},
        headers=hdrs,
    )
    assert set_resp.status_code == 201
    assert secret_phrase not in set_resp.text
    assert set_resp.json()["configured"] is True
    assert set_resp.json()["version"] == 1

    # Overview must not expose plaintext phrase
    overview = client.get(f"/api/families/{fid}/safe-word")
    assert overview.status_code == 200
    assert secret_phrase not in overview.text

    # Correct verification (case/whitespace normalized)
    ok_verify = client.post(
        f"/api/families/{fid}/verify",
        json={"method": "safe_word", "candidate_phrase": "  Blue Cedar  Lantern 42 "},
        headers=hdrs,
    )
    assert ok_verify.status_code == 200
    vdata = ok_verify.json()
    assert vdata["verified"] is True
    assert vdata["identity_guarantee"] == "not_guaranteed_callback_required"

    # Challenge question
    cq_resp = client.post(
        f"/api/families/{fid}/challenge-questions",
        json={"question_text": "What was our first dog's name?", "answer": "Biscuit"},
        headers=hdrs,
    )
    assert cq_resp.status_code == 201
    assert "Biscuit" not in cq_resp.text
    cq_id = cq_resp.json()["id"]

    cq_verify = client.post(
        f"/api/families/{fid}/verify",
        json={
            "method": "challenge_question",
            "challenge_question_id": cq_id,
            "candidate_answer": "biscuit",
        },
        headers=hdrs,
    )
    assert cq_verify.status_code == 200
    assert cq_verify.json()["verified"] is True

    # Rotate safe phrase -> old phrase must fail
    new_phrase = "silver river oak"
    rot = client.post(
        f"/api/families/{fid}/safe-word/rotate",
        json={"new_safe_phrase": new_phrase, "hint": "Water and tree"},
        headers=hdrs,
    )
    assert rot.status_code == 200
    assert rot.json()["version"] == 2
    assert new_phrase not in rot.text

    old_try = client.post(
        f"/api/families/{fid}/verify",
        json={"method": "safe_word", "candidate_phrase": secret_phrase},
        headers=hdrs,
    )
    assert old_try.status_code == 200
    assert old_try.json()["verified"] is False


def test_safe_word_cooldown_and_rate_limit(client: TestClient):
    auth = register_user(client, "ratelimit@example.com")
    hdrs = csrf_headers(auth)
    fam = client.post("/api/families", json={"name": "Rate Limit Family"}, headers=hdrs).json()
    fid = fam["id"]

    client.post(
        f"/api/families/{fid}/safe-word",
        json={"safe_phrase": "correct horse battery"},
        headers=hdrs,
    )

    # 5 failed attempts trigger cooldown
    for idx in range(5):
        resp = client.post(
            f"/api/families/{fid}/verify",
            json={"method": "safe_word", "candidate_phrase": f"wrong guess {idx}"},
            headers=hdrs,
        )
        assert resp.status_code == 200
        assert resp.json()["verified"] is False

    # 6th attempt must be blocked with 429 cooldown
    blocked = client.post(
        f"/api/families/{fid}/verify",
        json={"method": "safe_word", "candidate_phrase": "correct horse battery"},
        headers=hdrs,
    )
    assert blocked.status_code == 429
    assert "Retry-After" in blocked.headers


def test_sliding_window_rate_limiter_pruning_expiry_and_retry_after(monkeypatch):
    clock = [1000.0]
    monkeypatch.setattr("app.security.rate_limiter.time.monotonic", lambda: clock[0])

    limiter = SlidingWindowRateLimiter(max_keys=3)

    # Fill 1 key up to limit=2 with window=60s and check retry_after calculation
    r1 = limiter.check("ip:1", limit=2, window_seconds=60)
    assert r1.allowed is True
    assert r1.remaining == 1

    clock[0] = 1010.0
    r2 = limiter.check("ip:1", limit=2, window_seconds=60)
    assert r2.allowed is True
    assert r2.remaining == 0

    clock[0] = 1015.0
    r_blocked = limiter.check("ip:1", limit=2, window_seconds=60)
    assert r_blocked.allowed is False
    assert r_blocked.remaining == 0
    # Bucket[0] = 1000.0, window = 60, now = 1015.0 -> int(1060 - 1015) + 1 = 46
    assert r_blocked.retry_after_seconds == 46

    # Advance clock past first timestamp expiry (1061.0 > 1000.0 + 60): bucket pops expired entry
    clock[0] = 1061.0
    r_after_partial_expiry = limiter.check("ip:1", limit=2, window_seconds=60)
    assert r_after_partial_expiry.allowed is True
    assert r_after_partial_expiry.remaining == 0

    # Trigger max_keys=3 overflow pruning: active keys > 3 evicts oldest active keys
    clock[0] = 1062.0
    limiter.check("ip:2", limit=5, window_seconds=60)
    clock[0] = 1063.0
    limiter.check("ip:3", limit=5, window_seconds=60)
    clock[0] = 1064.0
    limiter.check("ip:4", limit=5, window_seconds=60)
    clock[0] = 1065.0
    limiter.check("ip:5", limit=5, window_seconds=60)
    assert len(limiter._buckets) <= 4

    # Advance clock past entire window so _prune_expired_locked clears stale buckets
    clock[0] = 2000.0
    limiter._check_counter = 249
    limiter.check("ip:fresh", limit=5, window_seconds=60)
    assert list(limiter._buckets.keys()) == ["ip:fresh"]
