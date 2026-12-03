# CertificateMaker

Certificate management for universities, colleges, schools and training institutes: students,
templates, certificate issuance, PDF downloads, bulk generation, revocation with an audit trail, and
public QR verification.

**Stack:** React 18 + Vite + Tailwind (web) · Python 3.12 + FastAPI (api) · Supabase Postgres, Auth
and Storage (database).

```
Browser ──HTTPS──> FastAPI ──HTTPS + user JWT──> Supabase PostgREST ──> Postgres (RLS)
   │                  │                                                    ▲
   │                  └── /api/verify (public, anon key) ──────────────────┘
   └── Supabase JS: auth session only (tokens, refresh, recovery links)
```

The important design rule: **the API never holds a service-role key.** Every data request carries the
signed-in user's JWT, so Postgres row level security decides what the request may read or write. If
the API has a bug, the database still refuses cross-organization access.

---

## 1. What is in the box

| Area | Status |
| --- | --- |
| Email + password signup, login, logout, email confirmation, password reset | Working (Supabase Auth via FastAPI) |
| Organization onboarding: first user becomes Organization Admin | Working (`create_organization_for_me` RPC) |
| Roles: Super Admin, Organization Admin, Staff, Viewer | Working, enforced by RLS + API + UI |
| Students: CRUD, search, filters, pagination, CSV import/export | Working |
| Templates: 6 professional designs, live editor (colours, fonts, positions, watermark, seal, signature, logo) | Working |
| Certificate issuance: 4-step wizard, live preview, unique IDs | Working |
| PDF download + QR code | Working (jsPDF + html2canvas, client-side) |
| Bulk generation from CSV with per-row report and ZIP | Working |
| My Certificates (search, filter, sort, pagination) | Working |
| Public verification, no login, `VALID` / `REVOKED` / `EXPIRED` / `INVALID` / `NOT FOUND` | Working |
| Revocation with reason, administrator and date; reinstate | Working |
| Audit trail written by database triggers | Working |
| Reports: by month, course, department, active vs revoked; CSV + PDF export | Working |
| Organization settings, notifications, profile, dark mode | Working |
| Database test suite (28 assertions) | Passing |
| API test suite (25 tests) | Passing |

Not included, and honest about it: email delivery of certificates to students, multi-organization
membership per user (one organization per user), SSO, and a browser extension.

---

## 2. Repository layout

```
certificate-maker/
├─ api/                     FastAPI service
│  ├─ app/
│  │  ├─ main.py            app factory, CORS, rate limits, error handling
│  │  ├─ config.py          settings from .env
│  │  ├─ schemas.py         pydantic validation
│  │  ├─ core/
│  │  │  ├─ supabase.py     async gateway (auth, PostgREST, storage)
│  │  │  ├─ security.py     JWT resolution, role guards, rate limiter
│  │  │  └─ errors.py       Postgres/GoTrue -> HTTP error mapping
│  │  └─ routers/           auth, organizations, students, templates,
│  │                        certificates, reports, notifications, users,
│  │                        uploads, verify
│  ├─ tests/                pytest suite with a fake Supabase
│  ├─ requirements.txt  Dockerfile  render.yaml  .env.example
├─ web/                     React + Vite front end
│  ├─ src/lib/api.js        the only door to FastAPI
│  ├─ src/lib/db.js         data facade the pages import
│  ├─ src/lib/supabase.js   auth session only
│  ├─ src/pages/            Landing, Login, Dashboard, Students, Templates,
│  │                        TemplateEditor, CreateCertificate, Certificates,
│  │                        BulkGenerate, Revocations, Reports, Users,
│  │                        Organization, Settings, Profile, AuditLog,
│  │                        MyCertificates, Verify, Onboarding
│  ├─ Dockerfile  nginx.conf  vercel.json  .env.example
├─ supabase/
│  ├─ migrations/           four SQL files, applied in filename order
│  └─ tests/rls_and_flow.sql  database assertions (runs in a transaction)
└─ docker-compose.yml
```

---

## 3. Prerequisites

- Node.js 20+ and npm
- Python 3.12+
- A Supabase project (free tier is fine)
- Windows: PowerShell 7+ recommended. Every command below is shown for PowerShell first.

---

## 4. Step 1 — Database

The migrations in `supabase/migrations/` are **additive**. They create new tables and policies; they
do not drop or rewrite anything that already exists.

### 4.1 If you are using an existing project (this repo's project is already migrated)

The four migrations have already been applied to project `dbludsktnusbkrupatvc`. Skip to step 5.

### 4.2 Fresh project

1. Open your project → **SQL Editor** → **New query**.
2. Paste and run each file in filename order:

```
supabase/migrations/20261204000100_students_governance.sql
supabase/migrations/20261204000200_onboarding_permissions.sql
supabase/migrations/20261204000300_onboarding_role_guard.sql
supabase/migrations/20261204000400_sequence_grants.sql
```

Or with the Supabase CLI:

```powershell
supabase link --project-ref <your-project-ref>
supabase db push
```

### 4.3 What those migrations create

