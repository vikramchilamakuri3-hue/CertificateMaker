"""Organization profile and per-organization settings."""
from __future__ import annotations

from typing import Any, Dict

from fastapi import APIRouter, Depends, Request

from ..core.security import CurrentUser, current_user, get_gateway, require_admin, require_organization
from ..schemas import OrganizationCreate, OrganizationUpdate, OrgSettingsUpdate

router = APIRouter(prefix="/api/organizations", tags=["organizations"])

DEFAULT_SETTINGS = {
    "certificate_prefix": "CERT",
    "verification_base_url": None,
    "default_template_id": None,
    "notify_on_generation": True,
    "notify_on_revocation": True,
    "notify_on_bulk": True,
    "email_signature": None,
}


@router.get("", summary="Your organization")
async def get_my_organization(
    request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, Any]:
    if not user.organization_id:
        return {"organization": None}
    rows, _ = await get_gateway(request).select(
        "organizations", token=user.token, filters={"id": f"eq.{user.organization_id}"}, single=True
    )
    return {"organization": rows[0] if rows else None}


@router.post("", status_code=201, summary="Create your organization (onboarding)")
async def create_organization(
    payload: OrganizationCreate, request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, Any]:
    gateway = get_gateway(request)
    rows = await gateway.rpc(
        "create_organization_for_me",
        {
            "p_name": payload.name,
            "p_address": payload.address,
            "p_website": payload.website,
            "p_logo_url": payload.logo_url,
        },
        token=user.token,
    )
    organization = rows[0] if isinstance(rows, list) and rows else rows
    return {"organization": organization}


@router.patch("/{organization_id}", summary="Update organization details")
async def update_organization(
    organization_id: str,
    payload: OrganizationUpdate,
    request: Request,
    user: CurrentUser = Depends(current_user),
) -> Dict[str, Any]:
    require_admin(user)
    if organization_id != require_organization(user):
        from ..core.errors import ApiError

        raise ApiError(403, "You can only edit your own organization.")
    values = payload.model_dump(exclude_none=True)
    if not values:
        return {"organization": None}
    rows = await get_gateway(request).update(
        "organizations", values, token=user.token, filters={"id": f"eq.{organization_id}"}
    )
    return {"organization": rows[0] if rows else None}


@router.get("/{organization_id}/settings", summary="Organization certificate defaults")
async def get_settings(
    organization_id: str, request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, Any]:
    if organization_id != require_organization(user):
        from ..core.errors import ApiError

        raise ApiError(403, "You can only read your own organization's settings.")
    rows, _ = await get_gateway(request).select(
        "organization_settings",
        token=user.token,
        filters={"organization_id": f"eq.{organization_id}"},
        single=True,
    )
    settings = {**DEFAULT_SETTINGS, **(rows[0] if rows else {})}
    return {"settings": settings}


@router.put("/{organization_id}/settings", summary="Update organization certificate defaults")
async def update_settings(
    organization_id: str,
    payload: OrgSettingsUpdate,
    request: Request,
    user: CurrentUser = Depends(current_user),
) -> Dict[str, Any]:
    require_admin(user)
    if organization_id != require_organization(user):
        from ..core.errors import ApiError

        raise ApiError(403, "You can only change your own organization's settings.")

    gateway = get_gateway(request)
    values = payload.model_dump(exclude_none=True)
    existing, _ = await gateway.select(
        "organization_settings",
        token=user.token,
        filters={"organization_id": f"eq.{organization_id}"},
        single=True,
    )
    if existing:
        rows = await gateway.update(
            "organization_settings", values, token=user.token,
            filters={"organization_id": f"eq.{organization_id}"},
        )
    else:
        rows = await gateway.insert(
            "organization_settings", [{"organization_id": organization_id, **values}], token=user.token
        )
    return {"settings": rows[0] if rows else {**DEFAULT_SETTINGS, **values}}
