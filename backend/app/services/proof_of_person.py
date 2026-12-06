import hashlib
import hmac
import struct
import time
import uuid

DEFAULT_STEP_SECONDS = 30
DEFAULT_DIGITS = 6
DEFAULT_WINDOW = 1


def hotp(secret: bytes, counter: int, digits: int = DEFAULT_DIGITS) -> str:
    """Compute an RFC 4226 HMAC-SHA1 HOTP code of ``digits`` length."""
    if counter < 0:
        raise ValueError("HOTP counter must be non-negative.")
    if not (1 <= digits <= 10):
        raise ValueError("HOTP digits must be between 1 and 10.")

    counter_bytes = struct.pack(">Q", counter)
    digest = hmac.new(secret, counter_bytes, hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    code_int = struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF
    return f"{code_int % (10**digits):0{digits}d}"


def totp(
    secret: bytes,
    at_time: float | int | None = None,
    step: int = DEFAULT_STEP_SECONDS,
    digits: int = DEFAULT_DIGITS,
) -> str:
    """Compute an RFC 6238 style TOTP code using HMAC-SHA1."""
    if step <= 0:
        raise ValueError("TOTP step must be positive.")
    ts = int(time.time()) if at_time is None else int(at_time)
    if ts < 0:
        raise ValueError("Timestamp must be non-negative.")
    counter = ts // step
    return hotp(secret, counter, digits=digits)


def seconds_remaining(at_time: float | int | None = None, step: int = DEFAULT_STEP_SECONDS) -> int:
    """Return whole seconds remaining in the current TOTP time step (1..step)."""
    if step <= 0:
        raise ValueError("TOTP step must be positive.")
    ts = int(time.time()) if at_time is None else int(at_time)
    return step - (ts % step)


def derive_member_secret(
    server_secret_key: str,
    family_id: uuid.UUID | str,
    member_id: uuid.UUID | str,
    rotation_counter: int,
) -> bytes:
    """Derive a per-member secret deterministically via HMAC-SHA256 without storing it."""
    if not server_secret_key:
        raise ValueError("Server secret key must be configured.")
    context = f"{family_id}:{member_id}:{rotation_counter}".encode("utf-8")
    return hmac.new(server_secret_key.encode("utf-8"), context, hashlib.sha256).digest()


def verify_code(
    secret: bytes,
    candidate_code: str,
    at_time: float | int | None = None,
    step: int = DEFAULT_STEP_SECONDS,
    digits: int = DEFAULT_DIGITS,
    window: int = DEFAULT_WINDOW,
) -> bool:
    """
    Verify a candidate TOTP code across ``[-window, +window]`` steps using
    constant-time comparison without short-circuiting.
    """
    if not isinstance(candidate_code, str):
        return False
    normalized = candidate_code.strip()
    if len(normalized) != digits or not normalized.isdigit():
        return False

    ts = int(time.time()) if at_time is None else int(at_time)
    if ts < 0:
        return False
    current_counter = ts // step

    matched = False
    for delta in range(-window, window + 1):
        counter = current_counter + delta
        if counter < 0:
            continue
        expected = hotp(secret, counter, digits=digits)
        if hmac.compare_digest(normalized, expected):
            matched = True
    return matched
