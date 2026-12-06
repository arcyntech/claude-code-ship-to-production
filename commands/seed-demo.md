---
description: Generate a realistic, safe demo-data seeder (and optional resettable demo mode) for this app
argument-hint: "[scenario or industry] [--demo-mode]"
---

Build realistic demo data for this project using the `seed-realistic-demo-data` skill.

Arguments: $ARGUMENTS

Interpret the arguments as:
- A **scenario or industry** to model (for example `busy online store`, `clinic`, `agency with 12 staff`). If none is given, infer the domain from the models and UI and state your assumption.
- `--demo-mode` — also implement a public demo mode: demo logins per role, guards that block destructive or outbound actions, and a scheduled reset that seeds into a spare database and swaps.

Steps:
1. Inventory every model and every screen a demo user can reach; list what each screen needs to look populated.
2. Propose the data story (company, time span, volumes, status mixes) in a few lines and proceed unless the user objects.
3. Implement factories, fixtures and scenarios with a seeded RNG; derive totals and aggregates from seeded facts.
4. Add the safety guards from the skill so the seeder refuses to run against a non-demo database.
5. Add npm scripts (`seed`, `seed:demo`) and run the seeder against a local or in-memory database to prove it works.
6. Report: files added, record counts per collection, how to run and reset, and which screens you verified are no longer empty.

Never use real people's or companies' names, emails or phone numbers; use reserved domains like `example.com`.
