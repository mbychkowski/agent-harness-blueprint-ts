---
type: User Journey
title: Service Health Check
description: Operator opens the web application to verify live service health across all registered backend probes.
tags: [health, observability, slo]
status: stable
generated: { by: "antigravity/gemini-4", at: "2026-12-11T16:55:00Z" }
verified:
  - { by: "process:verify-ci", at: "2026-12-11T16:55:00Z" }
sources:
  - id: health-module
    resource: /modules/health.md
    title: Health Module Spec
x-blueprint-seams:
  - packages/domain/src/health/index.ts
  - apps/api/src/app.ts
  - apps/web/src/api/client.ts
  - apps/web/src/features/health/index.ts
x-blueprint-oracles:
  - contracts/health/health-http.contract.test.ts
  - contracts/health/health-journey.contract.test.tsx
---

# Service Health Check

## Actor & Goal

- **Actor:** Service operator or developer inspecting live deployment readiness.
- **Goal:** Confirm within seconds whether the service and its dependencies are `"ok"`, `"degraded"`, or `"down"`, with actionable per-check state and a verified timestamp.

## End-to-End Flow

1. **Web:** The actor opens the application; `HealthPanel` renders a loading indicator and calls `HealthApiClient.fetchHealth()` against `HEALTH_ENDPOINT` (`GET /api/health`).
2. **API:** The HTTP app invokes `createHealthModule().getHealth()`, executing all registered probes concurrently within `probeTimeoutMs` and stamping `checkedAt` from `Clock`.
3. **Domain:** Probe outcomes are aggregated via `aggregateHealthReport()` into an immutable [HealthStatus](../glossary.md#healthstatus) payload.
4. **Transport & Display:** The API responds with `200` (`ok`/`degraded`) or `503` (`down`) JSON; the web client validates the payload via `parseHealthStatus()` and renders the overall status, timestamp, and individual checks.[^health-module]

## Observable Outcomes

| Scenario | API Response | Web Observable Outcome |
|---|---|---|
| All probes healthy | `200` JSON (`status: "ok"`) | Shows `"Healthy"`, timestamp, and every check |
| Partial degradation | `200` JSON (`status: "degraded"`) | Shows `"Degraded"` and each check's state + optional detail |
| Critical probe down or timed out | `503` JSON (`status: "down"`) | Shows `"Down"` and safe redacted detail (`"probe failed"` / `"probe timed out"`) without crashing |
| Unhandled API error / non-JSON / network error | `500` JSON or transport failure | Shows error message in `role="alert"` with zero unhandled rejections or console errors |
| Actor navigates away mid-request | In-flight request canceled | Clean unmount with zero post-unmount state warnings |

## Target SLOs

- **Availability:** Health endpoint returns structured `application/json` (`200` or `503`) on `>= 99.9%` of requests.
- **Latency:** `p95 <= 250 ms` under normal probe execution; worst-case bounded by `probeTimeoutMs` (`5000 ms` default).
- **Contract Integrity:** `100%` of `200`/`503` responses pass `HealthStatus` runtime schema validation.

_Future Stage 4 hook: live SLO compliance can be attested by linking standalone OKF `Attested Computation` concepts to this journey._

[^health-module]: Health Module Spec
