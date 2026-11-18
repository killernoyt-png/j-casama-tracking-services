# Tracking System - Complete Setup Guide

This guide will help you set up and run the complete tracking system with frontend, backend, and database.

## Prerequisites

### 1. Node.js and npm
- Download from https://nodejs.org/ (LTS version recommended)
- Verify installation:
  ```bash
  node --version
  npm --version
  ```

### 2. PHP
- Download from https://www.php.net/downloads
- Install PHP 7.4 or higher
- Verify installation:
  ```bash
  php --version
  ```

### 3. PostgreSQL
- Download from https://www.postgresql.org/download/
- Install PostgreSQL 12 or higher
- Verify installation:
  ```bash
  psql --version
  ```

## Directory Structure

```
tracking-system/
├── frontend/              # Next.js React Application
│   ├── app/
│   │   ├── dashboard/    # Dashboard page
│   │   └── page.tsx      # Home page (redirects to dashboard)
│   ├── components/       # React components
│   ├── lib/             # Utilities and API client
│   ├── package.json
│   └── .env.example
├── backend/              # PHP API Server
│   ├── api/             # API endpoint handlers
│   ├── config/
│   │   ├── database.php # Database configuration
│   │   └── routes.php   # API routing
│   ├── database/
│   │   └── schema.sql   # Database schema
│   ├── models/
│   │   └── TrackingItem.php
│   ├── index.php        # Entry point
│   └── .env.example
├── README.md
├── SETUP.md
└── package.json
```

## Step-by-Step Setup

### Step 1: Create Database

1. Open PostgreSQL command line or pgAdmin
2. Create a new database:
   ```sql
   CREATE DATABASE tracking_db;
   ```

3. Connect to the database and run the schema:
   ```bash
   psql -U postgres -d tracking_db -f backend/database/schema.sql
   ```

   Or manually run the SQL commands in `backend/database/schema.sql`

### Step 2: Set Up Backend

1. Navigate to the backend folder:
   ```bash
   cd backend
   ```

2. Create environment file:
   ```bash
   copy .env.example .env
   ```

3. Edit `.env` with your database credentials:
   ```
   DB_HOST=localhost
   DB_PORT=5432
   DB_NAME=tracking_db
   DB_USER=postgres
   DB_PASSWORD=your_password
   ```

4. Start PHP development server:
   ```bash
   php -S localhost:8000
   ```

   The backend should now be running at `http://localhost:8000`

### Step 3: Set Up Frontend

1. In a new terminal, navigate to the frontend folder:
   ```bash
   cd frontend
   ```

2. Create environment file:
   ```bash
   copy .env.example .env.local
   ```

3. Install dependencies:
   ```bash
   npm install
   ```

4. Start development server:
   ```bash
   npm run dev
   ```

   The frontend should now be running at `http://localhost:3000`

### Step 4: Access the Application

Open your browser and go to: `http://localhost:3000`

You should see the Tracking System Dashboard. The dashboard should automatically connect to the backend API.

## Testing the Application

### 1. Create a Tracking Item
- Click "Create New Tracking Item"
- Enter a title (required)
- Add a description (optional)
- Select status and priority
- Click "Create Item"

### 2. Edit an Item
- Click the "Edit" button on any item
- Modify the fields
- Click "Update Item"

### 3. Delete an Item
- Click the "Delete" button on any item
- Confirm the deletion

### 4. View Statistics
- Statistics are displayed at the top of the dashboard
- Shows total items, breakdown by status, and breakdown by priority

## API Endpoints

The backend provides the following REST API endpoints:

### Base URL: `http://localhost:8000/api`

#### Items
- `GET /api/items` - Get all items
- `POST /api/items` - Create new item
- `GET /api/items/{id}` - Get specific item
- `PUT /api/items/{id}` - Update item
- `DELETE /api/items/{id}` - Delete item

#### Statistics
- `GET /api/stats` - Get statistics

#### Health
- `GET /api/health` - API health check

### Example Requests

#### Create Item
```bash
curl -X POST http://localhost:8000/api/items \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Setup project",
    "description": "Initialize tracking system",
    "status": "pending",
    "priority": "high"
  }'
```

#### Get All Items
```bash
curl http://localhost:8000/api/items
```

#### Update Item
```bash
curl -X PUT http://localhost:8000/api/items/1 \
  -H "Content-Type: application/json" \
  -d '{
    "status": "in_progress"
  }'
```

#### Delete Item
```bash
curl -X DELETE http://localhost:8000/api/items/1
```

## Troubleshooting

### Backend Connection Error
If you see "Backend API is not connected":
1. Ensure PHP server is running on port 8000
2. Check that the database is running
3. Verify database credentials in `backend/.env`
4. Check browser console for detailed error messages

### Database Connection Error
1. Verify PostgreSQL is installed and running
2. Check database name, user, and password
3. Ensure the database and table exist (run schema.sql)
4. Check PHP error logs

### Port Already in Use
If ports 3000 or 8000 are already in use:
- Change the port in the respective application
- Next.js: `npm run dev -- -p 3001`
- PHP: `php -S localhost:8001`

### CORS Errors
The backend includes CORS headers. If you still see CORS errors:
1. Check that the API URL is correct in `frontend/.env.local`
2. Ensure both frontend and backend servers are running
3. Check browser console for specific error details

## Production Deployment

### Frontend (Next.js)
```bash
cd frontend
npm run build
npm start
```

### Backend (PHP)
1. Deploy files to production server with PHP support
2. Update `.env` with production database credentials
3. Ensure HTTPS is configured
4. Set up proper error handling and logging

## Next Steps

1. **Add Authentication**: Implement user login and authorization
2. **Add Filtering**: Filter items by status, priority, or date range
3. **Add Pagination**: Handle large datasets efficiently
4. **Add Search**: Search for items by title or description
5. **Add Notifications**: Email or SMS notifications for item updates
6. **Add Attachments**: Allow users to upload files to items
7. **Add Comments**: Add commenting system to items

## Support

For issues or questions:
1. Check the troubleshooting section above
2. Review error messages in browser console and server logs
3. Verify all prerequisites are installed correctly
4. Ensure all environment variables are set correctly

## License

ISC
