---
type: glossary
title: "Ubiquitous Glossary"
description: "Shared vocabulary for domain models, module boundaries, and seam-level testing across the workspace."
tags:
  - glossary
  - domain-modeling
status: stable
generated:
  by: antigravity/gemini
  at: "2026-12-11T03:02:53Z"
---

# Ubiquitous Glossary

## HealthStatus

Aggregate runtime health snapshot returned by the service (`"ok"`, `"degraded"`, or `"down"`), paired with an ISO-8601 `checkedAt` timestamp and a list of individual `ServiceCheck` probe results. Defined in `packages/domain/src/health/index.ts` and documented in [Health Module](./modules/health.md).

## Module Seam

The narrow public entrypoint (`index.ts`) of a domain slice (`packages/domain/src/<name>/`), API module (`apps/api/src/modules/<name>/`), or web feature (`apps/web/src/features/<name>/`) that exposes stable types and factory/component contracts while hiding all private implementation details under `internal/`. Enforced mechanically by `.dependency-cruiser.cjs` as described in [ADR 002: Deep Module Boundaries and Zod Runtime Contracts](./adr/002-deep-module-boundaries-and-zod-contracts.md).

## Adapter Fake

An explicit, in-memory test double that implements an infrastructure boundary (such as `Clock` via `createFakeClock()` or `HealthApiClient`) so tests exercise public module seams deterministically without mocking private internals or touching real clocks, networks, or filesystems.
