# Data Pipeline Developer Guide

The `data-pipeline/` (`luckybenkyou_pipeline`) package fetches OpenJLPT vocabulary and compiles hand-authored grammar templates into validated, versioned datasets. For system-wide architecture and grammar slot mechanics, see [the root developer guide](../dev-guide.md).

## Overview

```mermaid
flowchart LR
    OpenJLPT["OpenJLPT"] --> Fetch["fetch/"]
    WNJA["WN-JA + OEWN"] --> Fetch
    SpecDir["spec/"] --> Spec["spec.py"]
    Tpl["`templates/
    grammar/`"] --> Build["`process/
    build.py`"]

    subgraph dp["data-pipeline/"]
        Fetch --> Build
        Spec --> Build
        Spec --> Val["`validate/
        validator.py`"]
        Build --> Load["`load/
        postgres.py`"]
    end

    Load --> DB[("`supabase/
    content.*`")]
```
*End-to-end pipeline flow from dictionary fetching and contract loading through build processing to Postgres.*

This guide follows execution order from contract loading and vocabulary fetching through build processing and Postgres loading, matching the diagram above. The CLI in [`cli.py`](../../data-pipeline/src/luckybenkyou_pipeline/cli.py) exposes eight subcommands (`fetch`, `build`, `validate`, `load`, `diff`, `promote`, `prune`, `all`) across four packages:
- **Fetch (`fetch/`):** Downloads OpenJLPT vocabulary and WordNet dictionaries locally and records their upstream versions.
- **Process (`process/`):** Normalizes vocabulary, assigns semantic tags to nouns, builds shared word pools, expands grammar templates, links nested candidates, and detects sibling particle distractors.
- **Validate (`validate/`):** Checks vocabulary, templates, and built output against `spec/` contracts.
- **Load (`load/`):** Writes versioned staging rows to `supabase/` `content.*`, diffs against `live`, promotes, and prunes retired versions.

## Sub-Components

### Spec Loader
**Purpose:** Loads shared contracts from `spec/` so Python, Go, and TypeScript agree on valid grammar forms and conjugation classes.

**Key files:** [`spec.py`](../../data-pipeline/src/luckybenkyou_pipeline/spec.py)

The `spec/` directory is the single source of truth shared across the pipeline, the Go backend, and the frontend clients. `load_spec()` reads those contract files into a `LoadedSpec` bundle and computes a combined SHA-256 `spec_hash` for version tracking. It provides form rules, supported conjugation classes, and JSON validation schemas; see [`spec/README.md`](../../spec/README.md) for the full contract layout.

### Fetch Stage
**Purpose:** Downloads OpenJLPT vocabulary and WordNet dictionaries locally and records their upstream versions so built datasets stay traceable.

**Key files:** [`fetch/openjlpt.py`](../../data-pipeline/src/luckybenkyou_pipeline/fetch/openjlpt.py), [`fetch/wordnet.py`](../../data-pipeline/src/luckybenkyou_pipeline/fetch/wordnet.py)

1. Resolves the requested OpenJLPT branch or tag to an exact GitHub commit hash.
2. Downloads each requested JLPT level file from jsDelivr and saves it under `data/raw/`.
3. Falls back to the CDN ETag if GitHub resolution fails, then writes the resolved version to `metadata.json` so every build traces back to an exact dictionary snapshot.
4. Downloads the pinned Japanese and English WordNet dictionaries into `data/wn/` and records their versions in `metadata.json` so offline noun tagging is repeatable.

### Build & Processing Stage
**Purpose:** Transforms raw vocabulary and hand-authored templates into validated, candidate-linked datasets ready for Postgres.

