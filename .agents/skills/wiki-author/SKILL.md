---
name: wiki-author
description: Update and validate the OKF v0.3 wiki/ Living Spec bundle, refine ubiquitous domain vocabulary in wiki/glossary.md, write or deprecate ADRs in wiki/adr/, author pure current-state module specs in wiki/modules/ and user journeys in wiki/journeys/, and promote change specs to wiki/designs/. Use when creating, editing, or retiring any file under wiki/, or when introducing, clarifying, or renaming domain concepts.
---

# Wiki Authoring & OKF v0.3 Living Spec Modeling

Maintain `wiki/` as a conformant **OKF v0.3** knowledge bundle (Layer 1 **Living Spec**) decoupled from disposable `internal/` implementation files. Never create competing doc trees (`GLOSSARY.md`, `CONTEXT.md`, `docs/adr/`, `docs/designs/`).

## 1. Bundle Topology: Current-State Spec vs. Change Specs

| Path | Role | Expected Frontmatter `type` |
|---|---|---|
| `wiki/index.md` | Bundle root (§8.1) | **No `type`** — requires `okf_version: "0.3"`, `title`, `description`, `license` |
| `wiki/*/index.md` & `**/log.md` | Reserved directory index / log (§8, §9) | **No frontmatter allowed** |
| `wiki/glossary.md` | **Current-State Spec:** Ubiquitous domain & harness vocabulary | `Glossary` |
| `wiki/adr/NNN-slug.md` | **Current-State Spec:** Architecture Decision Records | `ADR` |
| `wiki/modules/<name>.md` | **Current-State Spec:** Pure public contract behavior, invariants, failure modes, SLOs across a vertical slice | `Module Spec` |
| `wiki/journeys/<slug>.md` | **Current-State Spec:** End-to-end actor goals, Web → API → Domain flows, outcomes, SLOs | `User Journey` |
| `wiki/designs/<slug>.md` | **Change Spec / RFC:** Point-in-time transition plan (excluded from blind synthesis inputs) | `Design Spec` |
| Custom sections (e.g. `wiki/playbooks/`) | Downstream extensions / future `Attested Computation` (§10) | Any non-empty string (`strict` warns outside canonical set, never errors) |

## 2. OKF v0.3 Frontmatter Rules

Every non-reserved `.md` concept under `wiki/` starts with YAML 1.2 Core Schema frontmatter between `---` lines (no duplicate keys, no custom `!tags`):

- **Required in `strict`:** `type`, `title`, `description`.
- **Lifecycle (§5.4–§5.5):** `status: draft | stable | deprecated` (absent defaults to `stable`), `superseded_by: /path/to/replacement.md` (only valid with `status: deprecated`), optional `stale_after` (RFC 3339; omit when no review date is known — do not invent one).
- **Provenance (§5.1):** `sources` list (`resource` required; optional `id`, `title`, `author`, `usage_count`, `last_modified`, `usage_window`) + optional top-level `usage_window: { from, to }`. Attribute body claims with `[^<source-id>]` footnotes and matching `[^<source-id>]: ...` definitions.
- **Trust (§5.2–§5.3, §7):**
  - `generated: { by: "<producer>/<version>" | "<scheme>:<id>", at: "<RFC3339>" }`
  - `verified`: single `{ by, at }` mapping or list of mappings. A verification event is current iff `at >= generated.at` (or `generated.at` is absent).
  - Actors use `<producer>/<version>` (e.g., `antigravity/gemini-4`) or `<scheme>:<id>` (`human:`, `team:`, `process:`). **Never fabricate a `human:<id>` verification event** without actual human review.
- **Timestamps (§5):** Quote RFC 3339 `date-time` with offset (`"2026-12-11T17:20:00Z"`) or `full-date` (`"2026-12-11"`). Date-time values without a timezone offset are invalid.

## 3. Links, Bundle Boundary & Layer 2/3 Bindings

- **Keep `wiki/` self-contained (§6):**
  - Use **file-relative** Markdown links (`./...`, `../...`) in bodies so links work on GitHub, IDEs, and OKF consumers alike.
  - Use **bundle-root-relative** (`/adr/...`, `/modules/...`) paths in frontmatter path fields (`superseded_by`, in-bundle `sources[].resource`).
  - Never link outside `wiki/` (no `../../packages/...` or `file:` URIs).
