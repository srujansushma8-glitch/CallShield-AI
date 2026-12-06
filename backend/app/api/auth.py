from datetime import datetime, timedelta, timezone
from typing import Dict, Literal, Tuple, cast

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, get_current_session_and_user
from app.core.config import get_settings
from app.database.session import get_db
from app.models.family import FamilyMember
from app.models.user import User, UserSession
from app.schemas.auth import AuthResponse, LoginRequest, RegisterRequest, UserResponse
from app.security.audit import record_audit_log
from app.security.password import hash_password, password_needs_rehash, verify_password
from app.security.rate_limiter import rate_limiter
from app.security.tokens import generate_opaque_token, hash_token

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def _set_session_cookie(response: Response, raw_token: str) -> None:
    settings = get_settings()
    response.set_cookie(
        key=settings.session_cookie_name,
        value=raw_token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=cast(Literal["lax", "strict", "none"], settings.cookie_samesite),
        max_age=settings.session_ttl_hours * 3600,
        path="/",
    )


def _create_session_for_user(db: Session, user: User, request: Request) -> Tuple[str, str]:
    settings = get_settings()
    raw_token = generate_opaque_token(32)
    csrf_token = generate_opaque_token(24)
    expires_at = datetime.now(timezone.utc) + timedelta(hours=settings.session_ttl_hours)

    session_obj = UserSession(
        user_id=user.id,
        token_hash=hash_token(raw_token),
        csrf_token=csrf_token,
        expires_at=expires_at,
        ip_address=get_client_ip(request),
        user_agent=(request.headers.get("user-agent") or "")[:250],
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


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> AuthResponse:
    settings = get_settings()
    ip = get_client_ip(request)
    limit = rate_limiter.check(f"auth:register:{ip}", settings.rate_limit_auth_per_minute, 60)
    if not limit.allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many registration attempts. Please wait and try again.",
            headers={"Retry-After": str(limit.retry_after_seconds)},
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
    raw_token, csrf_token = _create_session_for_user(db, user, request)
    record_audit_log(
        db,
        action="auth.register",
        resource_type="user",
        resource_id=str(user.id),
        status="success",
        user_id=user.id,
        ip_address=ip,
    )
    db.commit()
    db.refresh(user)

    _set_session_cookie(response, raw_token)
    return AuthResponse(
        user=UserResponse.model_validate(user),
        csrf_token=csrf_token,
        message="Account created successfully.",
    )


@router.post("/login", response_model=AuthResponse)
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> AuthResponse:
    settings = get_settings()
    ip = get_client_ip(request)
    normalized_email = payload.email.strip().lower()
    ip_limit = rate_limiter.check(f"auth:login:ip:{ip}", settings.rate_limit_auth_per_minute, 60)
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

    # Failure-based lockout keyed by BOTH email and IP so an attacker cannot
    # spray one account from many addresses or many accounts from one address
    # without tripping a persistent cooldown.
    failure_key = f"auth:login:fail:{normalized_email}:{ip}"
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
            ip_address=ip,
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
    raw_token, csrf_token = _create_session_for_user(db, user, request)
    record_audit_log(
        db,
        action="auth.login",
        resource_type="user",
        resource_id=str(user.id),
        status="success",
        user_id=user.id,
        ip_address=ip,
    )
    db.commit()
    db.refresh(user)

    _set_session_cookie(response, raw_token)
    return AuthResponse(
        user=UserResponse.model_validate(user),
        csrf_token=csrf_token,
        message="Logged in successfully.",
    )


@router.post("/logout")
def logout(
    request: Request,
    response: Response,
    session_and_user: Tuple[UserSession, User] = Depends(get_current_session_and_user),
    db: Session = Depends(get_db),
) -> Dict[str, str]:
    settings = get_settings()
    session_obj, user = session_and_user
    session_obj.revoked_at = datetime.now(timezone.utc)
    record_audit_log(
        db,
        action="auth.logout",
        resource_type="session",
        resource_id=str(session_obj.id),
        status="success",
        user_id=user.id,
        ip_address=get_client_ip(request),
    )
    db.commit()
    response.delete_cookie(
        key=settings.session_cookie_name,
        path="/",
        httponly=True,
        secure=settings.cookie_secure,
        samesite=cast(Literal["lax", "strict", "none"], settings.cookie_samesite),
    )
    return {"message": "Logged out successfully."}


@router.get("/me", response_model=AuthResponse)
def get_me(
    session_and_user: Tuple[UserSession, User] = Depends(get_current_session_and_user),
) -> AuthResponse:
    session_obj, user = session_and_user
    return AuthResponse(
        user=UserResponse.model_validate(user),
        csrf_token=session_obj.csrf_token,
        message="Authenticated.",
    )
