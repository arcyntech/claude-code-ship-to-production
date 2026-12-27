---
name: api-security-review
description: Security review of an Express / Node.js REST API against the OWASP API Security Top 10 (2023) — broken object-level authorization (BOLA/IDOR), broken authentication, mass assignment, unrestricted resource consumption, function-level authorization, SSRF, misconfiguration, inventory and unsafe third-party consumption — plus NoSQL injection and JWT pitfalls. Use when the user says "security review", "audit my API", "OWASP", "pentest my endpoints", "is this route secure", "IDOR", "check auth", "harden Express", or before launching an API that handles user data or money.
---

# API Security Review (Express)

Produce a findings report, not a lecture. Every finding cites `file:line`, explains the exploit in one sentence, rates severity, and gives the fix.

## Method

1. **Inventory routes.** Grep for `router.(get|post|put|patch|delete)` / `app.use(` and build a table: method, path, auth middleware, permission check, input validation, handler file. Routes missing a column are your first suspects.
2. **Trace identity.** Find where `req.user` is set. Confirm every non-public route passes through it and that `req.user` comes from a verified token/session, not a header the client controls.
3. **Walk the Top 10** below for each route group.
4. **Check the app shell**: helmet, CORS, body limits, error handler, rate limits, logging.
5. **Report** using the template at the end. Offer to fix Critical/High in the same session.

## OWASP API Top 10 (2023) — what to look for in Express

**API1 Broken Object Level Authorization** — the #1 real-world bug.
- `Model.findById(req.params.id)` with no owner/tenant filter. Fix: `findOne({ _id: id, owner: req.user.id })` or a tenant-scoped query; 404 (not 403) to avoid ID probing.
- Nested resources: `/projects/:pid/tasks/:tid` must verify the task belongs to the project **and** the project to the user.

**API2 Broken Authentication**
- JWT: `jwt.verify` with explicit `algorithms: ['HS256']` (or RS256); reject `none`; short access-token TTL (≤15 min) + rotating refresh tokens stored hashed; secret ≥ 32 random bytes from env.
- Passwords: bcrypt (cost ≥ 12) or argon2id; constant-time compare; no "user not found" vs "wrong password" distinction.
- Login, OTP and password-reset routes rate-limited per account **and** per IP; OTPs expire, are single-use, and lock after N attempts.
- Reset tokens: random, hashed at rest, single-use, ≤ 1 hour.
- Cookies: `httpOnly`, `secure`, `sameSite=lax|strict`.

**API3 Broken Object Property Level Authorization** (mass assignment + excessive exposure)
- `Model.create(req.body)` / `findByIdAndUpdate(id, req.body)` lets users set `role`, `isAdmin`, `balance`, `tenantId`. Fix: whitelist with a schema (zod/joi/celebrate) or `pick()`.
- Responses returning whole documents leak `passwordHash`, tokens, internal notes. Fix: `select: false` on sensitive fields + explicit DTOs.

**API4 Unrestricted Resource Consumption**
- `express.json({ limit: '100kb' })`; multer `limits: { fileSize, files }`; pagination with a max `limit` (e.g. 100); regex inputs bounded (ReDoS); expensive endpoints (exports, PDF, AI calls, SMS) rate-limited and queued.
- Cost abuse on paid third-party calls (AI, SMS, email): besides the rate limit, look for a daily cap per user and per IP on routes that work without login. The count must live in a shared store (Redis/DB, not process memory) and be incremented atomically before the call, so parallel requests can't slip past it. Cap the size of each call too (`max_tokens`, recipients, segments).
- Counting before the call means a failed one uses up the user's limit. Look for a refund when the provider rejects the call or returns an error it doesn't bill for. The refund must run once per call and be atomic, and must not cover timeouts or errors the user can trigger on purpose after the provider has charged, or it becomes a way around the cap.
- Spending limit on the provider's side: not visible in code, so ask the user to confirm it and report it as unverified until they do.

**API5 Broken Function Level Authorization**
- Admin routes protected only by the UI hiding the button. Every admin/staff route needs a server-side role/permission middleware. Check `PUT`/`DELETE` variants, not just `GET`.

**API6 Unrestricted Access to Sensitive Business Flows**
- Checkout, coupon redemption, referral rewards, sign-up bonuses, OTP sending: add per-user limits, idempotency keys, and anomaly checks. Payment state changes only from verified provider callbacks.

**API7 Server-Side Request Forgery**
- Any `fetch(req.body.url)` (webhooks, image-from-URL, link previews): allow-list schemes/hosts, resolve DNS and block private/link-local/metadata ranges, disable redirects or re-check after each.

**API8 Security Misconfiguration**
- `helmet()`; CORS with an explicit origin list (never `origin: true` with `credentials: true`); `app.disable('x-powered-by')`; error handler that hides stack traces in production; `trust proxy` set correctly; no debug routes in prod; `NODE_ENV=production`.

**API9 Improper Inventory Management**
- Old `/v1` routes still mounted without the new checks; swagger/docs exposed publicly with "try it" against prod; staging sharing the prod DB or secrets.

**API10 Unsafe Consumption of APIs**
- Third-party/webhook payloads trusted blindly. Verify webhook signatures (HMAC, constant-time compare, timestamp tolerance), validate the payload schema, set timeouts on outbound calls.

## Also always check
- **NoSQL injection**: `{ email: req.body.email }` where body is `{ "email": { "$ne": null } }`. Fix: validate types (strings are strings), or `mongoose.set('sanitizeFilter', true)`, or `express-mongo-sanitize`.
- **Secrets** in the repo, in client bundles, or logged (`grep -rn "sk_live\|BEGIN PRIVATE KEY\|password=" .`).
- **File uploads**: type checked by magic bytes, stored outside the web root or in object storage, random names, served with `Content-Disposition` where appropriate.
- **Dependencies**: `npm audit --omit=dev`; flag critical/high with a reachable path.

Detailed grep patterns and fix snippets: [references/checks.md](references/checks.md).

## Report template

```markdown
# API Security Review — <service> (<date>)
Scope: <routes/files reviewed>   Method: static review against OWASP API Top 10 (2023)

| # | Severity | Category | Location | Finding | Fix |
|---|----------|----------|----------|---------|-----|
| 1 | Critical | API1 BOLA | routes/orders.js:42 | Any user can read any order by ID | Scope query by req.user.id |

## Details
### 1. <title>
Exploit: <one-line request that demonstrates it>
Fix: <code>

## Not reviewed / assumptions
```
Severity: **Critical** (data of other users or money exposed without auth), **High** (requires an account; privilege escalation), **Medium** (DoS, info leak, defence-in-depth gap), **Low** (hardening).
