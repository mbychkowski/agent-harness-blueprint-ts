---
type: Design Spec
title: "Pre-Stage-3: Spec Precision, Gate Calibration & Outer-Loop Freedom"
description: Separate binary legality gates from evolvable design freedom using the Constant-vs-Property rule, Hard Invariants vs. Evolvable Behavior module specs, symmetric spec-audit checks, and 2-run variance calibration for blind regeneration.
tags: [design-spec, gates, contracts, calibration, outer-loop]
status: stable
generated: { by: "antigravity/gemini-4", at: "2026-12-11T23:19:00Z" }
verified:
  - { by: "process:verify-ci", at: "2026-12-11T23:19:00Z" }
sources:
  - id: adr-002
    resource: /adr/002-okf-v03-living-spec-and-layer-separation.md
    title: "ADR 002: OKF v0.3 Living Spec and Layer Separation"
  - id: adr-003
    resource: /adr/003-deterministic-gates-and-durable-contracts.md
    title: "ADR 003: Deterministic Gates and Durable Layer 2 Contracts"
  - id: stage-2
    resource: /designs/stage-2-deterministic-gates.md
    title: "Stage 2: 3-Layer Terminology Alignment, Deterministic Gates, Durable Contracts & Blind-Regen Prep"
x-blueprint-contracts:
  - packages/domain/src/index.ts
  - packages/domain/src/health/contract.ts
  - packages/domain/src/health/index.ts
  - apps/api/src/modules/health/contract.ts
  - apps/api/src/modules/health/index.ts
  - apps/api/src/app.ts
  - apps/web/src/api/client.ts
  - apps/web/src/features/health/contract.ts
  - apps/web/src/features/health/index.ts
x-blueprint-gates:
  - gates/health.domain.test.ts
  - gates/health.api.test.ts
  - gates/health.http.test.ts
  - gates/health.web.test.tsx
  - gates/health.journey.test.tsx
x-blueprint-config:
  - scripts/blind-regen.ts
  - .agents/skills/wiki-author/SKILL.md
  - .agents/skills/spec-audit/SKILL.md
  - .agents/skills/deep-tdd/SKILL.md
---

# Pre-Stage-3: Spec Precision, Gate Calibration & Outer-Loop Freedom

## 1. Problem & Goal

Stage 2 ([ADR 003](../adr/003-deterministic-gates-and-durable-contracts.md) and [Stage 2 Design Spec](./stage-2-deterministic-gates.md)) established durable Layer 2 **Contracts** (`contract.ts` + `index.ts` delegating to a single opaque default entrypoint inside `internal/`), holdout Layer 3 **Deterministic Gates** (`gates/`), and a history-free blind-regeneration harness (`scripts/blind-regen.ts`).[^adr-002][^adr-003][^stage-2]

An audit of [Health Module](../modules/health.md), [Service Health Check](../journeys/health-check.md), and `gates/health.*.test.{ts,tsx}` reveals a tension between **Spec Precision** (making blind regeneration deterministic) and **Outer-Loop Freedom** (leaving disposable implementations unconstrained so future Stage 4 fitness/SLO optimizers can evolve UX, copy, DOM structure, and internal algorithms without tripping brittle gates):

- True external contracts (`HealthState` values, HTTP `200`/`503` mapping, default `5000 ms` probe timeout) were repeated as magic literals across prose, `gates/`, and disposable implementations instead of exported from Layer 2 `contract.ts` / `index.ts`.
- Incidental UI copy (`"Checking service health..."`, `"Failed to load health status"`, `"Healthy"`/`"Degraded"`/`"Down"`), private DOM attributes (`data-health-state`), and internal fallback probe wording (`"api"`, `"ready"`, `"probe-1"`, `"probe failed"`, `"probe timed out"`) were hardcoded into `wiki/` and `gates/`, needlessly constraining design freedom.

**Goal:** Draw an enforceable boundary between **Legality** (binary Layer 3 `gates/` enforcing Layer 2 **Contracts** and `Hard Invariants`) and **Design Freedom / Fitness** (evolvable copy, layout, styling, and private mechanics intentionally left open for synthesis and future Stage 4 outer-loop evals).

