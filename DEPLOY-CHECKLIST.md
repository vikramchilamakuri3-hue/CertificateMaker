# Deployment checklist

Copy-paste order. Two of the steps need your browser login; everything else is scripted.

## 0. Code

Branch `fastapi-backend` of `vikramchilamakuri3-hue/CertificateMaker` holds this project.

## 1. Supabase — dashboard only (3 minutes)

Project `dbludsktnusbkrupatvc`. Migrations are already applied; these are settings only.

- [ ] **Settings → API**: copy the **publishable** (or legacy **anon**) key. Never `service_role`.
- [ ] **Authentication → URL Configuration**
  - Site URL: `https://<your-vercel-domain>`
  - Redirect URLs: `https://<your-vercel-domain>/reset-password` and `http://localhost:5173/reset-password`
- [ ] **Authentication → Providers → Email**: enabled; *Confirm email* ON in production.
- [ ] **Storage**: `organization-logos` and `certificate-templates` are public, `generated-certificates` is private. Already correct — the API now returns signed URLs for the private one.

These four are **not** settable from SQL: GoTrue keeps them in its environment, and `auth.instances` is empty.

## 2. API — Render

- [ ] Render → **New → Blueprint** → pick the repo → branch `fastapi-backend`.
      `api/render.yaml` defines the service.
- [ ] Set: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `CORS_ORIGINS`, `PUBLIC_SITE_URL`.
- [ ] Wait for deploy, then run:

```powershell
.\scripts\smoke-test.ps1 -ApiUrl "https://<your-api>.onrender.com"
```

Expect `supabase_configured: True` and a 401 on `/api/students`.

## 3. Web — Vercel (scripted)

```powershell
.\scripts\deploy-vercel.ps1 `
  -ApiUrl      "https://<your-api>.onrender.com" `
  -SupabaseUrl "https://dbludsktnusbkrupatvc.supabase.co" `
  -AnonKey     "<publishable key>"
```

- [ ] Then go back and fill in the Vercel URL in Supabase (step 1) and in `CORS_ORIGINS` on Render.

## 4. First live run

- [ ] Register → name your organization → you become Organization Admin.
- [ ] Add a student, create a template, issue a certificate, download the PDF.
- [ ] Open `/verify`, check the ID reports **Valid**.
- [ ] Revoke it with a reason; verify again — it must report **Revoked**.
- [ ] Promote yourself to Super Admin (SQL editor, run once):

```sql
update public.profiles set role = 'super_admin' where email = 'your-email@example.com';
```

## Known limits

- Vercel hosts the web app only; FastAPI runs on Render (or any Docker host).
- Rate limiting is in-process: with more than one API replica, move it to Redis.
- Certificates are not emailed to students; the PDF is downloaded from the dashboard.
