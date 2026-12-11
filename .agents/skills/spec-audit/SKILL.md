---
name: spec-audit
disable-model-invocation: true
description: Run a fresh-context, read-only subagent audit on a draft change spec pre-code or on a git diff against wiki/designs/<slug>.md post-code.
---

# Fresh-Context Spec & Drift Audit

Run a single **fresh-context, strictly read-only** subagent with zero prior planning or implementation history to catch blind spots without author confirmation bias (probabilistic LLM review complementing Layer 3 **Deterministic Gates**).

- Invoke explicitly via `/spec-audit` before promoting a draft spec or before merging an implementation branch.
- The subagent must not edit production code, tests, or `wiki/` files. Return prioritized, actionable findings with exact file/line citations.

## 1. Pre-Code Spec Audit

Use before promoting a draft change spec to `wiki/designs/<slug>.md`. Spawn a fresh read-only subagent with ONLY this bundle:

- `AGENTS.md`
- `wiki/index.md` and `wiki/glossary.md`
- Relevant `wiki/adr/*.md`, `wiki/modules/*.md`, and `wiki/journeys/*.md`
- The draft spec file (wherever the draft lives)

Audit criteria:
1. **Unambiguous contracts & seams:** Public `index.ts` seams, transport contracts, invariants, failure modes, and `x-blueprint-contracts` / `x-blueprint-gates` bindings are explicit and free of hidden cross-module coupling or `internal/` implementation leaks.
2. **OKF v0.3, Glossary & ADR alignment:** Terminology matches `wiki/glossary.md` (no Layer 2 `Contract` vs. Layer 3 `Deterministic Gate` collisions), proposed design complies with OKF v0.3 bundle rules (self-contained links, no frontmatter on subdirectory `index.md`, honest trust metadata), and does not conflict with `wiki/adr/*.md`.
3. **Seam-level testability:** Acceptance criteria can be verified through seam-only behavioral suites under `gates/` using explicit **Adapter Fakes** with zero `internal/` imports (per `ADR 003`), reserving co-located workspace tests for durable shell/platform units or rare complex pure-helper edge cases (per `AGENTS.md` and `ADR 001`).

Output: prioritized blocking gaps and concrete spec edits.

## 2. Post-Code Drift Audit (`wiki/designs/<slug>.md`)

Use after implementation and before the final `wiki-author` sync. Spawn a fresh read-only subagent with ONLY this bundle:

- `AGENTS.md`
- `wiki/index.md` and `wiki/glossary.md`
- Promoted change spec `wiki/designs/<slug>.md`
- Affected current-state `wiki/modules/*.md`, `wiki/journeys/*.md`, and `wiki/adr/*.md`
- Full branch diff (`git diff main...HEAD`)

Audit criteria:
1. **Spec drift:** Missing acceptance criteria, behavioral or contract drift from `wiki/designs/<slug>.md`, or silent scope creep.
2. **Boundary & gate anti-patterns:** Impure domain logic, leaked internals, Layer 1 `internal/` references or implementation leaks in `wiki/modules/` or `wiki/journeys/`, brittle un-specced error-string assertions in `gates/`, tautological assertions, or implementation-coupled tests beyond what static `fallow architecture` and `wiki-lint.ts` catch.
3. **OKF v0.3 & wiki sync completeness:** Missing `wiki/` updates (`glossary.md`, `modules/`, `journeys/`, `adr/`, `index.md`), fabricated `human:` verification entries, stale `x-blueprint-contracts` / `x-blueprint-gates` bindings, and any issues reported by `pnpm wiki:lint:strict`.

Output: crisp pass/fail audit with exact `file:line` citations and required follow-ups.
