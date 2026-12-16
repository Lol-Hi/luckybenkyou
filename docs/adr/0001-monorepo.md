# 0001: Monorepo

- **Status:** Accepted
- **Date:** 2026-12-17

## Context

LuckyBenkyou spans a Python data pipeline, Postgres migrations, a Go backend, a React web app, and a future React Native mobile app, all bound together by shared grammar, conjugation, and API contracts.

## Decision

Keep all components in a single Git monorepo with strict per-component folder ownership (`spec/`, `supabase/`, `data-pipeline/`, `backend/`, `apps/`, `packages/`), path-filtered CI workflows, and a root `justfile`.

## Consequences

- Shared contracts in `spec/` can be validated and regenerated against downstream consumers in one repository.
- Clear `AGENTS.md` and `CODEOWNERS` boundaries prevent agents or contributors from making uncoordinated cross-component edits.
