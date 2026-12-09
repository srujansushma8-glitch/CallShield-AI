"""Alembic migration roundtrip, API failure handling, and infrastructure integration tests."""

import os
import tempfile
import uuid
from pathlib import Path

import pytest
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect

from alembic import command
from app.core.config import get_settings
from app.models.user import User
from app.security.rate_limiter import HybridRateLimiter, RedisSlidingWindowRateLimiter
from tests.conftest import TestingSessionLocal, csrf_headers, register_user

EXPECTED_TABLES = {
    "users",
    "user_sessions",
    "family_groups",
    "family_members",
    "trusted_contacts",
    "safe_word_credentials",
    "challenge_questions",
    "verification_attempts",
    "proof_verification_events",
    "action_approvals",
    "scans",
    "detected_signals",
    "incidents",
    "drill_scenarios",
    "drill_attempts",
    "audit_logs",
    "voice_analyses",
}


def test_alembic_upgrade_and_downgrade_roundtrip(monkeypatch: pytest.MonkeyPatch) -> None:
    """Verify migrations cleanly create, downgrade, and recreate all 17 tables and indexes."""
    tmp_dir = tempfile.mkdtemp(prefix="callshield_alembic_")
    db_path = Path(tmp_dir) / "alembic_roundtrip.db"
    db_url = f"sqlite:///{db_path.as_posix()}"

    monkeypatch.setenv("DATABASE_URL", db_url)
    get_settings.cache_clear()
    try:
        alembic_ini = Path(__file__).resolve().parents[1] / "alembic.ini"
        cfg = Config(str(alembic_ini))
        cfg.set_main_option("path_separator", "os")
        cfg.set_main_option("sqlalchemy.url", db_url)

        command.upgrade(cfg, "head")
        engine = create_engine(db_url, future=True)
        try:
            inspector = inspect(engine)
            tables = set(inspector.get_table_names())
            assert EXPECTED_TABLES.issubset(tables)

            proof_indexes = {
                idx["name"] for idx in inspector.get_indexes("proof_verification_events")
            }
            approval_indexes = {idx["name"] for idx in inspector.get_indexes("action_approvals")}
            assert "ix_proof_verification_events_family_created" in proof_indexes
            assert "ix_action_approvals_family_status_created" in approval_indexes
        finally:
            engine.dispose()

        command.downgrade(cfg, "base")
        engine_after_down = create_engine(db_url, future=True)
        try:
            tables_after_down = set(inspect(engine_after_down).get_table_names())
            assert not (EXPECTED_TABLES & tables_after_down)
        finally:
            engine_after_down.dispose()

        command.upgrade(cfg, "head")
    finally:
        get_settings.cache_clear()


def test_deactivated_user_login_returns_403(client: TestClient) -> None:
    email = "deactivated@example.com"
    register_user(client, email, full_name="Deactivated User")
    client.post("/api/auth/logout")

    db = TestingSessionLocal()
    try:
        user = db.query(User).filter(User.email == email).first()
        assert user is not None
        user.is_active = False
        db.commit()
    finally:
        db.close()

    resp = client.post("/api/auth/login", json={"email": email, "password": "StrongPass123!"})
    assert resp.status_code == 403
    assert "deactivated" in resp.json()["detail"].lower()


def test_incident_scan_authorization_and_invalid_uuids(client: TestClient) -> None:
    owner_auth = register_user(client, "owner-inc@example.com", full_name="Owner")
    scan_resp = client.post(
        "/api/scans",
        headers=csrf_headers(owner_auth),
        json={
            "communication_type": "call_transcript",
            "input_text": "Send urgent wire transfer today.",
        },
    )
    assert scan_resp.status_code == 201
    private_scan_id = scan_resp.json()["id"]

    # Nonexistent scan_id -> 404
    missing_scan_resp = client.post(
        "/api/incidents",
        headers=csrf_headers(owner_auth),
        json={
            "scan_id": str(uuid.uuid4()),
            "title": "Suspicious call",
            "description": "Caller requested an urgent wire transfer.",
            "channel": "phone_call",
            "severity": "high",
            "callback_verified": True,
        },
    )
    assert missing_scan_resp.status_code == 404

    # Another user referencing private personal scan -> 403
    other_auth = register_user(client, "other-inc@example.com", full_name="Other")
    forbidden_scan_resp = client.post(
        "/api/incidents",
        headers=csrf_headers(other_auth),
        json={
            "scan_id": private_scan_id,
            "title": "Unauthorized reference",
            "description": "Trying to link someone else's personal scan.",
            "channel": "phone_call",
            "severity": "medium",
            "callback_verified": False,
        },
    )
    assert forbidden_scan_resp.status_code == 403

    # Malformed UUID parameters consistently return 422
    assert client.get("/api/families/not-a-uuid").status_code == 422
    assert client.get("/api/incidents/not-a-uuid").status_code == 422
    assert (
        client.post(
            "/api/approvals/not-a-uuid/approve", headers=csrf_headers(other_auth)
        ).status_code
        == 422
    )


def test_hybrid_rate_limiter_falls_back_gracefully_when_redis_unreachable(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("REDIS_URL", "redis://127.0.0.1:6399/15")
    get_settings.cache_clear()
    try:
        limiter = HybridRateLimiter()
        first = limiter.check("fallback:key", limit=2, window_seconds=60)
        second = limiter.check("fallback:key", limit=2, window_seconds=60)
        third = limiter.check("fallback:key", limit=2, window_seconds=60)
        assert first.allowed is True
        assert second.allowed is True
        assert third.allowed is False
        assert third.retry_after_seconds >= 1
    finally:
        get_settings.cache_clear()


@pytest.mark.skipif(
    not os.getenv("TEST_POSTGRES_URL"),
    reason="Set TEST_POSTGRES_URL to run live PostgreSQL migration & CRUD verification.",
)
def test_live_postgresql_migrations_and_engine(monkeypatch: pytest.MonkeyPatch) -> None:
    pg_url = os.environ["TEST_POSTGRES_URL"]
    monkeypatch.setenv("DATABASE_URL", pg_url)
    get_settings.cache_clear()
    try:
        alembic_ini = Path(__file__).resolve().parents[1] / "alembic.ini"
        cfg = Config(str(alembic_ini))
        cfg.set_main_option("path_separator", "os")
        cfg.set_main_option("sqlalchemy.url", pg_url)
        command.upgrade(cfg, "head")
        engine = create_engine(pg_url, future=True)
        try:
            tables = set(inspect(engine).get_table_names())
            assert EXPECTED_TABLES.issubset(tables)
        finally:
            engine.dispose()
    finally:
        get_settings.cache_clear()


@pytest.mark.skipif(
    not os.getenv("TEST_REDIS_URL"),
    reason="Set TEST_REDIS_URL to run live Redis sliding-window integration tests.",
)
def test_live_redis_sliding_window_rate_limiter() -> None:
    import redis

    client = redis.Redis.from_url(os.environ["TEST_REDIS_URL"], decode_responses=True)
    limiter = RedisSlidingWindowRateLimiter(client)
    test_key = f"it:{uuid.uuid4()}"
    try:
        assert limiter.check(test_key, limit=2, window_seconds=30).allowed is True
        assert limiter.check(test_key, limit=2, window_seconds=30).allowed is True
        blocked = limiter.check(test_key, limit=2, window_seconds=30)
        assert blocked.allowed is False
        assert blocked.retry_after_seconds >= 1
    finally:
        limiter.reset_key(test_key)
