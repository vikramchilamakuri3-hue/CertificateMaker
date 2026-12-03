"""Certificate issuance, listing, revocation and audit trail."""
from __future__ import annotations

import re
from datetime import date
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, Query, Request, UploadFile

from ..core.errors import ApiError
from ..core.security import (
    CurrentUser, current_user, get_gateway, require_admin, require_organization, require_staff,
)
from ..schemas import CertificateIn, ReinstateRequest, RevokeRequest

router = APIRouter(prefix="/api/certificates", tags=["certificates"])

CERT_SELECT = (
    "*,"
    "student:students(id,student_number,full_name,email,phone,department,course,institution,academic_year,enrollment_date),"
    "participant:participants(id,full_name,email,phone,course_name),"
    "template:templates(id,name,category,design_config,background_url)"
)
SORTS = {"newest": "created_at.desc", "oldest": "created_at.asc", "title": "title.asc"}


def _sanitise(term: str) -> str:
    return re.sub(r"[(),*%\"'\\]", " ", term).strip()


def _recipient_email(cert: Dict[str, Any]) -> str:
    student = cert.get("student") or {}
    participant = cert.get("participant") or {}
    return (student.get("email") or participant.get("email") or "").lower()


# --------------------------------------------------------------- read routes
@router.get("/revocations", summary="Revocation history for the organization")
async def list_revocations(
    request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, Any]:
    require_staff(user)
    organization_id = require_organization(user)
    rows, _ = await get_gateway(request).select(
        "certificate_revocations",
        token=user.token,
        columns=(
            "*,certificate:certificates(id,certificate_number,title,status,"
            "student:students(full_name,student_number))"
        ),
        filters={"organization_id": f"eq.{organization_id}"},
        order="revoked_at.desc",
    )
    return {"revocations": rows}


@router.get("/mine", summary="Certificates issued to you")
async def my_certificates(
    request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, Any]:
    gateway = get_gateway(request)
    rows, _ = await gateway.select(
        "certificates", token=user.token, columns=CERT_SELECT, order="created_at.desc", limit=500
    )
    email = (user.email or "").lower()
    mine = [row for row in rows if not email or _recipient_email(row) == email]
    return {"certificates": mine}


@router.get("/downloads/count", summary="Download count")
async def download_count(
    request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, int]:
    require_staff(user)
    organization_id = require_organization(user)
    _, total = await get_gateway(request).select(
        "certificate_downloads",
        token=user.token,
        columns="id",
        filters={"organization_id": f"eq.{organization_id}"},
        limit=1,
        count=True,
    )
    return {"count": total or 0}


@router.get("", summary="List certificates with filters and pagination")
async def list_certificates(
    request: Request,
    search: str = "",
    status: str = "all",
    template_id: str = "",
    issued_from: Optional[date] = None,
    issued_to: Optional[date] = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=200),
    sort: str = "newest",
    user: CurrentUser = Depends(current_user),
) -> Dict[str, Any]:
    require_staff(user)
    organization_id = require_organization(user)
    gateway = get_gateway(request)

    filters: Dict[str, str] = {"organization_id": f"eq.{organization_id}"}
    if status in {"active", "revoked", "expired"}:
        filters["status"] = f"eq.{status}"
    if template_id:
        filters["template_id"] = f"eq.{template_id}"
    if issued_from:
        filters["issue_date"] = f"gte.{issued_from.isoformat()}"
    if issued_to:
        filters["issue_date"] = f"lte.{issued_to.isoformat()}"

    term = _sanitise(search)
    if term:
        student_rows, _ = await gateway.select(
            "students",
            token=user.token,
            columns="id",
            filters={"organization_id": f"eq.{organization_id}", "full_name": f"ilike.*{term}*"},
            limit=60,
        )
        parts = [
            f"certificate_number.ilike.*{term}*",
            f"verification_id.ilike.*{term}*",
            f"title.ilike.*{term}*",
            f"course_name.ilike.*{term}*",
        ]
        ids = [row["id"] for row in student_rows if row.get("id")]
        if ids:
            parts.append(f"student_id.in.({','.join(ids)})")
        filters["or"] = f"({','.join(parts)})"

    rows, total = await gateway.select(
        "certificates",
        token=user.token,
        columns=CERT_SELECT,
        filters=filters,
        order=SORTS.get(sort, SORTS["newest"]),
        limit=page_size,
        offset=(page - 1) * page_size,
        count=True,
    )
    return {"rows": rows, "total": total if total is not None else len(rows), "page": page, "page_size": page_size}


@router.get("/{certificate_id}", summary="One certificate")
async def get_certificate(
    certificate_id: str, request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, Any]:
    rows, _ = await get_gateway(request).select(
        "certificates", token=user.token, columns=CERT_SELECT,
        filters={"id": f"eq.{certificate_id}"}, single=True,
    )
    if not rows:
        raise ApiError(404, "That certificate does not exist, or you cannot see it.")
    return {"certificate": rows[0]}


@router.get("/{certificate_id}/audit", summary="Audit trail for one certificate")
async def certificate_audit(
    certificate_id: str, request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, Any]:
    rows, _ = await get_gateway(request).select(
        "certificate_audit_logs", token=user.token,
        filters={"certificate_id": f"eq.{certificate_id}"}, order="created_at.desc", limit=100,
    )
    return {"entries": rows}


