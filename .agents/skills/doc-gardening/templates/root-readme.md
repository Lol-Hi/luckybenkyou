# <Project Name>

<!-- 1–2 short sentences introducing the app and its learner-facing functionality. -->

## Architecture Overview

```mermaid
flowchart LR
    %% Group related nodes in subgraphs; wrap labels with literal newlines (<=24 chars/line)
    A["data-pipeline/"] --> DB[("supabase/")]
    DB --> B["backend/"]
    subgraph clients["Clients"]
        C["apps/web/"]
    end
    B --> C
```
*One-sentence caption (≤20 words) explaining what the architecture diagram shows.*

- <!-- Bullet per key interaction or component role (≤20 words per sentence). -->

## Prerequisites

- <!-- List required runtimes and tools with minimum versions. -->

## Quickstart

```sh
# Local setup and common commands
```

## Components

| Component | Path | Main Features | Dev Guide | Roadmap |
|---|---|---|---|---|
| Data Pipeline | `data-pipeline/` | <!-- 1-line highlight --> | [dev-guide](docs/dev-guides/data-pipeline.md) | [Roadmap](data-pipeline/README.md#roadmap) |
| Backend | `backend/` | <!-- 1-line highlight --> | [dev-guide](docs/dev-guides/backend.md) | [Roadmap](backend/README.md#roadmap) |
| Frontend & Apps | `apps/` | <!-- 1-line highlight --> | [dev-guide](docs/dev-guides/apps.md) | [Roadmap](apps/README.md#roadmap) |

## Roadmap

<!-- Cross-component items only. Give each item a stable ### anchor heading so component READMEs can link to it. -->

### <Cross-component item title>
- <!-- One-line direction without detailed planning. -->

## Documentation

- [Developer Guide](docs/dev-guide.md)
- [Data Model](docs/data-model.md)
- [Deployment Runbook](docs/deployment.md)
- [Glossary](docs/glossary.md)
- [Contributing](docs/contributing.md)
- [Architecture Decision Records](docs/adr/README.md)
- [Acknowledgements & Attribution](docs/acknowledgements.md)

## Acknowledgements

<!-- Upstream dataset attribution. -->

## License

<!-- Source code and data license summary. -->
