# Agent Harness Blueprint (TypeScript)

A TypeScript starter blueprint preconfigured for agentic software engineering, combining:

- **pnpm Monorepo (`packages/domain`, `apps/api`, `apps/web`)**: React 19 + Vite + Hono + strictly decoupled domain package with `zod`-validated runtime boundaries.
- **Committed Repo-Owned Skills (`.agents/skills/`)**: Zero global writes and zero external skill-sync drift. Two small, conflict-free agent-invocable skills (`deep-tdd` and `wiki-author`) distilled for this workspace, plus manual `/spec-audit` and Day-0 `/bootstrap-agent-blueprint` slash skills.
- **Structured `wiki/` Knowledge Base**: Plain Markdown progressive-disclosure docs validated deterministically by the zero-dependency script bundled in [.agents/skills/wiki-author/scripts/wiki-lint.ts](./.agents/skills/wiki-author/scripts/wiki-lint.ts).
- **Pragmatic 3-Tier Execution + Optional `.egm/` Planning**: Lightweight Tier 1/2 loops for everyday work, plus ephemeral `.egm/` specs, optional [Elephant–Goldfish Model (EGM)](https://github.com/google/elephant-goldfish-model) planning, and Cold Goldfish audits in [spec-audit](./.agents/skills/spec-audit/SKILL.md) for Tier-3 architectural changes.
- **Mechanical Guardrails**: Biome v2 strict rules (including `useImportExtensions` for production Node ESM safety), read-only TypeScript checking + separate `tsconfig.build.json` production builds + `@total-typescript/ts-reset`, `dependency-cruiser`, `fallow dead-code --production`, Vitest with console hygiene enforcement, Lefthook (`pre-commit` + parallel `pre-push`), and GitHub Actions CI.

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

# Full pre-merge / CI gate (adds strict module-to-wiki coverage + production build)
pnpm verify:ci

# Run Hono API (http://localhost:3001) + Vite web app (http://localhost:5173 with /api proxy)
pnpm dev
```

---

## Optional Tier-3 Planning Plugin (EGM)

Tier-3 specs default to plain Markdown in gitignored `.egm/` plus the manual `/spec-audit` Cold Goldfish workflow in [.agents/skills/spec-audit/SKILL.md](./.agents/skills/spec-audit/SKILL.md). If you also want structured multi-persona spec review via [google/elephant-goldfish-model](https://github.com/google/elephant-goldfish-model), install it once in your coding agent:

- **Antigravity CLI:**
  ```bash
  agy plugin install https://github.com/google/elephant-goldfish-model
  ```
- **Antigravity Interactive Chat:** Run `/plugin` and install `https://github.com/google/elephant-goldfish-model`.
- **Claude Code:**
  ```bash
  claude plugin marketplace add google/elephant-goldfish-model
  claude plugin install egm@elephant-goldfish-model
  ```
- **Codex:** Follow the EGM plugin setup instructions in `https://github.com/google/elephant-goldfish-model`.

> **Important:** Never run `/egm:egm-bootstrap` in this repo — `wiki/` is already our persistent knowledge base. Keep drafts in `.egm/` and promote approved specs to `wiki/designs/<slug>.md` via `wiki-author`.

---

## Day-0 Setup

Once `pnpm install` finishes, open the repo in your coding agent and run `/bootstrap-agent-blueprint` (a manual-only skill in [.agents/skills/bootstrap-agent-blueprint/SKILL.md](./.agents/skills/bootstrap-agent-blueprint/SKILL.md)). It walks through renaming the `@blueprint/*` workspace scope, initializing `wiki/index.md` and `wiki/glossary.md`, replacing or removing the reference `health` slice, and starting your first feature.

---

## License

[MIT](./LICENSE)
