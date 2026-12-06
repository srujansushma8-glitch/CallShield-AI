import asyncio
import json
from typing import Any, Dict, List, Optional

import httpx

from app.core.config import get_settings
from app.core.logging import logger, sanitize_log_text

_MAX_SIGNAL_EXPLANATIONS = 10
_MAX_ALTERNATIVE_EXPLANATIONS = 5
_MAX_SAFETY_RECOMMENDATIONS = 6


def _string_list(value: Any, limit: int) -> List[str]:
    """Coerce provider output into a bounded list of non-empty strings."""
    if not isinstance(value, list):
        return []
    items: List[str] = []
    for entry in value:
        if isinstance(entry, str):
            text = entry.strip()
            if text:
                items.append(text)
        if len(items) >= limit:
            break
    return items


def _fallback_opinion(
    *,
    status: str,
    provider: str,
    deterministic_result: Dict[str, Any],
    summary: str,
) -> Dict[str, Any]:
    """Deterministic-only explanation used when the AI provider is unavailable."""
    return {
        "status": status,
        "provider": provider,
        "summary": summary,
        "signal_explanations": [
            f"{s.get('name', 'Signal')}: {s.get('explanation', '')}".strip()
            for s in deterministic_result.get("detected_signals", [])
        ][:_MAX_SIGNAL_EXPLANATIONS],
        "alternative_explanations": [
            "Urgent wording alone can appear in real emergencies; always confirm through an "
            "independent callback using a previously saved number."
        ],
        "safety_recommendations": list(deterministic_result.get("suggested_next_steps", []))[
            :_MAX_SAFETY_RECOMMENDATIONS
        ],
    }


def _parse_provider_json(text_out: str) -> Optional[Dict[str, Any]]:
    try:
        parsed = json.loads(text_out)
    except (TypeError, ValueError):
        return None
    if not isinstance(parsed, dict):
        return None
    return parsed


async def generate_ai_second_opinion(
    *,
    communication_type: str,
    deterministic_result: Dict[str, Any],
) -> Dict[str, Any]:
    """
    Optional backend-only AI explanation layer.

    Guarantees:
    - Never invents evidence or overrides the deterministic risk score/category.
    - Never blocks the deterministic analyzer for longer than ``AI_TIMEOUT_SECONDS``.
    - Degrades gracefully to a deterministic fallback on missing config, timeout,
      upstream error, or malformed provider output.
    """
    settings = get_settings()
    provider = settings.ai_provider.strip().lower()

    if provider in ("", "none") or not settings.ai_api_key:
        return _fallback_opinion(
            status="unavailable",
            provider="none",
            deterministic_result=deterministic_result,
            summary=(
                "AI second opinion is not configured on this server. "
                "Deterministic rule-based risk analysis remains fully operational."
            ),
        )

    # Send ONLY the sanitized deterministic summary and evidence snippets
    # (no auth secrets or unrelated user PII).
    sanitized_context = {
        "communication_type": communication_type,
        "deterministic_risk_score": deterministic_result["risk_score"],
        "deterministic_risk_category": deterministic_result["risk_category"],
        "detected_signals": [
            {
                "signal_id": s["signal_id"],
                "name": s["name"],
                "severity": s["severity"],
                "evidence": s["evidence"],
            }
            for s in deterministic_result.get("detected_signals", [])
        ],
    }

    prompt = (
        "You are a digital safety analyst assisting CALLSHIELD AI. "
        "Review the sanitized deterministic scam-detection context below and return ONLY valid JSON "
        'with keys: "summary" (string), "signal_explanations" (list of strings), '
        '"alternative_explanations" (list of strings), "safety_recommendations" (list of strings). '
        "Rules: Do NOT invent any new evidence not in detected_signals. "
        "Do NOT state or imply that the caller/sender is definitely genuine. "
        "Do NOT override the deterministic risk score. "
        "Keep every explanation concise and action-oriented.\n\n"
        f"Context:\n{json.dumps(sanitized_context)}"
    )

    timeout_seconds = max(1.0, float(settings.ai_timeout_seconds))
    try:
        if provider == "gemini":
            url = (
                f"https://generativelanguage.googleapis.com/v1beta/models/"
                f"{settings.ai_model}:generateContent"
            )
            payload = {
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {
                    "responseMimeType": "application/json",
                    "temperature": 0.2,
                },
            }
            headers = {"x-goog-api-key": settings.ai_api_key}
            async with httpx.AsyncClient(timeout=timeout_seconds) as client:
                resp = await client.post(url, json=payload, headers=headers)
                resp.raise_for_status()
                data = resp.json()
                text_out = data["candidates"][0]["content"]["parts"][0]["text"]
                parsed = _parse_provider_json(text_out)
                if parsed is not None:
                    return {
                        "status": "completed",
                        "provider": f"gemini:{settings.ai_model}",
                        "summary": str(parsed.get("summary", "")).strip()
                        or "AI second opinion completed.",
                        "signal_explanations": _string_list(
                            parsed.get("signal_explanations"), _MAX_SIGNAL_EXPLANATIONS
                        ),
                        "alternative_explanations": _string_list(
                            parsed.get("alternative_explanations"),
                            _MAX_ALTERNATIVE_EXPLANATIONS,
                        ),
                        "safety_recommendations": _string_list(
                            parsed.get("safety_recommendations"),
                            _MAX_SAFETY_RECOMMENDATIONS,
                        ),
                    }
        # Unsupported provider name -> documented graceful degradation.
    except (httpx.TimeoutException, asyncio.TimeoutError) as exc:
        logger.warning(
            "AI second opinion timed out",
            extra={
                "extra_data": {
                    "error_type": type(exc).__name__,
                    "timeout_seconds": timeout_seconds,
                }
            },
        )
        return _fallback_opinion(
            status="timeout",
            provider=provider,
            deterministic_result=deterministic_result,
            summary=(
                "AI second opinion timed out, so CALLSHIELD AI is relying on the deterministic "
                "risk engine findings. No AI override was applied."
            ),
        )
    except Exception as exc:
        safe_err = (
            sanitize_log_text(str(exc)).replace(settings.ai_api_key, "[REDACTED]")
            if settings.ai_api_key
            else sanitize_log_text(str(exc))
        )
        logger.warning(
            "AI second opinion provider error",
            extra={"extra_data": {"error_type": type(exc).__name__, "error": safe_err}},
        )

    return _fallback_opinion(
        status="fallback",
        provider=provider,
        deterministic_result=deterministic_result,
        summary=(
            "AI second opinion could not be reached; relying on deterministic risk engine "
            "findings. The deterministic score below is unchanged."
        ),
    )
