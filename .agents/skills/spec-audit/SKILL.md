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
1. **Unambiguous contracts & seams:** Public `contract.ts` / `index.ts` seams, transport contracts, invariants, failure modes, and `x-blueprint-contracts` / `x-blueprint-gates` bindings are explicit and free of hidden cross-module coupling or `internal/` implementation leaks.
2. **OKF v0.3, Glossary & ADR alignment:** Terminology matches `wiki/glossary.md` (no Layer 2 `Contract` vs. Layer 3 `Deterministic Gate` collisions), proposed design complies with OKF v0.3 bundle rules (self-contained links, no frontmatter on subdirectory `index.md`, honest trust metadata), and does not conflict with `wiki/adr/*.md`.
3. **Seam-level testability:** Acceptance criteria can be verified through seam-only behavioral suites under `gates/` using explicit **Adapter Fakes** with zero `internal/` imports (per `ADR 003`), reserving co-located workspace tests for durable shell/platform units or rare complex pure-helper edge cases (per `AGENTS.md` and `ADR 001`).
4. **Symmetric gate-calibration check (both sides of the boundary):**
   - **Under-specification (breaks blind regen):** Every planned assertion in `gates/` MUST trace 1:1 to either a Layer 2 export (`contract.ts` / `index.ts`) or an explicit `Hard Invariant` in `wiki/`. Flag any implicit expectation (e.g., error redaction, ordering, WAI-ARIA attribute, or fallback requirement) that a blind synthesizer could legally omit or contradict.
   - **Over-specification (blocks outer-loop freedom):** Flag any proposed `wiki/` Hard Invariant or `gates/` assertion that pins incidental UI copy, fallback wording, or private DOM attributes (`data-*`, element tags) when an observable behavioral, WAI-ARIA, or security property proves the same user outcome — or when a genuine external contract should instead be promoted to a typed `as const` export on Layer 2.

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
2. **Boundary & gate anti-patterns:** Impure domain logic, leaked internals, Layer 1 `internal/` references or implementation leaks in `wiki/modules/` or `wiki/journeys/`, tautological assertions, or implementation-coupled tests beyond what static `fallow architecture` and `wiki-lint.ts` catch.
3. **Symmetric gate-calibration check (both sides of the boundary):**
   - **Under-specification (breaks blind regen):** Audit every assertion in `gates/` in the diff; flag any assertion that does not trace directly to a Layer 2 export or an explicit `Hard Invariant` in `wiki/` (`L1`/`L2`/`L3` failure risk).
   - **Over-specification (blocks outer-loop freedom):** Flag any `wiki/` Hard Invariant or `gates/` assertion pinning incidental UI copy, fallback wording, or private DOM attributes (`data-*`, tag layout) when an observable behavioral/ARIA/security property would prove the same user outcome — or when a real external contract should be promoted to a Layer 2 `as const` export (`L3-over` risk).
4. **OKF v0.3 & wiki sync completeness:** Missing `wiki/` updates (`glossary.md`, `modules/`, `journeys/`, `adr/`, `index.md`), missing `Hard Invariants` vs. `Evolvable Behavior & Design Freedom` separation in `Module Spec` files, fabricated `human:` verification entries, stale `x-blueprint-contracts` / `x-blueprint-gates` bindings, and any issues reported by `pnpm wiki:lint:strict`.

Output: crisp pass/fail audit with exact `file:line` citations and required follow-ups.
