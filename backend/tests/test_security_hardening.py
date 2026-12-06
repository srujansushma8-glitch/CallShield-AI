import io
import struct
import wave
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings
from app.core.logging import redact_dict, sanitize_log_text
from app.models.user import UserSession
from app.security.rate_limiter import rate_limiter
from app.services.ai_second_opinion import generate_ai_second_opinion
from tests.conftest import TestingSessionLocal, csrf_headers, register_user


def _make_wav() -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(8000)
        wf.writeframes(struct.pack("<" + "h" * 800, *([0] * 800)))
    return buf.getvalue()


def test_production_rejects_dev_weak_or_identical_secrets():
    base_prod = {
        "environment": "production",
        "debug": False,
        "cookie_secure": True,
        "cookie_samesite": "none",
        "cors_origins": "https://app.callshield.example",
        "secret_key": "A9!xQ2#mP7$vL4&kR8*nT5^wZ1@yB6%cD3",
        "safe_word_hmac_key": "J4#pN8$rT2!vX9&mK6*qW3^zL5@bF7%hG1",
    }

    # Valid production settings pass
    ok = Settings(**base_prod)
    assert ok.is_production is True

    # Reject default dev secret
    with pytest.raises(ValidationError):
        Settings(
            **{
                **base_prod,
                "secret_key": "dev-only-insecure-secret-key-change-in-production-32bytes",
            }
        )

    # Reject placeholder HMAC key
    with pytest.raises(ValidationError):
        Settings(
            **{
                **base_prod,
                "safe_word_hmac_key": "replace-with-separate-strong-hmac-key-min-32-chars",
            }
        )

    # Reject short key
    with pytest.raises(ValidationError):
        Settings(**{**base_prod, "secret_key": "short-key"})

    # Reject low-entropy repeated key
    with pytest.raises(ValidationError):
        Settings(**{**base_prod, "secret_key": "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"})

    # Reject identical SECRET_KEY and SAFE_WORD_HMAC_KEY
    with pytest.raises(ValidationError):
        Settings(**{**base_prod, "safe_word_hmac_key": base_prod["secret_key"]})

    # Reject insecure cookie in production
    with pytest.raises(ValidationError):
        Settings(**{**base_prod, "cookie_secure": False, "cookie_samesite": "lax"})

    # Reject debug=True in production
    with pytest.raises(ValidationError):
        Settings(**{**base_prod, "debug": True})

    # Reject non-HTTPS CORS origin in production
    with pytest.raises(ValidationError):
        Settings(**{**base_prod, "cors_origins": "http://app.callshield.example"})

    # Reject wildcard CORS with credentials
    with pytest.raises(ValidationError):
        Settings(**{**base_prod, "cors_origins": "*"})

    # Reject SameSite=none without Secure even in development
    with pytest.raises(ValidationError):
        Settings(environment="development", cookie_samesite="none", cookie_secure=False)


def test_csrf_required_and_origin_enforced(client: TestClient):
    auth = register_user(client, "csrf@example.com", "CSRF Tester")

    # Missing X-CSRF-Token on POST must fail with 403
    no_csrf = client.post("/api/families", json={"name": "No CSRF Family"})
    assert no_csrf.status_code == 403
    assert "CSRF" in no_csrf.json()["detail"]

    # Wrong X-CSRF-Token on POST must fail with 403
    bad_csrf = client.post(
        "/api/families",
        json={"name": "Bad CSRF Family"},
        headers={"X-CSRF-Token": "forged-token-value"},
    )
    assert bad_csrf.status_code == 403

    # Disallowed Origin with valid CSRF token must fail with 403
    bad_origin = client.post(
        "/api/families",
        json={"name": "Evil Origin Family"},
        headers={**csrf_headers(auth), "Origin": "https://evil.example.com"},
    )
    assert bad_origin.status_code == 403

    # Disallowed Referer when Origin is absent must fail with 403
    bad_referer = client.post(
        "/api/families",
        json={"name": "Evil Referer Family"},
        headers={**csrf_headers(auth), "Referer": "https://evil.example.com/attack.html"},
    )
    assert bad_referer.status_code == 403

    # Valid CSRF + allowed Origin succeeds
    ok = client.post(
        "/api/families",
        json={"name": "Valid Family"},
        headers={**csrf_headers(auth), "Origin": "http://localhost:3000"},
    )
    assert ok.status_code == 201
    fid = ok.json()["id"]

    # DELETE also requires CSRF token
    contact = client.post(
        f"/api/families/{fid}/contacts",
        json={"name": "Dad", "relationship_label": "Father", "phone_number": "+1-555-0101"},
        headers=csrf_headers(auth),
    ).json()
    del_no_csrf = client.delete(f"/api/families/{fid}/contacts/{contact['id']}")
    assert del_no_csrf.status_code == 403

    del_ok = client.delete(
        f"/api/families/{fid}/contacts/{contact['id']}", headers=csrf_headers(auth)
    )
    assert del_ok.status_code == 204