| Table | Purpose |
| --- | --- |
| `students` | Student records; unique `(organization_id, student_number)` and `(organization_id, email)` |
| `certificates` | Issued certificates; `student_id`, unique `certificate_number` (`CERT-YYYY-NNNNNN`) and `verification_id` (`VRF-XXXXXXXXXX`) |
| `certificate_revocations` | Reason, administrator, date; one active revocation per certificate |
| `certificate_audit_logs` | Append-only trail written by triggers |
| `notifications` | In-app notifications |
| `organization_settings` | Certificate prefix, verification base URL, notification switches |
| `templates`, `participants`, `organizations`, `profiles`, `audit_logs`, `certificate_downloads` | Already existed and are extended, not replaced |

Key functions: `create_organization_for_me`, `revoke_certificate`, `reinstate_certificate`,
`verify_certificate`, `certificate_stats`, `is_org_staff`, `is_org_admin`.

### 4.4 Auth settings

In **Authentication → Providers → Email**: keep *Enable email provider* on. For local development
you may turn **Confirm email** off so you can sign in immediately; for production keep it on.

### 4.5 Storage buckets

Create these public buckets in **Storage** (or they already exist): `organization-logos`,
`certificate-templates`, `generated-certificates`.

---

## 5. Step 2 — The API

```powershell
cd certificate-maker\api
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `api\.env`:

```ini
SUPABASE_URL=https://<your-project-ref>.supabase.co
SUPABASE_ANON_KEY=<your publishable / anon key>
CORS_ORIGINS=http://localhost:5173
PUBLIC_SITE_URL=http://localhost:5173
```

Get both values from **Project Settings → API**. Use the **anon / publishable** key only — the
service-role key must never appear in this project.

Run it:

```powershell
uvicorn app.main:app --reload --port 8000
```

Check:

```powershell
Invoke-RestMethod http://localhost:8000/api/health
# status : ok
# supabase_configured : True
```

Interactive docs: <http://localhost:8000/docs>

---

## 6. Step 3 — The web app

```powershell
cd certificate-maker\web
npm install
Copy-Item .env.example .env
```

Edit `web\.env`:

```ini
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<your publishable / anon key>
VITE_API_URL=http://localhost:8000
```

```powershell
npm run dev
```

Open <http://localhost:5173>.

---

## 7. Step 4 — First run walkthrough

1. **Register** at `/register` (email, password, name). If email confirmation is on, confirm and sign in.
2. **Onboarding**: you are asked for your organization name. Submitting makes you **Organization
   Admin** and creates the organization settings row.
3. **Students → Add student** (or **Import CSV**). Student IDs are unique per organization — the
   database rejects duplicates, and the import reports each failed row with its line number.
4. **Templates → New template**: pick one of six presets, adjust colours, fonts, element positions,
   watermark, seal and signature, then save.
5. **Create certificate**: choose template → student → details → review → generate. The database
   assigns `CERT-2026-000001` and `VRF-XXXXXXXXXX`; the QR code points at the public verification URL.
6. **Download PDF**, then open `/verify` and check the ID — it must report **Valid**.
7. **Revoke** it from Certificates → View → Revoke (a reason is required). Verify again: it must now
   report **Revoked**, and the reason, your email and the date appear under Revocations.

---

## 8. Roles

| Product role | Database role | Can do |
| --- | --- | --- |
| Super Admin | `super_admin` | Everything, all organizations, changes roles |
| Organization Admin | `admin`, `university_admin` | Everything in their organization, including revoke, delete templates, manage users |
| Staff | `user` | Add students, build templates, issue certificates, view reports. Cannot revoke or manage users |
| Viewer | `student` | Read-only, sees only certificates issued to their own email |

The mapping is implemented once in `web/src/lib/permissions.js` and enforced again in
`api/app/core/security.py` and again by RLS policies. Three layers, on purpose.

---

## 9. API reference

All data routes need `Authorization: Bearer <supabase access token>`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Liveness + configuration check |
| POST | `/api/auth/signup` | Create account |
| POST | `/api/auth/login` | Sign in, returns a session |
| POST | `/api/auth/refresh` | Refresh a session |
| POST | `/api/auth/logout` | Revoke session |
| POST | `/api/auth/forgot-password` | Email a reset link |
| POST | `/api/auth/reset-password` | Set a new password (recovery session) |
| GET/PATCH | `/api/auth/me` | Own profile |
| GET/POST | `/api/organizations` | Read / create organization |
| PATCH | `/api/organizations/{id}` | Update organization |
| GET/PUT | `/api/organizations/{id}/settings` | Certificate defaults |
| GET | `/api/students` | List, search, filter, paginate (`search`, `department`, `course`, `academic_year`, `page`, `page_size`, `sort`, `all`) |
| GET | `/api/students/count`, `/api/students/facets` | Counts and filter options |
| POST/PATCH/DELETE | `/api/students[/{id}]` | Create / update / delete |
| POST | `/api/students/import` | Bulk import with per-row report |
| GET | `/api/templates`, `/api/templates/{id}` | List / read |
| POST/PATCH/DELETE | `/api/templates[/{id}]` | Create / update / delete |
| POST | `/api/templates/{id}/duplicate` | Duplicate |
| GET | `/api/certificates` | List, filter (`status`, `template_id`, `issued_from`, `issued_to`), paginate |
| POST | `/api/certificates` | Issue |
| GET | `/api/certificates/{id}` | One certificate with student + template |
| POST | `/api/certificates/{id}/revoke` | Revoke (admin only, reason required) |
| POST | `/api/certificates/{id}/reinstate` | Reinstate (admin only) |
| GET | `/api/certificates/{id}/audit` | Audit trail |
| GET | `/api/certificates/mine` | Certificates issued to the caller |
| GET | `/api/certificates/revocations` | Revocation history |
| GET | `/api/dashboard` | Dashboard numbers |
| GET | `/api/reports/stats`, `/api/reports/by-department`, `/api/reports/activity` | Analytics |
| GET | `/api/audit` | General audit log |
| GET/POST | `/api/notifications`, `/api/notifications/read-all` | Notifications |
| GET | `/api/users`, PATCH `/api/users/{id}/role` | People and roles |
| POST | `/api/uploads` | Image upload (multipart: `file`, `bucket`) |
| GET | `/api/verify/{code}`, POST `/api/verify` | **Public** verification |

---

## 10. Tests

### Database (28 assertions, runs inside a transaction and rolls back)

Open **SQL Editor**, paste `supabase/tests/rls_and_flow.sql`, run. Every row in the result should say
`PASS`. It covers: signup trigger, onboarding, student constraints, ID formats, unique numbers,
public verification, revocation, staff restrictions, cross-organization isolation and viewer scope.

### API (25 tests)

```powershell
cd certificate-maker\api
.\.venv\Scripts\Activate.ps1
python -m pytest tests -q
```

The suite runs the real FastAPI app against a fake Supabase that speaks the PostgREST/GoTrue wire
format, so routing, validation, role guards and error mapping are exercised without a network.

### Web

```powershell
cd certificate-maker\web
npm run build     # production build must succeed
```

---

## 11. Deployment

### 11.1 API → Render

1. Push this repository to GitHub.
2. Render → **New → Blueprint**, pick the repo. `api/render.yaml` defines the service.
3. Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `CORS_ORIGINS` (your Vercel URL), `PUBLIC_SITE_URL`.
4. Deploy, then check `https://<service>.onrender.com/api/health`.

