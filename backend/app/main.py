from contextlib import asynccontextmanager
from typing import Any, AsyncIterator, Awaitable, Callable, Dict

from fastapi import FastAPI, HTTPException, Request, Response, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app import models as _models  # noqa: F401
from app.api import (
    analytics,
    approvals,
    auth,
    drills,
    families,
    incidents,
    proof_of_person,
    safe_word,
    scans,
    voice,
)
from app.core.config import get_settings
from app.core.logging import logger
from app.database.base import Base
from app.database.session import SessionLocal, engine
from app.services.drills import seed_drill_scenarios

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    # Ensure schema exists for local/dev startup; production uses Alembic migrations.
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_drill_scenarios(db)
    finally:
        db.close()
    logger.info(
        "CALLSHIELD AI backend started", extra={"extra_data": {"env": settings.environment}}
    )
    if settings.is_production:
        logger.warning(
            "In-memory rate limiter active; configure single-worker deployment or shared Redis store for multi-worker rate limiting."
        )
    yield


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="CALLSHIELD AI — Trust the person, not just the voice.",
    lifespan=lifespan,
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None if settings.is_production else "/redoc",
    openapi_url=None if settings.is_production else "/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-CSRF-Token", "Authorization"],
)


@app.middleware("http")
async def security_headers_and_size_limit(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    content_length = request.headers.get("content-length")
    if content_length and content_length.isdigit():
        if int(content_length) > settings.max_request_bytes:
            return JSONResponse(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                content={"detail": "Request payload exceeds maximum allowed size."},
            )

    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "geolocation=(), camera=()"
    if settings.is_production:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    if request.url.path.startswith("/api/"):
        response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
    if (
        request.url.path.startswith("/api/auth")
        or "/safe-word" in request.url.path
        or "/verify" in request.url.path
        or "/proof" in request.url.path
    ):
        if "Cache-Control" not in response.headers:
            response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
            response.headers["Pragma"] = "no-cache"
    return response


@app.exception_handler(HTTPException)
async def http_exception_handler(_request: Request, exc: HTTPException) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": True, "detail": exc.detail, "status_code": exc.status_code},
        headers=exc.headers,
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    _request: Request, exc: RequestValidationError
) -> JSONResponse:
    errors = [
        {
            "field": ".".join(str(loc) for loc in err.get("loc", [])),
            "message": err.get("msg", "Invalid input"),
        }
        for err in exc.errors()
    ]
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        content={"error": True, "detail": "Validation error", "fields": errors},
    )


@app.get("/health", tags=["Health"])
def health_check() -> Dict[str, Any]:
    db = SessionLocal()
    try:
        db.execute(text("SELECT 1"))
        db_status = "connected"
    except Exception:
        db_status = "error"
    finally:
        db.close()

    return {
        "status": "ok" if db_status == "connected" else "degraded",
        "service": settings.app_name,
        "database": db_status,
        "ai_provider": settings.ai_provider,
        "stt_provider": settings.stt_provider,
    }


app.include_router(auth.router)
app.include_router(families.router)
app.include_router(safe_word.router)
app.include_router(scans.router)
app.include_router(incidents.router)
app.include_router(voice.router)
app.include_router(drills.router)
app.include_router(analytics.router)
app.include_router(proof_of_person.router)
app.include_router(approvals.family_approvals_router)
app.include_router(approvals.approvals_router)
