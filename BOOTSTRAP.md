# Agent Harness Blueprint — Standalone Stack-Agnostic Prompt

> **How to use this file:** Paste this entire document into a GitHub Gist or feed it directly to any coding agent (Antigravity, Claude Code, Codex, Cursor) to bootstrap the same 5-layer agent harness on **any** language or framework (TypeScript, Python, Go, Rust, etc.).

---

## 1. The 5-Layer Agent Harness

Build and maintain every repository with these five decoupled layers:

1. **Principles Layer (`AGENTS.md`):**
   - Keep `AGENTS.md` thin (~40–55 lines) as an always-on contract for architecture invariants, progressive-disclosure `wiki/` reading, single-writer concurrency, and execution tiers — never dump architecture essays or `Skill Path Overrides` into it.
   - *(Optional, if using Claude Code: add a 1-line `CLAUDE.md` containing `@AGENTS.md`.)*
2. **Long-Term Memory Layer (`wiki/` — OKF v0.3-compatible):**
   - Keep durable architecture knowledge in `wiki/` with a strict 5-type taxonomy (`glossary`, `domain-concept`, `adr`, `module`, `design-spec`).
   - Ban competing doc trees (`**/GLOSSARY.md`, `**/GLOSSARY-MAP.md`, `**/CONTEXT.md`, `**/CONTEXT-MAP.md`, `**/docs/adr/`, `**/docs/designs/`).
3. **Ephemeral Tier-3 Planning Layer (`.egm/` — Plain Markdown or Optional EGM):**
   - Keep large or ambiguous brainstorms, drafts, and review cycles inside gitignored `.egm/` (plain Markdown by default, or optionally via the `google/elephant-goldfish-model` plugin).
   - **Never run `/egm:egm-bootstrap`** — `wiki/` already serves as the persistent knowledge store.
   - Promote only approved specs from `.egm/` into `wiki/designs/<slug>.md` (`type: design-spec`, `status: stable`).
4. **Distilled Repo-Owned Skills Layer (`.agents/skills/`):**
   - Commit **small, repo-owned skills** directly into `.agents/skills/` (zero global writes, zero live cloning of incompatible upstream skill trees).
   - Keep skills narrowly aligned with your repo's actual mechanical guardrails:
     - `deep-tdd` — deep modules behind narrow public seams + vertical-slice seam-level TDD with explicit adapter fakes.
     - `wiki-author` — active domain modeling (`wiki/glossary.md`), high-bar ADRs (`wiki/adr/`), module docs, and promoted specs.
   - Enforce the **Single-Writer Rule:** parallel workers never edit `wiki/index.md`, `wiki/log.md`, or `wiki/glossary.md` concurrently; hand proposed updates to the coordinator for one pre-merge `wiki-author` pass.
5. **Mechanical Guardrails Layer (`verify` / `verify:ci` + Git Hooks + CI):**
   - Every architectural rule must fail fast locally and in CI: formatter/linter, static types, module-boundary linter, seam tests, native stack wiki linter (`scripts/wiki-lint.*`), and strict module-to-wiki coverage.

---

## 2. `wiki/` Knowledge Base Contract

Validate `wiki/` natively in your project's own toolchain (`scripts/wiki-lint.*` — no secondary language runtime or network calls required):

- **Root index (`wiki/index.md`):** Must include YAML frontmatter with `okf_version: "0.3"` (quoted string), `title`, `description`, and `license` (SPDX).
- **Subdirectory indexes (`wiki/adr/index.md`, `wiki/modules/index.md`, `wiki/designs/index.md`) & `wiki/log.md`:** Strictly **no frontmatter**. `wiki/log.md` uses `## YYYY-MM-DD` headings ordered newest-first.
- **Concept files (`wiki/**/*.md`):** Must declare `type:` from the repo taxonomy:
  - `glossary` (`wiki/glossary.md`)
  - `domain-concept` (domain model deep dives)
  - `adr` (`wiki/adr/NNN-slug.md`)
  - `module` (`wiki/modules/<name>.md`)
  - `design-spec` (`wiki/designs/<slug>.md`)
