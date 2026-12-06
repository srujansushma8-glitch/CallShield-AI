import hashlib
import re
from dataclasses import dataclass
from typing import Dict, List, Pattern, Tuple


@dataclass(frozen=True)
class SignalRule:
    signal_id: str
    name: str
    description: str
    severity: str
    base_points: int
    explanation: str
    patterns: Tuple[str, ...]


# Documented, configurable deterministic scoring policy.
# Heuristic risk bands (NOT fraud probabilities):
#   0-24: low_indicators
#   25-49: moderate_indicators
#   50-74: high_indicators
#   75-100: critical_indicators
SCORING_POLICY_VERSION = "1.0.0"

RISK_BANDS: Tuple[Tuple[int, int, str], ...] = (
    (0, 24, "low_indicators"),
    (25, 49, "moderate_indicators"),
    (50, 74, "high_indicators"),
    (75, 100, "critical_indicators"),
)

# Communication channel context adjustments (small deterministic multiplier, still capped at 100)
CHANNEL_WEIGHTS: Dict[str, float] = {
    "call_transcript": 1.0,
    "voice_transcript": 1.05,
    "sms": 1.0,
    "email": 1.0,
    "payment_request": 1.1,
}

SIGNAL_RULES: Tuple[SignalRule, ...] = (
    SignalRule(
        signal_id="urgent_payment_request",
        name="Urgent payment request",
        description="Requests immediate money transfer or payment under tight time pressure.",
        severity="high",
        base_points=22,
        explanation="Attackers create artificial payment deadlines to prevent you from verifying the request.",
        patterns=(
            r"\b(?:send|wire|transfer|pay)\s+(?:[\w$.,-]+\s+){0,4}(?:immediately|right\s+now|today|asap|urgently|within\s+\d+\s*(?:min|minute|minutes|hour|hours))\b",
            r"\b(?:urgent|immediate|emergency)\s+(?:payment|wire|transfer|invoice|bail|deposit)\b",
            r"\bpay\s+(?:now|immediately|right\s+away)\b",
            r"\boverdue\s+(?:invoice|payment)\b.*\btoday\b",
            r"\b(?:need|want|require)\s+(?:[\w$.,-]+\s+){0,4}(?:wired|sent|transferred|paid)\s+(?:immediately|right\s+now|today|asap|urgently|now)\b",
            r"\$\s?\d[\d,]*(?:\.\d+)?\s+(?:wired|sent|transferred|paid)\s+(?:immediately|right\s+now|today|asap|urgently|now)\b",
        ),
    ),
    SignalRule(
        signal_id="emergency_pressure",
        name="Emergency-related pressure",
        description="Claims an urgent crisis, accident, arrest, or medical emergency requiring immediate action.",
        severity="high",
        base_points=18,
        explanation="Fabricated emergencies trigger panic so targets bypass normal safety checks.",
        patterns=(
            r"\b(?:car\s+accident|hospital|arrested|jail|bail|custody|kidnapped|stranded)\b",
            r"\b(?:(?-i:ER)|emergency room)\b",
            r"\b(?:act\s+fast|right\s+now|no\s+time\s+to\s+explain|every\s+second\s+counts|before\s+it'?s\s+too\s+late)\b",
            r"\b(?:in\s+serious\s+trouble|life\s+is\s+in\s+danger|hurt\s+badly)\b",
        ),
    ),
    SignalRule(
        signal_id="authority_impersonation",
        name="Authority impersonation",
        description="Claims to represent government, law enforcement, banking security, or executive leadership.",
        severity="high",
        base_points=18,
        explanation="Impersonating trusted institutions or executives exploits deference to authority.",
        patterns=(
            r"\b(?:irs|fbi|ssa|social\s+security|federal\s+agent|police\s+department|sheriff|detective|court\s+officer)\b",
            r"\b(?:fraud\s+department|security\s+team|bank\s+representative|account\s+protection|microsoft\s+support|apple\s+support)\b",
            r"\b(?:this\s+is\s+(?:the\s+)?(?:ceo|cfo|director|vp|hr\s+director|your\s+manager|boss))\b",
            r"\b(?:recruiter|hiring\s+manager)\b.*\b(?:onboarding|offer)\b",
        ),
    ),
    SignalRule(
        signal_id="secrecy_demands",
        name="Secrecy demands",
        description="Instructs the recipient not to tell family, colleagues, or anyone else.",
        severity="critical",
        base_points=24,
        explanation="Demanding secrecy isolates the target from people who would quickly spot the scam.",
        patterns=(
            r"\b(?:don'?t|do\s+not|never)\s+(?:tell|mention|speak\s+to|inform|call)\s+(?:anyone|anybody|(?:your\s+)?(?:family|mom|dad|wife|husband|son|daughter|bank|manager|parents))\b",
            r"\b(?:keep\s+this\s+(?:between\s+us|secret|confidential|quiet|private))\b",
            r"\b(?:do\s+not|don'?t)\s+hang\s+up\b",
        ),
    ),
    SignalRule(
        signal_id="threats_intimidation",
        name="Threats or intimidation",
        description="Uses threats of arrest, legal action, account closure, or firing to force compliance.",
        severity="high",
        base_points=20,
        explanation="Intimidation tactics pressure victims into acting before consulting others.",
        patterns=(
            r"\b(?:arrest\s+warrant|warrant\s+for\s+your\s+arrest|lawsuit|legal\s+action|prosecut(?:ed|ion)|deport(?:ed|ation))\b",
            r"\b(?:account\s+(?:will\s+be\s+)?(?:frozen|suspended|closed|locked)|permanently\s+terminated)\b",
            r"\b(?:police\s+are\s+on\s+the\s+way|officers\s+dispatched|you\s+will\s+be\s+fired)\b",
        ),
    ),
    SignalRule(
        signal_id="otp_credential_requests",
        name="Requests for OTPs or credentials",
        description="Asks for one-time passcodes, PINs, passwords, SSNs, or banking credentials.",
        severity="critical",
        base_points=25,
        explanation="Legitimate banks, employers, and support staff never need you to read back an OTP or password.",
        patterns=(
            r"\b(?:otp|one[\s-]time\s+(?:passcode|password|code)|verification\s+code|2fa\s+code|security\s+code)\b",
            r"\b(?:share|send|read\s+(?:me|back)|give\s+me|confirm|enter)\s+(?:your\s+)?(?:pin|password|passcode|cvv|ssn|social\s+security\s+number|routing\s+number|account\s+number)\b",
            r"\b(?:remote\s+access|anydesk|teamviewer|screen\s*share)\b",
        ),
    ),
    SignalRule(
        signal_id="unusual_financial_requests",
        name="Unusual financial requests",
        description="Requests irreversible or untraceable payment rails such as gift cards, crypto, or wire transfers.",
        severity="critical",
        base_points=24,
        explanation="Gift cards, cryptocurrency ATMs, and urgent wire transfers are heavily favored because they are hard to reverse.",
        patterns=(
            r"\b(?:gift\s*card|apple\s*card|google\s*play\s*card|steam\s*card|target\s*card|amazon\s*card)\b",
            r"\b(?:bitcoin|btc|crypto|ethereum|usdt|tether|crypto\s+atm|bitcoin\s+atm)\b",
            r"\b(?:wire\s+transfer|western\s+union|moneygram|zelle|venmo|cash\s*app)\b",
            r"\b(?:scratch\s+off\s+the\s+back|read\s+the\s+card\s+numbers)\b",
        ),
    ),
    SignalRule(
        signal_id="verification_avoidance",
        name="Avoidance of independent verification",
        description="Discourages calling back on a known trusted number or claims their normal number is unavailable.",
        severity="critical",
        base_points=22,
        explanation="Refusing independent callback verification is one of the strongest behavioral indicators of impersonation.",
        patterns=(
            r"\b(?:don'?t|do\s+not)\s+(?:call\s+(?:me|them|the\s+bank|my\s+old\s+number)|try\s+my\s+other\s+number|verify)\b",
            r"\b(?:lost\s+my\s+phone|phone\s+is\s+broken|using\s+(?:a\s+)?(?:friend'?s|temporary|new)\s+number|my\s+regular\s+number\s+doesn'?t\s+work)\b",
            r"\b(?:stay\s+on\s+this\s+(?:call|line)|only\s+reply\s+to\s+this\s+number)\b",
        ),
    ),
    SignalRule(
        signal_id="suspicious_links",
        name="Suspicious links",
        description="Contains shortened URLs, raw IP links, or urgent login/verification links.",
        severity="medium",
        base_points=16,
        explanation="Unrecognized or shortened links may lead to credential-harvesting phishing pages.",
        patterns=(
            r"https?://(?:\d{1,3}\.){3}\d{1,3}[^\s]*",
            r"https?://(?:bit\.ly|tinyurl\.com|t\.co|rb\.gy|cutt\.ly|is\.gd)/[^\s]+",
            r"https?://[^\s]*(?:verify|login|secure|update|auth|wallet|claim|support)[^\s]*",
            r"\bclick\s+(?:this|the)\s+link\s+(?:immediately|now|to\s+verify|to\s+unlock)\b",
        ),
    ),
    SignalRule(
        signal_id="emotional_manipulation",
        name="Emotional manipulation",
        description="Uses distress, guilt, or personal affection to override skepticism.",
        severity="medium",
        base_points=14,
        explanation="AI voice clones often pair emotional distress with family labels to rush relatives into helping.",
        patterns=(
            r"\b(?:grandma|grandpa|mom|dad|mama|papa)\b.*\b(?:scared|crying|help\s+me|please|love\s+you)\b",
            r"\b(?:you'?re\s+the\s+only\s+one\s+i\s+(?:can\s+)?trust|if\s+you\s+love\s+me|please\s+don'?t\s+let\s+me\s+down|i'?m\s+begging\s+you)\b",
            r"\b(?:i'?m\s+so\s+scared|please\s+hurry|i\s+don'?t\s+know\s+what\s+to\s+do)\b",
        ),
    ),
)

