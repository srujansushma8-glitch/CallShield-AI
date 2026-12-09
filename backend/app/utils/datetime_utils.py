"""Shared UTC datetime helpers."""

from datetime import datetime, timezone


def ensure_utc(dt: datetime) -> datetime:
    """Normalize a naive or offset datetime into timezone-aware UTC."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)
