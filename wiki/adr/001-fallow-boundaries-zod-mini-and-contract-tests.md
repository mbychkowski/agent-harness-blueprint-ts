---
type: ADR
title: "001: Fallow Boundaries, zod/mini, and In-Process Contract Tests"
description: Enforce production index.ts module seams and dependency hygiene with fallow, keep packages/domain pure with zod/mini, and verify API-to-Web HTTP alignment in-process.
tags: [architecture, boundaries, contracts, gates, zod, fallow]
status: stable
generated: { by: "antigravity/gemini-4", at: "2026-12-11T17:20:00Z" }
verified:
  - { by: "process:verify-ci", at: "2026-12-11T17:20:00Z" }
x-blueprint-config:
  - .fallowrc.json
  - packages/domain/tsconfig.build.json
  - lefthook.yml
x-blueprint-gates:
  - gates/domain-purity.test.ts
---

# 001: Fallow Boundaries, `zod/mini`, and In-Process Contract Tests

## Context

Coding agents frequently leak private module internals across feature boundaries, introduce ad-hoc type assertions at HTTP or environment boundaries, drift route paths between frontend and backend, or leave dead exports and extensionless relative imports that pass dev servers but break production Node ESM builds. Layers 2 (**Contracts**) and 3 (**Deterministic Gates**) need fast, single-engine mechanical enforcement without duplicate toolchains or heavy browser bundle overhead.

## Decision

1. **Single Boundary & Hygiene Engine (`fallow`):** Enforce [Module Seams](../glossary.md#module-seam) (`autoDiscover` + `publicFiles`), bidirectional `apps/web` ↔ `apps/api` isolation, flat-domain-file prevention (`boundaries.coverage.requireAllFiles`), import cycles, and production dependency hygiene (`dev-dependencies-in-production`, `unused-*`) inside `.fallowrc.json` via `pnpm arch:check` (`fallow architecture`) and `pnpm deadcode` (`fallow dead-code --production`).
2. **Pure Domain Package (`packages/domain`):** Keep `packages/domain` pure TypeScript with zero `apps/*`, `node:*`, or non-`zod` runtime npm imports, enforced by `fallow` boundaries, `"types": []` in `packages/domain/tsconfig.build.json`, and `gates/domain-purity.test.ts`.
3. **Production & Holdout Seam Policing:** Enforce `index.ts`-only slice encapsulation mechanically for all production imports and for holdout `gates/**` behavioral suites (refined in [ADR 003](./003-deterministic-gates-and-durable-contracts.md)). Keep `boundary-violation` exempted only for co-located workspace tests (`{packages,apps}/**/*.test.{ts,tsx}`) so targeted unit tests on complex pure internal helpers remain possible when needed.
4. **Lightweight Shared Schemas (`zod/mini`) + In-Process HTTP Gates:** Author shared domain schemas with `zod/mini`, export canonical HTTP endpoint constants (e.g., `HEALTH_ENDPOINT`) from `@blueprint/domain`, and verify end-to-end HTTP alignment via root-level in-process test suites under `gates/` (originally `contracts/`, renamed in [ADR 003](./003-deterministic-gates-and-durable-contracts.md) to eliminate Layer 2/Layer 3 naming collision) wiring `apps/web`'s HTTP client directly to `apps/api`'s `app.fetch`.
5. **Fast Hooks & Native Node 22 Dev Loop:** Run API development directly on Node `>=22.18.0` (`--watch --conditions=source`), enforce Biome v2 strict/type-aware rules (`noFloatingPromises`, `noMisusedPromises`, `useImportExtensions`), and keep `deadcode` and `wiki:lint:strict` in `pnpm verify:ci` rather than blocking WIP pushes in `lefthook.yml`.

## Consequences

- Keeps the dependency tree minimal and verification fast (~20–30ms for `fallow`, sub-second Vitest and Biome).
- Preserves strict production decoupling between `apps/web` and `apps/api` while mechanically catching HTTP route, status-code, and payload drift in `pnpm test`.
- Layer 1 knowledge bundle rules are governed orthogonally in [ADR 002](./002-okf-v03-living-spec-and-layer-separation.md), and Layer 3 `gates/` isolation is governed in [ADR 003](./003-deterministic-gates-and-durable-contracts.md).
