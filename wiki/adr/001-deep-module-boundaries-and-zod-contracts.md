# 001: Deep Module Boundaries and Zod Runtime Contracts

- **Status:** Deprecated — superseded by [ADR 002: Fallow Boundaries, `zod/mini`, and In-Process Contract Tests](./002-fallow-boundaries-zod-mini-and-contract-tests.md)

## Context

Coding agents frequently leak internal module files across feature boundaries, introduce ad-hoc `as` casts at HTTP/env boundaries, or leave dead exports and extensionless relative imports that pass dev servers but break production Node ESM builds. Prose rules alone drift over time; architectural boundaries and runtime contracts need mechanical enforcement.

## Decision

1. **Deep Module Encapsulation (`index.ts` + `internal/`):** Every backend module under `apps/api/src/modules/<name>/`, frontend feature under `apps/web/src/features/<name>/`, and domain slice under `packages/domain/src/<name>/` exposes a narrow public [Module Seam](../glossary.md#module-seam) in `index.ts` and hides private implementation files inside `internal/`. External files and peer slices may import **only** a slice's `index.ts` entrypoint, and flat domain files directly under `packages/domain/src/*.ts` (other than `index.ts`, `*.test.ts`, and `reset.d.ts`) are forbidden.
2. **Pure Domain Package with Explicit `zod`-Only Allowlist (`packages/domain`):** All shared domain types, pure business rules, and runtime wire schemas live in `@blueprint/domain` with zero `apps/*`, `node:*`, or arbitrary npm runtime imports. Only `zod` (`^4.3.0`) is explicitly allowlisted in `.dependency-cruiser.cjs` (`domain-stays-pure`) so shared transport contracts serve as a single source of truth for compile-time types (`z.infer`) and runtime validation (`parse*` functions).
3. **Strict Web-to-API Decoupling & Fail-Fast Runtime Boundaries:** `apps/web` must never import anything from `apps/api` — not even `import type`. Transport payloads are typed and runtime-validated via `@blueprint/domain`, and `apps/api` validates boot-time environment variables (`apps/api/src/env.ts`) via `zod` before binding a socket.
4. **Seam-Level TDD & Console Hygiene:** Tests (`*.test.ts`, `*.test.tsx`) exercise public `index.ts` seams with explicit [Adapter Fakes](../glossary.md#adapter-fake) (`*.fake.ts`, excluded from production builds and blocked from production imports), never import non-`index.ts` slice files or `/internal/`, and inherit `vitest.setup.ts` to fail on unexpected `console.error` or `console.warn` output.
5. **Deterministic Hygiene Gates:** Verification (`pnpm verify`, `lefthook.yml`, and `pnpm verify:ci`) mechanically enforces:
   - Biome v2 strict rules (including type-aware `noFloatingPromises` and `noMisusedPromises`, `useImportExtensions` for production Node ESM safety, React `noNestedComponentDefinitions` and `noLeakedRender`, `noShadow`, `noTsIgnore`, and filename casing).
   - Read-only `pnpm typecheck` across all packages, tests, fakes, and tools, separate `tsconfig.build.json` production emission (excluding `*.test.ts` and `*.fake.ts` from `dist/`), and ambient `@total-typescript/ts-reset` (`src/reset.d.ts`) so `JSON.parse()` and `Response.json()` resolve to `unknown`.
   - `dependency-cruiser` boundary, reachability, fake/test-import, unlisted-package, and dev-dependency rules (`pnpm deps:check`).
   - Production dead-code and dependency-placement analysis via `fallow dead-code --production` (`pnpm deadcode`).

## Considered Options

- **Keep `packages/domain` strictly zero-dependency with manual type guards:** Avoids bundling `zod` in the web app, but duplicates validation boilerplate across `apps/api` and `apps/web` and encourages manual type assertions.
- **Introduce a separate `packages/contracts` workspace:** Isolates `zod` from `packages/domain`, but adds extra composite `tsconfig` boilerplate for Day-0 starters.

## Consequences

- `apps/web`'s production bundle includes `zod` v4 through `@blueprint/domain`, while all other runtime npm imports remain blocked from `packages/domain`.
- Any future architectural decision replacing this ADR should mark it `Deprecated` with a link to its superseding ADR rather than deleting it.
