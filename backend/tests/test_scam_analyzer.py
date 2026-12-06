from fastapi.testclient import TestClient

from app.services.scam_analyzer import analyze_communication
from tests.conftest import csrf_headers, register_user


def test_deterministic_scoring_and_reproducibility():
    transcript = (
        "Grandma, I was in a car accident! Send $2,000 via wire transfer immediately and buy Apple gift cards. "
        "Do not tell Mom or Dad and don't call my old number because my phone is broken. "
        "Read me the OTP verification code right now!"
    )
    res1 = analyze_communication(transcript, "call_transcript")
    res2 = analyze_communication(transcript, "call_transcript")

    assert res1 == res2
    assert 75 <= res1["risk_score"] <= 100
    assert res1["risk_category"] == "critical_indicators"
    assert res1["identity_verification_status"] == "unverified_independent_callback_required"
    signal_ids = {s["signal_id"] for s in res1["detected_signals"]}
    assert "urgent_payment_request" in signal_ids
    assert "emergency_pressure" in signal_ids
    assert "secrecy_demands" in signal_ids
    assert "otp_credential_requests" in signal_ids
    assert "unusual_financial_requests" in signal_ids
    assert "verification_avoidance" in signal_ids


def test_urgent_payment_request_detects_past_tense_transfer_wording():
    transcript = (
        "Mom had an accident, I need $1,200 wired right now. Don't tell dad, "
        "my phone is broken so don't call me back"
    )

    result = analyze_communication(transcript, "call_transcript")
    signal_ids = {signal["signal_id"] for signal in result["detected_signals"]}

    assert "urgent_payment_request" in signal_ids


def test_duplicate_signals_and_maximum_score_cap():
    repeated_attack = (
        "IRS FBI police department arrest warrant! Pay now immediately! Wire transfer gift card bitcoin ATM! "
        "Send OTP PIN password CVV SSN! Don't tell anyone, keep this secret, do not hang up! "
        "Don't call the bank, stay on this call! Car accident hospital jail bail act fast right now! "
        "Grandma I'm crying please help me! Click http://bit.ly/verify-now-urgent ! "
    ) * 4

    res = analyze_communication(repeated_attack, "payment_request")
    assert res["risk_score"] <= 100
    assert res["risk_score"] >= 75
    signal_ids = [s["signal_id"] for s in res["detected_signals"]]
    # Each signal ID appears at most once despite repeated text
    assert len(signal_ids) == len(set(signal_ids))


def test_empty_and_invalid_scan_inputs(client: TestClient):
    auth = register_user(client, "scanner@example.com")
    hdrs = csrf_headers(auth)

    empty_resp = client.post(
        "/api/scans",
        json={"communication_type": "sms", "input_text": "   "},
        headers=hdrs,
    )
    assert empty_resp.status_code == 422

    invalid_type = client.post(
        "/api/scans",
        json={"communication_type": "telepathy", "input_text": "Hello world test message"},
        headers=hdrs,
    )
    assert invalid_type.status_code == 422

    benign_resp = client.post(
        "/api/scans",
        json={
            "communication_type": "sms",
            "input_text": "Hi, are we still meeting for dinner at 6pm tonight?",
        },
        headers=hdrs,
    )
    assert benign_resp.status_code == 201
    data = benign_resp.json()
    assert data["risk_score"] == 0
    assert data["risk_category"] == "low_indicators"
    # Even at score 0, never claims identity is proven genuine
    assert data["identity_verification_status"] == "unverified_independent_callback_required"


def test_emergency_pressure_er_case_sensitivity_regression():
    # Benign text containing "her", lowercase "er", or mixed-case "Er" must not trigger emergency_pressure
    for benign_text in (
        "Tell her I will pick up her groceries after work.",
        "I said er maybe we should meet on Friday instead.",
        "Dr. Er left a quick note about the book club.",
    ):
        res = analyze_communication(benign_text, "sms")
        signal_ids = {s["signal_id"] for s in res["detected_signals"]}
        assert "emergency_pressure" not in signal_ids
        assert res["risk_score"] == 0

    # Uppercase "ER" and case-insensitive "emergency room" must trigger emergency_pressure
    er_res = analyze_communication("Your brother was taken to the ER tonight.", "call_transcript")
    assert "emergency_pressure" in {s["signal_id"] for s in er_res["detected_signals"]}

    room_res = analyze_communication(
        "She is waiting in the Emergency Room right across town.", "call_transcript"
    )
    assert "emergency_pressure" in {s["signal_id"] for s in room_res["detected_signals"]}
