import uuid
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import case, func, or_
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user, get_family_and_membership
from app.database.session import get_db
from app.models.drill import DrillAttempt, DrillScenario
from app.models.family import FamilyMember
from app.models.safe_word import VerificationAttempt
from app.models.scan import DetectedSignal, Incident, Scan
from app.models.user import User
from app.schemas.analytics import (
    AnalyticsOverviewResponse,
    RecentActivityItem,
    RiskDistributionItem,
    SignalFrequencyItem,
)
from app.services.drills import seed_drill_scenarios

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])

RISK_CATEGORY_LABELS = {
    "low_indicators": "Low (0-24)",
    "moderate_indicators": "Moderate (25-49)",
    "high_indicators": "High (50-74)",
    "critical_indicators": "Critical (75-100)",
}


@router.get("/overview", response_model=AnalyticsOverviewResponse)
def get_analytics_overview(
    family_id: Optional[uuid.UUID] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> AnalyticsOverviewResponse:
    if db.query(DrillScenario.id).first() is None:
        seed_drill_scenarios(db)

    if family_id:
        get_family_and_membership(family_id, db=db, current_user=current_user)
        user_family_ids = [family_id]
        scan_scope_filter = Scan.family_id == family_id
        incident_scope_filter = Incident.family_id == family_id
    else:
        user_family_ids = [
            row[0]
            for row in db.query(FamilyMember.family_id)
            .filter(FamilyMember.user_id == current_user.id, FamilyMember.status == "active")
            .all()
        ]
        scan_scope_filter = (
            or_(Scan.user_id == current_user.id, Scan.family_id.in_(user_family_ids))
            if user_family_ids
            else (Scan.user_id == current_user.id)
        )
        incident_scope_filter = (
            or_(Incident.user_id == current_user.id, Incident.family_id.in_(user_family_ids))
            if user_family_ids
            else (Incident.user_id == current_user.id)
        )

    # SQL-side aggregations for scans (avoids loading all scan text/JSON payloads into memory)
    scan_totals = (
        db.query(
            func.count(Scan.id),
            func.coalesce(func.sum(case((Scan.risk_score >= 50, 1), else_=0)), 0),
        )
        .filter(Scan.saved.is_(True), scan_scope_filter)
        .one()
    )
    total_scans = int(scan_totals[0] or 0)
    high_risk_scans = int(scan_totals[1] or 0)

    cat_rows = (
        db.query(Scan.risk_category, func.count(Scan.id))
        .filter(Scan.saved.is_(True), scan_scope_filter)
        .group_by(Scan.risk_category)
        .all()
    )
    cat_counts: Dict[str, int] = {cat: int(cnt) for cat, cnt in cat_rows}
    risk_distribution = [
        RiskDistributionItem(category=cat, label=label, count=cat_counts.get(cat, 0))
        for cat, label in RISK_CATEGORY_LABELS.items()
    ]

    signal_rows = (
        db.query(
            DetectedSignal.signal_id,
            func.max(DetectedSignal.name),
            func.count(DetectedSignal.id).label("cnt"),
        )
        .join(Scan, DetectedSignal.scan_id == Scan.id)
        .filter(Scan.saved.is_(True), scan_scope_filter)
        .group_by(DetectedSignal.signal_id)
        .order_by(func.count(DetectedSignal.id).desc())
        .limit(10)
        .all()
    )
    signal_frequency = [
        SignalFrequencyItem(signal_id=sid, name=str(name), count=int(cnt))
        for sid, name, cnt in signal_rows
    ]

    reported_incidents = int(
        db.query(func.count(Incident.id)).filter(incident_scope_filter).scalar() or 0
    )

    if user_family_ids:
        ver_totals = (
            db.query(
                func.count(VerificationAttempt.id),
                func.coalesce(
                    func.sum(case((VerificationAttempt.success.is_(True), 1), else_=0)), 0
                ),
            )
            .filter(VerificationAttempt.family_id.in_(user_family_ids))
            .one()
        )
        verification_attempts = int(ver_totals[0] or 0)
        successful_verifications = int(ver_totals[1] or 0)
        recent_verifications = (
            db.query(VerificationAttempt)
            .filter(VerificationAttempt.family_id.in_(user_family_ids))
            .order_by(VerificationAttempt.created_at.desc())
            .limit(5)
            .all()
        )
    else:
        verification_attempts = 0
        successful_verifications = 0
        recent_verifications = []

    # Training completion via distinct scenario count
    total_scenarios = int(
        db.query(func.count(DrillScenario.id)).filter(DrillScenario.is_active.is_(True)).scalar()
        or 0
    )
    completed_q = db.query(func.count(func.distinct(DrillAttempt.scenario_id)))
    if family_id:
        completed_q = completed_q.filter(DrillAttempt.family_id == family_id)
    else:
        completed_q = completed_q.filter(DrillAttempt.user_id == current_user.id)
    completed_scenarios = int(completed_q.scalar() or 0)
    training_pct = (
        round((completed_scenarios / total_scenarios) * 100.0, 1) if total_scenarios else 0.0
    )

    # Fetch ONLY recent 5 items per stream
    recent_scans = (
        db.query(Scan)
        .options(selectinload(Scan.signals))
        .filter(Scan.saved.is_(True), scan_scope_filter)
        .order_by(Scan.created_at.desc())
        .limit(5)
        .all()
    )
    recent_incidents = (
        db.query(Incident)
        .filter(incident_scope_filter)
        .order_by(Incident.created_at.desc())
        .limit(5)
        .all()
    )

    recent: List[RecentActivityItem] = []
    for s in recent_scans:
        recent.append(
            RecentActivityItem(
                id=str(s.id),
                activity_type="scan",
                title=f"Scam Analysis ({s.communication_type.replace('_', ' ')})",
                detail=f"Score {s.risk_score}/100 • {len(s.signals)} signal(s) detected",
                severity_or_status=s.risk_category,
                created_at=s.created_at,
            )
        )
    for inc in recent_incidents:
        recent.append(
            RecentActivityItem(
                id=str(inc.id),
                activity_type="incident",
                title=inc.title,
                detail=f"Channel: {inc.channel.replace('_', ' ')}",
                severity_or_status=inc.severity,
                created_at=inc.created_at,
            )
        )
    for ver in recent_verifications:
        recent.append(
            RecentActivityItem(
                id=str(ver.id),
                activity_type="verification",
                title=f"Safe-Word Verification ({ver.method.replace('_', ' ')})",
                detail=(
                    "Passed phrase check (callback still advised)"
                    if ver.success
                    else "Verification failed"
                ),
                severity_or_status="verified" if ver.success else "failed",
                created_at=ver.created_at,
            )
        )
    recent.sort(key=lambda item: item.created_at, reverse=True)

    return AnalyticsOverviewResponse(
        total_scans=total_scans,
        high_risk_scans=high_risk_scans,
        reported_incidents=reported_incidents,
        verification_attempts=verification_attempts,
        successful_verifications=successful_verifications,
        family_training_completion_percent=training_pct,
        risk_distribution=risk_distribution,
        signal_frequency=signal_frequency,
        recent_activity=recent[:10],
    )
