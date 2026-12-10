# Workspace Agent Contract

This repository uses an **OKF v0.3 LLM Wiki (`wiki/`)**, the **Elephant–Goldfish Model (EGM)** for planning, repo-local skills in `.agents/skills/`, and mechanical guardrails enforced by `pnpm verify:ci`.

## 1. Memory & Knowledge (`wiki/` — OKF v0.3)

- **Reading:** Use the `okf-consume` skill starting at `wiki/index.md`. Follow progressive disclosure (`index.md` -> directory `index.md` -> concept files).
- **Writing:** Use the `okf-generate` skill during **pre-merge single-writer sync**. Never create competing doc trees (`GLOSSARY.md`, `GLOSSARY-MAP.md`, `CONTEXT.md`, `CONTEXT-MAP.md`, `docs/adr/`, `docs/designs/`).
- **Taxonomy (`type:`):** Every concept file under `wiki/` must declare one of: `glossary`, `domain-concept`, `adr`, `module`, `design-spec`.
- **Lifecycle:** Use only `status: draft | stable | deprecated`. When retiring a concept or ADR, set `status: deprecated` and `superseded_by: /path/to/replacement.md`.
- **Trust Tiers:** Agents may record `generated: { by, at }` (RFC 3339 date-time) but **never self-attest `verified:`** — only humans or external verification pipelines add `verified:` entries.
- **Reserved Files:** Root `wiki/index.md` carries `okf_version: "0.3"` frontmatter; subdirectory `index.md` files and `wiki/log.md` must stay strictly **frontmatter-free**.

## 2. Skill Path Overrides

- **`domain-modeling`:** Store the ubiquitous glossary in `wiki/glossary.md` (`type: glossary`) and architectural decisions in `wiki/adr/` (`type: adr`, numbered `NNN-slug.md`).
- **EGM (`google/elephant-goldfish-model`):**
  - Keep ephemeral brainstorms, drafts, and review threads inside gitignored `.egm/`.
  - **Never run `/egm:egm-bootstrap`** — `wiki/` is already our OKF v0.3 memory layer.
  - Promote approved specs from `.egm/` into `wiki/designs/<slug>.md` (`type: design-spec`, `status: stable`) via `okf-generate`.
  - Check implementation drift against promoted specs with `/egm:egm-drift-report wiki/designs/`.
- **`codebase-design`:** Build deep modules with narrow public seams exported from `index.ts`. Hide implementation details inside `internal/`. Keep `packages/domain` pure TypeScript with zero `node:`, `apps/`, or runtime npm imports. Never import `apps/api` from `apps/web` (not even `import type`).
- **`tdd`:** Implement in vertical slices, testing only public module seams (`index.ts`) using explicit adapter fakes (e.g., `createFakeClock`, fake API clients). Never import `internal/` from tests.

## 3. Execution Tiers & `/swarm` Concurrency

- **Tier 1 (Trivial fix, single file, no contract/domain change):** Edit directly, run `pnpm verify`, and update `wiki/log.md` only if behavior or contracts changed.
- **Tier 2 (Feature, refactor, or contract change):**
  1. Read relevant `wiki/` concepts (`okf-consume`).
  2. Plan in `.egm/` (`/egm:egm-brainstorm` -> `/egm:egm-draft` -> `/egm:egm-review` + `/egm:egm-resolve`).
  3. Promote the approved spec to `wiki/designs/<slug>.md` (`okf-generate`).
  4. Implement via `/swarm` or `/goal` using `tdd` against `index.ts` seams.
  5. Close out with a **Cold Goldfish diff audit** (see `BOOTSTRAP.md`), a **pre-merge single-writer `okf-generate` sync** (`wiki/modules/`, `wiki/glossary.md`, `wiki/adr/`, `wiki/index.md`, `wiki/log.md`), and a clean `pnpm verify:ci`.
- **`/swarm` Single-Writer Rule:** Parallel workers must **never** edit `wiki/index.md`, `wiki/log.md`, or `wiki/glossary.md` concurrently. Report proposed glossary, module, or ADR updates to the coordinator for the pre-merge single-writer pass.

## 4. Verification Gates

- Fast local loop: `pnpm verify` (Biome, `tsc -b --emitDeclarationOnly`, `dependency-cruiser`, Vitest, OKF `validate.py` + `wiki-lint`).
- Full pre-merge / CI gate: `pnpm verify:ci` (adds strict module-to-wiki coverage and full production build).
