# Design Specifications

Approved design specifications for larger or ambiguous architectural changes, maintained via `wiki-author`.

## Active Specs

- [Stage 1: OKF v0.3 Living Spec & Layer 1/2/3 Separation](./stage-1-okf-living-spec.md) — Upgrade `wiki/` to a conformant OKF v0.3 knowledge bundle decoupled from `internal/` files, add `wiki/journeys/`, and enforce bindings via `wiki-lint.ts`.
- [Stage 2: Holdout Contract Oracles, Durable Layer 2 Seams & Blind-Regeneration Prep](./stage-2-holdout-oracles.md) — Promote `health` behavioral assertions into seam-only holdout oracles under `contracts/`, harden Layer 2 seams, isolate React test types, and add a tamper-evident blind-regeneration harness.
