import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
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
- [Health](./modules/health.md)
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
    expect(lintWiki({ rootDir: root, strict: true })).toEqual([]);
  });

  it("rejects banned competing doc files and directories", () => {
    const root = createFixture({
      ...BASE_WIKI,
      "GLOSSARY.md": "# Competing glossary\n",
      "docs/adr/0001-test.md": "# Competing ADR\n",
      "docs/designs/spec.md": "# Competing spec\n",
    });
    const errors = lintWiki({ rootDir: root });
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
`,
      "wiki/modules/dup.md": `---
type: module
type: adr
title: "Dup"
description: "Duplicate key."
status: stable
generated:
  by: antigravity/gemini
  at: "2026-12-09T00:00:00Z"
---

# Dup
`,
    });
    const errors = lintWiki({ rootDir: root });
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
    const errors = lintWiki({ rootDir: root });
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
    const errors = lintWiki({ rootDir: root });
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

  it("rejects bundle-root body links, broken links, and links escaping wiki/", () => {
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
- [Escape](../../README.md)
`,
    });
    const errors = lintWiki({ rootDir: root });
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining(
          'Use file-relative links instead of bundle-root "/glossary.md"',
        ),
        expect.stringContaining('Broken link "../missing.md"'),
        expect.stringContaining("escapes the wiki/ root directory"),
      ]),
    );
  });

  it("requires valid superseded_by target when a concept is deprecated", () => {
    const root = createFixture({
      ...BASE_WIKI,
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
    const errors = lintWiki({ rootDir: root });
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
      "apps/api/src/modules/billing/index.ts": "export const billing = {};\n",
    });
    expect(lintWiki({ rootDir: root, strict: false })).toEqual([]);
    expect(lintWiki({ rootDir: root, strict: true })).toEqual([
      'Missing wiki module doc "wiki/modules/billing.md" for apps/api/src/modules/billing.',
    ]);
  });
});
