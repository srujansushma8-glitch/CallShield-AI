import uuid
from datetime import datetime, timedelta, timezone
from typing import Tuple

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_client_ip, get_current_user, get_family_and_membership_or_404
from app.core.config import get_settings
from app.database.session import get_db
from app.models.approval import ActionApproval, ApprovalStatus
from app.models.family import FamilyGroup, FamilyMember
from app.models.user import User
from app.schemas.approval import (
    ActionApprovalCreateRequest,
    ActionApprovalListResponse,
    ActionApprovalResponse,
)
from app.security.audit import record_audit_log
from app.security.rate_limiter import rate_limiter
from app.services.approvals import (
    ensure_utc,
    expire_stale_pending_approvals,
    get_cooling_off_seconds,
    serialize_approval,
)

family_approvals_router = APIRouter(
    prefix="/api/families/{family_id}/approvals", tags=["Guardian Co-Approval"]
)
approvals_router = APIRouter(prefix="/api/approvals", tags=["Guardian Co-Approval"])


def _enforce_approval_rate_limit(user_id: uuid.UUID) -> None:
    settings = get_settings()
    rl = rate_limiter.check(
        f"approvals:{user_id}",
        limit=settings.rate_limit_approvals_per_minute,
        window_seconds=60,
    )
    if not rl.allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many approval requests. Please wait a moment.",
            headers={"Retry-After": str(rl.retry_after_seconds)},
        )


def _get_approval_for_member_or_404(
    db: Session, approval_id: uuid.UUID, user_id: uuid.UUID
) -> ActionApproval:
    approval = (
        db.query(ActionApproval)
        .options(selectinload(ActionApproval.requester), selectinload(ActionApproval.approver))
        .filter(ActionApproval.id == approval_id)
        .first()
    )
    if not approval:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Approval request not found."
        )
    membership = (
        db.query(FamilyMember.id)
        .filter(
            FamilyMember.family_id == approval.family_id,
            FamilyMember.user_id == user_id,
            FamilyMember.status == "active",
        )
        .first()
    )
    if not membership:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Approval request not found."
        )
    return approval


def _check_pending_or_expire(db: Session, approval: ActionApproval, now: datetime) -> None:
    if approval.status == ApprovalStatus.PENDING.value and now >= ensure_utc(approval.expires_at):
        approval.status = ApprovalStatus.EXPIRED.value
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This approval request has expired.",
        )
    if approval.status != ApprovalStatus.PENDING.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"This approval request has already been {approval.status}.",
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
    settings = get_settings()

    now = datetime.now(timezone.utc)
    cooling_secs = get_cooling_off_seconds(payload.action_type, settings)
    expiry_secs = max(60, int(settings.approval_expiry_seconds))

    approval = ActionApproval(
        family_id=family.id,
        requester_id=current_user.id,
        action_type=payload.action_type.value,
        amount=payload.amount,
        note=payload.note,
        status=ApprovalStatus.PENDING.value,
        cooling_off_until=now + timedelta(seconds=cooling_secs),
        expires_at=now + timedelta(seconds=expiry_secs),
    )
    db.add(approval)
    db.flush()

    record_audit_log(
        db,
        action="approval.create",
        resource_type="action_approval",
        resource_id=str(approval.id),
        status="success",
        user_id=current_user.id,
        family_id=family.id,
        metadata={"action_type": payload.action_type.value, "cooling_off_seconds": cooling_secs},
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(approval)
    # Attach requester for serialization without an extra round-trip
    approval.requester = current_user
    return serialize_approval(approval, now=now)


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
    now = datetime.now(timezone.utc)

    expire_stale_pending_approvals(db, family.id, now=now)

    base_query = db.query(ActionApproval).filter(ActionApproval.family_id == family.id)
    total = base_query.count()
    items = (
        base_query.options(
            selectinload(ActionApproval.requester), selectinload(ActionApproval.approver)
        )
        .order_by(ActionApproval.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return ActionApprovalListResponse(
        items=[serialize_approval(item, now=now) for item in items],
        total=total,
        page=page,
        page_size=page_size,
        server_now=now,
    )


@approvals_router.post("/{approval_id}/approve", response_model=ActionApprovalResponse)
def approve_action_request(
    approval_id: uuid.UUID,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ActionApprovalResponse:
    _enforce_approval_rate_limit(current_user.id)
    approval = _get_approval_for_member_or_404(db, approval_id, current_user.id)
    if approval.requester_id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You cannot approve your own request. Ask another trusted family member.",
        )

    now = datetime.now(timezone.utc)
    _check_pending_or_expire(db, approval, now)

    approval.status = ApprovalStatus.APPROVED.value
    approval.approver_id = current_user.id
    approval.decided_at = now

    record_audit_log(
        db,
        action="approval.approve",
        resource_type="action_approval",
        resource_id=str(approval.id),
        status="success",
        user_id=current_user.id,
        family_id=approval.family_id,
        metadata={"action_type": approval.action_type},
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(approval)
    approval.approver = current_user
    return serialize_approval(approval, now=now)


@approvals_router.post("/{approval_id}/reject", response_model=ActionApprovalResponse)
def reject_action_request(
    approval_id: uuid.UUID,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ActionApprovalResponse:
    _enforce_approval_rate_limit(current_user.id)
    approval = _get_approval_for_member_or_404(db, approval_id, current_user.id)
    if approval.requester_id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You cannot reject your own request. Use cancel instead.",
        )

    now = datetime.now(timezone.utc)
    _check_pending_or_expire(db, approval, now)

    approval.status = ApprovalStatus.REJECTED.value
    approval.approver_id = current_user.id
    approval.decided_at = now

    record_audit_log(
        db,
        action="approval.reject",
        resource_type="action_approval",
        resource_id=str(approval.id),
        status="success",
        user_id=current_user.id,
        family_id=approval.family_id,
        metadata={"action_type": approval.action_type},
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(approval)
    approval.approver = current_user
    return serialize_approval(approval, now=now)


@approvals_router.post("/{approval_id}/cancel", response_model=ActionApprovalResponse)
def cancel_action_request(
    approval_id: uuid.UUID,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ActionApprovalResponse:
    _enforce_approval_rate_limit(current_user.id)
    approval = _get_approval_for_member_or_404(db, approval_id, current_user.id)
    if approval.requester_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the requester can cancel this approval request.",
        )

    now = datetime.now(timezone.utc)
    _check_pending_or_expire(db, approval, now)

    approval.status = ApprovalStatus.CANCELLED.value
    approval.decided_at = now

    record_audit_log(
        db,
        action="approval.cancel",
        resource_type="action_approval",
        resource_id=str(approval.id),
        status="success",
        user_id=current_user.id,
        family_id=approval.family_id,
        metadata={"action_type": approval.action_type},
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(approval)
    return serialize_approval(approval, now=now)
