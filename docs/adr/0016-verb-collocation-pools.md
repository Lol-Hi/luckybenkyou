# 0016: Verb Collocation Pools

- **Status:** Accepted
- **Date:** 2026-12-30

## Context

Broad noun tags (`food`, `drink`, `place`) prevent many unnatural sentences, yet open-verb templates (`N1をV1`) still pair incompatible nouns and verbs (such as `駅を食べる` or `靴をかぶる`).

Running WordNet or override tag matching inside the Go backend would duplicate pipeline taxonomy rules, add runtime overhead, and risk empty intersections at request time.

## Decision

Pre-compute verb-narrowed noun pools offline in `data-pipeline/` and store them in normalized Postgres lookup structures:

- **Template contract (`spec/schemas/grammar-template.schema.json`):**
  - `NounSlot` gains optional `collocates_with: { slot, arg }`, where `arg` is one of `object`, `subject`, `destination`, `location`, `target`, or `transport`.
  - Multiple `NounSlot`s in one template may target the same `VerbSlot` (each `NounSlot` has at most one `collocates_with` target).
  - The target `VerbSlot` must explicitly set `allow_nesting: false`.
  - If a `NounSlot` defines both `semantic_tags` and `collocates_with`, the pipeline intersects them offline.
- **Filled-grammar contract (`spec/schemas/filled-grammar.schema.json`):**
  - `ExpandedSlot` gains optional `collocations: { driver_slot, by_vocab_id }` on `Noun` slots, mapping each `driver_vocab_id` to a `vocab_pool_id` and/or `grammar_pool_id` inside the shared candidate pools.
  - Direct `vocab_pool_id` and `grammar_pool_id` are forbidden on a collocated `ExpandedSlot`.
  - **Exact driver coverage:** The pipeline narrows the driver `VerbSlot`'s vocab pool to verbs valid across all dependent noun slots (`set(by_vocab_id.keys()) == set(driver_vocab_ids)`), dropping dead collocation rows so the Go backend needs zero runtime set intersections.
- **Postgres (`content` schema):**
  - `content.grammar_slots.collocates_with_slot` (`text`, nullable) references `content.grammar_slots(dataset_version, form_id, slot_id)` via a `DEFERRABLE INITIALLY DEFERRED` composite foreign key so SOV-ordered slots insert cleanly.
  - Database `CHECK` constraints enforce no self-collocation, `role = 'Noun'`, and `vocab_pool_id IS NULL AND grammar_pool_id IS NULL` whenever `collocates_with_slot IS NOT NULL`.
  - `content.slot_collocation_pools` (`dataset_version`, `form_id`, `slot_id`, `driver_vocab_id`, `vocab_pool_id`, `grammar_pool_id`) stores narrowed pool pointers into `content.vocab_candidate_pools` and `content.grammar_candidate_pools` (`CHECK (vocab_pool_id IS NOT NULL OR grammar_pool_id IS NOT NULL)`).
  - Target `role = 'Verb'` enforcement on `collocates_with_slot` lives in `spec/scripts/check_spec.py`, `data-pipeline/`, and `backend/` snapshot validation, matching existing cross-table role checks.

### Explicit v1 Simplifications

- **`allow_nesting: false` on driver `VerbSlot`s:** Required in v1 because `result.follows` tracks the conjugating head rather than a semantic predicate head; this is a v1 simplification, not a grammatical invariant.
- **Per-template polarity particles:** Polarity- or tense-dependent particle selection (such as `は` vs. `が`) stays on `ParticleSlot` and `vary` constraints rather than per-verb collocation maps.
- **Fixed-verb templates (`FixedLexemeSlot`):** Fixed-verb templates continue using static `semantic_tags` checked by the pipeline's build-time linter, because fixed slots have only one verb and inline lexemes lack a `content.vocab.id`.

### Rollout (3 PRs)

1. **Contract & Schema (this PR):** Land ADR 0016, `spec/` schema and validator updates, Postgres migration, and temporary `store.ListGrammarSlotsByVersionRow` updates in `backend/` (keeping `backend/db/queries/content.sql` unchanged for zero deploy-order coupling).
2. **Data Pipeline:** Add WN-JA verb mapping, narrow overrides, pre-computed collocation pools, fail-closed driver filtering, and fixed-verb linting tested against fixtures. **Rollout gate:** Do not add `collocates_with` to live templates under `data-pipeline/templates/` until the backend collocation PR is deployed, because the current backend rejects inflectable slots with `NULL` direct pools.
3. **Go Backend:** Select `collocates_with_slot` in `ListGrammarSlotsByVersion` (automatically reverting `ListGrammarSlotsByVersionRow` back to `store.ContentGrammarSlot` via `sqlc generate`), load `content.slot_collocation_pools`, and fill collocated slots back-to-front before live templates adopt `collocates_with`.

## Consequences

- Collocated noun slots still share `content.vocab_candidate_pools` and `content.grammar_candidate_pools` for both single-word and nested-clause fills, with zero runtime taxonomy logic in Go.
- Filtering unreachable driver verbs offline keeps `slot_collocation_pools` free of dead rows and prevents runtime 500s.
