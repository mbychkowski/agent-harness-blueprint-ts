---
type: Design Spec
title: "Stage 2: 3-Layer Terminology Alignment, Deterministic Gates, Durable Contracts & Blind-Regen Prep"
description: Align repository terminology and OKF bindings to Living Spec / Contracts / Deterministic Gates, move seam-only behavioral suites into gates/, harden Layer 2 contracts, isolate React test types, and add a tamper-evident blind-regeneration harness.
tags: [design-spec, gates, contracts, stage-2]
status: stable
generated: { by: "antigravity/gemini-4", at: "2026-12-11T17:20:00Z" }
verified:
  - { by: "process:verify-ci", at: "2026-12-11T17:20:00Z" }
sources:
  - id: adr-002
    resource: /adr/002-okf-v03-living-spec-and-layer-separation.md
    title: "ADR 002: OKF v0.3 Living Spec and Layer Separation"
  - id: adr-003
    resource: /adr/003-deterministic-gates-and-durable-contracts.md
    title: "ADR 003: Deterministic Gates and Durable Layer 2 Contracts"
x-blueprint-config:
  - .fallowrc.json
  - vitest.config.ts
  - pnpm-workspace.yaml
  - tsconfig.gates-web.json
  - scripts/blind-regen.ts
x-blueprint-gates:
  - gates/domain-purity.test.ts
  - gates/health.domain.test.ts
  - gates/health.api.test.ts
  - gates/health.http.test.ts
  - gates/health.web.test.tsx
  - gates/health.journey.test.tsx
  - scripts/blind-regen.test.ts
---

# Stage 2: 3-Layer Terminology Alignment, Deterministic Gates, Durable Contracts & Blind-Regen Prep

> Note: Because the blueprint is pre-1.0 (`0.1.0`), this spec consolidates and renames the Stage 2 design record in-place alongside [ADR 003](../adr/003-deterministic-gates-and-durable-contracts.md).

## 1. Goals & Non-Goals

Building on [ADR 002](../adr/002-okf-v03-living-spec-and-layer-separation.md) and codified in [ADR 003](../adr/003-deterministic-gates-and-durable-contracts.md), Stage 2 establishes a collision-free 3-layer vocabulary and prepares the repository for clean, repeatable blind-regeneration experiments on vertical slices:[^adr-002][^adr-003]

- **Layer 1 — Living Spec (`wiki/`):** Split into **Current-State Specs** (`glossary.md`, `adr/`, `modules/`, `journeys/`, authoritative for synthesis and audits) and point-in-time **Change Specs / RFCs** (`designs/`, excluded from blind synthesis inputs).
- **Layer 2 — Contracts (`x-blueprint-contracts`):** Strictly public surfaces — strongly typed APIs, schemas, public **Module Seams** (`index.ts`), adapter interfaces (`clock.ts`, `client.ts`), and shell wiring (`app.ts`) — excluding all `internal/` files and `*.fake.ts`.
- **Layer 3 — Deterministic Gates (`gates/` + `pnpm verify:ci`, `x-blueprint-gates`):** Zero-LLM static gates (Biome, `tsc`, `fallow`, `wiki-lint`), **Adapter Fakes**, and isolated seam-only behavioral test suites under `gates/` (renamed from `contracts/` with flat behavioral names so `"contract"` stays strictly Layer 2).
- **Durable, Acyclic Layer 2 Contracts:** Lift `HEALTH_ENDPOINT`, `HealthState`, `ServiceCheck`, `HealthStatus`, `HealthProbe`, `HealthPanelProps`, and typed seam signatures onto each slice's `index.ts` (delegating to distinct internal helper names for zero `circular-dependencies`, zero `duplicate-export`, and zero `unused-types` in `fallow`).
- **Isolated Toolchain & `@types` Hygiene:** Share React and `@vitejs/plugin-react` versions via pnpm `catalog:`, move React Testing Library devDependencies to root, add `tsconfig.gates-web.json`, and pin `"types"` explicitly across all 5 tsconfigs so `@types/react*` never leaks into Node/domain and `@types/node` never leaks into `apps/web`.
- **Spec ↔ Gate Alignment:** Relax un-specced developer diagnostic error-prefix regexes (including `client.test.ts`), codify unknown-key stripping, plain-text non-JSON validation errors, overall + per-check `data-health-state` badges, probe ordering, and accessible landmark roles in [Health Module](../modules/health.md), and reject legacy `x-blueprint-seams` / `x-blueprint-oracles` keys unconditionally in `wiki-lint.ts`.
- **Tamper-Evident Blind-Regeneration Harness:** Provide `scripts/blind-regen.ts` (`pnpm regen:prepare`, `pnpm regen:verify`) and `pnpm test:gates` to run isolated worktree trials with `HEAD`, SHA-256, and `git mv` integrity checks.

