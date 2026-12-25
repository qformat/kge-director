@echo off
setlocal
cd /d "%~dp0"
title H3 Studio
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 18 or newer is required. Install it from https://nodejs.org
  pause
  exit /b 1
)
echo.
echo   H3 Studio - MiniMax-H3 local workbench
echo   Starting server on http://127.0.0.1:7860
echo   Close this window to stop the server.
echo.
node server.mjs --open
pause
