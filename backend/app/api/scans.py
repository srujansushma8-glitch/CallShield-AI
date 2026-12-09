import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, get_current_user, get_family_and_membership
from app.core.config import get_settings
from app.database.session import get_db
from app.models.user import User
from app.schemas.scan import ScanCreateRequest, ScanListResponse, ScanResponse
from app.security.audit import record_audit_log
from app.security.rate_limiter import enforce_rate_limit
from app.services.ai_second_opinion import generate_ai_second_opinion
from app.services.scam_analyzer import analyze_communication
from app.services.scans import (
    create_scan_with_signals,
    get_authorized_scan,
    list_scoped_scans,
    serialize_scan,
)

router = APIRouter(prefix="/api/scans", tags=["Scam Analyzer"])


@router.post("", response_model=ScanResponse, status_code=status.HTTP_201_CREATED)
async def create_scan(
    payload: ScanCreateRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ScanResponse:
    settings = get_settings()
    ip = get_client_ip(request)
    enforce_rate_limit(
        f"scan:{current_user.id}",
        limit=settings.rate_limit_scan_per_minute,
        window_seconds=60,
        detail="Rate limit exceeded for scam analysis. Please wait a moment.",
    )

    if payload.family_id:
        get_family_and_membership(payload.family_id, db=db, current_user=current_user)

    try:
        analysis = analyze_communication(payload.input_text, payload.communication_type)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
        ) from exc

    ai_opinion = None
    if payload.include_ai_second_opinion:
        ai_opinion = await generate_ai_second_opinion(
            communication_type=payload.communication_type,
            deterministic_result=analysis,
        )

    scan = create_scan_with_signals(
        db,
        user_id=current_user.id,
        family_id=payload.family_id,
        communication_type=analysis["communication_type"],
        input_text=payload.input_text.strip(),
        analysis=analysis,
        ai_second_opinion=ai_opinion,
        saved=payload.save_to_account,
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
    return serialize_scan(scan)


@router.get("", response_model=ScanListResponse)
def list_scans(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    family_id: Optional[uuid.UUID] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ScanListResponse:
    return list_scoped_scans(
        db,
        current_user=current_user,
        family_id=family_id,
        page=page,
        page_size=page_size,
    )


@router.get("/{scan_id}", response_model=ScanResponse)
def get_scan(
    scan_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ScanResponse:
    return get_authorized_scan(db, scan_id=scan_id, current_user=current_user)
