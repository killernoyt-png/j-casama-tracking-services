@echo off
cd /d "%~dp0"
setlocal

if /i "%~1"=="laragon" if defined TRACKING_STARTED_BY_LAUNCHER exit /b 0

echo.
echo ========================================
echo  Tracking System - Laragon Integration
echo ========================================
echo.

if not exist "backend\index.php" (
    echo [ERROR] Run this script from the tracking-system folder.
    pause
    exit /b 1
)

set "LARAGON_ROOT=C:\laragon"
set "LARAGON_EXE=%LARAGON_ROOT%\laragon.exe"

echo [INFO] Checking for Laragon MySQL on port 3306...
netstat -an | findstr ":3306" >nul
if not errorlevel 1 goto mysql_ready

if not exist "%LARAGON_EXE%" (
    echo [ERROR] MySQL is not running and Laragon was not found at:
    echo %LARAGON_EXE%
    echo Edit LARAGON_ROOT in this script to match your Laragon installation.
    pause
    exit /b 1
)

if /i "%~1"=="laragon" goto wait_mysql

echo [INFO] Starting Laragon services automatically...
set "TRACKING_STARTED_BY_LAUNCHER=1"
start "" "%LARAGON_EXE%" startall

:wait_mysql
echo [INFO] Waiting up to 60 seconds for MySQL...
for /L %%I in (1,1,60) do (
    netstat -an | findstr ":3306" >nul && goto mysql_ready
    timeout /t 1 /nobreak >nul
)
echo [ERROR] MySQL did not start on port 3306. Check Laragon and try again.
pause
exit /b 1

:mysql_ready
echo [SUCCESS] MySQL is responding on port 3306.

set "PHP_BIN="
for /d %%D in ("%LARAGON_ROOT%\bin\php\php-*") do if exist "%%~fD\php.exe" set "PHP_BIN=%%~fD\php.exe"
if not defined PHP_BIN for /f "delims=" %%P in ('where php 2^>nul') do if not defined PHP_BIN set "PHP_BIN=%%P"
if not defined PHP_BIN (
    echo [ERROR] PHP was not found in Laragon or PATH.
    echo Check that Laragon includes PHP, or add php.exe to PATH.
    pause
    exit /b 1
)
if not exist "%PHP_BIN%" (
    echo [ERROR] PHP executable was not found: %PHP_BIN%
    pause
    exit /b 1
)

where npm >nul 2>&1
if errorlevel 1 (
    echo [ERROR] npm was not found. Install Node.js and reopen this launcher.
    pause
    exit /b 1
)

if not exist "frontend\node_modules" (
    echo [INFO] Installing dashboard dependencies for the first run...
    call npm run setup
    if errorlevel 1 (
        echo [ERROR] Dashboard dependency installation failed.
        pause
        exit /b 1
    )
)

echo.
echo ========================================
echo  Starting Tracking System Services
echo ========================================
echo.

netstat -ano | findstr ":8000" | findstr "LISTENING" >nul
if errorlevel 1 (
    echo [STARTING] PHP Backend on 0.0.0.0:8000 for LAN access...
    start "Tracking System - PHP API" /D "%~dp0" "%PHP_BIN%" -S 0.0.0.0:8000 -t backend backend/index.php
) else (
    echo [INFO] PHP API is already listening on port 8000.
)

netstat -ano | findstr ":3000" | findstr "LISTENING" >nul
if errorlevel 1 (
    echo [STARTING] Next.js Fleetflow Dashboard on port 3000...
    start "Tracking System - Fleetflow Dashboard" /D "%~dp0" cmd.exe /k "npm run dashboard"
) else (
    echo [INFO] A service is already listening on port 3000.
)

echo [INFO] Waiting for the dashboard to respond...
for /L %%I in (1,1,90) do (
    curl.exe --silent --fail --output NUL --max-time 2 "http://localhost:3000/dashboard" && goto dashboard_ready
    timeout /t 1 /nobreak >nul
)
echo [ERROR] Dashboard did not respond on port 3000 within 90 seconds.
echo Check the dashboard terminal window for errors.
pause
exit /b 1

:dashboard_ready
start "" "http://localhost:3000/dashboard"
curl.exe --silent --fail --output NUL --max-time 2 "http://localhost:8000/api/health"
if errorlevel 1 echo [INFO] API is not ready yet. The dashboard will reconnect after the database is available.

echo.
echo ========================================
echo  All Services Started!
echo ========================================
echo.
echo Dashboard:  http://localhost:3000/dashboard (opened in your browser)
echo PHP API:    http://localhost:8000
echo Laragon:    http://tracking-system.local (after vhost setup)
echo.
echo Services remain running in their separate windows.
echo Keep Laragon MySQL running while using the dashboard or GPS device.
echo.
