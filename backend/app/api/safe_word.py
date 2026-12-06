import uuid
from datetime import datetime, timedelta, timezone
from typing import Tuple

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.api.deps import (
    get_client_ip,
    get_current_user,
    get_family_and_membership,
    require_family_admin,
)
from app.core.config import get_settings
from app.database.session import get_db
from app.models.family import FamilyGroup, FamilyMember, TrustedContact
from app.models.safe_word import ChallengeQuestion, SafeWordCredential, VerificationAttempt
from app.models.user import User
from app.schemas.safe_word import (
    ChallengeQuestionCreateRequest,
    ChallengeQuestionResponse,
    SafeWordOverviewResponse,
    SafeWordRotateRequest,
    SafeWordSetRequest,
    SafeWordStatusResponse,
    VerificationAttemptResponse,
    VerifyRequest,
    VerifyResponse,
)
from app.security.audit import record_audit_log
from app.security.rate_limiter import rate_limiter
from app.security.safe_word import compute_keyed_secret_hash, verify_keyed_secret_hash

router = APIRouter(prefix="/api/families/{family_id}", tags=["Safe-Word Protocol"])

SAFETY_NOTICE = (
    "IMPORTANT: A safe phrase or challenge answer is NOT proof of identity. "
    "It may be overheard, coerced, or compromised. Always confirm urgent requests "
    "by calling back independently on a previously trusted number."
)


def _get_active_cooldown(db: Session, family_id: uuid.UUID) -> datetime | None:
    now = datetime.now(timezone.utc)
    latest_cooldown = (
        db.query(VerificationAttempt)
        .filter(
            VerificationAttempt.family_id == family_id,
            VerificationAttempt.cooldown_until.is_not(None),
        )
        .order_by(VerificationAttempt.created_at.desc())
        .first()
    )
    if latest_cooldown and latest_cooldown.cooldown_until:
        cu = latest_cooldown.cooldown_until
        if cu.tzinfo is None:
            cu = cu.replace(tzinfo=timezone.utc)
        if cu > now:
            return cu
    return None


def _count_recent_failures(db: Session, family_id: uuid.UUID, window_seconds: int = 900) -> int:
    cutoff = datetime.now(timezone.utc) - timedelta(seconds=window_seconds)
    attempts = (
        db.query(VerificationAttempt)
        .filter(
            VerificationAttempt.family_id == family_id,
            VerificationAttempt.created_at >= cutoff,
        )
        .order_by(VerificationAttempt.created_at.desc())
        .limit(10)
        .all()
    )
    consecutive_failures = 0
    for att in attempts:
        if att.success:
            break
        consecutive_failures += 1
    return consecutive_failures


def _build_callback_procedure(db: Session, family_id: uuid.UUID) -> str:
    contacts = db.query(TrustedContact).filter(TrustedContact.family_id == family_id).limit(3).all()
    if contacts:
        names = ", ".join(f"{c.name} ({c.verification_channel})" for c in contacts)
        return (
            f"Hang up immediately and place an independent callback to a saved trusted contact: {names}. "
            "Never use a phone number supplied by the caller."
        )
    return (
        "Hang up immediately and place an independent callback using a previously saved phone number "
        "or contact another family member directly."
    )


@router.get("/safe-word", response_model=SafeWordOverviewResponse)
def get_safe_word_overview(
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(get_family_and_membership),
    db: Session = Depends(get_db),
) -> SafeWordOverviewResponse:
    family, _ = family_and_member
    active = (
        db.query(SafeWordCredential)
        .filter(SafeWordCredential.family_id == family.id, SafeWordCredential.is_active.is_(True))
        .order_by(SafeWordCredential.version.desc())
        .first()
    )
    questions = (
        db.query(ChallengeQuestion)
        .filter(ChallengeQuestion.family_id == family.id, ChallengeQuestion.is_active.is_(True))
        .order_by(ChallengeQuestion.created_at.desc())
        .limit(50)
        .all()
    )
    attempts = (
        db.query(VerificationAttempt)
        .filter(VerificationAttempt.family_id == family.id)
        .order_by(VerificationAttempt.created_at.desc())
        .limit(15)
        .all()
    )
    status_obj = SafeWordStatusResponse(
        family_id=family.id,
        configured=active is not None,
        version=active.version if active else 0,
        hint=active.hint if active else None,
        rotated_at=active.rotated_at if active else None,
        safety_notice=SAFETY_NOTICE,
    )
    return SafeWordOverviewResponse(
        status=status_obj,
        challenge_questions=[ChallengeQuestionResponse.model_validate(q) for q in questions],
        recent_attempts=[VerificationAttemptResponse.model_validate(a) for a in attempts],
    )


