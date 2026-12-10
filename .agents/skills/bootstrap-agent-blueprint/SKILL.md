---
name: bootstrap-agent-blueprint
disable-model-invocation: true
description: ONLY run when explicitly invoked via /bootstrap-agent-blueprint. Do not auto-activate during normal development. Guides Day-0 project setup from this template — running pnpm setup, renaming @blueprint/* scopes, initializing wiki/index.md and wiki/glossary.md, replacing or cloning the health vertical slice, and starting the first EGM spec.
---

# Bootstrap Agent Blueprint

Follow the full stack-agnostic contract and copy-pasteable prompts in [`BOOTSTRAP.md`](../../../BOOTSTRAP.md).

## Day-0 Checklist

1. **Initialize harness:**
   ```bash
   # If this directory is not already a git repo, run `git init` first so Lefthook hooks install.
   pnpm setup
   pnpm verify:ci
   ```
   Confirms all 5 upstream skills are synced into `.agents/skills/`, `.venv` has `pyyaml`, dependencies are installed, Lefthook hooks are active, and all guardrails pass.

2. **Rename `@blueprint/*` scope:**
   Replace `@blueprint` with your project scope across `package.json` files, `tsconfig.base.json`, `.dependency-cruiser.cjs`, `vitest.config.ts`, and workspace imports.

3. **Initialize OKF v0.3 `wiki/`:**
   - Update `wiki/index.md` with your real `title`, `description`, and `license`.
   - Use `domain-modeling` (with path overrides `wiki/glossary.md` and `wiki/adr/`) + `okf-generate` to populate `wiki/glossary.md` with your ubiquitous domain terms.
   - Update `wiki/log.md` (frontmatter-free, newest-first). Never add `verified:` frontmatter.

4. **Plan your first feature with EGM:**
   - Ensure `google/elephant-goldfish-model` is installed (`agy plugin install https://github.com/google/elephant-goldfish-model` or `/plugin`).
   - Do **not** run `/egm:egm-bootstrap`.
   - Draft in gitignored `.egm/` using `/egm:egm-brainstorm` -> `/egm:egm-draft` -> `/egm:egm-review` -> `/egm:egm-resolve`.
   - Promote the approved spec to `wiki/designs/<slug>.md` (`type: design-spec`, `status: stable`).

5. **Replace or clone the `health` slice:**
   Use `packages/domain/src/health`, `apps/api/src/modules/health`, `apps/web/src/features/health`, and `wiki/modules/health.md` as the template for your first real vertical slice, then verify with `pnpm verify:ci`.

6. **Optional Day-0 cleanup:**
   Once your downstream repository is bootstrapped, delete `.agents/skills/bootstrap-agent-blueprint/` so this one-shot onboarding skill no longer occupies any context budget.