### Non-Goals
- Permanently deleting or `.gitignore`-ing `internal/` implementations on `main`.
- Renaming `@blueprint/domain` or moving `*.fake.ts` out of `adapters/`.
- Refactoring `apps/api/src/` into `kernel/` or adding OpenTelemetry / replay harnesses (Stages 3–4).
- Adding production runtime dependencies to `packages/domain`, `apps/api`, or `apps/web`.

## 2. Target `gates/` & Toolchain Design

- **Holdout layout:** `gates/domain-purity.test.ts`, `gates/web-test-setup.ts`, `gates/health.domain.test.ts`, `gates/health.api.test.ts`, `gates/health.http.test.ts`, `gates/health.web.test.tsx`, and `gates/health.journey.test.tsx`.
- **Retained shell unit tests:** `apps/api/src/env.test.ts`, `apps/api/src/app.test.ts`, and `apps/web/src/api/client.test.ts`.
- **Vitest projects:**
  - `domain` runs `packages/domain/src/**/*.test.ts` (Vitest keeps its global zero-test failure guard enabled so `pnpm test:gates` fails non-zero if `gates/` is empty while `pnpm test` passes with 0 files in `domain`).
  - `gates` runs Node `gates/**/*.test.ts` with `"source"` conditions on both `resolve` and `ssr.resolve`.
  - `gates-web` runs jsdom + React `gates/**/*.test.tsx` at `root: "."` with `"source"` conditions on both `resolve` and `ssr.resolve` and `setupFiles: [consoleSetupFile, webGateSetupFile]`.
  - `tools` includes `scripts/**/*.test.ts`.
- **TypeScript isolation:**
  - `packages/domain/tsconfig.json`: `"types": []`.
  - `apps/api/tsconfig.json` (inherited by `apps/api/tsconfig.build.json`): `"types": ["node"]`.
  - `apps/web/tsconfig.json`: `"types": ["react", "react-dom"]`.
  - `tsconfig.tools.json`: `"types": ["node"]`, includes `gates/**/*.ts` and `scripts/**/*.ts`, excludes `gates/web-test-setup.ts`.
  - `tsconfig.gates-web.json`: `jsx: "react-jsx"`, DOM lib, `"types": ["node", "react", "react-dom"]`, includes `gates/**/*.tsx` and `gates/web-test-setup.ts`.
- **`.fallowrc.json` zero-`internal/` enforcement:**
  - Dedicated `"gates"` zone (`gates/**/*.{ts,tsx}`) allowed to import only public seams (`domain-root`, `domain-slice`, `api-shell`, `api-module`, `web-shell`, `web-feature`, `tests`, `gates`).
  - Narrow `"tests"` zone to `packages/**/*.test.ts`, `apps/**/*.test.{ts,tsx}`, `**/*.fake.ts`, `vitest.setup.ts`, `vitest.setup.test.ts`.
  - Narrow `boundary-violation: "off"` override to `{packages,apps}/**/*.test.{ts,tsx}` so `gates/**` is mechanically blocked from importing private `internal/` files.

## 3. Blind-Regeneration Experiment Protocol & Rubric

