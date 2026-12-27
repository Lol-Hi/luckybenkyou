-- Verification suite for WP2 content schema, least-privilege roles, seed data, and atomic promotion.
-- Runs inside a transaction and rolls back at the end so seed data remains untouched.

BEGIN;

-- 1. Seed row counts > 0 across all 9 active content tables (and legacy tables dropped)
DO $$
DECLARE
  v_count integer;
  tbl text;
BEGIN
  IF to_regclass('content.candidate_pools') IS NOT NULL
    OR to_regclass('content.pool_members') IS NOT NULL
    OR to_regclass('content.slot_grammar_candidates') IS NOT NULL THEN
    RAISE EXCEPTION 'Expected legacy pool tables to be dropped';
  END IF;

  FOREACH tbl IN ARRAY ARRAY[
    'dataset_versions',
    'vocab',
    'grammar_templates',
    'grammar_forms',
    'vocab_candidate_pools',
    'vocab_pool_members',
    'grammar_candidate_pools',
    'grammar_pool_members',
    'grammar_slots'
  ]
  LOOP
    EXECUTE format('SELECT count(*) FROM content.%I', tbl) INTO v_count;
    IF v_count <= 0 THEN
      RAISE EXCEPTION 'Expected seed row count > 0 for content.%, got %', tbl, v_count;
    END IF;
  END LOOP;
END
$$;

-- 2. Verify backend_reader: SELECT allowed on all content tables; INSERT and EXECUTE denied
DO $$
DECLARE
  v_count integer;
  tbl text;
BEGIN
  SET LOCAL ROLE backend_reader;

  FOREACH tbl IN ARRAY ARRAY[
    'dataset_versions',
    'vocab',
    'grammar_templates',
    'grammar_forms',
    'vocab_candidate_pools',
    'vocab_pool_members',
    'grammar_candidate_pools',
    'grammar_pool_members',
    'grammar_slots'
  ]
  LOOP
    EXECUTE format('SELECT count(*) FROM content.%I', tbl) INTO v_count;
    IF v_count <= 0 THEN
      RAISE EXCEPTION 'backend_reader expected rows in content.%, got %', tbl, v_count;
    END IF;
  END LOOP;

  SELECT count(*) INTO v_count
  FROM content.vocab
  WHERE semantic_tags <> '{}'::text[];
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Expected seeded content.vocab.semantic_tags to default to empty array, found % non-empty rows', v_count;
  END IF;

  BEGIN
    INSERT INTO content.vocab (
      dataset_version, id, openjlpt_id, jmdict_id, word, reading, romaji, meanings, role, conj_class, jlpt_level
    ) VALUES (
      'seed-v1', 'denied:noun', 'denied', 1, 'x', 'x', 'x', ARRAY['x'], 'Noun', 'n', 'N5'
    );
    RAISE EXCEPTION 'Expected permission denied when backend_reader inserts into content.vocab';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  BEGIN
    PERFORM content.promote_dataset_version('seed-v1');
    RAISE EXCEPTION 'Expected permission denied when backend_reader calls content.promote_dataset_version';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  BEGIN
    PERFORM content.prune_retired_versions(1);
    RAISE EXCEPTION 'Expected permission denied when backend_reader calls content.prune_retired_versions';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  RESET ROLE;
END
$$;

-- 3. Verify anon: SELECT on content.vocab is denied
DO $$
BEGIN
  SET LOCAL ROLE anon;

  BEGIN
    PERFORM count(*) FROM content.vocab;
    RAISE EXCEPTION 'Expected permission denied when anon selects from content.vocab';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  RESET ROLE;
END
$$;

-- 4. Verify authenticated: SELECT on content.vocab is denied
DO $$
BEGIN
  SET LOCAL ROLE authenticated;

  BEGIN
    PERFORM count(*) FROM content.vocab;
    RAISE EXCEPTION 'Expected permission denied when authenticated selects from content.vocab';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  RESET ROLE;
END
$$;

-- 5. Verify pipeline_writer + atomic promotion + invalid promotion errors + cascade pruning
DO $$
DECLARE
  v_seed_status text;
  v_test_status text;
  v_test_promoted_at timestamptz;
  v_live_count integer;
  v_pruned integer;
  v_tags text[];
