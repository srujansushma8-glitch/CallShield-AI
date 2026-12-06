import io
import os
import struct
import uuid
import wave
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.models.drill import DrillScenario
from app.security.rate_limiter import rate_limiter
from app.services.voice_lab import (
    run_optional_audio_forensics,
    run_optional_transcription,
    sanitize_audio_filename,
    save_validated_audio,
    validate_audio_magic_bytes,
)
from tests.conftest import TestingSessionLocal, csrf_headers, register_user


def _make_valid_wav_bytes(duration_seconds: float = 0.2, sample_rate: int = 8000) -> bytes:
    buf = io.BytesIO()
    n_frames = int(duration_seconds * sample_rate)
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(struct.pack("<" + "h" * n_frames, *([0] * n_frames)))
    return buf.getvalue()


def test_drills_scoring_and_progress(client: TestClient):
    auth = register_user(client, "trainee@example.com")
    hdrs = csrf_headers(auth)
    drills_resp = client.get("/api/drills")
    assert drills_resp.status_code == 200
    drills = drills_resp.json()
    assert len(drills) == 6

    first = drills[0]
    # Submit invalid option
    bad_opt = client.post(
        f"/api/drills/{first['id']}/attempt",
        json={"selected_option_id": "nonexistent"},
        headers=hdrs,
    )
    assert bad_opt.status_code == 422

    # Submit wrong option first -> 0 points
    wrong_opt = next(o for o in first["options"] if o["id"] != "opt_callback")
    wrong_resp = client.post(
        f"/api/drills/{first['id']}/attempt",
        json={"selected_option_id": wrong_opt["id"]},
        headers=hdrs,
    )
    assert wrong_resp.status_code == 201
    assert wrong_resp.json()["is_correct"] is False
    assert wrong_resp.json()["points_earned"] == 0

    # Submit correct option -> full points
    right_resp = client.post(
        f"/api/drills/{first['id']}/attempt",
        json={"selected_option_id": wrong_resp.json()["correct_option_id"]},
        headers=hdrs,
    )
    assert right_resp.status_code == 201
    assert right_resp.json()["is_correct"] is True
    assert right_resp.json()["points_earned"] == first["max_points"]

    prog = client.get("/api/drills/progress")
    assert prog.status_code == 200
    pdata = prog.json()
    assert pdata["completed_scenarios"] == 1
    assert pdata["total_points_earned"] == first["max_points"]


def test_incidents_and_analytics_overview(client: TestClient):
    auth = register_user(client, "analyst@example.com")
    hdrs = csrf_headers(auth)
    fam = client.post("/api/families", json={"name": "Analytics Family"}, headers=hdrs).json()
    fid = fam["id"]

    # Empty analytics state first
    empty_ov = client.get("/api/analytics/overview").json()
    assert empty_ov["total_scans"] == 0
    assert empty_ov["reported_incidents"] == 0

    scan = client.post(
        "/api/scans",
        json={
            "communication_type": "call_transcript",
            "family_id": fid,
            "input_text": "This is the IRS. Wire transfer $3000 immediately or arrest warrant will be issued. Don't tell anyone.",
        },
        headers=hdrs,
    ).json()

    inc = client.post(
        "/api/incidents",
        json={
            "title": "Suspicious IRS Warrant Call",
            "description": "Caller demanded wire transfer and secrecy.",
            "channel": "phone_call",
            "claimed_identity": "IRS Agent",
            "severity": "critical",
            "family_id": fid,
            "scan_id": scan["id"],
        },
        headers=hdrs,
    )
    assert inc.status_code == 201

    ov = client.get("/api/analytics/overview").json()
    assert ov["total_scans"] == 1
    assert ov["high_risk_scans"] == 1
    assert ov["reported_incidents"] == 1
    assert len(ov["signal_frequency"]) >= 3


