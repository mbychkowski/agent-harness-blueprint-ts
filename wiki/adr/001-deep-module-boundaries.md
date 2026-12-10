---
type: adr
title: "001: Deep Module Boundaries and Strict Domain Decoupling"
description: "Enforce deep-module encapsulation behind index.ts seams, pure packages/domain isolation, and strict web-to-api decoupling."
tags:
  - architecture
  - boundaries
  - dependency-cruiser
status: stable
generated:
  by: process:blueprint-seed
  at: "2026-12-09T00:00:00Z"
---

# 001: Deep Module Boundaries and Strict Domain Decoupling

## Context

Multi-agent workspaces degrade quickly when agents reach across internal file paths, leak Node.js or framework dependencies into core domain logic, or couple frontend builds directly to backend packages.

## Decision

1. **Deep Module Encapsulation (`index.ts` + `internal/`):** Every backend module under `apps/api/src/modules/<name>/`, frontend feature under `apps/web/src/features/<name>/`, and domain slice under `packages/domain/src/<name>/` exposes a narrow public [Module Seam](../glossary.md#module-seam) in `index.ts` and hides private implementation files inside `internal/`.
2. **Pure Domain Package (`packages/domain`):** All shared domain types and pure business rules live in `@blueprint/domain` with zero `apps/*`, `node:*`, or runtime npm imports.
3. **Strict Web-to-API Decoupling:** `apps/web` must never import anything from `apps/api` — not even `import type`. Transport payloads are typed strictly via `@blueprint/domain`.
4. **Seam-Level TDD:** Tests (`*.test.ts`, `*.test.tsx`) exercise public `index.ts` seams with explicit [Adapter Fakes](../glossary.md#adapter-fake) and never import `/internal/`.
5. **Mechanical Enforcement:** All boundary rules are checked automatically in `pnpm deps:check` (`.dependency-cruiser.cjs`) and `pnpm verify:ci`.

## Superseding ADRs

When a future decision replaces this ADR, do not delete this file. Set `status: deprecated` and add `superseded_by: /adr/<NNN-new-slug>.md` in its frontmatter, then record the change in [the change log](../log.md).
