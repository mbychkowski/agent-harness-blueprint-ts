---
type: Glossary
title: Ubiquitous Glossary
description: Canonical vocabulary for domain concepts, Layer 2 contracts, Layer 1 living specifications, and Layer 3 deterministic gates in this workspace.
tags: [glossary, ubiquitous-language, architecture]
status: stable
generated: { by: "antigravity/gemini-4", at: "2026-12-11T23:18:00Z" }
verified:
  - { by: "process:verify-ci", at: "2026-12-11T23:18:00Z" }
x-blueprint-contracts:
  - packages/domain/src/index.ts
  - apps/api/src/adapters/clock.ts
---

# Ubiquitous Glossary

## Contract

Layer 2 public surface — strongly typed APIs, wire schemas, data formats, public **Module Seams** (`contract.ts` + `index.ts`), and adapter interfaces — excluding all `internal/` files (even inside `packages/domain/`) and `*.fake.ts` test doubles.

## Module Seam

A kind of **Contract**: the narrow public entrypoint (`index.ts`) and pure-types/constants sibling (`contract.ts`) of a domain slice (`packages/domain/src/<name>/`), API module (`apps/api/src/modules/<name>/`), or web feature (`apps/web/src/features/<name>/`) that own durable public types, constants, and factory/component signatures while hiding disposable implementation details behind a single opaque default entrypoint under `internal/`, mechanically enforced by `.fallowrc.json` per [ADR 001](./adr/001-fallow-boundaries-zod-mini-and-contract-tests.md) and [ADR 003](./adr/003-deterministic-gates-and-durable-contracts.md).

## Deterministic Gate

Zero-LLM Layer 3 binary legality mechanism — covering static checks (Biome, `tsc`, `fallow`, `wiki-lint`), **Adapter Fakes**, and isolated seam-only behavioral test suites under `gates/` executed by `pnpm verify` / `pnpm verify:ci` (reserving continuous quality/SLO scoring for future Stage 4 evaluations). _Avoid_: oracle, verification check, feature gate.

## Adapter Fake

Layer 3 in-memory test double (`*.fake.ts` or inline port stub), co-located beside its Layer 2 adapter interface, that lets **Deterministic Gates** exercise **Module Seams** deterministically without touching real clocks, networks, or filesystems.

## Living Spec

Layer 1 of the blueprint: the self-contained OKF v0.3 knowledge bundle under `wiki/` split into **Current-State Specs** (`glossary.md`, `adr/`, `modules/`, `journeys/`) and point-in-time **Change Specs / RFCs** (`designs/`), decoupled from `internal/` files per [ADR 002](./adr/002-okf-v03-living-spec-and-layer-separation.md).

## Module Spec

Current-state Layer 1 concept in `wiki/modules/<name>.md` separating gate-enforced **Hard Invariants** (public **Contracts**, security, concurrency, lifecycle, and accessibility legality) from non-gated **Evolvable Behavior & Design Freedom** (copy, layout, styling, and private optimization headroom) alongside target SLOs across a full vertical slice.

## User Journey

Current-state Layer 1 concept in `wiki/journeys/<slug>.md` describing an end-to-end actor goal across Web → API → Domain, observable success/failure outcomes, and target SLOs, bound to **Deterministic Gates** via `x-blueprint-gates`.

## HealthStatus

Aggregate runtime health snapshot returned by the service (`"ok"`, `"degraded"`, or `"down"`), paired with an ISO-8601 `checkedAt` timestamp and a list of individual `ServiceCheck` probe results, exported from `@blueprint/domain` and specified in [Health Module](./modules/health.md).
