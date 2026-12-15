@echo off
setlocal
chcp 65001 >nul
title Telegram Online Notifier - Setup & Diagnostics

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

call npm run init
if errorlevel 1 (
    echo [ERROR] Setup did not complete.
    pause
    exit /b 1
)

echo.
echo [INFO] Running diagnostics check...
call npm run doctor
echo.
pause
