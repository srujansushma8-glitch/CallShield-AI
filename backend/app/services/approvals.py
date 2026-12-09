"""Guardian Co-Approval cooling-off, lifecycle transition, and query services."""

import uuid
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy.orm import Session, selectinload

from app.core.config import Settings, get_settings
from app.models.approval import ActionApproval, ActionType, ApprovalStatus
from app.models.family import FamilyMember
from app.models.user import User
from app.schemas.approval import (
    ActionApprovalCreateRequest,
    ActionApprovalListResponse,
    ActionApprovalResponse,
)
from app.security.audit import record_audit_log
from app.utils.datetime_utils import ensure_utc

HIGH_RISK_ACTION_TYPES = frozenset(
    {ActionType.MONEY_TRANSFER.value, ActionType.CHANGE_BANK_DETAILS.value}
)


def get_cooling_off_seconds(action_type: ActionType | str, settings: Settings | None = None) -> int:
    """Return configured mandatory cooling-off seconds for the given action type."""
    cfg = settings or get_settings()
    raw_type = action_type.value if isinstance(action_type, ActionType) else str(action_type)
    if raw_type in HIGH_RISK_ACTION_TYPES:
        return max(0, int(cfg.approval_cooling_off_high_risk_seconds))
    return max(0, int(cfg.approval_cooling_off_default_seconds))


def compute_effective_status(
    status_val: str, expires_at: datetime, now: datetime | None = None
) -> ApprovalStatus:
    """Resolve current status, folding overdue ``pending`` requests to ``expired``."""
    current = ensure_utc(now or datetime.now(timezone.utc))
    exp = ensure_utc(expires_at)
    if status_val == ApprovalStatus.PENDING.value and current >= exp:
        return ApprovalStatus.EXPIRED
    return ApprovalStatus(status_val)


def compute_can_proceed(
    status_val: str,
    cooling_off_until: datetime,
    expires_at: datetime,
    now: datetime | None = None,
) -> bool:
    """Return ``True`` only when approved, cooling-off timer elapsed, and not expired."""
    current = ensure_utc(now or datetime.now(timezone.utc))
    eff_status = compute_effective_status(status_val, expires_at, now=current)
    cooling = ensure_utc(cooling_off_until)
    exp = ensure_utc(expires_at)
    return eff_status == ApprovalStatus.APPROVED and current >= cooling and current < exp


def expire_stale_pending_approvals(
    db: Session, family_id: uuid.UUID, now: datetime | None = None
) -> None:
    """Persist ``expired`` status for pending requests past their expiration timestamp."""
    current = ensure_utc(now or datetime.now(timezone.utc))
    stale = (
        db.query(ActionApproval)
        .filter(
            ActionApproval.family_id == family_id,
            ActionApproval.status == ApprovalStatus.PENDING.value,
            ActionApproval.expires_at <= current,
        )
        .all()
    )
    if stale:
        for item in stale:
            item.status = ApprovalStatus.EXPIRED.value
        db.commit()


def serialize_approval(
    approval: ActionApproval, now: datetime | None = None
) -> ActionApprovalResponse:
    """Serialize an ``ActionApproval`` ORM row with server-computed ``can_proceed`` and countdown."""
    current = ensure_utc(now or datetime.now(timezone.utc))
    eff_status = compute_effective_status(approval.status, approval.expires_at, now=current)
    cooling = ensure_utc(approval.cooling_off_until)
    exp = ensure_utc(approval.expires_at)
    can_proceed = compute_can_proceed(
        approval.status, approval.cooling_off_until, approval.expires_at, now=current
    )
    remaining = max(0, int((cooling - current).total_seconds())) if current < cooling else 0
    requester_name = (
        approval.requester.full_name if approval.requester is not None else "Family member"
    )
    approver_name = approval.approver.full_name if approval.approver is not None else None

    return ActionApprovalResponse(
        id=approval.id,
        family_id=approval.family_id,
        requester_id=approval.requester_id,
        requester_display_name=requester_name,
        approver_id=approval.approver_id,
        approver_display_name=approver_name,
        action_type=ActionType(approval.action_type),
        amount=approval.amount,
        note=approval.note,
        status=eff_status,
        cooling_off_until=cooling,
        expires_at=exp,
        decided_at=ensure_utc(approval.decided_at) if approval.decided_at else None,
        created_at=ensure_utc(approval.created_at),
        can_proceed=can_proceed,
        cooling_off_remaining_seconds=remaining,
    )


def get_approval_for_member_or_404(
    db: Session, approval_id: uuid.UUID, user_id: uuid.UUID
) -> ActionApproval:
    """Return approval if ``user_id`` belongs to its family; otherwise raise 404 (IDOR protection)."""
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


def _ensure_pending_or_expire(db: Session, approval: ActionApproval, now: datetime) -> None:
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


def create_approval_request(
    db: Session,
    *,
    family_id: uuid.UUID,
    payload: ActionApprovalCreateRequest,
    current_user: User,
    ip_address: str,
) -> ActionApprovalResponse:
    """Create a pending approval request with its mandatory cooling-off timer."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    cooling_secs = get_cooling_off_seconds(payload.action_type, settings)
    expiry_secs = max(60, int(settings.approval_expiry_seconds))

    approval = ActionApproval(
        family_id=family_id,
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
        family_id=family_id,
        metadata={"action_type": payload.action_type.value, "cooling_off_seconds": cooling_secs},
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(approval)
    approval.requester = current_user
    return serialize_approval(approval, now=now)


def list_family_approvals(
    db: Session,
    *,
    family_id: uuid.UUID,
    page: int,
    page_size: int,
) -> ActionApprovalListResponse:
    """Expire stale pending approvals and return a newest-first paginated page."""
    now = datetime.now(timezone.utc)
    expire_stale_pending_approvals(db, family_id, now=now)

    base_query = db.query(ActionApproval).filter(ActionApproval.family_id == family_id)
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


def decide_approval_request(
    db: Session,
    *,
    approval_id: uuid.UUID,
    decision: ApprovalStatus,
    current_user: User,
    ip_address: str,
) -> ActionApprovalResponse:
    """Approve or reject a pending request, blocking self-decisions and double-decisions."""
    approval = get_approval_for_member_or_404(db, approval_id, current_user.id)
    if approval.requester_id == current_user.id:
        detail = (
            "You cannot approve your own request. Ask another trusted family member."
            if decision == ApprovalStatus.APPROVED
            else "You cannot reject your own request. Use cancel instead."
        )
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=detail)

    now = datetime.now(timezone.utc)
    _ensure_pending_or_expire(db, approval, now)

    approval.status = decision.value
    approval.approver_id = current_user.id
    approval.decided_at = now

    audit_action = "approval.approve" if decision == ApprovalStatus.APPROVED else "approval.reject"
    record_audit_log(
        db,
        action=audit_action,
        resource_type="action_approval",
        resource_id=str(approval.id),
        status="success",
        user_id=current_user.id,
        family_id=approval.family_id,
        metadata={"action_type": approval.action_type},
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(approval)
    approval.approver = current_user
    return serialize_approval(approval, now=now)


def cancel_approval_request(
    db: Session,
    *,
    approval_id: uuid.UUID,
    current_user: User,
    ip_address: str,
) -> ActionApprovalResponse:
    """Allow only the original requester to cancel a still-pending approval request."""
    approval = get_approval_for_member_or_404(db, approval_id, current_user.id)
    if approval.requester_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the requester can cancel this approval request.",
        )

    now = datetime.now(timezone.utc)
    _ensure_pending_or_expire(db, approval, now)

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
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(approval)
    return serialize_approval(approval, now=now)
