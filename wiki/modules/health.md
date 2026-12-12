---
type: Module Spec
title: Health Module
description: Public domain aggregation, API probe orchestration, and web status display contract for service health checks, separating gate-enforced hard invariants from evolvable design freedom.
tags: [health, reference-slice, observability]
status: stable
generated: { by: "antigravity/gemini-4", at: "2026-12-11T23:18:00Z" }
verified:
  - { by: "process:verify-ci", at: "2026-12-11T23:18:00Z" }
sources:
  - id: adr-001
    resource: /adr/001-fallow-boundaries-zod-mini-and-contract-tests.md
    title: "ADR 001: Fallow Boundaries, zod/mini, and In-Process Contract Tests"
  - id: adr-002
    resource: /adr/002-okf-v03-living-spec-and-layer-separation.md
    title: "ADR 002: OKF v0.3 Living Spec and Layer Separation"
  - id: adr-003
    resource: /adr/003-deterministic-gates-and-durable-contracts.md
    title: "ADR 003: Deterministic Gates and Durable Layer 2 Contracts"
x-blueprint-contracts:
  - packages/domain/src/health/contract.ts
  - packages/domain/src/health/index.ts
  - apps/api/src/modules/health/contract.ts
  - apps/api/src/modules/health/index.ts
  - apps/api/src/adapters/clock.ts
  - apps/api/src/app.ts
  - apps/web/src/api/client.ts
  - apps/web/src/features/health/contract.ts
  - apps/web/src/features/health/index.ts
x-blueprint-gates:
  - gates/domain-purity.test.ts
  - gates/health.domain.test.ts
  - gates/health.api.test.ts
  - gates/health.http.test.ts
  - gates/health.web.test.tsx
  - gates/health.journey.test.tsx
---

# Health Module

The `health` vertical slice defines the reference public contract for reporting and displaying service health across domain, API, and web layers.[^adr-001][^adr-002][^adr-003]

## Hard Invariants (Gate-Enforced)

Every property in this section is non-negotiable legality verified by Layer 3 **Deterministic Gates** (`x-blueprint-gates`) and Layer 2 **Contracts** (`x-blueprint-contracts`).

### Domain (`@blueprint/domain`)
- **Public Exports:**
  - `HEALTH_ENDPOINT` (`"/api/health"`), `HEALTH_STATES` (`["ok", "degraded", "down"]`), and `HEALTH_HTTP_STATUS` (`{ ok: 200, degraded: 200, down: 503 }`).
  - Functions `aggregateHealthReport(checks, checkedAt)` and `parseHealthStatus(input)`.
  - Immutable types `HealthState`, `ServiceCheck` (`{ name, state, detail? }`), and `HealthStatus` (`{ status, checkedAt, checks }`).
- **Validation & Aggregation:**
  - `checkedAt` MUST be a valid ISO-8601 datetime string (not date-only or arbitrary date prose); invalid timestamps throw a non-empty plain-text `Error`.
  - `ServiceCheck.name` MUST be a non-empty string; `detail` is optional when omitted, and `parseHealthStatus` MUST reject payloads containing an explicit `detail: undefined` property by throwing a plain-text `Error` (matching `exactOptionalPropertyTypes`).
  - Aggregation precedence: any `"down"` check → `"down"`; else any `"degraded"` check → `"degraded"`; else `"ok"` (including an empty `checks` list).
  - `aggregateHealthReport` defensively copies the input `checks` array so caller mutation cannot alter the returned report.
  - `parseHealthStatus(input)` validates untrusted wire payloads at runtime, strips unrecognized keys from both the top-level payload and each check object, and throws a human-readable plain-text `Error` on schema mismatch (never raw serialized schema-library JSON).

### API & HTTP Transport (`createHealthModule` & `GET HEALTH_ENDPOINT`)
- **Public Seam:** `DEFAULT_PROBE_TIMEOUT_MS` (`5000` ms) and `createHealthModule({ clock, probes?, probeTimeoutMs? })` returning `{ getHealth(): Promise<HealthStatus> }`.
- **Default Probe Behavior:** When `probes` is omitted or empty (`[]`), `getHealth()` returns a valid `HealthStatus` (passing `parseHealthStatus`) with `status: "ok"`, `checkedAt` from `clock.now().toISOString()`, and at least one check (`checks.length >= 1`) where every check has `state: "ok"` and a non-empty `name`. Omitted `probes` and `probes: []` MUST produce equivalent reports.
- **Concurrency & Ordering:** All configured probes execute concurrently (not sequentially), their configured input order is preserved in `HealthStatus.checks` (`checks.length === probes.length`), and `checkedAt` is stamped from `clock.now().toISOString()`.
- **Failure Isolation, Redaction & Timeout Budget:**
  - Each probe is bounded by `probeTimeoutMs` (defaulting to `DEFAULT_PROBE_TIMEOUT_MS`).
  - A throwing, rejecting (`Error` or non-`Error`), or timed-out probe MUST NOT abort sibling probes; it resolves at its original index to a valid `ServiceCheck` with `state: "down"`, a non-empty fallback `name`, and a non-empty redacted `detail`.
  - Raw probe exception messages, secret strings, non-`Error` thrown values, and stack traces MUST NOT appear anywhere in the serialized `HealthStatus` payload.
  - Pending probe timers MUST be cleared immediately once a probe settles so zero dangling timers remain active.
