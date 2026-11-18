# Laragon Integration Guide - Tracking System

## Quick Start with Laragon

### Option 1: Automatic Setup (Recommended)

1. **Double-click `laragon-launcher.bat`** in the project root
2. Select option `[1] Complete Setup`
3. Follow the on-screen instructions
4. Open Laragon and start services

### Option 2: Manual Setup

#### Step 1: Copy Project to Laragon

```bash
# Copy entire project to Laragon's www folder
xcopy /E /I . "C:\laragon\www\tracking system final code"
```

Or simply create a folder `C:\laragon\www\tracking system final code` and copy files there.

#### Step 2: Update Windows Hosts File

Add these lines to `C:\Windows\System32\drivers\etc\hosts`:

```
127.0.0.1       tracking-system.local
127.0.0.1       tracking-system
```

**Note:** Requires Administrator privileges. Use Notepad as Admin.

#### Step 3: Configure Laragon Apache VHosts

Open Laragon menu → **Edit VHosts** (or manually edit files in `C:\laragon\etc\apache2\sites-enabled\`)

Add this configuration:

```apache
<VirtualHost *:80>
    ServerName tracking-system.local
    ServerAlias tracking-system
    DocumentRoot "C:/laragon/www/tracking system final code"

    <Directory "C:/laragon/www/tracking system final code">
        Options Indexes FollowSymLinks MultiViews
        AllowOverride All
        Require all granted
    </Directory>

    ErrorLog "C:/laragon/logs/tracking-system-error.log"
    CustomLog "C:/laragon/logs/tracking-system-access.log" combined
</VirtualHost>
```

#### Step 4: Install Dependencies

```bash
# From project root
pip install -r backend/requirements.txt
```

#### Step 5: Create MySQL Database

1. Open Laragon
2. Click "Start All" (starts Apache + MySQL)
3. Right-click on MySQL → Click "MySQL Client"
4. Run:

```sql
source backend/database/schema_mysql.sql
```

The active fleet schema is `fleet_management_schema.sql`. Older, different SQL schema versions are kept under `database/legacy` and `backend/database/legacy`.

---

## Running Everything

### Using the Launcher (Easiest)

```bash
laragon-launcher.bat
```

Menu options:
- `[1]` - Complete setup
- `[2]` - Start all services
- `[3]` - FastAPI only
- `[4]` - Dashboard only
- `[5]` - Virtual host setup
- `[6]` - Open in browser
- `[7]` - MySQL client
- `[8]` - Exit

### Manual Start

**Terminal 1 - FastAPI Backend:**
```bash
python -m uvicorn backend.main:app --reload --port 8000
```

**Terminal 2 - HTML Dashboard:**
```bash
node server.js
```

Then start Laragon services separately.

---

## Access Points

Once everything is running:

| Service | URL | Purpose |
|---------|-----|---------|
| **Laragon App** | http://tracking-system.local | Full app through Laragon |
| **HTML Dashboard** | http://localhost:3000 | Dashboard server |
| **FastAPI Backend** | http://localhost:8000 | REST API |
| **API Docs** | http://localhost:8000/docs | Swagger UI |
| **Laragon Menu** | http://localhost | Laragon control panel |
| **phpMyAdmin** | http://localhost/phpmyadmin | MySQL management |

---

## Project Structure in Laragon

```
C:\laragon\www\tracking system final code\
├── backend/
│   ├── main.py              (FastAPI app)
│   ├── database.py          (MySQL connection)
│   ├── models.py            (SQLAlchemy models)
│   ├── schemas.py           (Pydantic schemas)
│   ├── requirements.txt      (Python dependencies)
│   ├── .env                 (Configuration)
│   └── database/
│       └── schema_mysql.sql (Database schema)
├── frontend/                (React app)
├── dashboard.html           (HTML dashboard)
├── server.js                (Node.js server)
├── run-all.bat              (Start all services)
├── setup-laragon.bat        (Setup Laragon)
├── laragon-launcher.bat     (Interactive launcher)
└── package.json             (Dependencies)
```

---

## Features

✅ **Laragon Integration**
- Virtual host setup
- Hosts file configuration
- Easy service management

✅ **Multi-Service Support**
- HTML Dashboard (Node.js)
- FastAPI Backend
- MySQL Database
- Apache Web Server

✅ **Interactive Launcher**
- Menu-driven interface
- One-click setup
- Service management

✅ **Cross-Platform Scripts**
- Windows batch scripts
- Automatic detection
- Error handling

---

## Troubleshooting

### MySQL Connection Error

```
[ERROR] Can't connect to MySQL server
```

**Solution:**
1. Open Laragon
2. Click "Start All" (turn on MySQL)
3. Wait 5 seconds for MySQL to fully start
4. Try again

### Port Already in Use

```
ERROR: Address already in use (':8000')
```

**Solution:** Change port in commands:
```bash
# Use port 8001 instead
python -m uvicorn backend.main:app --port 8001
```

### Virtual Host Not Working

```
http://tracking-system.local doesn't work
```

**Solution:**
1. Check hosts file: `C:\Windows\System32\drivers\etc\hosts`
2. Verify VHost config: `C:\laragon\etc\apache2\sites-enabled\`
3. Restart Laragon Apache

### Python/Node Not Found

```
'python' is not recognized
'node' is not recognized
```

**Solution:**
- Add Python to PATH: Python installer option during setup
- Add Node.js to PATH: Node installer option during setup
- Or use full paths in commands

---

## Environment Configuration

Edit `backend/.env` to customize:

```ini
# Database
DB_USER=root
DB_PASSWORD=
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=tracking_system

# FastAPI
FASTAPI_ENV=development
DEBUG=True
```

---

## Next Steps

1. ✅ Run `laragon-launcher.bat`
2. ✅ Select option `[1]` for complete setup
3. ✅ Start Laragon (click "Start All")
4. ✅ Run option `[2]` to start all services
5. ✅ Access at http://localhost:3000

---

## Command Reference

```bash
# Setup
.\laragon-launcher.bat              # Interactive setup

# Start all services
.\run-all.bat                       # Starts FastAPI + Dashboard

# Start individual services
python -m uvicorn backend.main:app --reload --port 8000
node server.js

# MySQL
mysql -u root -h 127.0.0.1          # Open MySQL client
source backend/database/schema_mysql.sql

# Python environment
python -m venv venv                 # Create virtual environment
venv\Scripts\activate.bat           # Activate (Windows)
source venv/bin/activate            # Activate (Linux/Mac)
pip install -r backend/requirements.txt
```

---

## Support

For issues:
1. Check logs: `C:\laragon\logs\`
2. Verify Laragon is running
3. Check MySQL is accessible
4. Review `.env` configuration
5. Check Python/Node installations

---

**Ready to run! Execute `laragon-launcher.bat` now!** 🚀
