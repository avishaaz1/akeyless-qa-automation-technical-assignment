@echo off
REM One-click run for Windows: double-click this file, or run it from any terminal.
REM It creates .env from the template on the first run, installs everything, runs the tests,
REM and opens the HTML report. (cmd is used on purpose: it is not blocked by PowerShell policies.)
cd /d "%~dp0"

if not exist "..\.env" (
  copy "..\.env.example" "..\.env" >nul
  echo.
  echo Created .env in the repository root from .env.example.
  echo Open it, fill in the values, then run this file again.
  pause
  exit /b 1
)

call npm install
if errorlevel 1 exit /b 1

call npm test
set TEST_EXIT=%errorlevel%

call npm run report
exit /b %TEST_EXIT%
