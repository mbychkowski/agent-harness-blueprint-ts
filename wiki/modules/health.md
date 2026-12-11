# Health Module

The `health` vertical slice serves as a runnable, copyable, and deletable template that exercises every guardrail defined in [ADR 001](../adr/001-deep-module-boundaries-and-zod-contracts.md).

## Workspace Footprint

- **Domain (`packages/domain/src/health/`):**
  - Public [Module Seam](../glossary.md#module-seam): `index.ts` exporting `aggregateHealthReport()`, `parseHealthStatus()`, Zod runtime schemas (`HealthStateSchema`, `ServiceCheckSchema`, `HealthStatusSchema` with ISO-8601 `checkedAt` validation), and derived immutable domain types (`HealthStatus`, `HealthState`, `ServiceCheck`) under the explicit `zod`-only allowlist in [ADR 001](../adr/001-deep-module-boundaries-and-zod-contracts.md).
  - Private internals: `internal/health-status.ts` encapsulating schema definitions, payload parsing, and the private `aggregateHealthState` helper behind `aggregateHealthReport()`.
  - Tested through `./index.ts` in `health-status.test.ts`.
- **API (`apps/api/src/modules/health/`):**
  - Public [Module Seam](../glossary.md#module-seam): `index.ts` exporting `createHealthModule({ clock, probes })`.
  - Private internals: `internal/evaluate-health.ts` computing the report from injected probes and clock (assigning unique fallback names `probe-1`, `probe-2`, ... if probes throw).
  - Wired into `apps/api/src/app.ts` at `GET /api/health` (returning HTTP `200` for `ok`/`degraded` and HTTP `503` with a JSON `HealthStatus` payload for `down`, plus fail-fast boot-time `PORT` validation in `apps/api/src/env.ts`) and tested in `health.test.ts` and `app.test.ts` with `createFakeClock()` from `apps/api/src/adapters/clock.fake.ts`.
- **Web (`apps/web/src/features/health/`):**
  - Public seam: `index.ts` exporting `HealthPanel`.
  - Private internals: `internal/HealthPanel.tsx` (panel component) and `internal/StatusBadge.tsx` (status badge styling).
  - Fetches via `apps/web/src/api/client.ts` (`HealthApiClient`, decoding both `200` and JSON `503` responses with `parseHealthStatus()` from `@blueprint/domain`) and tested in `client.test.ts` and `health.test.tsx` with explicit boundary fakes.

## Cloning or Removing

Copy these three directories plus a matching `wiki/modules/<name>.md` to scaffold a new vertical slice. Remove them together once application-specific modules exist so `pnpm wiki:lint:strict` stays green.
