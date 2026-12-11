---
type: Design Spec
title: "Stage 2: Holdout Contract Oracles, Durable Layer 2 Seams & Blind-Regeneration Prep"
description: Promote health slice behavioral tests into seam-only holdout oracles under contracts/, harden Layer 2 seams to survive internal/ wipes, isolate React test types, and add a tamper-evident blind-regeneration harness.
tags: [design-spec, contracts, holdout-oracles, stage-2]
status: stable
generated: { by: "antigravity/gemini-4", at: "2026-12-11T17:05:00Z" }
verified:
  - { by: "process:verify-ci", at: "2026-12-11T17:05:00Z" }
sources:
  - id: adr-002
    resource: /adr/002-okf-v03-living-spec-and-layer-separation.md
    title: "ADR 002: OKF v0.3 Living Spec and Layer Separation"
  - id: adr-003
    resource: /adr/003-holdout-contract-oracles-and-durable-seams.md
    title: "ADR 003: Holdout Contract Oracles and Durable Layer 2 Seams"
x-blueprint-config:
  - .fallowrc.json
  - vitest.config.ts
  - pnpm-workspace.yaml
  - tsconfig.contracts-web.json
  - scripts/blind-regen.ts
x-blueprint-oracles:
  - contracts/health/health-domain.contract.test.ts
  - contracts/health/health-api.contract.test.ts
  - contracts/health/health-http.contract.test.ts
  - contracts/health/health-web.contract.test.tsx
  - contracts/health/health-journey.contract.test.tsx
  - scripts/blind-regen.test.ts
---

# Stage 2: Holdout Contract Oracles, Durable Layer 2 Seams & Blind-Regeneration Prep

## 1. Goals & Non-Goals

Building on [ADR 002](../adr/002-okf-v03-living-spec-and-layer-separation.md) and codified in [ADR 003](../adr/003-holdout-contract-oracles-and-durable-seams.md), Stage 2 prepares the repository for clean, repeatable blind-regeneration experiments on vertical slices:[^adr-002][^adr-003]

- **Holdout Layer 3 Oracles (`contracts/health/`):** Promote all behavioral assertions for the `health` vertical slice (domain, API module, HTTP transport, Web UI, and full-stack in-process journey) into `contracts/` with mechanical zero-`internal/` enforcement in `.fallowrc.json`.
- **Oracle vs. Shell Split:** Keep durable shell/platform unit tests (`apps/api/src/env.test.ts`, `apps/api/src/app.test.ts`, `apps/web/src/api/client.test.ts`) co-located while removing co-located `health` slice behavioral tests.
- **Durable, Acyclic Layer 2 Seams:** Lift public contract types, constants, and typed seam signatures (`HEALTH_ENDPOINT`, `HealthState`, `ServiceCheck`, `HealthStatus`, `HealthProbe`, `HealthPanelProps`) onto each slice's `index.ts` so wiping disposable `internal/` implementations preserves Layer 2 contracts with zero import cycles and zero `unused-types` errors.
- **Isolated Toolchain & `@types` Hygiene:** Share React and `@vitejs/plugin-react` versions via pnpm `catalog:`, move React Testing Library devDependencies to root, add `tsconfig.contracts-web.json`, and pin `"types"` explicitly across all tsconfigs so `@types/react*` never leaks into Node/domain and `@types/node` never leaks into `apps/web`.
- **Spec ↔ Oracle Alignment:** Relax un-specced error-prefix regexes, codify unknown-key stripping, plain-text non-JSON validation errors, `data-health-state` values, probe ordering, and accessible landmark roles in [Health Module](../modules/health.md), add missing behavioral assertions, and enforce `contracts/`-prefixed `x-blueprint-oracles` on `Module Spec` and `User Journey` concepts in `wiki-lint.ts --strict`.
- **Tamper-Evident Blind-Regeneration Harness:** Provide `scripts/blind-regen.ts` (`pnpm regen:prepare`, `pnpm regen:verify`) and `pnpm test:contracts` to run isolated worktree trials with SHA-256 and `git` integrity checks.

### Non-Goals
- Permanently deleting or `.gitignore`-ing `internal/` implementations on `main`.
- Refactoring `apps/api/src/` into `kernel/` or adding OpenTelemetry / replay harnesses (Stages 3–4).
- Adding production runtime dependencies to `packages/domain`, `apps/api`, or `apps/web`.

## 2. Target `contracts/` & Toolchain Design

- **Holdout layout:** `contracts/domain-purity.test.ts`, `contracts/web-test-setup.ts`, and `contracts/health/health-{domain,api,http}.contract.test.ts` + `contracts/health/health-{web,journey}.contract.test.tsx`.
- **Vitest projects:**
  - `domain` runs `packages/domain/src/**/*.test.ts` (Vitest keeps its global zero-test failure guard enabled so `pnpm test:contracts` fails non-zero if `contracts/` is empty while `pnpm test` passes with 0 files in `domain`).
  - `contracts` runs Node `.test.ts` suites with `"source"` conditions on both `resolve` and `ssr.resolve`.
  - `contracts-web` runs jsdom + React `.test.tsx` suites at `root: "."` with `"source"` conditions on both `resolve` and `ssr.resolve` and `setupFiles: [consoleSetupFile, "./contracts/web-test-setup.ts"]`.
  - `tools` includes `scripts/**/*.test.ts`.
