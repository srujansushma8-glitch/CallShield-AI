import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field


class ScanCreateRequest(BaseModel):
    communication_type: str = Field(
        default="call_transcript",
        pattern="^(call_transcript|sms|email|payment_request|voice_transcript)$",
    )
    input_text: str = Field(..., min_length=3, max_length=15000)
    family_id: Optional[uuid.UUID] = None
    include_ai_second_opinion: bool = True
    save_to_account: bool = True


class DetectedSignalResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: Optional[uuid.UUID] = None
    signal_id: str
    name: str
    description: str
    evidence: str
    severity: str
    raw_points: int
    assigned_points: int
    explanation: str


class ScanResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    family_id: Optional[uuid.UUID] = None
    communication_type: str
    input_text: str
    input_hash: str
    risk_score: int
    risk_category: str
    identity_verification_status: str
    detected_signals: List[DetectedSignalResponse]
    ai_second_opinion: Optional[Dict[str, Any]] = None
    suggested_next_steps: List[str]
    limitations: List[str]
    saved: bool
    created_at: datetime


class ScanListResponse(BaseModel):
    items: List[ScanResponse]
    total: int
    page: int
    page_size: int


class IncidentCreateRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=180)
    description: str = Field(..., min_length=5, max_length=4000)
    channel: str = Field(
        default="phone_call",
        pattern="^(phone_call|sms|email|voice_message|other)$",
    )
    claimed_identity: Optional[str] = Field(default=None, max_length=120)
    severity: str = Field(default="high", pattern="^(low|medium|high|critical)$")
    family_id: Optional[uuid.UUID] = None
    scan_id: Optional[uuid.UUID] = None
    callback_verified: bool = False


class IncidentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    family_id: Optional[uuid.UUID] = None
    scan_id: Optional[uuid.UUID] = None
    title: str
    description: str
    channel: str
    claimed_identity: Optional[str] = None
    severity: str
    status: str
    callback_verified: bool
    created_at: datetime
    updated_at: datetime


class IncidentListResponse(BaseModel):
    items: List[IncidentResponse]
    total: int
    page: int
    page_size: int
