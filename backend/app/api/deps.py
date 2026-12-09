"""FastAPI request dependencies for IP lookup, session/CSRF auth, and family RBAC."""

import uuid
from datetime import datetime, timezone
from typing import List, Tuple

from fastapi import Cookie, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.database.session import get_db
from app.models.family import FamilyGroup, FamilyMember
from app.models.user import User, UserSession
from app.security.csrf import enforce_csrf
from app.security.tokens import hash_token
from app.utils.datetime_utils import ensure_utc


def get_client_ip(request: Request) -> str:
    """Resolve client IP, honoring ``X-Forwarded-For`` only when trusted proxy headers are enabled."""
    settings = get_settings()
    if settings.trust_proxy_headers:
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            return forwarded.split(",")[0].strip()
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def get_current_session_and_user(
    request: Request,
    db: Session = Depends(get_db),
    session_cookie: str | None = Cookie(default=None, alias="callshield_session"),
) -> Tuple[UserSession, User]:
    """Authenticate cookie session, verify expiry and CSRF, and return ``(session, user)``."""
    settings = get_settings()
    raw_token = request.cookies.get(settings.session_cookie_name) or session_cookie
    if not raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )

    token_hash = hash_token(raw_token)
    now = datetime.now(timezone.utc)

    session_obj = (
        db.query(UserSession)
        .filter(UserSession.token_hash == token_hash, UserSession.revoked_at.is_(None))
        .first()
    )
    if not session_obj:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session.",
        )

    if ensure_utc(session_obj.expires_at) <= now:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please log in again.",
        )

    # CSRF protection for all cookie-authenticated mutating requests
    enforce_csrf(request, session_obj.csrf_token, settings.cors_origin_list)

    user = db.query(User).filter(User.id == session_obj.user_id, User.is_active.is_(True)).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account is inactive or missing.",
        )

    return session_obj, user


def get_current_user(
    session_and_user: Tuple[UserSession, User] = Depends(get_current_session_and_user),
) -> User:
    """Return the authenticated active ``User`` for the current request."""
    return session_and_user[1]


def get_active_family_ids(db: Session, user_id: uuid.UUID) -> List[uuid.UUID]:
    """Return all family IDs where ``user_id`` holds an active membership."""
    return [
        row[0]
        for row in db.query(FamilyMember.family_id)
        .filter(FamilyMember.user_id == user_id, FamilyMember.status == "active")
        .all()
    ]


def _resolve_family_and_membership(
    db: Session,
    family_id: uuid.UUID,
    user_id: uuid.UUID,
    *,
    not_found_on_non_member: bool,
) -> Tuple[FamilyGroup, FamilyMember]:
    family = db.query(FamilyGroup).filter(FamilyGroup.id == family_id).first()
    if not family:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Family group not found.")

    membership = (
        db.query(FamilyMember)
        .filter(
            FamilyMember.family_id == family_id,
            FamilyMember.user_id == user_id,
            FamilyMember.status == "active",
        )
        .first()
    )
    if not membership:
        if not_found_on_non_member:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Family group not found."
            )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this family group.",
        )

    return family, membership


def get_family_and_membership(
    family_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Tuple[FamilyGroup, FamilyMember]:
    """Return ``(family, membership)`` or raise 404/403 when missing or unauthorized."""
    return _resolve_family_and_membership(
        db, family_id, current_user.id, not_found_on_non_member=False
    )


def get_family_and_membership_or_404(
    family_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Tuple[FamilyGroup, FamilyMember]:
    """Return ``(family, membership)`` or raise 404 to prevent IDOR enumeration."""
    return _resolve_family_and_membership(
        db, family_id, current_user.id, not_found_on_non_member=True
    )


def require_family_admin(
    family_and_member: Tuple[FamilyGroup, FamilyMember] = Depends(get_family_and_membership),
) -> Tuple[FamilyGroup, FamilyMember]:
    """Ensure the authenticated family member holds the ``admin`` role."""
    family, membership = family_and_member
    if membership.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Family administrator privileges are required for this action.",
        )
    return family, membership
