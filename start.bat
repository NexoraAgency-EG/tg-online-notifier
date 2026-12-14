@echo off
setlocal
chcp 65001 >nul
title Telegram Online Notifier

:: Switch to the repository directory so shortcuts work from Desktop or Startup
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js is not installed or not in PATH.
    echo Download Node.js 20+ from https://nodejs.org/
    pause
    exit /b 1
)

if not exist "node_modules\" (
    echo [INFO] Installing dependencies...
    call npm install
    if errorlevel 1 (
        echo [ERROR] Failed to install dependencies.
        pause
        exit /b 1
    )
)

if not exist "dist\cli.js" (
    echo [INFO] Building TypeScript project...
    call npm run build
    if errorlevel 1 (
        echo [ERROR] Build failed.
        pause
        exit /b 1
    )
)

if not exist ".env" (
    echo [INFO] .env file not found. Launching interactive setup wizard...
    call npm run init
    if errorlevel 1 (
        echo [ERROR] Setup wizard did not complete.
        pause
        exit /b 1
    )
)

echo [INFO] Starting Telegram Online Notifier...
echo [INFO] Press Ctrl+C to stop.
echo.
node dist\cli.js start

echo.
echo [INFO] Process exited with code %errorlevel%.
pause
