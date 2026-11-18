# 🎯 Tracking System - Laragon Integration Complete!

## ✅ What's Been Set Up

Your tracking system is now fully integrated with Laragon with **3 easy ways to start**:

### Option 1: Interactive Wizard (EASIEST) ⭐
```bash
startup-wizard.bat
```
- Beautiful menu-driven interface
- Step-by-step guidance
- Automatic dependency installation
- Perfect for first-time setup

### Option 2: Direct Launcher
```bash
laragon-launcher.bat
```
- Quick access to all options
- Service management menu
- Database and config tools

### Option 3: Simple Script
```bash
run-all.bat
```
- Directly starts FastAPI + Dashboard
- Minimal setup needed
- Fastest for regular use

---

## 🚀 Quick Start (2 Minutes)

### First Time Only:
```bash
# Run the interactive wizard
startup-wizard.bat

# Select [1] FIRST TIME SETUP
# Follow the prompts
```

### Every Time After:
```bash
# Run the wizard
startup-wizard.bat

# Select [2] START ALL SERVICES
# Done!
```

---

## 🌐 Access Your Services

Once running, visit:

| Service | URL | Purpose |
|---------|-----|---------|
| **Dashboard** | http://localhost:3000 | Main tracking interface |
| **FastAPI API** | http://localhost:8000 | REST API backend |
| **Swagger UI** | http://localhost:8000/docs | Interactive API docs |
| **ReDoc** | http://localhost:8000/redoc | Alternative API docs |
| **Laragon App** | http://tracking-system.local | (after vhost setup) |
| **phpMyAdmin** | http://localhost/phpmyadmin | Database manager |

---

## 📁 Files Created for You

### Launcher Scripts (Pick ONE)
- **`startup-wizard.bat`** ⭐ - Interactive setup wizard with menus
- **`laragon-launcher.bat`** - Quick launcher with tool options
- **`run-all.bat`** - Simple script to start FastAPI + Dashboard
- **`setup-laragon.bat`** - Initial Laragon setup

### Backend (FastAPI + MySQL)
- **`backend/main.py`** - FastAPI application
- **`backend/database.py`** - MySQL connection setup
- **`backend/models.py`** - Database models
- **`backend/schemas.py`** - Data validation schemas
- **`backend/requirements.txt`** - Python dependencies
- **`backend/.env`** - Configuration file
- **`backend/database/schema_mysql.sql`** - Database schema

### Frontend
- **`dashboard.html`** - Standalone HTML dashboard
- **`server.js`** - Node.js server for dashboard

### Documentation
- **`LARAGON_INTEGRATION.md`** - Complete integration guide
- **`LARAGON_SETUP.md`** - FastAPI setup details
- **`QUICKSTART.md`** - Quick reference guide
- **`GET_STARTED.md`** - This file!

---

## 🎯 Typical Workflow

### Day 1 - Initial Setup
```bash
# Run the wizard
startup-wizard.bat

# Select [1] FIRST TIME SETUP
# Provide Laragon path (default: C:\laragon)
# Wait for dependencies to install
# Create MySQL database when prompted

# Takes about 5-10 minutes
```

### Day 2+ - Normal Use
```bash
# Open Laragon and click "Start All"
# Run the startup script
startup-wizard.bat

# Select [2] START ALL SERVICES
# Done! Services run in separate windows

# Takes about 30 seconds
```

---

## 🔧 How It Works

### Database Layer
- **MySQL** running on Laragon (port 3306)
- **Database**: `tracking_system`
- **Tables**: tracking_items, activity_log, users

### Backend Layer
- **FastAPI** running on port 8000
- **Full REST API** with automatic documentation
- **Automatic validation** with Pydantic
- **Database ORM** with SQLAlchemy

### Frontend Layer
- **HTML Dashboard** on port 3000
- **Localhost server** with Node.js
- **localStorage** for data persistence
- **Beautiful UI** with responsive design

### Integration with Laragon
- Virtual host: `tracking-system.local`
- Apache configuration included
- Easy path setup for www folder
- One-click service management

---

## 📊 Database Schema

```
tracking_system (MySQL Database)
│
├── tracking_items
│   ├── id (Primary Key)
│   ├── title (VARCHAR)
│   ├── description (LONGTEXT)
│   ├── status (ENUM: pending, in_progress, completed, cancelled)
│   ├── priority (ENUM: low, medium, high, urgent)
│   ├── created_at (TIMESTAMP)
│   └── updated_at (TIMESTAMP)
│
├── activity_log (Audit Trail)
│   ├── id (Primary Key)
│   ├── item_id (Foreign Key)
│   ├── action (VARCHAR)
│   ├── old_value (LONGTEXT)
│   ├── new_value (LONGTEXT)
│   └── created_at (TIMESTAMP)
│
└── users (Future Auth)
    ├── id (Primary Key)
    ├── username (VARCHAR, Unique)
    ├── email (VARCHAR, Unique)
    ├── password_hash (VARCHAR)
    ├── created_at (TIMESTAMP)
    └── updated_at (TIMESTAMP)
```

