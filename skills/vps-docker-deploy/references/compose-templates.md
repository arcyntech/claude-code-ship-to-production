# Compose templates

## A. Caddy + Node API + MongoDB

```yaml
# compose.yaml
name: myapp

services:
  caddy:
    image: caddy:2-alpine
    restart: unless-stopped
    ports: ["80:80", "443:443", "443:443/udp"]
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy_data:/data
      - caddy_config:/config
    networks: [web]

  api:
    image: ghcr.io/your-org/myapp-api:${IMAGE_TAG:-latest}
    restart: unless-stopped
    env_file: .env
    depends_on:
      mongo: { condition: service_healthy }
    volumes:
      - uploads:/app/uploads
    networks: [web, internal]
    logging: &logging
      driver: json-file
      options: { max-size: "10m", max-file: "5" }

  mongo:
    image: mongo:7
    restart: unless-stopped
    environment:
      MONGO_INITDB_ROOT_USERNAME: ${MONGO_ROOT_USER}
      MONGO_INITDB_ROOT_PASSWORD: ${MONGO_ROOT_PASSWORD}
    volumes:
      - mongo_data:/data/db
    healthcheck:
      test: ["CMD", "mongosh", "--quiet", "--eval", "db.adminCommand('ping')"]
      interval: 10s
      timeout: 5s
      retries: 10
    ulimits:
      nofile: { soft: 64000, hard: 64000 }
    networks: [internal]
    logging: *logging

volumes: { caddy_data: {}, caddy_config: {}, mongo_data: {}, uploads: {} }

networks:
  web: {}
  internal: { internal: true }
```

```caddy
# Caddyfile
app.example.com {
	encode zstd gzip
	reverse_proxy api:3000
	header {
		Strict-Transport-Security "max-age=31536000; includeSubDomains"
		X-Content-Type-Options nosniff
		Referrer-Policy strict-origin-when-cross-origin
	}
}

www.app.example.com {
	redir https://app.example.com{uri} permanent
}
```

SPA + API on one domain: serve the built SPA from Caddy (`root * /srv/web`, `try_files {path} /index.html`, `file_server`) and route `/api/*` with `handle /api/* { reverse_proxy api:3000 }`.

## B. Traefik (many apps on one box)

```yaml
services:
  traefik:
    image: traefik:v3.1
    restart: unless-stopped
    command:
      - --providers.docker=true
      - --providers.docker.exposedbydefault=false
      - --entrypoints.web.address=:80
      - --entrypoints.web.http.redirections.entrypoint.to=websecure
      - --entrypoints.websecure.address=:443
      - --certificatesresolvers.le.acme.httpchallenge.entrypoint=web
      - --certificatesresolvers.le.acme.email=ops@example.com
      - --certificatesresolvers.le.acme.storage=/letsencrypt/acme.json
    ports: ["80:80", "443:443"]
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock:ro
      - letsencrypt:/letsencrypt
    networks: [web]

  api:
    image: ghcr.io/your-org/myapp-api:${IMAGE_TAG:-latest}
    labels:
      - traefik.enable=true
      - traefik.http.routers.myapp.rule=Host(`app.example.com`)
      - traefik.http.routers.myapp.entrypoints=websecure
      - traefik.http.routers.myapp.tls.certresolver=le
      - traefik.http.services.myapp.loadbalancer.server.port=3000
      - traefik.http.services.myapp.loadbalancer.healthcheck.path=/healthz
    networks: [web, internal]
```

Mounting the Docker socket gives Traefik root-equivalent access. Mount it read-only, or front it with a socket proxy (`tecnativa/docker-socket-proxy`) that only allows `GET /containers`.

## C. Graceful shutdown in Express

```js
const server = app.listen(PORT, '0.0.0.0');
let shuttingDown = false;
app.get('/healthz', (req, res) =>
  shuttingDown ? res.status(503).end() : res.json({ ok: true }));

process.on('SIGTERM', () => {
  shuttingDown = true;                    // proxy stops routing here
  server.close(async () => {
    await mongoose.connection.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 25_000).unref();
});
```
Set `stop_grace_period: 30s` on the service so Docker waits for it.

## D. CI → server deploy (GitHub Actions sketch)

```yaml
- uses: docker/build-push-action@v6
  with:
    push: true
    tags: ghcr.io/${{ github.repository }}-api:${{ github.sha }}
- name: Deploy
  run: |
    ssh deploy@${{ secrets.VPS_HOST }} \
      "cd /srv/myapp && IMAGE_TAG=${{ github.sha }} docker compose pull api \
       && IMAGE_TAG=${{ github.sha }} docker compose up -d --no-deps --wait api"
```
Store the host and an SSH deploy key as repository secrets; restrict that key with `command=` or a dedicated user.