- **Lifecycle:** Only `status: draft | stable | deprecated`. Retire ADRs/specs with `status: deprecated` and `superseded_by: /path/to/replacement.md` — never delete them.
- **Links:** Use **file-relative Markdown links** (`./modules/health.md`, `../glossary.md#module-seam`) in document bodies so links render on GitHub and in IDEs; never link outside `wiki/`. Use bundle-root `/`-prefixed paths for frontmatter `superseded_by`.
- **Trust Tiers:** Agents may write `generated: { by: "<tool>/<model>", at: "<RFC 3339 UTC>" }`, but **never self-attest `verified:`**.

---

## 3. Repo-Owned Skills & Optional EGM Plugin

### Committed Repo-Owned Skills (`.agents/skills/` — Zero External Sync)

Commit these 2 distilled, conflict-free skills directly into `.agents/skills/`:

- **`deep-tdd`** *(inspired by `mattpocock/skills` MIT & Ousterhout)* — deep modules behind narrow public seams (`index.ts` + `internal/`), dependency deepening strategy, vertical-slice red-green-refactor loop, and explicit adapter fakes.
- **`wiki-author`** *(inspired by `mattpocock/skills` `domain-modeling` MIT & OKF v0.3 Apache-2.0)* — active domain modeling (`wiki/glossary.md`), high-bar 3-criteria ADRs (`wiki/adr/`), module docs (`wiki/modules/`), and promoted specs (`wiki/designs/`).

### Optional: Install the EGM Plugin (For Tier-3 Multi-Persona Spec Review)

Plain Markdown in `.egm/` plus the Cold Goldfish prompts below cover most Tier-3 specs. If you also want structured multi-persona review via `google/elephant-goldfish-model`, install it once:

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
- **Codex:** Follow the EGM repository plugin instructions in `https://github.com/google/elephant-goldfish-model`.

---

## 4. Day-0 Kickoff Prompts

### Greenfield Kickoff Prompt

```text
We are bootstrapping a new project using the Agent Harness Blueprint.

1. Read AGENTS.md and wiki/index.md.
2. Update wiki/index.md with our project's real title, one-sentence description, and license.
3. Interview me briefly about the core domain, actors, invariants, and bounded contexts.
4. Using wiki-author:
   - Seed wiki/glossary.md (type: glossary, status: stable) with our ubiquitous domain terms.
   - Draft our first ADR in wiki/adr/ if any foundational boundary decisions differ from defaults.
   - Update wiki/log.md (frontmatter-free, newest-first).
   - Never add verified: frontmatter.
5. For our first large feature, draft a spec in gitignored .egm/ (plain Markdown or optional EGM commands; do NOT run /egm:egm-bootstrap), run a Cold Goldfish spec audit, promote the approved spec to wiki/designs/<slug>.md via wiki-author, and run our verification gate.
```

### Brownfield Kickoff Prompt

```text
We are adopting the Agent Harness Blueprint in an existing codebase.

1. Do NOT run /egm:egm-bootstrap. Keep transient analysis in .egm/.
2. Inspect the existing directory structure, package boundaries, and any legacy docs (GLOSSARY.md, docs/adr/, docs/designs/).
3. Create a wiki/ bundle via wiki-author:
   - Root wiki/index.md with okf_version: "0.3", title, description, license.
   - Migrate legacy glossary/ADRs/specs into wiki/glossary.md, wiki/adr/, wiki/modules/, and wiki/designs/ (using file-relative body links and generated.by / generated.at; never verified:).
   - Document each existing top-level module in wiki/modules/<name>.md.
   - Remove migrated legacy doc paths so wiki-lint passes cleanly.
4. Wire up the stack-appropriate boundary linter (see Section 6), a native wiki-lint script, and a single verify:ci gate.
5. Verify everything passes cleanly.
```

---

## 5. Cold Goldfish Context Bundles

Spin up a **fresh, zero-history review agent** ("Cold Goldfish") at two Tier-3 checkpoints to prevent author confirmation bias.

### Pre-Code Cold Goldfish Spec Audit

```text
You are a Cold Goldfish reviewer with no prior context from planning.
Read ONLY:
- AGENTS.md
- wiki/index.md and wiki/glossary.md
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
3. Missing wiki/ updates (new modules, glossary terms, ADRs, or log.md entries) required for the pre-merge single-writer wiki-author sync.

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
