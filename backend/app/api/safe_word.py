from typing import Tuple

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from app.api.deps import (
    get_client_ip,
    get_current_user,
    get_family_and_membership,
    require_family_admin,
)
from app.database.session import get_db
from app.models.family import FamilyGroup, FamilyMember
from app.models.user import User
from app.schemas.safe_word import (
    ChallengeQuestionCreateRequest,
    ChallengeQuestionResponse,
    SafeWordOverviewResponse,
    SafeWordRotateRequest,
    SafeWordSetRequest,
    SafeWordStatusResponse,
    VerifyRequest,
    VerifyResponse,
)
from app.services.safe_word import (
    SAFETY_NOTICE,
    create_challenge_question,
    execute_verification,
    get_overview,
    set_or_rotate_safe_word,
)

__all__ = ["SAFETY_NOTICE", "router"]

router = APIRouter(prefix="/api/families/{family_id}", tags=["Safe-Word Protocol"])


@router.get("/safe-word", response_model=SafeWordOverviewResponse)
def get_safe_word_overview(
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(get_family_and_membership),
    db: Session = Depends(get_db),
) -> SafeWordOverviewResponse:
    family, _ = family_and_member
    return get_overview(db, family_id=family.id)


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
    return set_or_rotate_safe_word(
        db,
        family=family,
        payload=payload,
        current_user=current_user,
        ip_address=get_client_ip(request),
    )


@router.post("/safe-word/rotate", response_model=SafeWordStatusResponse)
def rotate_safe_word(
    payload: SafeWordRotateRequest,
    request: Request,
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(require_family_admin),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SafeWordStatusResponse:
    family, _ = family_and_member
    return set_or_rotate_safe_word(
        db,
        family=family,
        payload=SafeWordSetRequest(safe_phrase=payload.new_safe_phrase, hint=payload.hint),
        current_user=current_user,
        ip_address=get_client_ip(request),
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
    return create_challenge_question(
        db,
        family=family,
        payload=payload,
        current_user=current_user,
        ip_address=get_client_ip(request),
    )


@router.post("/verify", response_model=VerifyResponse)
def verify_safe_word_or_challenge(
    payload: VerifyRequest,
    request: Request,
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(get_family_and_membership),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> VerifyResponse:
    family, _ = family_and_member
    return execute_verification(
        db,
        family=family,
        payload=payload,
        current_user=current_user,
        ip_address=get_client_ip(request),
    )