### Verified Pre-Existing Hardening (Baseline `main`)
Two prerequisite hardenings are already landed on `main` and exercised as-is (no harness code changes required):
1. **Opaque Layer 2 delegation:** Every `health` slice (`domain`, `api`, `web`) exposes `contract.ts` + `index.ts` delegating solely to a single opaque default entrypoint inside `internal/`, eliminating `index.ts` private filename leaks.
2. **History-free blind-regen isolation:** `scripts/blind-regen.ts` exports `HEAD` via `git archive` (no source `.git`), wipes target `internal/` directories, blinds `gates/` test files, and initializes a fresh single-commit orphan repository so shell-enabled synthesis agents cannot read `HEAD:gates/...` or reference implementations via `git show` / `git log`.

### Non-Goals
- Implementing Stage 3 (`kernel/`, `telemetry.fake.ts`) or Stage 4 (`gates/replays/`, trace harvester, SLO observer, OKF `Attested Computation` runner).
- Removing or `.gitignore`-ing `internal/` on `main`.
- Weakening security, secret-redaction, unknown-key stripping, concurrency, timer-cleanup, or unmount-abort gates.

---

## 2. Constant-vs-Property Triage (`health` Slice)

### 2.1 Promoted Layer 2 Constants (`as const`)

Every literal an external caller, HTTP monitor, or cross-layer consumer actually depends on becomes a typed `as const` export on the Layer 2 seam while keeping `fallow` strictly clean (`circular-dependencies`, `duplicate-export`, `unused-exports`, `unused-types`):

| Constant | Layer 2 Location & Re-Exports | Value & Type | Production Consumers |
|---|---|---|---|
| `HEALTH_ENDPOINT` | `packages/domain/src/health/contract.ts` -> `health/index.ts` -> `@blueprint/domain` | `"/api/health" as const` (existing) | `apps/api/src/app.ts`, `apps/web/src/api/client.ts` |
| `HEALTH_STATES` | `packages/domain/src/health/contract.ts` -> `health/index.ts` -> `@blueprint/domain` | `["ok", "degraded", "down"] as const`; derives `HealthState = (typeof HEALTH_STATES)[number]` | Domain health `internal/` implementation (via `../contract.ts` for schema validation) and `@blueprint/domain` public library surface (`packages/domain/package.json` `"exports"`) |
| `HEALTH_HTTP_STATUS` | `packages/domain/src/health/contract.ts` -> `health/index.ts` -> `@blueprint/domain` | `{ ok: 200, degraded: 200, down: 503 } as const satisfies Record<HealthState, number>` | `apps/api/src/app.ts` (`HEALTH_HTTP_STATUS[report.status]`), `apps/web/src/api/client.ts` (`HEALTH_HTTP_STATUS.down`) |
| `DEFAULT_PROBE_TIMEOUT_MS` | `apps/api/src/modules/health/contract.ts` -> `apps/api/src/modules/health/index.ts` | `5_000 as const` | `apps/api/src/app.ts` (`deps.probeTimeoutMs ?? DEFAULT_PROBE_TIMEOUT_MS`), API health `internal/` implementation (via `../contract.ts`) |

*Notes:*
- Forwarding `probeTimeoutMs: deps.probeTimeoutMs ?? DEFAULT_PROBE_TIMEOUT_MS` in `apps/api/src/app.ts` keeps `DEFAULT_PROBE_TIMEOUT_MS` consumed in production via `apps/api/src/modules/health/index.ts` while API health `internal/` still defaults to `DEFAULT_PROBE_TIMEOUT_MS` when `createHealthModule({ clock })` is invoked directly.
- `"Service Health"` (the accessible `role="region"` landmark name) is a UI accessibility **Hard Invariant** in [Health Module](../modules/health.md); it does not belong in `@blueprint/domain`, and exporting a test-only constant from `apps/web/src/features/health/index.ts` would trip `unused-exports`.

### 2.2 Gate Refactoring: Promoted Constants & Observable Properties (`gates/`)

