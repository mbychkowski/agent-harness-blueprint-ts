---
type: glossary
title: "Ubiquitous Glossary"
description: "Shared vocabulary for domain models, module boundaries, and seam-level testing across the workspace."
tags:
  - glossary
  - domain-modeling
status: stable
generated:
  by: process:blueprint-seed
  at: "2026-12-09T00:00:00Z"
---

# Ubiquitous Glossary

## HealthStatus

Aggregate runtime health snapshot returned by the service (`"ok"`, `"degraded"`, or `"down"`), paired with an ISO-8601 `checkedAt` timestamp and a list of individual `ServiceCheck` probe results. Defined in `packages/domain/src/health/health-status.ts` and documented in [Health Module](./modules/health.md).

## Module Seam

The narrow public entrypoint (`index.ts`) of a deep module or UI feature that exposes stable types and factory/component contracts while hiding all private implementation details under `internal/`. Enforced mechanically by `.dependency-cruiser.cjs` as described in [ADR 001: Deep Module Boundaries](./adr/001-deep-module-boundaries.md).

## Adapter Fake

An explicit, in-memory test double that implements an infrastructure boundary (such as `Clock` via `createFakeClock()` or `HealthApiClient`) so tests exercise public module seams deterministically without mocking private internals or touching real clocks, networks, or filesystems.
