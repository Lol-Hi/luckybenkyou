# TypeScript JSDoc & TSDoc (`apps/`, `packages/`)

Apply these rules alongside [`SKILL.md`](../SKILL.md) when editing handwritten TypeScript under `apps/` and `packages/`.

## Syntax & Tags

- **Docblock format:** Use `/** ... */` comments on exported functions, classes, hooks, React components, types, and interfaces.
- **Core tags:** Use `@param name - description`, `@returns`, `@throws`, and `@typeParam T` on non-trivial exports.
- **Forbid inline types:** Never write `{type}` annotations such as `@param {string}` because TypeScript owns types.

## Shared Packages & Hover Docs

- **Downstream IntelliSense:** Document exported types and functions in `packages/api-client` and `packages/quiz-core` for both apps.
- **Options and props:** Document fields on exported options interfaces and component props to improve editor hover tooltips.

## React, Expo & Knip Caveats

- **Keep props unexported:** Document unexported `*Props` interfaces in-place without adding `export`. Exporting unused interfaces fails `knip`.
- **React Refresh:** Keep helper functions and internal sub-components unexported inside `.tsx` files.
- **Expo Router screens:** Keep `export default` on route components in `apps/mobile/app/` and document their screen role.

## Exclusions

- **Generated code:** Never hand-edit `packages/api-client/src/gen/`.
- **Tests and mocks:** Skip JSDoc requirements on `*.test.*`, `__tests__/`, `mocks/`, and `apps/web/tests/`.
