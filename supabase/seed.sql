-- Seed fixture dataset ('seed-v1') matching spec/examples/filled-grammar-sample.json
-- Safe to re-run in local development; intended for `supabase db reset`.

BEGIN;

DELETE FROM content.dataset_versions WHERE id = 'seed-v1';

INSERT INTO content.dataset_versions (
  id,
  status,
  openjlpt_ref,
  templates_hash,
  spec_hash,
  summary,
  promoted_at
) VALUES (
  'seed-v1',
  'live',
  'openjlpt-n5-seed',
  'seed-templates-v1',
  '1.0.0',
  '{"vocab_count": 10, "template_count": 2, "form_count": 2, "pool_count": 3}'::jsonb,
  now()
);

INSERT INTO content.vocab (
  dataset_version,
  id,
  openjlpt_id,
  jmdict_id,
  word,
  reading,
  romaji,
  meanings,
  role,
  conj_class,
  jlpt_level,
  noun_subtypes,
  is_transitive,
  is_intransitive
) VALUES
  ('seed-v1', 'ebec658463:noun', 'ebec658463', 1381380, '青',   'あお',   'ao',    ARRAY['blue'],                 'Noun',      'n',      'N5', ARRAY['n'],  NULL,  NULL),
  ('seed-v1', '2dacb910b2:noun', '2dacb910b2', 2013900, '赤',   'あか',   'aka',   ARRAY['red'],                  'Noun',      'n',      'N5', ARRAY['n'],  NULL,  NULL),
  ('seed-v1', 'd727a76b22:noun', 'd727a76b22', 1000580, 'あれ', 'あれ',   'are',   ARRAY['that'],                 'Noun',      'n',      'N5', ARRAY['pn'], NULL,  NULL),
  ('seed-v1', '9f074820b1:noun', '9f074820b1', 1191730, '家',   'いえ',   'ie',    ARRAY['house'],                'Noun',      'n',      'N5', ARRAY['n'],  NULL,  NULL),
  ('seed-v1', 'ada066edfd:verb', 'ada066edfd', 1198180, '会う', 'あう',   'au',    ARRAY['to meet'],              'Verb',      'v5u',    'N5', NULL,        false, true),
  ('seed-v1', '321963ed35:verb', '321963ed35', 1202450, '開ける', 'あける', 'akeru', ARRAY['to open'],             'Verb',      'v1',     'N5', NULL,        true,  false),
  ('seed-v1', 'ae0cc00f94:verb', 'ae0cc00f94', 1587040, '言う', 'いう',   'iu',    ARRAY['to say'],               'Verb',      'v5u',    'N5', NULL,        true,  false),
  ('seed-v1', 'e37a087c0f:adj',  'e37a087c0f', 2820690, 'いい', 'いい',   'ii',    ARRAY['good'],                 'Adjective', 'adj-ix', 'N5', NULL,        NULL,  NULL),
  ('seed-v1', '51a671ec17:adj',  '51a671ec17', 1381390, '青い', 'あおい', 'aoi',   ARRAY['blue'],                 'Adjective', 'adj-i',  'N5', NULL,        NULL,  NULL),
  ('seed-v1', 'a3f296ad9a:adv',  'a3f296ad9a', 2845606, 'いかが', 'いかが', 'ikaga', ARRAY['how'],                'Adverb',    'adv',    'N5', NULL,        NULL,  NULL);

INSERT INTO content.grammar_templates (
  dataset_version,
  id,
  written,
  jlpt_level,
  topics,
  description,
  source
) VALUES
  (
    'seed-v1',
    'n1-no-n2',
    'N1のN2',
    'N5',
    ARRAY['particles', 'noun-modification'],
    'Noun modification / possession (N1''s N2).',
    '{
      "id": "n1-no-n2",
      "written": "N1のN2",
      "jlpt_level": "N5",
      "topics": ["particles", "noun-modification"],
      "description": "Noun modification / possession (N1''s N2).",
      "slots": [
        {"id": "n1", "role": "Noun", "valid_subtypes": ["n", "pn"], "form": "bare"},
        {"id": "no", "role": "Particle", "surface": "の", "reading": "の"},
        {"id": "n2", "role": "Noun", "valid_subtypes": ["n"], "forms": ["bare", "nonpast", "past"]}
      ],
      "result": {"follows": "n2"}
    }'::jsonb
  ),
  (
    'seed-v1',
    'v-hou-ga-ii',
    'Vたほうがいい',
    'N5',
    ARRAY['advice'],
    'Giving advice (it is better to do / not do V).',
    '{
      "id": "v-hou-ga-ii",
      "written": "Vたほうがいい",
      "jlpt_level": "N5",
      "topics": ["advice"],
      "description": "Giving advice (it is better to do / not do V).",
      "slots": [
        {"id": "v1", "role": "Verb", "transitivity": "any", "forms": ["ta", "nai"]},
        {"id": "hou", "role": "Fixed", "surface": "ほう", "reading": "ほう"},
        {"id": "ga", "role": "Particle", "surface": "が", "reading": "が"},
        {"id": "ii", "role": "Fixed", "lexeme": "いい:adj-ix", "form": "predicative", "vary": {"politeness": ["plain", "polite"]}}
      ],
      "result": {"follows": "ii"}
    }'::jsonb
  );

