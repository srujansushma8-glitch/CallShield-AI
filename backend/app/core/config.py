from functools import lru_cache
from typing import List

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_INSECURE_SECRET_MARKERS = (
    "dev-only",
    "replace-with",
    "changeme",
    "insecure",
    "placeholder",
    "default-secret",
    "secret-key-here",
    "test-secret",
    "test-hmac",
    "example",
)

def _normalize_database_url(url: str) -> str:
    """Use the psycopg v3 driver for hosted Postgres URLs (postgres:// or postgresql://)."""
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url.removeprefix(prefix)
    return url


def _validate_production_secret(value: str, field_name: str) -> None:
    stripped = value.strip()
    lowered = stripped.lower()
    if len(stripped) < 32 or len(stripped.encode("utf-8")) < 32:
        raise ValueError(f"{field_name} must be at least 32 characters/bytes in production.")
    if any(marker in lowered for marker in _INSECURE_SECRET_MARKERS):
        raise ValueError(
            f"{field_name} cannot use a development, test, or placeholder secret in production."
        )
    if len(set(stripped)) < 10:
        raise ValueError(f"{field_name} has insufficient entropy for production use.")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "CALLSHIELD AI"
    environment: str = "development"
    debug: bool = False

    # Default to SQLite for zero-config local dev if Postgres is not started;
    # set DATABASE_URL=postgresql+psycopg://... in .env or Render for PostgreSQL.
    database_url: str = "sqlite:///./callshield_dev.db"

    secret_key: str = "dev-only-insecure-secret-key-change-in-production-32bytes"
    safe_word_hmac_key: str = "dev-only-safe-word-hmac-key-change-in-production-32bytes"

    session_cookie_name: str = "callshield_session"
    session_ttl_hours: int = 24
    cookie_secure: bool = False
    cookie_samesite: str = "lax"
    trust_proxy_headers: bool = False

    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    max_request_bytes: int = 11 * 1024 * 1024
    max_audio_upload_bytes: int = 10 * 1024 * 1024
    upload_dir: str = "./uploads"

    rate_limit_auth_per_minute: int = 30
    rate_limit_verify_max_attempts: int = 5
    rate_limit_verify_cooldown_seconds: int = 300
    rate_limit_proof_verify_max_attempts: int = 5
    rate_limit_proof_verify_window_seconds: int = 300
    rate_limit_approvals_per_minute: int = 30
    rate_limit_scan_per_minute: int = 60
    rate_limit_login_max_attempts: int = 5
    rate_limit_login_lockout_seconds: int = 900

    proof_of_person_step_seconds: int = 30
    proof_of_person_digits: int = 6

    approval_cooling_off_high_risk_seconds: int = 600
    approval_cooling_off_default_seconds: int = 120
    approval_expiry_seconds: int = 86400

    # Optional Redis-backed distributed rate limiting. When empty, the in-memory
    # sliding-window limiter is used (fine for local development and single workers).
    redis_url: str = ""

    ai_provider: str = "none"
    ai_api_key: str = ""
    ai_model: str = "gemini-2.5-flash"
    ai_timeout_seconds: float = 12.0

    stt_provider: str = "none"
    stt_api_key: str = ""
    audio_forensics_provider: str = "none"
    audio_forensics_api_key: str = ""

    @model_validator(mode="after")
    def validate_security_settings(self) -> "Settings":
           self.database_url = _normalize_database_url(self.database_url)
        self.cookie_samesite = self.cookie_samesite.strip().lower()
        if self.cookie_samesite not in {"lax", "strict", "none"}:
            raise ValueError("COOKIE_SAMESITE must be one of: lax, strict, none.")

        if self.cookie_samesite == "none" and not self.cookie_secure:
            raise ValueError("COOKIE_SECURE must be true when COOKIE_SAMESITE is 'none'.")

        if not (1 <= self.session_ttl_hours <= 168):
            raise ValueError("SESSION_TTL_HOURS must be between 1 and 168 hours.")

        origins = self.cors_origin_list
        if "*" in origins:
            raise ValueError(
                "Wildcard '*' CORS_ORIGINS is not permitted when credentials are enabled."
            )

        if self.is_production:
            if self.debug:
                raise ValueError("DEBUG must be false when ENVIRONMENT=production.")
            if not self.cookie_secure:
                raise ValueError("COOKIE_SECURE must be true when ENVIRONMENT=production.")
            _validate_production_secret(self.secret_key, "SECRET_KEY")
            _validate_production_secret(self.safe_word_hmac_key, "SAFE_WORD_HMAC_KEY")
            if self.secret_key.strip() == self.safe_word_hmac_key.strip():
                raise ValueError(
                    "SECRET_KEY and SAFE_WORD_HMAC_KEY must be distinct in production."
                )
            if not origins:
                raise ValueError(
                    "CORS_ORIGINS must specify at least one explicit origin in production."
                )
            for origin in origins:
                if not origin.startswith("https://"):
                    raise ValueError(
                        "All CORS_ORIGINS must use https:// when ENVIRONMENT=production."
                    )

        return self

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
