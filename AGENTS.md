# Workspace Agent Contract

This repository uses a structured `wiki/` knowledge base, repo-owned skills in `.agents/skills/`, and mechanical guardrails enforced by `pnpm verify:ci`.

## 1. Architecture & Testing Invariants

- **Deep Module Seams:** Expose a narrow public entrypoint in `index.ts` and hide private implementation files inside `internal/`. Production imports across slices or from outside a slice must go through `index.ts` only.
- **Pure Domain Package:** Keep `packages/domain` pure TypeScript with zero `node:`, `apps/`, or arbitrary runtime npm imports (only `zod` / `zod/mini` is allowlisted for shared runtime schemas per ADR 002).
- **Strict Web-to-API Decoupling:** Never import `apps/api` from `apps/web` or vice versa in production code. Share transport schemas and endpoint constants via `@blueprint/domain`, and verify HTTP alignment in `contracts/`.
- **Seam-Level Testing:** Prefer testing public `index.ts` seams using explicit adapter fakes (`*.fake.ts`, excluded from production builds). Production code may never import tests or fakes; targeted unit tests on complex pure internal helpers are permitted when testing through `index.ts` would obscure edge cases.
- **Mechanical Enforcement:** Boundary, cycle, ESM extension, dead-code, purity, and clean-build rules are enforced by Biome, `.fallowrc.json` (`fallow architecture` + `fallow dead-code --production`), `contracts/`, and `pnpm verify:ci`.

## 2. Knowledge Base (`wiki/`)

- **Reading:** Start at `wiki/index.md` -> directory `index.md` -> specific doc (progressive disclosure). No skill is required just to read `wiki/`.
- **Writing:** Use the `wiki-author` skill (which bundles `.agents/skills/wiki-author/scripts/wiki-lint.ts` for link, anchor, index, and module-doc checks). Never create competing doc trees (`GLOSSARY.md`, `CONTEXT.md`, `docs/adr/`, `docs/designs/`).
- **Lifecycle:** Retire ADRs or promoted specs by marking them deprecated with a link to the replacement — never delete them.
- **Parallel agents:** Avoid concurrent edits to shared `wiki/` files (`wiki/index.md`, `wiki/glossary.md`); collect doc updates into one pre-merge `wiki-author` pass.

## 3. Working Loop & Skills

- **Small fix or local refactor (no contract/domain change):** Edit directly and run `pnpm verify`.
- **Feature, refactor, or contract change:**
  1. Read relevant `wiki/` docs starting at `wiki/index.md`.
  2. Design and implement in vertical slices using `deep-tdd` against public `index.ts` seams.
  3. Update `wiki/` (`modules/`, `glossary.md`, `adr/`, `index.md`) via `wiki-author`, then run `pnpm verify:ci`.
- **Large or ambiguous architectural change:**
  1. Draft a design spec first, optionally run `/spec-audit` for a fresh-context pre-code review, and promote the approved spec to `wiki/designs/<slug>.md` via `wiki-author`.
  2. Implement in vertical slices with `deep-tdd`, then optionally run `/spec-audit` against the branch diff, sync `wiki/`, and finish with a clean `pnpm verify:ci`.

## 4. Verification Gates

- Auto-fix formatting and Biome import/package.json ordering: `pnpm lint:fix` (`biome check --write .`).
- Fast local loop: `pnpm verify` (Biome, read-only `typecheck`, `fallow architecture`, `fallow dead-code --production`, Vitest, `wiki:lint`).
- Full pre-merge / CI gate: `pnpm verify:ci` (adds strict module/index wiki coverage and clean production build).
