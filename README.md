# Concept

**Concept** is an offline-ready collaborative workspace that combines **Markdown Notes** (with `[[Wiki Backlinks]]`), **Hand-Drawn Canvases**, and **Structured Diagrams** (draw.io compatible) in a single installable Progressive Web App (PWA).

- **Backend**: Express + WebSocket (`ws`) + SQLite (`better-sqlite3`)
- **Frontend**: React + Vite + Tailwind CSS + Workbox PWA
- **Access Control**: Invite / request-approval model managed exclusively by the **Local Admin**

---

## Features

- **Preview-First Editing**: Notes, canvases, and diagrams open cleanly in reading mode with a one-click edit toggle, auto-save, and live sync over WebSockets.
- **Workspaces, Folders & Metadata**: Multi-workspace explorer sorted alphabetically, nested drag-and-drop folders, categories, tags, custom note text size, full-screen mode, and document properties.
- **Offline Support**: Installable PWA with IndexedDB caching and queued offline edits that sync automatically once reconnected.
- **Flexible Sharing**: Public or private share links with optional passcodes, expiration dates, and read-only or edit permissions.
- **Local Admin User Management**: Only the single Local Admin account can create, edit, suspend, delete, or reset passwords for users and approve or reject account requests.

---

## Prerequisites

- **For Docker deployment**: Docker Engine 24+ and Docker Compose v2+
- **For Node.js deployment**: Node.js 22+ and npm (plus build tools for `better-sqlite3`: `python3`, `make`, `g++`)

---

## Environment Variables

Copy `.env.example` to `.env` and configure as needed:

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | Port the HTTP and WebSocket server listens on. |
| `APP_URL` | — | Public URL where Concept is hosted (e.g. `https://concept.example.com`). |
| `DATABASE_PATH` | `./data/kerno.db` | Path to the SQLite database file. Set to `/app/data/concept.db` in Docker. |
| `ADMIN_USERNAME` | — | Optional. Username for the environment-locked Local Admin account. |
| `ADMIN_PASSWORD` | — | Optional. Password for the environment-locked Local Admin account. |
| `COOKIE_SECURE` | `true` | Controls the `Secure` attribute on login session cookies. When `true`, browsers only send the cookie over HTTPS (required for production & cross-site frames). Set `false` **only** when accessing Concept directly over plain HTTP on localhost or a private LAN. |

> **Never commit `.env` or real credentials to source control.**

---

## Local Admin & User Management

Self-registration is disabled. New users can submit an **Account Request** on the sign-in screen, or the Local Admin can add accounts directly.

There are two ways to configure the **Local Admin**:

1. **Environment-Configured (Recommended for Production / Docker)**  
   Set both `ADMIN_USERNAME` and `ADMIN_PASSWORD` in `.env` or your container environment.  
   - The server creates or updates that account on startup and marks it as the **sole Local Admin**.
   - Its password is managed exclusively via environment variables.
2. **First-Run Setup (When Env Vars Are Blank)**  
   Open Concept in your browser before any admin exists. You will see the **Initial Local Admin Setup** screen to claim the single Local Admin account.

**Access Rules**:
- **Only the Local Admin** can open **Options → Admin** and call user-management endpoints.
- Even if another user is assigned the `Admin` role, they cannot create, edit, suspend, delete, reset passwords, or approve account requests.
- The Local Admin account cannot be demoted, suspended, or deleted from the UI or API.
- Resetting a user's password or suspending their account immediately revokes their active sessions.

---

## Deploying with Docker (Recommended)

### Quick Start with Docker Compose

1. Clone or copy the project to your server.
2. Create your `.env` file:
   ```bash
   cp .env.example .env
   ```
   Edit `.env` to set `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `APP_URL`, and (if testing locally over plain HTTP) `COOKIE_SECURE=false`.
3. Create the persistent data directory (writable by container UID `1000` / `node`):
   ```bash
   mkdir -p ./data
   chown -R 1000:1000 ./data
   ```
4. Build and start the container:
   ```bash
   docker compose up -d --build
   ```
5. Verify the container is healthy:
   ```bash
   docker compose ps
   curl http://localhost:3000/api/auth/status
   ```
6. Open `http://localhost:3000` (or your configured HTTPS domain).

### Standalone Docker Build & Run

If you prefer `docker` directly without Compose:

```bash
# Build the production image
docker build -t concept:latest .

# Create a persistent volume
docker volume create concept-data

# Run Concept
docker run -d \
  --name concept \
  --restart unless-stopped \
  -p 3000:3000 \
  -e NODE_ENV=production \
  -e DATABASE_PATH=/app/data/concept.db \
  -e ADMIN_USERNAME=admin \
  -e ADMIN_PASSWORD='change-this-strong-password' \
  -e COOKIE_SECURE=true \
  -v concept-data:/app/data \
  concept:latest
```

### Backups & Upgrades (Docker)

- **Backup**: SQLite runs in WAL mode. Back up safely by stopping the container briefly:
  ```bash
  docker compose stop concept
  tar -czf concept-backup-$(date +%F).tar.gz ./data
  docker compose start concept
  ```
- **Upgrade**:
  ```bash
  git pull
  docker compose up -d --build
  ```

---

## Deploying Directly with Node.js

1. Install dependencies:
   ```bash
   npm ci
   ```
2. Configure environment variables (`.env` or shell exports):
   ```bash
   cp .env.example .env
   ```
3. Build the production frontend:
   ```bash
   npm run build
   ```
4. Start the production server:
   ```bash
   NODE_ENV=production DATABASE_PATH=./data/concept.db ./node_modules/.bin/tsx server.ts
   ```
5. Run as a managed service (e.g., `systemd` or `pm2`):
   ```bash
   # Example with pm2
   NODE_ENV=production DATABASE_PATH=./data/concept.db \
     pm2 start ./node_modules/.bin/tsx --name concept -- server.ts
   pm2 save
   ```

### Local Development

```bash
npm install
npm run dev
```

The dev server starts on `http://localhost:3000` with Vite middleware and live SQLite persistence.

---

## Reverse Proxy & HTTPS (Required for PWA & Secure Cookies)

PWA installation, offline service workers, and `COOKIE_SECURE=true` require **HTTPS** in production. Forward both standard HTTP and **WebSocket (`/ws`)** upgrade headers to port `3000`.

### Caddy Example

```caddyfile
concept.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

### Nginx Example

```nginx
server {
    listen 443 ssl http2;
    server_name concept.example.com;

    # ssl_certificate /etc/letsencrypt/live/concept.example.com/fullchain.pem;
    # ssl_certificate_key /etc/letsencrypt/live/concept.example.com/privkey.pem;

    client_max_body_size 10m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

---

## Troubleshooting

- **Cannot stay logged in over HTTP (`http://192.168.x.x:3000`)**: Browsers block `Secure; SameSite=None` cookies on plain HTTP. Either place Concept behind HTTPS (recommended) or temporarily set `COOKIE_SECURE=false` for private LAN testing.
- **SQLite permission error in Docker**: Ensure the host `./data` directory is owned by UID/GID `1000:1000` (`chown -R 1000:1000 ./data`).
- **Admin option missing**: Only the single Local Admin account sees **Options → Admin**. Verify you are signed in with the `ADMIN_USERNAME` account (or the initial account claimed during first-run setup).
- **WebSocket sync disconnects**: Confirm your reverse proxy passes `Upgrade` and `Connection "upgrade"` headers on `/ws`.
