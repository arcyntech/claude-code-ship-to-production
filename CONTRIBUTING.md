# Contributing

Thanks for helping make Claude better at shipping production software. This repo values **accurate, tested, opinionated guidance** over breadth.

## Ways to contribute

- **Fix or sharpen** an existing skill, agent or command — wrong flag, outdated API, missing pitfall.
- **Propose a new skill** — open an issue with the [new skill template](.github/ISSUE_TEMPLATE/new-skill.md) first so we can agree on scope.
- **Report** a case where a skill triggered when it shouldn't (or didn't when it should).

## Quality bar

### Skills — `skills/<name>/SKILL.md`

```markdown
---
name: my-skill                 # kebab-case, equals the folder name, ≤ 64 chars
description: What it does, then "Use when ..." with the phrases users actually type.
---
```

- The **description** is what Claude uses to decide whether to load the skill. Say what it does *and* when to use it, with concrete trigger phrases. Keep it on one line; quote it if it contains `: `.
- The **body** is instructions for Claude, not an essay for humans: a workflow, decision points, commands/code that work, a checklist, and the expected output. Aim for **80–200 lines**.
- Move long templates, tables and deep dives into `references/*.md` and link them from the body.
- Every command, config key and API you include must be correct for current stable versions. If something varies (tax rates, provider APIs), say so and tell Claude to confirm it.
- No secrets, real customer data, personal names, IP addresses or internal hostnames. Use `example.com` and placeholder values.

### Subagents — `agents/<name>.md`

Frontmatter: `name` (equals file name), `description` (what + when, including "use proactively" if it should auto-trigger), `tools` (comma-separated, **least privilege** — reviewers and auditors stay read-only), optional `model`. The body is the system prompt: role, process, guardrails and an exact output format.

### Commands — `commands/<name>.md`

Frontmatter: `description`, optional `argument-hint`. Use `$ARGUMENTS` in the body and describe how each argument is interpreted. Prefer delegating to a skill or agent over duplicating its content.

## Workflow

1. Fork and create a branch.
2. Make your change. Update the tables in `README.md` if you add or rename anything (the validator checks this).
3. Run the validator:
   ```bash
   node scripts/validate.mjs
   ```
4. Try it for real: install the plugin locally with `claude --plugin-dir .` (or `claude plugin validate .`) and run a prompt that should trigger your skill.
5. Open a pull request describing what changed, why, and how you tested it.

Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`). Bump `version` in both `.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json` for releases.

## Code of conduct

Be kind, assume good intent, and keep feedback about the work. Report problems to contact@arcyntech.com.

## License

By contributing you agree that your contributions are licensed under the [MIT License](LICENSE).
