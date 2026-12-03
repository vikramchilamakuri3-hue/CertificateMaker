<#
  Post-deployment smoke test.
  Usage: .\scripts\smoke-test.ps1 -ApiUrl "https://your-api.onrender.com" -Code "CERT-2026-000001"
#>
param(
  [Parameter(Mandatory = $true)][string]$ApiUrl,
  [string]$Code = ""
)
$ErrorActionPreference = "Stop"
$ApiUrl = $ApiUrl.TrimEnd("/")

Write-Host "1. API health" -ForegroundColor Cyan
$health = Invoke-RestMethod "$ApiUrl/api/health"
$health | Format-List
if (-not $health.supabase_configured) {
  Write-Host "FAIL: the API cannot see Supabase. Check SUPABASE_URL / SUPABASE_ANON_KEY on Render." -ForegroundColor Red
  exit 1
}

Write-Host "2. Protected route must reject anonymous callers" -ForegroundColor Cyan
try {
  Invoke-RestMethod "$ApiUrl/api/students" | Out-Null
  Write-Host "FAIL: /api/students answered without a token." -ForegroundColor Red
  exit 1
}
catch {
  $status = $_.Exception.Response.StatusCode.value__
  if ($status -eq 401) { Write-Host "PASS: 401 as expected" -ForegroundColor Green }
  else { Write-Host "Unexpected status: $status" -ForegroundColor Yellow }
}

if ($Code -ne "") {
  Write-Host "3. Public verification of $Code" -ForegroundColor Cyan
  $result = Invoke-RestMethod "$ApiUrl/api/verify/$Code"
  $result | Format-List
  if ($result.status -eq "VALID") { Write-Host "PASS: certificate is valid" -ForegroundColor Green }
  elseif ($result.status -eq "REVOKED") { Write-Host "PASS: revoked certificate reports REVOKED (never VALID)" -ForegroundColor Green }
  else { Write-Host "Status: $($result.status)" -ForegroundColor Yellow }
}

Write-Host "Smoke test finished." -ForegroundColor Green