BEGIN
  SET LOCAL ROLE pipeline_writer;

  -- Partial unique index prevents inserting a second 'live' version directly
  BEGIN
    INSERT INTO content.dataset_versions (id, status) VALUES ('dup-live', 'live');
    RAISE EXCEPTION 'Expected unique_violation when inserting second live dataset_version';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;

  -- Insert staging version and sample child row
  INSERT INTO content.dataset_versions (id, status, openjlpt_ref)
  VALUES ('test-v2', 'staging', 'test-ref');

  INSERT INTO content.vocab (
    dataset_version, id, openjlpt_id, jmdict_id, word, reading, romaji, meanings, role, conj_class, jlpt_level, noun_subtypes
  ) VALUES (
    'test-v2', 'ebec658463:noun', 'ebec658463', 1381380, '青', 'あお', 'ao', ARRAY['blue'], 'Noun', 'n', 'N5', ARRAY['n']
  );

  SELECT semantic_tags INTO v_tags
  FROM content.vocab
  WHERE dataset_version = 'test-v2' AND id = 'ebec658463:noun';
  IF v_tags <> '{}'::text[] THEN
    RAISE EXCEPTION 'Expected default semantic_tags {} on test-v2 row, got %', v_tags;
  END IF;

  INSERT INTO content.vocab (
    dataset_version, id, openjlpt_id, jmdict_id, word, reading, romaji, meanings, role, conj_class, jlpt_level, noun_subtypes, semantic_tags
  ) VALUES (
    'test-v2', 'tagged-test:noun', 'tagged-test', 1381381, '机', 'つくえ', 'tsukue', ARRAY['desk'], 'Noun', 'n', 'N5', ARRAY['n'], ARRAY['inanimate', 'object']
  );

  SELECT semantic_tags INTO v_tags
  FROM content.vocab
  WHERE dataset_version = 'test-v2' AND id = 'tagged-test:noun';
  IF v_tags <> ARRAY['inanimate', 'object'] THEN
    RAISE EXCEPTION 'Expected semantic_tags {inanimate,object} on tagged-test:noun, got %', v_tags;
  END IF;

  BEGIN
    INSERT INTO content.vocab (
      dataset_version, id, openjlpt_id, jmdict_id, word, reading, romaji, meanings, role, conj_class, jlpt_level, noun_subtypes, semantic_tags
    ) VALUES (
      'test-v2', 'null-tags-test:noun', 'null-tags-test', 1381382, '本', 'ほん', 'hon', ARRAY['book'], 'Noun', 'n', 'N5', ARRAY['n'], NULL
    );
    RAISE EXCEPTION 'Expected not_null_violation when inserting NULL semantic_tags';
  EXCEPTION WHEN not_null_violation THEN
    NULL;
  END;

  -- Promote staging -> live atomically
  PERFORM content.promote_dataset_version('test-v2');

  SELECT status INTO v_seed_status FROM content.dataset_versions WHERE id = 'seed-v1';
  SELECT status, promoted_at INTO v_test_status, v_test_promoted_at FROM content.dataset_versions WHERE id = 'test-v2';
  SELECT count(*) INTO v_live_count FROM content.dataset_versions WHERE status = 'live';

  IF v_seed_status <> 'retired' THEN
    RAISE EXCEPTION 'Expected seed-v1 status to be retired, got %', v_seed_status;
  END IF;
  IF v_test_status <> 'live' OR v_test_promoted_at IS NULL THEN
    RAISE EXCEPTION 'Expected test-v2 status to be live with promoted_at set, got status=% promoted_at=%', v_test_status, v_test_promoted_at;
  END IF;
  IF v_live_count <> 1 THEN
    RAISE EXCEPTION 'Expected exactly 1 live dataset_version, got %', v_live_count;
  END IF;

  -- Promoting missing version must raise error
  BEGIN
    PERFORM content.promote_dataset_version('does-not-exist');
    RAISE EXCEPTION 'Expected error when promoting non-existent version';
  EXCEPTION WHEN no_data_found THEN
    NULL;
  END;

  -- Promoting non-staging ('retired' or 'live') version must raise error
  BEGIN
    PERFORM content.promote_dataset_version('seed-v1');
    RAISE EXCEPTION 'Expected error when promoting retired version';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  BEGIN
    PERFORM content.promote_dataset_version('test-v2');
    RAISE EXCEPTION 'Expected error when promoting already-live version';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  -- Prune retired versions keeping 0 -> cascades cleanly to child tables of seed-v1
  SELECT content.prune_retired_versions(0) INTO v_pruned;
  IF v_pruned <> 1 THEN
    RAISE EXCEPTION 'Expected 1 retired version pruned, got %', v_pruned;
  END IF;

  IF EXISTS (SELECT 1 FROM content.vocab_candidate_pools WHERE dataset_version = 'seed-v1')
    OR EXISTS (SELECT 1 FROM content.vocab_pool_members WHERE dataset_version = 'seed-v1')
    OR EXISTS (SELECT 1 FROM content.grammar_candidate_pools WHERE dataset_version = 'seed-v1')
    OR EXISTS (SELECT 1 FROM content.grammar_pool_members WHERE dataset_version = 'seed-v1') THEN
    RAISE EXCEPTION 'Expected cascade delete to clear new pool tables for seed-v1';
  END IF;

  RESET ROLE;
END
$$;

-- 6. Verify backend_reader can read back both default and non-empty semantic_tags on promoted live dataset
DO $$
DECLARE
  v_tags text[];
BEGIN
  SET LOCAL ROLE backend_reader;

  SELECT semantic_tags INTO v_tags
  FROM content.vocab
  WHERE dataset_version = 'test-v2' AND id = 'ebec658463:noun';
  IF v_tags <> '{}'::text[] THEN
    RAISE EXCEPTION 'backend_reader expected {} on ebec658463:noun, got %', v_tags;
  END IF;

  SELECT semantic_tags INTO v_tags
  FROM content.vocab
  WHERE dataset_version = 'test-v2' AND id = 'tagged-test:noun';
  IF v_tags <> ARRAY['inanimate', 'object'] THEN
    RAISE EXCEPTION 'backend_reader expected {inanimate,object} on tagged-test:noun, got %', v_tags;
  END IF;

  RESET ROLE;
END
$$;

ROLLBACK;
