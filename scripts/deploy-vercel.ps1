<#
  Deploy the web app to Vercel, non-interactively.

  Usage (PowerShell, from the repository root):
    .\scripts\deploy-vercel.ps1 `
      -ApiUrl       "https://certificatemaker-api.onrender.com" `
      -SupabaseUrl  "https://dbludsktnusbkrupatvc.supabase.co" `
      -AnonKey      "<paste the publishable/anon key>"

  What it does:
    1. installs the Vercel CLI if it is missing
    2. links ./web to a Vercel project named certificatemaker
    3. writes the four VITE_* variables for production, preview and development
    4. deploys to production and prints the live URL
#>
param(
  [Parameter(Mandatory = $true)][string]$ApiUrl,
  [Parameter(Mandatory = $true)][string]$SupabaseUrl,
  [Parameter(Mandatory = $true)][string]$AnonKey,
  [string]$PublicBaseUrl = "",
  [string]$ProjectName = "certificatemaker"
)

$ErrorActionPreference = "Stop"

if (-not (Get-Command vercel -ErrorAction SilentlyContinue)) {
  Write-Host "Installing the Vercel CLI..." -ForegroundColor Cyan
  npm install -g vercel
}

$ApiUrl = $ApiUrl.TrimEnd("/")
$SupabaseUrl = $SupabaseUrl.TrimEnd("/")

Write-Host "Signing in to Vercel (a browser window will open)..." -ForegroundColor Cyan
vercel login

Push-Location web
try {
  if (-not (Test-Path ".vercel")) {
    Write-Host "Linking project $ProjectName..." -ForegroundColor Cyan
    vercel link --yes --project $ProjectName
  }

  $vars = [ordered]@{
    VITE_SUPABASE_URL      = $SupabaseUrl
    VITE_SUPABASE_ANON_KEY = $AnonKey
    VITE_API_URL           = $ApiUrl
  }
  if ($PublicBaseUrl -ne "") { $vars["VITE_PUBLIC_BASE_URL"] = $PublicBaseUrl.TrimEnd("/") }

  foreach ($target in @("production", "preview", "development")) {
    foreach ($name in $vars.Keys) {
      # Remove first so the value is replaced rather than duplicated.
      $null = vercel env rm $name $target --yes 2>$null
      $vars[$name] | vercel env add $name $target
      Write-Host "  set $name ($target)" -ForegroundColor DarkGray
    }
  }

  Write-Host "Building and deploying to production..." -ForegroundColor Cyan
  vercel --prod --yes

  Write-Host ""
  Write-Host "Done. Next:" -ForegroundColor Green
  Write-Host "  1. Copy the production URL printed above."
  Write-Host "  2. Supabase -> Authentication -> URL Configuration:"
  Write-Host "       Site URL      = that URL"
  Write-Host "       Redirect URLs = <that URL>/reset-password, http://localhost:5173/reset-password"
  Write-Host "  3. Render -> your API -> CORS_ORIGINS = that URL, then redeploy the API."
}
finally {
  Pop-Location
}
