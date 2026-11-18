# Laragon + FastAPI + MySQL Setup Guide

## Prerequisites
- Laragon installed on your system
- Python 3.9+ installed
- pip package manager

## Step 1: Start Laragon

1. Open Laragon application
2. Click "Start All" to start Apache and MySQL
3. Verify MySQL is running (you should see green indicators)
4. Default credentials:
   - Username: `root`
   - Password: (empty)
   - Host: `127.0.0.1`
   - Port: `3306`

## Step 2: Create MySQL Database

1. Open Laragon's MySQL client:
   - In Laragon, right-click on MySQL → Click "MySQL Client"
   - Or use HeidiSQL/phpMyAdmin through Laragon

2. Run the SQL script to create the database:
   ```bash
   # Open MySQL client and run:
   source backend/database/schema_mysql.sql
   ```

   Or manually:
   ```sql
   CREATE DATABASE IF NOT EXISTS tracking_system;
   USE tracking_system;
   -- (run the rest of the schema_mysql.sql file)
   ```

## Step 3: Install Python Dependencies

Open PowerShell/Command Prompt and navigate to the project root:

```bash
cd "c:\tracking system.html\tracking-system"

# Create virtual environment (optional but recommended)
python -m venv venv
venv\Scripts\Activate.ps1

# Install FastAPI dependencies
pip install -r backend/requirements.txt
```

## Step 4: Configure Database Connection

The `.env` file is already configured for Laragon defaults:
- DB_USER: root
- DB_PASSWORD: (empty)
- DB_HOST: 127.0.0.1
- DB_PORT: 3306

If your Laragon MySQL uses different credentials, update `backend/.env`

## Step 5: Run FastAPI Server

```bash
# From project root
python -m uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000
```

The API will be available at: **http://localhost:8000**

## API Documentation

Once the FastAPI server is running, visit:
- **Swagger UI**: http://localhost:8000/docs
- **ReDoc**: http://localhost:8000/redoc
- **API Health**: http://localhost:8000/health

## Available Endpoints

### Items Management
- `GET /api/items` - List all items (with filters)
- `GET /api/items/{item_id}` - Get specific item
- `POST /api/items` - Create new item
- `PUT /api/items/{item_id}` - Update item
- `DELETE /api/items/{item_id}` - Delete item

### Statistics
- `GET /api/stats` - Get system statistics

### Health Check
- `GET /health` - Check API status

## Connect Frontend to FastAPI

Update your frontend's API configuration in `lib/api.ts`:

```typescript
const API_BASE_URL = 'http://localhost:8000/api';

export async function getItems() {
  const response = await fetch(`${API_BASE_URL}/items`);
  return response.json();
}

export async function createItem(item: any) {
  const response = await fetch(`${API_BASE_URL}/items`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(item),
  });
  return response.json();
}
```

## Troubleshooting

### MySQL Connection Error
- Ensure Laragon MySQL is running (green indicator in Laragon)
- Check credentials in `backend/.env`
- Verify port 3306 is not blocked

### Database Not Found
- Run `source backend/database/schema_mysql.sql` in MySQL client
- Or run SQL script through phpMyAdmin in Laragon

### FastAPI Port Already in Use
- Change port in the command: `--port 8001` (instead of 8000)
- Or kill the process using port 8000

### Permission Denied (Execution)
- If using Windows PowerShell:
  ```powershell
  Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
  ```

## Running Everything Together

### Terminal 1 - HTML Dashboard
```bash
npm run dashboard
# Runs on http://localhost:3000
```

### Terminal 2 - FastAPI Backend
```bash
python -m uvicorn backend.main:app --reload --port 8000
# Runs on http://localhost:8000
```

### Terminal 3 - React Frontend (Optional)
```bash
npm run dev:frontend
# Runs on http://localhost:3001
```

### Laragon Services
- Keep Laragon running with Apache + MySQL started
- Access phpMyAdmin at: http://localhost/phpmyadmin

## Database Diagram

```
tracking_items (Main table)
├── id (INT, Primary Key)
├── title (VARCHAR)
├── description (LONGTEXT)
├── status (ENUM: pending, in_progress, completed, cancelled)
├── priority (ENUM: low, medium, high, urgent)
├── created_at (TIMESTAMP)
└── updated_at (TIMESTAMP)

activity_log (Audit trail)
├── id (INT, Primary Key)
├── item_id (Foreign Key → tracking_items.id)
├── action (VARCHAR)
├── old_value (LONGTEXT)
├── new_value (LONGTEXT)
└── created_at (TIMESTAMP)

users (For future authentication)
├── id (INT, Primary Key)
├── username (VARCHAR, Unique)
├── email (VARCHAR, Unique)
├── password_hash (VARCHAR)
├── created_at (TIMESTAMP)
└── updated_at (TIMESTAMP)
```

## Next Steps

1. Test API endpoints using Swagger UI at http://localhost:8000/docs
2. Connect frontend to the FastAPI backend
3. Add authentication (JWT tokens)
4. Deploy to production environment