def test_session_cookie_flags_and_expiry(client: TestClient):
    resp = client.post(
        "/api/auth/register",
        json={
            "email": "expiry@example.com",
            "full_name": "Expiry User",
            "password": "StrongPassword123!",
        },
    )
    assert resp.status_code == 201
    set_cookie_header = resp.headers.get("set-cookie", "").lower()
    assert "httponly" in set_cookie_header
    assert "samesite=lax" in set_cookie_header
    assert resp.headers.get("cache-control", "").startswith("no-store")

    # Expire session directly in DB and verify /api/auth/me rejects with 401
    db = TestingSessionLocal()
    try:
        sess = db.query(UserSession).first()
        assert sess is not None
        sess.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.commit()
    finally:
        db.close()

    expired = client.get("/api/auth/me")
    assert expired.status_code == 401
    assert "expired" in expired.json()["detail"].lower()


def test_voice_upload_security_limits_and_isolation(client: TestClient):
    owner = register_user(client, "voiceowner@example.com", "Voice Owner")
    owner_hdrs = csrf_headers(owner)

    # Empty upload rejected
    empty_resp = client.post(
        "/api/voice/analyze",
        files={"file": ("empty.wav", b"", "audio/wav")},
        headers=owner_hdrs,
    )
    assert empty_resp.status_code == 400

    # Unsupported MIME type rejected even with valid wav header
    bad_mime = client.post(
        "/api/voice/analyze",
        files={"file": ("script.wav", _make_wav(), "text/html")},
        headers=owner_hdrs,
    )
    assert bad_mime.status_code == 400

    # Oversized upload rejected with 413
    oversized = b"RIFF\x00\x00\x00\x00WAVE" + (b"\x00" * (10 * 1024 * 1024 + 32))
    too_big = client.post(
        "/api/voice/analyze",
        files={"file": ("huge.wav", oversized, "audio/wav")},
        headers=owner_hdrs,
    )
    assert too_big.status_code == 413

    # Traversal-like filename is sanitized and audio playback blocked for other users
    ok = client.post(
        "/api/voice/analyze",
        files={"file": ("../../etc/passwd.wav", _make_wav(), "audio/wav")},
        headers=owner_hdrs,
    )
    assert ok.status_code == 201
    data = ok.json()
    assert ".." not in data["original_filename"]
    assert "/" not in data["original_filename"]
    playback_url = data["playback_url"]

    client.cookies.clear()
    register_user(client, "othervoice@example.com", "Other User")
    forbidden_playback = client.get(playback_url)
    assert forbidden_playback.status_code == 403


def test_unsaved_scan_not_exposed_to_other_family_members(client: TestClient):
    user_a = register_user(client, "scana@example.com", "User A")
    hdrs_a = csrf_headers(user_a)
    fam = client.post("/api/families", json={"name": "Shared Fam"}, headers=hdrs_a).json()
    fid = fam["id"]

    private_scan = client.post(
        "/api/scans",
        json={
            "communication_type": "sms",
            "family_id": fid,
            "input_text": "Wire $500 right now and keep this secret",
            "save_to_account": False,
        },
        headers=hdrs_a,
    ).json()

    client.post(
        f"/api/families/{fid}/invite",
        json={"email": "scanb@example.com", "role": "member"},
        headers=hdrs_a,
    )

    client.cookies.clear()
    register_user(client, "scanb@example.com", "User B")
    resp = client.get(f"/api/scans/{private_scan['id']}")
    assert resp.status_code == 403


def test_xff_spoofing_ignored_and_login_rate_limited(client: TestClient, monkeypatch):
    from app.core.config import get_settings

    register_user(client, "victim@example.com", "Victim", "CorrectPassword123!")
    client.cookies.clear()

    monkeypatch.setenv("RATE_LIMIT_AUTH_PER_MINUTE", "5")
    get_settings.cache_clear()
    rate_limiter.reset()
    try:
        # Even with different X-Forwarded-For headers, trust_proxy_headers=False means all hit the same bucket.
        hit_429 = False
        for i in range(8):
            resp = client.post(
                "/api/auth/login",
                json={"email": "victim@example.com", "password": "WrongPassword!"},
                headers={"X-Forwarded-For": f"203.0.113.{i}"},
            )
            if resp.status_code == 429:
                hit_429 = True
                assert "Retry-After" in resp.headers
                break
        assert hit_429 is True
    finally:
        monkeypatch.setenv("RATE_LIMIT_AUTH_PER_MINUTE", "200")
        get_settings.cache_clear()


def test_log_redaction_and_gemini_header_no_url_secret(monkeypatch):
    redacted = redact_dict(
        {
            "password": "secret123",
            "nested": [{"csrf_token": "tok-123", "safe_phrase": "pine cone"}],
            "error": "GET https://generativelanguage.googleapis.com/v1beta/models/gemini:generateContent?key=AIzaSecret123",
        }
    )
    assert redacted["password"] == "[REDACTED]"
    assert redacted["nested"][0]["csrf_token"] == "[REDACTED]"
    assert redacted["nested"][0]["safe_phrase"] == "[REDACTED]"
    assert "AIzaSecret123" not in redacted["error"]
    assert "[REDACTED]" in sanitize_log_text("https://example.com?key=mysecret&foo=bar")


