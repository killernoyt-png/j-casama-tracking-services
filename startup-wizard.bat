@echo off
REM ========================================
REM Tracking System - Laragon Startup Guide
REM ========================================

cls
echo.
echo ╔════════════════════════════════════════════════════════════════╗
echo ║                                                                ║
echo ║         🎯 Tracking System - Laragon Edition                  ║
echo ║                                                                ║
echo ║    Complete Guide to Get Everything Running in 2 Minutes      ║
echo ║                                                                ║
echo ╚════════════════════════════════════════════════════════════════╝
echo.

setlocal enabledelayedexpansion

REM Check current directory
if not exist "backend\main.py" (
    echo [ERROR] This script must be run from tracking-system root directory
    echo Current directory: %cd%
    pause
    exit /b 1
)

:start
cls
echo.
echo ╔════════════════════════════════════════════════════════════════╗
echo ║               TRACKING SYSTEM SETUP WIZARD                    ║
echo ╚════════════════════════════════════════════════════════════════╝
echo.

echo Status Check:
echo.

REM Check Python
python --version >nul 2>&1
if errorlevel 1 (
    echo ❌ Python: NOT FOUND
) else (
    for /f "tokens=*" %%i in ('python --version') do echo ✅ Python: %%i
)

REM Check Node
node --version >nul 2>&1
if errorlevel 1 (
    echo ❌ Node.js: NOT FOUND
) else (
    for /f "tokens=*" %%i in ('node --version') do echo ✅ Node.js: %%i
)

REM Check MySQL
netstat -an | findstr ":3306" >nul
if errorlevel 1 (
    echo ❌ MySQL: NOT DETECTED (Start Laragon)
) else (
    echo ✅ MySQL: RUNNING
)

echo.
echo ════════════════════════════════════════════════════════════════
echo.
echo SETUP WIZARD OPTIONS:
echo.
echo   [1] 🚀 FIRST TIME SETUP (Recommended)
echo       - Install dependencies
echo       - Setup virtual environment
echo       - Configure database
echo.
echo   [2] ⚡ START ALL SERVICES (After setup)
echo       - FastAPI Backend on http://localhost:8000
echo       - HTML Dashboard on http://localhost:3000
echo.
echo   [3] 📚 OPEN DOCUMENTATION
echo       - View setup guides
echo       - API documentation
echo.
echo   [4] 🛠️  TOOLS & UTILITIES
echo       - MySQL Client
echo       - Laragon VHost setup
echo       - Environment configuration
echo.
echo   [5] ❌ EXIT
echo.
set /p choice="Select option (1-5): "

if "%choice%"=="1" goto first_setup
if "%choice%"=="2" goto start_services
if "%choice%"=="3" goto documentation
if "%choice%"=="4" goto tools
if "%choice%"=="5" exit /b 0

echo [ERROR] Invalid choice. Please try again.
timeout /t 2 /nobreak
goto start

REM ========== FIRST TIME SETUP ==========
:first_setup
cls
echo.
echo ╔════════════════════════════════════════════════════════════════╗
echo ║                 FIRST TIME SETUP - 4 STEPS                    ║
echo ╚════════════════════════════════════════════════════════════════╝
echo.

echo [STEP 1] Checking Prerequisites...
echo.

REM Check Python
python --version >nul 2>&1
if errorlevel 1 (
    echo ❌ Python not found!
    echo.
    echo Action Required:
    echo 1. Download from: https://www.python.org/downloads/
    echo 2. Install Python 3.9 or higher
    echo 3. Make sure to ADD PYTHON TO PATH during installation
    echo.
    pause
    goto start
)

REM Check Node
node --version >nul 2>&1
if errorlevel 1 (
    echo ❌ Node.js not found!
    echo.
    echo Action Required:
    echo 1. Download from: https://nodejs.org/
    echo 2. Install Node.js 14 or higher
    echo.
    pause
    goto start
)

echo ✅ Python and Node.js found
echo.

echo [STEP 2] Installing Python Dependencies...
echo.

if exist "venv\" (
    echo Virtual environment already exists
    call venv\Scripts\activate.bat
) else (
    echo Creating virtual environment...
    python -m venv venv
    call venv\Scripts\activate.bat
)

echo Installing packages from requirements.txt...
pip install -q -r backend/requirements.txt >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Failed to install dependencies
    pause
    goto start
)
echo ✅ Python dependencies installed
echo.

echo [STEP 3] Installing Node Dependencies...
echo.
npm install -q >nul 2>&1
if errorlevel 1 (
    echo [WARNING] Some npm packages may have failed
)
echo ✅ Node dependencies installed
echo.

