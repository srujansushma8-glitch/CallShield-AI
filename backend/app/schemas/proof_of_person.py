import uuid
from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class ProofCodeMeResponse(BaseModel):
    code: str
    seconds_remaining: int
    step_seconds: int
    rotation_counter: int


class ProofRotateResponse(BaseModel):
    rotation_counter: int
    message: str


class ProofVerifyRequest(BaseModel):
    member_id: uuid.UUID
    code: str = Field(..., min_length=1, max_length=16)


class ProofVerifyResponse(BaseModel):
    verified: bool
    member_display_name: Optional[str] = None
    message: str


class ProofVerificationEventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    family_id: uuid.UUID
    verifier_member_id: Optional[uuid.UUID] = None
    target_member_id: Optional[uuid.UUID] = None
    verifier_display_name: str
    target_display_name: Optional[str] = None
    verified: bool
    created_at: datetime


class ProofHistoryListResponse(BaseModel):
    items: List[ProofVerificationEventResponse]
    total: int
    page: int
    page_size: int
