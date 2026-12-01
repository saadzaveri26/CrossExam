# Deploying CrossExam on AWS Lightsail

CrossExam runs as a single Docker web service behind Caddy for automatic Let's Encrypt HTTPS and WebSocket (`/ws`) proxying.

## Environment Variables (`.env`)

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `10000` | HTTP port bound by Uvicorn inside the container |
| `DATABASE_URL` | `sqlite:////data/crossexam.db` | SQLite path (persisted on `/srv/crossexam-data` on the host) |
| `APP_DOMAIN` | `localhost` | Domain served by Caddy (e.g. `<static-ip>.sslip.io` or your custom domain) |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Set to `https://<APP_DOMAIN>` in production |
| `DEMO_MODE` | `false` | Enables public demo banner, startup seed, and `/api/demo/reset` |
| `DEMO_ADMIN_TOKEN` | _(unset)_ | Secret token required in `X-Demo-Admin-Token` for `POST /api/demo/reset` |
| `ENABLE_SIMULATION_CACHE` | `true` | Deterministic fallback when offline or unkeyed |
| `GEMINI_API_KEY` | _(unset)_ | Optional Gemini free-tier key |
| `GROQ_API_KEY` | _(unset)_ | Optional Groq free-tier fallback key |

## Provision & Deploy via AWS CLI

1. **Create a 2 GB RAM Ubuntu 24.04 Lightsail instance** (`small_3_0` / $10–$12/mo), attach a **Static IP**, and open firewall ports `22`, `80`, and `443`.
2. **Point a free domain** (or custom domain) at `<STATIC_IP>`:
   - Free automatic DNS: `<STATIC_IP>.sslip.io` (resolves to `<STATIC_IP>` with no DNS setup).
3. **On the VM**:
   ```bash
   sudo apt-get update && sudo apt-get install -y docker.io docker-compose-v2 git
   sudo mkdir -p /srv/crossexam-data
   git clone https://github.com/saadzaveri26/CrossExam.git /opt/crossexam
   cd /opt/crossexam
   ```
4. **Create `/opt/crossexam/.env`**:
   ```env
   APP_DOMAIN=<STATIC_IP>.sslip.io
   CORS_ORIGINS=https://<STATIC_IP>.sslip.io
   DEMO_MODE=true
   DEMO_ADMIN_TOKEN=<random-secret>
   ENABLE_SIMULATION_CACHE=true
   ```
5. **Start the stack**:
   ```bash
   sudo docker compose up -d --build
   ```
   Caddy provisions TLS via Let's Encrypt automatically and proxies `/`, `/api`, `/ws`, and `/health` to `crossexam:10000`.

## Backup & Redeploy

- **Backup SQLite**: `sudo cp /srv/crossexam-data/crossexam.db /srv/crossexam-data/crossexam.db.bak`
- **Redeploy latest `main`**:
  ```bash
  cd /opt/crossexam && sudo git pull origin main && sudo docker compose up -d --build
  ```
