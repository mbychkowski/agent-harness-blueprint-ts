---
type: ADR
title: "002: OKF v0.3 Living Spec and Layer Separation"
description: Structure wiki/ as a self-contained OKF v0.3 knowledge bundle decoupled from internal/ implementation files and bound to Layer 2 contracts and Layer 3 deterministic gates via x-blueprint-* keys.
tags: [architecture, okf, living-spec, knowledge-base]
status: stable
generated: { by: "antigravity/gemini-4", at: "2026-12-11T17:20:00Z" }
verified:
  - { by: "process:verify-ci", at: "2026-12-11T17:20:00Z" }
sources:
  - id: okf-v03
    resource: https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md
    title: Open Knowledge Format (OKF) v0.3 Specification
x-blueprint-config:
  - .agents/skills/wiki-author/scripts/wiki-lint.ts
x-blueprint-gates:
  - .agents/skills/wiki-author/scripts/wiki-lint.test.ts
---

# 002: OKF v0.3 Living Spec and Layer Separation

## Context

Previously, `wiki/` documents linked directly out of `wiki/` into repository source files — including private files inside `internal/`. That created two architectural failures:

1. **Broken portability:** Under Open Knowledge Format (OKF) v0.3 §6, links escaping the bundle root (`wiki/`) are external and MUST NOT be read from disk by OKF consumers.[^okf-v03]
2. **Spec-to-implementation coupling:** Linking module docs to private `internal/` files caused internal refactors to break documentation checks, defeating deep-module encapsulation and blocking future blind regeneration of disposable `internal/` implementations.

## Decision

1. **Conformant OKF v0.3 Knowledge Bundle (`wiki/`):**
   - `wiki/index.md` is the bundle root with YAML 1.2 Core Schema frontmatter (`okf_version: "0.3"`, `title`, `description`, `license: MIT`, and no `type`).
   - Subdirectory `index.md` files (`adr/`, `modules/`, `journeys/`, `designs/`) and any `log.md` files MUST have no frontmatter (§8, §9).
   - Every non-reserved `.md` file under `wiki/` is a concept with YAML 1.2 frontmatter (`type`, `title`, `description`, `status`, optional `superseded_by`, `generated`, `verified`, `stale_after`, `sources`) parsed with the dev-only `yaml` package (enforcing unique keys and rejecting custom YAML tags).
2. **Bundle Self-Containment + `x-blueprint-*` Bindings (§4.1, §6):**
   - Markdown body links use **file-relative** paths (`./`, `../`) within `wiki/` for native GitHub/IDE clickability; OKF frontmatter path fields (`superseded_by`, in-bundle `sources[].resource`) use **bundle-root-relative** (`/`) paths. Both forms resolve cleanly inside `wiki/` per §6; links escaping `wiki/` are forbidden.
   - Deterministic bindings to Layer 2 **Contracts**, Layer 3 **Deterministic Gates**, and architectural config live in OKF §4.1 extension keys (`x-blueprint-contracts`, `x-blueprint-gates`, `x-blueprint-config`, aligned in [ADR 003](./003-deterministic-gates-and-durable-contracts.md)) validated against the repository root by `wiki-lint.ts` and ignored safely by generic OKF consumers.
3. **Strict `internal/` Ban in Layer 1:**
   - No link, frontmatter binding, or concrete file path inside `wiki/` may reference files under `internal/`.
   - `wiki/modules/*.md` and `wiki/journeys/*.md` MUST NOT reference `internal/` at all; they describe pure public contract behavior, invariants, failure modes, edge cases, and target SLOs.
4. **End-to-End User Journeys (`wiki/journeys/`):**
   - Capture cross-layer actor goals, Web → API → Domain flows, observable outcomes, and target SLOs in `type: User Journey` concepts bound to `x-blueprint-gates` and ready for future OKF `Attested Computation` (§10) linkage.
5. **OKF Core Conformance vs. Blueprint Profile:**
   - `wiki-lint.ts` upholds OKF §11.2 non-rejecting semantics for advisory signals: `now >= stale_after` (staleness), `unverified` trust tiers (`verified[].at < generated.at` or absent `verified`), and unknown `type` values in custom directories emit non-blocking `WARN` diagnostics (exit `0`).
   - Stricter Blueprint profile rules in `pnpm wiki:lint:strict` require `title`/`description`, canonical `type` values inside managed sections (`glossary.md`, `adr/`, `modules/`, `journeys/`, `designs/`), section `index.md` coverage, and spec-first module coverage (`status: draft` and `status: deprecated` module specs allowed without code; `status: stable` modules require matching code + `x-blueprint-contracts` + `x-blueprint-gates`).

## Considered Options

- **Keep direct `../../...` Markdown links from `wiki/` to source files:** Convenient in GitHub's web UI, but violates OKF v0.3 §6 bundle self-containment and encourages linking directly into disposable `internal/` files.
- **Hand-roll a zero-dependency YAML regex parser:** Avoids adding `yaml` to root `devDependencies`, but cannot reliably enforce YAML 1.2 Core Schema, nested flow syntax, duplicate-key detection, or custom-tag rejection (`yaml` is already in `pnpm-lock.yaml` with zero runtime impact).

## Consequences

- `wiki/` can be consumed by any standard OKF v0.3 reader without broken external filesystem links, while `pnpm verify:ci` still mechanically validates Layer 1 → Layer 2/3 alignment.
- Refactoring private files inside `internal/` never breaks `wiki-lint`, preparing the repository for blind regeneration of disposable internals.

[^okf-v03]: Open Knowledge Format (OKF) v0.3 Specification
