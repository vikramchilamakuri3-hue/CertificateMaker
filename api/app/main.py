"""
CertificateMaker API — FastAPI in front of Supabase.

Run locally:
    uvicorn app.main:app --reload --port 8000
Docs:
    http://localhost:8000/docs
"""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import get_settings
from .core.errors import ApiError
from .core.security import RateLimiter
from .core.supabase import SupabaseGateway
from .routers import (
    auth, certificates, notifications, organizations, reports, students, templates, uploads, users, verify,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger("certificatemaker")


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    if not settings.is_configured:
        logger.error(
            "SUPABASE_URL / SUPABASE_ANON_KEY are missing. Copy api/.env.example to api/.env."
        )
    else:
        logger.info("CertificateMaker API starting (env=%s)", settings.environment)
    app.state.gateway = SupabaseGateway(settings.supabase_url, settings.supabase_anon_key)
    app.state.limiter = RateLimiter()
    try:
        yield
    finally:
        await app.state.gateway.aclose()


settings = get_settings()

app = FastAPI(
    title="CertificateMaker API",
    version="1.0.0",
    description=(
        "Certificate management API. Authenticates Supabase JWTs, forwards them to Postgres so "
        "row level security applies, and exposes public certificate verification."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origins or ["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "apikey"],
)


@app.exception_handler(ApiError)
async def api_error_handler(request: Request, exc: ApiError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.message, "error": True},
    )


@app.middleware("http")
async def default_rate_limit(request: Request, call_next):
    """Cheap blanket protection; the auth and verify routes have tighter limits."""
    if request.url.path.startswith("/api/") and request.method != "OPTIONS":
        try:
            from .core.security import client_ip

            request.app.state.limiter.check(
                f"default:{client_ip(request)}", get_settings().rate_limit_default
            )
        except ApiError as exc:
            return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})
        except Exception:  # noqa: BLE001 - never break a request because of the limiter
            pass
    return await call_next(request)


@app.get("/api/health", tags=["system"], summary="Liveness and configuration check")
async def health() -> dict:
    settings = get_settings()
    return {
        "status": "ok",
        "environment": settings.environment,
        "supabase_configured": settings.is_configured,
        "version": app.version,
    }


for module in (
    auth, organizations, students, templates, certificates, reports, notifications, users, uploads, verify,
):
    app.include_router(module.router)
