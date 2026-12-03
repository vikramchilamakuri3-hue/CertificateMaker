"""People in the workspace and their roles."""
from __future__ import annotations

from typing import Any, Dict

from fastapi import APIRouter, Depends, Request

from ..core.security import CurrentUser, current_user, get_gateway, require_admin
from ..schemas import RoleUpdate

router = APIRouter(prefix="/api/users", tags=["users"])


@router.get("", summary="List users you are allowed to see")
async def list_users(
    request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, Any]:
    require_admin(user)
    rows, _ = await get_gateway(request).select(
        "profiles", token=user.token, order="created_at.desc", limit=500
    )
    return {"users": rows}


@router.patch("/{user_id}/role", summary="Change a user's role (super admin only)")
async def change_role(
    user_id: str,
    payload: RoleUpdate,
    request: Request,
    user: CurrentUser = Depends(current_user),
) -> Dict[str, Any]:
    require_admin(user)
    if not user.is_super_admin:
        from ..core.errors import ApiError

        raise ApiError(403, "Only a super admin can change roles.")
    rows = await get_gateway(request).update(
        "profiles", {"role": payload.role}, token=user.token, filters={"id": f"eq.{user_id}"}
    )
    return {"user": rows[0] if rows else None}
