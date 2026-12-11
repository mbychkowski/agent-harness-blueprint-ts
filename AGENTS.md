# Workspace Agent Contract

This repository uses a structured `wiki/` knowledge base, repo-owned skills in `.agents/skills/`, and mechanical guardrails enforced by `pnpm verify:ci`.

## 1. Architecture & Testing Invariants

- **Deep Module Seams:** Expose a narrow public entrypoint in `index.ts` and hide private implementation files inside `internal/`.
- **Pure Domain Package:** Keep `packages/domain` pure TypeScript with zero `node:`, `apps/`, or arbitrary runtime npm imports (only `zod` is allowlisted for shared runtime schemas per ADR 002).
- **Strict Web-to-API Decoupling:** Never import `apps/api` from `apps/web` (not even `import type`). Share transport contracts via `@blueprint/domain`.
- **Seam-Level Testing:** Test only public `index.ts` seams using explicit adapter fakes (e.g. `createFakeClock`, fake API clients). Never import non-`index.ts` slice files or `/internal/` from tests.
- **Mechanical Enforcement:** Boundary rules are enforced by `.dependency-cruiser.cjs` and `pnpm verify:ci`.

## 2. Knowledge Base (`wiki/`) & Single-Writer Rule

- **Reading:** Start at `wiki/index.md` -> directory `index.md` -> specific concept file (progressive disclosure). No skill is required just to read `wiki/`.
- **Writing:** Use the `wiki-author` skill. Never create competing doc trees (`GLOSSARY.md`, `GLOSSARY-MAP.md`, `CONTEXT.md`, `CONTEXT-MAP.md`, `docs/adr/`, `docs/designs/`).
- **Taxonomy & Lifecycle:** Every concept file under `wiki/` declares `type:` (`glossary`, `domain-concept`, `adr`, `module`, `design-spec`) and `status:` (`draft`, `stable`, `deprecated`). Retire ADRs or specs by setting `status: deprecated` and `superseded_by: /path/to/replacement.md` — never delete them.
- **Trust & Reserved Files:** Agents may record `generated: { by, at }` (RFC 3339 UTC) but **never self-attest `verified:`**. Root `wiki/index.md` carries frontmatter; subdirectory `index.md` files and newest-first `wiki/log.md` stay strictly **frontmatter-free**.
- **Single-Writer Rule:** Parallel workers must **never** edit `wiki/index.md`, `wiki/log.md`, or `wiki/glossary.md` concurrently. Report proposed glossary, module, or ADR updates to the coordinator for one pre-merge `wiki-author` pass.

## 3. Execution Tiers & Skills

- **Tier 1 (Small fix or local refactor, no contract/domain change):** Edit directly and run `pnpm verify`.
- **Tier 2 (Feature, refactor, or contract change):**
  1. Read relevant `wiki/` docs starting at `wiki/index.md`.
  2. Design and implement in vertical slices using the `deep-tdd` skill against `index.ts` seams.
  3. Update `wiki/` (`modules/`, `glossary.md`, `adr/`, `index.md`, `log.md`) in a single pass via the `wiki-author` skill, then run `pnpm verify:ci`.
- **Tier 3 (Large or ambiguous architectural change):**
  1. Draft an ephemeral spec in gitignored `.egm/` (plain Markdown by default, or optional EGM plugin `/egm:egm-brainstorm` -> `/egm:egm-draft` -> `/egm:egm-review` -> `/egm:egm-resolve`; **never run `/egm:egm-bootstrap`**).
  2. Run a pre-code Cold Goldfish spec audit via manual `/spec-audit` (or human-invoked `/egm-review` when EGM is installed), then promote the approved spec to `wiki/designs/<slug>.md` (`type: design-spec`, `status: stable`) via `wiki-author`.
  3. Implement via Tier 2 (`deep-tdd`), then close out with a post-code Cold Goldfish diff audit via `/spec-audit`, single-writer `wiki-author` sync, and a clean `pnpm verify:ci`.

## 4. Verification Gates

- Auto-fix formatting and Biome import/package.json ordering: `pnpm lint:fix` (`biome check --write .`).
- Fast local loop: `pnpm verify` (Biome, `tsc -b --emitDeclarationOnly` + `tsconfig.tools.json`, `dependency-cruiser`, `fallow`, Vitest, `wiki:lint`).
- Full pre-merge / CI gate: `pnpm verify:ci` (adds strict module-to-wiki coverage and full production build).
