# LuckyBenkyou

LuckyBenkyou is a Japanese language learning app for grammar and vocabulary fill-in-the-blank quizzes. Learners practice JLPT particle and verb/adjective form questions with optional furigana, multiple-choice or typed answers, and reproducible seeded sessions.

## Architecture Overview

```mermaid
flowchart LR
    OpenJLPT["OpenJLPT"] --> DP["data-pipeline/"]
    Spec["spec/"] --> DP
    Spec --> BE["backend/"]
    Spec --> clients
    DP --> DB[("`supabase/
    content.*`")]
    DB --> BE
    subgraph clients["Clients"]
        Web["apps/web/"]
        Mob["apps/mobile/"]
    end
    BE -->|"REST /v1/*"| clients
```
*Data flows from OpenJLPT and shared contracts through Postgres and the Go API to web and mobile clients.*

- **Contracts (`spec/`):** Defines shared schemas, conjugation rules, and the OpenAPI contract for all components.
- **Offline Pipeline (`data-pipeline/`):** Processes OpenJLPT data into versioned `supabase/` tables.
- **Runtime (`backend/` & Clients):** `backend/` reads the live snapshot and serves quizzes over REST to `apps/web/` and `apps/mobile/`.

## Prerequisites

- **Git** (`>= 2.40`)
- **Python** (`>= 3.11` with `uv` for `data-pipeline/`)
- **Go** (current stable, for `backend/`)
- **Node.js** + **pnpm** (`>= 9`, for `apps/` and `packages/`)
- **Supabase CLI** + **Docker** (for local Postgres)
- **just** (task runner)

## Quickstart

```sh
just --list
just spec-check
just setup
supabase start
just dev
```

## Components

| Component | Path | Main Features | Dev Guide | Roadmap |
|---|---|---|---|---|
| Data Pipeline | [`data-pipeline/`](data-pipeline/README.md) | Cleans OpenJLPT vocab, expands templates, validates, and promotes datasets | [dev-guide](docs/dev-guides/data-pipeline.md) | [Roadmap](data-pipeline/README.md#roadmap) |
| Backend | [`backend/`](backend/README.md) | Serves `/v1/*` REST API with in-memory snapshots and runtime conjugation | [dev-guide](docs/dev-guides/backend.md) | [Roadmap](backend/README.md#roadmap) |
| Frontend & Apps | [`apps/`](apps/README.md) | React web and Expo mobile quiz clients sharing TS packages | [dev-guide](docs/dev-guides/apps.md) | [Roadmap](apps/README.md#roadmap) |

Supporting components:

| Component | Path | Purpose | Agent Guide |
|---|---|---|---|
| Shared Contracts | [`spec/`](spec/README.md) | Feature bundles, JSON schemas, conjugation rules, OpenAPI spec | [AGENTS.md](spec/AGENTS.md) |
| Database | [`supabase/`](supabase/README.md) | Postgres `content` schema, roles, atomic promotion, local seed | [AGENTS.md](supabase/AGENTS.md) |
| API Client | [`packages/api-client/`](packages/api-client/README.md) | Generated TypeScript OpenAPI types and fetch client | [AGENTS.md](packages/api-client/AGENTS.md) |
| Quiz Core | [`packages/quiz-core/`](packages/quiz-core/README.md) | Answer normalization, furigana helpers, quiz session state | [AGENTS.md](packages/quiz-core/AGENTS.md) |
| Sketch Kit | [`packages/sketch-kit/`](packages/sketch-kit/README.md) | Hand-drawn tokens, `roughjs` path helpers, brand SVGs, Excalifont | [AGENTS.md](packages/sketch-kit/AGENTS.md) |
| Web App | [`apps/web/`](apps/web/README.md) | Vite + React 19 web quiz application | [AGENTS.md](apps/web/AGENTS.md) |
| Mobile App | [`apps/mobile/`](apps/mobile/README.md) | Expo Router React Native app sharing TS packages | [AGENTS.md](apps/mobile/AGENTS.md) |

## Roadmap

Component roadmaps track upcoming work across the monorepo:
- [Data Pipeline roadmap](data-pipeline/README.md#roadmap)
- [Backend roadmap](backend/README.md#roadmap)
- [Frontend & Apps roadmap](apps/README.md#roadmap)

## Documentation

- [Developer Guide](docs/dev-guide.md)
- [Data Model](docs/data-model.md)
- [Deployment Runbook](docs/deployment.md)
- [Glossary](docs/glossary.md)
- [Contributing](docs/contributing.md)
- [Architecture Decision Records](docs/adr/README.md)
- [Acknowledgements & Attribution](docs/acknowledgements.md)

## Acknowledgements

> Contains data from [OpenJLPT](https://github.com/evanclan/OpenJLPT) (CC BY-SA 4.0), which uses JMdict and KANJIDIC2 (EDRDG), Jonathan Waller's JLPT lists, and Tatoeba.

See [docs/acknowledgements.md](docs/acknowledgements.md) for full dataset, upstream source, and agent-skill attributions.

## License

- **Source code:** [MIT License](LICENSE).
- **Vocabulary data & derivatives:** Sourced from [OpenJLPT](https://github.com/evanclan/OpenJLPT) under **CC BY-SA 4.0** (see [docs/acknowledgements.md](docs/acknowledgements.md)).
- **Vendored agent skills:** Licensed under their respective permissive open-source or public-domain notices in [docs/acknowledgements.md](docs/acknowledgements.md).
