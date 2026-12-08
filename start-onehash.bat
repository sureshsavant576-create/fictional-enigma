@echo off
setlocal
cd /d "%~dp0"

echo [1/3] Initializing OneHash SQLite database...
pushd backend
call node src\db\migrate.js
if errorlevel 1 (
  echo Database initialization failed.
  popd
  exit /b 1
)
popd

echo [2/3] Starting OneHash Backend API (http://localhost:5000/api/v1)...
start "OneHash Backend" cmd /k "cd /d "%~dp0backend" && node src\server.js"

echo [3/3] Starting OneHash Frontend (http://localhost:5173)...
start "OneHash Frontend" cmd /k "cd /d "%~dp0frontend" && npm.cmd run dev"

echo OneHash startup commands launched.
endlocal