- **TypeScript isolation:**
  - `packages/domain/tsconfig.json`: `"types": []`.
  - `apps/api/tsconfig.json` (inherited by `apps/api/tsconfig.build.json`): `"types": ["node"]`.
  - `apps/web/tsconfig.json`: `"types": ["react", "react-dom"]`.
  - `tsconfig.tools.json`: `"types": ["node"]`, includes `scripts/**/*.ts`, excludes `contracts/web-test-setup.ts`.
  - `tsconfig.contracts-web.json`: `jsx: "react-jsx"`, DOM lib, `"types": ["node", "react", "react-dom"]`, includes `contracts/**/*.tsx` and `contracts/web-test-setup.ts`.
- **`.fallowrc.json` zero-`internal/` enforcement:**
  - Dedicated `"contracts"` zone (`contracts/**/*.{ts,tsx}`) allowed to import only public seams (`domain-root`, `domain-slice`, `api-shell`, `api-module`, `web-shell`, `web-feature`, `tests`, `contracts`).
  - Narrow `"tests"` zone to `packages/**/*.test.ts`, `apps/**/*.test.{ts,tsx}`, `**/*.fake.ts`, `vitest.setup.ts`, `vitest.setup.test.ts` (zero overlap with `"contracts"`, `.agents/**`, or `scripts/**`).
  - Narrow `boundary-violation: "off"` override to `packages/**/*.test.ts` and `apps/**/*.test.{ts,tsx}` so `contracts/**` is mechanically blocked from importing private `internal/` files.

## 3. Blind-Regeneration Experiment Protocol & Rubric

1. **Prepare (`pnpm regen:prepare -- --slice <name> [--no-domain] [--worktree <dir>] [--skip-install] [--allow-dirty]`):**
   - Exports a **history-free** snapshot of `HEAD` via `git archive` into an isolated temp directory (failing on dirty Layer 1/2/3/config files unless `--allow-dirty`), wipes the target slice's `internal/` directories (domain optional via `--no-domain`), deletes all holdout test files under `contracts/` while keeping `contracts/web-test-setup.ts` (zero assertions) so `pnpm typecheck` does not fail with `TS18003`, initializes a fresh single-commit blinded git baseline (so `git diff`/`show`/`checkout` cannot leak original `internal/` code or holdout `contracts/`), installs offline deps (`CI=1`) unless `--skip-install`, and writes a SHA-256 manifest outside the sandbox recording `sourceRepoDir`, `sourceHeadCommit`, `baselineCommit`, `wipedInternalDirs`, and protected Layer 1, Layer 2, and harness config hashes.
   - Prints the exact synthesis input bundle and synthesis-safe verification commands (`pnpm lint`, `pnpm typecheck`, `pnpm arch:check`, `pnpm deadcode`, `pnpm vitest run --project domain --project api --project web`, `pnpm build`).
2. **Verify (`pnpm regen:verify -- --worktree <dir> --manifest <file> [--skip-run]`):**
   - Verifies `git rev-parse HEAD === manifest.baselineCommit` (blocking commit tampering), checks SHA-256 of every protected file, checks `git status --porcelain=v1 -z --untracked-files=all` so every modified, renamed, or untracked path lies exclusively inside `wipedInternalDirs`, cleanly removes and restores `contracts/` verbatim from `manifest.sourceRepoDir` at `manifest.sourceHeadCommit` via `git archive`, and runs `pnpm test:contracts` and `pnpm verify:ci`.
3. **Trial Failure Taxonomy Rubric:**
   - Record model/agent, slice scope (`domain+api+web` vs `api+web`), 1st-pass compile, 1st-pass holdout contracts, and iterations to green.
   - Classify each failure into: **`L1`** (spec omission/ambiguity in `wiki/`), **`L2`** (missing type/signature on Layer 2 seam), **`L3`** (brittle un-specced oracle), or **`Synth`** (agent violated a clear Layer 1/2 requirement).

## 4. Seam-Level Acceptance Criteria

1. `.fallowrc.json` enforces `boundary-violation` on `contracts/**/*.{ts,tsx}`; importing private `internal/` files from `contracts/` fails `pnpm arch:check`.
2. All 5 `contracts/health/` suites pass via `pnpm test:contracts` and `pnpm test`, covering every behavioral requirement in [Health Module](../modules/health.md) and [Service Health Check](../journeys/health-check.md) without brittle un-specced error-prefix coupling.
3. Layer 2 seams (`packages/domain/src/health/index.ts`, `apps/api/src/modules/health/index.ts`, `apps/web/src/features/health/index.ts`) declare durable public contracts with zero circular dependencies, zero duplicate exports, and zero `unused-types` errors.
4. Explicit `"types"` pinning keeps `@types/react*` out of Node/domain tsconfigs and `@types/node` out of `apps/web`.
5. `wiki-lint --strict` enforces `contracts/`-prefixed `x-blueprint-oracles` on non-deprecated `Module Spec` and `User Journey` concepts; `pnpm wiki:lint:strict` passes with zero errors and zero warnings.
6. `scripts/blind-regen.test.ts` proves tamper detection (protected-file edit, out-of-bounds file, commit tamper, untracked `contracts/` file) against an isolated temporary git repository.
7. Zero production runtime dependencies added; private `internal/` implementations remain committed on `main`; `pnpm verify:ci` exits `0`.

[^adr-002]: ADR 002: OKF v0.3 Living Spec and Layer Separation
[^adr-003]: ADR 003: Holdout Contract Oracles and Durable Layer 2 Seams
