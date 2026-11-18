#!/bin/bash
# Tracking System - FastAPI Server Startup Script

echo "========================================"
echo " Tracking System - FastAPI Server"
echo "========================================"
echo ""

# Check if Python is installed
if ! command -v python3 &> /dev/null; then
    echo "[ERROR] Python 3 is not installed"
    echo "Please install Python 3.9+ first"
    exit 1
fi

# Check if virtual environment exists
if [ -d "venv" ]; then
    echo "[INFO] Virtual environment found, activating..."
    source venv/bin/activate
else
    echo "[INFO] Creating virtual environment..."
    python3 -m venv venv
    source venv/bin/activate
    echo "[INFO] Installing dependencies..."
    pip install -r backend/requirements.txt
fi

echo ""
echo "[INFO] Starting FastAPI server..."
echo "[INFO] API will be available at: http://localhost:8000"
echo "[INFO] Swagger UI at: http://localhost:8000/docs"
echo ""

python -m uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000
