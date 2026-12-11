---
name: wiki-author
description: Update and validate the wiki/ knowledge base, introduce or refine ubiquitous domain concepts in wiki/glossary.md, write or deprecate ADRs in wiki/adr/, document or retire modules in wiki/modules/, and promote specs to wiki/designs/. Use when creating, editing, or retiring any file under wiki/, or when introducing, clarifying, or renaming domain concepts.
---

# Wiki Authoring & Domain Modeling

*Distilled for this workspace from concepts in `mattpocock/skills` (`domain-modeling`, MIT) and Open Knowledge Format v0.3 (`open-knowledge-format`, Apache-2.0).*

Maintain `wiki/` as the single source of truth for ubiquitous language, durable architectural decisions, module contracts, and promoted design specs. Never create competing doc trees (`GLOSSARY.md`, `GLOSSARY-MAP.md`, `CONTEXT.md`, `CONTEXT-MAP.md`, `docs/adr/`, `docs/designs/`).

## 1. Bundle Structure & Frontmatter Contract

| Path | Frontmatter | Rules |
|---|---|---|
| `wiki/index.md` | **Required** | Must include `okf_version: "0.3"` (quoted), `title`, one-sentence `description`, and `license`. |
| `wiki/*/index.md` | **Forbidden** | Navigation entries only (`- [Title](./file.md) — one-line summary`). |
| `wiki/log.md` | **Forbidden** | Reverse-chronological `## YYYY-MM-DD` headings (newest date first). |
| Concept files (`wiki/**/*.md`) | **Required** | Must declare `type`, `title`, one-sentence `description`, `tags` (YAML list), `status`, and `generated`. |

### Required Concept Fields

- **`type:`** Strictly one of: `glossary`, `domain-concept`, `adr`, `module`, `design-spec`.
- **`status:`** Strictly one of: `draft`, `stable`, `deprecated`.
- **`generated:`** Set `by: "<tool>/<model>"` (e.g. `antigravity/gemini`) and `at: "<RFC 3339 UTC timestamp>"` (e.g. `"2026-12-09T23:00:00Z"`). Update `generated.at` only when meaning changes (not formatting/link fixes).
- **`verified:`** **Never self-attest `verified:`**. Preserve any existing `verified:` entries untouched when editing a file (note in your report if a change invalidates an earlier human verification).

## 2. Active Domain Modeling (`wiki/glossary.md`)

- **Challenge drift:** When a prompt, spec, or code uses a term that conflicts with `wiki/glossary.md` (or uses fuzzy overloaded words like "account" or "item"), surface the ambiguity and pick one canonical term.
- **Be opinionated and tight:** Write 1–2 sentence definitions focused on what the concept *is* in this workspace. Bold references to other glossary terms and list rejected synonyms under `_Avoid_:`.
- **Single-writer discipline:** During parallel or multi-agent work, do not edit `wiki/glossary.md`, `wiki/index.md`, or `wiki/log.md` concurrently—collect proposed changes for one pre-merge pass.

## 3. High-Bar ADRs (`wiki/adr/NNN-slug.md`)

Write an ADR (3-digit sequential prefix, e.g. `002-postgres-write-model.md`) **only when all three are true**:
1. **Hard to reverse** — meaningful cost to change later.
2. **Surprising without context** — a future reader will ask *"why did they do it this way?"*
3. **Result of a real trade-off** — genuine alternatives existed and one was chosen for specific reasons.

Keep ADRs concise: `## Context` and `## Decision` (add `## Considered Options` or `## Consequences` only when non-obvious).

**Retiring an ADR or design spec:** Never delete the file. Keep its history, set `status: deprecated`, add `superseded_by: /adr/<NNN-new-slug>.md` (or `/designs/<new-slug>.md`), explain why in the body, and log it in `wiki/log.md`.

## 4. Links, Paths & Module Coverage

- **Body links:** Always use **file-relative Markdown links** (`./modules/health.md`, `../glossary.md#module-seam`, `../log.md`) so links work on GitHub and in IDEs. Never link outside `wiki/` from inside `wiki/`.
- **Frontmatter path fields (`superseded_by`):** Use bundle-root `/`-prefixed paths (e.g. `/adr/002-new-decision.md`).
- **Module docs (`wiki/modules/<name>.md`):** Every top-level module directory under `packages/domain/src/<name>`, `apps/api/src/modules/<name>`, and `apps/web/src/features/<name>` must have a matching `wiki/modules/<name>.md` (`type: module`).
- **Lifecycle for deleted vs. replaced modules:** When a code module is deleted without replacement, delete `wiki/modules/<name>.md` (removing its link from `wiki/modules/index.md`, logging the removal in `wiki/log.md`, and recording substantive retirement decisions in an ADR). When a module is replaced or split—just like retiring an ADR or design spec—keep the file, set `status: deprecated`, and set `superseded_by:` (e.g. `/modules/<new>.md`, `/adr/<NNN>-<slug>.md`, or `/designs/<new-slug>.md`).

## 5. Single-Writer Sync Checklist

1. Promote approved Tier-3 specs from `.egm/<slug>.md` to `wiki/designs/<slug>.md` (`type: design-spec`, `status: stable`), and sync any documentation gaps surfaced by `/spec-audit`.
2. Create or update affected concept files (`modules/`, `glossary.md`, `adr/`, `designs/`) with valid frontmatter and file-relative links.
3. Update the matching directory `index.md` (and root `wiki/index.md` if top-level navigation changed).
4. Prepend a concise entry under today's `## YYYY-MM-DD` heading in `wiki/log.md`.
5. Run `pnpm wiki:lint:strict`, fix every reported error before finishing, and surface any stale-verification warnings (`generated.at > verified.at`) in the PR or closeout summary.
