# 0015: Symmetric Vocab and Grammar Candidate Pools

- **Status:** Accepted
- **Date:** 2026-12-26

## Context

[ADR 0007](0007-candidate-pools.md) introduced `content.candidate_pools` and `content.pool_members` for deduplicating vocabulary candidates, while nested grammar forms remained stored per-slot in `content.slot_grammar_candidates` and embedded as `grammar_candidates` arrays in `filled-grammar.json`.

As templates expand across JLPT N4–N1, copying candidate form lists onto every slot causes quadratic storage growth in Postgres and excess heap usage in AWS Lambda (256 MB limit). Unprefixed `candidate_pools` / `pool_members` / `pool_id` / `pools` / `pool` names also obscured whether a pool held vocabulary IDs or nested grammar form IDs, and nested candidate matching lacked a JLPT level boundary.

## Decision

Introduce symmetric, explicitly prefixed **vocab pools** and **grammar pools** across `spec/`, `supabase/`, `data-pipeline/`, and `backend/`:

- **Postgres (`content` schema):**
  - `content.vocab_candidate_pools` (`dataset_version`, `id`, `role`, `constraints`) + `content.vocab_pool_members` (`vocab_pool_id`, `vocab_id`) + `vocab_pool_members_version_vocab_idx`
  - `content.grammar_candidate_pools` (`dataset_version`, `id`, `role`, `constraints`, `bundle_id`, `max_jlpt_level`) + `content.grammar_pool_members` (`grammar_pool_id`, `candidate_form_id`) + `grammar_pool_members_version_form_idx`
  - `content.grammar_slots.vocab_pool_id` and `content.grammar_slots.grammar_pool_id`
- **Grammar pool ID format & JLPT boundary:** Format grammar pool IDs as `<constraint_key>@<bundle_id>@<max_jlpt_level>` (for example `noun[n|pn]@bare@N5`), including only candidate forms where `candidate.jlpt_level <= outer_template.jlpt_level` (`N5 <= N4 <= N3 <= N2 <= N1`). Omit empty pools (`grammar_pool_id = NULL`) when zero candidate forms match a slot.
- **Spec (`filled-grammar.schema.json`):** `VocabCandidatePool` (`vocab_pools`), `GrammarCandidatePool` (`grammar_pools`), `ExpandedSlot.vocab_pool_id`, and `ExpandedSlot.grammar_pool_id`.
- **Pipeline & Backend:** Symmetric `process/matching.py`, `process/vocab_pools.py`, and `process/grammar_pools.py`, plus Go `VocabPool` and `GrammarPool` snapshot types.

### Rollout (Expand-and-Contract)

1. **Schema & Spec (Expand):** Add the 4 new `vocab_*` / `grammar_*` tables and `vocab_pool_id` / `grammar_pool_id` columns alongside legacy tables/fields; backfill existing rows.
2. **Pipeline Dual-Write:** Emit `vocab_pools` and `grammar_pools` while dual-writing legacy `pools`, `pool`, `grammar_candidates`, `candidate_pools`, `pool_members`, and `slot_grammar_candidates`.
3. **Backend Cutover:** Read `vocab_candidate_pools` / `vocab_pool_members` and `grammar_candidate_pools` / `grammar_pool_members`; cache `(vocab_pool_id, bundle_id)` validation; drop legacy `sqlc` queries.
4. **Cleanup (Contract):** Drop `content.candidate_pools`, `content.pool_members`, `content.slot_grammar_candidates`, `content.grammar_slots.pool_id`, and legacy `spec/` / `data-pipeline/` dual-write fields.

## Consequences

- Vocab and grammar candidate matching follow one clear, symmetrical naming convention across the entire stack.
- Supersedes the `candidate_pools`, `pool_members`, `pool_id`, `pools`, and `pool` naming from [ADR 0007](0007-candidate-pools.md).
- Postgres storage and Lambda snapshot memory scale with unique `(role, constraints, bundle_id, max_jlpt_level)` pools rather than `slots × candidates`.
