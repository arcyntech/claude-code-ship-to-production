---
name: saas-multi-tenant
description: Design and implement multi-tenant SaaS — tenant isolation (shared DB with tenantId, schema/DB per tenant), tenant resolution from subdomain/header/token, role- and permission-based access control, plans with feature flags and usage limits, and tenant-safe background jobs. Use when the user says "multi-tenant", "SaaS", "workspaces", "organizations", "teams", "tenant isolation", "roles and permissions", "RBAC", "subscription plans", "feature gating", "usage limits", or is turning a single-customer app into one that serves many companies.
---

# SaaS Multi-Tenant

The one rule: **no query may run without a tenant scope, and the scope must come from the server, never from the request body.** Everything else is detail.

## 1. Pick an isolation model

| Model | When | Cost |
|---|---|---|
| **Shared DB, `tenantId` on every document** | Default. Hundreds to millions of small tenants | Cheapest; isolation is enforced in code, so enforce it centrally |
| **Database (or schema) per tenant** | Regulated data, large tenants, per-tenant restore/export, noisy neighbours | Connection management, migrations × N |
| **Hybrid** | Shared by default, dedicated DB for enterprise plans | Needs a tenant → connection registry from day one |

Write the choice and reasoning in the README/ADR. Start shared unless a requirement forces otherwise.

## 2. Resolve the tenant once, per request

Order of trust: **verified token claim** > subdomain/custom domain lookup > header (internal services only). Never `req.body.tenantId`.

```js
// middleware/tenant.js
export async function resolveTenant(req, res, next) {
  const host = req.hostname;                                  // acme.app.example.com
  const tenant = await Tenants.findActiveByHost(host);        // cached (LRU, 60s)
  if (!tenant) return res.status(404).json({ error: 'Unknown workspace' });
  if (req.user && req.user.tenantId !== String(tenant._id))
    return res.status(403).json({ error: 'Wrong workspace' });  // token for A used on B
  req.tenant = tenant;
  als.run({ tenantId: tenant._id }, next);                    // AsyncLocalStorage
}
```

## 3. Enforce scope centrally (shared-DB model)

Do not rely on every developer remembering `{ tenantId }`. Add it in one place:

- **Mongoose plugin**: add `tenantId` (required, indexed) to every tenant-owned schema; in `pre(/^find|count|update|delete|aggregate/)` hooks read the tenant from `AsyncLocalStorage` and inject it into the filter (or `$match` as the first aggregate stage). Throw if missing, so an unscoped query fails loudly.
- **SQL**: Postgres Row-Level Security (`USING (tenant_id = current_setting('app.tenant_id')::uuid)`) and `SET LOCAL app.tenant_id` per transaction.
- Compound indexes start with `tenantId`: `{ tenantId: 1, createdAt: -1 }`.
- Unique constraints are per tenant: `{ tenantId: 1, email: 1 }`, not `{ email: 1 }`.
- `findById(id)` is a leak — always `findOne({ _id: id, tenantId })`.
- File storage keys prefixed `tenants/<tenantId>/...`; signed URLs only.
- Caches, rate limits, queues and search indexes keyed by tenant too.

## 4. Roles and permissions

Model **permissions** as the unit of checking, **roles** as named bundles:

```js
const PERMISSIONS = ['invoice.read', 'invoice.create', 'invoice.delete', 'member.invite', 'billing.manage', 'settings.update'];
const SYSTEM_ROLES = {
  owner:  ['*'],
  admin:  ['invoice.*', 'member.invite', 'settings.update'],
  member: ['invoice.read', 'invoice.create'],
  viewer: ['invoice.read'],
};
const can = (user, perm) => user.permissions.some(p => p === '*' || p === perm || (p.endsWith('.*') && perm.startsWith(p.slice(0, -1))));
const requirePerm = perm => (req, res, next) => can(req.user, perm) ? next() : res.status(403).json({ error: 'Forbidden' });
```

- Membership is `(userId, tenantId, role)` — one user can belong to many tenants with different roles.
- Custom roles (per tenant) are a paid-plan feature; system roles are immutable.
- Record-level rules ("only own records", "only assigned branch") are a second check after the permission check — put them in the service layer, not the UI.
- Guard against privilege escalation: an admin can't grant permissions they don't hold, and the last owner can't be removed or demoted.
- The UI hides what the user can't do, but **the API is the authority**.

## 5. Plans, features and limits

```js
const PLANS = {
  free:     { features: ['core'],                    limits: { seats: 3,  storageMb: 500,   apiPerMin: 60 } },
  pro:      { features: ['core', 'exports', 'api'],  limits: { seats: 25, storageMb: 20000, apiPerMin: 600 } },
  business: { features: ['core', 'exports', 'api', 'sso', 'custom_roles', 'audit_log'], limits: { seats: null, storageMb: 200000, apiPerMin: 3000 } },
};
```
- Resolve entitlements as `plan defaults ⊕ per-tenant overrides` (sales deals, trials) and cache them on `req.tenant`.
- `requireFeature('exports')` middleware, and limit checks at the point of creation (`seats used < limit`), using atomic counters to avoid races.
- Downgrades never delete data: block new creation over the limit and show what's over.
- Billing provider webhooks (Stripe, Paddle, local gateways) update `tenant.plan` + `status` (`trialing | active | past_due | canceled`); `past_due` gets a grace period, then read-only.

## 6. Background jobs, admin and lifecycle

- Every job payload carries `tenantId`; the worker re-enters the tenant context before touching data.
- Cron jobs iterate tenants in batches — one slow tenant must not block the rest.
- Super-admin "impersonate tenant" is explicit, time-boxed and audit-logged.
- Tenant deletion: soft-delete → retention window → hard-delete job that also purges files, search indexes and backups policy notes. Provide a full data export.

## 7. Prove isolation with tests

Write a test that creates tenants A and B, then as a user of A tries to read, update, delete and list B's records **by ID** through every route. All must 404/403. Run it in CI. See the `api-security-review` skill for BOLA checks.

## Deliverables
Tenant model + resolution middleware, scoping plugin/RLS, permission catalogue + role map, entitlement resolver, cross-tenant test suite, and an ADR documenting the isolation model.
