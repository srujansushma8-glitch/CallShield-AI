import sys
import types

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from starlette.requests import Request

from app.core.config import get_settings
from app.security.csrf import (
    enforce_csrf,
    origin_from_referer,
    verify_csrf_token,
    verify_request_origin,
)
from app.security.rate_limiter import (
    HybridRateLimiter,
    RedisSlidingWindowRateLimiter,
    SlidingWindowRateLimiter,
)
from tests.conftest import csrf_headers, register_user


def _request(method: str, headers: dict) -> Request:
    raw_headers = [
        (key.lower().encode("latin-1"), value.encode("latin-1")) for key, value in headers.items()
    ]
    return Request(
        {
            "type": "http",
            "method": method,
            "path": "/api/families",
            "headers": raw_headers,
            "client": ("127.0.0.1", 12345),
            "server": ("testserver", 80),
            "scheme": "http",
            "query_string": b"",
        }
    )


def test_origin_from_referer_handles_valid_and_malformed_values():
    assert origin_from_referer("https://app.example.com/page?q=1") == "https://app.example.com"
    assert origin_from_referer("not-a-url") == ""
    assert origin_from_referer("") == ""


def test_verify_csrf_token_missing_and_invalid_paths():
    with pytest.raises(HTTPException) as missing:
        verify_csrf_token(_request("POST", {}), "expected-token")
    assert missing.value.status_code == 403
    assert "CSRF" in missing.value.detail

    with pytest.raises(HTTPException) as invalid:
        verify_csrf_token(_request("POST", {"X-CSRF-Token": "forged"}), "expected-token")
    assert invalid.value.status_code == 403

    # Empty server-side token can never be matched.
    with pytest.raises(HTTPException):
        verify_csrf_token(_request("POST", {"X-CSRF-Token": ""}), "expected-token")


def test_enforce_csrf_accepts_valid_token_and_origin_or_referer():
    allowed = ["http://localhost:3000"]
    enforce_csrf(
        _request(
            "POST",
            {"X-CSRF-Token": "token-123", "Origin": "http://localhost:3000"},
        ),
        "token-123",
        allowed,
    )
    enforce_csrf(
        _request(
            "POST",
            {"X-CSRF-Token": "token-123", "Referer": "http://localhost:3000/family"},
        ),
        "token-123",
        allowed,
    )


def test_enforce_csrf_rejects_cross_origin_and_missing_token():
    allowed = ["http://localhost:3000"]

    with pytest.raises(HTTPException) as bad_origin:
        enforce_csrf(
            _request(
                "POST",
                {"X-CSRF-Token": "token-123", "Origin": "https://evil.example.com"},
            ),
            "token-123",
            allowed,
        )
    assert bad_origin.value.status_code == 403

    with pytest.raises(HTTPException) as bad_referer:
        verify_request_origin(
            _request("POST", {"Referer": "https://evil.example.com/attack"}), allowed
        )
    assert bad_referer.value.status_code == 403

    with pytest.raises(HTTPException) as missing:
        enforce_csrf(
            _request("DELETE", {"Origin": "http://localhost:3000"}),
            "token-123",
            allowed,
        )
    assert missing.value.status_code == 403


def test_enforce_csrf_skips_safe_methods():
    enforce_csrf(_request("GET", {}), "token-123", ["http://localhost:3000"])
    enforce_csrf(_request("HEAD", {}), "token-123", ["http://localhost:3000"])


def test_peek_does_not_consume_capacity_and_reset_key_clears():
    limiter = SlidingWindowRateLimiter()
    first = limiter.check("peek:key", limit=2, window_seconds=60)
    assert first.allowed is True

    peeked = limiter.peek("peek:key", limit=2, window_seconds=60)
    assert peeked.allowed is True
    assert peeked.remaining == 1

    # Peek must not have appended a hit, so the second check still succeeds.
    second = limiter.check("peek:key", limit=2, window_seconds=60)
    assert second.allowed is True
    assert second.remaining == 0

    blocked = limiter.peek("peek:key", limit=2, window_seconds=60)
    assert blocked.allowed is False
    assert blocked.retry_after_seconds >= 1

    limiter.reset_key("peek:key")
    assert limiter.peek("peek:key", limit=2, window_seconds=60).allowed is True


def test_hybrid_rate_limiter_uses_memory_when_redis_not_configured(monkeypatch):
    limiter = HybridRateLimiter()
    monkeypatch.setenv("REDIS_URL", "")
    get_settings.cache_clear()
    try:
        result = limiter.check("hybrid:key", limit=1, window_seconds=60)
        assert result.allowed is True
        assert limiter.check("hybrid:key", limit=1, window_seconds=60).allowed is False
        limiter.reset()
        assert limiter.check("hybrid:key", limit=1, window_seconds=60).allowed is True
    finally:
        get_settings.cache_clear()


class _FakeRedisClient:
    """Minimal sorted-set Redis double used to exercise the Lua call paths."""

    def __init__(self) -> None:
        self.zsets: dict[str, list[tuple[float, str]]] = {}

    def register_script(self, script: str):
        def runner(*, keys: list[str], args: list) -> list[int]:
            key = keys[0]
            now = float(args[0])
            window = int(args[1])
            limit = int(args[2])
            entries = [item for item in self.zsets.get(key, []) if item[0] > now - window]
            self.zsets[key] = entries
            count = len(entries)
            if count >= limit:
                retry = 1
                if entries:
                    retry = max(1, int(entries[0][0] + window - now) + 1)
                return [0, 0, retry]
            if "ZADD" in script:
                self.zsets[key].append((now, str(args[3])))
                return [1, limit - count - 1, 0]
            return [1, limit - count, 0]

        return runner

    def ping(self) -> bool:
        return True

    def delete(self, *keys: str) -> None:
        for key in keys:
            self.zsets.pop(key, None)

    def scan_iter(self, match: str):
        prefix = match.rstrip("*")
        for key in list(self.zsets):
            if key.startswith(prefix):
                yield key


