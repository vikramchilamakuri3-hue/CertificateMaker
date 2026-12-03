"""Image uploads (logos, signatures, backgrounds) to Supabase Storage."""
from __future__ import annotations

import re
import uuid
from typing import Any, Dict

from fastapi import APIRouter, Depends, File, Form, Request, UploadFile

from ..core.errors import ApiError
from ..core.security import CurrentUser, current_user, get_gateway, require_staff

router = APIRouter(prefix="/api/uploads", tags=["uploads"])

ALLOWED_BUCKETS = {"organization-logos", "certificate-templates"}
ALLOWED_TYPES = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
    "image/svg+xml": "svg",
}
MAX_BYTES = 2 * 1024 * 1024


@router.post("", status_code=201, summary="Upload an image")
async def upload_image(
    request: Request,
    file: UploadFile = File(...),
    bucket: str = Form(default="organization-logos"),
    user: CurrentUser = Depends(current_user),
) -> Dict[str, Any]:
    require_staff(user)
    if bucket not in ALLOWED_BUCKETS:
        raise ApiError(422, f"Unknown bucket. Use one of: {', '.join(sorted(ALLOWED_BUCKETS))}.")
    if file.content_type not in ALLOWED_TYPES:
        raise ApiError(422, "Upload a PNG, JPG, WEBP or SVG image.")

    content = await file.read()
    if len(content) > MAX_BYTES:
        raise ApiError(413, "That image is larger than 2 MB.")
    if not content:
        raise ApiError(422, "The file is empty.")

    extension = ALLOWED_TYPES[file.content_type]
    safe_stem = re.sub(r"[^a-zA-Z0-9_-]+", "-", (file.filename or "upload").rsplit(".", 1)[0])[:40]
    path = f"{user.organization_id or user.id}/{safe_stem}-{uuid.uuid4().hex[:8]}.{extension}"

    url = await get_gateway(request).upload(
        bucket, path, content, file.content_type, token=user.token
    )
    return {"url": url, "path": path, "bucket": bucket}
