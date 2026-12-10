# Agent Harness Blueprint (TypeScript)

A TypeScript starter template preconfigured for agentic software engineering, combining:

- **pnpm Monorepo (`packages/domain`, `apps/api`, `apps/web`)**: React 19 + Vite + Hono + strictly decoupled pure-TypeScript domain package.
- **Always-Fresh Repo-Local Skills (`.agents/skills/`)**: Zero global writes. `pnpm skills:sync` pulls the latest upstream versions of Matt Pocock's `codebase-design`, `domain-modeling`, `tdd` (MIT) and official OKF v0.3 `okf-consume`, `okf-generate` (Apache-2.0).
- **All-In OKF v0.3 LLM Wiki (`wiki/`)**: Validated by upstream `.agents/skills/okf-generate/scripts/validate.py --strict` wrapped by `scripts/wiki-lint.ts`.
- **Elephant–Goldfish Model (EGM) Planning**: Ephemeral drafts in gitignored `.egm/`, promoted specs in `wiki/designs/`, plus Cold Goldfish audit templates in [BOOTSTRAP.md](./BOOTSTRAP.md).
- **Mechanical Guardrails**: Biome v2, TypeScript Project References (`tsc -b --emitDeclarationOnly`), `dependency-cruiser`, Vitest, Lefthook (`pre-commit` + parallel `pre-push`), and GitHub Actions CI.

---

## Quickstart

### 1. Create and Clone a New Repo from This Template

Click **Use this template** on GitHub to create your repository, then clone it and run setup:

```bash
git clone git@github.com:<you>/<your-project>.git
cd <your-project>
pnpm setup
```

> **Copying locally instead of cloning?** Run `git init` before `pnpm setup` so Lefthook can install Git hooks.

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

## Customizing for a New Project

### `@blueprint/*` Rename Checklist

Replace `@blueprint` with your scope (e.g. `@acme`) across:
- `packages/domain/package.json`, `apps/api/package.json`, `apps/web/package.json`
- `package.json` (`build`, `dev:*` filters)
- `tsconfig.base.json` and `.dependency-cruiser.cjs` (`customConditions` / `conditionNames`: `@blueprint/source`)
- Source imports in `apps/api/src/**` and `apps/web/src/**`
- `wiki/index.md` (`title`, `description`, `license`)

### Cloning or Removing the Reference `health` Vertical Slice

The `health` slice demonstrates every architectural boundary:
- `packages/domain/src/health/` — pure domain types and logic
- `apps/api/src/modules/health/` — deep module seam (`index.ts`) hiding `internal/`
- `apps/web/src/features/health/` — feature seam (`index.ts`) hiding `internal/`
- `wiki/modules/health.md` — matching OKF v0.3 module concept

To **clone** it for a new feature `<name>`: copy those 3 directories + `wiki/modules/<name>.md`, register the module in `apps/api/src/app.ts` and `wiki/modules/index.md`, then run `pnpm verify:ci`.

To **remove** it once your own modules exist: delete those 3 directories, remove the route from `apps/api/src/app.ts` and component from `apps/web/src/App.tsx`, and mark `wiki/modules/health.md` deprecated (or remove it and its link in `wiki/modules/index.md`).

---

## Publishing as a GitHub Template & Gist

This repository is initialized locally and never pushed automatically. When you're ready to publish:

```bash
# Publish as a GitHub Template repository
gh repo create agent-harness-blueprint-ts --public --source=. --remote=origin --push
gh repo edit --enable-template

# Publish BOOTSTRAP.md as a standalone stack-agnostic GitHub Gist
gh gist create BOOTSTRAP.md --public --desc "Stack-agnostic Agent Harness Blueprint (OKF v0.3 + EGM + Guardrails)"
```

---

## License

[MIT](./LICENSE)
