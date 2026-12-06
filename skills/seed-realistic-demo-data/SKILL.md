---
name: seed-realistic-demo-data
description: Build seed scripts and public demo modes that fill every screen with believable, internally consistent data — realistic names, amounts, dates spread over months, status mixes, relationships and activity history — plus demo accounts that reset safely on a schedule without touching real data. Use when the user says "seed the database", "demo data", "fake data", "sample data", "demo mode", "sandbox account", "make the dashboard look alive", "empty screens", "reset demo every few hours", or is preparing a sales demo, screenshots, app-store listing or public try-it instance.
---

# Seed Realistic Demo Data

A demo is judged in ten seconds. Empty tables, "Lorem ipsum", `test123`, every chart flat or every record created "just now" all read as "unfinished". The goal is data that tells a plausible story of a business that has been using the product for months.

## 1. Inventory the screens first

List every page and widget the demo user can reach (sidebar, dashboards, detail pages, reports, notifications, settings). For each, write what data makes it look **populated and meaningful**: a dashboard with 6 KPI cards needs non-zero values *and* a trend; a kanban needs cards in every column; a report needs at least 3 months for comparisons. Seed to that list — no empty states except the ones you deliberately show.

## 2. Make the data believable

- **Names and places** match the target market (use faker locales, or curated lists for markets faker covers poorly). Mix genders, lengths, and a few long names that test truncation.
- **Use reserved domains and numbers** for contact data: emails `@example.com`, phone numbers from documented fictional/test ranges. Never generate data that could belong to a real person or company.
- **Time spread**: distribute `createdAt` over the last 3–12 months with weekly rhythm (fewer on weekends) and gentle growth; a handful of items "today" and "yesterday" so recency widgets work.
- **Status mixes** follow reality, not uniform random: e.g. orders 70% delivered, 12% shipped, 8% pending, 6% cancelled, 4% refunded.
- **Amounts** follow a skewed distribution (many small, few large), rounded the way humans price (`1,450`, `2,990`), not `1387.2231`.
- **Consistency**: totals add up, invoice amounts equal line items, stock levels match movements, a "paid" invoice has a payment, timelines are ordered (created < approved < shipped).
- **Relationships**: customers with several orders, staff assigned to records, comments/activity logs written by those staff, notifications that reference real records.
- **Deterministic**: seed the RNG (`faker.seed(42)`) so screenshots and tests are reproducible.

## 3. Seeder structure

```
seed/
  index.js          # orchestrates: wipe (guarded) → base → domain → activity
  fixtures/         # curated lists: products, cities, company names
  factories/        # one per model: makeCustomer(overrides), makeOrder(customer, overrides)
  scenarios/        # named stories: "busy-store", "new-account", "overdue-invoices"
```
- Factories return plain objects; insert in bulk (`insertMany` with `ordered: false`).
- Generate referenced docs first, keep their IDs in memory, then children.
- Derived data (balances, counters, aggregates) is **computed from the seeded facts**, not randomized separately.
- Make it idempotent: identify seeded docs (`isDemo: true` or a dedicated demo tenant) so re-running replaces only them.

```js
// factories/order.js
import { faker } from '@faker-js/faker';
const weighted = (pairs) => { let r = faker.number.float(); for (const [v, w] of pairs) { if ((r -= w) < 0) return v; } return pairs[0][0]; };
const STATUS = [['delivered', .70], ['shipped', .12], ['pending', .08], ['cancelled', .06], ['refunded', .04]];

export function makeOrder(customer, products, { now = new Date() } = {}) {
  const createdAt = faker.date.recent({ days: 180, refDate: now });
  const lines = faker.helpers.arrayElements(products, { min: 1, max: 4 }).map(p => ({
    product: p._id, name: p.name, unitPrice: p.price, qty: faker.number.int({ min: 1, max: 3 }),
  }));
  const total = lines.reduce((s, l) => s + l.unitPrice * l.qty, 0);   // derived, never random
  return { customer: customer._id, lines, total, status: weighted(STATUS), createdAt, isDemo: true };
}
```

## 4. Safety guards (non-negotiable)

```js
const { NODE_ENV, DEMO_MODE, MONGO_URI } = process.env;
if (NODE_ENV === 'production' && DEMO_MODE !== 'true') throw new Error('Refusing to seed: not a demo instance');
if (!/demo|staging|localhost|127\.0\.0\.1/.test(MONGO_URI)) throw new Error('Refusing to seed: DB name does not look like demo');
```
- Wipes only ever target the demo database or the demo tenant — never `dropDatabase()` on a connection string from a shared `.env`.
- Require an explicit flag for destructive runs (`--reset`), and print the target DB before touching it.

## 5. Public demo mode

For a try-it instance or a demo login on the real app:
- **Isolation**: a separate deployment + database is safest. If sharing an app, use a dedicated demo tenant that real tenants can never see.
- **Guards** while `DEMO_MODE` is on: block password/email changes, user deletion, plan/billing changes, outbound email/SMS/webhooks (log instead), file uploads above a tiny size, and anything that changes the demo login itself. Return a friendly "Disabled in demo" message.
- **Reset**: rebuild from the seeder on a schedule (e.g. every 3 hours, or nightly) and on boot. To avoid a half-empty window, **seed into a spare database, then switch** (swap the connection or rename collections) rather than wiping live.
- Skip a scheduled reset while a demo session is active, with a maximum delay so it always eventually runs.
- **Relative dates**: store dates relative to "seed time" so the demo never looks stale — re-seeding shifts everything forward.
- Show a slim banner: "Demo — data resets every 3 hours".
- Demo credentials appear on the login screen (one-click "Log in as Owner / Staff / Customer" per role).

## 6. Verify
- Log in as every demo role and click through every page in the inventory — no empty state, no `NaN`, no `undefined`, no "Invalid date".
- Check mobile widths (320px) with long names.
- Run the reset twice in a row; the app stays usable during the reset.
- Confirm no outbound messages were sent during the walkthrough.

## Deliverables
Seeder with factories and scenarios, `npm run seed` / `npm run seed:demo -- --reset`, demo-mode guard middleware, reset scheduler, and a one-page "demo script" listing the story to show (which login, which page, what to click).
