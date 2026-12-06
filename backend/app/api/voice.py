import uuid
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, get_current_user, get_family_and_membership
from app.core.config import get_settings
from app.database.session import get_db
from app.models.audit import VoiceAnalysis
from app.models.scan import DetectedSignal, Scan
from app.models.user import User
from app.schemas.analytics import VoiceAnalyzeResponse
from app.security.audit import record_audit_log
from app.security.rate_limiter import rate_limiter
from app.services.scam_analyzer import analyze_communication
from app.services.voice_lab import (
    EXTENSION_MEDIA_TYPES,
    run_optional_audio_forensics,
    run_optional_transcription,
    sanitize_audio_filename,
    save_validated_audio,
)

router = APIRouter(prefix="/api/voice", tags=["Voice Risk Lab"])


@router.post("/analyze", response_model=VoiceAnalyzeResponse, status_code=status.HTTP_201_CREATED)
async def analyze_voice_upload(
    request: Request,
    file: UploadFile = File(...),
    transcript: Optional[str] = Form(default=None),
    family_id: Optional[uuid.UUID] = Form(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> VoiceAnalyzeResponse:
    settings = get_settings()
    ip = get_client_ip(request)
    rl = rate_limiter.check(
        f"voice:{current_user.id}",
        limit=min(20, settings.rate_limit_scan_per_minute),
        window_seconds=60,
    )
    if not rl.allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Rate limit exceeded for voice uploads. Please wait a moment.",
            headers={"Retry-After": str(rl.retry_after_seconds)},
        )

    if family_id:
        get_family_and_membership(family_id, db=db, current_user=current_user)

    # Read up to max_audio_upload_bytes + 1 to enforce size limit cleanly before buffering huge payloads
    raw_bytes = await file.read(settings.max_audio_upload_bytes + 1)
    if len(raw_bytes) > settings.max_audio_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"Audio upload exceeds maximum allowed size of {settings.max_audio_upload_bytes // (1024 * 1024)} MB.",
        )

    safe_original_name = sanitize_audio_filename(file.filename)
    try:
        stored_filename, dest_path, sha256_hash, metadata = save_validated_audio(
            raw_bytes=raw_bytes,
            original_filename=safe_original_name,
            content_type=file.content_type or "application/octet-stream",
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    try:
        resolved_transcript, transcription_source = await run_optional_transcription(
            file_path=dest_path,
            manual_transcript=transcript,
        )
        forensics_status, forensics_notes = await run_optional_audio_forensics(file_path=dest_path)

        scan_record = None
        scam_analysis_payload = None
        if resolved_transcript:
            analysis = analyze_communication(resolved_transcript, "voice_transcript")
            scan_record = Scan(
                user_id=current_user.id,
                family_id=family_id,
                communication_type="voice_transcript",
                input_text=resolved_transcript,
                input_hash=analysis["input_hash"],
                risk_score=analysis["risk_score"],
                risk_category=analysis["risk_category"],
                identity_verification_status=analysis["identity_verification_status"],
                suggested_next_steps=analysis["suggested_next_steps"],
                limitations=analysis["limitations"],
                saved=True,
            )
            db.add(scan_record)
            db.flush()
            for sig in analysis["detected_signals"]:
                db.add(
                    DetectedSignal(
                        scan_id=scan_record.id,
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
            scam_analysis_payload = {**analysis, "scan_id": str(scan_record.id)}

        voice_record = VoiceAnalysis(
            user_id=current_user.id,
            scan_id=scan_record.id if scan_record else None,
            original_filename=safe_original_name,
            stored_filename=stored_filename,
            content_type=EXTENSION_MEDIA_TYPES.get(
                dest_path.suffix.lower(), "application/octet-stream"
            ),
            file_size_bytes=len(raw_bytes),
            sha256_hash=sha256_hash,
            audio_metadata=metadata,
            transcript_text=resolved_transcript,
            transcription_source=transcription_source,
            forensics_status=forensics_status,
            forensics_notes=forensics_notes,
        )
        db.add(voice_record)
        db.flush()

        record_audit_log(
            db,
            action="voice.analyze",
            resource_type="voice_analysis",
            resource_id=str(voice_record.id),
            status="success",
            user_id=current_user.id,
            family_id=family_id,
            metadata={
                "file_size_bytes": len(raw_bytes),
                "has_transcript": bool(resolved_transcript),
                "forensics_status": forensics_status,
            },
            ip_address=ip,
        )
        db.commit()
        db.refresh(voice_record)
    except Exception:
        db.rollback()
        dest_path.unlink(missing_ok=True)
        raise

    return VoiceAnalyzeResponse(
        id=voice_record.id,
        original_filename=voice_record.original_filename,
        content_type=voice_record.content_type,
        file_size_bytes=voice_record.file_size_bytes,
        sha256_hash=voice_record.sha256_hash,
        audio_metadata=voice_record.audio_metadata,
        transcript_text=voice_record.transcript_text,
        transcription_source=voice_record.transcription_source,
        forensics_status=voice_record.forensics_status,
        forensics_notes=voice_record.forensics_notes,
        scam_analysis=scam_analysis_payload,
        playback_url=f"/api/voice/{voice_record.id}/audio",
        verification_warning=(
            "A familiar voice, clean waveform, or low transcript score never proves a caller is genuine. "
            "Verify identity independently via a trusted callback."
        ),
        created_at=voice_record.created_at,
    )


@router.get("/{analysis_id}/audio")
def stream_voice_audio(
    analysis_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FileResponse:
    settings = get_settings()
    record = db.query(VoiceAnalysis).filter(VoiceAnalysis.id == analysis_id).first()
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Voice analysis not found."
        )
    if record.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    file_path = (Path(settings.upload_dir) / record.stored_filename).resolve()
    upload_root = Path(settings.upload_dir).resolve()
    if not file_path.is_relative_to(upload_root) or not file_path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Audio file unavailable.")

    safe_media_type = EXTENSION_MEDIA_TYPES.get(
        file_path.suffix.lower(), "application/octet-stream"
    )
    return FileResponse(
        path=file_path,
        media_type=safe_media_type,
        filename=sanitize_audio_filename(record.original_filename),
    )