| Gate Suite | Previously Pinned Literal / Plumbing | Calibrated Assertion (Tracing 1:1 to Layer 2 or `Hard Invariants`) |
|---|---|---|
| `gates/health.domain.test.ts` | Literal state/endpoint values | Assert `HEALTH_ENDPOINT`, `HEALTH_HTTP_STATUS` (`ok: 200`, `degraded: 200`, `down: 503`), and `HEALTH_STATES` (if re-exported via `health/index.ts`) alongside existing precedence, defensive copy, ISO-8601 datetime, unknown-key stripping, and plain-text error invariants. |
| `gates/health.http.test.ts` | Magic `200`/`503` expectations | Import `HEALTH_HTTP_STATUS` from `@blueprint/domain` to verify wire status codes (`200` for `"ok"`/`"degraded"`, `503` for `"down"`) and `500` error propagation across `createApp` <-> `createHttpHealthApiClient`. |
| `gates/health.api.test.ts` | Default probe `{ name: "api", state: "ok", detail: "ready" }`; failed/timed-out `{ name: "probe-1", detail: "probe failed" }` / `"probe timed out"`; literal `5_000` | (1) Omitted `probes` and `probes: []` both pass `parseHealthStatus`, return `status: "ok"`, `checkedAt === clock.now().toISOString()`, `checks.length >= 1` with every check `state === "ok"` and non-empty `name`, and produce equivalent reports. (2) Throwing/rejecting/timed-out probes preserve input order (`checks.length === probes.length`, healthy/degraded siblings intact at exact indices), resolve each failed/timed-out entry to `state: "down"`, non-empty `name`, and non-empty redacted `detail`, and pass `parseHealthStatus`. (3) Secret redaction injects distinctive sentinel tokens (`postgres://`, `secret-host`, `secret-token`, `secret-auth-xyz`, `connection refused`) and asserts zero sentinel substrings and zero JS stack-frame patterns (`/\bat\s+\S+\s*\(/` and `.ts:`) appear in `JSON.stringify(report)` — never banning generic English words like `"expired"` or `"at "`. (4) Concurrency (two 30ms probes + 50ms timeout finish in 50ms), default timeout (`DEFAULT_PROBE_TIMEOUT_MS`), and `vi.getTimerCount() === 0` remain strictly enforced. |
| `gates/health.web.test.tsx` | `"Checking service health..."`; `[data-health-state="..."]`; `"Healthy"`/`"Degraded"`/`"Down"`; `"Failed to load health status"` | (1) `"Service Health"` `role="region"` is always mounted across loading, loaded, and error states (re-queried after settlement so root element swaps remain allowed). (2) Loading: while `fetchHealth` is pending, `"Service Health"` exposes WAI-ARIA loading semantics (`aria-busy="true"` on the region or a descendant, OR a descendant `role="progressbar"`), and clears all busy/progressbar states on settle (accepting both omitted `aria-busy` and `aria-busy="false"`). (3) Loaded content & order: verbatim `checkedAt`, every check's `name`, and optional `detail` are visible inside `"Service Health"` in `HealthStatus.checks` order (handling combined text nodes gracefully); `role="alert"` MUST NOT appear on valid reports including `status: "down"`. (4) Differential overall-status visibility: rendering `checks: []` with identical `checkedAt` for `status: "ok"`, `"degraded"`, and `"down"` produces 3 pairwise distinct whitespace-normalized visible text outputs inside `"Service Health"`. (5) Differential per-check visibility: rendering 3 `"down"` reports with identical `checkedAt` and check names `["api", "database"]` where `"database"` is `"down"` and `"api"` varies across `"ok"`, `"degraded"`, `"down"` produces 3 pairwise distinct whitespace-normalized visible text outputs inside `"Service Health"`. (6) Error alerts: on `Error("API unavailable")`, `role="alert"` inside `"Service Health"` contains `"API unavailable"`, leaks no stack frames, and clears busy state; on non-`Error` throws (`"secret-raw-failure"`, `{ secret: "raw-obj-secret" }`) or empty/whitespace-only `Error("   ")`, `role="alert"` is visible with non-empty text, does NOT contain raw thrown values or `"[object Object]"`, and clears busy state. (7) Unmount abort & late-settlement silence remain strictly enforced. |
| `gates/health.journey.test.tsx` | `"Checking service health..."`; `"api"`/`"ready"`; `[data-health-state="..."]`; `"Degraded"`/`"Down"`; `"probe failed"`/`"probe timed out"` | (1) Healthy default `200` flow: intercept the `200` JSON payload via the injected `fetch` wrapper, verify HTTP `HEALTH_HTTP_STATUS.ok`, `parseHealthStatus(payload)` has `checks.length >= 1`, and verify `checkedAt` plus every returned `check.name` (and optional `detail`) is visible inside `"Service Health"` with busy state cleared and no `role="alert"`. (2) Partial degradation `200` flow: verifies `checkedAt`, check names/details in order, busy cleared, no `role="alert"`, and visible text differs from an all-healthy report for the same checks. (3) `503` down flow with throwing probe (`"secret-db-password"`), hung timeout probe, and healthy sibling probe: verifies HTTP `HEALTH_HTTP_STATUS.down`, `checkedAt`, healthy sibling rendered, failed/timed-out checks rendered with non-empty redacted details from the wire payload, `"secret-db-password"` absent from the document, and no `role="alert"`. (4) `500` unhandled API error flow: `role="alert"` inside `"Service Health"` contains `/500/` and clears busy state. (5) Mid-flight unmount flow: asserts ARIA loading/busy state is active before unmount, then unmounts and settles cleanly with zero warnings. |

