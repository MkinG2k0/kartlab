@echo off
cd /d "%~dp0"
if not exist "node_modules\vite\bin\vite.js" (
  call npm ci
  if errorlevel 1 exit /b 1
)
powershell.exe -NoProfile -Command "try { $r=Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 -Uri 'http://127.0.0.1:5173/'; if($r.Content -match 'KartLab'){exit 0} } catch {}; exit 1"
if not errorlevel 1 (
  start "" "http://127.0.0.1:5173/"
  exit /b
)
call npm run dev -- --open
if errorlevel 1 pause
