# Knowledge Change Log

## 2026-12-10

- Simplified workflow documentation in `README.md`, `AGENTS.md`, `.agents/skills/`, and `wiki/` to use plain engineering language without external planning-plugin jargon.
- Narrowed the [Health Module](./modules/health.md) domain seam by keeping its Zod schemas private behind `parseHealthStatus()`, unified `exactOptionalPropertyTypes` across all workspaces, dropped `.d.ts` emission from `apps/api`, replaced hardcoded Vitest domain aliases with `"source"` export conditions, and restored `wiki:lint:strict` to `lefthook.yml`.
- Initialized the workspace `wiki/` knowledge base with [Ubiquitous Glossary](./glossary.md), [ADR 001: Deep Module Boundaries and Zod Runtime Contracts](./adr/001-deep-module-boundaries-and-zod-contracts.md), [Health Module](./modules/health.md), and the reference `health` vertical slice across `packages/domain`, `apps/api`, and `apps/web`.
