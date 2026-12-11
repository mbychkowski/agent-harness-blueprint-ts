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
| `wiki/designs/` | Promoted design specs (`<slug>.md`) + `index.md`. |

## 2. Active Domain Modeling (`wiki/glossary.md`)

- **Challenge drift:** When a prompt, spec, or code uses a term that conflicts with `wiki/glossary.md` (or uses fuzzy overloaded words like "account" or "item"), surface the ambiguity and pick one canonical term.
- **Be opinionated and tight:** Write 1–2 sentence definitions focused on what the concept *is* in this workspace. Bold references to other glossary terms and list rejected synonyms under `_Avoid_:`.
- **Avoid concurrent edits:** When running parallel agents, do not edit `wiki/glossary.md` or `wiki/index.md` concurrently — collect proposed changes into one pre-merge pass.

## 3. High-Bar ADRs (`wiki/adr/NNN-slug.md`)

Write an ADR (3-digit sequential prefix, e.g. `003-postgres-write-model.md`) **only when all three are true**:
1. **Hard to reverse** — meaningful cost to change later.
2. **Surprising without context** — a future reader will ask *"why did they do it this way?"*
3. **Result of a real trade-off** — genuine alternatives existed and one was chosen for specific reasons.

Keep ADRs concise: `## Context` and `## Decision` (add `## Considered Options` or `## Consequences` only when non-obvious).

**Retiring an ADR or design spec:** Never delete the file. Mark it `Deprecated` with a relative link to its superseding doc, explain why in the body, and update the section `index.md`.

## 4. Links & Module Coverage (Mechanically Checked)

This skill bundles a zero-dependency validator at `.agents/skills/wiki-author/scripts/wiki-lint.ts` (`pnpm wiki:lint` / `pnpm wiki:lint:strict`):

- **File-relative links & `#heading` anchors:** Use **file-relative Markdown links** both within `wiki/` (`./modules/health.md`, `../glossary.md#module-seam`) and to real repository source files (`../../packages/domain/src/health/index.ts`) so `wiki-lint` catches broken paths and heading anchors on refactors. Never use `/`-prefixed links or links escaping the repository root.
- **Module docs (`wiki/modules/<name>.md`):** Every top-level module directory under `packages/domain/src/<name>`, `apps/api/src/modules/<name>`, and `apps/web/src/features/<name>` must have a non-empty `wiki/modules/<name>.md` linked from `wiki/modules/index.md`, and every non-deprecated doc in `wiki/modules/` must match an existing module (checked by `pnpm wiki:lint:strict`).
- **Deleted vs. replaced modules:** When a code module is deleted without replacement, delete `wiki/modules/<name>.md` and remove its link from `wiki/modules/index.md`. When a module is replaced or split, mark it `Status: Deprecated` with a link to the replacement.

## 5. Pre-Merge Sync Checklist

1. Promote approved design specs to `wiki/designs/<slug>.md`, and address any doc gaps surfaced by `/spec-audit`.
2. Create or update affected docs (`modules/`, `glossary.md`, `adr/`, `designs/`) using file-relative links (including links to real source files).
3. Update the matching directory `index.md` (and `wiki/index.md` if top-level navigation changed).
4. Run `pnpm wiki:lint:strict` and fix any reported broken links, broken anchors, missing/empty/orphaned module docs, or missing index links.
