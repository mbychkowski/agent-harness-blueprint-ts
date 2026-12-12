---
type: User Journey
title: Service Health Check
description: Operator opens the web application to verify live service health across all registered backend probes.
tags: [health, observability, slo]
status: stable
generated: { by: "antigravity/gemini-4", at: "2026-12-11T23:18:00Z" }
verified:
  - { by: "process:verify-ci", at: "2026-12-11T23:18:00Z" }
sources:
  - id: health-module
    resource: /modules/health.md
    title: Health Module Spec
x-blueprint-contracts:
  - packages/domain/src/health/contract.ts
  - packages/domain/src/health/index.ts
  - apps/api/src/modules/health/contract.ts
  - apps/api/src/modules/health/index.ts
  - apps/api/src/app.ts
  - apps/web/src/api/client.ts
  - apps/web/src/features/health/contract.ts
  - apps/web/src/features/health/index.ts
x-blueprint-gates:
  - gates/health.http.test.ts
  - gates/health.journey.test.tsx
---

# Service Health Check

## Actor & Goal

- **Actor:** Service operator or developer inspecting live deployment readiness.
- **Goal:** Confirm within seconds whether the service and its dependencies are `"ok"`, `"degraded"`, or `"down"`, with actionable per-check state and a verified timestamp.

## End-to-End Flow

1. **Web:** The actor opens the application; `HealthPanel` mounts the `"Service Health"` region landmark with an active WAI-ARIA loading/busy state and calls `HealthApiClient.fetchHealth()` against `HEALTH_ENDPOINT` (`GET /api/health`).
2. **API:** The HTTP app invokes `createHealthModule().getHealth()`, executing all registered probes concurrently within `probeTimeoutMs` (`DEFAULT_PROBE_TIMEOUT_MS` default) and stamping `checkedAt` from `Clock`.
3. **Domain:** Probe outcomes are aggregated via `aggregateHealthReport()` into an immutable [HealthStatus](../glossary.md#healthstatus) payload.
4. **Transport & Display:** The API responds with `HEALTH_HTTP_STATUS[status]` (`200` for `"ok"`/`"degraded"`, `503` for `"down"`) JSON; the web client validates the payload via `parseHealthStatus()`, clears the loading state, and renders the overall status, verbatim timestamp, and individual checks.[^health-module]

## Hard Invariants & Observable Outcomes (Gate-Enforced)

| Scenario | API Response | Web Observable Outcome |
|---|---|---|
| Request in flight | Pending | `"Service Health"` `role="region"` is visible with WAI-ARIA loading state (`aria-busy="true"` or `role="progressbar"`), cleared upon settle |
| All probes healthy | `200` JSON (`status: "ok"`) | Shows verbatim `checkedAt`, healthy visible text indicator, and every returned check's `name` + optional `detail`; no `role="alert"` |
| Partial degradation | `200` JSON (`status: "degraded"`) | Shows visibly distinct degraded state indicator (distinct from `"ok"` and `"down"`), verbatim `checkedAt`, and each check's state + optional `detail` in order; no `role="alert"` |
| Critical probe down or timed out | `503` JSON (`status: "down"`) | Renders full status report (never `role="alert"`) with visibly distinct down indicator, healthy sibling checks intact, and non-empty redacted failure/timeout details leaking zero raw errors or secrets |
| Unhandled API error / non-JSON / network error | `500` JSON or transport failure | Renders non-empty `role="alert"` inside `"Service Health"` (including HTTP status context on `500`), leaks zero backend internals/stacks/raw non-`Error` payloads, and clears loading state |
| Actor navigates away mid-request | In-flight request canceled | Clean unmount with zero unhandled rejections or post-unmount state warnings |

## Evolvable Experience & Design Freedom (Non-Gated)

Visual layout, status badge phrasing, loading copy or spinner choice, generic error fallback copy, and default/redacted probe phrasing are intentionally left open to synthesis and future Stage 4 outer-loop UX/fitness evaluations, as defined in [Health Module](../modules/health.md#evolvable-behavior-design-freedom-non-gated).

## Target SLOs

- **Availability:** Health endpoint returns structured `application/json` (`200` or `503`) on `>= 99.9%` of requests.
- **Latency:** `p95 <= 250 ms` under normal probe execution; worst-case bounded by `probeTimeoutMs` (`DEFAULT_PROBE_TIMEOUT_MS` = `5000 ms` default).
- **Contract Integrity:** `100%` of `200`/`503` responses pass `HealthStatus` runtime schema validation.

_Future Stage 4 hook: live SLO compliance and continuous UX/latency fitness scores can be attested by linking standalone OKF `Attested Computation` concepts to this journey, keeping `x-blueprint-gates` strictly binary legality checks._

[^health-module]: Health Module Spec
