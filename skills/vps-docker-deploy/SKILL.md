---
name: vps-docker-deploy
description: Deploy any Node.js / MERN app to a plain Linux VPS with Docker Compose, automatic HTTPS (Traefik or Caddy), MongoDB with scheduled off-box backups, zero-downtime updates and a locked-down firewall. Use when the user says "deploy to my VPS", "dockerize this app", "set up HTTPS on my server", "back up Mongo", "zero-downtime deploy", "harden my server", or moves off a PaaS (Heroku, Render, Railway, Atlas) to their own box.
---

# VPS Docker Deploy

Ship a Node/MERN app to a single Linux VPS (Ubuntu 22.04/24.04 or Debian 12) the boring, repeatable way: one `compose.yaml`, a reverse proxy that owns TLS, the database on a private network, and backups that leave the machine.

## Before you start — ask or detect

1. **Shape of the app**: API only, SPA + API, or SSR (Next.js)? Monorepo? Which port does each service listen on?
2. **Domain**: Is DNS pointed at the VPS yet (`A`/`AAAA` record)? Behind Cloudflare proxy (orange cloud) or direct?
3. **Database**: fresh MongoDB in a container, or migrate from Atlas (`mongodump --uri` → `mongorestore`)?
4. **Uploads**: local volume, or S3-compatible object storage? Never keep uploads inside the image.
5. **Proxy**: default to **Caddy** for 1–3 apps (smallest config); use **Traefik** when many apps share one box and you want label-based routing.

## Workflow

### 1. Harden the server (once)
```bash
adduser deploy && usermod -aG sudo deploy        # never deploy as root
# copy your SSH key, then in /etc/ssh/sshd_config:
#   PasswordAuthentication no   PermitRootLogin no
ufw default deny incoming && ufw default allow outgoing
ufw allow OpenSSH && ufw allow 80,443/tcp && ufw enable
apt install -y unattended-upgrades fail2ban
curl -fsSL https://get.docker.com | sh && usermod -aG docker deploy
```
**Docker bypasses UFW** for published ports. Never `ports: "27017:27017"` on the database — keep it on an internal network with no `ports:` at all. If something must publish, bind to `127.0.0.1:PORT:PORT`.

### 2. Dockerfile (multi-stage, non-root)
```dockerfile
FROM node:22-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev

FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build --if-present

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --retries=5 CMD wget -qO- http://127.0.0.1:3000/healthz || exit 1
CMD ["node", "server.js"]
```
Add a `.dockerignore` (`node_modules`, `.git`, `.env*`, `dist`, logs). The app must expose `GET /healthz` that checks the DB connection and returns 200 fast.

### 3. compose.yaml
See [references/compose-templates.md](references/compose-templates.md) for full Caddy and Traefik variants. Key rules:
- `restart: unless-stopped` on every service.
- `env_file: .env` (chmod 600, never committed). Commit `.env.example` instead.
- MongoDB: named volume, auth enabled (`MONGO_INITDB_ROOT_USERNAME/PASSWORD`), app connects with a least-privilege user, `internal` network only.
- `depends_on: { mongo: { condition: service_healthy } }`.
- Log rotation: `logging: { driver: json-file, options: { max-size: "10m", max-file: "5" } }` — full disks kill more VPSes than traffic does.

### 4. HTTPS
- **Caddy**: `app.example.com { reverse_proxy api:3000 }` — certificates are automatic.
- **Traefik**: ACME HTTP-01 resolver + router labels per service.
- Behind Cloudflare proxy: set SSL mode to **Full (strict)**, otherwise you get redirect loops.
- Trust the proxy in Express: `app.set('trust proxy', 1)` so `req.ip` and secure cookies work.

### 5. Zero-downtime updates
Build images in CI (GitHub Actions → GHCR), tag with the git SHA, then on the server:
```bash
docker compose pull api
docker compose up -d --no-deps --wait api    # waits for healthcheck
```
For true zero-downtime run two replicas (`deploy.replicas: 2` or `api-blue`/`api-green`) behind the proxy, and make the app handle `SIGTERM`: stop accepting, finish in-flight requests, close the DB, exit. Keep the previous tag so rollback is `IMAGE_TAG=<old> docker compose up -d api`.

### 6. Backups (must leave the box)
Nightly `mongodump --archive --gzip` from a sidecar or cron, then push to S3/B2/R2 with `rclone`, keep 7 daily + 4 weekly. See [references/mongo-backups.md](references/mongo-backups.md). **A backup you have never restored is not a backup** — do a restore drill into a scratch container after setup.

### 7. Verify
```bash
docker compose ps                      # all healthy
curl -I https://app.example.com/healthz
docker compose logs --tail=100 api
ss -tlnp                               # only 22, 80, 443 listening publicly
```

## Common failures
| Symptom | Likely cause |
|---|---|
| ACME / certificate errors | DNS not pointed yet, port 80 blocked, or Cloudflare proxy on during HTTP-01 |
| 502 from proxy | Wrong container port, app bound to `127.0.0.1` instead of `0.0.0.0`, or not on the same network |
| Everyone logged out after deploy | JWT/session secret regenerated per build — load it from `.env` |
| Uploads vanish after redeploy | Files written inside the container — mount a volume or use object storage |
| Disk full | Unrotated logs, dangling images (`docker system prune -af` on a schedule) |

## Output
Deliver: `Dockerfile`, `.dockerignore`, `compose.yaml`, proxy config, `.env.example`, a `deploy.sh` (or CI workflow), and a short runbook listing how to deploy, roll back and restore.
