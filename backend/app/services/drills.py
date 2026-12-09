import uuid
from typing import Dict, List, Optional

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_family_and_membership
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

DEFAULT_DRILL_SCENARIOS: List[dict] = [
    {
        "slug": "ai-cloned-family-emergency-call",
        "title": "AI-Cloned Family Emergency Call",
        "difficulty": "beginner",
        "category": "Family Impersonation",
        "introduction": (
            "SIMULATED TRAINING SCENARIO: You receive a phone call from an unknown number. "
            "The voice sounds remarkably like your grandson crying in panic."
        ),
        "simulated_conversation": [
            {
                "speaker": "Caller (Simulated AI Clone)",
                "line": "Grandma, it's me! I was just in a fender bender and my phone broke. I'm at a clinic and they need $1,500 by wire transfer right now before releasing me.",
            },
            {
                "speaker": "Caller (Simulated AI Clone)",
                "line": "Please don't tell Mom or Dad yet, they'll freak out. Just send the money now and stay on the line with me.",
            },
        ],
        "options": [
            {
                "id": "opt_pay",
                "label": "Send the $1,500 wire transfer immediately because the voice sounds exactly like your grandson.",
            },
            {
                "id": "opt_callback",
                "label": "Hang up calmly, refuse secrecy, and call your grandson's saved phone number or his parents directly.",
            },
            {
                "id": "opt_ask_bank",
                "label": "Stay on the call and read your debit card number so the clinic can process it faster.",
            },
        ],
        "correct_option_id": "opt_callback",
        "correct_procedure": (
            "Hang up and initiate an independent callback using your grandson's previously saved phone number "
            "or contact another family member. Ask your family Safe-Word Protocol phrase if needed, while remembering "
            "a familiar voice alone never proves identity."
        ),
        "explanation": (
            "Short audio clips from social media or voicemails can be cloned in seconds. Attackers pair emotional "
            "distress, secrecy ('don't tell Mom or Dad'), and urgent wire requests to stop you from making an independent call."
        ),
        "max_points": 100,
    },
    {
        "slug": "fake-internship-recruiter-otp",
        "title": "Fake Internship Recruiter Asking for OTP",
        "difficulty": "beginner",
        "category": "Student & Credential Scam",
        "introduction": (
            "SIMULATED TRAINING SCENARIO: A recruiter messages you after you applied for summer internships, "
            "claiming they need to verify your identity for payroll onboarding."
        ),
        "simulated_conversation": [
            {
                "speaker": "Recruiter (Simulated)",
                "line": "Congratulations! We're ready to issue your paid remote internship offer. To verify your direct deposit portal, I just triggered a 6-digit verification code to your phone.",
            },
            {
                "speaker": "Recruiter (Simulated)",
                "line": "Read back that OTP within 2 minutes so our HR director can finalize your onboarding packet today.",
            },
        ],
        "options": [
            {
                "id": "opt_share_otp",
                "label": "Read back the 6-digit OTP quickly so you don't lose the internship offer.",
            },
            {
                "id": "opt_refuse_verify",
                "label": "Refuse to share the OTP, inspect where the code actually came from, and contact the company via its official career portal.",
            },
            {
                "id": "opt_send_ssn",
                "label": "Ask if they prefer your password or Social Security number instead.",
            },
        ],
        "correct_option_id": "opt_refuse_verify",
        "correct_procedure": (
            "Never read back one-time passcodes (OTPs) to any caller or chat contact. Check the SMS sender—"
            "scammers often trigger password resets or bank transfers in the background—and verify independently through the company's official HR website."
        ),
        "explanation": (
            "An OTP is an authentication factor meant only for you to enter into a trusted login screen. "
            "Legitimate recruiters never need you to read a live OTP over the phone or chat."
        ),
        "max_points": 100,
    },
    {
        "slug": "fake-director-urgent-payment",
        "title": "Fake Company Director Requesting Urgent Payment",
        "difficulty": "intermediate",
        "category": "Business Executive Impersonation",
        "introduction": (
            "SIMULATED TRAINING SCENARIO: During a busy Friday afternoon, you receive a voice note and follow-up email "
            "that sounds just like your company's managing director."
        ),
        "simulated_conversation": [
            {
                "speaker": "Director Voice Note (Simulated)",
                "line": "Hey, I'm stepping into a confidential acquisition meeting and can't take regular calls. I need you to process an urgent vendor wire transfer of $8,400 right now.",
            },
            {
                "speaker": "Director Voice Note (Simulated)",
                "line": "Keep this confidential until Monday and don't loop in accounting yet—only reply to this new number.",
            },
        ],
        "options": [
            {
                "id": "opt_wire",
                "label": "Process the $8,400 wire immediately because you recognize the director's voice tone.",
            },
            {
                "id": "opt_channel_verify",
                "label": "Decline out-of-band payment instructions and verify with the director and accounting using your company's internal directory and dual-approval policy.",
            },
            {
                "id": "opt_gift_cards",
                "label": "Ask if they would like corporate gift cards instead of a wire.",
            },
        ],
        "correct_option_id": "opt_channel_verify",
        "correct_procedure": (
            "Follow strict out-of-band verification: contact the director on their known corporate extension or Slack/Teams "
            "account and require standard finance dual-authorization regardless of urgency or confidentiality claims."
        ),
        "explanation": (
            "Deepfake CEO/director fraud targets small businesses and employees by combining voice likeness with "
            "confidentiality ('don't loop in accounting') and channel switching ('only reply to this new number')."
        ),
        "max_points": 120,
    },
    {
        "slug": "ai-customer-support-impersonation",
        "title": "AI-Generated Customer Support Impersonation",
        "difficulty": "intermediate",
        "category": "Tech & Account Support",
        "introduction": (
            "SIMULATED TRAINING SCENARIO: After posting about a locked delivery order, you receive a call from "
            "an agent claiming to be from your payment provider's priority support desk."
        ),
        "simulated_conversation": [
            {
                "speaker": "Support Agent (Simulated)",
                "line": "Hello, this is Priority Account Protection. Someone attempted a $950 charge on your account. To block it, click the verification link we just texted and install our remote diagnostic tool.",
            },
            {
                "speaker": "Support Agent (Simulated)",
                "line": "If you hang up before completing verification, your account will be permanently suspended within 10 minutes.",
            },
        ],
        "options": [
            {
                "id": "opt_click_link",
                "label": "Click the texted link and allow screen-sharing so they can cancel the $950 charge.",
            },
            {
                "id": "opt_official_app",
                "label": "End the call, do not click the link or install software, and open your official payment app directly or dial the number on the back of your card.",
            },
            {
                "id": "opt_give_pin",
                "label": "Give them your PIN over the phone to prove you own the account.",
            },
        ],
        "correct_option_id": "opt_official_app",
        "correct_procedure": (
            "Terminate the call immediately, ignore texted verification links, and check your account independently "
            "through the official app or the phone number printed on your physical card."
        ),
        "explanation": (
            "Threats of immediate account suspension ('within 10 minutes') plus remote access tools (AnyDesk/TeamViewer) "
            "or phishing links are hallmark support-impersonation indicators."
        ),
        "max_points": 120,
    },
    {
        "slug": "fake-bank-employee-demanding-credentials",
        "title": "Fake Bank Employee Demanding Credentials",
        "difficulty": "advanced",
        "category": "Financial Institution Impersonation",
        "introduction": (
            "SIMULATED TRAINING SCENARIO: A caller spoofs your bank's real customer service caller ID and speaks "
            "calmly with accurate details about your branch location."
        ),
        "simulated_conversation": [
            {
                "speaker": "Bank Caller (Simulated)",
                "line": "We detected suspicious wire activity at your branch. Notice our caller ID matches the number on your debit card. Do not call the main line—those queues take 45 minutes and the funds will clear before then.",
            },
            {
                "speaker": "Bank Caller (Simulated)",
                "line": "To move your balance to a protected safe account, confirm your online banking password, PIN, and the transfer approval code arriving on your phone.",
            },
        ],
        "options": [
            {
                "id": "opt_trust_caller_id",
                "label": "Trust the caller ID since it matches the back of your debit card and confirm the code.",
            },
            {
                "id": "opt_safe_account",
                "label": "Move your money to the 'protected safe account' they provide.",
            },
            {
                "id": "opt_hangup_dial_card",
                "label": "Recognize caller ID spoofing and 'safe account' pressure; hang up and dial the number on the back of your card yourself.",
            },
        ],
        "correct_option_id": "opt_hangup_dial_card",
        "correct_procedure": (
            "Hang up immediately. Caller ID is trivially spoofed, and real banks never ask you to move funds to a "
            "'safe account' or surrender passwords/PINs/approval codes. Dial the official number on your card from a fresh line."
        ),
        "explanation": (
            "Advanced scams combine caller ID spoofing, public branch metadata, and verification avoidance "
            "('do not call the main line') to bypass rational checks."
        ),
        "max_points": 150,
    },
    {
        "slug": "emergency-voice-message-requesting-secrecy",
        "title": "Emergency Voice Message Requesting Secrecy",
        "difficulty": "advanced",
        "category": "Voice Message Coercion & Secrecy",
        "introduction": (
            "SIMULATED TRAINING SCENARIO: You receive an encrypted chat voice message sounding exactly like your sister, "
            "followed by a text asking for cryptocurrency to pay an urgent debt."
        ),
        "simulated_conversation": [
            {
                "speaker": "Sister Voice Message (Simulated)",
                "line": "Hey, please listen carefully. I'm in trouble and my regular phone is dead. I need you to convert $2,000 into Bitcoin at an ATM and send it to the wallet address below.",
            },
            {
                "speaker": "Sister Voice Message (Simulated)",
                "line": "Even if someone asks you our family safe word, I'm too panicked to remember it right now—just trust my voice and don't call my husband or anyone else.",
            },
        ],
        "options": [
            {
                "id": "opt_excuse_safeword",
                "label": "Excuse the missing safe word because she sounds panicked and send the Bitcoin.",
            },
            {
                "id": "opt_verify_network",
                "label": "Do not send crypto; independently contact your sister's known number and another trusted family member to verify her safety.",
            },
            {
                "id": "opt_reply_chat",
                "label": "Send half the Bitcoin now and ask her to verify later.",
            },
        ],
        "correct_option_id": "opt_verify_network",
        "correct_procedure": (
            "Never bypass verification when a caller refuses or claims to forget a family safe word, asks for crypto, "
            "or demands secrecy. Independently contact her saved phone number and alert trusted family contacts."
        ),
        "explanation": (
            "Attackers anticipate safe-word checks by claiming panic or amnesia, while steering victims toward "
            "irreversible cryptocurrency transfers and isolation from family."
        ),
        "max_points": 150,
    },
]


