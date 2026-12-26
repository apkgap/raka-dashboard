$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "==> Starting RAKA Dashboard..." -ForegroundColor Cyan

# 1. Start PostgreSQL container if stopped
$pgRunning = docker ps --filter "name=^/raka-pg$" --format "{{.Names}}" 2>$null
if ($pgRunning -eq "raka-pg") {
  Write-Host "[OK] raka-pg is already running (:5433)" -ForegroundColor Green
} else {
  $pgExists = docker ps -a --filter "name=^/raka-pg$" --format "{{.Names}}" 2>$null
  if ($pgExists -eq "raka-pg") {
    Write-Host "[..] Starting raka-pg container..." -ForegroundColor Yellow
    docker start raka-pg | Out-Null
    Start-Sleep -Seconds 2
    Write-Host "[OK] raka-pg started (:5433)" -ForegroundColor Green
  } else {
    Write-Host "[!!] Container 'raka-pg' not found. Start Docker Desktop first." -ForegroundColor Red
  }
}

# 2. Start Go backend (:8080) if port is free
$backendListening = Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue
if ($backendListening) {
  Write-Host "[OK] Backend is already running (:8080)" -ForegroundColor Green
} else {
  Write-Host "[..] Starting Backend API (:8080)..." -ForegroundColor Yellow
  $backendCmd = @"
`$Host.UI.RawUI.WindowTitle = 'RAKA Backend (:8080)'
Set-Location '$root\backend'
`$env:APP_ENV='development'
`$env:HTTP_ADDR=':8080'
`$env:DATABASE_URL='postgres://postgres:test@localhost:5433/raka?sslmode=disable'
`$env:CORS_ALLOWED_ORIGINS='http://localhost:3100'
`$env:COOKIE_SECURE='false'
`$env:SESSION_TTL='720h'
go run ./cmd/api
"@
  Start-Process powershell -ArgumentList "-NoExit", "-Command", $backendCmd | Out-Null
}

# 3. Start Next.js frontend (:3100) if port is free
$frontendListening = Get-NetTCPConnection -LocalPort 3100 -State Listen -ErrorAction SilentlyContinue
if ($frontendListening) {
  Write-Host "[OK] Frontend is already running (:3100)" -ForegroundColor Green
} else {
  Write-Host "[..] Starting Frontend (:3100)..." -ForegroundColor Yellow
  $frontendCmd = @"
`$Host.UI.RawUI.WindowTitle = 'RAKA Frontend (:3100)'
Set-Location '$root\frontend'
npm run dev
"@
  Start-Process powershell -ArgumentList "-NoExit", "-Command", $frontendCmd | Out-Null
}

Write-Host ""
Write-Host "Ready!" -ForegroundColor Green
Write-Host "  Frontend : http://localhost:3100/"
Write-Host "  Backend  : http://localhost:8080"
Write-Host "  pgAdmin  : http://127.0.0.1:5051"
