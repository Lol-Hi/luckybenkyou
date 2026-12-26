-- Contraction phase for symmetric vocab and grammar candidate pools (Issue #45 / ADR 0015).
-- Drops legacy unprefixed vocab pool tables/column and per-slot slot_grammar_candidates
-- after backend cutover to vocab_candidate_pools and grammar_candidate_pools.

ALTER TABLE content.grammar_slots DROP COLUMN pool_id;
DROP TABLE content.pool_members;
DROP TABLE content.candidate_pools;
DROP TABLE content.slot_grammar_candidates;
