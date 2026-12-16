# Spec Agent Instructions

- **Owned by:** WP1 (Contracts).
- **Read-only for:** WP2–WP8 (propose changes via an ADR draft in `docs/adr/` per ADR 0012).
- **Check command:** `python3 spec/scripts/check_spec.py` (or `just spec-check`).
- **Invariants:**
  - All files here must pass `check_spec.py` before committing.
  - Conjugation `rules.yaml` and `steps.yaml` must pass 100% of `conjugation/golden/*.csv`.