def test_voice_upload_validation_and_analysis(client: TestClient):
    auth = register_user(client, "voicelab@example.com")
    hdrs = csrf_headers(auth)

    # Reject non-audio extension
    bad_ext = client.post(
        "/api/voice/analyze",
        files={"file": ("payload.exe", b"MZ\x90\x00" * 10, "application/octet-stream")},
        headers=hdrs,
    )
    assert bad_ext.status_code == 400

    # Reject spoofed WAV magic bytes
    bad_magic = client.post(
        "/api/voice/analyze",
        files={"file": ("fake.wav", b"NOT_A_REAL_WAVE_FILE_HEADER", "audio/wav")},
        headers=hdrs,
    )
    assert bad_magic.status_code == 400

    # Valid WAV + manual transcript analysis
    wav_bytes = _make_valid_wav_bytes()
    ok = client.post(
        "/api/voice/analyze",
        files={"file": ("voicemail.wav", wav_bytes, "audio/wav")},
        data={
            "transcript": "Mom, I was arrested and need bail via gift card right now. Keep this secret!"
        },
        headers=hdrs,
    )
    assert ok.status_code == 201
    vdata = ok.json()
    assert vdata["audio_metadata"]["sample_rate_hz"] == 8000
    assert vdata["forensics_status"] == "experimental_unavailable"
    assert vdata["scam_analysis"]["risk_score"] >= 50

    playback = client.get(vdata["playback_url"])
    assert playback.status_code == 200
    assert playback.content == wav_bytes


def test_voice_lab_magic_bytes_edge_cases_and_corrupt_wav_metadata(monkeypatch, tmp_path):
    # Tiny buffer rejected cleanly
    ok_tiny, msg_tiny = validate_audio_magic_bytes(b"short", ".wav")
    assert ok_tiny is False
    assert "too small" in msg_tiny

    # MP3 ID3 and sync frame
    assert validate_audio_magic_bytes(b"ID3" + (b"\x00" * 16), ".mp3")[0] is True
    assert validate_audio_magic_bytes(b"\xff\xfb" + (b"\x00" * 16), ".mp3")[0] is True
    assert validate_audio_magic_bytes(b"NOT_MP3_HEADER_DATA", ".mp3")[0] is False

    # OGG, M4A, WebM, and unknown extension
    assert validate_audio_magic_bytes(b"OggS" + (b"\x00" * 16), ".ogg")[0] is True
    assert validate_audio_magic_bytes(b"BAD_OGG_HEADER_123", ".ogg")[0] is False
    assert (
        validate_audio_magic_bytes(b"\x00\x00\x00\x18ftypmp42" + (b"\x00" * 8), ".m4a")[0] is True
    )
    assert validate_audio_magic_bytes(b"BAD_M4A_HEADER_123", ".m4a")[0] is False
    assert validate_audio_magic_bytes(b"\x1a\x45\xdf\xa3" + (b"\x00" * 16), ".webm")[0] is True
    assert validate_audio_magic_bytes(b"BAD_WEBM_HEADER_12", ".webm")[0] is False
    assert validate_audio_magic_bytes(b"fLaC" + (b"\x00" * 16), ".flac")[0] is False

    # Filename traversal sanitization
    sanitized = sanitize_audio_filename("..\\../secret\x00call;wav")
    assert ".." not in sanitized and "/" not in sanitized and "\\" not in sanitized

    # Corrupt RIFF/WAVE header still records parse_warning rather than crashing
    monkeypatch.setenv("UPLOAD_DIR", str(tmp_path / "voice_uploads"))
    get_settings.cache_clear()
    try:
        corrupt_wav = b"RIFF\xff\xff\xff\xffWAVEfmt " + (b"\xff" * 20)
        _, _, _, meta = save_validated_audio(
            raw_bytes=corrupt_wav, original_filename="corrupt.wav", content_type="audio/wav"
        )
        assert "parse_warning" in meta

        # Direct save_validated_audio oversized guard
        with pytest.raises(ValueError, match="exceeds maximum allowed size"):
            save_validated_audio(
                raw_bytes=b"RIFF\x00\x00\x00\x00WAVE"
                + (b"\x00" * (get_settings().max_audio_upload_bytes + 1)),
                original_filename="big.wav",
                content_type="audio/wav",
            )
    finally:
        monkeypatch.setenv("UPLOAD_DIR", os.environ["UPLOAD_DIR"])
        get_settings.cache_clear()


