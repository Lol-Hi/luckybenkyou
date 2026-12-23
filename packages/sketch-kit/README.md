# Sketch Kit Package (`packages/sketch-kit/`)

Platform-agnostic hand-drawn design tokens, component presets, deterministic `roughjs` geometry helpers, and static brand SVG assets. Both `apps/web/` and `apps/mobile/` consume this package without DOM or React Native runtime dependencies. See [`docs/dev-guides/apps.md`](../../docs/dev-guides/apps.md) for architecture details.

## Commands

```sh
pnpm --filter @luckybenkyou/sketch-kit lint
pnpm --filter @luckybenkyou/sketch-kit typecheck
pnpm --filter @luckybenkyou/sketch-kit test
pnpm --filter @luckybenkyou/sketch-kit build
```

## Exports

- **Design tokens:** `SKETCH_COLORS`, `SKETCH_TYPOGRAPHY`, `SKETCH_STROKE`, `SKETCH_SEEDS`, and `hashSeed(key)`.
- **Component presets:** State-to-style resolvers for buttons, icon buttons, checkboxes, dropdowns, switches, blanks, options, and progress bars.
- **Geometry helpers:** Deterministic `roughjs` path generators for rectangles, ellipses, lines, underlines, and UI glyphs.
- **Static assets:** `APP_LOGO_STACKED_ASSET`, `APP_LOGO_HORIZONTAL_ASSET`, `CLOVER_SPRITE_ASSET`, answer stamps, SVG files, and Excalifont fonts.
