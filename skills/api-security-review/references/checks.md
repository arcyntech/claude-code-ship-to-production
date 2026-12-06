# Grep patterns and fix snippets

Run from the repo root. Each hit is a lead, not a verdict — read the surrounding code.

## Lead-finding greps

```bash
# BOLA candidates: lookups by raw id
grep -rnE "find(ById|One)\(\s*req\.(params|query|body)" --include=*.js --include=*.ts src/
grep -rnE "findByIdAnd(Update|Delete)\(" --include=*.js --include=*.ts src/

# Mass assignment
grep -rnE "\.(create|insertMany|updateOne|findByIdAndUpdate|findOneAndUpdate)\([^)]*req\.body" src/
grep -rnE "new [A-Z][A-Za-z]+\(req\.body\)" src/
grep -rnE "Object\.assign\([a-z]+,\s*req\.body\)" src/

# Raw query objects from the client (NoSQL injection)
grep -rnE "find(One)?\(\s*req\.(body|query)\s*\)" src/
grep -rnE "\\\$where|\\\$function|mapReduce" src/

# JWT
grep -rnE "jwt\.(verify|decode)\(" src/
grep -rnE "jwt\.decode\(" src/           # decode != verify

# SSRF
grep -rnE "(fetch|axios(\.get|\.post)?|got|request)\(\s*req\.(body|query)" src/

# Misconfig
grep -rnE "cors\(\s*\)|origin:\s*(true|'\*'|\"\*\")" src/
grep -rnE "err\.stack|stack:\s*err" src/
grep -rn "helmet" src/ || echo "helmet not found"

# Secrets
grep -rnE "(sk_live_|AKIA[0-9A-Z]{16}|-----BEGIN (RSA |EC )?PRIVATE KEY-----|mongodb(\+srv)?://[^$<{ ]+:[^$<{ ]+@)" . --exclude-dir=node_modules
```

## Fix snippets

### Ownership-scoped lookup helper
```js
export async function findOwned(Model, id, user, extra = {}) {
  if (!mongoose.isValidObjectId(id)) return null;
  return Model.findOne({ _id: id, tenantId: user.tenantId, ...extra });
}
// handler
const order = await findOwned(Order, req.params.id, req.user, { customer: req.user.id });
if (!order) return res.status(404).json({ error: 'Not found' });
```

### Input whitelist with zod
```js
const UpdateProfile = z.object({
  name: z.string().trim().min(1).max(80),
  phone: z.string().regex(/^\+?\d{8,15}$/).optional(),
}).strict();                          // unknown keys (role, isAdmin) → 400

router.patch('/me', auth, async (req, res) => {
  const data = UpdateProfile.parse(req.body);
  const user = await User.findByIdAndUpdate(req.user.id, data, { new: true, runValidators: true });
  res.json(toPublicUser(user));
});
```

### App shell hardening
```js
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: ['https://app.example.com'], credentials: true }));
app.use(express.json({ limit: '100kb' }));
mongoose.set('sanitizeFilter', true);
app.use('/api/auth', rateLimit({ windowMs: 15 * 60_000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false }));

app.use((err, req, res, next) => {
  req.log?.error({ err }, 'unhandled');
  const status = err.status || 500;
  res.status(status).json({ error: status < 500 ? err.message : 'Internal error' });
});
```

### JWT verify
```js
const payload = jwt.verify(token, process.env.JWT_SECRET, {
  algorithms: ['HS256'], issuer: 'api.example.com', audience: 'app',
});
```

### Webhook signature
```js
const sig = req.get('X-Signature') || '';
const expected = crypto.createHmac('sha256', process.env.WEBHOOK_SECRET).update(req.rawBody).digest('hex');
const ok = sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
if (!ok) return res.status(401).end();
```

### SSRF guard (outline)
1. Parse URL; allow only `https:`.
2. Resolve with `dns.lookup(host, { all: true })`; reject if any address is private (10/8, 172.16/12, 192.168/16), loopback, link-local (169.254/16 — cloud metadata), CGNAT (100.64/10), or IPv6 equivalents (`::1`, `fc00::/7`, `fe80::/10`).
3. Connect to the resolved IP (prevent DNS rebinding), `redirect: 'manual'`, timeout 5s, max body size.

## Cross-tenant / cross-user test (Jest + supertest)
```js
it('user B cannot read user A order', async () => {
  const a = await login('a@example.com'); const b = await login('b@example.com');
  const { body: order } = await request(app).post('/api/orders').set('Authorization', a).send(validOrder);
  for (const [m, extra] of [['get'], ['patch', { status: 'paid' }], ['delete']]) {
    const res = await request(app)[m](`/api/orders/${order._id}`).set('Authorization', b).send(extra);
    expect([403, 404]).toContain(res.status);
  }
});
```