@pytest.mark.asyncio
async def test_voice_lab_optional_provider_branches(monkeypatch, tmp_path):
    dummy_file = tmp_path / "clip.wav"
    dummy_file.write_bytes(_make_valid_wav_bytes())

    monkeypatch.setenv("STT_PROVIDER", "whisper")
    monkeypatch.setenv("STT_API_KEY", "test-stt-key")
    monkeypatch.setenv("AUDIO_FORENSICS_PROVIDER", "custom")
    monkeypatch.setenv("AUDIO_FORENSICS_API_KEY", "test-forensics-key")
    get_settings.cache_clear()
    try:
        text_out, src = await run_optional_transcription(
            file_path=dummy_file, manual_transcript=None
        )
        assert text_out is None
        assert src == "stt_provider_whisper_unavailable"

        f_status, f_notes = await run_optional_audio_forensics(file_path=dummy_file)
        assert f_status == "experimental_provider_configured"
        assert "non-conclusive" in f_notes
    finally:
        monkeypatch.delenv("STT_PROVIDER", raising=False)
        monkeypatch.delenv("STT_API_KEY", raising=False)
        monkeypatch.delenv("AUDIO_FORENSICS_PROVIDER", raising=False)
        monkeypatch.delenv("AUDIO_FORENSICS_API_KEY", raising=False)
        get_settings.cache_clear()


def test_voice_upload_cleanup_on_failure_rate_limit_and_missing_playback(
    client: TestClient, monkeypatch
):
    auth = register_user(client, "voice_edge@example.com")
    hdrs = csrf_headers(auth)

    upload_dir = Path(get_settings().upload_dir)
    before_files = set(upload_dir.iterdir()) if upload_dir.exists() else set()

    # Non-member family_id rejected with 403 before saving file
    outsider = register_user(client, "voice_fam_owner@example.com")
    fam = client.post(
        "/api/families", json={"name": "Voice Private Fam"}, headers=csrf_headers(outsider)
    ).json()
    relogin = client.post(
        "/api/auth/login",
        json={"email": "voice_edge@example.com", "password": "StrongPass123!"},
    )
    assert relogin.status_code == 200
    hdrs = csrf_headers(relogin.json())
    bad_fam = client.post(
        "/api/voice/analyze",
        files={"file": ("clip.wav", _make_valid_wav_bytes(), "audio/wav")},
        data={"family_id": fam["id"]},
        headers=hdrs,
    )
    assert bad_fam.status_code == 403

    # Failure inside try block after saving file removes the orphaned file
    async def boom_forensics(*, file_path):
        raise RuntimeError("Simulated forensics crash")

    monkeypatch.setattr("app.api.voice.run_optional_audio_forensics", boom_forensics)
    with pytest.raises(RuntimeError, match="Simulated forensics crash"):
        client.post(
            "/api/voice/analyze",
            files={"file": ("orphan.wav", _make_valid_wav_bytes(), "audio/wav")},
            headers=hdrs,
        )
    after_files = set(upload_dir.iterdir()) if upload_dir.exists() else set()
    assert after_files == before_files
    monkeypatch.undo()

    # Upload one valid file then unlink underlying disk file -> playback returns 404
    ok = client.post(
        "/api/voice/analyze",
        files={"file": ("valid.wav", _make_valid_wav_bytes(), "audio/wav")},
        headers=hdrs,
    )
    assert ok.status_code == 201
    analysis_id = ok.json()["id"]
    for f in upload_dir.iterdir():
        f.unlink()
    assert client.get(f"/api/voice/{analysis_id}/audio").status_code == 404
    assert client.get(f"/api/voice/{uuid.uuid4()}/audio").status_code == 404

    # Voice upload rate limit (capped at min(20, rate_limit_scan_per_minute))
    monkeypatch.setenv("RATE_LIMIT_SCAN_PER_MINUTE", "2")
    get_settings.cache_clear()
    rate_limiter.reset()
    try:
        statuses = []
        for idx in range(3):
            resp = client.post(
                "/api/voice/analyze",
                files={"file": (f"rl_{idx}.wav", _make_valid_wav_bytes(), "audio/wav")},
                headers=hdrs,
            )
            statuses.append(resp.status_code)
        assert statuses == [201, 201, 429]
    finally:
        monkeypatch.delenv("RATE_LIMIT_SCAN_PER_MINUTE", raising=False)
        get_settings.cache_clear()


