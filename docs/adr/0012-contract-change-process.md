# 0012: Contract Change Process

- **Status:** Accepted
- **Date:** 2026-12-17

## Context

Multiple agents and work packages (`data-pipeline`, `backend`, `apps/web`, `apps/mobile`, `supabase`) depend on `spec/` as the shared source of truth. Uncoordinated edits to `spec/` during downstream implementation would break parallel work.

## Decision

Treat `spec/` as read-only outside dedicated contract work packages (starting with WP1). If a downstream agent discovers a missing feature, schema gap, or API need, it must draft a short ADR/contract-change proposal in `docs/adr/` and stop or report the gap rather than modifying `spec/` directly.

## Consequences

- Parallel work packages (WP2, WP3, WP4, WP6) can execute safely against stable contracts.
- All downstream consumers stay synchronized via `just spec-check` and `just gen` CI drift checks.
