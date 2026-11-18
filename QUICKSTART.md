# 🚀 Quick Start Guide - Tracking System

Get the tracking system up and running in 5 minutes with Laragon!

## ⚡ Super Quick Start (Windows)

```bash
# Just double-click this file:
laragon-launcher.bat

# Select [1] for first-time setup
# Then select [2] to start all services
```

**Done!** Visit:
- 🎨 Dashboard: http://localhost:3000
- ⚡ FastAPI: http://localhost:8000/docs

---

## Prerequisites Checklist

- [ ] Laragon installed (https://laragon.org/)
- [ ] Node.js installed
- [ ] Python 3.9+ installed
- [ ] MySQL (included with Laragon)

## Complete Setup Steps

### Step 1: Install Dependencies

```bash
# Install Python dependencies
pip install -r backend/requirements.txt

# Install Node dependencies
npm install
cd frontend && npm install
```

### Step 2: Create the Database

1. **Start Laragon** - Click "Start All" button
2. **Open MySQL Client** - Right-click MySQL in Laragon menu
3. **Run the schema:**
```sql
source backend/database/schema_mysql.sql
```

Or run the setup script:
```bash
setup-laragon.bat
```

### Step 3: Start All Services
```bash
# Option A: Using the interactive launcher (EASIEST)
laragon-launcher.bat
# Then select option [2]

# Option B: Start all services manually
run-all.bat

# Option C: Start services individually
# Terminal 1:
python -m uvicorn backend.main:app --reload --port 8000

# Terminal 2:
node server.js

# Terminal 3 (Optional - Laragon):
# Start Laragon and click "Start All"
```

### Step 4: Open in Browser

Visit:
- **Dashboard**: http://localhost:3000
- **FastAPI API**: http://localhost:8000
- **API Documentation**: http://localhost:8000/docs
- **Laragon App**: http://tracking-system.local (requires vhost setup)

## You're Done! 🎉

The tracking system is now running with:
- ✅ HTML Dashboard on port 3000
- ✅ FastAPI Backend on port 8000
- ✅ MySQL Database in Laragon
- ✅ Full REST API with Swagger documentation

## Test It Out

1. **Open Dashboard**: Go to http://localhost:3000
2. **Add an Item**: Fill the form and click "Add Item"
3. **View List**: See all items in the list below
4. **Edit Item**: Click "Edit" to modify
5. **Delete Item**: Click "Delete" to remove
6. **Check Stats**: View statistics at top

## Common Issues

| Issue | Solution |
|-------|----------|
| Port 8000 already in use | Change to `--port 8001` in FastAPI command |
| MySQL connection failed | Start Laragon → Click "Start All" |
| Virtual host not working | Add to hosts file: `127.0.0.1 tracking-system.local` |
| Port 3000 in use | Change in `server.js` or use `--port 3001` |
| Python/Node not found | Add to system PATH and restart terminal |

## Service Status

Check if services are running:

```bash
# FastAPI health check
curl http://localhost:8000/health

# Dashboard running
curl http://localhost:3000

# MySQL connection
mysql -u root -h 127.0.0.1
```

## For More Details

- 📖 [Full Laragon Integration Guide](LARAGON_INTEGRATION.md)
- 🔧 [FastAPI Setup Guide](LARAGON_SETUP.md)
- 🗄️ [Database Schema](backend/database/schema_mysql.sql)
- 📚 [API Documentation](http://localhost:8000/docs)

## Quick Reference

For detailed setup instructions, see [SETUP.md](./SETUP.md)

## Project Structure

```
tracking-system/
├── frontend/          # React Next.js app
├── backend/          # PHP API
└── README.md
```

Happy tracking! 📊
