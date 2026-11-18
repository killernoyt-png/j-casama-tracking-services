@echo off
cd /d "%~dp0"
setlocal

if not exist "backend\.device-api-token" (
    set "PHP_TOKEN_BIN="
    for /d %%D in ("C:\laragon\bin\php\php-*") do if exist "%%~fD\php.exe" set "PHP_TOKEN_BIN=%%~fD\php.exe"
    if not defined PHP_TOKEN_BIN for /f "delims=" %%P in ('where php 2^>nul') do if not defined PHP_TOKEN_BIN set "PHP_TOKEN_BIN=%%P"
    if not defined PHP_TOKEN_BIN (
        echo [ERROR] PHP is required to generate a device API token.
        pause
        exit /b 1
    )
    "%PHP_TOKEN_BIN%" -r "file_put_contents('backend/.device-api-token', bin2hex(random_bytes(32)));"
    if errorlevel 1 (
        echo [ERROR] Could not create the device API token.
        pause
        exit /b 1
    )
    echo [INFO] Created backend\.device-api-token. Copy its value to firmware_secrets.h.
)

set "PHP_BIN="
for /d %%D in ("C:\laragon\bin\php\php-*") do if exist "%%~fD\php.exe" set "PHP_BIN=%%~fD\php.exe"
if not defined PHP_BIN for /f "delims=" %%P in ('where php 2^>nul') do if not defined PHP_BIN set "PHP_BIN=%%P"
if not defined PHP_BIN (
    echo [ERROR] PHP was not found in Laragon or PATH.
    pause
    exit /b 1
)

set "CLOUDFLARED_BIN=C:\laragon\bin\cloudflared\cloudflared.exe"
if exist "%CLOUDFLARED_BIN%" goto cloudflared_ready
set "CLOUDFLARED_BIN=cloudflared"
where cloudflared >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Install cloudflared before starting the device tunnel.
    pause
    exit /b 1
)

:cloudflared_ready
netstat -ano | findstr ":8001" | findstr "LISTENING" >nul
if errorlevel 1 (
    echo [STARTING] Restricted device API on 127.0.0.1:8001...
    start "Tracking System - Restricted Device API" /D "%~dp0" "%PHP_BIN%" -S 127.0.0.1:8001 backend\device-tunnel.php
)

echo [INFO] Starting a temporary HTTPS tunnel to the restricted device API.
echo [INFO] Keep this window open. The generated hostname changes after restart.
"%CLOUDFLARED_BIN%" tunnel --url http://127.0.0.1:8001
