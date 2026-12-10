# Agent Harness Blueprint (TypeScript)

A TypeScript starter blueprint preconfigured for agentic software engineering, combining:

- **pnpm Monorepo (`packages/domain`, `apps/api`, `apps/web`)**: React 19 + Vite + Hono + strictly decoupled pure-TypeScript domain package.
- **Always-Fresh Repo-Local Skills (`.agents/skills/`)**: Zero global writes. `pnpm skills:sync` pulls the latest upstream versions of Matt Pocock's `codebase-design`, `domain-modeling`, `tdd` (MIT) and official OKF v0.3 `okf-consume`, `okf-generate` (Apache-2.0).
- **All-In OKF v0.3 LLM Wiki (`wiki/`)**: Validated by upstream `.agents/skills/okf-generate/scripts/validate.py --strict` wrapped by `scripts/wiki-lint.ts`.
- **Elephant–Goldfish Model (EGM) Planning**: Ephemeral drafts in gitignored `.egm/`, promoted specs in `wiki/designs/`, plus Cold Goldfish audit templates in [BOOTSTRAP.md](./BOOTSTRAP.md).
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

`pnpm setup` performs three steps in order:
1. `pnpm skills:sync` — fetches fresh upstream skills into `.agents/skills/`.
2. `pnpm wiki:venv` — creates a tiny gitignored `.venv/` with `pyyaml` if your system Python doesn't have it (needed by OKF's `validate.py`).
3. `pnpm install` — installs workspace dependencies and wires Lefthook Git hooks automatically.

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

## Install the EGM Plugin (One-Time Setup)

Transient planning uses [google/elephant-goldfish-model](https://github.com/google/elephant-goldfish-model). Install it once in your coding agent:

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

> **Important:** Never run `/egm:egm-bootstrap` in this repo — `wiki/` is already our OKF v0.3 knowledge base. Keep drafts in `.egm/` and promote approved specs to `wiki/designs/<slug>.md`.

---

## Day-0 Setup

Once `pnpm setup` finishes, open the repo in your coding agent and run `/bootstrap-agent-blueprint` (a manual-only skill in [.agents/skills/bootstrap-agent-blueprint/SKILL.md](./.agents/skills/bootstrap-agent-blueprint/SKILL.md)). It walks through renaming the `@blueprint/*` workspace scope, initializing `wiki/index.md` and `wiki/glossary.md`, replacing or removing the reference `health` slice, and starting your first feature spec in `.egm/`.

## Using This Harness on Other Stacks

Not using TypeScript? Copy or feed [BOOTSTRAP.md](./BOOTSTRAP.md) directly into any coding agent to apply the same 5-layer harness (OKF v0.3 wiki, EGM planning, Cold Goldfish audits, and seam guardrails) to Python, Go, Rust, or JVM projects.

---

## License

[MIT](./LICENSE)
