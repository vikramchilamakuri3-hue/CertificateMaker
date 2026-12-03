"""Sign up, sign in, refresh, sign out, password reset, own profile."""
from __future__ import annotations

import logging
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, Request

from ..config import get_settings
from ..core.security import CurrentUser, client_ip, current_user, get_gateway
from ..schemas import (
    ForgotPasswordRequest, LoginRequest, ProfileUpdate, RefreshRequest, ResetPasswordRequest, SignupRequest,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])
logger = logging.getLogger("certificatemaker.auth")


def _session(data: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    if not data.get("access_token"):
        return None
    return {
        "access_token": data.get("access_token"),
        "refresh_token": data.get("refresh_token"),
        "expires_at": data.get("expires_at"),
        "expires_in": data.get("expires_in"),
        "token_type": data.get("token_type", "bearer"),
    }


def _limit(request: Request, bucket: str) -> None:
    settings = get_settings()
    request.app.state.limiter.check(f"{bucket}:{client_ip(request)}", settings.rate_limit_auth)


@router.post("/signup", summary="Create an account")
async def signup(payload: SignupRequest, request: Request) -> Dict[str, Any]:
    _limit(request, "signup")
    gateway = get_gateway(request)
    data = await gateway.sign_up(payload.email, payload.password, {"full_name": payload.full_name})
    session = _session(data)
    return {
        "user": data.get("user") or {},
        "session": session,
        "needs_email_confirm": session is None,
    }


@router.post("/login", summary="Sign in with email and password")
async def login(payload: LoginRequest, request: Request) -> Dict[str, Any]:
    _limit(request, "login")
    gateway = get_gateway(request)
    data = await gateway.sign_in(payload.email, payload.password)
    session = _session(data)
    if session is None:  # pragma: no cover - GoTrue always returns a session on success
        from ..core.errors import ApiError

        raise ApiError(401, "Could not start a session for this account.")

    # Best effort audit trail; never block a login because of it.
    try:
        await gateway.insert(
            "audit_logs",
            [{
                "user_id": data.get("user", {}).get("id"),
                "action": "signed in",
                "entity_type": "auth",
                "entity_id": data.get("user", {}).get("id"),
            }],
            token=session["access_token"],
            returning=False,
        )
    except Exception as exc:  # noqa: BLE001
        logger.debug("login audit skipped: %s", exc)

    return {"user": data.get("user") or {}, "session": session, "needs_email_confirm": False}


@router.post("/refresh", summary="Exchange a refresh token for a new session")
async def refresh(payload: RefreshRequest, request: Request) -> Dict[str, Any]:
    _limit(request, "refresh")
    gateway = get_gateway(request)
    data = await gateway.refresh(payload.refresh_token)
    return {"session": _session(data)}


@router.post("/logout", summary="Revoke the current session")
async def logout(request: Request, user: CurrentUser = Depends(current_user)) -> Dict[str, str]:
    gateway = get_gateway(request)
    try:
        await gateway.sign_out(user.token)
    except Exception as exc:  # noqa: BLE001
        logger.debug("logout upstream error ignored: %s", exc)
    return {"status": "signed_out"}


@router.post("/forgot-password", summary="Email a password reset link")
async def forgot_password(payload: ForgotPasswordRequest, request: Request) -> Dict[str, str]:
    _limit(request, "forgot")
    settings = get_settings()
    gateway = get_gateway(request)
    try:
        await gateway.send_recovery(payload.email.lower(), f"{settings.public_site_url}/reset-password")
    except Exception as exc:  # noqa: BLE001
        # Never reveal whether an address exists.
        logger.info("recovery request failed for %s: %s", payload.email, exc)
    return {"message": "If that email is registered, a reset link is on its way."}


@router.post("/reset-password", summary="Set a new password using a recovery session")
async def reset_password(
    payload: ResetPasswordRequest, request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, str]:
    _limit(request, "reset")
    gateway = get_gateway(request)
    await gateway.set_password(user.token, payload.password)
    return {"message": "Password updated. You can sign in now."}


@router.get("/me", summary="The signed-in user and their organization")
async def me(request: Request, user: CurrentUser = Depends(current_user)) -> Dict[str, Any]:
    organization = None
    if user.organization_id:
        rows, _ = await get_gateway(request).select(
            "organizations",
            token=user.token,
            filters={"id": f"eq.{user.organization_id}"},
            single=True,
        )
        organization = rows[0] if rows else None
    return {
        "user": {
            "id": user.id,
            "email": user.email,
            "full_name": user.full_name,
            "role": user.role,
            "organization_id": user.organization_id,
            "created_at": user.profile.get("created_at"),
        },
        "organization": organization,
    }


@router.patch("/me", summary="Update your own profile")
async def update_me(
    payload: ProfileUpdate, request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, Any]:
    rows = await get_gateway(request).update(
        "profiles",
        {"full_name": payload.full_name},
        token=user.token,
        filters={"id": f"eq.{user.id}"},
    )
    return {"user": rows[0] if rows else None}
