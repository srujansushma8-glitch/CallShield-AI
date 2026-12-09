"""Proof-of-Person HOTP/TOTP cryptographic primitives and verification workflow services."""

import hashlib
import hmac
import struct
import time
import uuid

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.family import FamilyGroup, FamilyMember
from app.models.proof_of_person import ProofVerificationEvent
from app.models.user import User
from app.schemas.proof_of_person import (
    ProofCodeMeResponse,
    ProofHistoryListResponse,
    ProofRotateResponse,
    ProofVerificationEventResponse,
    ProofVerifyRequest,
    ProofVerifyResponse,
)
from app.security.audit import record_audit_log
from app.security.rate_limiter import enforce_rate_limit

DEFAULT_STEP_SECONDS = 30
DEFAULT_DIGITS = 6
DEFAULT_WINDOW = 1

_GENERIC_VERIFY_FAILURE_MSG = (
    "Verification failed. The code or selected family member could not be verified."
)
_DUMMY_SECRET = b"callshield-constant-timing-dummy-secret"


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


def get_member_proof_code(*, family: FamilyGroup, membership: FamilyMember) -> ProofCodeMeResponse:
    """Generate the active Proof-of-Person rotating code for the calling member."""
    settings = get_settings()
    step = settings.proof_of_person_step_seconds
    digits = settings.proof_of_person_digits
    now = int(time.time())

    secret = derive_member_secret(
        settings.secret_key,
        family.id,
        membership.id,
        membership.rotation_counter,
    )
    return ProofCodeMeResponse(
        code=totp(secret, at_time=now, step=step, digits=digits),
        seconds_remaining=seconds_remaining(at_time=now, step=step),
        step_seconds=step,
        rotation_counter=membership.rotation_counter,
    )


def rotate_member_proof_secret(
    db: Session,
    *,
    family: FamilyGroup,
    membership: FamilyMember,
    current_user: User,
    ip_address: str,
) -> ProofRotateResponse:
    """Increment ``rotation_counter`` to invalidate all previously generated codes."""
    membership.rotation_counter += 1
    record_audit_log(
        db,
        action="proof_of_person.rotate",
        resource_type="family_member",
        resource_id=str(membership.id),
        status="success",
        user_id=current_user.id,
        family_id=family.id,
        metadata={"rotation_counter": membership.rotation_counter},
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(membership)
    return ProofRotateResponse(
        rotation_counter=membership.rotation_counter,
        message="Your Proof-of-Person secret was rotated. Previous codes are no longer valid.",
    )


def verify_member_proof_code(
    db: Session,
    *,
    family: FamilyGroup,
    caller_member: FamilyMember,
    payload: ProofVerifyRequest,
    current_user: User,
    ip_address: str,
) -> ProofVerifyResponse:
    """Rate-limit and verify another member's rotating code, logging without storing the code."""
    settings = get_settings()
    enforce_rate_limit(
        f"proof_verify:{family.id}:{caller_member.id}:{payload.member_id}",
        limit=settings.rate_limit_proof_verify_max_attempts,
        window_seconds=settings.rate_limit_proof_verify_window_seconds,
        detail="Too many Proof-of-Person verification attempts. Pause and try again later.",
    )

    step = settings.proof_of_person_step_seconds
    digits = settings.proof_of_person_digits
    now = int(time.time())

    target_member = (
        db.query(FamilyMember)
        .filter(
            FamilyMember.id == payload.member_id,
            FamilyMember.family_id == family.id,
            FamilyMember.status == "active",
            FamilyMember.id != caller_member.id,
        )
        .first()
    )

    if target_member is None:
        # Constant-time dummy check so invalid/cross-family member IDs do not leak via timing.
        verify_code(_DUMMY_SECRET, payload.code, at_time=now, step=step, digits=digits)
        verified = False
        target_display_name: str | None = None
        recorded_target_id = None
    else:
        secret = derive_member_secret(
            settings.secret_key,
            family.id,
            target_member.id,
            target_member.rotation_counter,
        )
        verified = verify_code(secret, payload.code, at_time=now, step=step, digits=digits)
        target_display_name = target_member.display_name or target_member.invited_email
        recorded_target_id = target_member.id

    verifier_name = caller_member.display_name or current_user.full_name
    db.add(
        ProofVerificationEvent(
            family_id=family.id,
            verifier_member_id=caller_member.id,
            target_member_id=recorded_target_id,
            verifier_display_name=verifier_name,
            target_display_name=target_display_name,
            verified=verified,
        )
    )
    record_audit_log(
        db,
        action="proof_of_person.verify",
        resource_type="proof_verification_event",
        status="success" if verified else "failure",
        user_id=current_user.id,
        family_id=family.id,
        metadata={
            "verifier_member_id": str(caller_member.id),
            "target_member_id": str(recorded_target_id) if recorded_target_id else None,
            "verified": verified,
        },
        ip_address=ip_address,
    )
    db.commit()

    if verified and target_display_name is not None:
        return ProofVerifyResponse(
            verified=True,
            member_display_name=target_display_name,
            message=(
                f"Code verified for {target_display_name}. They confirmed possession of their "
                "live Proof-of-Person device session."
            ),
        )

    return ProofVerifyResponse(
        verified=False,
        member_display_name=None,
        message=_GENERIC_VERIFY_FAILURE_MSG,
    )


def list_proof_history(
    db: Session,
    *,
    family_id: uuid.UUID,
    page: int,
    page_size: int,
) -> ProofHistoryListResponse:
    """Return newest-first paginated Proof-of-Person verification events."""
    base_query = db.query(ProofVerificationEvent).filter(
        ProofVerificationEvent.family_id == family_id
    )
    total = base_query.count()
    items = (
        base_query.order_by(ProofVerificationEvent.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return ProofHistoryListResponse(
        items=[ProofVerificationEventResponse.model_validate(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
    )
