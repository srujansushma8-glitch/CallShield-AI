import os
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

# Configure isolated test environment BEFORE importing app modules
_TEST_DIR = tempfile.mkdtemp(prefix="callshield_test_")
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_TEST_DIR) / 'test.db'}"
os.environ["SECRET_KEY"] = "test-secret-key-for-pytest-only-32-bytes-min"
os.environ["SAFE_WORD_HMAC_KEY"] = "test-hmac-key-for-pytest-only-32-bytes-min"
os.environ["UPLOAD_DIR"] = str(Path(_TEST_DIR) / "uploads")
os.environ["RATE_LIMIT_AUTH_PER_MINUTE"] = "200"
os.environ["RATE_LIMIT_VERIFY_MAX_ATTEMPTS"] = "5"
os.environ["RATE_LIMIT_VERIFY_COOLDOWN_SECONDS"] = "300"
os.environ["AI_PROVIDER"] = "none"

from app.core.config import get_settings  # noqa: E402

get_settings.cache_clear()

from app.database.base import Base  # noqa: E402
from app.database.session import get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.security.rate_limiter import rate_limiter  # noqa: E402
from app.services.drills import seed_drill_scenarios  # noqa: E402

TEST_ENGINE = create_engine(
    os.environ["DATABASE_URL"],
    connect_args={"check_same_thread": False},
    future=True,
)


@event.listens_for(TEST_ENGINE, "connect")
def _set_sqlite_pragma(dbapi_connection, _connection_record):
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=TEST_ENGINE)


@pytest.fixture(autouse=True)
def reset_db_and_limits():
    rate_limiter.reset()
    Base.metadata.drop_all(bind=TEST_ENGINE)
    Base.metadata.create_all(bind=TEST_ENGINE)
    db = TestingSessionLocal()
    try:
        seed_drill_scenarios(db)
    finally:
        db.close()

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    yield
    app.dependency_overrides.clear()


@pytest.fixture()
def client():
    with TestClient(app) as c:
        yield c


def register_user(
    client: TestClient, email: str, full_name: str = "Test User", password: str = "StrongPass123!"
):
    resp = client.post(
        "/api/auth/register",
        json={"email": email, "full_name": full_name, "password": password},
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def csrf_headers(auth_payload: dict) -> dict:
    return {"X-CSRF-Token": auth_payload["csrf_token"]}
