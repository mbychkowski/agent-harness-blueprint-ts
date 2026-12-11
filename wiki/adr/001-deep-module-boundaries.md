---
type: adr
title: "001: Deep Module Boundaries and Strict Domain Decoupling"
description: "Enforce deep-module encapsulation behind index.ts seams, pure packages/domain isolation, and strict web-to-api decoupling."
tags:
  - architecture
  - boundaries
  - dependency-cruiser
status: deprecated
superseded_by: /adr/002-deep-module-boundaries-and-zod-contracts.md
generated:
  by: antigravity/gemini
  at: "2026-12-11T03:02:53Z"
---

# 001: Deep Module Boundaries and Strict Domain Decoupling

> **Deprecated:** Superseded by [ADR 002: Deep Module Boundaries and Zod Runtime Contracts](./002-deep-module-boundaries-and-zod-contracts.md), which carries forward all deep-module, seam-TDD, and web-to-api decoupling invariants while refining `packages/domain` with an explicit `zod`-only allowlist for shared runtime boundary validation and expanding the deterministic verification harness.

## Context

Multi-agent workspaces degrade quickly when agents reach across internal file paths, leak Node.js or framework dependencies into core domain logic, or couple frontend builds directly to backend packages.

## Decision

1. **Deep Module Encapsulation (`index.ts` + `internal/`):** Every backend module under `apps/api/src/modules/<name>/`, frontend feature under `apps/web/src/features/<name>/`, and domain slice under `packages/domain/src/<name>/` exposes a narrow public [Module Seam](../glossary.md#module-seam) in `index.ts` and hides private implementation files inside `internal/`. External files and peer slices may import **only** a slice's `index.ts` entrypoint (forbidding all non-`index.ts` slice files, not just `/internal/`), and flat domain files directly under `packages/domain/src/*.ts` (other than `index.ts` and `*.test.ts`) are forbidden.
2. **Pure Domain Package (`packages/domain`):** All shared domain types and pure business rules live in `@blueprint/domain` with zero `apps/*`, `node:*`, or runtime npm imports.
3. **Strict Web-to-API Decoupling:** `apps/web` must never import anything from `apps/api` — not even `import type`. Transport payloads are typed strictly via `@blueprint/domain`.
4. **Seam-Level TDD:** Tests (`*.test.ts`, `*.test.tsx`) exercise public `index.ts` seams with explicit [Adapter Fakes](../glossary.md#adapter-fake) and may import **only** a slice's `index.ts` entrypoint—never non-`index.ts` slice files or `/internal/`.
5. **Mechanical Enforcement:** All boundary rules are checked automatically in `pnpm deps:check` (`.dependency-cruiser.cjs`) and `pnpm verify:ci`.

## Superseding ADRs

When a future decision replaces this ADR, do not delete this file. Set `status: deprecated` and add `superseded_by: /adr/<NNN-new-slug>.md` in its frontmatter, then record the change in [the change log](../log.md).
