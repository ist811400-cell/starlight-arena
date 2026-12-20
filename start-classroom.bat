@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================================
echo   ⭐ 별빛 아레나 — 16인+ 학급 협동 보스 레이드 서버 시작!
echo ============================================================
echo.
start "" "http://localhost:3000/teacher.html"
node server.js
pause
