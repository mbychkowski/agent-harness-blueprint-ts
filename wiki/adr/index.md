# Architecture Decision Records

- [001: Fallow Boundaries, `zod/mini`, and In-Process Contract Tests](./001-fallow-boundaries-zod-mini-and-contract-tests.md) — Enforce production `index.ts` module seams and dependency hygiene with `fallow`, keep `packages/domain` pure with `zod/mini`, and verify API-to-Web HTTP contracts in-process.
- [002: OKF v0.3 Living Spec and Layer Separation](./002-okf-v03-living-spec-and-layer-separation.md) — Structure `wiki/` as a self-contained OKF v0.3 knowledge bundle decoupled from `internal/` implementation files and bound to Layer 2 seams and Layer 3 oracles via `x-blueprint-*` keys.
- [003: Holdout Contract Oracles and Durable Layer 2 Seams](./003-holdout-contract-oracles-and-durable-seams.md) — Isolate slice behavioral tests as seam-only holdout oracles under `contracts/` with zero `internal/` imports, lift durable contracts onto Layer 2 `index.ts` seams, and isolate React contract test types.