Any Docker host works too:

```powershell
cd certificate-maker\api
docker build -t certificatemaker-api .
docker run -p 8000:8000 --env-file .env certificatemaker-api
```

### 11.2 Web → Vercel

1. Vercel → **New Project** → import the repo → **Root Directory: `web`**.
2. Build command `npm run build`, output `dist`.
3. Environment variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`,
   `VITE_API_URL=https://<your-api-host>`, optionally `VITE_PUBLIC_BASE_URL=https://<your-domain>`.
4. Deploy. `web/vercel.json` already rewrites all paths to `index.html` for React Router.
5. Add the Vercel domain to `CORS_ORIGINS` on the API and redeploy it.

### 11.3 Local full stack with Docker

```powershell
cd certificate-maker
docker compose up --build
# web on http://localhost:8080, api on http://localhost:8000
```

---

## 12. Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `Cannot reach the API at ...` in the UI | FastAPI not running or wrong `VITE_API_URL` | Start uvicorn; confirm `/api/health` |
| `supabase_configured: false` in health | `api/.env` missing or placeholder values | Copy `.env.example`, fill in, restart |
| Signup works, login says "Email not confirmed" | Confirmation is on | Confirm the email, or turn confirmation off in dev |
| `Your role does not allow this action` | Signed in as Staff/Viewer for an admin action | Use an Organization Admin account |
| Certificate insert fails with `permission denied for sequence` | Missing grant (fixed by migration 4) | Run `20261204000400_sequence_grants.sql` |
| CORS error in the browser | API `CORS_ORIGINS` lacks the web origin | Add it, restart the API |
| PDF download hangs | Very large images in the template | Use images under 2 MB |

---

## 13. Security notes

- No service-role key anywhere in this repository. The API uses the publishable key plus the caller's JWT.
- RLS is enabled on every table; cross-organization reads return zero rows (asserted by the test suite).
- Status changes are guarded by a trigger: only an Organization Admin can revoke, even via direct SQL.
- Revoked certificates are never deleted; they stay verifiable as `REVOKED`.
- The public verification page returns only recipient name, title, organization, dates and status —
  never email, phone, student ID or internal notes.
- Rate limits: 20/min auth, 60/min verification, 240/min general, per IP. The limiter is in-process;
  use Redis if you run several API replicas.
- Audit entries are written by database triggers, not by the client.
- Error messages are mapped to safe text; upstream Postgres messages never reach the browser verbatim.

Bugs found and fixed by the test suite while building this:

1. `permission denied for sequence certificate_number_seq` — every certificate insert would have failed
   for a normal signed-in user. Fixed in migration 4.
2. `create_organization_for_me` was blocked by the `protect_role_changes` trigger, so onboarding could
   never complete. Fixed in migration 3 with a narrow, transaction-local escape hatch.
