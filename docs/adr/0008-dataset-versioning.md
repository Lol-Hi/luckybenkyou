# 0008: Dataset Versioning and Atomic Promotion

- **Status:** Accepted
- **Date:** 2026-12-17

## Context

The monthly pipeline refreshes vocabulary and grammar data while the Go backend is serving live traffic. Partial writes or in-place updates could break quiz consistency or cause transient mismatches between slots, pools, and templates.

## Decision

Tag all `content` rows with a `dataset_version` registered in `content.dataset_versions` (`staging`, `live`, `retired`). The pipeline loads into `staging`, validates invariants, and promotes to `live` in a single Postgres transaction (retiring the previous `live` version).

## Consequences

- Zero-downtime dataset refreshes and instant rollback by re-promoting a prior version.
- Backend snapshots correspond to an immutable `dataset_version`, supporting reproducible quiz seeds.
