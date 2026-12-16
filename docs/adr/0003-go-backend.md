# 0003: Go Backend with In-Memory Content Snapshot

- **Status:** Accepted
- **Date:** 2026-12-17

## Context

The quiz backend fetches grammar forms, samples slot candidates, conjugates words, and returns quiz payloads. Full N5–N1 vocabulary and template pools total only a few megabytes.

## Decision

Build the runtime API in Go, keeping the active `live` `content` dataset loaded in memory as an immutable snapshot, reloaded atomically whenever `dataset_version` changes.

## Consequences

- Quiz generation requires zero database round-trips at request time, enabling low latency and small, inexpensive container instances (e.g. Cloud Run or Fly.io).
- Startup and memory footprint stay small; contract code (`oapi-codegen`) and SQL (`sqlc`) are statically typed.
