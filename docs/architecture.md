# LuckyBenkyou Architecture

## System Overview

LuckyBenkyou separates **linguistic/grammatical preprocessing** (Python, offline/monthly) from **quiz assembly and conjugation** (Go, runtime). Shared contracts in `spec/` bind every component across Python, Go, and TypeScript.

```
 OpenJLPT (GitHub)            spec/ (forms, schemas, conjugation rules, OpenAPI)
        │                       │            │                      │
        ▼                       ▼            ▼                      ▼
┌─── data-pipeline (Python) ───┐│            │             ┌── apps/web (React) ──┐
│ fetch -> vocab -> expand     ││            │             │                      │
│ -> pools + candidates        ││            │             │  packages/api-client │
│ -> validate -> load          ││            │             │  packages/quiz-core  │
└──────────────┬───────────────┘│            │             │                      │
               │ dataset_version│            │             │ apps/mobile (Expo)   │
               ▼ (staging->live)│            ▼             └──────────────────────┘
       Supabase Postgres  <──── backend (Go) ────REST──────────────────┘
       schema: content           content snapshot in memory
       schema: app (later)       generator -> conjugator -> blanker -> API
```

## Key Architectural Properties

1. **Grammaticality is decided offline.** `data-pipeline` evaluates slot constraints, builds deduplicated candidate pools (`noun[n|pn]`, `verb[vt]`), computes nested grammar candidates matching both role and target feature bundles, and identifies sibling templates (`excluded_distractors`). The Go backend never re-derives grammar rules.
2. **In-memory content snapshot.** N5 data is ~650 KB and N5–N1 will remain a few megabytes. The Go backend loads the active `live` `dataset_version` into memory at startup and atomically swaps it when `dataset_version` changes. Quiz generation requires zero database round-trips.
3. **Rule-table runtime conjugation.** Conjugation rules and step ordering live as data in `spec/conjugation/`. The pipeline validates every expanded form's bundles against the rule table; the Go backend compiles those rules via `go generate` and rejects snapshots containing unsupported bundles.
4. **Seeded reproducibility.** Every quiz item is uniquely determined by `(dataset_version, form_id, seed)`, enabling deterministic testing and future server-side grading.

## Quiz Request Lifecycle (`POST /v1/quizzes`)

1. Validate request against OpenAPI (`level`, optional `topics`, optional `quiz_types`, `count`, optional `seed`).
2. Filter in-memory `grammar_forms` matching the requested level and topics.
3. Sample a `grammar_form` using the PRNG seeded from `seed`.
4. Recursively fill each slot from its candidate pool or matching nested `grammar_form` (bounded by `max_depth`, default 1).
5. Conjugate every inflectable word (vocab or lexeme-fixed slot) to its slot's feature bundle, yielding surface text, reading, and furigana segments.
6. Select one quizzable slot (`particle` or `form`), construct the blank, hint, and multiple-choice options (excluding `excluded_distractors` for particles).
7. Return `Quiz { id, dataset_version, items[] }`.
