"""Error types and the mapping from Postgres/GoTrue messages to HTTP."""
from typing import Any, Dict, Optional

from fastapi import HTTPException, status


class ApiError(HTTPException):
    def __init__(self, status_code: int, message: str, detail: Optional[Any] = None):
        super().__init__(status_code=status_code, detail=message)
        self.message = message
        self.extra = detail


# Postgres / PostgREST / GoTrue message fragments -> (status, human message)
_FRIENDLY: Dict[str, tuple] = {
    "duplicate key value violates unique constraint \"students_org_number_uidx\"": (
        status.HTTP_409_CONFLICT, "That student ID already exists in your organization."),
    "duplicate key value violates unique constraint \"students_org_email_uidx\"": (
        status.HTTP_409_CONFLICT, "A student with that email already exists in your organization."),
    "duplicate key": (status.HTTP_409_CONFLICT, "That record already exists."),
    "violates row-level security policy": (
        status.HTTP_403_FORBIDDEN, "Your role is not allowed to do that."),
    "permission denied": (status.HTTP_403_FORBIDDEN, "Your role is not allowed to do that."),
    "violates check constraint": (status.HTTP_422_UNPROCESSABLE_ENTITY, "Some values are not valid."),
    "violates foreign key constraint": (
        status.HTTP_409_CONFLICT, "That record is still referenced by other data."),
    "invalid login credentials": (status.HTTP_401_UNAUTHORIZED, "Wrong email or password."),
    "email not confirmed": (
        status.HTTP_403_FORBIDDEN, "Please confirm your email address first - check your inbox."),
    "user already registered": (
        status.HTTP_409_CONFLICT, "An account with this email already exists."),
    "jwt expired": (status.HTTP_401_UNAUTHORIZED, "Your session expired. Please sign in again."),
    "invalid jwt": (status.HTTP_401_UNAUTHORIZED, "Your session is not valid. Please sign in again."),
    "only an organisation administrator": (
        status.HTTP_403_FORBIDDEN, "Only an organization administrator can do that."),
    "only a super admin": (
        status.HTTP_403_FORBIDDEN, "Only a super admin can change a profile role."),
    "already revoked": (status.HTTP_409_CONFLICT, "This certificate is already revoked."),
    "certificate not found": (status.HTTP_404_NOT_FOUND, "That certificate does not exist."),
    "password should be at least": (
        status.HTTP_422_UNPROCESSABLE_ENTITY, "Password is too short."),
    "unable to validate email address": (
        status.HTTP_422_UNPROCESSABLE_ENTITY, "Enter a valid email address."),
    "rate limit": (status.HTTP_429_TOO_MANY_REQUESTS, "Too many attempts. Try again shortly."),
}


def to_api_error(raw_message: str, upstream_status: int = 400) -> ApiError:
    """Translate an upstream error into a stable, human readable ApiError."""
    message = (raw_message or "").strip()
    lowered = message.lower()
    for fragment, (code, friendly) in _FRIENDLY.items():
        if fragment in lowered:
            return ApiError(code, friendly)
    if upstream_status in (401, 403):
        return ApiError(upstream_status, message or "Not authorized.")
    if upstream_status == 404:
        return ApiError(404, message or "Not found.")
    if upstream_status == 429:
        return ApiError(429, "Too many attempts. Try again shortly.")
    return ApiError(400, message or "The request could not be completed.")
