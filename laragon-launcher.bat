@echo off
cd /d "%~dp0"
REM ========================================
REM Laragon App - Quick Launcher
REM ========================================

setlocal enabledelayedexpansion
set "LARAGON_ROOT=C:\laragon"

REM Check if running from correct directory
if not exist "backend\index.php" (
    echo [ERROR] This script must be run from the tracking-system directory
    pause
    exit /b 1
)

if /i not "%~1"=="menu" (
    call run-all.bat
    exit /b %errorlevel%
)

cls
echo.
echo ╔════════════════════════════════════════╗
echo ║   Tracking System - Laragon Edition    ║
echo ╚════════════════════════════════════════╝
echo.

:menu
echo.
echo [1] Start Laragon + Dashboard Automatically
echo [2] Start PHP Backend Only
echo [3] Start Fleetflow Dashboard Only
echo [4] Setup Laragon Virtual Host
echo [5] Open in Browser
echo [6] MySQL Client
echo [7] Exit
echo.

set /p choice="Enter your choice (1-7): "

if "%choice%"=="1" goto startall
if "%choice%"=="2" goto php
if "%choice%"=="3" goto dashboard
if "%choice%"=="4" goto vhost
if "%choice%"=="5" goto browser
if "%choice%"=="6" goto mysql
if "%choice%"=="7" exit /b 0

echo [ERROR] Invalid choice
goto menu

:setup
cls
echo [INFO] Opening Laragon...
if not exist "%LARAGON_ROOT%\laragon.exe" (
    echo [ERROR] Laragon was not found at %LARAGON_ROOT%\laragon.exe
    pause
    goto menu
)
start "" "%LARAGON_ROOT%\laragon.exe"
goto menu

:startall
cls
echo [INFO] Starting all services...
call run-all.bat
goto menu

:php
cls
echo [INFO] Starting PHP API on http://0.0.0.0:8000
set "PHP_BIN="
for /d %%D in ("%LARAGON_ROOT%\bin\php\php-*") do if exist "%%~fD\php.exe" set "PHP_BIN=%%~fD\php.exe"
if not defined PHP_BIN for /f "delims=" %%P in ('where php 2^>nul') do if not defined PHP_BIN set "PHP_BIN=%%P"
if not exist "%PHP_BIN%" (
    echo [ERROR] PHP was not found in Laragon or PATH.
    pause
    goto menu
)
"%PHP_BIN%" -S 0.0.0.0:8000 -t backend backend/index.php
goto menu

:dashboard
cls
echo [INFO] Starting Fleetflow Dashboard on http://localhost:3000/dashboard
start "Tracking System - Fleetflow Dashboard" /D "%~dp0" cmd /k npm run dashboard
goto menu

:vhost
cls
echo [INFO] Virtual Host Setup Instructions
echo.
echo Step 1: Open Laragon folder
echo   - Right-click on Laragon in system tray
echo   - Click "Menu" > "Edit VHosts"
echo   Or manually edit: C:\laragon\etc\apache2\sites-enabled\*.conf
echo.
echo Step 2: Add this configuration:
echo   (See laragon-vhost-config.conf in project root)
echo.
echo Step 3: Restart Apache in Laragon
echo.
echo Step 4: Access at http://tracking-system.local
echo.
pause
goto menu

:browser
cls
echo.
echo Opening applications in browser...
start "" "http://localhost:3000/dashboard"
timeout /t 2 /nobreak
start "" "http://localhost:8000/api/health"
echo.
goto menu

:mysql
cls
echo [INFO] Opening Laragon MySQL Client...
echo Make sure Laragon MySQL is running!
echo.
for /f "delims=" %%i in ('where mysql') do (
    set MYSQL_PATH=%%i
    goto found_mysql
)

:found_mysql
if defined MYSQL_PATH (
    cmd /k mysql -u root -h 127.0.0.1
) else (
    echo [ERROR] MySQL not found in PATH
    echo [INFO] Open Laragon and use built-in MySQL client
    pause
)
goto menu
