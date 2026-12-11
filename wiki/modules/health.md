# Health Module

The `health` vertical slice serves as a runnable, copyable, and deletable template that exercises every guardrail defined in [ADR 002](../adr/002-fallow-boundaries-zod-mini-and-contract-tests.md).

## Workspace Footprint

- **Domain (`packages/domain/src/health/`):**
  - Public [Module Seam](../glossary.md#module-seam): [index.ts](../../packages/domain/src/health/index.ts) exporting `HEALTH_ENDPOINT` (`"/api/health"`), `aggregateHealthReport()` (validating ISO-8601 `checkedAt`), `parseHealthStatus()`, and derived immutable domain types (`HealthStatus`, `HealthState`, `ServiceCheck`) backed by `zod/mini`.
  - Private internals: [health-status.ts](../../packages/domain/src/health/internal/health-status.ts) encapsulating internal `zod/mini` schemas, payload parsing, and aggregation logic.
  - Tested through `./index.ts` in [health-status.test.ts](../../packages/domain/src/health/health-status.test.ts).
- **API (`apps/api/src/modules/health/`):**
  - Public [Module Seam](../glossary.md#module-seam): [index.ts](../../apps/api/src/modules/health/index.ts) exporting `createHealthModule({ clock, probes, probeTimeoutMs })`.
  - Private internals: [evaluate-health.ts](../../apps/api/src/modules/health/internal/evaluate-health.ts) executing probes with a timeout and safe generic error details (`"probe failed"` / `"probe timed out"`).
  - Wired into [app.ts](../../apps/api/src/app.ts) at `GET HEALTH_ENDPOINT` (returning HTTP `200` for `ok`/`degraded`, HTTP `503` with a JSON `HealthStatus` payload for `down`, and a JSON `500` `onError` handler), booted with graceful `SIGINT`/`SIGTERM` shutdown in [server.ts](../../apps/api/src/server.ts) and fail-fast `PORT` validation in [env.ts](../../apps/api/src/env.ts). Tested in [health.test.ts](../../apps/api/src/modules/health/health.test.ts) and [app.test.ts](../../apps/api/src/app.test.ts) using [clock.fake.ts](../../apps/api/src/adapters/clock.fake.ts).
- **Web (`apps/web/src/features/health/`):**
  - Public seam: [index.ts](../../apps/web/src/features/health/index.ts) exporting `HealthPanel`.
  - Private internals: [HealthPanel.tsx](../../apps/web/src/features/health/internal/HealthPanel.tsx) (cancels in-flight requests via `AbortController` on unmount) and [StatusBadge.tsx](../../apps/web/src/features/health/internal/StatusBadge.tsx).
  - Fetches via [client.ts](../../apps/web/src/api/client.ts) (`HealthApiClient`, validating JSON content-type on both `200` and `503` responses with `parseHealthStatus()`), tested in [client.test.ts](../../apps/web/src/api/client.test.ts) and [health.test.tsx](../../apps/web/src/features/health/health.test.tsx).
- **End-to-End Contract:** Verified in-process by [health.contract.test.ts](../../contracts/health.contract.test.ts), wiring `createHttpHealthApiClient` directly to `createApp().fetch`.

## Cloning or Removing

Copy these three directories plus a matching `wiki/modules/<name>.md` (and link it from [wiki/modules/index.md](./index.md)) to scaffold a new vertical slice. Remove them together once application-specific modules exist so `pnpm wiki:lint:strict` stays green.
