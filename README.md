# Agent Harness Blueprint (TypeScript)

A TypeScript starter blueprint preconfigured for agentic software engineering, combining:

- **pnpm Monorepo (`packages/domain`, `apps/api`, `apps/web`)**: React 19 + Vite + Hono + strictly decoupled domain package with `zod/mini` runtime boundaries, shared endpoint constants, and in-process API↔Web contract tests (`contracts/`).
- **Committed Repo-Owned Skills (`.agents/skills/`)**: Zero global writes and zero external skill-sync drift. Two small agent-invocable skills (`deep-tdd` and `wiki-author`), plus manual `/spec-audit` (fresh-context spec & diff review) and deletable Day-0 `/bootstrap-agent-blueprint` slash skills, anchored by a single cross-agent [AGENTS.md](./AGENTS.md).
- **OKF v0.3 `wiki/` Living Spec**: Self-contained Open Knowledge Format v0.3 knowledge bundle (`glossary.md`, `adr/`, `modules/`, `journeys/`, `designs/`) decoupled from `internal/` implementation files and bound to public seams and deterministic oracles via `x-blueprint-*` keys validated by [.agents/skills/wiki-author/scripts/wiki-lint.ts](./.agents/skills/wiki-author/scripts/wiki-lint.ts).
- **Mechanical Guardrails**: Biome v2 strict rules (including `useImportExtensions` for production Node ESM safety), read-only TypeScript checking + clean `tsconfig.build.json` production builds + `@total-typescript/ts-reset`, unified `fallow` (`fallow architecture` boundaries/cycles + `fallow dead-code --production`), Vitest with console hygiene enforcement, Lefthook (`pre-commit` + fast parallel `pre-push`), and GitHub Actions CI.

---

## Quickstart

### 1. Clone and Set Up

Clone this repo into your new project directory, start fresh Git history, and install dependencies:

```bash
git clone git@github.com:mbychkowski/agent-harness-blueprint-ts.git my-project
cd my-project
rm -rf .git && git init
pnpm install
```

*(If you're contributing to this blueprint itself rather than starting a new project, skip `rm -rf .git && git init`.)*

`pnpm install` installs workspace dependencies and wires Lefthook Git hooks automatically.

### 2. Verify & Run Locally

```bash
# Fast local verification loop (works on a fresh clone with zero dist/)
pnpm verify

# Full pre-merge / CI gate (adds strict wiki coverage + clean production build)
pnpm verify:ci

# Run Hono API (http://localhost:3001, native Node --watch) + Vite web app (http://localhost:5173 with /api proxy)
pnpm dev
```

---

## Day-0 Setup

Once `pnpm install` finishes, open the repo in your coding agent and run `/bootstrap-agent-blueprint` (a manual-only skill in [.agents/skills/bootstrap-agent-blueprint/SKILL.md](./.agents/skills/bootstrap-agent-blueprint/SKILL.md)). It walks through renaming the `@blueprint/*` workspace scope, initializing `wiki/index.md` and `wiki/glossary.md`, replacing or removing the reference `health` slice, and starting your first feature.

---

## License

[MIT](./LICENSE)