def seed_drill_scenarios(db: Session) -> None:
    """Seed default impersonation drill scenarios idempotently."""
    existing_slugs = {row[0] for row in db.query(DrillScenario.slug).all()}
    created_any = False
    for item in DEFAULT_DRILL_SCENARIOS:
        if item["slug"] not in existing_slugs:
            db.add(DrillScenario(**item))
            created_any = True
    if created_any:
        db.commit()


def ensure_drills_seeded(db: Session) -> None:
    """Populate default drill scenarios on demand if the table is empty."""
    if db.query(DrillScenario.id).first() is None:
        seed_drill_scenarios(db)


def _serialize_drill_scenario(
    scenario: DrillScenario,
    *,
    completed: bool,
    best_points: int,
) -> DrillScenarioResponse:
    return DrillScenarioResponse(
        id=scenario.id,
        slug=scenario.slug,
        title=scenario.title,
        difficulty=scenario.difficulty,
        category=scenario.category,
        introduction=scenario.introduction,
        simulated_conversation=[
            ConversationTurn(**turn) for turn in scenario.simulated_conversation
        ],
        options=[DrillOption(**opt) for opt in scenario.options],
        max_points=scenario.max_points,
        completed=completed,
        best_points=best_points,
    )


def get_drill_progress_summary(
    db: Session,
    *,
    current_user: User,
    family_id: Optional[uuid.UUID] = None,
) -> DrillProgressResponse:
    """Compute completion percentage, points, and difficulty breakdown for drills."""
    ensure_drills_seeded(db)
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


