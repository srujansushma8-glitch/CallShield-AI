import uuid
from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


def _require_non_blank(value: str, min_len: int, field_label: str) -> str:
    if len(value.strip()) < min_len:
        raise ValueError(
            f"{field_label} must contain at least {min_len} non-whitespace characters."
        )
    return value


class SafeWordSetRequest(BaseModel):
    safe_phrase: str = Field(..., min_length=4, max_length=120)
    hint: Optional[str] = Field(default=None, max_length=160)

    @field_validator("safe_phrase")
    @classmethod
    def validate_safe_phrase(cls, v: str) -> str:
        return _require_non_blank(v, 4, "Safe phrase")


class SafeWordRotateRequest(BaseModel):
    new_safe_phrase: str = Field(..., min_length=4, max_length=120)
    hint: Optional[str] = Field(default=None, max_length=160)

    @field_validator("new_safe_phrase")
    @classmethod
    def validate_new_safe_phrase(cls, v: str) -> str:
        return _require_non_blank(v, 4, "New safe phrase")


class SafeWordStatusResponse(BaseModel):
    family_id: uuid.UUID
    configured: bool
    version: int
    hint: Optional[str] = None
    rotated_at: Optional[datetime] = None
    safety_notice: str


class ChallengeQuestionCreateRequest(BaseModel):
    question_text: str = Field(..., min_length=5, max_length=240)
    answer: str = Field(..., min_length=2, max_length=120)

    @field_validator("question_text")
    @classmethod
    def validate_question_text(cls, v: str) -> str:
        return _require_non_blank(v, 5, "Challenge question")

    @field_validator("answer")
    @classmethod
    def validate_answer(cls, v: str) -> str:
        return _require_non_blank(v, 2, "Challenge answer")


class ChallengeQuestionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    family_id: uuid.UUID
    question_text: str
    is_active: bool
    created_at: datetime


class VerifyRequest(BaseModel):
    method: str = Field(default="safe_word", pattern="^(safe_word|challenge_question)$")
    candidate_phrase: Optional[str] = Field(default=None, min_length=1, max_length=120)
    challenge_question_id: Optional[uuid.UUID] = None
    candidate_answer: Optional[str] = Field(default=None, min_length=1, max_length=120)
    trusted_contact_id: Optional[uuid.UUID] = None


class VerifyResponse(BaseModel):
    verified: bool
    method: str
    message: str
    identity_guarantee: str
    independent_callback_procedure: str
    remaining_attempts_before_cooldown: int
    cooldown_until: Optional[datetime] = None


class VerificationAttemptResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    family_id: uuid.UUID
    method: str
    success: bool
    failure_reason: Optional[str] = None
    cooldown_until: Optional[datetime] = None
    created_at: datetime


class SafeWordOverviewResponse(BaseModel):
    status: SafeWordStatusResponse
    challenge_questions: List[ChallengeQuestionResponse]
    recent_attempts: List[VerificationAttemptResponse]
