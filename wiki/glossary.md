# Ubiquitous Glossary

## HealthStatus

Aggregate runtime health snapshot returned by the service (`"ok"`, `"degraded"`, or `"down"`), paired with an ISO-8601 `checkedAt` timestamp and a list of individual `ServiceCheck` probe results. Defined in [packages/domain/src/health/index.ts](../packages/domain/src/health/index.ts) and documented in [Health Module](./modules/health.md).

## Module Seam

The narrow public entrypoint (`index.ts`) of a domain slice (`packages/domain/src/<name>/`), API module (`apps/api/src/modules/<name>/`), or web feature (`apps/web/src/features/<name>/`) that exposes stable types and factory/component contracts while hiding private implementation details under `internal/`. Enforced mechanically for production imports by [.fallowrc.json](../.fallowrc.json) as described in [ADR 002: Fallow Boundaries, `zod/mini`, and In-Process Contract Tests](./adr/002-fallow-boundaries-zod-mini-and-contract-tests.md).

## Adapter Fake

An explicit, in-memory test double (`*.fake.ts`) that implements an infrastructure boundary (such as `Clock` via [createFakeClock()](../apps/api/src/adapters/clock.fake.ts) or `HealthApiClient`) so tests exercise public module seams deterministically without mocking private internals or touching real clocks, networks, or filesystems.