- **Bind Layer 2 & 3 via `x-blueprint-*` (§4.1):**
  - `x-blueprint-contracts`: repo-root-relative paths to Layer 2 public **Contracts** (`contract.ts`, `index.ts` seams, adapter interfaces, `app.ts`, `client.ts`, future DB/OpenAPI/Protobuf schemas — never `internal/`, `*.test.*`, or `*.fake.*`).
  - `x-blueprint-gates`: repo-root-relative paths to Layer 3 **Deterministic Gates** (never `internal/`; in `strict` mode, non-deprecated `Module Spec` and `User Journey` entries MUST live under `gates/`). `x-blueprint-gates` remains strictly **binary legality checks** — reserve continuous quality, latency, UX, or SLO scoring for future Stage 4 OKF `Attested Computation` / outer-loop evals.
  - `x-blueprint-config`: repo-root-relative paths to architectural config/tooling files (never `internal/`).
  - Legacy `x-blueprint-seams` and `x-blueprint-oracles` keys are unconditionally rejected by `wiki-lint.ts`.
- **Zero `internal/` Leakage:** Never link or bind into `internal/`, never mention concrete `internal/` file paths in prose/inline code, and never mention `internal/` or private implementation mechanics in `wiki/modules/` or `wiki/journeys/`.

## 3a. Standard `Module Spec` Template (Legality vs. Design Freedom)

Every `wiki/modules/<name>.md` (`type: Module Spec`) MUST explicitly separate gate-enforced legality from unconstrained design freedom:

1. **`## Hard Invariants (Gate-Enforced)`:** Non-negotiable public contract exports, validation, security/redaction, concurrency, timer/unmount lifecycle, and WAI-ARIA accessibility properties that Layer 3 `gates/` MUST verify. Reference promoted Layer 2 `as const` exports rather than repeating magic literals. Every assertion in `gates/` must trace back here or to Layer 2.
2. **`## Evolvable Behavior & Design Freedom (Non-Gated)`:** UI copy, state wording, loading phrasing/spinners, DOM layout/styling/private attributes, fallback wording, and private implementation or performance mechanics intentionally left unconstrained so blind synthesis and future Stage 4 outer-loop fitness checks can optimize freely without tripping brittle gates.
3. **`## Target SLOs`** (and optional **`## Cloning or Removing`**): Quantitative latency/availability/safety targets reserved for telemetry and future Stage 4 `Attested Computation` attestations.

Apply the same legality-vs-freedom split in `wiki/journeys/<slug>.md` so Observable Outcomes express behavioral, ARIA, and security properties rather than brittle UI copy.

## 4. Active Domain Modeling & High-Bar ADRs

- **Glossary (`wiki/glossary.md`):** Challenge conflicting or overloaded terms early; write tight 1-sentence definitions, bold cross-references to other glossary terms, and list rejected synonyms under `_Avoid_:`. Avoid concurrent edits in parallel agent runs.
- **High-Bar ADRs (`wiki/adr/NNN-slug.md`):** Write an ADR only when a decision is **hard to reverse**, **surprising without context**, and the **result of a real trade-off**. Retire superseded ADRs or specs by setting `status: deprecated` and `superseded_by` — never delete them in an active project.

## 5. Spec-First Module Coverage & Pre-Merge Checklist

Validated mechanically by `.agents/skills/wiki-author/scripts/wiki-lint.ts` (`pnpm wiki:lint` / `pnpm wiki:lint:strict`):

- **Spec-first lifecycle:** `status: draft` module specs are allowed before code exists; `status: stable` module specs require matching code under `packages/domain/src/<name>`, `apps/api/src/modules/<name>`, or `apps/web/src/features/<name>` plus `x-blueprint-contracts` and `x-blueprint-gates`; `status: deprecated` module specs remain valid after retired code is deleted (and fail `--strict` if active code still exists).
- **Non-blocking advisory warnings (§11.2):** `now >= stale_after` and `unverified` trust tiers emit `WARN` without failing CI.
- **Pre-merge sync:**
  1. Promote approved change specs to `wiki/designs/<slug>.md` and address `/spec-audit` findings.
  2. Update affected current-state `wiki/` concepts (`modules/`, `journeys/`, `glossary.md`, `adr/`) with accurate `x-blueprint-contracts` / `x-blueprint-gates` bindings and `generated` timestamps.
  3. Update matching directory `index.md` files (no frontmatter) and `wiki/index.md` if top-level navigation changed.
  4. Run `pnpm wiki:lint:strict` and fix all reported errors (and review any warnings).
