import uuid
from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class FamilyCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    description: Optional[str] = Field(default=None, max_length=500)
    require_callback_verification: bool = True


class FamilyInviteRequest(BaseModel):
    email: EmailStr
    display_name: Optional[str] = Field(default=None, max_length=120)
    role: str = Field(default="member", pattern="^(admin|member)$")


class TrustedContactCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    relationship_label: str = Field(..., min_length=2, max_length=80)
    phone_number: str = Field(..., min_length=5, max_length=40)
    email: Optional[EmailStr] = None
    verification_channel: str = Field(
        default="Direct callback on saved number", min_length=3, max_length=120
    )
    notes: Optional[str] = Field(default=None, max_length=500)


class FamilyMemberResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    family_id: uuid.UUID
    user_id: Optional[uuid.UUID] = None
    invited_email: str
    display_name: Optional[str] = None
    role: str
    status: str
    created_at: datetime


class TrustedContactResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    family_id: uuid.UUID
    name: str
    relationship_label: str
    phone_number: str
    email: Optional[str] = None
    verification_channel: str
    notes: Optional[str] = None
    created_at: datetime


class FamilyResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    description: Optional[str] = None
    created_by_id: uuid.UUID
    require_callback_verification: bool
    safe_word_cooldown_seconds: int
    created_at: datetime
    updated_at: datetime
    current_user_role: Optional[str] = None
    has_active_safe_word: bool = False
    member_count: int = 0
    trusted_contact_count: int = 0


class FamilyDetailResponse(BaseModel):
    family: FamilyResponse
    members: List[FamilyMemberResponse]
    trusted_contacts: List[TrustedContactResponse]
