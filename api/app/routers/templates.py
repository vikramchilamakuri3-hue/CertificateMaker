"""Certificate templates."""
from __future__ import annotations

from typing import Any, Dict

from fastapi import APIRouter, Depends, Request

from ..core.errors import ApiError
from ..core.security import (
    CurrentUser, current_user, get_gateway, require_admin, require_organization, require_staff,
)
from ..schemas import TemplateIn, TemplatePatch

router = APIRouter(prefix="/api/templates", tags=["templates"])


@router.get("", summary="Templates available to your organization")
async def list_templates(
    request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, Any]:
    require_staff(user)
    organization_id = require_organization(user)
    rows, _ = await get_gateway(request).select(
        "templates",
        token=user.token,
        filters={"or": f"(organization_id.eq.{organization_id},organization_id.is.null)"},
        order="created_at.desc",
    )
    return {"templates": rows}


@router.get("/{template_id}", summary="One template")
async def get_template(
    template_id: str, request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, Any]:
    require_staff(user)
    rows, _ = await get_gateway(request).select(
        "templates", token=user.token, filters={"id": f"eq.{template_id}"}, single=True
    )
    if not rows:
        raise ApiError(404, "That template does not exist.")
    return {"template": rows[0]}


@router.post("", status_code=201, summary="Create a template")
async def create_template(
    payload: TemplateIn, request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, Any]:
    require_staff(user)
    organization_id = require_organization(user)
    values = payload.model_dump(mode="json")
    values.update({"organization_id": organization_id, "created_by": user.id})
    rows = await get_gateway(request).insert("templates", [values], token=user.token)
    return {"template": rows[0]}


@router.patch("/{template_id}", summary="Update a template")
async def update_template(
    template_id: str,
    payload: TemplatePatch,
    request: Request,
    user: CurrentUser = Depends(current_user),
) -> Dict[str, Any]:
    require_staff(user)
    organization_id = require_organization(user)
    values = payload.model_dump(mode="json", exclude_none=True)
    if not values:
        raise ApiError(422, "Nothing to update.")
    rows = await get_gateway(request).update(
        "templates", values, token=user.token,
        filters={"id": f"eq.{template_id}", "organization_id": f"eq.{organization_id}"},
    )
    if not rows:
        raise ApiError(404, "That template does not exist in your organization.")
    return {"template": rows[0]}


@router.post("/{template_id}/duplicate", status_code=201, summary="Duplicate a template")
async def duplicate_template(
    template_id: str, request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, Any]:
    require_staff(user)
    organization_id = require_organization(user)
    gateway = get_gateway(request)
    rows, _ = await gateway.select(
        "templates", token=user.token, filters={"id": f"eq.{template_id}"}, single=True
    )
    if not rows:
        raise ApiError(404, "That template does not exist.")
    source = rows[0]
    copy = {
        "name": f"{source.get('name', 'Template')} (copy)"[:120],
        "category": source.get("category"),
        "description": source.get("description"),
        "design_config": source.get("design_config") or {},
        "background_url": source.get("background_url"),
        "logo_path": source.get("logo_path"),
        "signature_path": source.get("signature_path"),
        "organization_id": organization_id,
        "created_by": user.id,
    }
    created = await gateway.insert("templates", [copy], token=user.token)
    return {"template": created[0]}


@router.delete("/{template_id}", summary="Delete a template")
async def delete_template(
    template_id: str, request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, str]:
    require_admin(user)
    organization_id = require_organization(user)
    await get_gateway(request).delete(
        "templates", token=user.token,
        filters={"id": f"eq.{template_id}", "organization_id": f"eq.{organization_id}"},
    )
    return {"status": "deleted"}
