-- WP2: Isolated content schema, least-privilege roles, versioned tables, and atomic promotion.

CREATE SCHEMA IF NOT EXISTS content;

REVOKE ALL ON SCHEMA content FROM PUBLIC;
REVOKE ALL ON SCHEMA content FROM anon;
REVOKE ALL ON SCHEMA content FROM authenticated;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'backend_reader') THEN
    CREATE ROLE backend_reader NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pipeline_writer') THEN
    CREATE ROLE pipeline_writer NOLOGIN;
  END IF;
  -- Allow the migration/admin user (e.g. postgres in PG16+/17) to SET ROLE for testing & admin tasks
  EXECUTE format('GRANT backend_reader TO %I', current_user);
  EXECUTE format('GRANT pipeline_writer TO %I', current_user);
END
$$;

-- 1. Version registry & atomic promotion
CREATE TABLE content.dataset_versions (
  id text PRIMARY KEY,
  status text NOT NULL CHECK (status IN ('staging', 'live', 'retired')),
  openjlpt_ref text,
  templates_hash text,
  spec_hash text,
  summary jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  promoted_at timestamptz
);

CREATE UNIQUE INDEX dataset_versions_single_live_idx
  ON content.dataset_versions ((true))
  WHERE status = 'live';

-- 2. Normalized OpenJLPT vocabulary
CREATE TABLE content.vocab (
  dataset_version text NOT NULL REFERENCES content.dataset_versions(id) ON DELETE CASCADE,
  id text NOT NULL,
  openjlpt_id text NOT NULL,
  jmdict_id integer NOT NULL,
  word text NOT NULL,
  reading text NOT NULL,
  romaji text NOT NULL,
  meanings text[] NOT NULL,
  role text NOT NULL CHECK (role IN ('Noun', 'Verb', 'Adjective', 'Adverb')),
  conj_class text NOT NULL,
  jlpt_level text NOT NULL CHECK (jlpt_level IN ('N5', 'N4', 'N3', 'N2', 'N1')),
  noun_subtypes text[],
  is_transitive boolean,
  is_intransitive boolean,
  PRIMARY KEY (dataset_version, id)
);

-- 3. Raw template metadata
CREATE TABLE content.grammar_templates (
  dataset_version text NOT NULL REFERENCES content.dataset_versions(id) ON DELETE CASCADE,
  id text NOT NULL,
  written text NOT NULL,
  jlpt_level text NOT NULL CHECK (jlpt_level IN ('N5', 'N4', 'N3', 'N2', 'N1')),
  topics text[] NOT NULL,
  description text NOT NULL,
  source jsonb,
  PRIMARY KEY (dataset_version, id)
);

CREATE INDEX grammar_templates_version_jlpt_idx
  ON content.grammar_templates (dataset_version, jlpt_level);

-- 4. Expanded grammar form variants
CREATE TABLE content.grammar_forms (
  dataset_version text NOT NULL REFERENCES content.dataset_versions(id) ON DELETE CASCADE,
  id text NOT NULL,
  template_id text NOT NULL,
  written text NOT NULL,
  result_role text NOT NULL CHECK (result_role IN ('Noun', 'Verb', 'Adjective', 'Adverb')),
  result_head_slot text,
  result_features jsonb NOT NULL,
  PRIMARY KEY (dataset_version, id),
  FOREIGN KEY (dataset_version, template_id)
    REFERENCES content.grammar_templates(dataset_version, id) ON DELETE CASCADE
);

CREATE INDEX grammar_forms_version_template_idx
  ON content.grammar_forms (dataset_version, template_id);

-- 5. Deduplicated candidate vocab pools
CREATE TABLE content.candidate_pools (
  dataset_version text NOT NULL REFERENCES content.dataset_versions(id) ON DELETE CASCADE,
  id text NOT NULL,
  role text NOT NULL CHECK (role IN ('Noun', 'Verb', 'Adjective', 'Adverb')),
  constraints jsonb NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (dataset_version, id)
);

-- 6. Vocab membership in candidate pools
CREATE TABLE content.pool_members (
  dataset_version text NOT NULL REFERENCES content.dataset_versions(id) ON DELETE CASCADE,
  pool_id text NOT NULL,
  vocab_id text NOT NULL,
  PRIMARY KEY (dataset_version, pool_id, vocab_id),
  FOREIGN KEY (dataset_version, pool_id)
    REFERENCES content.candidate_pools(dataset_version, id) ON DELETE CASCADE,
  FOREIGN KEY (dataset_version, vocab_id)
    REFERENCES content.vocab(dataset_version, id) ON DELETE CASCADE
);

CREATE INDEX pool_members_version_vocab_idx
  ON content.pool_members (dataset_version, vocab_id);

-- 7. Ordered slots per expanded grammar form
CREATE TABLE content.grammar_slots (
  dataset_version text NOT NULL REFERENCES content.dataset_versions(id) ON DELETE CASCADE,
  form_id text NOT NULL,
  position integer NOT NULL CHECK (position >= 0),
  slot_id text NOT NULL,
  role text NOT NULL CHECK (role IN ('Noun', 'Verb', 'Adjective', 'Adverb', 'Particle', 'Fixed')),
  surface text,
  reading text,
  lexeme_id text,
  lexeme_inline jsonb,
  pool_id text,
  alias text,
  features jsonb,
  bundle_id text,
  quiz_types text[] NOT NULL DEFAULT '{}'::text[],
  excluded_distractors text[],
  PRIMARY KEY (dataset_version, form_id, position),
  UNIQUE (dataset_version, form_id, slot_id),
  FOREIGN KEY (dataset_version, form_id)
    REFERENCES content.grammar_forms(dataset_version, id) ON DELETE CASCADE,
  FOREIGN KEY (dataset_version, lexeme_id)
    REFERENCES content.vocab(dataset_version, id) ON DELETE CASCADE,
  FOREIGN KEY (dataset_version, pool_id)
    REFERENCES content.candidate_pools(dataset_version, id) ON DELETE CASCADE
);

