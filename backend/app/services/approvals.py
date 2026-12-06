import uuid
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.models.approval import ActionApproval, ActionType, ApprovalStatus
from app.schemas.approval import ActionApprovalResponse

HIGH_RISK_ACTION_TYPES = frozenset(
    {ActionType.MONEY_TRANSFER.value, ActionType.CHANGE_BANK_DETAILS.value}
)


def ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def get_cooling_off_seconds(action_type: ActionType | str, settings: Settings | None = None) -> int:
    cfg = settings or get_settings()
    raw_type = action_type.value if isinstance(action_type, ActionType) else str(action_type)
    if raw_type in HIGH_RISK_ACTION_TYPES:
        return max(0, int(cfg.approval_cooling_off_high_risk_seconds))
    return max(0, int(cfg.approval_cooling_off_default_seconds))


def compute_effective_status(
    status: str, expires_at: datetime, now: datetime | None = None
) -> ApprovalStatus:
    current = ensure_utc(now or datetime.now(timezone.utc))
    exp = ensure_utc(expires_at)
    if status == ApprovalStatus.PENDING.value and current >= exp:
        return ApprovalStatus.EXPIRED
    return ApprovalStatus(status)


def compute_can_proceed(
    status: str,
    cooling_off_until: datetime,
    expires_at: datetime,
    now: datetime | None = None,
) -> bool:
    current = ensure_utc(now or datetime.now(timezone.utc))
    eff_status = compute_effective_status(status, expires_at, now=current)
    cooling = ensure_utc(cooling_off_until)
    exp = ensure_utc(expires_at)
    return eff_status == ApprovalStatus.APPROVED and current >= cooling and current < exp


def expire_stale_pending_approvals(
    db: Session, family_id: uuid.UUID, now: datetime | None = None
) -> None:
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
