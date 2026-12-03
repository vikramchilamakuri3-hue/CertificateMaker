"""Public certificate verification. No account needed, no private data returned."""
from __future__ import annotations

from typing import Any, Dict, Optional

from fastapi import APIRouter, Request

from ..config import get_settings
from ..core.security import client_ip, get_gateway
from ..schemas import VerifyRequest

router = APIRouter(prefix="/api/verify", tags=["verification"])

PUBLIC_FIELDS = (
    "status", "certificate_number", "verification_id", "recipient_name",
    "title", "course_name", "organization", "issue_date", "expiry_date",
    "revoked_at", "message",
)


def _limit(request: Request) -> None:
    settings = get_settings()
    request.app.state.limiter.check(f"verify:{client_ip(request)}", settings.rate_limit_verify)


async def _verify(request: Request, code: str) -> Dict[str, Any]:
    _limit(request)
    cleaned = (code or "").strip()
    if len(cleaned) < 3:
        return {"status": "INVALID", "message": "Enter a certificate ID or verification ID."}

    gateway = get_gateway(request)
    # No user token: the RPC is SECURITY DEFINER and returns public fields only.
    rows: Optional[Any] = await gateway.rpc("verify_certificate", {"code_input": cleaned})
    if not rows:
        return {
            "status": "NOT_FOUND",
            "message": "No certificate matches that ID.",
        }
    row = rows[0] if isinstance(rows, list) else rows
    return {field: row.get(field) for field in PUBLIC_FIELDS}


@router.get("/{code}", summary="Verify by certificate ID or verification ID")
async def verify_get(code: str, request: Request) -> Dict[str, Any]:
    return await _verify(request, code)


@router.post("", summary="Verify (form friendly)")
async def verify_post(payload: VerifyRequest, request: Request) -> Dict[str, Any]:
    return await _verify(request, payload.code)
