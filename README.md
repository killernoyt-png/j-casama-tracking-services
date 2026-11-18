# Tracking System with Laragon Integration

A fleet management dashboard with a Next.js frontend, PHP API backend, and MySQL database.

## Online J. Casama Tracking Services

The current production dashboard is a static Next.js export hosted on Firebase at
`https://trucking-system--jcasama-ts.web.app`. Live ESP32 telemetry, destination
configuration, and fleet records use Firebase Realtime Database in
`asia-southeast1`; the production path does not require Laragon, MySQL, PHP, a
Cloudflare tunnel, or a computer left online.

Build and deploy with:

```bash
cd frontend
npm run build
cd ..
npx firebase-tools@latest deploy --only database,hosting --project trucking-system--jcasama-ts
```

The requested portal credentials remain `admin` / `1234`. This is a lightweight
browser-side gate for the static site, not strong production authentication.
The older Laragon/PHP/MySQL stack remains in this repository for local and legacy
use.

## ⚡ Quick Start (Windows)

```bash
# 1. Import backend/database/schema_mysql.sql into Laragon MySQL once.
# 2. Start Laragon. Its autorun hook starts this project and opens the dashboard
#    when Next.js is ready. Or double-click laragon-launcher.bat manually.
#    Run `laragon-launcher.bat menu` for utility options.
laragon-launcher.bat
```

**Access:**
- Dashboard: http://localhost:3000/dashboard
- PHP API: http://localhost:8000/api/health
- Laragon App: http://tracking-system.local (after configuring the supplied vhost)

## Project Structure

```
tracking-system/
├── frontend/          # Next.js React application
│   ├── app/          # Next.js app directory
│   ├── public/       # Static assets
│   └── package.json
├── backend/          # PHP API Server
│   ├── api/          # API endpoints
│   ├── config/       # Configuration files
│   ├── database/     # Database migrations & seeds
│   ├── models/       # Data models
│   └── index.php     # Entry point
└── package.json      # Root package
```

## Tech Stack

### ESP32 GPS Firmware
- Uses an A7670C SIM module (TinyGSM A7672X-compatible profile) for HTTPS telemetry and destination updates. Wi-Fi is disabled; SMS alerts remain a separate SIM service.
- The PHP API stores the latest device location, route, speed, and satellites in MySQL. Cellular tracking requires a publicly reachable HTTPS API host, a SIM data plan, and the correct carrier APN.
- Configure `TRACKER_SERVER_HOST`, `TRACKER_DEVICE_API_TOKEN`, and (if needed) `TRACKER_CELLULAR_APN` in the ignored `firmware_secrets.h` file before uploading. A local/LAN IP is not reachable over cellular data; use the restricted device tunnel to relay tracker requests to a local API.

### Frontend
- **Next.js** with TypeScript
- **React** 18+
- **Tailwind CSS** for styling
- **ESLint** for code quality

### Backend
- **PHP** 7.4+
- **MySQL** via Laragon
- **RESTful API** architecture

## Getting Started

### Prerequisites
- Node.js 18+ and npm
- PHP 7.4+
- MySQL 8+ via Laragon

### Installation

```bash
# Install dependencies
npm run setup

# Frontend
cd frontend
npm run dev

# Backend
php -S 0.0.0.0:8000 -t backend backend/index.php
```

## API Endpoints

Base URL: `http://localhost:8000/api`

### Tracking Items
- `GET /api/items` - Get all tracking items
- `POST /api/items` - Create new item
- `GET /api/items/{id}` - Get specific item
- `PUT /api/items/{id}` - Update item
- `DELETE /api/items/{id}` - Delete item

## Database Setup

Run `backend/database/schema_mysql.sql` in Laragon MySQL to create the `tracking_system` database used by the PHP API. The separate `fleet_management_schema.sql` creates `fleet_management_system`; it is not the database used by the current dashboard API.

## VPS Deployment

The Docker Compose deployment runs MySQL, PHP, and Next.js privately, with Caddy providing HTTPS and dashboard login. Only ports 80 and 443 are published. Point the domain's DNS A record at the VPS and allow inbound TCP ports 80 and 443 in its firewall; do not expose MySQL or the application containers.

1. Install Docker Engine and the Docker Compose plugin on the VPS. Copy this repository to the server.
2. Create `.env` from `.env.example`. Set `DOMAIN`, `ADMIN_USER`, `ADMIN_PASSWORD_HASH`, `DB_ROOT_PASSWORD`, `DB_PASSWORD`, and `DEVICE_API_TOKEN`. Generate the token with `openssl rand -hex 32`. Generate the dashboard password hash with `docker run --rm -it caddy:2 caddy hash-password`; store it as a single-quoted `.env` value so its `$` characters remain intact.
3. Start services with `docker compose up -d --build`. Caddy obtains and renews HTTPS certificates when DNS points to the VPS and ports 80/443 are reachable.
4. Open `https://<your-domain>/dashboard` and sign in with `ADMIN_USER` and the password used to create the hash.
5. For cellular tracking, configure `TRACKER_SERVER_HOST` and `TRACKER_DEVICE_API_TOKEN` in the ignored ESP32 `firmware_secrets.h` file. To keep the dashboard and database on your local laptop, use the restricted tunnel instructions below; cellular devices cannot reach private LAN addresses directly.

### Temporary Cellular Tunnel (Development Only)

The ESP32 uses SIM data while the dashboard and MySQL remain on the laptop. Wi-Fi is disabled in the firmware. `start-device-api-tunnel.bat` starts a separate loopback-only PHP API on port 8001 and a Cloudflare Quick Tunnel to that API. Only token-protected device telemetry uploads and destination reads are allowed through this tunnel; the dashboard and general tracking API remain local.

Quick Tunnel hostnames are temporary and change when the tunnel restarts. Keep the tunnel window open, copy its `trycloudflare.com` hostname into the local-only `firmware/gps_display_esp32/GPS_Display_ESP32/firmware_secrets.h` file, and copy the same random value from `backend/.device-api-token` into that header's `TRACKER_DEVICE_API_TOKEN` define. Define `TRACKER_SERVER_HOST` as the hostname only, with no `https://`. Then compile and upload the sketch. The tunnel requires outbound internet access and has no uptime guarantee; use a named tunnel and domain for production. Never commit or share the ignored token/header files.

The cellular-only firmware does not store Wi-Fi credentials. The server currently uses one bearer token for all trackers. Keep `.env` private; if the token is exposed, rotate it and re-upload every tracker. Physical access to a tracker can expose its stored token. Back up the `mysql_data` Docker volume regularly. Stop services without deleting database files with `docker compose down` (do not add `-v`).

## Environment Variables

### Frontend (.env.local)
```
NEXT_PUBLIC_API_URL=http://localhost:8000
```

### Backend (environment)
```
DB_HOST=localhost
DB_PORT=3306
DB_NAME=tracking_system
DB_USER=root
DB_PASSWORD=
```

## Development

```bash
# Start frontend development server
npm run dev:frontend

# Start backend PHP server
cd backend
php -S 0.0.0.0:8000
```

## License
ISC
