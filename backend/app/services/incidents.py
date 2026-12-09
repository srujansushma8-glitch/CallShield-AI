"""Incident reporting, authorization, and paginated query services."""

import uuid
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.api.deps import get_active_family_ids, get_family_and_membership
from app.models.scan import Incident, Scan
from app.models.user import User
from app.schemas.scan import IncidentCreateRequest, IncidentListResponse, IncidentResponse
from app.security.audit import record_audit_log


def create_incident_report(
    db: Session,
    current_user: User,
    payload: IncidentCreateRequest,
    *,
    ip_address: str,
) -> IncidentResponse:
    """Validate optional family/scan references, create an incident, and record audit trail."""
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
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(incident)
    return IncidentResponse.model_validate(incident)


def list_incidents_for_user(
    db: Session,
    current_user: User,
    *,
    page: int,
    page_size: int,
    family_id: Optional[uuid.UUID] = None,
) -> IncidentListResponse:
    """List paginated incidents visible to the caller (family-scoped or personal)."""
    if family_id:
        get_family_and_membership(family_id, db=db, current_user=current_user)
        base_query = db.query(Incident).filter(Incident.family_id == family_id)
    else:
        user_family_ids = get_active_family_ids(db, current_user.id)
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


def get_incident_for_user(
    db: Session,
    current_user: User,
    incident_id: uuid.UUID,
) -> IncidentResponse:
    """Retrieve a single incident after enforcing owner or active family membership checks."""
    incident = db.query(Incident).filter(Incident.id == incident_id).first()
    if not incident:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")

    if incident.user_id != current_user.id:
        if not incident.family_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
        get_family_and_membership(incident.family_id, db=db, current_user=current_user)

    return IncidentResponse.model_validate(incident)
