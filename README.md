# LuckyBenkyou

A Japanese language learning application focused on grammar and vocabulary fill-in-the-blank quizzes generated from [OpenJLPT](https://github.com/evanclan/OpenJLPT/) vocabulary and structured grammar templates.

## Architecture Overview

```
 OpenJLPT ──┐                 spec/ (forms, template schema, conjugation rules, OpenAPI)
            │                   │            │                      │
            ▼                   ▼            ▼                      ▼
 ┌──────── data-pipeline (Python) ────────┐  │             ┌── apps/web (React) ──┐
 │ fetch -> vocab -> expand templates ->  │  │             │                      │
 │ pools + candidates -> validate -> load │  │             │  packages/api-client │
 └──────────────┬─────────────────────────┘  │             │  packages/quiz-core  │
                │ dataset_version (staging->live)          │                      │
                ▼                            ▼             │ apps/mobile (Expo)   │
        Supabase Postgres  <---- backend (Go) ----REST---->└──────────────────────┘
        schema: content           content snapshot in memory
        schema: app (later)       generator -> conjugator -> blanker -> API
```

- **Data Pipeline (`data-pipeline/`, Python):** Fetches OpenJLPT vocabulary, expands grammar templates into feature-bundled forms, computes candidate pools, and atomically publishes versioned datasets to Postgres.
- **Contracts (`spec/`):** Single source of truth for feature bundles (`forms.yaml`), template/output JSON schemas, conjugation rules and golden CSVs, and the OpenAPI v1 spec.
- **Database (`supabase/`, Postgres):** Stores versioned `content` tables (excluded from Supabase auto-REST) and future `app` user tables.
- **Backend (`backend/`, Go):** Loads the live `content` snapshot into memory, generates seeded quizzes, conjugates words at request time from the shared rule table, blanks target slots, and serves the REST API.
- **Clients (`apps/web/`, `apps/mobile/`, `packages/`):** React + TypeScript web app and future React Native (Expo) mobile app sharing generated API types and quiz helpers.

## Prerequisites

- **Git** (`>= 2.40`)
- **Python** (`>= 3.11` with `uv` for WP3; system `python3` with PyYAML for `spec-check`)
- **Go** (current stable, for WP4/WP5)
- **Node.js** + **pnpm** (`>= 9`, for WP6/WP8)
- **Supabase CLI** + **Docker** (for WP2/WP3/WP5 local Postgres)
- **just** (task runner)

## Quickstart

```sh
just --list
just spec-check   # available after WP1
```

## Documentation & Components

- [Architecture](docs/architecture.md)
- [Data Model](docs/data-model.md)
- [Deployment Runbook](docs/deployment.md)
- [Glossary](docs/glossary.md)
- [Contributing](docs/contributing.md)
- [Project Setup Plan & Work Packages](docs/plan.md)
- [Architecture Decision Records](docs/adr/README.md)
- [Acknowledgements & Attribution](docs/acknowledgements.md)

| Component | Path | Guide |
|---|---|---|
| Shared Contracts | [`spec/`](spec/README.md) | [AGENTS.md](spec/AGENTS.md) |
| Database | [`supabase/`](supabase/README.md) | [AGENTS.md](supabase/AGENTS.md) |
| Data Pipeline | [`data-pipeline/`](data-pipeline/README.md) | [AGENTS.md](data-pipeline/AGENTS.md) |
| Go Backend | [`backend/`](backend/README.md) | [AGENTS.md](backend/AGENTS.md) |
| Web App | [`apps/web/`](apps/web/README.md) | [AGENTS.md](apps/web/AGENTS.md) |
| Mobile App | [`apps/mobile/`](apps/mobile/README.md) | [AGENTS.md](apps/mobile/AGENTS.md) |
| API Client Package | [`packages/api-client/`](packages/api-client/README.md) | [AGENTS.md](packages/api-client/AGENTS.md) |
| Quiz Core Package | [`packages/quiz-core/`](packages/quiz-core/README.md) | [AGENTS.md](packages/quiz-core/AGENTS.md) |

## Acknowledgements

> Contains data from [OpenJLPT](https://github.com/evanclan/OpenJLPT) (CC BY-SA 4.0), which uses JMdict and KANJIDIC2 (EDRDG), Jonathan Waller's JLPT lists, and Tatoeba.

See [docs/acknowledgements.md](docs/acknowledgements.md) for full dataset, upstream source, and MIT agent-skill attributions.

## License

- **Source code:** [MIT License](LICENSE).
- **Vocabulary data & derivatives:** Sourced from [OpenJLPT](https://github.com/evanclan/OpenJLPT) under **CC BY-SA 4.0** (see [docs/acknowledgements.md](docs/acknowledgements.md) for upstream attributions).
- **Vendored agent skills:** Licensed under their respective MIT notices in [docs/acknowledgements.md](docs/acknowledgements.md).