@pytest.mark.asyncio
async def test_ai_second_opinion_sends_key_in_header_not_url(monkeypatch):
    captured = {}

    class FakeAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url, json=None, headers=None):
            captured["url"] = url
            captured["headers"] = headers or {}
            raise RuntimeError("Simulated upstream failure")

    monkeypatch.setenv("AI_PROVIDER", "gemini")
    monkeypatch.setenv("AI_API_KEY", "fake-gemini-key-value-12345")
    from app.core.config import get_settings

    get_settings.cache_clear()
    try:
        monkeypatch.setattr("app.services.ai_second_opinion.httpx.AsyncClient", FakeAsyncClient)
        result = await generate_ai_second_opinion(
            communication_type="call_transcript",
            deterministic_result={
                "risk_score": 50,
                "risk_category": "high_indicators",
                "detected_signals": [],
                "suggested_next_steps": ["Call back independently."],
            },
        )
        assert result["status"] == "fallback"
        assert "fake-gemini-key-value-12345" not in captured["url"]
        assert captured["headers"].get("x-goog-api-key") == "fake-gemini-key-value-12345"
    finally:
        monkeypatch.delenv("AI_PROVIDER", raising=False)
        monkeypatch.delenv("AI_API_KEY", raising=False)
        get_settings.cache_clear()


@pytest.mark.asyncio
async def test_ai_second_opinion_timeout_degrades_gracefully(monkeypatch):
    import httpx

    from app.core.config import get_settings

    class TimeoutClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url, json=None, headers=None):
            raise httpx.TimeoutException("simulated provider timeout")

    monkeypatch.setenv("AI_PROVIDER", "gemini")
    monkeypatch.setenv("AI_API_KEY", "fake-gemini-key-value-12345")
    get_settings.cache_clear()
    try:
        monkeypatch.setattr("app.services.ai_second_opinion.httpx.AsyncClient", TimeoutClient)
        result = await generate_ai_second_opinion(
            communication_type="call_transcript",
            deterministic_result={
                "risk_score": 82,
                "risk_category": "critical_indicators",
                "detected_signals": [
                    {
                        "signal_id": "urgency",
                        "name": "Urgency",
                        "severity": "high",
                        "evidence": "right now",
                        "explanation": "Artificial deadline.",
                    }
                ],
                "suggested_next_steps": ["Hang up and call back independently."],
            },
        )
    finally:
        monkeypatch.delenv("AI_PROVIDER", raising=False)
        monkeypatch.delenv("AI_API_KEY", raising=False)
        get_settings.cache_clear()

    assert result["status"] == "timeout"
    assert result["provider"] == "gemini"
    assert "timed out" in result["summary"].lower()
    assert result["safety_recommendations"] == ["Hang up and call back independently."]
    # A timeout must never alter or invent deterministic outputs.
    assert "risk_score" not in result


@pytest.mark.asyncio
async def test_ai_second_opinion_parses_valid_gemini_response_and_get_db_closes(monkeypatch):
    from app.core.config import get_settings
    from app.database.session import get_db

    class FakeResponse:
        def raise_for_status(self):
            return None

        def json(self):
            return {
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {
                                    "text": '{"summary": "Coordinated urgency tactics detected.", '
                                    '"signal_explanations": ["Urgent wire deadline."], '
                                    '"alternative_explanations": ["Possible legitimate travel issue."], '
                                    '"safety_recommendations": ["Verify independently."]}'
                                }
                            ]
                        }
                    }
                ]
            }

    class FakeSuccessClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url, json=None, headers=None):
            return FakeResponse()

    monkeypatch.setenv("AI_PROVIDER", "gemini")
    monkeypatch.setenv("AI_API_KEY", "fake-gemini-key-value-12345")
    get_settings.cache_clear()
    try:
        monkeypatch.setattr("app.services.ai_second_opinion.httpx.AsyncClient", FakeSuccessClient)
        result = await generate_ai_second_opinion(
            communication_type="call_transcript",
            deterministic_result={
                "risk_score": 68,
                "risk_category": "high_indicators",
                "detected_signals": [],
                "suggested_next_steps": ["Call back independently."],
            },
        )
        assert result["status"] == "completed"
        assert result["summary"] == "Coordinated urgency tactics detected."
        assert result["signal_explanations"] == ["Urgent wire deadline."]
    finally:
        monkeypatch.delenv("AI_PROVIDER", raising=False)
        monkeypatch.delenv("AI_API_KEY", raising=False)
        get_settings.cache_clear()

    gen = get_db()
    db_sess = next(gen)
    assert db_sess is not None
    gen.close()
