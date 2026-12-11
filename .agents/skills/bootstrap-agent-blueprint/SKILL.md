---
name: bootstrap-agent-blueprint
disable-model-invocation: true
description: ONLY run when explicitly invoked via /bootstrap-agent-blueprint. Do not auto-activate during normal development. Guides Day-0 project setup from this template — running pnpm install, renaming @blueprint/* scopes, initializing the OKF v0.3 wiki/ bundle, replacing or cloning the health vertical slice and journey, and starting your first feature.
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
   - Run `git grep -l "@blueprint"` to discover every code, config, and `wiki/` reference.
   - Replace `@blueprint` with `@<your-org>` across those files, then run `pnpm install` to refresh `pnpm-lock.yaml`.
   - Keep `x-blueprint-*` frontmatter extension keys intact unless you also update `.agents/skills/wiki-author/scripts/wiki-lint.ts` to match a renamed prefix.
   - Verify zero remaining matches with `git grep "@blueprint" -- ':!.agents/skills/bootstrap-agent-blueprint/'` before running `pnpm verify:ci`.

3. **Initialize the OKF v0.3 `wiki/` bundle via `wiki-author`:**
   - Update `wiki/index.md` frontmatter (`title`, `description`, `license` — keep `okf_version: "0.3"` quoted and no `type` key) and body navigation.
   - Use `wiki-author` to populate `wiki/glossary.md` with your ubiquitous domain terms, seed `wiki/journeys/` with your primary user journeys, and adjust `wiki/adr/` if any foundational decisions differ from defaults.
   - Set truthful `generated` metadata and add `verified: [{ by: "human:<your-handle>", at: "<RFC3339>" }]` once you review the initialized docs.

4. **Replace or clone the `health` slice & journey via `deep-tdd`:**
   Use `packages/domain/src/health`, `apps/api/src/modules/health`, `apps/web/src/features/health`, `gates/health.*.test.{ts,tsx}`, `wiki/modules/health.md`, and `wiki/journeys/health-check.md` (updating `x-blueprint-contracts` and `x-blueprint-gates` under `gates/` without referencing `internal/`) as the template for your first real vertical slice, then verify with `pnpm verify:ci`.

5. **Optional Day-0 cleanup:**
   Once your downstream repository is bootstrapped, delete `.agents/skills/bootstrap-agent-blueprint/` so this one-shot onboarding skill no longer occupies any skill-list budget.
