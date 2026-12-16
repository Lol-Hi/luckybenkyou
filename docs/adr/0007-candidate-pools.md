# 0007: Candidate Pools

- **Status:** Accepted
- **Date:** 2026-12-17

## Context

In the initial prototype, every expanded grammar slot embedded a full list of matching `valid_ids` (~400+ IDs per noun slot). As templates expand into many feature-bundle variants across N5–N1, duplicating ID lists per slot causes unnecessary JSON and database bloat.

## Decision

Decouple *which words fit a slot* from *what form the word takes*. `data-pipeline` computes deduplicated `candidate_pools` keyed by role and constraints (e.g. `noun[n|pn]`, `verb[vt]`), and grammar slots reference a `pool_id`.

## Consequences

- Dramatic reduction in output size and database row count (`candidate_pools` + `pool_members`).
- Cleaner relational schema and faster backend snapshot loading.
