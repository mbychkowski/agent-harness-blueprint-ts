# Architecture Decision Records

- [001: Deep Module Boundaries and Zod Runtime Contracts](./001-deep-module-boundaries-and-zod-contracts.md) — Encapsulate implementation behind `index.ts`, allowlist `zod` in `packages/domain` for shared runtime validation, forbid `apps/web` -> `apps/api` imports, and enforce deterministic code-hygiene gates.