-- 8. Valid nested grammar forms per slot
CREATE TABLE content.slot_grammar_candidates (
  dataset_version text NOT NULL REFERENCES content.dataset_versions(id) ON DELETE CASCADE,
  form_id text NOT NULL,
  position integer NOT NULL,
  candidate_form_id text NOT NULL,
  PRIMARY KEY (dataset_version, form_id, position, candidate_form_id),
  FOREIGN KEY (dataset_version, form_id, position)
    REFERENCES content.grammar_slots(dataset_version, form_id, position) ON DELETE CASCADE,
  FOREIGN KEY (dataset_version, candidate_form_id)
    REFERENCES content.grammar_forms(dataset_version, id) ON DELETE CASCADE
);

CREATE INDEX slot_grammar_candidates_version_candidate_idx
  ON content.slot_grammar_candidates (dataset_version, candidate_form_id);

-- Defense-in-depth RLS on all content tables
ALTER TABLE content.dataset_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE content.vocab ENABLE ROW LEVEL SECURITY;
ALTER TABLE content.grammar_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE content.grammar_forms ENABLE ROW LEVEL SECURITY;
ALTER TABLE content.candidate_pools ENABLE ROW LEVEL SECURITY;
ALTER TABLE content.pool_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE content.grammar_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE content.slot_grammar_candidates ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'dataset_versions',
    'vocab',
    'grammar_templates',
    'grammar_forms',
    'candidate_pools',
    'pool_members',
    'grammar_slots',
    'slot_grammar_candidates'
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
  END LOOP;
END
$$;

-- Atomic dataset version promotion and retired version pruning
CREATE OR REPLACE FUNCTION content.promote_dataset_version(p_version_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = content, pg_temp
AS $$
DECLARE
  v_status text;
BEGIN
  LOCK TABLE content.dataset_versions IN EXCLUSIVE MODE;

  SELECT status INTO v_status
  FROM content.dataset_versions
  WHERE id = p_version_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Dataset version % does not exist', p_version_id
      USING ERRCODE = 'no_data_found';
  END IF;

  IF v_status <> 'staging' THEN
    RAISE EXCEPTION 'Dataset version % must be in staging status to promote (current status: %)', p_version_id, v_status
      USING ERRCODE = 'check_violation';
  END IF;

  UPDATE content.dataset_versions
  SET status = 'retired'
  WHERE status = 'live';

  UPDATE content.dataset_versions
  SET status = 'live',
      promoted_at = now()
  WHERE id = p_version_id;
END;
$$;

CREATE OR REPLACE FUNCTION content.prune_retired_versions(p_keep integer DEFAULT 3)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = content, pg_temp
AS $$
DECLARE
  v_deleted integer;
BEGIN
  IF p_keep < 0 THEN
    RAISE EXCEPTION 'p_keep must be >= 0 (got %)', p_keep
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  WITH to_delete AS (
    SELECT id
    FROM content.dataset_versions
    WHERE status = 'retired'
    ORDER BY promoted_at DESC NULLS LAST, created_at DESC, id DESC
    OFFSET p_keep
  )
  DELETE FROM content.dataset_versions dv
  USING to_delete td
  WHERE dv.id = td.id;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

-- Least-privilege grants
REVOKE ALL ON ALL TABLES IN SCHEMA content FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA content FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA content FROM PUBLIC, anon, authenticated;

ALTER DEFAULT PRIVILEGES IN SCHEMA content REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA content REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA content REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated;

-- backend_reader: read-only on content tables
GRANT USAGE ON SCHEMA content TO backend_reader;
GRANT SELECT ON ALL TABLES IN SCHEMA content TO backend_reader;
ALTER DEFAULT PRIVILEGES IN SCHEMA content GRANT SELECT ON TABLES TO backend_reader;

-- pipeline_writer: full read/write/DDL on content + EXECUTE on functions
GRANT ALL PRIVILEGES ON SCHEMA content TO pipeline_writer;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA content TO pipeline_writer;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA content TO pipeline_writer;
ALTER DEFAULT PRIVILEGES IN SCHEMA content GRANT ALL PRIVILEGES ON TABLES TO pipeline_writer;
ALTER DEFAULT PRIVILEGES IN SCHEMA content GRANT ALL PRIVILEGES ON SEQUENCES TO pipeline_writer;
ALTER DEFAULT PRIVILEGES IN SCHEMA content GRANT ALL PRIVILEGES ON FUNCTIONS TO pipeline_writer;

REVOKE ALL ON FUNCTION content.promote_dataset_version(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION content.promote_dataset_version(text) TO pipeline_writer;

REVOKE ALL ON FUNCTION content.prune_retired_versions(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION content.prune_retired_versions(integer) TO pipeline_writer;
