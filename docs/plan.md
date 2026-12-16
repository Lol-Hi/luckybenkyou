# LuckyBenkyou: Project Setup Plan (v1)

## 1. Goals and Principles

**Goal of v1:** an N5 fill-in-the-blank quiz (particle and verb/adjective form questions), generated from OpenJLPT vocab plus hand-written grammar templates, served by a Go API, and shown in a React web app. The structure allows N4–N1, more syllabi, user accounts, more quiz types, and a mobile app to be added later without rework.

| # | Principle |
|---|---|
| P1 | **The pipeline decides what is grammatical; the backend only assembles.** All slot-matching logic is computed offline in Python. |
| P2 | **The `spec/` folder is the single source of truth for shared contracts:** forms, template schema, conjugation rules, and the API. |
| P3 | **One owner for the database schema:** `supabase/migrations`. |
| P4 | **Every dataset is versioned.** The app reads only the `live` version, and switching versions is atomic. |
| P5 | **Quizzes can be reproduced** from `(dataset_version, form_id, seed)`. |
| P6 | **Each component owns its own folders.** An agent only writes in the folders its brief assigns to it. |

## 2. Order of Work

```
Stage 1 (sequential)           Stage 2 (parallel)             Stage 3                Stage 4
WP0 Foundation ─► WP1 Contracts ─┬─► WP2 Database ────┐
                  (user review)  ├─► WP3 Pipeline ────┼─► WP5 Quiz service ─┬─► WP7 Deploy
                                 ├─► WP4 Conjugator ──┘                     │
                                 └─► WP6 Web (against MSW mocks) ───────────┴─► WP8 Mobile
```

- **WP1 is the main checkpoint.** Every later brief treats `spec/` as read-only.
- WP3 can build and validate data before WP2 is finished; only its loader needs WP2.
- WP6 only needs the OpenAPI spec, so it can run alongside WP2–WP5 using MSW mocks.

## 3. Agent Briefs

### WP0: Repository Foundation
- **Owns:** Root files, `docs/`, `.github/` (skeletons), `justfile`.
- **Tasks:** `git init`, `.gitignore`, `.editorconfig`, `.gitattributes`, keep existing `data-pipeline/scripts/` untouched for WP3, root `README.md` + `AGENTS.md`, `docs/*`, ADRs `0001`–`0012`, pnpm workspace skeleton, `justfile`, CI workflow stubs, component `README.md`/`AGENTS.md` stubs.
- **Done when:** `just --list` works, CI stubs are valid YAML, every planned component has its README/AGENTS stub.

### WP1: Contracts
- **Owns:** `spec/`.
- **Tasks:** `forms.yaml` (v1 scope), `grammar-template.schema.json`, `filled-grammar.schema.json`, `conjugation/steps.yaml`, `conjugation/rules.yaml`, `conjugation/golden/*.csv`, `openapi/quiz-api.v1.yaml`, migrated `examples/n5-templates.json` + `examples/filled-grammar-sample.json`, `scripts/check_spec.py`.
- **Done when:** `check_spec.py` passes all schema, YAML, OpenAPI, and golden conjugation checks, and the user approves `spec/`.

### WP2: Database
- **Owns:** `supabase/`, `docs/data-model.md`, `.github/workflows/ci-db.yml`.
- **Reads:** `spec/`.
- **Tasks:** Initialize Supabase CLI project; migrations for `content` tables, indexes, `pipeline_writer`/`backend_reader` roles, grants, and API schema exclusion; atomic promote/retire SQL functions; `seed.sql` fixture; local setup docs.
- **Done when:** `supabase db reset` applies cleanly, `ci-db.yml` passes, `backend_reader` cannot write, promote is atomic.

### WP3: Data Pipeline
- **Owns:** `data-pipeline/`, `.github/workflows/{ci-pipeline,pipeline-refresh}.yml`.
- **Reads:** `spec/`, `supabase/migrations/`.
- **Tasks:** Restructure into `src/` with `uv` and a CLI; expand `form`/`forms`/`vary` aliases into canonical bundles; `follows` by slot ID; `Fixed` role with lexeme lookup; explicit particle slots; deduplicated candidate pools; feature-aware nested grammar matching; sibling `excluded_distractors`; collision-free form IDs (`<template_id>#...`); Postgres `COPY` loader + `promote`; monthly refresh workflow with Environment approval; unit, golden (frozen fixture), schema, and local Postgres integration tests.
- **Done when:** `pipeline all --levels N5` builds valid output and loads/promotes cleanly against local Supabase; CI is green.

### WP4: Conjugation Engine
- **Owns:** `backend/internal/conjugation/`, conjugation codegen.
- **Reads:** `spec/conjugation/`, `spec/forms.yaml`.
- **Tasks:** Generate `rules_gen.go` from `spec/conjugation/`; implement `Conjugate(word, reading, conjClass, bundle) -> {Surface, Reading, Segments}` with kanji/okurigana furigana splitting, explicit errors, and `Supports(bundle, class)`.
- **Done when:** 100% of golden CSV rows pass, fuzz tests never panic, drift check is in CI.

### WP5: Quiz Service
- **Owns:** `backend/` (except `internal/conjugation/`), `.github/workflows/ci-backend.yml`.
- **Reads:** `spec/`, `supabase/migrations/`.
- **Tasks:** Env config, `oapi-codegen` strict server, `sqlc` queries, in-memory `content` snapshot loader with atomic reload and conjugator compatibility check, seeded generator (`max_depth=1`), blanker (single answer, `excluded_distractors`, hints), structured logging, `/v1/health`, Dockerfile, property/handler/testcontainers/OpenAPI contract tests.
- **Done when:** `just dev` serves quizzes from local seed and pipeline output; CI is green.

### WP6: Web App and Shared Packages
- **Owns:** `apps/web/`, `packages/api-client/`, `packages/quiz-core/`, `.github/workflows/ci-js.yml`.
- **Reads:** `spec/openapi/`.
- **Tasks:** Generate TS API client; build `quiz-core` (answer normalization, kana acceptance, furigana segment helpers, quiz state); build React web pages (setup, runner with `<ruby>` furigana, feedback/hint, summary); MSW mocks from OpenAPI examples; Vitest + RTL + Playwright tests.
- **Done when:** Full quiz flow works against MSW mocks and local backend; CI is green.

### WP7: Deploy (Later)
- **Tasks:** Hosting ADR (Cloud Run / Fly.io + Cloudflare Pages / Vercel + Supabase region), production Supabase setup, deploy workflows, secrets, CORS, `db-migrate.yml`.

### WP8: Mobile (Later)
- **Tasks:** Expo + Expo Router app in `apps/mobile/` reusing `packages/api-client` and `packages/quiz-core`, native furigana component, local settings storage.
