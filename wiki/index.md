---
okf_version: "0.3"
title: "Agent Harness Blueprint Knowledge Base"
description: "Canonical OKF v0.3 wiki covering ubiquitous domain terms, architecture decision records, deep module contracts, and promoted Tier-3 design specs."
license: "MIT"
---

# Agent Harness Blueprint Knowledge Base

Start here for progressive disclosure of repository architecture, ubiquitous language, and promoted design specifications.

## Concept Taxonomy (`type:`)

Every concept file in `wiki/` declares one of these `type:` values:

- `glossary` — Ubiquitous domain vocabulary (`./glossary.md`)
- `domain-concept` — Focused domain invariants and bounded-context rules
- `adr` — Numbered Architecture Decision Records (`./adr/index.md`)
- `module` — Deep module contracts and public seams (`./modules/index.md`)
- `design-spec` — Promoted Tier-3 design specifications from plain Markdown or optional EGM drafts (`./designs/index.md`)

## Navigation

- [Ubiquitous Glossary](./glossary.md) — Core domain terms (`HealthStatus`, `Module Seam`, `Adapter Fake`)
- [Architecture Decision Records](./adr/index.md) — Durable structural decisions and supersession chains
- [Modules](./modules/index.md) — Public contracts for domain packages, API modules, and web features
- [Design Specs](./designs/index.md) — Approved Tier-3 design specs promoted from `.egm/` (plain Markdown or optional EGM)
- [Change Log](./log.md) — Reverse-chronological record of knowledge updates
