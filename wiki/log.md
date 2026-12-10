# Knowledge Change Log

## 2026-12-10

- Replaced 5 live-synced external skills with 2 committed repo-owned skills (`deep-tdd`, `wiki-author`) and a tightened, conflict-free `AGENTS.md`.
- Migrated `scripts/wiki-lint.ts` to pure TypeScript (removing Python/PyYAML, `.venv`, and `scripts/sync-skills.sh`), fixed file-relative body links across `wiki/`, and extended `.dependency-cruiser.cjs` `internal/` protection to `packages/domain/src/*`.

## 2026-12-09

- Initialized the OKF v0.3 `wiki/` bundle with root `index.md`, `glossary.md`, `adr/001-deep-module-boundaries.md`, `modules/health.md`, and `designs/index.md`.
- Seeded the reference `health` vertical slice across `packages/domain`, `apps/api`, and `apps/web`.
