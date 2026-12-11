---
name: deep-tdd
description: Design deep modules behind narrow index.ts seams and implement features or refactors with vertical-slice seam-level TDD and explicit adapter fakes. Use when designing modules, adding features, refactoring, or writing tests in packages/domain, apps/api, or apps/web.
---

# Deep Modules & Seam-Level TDD

*Distilled for this workspace from concepts in `mattpocock/skills` (`codebase-design`, `tdd`, MIT) and John Ousterhout's "A Philosophy of Software Design".*

Design **deep modules** (substantial behavior behind a small `index.ts` interface, private implementation in `internal/`) and verify behavior through vertical-slice TDD at public seams. Before naming types or tests, read `wiki/glossary.md` and relevant `wiki/adr/` records so code matches the project's ubiquitous language.

## 1. Designing Deep Modules

- **Depth is leverage at the interface:** A module is deep when callers (and tests) gain high capability while learning few entry points, simple parameters, and clear invariants/error modes. Avoid shallow pass-through wrappers.
- **The deletion test:** Imagine deleting the module. If complexity disappears, it was a pass-through; if complexity duplicates across callers, it earns its keep.
- **Seam placement:** Place durable pure types/constants in a sibling `contract.ts` and the public entrypoint in `index.ts` at the slice root, delegating solely to a single opaque `./internal/index.ts` default export typed against `./contract.ts`. Keep all private implementation files and helper names inside `internal/` (which may import types from `../contract.ts`, never `../index.ts`), so Layer 2 dictates zero private file layout or helper signatures. Don't introduce an adapter port unless at least two concrete adapters exist (typically production + test fake).
- **Testable interfaces by construction:**
  1. **Inject dependencies, don't instantiate them** (`createHealthModule({ clock, probes })`, not `new Date()` or `fetch()` buried inside).
  2. **Prefer pure computation returning results** over mutating inputs or hidden side effects (keep core rules in `packages/domain`).
  3. **Use narrow, typed SDK-style ports** (`{ fetchHealth(): Promise<HealthStatus> }`) in feature/UI tests rather than generic `fetch(url, opts)` mocks (reserve `fetch` stubbing strictly for testing the HTTP adapter itself).

### Dependency Strategy When Deepening

| Dependency Kind | Strategy |
|---|---|
| **In-process** (pure logic, in-memory state) | Merge into the deep module and test directly through `index.ts`. No adapter needed. |
| **Local-substitutable** (in-memory store, test DB) | Keep behind `index.ts` and test with the local stand-in. |
| **Owned remote** (internal API/service) | Define a port at the seam; inject HTTP adapter in prod and an in-memory fake in tests. |
| **External third-party** (clock, Stripe, email, FS) | Inject a narrow SDK-style port; supply an explicit adapter fake in tests. |

### Exploring Uncertain Interfaces ("Design It Twice")

When a new module seam is genuinely non-obvious, sketch 2–3 distinct candidate `index.ts` interfaces (e.g., minimal 1–2 entry points vs. flexible/extensible vs. default-caller-optimized) and compare them on **depth**, **locality**, and **testability** before committing to code.

## 2. Vertical-Slice TDD Loop

1. **Confirm the public seam:** Check proposed exported names and contracts against `wiki/glossary.md`, challenging conflicting or overloaded domain terms before writing types or tests. If a design spec exists in `wiki/designs/<slug>.md`, treat it as the agreed seam contract; otherwise, align on the public `index.ts` interface before writing tests.
2. **Red -> Green -> Refactor in vertical slices:**
   - Write **one** failing test against the public `index.ts` seam describing observable behavior ("returns degraded when any check fails").
   - Write the minimal implementation to make it pass.
   - Repeat one behavior slice at a time—let each cycle inform the next.
   - Refactor freely once tests are green; tests at `index.ts` should survive internal restructuring unchanged.
3. **Replace, don't layer:** When deepening shallow modules, delete obsolete tests for removed pass-throughs once the deepened `index.ts` seam is covered.

## 3. Good Tests, Gate Durability & Constant-vs-Property Rule

- **Put slice behavioral gates in `gates/`:** Vertical-slice behavioral test suites (`gates/<slice>.{domain,api,http,web,journey}.test.{ts,tsx}`) exercise public `index.ts` seams only — `.fallowrc.json` mechanically blocks `gates/**` from importing `internal/`. Reserve co-located workspace tests (`{packages,apps}/**/*.test.{ts,tsx}`) for durable shell/platform units (`env.test.ts`, `app.test.ts`, `client.test.ts`) or rare targeted unit tests on complex pure internal helpers when testing through `index.ts` would obscure edge cases.
- **Persist `gates/` as a durable regression ratchet:** Once calibrated and committed, `gates/` are long-lived legality ratchets — NEVER blindly regenerate `gates/` on every build or synthesis run. Only edit `gates/` intentionally when Layer 1 `Hard Invariants` or Layer 2 **Contracts** change, or when calibration uncovers an under-specified (`L1`/`L3`) or over-specified (`L3-over`) gate.
- **Optional dual-blind authoring for new specs:** When creating a new slice spec, you may author the initial `gates/` suite and the initial `internal/` implementation in separate blind contexts that each read ONLY Layer 1 (`wiki/` Current-State Specs) + Layer 2 (`contract.ts` + `index.ts`). Disagreements immediately surface spec ambiguities and over-constrained assertions before `gates/` are committed.
- **Apply the Constant-vs-Property rule when writing `gates/`:**
  - **True public contracts** (anything an external caller, HTTP monitor, or cross-layer consumer depends on — endpoints, HTTP status maps, canonical state tokens, default timeout budgets, wire schemas): promote to typed `as const` exports on Layer 2 (`contract.ts` re-exported via `index.ts` with real production consumers so `fallow dead-code --production` stays clean) and import them in `gates/` instead of repeating magic literals.
  - **Incidental copy, fallback wording & private DOM plumbing** (loading sentences, exact badge/alert phrasing, `data-*` selectors, fallback probe names/details): NEVER pin literals in `gates/`; assert observable properties, WAI-ARIA semantics (`role="region"`, `aria-busy` / `role="progressbar"`, `role="alert"`), differential state visibility, check ordering, concurrency/timer hygiene, and security/secret-redaction invariants instead.
- **Fake at system boundaries only:** Use explicit in-memory adapter fakes (e.g. `createFakeClock()`, fake `HealthApiClient`) for time, randomness, network, DB, or filesystem—never mock your own internal collaborators.
- **Avoid implementation-coupled tests:** Do not assert internal call counts/order, spy on private helpers, or bypass the interface to inspect internal state.
- **Avoid tautological assertions:** Expected values must come from independent literals, Layer 2 constants, worked examples, or the spec—never by recomputing the production formula in the test.
- **Avoid horizontal slicing:** Do not bulk-write an entire suite of speculative tests before implementing the first vertical slice.
