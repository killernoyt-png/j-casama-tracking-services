@echo off
REM ========================================
REM Tracking System - Complete Laragon Setup
REM ========================================

echo.
echo ========================================
echo  Tracking System - Laragon Integration
echo ========================================
echo.

REM Get Laragon path
SET LARAGON_PATH=C:\laragon
if not exist "%LARAGON_PATH%" (
    echo [ERROR] Laragon not found at %LARAGON_PATH%
    echo Please install Laragon or update LARAGON_PATH in this script
    pause
    exit /b 1
)

echo [INFO] Laragon found at: %LARAGON_PATH%
echo.

REM Step 1: Copy project to Laragon www folder
echo [STEP 1] Setting up project in Laragon www folder...
set WWW_DEST=%LARAGON_PATH%\www\tracking-system
if not exist "%WWW_DEST%" (
    echo [INFO] Creating directory: %WWW_DEST%
    mkdir "%WWW_DEST%"
    xcopy /E /I /Y . "%WWW_DEST%"
    echo [SUCCESS] Project copied to Laragon
) else (
    echo [INFO] Project already exists at: %WWW_DEST%
    choice /C YN /M "Do you want to update existing files? (Y/N): "
    if errorlevel 2 goto skip_copy
    if errorlevel 1 xcopy /E /I /Y . "%WWW_DEST%"
    :skip_copy
)

echo.

REM Step 2: Add hosts entry
echo [STEP 2] Configuring hosts file...
set HOSTS_FILE=C:\Windows\System32\drivers\etc\hosts
findstr /c:"tracking-system.local" "%HOSTS_FILE%" >nul
if errorlevel 1 (
    echo [INFO] Adding tracking-system.local to hosts file...
    echo [INFO] This requires Administrator privileges
    (echo.
    echo 127.0.0.1       tracking-system.local
    echo 127.0.0.1       tracking-system
    ) >> "%HOSTS_FILE%"
    echo [SUCCESS] Hosts entry added
) else (
    echo [INFO] Hosts entry already exists
)

echo.

REM Step 3: Check Python installation
echo [STEP 3] Checking Python installation...
python --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python not found. Please install Python 3.9+
    pause
    exit /b 1
)
for /f "tokens=*" %%i in ('python --version') do set PYTHON_VER=%%i
echo [SUCCESS] %PYTHON_VER% found

echo.

REM Step 4: Create virtual environment
echo [STEP 4] Setting up Python virtual environment...
if exist "venv\" (
    echo [INFO] Virtual environment already exists
) else (
    echo [INFO] Creating virtual environment...
    python -m venv venv
    echo [SUCCESS] Virtual environment created
)

echo.

REM Step 5: Install dependencies
echo [STEP 5] Installing dependencies...
call venv\Scripts\activate.bat
pip install -q -r backend/requirements.txt >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Failed to install dependencies
    pause
    exit /b 1
)
echo [SUCCESS] Dependencies installed

echo.

REM Step 6: Create MySQL database
echo [STEP 6] Setting up MySQL database...
echo [INFO] Make sure Laragon's MySQL is running!
echo [INFO] Open MySQL client and run:
echo.
echo   source backend/database/schema_mysql.sql
echo.
pause

echo.
echo ========================================
echo  Setup Complete!
echo ========================================
echo.
echo Access your application at:
echo   - Dashboard: http://localhost:3000
echo   - Laragon App: http://tracking-system.local (after vhost setup)
echo   - FastAPI: http://localhost:8000
echo   - API Docs: http://localhost:8000/docs
echo.
echo Next steps:
echo 1. Start Laragon (click "Start All")
echo 2. Run setup-laragon.bat again to complete vhost setup
echo 3. Open run-all.bat to start all services
echo.
pause
