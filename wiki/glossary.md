---
type: Glossary
title: Ubiquitous Glossary
description: Canonical vocabulary for domain concepts, module boundaries, living specifications, and deterministic verification in this workspace.
tags: [glossary, ubiquitous-language, architecture]
status: stable
generated: { by: "antigravity/gemini-4", at: "2026-12-11T16:55:00Z" }
verified:
  - { by: "process:verify-ci", at: "2026-12-11T16:55:00Z" }
x-blueprint-seams:
  - packages/domain/src/index.ts
  - apps/api/src/adapters/clock.ts
---

# Ubiquitous Glossary

## HealthStatus

Aggregate runtime health snapshot returned by the service (`"ok"`, `"degraded"`, or `"down"`), paired with an ISO-8601 `checkedAt` timestamp and a list of individual `ServiceCheck` probe results. Exported from `@blueprint/domain` and specified in [Health Module](./modules/health.md).

## Module Seam

The narrow public entrypoint (`index.ts`) of a domain slice (`packages/domain/src/<name>/`), API module (`apps/api/src/modules/<name>/`), or web feature (`apps/web/src/features/<name>/`) that owns durable public types, constants, and factory/component contracts while hiding disposable implementation details under `internal/`. Enforced mechanically for production imports and `contracts/` holdout oracles by `.fallowrc.json` as described in [ADR 001](./adr/001-fallow-boundaries-zod-mini-and-contract-tests.md) and [ADR 003](./adr/003-holdout-contract-oracles-and-durable-seams.md).

## Adapter Fake

An explicit, in-memory test double (`*.fake.ts` or inline port stub) that implements an infrastructure boundary (such as `Clock` or `HealthApiClient`) so tests exercise public **Module Seams** deterministically without mocking private collaborators or touching real clocks, networks, or filesystems.

## Living Spec

Layer 1 of the blueprint: the self-contained OKF v0.3 knowledge bundle under `wiki/` that records business intent, ubiquitous vocabulary, architectural decisions, public **Module Seam** contracts, **User Journeys**, and target SLOs without referencing disposable `internal/` implementation files, as established in [ADR 002](./adr/002-okf-v03-living-spec-and-layer-separation.md).

## User Journey

An end-to-end actor goal documented under `wiki/journeys/` describing cross-layer flow (Web → API → Domain), observable success/failure outcomes, and target SLOs, bound to **Deterministic Oracles** via `x-blueprint-oracles`.

## Deterministic Oracle

Layer 3 of the blueprint: isolated, seam-only holdout verification suites under `contracts/` (mechanically blocked from importing `internal/` per [ADR 003](./adr/003-holdout-contract-oracles-and-durable-seams.md)) plus `pnpm verify:ci`, proving implementations satisfy Layer 1 specs and Layer 2 contracts.
