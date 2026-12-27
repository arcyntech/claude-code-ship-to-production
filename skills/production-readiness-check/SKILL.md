---
name: production-readiness-check
description: Run a pre-launch production readiness review of a web or mobile app — environment and secrets, health checks, structured logging and error tracking, backups with a tested restore, rate limits and security headers, monitoring and alerts, performance budgets, and responsive layout from 320px phones to ultrawide monitors — and output a pass/fail scorecard with fixes. Use when the user says "are we ready to launch", "production checklist", "go-live", "pre-launch review", "ship check", "launch readiness", "harden for production", or before the first real users or a major release.
---

# Production Readiness Check

Inspect the actual repo and (if reachable) the running environment. Every item is **PASS / FAIL / N/A** with evidence (`file:line`, command output). Unknown is FAIL until shown otherwise.

## How to run

1. Detect the stack (package.json, pubspec.yaml, Dockerfile, compose, CI workflows, infra files).
2. Walk the sections below in order; collect evidence with greps and by reading config.
3. If a URL is provided, probe it (`curl -sI`, `/healthz`, TLS check, headers).
4. Output the scorecard (template at the end), blockers first. Offer to fix blockers.

## 1. Configuration and secrets
- [ ] All config from environment; `.env.example` lists every variable with a comment; app **fails fast** at boot when a required var is missing (validate with zod/envalid).
- [ ] No secrets in git history or client bundles (`git log -p | grep -iE "secret|password|api_key"` on suspicious files; inspect built JS for keys).
- [ ] `NODE_ENV=production`; debug flags, seeders, test routes and verbose logs disabled.
- [ ] Distinct secrets per environment; JWT/session secrets stable across deploys (no logout on redeploy).

## 2. Health and lifecycle
- [ ] `GET /healthz` (liveness) and a readiness check that verifies DB/cache.
- [ ] Graceful shutdown on `SIGTERM` (stop accepting, drain, close DB).
- [ ] Process supervisor/container restart policy; memory limit set.
- [ ] Zero-downtime deploy path and a **one-command rollback** documented.
- [ ] The release is built from committed, pushed code: `git status --porcelain` prints nothing and `git log @{u}..` shows no unpushed commits. The live version can be traced to a commit (image tag, release name or a version field).

## 3. Logging and errors
- [ ] Structured JSON logs (pino/winston) with level, timestamp, request ID; **no passwords, tokens, OTPs or full card/ID numbers** in logs.
- [ ] Log rotation/retention configured (container log limits or shipper).
- [ ] Error tracking (Sentry or similar) on server **and** client/mobile, with release tags and source maps/symbols.
- [ ] Unhandled rejections/exceptions are logged, not swallowed.

## 4. Data safety
- [ ] Automated backups, stored **off the server**, with retention.
- [ ] A restore has been **tested** (date recorded).
- [ ] Migrations are versioned and reversible or forward-only with a plan.
- [ ] Indexes exist for hot queries (check slow query log / `explain()`).
- [ ] Personal data inventory: what is stored, why, and how a user can be deleted/exported.

## 5. Security baseline
- [ ] HTTPS everywhere, HSTS, HTTP → HTTPS redirect.
- [ ] Security headers (helmet / proxy): CSP (at least report-only), `X-Content-Type-Options`, `Referrer-Policy`, frame protection.
- [ ] CORS restricted to known origins.
- [ ] Rate limits on auth, OTP, password reset, search, export and any paid third-party call.
- [ ] Every paid third-party call (AI, SMS, email, maps) has a daily cap per user, counted server-side before the call is made. A per-minute rate limit alone still allows a full day of steady abuse.
- [ ] When a paid call fails and the provider did not charge for it, the user gets that unit back, once. Timeouts stay counted unless the provider confirms there was no charge, because the call may still have gone through.
- [ ] A spending limit is set in the provider's own dashboard where it offers one, plus an alert below that limit. If the provider has no hard limit, the app keeps its own global daily cap.
- [ ] Request body and upload size limits.
- [ ] `npm audit --omit=dev` (or equivalent) has no unaddressed critical/high.
- [ ] Authorization checked server-side on every route (see `api-security-review` skill for depth).
- [ ] Firewall: only 22/80/443 open; database not publicly reachable.

## 6. Monitoring and alerting
- [ ] Uptime check on the public URL and `/healthz` from outside the server.
- [ ] Alerts go to a channel a human reads (email/Slack/Telegram) for: down, 5xx spike, disk > 80%, cert expiry < 14 days, backup failure.
- [ ] Basic metrics: request rate, latency p95, error rate, CPU/memory/disk.

## 7. Performance
- [ ] Static assets compressed (gzip/brotli), cached with hashed filenames, served via CDN if global.
- [ ] Images sized and in modern formats; lazy-loaded below the fold.
- [ ] Lighthouse mobile: Performance ≥ 80, LCP < 2.5s, CLS < 0.1 on key pages.
- [ ] Pagination on every list endpoint; no unbounded queries.

## 8. Responsive and accessible UI (320px → ultrawide)
Check key pages at **320, 375, 768, 1024, 1440, 1920 and 2560px**:
- [ ] No horizontal scroll at 320px; tables become cards or scroll inside a container.
- [ ] Touch targets ≥ 44×44px on mobile; inputs ≥ 16px font (prevents iOS zoom).
- [ ] Content has a max width on ultrawide — no 2400px-long text lines; dashboards use the extra space sensibly.
- [ ] Modals and drawers fit small screens and scroll internally.
- [ ] Keyboard navigable, visible focus, labels on inputs, colour contrast ≥ 4.5:1 (use the `ui-polish-auditor` agent for depth).

## 9. Product and ops
- [ ] Empty, loading and error states on every data view.
- [ ] Transactional emails/SMS tested end-to-end from production config (SPF/DKIM/DMARC for email).
- [ ] Legal: privacy policy, terms, cookie notice where required.
- [ ] Runbook: how to deploy, roll back, restore, rotate secrets, and who is on call.
- [ ] Mobile: release builds tested on real devices; store listing assets ready.

## Scorecard template

```markdown
# Production Readiness — <app> (<date>)
**Verdict:** NOT READY — 3 blockers   |   Score: 41/52 PASS

## Blockers (fix before launch)
1. [FAIL] Backups not off-server — compose.yaml has no backup job. Fix: ...
## Should fix this week
## Passed
| Section | Pass | Fail | N/A |
|---|---|---|---|
| Config & secrets | 4 | 0 | 0 |
```
Blockers = anything that risks data loss, a security breach, or an outage nobody would notice.
