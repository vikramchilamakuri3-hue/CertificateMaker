# CertificateMaker web

React 18 + Vite + Tailwind front end. See the repository root `README.md` for setup, roles and
deployment.

```powershell
npm install
Copy-Item .env.example .env   # then fill in
npm run dev
```

Every data call goes through `src/lib/api.js` to the FastAPI service. `src/lib/supabase.js` is used
only to keep the auth session.
