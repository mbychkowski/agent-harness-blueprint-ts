# Architecture Decision Records

- [002: Deep Module Boundaries and Zod Runtime Contracts](./002-deep-module-boundaries-and-zod-contracts.md) — Encapsulate implementation behind `index.ts`, allowlist `zod` in `packages/domain` for shared runtime validation, forbid `apps/web` -> `apps/api` imports, and enforce deterministic code-hygiene gates.
- [001: Deep Module Boundaries and Strict Domain Decoupling](./001-deep-module-boundaries.md) — *(Deprecated; superseded by ADR 002)* Initial deep-module encapsulation and zero-dependency domain rules.
