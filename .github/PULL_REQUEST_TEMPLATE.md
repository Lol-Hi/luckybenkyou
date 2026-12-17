## Summary (What & Why)
- <!-- Concise bullets explaining the goal, behavior change, and key design choices (link any ADR). -->

## Review Guide (Key Files & Focus Areas)
- <!-- Group key files/areas and point out what the reviewer should focus on first (logic, schema, API, security, config). -->

## Verification
- <!-- Exact commands run locally and observed results (pass counts, exit codes). Note anything deferred to Linux CI. -->

## Risks, Prerequisites & Follow-ups
- <!-- Migrations, new secrets/env vars, breaking changes, rollback notes, or "None". -->

## Checklist
- [ ] Branched from an up-to-date `main` (synced with `origin/main`)
- [ ] Changes stay within component ownership boundaries (see `AGENTS.md`)
- [ ] `spec/` was not modified outside a contract PR ([ADR 0012](docs/adr/0012-contract-change-process.md))
- [ ] Generated code (`backend/internal/{api/gen,conjugation/rules_gen.go,store}`, `packages/api-client/src/gen`) is up to date if applicable
- [ ] If modifying `data-pipeline/templates/`, the Grammar Template checklist in `docs/contributing.md` is satisfied
- [ ] Docs updated via `doc-gardening` (or `Docs: N/A — <reason>`)
