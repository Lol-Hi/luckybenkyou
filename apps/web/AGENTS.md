# Web App Agent Instructions

- **Owned by:** WP6 (Web App & Shared JS Packages), plus `.github/workflows/ci-js.yml`.
- **Reads (do not edit):** `spec/openapi/`.
- **Invariants:**
  - Use `packages/api-client` and `packages/quiz-core` rather than duplicating types or answer normalization logic.
  - E2E tests (Playwright) must run deterministically against MSW mocks derived from OpenAPI examples.
  - Include the OpenJLPT / EDRDG attribution line from [`docs/acknowledgements.md`](../../docs/acknowledgements.md) in the app's About/Credits view or footer.
  - Update this file and `apps/web/README.md` with exact `pnpm` commands during WP6.

## Skills Guidance

- **Already-installed authorities (use these directly):**
  - `modern-web-guidance` — HTML/CSS/DOM, forms, `<ruby>` furigana semantics, and accessibility.
  - `chrome-devtools` (`a11y-debugging`, `debug-optimize-lcp`, `memory-leak-debugging`) — live browser debugging and audits only.
- **Recommended E2E testing skill:** `microsoft/playwright-cli` (Node/TypeScript Playwright).
- **Anti-overlap warnings:**
  - Do **not** install `anthropics/skills` (`webapp-testing`) — it assumes Python Playwright (`with_server.py`), not Node/TS.
  - Do **not** install `vercel-labs/agent-skills` (`vercel-react-best-practices` / `web-design-guidelines`) — heavily biased toward Next.js/React Server Components and overlaps with `modern-web-guidance`.
  - Keep `chrome-devtools` for interactive audits/debugging and Playwright for automated E2E specs.
  - Do **not** enforce strict TDD (`test-driven-development`) on exploratory UI layout work.

## Dead-Code Purge Plan

Before completing any web feature or refactor:
1. Establish a green baseline: `pnpm test`, `pnpm typecheck`, and Playwright E2E tests.
2. Run workspace `pnpm exec knip` (configured to treat `packages/api-client/src/gen/`, Vite configs, and Playwright test files as entrypoints/ignored generated paths).
3. Remove confirmed unused exports, files, and unused `package.json` dependencies.
4. Re-run `pnpm lint`, `pnpm typecheck`, `pnpm test`, and Playwright E2E tests.
