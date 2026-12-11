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
  at: "2026-12-11T01:58:02Z"
---

# Health Module

The `health` vertical slice serves as a runnable, copyable, and deletable template that exercises every guardrail defined in [ADR 001](../adr/001-deep-module-boundaries.md).

## Workspace Footprint

- **Domain (`packages/domain/src/health/`):**
  - Public [Module Seam](../glossary.md#module-seam): `index.ts` exporting `aggregateHealthReport()` and pure domain types (`HealthStatus`, `HealthState`, `ServiceCheck`, `HealthReport`) with zero runtime dependencies.
  - Private internals: `internal/health-status.ts` encapsulating the private `aggregateHealthState` helper behind `aggregateHealthReport()`.
  - Tested through `./index.ts` in `health-status.test.ts`.
- **API (`apps/api/src/modules/health/`):**
  - Public [Module Seam](../glossary.md#module-seam): `index.ts` exporting `createHealthModule({ clock, probes })`.
  - Private internals: `internal/evaluate-health.ts` computing the report from injected probes and clock.
  - Wired into `apps/api/src/app.ts` at `GET /api/health` and tested in `health.test.ts` with `createFakeClock()`.
- **Web (`apps/web/src/features/health/`):**
  - Public seam: `index.ts` exporting `HealthPanel`.
  - Private internals: `internal/HealthPanel.tsx` (panel component) and `internal/StatusBadge.tsx` (status badge styling).
  - Fetches via `apps/web/src/api/client.ts` (`HealthApiClient`, typed exclusively with `@blueprint/domain`) and tested in `health.test.tsx` with a fake client.

## Cloning or Removing

Copy these three directories plus a matching `wiki/modules/<name>.md` to scaffold a new vertical slice. Remove them together once application-specific modules exist so `pnpm wiki:lint:strict` stays green.
