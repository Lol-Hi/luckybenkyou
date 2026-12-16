# 0009: Generated Pipeline Data Out of Git

- **Status:** Accepted
- **Date:** 2026-12-17

## Context

`data-pipeline/data/` holds generated vocabulary and filled grammar JSON files, which will grow significantly across N5–N1 and change on every monthly OpenJLPT refresh.

## Decision

Keep `data-pipeline/data/*` (except `.gitkeep`) out of Git as build artifacts. Monthly GitHub Actions runs build the data, upload it as a workflow artifact, load it into `staging`, publish a diff summary comparing against the current `live` version, and pause for human approval via a GitHub Environment before promoting.

## Consequences

- Keeps Git history lean and free of multi-megabyte generated JSON diffs.
- Preserves human review and auditability via workflow artifacts, diff summaries, and Environment approval gates.
