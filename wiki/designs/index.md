# Design Specifications

Point-in-time change specifications and RFCs for larger architectural changes, maintained via `wiki-author`. Unlike Current-State Specs (`wiki/modules/`, `wiki/journeys/`, `wiki/glossary.md`, `wiki/adr/`), files here describe how the repo moved from A to B and are excluded from blind synthesis inputs.

## Promoted Change Specs

- [Stage 1: OKF v0.3 Living Spec & Layer 1/2/3 Separation](./stage-1-okf-living-spec.md) — Upgrade `wiki/` to a conformant OKF v0.3 knowledge bundle decoupled from `internal/` files, add `wiki/journeys/`, and enforce bindings via `wiki-lint.ts`.
- [Stage 2: 3-Layer Terminology Alignment, Deterministic Gates, Durable Contracts & Blind-Regen Prep](./stage-2-deterministic-gates.md) — Align repository terminology and OKF bindings to Living Spec / Contracts / Deterministic Gates, move seam-only behavioral suites into `gates/`, harden Layer 2 contracts, isolate React test types, and add a tamper-evident blind-regeneration harness.
- [Pre-Stage-3: Spec Precision, Gate Calibration & Outer-Loop Freedom](./pre-stage-3-gate-calibration.md) — Separate binary legality gates from evolvable design freedom via the Constant-vs-Property rule, Hard Invariants vs. Evolvable Behavior specs, symmetric spec-audit calibration, and 2-run blind-regen variance testing.