_COMPILED_RULES: Tuple[Tuple[SignalRule, Tuple[Pattern[str], ...]], ...] = tuple(
    (rule, tuple(re.compile(pat, re.IGNORECASE) for pat in rule.patterns)) for rule in SIGNAL_RULES
)


def _extract_snippet(text: str, start: int, end: int, context_chars: int = 30) -> str:
    left = max(0, start - context_chars)
    right = min(len(text), end + context_chars)
    snippet = text[left:right].strip()
    snippet = re.sub(r"\s+", " ", snippet)
    if left > 0:
        snippet = "..." + snippet
    if right < len(text):
        snippet = snippet + "..."
    return snippet


def _classify_risk_band(score: int) -> str:
    for low, high, label in RISK_BANDS:
        if low <= score <= high:
            return label
    return "critical_indicators"


def _build_next_steps(signal_ids: List[str], communication_type: str) -> List[str]:
    steps = [
        "Hang up or pause replying. Never rely solely on how familiar a voice or caller ID sounds.",
        "Call the person or organization back independently using a phone number you already saved or found on an official website.",
    ]
    if any(
        sid in signal_ids
        for sid in ("emergency_pressure", "emotional_manipulation", "secrecy_demands")
    ):
        steps.append(
            "Ask your family's Safe-Word Protocol phrase or challenge question during your independent callback."
        )
    if any(sid in signal_ids for sid in ("urgent_payment_request", "unusual_financial_requests")):
        steps.append(
            "Do not send gift cards, cryptocurrency, or urgent wire transfers until identity is independently verified."
        )
    if "otp_credential_requests" in signal_ids:
        steps.append(
            "Never share one-time passcodes (OTPs), PINs, or passwords. If already shared, lock your account and change passwords immediately."
        )
    if "suspicious_links" in signal_ids or communication_type in ("sms", "email"):
        steps.append(
            "Do not click links or download attachments from this message; navigate directly to the official app or site."
        )
    return steps


