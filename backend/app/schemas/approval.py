import re
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.approval import ActionType, ApprovalStatus

_OTP_SIX_DIGITS_RE = re.compile(r"(?<!\d)\d{6}(?!\d)")
_LONG_DIGITS_RE = re.compile(r"(?:\d[\s-]*){12,}")


def validate_safe_approval_note(value: Optional[str]) -> str:
    if value is None:
        return ""
    cleaned = " ".join(value.strip().split())
    if len(cleaned) > 280:
        raise ValueError("Note must be 280 characters or fewer.")
    if _OTP_SIX_DIGITS_RE.search(cleaned):
        raise ValueError("Do not include 6-digit OTP or verification codes in the approval note.")
    if _LONG_DIGITS_RE.search(cleaned):
        raise ValueError(
            "Do not include 12+ digit card or bank account numbers in the approval note."
        )
    return cleaned


class ActionApprovalCreateRequest(BaseModel):
    action_type: ActionType
    amount: Optional[Decimal] = Field(
        default=None,
        gt=Decimal("0"),
        le=Decimal("100000000.00"),
        max_digits=12,
        decimal_places=2,
    )
    note: str = Field(default="", max_length=280)

    @field_validator("note")
    @classmethod
    def check_note(cls, v: str) -> str:
        return validate_safe_approval_note(v)


class ActionApprovalResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    family_id: uuid.UUID
    requester_id: uuid.UUID
    requester_display_name: str
    approver_id: Optional[uuid.UUID] = None
    approver_display_name: Optional[str] = None
    action_type: ActionType
    amount: Optional[Decimal] = None
    note: str
    status: ApprovalStatus
    cooling_off_until: datetime
    expires_at: datetime
    decided_at: Optional[datetime] = None
    created_at: datetime
    can_proceed: bool
    cooling_off_remaining_seconds: int


class ActionApprovalListResponse(BaseModel):
    items: List[ActionApprovalResponse]
    total: int
    page: int
    page_size: int
    server_now: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