# -------------------------------------------------------------- write routes
@router.post("", status_code=201, summary="Issue a certificate")
async def create_certificate(
    payload: CertificateIn, request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, Any]:
    require_staff(user)
    organization_id = require_organization(user)
    gateway = get_gateway(request)

    students, _ = await gateway.select(
        "students",
        token=user.token,
        columns="id,full_name,course",
        filters={"id": f"eq.{payload.student_id}", "organization_id": f"eq.{organization_id}"},
        single=True,
    )
    if not students:
        raise ApiError(404, "Choose a student from your organization.")
    student = students[0]

    organizations, _ = await gateway.select(
        "organizations", token=user.token, columns="id,name",
        filters={"id": f"eq.{organization_id}"}, single=True,
    )
    organization_name = (organizations[0].get("name") if organizations else None) or "Organization"

    values = {
        "student_id": payload.student_id,
        "template_id": payload.template_id,
        "organization_id": organization_id,
        "organization": organization_name,
        "title": payload.title,
        "course_name": payload.course_name or student.get("course"),
        "grade": payload.grade,
        "issue_date": payload.issue_date.isoformat(),
        "expiry_date": payload.expiry_date.isoformat() if payload.expiry_date else None,
        "description": payload.description,
        "status": "active",
        "created_by": user.id,
    }
    rows = await gateway.insert("certificates", [values], token=user.token)
    created = rows[0]

    # Notification is a convenience: never fail issuance because of it.
    try:
        settings_rows, _ = await gateway.select(
            "organization_settings", token=user.token,
            filters={"organization_id": f"eq.{organization_id}"}, single=True,
        )
        notify = (settings_rows[0].get("notify_on_generation") if settings_rows else True) is not False
        if notify:
            await gateway.insert(
                "notifications",
                [{
                    "user_id": user.id,
                    "organization_id": organization_id,
                    "title": "Certificate generated",
                    "body": f"{created.get('certificate_number')} issued to {student.get('full_name')}.",
                    "link": f"/app/certificates?cert={created.get('id')}",
                    "kind": "success",
                }],
                token=user.token,
                returning=False,
            )
    except Exception:  # noqa: BLE001
        pass

    detailed, _ = await gateway.select(
        "certificates", token=user.token, columns=CERT_SELECT,
        filters={"id": f"eq.{created['id']}"}, single=True,
    )
    return {"certificate": detailed[0] if detailed else created}


@router.post("/{certificate_id}/revoke", summary="Revoke a certificate")
async def revoke_certificate(
    certificate_id: str,
    payload: RevokeRequest,
    request: Request,
    user: CurrentUser = Depends(current_user),
) -> Dict[str, Any]:
    require_admin(user)
    require_organization(user)
    result = await get_gateway(request).rpc(
        "revoke_certificate",
        {"certificate_id_input": certificate_id, "reason_input": payload.reason},
        token=user.token,
    )
    return {"result": result}


@router.post("/{certificate_id}/reinstate", summary="Reinstate a revoked certificate")
async def reinstate_certificate(
    certificate_id: str,
    payload: ReinstateRequest,
    request: Request,
    user: CurrentUser = Depends(current_user),
) -> Dict[str, Any]:
    require_admin(user)
    require_organization(user)
    result = await get_gateway(request).rpc(
        "reinstate_certificate",
        {"certificate_id_input": certificate_id, "note_input": payload.note},
        token=user.token,
    )
    return {"result": result}


@router.post("/{certificate_id}/downloads", summary="Record a PDF download")
async def record_download(
    certificate_id: str, request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, str]:
    await get_gateway(request).insert(
        "certificate_downloads",
        [{
            "certificate_id": certificate_id,
            "downloaded_by": user.id,
            "organization_id": user.organization_id,
        }],
        token=user.token,
        returning=False,
    )
    return {"status": "recorded"}


@router.post("/{certificate_id}/pdf", summary="Store the generated PDF and remember its path")
async def upload_pdf(
    certificate_id: str,
    request: Request,
    file: UploadFile = File(...),
    user: CurrentUser = Depends(current_user),
) -> Dict[str, Any]:
    require_staff(user)
    content = await file.read()
    if len(content) > 10 * 1024 * 1024:
        raise ApiError(413, "That PDF is larger than 10 MB.")
    if file.content_type not in {"application/pdf", "application/octet-stream"}:
        raise ApiError(422, "Only PDF files can be stored here.")

    gateway = get_gateway(request)
    rows, _ = await gateway.select(
        "certificates", token=user.token, columns="id,certificate_number,organization_id",
        filters={"id": f"eq.{certificate_id}"}, single=True,
    )
    if not rows:
        raise ApiError(404, "That certificate does not exist.")
    certificate = rows[0]
    path = f"{certificate.get('organization_id') or 'shared'}/{certificate.get('certificate_number')}.pdf"

    await gateway.upload(
        "generated-certificates", path, content, "application/pdf", token=user.token
    )
    await gateway.update(
        "certificates", {"pdf_storage_path": path}, token=user.token,
        filters={"id": f"eq.{certificate_id}"},
    )
    # generated-certificates is a private bucket, so hand back a short-lived
    # signed URL rather than a public one that would 404.
    signed = await gateway.signed_url("generated-certificates", path, token=user.token, expires_in=600)
    return {"path": path, "url": signed, "private": True}
