# Agent Harness Blueprint (TypeScript)

A fast, minimal TypeScript monorepo harness designed for **spec-first agentic engineering**: durable intent, hard public contracts, and deterministic gates — with private module implementations (`internal/`) treated as disposable.

## The 3-Layer Architecture

Coding agents generate code quickly, but silently drift away from architectural intent when rules live only in prompts. This blueprint separates durable system knowledge from replaceable code with a collision-free vocabulary:

| Layer | Location | What Lives Here | Mechanically Enforced By |
|---|---|---|---|
| **Layer 1: Living Spec** | `wiki/` | Self-contained **OKF v0.3** knowledge bundle split into **Current-State Specs** (`glossary.md`, `adr/`, `modules/`, `journeys/`) and point-in-time **Change Specs / RFCs** (`designs/`). Never references `internal/`. | `wiki-lint.ts` (`pnpm wiki:lint:strict`), `x-blueprint-contracts`, `x-blueprint-gates` |
| **Layer 2: Contracts** | `packages/domain`, `**/index.ts`, adapters, `.fallowrc.json` | Strictly public surfaces: narrow **Module Seams** (`index.ts`), shared `zod/mini` wire schemas & endpoint constants, adapter interfaces (`clock.ts`, `client.ts`), and strict Web ↔ API decoupling. Never includes `internal/` or `*.fake.ts`. | `fallow architecture`, `tsc`, `tsconfig.build.json` |
| **Layer 3: Deterministic Gates** | `gates/`, `*.fake.ts`, `pnpm verify:ci` | Zero-LLM static gates (Biome, `tsc`, `fallow`, `wiki-lint`), **Adapter Fakes**, and isolated seam-only behavioral test suites under `gates/` (mechanically blocked from importing `internal/`). | Vitest (`pnpm test:gates`), Biome v2, `fallow`, `pnpm verify:ci` |
| **Disposable Implementation** | `**/internal/**` | Private module logic hidden behind `index.ts`. Freely refactorable — and architected to be blindly regenerable from Layers 1–3. | Hidden from cross-slice production imports, `gates/`, & Layer 1 specs |

A runnable, copyable, and deletable **`health` vertical slice** (`wiki/modules/health.md` + `wiki/journeys/health-check.md` → `domain` / `api` / `web` seams → `gates/health.*.test.{ts,tsx}`) proves the full loop out of the box.

---

## Core Toolchain (Fast, Lean, Zero-`dist` Local Loop)

- **Workspace:** pnpm monorepo (`packages/domain`, `apps/api` on Hono + native Node `>=22.18` TypeScript `--watch`, `apps/web` on React 19 + Vite).
- **Sub-5s Verification:** `pnpm verify:ci` runs Biome v2 (including Rust-native type-aware `noFloatingPromises` / `noMisusedPromises` and `useImportExtensions`), read-only `tsc` (with explicit `"types"` isolation across all 5 tsconfigs), `fallow` (~20–30ms boundaries + production dead-code), Vitest (with strict console-warning failure), strict OKF v0.3 `wiki-lint`, and clean ESM production builds.
- **Repo-Owned Agent Skills (`.agents/skills/`):** Zero global installs and zero upstream skill-sync drift — anchored by [AGENTS.md](./AGENTS.md):
  - `wiki-author` — Author & validate the OKF v0.3 `wiki/` Living Spec bundle.
  - `deep-tdd` — Build deep modules behind narrow `index.ts` seams verified by `gates/` and explicit adapter fakes.
  - `/spec-audit` — Fresh-context, read-only pre-code spec and post-code diff audit (probabilistic LLM review complementing Layer 3 **Deterministic Gates**).
  - `/bootstrap-agent-blueprint` — One-shot Day-0 onboarding checklist (delete after setup).

---

## Quickstart

### 1. Clone and Initialize

```bash
git clone git@github.com:mbychkowski/agent-harness-blueprint-ts.git my-project
cd my-project
rm -rf .git && git init
pnpm install
```

*(Skip `rm -rf .git && git init` if contributing to this blueprint itself.)*

`pnpm install` installs workspace dependencies and wires Lefthook Git hooks (`pre-commit` formatting + parallel `pre-push` checks).

### 2. Verify & Run Locally

```bash
# Holdout behavioral gates only
pnpm test:gates

# Fast local verification loop (runs cleanly with zero dist/)
pnpm verify

# Full pre-merge / CI gate (adds strict OKF wiki coverage + clean production build)
pnpm verify:ci

# Run Hono API (http://localhost:3001) + Vite web app (http://localhost:5173 with /api proxy)
pnpm dev
```

### 3. Day-0 Setup

Open the repo in your coding agent and run `/bootstrap-agent-blueprint` ([SKILL.md](./.agents/skills/bootstrap-agent-blueprint/SKILL.md)). It guides renaming `@blueprint/*`, initializing `wiki/index.md`, `wiki/glossary.md`, and `wiki/journeys/`, and replacing or cloning the `health` slice.

---

## Evolution Roadmap

- **Stage 1 (Shipped):** 3-layer separation, conformant OKF v0.3 `wiki/` bundle with `wiki/journeys/`, `x-blueprint-*` bindings, and strict `internal/` isolation.
- **Stage 2 (Shipped):** Collision-free 3-layer terminology (`Living Spec` / `Contracts` / `Deterministic Gates`), seam-only behavioral suites under `gates/` (zero `internal/` imports enforced by `.fallowrc.json`), durable Layer 2 seams, isolated `@types`, and tamper-evident blind-regeneration harness (`scripts/blind-regen.ts`).
- **Stage 3 (Planned):** Fenced platform `kernel/` + Layer 2/3 telemetry contract verified with an in-memory `telemetry.fake.ts` adapter.
- **Stage 4 (Planned):** Closed outer loop — production trace harvester feeding deterministic `gates/` replay cases + OKF `Attested Computation` SLO observer opening spec-only PRs.

---

## License

[MIT](./LICENSE)
