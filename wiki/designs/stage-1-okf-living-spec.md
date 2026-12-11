---
type: Design Spec
title: "Stage 1: OKF v0.3 Living Spec & Layer 1/2/3 Separation"
description: Upgrade wiki/ to a conformant OKF v0.3 knowledge bundle decoupled from internal/ files, add wiki/journeys/, and enforce contract bindings via wiki-lint.ts.
tags: [design-spec, okf, living-spec, stage-1]
status: stable
generated: { by: "antigravity/gemini-4", at: "2026-12-11T15:45:00Z" }
verified:
  - { by: "process:verify-ci", at: "2026-12-11T15:45:00Z" }
sources:
  - id: okf-v03
    resource: https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md
    title: Open Knowledge Format (OKF) v0.3 Specification
  - id: adr-002
    resource: /adr/002-okf-v03-living-spec-and-layer-separation.md
    title: "ADR 002: OKF v0.3 Living Spec and Layer Separation"
x-blueprint-config:
  - .agents/skills/wiki-author/scripts/wiki-lint.ts
x-blueprint-oracles:
  - .agents/skills/wiki-author/scripts/wiki-lint.test.ts
---

# Stage 1: OKF v0.3 Living Spec & Layer 1/2/3 Separation

## 1. Goals & Non-Goals

### Architectural Target
- **Layer 1 (Living Spec):** `wiki/` as a conformant **OKF v0.3** knowledge bundle (intent, ubiquitous vocabulary, architectural decisions, public module contracts, user journeys, and target SLOs).[^okf-v03][^adr-002]
- **Layer 2 (Hard Contracts & State):** Durable public seams (`index.ts`), `@blueprint/domain` schemas and constants, public adapter/client interfaces, and `.fallowrc.json` boundaries.
- **Layer 3 (Deterministic Oracles):** `contracts/`, seam test suites, and mechanical verification (`pnpm verify:ci`).
- **Disposable Implementation:** Private files under `internal/` (committed in Stage 1, but completely invisible to Layer 1).

### Goals
1. Make `wiki/` a strictly conformant OKF v0.3 knowledge bundle (`okf_version: "0.3"` on `wiki/index.md`, zero frontmatter on subdirectory `index.md` or `log.md`, YAML 1.2 Core Schema frontmatter on concepts, standard lifecycle/provenance/trust metadata).
2. Consolidate pre-1.0 ADRs into two orthogonal Day-0 ADRs: [ADR 001](../adr/001-fallow-boundaries-zod-mini-and-contract-tests.md) (Layers 2 & 3) and [ADR 002](../adr/002-okf-v03-living-spec-and-layer-separation.md) (Layer 1).
3. Ban all links, frontmatter bindings, and concrete file references into `internal/` from `wiki/`, and rewrite [Health Module](../modules/health.md) purely around public seam contracts, invariants, failure modes, edge cases, and SLOs.
4. Resolve OKF v0.3 §6 bundle self-containment by forbidding repo-escaping links in `wiki/` and binding Layer 2 seams, Layer 3 oracles, and config files through `x-blueprint-*` extension keys verified by `wiki-lint.ts`.
5. Introduce `wiki/journeys/` with [Service Health Check](../journeys/health-check.md) capturing actor goals, Web → API → Domain flows, observable outcomes, and target SLOs.
6. Upgrade `wiki-lint.ts` (using dev-only `yaml` for strict YAML 1.2 Core Schema, unique-key enforcement, and custom-tag rejection) and sync agent docs and skills.

### Non-Goals (Deferred to Stages 2–4)
- Deleting or `.gitignore`-ing `internal/` implementations (Stage 2).
- Relocating co-located `*.test.ts(x)` files or changing `.fallowrc.json` test overrides (Stage 2).
- Refactoring `apps/api/src/` into a `kernel/` or adding OpenTelemetry, replay harnesses, or `Attested Computation` runtimes (Stages 3–4).
- Adding any runtime dependency to `packages/domain`, `apps/api`, or `apps/web`.

## 2. Bundle-Boundary & Contract-Binding Contract

