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

  SELECT count(*) INTO v_count
  FROM content.slot_collocation_pools;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'Expected seeded content.slot_collocation_pools to be empty on seed-v1, found % rows', v_count;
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
    INSERT INTO content.slot_collocation_pools (
      dataset_version, form_id, slot_id, driver_vocab_id, vocab_pool_id
    ) VALUES (
      'seed-v1', 'n1-no-n2#n1=bare|n2=bare', 'n1', 'ada066edfd:verb', 'noun[n]'
    );
    RAISE EXCEPTION 'Expected permission denied when backend_reader inserts into content.slot_collocation_pools';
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

-- 3. Verify anon: SELECT on content.vocab and content.slot_collocation_pools is denied
DO $$
BEGIN
  SET LOCAL ROLE anon;

  BEGIN
    PERFORM count(*) FROM content.vocab;
    RAISE EXCEPTION 'Expected permission denied when anon selects from content.vocab';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  BEGIN
    PERFORM count(*) FROM content.slot_collocation_pools;
    RAISE EXCEPTION 'Expected permission denied when anon selects from content.slot_collocation_pools';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  RESET ROLE;
END
$$;

-- 4. Verify authenticated: SELECT on content.vocab and content.slot_collocation_pools is denied
DO $$
BEGIN
  SET LOCAL ROLE authenticated;

  BEGIN
    PERFORM count(*) FROM content.vocab;
    RAISE EXCEPTION 'Expected permission denied when authenticated selects from content.vocab';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  BEGIN
    PERFORM count(*) FROM content.slot_collocation_pools;
    RAISE EXCEPTION 'Expected permission denied when authenticated selects from content.slot_collocation_pools';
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

  -- Insert collocation pools + SOV-ordered grammar slots on test-v2 (n1 inserted before driver v1)
  INSERT INTO content.vocab (
    dataset_version, id, openjlpt_id, jmdict_id, word, reading, romaji, meanings, role, conj_class, jlpt_level, is_transitive, is_intransitive
  ) VALUES (
    'test-v2', 'taberu-test:verb', 'taberu-test', 1381383, '食べる', 'たべる', 'taberu', ARRAY['to eat'], 'Verb', 'v1', 'N5', true, false
  );

  INSERT INTO content.vocab_candidate_pools (dataset_version, id, role, constraints) VALUES
    ('test-v2', 'noun[n|food]', 'Noun', '{"valid_subtypes": ["n"], "semantic_tags": ["food"]}'::jsonb),
    ('test-v2', 'verb[vt]', 'Verb', '{"transitivity": "vt"}'::jsonb);

  INSERT INTO content.vocab_pool_members (dataset_version, vocab_pool_id, vocab_id) VALUES
    ('test-v2', 'noun[n|food]', 'tagged-test:noun'),
    ('test-v2', 'verb[vt]', 'taberu-test:verb');

  INSERT INTO content.grammar_templates (dataset_version, id, written, jlpt_level, topics, description)
  VALUES ('test-v2', 'open-noun-wo-verb', 'N1をV1', 'N5', ARRAY['particles'], 'Test collocation');

  INSERT INTO content.grammar_forms (dataset_version, id, template_id, written, result_role, result_head_slot, result_features)
  VALUES ('test-v2', 'open-noun-wo-verb#n1=bare|v1=plain', 'open-noun-wo-verb', 'N1をV1', 'Verb', 'v1', '{"shape": "predicative"}'::jsonb);

  INSERT INTO content.grammar_slots (
    dataset_version, form_id, position, slot_id, role, collocates_with_slot, bundle_id, quiz_types
  ) VALUES (
    'test-v2', 'open-noun-wo-verb#n1=bare|v1=plain', 0, 'n1', 'Noun', 'v1', 'bare', ARRAY[]::text[]
  );

  INSERT INTO content.grammar_slots (
    dataset_version, form_id, position, slot_id, role, vocab_pool_id, bundle_id, quiz_types
  ) VALUES (
    'test-v2', 'open-noun-wo-verb#n1=bare|v1=plain', 1, 'v1', 'Verb', 'verb[vt]', 'pred.nonpast.aff.plain.active', ARRAY['form']
  );

  SET CONSTRAINTS ALL IMMEDIATE;

  INSERT INTO content.slot_collocation_pools (
    dataset_version, form_id, slot_id, driver_vocab_id, vocab_pool_id, grammar_pool_id
  ) VALUES (
    'test-v2', 'open-noun-wo-verb#n1=bare|v1=plain', 'n1', 'taberu-test:verb', 'noun[n|food]', NULL
  );

  -- Negative tests for deferred self-FK and CHECK constraints on collocations
  BEGIN
    INSERT INTO content.grammar_slots (
      dataset_version, form_id, position, slot_id, role, collocates_with_slot, bundle_id, quiz_types
    ) VALUES (
      'test-v2', 'open-noun-wo-verb#n1=bare|v1=plain', 2, 'n_bad_fk', 'Noun', 'missing_v', 'bare', ARRAY[]::text[]
    );
    SET CONSTRAINTS ALL IMMEDIATE;
    RAISE EXCEPTION 'Expected foreign_key_violation for missing collocates_with_slot target';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO content.grammar_slots (
      dataset_version, form_id, position, slot_id, role, collocates_with_slot, bundle_id, quiz_types
    ) VALUES (
      'test-v2', 'open-noun-wo-verb#n1=bare|v1=plain', 2, 'n_self', 'Noun', 'n_self', 'bare', ARRAY[]::text[]
    );
    RAISE EXCEPTION 'Expected check_violation for self-collocation';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO content.grammar_slots (
      dataset_version, form_id, position, slot_id, role, collocates_with_slot, bundle_id, quiz_types
    ) VALUES (
      'test-v2', 'open-noun-wo-verb#n1=bare|v1=plain', 2, 'v_bad_role', 'Verb', 'v1', 'pred.nonpast.aff.plain.active', ARRAY[]::text[]
    );
    RAISE EXCEPTION 'Expected check_violation for non-Noun collocates_with_slot';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO content.grammar_slots (
      dataset_version, form_id, position, slot_id, role, collocates_with_slot, vocab_pool_id, bundle_id, quiz_types
    ) VALUES (
      'test-v2', 'open-noun-wo-verb#n1=bare|v1=plain', 2, 'n_direct_pool', 'Noun', 'v1', 'noun[n|food]', 'bare', ARRAY[]::text[]
    );
    RAISE EXCEPTION 'Expected check_violation for collocated slot with direct vocab_pool_id';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO content.slot_collocation_pools (
      dataset_version, form_id, slot_id, driver_vocab_id, vocab_pool_id, grammar_pool_id
    ) VALUES (
      'test-v2', 'open-noun-wo-verb#n1=bare|v1=plain', 'n1', 'ebec658463:noun', NULL, NULL
    );
    RAISE EXCEPTION 'Expected check_violation when both vocab_pool_id and grammar_pool_id are NULL';
  EXCEPTION WHEN check_violation THEN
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

  -- Insert a retired dataset with slot_collocation_pools rows to verify cascade pruning
  INSERT INTO content.dataset_versions (id, status, openjlpt_ref)
  VALUES ('test-retired-colloc', 'retired', 'test-ref');

  INSERT INTO content.vocab (
    dataset_version, id, openjlpt_id, jmdict_id, word, reading, romaji, meanings, role, conj_class, jlpt_level, noun_subtypes
  ) VALUES
    ('test-retired-colloc', 'n1:noun', 'n1', 1, 'パン', 'ぱん', 'pan', ARRAY['bread'], 'Noun', 'n', 'N5', ARRAY['n']),
    ('test-retired-colloc', 'v1:verb', 'v1', 2, '食べる', 'たべる', 'taberu', ARRAY['to eat'], 'Verb', 'v1', 'N5', NULL);

  INSERT INTO content.vocab_candidate_pools (dataset_version, id, role, constraints) VALUES
    ('test-retired-colloc', 'noun[n|food]', 'Noun', '{}'::jsonb),
    ('test-retired-colloc', 'verb[vt]', 'Verb', '{}'::jsonb);

  INSERT INTO content.grammar_templates (dataset_version, id, written, jlpt_level, topics, description)
  VALUES ('test-retired-colloc', 't1', 'N1をV1', 'N5', ARRAY['particles'], 'Test');

  INSERT INTO content.grammar_forms (dataset_version, id, template_id, written, result_role, result_head_slot, result_features)
  VALUES ('test-retired-colloc', 't1#1', 't1', 'N1をV1', 'Verb', 'v1', '{"shape": "predicative"}'::jsonb);

  INSERT INTO content.grammar_slots (dataset_version, form_id, position, slot_id, role, vocab_pool_id, bundle_id, quiz_types)
  VALUES ('test-retired-colloc', 't1#1', 0, 'v1', 'Verb', 'verb[vt]', 'pred.nonpast.aff.plain.active', ARRAY['form']);

  INSERT INTO content.grammar_slots (dataset_version, form_id, position, slot_id, role, collocates_with_slot, bundle_id, quiz_types)
  VALUES ('test-retired-colloc', 't1#1', 1, 'n1', 'Noun', 'v1', 'bare', ARRAY[]::text[]);

  INSERT INTO content.slot_collocation_pools (dataset_version, form_id, slot_id, driver_vocab_id, vocab_pool_id)
  VALUES ('test-retired-colloc', 't1#1', 'n1', 'v1:verb', 'noun[n|food]');

  -- Prune retired versions keeping 0 -> cascades cleanly to child tables of seed-v1 and test-retired-colloc
  SELECT content.prune_retired_versions(0) INTO v_pruned;
  IF v_pruned <> 2 THEN
    RAISE EXCEPTION 'Expected 2 retired versions pruned, got %', v_pruned;
  END IF;

  IF EXISTS (SELECT 1 FROM content.vocab_candidate_pools WHERE dataset_version = 'seed-v1')
    OR EXISTS (SELECT 1 FROM content.vocab_pool_members WHERE dataset_version = 'seed-v1')
    OR EXISTS (SELECT 1 FROM content.grammar_candidate_pools WHERE dataset_version = 'seed-v1')
    OR EXISTS (SELECT 1 FROM content.grammar_pool_members WHERE dataset_version = 'seed-v1')
    OR EXISTS (SELECT 1 FROM content.slot_collocation_pools WHERE dataset_version IN ('seed-v1', 'test-retired-colloc')) THEN
    RAISE EXCEPTION 'Expected cascade delete to clear pool tables for retired versions';
  END IF;

  RESET ROLE;
