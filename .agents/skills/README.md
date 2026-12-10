# Repo-Local Agent Skills

All agent skills live **repo-local** inside `.agents/skills/` and are committed directly to Git (zero global writes, zero live upstream cloning in setup or CI).

## Committed Skills

| Skill | Invocation | Purpose |
|---|---|---|
| [`deep-tdd`](./deep-tdd/SKILL.md) | Auto / on-demand | Deep modules behind narrow `index.ts` seams, dependency deepening strategy, and vertical-slice seam-level TDD with explicit adapter fakes. |
| [`wiki-author`](./wiki-author/SKILL.md) | Auto / on-demand | Authoring and validating `wiki/` concepts, active domain modeling in `wiki/glossary.md`, high-bar ADRs in `wiki/adr/`, module docs, and promoted specs. |
| [`bootstrap-agent-blueprint`](./bootstrap-agent-blueprint/SKILL.md) | Manual (`/bootstrap-agent-blueprint`) | One-shot Day-0 onboarding checklist (`disable-model-invocation: true`). Safe to delete once your downstream project is bootstrapped. |

## Design Philosophy

Instead of syncing unmodified third-party skill trees from incompatible ecosystems and patching over their collisions with negative overrides in `AGENTS.md`, this repository distills the highest-leverage practices (from `mattpocock/skills` MIT and Open Knowledge Format v0.3 Apache-2.0) into two small, conflict-free skills aligned directly with `.dependency-cruiser.cjs` and `scripts/wiki-lint.ts`.
