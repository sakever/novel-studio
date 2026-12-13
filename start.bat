@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (echo Please install Node.js 22.5 or later.& pause & exit /b 1)
where npm >nul 2>nul || (echo npm was not found.& pause & exit /b 1)
if not exist node_modules (
  echo Installing dependencies...
  call npm install
  if errorlevel 1 (echo Dependency installation failed.& pause & exit /b 1)
)
if not exist .env if exist .env.example copy .env.example .env >nul
echo Starting Novel Studio (Next.js)...
call npm run dev
