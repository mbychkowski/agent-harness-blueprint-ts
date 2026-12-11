# Workspace Agent Contract

This repository uses a collision-free 3-layer agentic architecture:
- **Layer 1 — Living Spec (`wiki/`):** Conformant **OKF v0.3** knowledge bundle split into **Current-State Specs** (`wiki/modules/`, `wiki/journeys/`, `wiki/glossary.md`, `wiki/adr/` — live behavioral truth read during synthesis and audits) and point-in-time **Change Specs / RFCs** (`wiki/designs/` — excluded from blind synthesis inputs).
- **Layer 2 — Contracts:** Strictly the public surface — durable **Module Seams** (`contract.ts` + `index.ts`), `@blueprint/domain` types/constants/schemas, adapter interfaces (`clock.ts`, `client.ts`), shell wiring (`app.ts`), and `.fallowrc.json` boundaries — bound via `x-blueprint-contracts`. Never includes `*/internal/*` or `*.fake.ts`.
- **Layer 3 — Deterministic Gates (`gates/` + `pnpm verify:ci`):** Zero-LLM static checks (Biome, `tsc`, `fallow`, `wiki-lint`), **Adapter Fakes** (`*.fake.ts`), and isolated, seam-only behavioral test suites under `gates/` (mechanically blocked from importing `internal/`) — bound via `x-blueprint-gates`. Contrasts cleanly with probabilistic LLM review (`/spec-audit`).
- **Disposable Implementation:** Private files inside `internal/` across domain, API, and web (Layer 1 MUST NOT link to or depend on `internal/` layout).

## 1. Architecture & Testing Invariants

- **Deep Module Seams:** Expose a narrow public entrypoint in `index.ts` backed by a pure-types/constants sibling `contract.ts`, and hide private implementation files inside `internal/`. `index.ts` imports only the single opaque default entrypoint `./internal/index.ts` typed against `./contract.ts` — never hardcoded private filenames or helper signatures. Production imports across slices or from outside a slice must go through `index.ts` only, and `internal/` files MUST NOT import back from `../index.ts` (import shared Layer 2 types from `../contract.ts` instead to stay acyclic).
- **Pure Domain Package:** Keep `packages/domain` pure TypeScript with zero `node:`, `apps/`, or arbitrary runtime npm imports (only `zod` / `zod/mini` is allowlisted for shared runtime schemas per ADR 001).
- **Strict Web-to-API Decoupling:** Never import `apps/api` from `apps/web` or vice versa in production code. Share transport schemas and endpoint constants via `@blueprint/domain`, and verify HTTP alignment in `gates/`.
- **Seam-Only Behavioral Gates (ADR 003):** Place vertical-slice behavioral test suites under `gates/` (`gates/<slice>.{domain,api,http,web,journey}.test.{ts,tsx}`) exercising public `index.ts` seams using explicit **Adapter Fakes** (`*.fake.ts`, excluded from production builds). `.fallowrc.json` mechanically blocks `gates/**` from importing `internal/`. Reserve co-located workspace tests (`{packages,apps}/**/*.test.{ts,tsx}`) for durable shell/platform units or rare targeted pure internal helper tests when testing through `index.ts` would obscure edge cases. Production code may never import tests or fakes.
- **Mechanical Enforcement:** Boundary, cycle, ESM extension, dead-code, purity, OKF bundle conformance, and clean-build rules are enforced by Biome, `.fallowrc.json` (`fallow architecture` + `fallow dead-code --production`), `gates/`, `wiki-lint.ts`, and `pnpm verify:ci`.

## 2. Knowledge Base (`wiki/` — OKF v0.3 Living Spec)

- **Reading:** Start at `wiki/index.md` -> directory `index.md` -> specific concept (progressive disclosure). Treat `wiki/modules/`, `wiki/journeys/`, `wiki/glossary.md`, and `wiki/adr/` as **Current-State Specs**; treat `wiki/designs/` as point-in-time **Change Specs / RFCs** (never as live synthesis requirements). No skill is required just to read `wiki/`.
- **Writing:** Use the `wiki-author` skill (bundled with `.agents/skills/wiki-author/scripts/wiki-lint.ts` for OKF v0.3 frontmatter, link/anchor, `internal/`-isolation, binding, and strict coverage checks). Never create competing doc trees (`GLOSSARY.md`, `CONTEXT.md`, `docs/adr/`, `docs/designs/`).
- **Bundle Conformance & Layer Separation (ADR 002 & ADR 003):**
  - `wiki/index.md` carries OKF v0.3 bundle frontmatter (`okf_version: "0.3"`, `title`, `description`, `license`, no `type`); subdirectory `index.md` files (`adr/`, `modules/`, `journeys/`, `designs/`) and `log.md` MUST have **no frontmatter**.
  - Keep all Markdown links and OKF path fields inside `wiki/` (file-relative in Markdown bodies, bundle-root `/` in frontmatter path fields). Bind Layer 2 **Contracts**, Layer 3 **Deterministic Gates**, and config files via `x-blueprint-contracts`, `x-blueprint-gates`, and `x-blueprint-config`.
  - Never link to or reference concrete `internal/` files from `wiki/`, and never mention `internal/` in `wiki/modules/` or `wiki/journeys/`.
- **Lifecycle:** Track concept lifecycle in frontmatter (`status: draft | stable | deprecated` and `superseded_by` when replacing). Retire ADRs or promoted specs by setting `status: deprecated` with `superseded_by` — never delete them in an active project.
- **Trust Integrity (OKF §7):** Agents write `generated: { by: "<producer>/<version>", at: "<RFC3339>" }` and may record automated `process:*` verifications, but MUST NEVER fabricate `human:<id>` entries in `verified` without actual human review.
- **Parallel agents:** Avoid concurrent edits to shared `wiki/` files (`wiki/index.md`, `wiki/glossary.md`); collect doc updates into one pre-merge `wiki-author` pass.

## 3. Working Loop & Skills

- **Small fix or local refactor (no contract/domain change):** Edit directly and run `pnpm verify`.
- **Feature, refactor, or contract change:**
  1. Read relevant current-state `wiki/` docs starting at `wiki/index.md` (optionally author `status: draft` module/journey specs first).
  2. Design and implement in vertical slices using `deep-tdd` against public `index.ts` seams and `gates/`.
  3. Update `wiki/` (`modules/`, `journeys/`, `glossary.md`, `adr/`, `index.md`) via `wiki-author`, then run `pnpm verify:ci`.
- **Large or ambiguous architectural change:**
  1. Draft a change spec first, optionally run `/spec-audit` for a fresh-context pre-code review, and promote the approved spec to `wiki/designs/<slug>.md` via `wiki-author`.
  2. Implement in vertical slices with `deep-tdd`, then optionally run `/spec-audit` against the branch diff, sync `wiki/`, and finish with a clean `pnpm verify:ci`.

## 4. Deterministic Gates

- Auto-fix formatting and Biome import/package.json ordering: `pnpm lint:fix` (`biome check --write .`).
- Holdout behavioral gates only: `pnpm test:gates` (`vitest run --project gates --project gates-web`).
- Fast local loop: `pnpm verify` (Biome, read-only `typecheck`, `fallow architecture`, `fallow dead-code --production`, Vitest, `wiki:lint`).
- Full pre-merge / CI gate: `pnpm verify:ci` (adds strict OKF/module/journey/index wiki coverage and clean production build).
