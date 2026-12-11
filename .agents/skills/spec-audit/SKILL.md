---
name: spec-audit
disable-model-invocation: true
description: Run a fresh-context, read-only subagent audit on a draft design spec pre-code or on a git diff against wiki/designs/<slug>.md post-code.
---

# Fresh-Context Spec & Drift Audit

Run a single **fresh-context, strictly read-only** subagent with zero prior planning or implementation history to catch blind spots without author confirmation bias.

- Invoke explicitly via `/spec-audit` before promoting a draft spec or before merging an implementation branch.
- The subagent must not edit production code, tests, or `wiki/` files. Return prioritized, actionable findings with exact file/line citations.

## 1. Pre-Code Spec Audit

Use before promoting a draft spec to `wiki/designs/<slug>.md`. Spawn a fresh read-only subagent with ONLY this bundle:

- `AGENTS.md`
- `wiki/index.md` and `wiki/glossary.md`
- Relevant `wiki/adr/*.md` and `wiki/modules/*.md`
- The draft spec file (wherever the draft lives)

Audit criteria:
1. **Unambiguous seams & contracts:** Public `index.ts` seams, transport contracts, invariants, and failure modes are explicit and free of hidden cross-module coupling.
2. **Glossary & ADR alignment:** Terminology matches `wiki/glossary.md` and proposed design does not conflict with existing `wiki/adr/*.md` decisions.
3. **Seam-level testability:** Acceptance criteria can be verified through public `index.ts` seams using explicit adapter fakes without importing `/internal/` or mocking collaborators.

Output: prioritized blocking gaps and concrete spec edits.

## 2. Post-Code Drift Audit (`wiki/designs/<slug>.md`)

Use after implementation and before the final `wiki-author` sync. Spawn a fresh read-only subagent with ONLY this bundle:

- `AGENTS.md`
- `wiki/index.md` and `wiki/glossary.md`
- Promoted spec `wiki/designs/<slug>.md`
- Affected `wiki/modules/*.md` and `wiki/adr/*.md`
- Full branch diff (`git diff main...HEAD`)

Audit criteria:
1. **Spec drift:** Missing acceptance criteria, behavioral or contract drift from `wiki/designs/<slug>.md`, or silent scope creep.
2. **Boundary & test anti-patterns:** Impure domain logic, leaked internals, tautological assertions, or implementation-coupled tests beyond what static `fallow architecture` catches.
3. **Wiki sync completeness:** Missing `wiki/` updates (`glossary.md`, `modules/`, `adr/`, `index.md`) and any issues reported by `pnpm wiki:lint:strict`.

Output: crisp pass/fail audit with exact `file:line` citations and required follow-ups.
