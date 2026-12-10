# Reusable Agent Harness Blueprint — Implementation Plan

## Goal Description

Create a persistent, reusable **"landing zone" blueprint** that captures all architectural and harness decisions from this session so you can bootstrap any future project cleanly:

1. **Runnable GitHub Template Repo** at `/Users/mbychkowski/Code/agent-harness-blueprint-ts` (**pnpm workspaces**: React + Vite + Hono + strictly decoupled `packages/domain`), wired end-to-end with:
   - **Always-Fresh Repo-Local Skills (`.agents/skills/` — zero global writes):**
     - `scripts/sync-skills.sh` (`pnpm skills:sync`, run automatically by `pnpm setup`) pulls the latest upstream versions directly into `.agents/skills/` so the template never goes stale:
       - Matt Pocock's 3 Reference Skills (`codebase-design`, `domain-modeling`, `tdd` — MIT, from `mattpocock/skills/skills/engineering/*`).
       - Official OKF v0.3 Agent Skills (`okf-consume`, `okf-generate` — Apache-2.0, from `open-knowledge-format/open-knowledge-format/skills/*`).
     - Repo-owned `.agents/skills/bootstrap-agent-blueprint/SKILL.md` is committed alongside `.agents/skills/README.md`; the 5 upstream skill directories are gitignored in the template repo so every new project gets fresh upstream pulls on `pnpm setup` (downstream repos may optionally commit or `--pin <sha>` them).
   - **All-In OKF v0.3 LLM Wiki (`wiki/`):** Strictly conforms to [OKF v0.3](https://github.com/open-knowledge-format/open-knowledge-format) — self-describing root `wiki/index.md` (`okf_version: "0.3"`), frontmatter-free `wiki/log.md` and subdirectory `index.md` files, canonical `status: draft | stable | deprecated` + `superseded_by:` lifecycle, file-relative & `/`-root links, and trust-tier integrity (agents never self-attest `verified:`).
   - **Upstream OKF Validation + Thin Repo Linter:** Delegates all OKF v0.3 spec conformance to upstream `.agents/skills/okf-generate/scripts/validate.py --strict`, wrapped by a tiny zero-dep `scripts/wiki-lint.ts` enforcing repo-specific bans (`**/GLOSSARY.md`, `**/GLOSSARY-MAP.md`, `**/docs/adr/`, `docs/designs/`) and module-to-wiki coverage.
   - **Elephant–Goldfish Model (EGM) Plugin Integration:** Documents plugin installation for `google/elephant-goldfish-model` (Antigravity `agy` + interactive `/plugin`, Claude Code, Codex), routes transient EGM drafts to gitignored `.egm/`, forbids `/egm:egm-bootstrap`, promotes approved specs into `wiki/designs/` via `okf-generate`, and includes **Day-0 OKF + EGM Kickoff Prompts** plus Cold Goldfish diff-audit bundles.
   - **Native Harness Execution & Guardrails:** Tailored for `/swarm` parallelism and `/goal` exit criteria, backed by `pnpm verify` (Biome v2 + TS project references `typecheck` + `dependency-cruiser` + Vitest + OKF `validate.py` / `wiki-lint`), **Lefthook** (`pre-commit` fast `{staged_files}` Biome; `pre-push` parallel checks), and GitHub Actions CI.
   - **Minimal Reference Vertical Slice (`health`):** Proves every guardrail works on real code (including local `pnpm dev` with Hono + Vite `/api` proxy) and serves as a copyable/deletable deep-module template.
2. **Standalone Stack-Agnostic `BOOTSTRAP.md`** (in the repo and ready to publish as a GitHub Gist) so you can apply the exact same harness + Day-0 OKF/EGM kickoff prompts to *any* language or framework.

---

## Architecture & Workflow Overview

```mermaid
flowchart LR
    subgraph Bootstrap["1. Bootstrap & Persistence (Zero Global Skills)"]
        direction LR
        TPL["GitHub Template Repo<br/>or Gist BOOTSTRAP.md"] --> INIT["git init + pnpm setup<br/>(installs deps, Lefthook, .venv)"]
        INIT --> SYNC["pnpm skills:sync<br/>(Fresh .agents/skills/:<br/>Matt 3 + OKF 2)"]
        EGM_INST["EGM Plugin<br/>(User-installed once:<br/>google/elephant-goldfish-model)"] -.-> INIT
    end

    subgraph Loop["2. Core Development Loop (Left -> Right)"]
        direction LR
        AGENTS["AGENTS.md<br/>(Thin Router + CLAUDE.md)"] --> READ["OKF v0.3 wiki/<br/>(okf-consume)"]
        READ --> PLAN["EGM Planning (.egm/)<br/>(/egm:egm-brainstorm -><br/>draft -> review -> resolve)"]
        PLAN --> PROMOTE["Promote Approved Spec<br/>to OKF wiki/designs/<br/>(okf-generate)"]
        PROMOTE --> IMPL["Implement<br/>(/swarm & /goal + /tdd<br/>against index.ts seams)"]
        IMPL --> CLOSE["Pre-Merge Close-Out<br/>(Cold Goldfish diff audit +<br/>Single-Writer okf-generate sync)"]
        CLOSE --> GATE["pnpm verify:ci<br/>(Biome, tsc, depcruise,<br/>Vitest, validate.py, build)"]
    end

    Bootstrap --> Loop
    GATE -->|"Merged & Verified"| READ
```

---

## User Review Required

> [!IMPORTANT]
> **`pnpm` Installation on Local Machine:**
> `pnpm` is not currently installed on your `PATH` (Node `v26.14.0` + `npm 11.21.3` are installed). During execution, I will install `pnpm` (`npm install -g pnpm`) so the workspace and lockfile are generated and verified cleanly with `pnpm`.

> [!IMPORTANT]
> **Upstream OKF Validator (`validate.py` + `PyYAML`):**
> `okf-generate` bundles Google's official `validate.py` (confirmed compatible with your local Python 3.9 AST). Because `PyYAML` is not installed in your system Python, `pnpm setup` will create a tiny gitignored `.venv` with `pyyaml` (and GitHub Actions CI installs `pyyaml` cleanly). `scripts/wiki-lint.ts` auto-detects `.venv/bin/python3`, `uv run --with pyyaml`, or `python3`.

> [!NOTE]
> **Upstream Skill Freshness Strategy:**
> The 5 upstream skills (`codebase-design`, `domain-modeling`, `tdd`, `okf-consume`, `okf-generate`) are fetched fresh into `.agents/skills/` via `scripts/sync-skills.sh` (`pnpm skills:sync`) and gitignored in the template repo so clicking **"Use this template"** never starts with stale skill copies. `scripts/sync-skills.sh` also supports `--pin <sha>` if a downstream repo wants to freeze versions later.

> [!NOTE]
> **GitHub Publishing:**
> Execution initializes and verifies the local Git repository in `/Users/mbychkowski/Code/agent-harness-blueprint-ts` (`git init` runs *before* `pnpm install`). Nothing will be pushed to GitHub or created as a Gist automatically; exact `gh repo create` and `gh gist create` commands are included in `README.md`.

---

## Proposed Changes

### Component 1: Root Harness, Guardrails, Scripts & CI

Root directory: `/Users/mbychkowski/Code/agent-harness-blueprint-ts/`

#### [NEW] `AGENTS.md` & `CLAUDE.md`
- `AGENTS.md`: Thin (~70 line) workspace router wiring:
  - OKF v0.3 `wiki/` navigation (`okf-consume` for reading; `okf-generate` for pre-merge single-writer updates), repo `type:` taxonomy (`glossary`, `domain-concept`, `adr`, `module`, `design-spec`), `status: draft | stable | deprecated` lifecycle, and trust-tier rule (agents never self-attest `verified:`).
  - Path overrides for `domain-modeling` (`wiki/glossary.md`, `wiki/adr/`) and EGM (ephemeral drafts in gitignored `.egm/`, forbid `/egm:egm-bootstrap`, promote approved specs to `wiki/designs/<slug>.md`, run `/egm:egm-drift-report wiki/designs/`).
  - `codebase-design` (deep modules behind `index.ts`, private code in `internal/`) and `tdd` (vertical slices testing public seams using adapter fakes, never importing `internal/`).
  - Tier 1 (trivial fix) vs. Tier 2 (full EGM → OKF spec → `/swarm` or `/goal` → Cold Goldfish diff audit → **Pre-Merge** single-writer `okf-generate` sync → `pnpm verify:ci`).
  - `/swarm` concurrency rule: parallel workers never edit `wiki/index.md`, `wiki/log.md`, or `wiki/glossary.md` directly — they report proposed glossary/ADR updates for the pre-merge single-writer pass.
- `CLAUDE.md`: 1-line cross-harness bridge (`@AGENTS.md`) so Claude Code reads the exact same contract.

#### [NEW] `BOOTSTRAP.md`
Standalone, stack-agnostic prompt blueprint ready to paste into a **GitHub Gist** or feed to any coding agent on *any* stack (TS, Python, Go, Rust):
- The 5-layer harness specification (Principles, OKF v0.3 Memory, EGM Planning, Native Execution, Mechanical Guardrails).
- OKF v0.3 bundle rules + upstream `validate.py` offloading.
- Repo-local `.agents/skills/` fresh-sync pattern + **EGM plugin install commands** (Antigravity `agy plugin install https://github.com/google/elephant-goldfish-model` and interactive `/plugin`, Claude Code, Codex).
- **Day-0 Kickoff Prompts (Greenfield & Brownfield):** Copy-pasteable prompts to initialize `wiki/index.md` metadata, seed `wiki/glossary.md` via `domain-modeling` + `okf-generate`, and launch `/egm:egm-brainstorm` → `/egm:egm-draft` → `/egm:egm-review` + `/egm:egm-resolve`.
- **Pre-Code & Post-Code Goldfish Cold Context Bundle** templates.
- Language-specific seam-linter equivalents (`dependency-cruiser` for TS, `import-linter` for Python, `internal/` for Go).

#### [NEW] `README.md`, `LICENSE`, `.nvmrc`, `.gitignore`
- `README.md`: One-click GitHub Template usage, `git init && pnpm setup` quickstart, EGM plugin install (Antigravity `agy` / `/plugin`, Claude Code, Codex), `@blueprint/*` rename checklist, removing/cloning the `health` slice, and `gh repo create` / `gh gist create` publishing commands.
- `.nvmrc`: `22.18.0` (minimum Node version for unflagged TS type-stripping; matches `package.json` `engines` and CI).
- `.gitignore`: ignores `node_modules/`, `dist/`, `.venv/`, `.egm/`, `.agents/skills/{codebase-design,domain-modeling,tdd,okf-consume,okf-generate}/`, and build artifacts.

#### [NEW] `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `tsconfig.json`, `vitest.config.ts`, `biome.json`
- **`pnpm-workspace.yaml`:** `packages/*`, `apps/*`.
- **Root `package.json` scripts:**
  - `setup`: `pnpm skills:sync && pnpm wiki:venv && pnpm install` (one command to pull fresh upstream skills, prepare `.venv` with `pyyaml` if needed, install deps, and wire Lefthook).
  - `skills:sync`: `bash scripts/sync-skills.sh`
  - `dev`, `dev:api`, `dev:web`: runs Hono (`tsx watch`) and Vite (with `/api` proxy) together.
  - `verify`: `pnpm lint && pnpm typecheck && pnpm deps:check && pnpm test && pnpm wiki:lint`
  - `verify:ci`: `pnpm verify && pnpm wiki:lint:strict && pnpm build`
  - `lint`: `biome check .`
  - `typecheck`: `tsc -b --noEmit` (works on a fresh clone with zero prebuilt `dist/`!)
  - `build`: `tsc -b && pnpm --filter @blueprint/web build`
  - `deps:check`: `depcruise --config .dependency-cruiser.cjs packages apps`
  - `test`: `vitest run` (root `vitest.config.ts` using `test.projects` across `domain`, `api`, `web`)
  - `wiki:lint`: `node scripts/wiki-lint.ts`
  - `wiki:lint:strict`: `node scripts/wiki-lint.ts --strict`
  - `prepare`: guarded so Lefthook installs only outside CI when `.git` exists.
- **`tsconfig.base.json` & root `tsconfig.json`:** Strict TS with Project References (`composite: true`, `customConditions: ["@blueprint/source"]`, `noUncheckedIndexedAccess: true`; `exactOptionalPropertyTypes: true` enabled in `packages/domain` and `apps/api`, omitted in `apps/web` for React 19 JSX ergonomics).
- **`biome.json` (v2):** `"vcs": { "enabled": true, "clientKind": "git", "useIgnoreFile": true }`, excludes `.agents/skills`, `dist`, `.venv`, `.egm`.

#### [NEW] `.dependency-cruiser.cjs`
Mechanically enforces all module seams (with `combinedDependencies: true` and root `tsConfig`):
- `no-external-internal-imports`: Non-module files cannot import `apps/*/src/(modules|features)/*/internal/*`.
- `no-cross-module-internal-imports`: A module/feature cannot import another module/feature's `internal/*` (using `$1` backreference).
- `no-test-internal-imports`: `*.test.ts(x)` files cannot import `/internal/` (enforces interface-only `/tdd`).
- `domain-stays-pure`: Allowlist-based purity on `packages/domain/src/**` (exempting `*.test.ts`) — forbids `^apps/`, `^node:`, and external `npm` runtime imports.
- `no-web-to-api-imports`: **Strict decoupling** — forbids *all* imports (runtime and `import type`) from `apps/web` to `apps/api`. Shared types live strictly in `packages/domain`.
- `no-circular-dependencies`: Zero circular dependency graphs.

#### [NEW] `lefthook.yml`
- `pre-commit`: Official Biome `{staged_files}` recipe (`npx --no-install biome check --no-errors-on-unmatched --files-ignore-unknown=true {staged_files}`).
- `pre-push`: `parallel: true` running `lint`, `typecheck`, `deps:check`, `test`, and `wiki:lint`.

#### [NEW] `scripts/wiki-lint.ts`
Thin zero-npm-dep Node TypeScript wrapper (~60 lines) combining upstream OKF v0.3 validation with repo harness rules:
1. **Upstream OKF v0.3 conformance:** Invokes `.agents/skills/okf-generate/scripts/validate.py wiki --strict` (auto-detecting `.venv/bin/python3`, `uv run --with pyyaml`, or `python3`). Fails with actionable remediation if `okf-generate` hasn't been synced yet or `pyyaml` is missing.
2. **Repo-specific non-OKF bans:** Fails if any competing doc paths exist (`**/GLOSSARY.md`, `**/GLOSSARY-MAP.md`, `**/CONTEXT.md`, `**/CONTEXT-MAP.md`, `**/docs/adr`, `docs/designs`).
3. **Repo `type:` taxonomy check:** Verifies concept files use the repo's allowed `type:` set (`glossary`, `domain-concept`, `adr`, `module`, `design-spec`).
4. **Module-to-wiki coverage (`--strict` mode for PR CI / pre-merge):** Verifies every directory under `packages/domain/src/*`, `apps/api/src/modules/*`, and `apps/web/src/features/*` has a matching `wiki/modules/<name>.md`.

#### [NEW] `.github/workflows/verify.yml`
GitHub Actions workflow pinned to Node `22.18` (matching `.nvmrc`) + `pnpm` + Python `pyyaml` + `pnpm skills:sync` + `pnpm verify:ci` on pushes to `main` and all PRs.

---

### Component 2: All-In OKF v0.3 Wiki Seed (`wiki/`)

#### [NEW] `wiki/index.md`
Self-describing OKF v0.3 root index with YAML frontmatter (`okf_version: "0.3"`, `title`, `description`, `license: "MIT"`), documenting the repo's `type:` taxonomy and progressive-disclosure links to `./glossary.md`, `./adr/index.md`, `./modules/index.md`, `./designs/index.md`, and `./log.md`.

#### [NEW] `wiki/log.md`
Strictly frontmatter-free chronological newest-first change log (`## YYYY-MM-DD`).

#### [NEW] `wiki/glossary.md`
Seed concept (`type: glossary`, `status: stable`) defining `HealthStatus`, `Module Seam`, and `Adapter Fake`.

#### [NEW] `wiki/adr/index.md` & `wiki/adr/001-deep-module-boundaries.md`
- `wiki/adr/index.md`: Strictly frontmatter-free directory listing (OKF v0.3 §8).
- `001-deep-module-boundaries.md`: `type: adr`, `status: stable` documenting deep-module encapsulation behind `index.ts`, strict `packages/domain` decoupling, and retiring ADRs via `status: deprecated` + `superseded_by:`.

#### [NEW] `wiki/modules/index.md` & `wiki/modules/health.md`
- `wiki/modules/index.md`: Strictly frontmatter-free directory listing.
- `wiki/modules/health.md`: `type: module`, `status: stable` documenting the `health` reference slice across `packages/domain`, `apps/api`, and `apps/web`.

#### [NEW] `wiki/designs/index.md`
Lean, frontmatter-free catalog of EGM design specs linking out to `BOOTSTRAP.md` for the Day-0 kickoff and Cold Goldfish prompt templates (zero duplication, keeps progressive disclosure fast).

---

### Component 3: Minimal Runnable Vertical Slice (`packages/domain`, `apps/api`, `apps/web`)

Tiny, clean `health` vertical slice demonstrating every architectural rule and proving local dev + build + verify:

#### [NEW] `packages/domain/` (`@blueprint/domain`)
- `package.json` (`exports` with `"@blueprint/source": "./src/index.ts"` + `"default": "./dist/index.js"`), `tsconfig.json` (`composite: true`)
- `src/index.ts` — public domain exports
- `src/health/health-status.ts` — pure `HealthStatus` & `ServiceCheck` types + pure aggregation helper
- `src/health/health-status.test.ts` — pure unit tests

#### [NEW] `apps/api/` (`@blueprint/api` — Hono)
- `package.json` (`hono`, `@hono/node-server`, `tsx`), `tsconfig.json` (references `../../packages/domain`)
- `src/adapters/clock.ts` — real `systemClock` + `createFakeClock()` seam adapter
- `src/modules/health/index.ts` — public deep-module seam (`createHealthModule`)
- `src/modules/health/internal/evaluate-health.ts` — private implementation hidden behind `index.ts`
- `src/modules/health/health.test.ts` — interface-level `/tdd` test using `createFakeClock()` (never importing `internal/`)
- `src/app.ts` & `src/server.ts` — thin Hono composition root serving `GET /api/health`

#### [NEW] `apps/web/` (`@blueprint/web` — React + Vite)
- `package.json` (`react`, `react-dom`, `vite`, `@vitejs/plugin-react`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`), `tsconfig.json` (references `../../packages/domain`), `vite.config.ts` (with `/api` proxy to local Hono API), `index.html`
- `src/api/client.ts` — single typed transport seam (`HealthApiClient` returning `@blueprint/domain` types; zero imports from `apps/api`)
- `src/features/health/index.ts` — public feature export (`HealthPanel`)
- `src/features/health/internal/StatusBadge.tsx` — feature-private UI subcomponent
- `src/features/health/health.test.tsx` — React Testing Library test against a fake `HealthApiClient`
- `src/App.tsx` & `src/main.tsx` — minimal React root

---

### Component 4: Repo-Local Skills Bundle (`.agents/skills/`) & Fresh Upstream Sync

#### [NEW] `.agents/skills/bootstrap-agent-blueprint/SKILL.md`
Concise repo-local skill (`name: bootstrap-agent-blueprint`) pointing to root `BOOTSTRAP.md`, guiding Day-0 setup (running `pnpm setup`, renaming `@blueprint/*`, updating `wiki/index.md`, seeding `wiki/glossary.md`, replacing `health`, and launching the first EGM spec).

#### [NEW] `.agents/skills/README.md`
Documents the 5 upstream skills (`codebase-design`, `domain-modeling`, `tdd` — MIT from `mattpocock/skills`; `okf-consume`, `okf-generate` — Apache-2.0 from `open-knowledge-format/open-knowledge-format`), how `pnpm skills:sync` refreshes them, and how to optionally pin commit SHAs in downstream repos.

#### [NEW] `scripts/sync-skills.sh`
Clean helper script using `git clone --depth 1 --filter=blob:none --sparse` to pull full skill directories (including `references/`, `scripts/validate.py`, and upstream `LICENSE` files) straight into `.agents/skills/`, preserving `bootstrap-agent-blueprint/` and `README.md`, with optional `--pin` / `--latest` support.

---

## Verification Plan

### Automated Tests
Executed inside `/Users/mbychkowski/Code/agent-harness-blueprint-ts`:

1. **Prerequisite git init & one-command setup:**
   ```bash
   git init && pnpm setup
   ```
   Confirms `scripts/sync-skills.sh` populates all 5 fresh upstream skills under `.agents/skills/`, `.venv` installs `pyyaml`, `pnpm install` succeeds, and Lefthook installs cleanly.

2. **Fresh-clone `pnpm verify` (zero `dist/` present):**
   ```bash
   pnpm verify
   ```
   Confirms Biome v2 lint/format (ignoring `.agents/skills`), `tsc -b --noEmit` without any prior build, `dependency-cruiser`, Vitest across all 3 workspaces, and upstream OKF v0.3 `validate.py` + `wiki-lint.ts` all pass.

3. **Full CI gate (`pnpm verify:ci`):**
   ```bash
   pnpm verify:ci
   ```
   Confirms strict module-to-wiki coverage across `domain`, `api`, and `web`, plus `tsc -b` + `vite build`.

4. **Runtime smoke test:**
   Start `apps/api` briefly and confirm `GET /api/health` returns HTTP `200` with valid `@blueprint/domain` JSON payload, then stop the server cleanly.

5. **Negative guardrail proofs (verify traps fire, then revert):**
   - `no-external-internal-imports` & `no-test-internal-imports`: import `modules/health/internal/*` from `app.ts` and `health.test.ts` → confirm `pnpm deps:check` **fails** → revert.
   - `domain-stays-pure` & `no-web-to-api-imports`: import `node:fs` in `packages/domain` and `import type` from `apps/api` in `apps/web` → confirm `pnpm deps:check` **fails** → revert.
   - OKF v0.3 `validate.py` + `wiki-lint.ts`: test invalid `status: active`, frontmatter in a subdirectory `index.md`, broken `/`-root link, stray `docs/designs/` or `src/GLOSSARY.md`, and undocumented module under `--strict` → confirm **failure** → revert.
   - Lefthook `pre-commit` & `pre-push`: stage files (`git add .`), stage a deliberately unformatted `.ts` file → confirm `npx --no-install lefthook run pre-commit` **fails** → revert → confirm both `pre-commit` and `pre-push` pass cleanly.

6. **Idempotency check:**
   Re-run `pnpm skills:sync` and confirm `bootstrap-agent-blueprint/` and `README.md` remain untouched and `pnpm lint` still passes cleanly.

### Manual Verification
1. Inspect `BOOTSTRAP.md` to confirm it reads cleanly as a standalone GitHub Gist prompt (including Day-0 OKF + EGM kickoff prompts and Goldfish bundles).
2. Confirm zero files were written to global `~/.gemini/config/`.
3. Optional (when you’re ready to publish): install EGM via `agy plugin install https://github.com/google/elephant-goldfish-model` (or interactive `/plugin`), publish the repo with `gh repo create --template`, and publish `BOOTSTRAP.md` with `gh gist create`.
