# Web App Agent Instructions

- **Owned by:** WP6 (Web App & Shared JS Packages), plus `.github/workflows/ci-js.yml`.
- **Reads (do not edit):** `spec/openapi/`.
- **Invariants:**
  - Use `packages/api-client` and `packages/quiz-core` rather than duplicating types or answer normalization logic.
  - E2E tests (Playwright) must run deterministically against MSW mocks derived from OpenAPI examples.
  - Update this file and `apps/web/README.md` with exact `pnpm` commands during WP6.
