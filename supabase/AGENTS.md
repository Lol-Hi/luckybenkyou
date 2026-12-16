# Supabase Agent Instructions

- **Owned by:** WP2 (Database).
- **Reads (do not edit):** `spec/`.
- **Commands (once WP2 is implemented):**
  - `supabase start`
  - `supabase db reset`
- **Invariants:**
  - `supabase/migrations/` is the sole owner of database DDL.
  - Exclude `content` schema from PostgREST exposed schemas.
  - `backend_reader` role must have read-only privileges on `content`.
  - Dataset promotion (`staging` -> `live`) must execute in a single atomic transaction.
