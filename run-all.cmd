@echo off
REM Double-click or run from any terminal. Checks Node.js, then runs the full project flow.
cd /d "%~dp0"

if not exist "scripts\project.mjs" (
  echo Run this script from the repository root. scripts\project.mjs was not found.
  pause
  exit /b 1
)

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 20+ is required and was not found on PATH.
  pause
  exit /b 1
)

node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 20 ? 0 : 1)"
if errorlevel 1 (
  echo Node.js 20+ is required.
  pause
  exit /b 1
)

node scripts\project.mjs run-all %*
set EXITCODE=%ERRORLEVEL%
echo.
pause
exit /b %EXITCODE%