def test_redis_rate_limiter_check_peek_and_reset_paths():
    limiter = RedisSlidingWindowRateLimiter(_FakeRedisClient())

    first = limiter.check("redis:key", limit=2, window_seconds=60)
    assert first.allowed is True
    assert first.remaining == 1
    assert first.retry_after_seconds == 0

    peeked = limiter.peek("redis:key", limit=2, window_seconds=60)
    assert peeked.allowed is True
    assert peeked.remaining == 1

    second = limiter.check("redis:key", limit=2, window_seconds=60)
    assert second.allowed is True
    assert second.remaining == 0

    blocked = limiter.peek("redis:key", limit=2, window_seconds=60)
    assert blocked.allowed is False
    assert blocked.retry_after_seconds >= 1

    limiter.reset_key("redis:key")
    assert limiter.peek("redis:key", limit=2, window_seconds=60).allowed is True

    limiter.check("redis:other", limit=5, window_seconds=60)
    limiter.reset()
    assert limiter.peek("redis:other", limit=5, window_seconds=60).allowed is True


def test_hybrid_rate_limiter_uses_redis_when_reachable(monkeypatch):
    fake_client = _FakeRedisClient()
    fake_module = types.SimpleNamespace(
        Redis=types.SimpleNamespace(from_url=lambda *_args, **_kwargs: fake_client)
    )
    monkeypatch.setitem(sys.modules, "redis", fake_module)
    monkeypatch.setenv("REDIS_URL", "redis://localhost:6379/0")
    get_settings.cache_clear()
    try:
        limiter = HybridRateLimiter()
        assert limiter.check("hybrid:redis", limit=1, window_seconds=60).allowed is True
        assert limiter.check("hybrid:redis", limit=1, window_seconds=60).allowed is False
        assert limiter.peek("hybrid:redis", limit=1, window_seconds=60).allowed is False

        limiter.reset_key("hybrid:redis")
        assert limiter.peek("hybrid:redis", limit=1, window_seconds=60).allowed is True
        limiter.check("hybrid:redis", limit=1, window_seconds=60)
        limiter.reset()
        assert limiter.peek("hybrid:redis", limit=1, window_seconds=60).allowed is True
    finally:
        monkeypatch.delenv("REDIS_URL", raising=False)
        get_settings.cache_clear()


def test_login_lockout_per_email_and_ip_and_success_resets(client: TestClient, monkeypatch):
    register_user(client, "lockout@example.com", "Lockout User", "CorrectPassword123!")
    client.cookies.clear()

    monkeypatch.setenv("RATE_LIMIT_LOGIN_MAX_ATTEMPTS", "3")
    monkeypatch.setenv("RATE_LIMIT_LOGIN_LOCKOUT_SECONDS", "60")
    get_settings.cache_clear()
    try:
        for _ in range(3):
            resp = client.post(
                "/api/auth/login",
                json={"email": "lockout@example.com", "password": "WrongPassword!"},
            )
            assert resp.status_code == 401

        locked = client.post(
            "/api/auth/login",
            json={"email": "lockout@example.com", "password": "CorrectPassword123!"},
        )
        assert locked.status_code == 429
        assert "Retry-After" in locked.headers

        # A different email from the same IP is not locked out by this failure key.
        register_user(client, "other-lockout@example.com", "Other", "CorrectPassword123!")
        client.cookies.clear()
        other = client.post(
            "/api/auth/login",
            json={"email": "other-lockout@example.com", "password": "CorrectPassword123!"},
        )
        assert other.status_code == 200

        # Simulate the cooldown expiring, then a successful login resets the counter.
        from app.security.rate_limiter import rate_limiter

        rate_limiter.reset()
        client.cookies.clear()

        for _ in range(2):
            assert (
                client.post(
                    "/api/auth/login",
                    json={"email": "lockout@example.com", "password": "WrongPassword!"},
                ).status_code
                == 401
            )
        ok = client.post(
            "/api/auth/login",
            json={"email": "lockout@example.com", "password": "CorrectPassword123!"},
        )
        assert ok.status_code == 200
        client.cookies.clear()

        # Because the success reset the failure key, two fresh failures still
        # return 401 instead of immediately tripping the lockout.
        for _ in range(2):
            assert (
                client.post(
                    "/api/auth/login",
                    json={"email": "lockout@example.com", "password": "WrongPassword!"},
                ).status_code
                == 401
            )
    finally:
        monkeypatch.delenv("RATE_LIMIT_LOGIN_MAX_ATTEMPTS", raising=False)
        monkeypatch.delenv("RATE_LIMIT_LOGIN_LOCKOUT_SECONDS", raising=False)
        get_settings.cache_clear()


def test_missing_csrf_token_on_cookie_authenticated_endpoint_returns_403(client: TestClient):
    auth = register_user(client, "missing-csrf@example.com", "Missing CSRF")
    assert csrf_headers(auth)

    response = client.post("/api/families", json={"name": "No Token Family"})
    assert response.status_code == 403
    assert response.json()["detail"] == "Missing or invalid CSRF token."
