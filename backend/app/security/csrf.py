from typing import Iterable
from urllib.parse import urlsplit

from fastapi import HTTPException, Request, status

from app.security.tokens import constant_time_equals

MUTATING_METHODS = frozenset({"POST", "PUT", "PATCH", "DELETE"})


def origin_from_referer(referer: str) -> str:
    """Return ``scheme://netloc`` for a Referer header, or an empty string."""
    parsed = urlsplit(referer)
    if parsed.scheme and parsed.netloc:
        return f"{parsed.scheme}://{parsed.netloc}"
    return ""


def verify_request_origin(request: Request, allowed_origins: Iterable[str]) -> None:
    """
    Reject mutating requests whose Origin/Referer is not in the allow-list.

    When neither header is present, CSRF token validation remains the primary
    defense (some privacy-focused clients strip these headers).
    """
    allowed = set(allowed_origins)
    origin = request.headers.get("origin")
    if origin:
        if origin not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cross-origin request denied.",
            )
        return

    referer = request.headers.get("referer")
    if referer:
        referer_origin = origin_from_referer(referer)
        if referer_origin not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cross-origin request denied.",
            )


def verify_csrf_token(request: Request, expected_token: str) -> None:
    """Require a matching ``X-CSRF-Token`` header using constant-time comparison."""
    csrf_header = request.headers.get("x-csrf-token")
    if (
        not csrf_header
        or not expected_token
        or not constant_time_equals(csrf_header, expected_token)
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Missing or invalid CSRF token.",
        )


def enforce_csrf(request: Request, expected_token: str, allowed_origins: Iterable[str]) -> None:
    """
    Apply Origin/Referer and CSRF-token validation to a mutating request.

    Safe methods are no-ops, so this helper can be called unconditionally from
    cookie-authenticated dependency code.
    """
    if request.method not in MUTATING_METHODS:
        return
    verify_request_origin(request, allowed_origins)
    verify_csrf_token(request, expected_token)
