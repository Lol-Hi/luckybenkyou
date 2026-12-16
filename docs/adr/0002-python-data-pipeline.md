# 0002: Python Data Pipeline

- **Status:** Accepted
- **Date:** 2026-12-17

## Context

The project already has prototype Python scripts using Pydantic v2 to fetch OpenJLPT data and expand grammar templates. Future increments require Japanese NLP tokenization and semantic tagging with `ginza` and `ja_ginza`, which are Python-only.

## Decision

Standardize `data-pipeline/` on Python (`uv`, Pydantic v2, pytest, ruff, pyright, psycopg 3), packaged cleanly under `src/` with a CLI.

## Consequences

- Preserves existing Pydantic modeling work and keeps a direct path to `ginza` / `ja_ginza` integration.
- Separates Python tooling cleanly from the Go runtime service.
