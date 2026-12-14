@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 24 before starting Actor Studio.
  exit /b 1
)
if not exist node_modules\esbuild\package.json (
  call npm ci
  if errorlevel 1 exit /b 1
)
call npm run start:app
