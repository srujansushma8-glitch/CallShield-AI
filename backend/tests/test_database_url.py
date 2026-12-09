"""Unit tests for database URL normalization and security configuration validation."""

import pytest

from app.core.config import Settings, _normalize_database_url


def test_normalize_database_url_rewrites_postgres_schemes() -> None:
    assert (
        _normalize_database_url("postgres://user:pass@db.example.com:5432/callshield")
        == "postgresql+psycopg://user:pass@db.example.com:5432/callshield"
    )
    assert (
        _normalize_database_url("postgresql://user:pass@db.example.com:5432/callshield")
        == "postgresql+psycopg://user:pass@db.example.com:5432/callshield"
    )
    assert (
        _normalize_database_url("postgresql+psycopg://user:pass@db.example.com:5432/callshield")
        == "postgresql+psycopg://user:pass@db.example.com:5432/callshield"
    )
    assert (
        _normalize_database_url("sqlite:///./callshield_dev.db") == "sqlite:///./callshield_dev.db"
    )


def test_settings_validate_cookie_and_ttl_constraints() -> None:
    with pytest.raises(ValueError, match="COOKIE_SAMESITE"):
        Settings(cookie_samesite="invalid")

    with pytest.raises(ValueError, match="COOKIE_SECURE"):
        Settings(cookie_samesite="none", cookie_secure=False)

    with pytest.raises(ValueError, match="SESSION_TTL_HOURS"):
        Settings(session_ttl_hours=0)

    with pytest.raises(ValueError, match="CORS_ORIGINS"):
        Settings(
            environment="production",
            debug=False,
            cookie_secure=True,
            secret_key="prod-secret-alpha-beta-gamma-delta-1234567890",
            safe_word_hmac_key="prod-hmac-epsilon-zeta-eta-theta-0987654321",
            cors_origins="",
        )
