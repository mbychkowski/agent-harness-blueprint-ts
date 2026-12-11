# 002: Fallow Boundaries, `zod/mini`, and In-Process Contract Tests

- **Status:** Stable
- **Supersedes:** [ADR 001: Deep Module Boundaries and Zod Runtime Contracts](./001-deep-module-boundaries-and-zod-contracts.md)

## Context

[ADR 001](./001-deep-module-boundaries-and-zod-contracts.md) paired `dependency-cruiser` with `fallow`, enforced `no-test-internal-imports` mechanically across all tests, shipped full `zod` v4 into `apps/web`, and forbade Web-to-API imports without verifying HTTP route alignment between `apps/api` and `apps/web`. In practice, 10 of 11 `dependency-cruiser` rules duplicated `fallow`, blanket test-internal bans pressured teams to leak private helpers onto `index.ts`, full `zod` added ~80 kB raw to the browser bundle, and renaming `/api/health` broke production while passing all CI gates.

## Decision

1. **Single Boundary & Hygiene Engine (`fallow`):** Remove `dependency-cruiser` and enforce module seams (`autoDiscover` + `publicFiles`), bidirectional `apps/web` ↔ `apps/api` isolation, flat-domain-file prevention (`boundaries.coverage.requireAllFiles`), import cycles, and production dependency hygiene (`dev-dependencies-in-production: "error"`, `unlisted-dependencies`, `unused-*`) inside [.fallowrc.json](../../.fallowrc.json) via `pnpm arch:check` (`fallow architecture`) and `pnpm deadcode` (`fallow dead-code --production`).
2. **Pure Domain Package (`packages/domain`):** Keep `packages/domain` free of `apps/*`, `node:*`, and non-`zod` npm dependencies via `fallow` boundaries, `"types": []` in [packages/domain/tsconfig.build.json](../../packages/domain/tsconfig.build.json), and [contracts/domain-purity.test.ts](../../contracts/domain-purity.test.ts).
3. **Production-Only Seam Policing:** Enforce `index.ts`-only slice encapsulation mechanically for all production imports. Exempt `**/*.test.{ts,tsx}` from `boundary-violation` in `.fallowrc.json` `overrides` so seam-level TDD remains strong guidance in [deep-tdd](../../.agents/skills/deep-tdd/SKILL.md) without preventing targeted unit tests on complex pure internal helpers.
4. **Lightweight Shared Contracts (`zod/mini`) + In-Process Contract Tests:** Author shared domain schemas with `zod/mini`, export canonical HTTP endpoint constants (e.g., `HEALTH_ENDPOINT`) from `@blueprint/domain`, and verify end-to-end HTTP alignment via root-level in-process contract tests under [contracts/](../../contracts/health.contract.test.ts) wiring `apps/web`'s HTTP client directly to `apps/api`'s `app.fetch`.
5. **Low-Friction Hooks & Source-Linked Wiki:** Drop `wiki/log.md` (use Git history), allow `wiki/` docs to link directly to repository source files with `#heading` anchor verification in [wiki-lint.ts](../../.agents/skills/wiki-author/scripts/wiki-lint.ts), and keep `deadcode` and `wiki:lint:strict` in `pnpm verify:ci` rather than blocking WIP pushes in [lefthook.yml](../../lefthook.yml).

## Consequences

- Removes `dependency-cruiser` and `tsx` (using Node `>=22.18.0` native `--watch --conditions=source`), shrinking the dependency tree and cutting architecture checks from ~420ms to ~20ms.
- Preserves strict production decoupling between `apps/web` and `apps/api` while mechanically catching HTTP route, status-code, and payload drift in `pnpm test`.
