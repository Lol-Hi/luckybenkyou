# Sketch Kit Package Agent Instructions

- **Owned by:** WP6 (Web App & Shared JS Packages), consumed by `apps/web` (WP6) and `apps/mobile` (WP8).
- **Invariants:**
  - Keep pure TypeScript with zero DOM (`window`, `document`) or React Native runtime dependencies so both `apps/web` and `apps/mobile` can import it cleanly.
  - Use deterministic positive integer seeds (`SKETCH_SEEDS` or `hashSeed`) for all `roughjs` calls so sketchy strokes never jitter on re-render.
  - Omit `fill` from `roughjs` options when `fillStyle === "none"` or `fill === "transparent"` to avoid invisible hachure strokes.
  - `pnpm lint` enforces JSDoc on exported symbols via `eslint-plugin-jsdoc` (`publicOnly: true`, `no-types`).

## Skills Guidance

- **Coding standards:** [`coding-standards`](../../.agents/skills/coding-standards/SKILL.md) with TypeScript idioms in [`references/typescript.md`](../../.agents/skills/coding-standards/references/typescript.md).
- **Code documentation:** [`code-documentation`](../../.agents/skills/code-documentation/SKILL.md) with TSDoc/JSDoc rules in [`references/typescript.md`](../../.agents/skills/code-documentation/references/typescript.md).

## Documentation

- Read [`README.md`](README.md), [`docs/dev-guides/apps.md`](../../docs/dev-guides/apps.md), and [`apps/README.md#roadmap`](../../apps/README.md#roadmap) before starting work.
- Run [`.agents/skills/doc-gardening/SKILL.md`](../../.agents/skills/doc-gardening/SKILL.md) before finishing and verify with `just docs-check`.
