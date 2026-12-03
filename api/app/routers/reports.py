"""Dashboard aggregates and analytics. All counts come from the database."""
from __future__ import annotations

from collections import Counter
from datetime import date
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, Query, Request

from ..core.security import CurrentUser, current_user, get_gateway, require_organization, require_staff

router = APIRouter(prefix="/api", tags=["reports"])


async def _stats(gateway, token: str, start: Optional[date], end: Optional[date]) -> Dict[str, Any]:
    payload = await gateway.rpc(
        "certificate_stats",
        {"p_from": start.isoformat() if start else None, "p_to": end.isoformat() if end else None},
        token=token,
    )
    return payload or {}


@router.get("/dashboard", summary="Dashboard numbers")
async def dashboard(
    request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, Any]:
    require_staff(user)
    organization_id = require_organization(user)
    gateway = get_gateway(request)

    stats = await _stats(gateway, user.token, None, None)
    _, students_total = await gateway.select(
        "students", token=user.token, columns="id",
        filters={"organization_id": f"eq.{organization_id}"}, limit=1, count=True,
    )
    templates, _ = await gateway.select(
        "templates", token=user.token, columns="id,name,category",
        filters={"or": f"(organization_id.eq.{organization_id},organization_id.is.null)"}, limit=200,
    )
    recent, _ = await gateway.select(
        "certificates",
        token=user.token,
        columns=(
            "id,certificate_number,title,issue_date,status,expiry_date,course_name,"
            "student:students(full_name,student_number)"
        ),
        filters={"organization_id": f"eq.{organization_id}"},
        order="created_at.desc",
        limit=6,
    )
    activity, _ = await gateway.select(
        "certificate_audit_logs",
        token=user.token,
        columns="*,certificate:certificates(certificate_number,title,student:students(full_name))",
        filters={"organization_id": f"eq.{organization_id}"},
        order="created_at.desc",
        limit=8,
    )

    return {
        "stats": {
            "totalCertificates": stats.get("total", 0),
            "activeCertificates": stats.get("active", 0),
            "revokedCertificates": stats.get("revoked", 0),
            "expiredCertificates": stats.get("expired", 0),
            "totalStudents": students_total or 0,
            "totalTemplates": len(templates),
            "byMonth": stats.get("by_month", []),
            "byCourse": stats.get("by_course", []),
        },
        "recentCertificates": recent,
        "activity": activity,
    }


@router.get("/reports/stats", summary="Certificate counts for a date range")
async def report_stats(
    request: Request,
    start: Optional[date] = Query(default=None, alias="from"),
    end: Optional[date] = Query(default=None, alias="to"),
    user: CurrentUser = Depends(current_user),
) -> Dict[str, Any]:
    require_staff(user)
    require_organization(user)
    stats = await _stats(get_gateway(request), user.token, start, end)
    return {
        "total": stats.get("total", 0),
        "active": stats.get("active", 0),
        "revoked": stats.get("revoked", 0),
        "expired": stats.get("expired", 0),
        "by_month": stats.get("by_month", []),
        "by_course": stats.get("by_course", []),
    }


@router.get("/reports/by-department", summary="Certificates grouped by student department")
async def by_department(
    request: Request,
    start: Optional[date] = Query(default=None, alias="from"),
    end: Optional[date] = Query(default=None, alias="to"),
    user: CurrentUser = Depends(current_user),
) -> Dict[str, Any]:
    require_staff(user)
    organization_id = require_organization(user)
    filters = {"organization_id": f"eq.{organization_id}"}
    if start:
        filters["issue_date"] = f"gte.{start.isoformat()}"
    if end:
        filters["issue_date"] = f"lte.{end.isoformat()}"

    rows, _ = await get_gateway(request).select(
        "certificates", token=user.token, columns="id,student:students(department)",
        filters=filters, limit=5000,
    )
    counts = Counter(
        (row.get("student") or {}).get("department") or "Not specified" for row in rows
    )
    return {"rows": [{"name": name, "count": count} for name, count in counts.most_common()]}


@router.get("/audit", summary="General audit log")
async def audit_log(
    request: Request,
    limit: int = Query(default=50, ge=1, le=500),
    user: CurrentUser = Depends(current_user),
) -> Dict[str, Any]:
    require_staff(user)
    rows, _ = await get_gateway(request).select(
        "audit_logs", token=user.token, order="created_at.desc", limit=limit
    )
    return {"entries": rows}


@router.get("/reports/activity", summary="Recent certificate activity")
async def recent_activity(
    request: Request,
    limit: int = Query(default=8, ge=1, le=100),
    user: CurrentUser = Depends(current_user),
) -> Dict[str, Any]:
    require_staff(user)
    organization_id = require_organization(user)
    rows, _ = await get_gateway(request).select(
        "certificate_audit_logs",
        token=user.token,
        columns="*,certificate:certificates(certificate_number,title,student:students(full_name))",
        filters={"organization_id": f"eq.{organization_id}"},
        order="created_at.desc",
        limit=limit,
    )
    return {"activity": rows}
