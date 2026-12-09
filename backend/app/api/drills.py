import uuid
from typing import List, Optional

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, get_current_user
from app.database.session import get_db
from app.models.user import User
from app.schemas.drill import (
    DrillAttemptRequest,
    DrillAttemptResponse,
    DrillProgressResponse,
    DrillScenarioResponse,
)
from app.services.drills import (
    get_drill_progress_summary,
    get_drill_scenario_detail,
    list_drill_scenarios,
    submit_drill_attempt_record,
)

router = APIRouter(prefix="/api/drills", tags=["Future Drills"])


@router.get("/progress", response_model=DrillProgressResponse)
def get_drill_progress(
    family_id: Optional[uuid.UUID] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DrillProgressResponse:
    return get_drill_progress_summary(db, current_user=current_user, family_id=family_id)


@router.get("", response_model=List[DrillScenarioResponse])
def list_drills(
    difficulty: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> List[DrillScenarioResponse]:
    return list_drill_scenarios(db, current_user=current_user, difficulty=difficulty)


@router.get("/{drill_id}", response_model=DrillScenarioResponse)
def get_drill(
    drill_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DrillScenarioResponse:
    return get_drill_scenario_detail(db, drill_id=drill_id, current_user=current_user)


@router.post(
    "/{drill_id}/attempt", response_model=DrillAttemptResponse, status_code=status.HTTP_201_CREATED
)
def submit_drill_attempt(
    drill_id: uuid.UUID,
    payload: DrillAttemptRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DrillAttemptResponse:
    return submit_drill_attempt_record(
        db,
        drill_id=drill_id,
        payload=payload,
        current_user=current_user,
        ip_address=get_client_ip(request),
    )
