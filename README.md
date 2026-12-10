# Agent Harness Blueprint (TypeScript)

A TypeScript starter blueprint preconfigured for agentic software engineering, combining:

- **pnpm Monorepo (`packages/domain`, `apps/api`, `apps/web`)**: React 19 + Vite + Hono + strictly decoupled pure-TypeScript domain package.
- **Committed Repo-Owned Skills (`.agents/skills/`)**: Zero global writes and zero external skill-sync drift. Two small, conflict-free skills (`deep-tdd` and `wiki-author`) distilled for this workspace, plus a manual Day-0 `/bootstrap-agent-blueprint` checklist.
- **Structured `wiki/` Knowledge Base (OKF v0.3-compatible)**: Validated deterministically in pure TypeScript by `scripts/wiki-lint.ts` (zero Python or external network dependencies).
- **Pragmatic 3-Tier Execution + Optional `.egm/` Planning**: Lightweight Tier 1/2 loops for everyday work, plus ephemeral `.egm/` specs, optional [Elephant–Goldfish Model (EGM)](https://github.com/google/elephant-goldfish-model) planning, and Cold Goldfish audit prompts in [BOOTSTRAP.md](./BOOTSTRAP.md) for Tier-3 architectural changes.
- **Mechanical Guardrails**: Biome v2, TypeScript Project References (`tsc -b --emitDeclarationOnly`), `dependency-cruiser`, Vitest, Lefthook (`pre-commit` + parallel `pre-push`), and GitHub Actions CI.

---

## Quickstart

### 1. Clone and Set Up

Clone this repo into your new project directory, start fresh Git history, and run setup:

```bash
git clone git@github.com:mbychkowski/agent-harness-blueprint-ts.git my-project
cd my-project
rm -rf .git && git init
pnpm setup
```

*(If you're contributing to this blueprint itself rather than starting a new project, skip `rm -rf .git && git init`.)*

`pnpm setup` runs `pnpm install`, installing workspace dependencies and wiring Lefthook Git hooks automatically.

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

Tier-3 specs default to plain Markdown in gitignored `.egm/` plus the Cold Goldfish audit prompts in [BOOTSTRAP.md](./BOOTSTRAP.md). If you also want structured multi-persona spec review via [google/elephant-goldfish-model](https://github.com/google/elephant-goldfish-model), install it once in your coding agent:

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

Once `pnpm setup` finishes, open the repo in your coding agent and run `/bootstrap-agent-blueprint` (a manual-only skill in [.agents/skills/bootstrap-agent-blueprint/SKILL.md](./.agents/skills/bootstrap-agent-blueprint/SKILL.md)). It walks through renaming the `@blueprint/*` workspace scope, initializing `wiki/index.md` and `wiki/glossary.md`, replacing or removing the reference `health` slice, and starting your first feature.

## Using This Harness on Other Stacks

Not using TypeScript? Copy or feed [BOOTSTRAP.md](./BOOTSTRAP.md) directly into any coding agent to apply the same 5-layer harness (`AGENTS.md`, structured `wiki/`, distilled repo-owned skills, Cold Goldfish audits, and seam guardrails) to Python, Go, Rust, or JVM projects.

---

## License

[MIT](./LICENSE)
