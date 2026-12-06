import time
from typing import Tuple

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, get_current_user, get_family_and_membership_or_404
from app.core.config import get_settings
from app.database.session import get_db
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
from app.security.rate_limiter import rate_limiter
from app.services.proof_of_person import (
    derive_member_secret,
    seconds_remaining,
    totp,
    verify_code,
)

router = APIRouter(prefix="/api/families/{family_id}/proof", tags=["Proof of Person"])

_GENERIC_VERIFY_FAILURE_MSG = (
    "Verification failed. The code or selected family member could not be verified."
)
_DUMMY_SECRET = b"callshield-constant-timing-dummy-secret"


@router.get("/me", response_model=ProofCodeMeResponse)
def get_my_proof_code(
    response: Response,
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(get_family_and_membership_or_404),
) -> ProofCodeMeResponse:
    settings = get_settings()
    family, membership = family_and_member
    step = settings.proof_of_person_step_seconds
    digits = settings.proof_of_person_digits
    now = int(time.time())

    secret = derive_member_secret(
        settings.secret_key,
        family.id,
        membership.id,
        membership.rotation_counter,
    )
    code = totp(secret, at_time=now, step=step, digits=digits)
    remaining = seconds_remaining(at_time=now, step=step)

    response.headers["Cache-Control"] = "no-store"
    response.headers["Pragma"] = "no-cache"
    return ProofCodeMeResponse(
        code=code,
        seconds_remaining=remaining,
        step_seconds=step,
        rotation_counter=membership.rotation_counter,
    )


@router.post("/rotate", response_model=ProofRotateResponse)
def rotate_my_proof_secret(
    request: Request,
    response: Response,
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(get_family_and_membership_or_404),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProofRotateResponse:
    family, membership = family_and_member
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
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(membership)

    response.headers["Cache-Control"] = "no-store"
    response.headers["Pragma"] = "no-cache"
    return ProofRotateResponse(
        rotation_counter=membership.rotation_counter,
        message="Your Proof-of-Person secret was rotated. Previous codes are no longer valid.",
    )


@router.post("/verify", response_model=ProofVerifyResponse)
def verify_member_proof_code(
    payload: ProofVerifyRequest,
    request: Request,
    response: Response,
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(get_family_and_membership_or_404),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProofVerifyResponse:
    settings = get_settings()
    family, caller_member = family_and_member
    ip = get_client_ip(request)

    rl = rate_limiter.check(
        f"proof_verify:{family.id}:{caller_member.id}:{payload.member_id}",
        limit=settings.rate_limit_proof_verify_max_attempts,
        window_seconds=settings.rate_limit_proof_verify_window_seconds,
    )
    if not rl.allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many Proof-of-Person verification attempts. Pause and try again later.",
            headers={"Retry-After": str(rl.retry_after_seconds)},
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
    event = ProofVerificationEvent(
        family_id=family.id,
        verifier_member_id=caller_member.id,
        target_member_id=recorded_target_id,
        verifier_display_name=verifier_name,
        target_display_name=target_display_name,
        verified=verified,
    )
    db.add(event)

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
        ip_address=ip,
    )
    db.commit()

    response.headers["Cache-Control"] = "no-store"
    response.headers["Pragma"] = "no-cache"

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


@router.get("/history", response_model=ProofHistoryListResponse)
def list_proof_verification_history(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(get_family_and_membership_or_404),
    db: Session = Depends(get_db),
) -> ProofHistoryListResponse:
    family, _ = family_and_member
    base_query = db.query(ProofVerificationEvent).filter(
        ProofVerificationEvent.family_id == family.id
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
