"""Student records: list, search, create, update, delete, CSV import."""
from __future__ import annotations

import re
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Query, Request
from pydantic import ValidationError

from ..core.errors import ApiError
from ..core.security import (
    CurrentUser, current_user, get_gateway, require_organization, require_staff,
)
from ..schemas import ImportRequest, StudentIn, StudentPatch

router = APIRouter(prefix="/api/students", tags=["students"])

STUDENT_FIELDS = (
    "student_number", "full_name", "email", "phone", "department",
    "course", "institution", "academic_year", "enrollment_date",
)
SORTS = {
    "newest": "created_at.desc",
    "oldest": "created_at.asc",
    "name": "full_name.asc",
}


def _sanitise(term: str) -> str:
    """Strip characters that would break PostgREST filter syntax."""
    return re.sub(r"[(),*%\"'\\]", " ", term).strip()


def _first_error(exc: ValidationError) -> str:
    issue = exc.errors()[0]
    field = ".".join(str(part) for part in issue.get("loc", []))
    message = issue.get("msg", "invalid value")
    return f"{field}: {message}" if field else message


@router.get("", summary="List students with search, filters and pagination")
async def list_students(
    request: Request,
    search: str = "",
    department: str = "",
    course: str = "",
    academic_year: str = "",
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=200),
    sort: str = "newest",
    all_rows: bool = Query(default=False, alias="all"),
    user: CurrentUser = Depends(current_user),
) -> Dict[str, Any]:
    require_staff(user)
    organization_id = require_organization(user)
    gateway = get_gateway(request)

    filters: Dict[str, str] = {"organization_id": f"eq.{organization_id}"}
    if department:
        filters["department"] = f"eq.{department}"
    if course:
        filters["course"] = f"eq.{course}"
    if academic_year:
        filters["academic_year"] = f"eq.{academic_year}"
    term = _sanitise(search)
    if term:
        filters["or"] = (
            f"(full_name.ilike.*{term}*,student_number.ilike.*{term}*,"
            f"email.ilike.*{term}*,department.ilike.*{term}*,course.ilike.*{term}*)"
        )

    order = SORTS.get(sort, SORTS["newest"])
    if all_rows:
        rows, _ = await gateway.select(
            "students", token=user.token, filters=filters, order=order, limit=5000
        )
        return {"rows": rows, "total": len(rows), "page": 1, "page_size": len(rows)}

    rows, total = await gateway.select(
        "students",
        token=user.token,
        filters=filters,
        order=order,
        limit=page_size,
        offset=(page - 1) * page_size,
        count=True,
    )
    return {"rows": rows, "total": total if total is not None else len(rows), "page": page, "page_size": page_size}


@router.get("/count", summary="How many students the organization has")
async def count_students(
    request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, int]:
    require_staff(user)
    organization_id = require_organization(user)
    _, total = await get_gateway(request).select(
        "students",
        token=user.token,
        columns="id",
        filters={"organization_id": f"eq.{organization_id}"},
        limit=1,
        count=True,
    )
    return {"count": total or 0}


@router.get("/facets", summary="Distinct departments, courses and academic years")
async def facets(request: Request, user: CurrentUser = Depends(current_user)) -> Dict[str, List[str]]:
    require_staff(user)
    organization_id = require_organization(user)
    rows, _ = await get_gateway(request).select(
        "students",
        token=user.token,
        columns="department,course,academic_year",
        filters={"organization_id": f"eq.{organization_id}"},
        limit=5000,
    )
    return {
        "departments": sorted({r["department"] for r in rows if r.get("department")}),
        "courses": sorted({r["course"] for r in rows if r.get("course")}),
        "years": sorted({r["academic_year"] for r in rows if r.get("academic_year")}),
    }


@router.get("/{student_id}", summary="One student")
async def get_student(
    student_id: str, request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, Any]:
    require_staff(user)
    organization_id = require_organization(user)
    rows, _ = await get_gateway(request).select(
        "students",
        token=user.token,
        filters={"id": f"eq.{student_id}", "organization_id": f"eq.{organization_id}"},
        single=True,
    )
    if not rows:
        raise ApiError(404, "That student does not exist in your organization.")
    return {"student": rows[0]}


@router.post("", status_code=201, summary="Add a student")
async def create_student(
    payload: StudentIn, request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, Any]:
    require_staff(user)
    organization_id = require_organization(user)
    values = payload.model_dump(mode="json")
    values["organization_id"] = organization_id
    values["created_by"] = user.id
    rows = await get_gateway(request).insert("students", [values], token=user.token)
    return {"student": rows[0]}


@router.patch("/{student_id}", summary="Update a student")
async def update_student(
    student_id: str,
    payload: StudentPatch,
    request: Request,
    user: CurrentUser = Depends(current_user),
) -> Dict[str, Any]:
    require_staff(user)
    organization_id = require_organization(user)
    values = payload.model_dump(mode="json", exclude_none=True)
    if not values:
        raise ApiError(422, "Nothing to update.")
    rows = await get_gateway(request).update(
        "students", values, token=user.token,
        filters={"id": f"eq.{student_id}", "organization_id": f"eq.{organization_id}"},
    )
    if not rows:
        raise ApiError(404, "That student does not exist in your organization.")
    return {"student": rows[0]}


@router.delete("/{student_id}", summary="Delete a student and their certificates")
async def delete_student(
    student_id: str, request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, str]:
    require_staff(user)
    organization_id = require_organization(user)
    await get_gateway(request).delete(
        "students", token=user.token,
        filters={"id": f"eq.{student_id}", "organization_id": f"eq.{organization_id}"},
    )
    return {"status": "deleted"}


@router.post("/import", summary="Import students from parsed CSV rows")
async def import_students(
    payload: ImportRequest, request: Request, user: CurrentUser = Depends(current_user)
) -> Dict[str, Any]:
    require_staff(user)
    organization_id = require_organization(user)
    gateway = get_gateway(request)

    created: List[Dict[str, Any]] = []
    failed: List[Dict[str, Any]] = []
    seen_numbers: set = set()
    seen_emails: set = set()

    for index, raw in enumerate(payload.rows):
        row_number = index + 2  # CSV row, header is row 1
        values: Dict[str, Any] = {}
        for field in STUDENT_FIELDS:
            value = raw.get(field)
            if value is None or (isinstance(value, str) and not value.strip()):
                continue
            values[field] = value.strip() if isinstance(value, str) else value

        try:
            student = StudentIn(**values)
        except ValidationError as exc:
            failed.append({"row": row_number, "reason": _first_error(exc), "data": raw})
            continue

        number_key = student.student_number.upper()
        email_key = (student.email or "").lower()
        if number_key in seen_numbers:
            failed.append({"row": row_number, "reason": "Duplicate student_number in this file", "data": raw})
            continue
        if email_key and email_key in seen_emails:
            failed.append({"row": row_number, "reason": "Duplicate email in this file", "data": raw})
            continue
        seen_numbers.add(number_key)
        if email_key:
            seen_emails.add(email_key)

        record = student.model_dump(mode="json")
        record["organization_id"] = organization_id
        record["created_by"] = user.id
        try:
            rows = await gateway.insert("students", [record], token=user.token)
            created.append(rows[0])
        except ApiError as exc:
            failed.append({"row": row_number, "reason": exc.message, "data": raw})

    return {"created": created, "failed": failed, "imported": len(created), "skipped": len(failed)}
