# Workspace Agent Contract

This repository uses a 3-layer agentic architecture:
- **Layer 1 (Living Spec):** `wiki/` as a conformant **OKF v0.3** knowledge bundle (intent, ubiquitous vocabulary, ADRs, public module contracts, user journeys, and SLOs).
- **Layer 2 (Hard Contracts & State):** Durable public seams (`index.ts`), `@blueprint/domain` schemas/constants, public adapter interfaces, and `.fallowrc.json` boundaries.
- **Layer 3 (Deterministic Oracles):** Isolated, seam-only holdout behavioral suites under `contracts/` (mechanically blocked from importing `internal/`) plus `pnpm verify:ci`.
- **Disposable Implementation:** Private files inside `internal/` (Layer 1 MUST NOT link to or depend on `internal/` layout).

## 1. Architecture & Testing Invariants

- **Deep Module Seams:** Expose a narrow public entrypoint in `index.ts` and hide private implementation files inside `internal/`. Production imports across slices or from outside a slice must go through `index.ts` only, and `internal/` files MUST NOT import back from `../index.ts` (avoid circular dependencies; use structural typing or a non-`internal` sibling `contract.ts` if shared types are needed).
- **Pure Domain Package:** Keep `packages/domain` pure TypeScript with zero `node:`, `apps/`, or arbitrary runtime npm imports (only `zod` / `zod/mini` is allowlisted for shared runtime schemas per ADR 001).
- **Strict Web-to-API Decoupling:** Never import `apps/api` from `apps/web` or vice versa in production code. Share transport schemas and endpoint constants via `@blueprint/domain`, and verify HTTP alignment in `contracts/`.
- **Seam-Level Testing & Holdout Oracles (ADR 003):** Place vertical-slice behavioral tests under `contracts/<slice>/` exercising public `index.ts` seams using explicit adapter fakes (`*.fake.ts`, excluded from production builds). `.fallowrc.json` mechanically blocks `contracts/**` from importing `internal/`. Reserve co-located workspace tests (`packages/**/*.test.ts`, `apps/**/*.test.{ts,tsx}`) for durable shell/platform units or rare targeted pure internal helper tests when testing through `index.ts` would obscure edge cases. Production code may never import tests or fakes.
- **Mechanical Enforcement:** Boundary, cycle, ESM extension, dead-code, purity, OKF bundle conformance, and clean-build rules are enforced by Biome, `.fallowrc.json` (`fallow architecture` + `fallow dead-code --production`), `contracts/`, `wiki-lint.ts`, and `pnpm verify:ci`.

## 2. Knowledge Base (`wiki/` — OKF v0.3 Living Spec)

- **Reading:** Start at `wiki/index.md` -> directory `index.md` -> specific concept (progressive disclosure). No skill is required just to read `wiki/`.
- **Writing:** Use the `wiki-author` skill (bundled with `.agents/skills/wiki-author/scripts/wiki-lint.ts` for OKF v0.3 frontmatter, link/anchor, `internal/`-isolation, binding, and strict coverage checks). Never create competing doc trees (`GLOSSARY.md`, `CONTEXT.md`, `docs/adr/`, `docs/designs/`).
- **Bundle Conformance & Layer Separation (ADR 002):**
  - `wiki/index.md` carries OKF v0.3 bundle frontmatter (`okf_version: "0.3"`, `title`, `description`, `license`, no `type`); subdirectory `index.md` files (`adr/`, `modules/`, `journeys/`, `designs/`) and `log.md` MUST have **no frontmatter**.
  - Keep all Markdown links and OKF path fields inside `wiki/` (file-relative in Markdown bodies, bundle-root `/` in frontmatter path fields). Bind Layer 2 seams, Layer 3 oracles, and config files via `x-blueprint-seams`, `x-blueprint-oracles`, and `x-blueprint-config`.
  - Never link to or reference concrete `internal/` files from `wiki/`, and never mention `internal/` in `wiki/modules/` or `wiki/journeys/`.
- **Lifecycle:** Track concept lifecycle in frontmatter (`status: draft | stable | deprecated` and `superseded_by` when replacing). Retire ADRs or promoted specs by setting `status: deprecated` with `superseded_by` — never delete them in an active project.
- **Trust Integrity (OKF §7):** Agents write `generated: { by: "<producer>/<version>", at: "<RFC3339>" }` and may record automated `process:*` verifications, but MUST NEVER fabricate `human:<id>` entries in `verified` without actual human review.
- **Parallel agents:** Avoid concurrent edits to shared `wiki/` files (`wiki/index.md`, `wiki/glossary.md`); collect doc updates into one pre-merge `wiki-author` pass.

## 3. Working Loop & Skills

- **Small fix or local refactor (no contract/domain change):** Edit directly and run `pnpm verify`.
- **Feature, refactor, or contract change:**
  1. Read relevant `wiki/` docs starting at `wiki/index.md` (optionally author `status: draft` module/journey specs first).
  2. Design and implement in vertical slices using `deep-tdd` against public `index.ts` seams.
  3. Update `wiki/` (`modules/`, `journeys/`, `glossary.md`, `adr/`, `index.md`) via `wiki-author`, then run `pnpm verify:ci`.
- **Large or ambiguous architectural change:**
  1. Draft a design spec first, optionally run `/spec-audit` for a fresh-context pre-code review, and promote the approved spec to `wiki/designs/<slug>.md` via `wiki-author`.
  2. Implement in vertical slices with `deep-tdd`, then optionally run `/spec-audit` against the branch diff, sync `wiki/`, and finish with a clean `pnpm verify:ci`.

## 4. Verification Gates

- Auto-fix formatting and Biome import/package.json ordering: `pnpm lint:fix` (`biome check --write .`).
- Holdout contract oracles only: `pnpm test:contracts` (`vitest run --project contracts --project contracts-web`).
- Fast local loop: `pnpm verify` (Biome, read-only `typecheck`, `fallow architecture`, `fallow dead-code --production`, Vitest, `wiki:lint`).
- Full pre-merge / CI gate: `pnpm verify:ci` (adds strict OKF/module/journey/index wiki coverage and clean production build).
