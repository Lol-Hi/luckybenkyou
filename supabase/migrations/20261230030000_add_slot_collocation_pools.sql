-- Add pre-computed verb collocation pool mappings (ADR 0016 / Issue #65).
-- Adds nullable content.grammar_slots.collocates_with_slot (with deferred self-FK
-- and tagged-union CHECK constraints) and normalized content.slot_collocation_pools.

-- 1. Driver-slot reference on content.grammar_slots
ALTER TABLE content.grammar_slots
  ADD COLUMN collocates_with_slot text,
  ADD CONSTRAINT grammar_slots_collocates_with_slot_fk
    FOREIGN KEY (dataset_version, form_id, collocates_with_slot)
    REFERENCES content.grammar_slots(dataset_version, form_id, slot_id)
    ON DELETE CASCADE
    DEFERRABLE INITIALLY DEFERRED,
  ADD CONSTRAINT grammar_slots_collocates_no_self
    CHECK (collocates_with_slot IS NULL OR collocates_with_slot <> slot_id),
  ADD CONSTRAINT grammar_slots_collocates_noun_only
    CHECK (collocates_with_slot IS NULL OR role = 'Noun'),
  ADD CONSTRAINT grammar_slots_collocates_no_direct_pools
    CHECK (collocates_with_slot IS NULL OR (vocab_pool_id IS NULL AND grammar_pool_id IS NULL));

-- 2. Normalized per-verb narrowed pool mappings
CREATE TABLE content.slot_collocation_pools (
  dataset_version text NOT NULL REFERENCES content.dataset_versions(id) ON DELETE CASCADE,
  form_id text NOT NULL,
  slot_id text NOT NULL,
  driver_vocab_id text NOT NULL,
  vocab_pool_id text,
  grammar_pool_id text,
  PRIMARY KEY (dataset_version, form_id, slot_id, driver_vocab_id),
  CHECK (vocab_pool_id IS NOT NULL OR grammar_pool_id IS NOT NULL),
  FOREIGN KEY (dataset_version, form_id, slot_id)
    REFERENCES content.grammar_slots(dataset_version, form_id, slot_id) ON DELETE CASCADE,
  FOREIGN KEY (dataset_version, driver_vocab_id)
    REFERENCES content.vocab(dataset_version, id) ON DELETE CASCADE,
  FOREIGN KEY (dataset_version, vocab_pool_id)
    REFERENCES content.vocab_candidate_pools(dataset_version, id) ON DELETE CASCADE,
  FOREIGN KEY (dataset_version, grammar_pool_id)
    REFERENCES content.grammar_candidate_pools(dataset_version, id) ON DELETE CASCADE
);

-- 3. Reverse-lookup indexes on non-leading foreign keys
CREATE INDEX slot_collocation_pools_version_driver_vocab_idx
  ON content.slot_collocation_pools (dataset_version, driver_vocab_id);

CREATE INDEX slot_collocation_pools_version_vocab_pool_idx
  ON content.slot_collocation_pools (dataset_version, vocab_pool_id)
  WHERE vocab_pool_id IS NOT NULL;

CREATE INDEX slot_collocation_pools_version_grammar_pool_idx
  ON content.slot_collocation_pools (dataset_version, grammar_pool_id)
  WHERE grammar_pool_id IS NOT NULL;

-- 4. Defense-in-depth RLS + least-privilege grants
ALTER TABLE content.slot_collocation_pools ENABLE ROW LEVEL SECURITY;

CREATE POLICY backend_reader_select
  ON content.slot_collocation_pools
  FOR SELECT TO backend_reader
  USING (true);

CREATE POLICY pipeline_writer_all
  ON content.slot_collocation_pools
  FOR ALL TO pipeline_writer
  USING (true)
  WITH CHECK (true);

GRANT SELECT ON content.slot_collocation_pools TO backend_reader;
GRANT ALL PRIVILEGES ON content.slot_collocation_pools TO pipeline_writer;

REVOKE ALL ON TABLE content.slot_collocation_pools
  FROM PUBLIC, anon, authenticated;
