# Architecture Decision Records

- [001: Deep Module Boundaries and Strict Domain Decoupling](./001-deep-module-boundaries.md) — Encapsulate implementation behind `index.ts`, keep `packages/domain` pure, and forbid `apps/web` -> `apps/api` imports.
