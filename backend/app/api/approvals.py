import uuid
from typing import Tuple

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, get_current_user, get_family_and_membership_or_404
from app.core.config import get_settings
from app.database.session import get_db
from app.models.approval import ApprovalStatus
from app.models.family import FamilyGroup, FamilyMember
from app.models.user import User
from app.schemas.approval import (
    ActionApprovalCreateRequest,
    ActionApprovalListResponse,
    ActionApprovalResponse,
)
from app.security.rate_limiter import enforce_rate_limit
from app.services.approvals import (
    cancel_approval_request,
    create_approval_request,
    decide_approval_request,
    list_family_approvals,
)

family_approvals_router = APIRouter(
    prefix="/api/families/{family_id}/approvals", tags=["Guardian Co-Approval"]
)
approvals_router = APIRouter(prefix="/api/approvals", tags=["Guardian Co-Approval"])


def _enforce_approval_rate_limit(user_id: uuid.UUID) -> None:
    settings = get_settings()
    enforce_rate_limit(
        f"approvals:{user_id}",
        limit=settings.rate_limit_approvals_per_minute,
        window_seconds=60,
        detail="Too many approval requests. Please wait a moment.",
    )


@family_approvals_router.post(
    "", response_model=ActionApprovalResponse, status_code=status.HTTP_201_CREATED
)
def create_action_approval(
    payload: ActionApprovalCreateRequest,
    request: Request,
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(get_family_and_membership_or_404),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ActionApprovalResponse:
    _enforce_approval_rate_limit(current_user.id)
    family, _ = family_and_member
    return create_approval_request(
        db,
        family_id=family.id,
        payload=payload,
        current_user=current_user,
        ip_address=get_client_ip(request),
    )


@family_approvals_router.get("", response_model=ActionApprovalListResponse)
def list_action_approvals(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(get_family_and_membership_or_404),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ActionApprovalListResponse:
    _enforce_approval_rate_limit(current_user.id)
    family, _ = family_and_member
    return list_family_approvals(db, family_id=family.id, page=page, page_size=page_size)


@approvals_router.post("/{approval_id}/approve", response_model=ActionApprovalResponse)
def approve_action_request(
    approval_id: uuid.UUID,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ActionApprovalResponse:
    _enforce_approval_rate_limit(current_user.id)
    return decide_approval_request(
        db,
        approval_id=approval_id,
        decision=ApprovalStatus.APPROVED,
        current_user=current_user,
        ip_address=get_client_ip(request),
    )


@approvals_router.post("/{approval_id}/reject", response_model=ActionApprovalResponse)
def reject_action_request(
    approval_id: uuid.UUID,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ActionApprovalResponse:
    _enforce_approval_rate_limit(current_user.id)
    return decide_approval_request(
        db,
        approval_id=approval_id,
        decision=ApprovalStatus.REJECTED,
        current_user=current_user,
        ip_address=get_client_ip(request),
    )


@approvals_router.post("/{approval_id}/cancel", response_model=ActionApprovalResponse)
def cancel_action_request(
    approval_id: uuid.UUID,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ActionApprovalResponse:
    _enforce_approval_rate_limit(current_user.id)
    return cancel_approval_request(
        db,
        approval_id=approval_id,
        current_user=current_user,
        ip_address=get_client_ip(request),
    )
