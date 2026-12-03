"""Request/response models. Validation happens before anything touches the DB."""
from __future__ import annotations

import re
from datetime import date
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PHONE_RE = re.compile(r"^[+]?[\d\s()-]{7,18}$")

Role = Literal["super_admin", "admin", "university_admin", "user", "student"]
ItemStatus = Literal["active", "revoked", "expired"]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


# ----------------------------------------------------------------- auth
class SignupRequest(Strict):
    email: str
    password: str = Field(min_length=8, max_length=72)
    full_name: str = Field(min_length=2, max_length=120)

    @field_validator("email")
    @classmethod
    def valid_email(cls, value: str) -> str:
        value = value.lower()
        if not EMAIL_RE.match(value):
            raise ValueError("Enter a valid email address")
        return value


class LoginRequest(Strict):
    email: str
    password: str = Field(min_length=1, max_length=72)

    @field_validator("email")
    @classmethod
    def normalise(cls, value: str) -> str:
        return value.lower()


class RefreshRequest(Strict):
    refresh_token: str


class ForgotPasswordRequest(Strict):
    email: str


class ResetPasswordRequest(Strict):
    password: str = Field(min_length=8, max_length=72)


class ProfileUpdate(Strict):
    full_name: str = Field(min_length=2, max_length=120)


class RoleUpdate(Strict):
    role: Role


# ------------------------------------------------------------ organization
class OrganizationCreate(Strict):
    name: str = Field(min_length=2, max_length=160)
    address: Optional[str] = Field(default=None, max_length=300)
    website: Optional[str] = Field(default=None, max_length=200)
    logo_url: Optional[str] = Field(default=None, max_length=500)


class OrganizationUpdate(Strict):
    name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    address: Optional[str] = Field(default=None, max_length=300)
    website: Optional[str] = Field(default=None, max_length=200)
    logo_url: Optional[str] = Field(default=None, max_length=500)


class OrgSettingsUpdate(Strict):
    certificate_prefix: Optional[str] = Field(default=None, max_length=12)
    verification_base_url: Optional[str] = Field(default=None, max_length=300)
    default_template_id: Optional[str] = None
    notify_on_generation: Optional[bool] = None
    notify_on_revocation: Optional[bool] = None
    notify_on_bulk: Optional[bool] = None
    email_signature: Optional[str] = Field(default=None, max_length=400)


# ---------------------------------------------------------------- students
class StudentIn(Strict):
    student_number: str = Field(min_length=1, max_length=60)
    full_name: str = Field(min_length=2, max_length=160)
    email: Optional[str] = Field(default=None, max_length=200)
    phone: Optional[str] = Field(default=None, max_length=40)
    department: Optional[str] = Field(default=None, max_length=120)
    course: Optional[str] = Field(default=None, max_length=160)
    institution: Optional[str] = Field(default=None, max_length=160)
    academic_year: Optional[str] = Field(default=None, max_length=40)
    enrollment_date: Optional[date] = None

    @field_validator("email")
    @classmethod
    def valid_email(cls, value: Optional[str]) -> Optional[str]:
        if value in (None, ""):
            return None
        value = value.lower()
        if not EMAIL_RE.match(value):
            raise ValueError("Enter a valid email address")
        return value

    @field_validator("phone")
    @classmethod
    def valid_phone(cls, value: Optional[str]) -> Optional[str]:
        if value in (None, ""):
            return None
        if not PHONE_RE.match(value):
            raise ValueError("Enter a valid phone number")
        return value


class StudentPatch(Strict):
    student_number: Optional[str] = Field(default=None, min_length=1, max_length=60)
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    email: Optional[str] = Field(default=None, max_length=200)
    phone: Optional[str] = Field(default=None, max_length=40)
    department: Optional[str] = Field(default=None, max_length=120)
    course: Optional[str] = Field(default=None, max_length=160)
    institution: Optional[str] = Field(default=None, max_length=160)
    academic_year: Optional[str] = Field(default=None, max_length=40)
    enrollment_date: Optional[date] = None
    is_active: Optional[bool] = None


class ImportRequest(Strict):
    rows: List[Dict[str, Any]] = Field(min_length=1, max_length=5000)


# --------------------------------------------------------------- templates
class TemplateIn(Strict):
    name: str = Field(min_length=2, max_length=120)
    category: str = Field(default="Course Completion", max_length=60)
    description: Optional[str] = Field(default=None, max_length=400)
    design_config: Dict[str, Any] = Field(default_factory=dict)
    background_url: Optional[str] = Field(default=None, max_length=500)
    logo_path: Optional[str] = Field(default=None, max_length=500)
    signature_path: Optional[str] = Field(default=None, max_length=500)
    is_active: bool = True


class TemplatePatch(Strict):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    category: Optional[str] = Field(default=None, max_length=60)
    description: Optional[str] = Field(default=None, max_length=400)
    design_config: Optional[Dict[str, Any]] = None
    background_url: Optional[str] = Field(default=None, max_length=500)
    logo_path: Optional[str] = Field(default=None, max_length=500)
    signature_path: Optional[str] = Field(default=None, max_length=500)
    is_active: Optional[bool] = None


# ------------------------------------------------------------ certificates
class CertificateIn(Strict):
    student_id: str
    template_id: Optional[str] = None
    title: str = Field(min_length=3, max_length=160)
    course_name: Optional[str] = Field(default=None, max_length=160)
    grade: Optional[str] = Field(default=None, max_length=40)
    issue_date: date
    expiry_date: Optional[date] = None
    description: Optional[str] = Field(default=None, max_length=600)

    @field_validator("expiry_date")
    @classmethod
    def after_issue(cls, value: Optional[date], info):
        issue = info.data.get("issue_date")
        if value and issue and value < issue:
            raise ValueError("The expiry date cannot be before the issue date")
        return value


class RevokeRequest(Strict):
    reason: str = Field(min_length=6, max_length=500)


class ReinstateRequest(Strict):
    note: Optional[str] = Field(default=None, max_length=500)


# ----------------------------------------------------------- notifications
class NotificationIn(Strict):
    title: str = Field(min_length=2, max_length=160)
    body: Optional[str] = Field(default=None, max_length=500)
    link: Optional[str] = Field(default=None, max_length=300)
    kind: Literal["info", "success", "warning", "error"] = "info"


class VerifyRequest(Strict):
    code: str = Field(min_length=3, max_length=80)
