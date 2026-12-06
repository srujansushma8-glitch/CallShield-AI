import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_client_ip, get_current_user, get_family_and_membership
from app.core.config import get_settings
from app.database.session import get_db
from app.models.family import FamilyMember
from app.models.scan import DetectedSignal, Scan
from app.models.user import User
from app.schemas.scan import (
    DetectedSignalResponse,
    ScanCreateRequest,
    ScanListResponse,
    ScanResponse,
)
from app.security.audit import record_audit_log
from app.security.rate_limiter import rate_limiter
from app.services.ai_second_opinion import generate_ai_second_opinion
from app.services.scam_analyzer import analyze_communication

router = APIRouter(prefix="/api/scans", tags=["Scam Analyzer"])


def _to_scan_response(scan: Scan) -> ScanResponse:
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


@router.post("", response_model=ScanResponse, status_code=status.HTTP_201_CREATED)
async def create_scan(
    payload: ScanCreateRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ScanResponse:
    settings = get_settings()
    ip = get_client_ip(request)
    rl = rate_limiter.check(f"scan:{current_user.id}", settings.rate_limit_scan_per_minute, 60)
    if not rl.allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Rate limit exceeded for scam analysis. Please wait a moment.",
            headers={"Retry-After": str(rl.retry_after_seconds)},
        )

    if payload.family_id:
        get_family_and_membership(payload.family_id, db=db, current_user=current_user)

    try:
        analysis = analyze_communication(payload.input_text, payload.communication_type)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc))

    ai_opinion = None
    if payload.include_ai_second_opinion:
        ai_opinion = await generate_ai_second_opinion(
            communication_type=payload.communication_type,
            deterministic_result=analysis,
        )

    scan = Scan(
        user_id=current_user.id,
        family_id=payload.family_id,
        communication_type=analysis["communication_type"],
        input_text=payload.input_text.strip(),
        input_hash=analysis["input_hash"],
        risk_score=analysis["risk_score"],
        risk_category=analysis["risk_category"],
        identity_verification_status=analysis["identity_verification_status"],
        ai_second_opinion=ai_opinion,
        suggested_next_steps=analysis["suggested_next_steps"],
        limitations=analysis["limitations"],
        saved=payload.save_to_account,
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

    record_audit_log(
        db,
        action="scan.create",
        resource_type="scan",
        resource_id=str(scan.id),
        status="success",
        user_id=current_user.id,
        family_id=payload.family_id,
        metadata={
            "communication_type": analysis["communication_type"],
            "risk_score": analysis["risk_score"],
            "risk_category": analysis["risk_category"],
            "signal_count": len(analysis["detected_signals"]),
        },
        ip_address=ip,
    )
    db.commit()
    db.refresh(scan)
    return _to_scan_response(scan)


@router.get("", response_model=ScanListResponse)
def list_scans(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    family_id: Optional[uuid.UUID] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ScanListResponse:
    if family_id:
        get_family_and_membership(family_id, db=db, current_user=current_user)
        base_query = db.query(Scan).filter(Scan.family_id == family_id, Scan.saved.is_(True))
    else:
        user_family_ids = [
            row[0]
            for row in db.query(FamilyMember.family_id)
            .filter(FamilyMember.user_id == current_user.id, FamilyMember.status == "active")
            .all()
        ]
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
        items=[_to_scan_response(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/{scan_id}", response_model=ScanResponse)
def get_scan(
    scan_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ScanResponse:
    scan = db.query(Scan).options(selectinload(Scan.signals)).filter(Scan.id == scan_id).first()
    if not scan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan not found.")

    if scan.user_id != current_user.id:
        if not scan.saved or not scan.family_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
        get_family_and_membership(scan.family_id, db=db, current_user=current_user)

    return _to_scan_response(scan)
