---
type: ADR
title: "003: Deterministic Gates and Durable Layer 2 Contracts"
description: Eliminate Layer 2/3 naming collisions by moving seam-only behavioral suites to gates/, aligning OKF keys to x-blueprint-contracts and x-blueprint-gates, splitting current-state specs from wiki/designs/, and hardening durable Layer 2 seams.
tags: [architecture, contracts, gates, seams, testing]
status: stable
generated: { by: "antigravity/gemini-4", at: "2026-12-11T22:40:00Z" }
verified:
  - { by: "process:verify-ci", at: "2026-12-11T22:40:00Z" }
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
  - tsconfig.gates-web.json
  - scripts/blind-regen.ts
x-blueprint-gates:
  - gates/domain-purity.test.ts
  - scripts/blind-regen.test.ts
---

# 003: Deterministic Gates and Durable Layer 2 Contracts

## Context

In [ADR 001](./001-fallow-boundaries-zod-mini-and-contract-tests.md) and [ADR 002](./002-okf-v03-living-spec-and-layer-separation.md), slice behavioral tests lived inside workspace directories alongside disposable code, Layer 3 suites lived under a root folder named `contracts/` (colliding with Layer 2 **Contracts**), and docs mixed `"oracles"`, `"verification gates"`, and `"contract tests"`.[^adr-001][^adr-002] Meanwhile, public contract types trapped inside `internal/` disappeared whenever `internal/` was wiped for blind synthesis.

## Decision

1. **Collision-Free 3-Layer Vocabulary:**
   - **Layer 1 — Living Spec (`wiki/`):** Split into **Current-State Specs** (`glossary.md`, `adr/`, `modules/`, `journeys/`, authoritative for synthesis and audits) and point-in-time **Change Specs / RFCs** (`designs/`, excluded from blind synthesis inputs).
   - **Layer 2 — Contracts:** Strictly public surfaces — strongly typed APIs, schemas, public **Module Seams** (`index.ts`), adapter interfaces (`clock.ts`, `client.ts`), and shell wiring (`app.ts`) — bound via `x-blueprint-contracts`. Never includes `internal/` (even inside `packages/domain/`) or `*.fake.ts`.
   - **Layer 3 — Deterministic Gates (`gates/` + `pnpm verify:ci`):** Zero-LLM static checks (Biome, `tsc`, `fallow`, `wiki-lint`), **Adapter Fakes** (`*.fake.ts`), and isolated seam-only behavioral test suites under `gates/` — bound via `x-blueprint-gates` and executed via `pnpm test:gates` / `pnpm verify:ci`.
2. **Holdout Behavioral Suites Under `gates/`:**
   - Rename root `contracts/` → `gates/` with flat behavioral filenames (`gates/health.domain.test.ts`, `gates/health.api.test.ts`, `gates/health.http.test.ts`, `gates/health.web.test.tsx`, `gates/health.journey.test.tsx`, `gates/domain-purity.test.ts`, `gates/web-test-setup.ts`) so `"contract"` remains strictly a Layer 2 term.
   - Retain co-located shell unit tests (`apps/api/src/env.test.ts`, `apps/api/src/app.test.ts`, `apps/web/src/api/client.test.ts`) outside `internal/`.
3. **Mechanical Zero-`internal/` Policing & Legacy-Key Rejection:**
   - `.fallowrc.json` assigns `gates/**/*.{ts,tsx}` its own `"gates"` zone and restricts `boundary-violation: "off"` strictly to `{packages,apps}/**/*.test.{ts,tsx}`, so any `gates/**` import into `internal/` fails `pnpm arch:check`.
   - `wiki-lint.ts` validates `x-blueprint-contracts` and `x-blueprint-gates`, unconditionally rejects legacy `x-blueprint-seams` and `x-blueprint-oracles` keys, and enforces `gates/`-prefixed `x-blueprint-gates` on non-deprecated `Module Spec` and `User Journey` concepts in `--strict`.
4. **Durable, Acyclic Layer 2 Contracts (`contract.ts` + `index.ts`):**
   - Each slice places pure public types, constants, and its implementation contract interface in a non-`internal` sibling `contract.ts`, while `index.ts` re-exports the public surface and delegates solely to a single opaque default entrypoint inside `internal/` typed against `./contract.ts`. This keeps `internal/` completely unconstrained in file layout and helper signatures, allows `internal/` to import Layer 2 types from `../contract.ts` without circular dependencies, and keeps `fallow` free of `unused-types` and `duplicate-export` errors.
5. **Isolated Toolchain, `@types` Pinning & History-Free Blind-Regen Harness:**
   - Share React and `@vitejs/plugin-react` versions via `pnpm-workspace.yaml` `catalog:`, declare React Testing Library devDependencies at root for `gates/**/*.test.tsx`, add `tsconfig.gates-web.json` and a `gates-web` Vitest project (keeping global `passWithNoTests` off so empty `gates/` fails non-zero), and pin `"types"` explicitly across all 5 tsconfigs (`[]` in `packages/domain`, `["node"]` in `apps/api` and `tsconfig.tools.json`, `["react", "react-dom"]` in `apps/web`, `["node", "react", "react-dom"]` in `tsconfig.gates-web.json`).
   - Provide `scripts/blind-regen.ts` (`pnpm regen:prepare` / `pnpm regen:verify`) to run isolated synthesis trials in a history-free single-commit orphan repository (exported via `git archive` after wiping target `internal/` directories and blinding `gates/` test files while retaining assertion-free `gates/web-test-setup.ts`, so `git diff` / `git status` / `git log` contain zero deleted reference code or holdout tests). It excludes `wiki/designs/` from synthesis inputs while protecting it by SHA-256, verifies orphan `HEAD` / hash / `git mv` integrity, restores `gates/` verbatim from the source repository at `headCommit`, and runs `pnpm test:gates` + `pnpm verify:ci`.

## Considered Options

- **Keep root `contracts/` and `"Deterministic Oracles"`:** Familiar, but overloaded `"contract"` across Layers 2 and 3 and introduced `"oracle"` jargon that overlapped with `"verification gates"`.
- **Create a private `gates/package.json` workspace package:** Isolates React test devDependencies, but adds workspace boilerplate and `@blueprint/*` rename surface; explicit `"types"` pinning plus `catalog:` achieves clean isolation with zero `fallow` issues.

## Consequences

- Every term maps cleanly to one layer (`Living Spec` → Layer 1, `Contract` / `Module Seam` → Layer 2, `Deterministic Gate` / `Adapter Fake` → Layer 3, `internal/` → Disposable).
- `gates/` can be physically blinded during synthesis and restored deterministically for holdout verification.
- Pinning `"types"` across every tsconfig also prevents root `@types/node` from leaking into `apps/web` browser code.

[^adr-001]: ADR 001: Fallow Boundaries, zod/mini, and In-Process Contract Tests
[^adr-002]: ADR 002: OKF v0.3 Living Spec and Layer Separation