### 2.3 Reference Disposable Implementation Adjustments
- **Domain health `internal/`:** Import `HEALTH_STATES` from `../contract.ts` for runtime enum validation.
- **API health `internal/`:** Import `DEFAULT_PROBE_TIMEOUT_MS` from `../contract.ts` as the default timeout budget.
- **Web health `internal/`:** Set `aria-busy="true"` on the loading `"Service Health"` `<section>` (clearing it on loaded/error), handle empty `Error.message` with a generic fallback, and drop the unused private `data-health-state` DOM attribute to prove zero gate reliance on custom `data-*` plumbing.

---

## 3. Spec Structure, Skills & Blind-Regen Calibration

### 3.1 Layer 1 Spec Split (`wiki/modules/health.md`, `wiki/journeys/health-check.md`, `wiki/glossary.md`, `wiki-author`)
- Split [Health Module](../modules/health.md) into two explicit behavioral sections (with zero mention of `internal/`):
  - `## Hard Invariants` (Gate-Enforced): Domain, API & HTTP Transport, and Web Client & UI non-negotiable properties — including all 6 precision items verified in pre-code audit (equivalent omitted/`[]` default probe with `>= 1` ok check; required non-empty redacted `detail` on failed/timed-out probes; persistent `"Service Health"` `role="region"` landmark with WAI-ARIA `aria-busy="true"` or `role="progressbar"` cleared on settle; verbatim `checkedAt` and preserved UI check order; distinct visible text indicators for overall `status` and per-check `state`; `role="alert"` inside `"Service Health"` strictly on client errors with raw non-Error redaction and never on valid `503` down reports).
  - `## Evolvable Behavior & Design Freedom` (Non-Gated): UI copy, state wording, loading copy/spinners, DOM structure/layout/styling, fallback probe naming/detail wording, and private implementation structuring/optimization headroom intentionally left open to synthesis and future Stage 4 outer-loop fitness checks.
- Update [Service Health Check](../journeys/health-check.md) Observable Outcomes to express behavioral/ARIA/security outcomes rather than pinned strings, and split Hard Invariants vs. Evolvable Behavior.
- Update [Ubiquitous Glossary](../glossary.md) (`Module Spec`, `Deterministic Gate`) to reflect binary legality vs. evolvable design freedom.
- Update `.agents/skills/wiki-author/SKILL.md` to make `## Hard Invariants` + `## Evolvable Behavior & Design Freedom` the canonical template for `Module Spec` concepts and state that `x-blueprint-gates` binds strictly binary legality checks (reserving continuous quality/SLO scoring for future Stage 4 OKF `Attested Computation` / evals).

### 3.2 Symmetric Gate-Calibration & Authoring Guidance (`spec-audit` & `deep-tdd`)
- `.agents/skills/spec-audit/SKILL.md`: Add a **Symmetric Gate-Calibration Check** to BOTH Pre-Code and Post-Code audits:
  - **Under-specification (breaks blind regen):** Every assertion in `gates/` MUST trace to either a Layer 2 export (`contract.ts` / `index.ts`) or a `Hard Invariant` in `wiki/`.
  - **Over-specification (blocks outer-loop freedom):** Flag any `wiki/` rule or `gates/` assertion pinning incidental UI copy, fallback wording, or private DOM attributes when an observable behavioral/ARIA/security property proves the same user outcome (or when a real contract belongs in Layer 2).
- `.agents/skills/deep-tdd/SKILL.md`:
  - Document `gates/` as a **persisted regression ratchet** (never blindly regenerated on every build).
  - Document optional **dual-blind authoring** for new specs (separate gate author and implementer reading only Layer 1 + Layer 2) to expose spec ambiguities and brittle assertions before committing `gates/`.
  - Document the **Constant-vs-Property rule** when writing new `gates/` suites.

