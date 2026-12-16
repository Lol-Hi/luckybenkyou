# 0005: Runtime Conjugation in Go from a Shared Rule Table

- **Status:** Accepted
- **Date:** 2026-12-17

## Context

Precomputing every word × form combination across N5–N1 (~8,000+ words × ~200+ forms) would create hundreds of thousands of rows and inflate both database storage and the Go backend's in-memory snapshot. Meanwhile, Japanese conjugation is deterministic from JMdict `conj_class`, word, and reading.

## Decision

Perform conjugation at request time in Go (`backend/internal/conjugation/`), driven by a declarative multi-step rule table stored in `spec/conjugation/` (`rules.yaml`, `steps.yaml`) and compiled via `go generate`. The Python pipeline validates templates against the same spec, and the backend rejects snapshots with unsupported bundles.

## Consequences

- Zero extra database rows for inflected forms and minimal memory footprint.
- Adding a new inflection feature requires updating `spec/conjugation/` rather than writing ad-hoc code branches.
- If offline mobile packs later need precomputed forms, the same rule table can be run inside the pipeline or ported to TypeScript without changing the grammar model.
