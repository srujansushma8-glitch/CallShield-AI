import hashlib
import hmac
import secrets
from typing import Tuple

from app.core.config import get_settings


def _normalize_secret_phrase(phrase: str) -> str:
    # Collapse internal whitespace and lowercase so elderly users aren't locked out by accidental spacing/caps
    return " ".join(phrase.strip().lower().split())


def compute_keyed_secret_hash(secret_value: str, salt: str | None = None) -> Tuple[str, str]:
    settings = get_settings()
    used_salt = salt or secrets.token_hex(16)
    normalized = _normalize_secret_phrase(secret_value)
    key = settings.safe_word_hmac_key.encode("utf-8")
    message = f"{used_salt}:{normalized}".encode("utf-8")
    digest = hmac.new(key, message, hashlib.sha256).hexdigest()
    return digest, used_salt


def verify_keyed_secret_hash(candidate_value: str, expected_hash: str, salt: str) -> bool:
    if not candidate_value or not candidate_value.strip():
        return False
    candidate_hash, _ = compute_keyed_secret_hash(candidate_value, salt=salt)
    return hmac.compare_digest(candidate_hash, expected_hash)
