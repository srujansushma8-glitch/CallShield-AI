import uuid
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, get_current_user, get_family_and_membership
from app.database.session import get_db
from app.models.drill import DrillAttempt, DrillScenario
from app.models.user import User
from app.schemas.drill import (
    ConversationTurn,
    DrillAttemptRequest,
    DrillAttemptResponse,
    DrillOption,
    DrillProgressResponse,
    DrillScenarioResponse,
)
from app.security.audit import record_audit_log
from app.services.drills import seed_drill_scenarios

router = APIRouter(prefix="/api/drills", tags=["Future Drills"])


def _ensure_seeded(db: Session) -> None:
    if db.query(DrillScenario.id).first() is None:
        seed_drill_scenarios(db)


@router.get("/progress", response_model=DrillProgressResponse)
def get_drill_progress(
    family_id: Optional[uuid.UUID] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DrillProgressResponse:
    _ensure_seeded(db)
    if family_id:
        get_family_and_membership(family_id, db=db, current_user=current_user)

    scenarios = db.query(DrillScenario).filter(DrillScenario.is_active.is_(True)).all()
    attempts_q = db.query(DrillAttempt)
    if family_id:
        attempts_q = attempts_q.filter(DrillAttempt.family_id == family_id)
    else:
        attempts_q = attempts_q.filter(DrillAttempt.user_id == current_user.id)
    attempts = attempts_q.all()

    best_by_scenario: Dict[uuid.UUID, int] = {}
    correct_scenarios = set()
    for att in attempts:
        best_by_scenario[att.scenario_id] = max(
            best_by_scenario.get(att.scenario_id, 0), att.points_earned
        )
        if att.is_correct:
            correct_scenarios.add(att.scenario_id)

    by_difficulty: Dict[str, Dict[str, int]] = {
        "beginner": {"total": 0, "completed": 0},
        "intermediate": {"total": 0, "completed": 0},
        "advanced": {"total": 0, "completed": 0},
    }
    max_possible = 0
    for sc in scenarios:
        max_possible += sc.max_points
        diff = sc.difficulty if sc.difficulty in by_difficulty else "beginner"
        by_difficulty[diff]["total"] += 1
        if sc.id in best_by_scenario:
            by_difficulty[diff]["completed"] += 1

    total_scenarios = len(scenarios)
    completed_scenarios = len(best_by_scenario)
    total_points = sum(best_by_scenario.values())
    completion_pct = (
        round((completed_scenarios / total_scenarios) * 100.0, 1) if total_scenarios else 0.0
    )

    return DrillProgressResponse(
        total_scenarios=total_scenarios,
        completed_scenarios=completed_scenarios,
        correct_scenarios=len(correct_scenarios),
        total_attempts=len(attempts),
        total_points_earned=total_points,
        max_possible_points=max_possible,
        completion_percent=completion_pct,
        by_difficulty=by_difficulty,
    )


@router.get("", response_model=List[DrillScenarioResponse])
def list_drills(
    difficulty: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> List[DrillScenarioResponse]:
    _ensure_seeded(db)
    query = db.query(DrillScenario).filter(DrillScenario.is_active.is_(True))
    if difficulty:
        query = query.filter(DrillScenario.difficulty == difficulty.lower())
    scenarios = query.order_by(DrillScenario.created_at.asc()).all()

    user_attempts = db.query(DrillAttempt).filter(DrillAttempt.user_id == current_user.id).all()
    best_by_sc: Dict[uuid.UUID, int] = {}
    for att in user_attempts:
        best_by_sc[att.scenario_id] = max(best_by_sc.get(att.scenario_id, 0), att.points_earned)

    return [
        DrillScenarioResponse(
            id=sc.id,
            slug=sc.slug,
            title=sc.title,
            difficulty=sc.difficulty,
            category=sc.category,
            introduction=sc.introduction,
            simulated_conversation=[ConversationTurn(**turn) for turn in sc.simulated_conversation],
            options=[DrillOption(**opt) for opt in sc.options],
            max_points=sc.max_points,
            completed=sc.id in best_by_sc,
            best_points=best_by_sc.get(sc.id, 0),
        )
        for sc in scenarios
    ]


@router.get("/{drill_id}", response_model=DrillScenarioResponse)
def get_drill(
    drill_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DrillScenarioResponse:
    _ensure_seeded(db)
    sc = (
        db.query(DrillScenario)
        .filter(DrillScenario.id == drill_id, DrillScenario.is_active.is_(True))
        .first()
    )
    if not sc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Drill scenario not found."
        )

    attempts = (
        db.query(DrillAttempt)
        .filter(DrillAttempt.user_id == current_user.id, DrillAttempt.scenario_id == sc.id)
        .all()
    )
    best_pts = max((a.points_earned for a in attempts), default=0)

    return DrillScenarioResponse(
        id=sc.id,
        slug=sc.slug,
        title=sc.title,
        difficulty=sc.difficulty,
        category=sc.category,
        introduction=sc.introduction,
        simulated_conversation=[ConversationTurn(**turn) for turn in sc.simulated_conversation],
        options=[DrillOption(**opt) for opt in sc.options],
        max_points=sc.max_points,
        completed=len(attempts) > 0,
        best_points=best_pts,
    )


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
    _ensure_seeded(db)
    sc = (
        db.query(DrillScenario)
        .filter(DrillScenario.id == drill_id, DrillScenario.is_active.is_(True))
        .first()
    )
    if not sc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Drill scenario not found."
        )

    if payload.family_id:
        get_family_and_membership(payload.family_id, db=db, current_user=current_user)

    valid_option_ids = {opt["id"] for opt in sc.options}
    if payload.selected_option_id not in valid_option_ids:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid option selected."
        )

    is_correct = payload.selected_option_id == sc.correct_option_id
    points_earned = sc.max_points if is_correct else 0
    feedback = (
        f"Correct safety decision! You earned {points_earned} points."
        if is_correct
        else "Unsafe choice in this simulation. Review the recommended verification procedure below and retry."
    )

    attempt = DrillAttempt(
        user_id=current_user.id,
        family_id=payload.family_id,
        scenario_id=sc.id,
        selected_option_id=payload.selected_option_id,
        is_correct=is_correct,
        points_earned=points_earned,
        feedback=feedback,
    )
    db.add(attempt)
    db.flush()

    record_audit_log(
        db,
        action="drill.attempt",
        resource_type="drill_attempt",
        resource_id=str(attempt.id),
        status="success",
        user_id=current_user.id,
        family_id=payload.family_id,
        metadata={
            "scenario_slug": sc.slug,
            "is_correct": is_correct,
            "points_earned": points_earned,
        },
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(attempt)

    return DrillAttemptResponse(
        id=attempt.id,
        scenario_id=sc.id,
        selected_option_id=attempt.selected_option_id,
        is_correct=attempt.is_correct,
        points_earned=attempt.points_earned,
        max_points=sc.max_points,
        feedback=attempt.feedback,
        correct_option_id=sc.correct_option_id,
        correct_procedure=sc.correct_procedure,
        explanation=sc.explanation,
        created_at=attempt.created_at,
    )
