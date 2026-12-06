---
description: Pre-launch production readiness review with a pass/fail scorecard and blocker list
argument-hint: "[url-or-path] [focus area]"
---

Run a production readiness review of this project using the `production-readiness-check` skill.

Arguments: $ARGUMENTS

- If the arguments contain a URL, probe it as the live environment (HTTPS, headers, `/healthz`, certificate expiry) in addition to reviewing the code.
- If they contain a path, limit the code review to that app/package in the repo.
- If they name a focus area (for example `security`, `backups`, `responsive`, `mobile`), go deep on that section and summarize the rest briefly.
- With no arguments, review the whole repository.

Steps:
1. Detect the stack and deployment setup (Dockerfile, compose, CI workflows, mobile build files).
2. Walk every checklist section of the skill, collecting evidence (`file:line` or command output) for each item.
3. For deeper security findings, apply the `api-security-review` checklist to the API routes; for layout and accessibility, delegate to the `ui-polish-auditor` agent when the frontend is large.
4. Output the scorecard: verdict, blockers first with concrete fixes, then should-fix items, then a pass/fail table per section.
5. Ask whether to fix the blockers now. Do not change code before the user agrees.
