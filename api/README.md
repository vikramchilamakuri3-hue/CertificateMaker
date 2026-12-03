# CertificateMaker API

FastAPI service in front of Supabase. See the repository root `README.md`.

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env    # then fill in
uvicorn app.main:app --reload --port 8000
python -m pytest tests -q
```