INSERT INTO content.candidate_pools (
  dataset_version,
  id,
  role,
  constraints
) VALUES
  ('seed-v1', 'noun[n|pn]', 'Noun', '{"valid_subtypes": ["n", "pn"]}'::jsonb),
  ('seed-v1', 'noun[n]',    'Noun', '{"valid_subtypes": ["n"]}'::jsonb),
  ('seed-v1', 'verb[any]',  'Verb', '{"transitivity": "any"}'::jsonb);

INSERT INTO content.pool_members (
  dataset_version,
  pool_id,
  vocab_id
) VALUES
  ('seed-v1', 'noun[n|pn]', 'ebec658463:noun'),
  ('seed-v1', 'noun[n|pn]', '2dacb910b2:noun'),
  ('seed-v1', 'noun[n|pn]', 'd727a76b22:noun'),
  ('seed-v1', 'noun[n|pn]', '9f074820b1:noun'),
  ('seed-v1', 'noun[n]',    'ebec658463:noun'),
  ('seed-v1', 'noun[n]',    '2dacb910b2:noun'),
  ('seed-v1', 'noun[n]',    '9f074820b1:noun'),
  ('seed-v1', 'verb[any]',  'ada066edfd:verb'),
  ('seed-v1', 'verb[any]',  '321963ed35:verb'),
  ('seed-v1', 'verb[any]',  'ae0cc00f94:verb');

INSERT INTO content.vocab_candidate_pools (
  dataset_version,
  id,
  role,
  constraints
) VALUES
  ('seed-v1', 'noun[n|pn]', 'Noun', '{"valid_subtypes": ["n", "pn"]}'::jsonb),
  ('seed-v1', 'noun[n]',    'Noun', '{"valid_subtypes": ["n"]}'::jsonb),
  ('seed-v1', 'verb[any]',  'Verb', '{"transitivity": "any"}'::jsonb);

INSERT INTO content.vocab_pool_members (
  dataset_version,
  vocab_pool_id,
  vocab_id
) VALUES
  ('seed-v1', 'noun[n|pn]', 'ebec658463:noun'),
  ('seed-v1', 'noun[n|pn]', '2dacb910b2:noun'),
  ('seed-v1', 'noun[n|pn]', 'd727a76b22:noun'),
  ('seed-v1', 'noun[n|pn]', '9f074820b1:noun'),
  ('seed-v1', 'noun[n]',    'ebec658463:noun'),
  ('seed-v1', 'noun[n]',    '2dacb910b2:noun'),
  ('seed-v1', 'noun[n]',    '9f074820b1:noun'),
  ('seed-v1', 'verb[any]',  'ada066edfd:verb'),
  ('seed-v1', 'verb[any]',  '321963ed35:verb'),
  ('seed-v1', 'verb[any]',  'ae0cc00f94:verb');

INSERT INTO content.grammar_candidate_pools (
  dataset_version,
  id,
  role,
  constraints,
  bundle_id,
  max_jlpt_level
) VALUES
  ('seed-v1', 'noun[n|pn]@bare@N5', 'Noun', '{"valid_subtypes": ["n", "pn"]}'::jsonb, 'bare', 'N5'),
  ('seed-v1', 'noun[n]@bare@N5',    'Noun', '{"valid_subtypes": ["n"]}'::jsonb, 'bare', 'N5');