def test_incidents_rbac_pagination_bounds_and_invalid_severity(client: TestClient):
    owner = register_user(client, "inc_owner@example.com")
    owner_hdrs = csrf_headers(owner)
    fam = client.post("/api/families", json={"name": "Incident Fam"}, headers=owner_hdrs).json()
    fid = fam["id"]

    # Create a personal scan and a family scan
    priv_scan = client.post(
        "/api/scans",
        json={"communication_type": "sms", "input_text": "Wire $1000 now and keep secret!"},
        headers=owner_hdrs,
    ).json()
    fam_scan = client.post(
        "/api/scans",
        json={
            "communication_type": "sms",
            "family_id": fid,
            "input_text": "Send OTP code urgently.",
        },
        headers=owner_hdrs,
    ).json()

    # Nonexistent scan_id -> 404; invalid severity -> 422
    assert (
        client.post(
            "/api/incidents",
            json={
                "title": "Missing scan",
                "description": "Scan does not exist in DB.",
                "channel": "sms",
                "severity": "high",
                "scan_id": str(uuid.uuid4()),
            },
            headers=owner_hdrs,
        ).status_code
        == 404
    )
    assert (
        client.post(
            "/api/incidents",
            json={
                "title": "Bad sev",
                "description": "Severity outside enum.",
                "channel": "sms",
                "severity": "extreme",
            },
            headers=owner_hdrs,
        ).status_code
        == 422
    )

    priv_inc = client.post(
        "/api/incidents",
        json={
            "title": "Private Incident",
            "description": "Personal SMS lure.",
            "channel": "sms",
            "severity": "medium",
            "scan_id": priv_scan["id"],
        },
        headers=owner_hdrs,
    ).json()
    fam_inc = client.post(
        "/api/incidents",
        json={
            "title": "Family Incident",
            "description": "Family OTP lure.",
            "channel": "sms",
            "severity": "high",
            "family_id": fid,
            "scan_id": fam_scan["id"],
        },
        headers=owner_hdrs,
    ).json()

    # Owner can view list filtered by family and fetch by ID; pagination bounds enforced
    assert client.get(f"/api/incidents?family_id={fid}").json()["total"] == 1
    assert client.get("/api/incidents?page=0").status_code == 422
    assert client.get("/api/incidents?page_size=101").status_code == 422
    assert client.get(f"/api/incidents/{priv_inc['id']}").status_code == 200
    assert client.get(f"/api/incidents/{uuid.uuid4()}").status_code == 404

    # Outsider cannot view private/family incident, filter family, or reference owner scans
    client.cookies.clear()
    outsider = register_user(client, "inc_outsider@example.com")
    out_hdrs = csrf_headers(outsider)
    assert client.get(f"/api/incidents?family_id={fid}").status_code == 403
    assert client.get(f"/api/incidents/{priv_inc['id']}").status_code == 403
    assert client.get(f"/api/incidents/{fam_inc['id']}").status_code == 403
    assert (
        client.post(
            "/api/incidents",
            json={
                "title": "Cross scan ref",
                "description": "Attempt to attach someone else's private scan.",
                "channel": "sms",
                "severity": "low",
                "scan_id": priv_scan["id"],
            },
            headers=out_hdrs,
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/incidents",
            json={
                "title": "Cross family scan ref",
                "description": "Attempt to attach a family scan without membership.",
                "channel": "sms",
                "severity": "low",
                "scan_id": fam_scan["id"],
            },
            headers=out_hdrs,
        ).status_code
        == 403
    )

    # Family member can list all accessible incidents (including family incident) & attach family scan
    owner_relogin = client.post(
        "/api/auth/login", json={"email": "inc_owner@example.com", "password": "StrongPass123!"}
    )
    assert owner_relogin.status_code == 200
    owner_hdrs = csrf_headers(owner_relogin.json())
    inv_resp = client.post(
        f"/api/families/{fid}/invite",
        json={"email": "inc_outsider@example.com", "role": "member"},
        headers=owner_hdrs,
    )
    assert inv_resp.status_code == 201
    out_relogin = client.post(
        "/api/auth/login", json={"email": "inc_outsider@example.com", "password": "StrongPass123!"}
    )
    assert out_relogin.status_code == 200
    out_hdrs = csrf_headers(out_relogin.json())
    mem_list = client.get("/api/incidents").json()
    assert any(item["id"] == fam_inc["id"] for item in mem_list["items"])
    assert (
        client.post(
            "/api/incidents",
            json={
                "title": "Member Follow-up",
                "description": "Attaching shared family scan.",
                "channel": "sms",
                "severity": "low",
                "family_id": fid,
                "scan_id": fam_scan["id"],
            },
            headers=out_hdrs,
        ).status_code
        == 201
    )