### 3.3 Blind-Regen 2-Run Variance Calibration & Failure Taxonomy

Extend the Stage 2 blind-regen trial rubric (`scripts/blind-regen.ts` exercised as-is) with a **2-run variance calibration** check and expanded failure taxonomy:

1. **Failure Taxonomy:**
   - **`L1`** — Current-state spec omission or ambiguity in `wiki/` (`Hard Invariants` missing a genuine contract requirement).
   - **`L2`** — Missing type, constant, or signature on Layer 2 `contract.ts` / `index.ts`.
   - **`L3`** — Un-specced gate assertion in `gates/` that fails a spec-compliant implementation because the requirement was never stated in Layer 1 or Layer 2.
   - **`L3-over`** — Over-specified brittle gate pinning incidental UI copy, private DOM attributes (`data-*`), or fallback wording instead of an observable behavioral/ARIA/security property (blocking valid implementation variance and future Stage 4 outer-loop optimization).
   - **`Synth`** — Synthesizer violated an explicit Layer 1 `Hard Invariant` or Layer 2 contract.
2. **2-Run Variance Calibration Protocol:**
   - Execute **two independent blind syntheses** against the same prepared Layer 1 + Layer 2 bundle (e.g., Run A with default synthesis and Run B intentionally choosing distinct evolvable UI copy, DOM structure, and fallback probe phrasing within `Evolvable Behavior & Design Freedom`).
   - **Calibration signal:**
     - Both runs pass `gates/` on first try while differing visibly in copy/DOM/internals -> Spec and gates are calibrated (high legality precision + high outer-loop freedom).
     - Run A passes and Run B fails on incidental copy/DOM/fallback wording -> Classify as **`L3-over`** and loosen the gate to an observable property (or promote a genuine contract to Layer 2).
     - Either run fails on an unstated behavioral requirement -> Classify as **`L1`** / **`L2`** and tighten `Hard Invariants` or Layer 2 contracts.

---

## 4. Seam-Level Acceptance Criteria

1. `HEALTH_STATES`, `HEALTH_HTTP_STATUS`, and `DEFAULT_PROBE_TIMEOUT_MS` are typed `as const` exports on Layer 2 seams with zero `fallow` errors (`circular-dependencies`, `duplicate-export`, `unused-exports`, `unused-types`, `boundary-violation`).
2. `gates/health.*.test.{ts,tsx}` contains zero assertions on `"Checking service health..."`, `"Failed to load health status"`, `"Healthy"`, `"Degraded"`, `"Down"`, `data-health-state`, `"probe-1"`, `"probe failed"`, `"probe timed out"`, or default probe `"api"`/`"ready"` — while strictly enforcing schema validation, unknown-key stripping, plain-text errors, `HEALTH_HTTP_STATUS` (`200`/`503`) + `500` transport, concurrency, `DEFAULT_PROBE_TIMEOUT_MS`, zero dangling timers, sentinel secret + stack-frame redaction, check ordering, persistent `"Service Health"` landmark, WAI-ARIA loading/busy lifecycle, differential overall & per-check text visibility, safe non-Error alert fallback, and unmount abort/late-settlement safety.
3. [Health Module](../modules/health.md) separates `## Hard Invariants` and `## Evolvable Behavior & Design Freedom` with zero `internal/` references; [Service Health Check](../journeys/health-check.md), [Ubiquitous Glossary](../glossary.md), [Design Specifications](./index.md), and `.agents/skills/{wiki-author,spec-audit,deep-tdd}/SKILL.md` are synced.
4. Once all changes pass `pnpm verify:ci` (0 errors, 0 warnings), this design spec moves to `status: stable` with automated `verified: [{ by: "process:verify-ci", at: "<RFC3339>" }]` (never fabricating `human:`).
5. Live `pnpm regen:prepare -- --slice health` -> blind synthesis of `internal/` -> `pnpm regen:verify` passes first-try cleanly with distinct evolvable copy/DOM structure.

[^adr-002]: ADR 002: OKF v0.3 Living Spec and Layer Separation
[^adr-003]: ADR 003: Deterministic Gates and Durable Layer 2 Contracts
[^stage-2]: Stage 2: 3-Layer Terminology Alignment, Deterministic Gates, Durable Contracts & Blind-Regen Prep
