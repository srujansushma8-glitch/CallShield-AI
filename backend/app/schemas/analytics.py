import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel


class VoiceAnalyzeResponse(BaseModel):
    id: uuid.UUID
    original_filename: str
    content_type: str
    file_size_bytes: int
    sha256_hash: str
    audio_metadata: Dict[str, Any]
    transcript_text: Optional[str] = None
    transcription_source: str
    forensics_status: str
    forensics_notes: str
    scam_analysis: Optional[Dict[str, Any]] = None
    playback_url: str
    verification_warning: str
    created_at: datetime


class SignalFrequencyItem(BaseModel):
    signal_id: str
    name: str
    count: int


class RiskDistributionItem(BaseModel):
    category: str
    label: str
    count: int


class RecentActivityItem(BaseModel):
    id: str
    activity_type: str
    title: str
    detail: str
    severity_or_status: str
    created_at: datetime


class AnalyticsOverviewResponse(BaseModel):
    total_scans: int
    high_risk_scans: int
    reported_incidents: int
    verification_attempts: int
    successful_verifications: int
    family_training_completion_percent: float
    risk_distribution: List[RiskDistributionItem]
    signal_frequency: List[SignalFrequencyItem]
    recent_activity: List[RecentActivityItem]
