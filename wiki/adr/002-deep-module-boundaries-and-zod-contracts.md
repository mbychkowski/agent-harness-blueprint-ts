---
type: adr
title: "002: Deep Module Boundaries and Zod Runtime Contracts"
description: "Carry forward deep-module and decoupling invariants from ADR 001 while allowlisting zod in packages/domain for shared runtime validation and hardening deterministic code-hygiene gates."
tags:
  - architecture
  - boundaries
  - dependency-cruiser
  - zod
  - hygiene
status: stable
generated:
  by: antigravity/gemini
  at: "2026-12-11T03:02:53Z"
---

# 002: Deep Module Boundaries and Zod Runtime Contracts

*Supersedes [ADR 001: Deep Module Boundaries and Strict Domain Decoupling](./001-deep-module-boundaries.md).*

## Context

[ADR 001](./001-deep-module-boundaries.md) established deep-module encapsulation behind `index.ts` seams, strict `apps/web` to `apps/api` decoupling, and a zero-dependency `packages/domain` package. In practice, leaving runtime I/O boundaries (such as API environment configuration and HTTP JSON decoding in `apps/web`) unchecked forces unsafe `as` type assertions and permissive `Number(process.env.PORT)` parsing that coding agents copy into new slices. Similarly, static lint and file-level dependency rules alone do not prevent standard-library `any` leaks (`JSON.parse`, `Response.json`), silent test console noise, unreachable files, or symbol-level dead exports and unused dependencies.

## Decision

1. **Deep Module Encapsulation (`index.ts` + `internal/`):** Every backend module under `apps/api/src/modules/<name>/`, frontend feature under `apps/web/src/features/<name>/`, and domain slice under `packages/domain/src/<name>/` exposes a narrow public [Module Seam](../glossary.md#module-seam) in `index.ts` and hides private implementation files inside `internal/`. External files and peer slices may import **only** a slice's `index.ts` entrypoint (forbidding all non-`index.ts` slice files, not just `/internal/`), and flat domain files directly under `packages/domain/src/*.ts` (other than `index.ts`, `*.test.ts`, and `reset.d.ts`) are forbidden.
2. **Pure Domain Package with Explicit `zod`-Only Allowlist (`packages/domain`):** All shared domain types, pure business rules, and runtime wire schemas live in `@blueprint/domain` with zero `apps/*`, `node:*`, or arbitrary npm runtime imports. Only `zod` (`^4.3.0`) is explicitly allowlisted in `.dependency-cruiser.cjs` (`domain-stays-pure`) so shared transport contracts serve as a single source of truth for both compile-time types (`z.infer`) and runtime boundary validation (`parse*` functions).
3. **Strict Web-to-API Decoupling & Fail-Fast Runtime Boundaries:** `apps/web` must never import anything from `apps/api` — not even `import type`. Transport payloads are typed and runtime-validated via `@blueprint/domain` (no blind `as` casts on `response.json()`), and `apps/api` validates boot-time environment variables (`apps/api/src/env.ts`) via `zod` before binding a socket.
4. **Seam-Level TDD & Console Hygiene:** Tests (`*.test.ts`, `*.test.tsx`) exercise public `index.ts` seams with explicit [Adapter Fakes](../glossary.md#adapter-fake), never import non-`index.ts` slice files or `/internal/`, and inherit the shared `vitest.setup.ts` guard that fails tests on unexpected `console.error` or `console.warn` output unless explicitly spied and mocked.
5. **Deterministic Hygiene Gates:** Verification (`pnpm verify`, `lefthook.yml`, and `pnpm verify:ci`) mechanically enforces:
   - Biome v2 strict rules (including type-aware `noFloatingPromises` and `noMisusedPromises`, React `noNestedComponentDefinitions` and `noLeakedRender`, `noShadow`, `noTsIgnore`, and filename casing).
   - TypeScript diagnostics (`noErrorTruncation: true`) and ambient `@total-typescript/ts-reset` (`src/reset.d.ts`) so `JSON.parse()` and `Response.json()` resolve to `unknown`.
   - `dependency-cruiser` boundary, reachability, test-import, unlisted-package, and dev-dependency rules (`pnpm deps:check`).
   - Whole-repo dead-code and dependency-placement analysis via `fallow dead-code` (`pnpm deadcode`).

## Considered Options

- **Keep `packages/domain` strictly zero-dependency with manual type guards:** Preserves ADR 001 unchanged, but duplicates validation boilerplate across `apps/api` and `apps/web` and encourages manual type assertions.
- **Introduce a separate `packages/contracts` workspace:** Isolates `zod` from `packages/domain`, but adds unnecessary composite `tsconfig` references and Day-0 starter boilerplate.
- **Use `knip` instead of `fallow`:** Mature plugin ecosystem, but lacks `fallow`'s native Rust speed profile matching Biome alongside built-in `type-only-dependencies` and `test-only-dependencies` checks.

## Consequences

- `apps/web`'s production bundle includes `zod` v4 through `@blueprint/domain`, while all other runtime npm imports remain blocked from `packages/domain`.
- Any future architectural change replacing this ADR must set `status: deprecated` and `superseded_by: /adr/<NNN-new-slug>.md` in frontmatter rather than deleting this file, and record the update in [the change log](../log.md).
