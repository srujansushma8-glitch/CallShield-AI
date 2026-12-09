"""Scam scan persistence and scoped query services."""

import uuid
from typing import Any, Dict, Optional

from fastapi import HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_active_family_ids, get_family_and_membership
from app.models.scan import DetectedSignal, Scan
from app.models.user import User
from app.schemas.scan import DetectedSignalResponse, ScanListResponse, ScanResponse


def serialize_scan(scan: Scan) -> ScanResponse:
    """Serialize a ``Scan`` ORM model and its detected signals into ``ScanResponse``."""
    return ScanResponse(
        id=scan.id,
        user_id=scan.user_id,
        family_id=scan.family_id,
        communication_type=scan.communication_type,
        input_text=scan.input_text,
        input_hash=scan.input_hash,
        risk_score=scan.risk_score,
        risk_category=scan.risk_category,
        identity_verification_status=scan.identity_verification_status,
        detected_signals=[DetectedSignalResponse.model_validate(s) for s in scan.signals],
        ai_second_opinion=scan.ai_second_opinion,
        suggested_next_steps=scan.suggested_next_steps or [],
        limitations=scan.limitations or [],
        saved=scan.saved,
        created_at=scan.created_at,
    )


def create_scan_with_signals(
    db: Session,
    *,
    user_id: uuid.UUID,
    family_id: Optional[uuid.UUID],
    communication_type: str,
    input_text: str,
    analysis: Dict[str, Any],
    ai_second_opinion: Optional[Dict[str, Any]] = None,
    saved: bool = True,
) -> Scan:
    """Persist a ``Scan`` header and its child ``DetectedSignal`` rows within the active transaction."""
    scan = Scan(
        user_id=user_id,
        family_id=family_id,
        communication_type=communication_type,
        input_text=input_text,
        input_hash=analysis["input_hash"],
        risk_score=analysis["risk_score"],
        risk_category=analysis["risk_category"],
        identity_verification_status=analysis["identity_verification_status"],
        ai_second_opinion=ai_second_opinion,
        suggested_next_steps=analysis["suggested_next_steps"],
        limitations=analysis["limitations"],
        saved=saved,
    )
    db.add(scan)
    db.flush()

    for sig in analysis["detected_signals"]:
        db.add(
            DetectedSignal(
                scan_id=scan.id,
                signal_id=sig["signal_id"],
                name=sig["name"],
                description=sig["description"],
                evidence=sig["evidence"],
                severity=sig["severity"],
                raw_points=sig["raw_points"],
                assigned_points=sig["assigned_points"],
                explanation=sig["explanation"],
            )
        )
    return scan


def list_scoped_scans(
    db: Session,
    *,
    current_user: User,
    family_id: Optional[uuid.UUID],
    page: int,
    page_size: int,
) -> ScanListResponse:
    """Return paginated saved scans visible to ``current_user`` or scoped to ``family_id``."""
    if family_id:
        get_family_and_membership(family_id, db=db, current_user=current_user)
        base_query = db.query(Scan).filter(Scan.family_id == family_id, Scan.saved.is_(True))
    else:
        user_family_ids = get_active_family_ids(db, current_user.id)
        if user_family_ids:
            base_query = db.query(Scan).filter(
                Scan.saved.is_(True),
                or_(Scan.user_id == current_user.id, Scan.family_id.in_(user_family_ids)),
            )
        else:
            base_query = db.query(Scan).filter(
                Scan.user_id == current_user.id, Scan.saved.is_(True)
            )

    total = base_query.count()
    items = (
        base_query.options(selectinload(Scan.signals))
        .order_by(Scan.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return ScanListResponse(
        items=[serialize_scan(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
    )


def get_authorized_scan(db: Session, *, scan_id: uuid.UUID, current_user: User) -> ScanResponse:
    """Fetch a scan by ID after verifying ownership or active family membership."""
    scan = db.query(Scan).options(selectinload(Scan.signals)).filter(Scan.id == scan_id).first()
    if not scan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan not found.")

    if scan.user_id != current_user.id:
        if not scan.saved or not scan.family_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
        get_family_and_membership(scan.family_id, db=db, current_user=current_user)

    return serialize_scan(scan)
