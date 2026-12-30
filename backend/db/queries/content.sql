-- name: GetLiveDatasetVersion :one
SELECT
  id,
  status,
  openjlpt_ref,
  templates_hash,
  spec_hash,
  summary,
  created_at,
  promoted_at
FROM content.dataset_versions
WHERE status = 'live'
LIMIT 1;

-- name: ListVocabByVersion :many
SELECT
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
FROM content.vocab
WHERE dataset_version = $1
ORDER BY id ASC;

-- name: ListGrammarTemplatesByVersion :many
SELECT
  dataset_version,
  id,
  written,
  jlpt_level,
  topics,
  description,
  source
FROM content.grammar_templates
WHERE dataset_version = $1
ORDER BY id ASC;

-- name: ListGrammarFormsByVersion :many
SELECT
  dataset_version,
  id,
  template_id,
  written,
  result_role,
  result_head_slot,
  result_features
FROM content.grammar_forms
WHERE dataset_version = $1
ORDER BY id ASC;

-- name: ListVocabCandidatePoolsByVersion :many
SELECT
  dataset_version,
  id,
  role,
  constraints
FROM content.vocab_candidate_pools
WHERE dataset_version = $1
ORDER BY id ASC;

-- name: ListVocabPoolMembersByVersion :many
SELECT
  dataset_version,
  vocab_pool_id,
  vocab_id
FROM content.vocab_pool_members
WHERE dataset_version = $1
ORDER BY vocab_pool_id ASC, vocab_id ASC;

-- name: ListGrammarCandidatePoolsByVersion :many
SELECT
  dataset_version,
  id,
  role,
  constraints,
  bundle_id,
  max_jlpt_level
FROM content.grammar_candidate_pools
WHERE dataset_version = $1
ORDER BY id ASC;

-- name: ListGrammarPoolMembersByVersion :many
SELECT
  dataset_version,
  grammar_pool_id,
  candidate_form_id
FROM content.grammar_pool_members
WHERE dataset_version = $1
ORDER BY grammar_pool_id ASC, candidate_form_id ASC;

-- name: ListGrammarSlotsByVersion :many
SELECT
  dataset_version,
  form_id,
  position,
  slot_id,
  role,
  surface,
  reading,
  lexeme_id,
  lexeme_inline,
  alias,
  features,
  bundle_id,
  quiz_types,
  excluded_distractors,
  vocab_pool_id,
  grammar_pool_id,
  collocates_with_slot
FROM content.grammar_slots
WHERE dataset_version = $1
ORDER BY form_id ASC, position ASC;

-- name: ListSlotCollocationPoolsByVersion :many
SELECT
  dataset_version,
  form_id,
  slot_id,
  driver_vocab_id,
  vocab_pool_id,
  grammar_pool_id
FROM content.slot_collocation_pools
WHERE dataset_version = $1
ORDER BY form_id ASC, slot_id ASC, driver_vocab_id ASC;