END
$$;

-- 6. Verify backend_reader can read back semantic_tags, collocates_with_slot, and slot_collocation_pools on live test-v2
DO $$
DECLARE
  v_tags text[];
  v_driver_slot text;
  v_vocab_pool text;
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

  SELECT collocates_with_slot INTO v_driver_slot
  FROM content.grammar_slots
  WHERE dataset_version = 'test-v2' AND form_id = 'open-noun-wo-verb#n1=bare|v1=plain' AND slot_id = 'n1';
  IF v_driver_slot <> 'v1' THEN
    RAISE EXCEPTION 'backend_reader expected collocates_with_slot=v1, got %', v_driver_slot;
  END IF;

  SELECT vocab_pool_id INTO v_vocab_pool
  FROM content.slot_collocation_pools
  WHERE dataset_version = 'test-v2' AND form_id = 'open-noun-wo-verb#n1=bare|v1=plain' AND slot_id = 'n1' AND driver_vocab_id = 'taberu-test:verb';
  IF v_vocab_pool <> 'noun[n|food]' THEN
    RAISE EXCEPTION 'backend_reader expected slot_collocation_pools vocab_pool_id=noun[n|food], got %', v_vocab_pool;
  END IF;

  RESET ROLE;
END
$$;

ROLLBACK;