def analyze_communication(text: str, communication_type: str = "call_transcript") -> Dict:
    cleaned = text.strip()
    if not cleaned:
        raise ValueError("Input text cannot be empty.")

    normalized_type = (
        communication_type if communication_type in CHANNEL_WEIGHTS else "call_transcript"
    )
    channel_weight = CHANNEL_WEIGHTS[normalized_type]

    detected: List[Dict] = []
    seen_signal_ids = set()

    for rule, compiled_patterns in _COMPILED_RULES:
        if rule.signal_id in seen_signal_ids:
            continue

        matched_snippets: List[str] = []
        for pattern in compiled_patterns:
            match = pattern.search(cleaned)
            if match:
                snippet = _extract_snippet(cleaned, match.start(), match.end())
                if snippet not in matched_snippets:
                    matched_snippets.append(snippet)

        if matched_snippets:
            seen_signal_ids.add(rule.signal_id)
            detected.append(
                {
                    "signal_id": rule.signal_id,
                    "name": rule.name,
                    "description": rule.description,
                    "evidence": " | ".join(matched_snippets[:2]),
                    "severity": rule.severity,
                    "raw_points": rule.base_points,
                    "assigned_points": rule.base_points,
                    "explanation": rule.explanation,
                }
            )

    # Deterministic normalization:
    # Raw sum of all 10 rules = 197.
    # Single weak signal stays Low; 2 moderate/high signals land in Moderate/High;
    # 3+ compounding signals push into High/Critical; strictly capped at 100.
    raw_sum = sum(item["raw_points"] for item in detected)
    if raw_sum == 0:
        final_score = 0
    else:
        weighted = raw_sum * channel_weight
        # Smooth diminishing normalization so 1-2 legitimate urgent keywords don't hit 100,
        # while 4+ scam signals cleanly reach 75-100.
        if weighted <= 45:
            normalized = weighted * 0.9
        else:
            normalized = (45 * 0.9) + ((weighted - 45) * 0.72)
        final_score = min(100, max(1, round(normalized)))

        # Proportionally scale assigned_points so individual signal contributions sum cleanly to final_score
        if raw_sum > 0:
            scale = final_score / raw_sum
            running = 0
            for idx, item in enumerate(detected):
                if idx == len(detected) - 1:
                    item["assigned_points"] = max(1, final_score - running)
                else:
                    pts = max(1, round(item["raw_points"] * scale))
                    item["assigned_points"] = pts
                    running += pts

    risk_category = _classify_risk_band(final_score)
    signal_ids = [item["signal_id"] for item in detected]
    input_hash = hashlib.sha256(f"{normalized_type}:{cleaned}".encode("utf-8")).hexdigest()

    limitations = [
        "Risk scores represent heuristic indicator bands (0-100), not a mathematical probability of fraud.",
        "Absence of detected keywords is NOT proof that a caller or message is genuine.",
        "Legitimate urgent messages (for example, real family emergencies or valid fraud alerts) can trigger false positives.",
        "Always verify identity independently through a previously trusted phone number or in-person confirmation.",
    ]

    return {
        "policy_version": SCORING_POLICY_VERSION,
        "communication_type": normalized_type,
        "input_hash": input_hash,
        "risk_score": final_score,
        "risk_category": risk_category,
        "identity_verification_status": "unverified_independent_callback_required",
        "detected_signals": detected,
        "suggested_next_steps": _build_next_steps(signal_ids, normalized_type),
        "limitations": limitations,
    }