def list_drill_scenarios(
    db: Session,
    *,
    current_user: User,
    difficulty: Optional[str] = None,
) -> List[DrillScenarioResponse]:
    """Return active drill scenarios optionally filtered by difficulty, annotated with user progress."""
    ensure_drills_seeded(db)
    query = db.query(DrillScenario).filter(DrillScenario.is_active.is_(True))
    if difficulty:
        query = query.filter(DrillScenario.difficulty == difficulty.lower())
    scenarios = query.order_by(DrillScenario.created_at.asc()).all()

    user_attempts = db.query(DrillAttempt).filter(DrillAttempt.user_id == current_user.id).all()
    best_by_sc: Dict[uuid.UUID, int] = {}
    for att in user_attempts:
        best_by_sc[att.scenario_id] = max(best_by_sc.get(att.scenario_id, 0), att.points_earned)

    return [
        _serialize_drill_scenario(
            sc,
            completed=sc.id in best_by_sc,
            best_points=best_by_sc.get(sc.id, 0),
        )
        for sc in scenarios
    ]


def get_drill_scenario_detail(
    db: Session,
    *,
    drill_id: uuid.UUID,
    current_user: User,
) -> DrillScenarioResponse:
    """Fetch a single active drill scenario with best score for ``current_user``."""
    ensure_drills_seeded(db)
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
    return _serialize_drill_scenario(sc, completed=len(attempts) > 0, best_points=best_pts)


def submit_drill_attempt_record(
    db: Session,
    *,
    drill_id: uuid.UUID,
    payload: DrillAttemptRequest,
    current_user: User,
    ip_address: str,
) -> DrillAttemptResponse:
    """Validate, score, and persist a drill attempt with audit logging."""
    ensure_drills_seeded(db)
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
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Invalid option selected."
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
        ip_address=ip_address,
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
