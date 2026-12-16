# Data Pipeline (`data-pipeline/`)

Python pipeline that fetches vocabulary from [OpenJLPT](https://github.com/evanclan/OpenJLPT/), expands grammar templates into canonical feature bundles, builds deduplicated candidate pools and nested grammar candidates, validates output against `spec/`, and loads versioned datasets into Postgres.

- Initial prototype lives in `scripts/` and `templates/`.
- Full packaged implementation (`src/`, `uv`, CLI, tests, Postgres loader) will be built in **WP3**.
