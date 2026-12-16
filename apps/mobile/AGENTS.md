# Mobile App Agent Instructions

- **Owned by:** WP8 (Mobile).
- **Reads (do not edit):** `spec/openapi/`, `packages/*`.
- **Invariants:**
  - Share API client types and quiz normalization/state logic via `packages/api-client` and `packages/quiz-core`.
  - Implement native furigana segment rendering compatible with `Segment` from `spec/openapi/quiz-api.v1.yaml`.