---

## 🔌 API Endpoints

```
GET    /health                    - Health check
GET    /                          - API info

ITEMS MANAGEMENT:
GET    /api/items                 - List all items
GET    /api/items?status=pending  - Filter by status
GET    /api/items?priority=high   - Filter by priority
GET    /api/items/{id}            - Get specific item
POST   /api/items                 - Create new item
PUT    /api/items/{id}            - Update item
DELETE /api/items/{id}            - Delete item

STATISTICS:
GET    /api/stats                 - System statistics
```

### Example Requests

**Get All Items:**
```bash
curl http://localhost:8000/api/items
```

**Create Item:**
```bash
curl -X POST http://localhost:8000/api/items \
  -H "Content-Type: application/json" \
  -d '{
    "title": "New Task",
    "description": "Task description",
    "status": "pending",
    "priority": "high"
  }'
```

**Get Statistics:**
```bash
curl http://localhost:8000/api/stats
```

---

## ⚙️ Configuration

Edit `backend/.env` to customize:

```ini
# Database Configuration
DB_USER=root              # MySQL username (default Laragon)
DB_PASSWORD=              # MySQL password (empty by default)
DB_HOST=127.0.0.1        # MySQL host
DB_PORT=3306             # MySQL port
DB_NAME=tracking_system  # Database name

# FastAPI Configuration
FASTAPI_ENV=development  # Environment
DEBUG=True              # Debug mode
```

---

## 🛠️ Troubleshooting

### "MySQL Connection Error"
**Problem:** Can't connect to database
**Solution:**
1. Open Laragon
2. Click "Start All" to start MySQL
3. Wait for green indicator
4. Try again

### "Port 8000 Already in Use"
**Problem:** FastAPI can't start
**Solution:**
```bash
# Use different port
python -m uvicorn backend.main:app --port 8001

# Or kill process using port 8000
netstat -ano | findstr :8000
taskkill /PID <PID> /F
```

### "Virtual Host Not Working"
**Problem:** http://tracking-system.local doesn't work
**Solution:**
1. Add to hosts file: `127.0.0.1 tracking-system.local`
   - File: `C:\Windows\System32\drivers\etc\hosts`
   - Requires admin
2. Add vhost config to Laragon
3. Restart Apache

### "Python/Node Not Found"
**Problem:** Command not recognized
**Solution:**
1. Install Python/Node to system PATH
2. Restart your terminal
3. Or use full path to executables

---

## 📚 Next Steps

1. **Run** `startup-wizard.bat`
2. **Select** option [1] for first-time setup
3. **Follow** the on-screen instructions
4. **Access** your dashboard at http://localhost:3000
5. **Start** creating tracking items!

---

## 🎓 Learning Resources

- [FastAPI Documentation](https://fastapi.tiangolo.com/)
- [Laragon Documentation](https://laragon.org/docs/)
- [MySQL Documentation](https://dev.mysql.com/doc/)
- [SQLAlchemy ORM](https://docs.sqlalchemy.org/)
- [Pydantic Validation](https://docs.pydantic.dev/)

---

## 📝 Key Files Reference

| File | Purpose | Edit When |
|------|---------|-----------|
| `backend/.env` | Configuration | Change DB credentials |
| `backend/main.py` | API endpoints | Add new routes |
| `backend/models.py` | Database models | Add new tables |
| `backend/database/schema_mysql.sql` | Database schema | Add new columns |
| `dashboard.html` | Dashboard UI | Modify UI/styling |
| `server.js` | Dashboard server | Change port |

---

## 🎉 You're All Set!

Everything is configured and ready to use. Just run:

```bash
startup-wizard.bat
```

And select **[1] FIRST TIME SETUP** on your first run, then **[2] START ALL SERVICES** on subsequent runs.

**Happy tracking!** ✨

---

**Need help?** Check:
- [LARAGON_INTEGRATION.md](LARAGON_INTEGRATION.md) - Detailed integration guide
- [LARAGON_SETUP.md](LARAGON_SETUP.md) - FastAPI setup details
- [QUICKSTART.md](QUICKSTART.md) - Quick reference
