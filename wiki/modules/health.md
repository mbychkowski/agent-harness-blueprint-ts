---
type: Module Spec
title: Health Module
description: Public domain aggregation, API probe orchestration, and web status display contract for service health checks.
tags: [health, reference-slice, observability]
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

## Domain Contract (`@blueprint/domain`)

- **Public Exports:** `HEALTH_ENDPOINT` (`"/api/health"`), `aggregateHealthReport(checks, checkedAt)`, `parseHealthStatus(input)`, and immutable types `HealthState` (`"ok" | "degraded" | "down"`), `ServiceCheck` (`{ name, state, detail? }`), and `HealthStatus` (`{ status, checkedAt, checks }`).
- **Invariants:**
  - `checkedAt` MUST be a valid ISO-8601 datetime string; invalid timestamps throw a non-empty plain-text `Error`.
  - `ServiceCheck.name` MUST be a non-empty string; `detail` is optional (omitted when absent, never explicit `undefined`).
  - Aggregation precedence: any `"down"` check → `"down"`; else any `"degraded"` check → `"degraded"`; else `"ok"` (including an empty `checks` list).
  - `aggregateHealthReport` copies the input `checks` array so caller mutation cannot alter the returned report.
  - `parseHealthStatus(input)` validates untrusted wire payloads at runtime, strips unrecognized keys from both the top-level payload and each check object, and throws a human-readable plain-text `Error` on schema mismatch (never raw serialized schema-library JSON).

## API Contract (`createHealthModule` & `GET /api/health`)

- **Public Seam:** `createHealthModule({ clock, probes?, probeTimeoutMs? })` returns `{ getHealth(): Promise<HealthStatus> }`.
- **Behavior & Edge Cases:**
  - When `probes` is omitted or empty (`[]`), runs a default `"api"` check reporting `state: "ok"` and `detail: "ready"`.
  - Runs all configured probes concurrently, preserves their configured input order in `HealthStatus.checks`, and stamps `checkedAt` from `clock.now().toISOString()`.
  - Each probe is bounded by `probeTimeoutMs` (default `5000` ms). A throwing or rejecting probe resolves to `{ name: "probe-<1-based-index>", state: "down", detail: "probe failed" }`; a timed-out probe resolves to `{ name: "probe-<1-based-index>", state: "down", detail: "probe timed out" }`.
  - Raw probe error messages and stack traces MUST NOT leak into `detail`.
  - Pending probe timers MUST be cleared once a probe settles so no dangling timers remain active.
- **HTTP Transport (`GET HEALTH_ENDPOINT`):**
  - Returns HTTP `200` `application/json` with `HealthStatus` for `"ok"` and `"degraded"`.
  - Returns HTTP `503` `application/json` with `HealthStatus` for `"down"`.
  - Unexpected unhandled errors (such as a failing `Clock`) return HTTP `500` `application/json` `{ "error": "Internal Server Error" }`.

## Web Contract (`HealthApiClient` & `HealthPanel`)

- **Client (`createHttpHealthApiClient`):**
  - Requests `GET <baseUrl><HEALTH_ENDPOINT>` and forwards an optional `AbortSignal`.
  - Validates `application/json` payloads via `parseHealthStatus()` on `2xx` responses and on `503` JSON responses.
  - Rejects with a descriptive `Error` on non-JSON `2xx` responses, non-`503` error statuses (including the HTTP status code, e.g., `500`), non-JSON `503` responses, or malformed payloads.
- **UI (`HealthPanel`):**
  - Renders an accessible `role="region"` landmark named `"Service Health"` (e.g., `<section aria-label="Service Health">`) with loading text (`"Checking service health..."`) while a request is in flight.
  - Displays human-readable status labels (`"Healthy"`, `"Degraded"`, `"Down"`) on elements carrying `data-health-state` set to the corresponding `HealthState` (`"ok"`, `"degraded"`, or `"down"`) for **both** the overall status and every individual check's state, along with `checkedAt` and every check's `name` and optional `detail`.
  - Displays the client-side fetch or validation `Error.message` (falling back to `"Failed to load health status"` for non-`Error` throws) inside `role="alert"` on request or validation errors.
  - Cancels in-flight requests on unmount and ignores abort rejections and late post-unmount settlements without triggering state updates or console warnings.

## Target SLOs

- **Probe timeout ceiling:** Default per-probe budget `<= 5000 ms`.
- **Failure isolation:** A single throwing or slow probe MUST NOT block healthy sibling probes from reporting within the timeout budget.
- **Zero-leakage invariant:** `0` raw backend probe exception messages or stack traces exposed in HTTP payloads (and therefore never propagated into UI alerts).

## Cloning or Removing

Copy the three slice directories (`packages/domain/src/<name>`, `apps/api/src/modules/<name>`, `apps/web/src/features/<name>`), add seam-only behavioral gates under `gates/<name>.*.test.{ts,tsx}`, author a matching `wiki/modules/<name>.md` (linked from [Modules Index](./index.md)), and bind `x-blueprint-contracts` and `x-blueprint-gates`. See the end-to-end flow in [Service Health Check](../journeys/health-check.md) and core terms in [Ubiquitous Glossary](../glossary.md#healthstatus).

[^adr-001]: ADR 001: Fallow Boundaries, zod/mini, and In-Process Contract Tests
[^adr-002]: ADR 002: OKF v0.3 Living Spec and Layer Separation
[^adr-003]: ADR 003: Deterministic Gates and Durable Layer 2 Contracts