@router.post(
    "/safe-word", response_model=SafeWordStatusResponse, status_code=status.HTTP_201_CREATED
)
def set_safe_word(
    payload: SafeWordSetRequest,
    request: Request,
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(require_family_admin),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SafeWordStatusResponse:
    family, _ = family_and_member
    existing_active = (
        db.query(SafeWordCredential)
        .filter(SafeWordCredential.family_id == family.id, SafeWordCredential.is_active.is_(True))
        .all()
    )
    max_version = (
        db.query(SafeWordCredential.version)
        .filter(SafeWordCredential.family_id == family.id)
        .order_by(SafeWordCredential.version.desc())
        .first()
    )
    next_version = (max_version[0] + 1) if max_version else 1

    for old in existing_active:
        old.is_active = False

    digest, salt = compute_keyed_secret_hash(payload.safe_phrase)
    cred = SafeWordCredential(
        family_id=family.id,
        created_by_id=current_user.id,
        phrase_hmac_hash=digest,
        salt=salt,
        version=next_version,
        hint=payload.hint.strip() if payload.hint else None,
        is_active=True,
        rotated_at=datetime.now(timezone.utc),
    )
    db.add(cred)

    record_audit_log(
        db,
        action="safe_word.set",
        resource_type="safe_word_credential",
        status="success",
        user_id=current_user.id,
        family_id=family.id,
        metadata={"version": next_version},
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(cred)

    return SafeWordStatusResponse(
        family_id=family.id,
        configured=True,
        version=cred.version,
        hint=cred.hint,
        rotated_at=cred.rotated_at,
        safety_notice=SAFETY_NOTICE,
    )


@router.post("/safe-word/rotate", response_model=SafeWordStatusResponse)
def rotate_safe_word(
    payload: SafeWordRotateRequest,
    request: Request,
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(require_family_admin),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SafeWordStatusResponse:
    return set_safe_word(
        payload=SafeWordSetRequest(safe_phrase=payload.new_safe_phrase, hint=payload.hint),
        request=request,
        family_and_member=family_and_member,
        db=db,
        current_user=current_user,
    )


@router.post(
    "/challenge-questions",
    response_model=ChallengeQuestionResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_challenge_question(
    payload: ChallengeQuestionCreateRequest,
    request: Request,
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(require_family_admin),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ChallengeQuestionResponse:
    family, _ = family_and_member
    digest, salt = compute_keyed_secret_hash(payload.answer)
    question = ChallengeQuestion(
        family_id=family.id,
        created_by_id=current_user.id,
        question_text=payload.question_text.strip(),
        answer_hmac_hash=digest,
        salt=salt,
        is_active=True,
    )
    db.add(question)
    db.flush()
    record_audit_log(
        db,
        action="safe_word.challenge_question.add",
        resource_type="challenge_question",
        resource_id=str(question.id),
        status="success",
        user_id=current_user.id,
        family_id=family.id,
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(question)
    return ChallengeQuestionResponse.model_validate(question)


@router.post("/verify", response_model=VerifyResponse)
def verify_safe_word_or_challenge(
    payload: VerifyRequest,
    request: Request,
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(get_family_and_membership),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> VerifyResponse:
    settings = get_settings()
    family, _ = family_and_member
    ip = get_client_ip(request)
    callback_proc = _build_callback_procedure(db, family.id)

    # Check active cooldown after repeated failures
    active_cooldown = _get_active_cooldown(db, family.id)
    if active_cooldown:
        retry_secs = max(1, int((active_cooldown - datetime.now(timezone.utc)).total_seconds()))
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=(
                "Verification is temporarily in cooldown after repeated failed attempts. "
                "Use independent callback verification immediately."
            ),
            headers={"Retry-After": str(retry_secs)},
        )

    # Sliding-window rate limit per family + user
    rl = rate_limiter.check(
        f"verify:{family.id}:{current_user.id}",
        limit=settings.rate_limit_verify_max_attempts,
        window_seconds=60,
    )
    if not rl.allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many verification attempts. Please pause and use independent callback verification.",
            headers={"Retry-After": str(rl.retry_after_seconds)},
        )

    verified = False
    failure_reason: str | None = None

    if payload.method == "safe_word":
        if not payload.candidate_phrase:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Candidate phrase is required.",
            )
        cred = (
            db.query(SafeWordCredential)
            .filter(
                SafeWordCredential.family_id == family.id, SafeWordCredential.is_active.is_(True)
            )
            .order_by(SafeWordCredential.version.desc())
            .first()
        )
        if not cred:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No active safe phrase has been configured for this family yet.",
            )
        verified = verify_keyed_secret_hash(
            payload.candidate_phrase, cred.phrase_hmac_hash, cred.salt
        )
        if not verified:
            failure_reason = "Candidate safe phrase did not match active credential."

    elif payload.method == "challenge_question":
        if not payload.challenge_question_id or not payload.candidate_answer:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Challenge question ID and candidate answer are required.",
            )
        question = (
            db.query(ChallengeQuestion)
            .filter(
                ChallengeQuestion.id == payload.challenge_question_id,
                ChallengeQuestion.family_id == family.id,
                ChallengeQuestion.is_active.is_(True),
            )
            .first()
        )
        if not question:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Challenge question not found."
            )
        verified = verify_keyed_secret_hash(
            payload.candidate_answer, question.answer_hmac_hash, question.salt
        )
        if not verified:
            failure_reason = "Candidate answer did not match challenge question."

    cooldown_until = None
    max_failures = settings.rate_limit_verify_max_attempts
    if not verified:
        prior_failures = _count_recent_failures(db, family.id)
        total_failures = prior_failures + 1
        remaining = max(0, max_failures - total_failures)
        if total_failures >= max_failures:
            cooldown_secs = (
                family.safe_word_cooldown_seconds or settings.rate_limit_verify_cooldown_seconds
            )
            cooldown_until = datetime.now(timezone.utc) + timedelta(seconds=cooldown_secs)
    else:
        remaining = max_failures

    attempt = VerificationAttempt(
        family_id=family.id,
        attempted_by_id=current_user.id,
        trusted_contact_id=payload.trusted_contact_id,
        method=payload.method,
        success=verified,
        failure_reason=failure_reason,
        cooldown_until=cooldown_until,
        ip_address=ip,
    )
    db.add(attempt)

    record_audit_log(
        db,
        action="safe_word.verify",
        resource_type="verification_attempt",
        status="success" if verified else "failure",
        user_id=current_user.id,
        family_id=family.id,
        metadata={
            "method": payload.method,
            "verified": verified,
            "cooldown_triggered": cooldown_until is not None,
        },
        ip_address=ip,
    )
    db.commit()

    if verified:
        message = (
            "Verification phrase matched. HOWEVER, passing a safe-word check does NOT guarantee identity—"
            "phrases can be overheard or coerced. Complete an independent callback before taking action."
        )
    else:
        message = (
            "Verification failed. Treat this request as unverified, do not send money or codes, "
            "and place an independent callback using a saved trusted number."
        )

    return VerifyResponse(
        verified=verified,
        method=payload.method,
        message=message,
        identity_guarantee="not_guaranteed_callback_required",
        independent_callback_procedure=callback_proc,
        remaining_attempts_before_cooldown=remaining,
        cooldown_until=cooldown_until,
    )
