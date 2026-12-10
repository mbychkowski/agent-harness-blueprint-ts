# Repo-Local Agent Skills

This directory keeps all agent skills **repo-local** (zero writes to global agent config directories).

## Committed (Repo-Owned)

- `bootstrap-agent-blueprint/` — Manual Day-0 onboarding checklist (`disable-model-invocation: true`, invoke explicitly via `/bootstrap-agent-blueprint`) linking to root [`BOOTSTRAP.md`](../../BOOTSTRAP.md).
- `README.md` — This file.

## Freshly Synced Upstream Skills (Gitignored in Template Repo)

Run `pnpm skills:sync` (executed automatically by `pnpm setup`) to fetch fresh copies of 5 upstream skills directly into `.agents/skills/`:

| Skill | Upstream Repository | License | Purpose |
|---|---|---|---|
| `codebase-design` | `mattpocock/skills` (`skills/engineering/codebase-design`) | MIT | Deep modules behind narrow `index.ts` seams |
| `domain-modeling` | `mattpocock/skills` (`skills/engineering/domain-modeling`) | MIT | Ubiquitous glossary (`wiki/glossary.md`) & ADRs (`wiki/adr/`) |
| `tdd` | `mattpocock/skills` (`skills/engineering/tdd`) | MIT | Vertical-slice TDD against public seams with adapter fakes |
| `okf-consume` | `open-knowledge-format/open-knowledge-format` (`skills/okf-consume`) | Apache-2.0 | Progressive-disclosure reading of `wiki/` |
| `okf-generate` | `open-knowledge-format/open-knowledge-format` (`skills/okf-generate`) | Apache-2.0 | Authoring OKF v0.3 concepts + upstream `scripts/validate.py` |

## Refreshing or Pinning Versions

```bash
# Refresh to latest upstream HEAD (default)
pnpm skills:sync -- --latest

# Pin specific upstream commit SHAs in a downstream repository
pnpm skills:sync -- --pin matt=<commit-sha> --pin okf=<commit-sha>
```

Downstream repositories created from this template may either keep these 5 directories gitignored (always fresh on `pnpm setup`) or remove them from `.gitignore` after pinning to commit exact skill snapshots.
