"""Behavioural tests for the API surface."""
from __future__ import annotations

from tests.conftest import CERT_ID, ORG_ID, STAFF_TOKEN, STUDENT_ID, VALID_TOKEN, auth


# ------------------------------------------------------------------ system
def test_health_reports_configuration(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_protected_route_rejects_missing_token(client):
    response = client.get("/api/students")
    assert response.status_code == 401
    assert "sign in" in response.json()["detail"].lower()


def test_protected_route_rejects_bad_token(client):
    response = client.get("/api/students", headers=auth("nonsense"))
    assert response.status_code == 401


# -------------------------------------------------------------------- auth
def test_login_returns_a_session(client):
    response = client.post("/api/auth/login", json={"email": "Admin@Test.local", "password": "secret123"})
    assert response.status_code == 200
    body = response.json()
    assert body["session"]["access_token"] == VALID_TOKEN
    assert body["needs_email_confirm"] is False
    login_call = _fake(client).calls_to("/auth/v1/token")
    assert login_call and login_call[0][3]["email"] == "admin@test.local"


def test_signup_reports_email_confirmation(client):
    response = client.post(
        "/api/auth/signup",
        json={"email": "new@test.local", "password": "password123", "full_name": "New Person"},
    )
    assert response.status_code == 200
    assert response.json()["needs_email_confirm"] is True


def test_signup_rejects_short_password(client):
    response = client.post(
        "/api/auth/signup",
        json={"email": "new@test.local", "password": "short", "full_name": "New Person"},
    )
    assert response.status_code == 422


def test_me_returns_user_and_organization(client):
    response = client.get("/api/auth/me", headers=auth())
    assert response.status_code == 200
    body = response.json()
    assert body["user"]["role"] == "university_admin"
    assert body["user"]["organization_id"] == ORG_ID


# ---------------------------------------------------------------- students
def test_student_list_scopes_to_organization_and_paginates(client):
    response = client.get(
        "/api/students", params={"page": 2, "page_size": 5, "sort": "name"}, headers=auth()
    )
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 1 and body["page"] == 2

    call = _fake(client).last_call("GET", "/rest/v1/students")
    params = call[2]
    assert params["organization_id"] == f"eq.{ORG_ID}"
    assert params["limit"] == "5" and params["offset"] == "5"
    assert params["order"] == "full_name.asc"


def test_student_search_is_sanitised(client):
    client.get("/api/students", params={"search": "a,b(c)*d%"}, headers=auth())
    params = _fake(client).last_call("GET", "/rest/v1/students")[2]
    assert "," not in params["or"].replace(",student_number", "").replace(",email", "").replace(",department", "").replace(",course", "")
    assert "(" in params["or"] and params["or"].startswith("(")


def test_create_student_stamps_organization_and_creator(client):
    response = client.post(
        "/api/students",
        json={"student_number": "STU-777", "full_name": "New Student", "email": "new@test.local"},
        headers=auth(),
    )
    assert response.status_code == 201
    sent = _fake(client).last_call("POST", "/rest/v1/students")[3][0]
    assert sent["organization_id"] == ORG_ID
    assert sent["created_by"]
    assert sent["email"] == "new@test.local"


def test_duplicate_student_number_maps_to_409(client):
    _fake(client).fail_next = (
        409,
        {"message": 'duplicate key value violates unique constraint "students_org_number_uidx"'},
    )
    response = client.post(
        "/api/students",
        json={"student_number": "STU-001", "full_name": "Copy Cat"},
        headers=auth(),
    )
    assert response.status_code == 409
    assert "already exists" in response.json()["detail"].lower()


def test_student_import_reports_each_failed_row(client):
    response = client.post(
        "/api/students/import",
        json={"rows": [
            {"student_number": "IMP-1", "full_name": "Good Row", "email": "good@test.local"},
            {"student_number": "IMP-2", "full_name": "Bad Email", "email": "not-an-email"},
            {"student_number": "IMP-3", "full_name": "Dup Row", "email": "good@test.local"},
        ]},
        headers=auth(),
    )
    assert response.status_code == 200
    body = response.json()
    assert body["imported"] == 1
    assert len(body["failed"]) == 2
    assert [row["row"] for row in body["failed"]] == [3, 4]


def test_viewer_cannot_list_students(client):
    _fake(client).profile_role = "student"
    response = client.get("/api/students", headers=auth())
    assert response.status_code == 403


# ------------------------------------------------------------ certificates
def test_create_certificate_requires_student_in_organization(client):
    _fake(client).students = []
    response = client.post(
        "/api/certificates",
        json={"student_id": STUDENT_ID, "title": "Certificate of Completion", "issue_date": "2026-12-04"},
        headers=auth(),
    )
    assert response.status_code == 404
    assert "student" in response.json()["detail"].lower()


def test_create_certificate_sends_issue_date_and_organization(client):
    response = client.post(
        "/api/certificates",
        json={"student_id": STUDENT_ID, "title": "Certificate of Completion",
              "issue_date": "2026-12-04", "grade": "A+"},
        headers=auth(),
    )
    assert response.status_code == 201
    sent = _fake(client).last_call("POST", "/rest/v1/certificates")[3][0]
    assert sent["issue_date"] == "2026-12-04"
    assert sent["organization"] == "Test Org"
    assert sent["status"] == "active"
    assert sent["student_id"] == STUDENT_ID


def test_expiry_before_issue_date_is_rejected(client):
    response = client.post(
        "/api/certificates",
        json={"student_id": STUDENT_ID, "title": "Certificate of Completion",
              "issue_date": "2026-12-04", "expiry_date": "2026-01-01"},
        headers=auth(),
    )
    assert response.status_code == 422


def test_staff_cannot_revoke(client):
    _fake(client).profile_role = "user"
    response = client.post(
        f"/api/certificates/{CERT_ID}/revoke", json={"reason": "wrong student name"},
        headers=auth(STAFF_TOKEN),
    )
    assert response.status_code == 403


def test_admin_revoke_calls_the_rpc(client):
    response = client.post(
        f"/api/certificates/{CERT_ID}/revoke", json={"reason": "wrong student name"},
        headers=auth(),
    )
    assert response.status_code == 200
    sent = _fake(client).last_call("POST", "/rest/v1/rpc/revoke_certificate")[3]
    assert sent["certificate_id_input"] == CERT_ID
    assert sent["reason_input"] == "wrong student name"


def test_revoke_reason_must_be_meaningful(client):
    response = client.post(
        f"/api/certificates/{CERT_ID}/revoke", json={"reason": "no"}, headers=auth()
    )
    assert response.status_code == 422


def test_download_count_reads_total_header(client):
    response = client.get("/api/certificates/downloads/count", headers=auth())
    assert response.status_code == 200
    assert response.json()["count"] == 3


# ------------------------------------------------------------ verification
def test_public_verification_needs_no_token(client):
    response = client.get("/api/verify/CERT-2026-000001")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "VALID"
    assert body["recipient_name"] == "Aarav Sharma"
    # no private fields leak
    assert "email" not in body and "phone" not in body and "student_id" not in body


def test_unknown_certificate_returns_not_found(client):
    _fake(client).verify_result = []
    response = client.post("/api/verify", json={"code": "CERT-0000-000000"})
    assert response.status_code == 200
    assert response.json()["status"] == "NOT_FOUND"


def test_revoked_certificate_never_reports_valid(client):
    _fake(client).verify_result = [{
        "status": "REVOKED", "certificate_number": "CERT-2026-000001",
        "verification_id": "VRF-ABCDEFGHIJ", "recipient_name": "Aarav Sharma",
        "title": "Certificate of Completion", "organization": "Test Org",
        "issue_date": "2026-12-04", "expiry_date": None,
        "revoked_at": "2026-12-05T00:00:00Z",
        "message": "This certificate has been revoked by the issuing organisation.",
    }]
    response = client.get("/api/verify/VRF-ABCDEFGHIJ")
    assert response.json()["status"] == "REVOKED"


# ------------------------------------------------------------ reports, misc
def test_dashboard_aggregates_real_numbers(client):
    response = client.get("/api/dashboard", headers=auth())
    assert response.status_code == 200
    stats = response.json()["stats"]
    assert stats["totalCertificates"] == 2
    assert stats["totalStudents"] == 1
    assert stats["byMonth"] == [{"month": "2026-12", "count": 2}]


def test_role_change_is_super_admin_only(client):
    response = client.patch(
        "/api/users/another-user/role", json={"role": "admin"}, headers=auth()
    )
    assert response.status_code == 403
    assert "super admin" in response.json()["detail"].lower()


def _fake(client):
    """The fake Supabase recording every outbound call."""
    return client.app.state.fake
