# Agent Harness Blueprint — Standalone Stack-Agnostic Prompt

> **How to use this file:** Paste this entire document into a GitHub Gist or feed it directly to any coding agent (Antigravity, Claude Code, Codex, Cursor) to bootstrap the same 5-layer agent harness on **any** language or framework (TypeScript, Python, Go, Rust, etc.).

---

## 1. The 5-Layer Agent Harness

Build and maintain every repository with these five decoupled layers:

1. **Principles Layer (`AGENTS.md` + `CLAUDE.md`):**
   - Keep `AGENTS.md` thin (~70 lines) as a workspace router — never dump architecture essays or volatile docs into it.
   - Add a 1-line `CLAUDE.md` containing `@AGENTS.md` so all coding agents share a single contract.
2. **Long-Term Memory Layer (`wiki/` — OKF v0.3):**
   - Use an all-in [Open Knowledge Format (OKF) v0.3](https://github.com/open-knowledge-format/open-knowledge-format) bundle at `wiki/`.
   - Ban competing doc trees (`**/GLOSSARY.md`, `**/GLOSSARY-MAP.md`, `**/CONTEXT.md`, `**/CONTEXT-MAP.md`, `**/docs/adr/`, `docs/designs/`).
3. **Ephemeral Planning Layer (`.egm/` — Elephant–Goldfish Model):**
   - Keep brainstorms, drafts, and review cycles inside gitignored `.egm/` via the `google/elephant-goldfish-model` plugin.
   - **Never run `/egm:egm-bootstrap`** — `wiki/` already serves as the persistent OKF memory store.
   - Promote only approved specs from `.egm/` into `wiki/designs/<slug>.md` (`type: design-spec`, `status: stable`).
4. **Native Execution Layer (Skills + `/swarm` & `/goal`):**
   - Keep all skills **repo-local** inside `.agents/skills/` (zero global skill writes) via a fresh-sync script (`scripts/sync-skills.sh`).
   - Implement in vertical slices using deep modules behind narrow public seams and seam-level TDD with adapter fakes.
   - Enforce the **`/swarm` Single-Writer Rule:** parallel workers never edit `wiki/index.md`, `wiki/log.md`, or `wiki/glossary.md` directly; they hand proposed updates to the coordinator for a single pre-merge `okf-generate` pass.
5. **Mechanical Guardrails Layer (`verify` / `verify:ci` + Git Hooks + CI):**
   - Every architectural rule must fail fast in CI and local pre-push hooks: formatter/linter, static types, module-boundary linter, unit/seam tests, OKF v0.3 `validate.py --strict`, and module-to-wiki coverage.

---

## 2. OKF v0.3 Bundle Contract

Delegate all OKF v0.3 conformance checks to upstream `.agents/skills/okf-generate/scripts/validate.py wiki --strict` wrapped by a thin repo linter (`scripts/wiki-lint.*`):

- **Root index (`wiki/index.md`):** Must include YAML frontmatter with `okf_version: "0.3"` (quoted string), `title`, `description`, and `license` (SPDX).
- **Subdirectory indexes (`wiki/adr/index.md`, `wiki/modules/index.md`, `wiki/designs/index.md`) & `wiki/log.md`:** Strictly **no frontmatter**. `wiki/log.md` uses `## YYYY-MM-DD` headings ordered newest-first.
- **Concept files (`wiki/*.md`):** Must declare `type:` from the repo taxonomy:
  - `glossary` (`wiki/glossary.md`)
  - `domain-concept` (domain model deep dives)
  - `adr` (`wiki/adr/NNN-slug.md`)
  - `module` (`wiki/modules/<name>.md`)
  - `design-spec` (`wiki/designs/<slug>.md`)
- **Lifecycle:** Only `status: draft | stable | deprecated`. Retire ADRs/specs with `status: deprecated` and `superseded_by: /path/to/replacement.md`.
- **Links:** Use file-relative (`./foo.md`) or bundle-root (`/`-prefixed, e.g. `/glossary.md`) paths.
- **Trust Tiers:** Agents may write `generated: { by: "<producer>/<version>", at: "<RFC 3339 date-time>" }`, but **never self-attest `verified:`**.

---

## 3. Repo-Local Skills & EGM Plugin Setup

### Repo-Local Skills (`.agents/skills/` — Zero Global Writes)

Sync these 5 upstream skills directly into `.agents/skills/` (gitignored in template repos; downstream repos may pin commit SHAs or commit them):

- **Matt Pocock Engineering Skills (MIT)** — `https://github.com/mattpocock/skills` (`skills/engineering/*`):
  - `codebase-design` — deep modules behind narrow public seams
  - `domain-modeling` — ubiquitous glossary + ADRs (overridden to `wiki/glossary.md` & `wiki/adr/`)
  - `tdd` — vertical slices testing public seams with adapter fakes
- **Official OKF v0.3 Skills (Apache-2.0)** — `https://github.com/open-knowledge-format/open-knowledge-format` (`skills/*`):
  - `okf-consume` — progressive disclosure wiki reading
  - `okf-generate` — OKF authoring + official `scripts/validate.py`

### Install the EGM Plugin (User-Installed Once)

Install `google/elephant-goldfish-model` in your coding harness:

- **Antigravity CLI:**
  ```bash
  agy plugin install https://github.com/google/elephant-goldfish-model
  ```
- **Antigravity Interactive Chat:** Run `/plugin` and install `https://github.com/google/elephant-goldfish-model`.
- **Claude Code:**
  ```bash
  claude plugin marketplace add google/elephant-goldfish-model
  claude plugin install egm@elephant-goldfish-model
  ```
- **Codex:** Follow the EGM repository plugin instructions for `.codex/` or agent skill registration from `https://github.com/google/elephant-goldfish-model`.

---

## 4. Day-0 Kickoff Prompts

### Greenfield Kickoff Prompt

```text
We are bootstrapping a new project using the Agent Harness Blueprint.

1. Read AGENTS.md and wiki/index.md using okf-consume.
2. Update wiki/index.md with our project's real title, one-sentence description, and license.
3. Interview me briefly about the core domain, actors, invariants, and bounded contexts.
4. Using domain-modeling (with path overrides: wiki/glossary.md and wiki/adr/) and okf-generate:
   - Seed wiki/glossary.md (type: glossary, status: stable) with our ubiquitous domain terms.
   - Draft our first ADR in wiki/adr/ if any foundational boundary decisions differ from defaults.
   - Update wiki/log.md (frontmatter-free, newest-first).
   - Never add verified: frontmatter.
5. Start our first feature plan in gitignored .egm/ using:
   /egm:egm-brainstorm -> /egm:egm-draft -> /egm:egm-review -> /egm:egm-resolve
   (Do NOT run /egm:egm-bootstrap.)
6. Once I approve the spec, promote it to wiki/designs/<slug>.md (type: design-spec, status: stable) via okf-generate and run our verification gate.
```

### Brownfield Kickoff Prompt

```text
We are adopting the Agent Harness Blueprint in an existing codebase.

1. Do NOT run /egm:egm-bootstrap. Keep transient analysis in .egm/.
2. Inspect the existing directory structure, package boundaries, and any legacy docs (GLOSSARY.md, docs/adr/, docs/designs/).
3. Create an OKF v0.3 wiki/ bundle via okf-generate:
   - Root wiki/index.md with okf_version: "0.3", title, description, license.
   - Migrate legacy glossary/ADRs/specs into wiki/glossary.md, wiki/adr/, wiki/modules/, and wiki/designs/ (with generated.by / generated.at, never verified:).
   - Document each existing top-level module in wiki/modules/<name>.md.
   - Remove migrated legacy doc paths so wiki-lint passes cleanly.
4. Wire up the stack-appropriate boundary linter (see Section 6) and a single verify:ci gate.
5. Run /egm:egm-drift-report wiki/designs/ if promoted specs exist, then verify everything passes cleanly.
```

---

## 5. Cold Goldfish Context Bundles

Spin up a **fresh, zero-history review agent** ("Cold Goldfish") at two checkpoints to prevent author confirmation bias.

### Pre-Code Cold Goldfish Spec Audit

```text
You are a Cold Goldfish reviewer with no prior context from planning.
Read ONLY:
- AGENTS.md
- wiki/index.md and wiki/glossary.md (via okf-consume)
- The draft spec at .egm/<slug>.md (or promoted wiki/designs/<slug>.md)

Audit for:
1. Ambiguous contracts, hidden cross-module coupling, or missing failure modes.
2. Glossary term drift or conflicts with existing ADRs in wiki/adr/.
3. Testability against public module seams (index.ts / public package exports) without mocking internals.

Return a prioritized list of blocking gaps and concrete spec edits. Do not write production code.
```

### Post-Code Cold Goldfish Diff Audit

```text
You are a Cold Goldfish reviewer with no prior implementation context.
Read ONLY:
- AGENTS.md
- The promoted spec at wiki/designs/<slug>.md
- The full git diff (`git diff main...HEAD`)

Audit for:
1. Spec drift: missing acceptance criteria, undocumented behavior changes, or silent scope creep.
2. Boundary violations: leaked internals, impure domain logic, or tests coupled to private implementation details.
3. Missing OKF wiki updates (new modules, glossary terms, ADRs, or log.md entries) required for the pre-merge single-writer sync.
4. Run /egm:egm-drift-report wiki/designs/ if EGM is installed.

Return a crisp pass/fail audit with exact file:line citations.
```

---

## 6. Language-Specific Seam-Linter Equivalents

Enforce deep module encapsulation, pure domain isolation, and acyclic dependency graphs mechanically in every stack:

| Stack | Formatter & Linter | Type / Static Gate | Seam & Boundary Linter | Test Runner |
|---|---|---|---|---|
| **TypeScript** (this repo) | Biome v2 (`biome check .`) | `tsc -b --emitDeclarationOnly` | `dependency-cruiser` (`.dependency-cruiser.cjs`) | Vitest (`vitest run`) |
| **Python** | Ruff (`ruff check && ruff format --check`) | `mypy --strict` or `pyright` | `import-linter` (`[tool.importlinter]` contracts) | `pytest` |
| **Go** | `gofmt` + `golangci-lint` | `go vet ./...` | Native `internal/` packages + `depguard` | `go test ./...` |
| **Rust** | `rustfmt --check` + `clippy -D warnings` | `cargo check --all-targets` | Workspace crate visibility (`pub(crate)`) + `cargo-deny` | `cargo test` |
| **JVM / Kotlin** | Spotless + ktlint / Checkstyle | Compiler `-Werror` | ArchUnit rules in test suite | JUnit 5 |
