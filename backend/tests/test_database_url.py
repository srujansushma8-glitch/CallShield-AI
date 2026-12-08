from app.core.config import _normalize_database_url


def test_hosted_postgres_urls_use_psycopg_driver() -> None:
    expected = "postgresql+psycopg://user:pass@host:5432/db"
    assert _normalize_database_url("postgres://user:pass@host:5432/db") == expected
    assert _normalize_database_url("postgresql://user:pass@host:5432/db") == expected


def test_explicit_driver_and_sqlite_urls_are_unchanged() -> None:
    assert _normalize_database_url("postgresql+psycopg://u:p@h/d") == "postgresql+psycopg://u:p@h/d"
    assert (
        _normalize_database_url("sqlite:///./callshield_dev.db") == "sqlite:///./callshield_dev.db"
    )