**Key files:** [`process/build.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/build.py)

```mermaid
flowchart LR
    subgraph proc_vocab["process/"]
        Vocab["vocab.py"] --> SemColloc["`Semantic &
        Collocation
        (see §2)`"]
    end

    Tpl["`templates/
    grammar/`"] --> ValPre["`validate/
    validator.py
    (pre-check)`"]
    SemColloc --> ValPre

    subgraph proc_build["process/"]
        Pools["`vocab_
        pools.py`"]
        Expand["expand.py"]
        Match["matching.py"] -.-> Pools
        Match -.-> Expand
        Match -.-> Cand["`grammar_
        pools.py`"]
        Match -.-> Colloc["`collocations.
        py`"]
        Pools --> Cand
        Expand --> Cand
        Cand --> Colloc
        Colloc --> Sib["siblings.py"]
    end

    proc_vocab -.-> proc_build
    ValPre --> Pools
    ValPre --> Expand
    Pools --> ValPost["`validate/
    validator.py
    (post-check)`"]
    Sib --> ValPost
```
*Internal build steps coordinated by `process/build.py`, from vocabulary normalization and collocation resolution to post-check validation.*

`build_dataset()` in `process/build.py` runs ten steps in strict order:
1. Normalize raw OpenJLPT entries into typed part-of-speech records ([`process/vocab.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/vocab.py)).
2. Assign semantic tags to nouns offline using Japanese WordNet and temporary overrides, splitting dual-animacy nouns into separate senses ([`process/noun_semantics.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/noun_semantics.py), [`process/noun_semantic_overrides.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/noun_semantic_overrides.py)).
3. Resolve verb-argument collocations offline from WordNet verb anchors and overrides, expanding split verbs into separate senses ([`process/verb_collocations.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/verb_collocations.py), [`process/verb_collocation_overrides.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/verb_collocation_overrides.py)).
4. Check normalized vocabulary against `spec/` vocabulary schemas, supported conjugation classes, and semantic tag rules ([`validate/validator.py`](../../data-pipeline/src/luckybenkyou_pipeline/validate/validator.py)).
5. Load hand-authored templates, validate them against `spec/`, filter by requested JLPT levels, and lint fixed-verb collocations ([`validate/validator.py`](../../data-pipeline/src/luckybenkyou_pipeline/validate/validator.py)).
6. Group eligible vocabulary IDs into shared vocab candidate pools ([`process/vocab_pools.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/vocab_pools.py)), skipping collocated noun slots.
7. Expand compact grammar templates into concrete form variants with standard feature bundles ([`process/expand.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/expand.py)).
8. Group compatible nested grammar forms into grammar candidate pools ([`process/grammar_pools.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/grammar_pools.py)) via [`process/matching.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/matching.py), skipping slots with `allow_nesting: false` and collocated noun slots.
9. Pre-compute narrowed vocab and grammar pools per driver verb for collocated noun slots, narrow driver verb pools, and prune unreachable pools ([`process/collocations.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/collocations.py)).
10. Detect sibling particle alternatives ([`process/siblings.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/siblings.py)) and validate the assembled dataset against `spec/` output contracts ([`validate/validator.py`](../../data-pipeline/src/luckybenkyou_pipeline/validate/validator.py)).

The orchestrator returns a `BuildArtifact`—a single validated package containing vocabulary, expanded grammar, raw templates, and version hashes. Passing this package to the Postgres loader or saving it locally as JSON lets validation and loading run as separate commands.

#### 1. Vocabulary Normalization
**Purpose:** Splits raw dictionary entries into typed part-of-speech records and checks that every conjugation class is supported.

**Key files:** [`process/vocab.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/vocab.py), [`models/vocab.py`](../../data-pipeline/src/luckybenkyou_pipeline/models/vocab.py), [`validate/validator.py`](../../data-pipeline/src/luckybenkyou_pipeline/validate/validator.py)

OpenJLPT entries often list words with multiple parts of speech on one record. `normalize_vocab()` splits each entry into separate typed records (`Noun`, `Verb`, `Adjective`, or `Adverb`) and removes duplicates by record ID in first-appearance order. For `vs` (suru-verb) entries, it appends `する` (`suru`) so they inflect like standard verbs.

```mermaid
---
config:
  layout: elk
---
classDiagram
    class VocabRecord {
        <<union>>
        +id: str
        +word: str
        +reading: str
        +romaji: str
        +meanings: list[str]
        +conj_class: str
        +role: str
    }

    class NounRecord {
        +role: "Noun"
    }
    class NounSubtype {
        <<enumeration>>
        "n"
        "n-pref"
        "n-suf"
        "num"
        "pn"
    }
    NounRecord o--> "1..*" NounSubtype : noun_subtypes

    class VerbRecord {
        +role: "Verb"
        +is_transitive: bool
        +is_intransitive: bool
    }
    class AdjectiveRecord {
        +role: "Adjective"
    }
    class AdverbRecord {
        +role: "Adverb"
    }

    VocabRecord <|-- NounRecord
    VocabRecord <|-- VerbRecord
    VocabRecord <|-- AdjectiveRecord
    VocabRecord <|-- AdverbRecord
```
*Normalized `VocabRecord` union and role-specific subclasses produced by `process/vocab.py`.*

- **Omitted base metadata:** `openjlpt_id`, `jmdict_id`, and `jlpt_level` are omitted from `VocabRecord` in the diagram above for clarity.
- **Contract check:** `validate_vocab()` checks that no duplicate record IDs exist and every `conj_class` appears in `spec.supported_classes`.

#### 2. Semantic Tagging & Verb Collocations
**Purpose:** Gives nouns and verbs offline meaning constraints so generated sentences pair natural subjects, objects, destinations, and instruments with each verb.

**Key files:** [`process/noun_semantics.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/noun_semantics.py), [`process/noun_semantic_overrides.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/noun_semantic_overrides.py), [`process/verb_collocations.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/verb_collocations.py), [`process/verb_collocation_overrides.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/verb_collocation_overrides.py), [`process/collocations.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/collocations.py), [`validate/validator.py`](../../data-pipeline/src/luckybenkyou_pipeline/validate/validator.py)

```mermaid
flowchart LR
    NCfg["`wn_noun_anchor
    _map.json &
    overrides`"] --> NounS["`noun_
    semantics.py`"]
    VCfg["`wn_verb_anchor
    _map.json &
    overrides`"] --> VerbC["`verb_
    collocations.py`"]

    subgraph dp_sem["data-pipeline/"]
        NounS --> Lint["`validator.py
        (fixed-verb)`"]
        VerbC --> Lint
        VerbC --> Pools["`collocations.py
        (narrow pools)`"]
        NounS --> Pools
    end
```
*Offline noun tagging, verb collocation lookup, fixed-verb linting, and narrowed pool pre-computation.*

- **Noun tagging (`noun_semantics.py`, `noun_semantic_overrides.py`):** Maps nouns through exact Open English WordNet noun anchors and enforces one animacy tag per tagged noun. Overrides fill WordNet gaps (kana words, pronouns, calendar days), strip noisy senses, and separate dual-meaning nouns.
- **Verb collocations (`verb_collocations.py`, `verb_collocation_overrides.py`):** Queries Japanese WordNet (including `stem+する` forms) and climbs exact verb anchors without broad domain guesses. Overrides encode Japanese-specific verb distinctions that English WordNet collapses (such as `着る` vs. `はく`, or `いる` vs. `ある`).
- **Fixed-verb linting (`validator.py`):** Checks tagged `NounSlot` items paired with a following `FixedLexemeSlot` verb via unambiguous particles (`を`, `へ`, non-potential `が`, non-time `に`, non-instrument `で`). When WordNet data is absent, it still checks templates using self-contained overrides.
- **Narrowed pool building (`collocations.py`):** Intersects slot and verb tags through tag implication rules, drops driver verbs that leave an empty noun pool, narrows driver pools, and prunes unused pools.

##### Override Operations
Overrides in [`noun_semantic_overrides.json`](../../data-pipeline/config/noun_semantic_overrides.json) and [`verb_collocation_overrides.json`](../../data-pipeline/config/verb_collocation_overrides.json) adjust WordNet output deterministically before pool building:

| Operation / Filter | Why It Exists | Noun Example | Verb Example |
|---|---|---|---|
| `set` | Replace missing, wrong, or noisy WordNet entries with an exact tag set | `あなた` → `["person"]` (absent from WordNet); `コート` → `["upper_wear"]` | `はく` → `{"object": ["footwear"]}`; `いる` (`jmdict_id=1577980`) → `{"subject": ["animate"], "location": ["place"]}` |
| `add` | Keep valid WordNet tags and supply missing narrow or argument tags | `セーター` + `["upper_wear"]`; `新聞` + `["text"]` | Add `{"location": ["place"]}` to a verb's WordNet `object` tag |
| `remove` | Strip noisy English polysemy inherited from WordNet | `スリッパ` − `["person"]`; `足` − `["food"]`; `雨` − `["drink"]` | Remove an unwanted inherited argument tag without replacing the whole entry |
| `split` | Separate one entry whose distinct meanings require different pools (`<id>#<sense>`) | `魚` → `魚#animal` (`animate`) and `魚#food` (`food`, `inanimate`) | Polysemous verb senses such as `かける` (`phone` → `target: person` vs. `glasses` → `object: eyewear`) |
| `when` *(verbs)* | Adjust argument tags when inflection features (such as voice) change case marking | — | `{"voice": "potential"}` adding `{"subject": ["food"]}` for `食べられる` |

Homographs sharing the same written word and reading (such as animate `いる` vs. `要る`) can be disambiguated with `jmdict_id`.

#### 3. Template Loading & Pre-Validation
**Purpose:** Loads hand-authored grammar templates and catches structural or expansion errors before processing starts.

**Key files:** [`validate/validator.py`](../../data-pipeline/src/luckybenkyou_pipeline/validate/validator.py), [`models/template.py`](../../data-pipeline/src/luckybenkyou_pipeline/models/template.py)

Hand-authored grammar templates are compact JSON definitions that describe Japanese grammar patterns without listing every conjugation manually. `load_and_validate_templates()` validates every template file against `spec/` schemas, checks slot and target rules, and runs a dry-run expansion so broken templates fail fast before pooling or full expansion.

```mermaid
---
config:
  layout: elk
---
classDiagram
    class GrammarTemplate {
        +id: str
        +written: str
        +jlpt_level: JLPTLevel
        +topics: list[str]
        +description: str
    }

    class TemplateSlot {
        <<union>>
        +id: str
        +role: str
    }
    class FixedSurfaceSlot {
        +role: "Fixed"
        +surface: str
    }
    class FixedLexemeSlot {
        +role: "Fixed"
        +lexeme: str | InlineLexemeSpec
        +form: str | None
        +forms: list[str] | None
        +vary: VarySpec | None
    }
    class ParticleSlot {
        +role: "Particle"
        +surface: str
    }

    TemplateSlot <|-- FixedSurfaceSlot
    TemplateSlot <|-- FixedLexemeSlot
    TemplateSlot <|-- ParticleSlot

    class Result {
        <<union>>
    }
    class FollowResult {
        +follows: str
    }
    class ExplicitResult {
        +role: InflectableRole
        +form: str
    }
    Result <|-- FollowResult
    Result <|-- ExplicitResult

    GrammarTemplate o--> "1..*" TemplateSlot : slots
    GrammarTemplate o--> "1" Result : result
```
*Hand-authored `GrammarTemplate` model showing its core `slots` and `result` structure.*

- **`slots`:** Ordered pattern pieces, including particles (`ParticleSlot`), literal fixed text for the grammar template (`FixedSurfaceSlot`), fixed words that still conjugate (`FixedLexemeSlot`), and four inflectable role slots omitted from the diagram above (`NounSlot`, `VerbSlot`, `AdjectiveSlot`, `AdverbSlot`).
- **`result`:** Declares the grammatical properties of the whole pattern using either `FollowResult` (copying a head slot) or `ExplicitResult` (setting a fixed role and form).

#### 4. Candidate Pooling
**Purpose:** Groups eligible vocabulary IDs into shared pools based on each slot's role and static word filters.

**Key files:** [`process/vocab_pools.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/vocab_pools.py), [`process/matching.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/matching.py), [`process/expand.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/expand.py)

Candidate pooling runs before template expansion because pool membership depends only on a slot's role and static word filters, not on its target grammar `form` or `vary` axes (such as tense or politeness). `process/vocab_pools.py` delegates all role and word constraint checks to the shared matcher in `process/matching.py`, producing one `VocabCandidatePool` per unique role and constraint pair.

| Slot type | Constraint source | Standard `vocab_pool_id` example |
|---|---|---|
| `NounSlot` | Sorted `valid_subtypes` | `noun[n\|pn]` |
| `VerbSlot` | `transitivity` (`vt`, `vi`, `any`) | `verb[vt]` |
| `AdjectiveSlot` | Sorted `adj_classes` or omitted | `adj[adj-i]`, `adj[any]` |
| `AdverbSlot` | None | `adv[any]` |

```mermaid
---
config:
  layout: elk
---
classDiagram
    class VocabCandidatePool {
        +id: str
        +role: InflectableRole
        +constraints: dict
    }
    class VocabRecord {
        <<union>>
        +id: str
        +role: str
    }

    VocabCandidatePool --> "*" VocabRecord : vocab_ids
```
*Stage-scoped `VocabCandidatePool` output linking standard pool IDs to matching `VocabRecord` IDs.*

Each `VocabCandidatePool` stores the shared constraint rules and sorted `vocab_ids` list referenced by expanded slots.

#### 5. Template Expansion
**Purpose:** Expands compact grammar templates into concrete form variants with standard feature bundles.

**Key files:** [`process/expand.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/expand.py), [`models/filled.py`](../../data-pipeline/src/luckybenkyou_pipeline/models/filled.py)

A lexeme is a fixed dictionary word inside a grammar pattern that still has to be conjugated, such as `いい` in `～ほうがいい`. `expand_templates()` turns each template into concrete quiz-ready variants in five steps:
1. **Expand `form` and `vary` bundles:** Resolves each slot's target forms and variation axes against `spec/` into standard, duplicate-free feature bundles.
2. **Link fixed lexemes:** Matches each `FixedLexemeSlot` to a normalized vocabulary entry via `lexeme_id`, or embeds an inline lexeme fallback when the word is absent from the vocabulary.
3. **Assign pools and quiz tags:** Attaches the matching `vocab_pool_id` to inflectable slots and sets default `quiz` types (`["particle"]`, `["form"]`, or `[]` for fixed and bare slots).
4. **Combine slot variants:** Takes every combination across slots and assigns a deterministic `form_id`.
5. **Resolve `ExpandedResult`:** Computes the whole pattern's output grammatical properties:
   - **`FollowResult`:** Copies role, features, `bundle_id`, and constraints from the target head slot.
   - **`ExplicitResult`:** Resolves the declared role, form alias, and constraints directly.

```mermaid
---
config:
  layout: elk
---
classDiagram
    class ExpandedGrammarForm {
        +id: str
        +template_id: str
        +written: str
    }
    class ExpandedSlot {
        +id: str
        +role: SlotRole
        +vocab_pool_id: str | None
        +grammar_pool_id: str | None
        +bundle_id: str | None
        +quiz: list[QuizType]
        +grammar_candidates: list[str]
        +excluded_distractors: list[str]
    }
    class ExpandedResult {
        +role: InflectableRole
        +head: str | None
        +bundle_id: str
        +constraints: dict | None
    }
    class FeatureBundle {
        +shape: str
        +tense: str | None
        +polarity: str | None
        +politeness: str | None
        +voice: str | None
        +desire: str | None
    }

    ExpandedGrammarForm o--> "1..*" ExpandedSlot : slots
    ExpandedGrammarForm o--> "1" ExpandedResult : result
    ExpandedSlot o--> "0..1" FeatureBundle : features
    ExpandedResult o--> "1" FeatureBundle : features
```
*Stage-scoped `ExpandedGrammarForm` output produced by `process/expand.py`.*

In this stage, `grammar_candidates` and `excluded_distractors` start empty (`[]`) and are populated in the next step. Allowed `FeatureBundle` values from [`models/filled.py`](../../data-pipeline/src/luckybenkyou_pipeline/models/filled.py):

| Field | Allowed values |
|---|---|
| `shape` | Required string from `spec/forms.yaml` `role_shapes` |
| `tense` | `"nonpast"`, `"past"`, or `null` |
| `polarity` | `"aff"`, `"neg"`, or `null` |
| `politeness` | `"plain"`, `"polite"`, or `null` |
| `voice` | `"active"`, `"passive"`, `"causative"`, `"causative_passive"`, `"potential"`, or `null` |
| `desire` | `"none"`, `"tai"`, or `null` |

#### 6. Slot Enrichment & Final Validation
**Purpose:** Links deduplicated nested grammar pools, excludes valid sibling particles from quiz distractors, and validates the complete output against `spec/`.

**Key files:** [`process/grammar_pools.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/grammar_pools.py), [`process/matching.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/matching.py), [`process/siblings.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/siblings.py), [`validate/validator.py`](../../data-pipeline/src/luckybenkyou_pipeline/validate/validator.py)

Some grammar patterns can fill an inflectable slot inside another pattern (for example, a conjugated verb phrase filling a verb slot). `populate_grammar_pools()` uses the shared trait matcher in `process/matching.py` to group compatible child forms into deduplicated `GrammarCandidatePool` entries keyed by `(role, constraints, bundle_id, max_jlpt_level)`. Here, `max_jlpt_level` is the enclosing (parent) template's JLPT level—the maximum difficulty allowed for nested child forms (`N5 <= N4 <= N3 <= N2 <= N1`), so an N5 pattern never embeds N4–N1 grammar.

```mermaid
---
config:
  layout: elk
---
classDiagram
    class ExpandedSlot {
        +id: str
        +grammar_pool_id: str | None
    }
    class VocabCandidatePool {
        +id: str
        +constraints: dict
    }
    class GrammarCandidatePool {
        +id: str
        +bundle_id: str
        +max_jlpt_level: str
    }
    class ExpandedGrammarForm {
        +id: str
        +result: ExpandedResult
    }

    ExpandedSlot --> "0..1" VocabCandidatePool : vocab_pool_id
    ExpandedSlot --> "0..1" GrammarCandidatePool : grammar_pool_id
    GrammarCandidatePool --> "*" ExpandedGrammarForm : form_ids
```
*Cross-model links populated on `ExpandedSlot` by `process/grammar_pools.py`.*

Multiple templates can share identical surrounding slots and differ only at one particle position (such as `は` vs. `が`). `populate_excluded_distractors()` records those valid alternative surfaces in `excluded_distractors` so quiz generation never offers a valid sibling particle as a wrong answer.

The `spec/` output schema guarantees that the Go backend receives self-consistent pools, forms, and feature bundles. `validate_filled_output()` verifies the assembled output:
- Checks that the output matches `filled-grammar.schema.json` and the loaded `spec_version`.
- Checks that form and slot IDs are unique and all referenced templates, pools, candidates, and head slots exist.
- Ensures that every pool member and `lexeme_id` exists in the normalized vocabulary when vocabulary is supplied.
- Ensures that inline lexeme conjugation classes, slot and result features, and `bundle_id` values match `spec/`.

The standalone `pipeline validate` command runs template, vocabulary (when present), and filled output validation checks on saved files.

### Postgres Loader
**Purpose:** Loads staged datasets into Postgres `content.*`, diffs staging against `live`, promotes versions atomically, and prunes old retired versions.

**Key files:** [`load/postgres.py`](../../data-pipeline/src/luckybenkyou_pipeline/load/postgres.py)

```mermaid
sequenceDiagram
    box transparent data-pipeline/
        participant CLI as cli.py
        participant Loader as load/postgres.py
    end
    participant DB as supabase/<br/>content.*

    CLI->>+Loader: load_to_staging()
    Loader->>+DB: Stage & verify rows
    DB-->>-Loader: Row counts OK
    Loader-->>-CLI: version_id

    CLI->>+Loader: compute_diff_<br/>markdown()
    Loader->>+DB: Compare staging/live
    DB-->>-Loader: Snapshot diffs
    Loader-->>-CLI: Markdown diff

    CLI->>+Loader: promote_version()
    Loader->>+DB: Swap staging to live
    DB-->>-Loader: Promoted
    deactivate Loader

    CLI->>+Loader: prune_retired_<br/>versions()
    Loader->>+DB: Delete old retired
    DB-->>-Loader: Deleted count
    deactivate Loader
```
*Staging load with row-count verification, diff inspection, atomic promotion, and retired version pruning.*

- **Stage a new dataset safely (`load_to_staging()`):** Writes new rows into an isolated `staging` version so in-flight loads never disrupt `live` quiz traffic or overwrite `retired` snapshots. Pipelined `INSERT` statements satisfy Postgres Row-Level Security rules (which block `COPY`), and transactional row-count checks catch partial loads before committing.
- **Preview changes before publishing (`compute_diff_markdown()`):** Compares the staged dataset against the current `live` version in a readable Markdown diff so operators can catch unexpected additions or missing records before going live.
- **Promote staging to live atomically (`promote_version()`):** Swaps `staging` to `live` inside a single Postgres transaction (`content.promote_dataset_version()`) so the backend never sees a half-published or empty dataset.
- **Bound storage growth (`prune_retired_versions()`):** Deletes older `retired` snapshots via `content.prune_retired_versions()` while keeping the three newest by default, preventing unbounded table growth while preserving recent rollback history.

## Testing & Verification

**Strategy & isolation:** 
- Unit and golden tests make zero network calls, using `httpx.MockTransport` for HTTP fetching and the frozen 27-entry [`openjlpt-n5-sample.json`](../../data-pipeline/tests/fixtures/openjlpt-n5-sample.json) fixture (covering all 21 conjugation classes). 
- Integration tests run as a non-superuser `NOSUPERUSER NOBYPASSRLS` role inheriting `pipeline_writer` and read back under `SET LOCAL ROLE backend_reader` so permission bugs cannot hide behind superuser access.

| Layer / Focus | Test File(s) | What It Guards Against |
|---|---|---|
| **Spec & models** | [`test_spec_and_models.py`](../../data-pipeline/tests/unit/test_spec_and_models.py) | Contract drift between `spec/` and Pydantic models, invalid slot unions, and broken JSON round-trips. |
| **Fetch provenance** | [`test_fetch.py`](../../data-pipeline/tests/unit/test_fetch.py) | Live network calls, broken UTF-8 Japanese output, and missing provenance fallback when GitHub API rate-limits. |
| **Vocab normalization** | [`test_vocab.py`](../../data-pipeline/tests/unit/test_vocab.py) | Unmapped OpenJLPT tags, dropped conjugation classes, and missing `する` suffixes on `vs` verbs. |
| **Template expansion** | [`test_expand.py`](../../data-pipeline/tests/unit/test_expand.py) | Invalid feature bundles, broken fixed-lexeme lookup or inline fallback, and duplicate `form_id` collisions. |
| **Pools, candidates & siblings** | [`test_pools_candidates_siblings.py`](../../data-pipeline/tests/unit/test_pools_candidates_siblings.py) | Grammatically invalid recursive nesting and ambiguous multiple-choice particle questions (ADR 0011 single-answer policy). |
| **Contract validator** | [`test_validator.py`](../../data-pipeline/tests/unit/test_validator.py) | Checked-in templates drifting from JSON Schema/spec rules and corrupt artifacts reaching Postgres. |
| **Loader unit & CLI guards** | [`test_postgres_load_unit.py`](../../data-pipeline/tests/unit/test_postgres_load_unit.py), [`test_cli_and_diff.py`](../../data-pipeline/tests/unit/test_cli_and_diff.py) | Accidental `COPY` regressions blocked by RLS, negative prune retention, unreadable diffs, and wasted work on misconfigured CLI flags. |
| **Golden build snapshot** | [`test_golden_build.py`](../../data-pipeline/tests/golden/test_golden_build.py) | Unintended behavioral or serialization drift across the full build pipeline against `expected-n5-sample.json`. |
| **Postgres integration** | [`test_postgres_load.py`](../../data-pipeline/tests/integration/test_postgres_load.py) | Broken foreign keys, least-privilege role denials, or non-atomic staging promotion against local Supabase. |

**CI-only & static gates:** `ci-pipeline.yml` runs `ruff`, `pyright`, `vulture` dead-code checks, and spins up `postgres:17` to execute `@pytest.mark.integration`. Local `just test` skips Postgres integration and runs only `tests/unit` and `tests/golden`.

For exact run commands, see [Testing & Verification in README.md](../../data-pipeline/README.md#testing--verification).

## Implemented Features

| ID | Feature | Key files / entry points | Added in |
|---|---|---|---|
| `DP-01` | Fetch OpenJLPT vocabulary with commit SHA pinning | [`fetch/openjlpt.py`](../../data-pipeline/src/luckybenkyou_pipeline/fetch/openjlpt.py) | WP3 |
| `DP-02` | Normalize vocabulary into typed POS records | [`process/vocab.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/vocab.py) | WP3 |
| `DP-03` | Expand `form`/`forms`/`vary` templates into standard bundles ([diagram](#5-template-expansion)) | [`process/expand.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/expand.py) | WP3 |
| `DP-04` | Build shared candidate pools and nested candidates | [`process/vocab_pools.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/vocab_pools.py), [`process/grammar_pools.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/grammar_pools.py) | WP3 |
| `DP-05` | Detect sibling particle `excluded_distractors` | [`process/siblings.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/siblings.py) | WP3 |
| `DP-06` | Validate templates, bundles, and filled output against `spec/` | [`validate/validator.py`](../../data-pipeline/src/luckybenkyou_pipeline/validate/validator.py) | WP3 |
| `DP-07` | Load staging rows via pipelined `INSERT`, diff, and promote atomically ([diagram](#postgres-loader)) | [`load/postgres.py`](../../data-pipeline/src/luckybenkyou_pipeline/load/postgres.py) | WP3, #6 |
| `DP-08` | Prune old retired dataset versions after promotion | [`load/postgres.py`](../../data-pipeline/src/luckybenkyou_pipeline/load/postgres.py), [`cli.py`](../../data-pipeline/src/luckybenkyou_pipeline/cli.py) | #16 |
| `DP-09` | Unify POS slot matching and pool nested grammar candidates by JLPT level | [`process/matching.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/matching.py), [`process/grammar_pools.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/grammar_pools.py) | #43 |
| `DP-10` | Fetch WordNet dictionaries and tag nouns semantically offline | [`fetch/wordnet.py`](../../data-pipeline/src/luckybenkyou_pipeline/fetch/wordnet.py), [`process/noun_semantics.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/noun_semantics.py) | #63 |
| `DP-11` | Apply temporary semantic overrides and split dual-animacy nouns | [`process/noun_semantic_overrides.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/noun_semantic_overrides.py), [`config/noun_semantic_overrides.json`](../../data-pipeline/config/noun_semantic_overrides.json) | #64 |
| `DP-12` | Skip nested grammar pool assignment when `allow_nesting` is `false` | [`models/template.py`](../../data-pipeline/src/luckybenkyou_pipeline/models/template.py), [`process/grammar_pools.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/grammar_pools.py) | #46 |
| `DP-13` | Resolve verb collocations offline, lint fixed-verb templates, and pre-compute narrowed pools | [`process/verb_collocations.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/verb_collocations.py), [`process/collocations.py`](../../data-pipeline/src/luckybenkyou_pipeline/process/collocations.py), [`load/postgres.py`](../../data-pipeline/src/luckybenkyou_pipeline/load/postgres.py) | #65 |
| `DP-14` | Rewrite N5 templates with semantic tags, `allow_nesting: false`, and non-empty pool checks | [`templates/grammar/n5/core.json`](../../data-pipeline/templates/grammar/n5/core.json), [`validate/validator.py`](../../data-pipeline/src/luckybenkyou_pipeline/validate/validator.py) | #66 |
