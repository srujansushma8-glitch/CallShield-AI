"""Authentication, session management, and pending family invite activation services."""

from datetime import datetime, timedelta, timezone
from typing import Tuple

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.family import FamilyMember
from app.models.user import User, UserSession
from app.schemas.auth import AuthResponse, LoginRequest, RegisterRequest, UserResponse
from app.security.audit import record_audit_log
from app.security.password import hash_password, password_needs_rehash, verify_password
from app.security.rate_limiter import enforce_rate_limit, rate_limiter
from app.security.tokens import generate_opaque_token, hash_token


def _create_session_for_user(
    db: Session, user: User, ip_address: str, user_agent: str
) -> Tuple[str, str]:
    settings = get_settings()
    raw_token = generate_opaque_token(32)
    csrf_token = generate_opaque_token(24)
    expires_at = datetime.now(timezone.utc) + timedelta(hours=settings.session_ttl_hours)

    session_obj = UserSession(
        user_id=user.id,
        token_hash=hash_token(raw_token),
        csrf_token=csrf_token,
        expires_at=expires_at,
        ip_address=ip_address,
        user_agent=user_agent[:250],
    )
    db.add(session_obj)
    return raw_token, csrf_token


def _activate_pending_family_invites(db: Session, user: User) -> None:
    pending = (
        db.query(FamilyMember)
        .filter(
            FamilyMember.invited_email == user.email.lower(),
            FamilyMember.user_id.is_(None),
            FamilyMember.status == "invited",
        )
        .all()
    )
    for invite in pending:
        invite.user_id = user.id
        invite.status = "active"
        if not invite.display_name:
            invite.display_name = user.full_name


def register_user(
    db: Session,
    payload: RegisterRequest,
    *,
    ip_address: str,
    user_agent: str,
) -> Tuple[AuthResponse, str]:
    """Register a new account, activate pending invites, and issue session credentials."""
    settings = get_settings()
    enforce_rate_limit(
        f"auth:register:{ip_address}",
        limit=settings.rate_limit_auth_per_minute,
        window_seconds=60,
        detail="Too many registration attempts. Please wait and try again.",
    )

    normalized_email = payload.email.strip().lower()
    existing = db.query(User).filter(User.email == normalized_email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user = User(
        email=normalized_email,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role="user",
        is_active=True,
    )
    db.add(user)
    db.flush()

    _activate_pending_family_invites(db, user)
    raw_token, csrf_token = _create_session_for_user(db, user, ip_address, user_agent)
    record_audit_log(
        db,
        action="auth.register",
        resource_type="user",
        resource_id=str(user.id),
        status="success",
        user_id=user.id,
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(user)

    auth_response = AuthResponse(
        user=UserResponse.model_validate(user),
        csrf_token=csrf_token,
        message="Account created successfully.",
    )
    return auth_response, raw_token


def authenticate_user(
    db: Session,
    payload: LoginRequest,
    *,
    ip_address: str,
    user_agent: str,
) -> Tuple[AuthResponse, str]:
    """Verify credentials with IP/email rate limiting and failure lockout."""
    settings = get_settings()
    normalized_email = payload.email.strip().lower()
    ip_limit = rate_limiter.check(
        f"auth:login:ip:{ip_address}", settings.rate_limit_auth_per_minute, 60
    )
    acct_limit = rate_limiter.check(
        f"auth:login:email:{normalized_email}", settings.rate_limit_auth_per_minute, 60
    )
    if not ip_limit.allowed or not acct_limit.allowed:
        retry_after = max(ip_limit.retry_after_seconds, acct_limit.retry_after_seconds)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many login attempts. Please wait before trying again.",
            headers={"Retry-After": str(retry_after)},
        )

    # Failure-based lockout keyed by BOTH email and IP to throttle credential spraying.
    failure_key = f"auth:login:fail:{normalized_email}:{ip_address}"
    lockout = rate_limiter.peek(
        failure_key,
        settings.rate_limit_login_max_attempts,
        settings.rate_limit_login_lockout_seconds,
    )
    if not lockout.allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=(
                "Too many failed login attempts for this account. "
                "Please wait before trying again."
            ),
            headers={"Retry-After": str(lockout.retry_after_seconds)},
        )

    user = db.query(User).filter(User.email == normalized_email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        rate_limiter.check(
            failure_key,
            settings.rate_limit_login_max_attempts,
            settings.rate_limit_login_lockout_seconds,
        )
        record_audit_log(
            db,
            action="auth.login",
            resource_type="user",
            status="failure",
            metadata={"email": normalized_email},
            ip_address=ip_address,
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated.",
        )

    if password_needs_rehash(user.password_hash):
        user.password_hash = hash_password(payload.password)

    rate_limiter.reset_key(failure_key)
    _activate_pending_family_invites(db, user)
    raw_token, csrf_token = _create_session_for_user(db, user, ip_address, user_agent)
    record_audit_log(
        db,
        action="auth.login",
        resource_type="user",
        resource_id=str(user.id),
        status="success",
        user_id=user.id,
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(user)

    auth_response = AuthResponse(
        user=UserResponse.model_validate(user),
        csrf_token=csrf_token,
        message="Logged in successfully.",
    )
    return auth_response, raw_token


def revoke_session(
    db: Session,
    session_obj: UserSession,
    user: User,
    *,
    ip_address: str,
) -> None:
    """Mark the current session revoked and append a logout audit event."""
    session_obj.revoked_at = datetime.now(timezone.utc)
    record_audit_log(
        db,
        action="auth.logout",
        resource_type="session",
        resource_id=str(session_obj.id),
        status="success",
        user_id=user.id,
        ip_address=ip_address,
    )
    db.commit()
