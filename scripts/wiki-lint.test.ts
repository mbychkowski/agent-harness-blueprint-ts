import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { lintWiki } from "./wiki-lint.ts";

const tempDirs: string[] = [];

function createFixture(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "wiki-lint-test-"));
  tempDirs.push(root);
  for (const [relPath, content] of Object.entries(files)) {
    const fullPath = path.join(root, relPath);
    mkdirSync(path.dirname(fullPath), { recursive: true });
    writeFileSync(fullPath, content, "utf-8");
  }
  return root;
}

const BASE_WIKI: Record<string, string> = {
  "wiki/index.md": `---
okf_version: "0.3"
title: "Test Wiki"
description: "Test knowledge base."
license: "MIT"
---

# Test Wiki

- [Glossary](./glossary.md)
- [Modules](./modules/index.md)
- [Log](./log.md)
`,
  "wiki/glossary.md": `---
type: glossary
title: "Glossary"
description: "Shared terms."
tags:
  - glossary
status: stable
generated:
  by: antigravity/gemini
  at: "2026-12-09T00:00:00Z"
---

# Glossary

See [Health](./modules/health.md).
`,
  "wiki/modules/index.md": `# Modules

- [Health](./health.md)
`,
  "wiki/modules/health.md": `---
type: module
title: "Health"
description: "Health module contract."
tags:
  - module
status: stable
generated:
  by: process:seed
  at: "2026-12-09T00:00:00Z"
---

# Health

See [Glossary](../glossary.md).
`,
  "wiki/log.md": `# Log

## 2026-12-10

- Added widget module.

## 2026-12-09

- Initialized wiki.
`,
};

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe("lintWiki", () => {
  it("passes a valid wiki bundle with relative links and module coverage", () => {
    const root = createFixture({
      ...BASE_WIKI,
      "packages/domain/src/health/index.ts": "export const ok = true;\n",
    });
    expect(lintWiki({ rootDir: root, strict: true })).toEqual({
      errors: [],
      warnings: [],
    });
  });

  it("rejects banned competing doc files and directories", () => {
    const root = createFixture({
      ...BASE_WIKI,
      "GLOSSARY.md": "# Competing glossary\n",
      "docs/adr/0001-test.md": "# Competing ADR\n",
      "docs/designs/spec.md": "# Competing spec\n",
    });
    const { errors } = lintWiki({ rootDir: root });
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Banned competing doc file "GLOSSARY.md"'),
        expect.stringContaining('Banned competing docs directory "docs/adr"'),
        expect.stringContaining(
          'Banned competing docs directory "docs/designs"',
        ),
      ]),
    );
  });

  it("rejects duplicate YAML keys and unquoted okf_version", () => {
    const root = createFixture({
      ...BASE_WIKI,
      "wiki/index.md": `---
okf_version: 0.3
title: "Test Wiki"
description: "Test knowledge base."
license: "MIT"
---

# Test Wiki

- [Glossary](./glossary.md)
- [Modules](./modules/index.md)
- [Log](./log.md)
`,
      "wiki/modules/index.md": `# Modules

- [Health](./health.md)
- [Dup](./dup.md)
`,
      "wiki/modules/dup.md": `---
type: module
type: adr
title: "Dup"
description: "Duplicate key."
tags:
  - module
status: stable
generated:
  by: antigravity/gemini
  at: "2026-12-09T00:00:00Z"
---

# Dup
`,
    });
    const { errors } = lintWiki({ rootDir: root });
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('quoted string okf_version: "0.3"'),
        expect.stringContaining("Invalid YAML frontmatter"),
      ]),
    );
  });

  it("rejects invalid concept taxonomy, scalar tags, status, and timestamps", () => {
    const root = createFixture({
      ...BASE_WIKI,
      "wiki/modules/index.md": `# Modules

- [Health](./health.md)
- [Bad](./bad.md)
`,
      "wiki/modules/bad.md": `---
type: playbook
title: "Bad"
description: "Invalid fields."
tags: not-a-list
status: active
generated:
  by: bad actor
  at: "2026-12-09"
verified:
  - by: invalid actor
    at: "2026-02-31T00:00:00Z"
---

# Bad
`,
    });
    const { errors } = lintWiki({ rootDir: root });
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Invalid or missing type "playbook"'),
        expect.stringContaining("must be a non-empty YAML list of strings"),
        expect.stringContaining('Invalid or missing status "active"'),
        expect.stringContaining('Invalid "generated.by"'),
        expect.stringContaining('Invalid "generated.at"'),
        expect.stringContaining('Invalid "verified[0].by"'),
        expect.stringContaining('Invalid "verified[0].at"'),
      ]),
    );
  });

  it("rejects frontmatter in subdirectory indexes and log.md, and out-of-order log dates", () => {
    const root = createFixture({
      ...BASE_WIKI,
      "wiki/modules/index.md": `---
title: "Modules"
---

# Modules

- [Health](./health.md)
`,
      "wiki/log.md": `---
title: "Log"
---

# Log

## 2026-12-08

- Older first.

## 2026-12-09

- Newer second.
`,
    });
    const { errors } = lintWiki({ rootDir: root });
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Subdirectory index "wiki/modules/index.md"'),
        expect.stringContaining(
          '"wiki/log.md" must stay strictly frontmatter-free',
        ),
        expect.stringContaining("Out-of-order or duplicate date heading"),
      ]),
    );
  });

  it("resolves bundle-root body links against wiki/ and rejects broken or escaping links", () => {
    const root = createFixture({
      ...BASE_WIKI,
      "wiki/modules/health.md": `---
type: module
title: "Health"
description: "Health module contract."
tags:
  - module
status: stable
generated:
  by: antigravity/gemini
  at: "2026-12-09T00:00:00Z"
---

# Health

- [Absolute](/glossary.md)
- [Missing](../missing.md)
- [Broken Root](/missing-root.md)
- [Escape](../../README.md)
- [Root Escape](/../README.md)
`,
    });
    const { errors } = lintWiki({ rootDir: root });
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Broken link "../missing.md"'),
        expect.stringContaining('Broken link "/missing-root.md"'),
        expect.stringContaining(
          'Link "../../README.md" in "wiki/modules/health.md" escapes the wiki/ root directory.',
        ),
        expect.stringContaining(
          'Link "/../README.md" in "wiki/modules/health.md" escapes the wiki/ root directory.',
        ),
      ]),
    );
    expect(errors.some((err) => err.includes("/glossary.md"))).toBe(false);
  });

  it("requires valid superseded_by target when a concept is deprecated", () => {
    const root = createFixture({
      ...BASE_WIKI,
      "wiki/index.md": `---
okf_version: "0.3"
title: "Test Wiki"
description: "Test knowledge base."
license: "MIT"
---

# Test Wiki

- [Glossary](./glossary.md)
- [Modules](./modules/index.md)
- [ADRs](./adr/index.md)
- [Log](./log.md)
`,
      "wiki/adr/index.md": `# ADRs

- [001: Old](./001-old.md)
- [002: Bad target](./002-bad-target.md)
`,
      "wiki/adr/001-old.md": `---
type: adr
title: "001: Old"
description: "Old decision."
tags:
  - adr
status: deprecated
generated:
  by: antigravity/gemini
  at: "2026-12-09T00:00:00Z"
---

# Old
`,
      "wiki/adr/002-bad-target.md": `---
type: adr
title: "002: Bad target"
description: "Broken supersession."
tags:
  - adr
status: deprecated
superseded_by: /adr/999-missing.md
generated:
  by: antigravity/gemini
  at: "2026-12-09T00:00:00Z"
---

# Bad target
`,
    });
    const { errors } = lintWiki({ rootDir: root });
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining(
          'Deprecated concept "wiki/adr/001-old.md" must specify "superseded_by',
        ),
        expect.stringContaining(
          '"/adr/999-missing.md" in "wiki/adr/002-bad-target.md" does not exist',
        ),
      ]),
    );
  });

  it("reports missing module docs only in strict mode", () => {
    const root = createFixture({
      ...BASE_WIKI,
      "packages/domain/src/health/index.ts": "export const ok = true;\n",
      "apps/api/src/modules/billing/index.ts": "export const billing = {};\n",
    });
    expect(lintWiki({ rootDir: root, strict: false })).toEqual({
      errors: [],
      warnings: [],
    });
    expect(lintWiki({ rootDir: root, strict: true })).toEqual({
      errors: [
        'Missing wiki module doc "wiki/modules/billing.md" for apps/api/src/modules/billing.',
      ],
      warnings: [],
    });
  });

  // Regression group 1: inline triple-backtick code span at start of line
  it("does not treat inline triple-backtick code spans at line start as fenced code blocks", () => {
    const root = createFixture({
      ...BASE_WIKI,
      "wiki/modules/health.md": `---
type: module
title: "Health"
description: "Health module contract."
tags:
  - module
status: stable
generated:
  by: process:seed
  at: "2026-12-09T00:00:00Z"
---

# Health

\`\`\`inline code\`\`\` followed by [Broken](./missing-after-inline.md)
`,
    });
    const { errors } = lintWiki({ rootDir: root });
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Broken link "./missing-after-inline.md"'),
      ]),
    );
  });

  // Regression group 2: mismatched multi-backtick spans and stray backticks across paragraphs
  it("keeps mismatched backticks and cross-paragraph stray backticks from swallowing broken links", () => {
    const root = createFixture({
      ...BASE_WIKI,
      "wiki/modules/health.md": `---
type: module
title: "Health"
description: "Health module contract."
tags:
  - module
status: stable
generated:
  by: process:seed
  at: "2026-12-09T00:00:00Z"
---

# Health

Mismatched \`\`span\` before [Broken One](./missing-one.md).

Stray \`backtick in first paragraph.

Paragraph with [Broken Two](./missing-two.md).

Another stray \`backtick in third paragraph.

\`\`\`ts
// Valid fenced block should still be ignored: [Ignored](./not-checked.md)
\`\`\`
`,
    });
    const { errors } = lintWiki({ rootDir: root });
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Broken link "./missing-one.md"'),
        expect.stringContaining('Broken link "./missing-two.md"'),
      ]),
    );
    expect(errors.some((err) => err.includes("./not-checked.md"))).toBe(false);
  });

  // Regression group 3: reference-style links, directory link targets, and symlinks
  it("rejects reference-style link definitions, directory link targets, and symlinks inside wiki/", () => {
    const root = createFixture({
      ...BASE_WIKI,
      "wiki/modules/health.md": `---
type: module
title: "Health"
description: "Health module contract."
tags:
  - module
status: stable
generated:
  by: process:seed
  at: "2026-12-09T00:00:00Z"
---

# Health

See [Glossary][g] and [Modules Dir](../modules).

[g]: ../glossary.md
`,
    });
    symlinkSync(
      path.join(root, "wiki", "glossary.md"),
      path.join(root, "wiki", "symlink-glossary.md"),
    );

    const { errors } = lintWiki({ rootDir: root });
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining("Reference-style link definitions"),
        expect.stringContaining('Broken link "../modules"'),
        expect.stringContaining(
          'Symlink "wiki/symlink-glossary.md" is not allowed inside wiki/.',
        ),
      ]),
    );
  });

  // Regression group 4: superseded_by on non-deprecated concepts and self-supersession
  it("rejects superseded_by on non-deprecated concepts and self-supersession", () => {
    const root = createFixture({
      ...BASE_WIKI,
      "wiki/index.md": `---
okf_version: "0.3"
title: "Test Wiki"
description: "Test knowledge base."
license: "MIT"
---

# Test Wiki

- [Glossary](./glossary.md)
- [Modules](./modules/index.md)
- [ADRs](./adr/index.md)
- [Log](./log.md)
`,
      "wiki/adr/index.md": `# ADRs

- [001: Stable With Superseded](./001-stable.md)
- [002: Self Superseded](./002-self.md)
`,
      "wiki/adr/001-stable.md": `---
type: adr
title: "001: Stable"
description: "Still active."
tags:
  - adr
status: stable
superseded_by: /adr/002-self.md
generated:
  by: antigravity/gemini
  at: "2026-12-09T00:00:00Z"
---

# Stable
`,
      "wiki/adr/002-self.md": `---
type: adr
title: "002: Self"
description: "Self-superseded."
tags:
  - adr
status: deprecated
superseded_by: /adr/002-self.md
generated:
  by: antigravity/gemini
  at: "2026-12-09T00:00:00Z"
---

# Self
`,
    });
    const { errors } = lintWiki({ rootDir: root });
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining(
          '"superseded_by" in "wiki/adr/001-stable.md" is only allowed when status is "deprecated".',
        ),
        expect.stringContaining(
          '"superseded_by" in "wiki/adr/002-self.md" cannot reference itself.',
        ),
      ]),
    );
  });

  // Regression group 5: strict RFC 3339 UTC bounds and fractional-second numeric ordering
  it("rejects 24:00:00Z, :60, and non-UTC timestamps, and orders fractional seconds numerically", () => {
    const root = createFixture({
      ...BASE_WIKI,
      "wiki/modules/index.md": `# Modules

- [Health](./health.md)
- [Bad Times](./bad-times.md)
`,
      "wiki/modules/bad-times.md": `---
type: module
title: "Bad Times"
description: "Invalid timestamps."
tags:
  - module
status: stable
generated:
  by: antigravity/gemini
  at: "2026-12-09T24:00:00Z"
verified:
  - by: human:alice
    at: "2026-12-09T23:59:60Z"
  - by: human:bob
    at: "2026-12-09T12:00:00+00:00"
---

# Bad Times
`,
      "wiki/modules/health.md": `---
type: module
title: "Health"
description: "Fractional second ordering."
tags:
  - module
status: stable
generated:
  by: antigravity/gemini
  at: "2026-12-09T00:00:00.500Z"
verified:
  - by: human:alice
    at: "2026-12-09T00:00:00Z"
---

# Health
`,
    });
    const { errors, warnings } = lintWiki({ rootDir: root });
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining(
          'Invalid "generated.at" in "wiki/modules/bad-times.md"',
        ),
        expect.stringContaining(
          'Invalid "verified[0].at" in "wiki/modules/bad-times.md"',
        ),
        expect.stringContaining(
          'Invalid "verified[1].at" in "wiki/modules/bad-times.md"',
        ),
      ]),
    );
    expect(warnings).toEqual([
      expect.stringContaining('Stale verification in "wiki/modules/health.md"'),
    ]);
  });

  // Regression group 6: empty/missing root wiki/log.md and nested log.md
  it("requires root wiki/log.md with at least one date heading and does not treat nested log.md as root log", () => {
    const missingLogFiles = { ...BASE_WIKI };
    delete missingLogFiles["wiki/log.md"];
    missingLogFiles["wiki/index.md"] = `---
okf_version: "0.3"
title: "Test Wiki"
description: "Test knowledge base."
license: "MIT"
---

# Test Wiki

- [Glossary](./glossary.md)
- [Modules](./modules/index.md)
`;
    const missingRoot = createFixture(missingLogFiles);
    expect(lintWiki({ rootDir: missingRoot }).errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Missing required root log "wiki/log.md".'),
      ]),
    );

    const emptyAndNestedRoot = createFixture({
      ...BASE_WIKI,
      "wiki/index.md": `---
okf_version: "0.3"
title: "Test Wiki"
description: "Test knowledge base."
license: "MIT"
---

# Test Wiki

- [Glossary](./glossary.md)
- [Modules](./modules/index.md)
- [Domain](./domain/index.md)
- [Log](./log.md)
`,
      "wiki/log.md": "# Log\n\nNo date headings yet.\n",
      "wiki/domain/index.md": "# Domain\n\n- [Log Concept](./log.md)\n",
      "wiki/domain/log.md": "# Not a root log\n\n## 2026-12-10\n\n- Entry.\n",
    });
    const { errors } = lintWiki({ rootDir: emptyAndNestedRoot });
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining(
          '"wiki/log.md" must contain at least one "## YYYY-MM-DD" date heading.',
        ),
        expect.stringContaining(
          'Missing YAML frontmatter in "wiki/domain/log.md".',
        ),
      ]),
    );
  });

  // Regression group 7: recursive parent-index reachability
  it("enforces recursive parent-index.md reachability and allows nested domain directories when linked", () => {
    const brokenRoot = createFixture({
      ...BASE_WIKI,
      "wiki/modules/orphan.md": `---
type: module
title: "Orphan"
description: "Not linked from modules/index.md."
tags:
  - module
status: stable
generated:
  by: process:seed
  at: "2026-12-09T00:00:00Z"
---

# Orphan
`,
      "wiki/domain/billing/invoice.md": `---
type: domain-concept
title: "Invoice"
description: "Billing invoice concept."
tags:
  - billing
status: stable
generated:
  by: process:seed
  at: "2026-12-09T00:00:00Z"
---

# Invoice
`,
    });
    const brokenResult = lintWiki({ rootDir: brokenRoot });
    expect(brokenResult.errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining(
          'Unlinked file "wiki/modules/orphan.md" must be linked from "wiki/modules/index.md".',
        ),
        expect.stringContaining(
          'Missing required directory index "wiki/domain/index.md".',
        ),
        expect.stringContaining(
          'Missing required directory index "wiki/domain/billing/index.md".',
        ),
      ]),
    );

    const validNestedRoot = createFixture({
      ...BASE_WIKI,
      "wiki/index.md": `---
okf_version: "0.3"
title: "Test Wiki"
description: "Test knowledge base."
license: "MIT"
---

# Test Wiki

- [Glossary](./glossary.md)
- [Modules](./modules/index.md)
- [Domain](./domain/index.md)
- [Log](./log.md)
`,
      "wiki/domain/index.md": `# Domain

- [Billing](./billing/index.md)
`,
      "wiki/domain/billing/index.md": `# Billing

- [Invoice](./invoice.md)
`,
      "wiki/domain/billing/invoice.md": `---
type: domain-concept
title: "Invoice"
description: "Billing invoice concept."
tags:
  - billing
status: stable
generated:
  by: process:seed
  at: "2026-12-09T00:00:00Z"
---

# Invoice
`,
    });
    expect(lintWiki({ rootDir: validNestedRoot })).toEqual({
      errors: [],
      warnings: [],
    });
  });

  // Regression group 8: bidirectional type <-> path mapping, ADR naming, domain-concept placement, required tags
  it("enforces bidirectional type-to-path mapping, ADR filenames, and required tags", () => {
    const root = createFixture({
      ...BASE_WIKI,
      "wiki/index.md": `---
okf_version: "0.3"
title: "Test Wiki"
description: "Test knowledge base."
license: "MIT"
---

# Test Wiki

- [Glossary](./glossary.md)
- [Modules](./modules/index.md)
- [ADRs](./adr/index.md)
- [Domain](./domain/index.md)
- [Log](./log.md)
`,
      "wiki/adr/index.md": `# ADRs

- [Bad Name](./bad-name.md)
`,
      "wiki/adr/bad-name.md": `---
type: adr
title: "Bad Name"
description: "Missing numeric prefix."
tags:
  - adr
status: stable
generated:
  by: process:seed
  at: "2026-12-09T00:00:00Z"
---

# Bad Name
`,
      "wiki/domain/index.md": `# Domain

- [Misplaced ADR](./misplaced-adr.md)
- [No Tags](./no-tags.md)
`,
      "wiki/domain/misplaced-adr.md": `---
type: adr
title: "Misplaced ADR"
description: "Wrong directory for ADR."
tags:
  - adr
status: stable
generated:
  by: process:seed
  at: "2026-12-09T00:00:00Z"
---

# Misplaced ADR
`,
      "wiki/domain/no-tags.md": `---
type: domain-concept
title: "No Tags"
description: "Missing tags field."
status: stable
generated:
  by: process:seed
  at: "2026-12-09T00:00:00Z"
---

# No Tags
`,
      "wiki/modules/health.md": `---
type: domain-concept
title: "Health"
description: "Wrong type for modules/."
tags:
  - module
status: stable
generated:
  by: process:seed
  at: "2026-12-09T00:00:00Z"
---

# Health
`,
    });
    const { errors } = lintWiki({ rootDir: root });
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Invalid ADR filename "wiki/adr/bad-name.md"'),
        expect.stringContaining(
          'Type "adr" does not match path "wiki/domain/misplaced-adr.md" (expected type "domain-concept").',
        ),
        expect.stringContaining(
          '"tags" in "wiki/domain/no-tags.md" must be a non-empty YAML list of strings.',
        ),
        expect.stringContaining(
          'Type "domain-concept" does not match path "wiki/modules/health.md" (expected type "module").',
        ),
      ]),
    );
  });

  // Regression group 9: strict-mode reverse module coverage
  it("flags stale non-deprecated module docs in strict mode and passes once deleted or deprecated", () => {
    const staleRoot = createFixture({
      ...BASE_WIKI,
      "packages/domain/src/health/index.ts": "export const ok = true;\n",
      "wiki/modules/index.md": `# Modules

- [Health](./health.md)
- [Old Stable](./old-stable.md)
- [Old Draft](./old-draft.md)
`,
      "wiki/modules/old-stable.md": `---
type: module
title: "Old Stable"
description: "Deleted module still marked stable."
tags:
  - module
status: stable
generated:
  by: process:seed
  at: "2026-12-09T00:00:00Z"
---

# Old Stable
`,
      "wiki/modules/old-draft.md": `---
type: module
title: "Old Draft"
description: "Deleted module still marked draft."
tags:
  - module
status: draft
generated:
  by: process:seed
  at: "2026-12-09T00:00:00Z"
---

# Old Draft
`,
    });
    const staleResult = lintWiki({ rootDir: staleRoot, strict: true });
    expect(staleResult.errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining(
          'Stale wiki module doc "wiki/modules/old-stable.md"',
        ),
        expect.stringContaining(
          'Stale wiki module doc "wiki/modules/old-draft.md"',
        ),
      ]),
    );

    const deprecatedRoot = createFixture({
      ...BASE_WIKI,
      "packages/domain/src/health/index.ts": "export const ok = true;\n",
      "wiki/modules/index.md": `# Modules

- [Health](./health.md)
- [Old Retired](./old-retired.md)
`,
      "wiki/modules/old-retired.md": `---
type: module
title: "Old Retired"
description: "Retired module superseded by health."
tags:
  - module
status: deprecated
superseded_by: /modules/health.md
generated:
  by: process:seed
  at: "2026-12-09T00:00:00Z"
---

# Old Retired
`,
    });
    expect(lintWiki({ rootDir: deprecatedRoot, strict: true })).toEqual({
      errors: [],
      warnings: [],
    });
  });

  // Regression group 10: stale verification warnings (non-blocking, zero errors)
  it("emits non-blocking warnings when generated.at is newer than latest verified.at", () => {
    const staleVerifiedRoot = createFixture({
      ...BASE_WIKI,
      "wiki/modules/health.md": `---
type: module
title: "Health"
description: "Edited after human verification."
tags:
  - module
status: stable
generated:
  by: antigravity/gemini
  at: "2026-12-10T12:00:00Z"
verified:
  - by: human:alice
    at: "2026-12-09T12:00:00Z"
  - by: human:bob
    at: "2026-12-10T11:59:59Z"
---

# Health
`,
    });
    const staleResult = lintWiki({ rootDir: staleVerifiedRoot });
    expect(staleResult.errors).toEqual([]);
    expect(staleResult.warnings).toEqual([
      expect.stringContaining('Stale verification in "wiki/modules/health.md"'),
    ]);

    const freshVerifiedRoot = createFixture({
      ...BASE_WIKI,
      "wiki/modules/health.md": `---
type: module
title: "Health"
description: "Human verified after generation."
tags:
  - module
status: stable
generated:
  by: antigravity/gemini
  at: "2026-12-10T12:00:00Z"
verified:
  - by: human:alice
    at: "2026-12-09T12:00:00Z"
  - by: human:bob
    at: "2026-12-10T12:00:00.500Z"
---

# Health
`,
    });
    expect(lintWiki({ rootDir: freshVerifiedRoot })).toEqual({
      errors: [],
      warnings: [],
    });
  });
});
