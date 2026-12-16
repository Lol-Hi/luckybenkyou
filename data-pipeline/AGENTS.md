# Data Pipeline Agent Instructions

- **Owned by:** WP3 (Data Pipeline), plus `.github/workflows/ci-pipeline.yml` and `.github/workflows/pipeline-refresh.yml`.
- **Reads (do not edit):** `spec/`, `supabase/migrations/`.
- **Invariants:**
  - Never commit generated files under `data-pipeline/data/` (ADR 0009).
  - Unit and golden tests must never make live HTTP requests; use frozen OpenJLPT fixtures.
  - Validate every template and output bundle against `spec/forms.yaml` and `spec/schemas/`.
  - Update this file and `data-pipeline/README.md` with exact `uv` / `pytest` / `ruff` / `pyright` commands during WP3.
