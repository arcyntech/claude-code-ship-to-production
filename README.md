<div align="center">

# Claude Code: Ship to Production

**Production know-how for Claude Code — deploy, secure, localize and ship real web and mobile apps.**

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-d97757.svg)](https://code.claude.com/docs/en/plugins)
[![Skills](https://img.shields.io/badge/skills-8-2ea44f.svg)](#skills)
[![Agents](https://img.shields.io/badge/subagents-4-8250df.svg)](#subagents)
[![Commands](https://img.shields.io/badge/commands-3-0969da.svg)](#slash-commands)
[![Validate](https://github.com/arcyntech/claude-code-ship-to-production/actions/workflows/validate.yml/badge.svg)](https://github.com/arcyntech/claude-code-ship-to-production/actions/workflows/validate.yml)

</div>

---

A curated pack of **skills**, **subagents** and **slash commands** distilled from shipping production SaaS, desktop and mobile apps. Each one encodes the checklist a senior engineer would run — and the mistakes they have already made — so Claude gets it right the first time.

## Install

### As a Claude Code plugin (recommended)

Inside Claude Code:

```text
/plugin marketplace add arcyntech/claude-code-ship-to-production
/plugin install ship-to-production@arcyntech
```

Or from your shell:

```bash
claude plugin marketplace add arcyntech/claude-code-ship-to-production
claude plugin install ship-to-production@arcyntech
```

Plugin components are namespaced: skills and commands appear as `/ship-to-production:<name>`, agents as `ship-to-production:<name>`.

### Manual copy

Copy only what you want into your personal (all projects) or project-level Claude folder:

```bash
git clone https://github.com/arcyntech/claude-code-ship-to-production.git
cd claude-code-ship-to-production

# personal — available in every project
cp -r skills/*   ~/.claude/skills/
cp agents/*.md   ~/.claude/agents/
cp commands/*.md ~/.claude/commands/

# or per project — commit these with your repo
cp -r skills/vps-docker-deploy .claude/skills/
```

On Windows (PowerShell) use `$HOME\.claude\skills` and `Copy-Item -Recurse`.

## What's inside

### Skills

| Skill | What it does |
|---|---|
| [`vps-docker-deploy`](skills/vps-docker-deploy/SKILL.md) | Ship any Node/MERN app to a Linux VPS: Docker Compose, Caddy/Traefik HTTPS, Mongo backups off-box, zero-downtime updates, firewall hardening. |
| [`bangladesh-market`](skills/bangladesh-market/SKILL.md) | BDT with lakh/crore grouping, VAT and Mushak invoices, bKash/Nagad/Rocket flows with TrxID verification, +880 phones, Division/District addresses, Bangla i18n. |
| [`saas-multi-tenant`](skills/saas-multi-tenant/SKILL.md) | Tenant isolation models, central query scoping, roles and permissions, plans with feature flags and usage limits, cross-tenant tests. |
| [`electron-desktop-ship`](skills/electron-desktop-ship/SKILL.md) | electron-builder for Windows/macOS, auto-update, signing and notarization, ad-hoc signing for unsigned Macs, native modules per arch, CI releases. |
| [`flutter-release`](skills/flutter-release/SKILL.md) | Versioning, Android signing, split-per-ABI APKs and AAB, unsigned iOS IPA on GitHub Actions for Sideloadly, CI to GitHub Releases. |
| [`api-security-review`](skills/api-security-review/SKILL.md) | OWASP API Security Top 10 (2023) review for Express, with grep leads, fix snippets and a findings report template. |
| [`seed-realistic-demo-data`](skills/seed-realistic-demo-data/SKILL.md) | Believable, consistent seed data with no empty screens, plus public demo modes with guards and safe scheduled resets. |
| [`production-readiness-check`](skills/production-readiness-check/SKILL.md) | Pre-launch scorecard: env and secrets, logging, backups, rate limits, monitoring, performance, responsive 320px → ultrawide. |

### Subagents

| Agent | What it does |
|---|---|
| [`code-reviewer`](agents/code-reviewer.md) | Read-only review of a diff for correctness, security and data-integrity bugs, with prioritized `file:line` findings. |
| [`test-writer`](agents/test-writer.md) | Writes deterministic tests in your existing framework, runs them, and reports any real bugs they expose. |
| [`deploy-doctor`](agents/deploy-doctor.md) | Diagnoses broken deploys layer by layer: DNS, TLS, proxy, firewall, container health, logs, resources. |
| [`ui-polish-auditor`](agents/ui-polish-auditor.md) | Audits responsive layout (320px → ultrawide), WCAG 2.2 AA accessibility and visual consistency. |

### Slash commands

| Command | What it does |
|---|---|
| [`/ship-check`](commands/ship-check.md) `[url-or-path] [focus]` | Runs the production readiness review and returns a scorecard with blockers first. |
| [`/seed-demo`](commands/seed-demo.md) `[scenario] [--demo-mode]` | Generates a realistic, guarded demo-data seeder, optionally with a resettable demo mode. |
| [`/bd-localize`](commands/bd-localize.md) `[area]` | Localizes the app for Bangladesh: money, phone, address, payments, VAT, Bangla. |

## How skills work

A **skill** is a folder with a `SKILL.md` file: YAML frontmatter (`name`, `description`) plus instructions, and optional reference files.

1. At startup Claude Code loads only each skill's **name and description** — a few dozen tokens each.
2. When your request matches a description ("deploy this to my VPS", "add bKash payments"), Claude loads that skill's full instructions.
3. Deeper material in `references/` is read only when the task needs it.

So you can install many skills without bloating context. **Subagents** run in their own context window with a restricted tool set and return a summary, which keeps long investigations (reviews, deploy debugging) out of your main conversation. **Slash commands** are reusable prompts you trigger explicitly, with `$ARGUMENTS` filled from what you type after the command.

## Repository layout

```text
.claude-plugin/
  plugin.json          # plugin manifest (ship-to-production)
  marketplace.json     # marketplace catalog (arcyntech)
skills/<name>/SKILL.md # + optional references/*.md
agents/<name>.md
commands/<name>.md
scripts/validate.mjs   # frontmatter + manifest validator (run in CI)
```

## Related

- **[bangladesh-kit](https://github.com/arcyntech/bangladesh-kit)** — `bd-taka`, `bd-phone`, `bd-geo` and `bangladesh-mcp`, the npm packages the `bangladesh-market` skill recommends.

## Contributing

New skills, fixes and real-world war stories are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md), open a [new skill proposal](.github/ISSUE_TEMPLATE/new-skill.md), and run the validator before sending a pull request:

```bash
node scripts/validate.mjs
```

## License

[MIT](LICENSE) © 2026 Arcyn Tech

---

<div align="center">

**Built by [Arcyn Tech](https://arcyntech.com)** · [contact@arcyntech.com](mailto:contact@arcyntech.com) · [github.com/arcyntech](https://github.com/arcyntech)

</div>
