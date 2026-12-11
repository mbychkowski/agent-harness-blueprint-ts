---
name: bootstrap-agent-blueprint
disable-model-invocation: true
description: ONLY run when explicitly invoked via /bootstrap-agent-blueprint. Do not auto-activate during normal development. Guides Day-0 project setup from this template — running pnpm install, renaming @blueprint/* scopes, initializing wiki/index.md and wiki/glossary.md, replacing or cloning the health vertical slice, and starting your first feature.
---

# Bootstrap Agent Blueprint

## Day-0 Checklist

1. **Initialize harness:**
   ```bash
   # If this directory is not already a git repo, run `git init` first so Lefthook hooks install.
   pnpm install
   pnpm verify:ci
   ```
   Installs workspace dependencies, wires Lefthook Git hooks, and confirms all mechanical guardrails pass cleanly.

2. **Rename `@blueprint/*` scope:**
   - Run `git grep -l "@blueprint"` to discover every code, config (including `apps/web/vite.config.ts`), and `wiki/` reference.
   - Replace `@blueprint` with `@<your-org>` across those files, then run `pnpm install` to refresh `pnpm-lock.yaml`.
   - Verify zero remaining matches with `git grep "@blueprint" -- ':!.agents/skills/bootstrap-agent-blueprint/'` before running `pnpm verify:ci`.

3. **Initialize `wiki/` via `wiki-author`:**
   - Update `wiki/index.md` with your real `title`, `description`, and `license`.
   - Use `wiki-author` to populate `wiki/glossary.md` with your ubiquitous domain terms (and draft an ADR in `wiki/adr/` if any foundational boundary decisions differ from defaults).
   - Update `wiki/log.md` (frontmatter-free, newest-first). Never self-attest `verified:` frontmatter.

4. **Replace or clone the `health` slice via `deep-tdd`:**
   Use `packages/domain/src/health`, `apps/api/src/modules/health`, `apps/web/src/features/health`, and `wiki/modules/health.md` as the template for your first real vertical slice, then verify with `pnpm verify:ci`.

5. **Optional Tier-3 planning (`.egm/`):**
   For large or ambiguous architectural changes, draft an ephemeral spec in gitignored `.egm/` (plain Markdown, or install the optional `google/elephant-goldfish-model` plugin—never run `/egm:egm-bootstrap`), run `/spec-audit` (or `/egm-review` pre-code) for a Cold Goldfish audit, and promote the approved spec to `wiki/designs/<slug>.md` via `wiki-author`.

6. **Optional Day-0 cleanup:**
   Once your downstream repository is bootstrapped, delete `.agents/skills/bootstrap-agent-blueprint/` so this one-shot onboarding skill no longer occupies any skill-list budget.
