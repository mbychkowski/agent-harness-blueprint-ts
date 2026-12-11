# Repo-Local Agent Skills

All agent skills live **repo-local** inside `.agents/skills/` and are committed directly to Git (zero global writes, zero live upstream cloning in setup or CI).

## Committed Skills

| Skill | Invocation | Purpose |
|---|---|---|
| [`deep-tdd`](./deep-tdd/SKILL.md) | Agent-invocable (auto / on-demand) | Deep modules behind narrow `index.ts` seams, dependency deepening strategy, and vertical-slice seam-level TDD with explicit adapter fakes. |
| [`wiki-author`](./wiki-author/SKILL.md) | Agent-invocable (auto / on-demand) | Authoring and validating the OKF v0.3 `wiki/` Living Spec bundle (`glossary.md`, `adr/`, `modules/`, `journeys/`, `designs/`), `x-blueprint-contracts` / `x-blueprint-gates` bindings, and `internal/` isolation. |
| [`spec-audit`](./spec-audit/SKILL.md) | Manual (`/spec-audit`) | Fresh-context pre-code spec audit and post-code diff audit (`disable-model-invocation: true`). |
| [`bootstrap-agent-blueprint`](./bootstrap-agent-blueprint/SKILL.md) | Manual (`/bootstrap-agent-blueprint`) | One-shot Day-0 onboarding checklist (`disable-model-invocation: true`). Safe to delete once your downstream project is bootstrapped. |

## Design Philosophy

Instead of syncing unmodified third-party skill trees from incompatible ecosystems and patching over their collisions with negative overrides in `AGENTS.md`, this repository distills the highest-leverage practices into two small, conflict-free agent-invocable runtime skills (`deep-tdd`, `wiki-author`, with its bundled `.agents/skills/wiki-author/scripts/wiki-lint.ts` link/anchor/coverage check) aligned directly with `.fallowrc.json`, paired with two manual slash skills (`spec-audit` for fresh-context design/diff reviews and deletable Day-0 `bootstrap-agent-blueprint`).
