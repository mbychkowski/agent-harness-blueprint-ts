---
name: spec-audit
disable-model-invocation: true
description: Run a fresh-context Cold Goldfish subagent audit on a Tier-3 draft spec (.egm/<slug>.md) pre-code or on a git diff against wiki/designs/<slug>.md post-code.
---

# Tier-3 Cold Goldfish Spec & Drift Audit

Run a single **fresh-context, strictly read-only** subagent ("Cold Goldfish") with zero prior planning or implementation history to catch blind spots without author confirmation bias.

- Invoke explicitly via `/spec-audit` at Tier-3 pre-code or post-code checkpoints (never programmatically invoke `/egm:*` skills; humans may run `/egm-review` separately if EGM is installed).
- The subagent must not edit production code, tests, or `wiki/` files. Return prioritized, actionable findings with exact file/line citations.

## 1. Pre-Code Spec Audit (`.egm/<slug>.md`)

Use before promoting an ephemeral draft to `wiki/designs/<slug>.md`. Spawn a fresh read-only subagent with ONLY this bundle:

- `AGENTS.md`
- `wiki/index.md` and `wiki/glossary.md`
- Relevant `wiki/adr/*.md` and `wiki/modules/*.md`
- Draft spec `.egm/<slug>.md`

Audit criteria:
1. **Unambiguous seams & contracts:** Public `index.ts` seams, transport contracts, invariants, and failure modes are explicit and free of hidden cross-module coupling.
2. **Glossary & ADR alignment:** Terminology matches `wiki/glossary.md` and proposed design does not conflict with existing `wiki/adr/*.md` decisions.
3. **Seam-level testability:** Acceptance criteria can be verified through public `index.ts` seams using explicit adapter fakes without importing `/internal/` or mocking collaborators.

Output: prioritized blocking gaps and concrete spec edits.

## 2. Post-Code Drift Audit (`wiki/designs/<slug>.md`)

Use after Tier-2 implementation and before final pre-merge `wiki-author` sync. Spawn a fresh read-only subagent with ONLY this bundle:

- `AGENTS.md`
- `wiki/index.md` and `wiki/glossary.md`
- Promoted spec `wiki/designs/<slug>.md`
- Affected `wiki/modules/*.md` and `wiki/adr/*.md`
- Full branch diff (`git diff main...HEAD`)

Audit criteria:
1. **Spec drift:** Missing acceptance criteria, behavioral or contract drift from `wiki/designs/<slug>.md`, or silent scope creep.
2. **Boundary & test anti-patterns:** Impure domain logic, leaked internals, tautological assertions, or implementation-coupled tests beyond what static `depcruise` catches.
3. **Wiki sync completeness:** Missing single-writer `wiki/` updates (`glossary.md`, `modules/`, `adr/`, `log.md`) and any stale-verification warnings from `pnpm wiki:lint:strict`.

Output: crisp pass/fail audit with exact `file:line` citations and required follow-ups.
