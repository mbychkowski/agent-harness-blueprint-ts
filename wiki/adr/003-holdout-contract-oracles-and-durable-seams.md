---
type: ADR
title: "003: Holdout Contract Oracles and Durable Layer 2 Seams"
description: Isolate slice behavioral tests as seam-only holdout oracles under contracts/ with zero internal/ imports, lift durable contracts onto Layer 2 index.ts seams, and isolate React contract test types.
tags: [architecture, contracts, holdout-oracles, seams, testing]
status: stable
generated: { by: "antigravity/gemini-4", at: "2026-12-11T17:05:00Z" }
verified:
  - { by: "process:verify-ci", at: "2026-12-11T17:05:00Z" }
sources:
  - id: adr-001
    resource: /adr/001-fallow-boundaries-zod-mini-and-contract-tests.md
    title: "ADR 001: Fallow Boundaries, zod/mini, and In-Process Contract Tests"
  - id: adr-002
    resource: /adr/002-okf-v03-living-spec-and-layer-separation.md
    title: "ADR 002: OKF v0.3 Living Spec and Layer Separation"
x-blueprint-config:
  - .fallowrc.json
  - vitest.config.ts
  - pnpm-workspace.yaml
  - tsconfig.contracts-web.json
  - scripts/blind-regen.ts
x-blueprint-oracles:
  - contracts/domain-purity.test.ts
  - scripts/blind-regen.test.ts
---

# 003: Holdout Contract Oracles and Durable Layer 2 Seams

## Context

In [ADR 001](./001-fallow-boundaries-zod-mini-and-contract-tests.md), slice behavioral tests lived co-located inside workspace slice directories and `.fallowrc.json` exempted all `**/*.test.{ts,tsx}` from `boundary-violation`.[^adr-001] That prevented fair blind-regeneration experiments on disposable `internal/` implementations for three reasons:

1. **Holdout leakage:** Co-located slice tests sat directly beside the code being regenerated, allowing a synthesis agent to read assertions instead of synthesizing from Layer 1 (`wiki/`) and Layer 2 (`index.ts`).
2. **Unpoliced `contracts/` imports:** Exempting all `**/*.test.{ts,tsx}` allowed contract suites to import private `internal/` files without failing `fallow architecture`.
3. **Fragile Layer 2 seams:** Public contract types and constants defined inside `internal/` disappeared whenever `internal/` was wiped for synthesis.

## Decision

1. **Holdout Behavioral Oracles Under `contracts/`:**
   - All vertical-slice behavioral tests (domain, API module, HTTP transport, Web UI, and full-stack in-process journeys) live under `contracts/<slice>/` as seam-only [Deterministic Oracles](../glossary.md#deterministic-oracle).
   - Durable shell/platform unit tests (`apps/api/src/env.test.ts`, `apps/api/src/app.test.ts`, `apps/web/src/api/client.test.ts`) remain co-located because they verify non-disposable platform wiring outside `internal/`.
2. **Mechanical Zero-`internal/` Policing on `contracts/` (Refining ADR 001 Decision #3):**
   - `.fallowrc.json` assigns `contracts/**/*.{ts,tsx}` its own `"contracts"` zone and narrows the `boundary-violation: "off"` override strictly to `packages/**/*.test.ts` and `apps/**/*.test.{ts,tsx}`.
   - Any import from `contracts/**` into private `internal/` files fails `pnpm arch:check`.
   - `wiki-lint.ts --strict` enforces that `x-blueprint-oracles` on non-deprecated `Module Spec` and `User Journey` concepts reside under `contracts/`.
3. **Durable, Acyclic Layer 2 Seams (`index.ts`):**
   - Each slice's `index.ts` owns its durable public constants, types, and callable signatures directly (delegating implementation to `internal/` under distinct internal function names so `fallow` flags neither `circular-dependencies` nor `duplicate-export` nor `unused-types`). If an internal file ever requires importing shared Layer 2 types, pure types live in a non-`internal` sibling `contract.ts` re-exported by `index.ts`.
4. **Isolated Toolchain & `@types` Pinning:**
   - Share React and `@vitejs/plugin-react` versions via `pnpm-workspace.yaml` `catalog:`, declare React Testing Library devDependencies at root for `contracts/**/*.test.tsx`, add `tsconfig.contracts-web.json` and a `contracts-web` Vitest project, and pin `"types"` explicitly across all tsconfigs (`[]` in `packages/domain`, `["node"]` in `apps/api` and `tsconfig.tools.json`, `["react", "react-dom"]` in `apps/web`, `["node", "react", "react-dom"]` in `tsconfig.contracts-web.json`).
5. **Tamper-Evident Blind-Regeneration Harness:**
   - Provide `scripts/blind-regen.ts` (`pnpm regen:prepare` / `pnpm regen:verify`) to run isolated, history-free `git archive` trials that wipe target `internal/` directories, blind `contracts/` holdouts (retaining assertion-free `contracts/web-test-setup.ts` so `pnpm typecheck` stays usable during synthesis), initialize a single blinded baseline commit (preventing `git diff`/`show`/`checkout` leakage), verify baseline `HEAD` and SHA-256 integrity of Layer 1/2/config files, restore `contracts/` from the source repository, and run `pnpm test:contracts` and `pnpm verify:ci`.[^adr-002]

## Considered Options

- **Introduce a private `contracts/package.json` workspace package:** Isolates React test devDependencies cleanly, but adds workspace manifest boilerplate and `@blueprint/*` scope rename surface for Day-0 cloners; explicit `"types"` pinning plus `pnpm-workspace.yaml` `catalog:` achieves clean `@types` isolation without an extra package.
- **Keep `packages/domain` internals frozen in Layer 2:** Simpler, but misses testing domain schema/aggregation synthesis; making domain wiping default-on with a `--no-domain` opt-out supports both full-slice and API/Web-only experiments.

## Consequences

- `contracts/` can be physically blinded during synthesis and restored deterministically for holdout verification.
- Pinning `"types"` across every tsconfig also prevents root `@types/node` from leaking into `apps/web` browser code.

[^adr-001]: ADR 001: Fallow Boundaries, zod/mini, and In-Process Contract Tests
[^adr-002]: ADR 002: OKF v0.3 Living Spec and Layer Separation
