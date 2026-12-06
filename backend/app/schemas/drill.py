import uuid
from datetime import datetime
from typing import Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field


class ConversationTurn(BaseModel):
    speaker: str
    line: str


class DrillOption(BaseModel):
    id: str
    label: str


class DrillScenarioResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    slug: str
    title: str
    difficulty: str
    category: str
    introduction: str
    simulated_conversation: List[ConversationTurn]
    options: List[DrillOption]
    max_points: int
    completed: bool = False
    best_points: int = 0


class DrillAttemptRequest(BaseModel):
    selected_option_id: str = Field(..., min_length=1, max_length=64)
    family_id: Optional[uuid.UUID] = None


class DrillAttemptResponse(BaseModel):
    id: uuid.UUID
    scenario_id: uuid.UUID
    selected_option_id: str
    is_correct: bool
    points_earned: int
    max_points: int
    feedback: str
    correct_option_id: str
    correct_procedure: str
    explanation: str
    created_at: datetime


class DrillProgressResponse(BaseModel):
    total_scenarios: int
    completed_scenarios: int
    correct_scenarios: int
    total_attempts: int
    total_points_earned: int
    max_possible_points: int
    completion_percent: float
    by_difficulty: Dict[str, Dict[str, int]]