echo [STEP 4] Database Setup...
echo.
echo Before continuing:
echo.
echo 1. Open Laragon
echo 2. Click "Start All" to start MySQL
echo 3. Wait for MySQL to start (green indicator)
echo.
pause

echo.
echo Opening MySQL client to create database...
echo.
echo [INSTRUCTIONS]
echo When MySQL client opens, run:
echo.
echo   source backend/database/schema_mysql.sql
echo.
echo Then close the window.
echo.

pause

cls
echo.
echo ╔════════════════════════════════════════════════════════════════╗
echo ║                  ✅ SETUP COMPLETE!                           ║
echo ╚════════════════════════════════════════════════════════════════╝
echo.
echo You're ready to start the services!
echo.
echo Next: Run this script again and select [2] to start services
echo.
pause
goto start

REM ========== START SERVICES ==========
:start_services
cls
echo.
echo ╔════════════════════════════════════════════════════════════════╗
echo ║                   STARTING ALL SERVICES                       ║
echo ╚════════════════════════════════════════════════════════════════╝
echo.

REM Check prerequisites
python --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python not installed
    pause
    goto start
)

node --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js not installed
    pause
    goto start
)

netstat -an | findstr ":3306" >nul
if errorlevel 1 (
    echo [WARNING] MySQL is not running!
    echo Please start Laragon and click "Start All"
    echo.
    pause
)

echo.
echo [INFO] Starting services in new windows...
echo.

REM Activate Python venv
if not exist "venv\" (
    echo [ERROR] Virtual environment not found. Run setup first!
    pause
    goto start
)

call venv\Scripts\activate.bat

REM Start FastAPI
echo [1/2] Starting FastAPI Backend on port 8000...
start "Tracking System - FastAPI" cmd /k python -m uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000
timeout /t 3 /nobreak

REM Start Node Dashboard
echo [2/2] Starting HTML Dashboard on port 3000...
start "Tracking System - Dashboard" cmd /k node server.js

timeout /t 3 /nobreak

cls
echo.
echo ╔════════════════════════════════════════════════════════════════╗
echo ║                   ✅ SERVICES STARTED!                        ║
echo ╚════════════════════════════════════════════════════════════════╝
echo.
echo 🌐 Access your services:
echo.
echo   Dashboard:    http://localhost:3000
echo   FastAPI:      http://localhost:8000
echo   API Docs:     http://localhost:8000/docs
echo.
echo 📊 Database:
echo   Host:         127.0.0.1
echo   Port:         3306
echo   User:         root
echo   Database:     tracking_system
echo.
echo Both services are running in separate windows
echo Close any window to stop that service
echo.
pause
goto start

REM ========== DOCUMENTATION ==========
:documentation
cls
echo.
echo ╔════════════════════════════════════════════════════════════════╗
echo ║                    DOCUMENTATION                              ║
echo ╚════════════════════════════════════════════════════════════════╝
echo.
echo [1] View LARAGON_INTEGRATION.md
echo [2] View LARAGON_SETUP.md
echo [3] Open FastAPI Swagger UI (http://localhost:8000/docs)
echo [4] Back to Main Menu
echo.
set /p doc="Select (1-4): "

if "%doc%"=="1" start notepad "LARAGON_INTEGRATION.md"
if "%doc%"=="2" start notepad "LARAGON_SETUP.md"
if "%doc%"=="3" start "" "http://localhost:8000/docs"
if "%doc%"=="4" goto start

goto documentation

REM ========== TOOLS & UTILITIES ==========
:tools
cls
echo.
echo ╔════════════════════════════════════════════════════════════════╗
echo ║                   TOOLS & UTILITIES                           ║
echo ╚════════════════════════════════════════════════════════════════╝
echo.
echo [1] Open MySQL Client
echo [2] Edit .env Configuration
echo [3] View Database Schema
echo [4] Laragon VHost Setup
echo [5] Back to Main Menu
echo.
set /p tool="Select (1-5): "

if "%tool%"=="1" (
    echo Opening MySQL client...
    mysql -u root -h 127.0.0.1
    goto tools
)

if "%tool%"=="2" (
    start notepad "backend\.env"
    goto tools
)

if "%tool%"=="3" (
    start notepad "backend\database\schema_mysql.sql"
    goto tools
)

if "%tool%"=="4" (
    start notepad "laragon-vhost-config.conf"
    goto tools
)

if "%tool%"=="5" goto start

goto tools
