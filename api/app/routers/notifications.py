"""In-app notifications."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict

from fastapi import APIRouter, Depends, Request

from ..core.security import CurrentUser, current_user, get_gateway
from ..schemas import NotificationIn

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


@router.get("", summary="Your notifications")
async def list_notifications(
    request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, Any]:
    rows, _ = await get_gateway(request).select(
        "notifications", token=user.token,
        filters={"user_id": f"eq.{user.id}"}, order="created_at.desc", limit=30,
    )
    return {"notifications": rows}


@router.post("", status_code=201, summary="Create a notification for yourself")
async def create_notification(
    payload: NotificationIn, request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, Any]:
    rows = await get_gateway(request).insert(
        "notifications",
        [{
            "user_id": user.id,
            "organization_id": user.organization_id,
            "title": payload.title,
            "body": payload.body,
            "link": payload.link,
            "kind": payload.kind,
        }],
        token=user.token,
    )
    return {"notification": rows[0]}


@router.post("/read-all", summary="Mark every notification as read")
async def read_all(request: Request, user: CurrentUser = Depends(current_user)) -> Dict[str, str]:
    await get_gateway(request).update(
        "notifications",
        {"read_at": datetime.now(timezone.utc).isoformat()},
        token=user.token,
        filters={"user_id": f"eq.{user.id}", "read_at": "is.null"},
        returning=False,
    )
    return {"status": "ok"}


@router.post("/{notification_id}/read", summary="Mark one notification as read")
async def read_one(
    notification_id: str, request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, str]:
    await get_gateway(request).update(
        "notifications",
        {"read_at": datetime.now(timezone.utc).isoformat()},
        token=user.token,
        filters={"id": f"eq.{notification_id}", "user_id": f"eq.{user.id}"},
        returning=False,
    )
    return {"status": "ok"}