INSERT INTO content.grammar_forms (
  dataset_version,
  id,
  template_id,
  written,
  result_role,
  result_head_slot,
  result_features
) VALUES
  (
    'seed-v1',
    'n1-no-n2#n1=bare|n2=bare',
    'n1-no-n2',
    'N1(bare)のN2(bare)',
    'Noun',
    'n2',
    '{"shape": "bare"}'::jsonb
  ),
  (
    'seed-v1',
    'v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.polite',
    'v-hou-ga-ii',
    'V1(ta)ほうがいい(polite)',
    'Adjective',
    'ii',
    '{"shape": "predicative", "tense": "nonpast", "polarity": "aff", "politeness": "polite"}'::jsonb
  );

INSERT INTO content.grammar_slots (
  dataset_version,
  form_id,
  position,
  slot_id,
  role,
  surface,
  reading,
  lexeme_id,
  lexeme_inline,
  pool_id,
  vocab_pool_id,
  grammar_pool_id,
  alias,
  features,
  bundle_id,
  quiz_types,
  excluded_distractors
) VALUES
  (
    'seed-v1',
    'n1-no-n2#n1=bare|n2=bare',
    0,
    'n1',
    'Noun',
    NULL,
    NULL,
    NULL,
    NULL,
    'noun[n|pn]',
    'noun[n|pn]',
    'noun[n|pn]@bare@N5',
    'bare',
    '{"shape": "bare"}'::jsonb,
    'bare',
    ARRAY[]::text[],
    NULL
  ),
  (
    'seed-v1',
    'n1-no-n2#n1=bare|n2=bare',
    1,
    'no',
    'Particle',
    'の',
    'の',
    NULL,
    NULL,
    NULL,
    NULL,
    NULL,
    NULL,
    NULL,
    NULL,
    ARRAY['particle']::text[],
    ARRAY[]::text[]
  ),
  (
    'seed-v1',
    'n1-no-n2#n1=bare|n2=bare',
    2,
    'n2',
    'Noun',
    NULL,
    NULL,
    NULL,
    NULL,
    'noun[n]',
    'noun[n]',
    'noun[n]@bare@N5',
    'bare',
    '{"shape": "bare"}'::jsonb,
    'bare',
    ARRAY[]::text[],
    NULL
  ),
  (
    'seed-v1',
    'v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.polite',
    0,
    'v1',
    'Verb',
    NULL,
    NULL,
    NULL,
    NULL,
    'verb[any]',
    'verb[any]',
    NULL,
    'ta',
    '{"shape": "attributive", "tense": "past", "polarity": "aff", "voice": "active"}'::jsonb,
    'attr.past.aff.active',
    ARRAY['form']::text[],
    NULL
  ),
  (
    'seed-v1',
    'v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.polite',
    1,
    'hou',
    'Fixed',
    'ほう',
    'ほう',
    NULL,
    NULL,
    NULL,
    NULL,
    NULL,
    NULL,
    NULL,
    NULL,
    ARRAY[]::text[],
    NULL
  ),
  (
    'seed-v1',
    'v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.polite',
    2,
    'ga',
    'Particle',
    'が',
    'が',
    NULL,
    NULL,
    NULL,
    NULL,
    NULL,
    NULL,
    NULL,
    NULL,
    ARRAY['particle']::text[],
    ARRAY[]::text[]
  ),
  (
    'seed-v1',
    'v-hou-ga-ii#v1=attr.past.aff.active|ii=pred.nonpast.aff.polite',
    3,
    'ii',
    'Fixed',
    NULL,
    NULL,
    'e37a087c0f:adj',
    NULL,
    NULL,
    NULL,
    NULL,
    'polite',
    '{"shape": "predicative", "tense": "nonpast", "polarity": "aff", "politeness": "polite"}'::jsonb,
    'pred.nonpast.aff.polite',
    ARRAY[]::text[],
    NULL
  );

INSERT INTO content.grammar_pool_members (
  dataset_version,
  grammar_pool_id,
  candidate_form_id
) VALUES
  ('seed-v1', 'noun[n|pn]@bare@N5', 'n1-no-n2#n1=bare|n2=bare'),
  ('seed-v1', 'noun[n]@bare@N5',    'n1-no-n2#n1=bare|n2=bare');

INSERT INTO content.slot_grammar_candidates (
  dataset_version,
  form_id,
  position,
  candidate_form_id
) VALUES
  ('seed-v1', 'n1-no-n2#n1=bare|n2=bare', 0, 'n1-no-n2#n1=bare|n2=bare'),
  ('seed-v1', 'n1-no-n2#n1=bare|n2=bare', 2, 'n1-no-n2#n1=bare|n2=bare');

COMMIT;