1. **In-Bundle Links & OKF Path Fields (§6):**
   - Markdown body links use **file-relative** paths (`./`, `../`, or bare relative) inside `wiki/` for GitHub/IDE clickability; leading-`/` body links resolve per OKF §6 and emit a non-blocking style warning.
   - OKF frontmatter path fields (`superseded_by`, in-bundle `sources[].resource`, `resource`, `computation`, `executor.resource`, `attester.resource`) use **bundle-root-relative** (`/`) paths by convention; the validator resolves both forms against `wiki/` with percent-decoding, segment-level case sensitivity, symlink containment (`realpathSync`), and `file:` URI rejection.
   - Any link or OKF path field escaping `wiki/` is a hard error.
   - Dot-files and dot-directories under `wiki/` are ignored (§3.2).
2. **`x-blueprint-*` Extension Keys (§4.1):**
   - `x-blueprint-seams` (Layer 2 public seams; rejects `internal/`, `*.test.*`, `*.fake.*`), `x-blueprint-oracles` (Layer 3 test/contract oracles; rejects `internal/`), and `x-blueprint-config` (guardrail config files; rejects `internal/`).
   - Paths must be repo-root-relative without leading `/`, `\`, or `..` path segments.
   - For non-deprecated concepts, every target must exist case-sensitively within the repository root; for `status: deprecated`, shape and syntax are still validated while on-disk existence is skipped.
3. **Surgical `internal/` Isolation:**
   - Any non-external-URL link target or frontmatter path/binding containing an `internal` path segment is an error.
   - Any concrete path into `internal/` (outside fenced code blocks) in non-deprecated concepts is an error.
   - Any mention of `internal/` anywhere in `wiki/modules/*.md` or `wiki/journeys/*.md` (including fenced code blocks) is an error.

## 3. Validator Contract (`wiki-lint.ts`)

- **YAML Parsing:** Uses root `devDependency` `yaml` (`^2.9.1`) with `{ schema: "core", version: "1.2", uniqueKeys: true }`, rejecting syntax errors, duplicate keys, non-mapping roots, and custom `!tags`, and distinguishing quoted `"0.3"` (`string`) from unquoted `0.3` (`number`).
- **Return Seam:** `lintWiki(rootDir, { strict?, now? })` returns `{ errors, warnings }`. CLI prints warnings to `stderr` (`WARN:`), errors to `stderr` (`ERROR:`), and exits `1` iff `errors.length > 0`.
- **OKF §11.2 Non-Rejecting Advisory Rules:** `null`, `""`, and `[]` on optional OKF keys are treated as absent; `now >= stale_after`, `unverified` trust tiers (`verified[].at < generated.at` or absent `verified`), and unknown `type` values in custom directories emit `WARN` rather than `ERROR`.
- **Managed Blueprint Sections (`--strict`):**
  - `wiki/glossary.md` → `Glossary`; `wiki/adr/` → `ADR`; `wiki/modules/` → `Module Spec`; `wiki/journeys/` → `User Journey`; `wiki/designs/` → `Design Spec`.
  - Spec-first module coverage: `status: draft` and `status: deprecated` module specs are permitted without matching code directories; `status: stable` module specs require matching code + `x-blueprint-seams` + `x-blueprint-oracles`.
  - Stable `User Journey` concepts require `x-blueprint-oracles`.
  - Section `index.md` files (`modules/`, `adr/`, `designs/`, `journeys/`) must have no frontmatter and link every sibling non-reserved concept (`index.md` and `log.md` excluded).

## 4. Seam-Level Acceptance Criteria

1. `wiki/index.md` carries valid OKF v0.3 bundle frontmatter (`okf_version: "0.3"`, `title`, `description`, `license: MIT`, no `type`); all subdirectory `index.md` files carry zero frontmatter and link every sibling concept.
2. Zero Markdown links or OKF path fields escape `wiki/`; zero `internal/` references or implementation leaks exist in [Health Module](../modules/health.md) or [Service Health Check](../journeys/health-check.md).
3. All `x-blueprint-*` bindings resolve to existing repository files; `wiki-lint.test.ts` covers YAML 1.2, duplicate keys, custom tags, reserved files, RFC 3339 calendar validation, actor syntax, footnotes, case-sensitive paths, symlink escapes, dot-file skipping, freshness/trust warnings, `internal/` isolation, and `draft`/`stable`/`deprecated` coverage.
4. Zero changes to `packages/*/src/**`, `apps/*/src/**`, `contracts/**`, or `.fallowrc.json`; zero runtime dependencies added; `pnpm verify:ci` exits `0` with zero `wiki-lint` errors and zero `wiki-lint` warnings.

[^okf-v03]: Open Knowledge Format (OKF) v0.3 Specification
[^adr-002]: ADR 002: OKF v0.3 Living Spec and Layer Separation
