"""Authentication, authorization helpers and rate limiting."""
from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Any, Dict, Optional

from fastapi import Request, status

from .errors import ApiError
from .supabase import SupabaseGateway

STAFF_ROLES = {"super_admin", "admin", "university_admin", "user"}
ADMIN_ROLES = {"super_admin", "admin", "university_admin"}


@dataclass
class CurrentUser:
    id: str
    email: str
    token: str
    role: str = "student"
    organization_id: Optional[str] = None
    full_name: Optional[str] = None
    profile: Dict[str, Any] = field(default_factory=dict)

    @property
    def is_staff(self) -> bool:
        return self.role in STAFF_ROLES

    @property
    def is_admin(self) -> bool:
        return self.role in ADMIN_ROLES

    @property
    def is_super_admin(self) -> bool:
        return self.role == "super_admin"


def get_gateway(request: Request) -> SupabaseGateway:
    gateway = getattr(request.app.state, "gateway", None)
    if gateway is None:  # pragma: no cover - misconfiguration guard
        raise ApiError(500, "The API is not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY.")
    return gateway


def bearer_token(request: Request) -> str:
    header = request.headers.get("Authorization", "")
    scheme, _, token = header.partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise ApiError(status.HTTP_401_UNAUTHORIZED, "Please sign in to continue.")
    return token.strip()


async def current_user(request: Request) -> CurrentUser:
    """Resolve the caller by asking Supabase who the token belongs to."""
    token = bearer_token(request)
    gateway = get_gateway(request)
    payload = await gateway.get_user(token)
    user_id = payload.get("id")
    if not user_id:
        raise ApiError(401, "Your session is not valid. Please sign in again.")

    rows, _ = await gateway.select(
        "profiles", token=token, filters={"id": f"eq.{user_id}"}, single=True
    )
    profile = rows[0] if rows else {}
    return CurrentUser(
        id=user_id,
        email=payload.get("email") or profile.get("email") or "",
        token=token,
        role=profile.get("role") or "student",
        organization_id=profile.get("organization_id"),
        full_name=profile.get("full_name"),
        profile=profile,
    )


def require_staff(user: CurrentUser) -> None:
    if not user.is_staff:
        raise ApiError(403, "Your role does not allow this action.")


def require_admin(user: CurrentUser) -> None:
    if not user.is_admin:
        raise ApiError(403, "Only an organization administrator can do that.")


def require_organization(user: CurrentUser) -> str:
    if not user.organization_id:
        raise ApiError(409, "Create or join an organization first.")
    return user.organization_id


class RateLimiter:
    """
    In-memory sliding window limiter.

    Good for a single instance. If you run several replicas, swap the
    backing store for Redis - the interface stays the same.
    """

    def __init__(self) -> None:
        self._hits: Dict[str, list] = {}

    def check(self, key: str, limit: int, window_seconds: int = 60) -> None:
        now = time.monotonic()
        cutoff = now - window_seconds
        hits = [stamp for stamp in self._hits.get(key, []) if stamp > cutoff]
        if len(hits) >= limit:
            self._hits[key] = hits
            raise ApiError(429, "Too many requests. Please slow down and try again shortly.")
        hits.append(now)
        self._hits[key] = hits
        if len(self._hits) > 5000:  # keep memory bounded
            self._hits = {k: v for k, v in self._hits.items() if v and v[-1] > cutoff}


def client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"
