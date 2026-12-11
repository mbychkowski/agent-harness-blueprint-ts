---
name: wiki-author
description: Update and validate the OKF v0.3 wiki/ Living Spec bundle, refine ubiquitous domain vocabulary in wiki/glossary.md, write or deprecate ADRs in wiki/adr/, author pure public-seam specs in wiki/modules/ and end-to-end journeys in wiki/journeys/, and promote specs to wiki/designs/. Use when creating, editing, or retiring any file under wiki/, or when introducing, clarifying, or renaming domain concepts.
---

# Wiki Authoring & OKF v0.3 Living Spec Modeling

Maintain `wiki/` as a conformant **OKF v0.3** knowledge bundle (Layer 1 Living Spec) decoupled from disposable `internal/` implementation files. Never create competing doc trees (`GLOSSARY.md`, `CONTEXT.md`, `docs/adr/`, `docs/designs/`).

## 1. Bundle Topology & Canonical Concept Types

| Path | Role | Expected Frontmatter `type` |
|---|---|---|
| `wiki/index.md` | Bundle root (§8.1) | **No `type`** — requires `okf_version: "0.3"`, `title`, `description`, `license` |
| `wiki/*/index.md` & `**/log.md` | Reserved directory index / log (§8, §9) | **No frontmatter allowed** |
| `wiki/glossary.md` | Ubiquitous domain vocabulary | `Glossary` |
| `wiki/adr/NNN-slug.md` | Architecture Decision Records | `ADR` |
| `wiki/modules/<name>.md` | Pure public seam contracts, invariants, failure modes, SLOs | `Module Spec` |
| `wiki/journeys/<slug>.md` | End-to-end actor goals, Web → API → Domain flows, outcomes, SLOs | `User Journey` |
| `wiki/designs/<slug>.md` | Promoted design specifications | `Design Spec` |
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
- **Timestamps (§5):** Quote RFC 3339 `date-time` with offset (`"2026-12-11T15:45:00Z"`) or `full-date` (`"2026-12-11"`). Date-time values without a timezone offset are invalid.

## 3. Links, Bundle Boundary & Layer 2/3 Bindings

- **Keep `wiki/` self-contained (§6):**
  - Use **file-relative** Markdown links (`./...`, `../...`) in bodies so links work on GitHub, IDEs, and OKF consumers alike.
  - Use **bundle-root-relative** (`/adr/...`, `/modules/...`) paths in frontmatter path fields (`superseded_by`, in-bundle `sources[].resource`).
  - Never link outside `wiki/` (no `../../packages/...` or `file:` URIs).
- **Bind Layer 2 & 3 via `x-blueprint-*` (§4.1):**
  - `x-blueprint-seams`: repo-root-relative paths to public seams (`index.ts`, public adapters/clients, `app.ts` — never `internal/`, `*.test.*`, or `*.fake.*`).
  - `x-blueprint-oracles`: repo-root-relative paths to deterministic test/contract oracles (never `internal/`; in `strict` mode, `Module Spec` and `User Journey` oracles MUST live under `contracts/`).
  - `x-blueprint-config`: repo-root-relative paths to architectural config/tooling files (never `internal/`).
- **Zero `internal/` Leakage:** Never link or bind into `internal/`, never mention concrete `internal/` file paths in prose/inline code, and never mention `internal/` or private implementation mechanics in `wiki/modules/` or `wiki/journeys/`.

## 4. Active Domain Modeling & High-Bar ADRs

- **Glossary (`wiki/glossary.md`):** Challenge conflicting or overloaded terms early; write tight 1–2 sentence definitions and bold cross-references to other glossary terms. Avoid concurrent edits in parallel agent runs.
- **High-Bar ADRs (`wiki/adr/NNN-slug.md`):** Write an ADR only when a decision is **hard to reverse**, **surprising without context**, and the **result of a real trade-off**. Retire superseded ADRs or specs by setting `status: deprecated` and `superseded_by` — never delete them in an active project.

## 5. Spec-First Module Coverage & Pre-Merge Checklist

Validated mechanically by `.agents/skills/wiki-author/scripts/wiki-lint.ts` (`pnpm wiki:lint` / `pnpm wiki:lint:strict`):

- **Spec-first lifecycle:** `status: draft` module specs are allowed before code exists; `status: stable` module specs require matching code under `packages/domain/src/<name>`, `apps/api/src/modules/<name>`, or `apps/web/src/features/<name>` plus `x-blueprint-seams` and `x-blueprint-oracles`; `status: deprecated` module specs remain valid after retired code is deleted.
- **Non-blocking advisory warnings (§11.2):** `now >= stale_after` and `unverified` trust tiers emit `WARN` without failing CI.
- **Pre-merge sync:**
  1. Promote approved design specs to `wiki/designs/<slug>.md` and address `/spec-audit` findings.
  2. Update affected `wiki/` concepts (`modules/`, `journeys/`, `glossary.md`, `adr/`, `designs/`) with accurate `x-blueprint-*` bindings and `generated` timestamps.
  3. Update matching directory `index.md` files (no frontmatter) and `wiki/index.md` if top-level navigation changed.
  4. Run `pnpm wiki:lint:strict` and fix all reported errors (and review any warnings).
