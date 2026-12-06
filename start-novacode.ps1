# NovaCode Bench One-Click Launcher for Windows 11 PowerShell
$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$NodeDir = "$env:LOCALAPPDATA\Programs\nodejs"
$PyDir = "$env:LOCALAPPDATA\Programs\Python\Python312"
$ZigDir = "$env:LOCALAPPDATA\Programs\zig14\zig-windows-x86_64-0.14.0"
$JdkBin = (Get-ChildItem "$env:LOCALAPPDATA\Programs\jdk21" -Directory -ErrorAction SilentlyContinue | Select-Object -First 1).FullName + "\bin"
$env:PATH = "$NodeDir;$PyDir;$PyDir\Scripts;$ZigDir;$JdkBin;$env:PATH"

Write-Host "Starting NovaCode Bench Backend (http://127.0.0.1:8000)..." -ForegroundColor Cyan
$BackendCmd = "Set-Location '$RootDir\backend'; & '.\.venv\Scripts\python.exe' -m uvicorn app.main:app --host 127.0.0.1 --port 8000"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $BackendCmd

Start-Sleep -Seconds 2

Write-Host "Starting NovaCode Bench Frontend (http://localhost:5173)..." -ForegroundColor Magenta
$FrontendCmd = "`$env:PATH = '$NodeDir;' + `$env:PATH; Set-Location '$RootDir\frontend'; npm run dev"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $FrontendCmd

Write-Host "NovaCode Bench launched! Open http://localhost:5173 in your browser." -ForegroundColor Green
