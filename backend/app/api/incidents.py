import uuid
from typing import Optional

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, get_current_user
from app.database.session import get_db
from app.models.user import User
from app.schemas.scan import IncidentCreateRequest, IncidentListResponse, IncidentResponse
from app.services.incidents import (
    create_incident_report,
    get_incident_for_user,
    list_incidents_for_user,
)

router = APIRouter(prefix="/api/incidents", tags=["Incidents"])


@router.post("", response_model=IncidentResponse, status_code=status.HTTP_201_CREATED)
def create_incident(
    payload: IncidentCreateRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> IncidentResponse:
    return create_incident_report(
        db,
        current_user,
        payload,
        ip_address=get_client_ip(request),
    )


@router.get("", response_model=IncidentListResponse)
def list_incidents(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    family_id: Optional[uuid.UUID] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> IncidentListResponse:
    return list_incidents_for_user(
        db,
        current_user,
        page=page,
        page_size=page_size,
        family_id=family_id,
    )


@router.get("/{incident_id}", response_model=IncidentResponse)
def get_incident(
    incident_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> IncidentResponse:
    return get_incident_for_user(db, current_user, incident_id)
