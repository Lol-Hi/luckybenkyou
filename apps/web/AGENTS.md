# Web App Agent Instructions

- **Owned by:** WP6 (Web App & Shared JS Packages), plus `.github/workflows/ci-js.yml`.
- **Reads (do not edit):** `spec/openapi/`.
- **Invariants:**
  - Use `packages/api-client` and `packages/quiz-core` instead of duplicating types, labels, count bounds, attribution, normalization, or session selectors.
  - E2E tests (Playwright) must run deterministically against MSW mocks derived from OpenAPI examples.
  - Include the OpenJLPT / EDRDG attribution line from [`docs/acknowledgements.md`](../../docs/acknowledgements.md) in the app's About/Credits view or footer.
  - `pnpm lint` enforces JSDoc on exported symbols via `eslint-plugin-jsdoc` (`publicOnly: true`, `no-types`).
  - Update this file and `apps/web/README.md` with exact `pnpm` commands during WP6.

## Commands

- Regenerate API client types: `pnpm --filter @luckybenkyou/api-client gen`
- Workspace lint / typecheck / unit & integration tests / build: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`
- Dead-code check: `pnpm --filter @luckybenkyou/web run knip`
- Local dev with MSW mocks: `VITE_USE_MOCKS=true pnpm --filter @luckybenkyou/web dev`
- Playwright E2E (auto-starts Vite on `127.0.0.1:4173` with `VITE_USE_MOCKS=true`): `pnpm --filter @luckybenkyou/web test:e2e`

## Skills Guidance

- **Coding standards:** [`coding-standards`](../../.agents/skills/coding-standards/SKILL.md) with TypeScript idioms in [`references/typescript.md`](../../.agents/skills/coding-standards/references/typescript.md).
- **Code documentation:** [`code-documentation`](../../.agents/skills/code-documentation/SKILL.md) with TSDoc/JSDoc rules in [`references/typescript.md`](../../.agents/skills/code-documentation/references/typescript.md).
- **UX writing & usability:** [`ux-writing-and-heuristics`](../../.agents/skills/ux-writing-and-heuristics/SKILL.md) with [`references/patterns.md`](../../.agents/skills/ux-writing-and-heuristics/references/patterns.md) (`modern-web-guidance` and `chrome-devtools` keep precedence on HTML/CSS/a11y mechanics).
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
1. Establish a green baseline: `pnpm test`, `pnpm typecheck`, and `pnpm --filter @luckybenkyou/web test:e2e`.
2. Run `pnpm --filter @luckybenkyou/web run knip` (uses `apps/web/knip.json` configured with workspace entrypoints and `.agents/**` ignored).
3. Remove confirmed unused exports, files, and unused `package.json` dependencies.
4. Re-run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm --filter @luckybenkyou/web test:e2e`.

## Documentation

- Read [`README.md`](README.md), [`apps/README.md#roadmap`](../README.md#roadmap), and [`docs/dev-guides/apps.md`](../../docs/dev-guides/apps.md) before starting work.
- Run [`.agents/skills/doc-gardening/SKILL.md`](../../.agents/skills/doc-gardening/SKILL.md) alongside [`.agents/skills/writing-clearly-and-concisely/SKILL.md`](../../.agents/skills/writing-clearly-and-concisely/SKILL.md) before finishing and verify with `just docs-check`.
- Never leave a finished item in `apps/README.md#roadmap` or a stale reference in docs.

## PR Screenshots

For any PR that changes visible web UI, layout, copy, or error states:
1. Capture 1–4 focused PNGs of the affected screens/states using headless Playwright against `VITE_USE_MOCKS=true` (never live or production data).
2. Save temporary images outside the repository (e.g., `/tmp/luckybenkyou-pr-shots/`) — **never commit PNGs to Git**.
3. Visually inspect the captured PNGs before uploading to confirm layout, copy, and error states rendered as intended.
4. Reference the local paths in `### Screenshots (UI changes)` and attach them via `gh pr create --attach` or `gh pr edit --attach` so GitHub rewrites them to hosted asset URLs.
