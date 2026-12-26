-- Expand phase for symmetric vocab and grammar candidate pools (ADR 0015).
-- Adds content.vocab_candidate_pools, content.vocab_pool_members,
-- content.grammar_candidate_pools, content.grammar_pool_members, and
-- content.grammar_slots.{vocab_pool_id, grammar_pool_id}, while backfilling
-- existing candidate_pools / pool_members / pool_id rows.

-- 1. Symmetric vocab candidate pools
CREATE TABLE content.vocab_candidate_pools (
  dataset_version text NOT NULL REFERENCES content.dataset_versions(id) ON DELETE CASCADE,
  id text NOT NULL,
  role text NOT NULL CHECK (role IN ('Noun', 'Verb', 'Adjective', 'Adverb')),
  constraints jsonb NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (dataset_version, id)
);

CREATE TABLE content.vocab_pool_members (
  dataset_version text NOT NULL REFERENCES content.dataset_versions(id) ON DELETE CASCADE,
  vocab_pool_id text NOT NULL,
  vocab_id text NOT NULL,
  PRIMARY KEY (dataset_version, vocab_pool_id, vocab_id),
  FOREIGN KEY (dataset_version, vocab_pool_id)
    REFERENCES content.vocab_candidate_pools(dataset_version, id) ON DELETE CASCADE,
  FOREIGN KEY (dataset_version, vocab_id)
    REFERENCES content.vocab(dataset_version, id) ON DELETE CASCADE
);

CREATE INDEX vocab_pool_members_version_vocab_idx
  ON content.vocab_pool_members (dataset_version, vocab_id);

-- 2. Symmetric grammar candidate pools
CREATE TABLE content.grammar_candidate_pools (
  dataset_version text NOT NULL REFERENCES content.dataset_versions(id) ON DELETE CASCADE,
  id text NOT NULL,
  role text NOT NULL CHECK (role IN ('Noun', 'Verb', 'Adjective', 'Adverb')),
  constraints jsonb NOT NULL DEFAULT '{}'::jsonb,
  bundle_id text NOT NULL,
  max_jlpt_level text NOT NULL CHECK (max_jlpt_level IN ('N5', 'N4', 'N3', 'N2', 'N1')),
  PRIMARY KEY (dataset_version, id)
);

CREATE TABLE content.grammar_pool_members (
  dataset_version text NOT NULL REFERENCES content.dataset_versions(id) ON DELETE CASCADE,
  grammar_pool_id text NOT NULL,
  candidate_form_id text NOT NULL,
  PRIMARY KEY (dataset_version, grammar_pool_id, candidate_form_id),
  FOREIGN KEY (dataset_version, grammar_pool_id)
    REFERENCES content.grammar_candidate_pools(dataset_version, id) ON DELETE CASCADE,
  FOREIGN KEY (dataset_version, candidate_form_id)
    REFERENCES content.grammar_forms(dataset_version, id) ON DELETE CASCADE
);

CREATE INDEX grammar_pool_members_version_form_idx
  ON content.grammar_pool_members (dataset_version, candidate_form_id);

-- 3. Symmetric pool references on grammar_slots
ALTER TABLE content.grammar_slots
  ADD COLUMN vocab_pool_id text,
  ADD COLUMN grammar_pool_id text,
  ADD CONSTRAINT grammar_slots_vocab_pool_fk
    FOREIGN KEY (dataset_version, vocab_pool_id)
    REFERENCES content.vocab_candidate_pools(dataset_version, id) ON DELETE CASCADE,
  ADD CONSTRAINT grammar_slots_grammar_pool_fk
    FOREIGN KEY (dataset_version, grammar_pool_id)
    REFERENCES content.grammar_candidate_pools(dataset_version, id) ON DELETE CASCADE;

-- 4. Backfill existing legacy candidate_pools / pool_members / pool_id rows
INSERT INTO content.vocab_candidate_pools (dataset_version, id, role, constraints)
SELECT dataset_version, id, role, constraints
FROM content.candidate_pools;

INSERT INTO content.vocab_pool_members (dataset_version, vocab_pool_id, vocab_id)
SELECT dataset_version, pool_id, vocab_id
FROM content.pool_members;

UPDATE content.grammar_slots
SET vocab_pool_id = pool_id
WHERE pool_id IS NOT NULL;

-- 5. Defense-in-depth RLS + least-privilege grants for the 4 new tables
ALTER TABLE content.vocab_candidate_pools ENABLE ROW LEVEL SECURITY;
ALTER TABLE content.vocab_pool_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE content.grammar_candidate_pools ENABLE ROW LEVEL SECURITY;
ALTER TABLE content.grammar_pool_members ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'vocab_candidate_pools',
    'vocab_pool_members',
    'grammar_candidate_pools',
    'grammar_pool_members'
  ]
  LOOP
    EXECUTE format(
      'CREATE POLICY backend_reader_select ON content.%I FOR SELECT TO backend_reader USING (true);',
      tbl
    );
    EXECUTE format(
      'CREATE POLICY pipeline_writer_all ON content.%I FOR ALL TO pipeline_writer USING (true) WITH CHECK (true);',
      tbl
    );
    EXECUTE format(
      'GRANT SELECT ON content.%I TO backend_reader;',
      tbl
    );
    EXECUTE format(
      'GRANT ALL PRIVILEGES ON content.%I TO pipeline_writer;',
      tbl
    );
  END LOOP;
END
$$;

REVOKE ALL ON TABLE
  content.vocab_candidate_pools,
  content.vocab_pool_members,
  content.grammar_candidate_pools,
  content.grammar_pool_members
FROM PUBLIC, anon, authenticated;
