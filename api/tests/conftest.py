"""Test harness: a fake Supabase behind the real FastAPI app.

The fake speaks PostgREST/GoTrue wire format, so the gateway, the
routers, validation and error mapping all run for real. Only the
network is faked.
"""
from __future__ import annotations

import json
from typing import Callable, Dict, List, Optional, Tuple

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.security import RateLimiter
from app.core.supabase import SupabaseGateway
from app.main import app

ORG_ID = "11111111-1111-1111-1111-111111111111"
USER_ID = "22222222-2222-2222-2222-222222222222"
STUDENT_ID = "33333333-3333-3333-3333-333333333333"
CERT_ID = "44444444-4444-4444-4444-444444444444"

VALID_TOKEN = "valid-user-token"
STAFF_TOKEN = "staff-user-token"


class FakeSupabase:
    """Records every outbound call and replies from a small routing table."""

    def __init__(self) -> None:
        self.calls: List[Tuple[str, str, Dict[str, str], Optional[dict]]] = []
        self.profile_role = "university_admin"
        self.students: List[dict] = [
            {"id": STUDENT_ID, "student_number": "STU-001", "full_name": "Aarav Sharma",
             "email": "aarav@test.local", "department": "CS", "course": "B.Tech",
             "organization_id": ORG_ID},
        ]
        self.certificates: List[dict] = [
            {"id": CERT_ID, "certificate_number": "CERT-2026-000001",
             "verification_id": "VRF-ABCDEFGHIJ", "title": "Certificate of Completion",
             "status": "active", "issue_date": "2026-12-04", "expiry_date": None,
             "course_name": "B.Tech", "organization": "Test Org", "organization_id": ORG_ID,
             "student": {"full_name": "Aarav Sharma", "student_number": "STU-001",
                         "email": "aarav@test.local"}},
        ]
        self.verify_result: List[dict] = [{
            "status": "VALID", "certificate_number": "CERT-2026-000001",
            "verification_id": "VRF-ABCDEFGHIJ", "recipient_name": "Aarav Sharma",
            "title": "Certificate of Completion", "course_name": "B.Tech",
            "organization": "Test Org", "issue_date": "2026-12-04",
            "expiry_date": None, "revoked_at": None,
            "message": "This certificate is authentic and currently valid.",
        }]
        self.fail_next: Optional[Tuple[int, dict]] = None

    # ------------------------------------------------------------------ helpers
    def last_call(self, method: str, fragment: str) -> Optional[Tuple[str, str, Dict[str, str], Optional[dict]]]:
        for call in reversed(self.calls):
            if call[0] == method and fragment in call[1]:
                return call
        return None

    def calls_to(self, fragment: str) -> List[Tuple[str, str, Dict[str, str], Optional[dict]]]:
        return [c for c in self.calls if fragment in c[1]]

    # ------------------------------------------------------------------ routing
    def handle(self, request: httpx.Request) -> httpx.Response:
        body = None
        if request.content:
            try:
                body = json.loads(request.content)
            except ValueError:
                body = None
        self.calls.append((request.method, request.url.path, dict(request.url.params), body))

        if self.fail_next:
            status, payload = self.fail_next
            self.fail_next = None
            return httpx.Response(status, json=payload)

        path = request.url.path
        method = request.method
        token = request.headers.get("authorization", "").replace("Bearer ", "")

        # ---- GoTrue
        if path == "/auth/v1/user":
            if token not in {VALID_TOKEN, STAFF_TOKEN}:
                return httpx.Response(401, json={"message": "invalid jwt"})
            role = "user" if token == STAFF_TOKEN else self.profile_role
            return httpx.Response(200, json={"id": USER_ID, "email": "admin@test.local",
                                             "user_metadata": {"full_name": "Test Admin"}})
        if path == "/auth/v1/token":
            return httpx.Response(200, json={
                "access_token": VALID_TOKEN, "refresh_token": "refresh-token",
                "expires_in": 3600, "expires_at": 1900000000, "token_type": "bearer",
                "user": {"id": USER_ID, "email": "admin@test.local"},
            })
        if path == "/auth/v1/signup":
            return httpx.Response(200, json={"id": USER_ID, "email": "new@test.local"})
        if path == "/auth/v1/recover":
            return httpx.Response(200, json={})
        if path == "/auth/v1/logout":
            return httpx.Response(204)

        # ---- PostgREST
        if path == "/rest/v1/profiles":
            role = "user" if token == STAFF_TOKEN else self.profile_role
            row = {"id": USER_ID, "email": "admin@test.local", "full_name": "Test Admin",
                   "role": role, "organization_id": ORG_ID, "created_at": "2026-12-01T00:00:00Z"}
            if method == "PATCH":
                return httpx.Response(200, json=[{**row, **(body or {})}])
            return httpx.Response(200, json=[row], headers={"content-range": "0-0/1"})

        if path == "/rest/v1/students":
            if method == "GET":
                return httpx.Response(200, json=self.students,
                                      headers={"content-range": f"0-{max(len(self.students)-1,0)}/{len(self.students)}"})
            if method == "POST":
                created = {"id": STUDENT_ID, **(body[0] if isinstance(body, list) else body)}
                self.students.append(created)
                return httpx.Response(201, json=[created])
            if method == "PATCH":
                return httpx.Response(200, json=[{**self.students[0], **(body or {})}])
            if method == "DELETE":
                return httpx.Response(204)
        if path.startswith("/rest/v1/students/"):
            return httpx.Response(200, json=[self.students[0]])

        if path == "/rest/v1/certificates":
            if method == "GET":
                return httpx.Response(200, json=self.certificates,
                                      headers={"content-range": f"0-0/{len(self.certificates)}"})
            if method == "POST":
                created = {"id": CERT_ID, "certificate_number": "CERT-2026-000009", **(body[0] if isinstance(body, list) else body)}
                return httpx.Response(201, json=[created])
        if path.startswith("/rest/v1/certificates/"):
            return httpx.Response(200, json=[self.certificates[0]])

        if path == "/rest/v1/organizations":
            return httpx.Response(200, json=[{"id": ORG_ID, "name": "Test Org"}])
        if path == "/rest/v1/organization_settings":
            if method == "PUT" or method == "PATCH":
                return httpx.Response(200, json=[{"organization_id": ORG_ID, **(body or {})}])
            return httpx.Response(200, json=[{"organization_id": ORG_ID, "notify_on_generation": True}])
        if path == "/rest/v1/templates":
            if method == "POST":
                return httpx.Response(201, json=[{"id": "tpl-1", **(body[0] if isinstance(body, list) else body)}])
            return httpx.Response(200, json=[{"id": "tpl-1", "name": "Classic", "organization_id": ORG_ID}])
        if path.startswith("/rest/v1/templates/"):
            return httpx.Response(200, json=[{"id": "tpl-1", "name": "Classic", "organization_id": ORG_ID}])

        if path == "/rest/v1/notifications":
            if method == "POST":
                return httpx.Response(201, json=[{"id": "n-1", **(body[0] if isinstance(body, list) else body)}])
            return httpx.Response(200, json=[])
        if path.startswith("/rest/v1/notifications/"):
            return httpx.Response(200, json=[])

        if path == "/rest/v1/certificate_audit_logs":
            return httpx.Response(200, json=[{"id": "a-1", "action": "issued", "created_at": "2026-12-04T10:00:00Z"}])
        if path == "/rest/v1/audit_logs":
            if method == "POST":
                return httpx.Response(201, json=[])
            return httpx.Response(200, json=[{"id": "l-1", "action": "signed in"}])
        if path == "/rest/v1/certificate_downloads":
            if method == "POST":
                return httpx.Response(201, json=[])
            return httpx.Response(200, json=[], headers={"content-range": "0-0/3"})
        if path == "/rest/v1/certificate_revocations":
            return httpx.Response(200, json=[{"id": "r-1", "reason": "wrong name"}])

        if path == "/rest/v1/rpc/verify_certificate":
            return httpx.Response(200, json=self.verify_result)
        if path == "/rest/v1/rpc/certificate_stats":
            return httpx.Response(200, json={
                "total": 2, "active": 1, "revoked": 1, "expired": 0,
                "by_month": [{"month": "2026-12", "count": 2}],
                "by_course": [{"name": "B.Tech", "count": 2}],
            })
        if path == "/rest/v1/rpc/create_organization_for_me":
            return httpx.Response(200, json={"id": ORG_ID, "name": "New Org"})
        if path == "/rest/v1/rpc/revoke_certificate":
            return httpx.Response(200, json={"status": "revoked"})
        if path == "/rest/v1/rpc/reinstate_certificate":
            return httpx.Response(200, json={"status": "active"})

        return httpx.Response(404, json={"message": f"fake supabase has no route for {method} {path}"})


@pytest.fixture()
def fake() -> FakeSupabase:
    return FakeSupabase()


@pytest.fixture()
def client(fake: FakeSupabase) -> TestClient:
    transport = httpx.MockTransport(fake.handle)
    gateway = SupabaseGateway(
        "https://test.supabase.co",
        "test-anon-key",
        client=httpx.AsyncClient(base_url="https://test.supabase.co", transport=transport),
    )
    with TestClient(app) as test_client:
        app.state.gateway = gateway
        app.state.fake = fake
        app.state.limiter = RateLimiter()
        yield test_client


def auth(token: str = VALID_TOKEN) -> Dict[str, str]:
    return {"Authorization": f"Bearer {token}"}
