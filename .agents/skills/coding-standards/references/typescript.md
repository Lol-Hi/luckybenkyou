# TypeScript Coding Standards (`apps/`, `packages/`)

Apply these idioms alongside [`SKILL.md`](../SKILL.md) when editing TypeScript across `apps/` and `packages/`.

## Type Safety

- **Forbid `any`:** Use `unknown` with explicit type guards or narrowing instead.
- **Avoid unsafe assertions:** Do not use `!` non-null assertions or unsafe `as` casts.
- **Discriminated unions:** Model state variants explicitly and enforce exhaustiveness with `never` checks.
- **Immutable structures:** Use `readonly` properties and `as const` for static lookup tables.

## Control Flow & Exports

- **Guard clauses first:** Return early on invalid states to keep component and helper logic flat.
- **Prefer named exports:** Use named exports everywhere except Expo Router files requiring `export default`.

## Component & Package Hygiene

- **Derive during render:** Compute derived values during render instead of syncing state inside `useEffect`.
- **Keep `packages/quiz-core/` pure:** Never import DOM or React Native APIs into `packages/quiz-core/`.
- **Never edit generated clients:** Leave `packages/api-client/src/gen/` untouched and regenerate from OpenAPI specs.
