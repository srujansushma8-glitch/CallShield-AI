import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, get_current_user, get_family_and_membership
from app.database.session import get_db
from app.models.family import FamilyMember
from app.models.scan import Incident, Scan
from app.models.user import User
from app.schemas.scan import IncidentCreateRequest, IncidentListResponse, IncidentResponse
from app.security.audit import record_audit_log

router = APIRouter(prefix="/api/incidents", tags=["Incidents"])


@router.post("", response_model=IncidentResponse, status_code=status.HTTP_201_CREATED)
def create_incident(
    payload: IncidentCreateRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> IncidentResponse:
    if payload.family_id:
        get_family_and_membership(payload.family_id, db=db, current_user=current_user)

    if payload.scan_id:
        scan = db.query(Scan).filter(Scan.id == payload.scan_id).first()
        if not scan:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Referenced scan not found."
            )
        if scan.user_id != current_user.id:
            if not scan.family_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Access denied to referenced scan.",
                )
            get_family_and_membership(scan.family_id, db=db, current_user=current_user)

    incident = Incident(
        user_id=current_user.id,
        family_id=payload.family_id,
        scan_id=payload.scan_id,
        title=payload.title.strip(),
        description=payload.description.strip(),
        channel=payload.channel,
        claimed_identity=payload.claimed_identity.strip() if payload.claimed_identity else None,
        severity=payload.severity,
        status="open",
        callback_verified=payload.callback_verified,
    )
    db.add(incident)
    db.flush()

    record_audit_log(
        db,
        action="incident.create",
        resource_type="incident",
        resource_id=str(incident.id),
        status="success",
        user_id=current_user.id,
        family_id=payload.family_id,
        metadata={"severity": payload.severity, "channel": payload.channel},
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(incident)
    return IncidentResponse.model_validate(incident)


@router.get("", response_model=IncidentListResponse)
def list_incidents(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    family_id: Optional[uuid.UUID] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> IncidentListResponse:
    if family_id:
        get_family_and_membership(family_id, db=db, current_user=current_user)
        base_query = db.query(Incident).filter(Incident.family_id == family_id)
    else:
        user_family_ids = [
            row[0]
            for row in db.query(FamilyMember.family_id)
            .filter(FamilyMember.user_id == current_user.id, FamilyMember.status == "active")
            .all()
        ]
        if user_family_ids:
            base_query = db.query(Incident).filter(
                or_(Incident.user_id == current_user.id, Incident.family_id.in_(user_family_ids))
            )
        else:
            base_query = db.query(Incident).filter(Incident.user_id == current_user.id)

    total = base_query.count()
    items = (
        base_query.order_by(Incident.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return IncidentListResponse(
        items=[IncidentResponse.model_validate(i) for i in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/{incident_id}", response_model=IncidentResponse)
def get_incident(
    incident_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> IncidentResponse:
    incident = db.query(Incident).filter(Incident.id == incident_id).first()
    if not incident:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")

    if incident.user_id != current_user.id:
        if not incident.family_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
        get_family_and_membership(incident.family_id, db=db, current_user=current_user)

    return IncidentResponse.model_validate(incident)
