---
type: module
title: "Health Module"
description: "Reference vertical slice demonstrating pure domain contracts, a deep Hono API module seam, and a decoupled React feature panel."
tags:
  - module
  - reference-slice
  - health
status: stable
generated:
  by: antigravity/gemini
  at: "2026-12-11T03:02:53Z"
---

# Health Module

The `health` vertical slice serves as a runnable, copyable, and deletable template that exercises every guardrail defined in [ADR 002](../adr/002-deep-module-boundaries-and-zod-contracts.md).

## Workspace Footprint

- **Domain (`packages/domain/src/health/`):**
  - Public [Module Seam](../glossary.md#module-seam): `index.ts` exporting `aggregateHealthReport()`, `parseHealthStatus()`, Zod runtime schemas (`HealthStateSchema`, `ServiceCheckSchema`, `HealthStatusSchema`), and derived immutable domain types (`HealthStatus`, `HealthState`, `ServiceCheck`, `HealthReport`) under the explicit `zod`-only allowlist in [ADR 002](../adr/002-deep-module-boundaries-and-zod-contracts.md).
  - Private internals: `internal/health-status.ts` encapsulating schema definitions, payload parsing, and the private `aggregateHealthState` helper behind `aggregateHealthReport()`.
  - Tested through `./index.ts` in `health-status.test.ts`.
- **API (`apps/api/src/modules/health/`):**
  - Public [Module Seam](../glossary.md#module-seam): `index.ts` exporting `createHealthModule({ clock, probes })`.
  - Private internals: `internal/evaluate-health.ts` computing the report from injected probes and clock.
  - Wired into `apps/api/src/app.ts` at `GET /api/health` (with fail-fast boot-time `PORT` validation in `apps/api/src/env.ts`) and tested in `health.test.ts` with `createFakeClock()`.
- **Web (`apps/web/src/features/health/`):**
  - Public seam: `index.ts` exporting `HealthPanel`.
  - Private internals: `internal/HealthPanel.tsx` (panel component) and `internal/StatusBadge.tsx` (status badge styling).
  - Fetches via `apps/web/src/api/client.ts` (`HealthApiClient`, validating HTTP responses at runtime with `parseHealthStatus()` from `@blueprint/domain`) and tested in `client.test.ts` and `health.test.tsx` with explicit boundary fakes.

## Cloning or Removing

Copy these three directories plus a matching `wiki/modules/<name>.md` to scaffold a new vertical slice. Remove them together once application-specific modules exist so `pnpm wiki:lint:strict` stays green.