- **HTTP Transport (`GET HEALTH_ENDPOINT`):**
  - Responds with `application/json` `HealthStatus` using `HEALTH_HTTP_STATUS[report.status]` (`200` for `"ok"` and `"degraded"`, `503` for `"down"`).
  - Unexpected unhandled route exceptions (such as a failing `Clock`) return HTTP `500` `application/json` `{ "error": "Internal Server Error" }` without leaking internal error text.

### Web Client & UI (`HealthApiClient` & `HealthPanel`)
- **Client (`createHttpHealthApiClient`):**
  - Requests `GET <baseUrl><HEALTH_ENDPOINT>` and forwards an optional `AbortSignal`.
  - Validates `application/json` payloads via `parseHealthStatus()` on `2xx` responses and on `HEALTH_HTTP_STATUS.down` (`503`) JSON responses.
  - Rejects with a descriptive `Error` on non-JSON `2xx` responses, non-`503` error statuses (including the HTTP status code, e.g., `500`), non-JSON `503` responses, or malformed payloads.
- **Accessible Landmark & Loading Lifecycle (`HealthPanel`):**
  - Always mounts an accessible `role="region"` landmark named `"Service Health"` across loading, loaded, and error states.
  - While `fetchHealth()` is in flight, indicates active loading via standard WAI-ARIA semantics: `aria-busy="true"` on the `"Service Health"` region or a descendant, **or** a descendant `role="progressbar"`.
  - Once `fetchHealth()` settles (loaded or errored), clears all loading/busy states (`aria-busy` omitted or `"false"`, zero `[aria-busy="true"]` descendants, and zero `role="progressbar"` elements).
- **Loaded Status Rendering:**
  - Renders the verbatim `checkedAt` ISO-8601 string and every check's `name` (and `detail`, when present) visibly inside `"Service Health"` in the exact order of `HealthStatus.checks`.
  - Communicates `"ok"`, `"degraded"`, and `"down"` using **distinct visible text** (not color or icons alone) for both the overall `status` and every individual check's `state`.
  - MUST NOT render `role="alert"` when displaying a valid `HealthStatus` report (including `status: "down"` from HTTP `503`).
- **Error Alert & Unmount Lifecycle:**
  - On client-side request or validation failure, renders `role="alert"` visibly inside `"Service Health"` with non-empty text:
    - For `Error` rejections with a non-empty trimmed message (`error.message.trim().length > 0`), displays `error.message` without leaking stack frames.
    - For non-`Error` throws or empty/whitespace-only `Error.message` (`error.message.trim().length === 0`), displays a non-empty generic fallback message without exposing or stringifying the raw thrown value (never `String(err)` or `"[object Object]"`).
  - Aborts in-flight requests on unmount and ignores `AbortError` and late post-unmount settlements without triggering state updates or console warnings.

## Evolvable Behavior & Design Freedom (Non-Gated)

The following aspects are intentionally unconstrained by Layer 3 `gates/` so blind synthesis and future Stage 4 outer-loop fitness/UX evaluations can optimize them freely:

- **UI Copy & Phrasing:** Exact loading message or spinner presentation, exact human-readable labels for `"ok"` / `"degraded"` / `"down"` (e.g., `"Healthy"` / `"Degraded"` / `"Down"` vs. `"OK"` / `"Partial"` / `"Outage"`), generic error fallback wording, headings, and helper text outside the `"Service Health"` landmark name.
- **DOM Structure, Layout & Styling:** Choice of semantic HTML layout (lists, tables, definition lists, cards), CSS styling, visual hierarchy, icons accompanying text, and private DOM attributes (custom `data-*` selectors are never required or asserted by gates).
- **Fallback Probe Wording:** Exact default check name and optional detail when `probes` is omitted/empty, exact fallback check naming scheme for anonymous failed/timed-out probes, and exact redacted failure/timeout `detail` wording — as long as all Hard Invariants (non-empty `name`, non-empty redacted `detail`, zero leaked secrets/stacks) hold.
- **Private Implementation Mechanics:** Private file layout, helper decomposition, validation implementation choices, memoization, rendering efficiency, and concurrency plumbing behind the public Layer 2 seams.

## Target SLOs

- **Probe timeout ceiling:** Default per-probe budget `<= DEFAULT_PROBE_TIMEOUT_MS` (`5000 ms`).
- **Failure isolation:** A single throwing or slow probe MUST NOT block healthy sibling probes from reporting within the timeout budget.
- **Zero-leakage invariant:** `0` raw backend probe exception messages, non-`Error` payloads, or stack traces exposed in HTTP payloads or UI alerts.

## Cloning or Removing

Copy the three slice directories (`packages/domain/src/<name>`, `apps/api/src/modules/<name>`, `apps/web/src/features/<name>`), add seam-only behavioral gates under `gates/<name>.*.test.{ts,tsx}`, author a matching `wiki/modules/<name>.md` (linked from [Modules Index](./index.md)), and bind `x-blueprint-contracts` and `x-blueprint-gates`. See the end-to-end flow in [Service Health Check](../journeys/health-check.md) and core terms in [Ubiquitous Glossary](../glossary.md#healthstatus).

[^adr-001]: ADR 001: Fallow Boundaries, zod/mini, and In-Process Contract Tests
[^adr-002]: ADR 002: OKF v0.3 Living Spec and Layer Separation
[^adr-003]: ADR 003: Deterministic Gates and Durable Layer 2 Contracts
