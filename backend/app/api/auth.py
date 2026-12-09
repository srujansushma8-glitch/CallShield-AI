from typing import Dict, Literal, Tuple, cast

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_client_ip, get_current_session_and_user
from app.core.config import get_settings
from app.database.session import get_db
from app.models.user import User, UserSession
from app.schemas.auth import AuthResponse, LoginRequest, RegisterRequest, UserResponse
from app.services.auth import authenticate_user, register_user, revoke_session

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


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> AuthResponse:
    auth_response, raw_token = register_user(
        db,
        payload,
        ip_address=get_client_ip(request),
        user_agent=request.headers.get("user-agent") or "",
    )
    _set_session_cookie(response, raw_token)
    return auth_response


@router.post("/login", response_model=AuthResponse)
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> AuthResponse:
    auth_response, raw_token = authenticate_user(
        db,
        payload,
        ip_address=get_client_ip(request),
        user_agent=request.headers.get("user-agent") or "",
    )
    _set_session_cookie(response, raw_token)
    return auth_response


@router.post("/logout")
def logout(
    request: Request,
    response: Response,
    session_and_user: Tuple[UserSession, User] = Depends(get_current_session_and_user),
    db: Session = Depends(get_db),
) -> Dict[str, str]:
    settings = get_settings()
    session_obj, user = session_and_user
    revoke_session(db, session_obj, user, ip_address=get_client_ip(request))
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
