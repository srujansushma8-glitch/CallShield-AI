import hashlib
import re
import uuid
import wave
from pathlib import Path
from typing import Any, Dict, Optional, Tuple

from app.core.config import get_settings

ALLOWED_AUDIO_EXTENSIONS = {".wav", ".mp3", ".ogg", ".m4a", ".webm"}
EXTENSION_MEDIA_TYPES = {
    ".wav": "audio/wav",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".m4a": "audio/mp4",
    ".webm": "audio/webm",
}
ALLOWED_CONTENT_TYPES = {
    "audio/wav",
    "audio/x-wav",
    "audio/wave",
    "audio/mpeg",
    "audio/mp3",
    "audio/ogg",
    "audio/mp4",
    "audio/x-m4a",
    "audio/webm",
    "application/octet-stream",
}


def sanitize_audio_filename(filename: Optional[str]) -> str:
    base = Path(filename or "audio.wav").name
    cleaned = re.sub(r'[\x00-\x1f\x7f"\\/;]+', "_", base).strip()
    return (cleaned or "audio.wav")[:250]


def validate_audio_magic_bytes(data: bytes, extension: str) -> Tuple[bool, str]:
    if len(data) < 12:
        return False, "Audio file is too small or corrupted."

    if extension == ".wav":
        if data[:4] == b"RIFF" and data[8:12] == b"WAVE":
            return True, "WAV (RIFF/WAVE)"
        return False, "File extension is .wav but header does not match RIFF/WAVE."

    if extension == ".mp3":
        if data[:3] == b"ID3" or (data[0] == 0xFF and (data[1] & 0xE0) == 0xE0):
            return True, "MP3 (ID3/MPEG frame)"
        return False, "File extension is .mp3 but header does not match MPEG/ID3."

    if extension == ".ogg":
        if data[:4] == b"OggS":
            return True, "OGG (OggS)"
        return False, "File extension is .ogg but header does not match OggS."

    if extension == ".m4a":
        if data[4:8] == b"ftyp":
            return True, "M4A/MP4 (ftyp)"
        return False, "File extension is .m4a but header does not match ISO BMFF ftyp."

    if extension == ".webm":
        if data[:4] == b"\x1a\x45\xdf\xa3":
            return True, "WebM (EBML)"
        return False, "File extension is .webm but header does not match EBML."

    return False, "Unsupported audio format."


def extract_audio_metadata(
    file_path: Path, extension: str, size_bytes: int, detected_container: str
) -> Dict[str, Any]:
    metadata: Dict[str, Any] = {
        "extension": extension,
        "detected_container": detected_container,
        "file_size_bytes": size_bytes,
        "duration_seconds": None,
        "sample_rate_hz": None,
        "channels": None,
        "sample_width_bytes": None,
    }
    if extension == ".wav":
        try:
            with wave.open(str(file_path), "rb") as wav_file:
                frames = wav_file.getnframes()
                rate = wav_file.getframerate()
                metadata["channels"] = wav_file.getnchannels()
                metadata["sample_width_bytes"] = wav_file.getsampwidth()
                metadata["sample_rate_hz"] = rate
                if rate > 0:
                    metadata["duration_seconds"] = round(frames / float(rate), 2)
        except Exception:
            metadata["parse_warning"] = "Could not decode detailed WAV frame metadata."
    return metadata


def save_validated_audio(
    *,
    raw_bytes: bytes,
    original_filename: str,
    content_type: str,
) -> Tuple[str, Path, str, Dict[str, Any]]:
    settings = get_settings()
    if len(raw_bytes) == 0:
        raise ValueError("Uploaded audio file is empty.")
    if len(raw_bytes) > settings.max_audio_upload_bytes:
        raise ValueError(
            f"Audio file exceeds maximum allowed size of {settings.max_audio_upload_bytes // (1024 * 1024)} MB."
        )

    suffix = Path(original_filename or "").suffix.lower()
    if suffix not in ALLOWED_AUDIO_EXTENSIONS:
        raise ValueError(
            f"Unsupported audio file type '{suffix or 'unknown'}'. Allowed formats: {', '.join(sorted(ALLOWED_AUDIO_EXTENSIONS))}."
        )

    normalized_ct = (content_type or "application/octet-stream").split(";")[0].strip().lower()
    if normalized_ct not in ALLOWED_CONTENT_TYPES:
        raise ValueError(f"Unsupported audio MIME type '{normalized_ct}'.")

    valid_magic, container_desc = validate_audio_magic_bytes(raw_bytes, suffix)
    if not valid_magic:
        raise ValueError(container_desc)

    upload_root = Path(settings.upload_dir)
    upload_root.mkdir(parents=True, exist_ok=True)
    stored_filename = f"{uuid.uuid4().hex}{suffix}"
    dest_path = upload_root / stored_filename
    dest_path.write_bytes(raw_bytes)

    sha256_hash = hashlib.sha256(raw_bytes).hexdigest()
    metadata = extract_audio_metadata(dest_path, suffix, len(raw_bytes), container_desc)
    return stored_filename, dest_path, sha256_hash, metadata


async def run_optional_transcription(
    *,
    file_path: Path,
    manual_transcript: Optional[str],
) -> Tuple[Optional[str], str]:
    """
    Interface for Speech-to-Text provider.
    If no external STT provider is configured, falls back cleanly to manual_transcript
    or reports unavailability without fabricating transcripts.
    """
    settings = get_settings()
    if manual_transcript and manual_transcript.strip():
        return manual_transcript.strip(), "user_provided_transcript"

    if settings.stt_provider.strip().lower() in ("", "none") or not settings.stt_api_key:
        return None, "stt_not_configured"

    # Placeholder interface for external STT integration when credentials are configured
    return None, f"stt_provider_{settings.stt_provider}_unavailable"


async def run_optional_audio_forensics(*, file_path: Path) -> Tuple[str, str]:
    """
    Separate interface for experimental synthetic-media forensics.
    Never fabricates deepfake probability or claims speaker authenticity.
    """
    settings = get_settings()
    provider = settings.audio_forensics_provider.strip().lower()
    if provider in ("", "none") or not settings.audio_forensics_api_key:
        return (
            "experimental_unavailable",
            "No certified synthetic-voice forensics provider is configured. "
            "CALLSHIELD AI does NOT claim that waveforms, audio metadata, or transcripts prove a speaker is genuine. "
            "Use independent callback verification.",
        )

    return (
        "experimental_provider_configured",
        "External experimental forensics interface configured; treat any acoustic score strictly as non-conclusive.",
    )
