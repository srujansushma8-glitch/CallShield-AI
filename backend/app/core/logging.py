import json
import logging
import re
import sys
from datetime import datetime, timezone
from typing import Any, Dict

SENSITIVE_KEYS = {
    "password",
    "password_hash",
    "secret",
    "secret_key",
    "safe_word",
    "safe_phrase",
    "phrase",
    "answer",
    "token",
    "session_token",
    "csrf_token",
    "invite_token",
    "cookie",
    "authorization",
    "api_key",
    "hmac",
    "salt",
    "credential",
    "private_key",
    "otp",
    "pin",
}

_URL_SECRET_RE = re.compile(r"([?&](?:key|api_key|token|secret)=)([^&\s]+)", re.IGNORECASE)


def sanitize_log_text(text: str) -> str:
    return _URL_SECRET_RE.sub(r"\1[REDACTED]", text)


def _redact_value(value: Any) -> Any:
    if isinstance(value, dict):
        return redact_dict(value)
    if isinstance(value, list):
        return [_redact_value(item) for item in value]
    if isinstance(value, str):
        return sanitize_log_text(value)
    return value


def redact_dict(data: Dict[str, Any]) -> Dict[str, Any]:
    sanitized: Dict[str, Any] = {}
    for k, v in data.items():
        if any(s in k.lower() for s in SENSITIVE_KEYS):
            sanitized[k] = "[REDACTED]"
        else:
            sanitized[k] = _redact_value(v)
    return sanitized


class JsonLogFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload: Dict[str, Any] = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        extra_data = getattr(record, "extra_data", None)
        if isinstance(extra_data, dict):
            payload["details"] = redact_dict(extra_data)
        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)
        return json.dumps(payload, default=str)


def configure_logging() -> logging.Logger:
    logger = logging.getLogger("callshield")
    if not logger.handlers:
        handler = logging.StreamHandler(sys.stdout)
        handler.setFormatter(JsonLogFormatter())
        logger.addHandler(handler)
    logger.setLevel(logging.INFO)
    logger.propagate = False
    return logger


logger = configure_logging()