def test_drills_edge_cases_autoseed_and_family_progress(client: TestClient):
    # Clear scenarios to test _ensure_seeded() path on first request
    db = TestingSessionLocal()
    try:
        db.query(DrillScenario).delete()
        db.commit()
    finally:
        db.close()

    admin = register_user(client, "drill_admin@example.com")
    admin_hdrs = csrf_headers(admin)
    fam = client.post("/api/families", json={"name": "Drill Fam"}, headers=admin_hdrs).json()
    fid = fam["id"]

    # Difficulty filter & auto-seeding
    beginner_drills = client.get("/api/drills?difficulty=beginner").json()
    assert len(beginner_drills) >= 1
    first = beginner_drills[0]

    # Single scenario get (found & 404)
    assert client.get(f"/api/drills/{first['id']}").status_code == 200
    assert client.get(f"/api/drills/{uuid.uuid4()}").status_code == 404

    # Unknown scenario attempt -> 404
    assert (
        client.post(
            f"/api/drills/{uuid.uuid4()}/attempt",
            json={"selected_option_id": "opt_callback"},
            headers=admin_hdrs,
        ).status_code
        == 404
    )

    # Repeated attempts scoped to family (right then wrong -> best_points retains max_points)
    right_attempt = client.post(
        f"/api/drills/{first['id']}/attempt",
        json={"selected_option_id": "opt_callback", "family_id": fid},
        headers=admin_hdrs,
    )
    assert right_attempt.status_code == 201
    wrong_opt = next(o for o in first["options"] if o["id"] != "opt_callback")
    repeat_wrong = client.post(
        f"/api/drills/{first['id']}/attempt",
        json={"selected_option_id": wrong_opt["id"], "family_id": fid},
        headers=admin_hdrs,
    )
    assert repeat_wrong.status_code == 201
    assert repeat_wrong.json()["points_earned"] == 0

    fam_prog = client.get(f"/api/drills/progress?family_id={fid}")
    assert fam_prog.status_code == 200
    assert fam_prog.json()["total_attempts"] == 2
    assert fam_prog.json()["total_points_earned"] == first["max_points"]

    # List drills after attempt preserves completed & best_points
    listed = client.get("/api/drills").json()
    matched = next(d for d in listed if d["id"] == first["id"])
    assert matched["completed"] is True
    assert matched["best_points"] == first["max_points"]

    # Non-member blocked from family drill progress & family-scoped attempt
    client.cookies.clear()
    outsider = register_user(client, "drill_outsider@example.com")
    assert client.get(f"/api/drills/progress?family_id={fid}").status_code == 403
    assert (
        client.post(
            f"/api/drills/{first['id']}/attempt",
            json={"selected_option_id": "opt_callback", "family_id": fid},
            headers=csrf_headers(outsider),
        ).status_code
        == 403
    )