1. **Prepare (`pnpm regen:prepare -- --slice <name> [--no-domain] [--worktree <dir>] [--skip-install] [--allow-dirty]`):**
   - Creates a detached git worktree from `HEAD` (rejecting dirty Layer 1/2/`gates/`/config files unless `--allow-dirty`), installs offline deps (`CI=1`, cleaning up on failure) unless `--skip-install`, wipes target slice `internal/` directories (domain optional via `--no-domain`), deletes all test files under `gates/` while keeping assertion-free `gates/web-test-setup.ts` so `pnpm typecheck` does not fail with `TS18003`, and writes a SHA-256 manifest outside the worktree covering all Layer 1 (`wiki/**` including read-only `wiki/designs/`), Layer 2, `gates/web-test-setup.ts`, and harness config files.
   - Prints the exact current-state synthesis input bundle (`AGENTS.md`, `wiki/index.md`, `wiki/glossary.md`, `wiki/adr/*.md`, `wiki/modules/<slice>.md`, `wiki/journeys/*.md`, and Layer 2 contracts including `packages/domain/src/<slice>/index.ts` even with `--no-domain` — explicitly excluding `wiki/designs/`) and synthesis-safe verification commands (`pnpm lint`, `pnpm typecheck`, `pnpm arch:check`, `pnpm deadcode`, `pnpm vitest run --project domain --project api --project web`, `pnpm build`).
2. **Verify (`pnpm regen:verify -- --worktree <dir> --manifest <file> [--skip-run]`):**
   - Verifies `git rev-parse HEAD === manifest.headCommit`, checks SHA-256 of every protected file, parses `git status --porcelain=v1 -z --untracked-files=all` (preserving `originalPath` on renames/copies to reject `git mv` tampering) so every modified/added/renamed/untracked path lies exclusively inside `wipedInternalDirs` (allowing only pure deletions of blinded `gates/` files), cleanly restores `gates/` from `headCommit`, and runs `pnpm test:gates` and `pnpm verify:ci`.
3. **Trial Failure Taxonomy Rubric:**
   - Record model/agent, slice scope (`domain+api+web` vs `api+web`), 1st-pass compile, 1st-pass gates, and iterations to green.
   - Classify each failure into: **`L1`** (current-state spec omission/ambiguity in `wiki/`), **`L2`** (missing type/signature on Layer 2 contract), **`L3`** (brittle un-specced gate in `gates/`), or **`Synth`** (agent violated a clear Layer 1/2 requirement).

## 4. Seam-Level Acceptance Criteria

1. Zero active paths, npm scripts, config entries, or YAML frontmatter bindings using `x-blueprint-seams`, `x-blueprint-oracles`, `test:contracts`, `contracts-web`, `tsconfig.contracts-web.json`, or root `contracts/` anywhere in the repo, and root `contracts/` does not exist. Literal string occurrences are permitted only in legacy-key rejection logic/tests (`wiki-lint.{ts,test.ts}`) and historical transition prose in `wiki/adr/{001,003}-*.md` and `wiki/designs/stage-*.md`.
2. `.fallowrc.json` enforces `boundary-violation: "error"` on `gates/**/*.{ts,tsx}`; importing private `internal/` files from `gates/` fails `pnpm arch:check`.
3. All 6 suites in `gates/` pass via `pnpm test:gates` (`25/25` tests) and `pnpm test`, and `pnpm test:gates` fails non-zero if `gates/` has no test files.
4. `wiki-lint.ts` validates `x-blueprint-contracts` / `x-blueprint-gates`, rejects legacy `x-blueprint-seams` / `x-blueprint-oracles` unconditionally via `Object.hasOwn`, and enforces `gates/`-prefixed `x-blueprint-gates` on non-deprecated `Module Spec` and `User Journey` concepts in `--strict`; `pnpm wiki:lint:strict` passes with 0 errors and 0 warnings.
5. `scripts/blind-regen.test.ts` proves `gates/` blinding/restoration, `gates/web-test-setup.ts` preservation, current-state `inputBundle` (including `wiki/adr/*.md`, excluding `wiki/designs/`), protected-hash tamper detection on `wiki/designs/`, dirty `gates/` rejection, `git mv` rename tamper detection, `HEAD` drift detection, and untracked `gates/` file rejection.
6. Zero production code changes (`packages/domain/src/**`, `apps/api/src/**`, `apps/web/src/**`) and zero new dependencies; `pnpm verify:ci` and full non-production `pnpm exec fallow dead-code` both exit `0`.

[^adr-002]: ADR 002: OKF v0.3 Living Spec and Layer Separation
[^adr-003]: ADR 003: Deterministic Gates and Durable Layer 2 Contracts
