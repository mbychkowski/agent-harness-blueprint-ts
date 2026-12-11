---
name: wiki-author
description: Update and validate the wiki/ knowledge base, introduce or refine ubiquitous domain concepts in wiki/glossary.md, write or deprecate ADRs in wiki/adr/, document or retire modules in wiki/modules/, and promote specs to wiki/designs/. Use when creating, editing, or retiring any file under wiki/, or when introducing, clarifying, or renaming domain concepts.
---

# Wiki Authoring & Domain Modeling

Maintain `wiki/` as the single source of truth for ubiquitous language, durable architectural decisions, module contracts, and promoted design specs. Never create competing doc trees (`GLOSSARY.md`, `CONTEXT.md`, `docs/adr/`, `docs/designs/`).

## 1. Bundle Structure

| Path | Purpose |
|---|---|
| `wiki/index.md` | Root progressive-disclosure entrypoint linking top-level sections. |
| `wiki/glossary.md` | Ubiquitous domain vocabulary (canonical names and tight definitions). |
| `wiki/adr/` | Numbered Architecture Decision Records (`NNN-slug.md`) + `index.md`. |
| `wiki/modules/` | Public module contracts (`<name>.md`) + `index.md`. |
| `wiki/designs/` | Promoted Tier-3 design specs (`<slug>.md`) + `index.md`. |
| `wiki/log.md` | Reverse-chronological `## YYYY-MM-DD` change log (newest date first). |

## 2. Active Domain Modeling (`wiki/glossary.md`)

- **Challenge drift:** When a prompt, spec, or code uses a term that conflicts with `wiki/glossary.md` (or uses fuzzy overloaded words like "account" or "item"), surface the ambiguity and pick one canonical term.
- **Be opinionated and tight:** Write 1–2 sentence definitions focused on what the concept *is* in this workspace. Bold references to other glossary terms and list rejected synonyms under `_Avoid_:`.
- **Single-writer discipline:** During parallel or multi-agent work, do not edit `wiki/glossary.md`, `wiki/index.md`, or `wiki/log.md` concurrently — collect proposed changes for one pre-merge pass.

## 3. High-Bar ADRs (`wiki/adr/NNN-slug.md`)

Write an ADR (3-digit sequential prefix, e.g. `002-postgres-write-model.md`) **only when all three are true**:
1. **Hard to reverse** — meaningful cost to change later.
2. **Surprising without context** — a future reader will ask *"why did they do it this way?"*
3. **Result of a real trade-off** — genuine alternatives existed and one was chosen for specific reasons.

Keep ADRs concise: `## Context` and `## Decision` (add `## Considered Options` or `## Consequences` only when non-obvious).

**Retiring an ADR or design spec:** Never delete the file. Mark it `Deprecated` with a relative link to its superseding doc, explain why in the body, update the section `index.md`, and log it in `wiki/log.md`.

## 4. Links & Module Coverage (Mechanically Checked)

This skill bundles a zero-dependency validator at `.agents/skills/wiki-author/scripts/wiki-lint.ts` (`pnpm wiki:lint` / `pnpm wiki:lint:strict`):

- **File-relative links only:** Always use **file-relative Markdown links** (`./modules/health.md`, `../glossary.md#module-seam`, `../log.md`) so links work on GitHub and in IDEs. Never use `/`-prefixed links or links escaping `wiki/`.
- **Module docs (`wiki/modules/<name>.md`):** Every top-level module directory under `packages/domain/src/<name>`, `apps/api/src/modules/<name>`, and `apps/web/src/features/<name>` must have a matching `wiki/modules/<name>.md` (checked by `pnpm wiki:lint:strict`).
- **Deleted vs. replaced modules:** When a code module is deleted without replacement, delete `wiki/modules/<name>.md` and remove its link from `wiki/modules/index.md`. When a module is replaced or split, mark it deprecated with a link to the replacement and log it in `wiki/log.md`.

## 5. Single-Writer Sync Checklist

1. Promote approved Tier-3 specs from `.egm/<slug>.md` to `wiki/designs/<slug>.md`, and sync any documentation gaps surfaced by `/spec-audit`.
2. Create or update affected docs (`modules/`, `glossary.md`, `adr/`, `designs/`) using file-relative links.
3. Update the matching directory `index.md` (and `wiki/index.md` if top-level navigation changed).
4. Prepend a concise entry under today's `## YYYY-MM-DD` heading in `wiki/log.md`.
5. Run `pnpm wiki:lint:strict` and fix any reported broken links or missing module docs.
