import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { lintWiki } from "./wiki-lint.ts";

const tempDirs: string[] = [];

function createFixture(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "wiki-lint-"));
  tempDirs.push(root);
  for (const [relPath, content] of Object.entries(files)) {
    const fullPath = path.join(root, relPath);
    mkdirSync(path.dirname(fullPath), { recursive: true });
    writeFileSync(fullPath, content, "utf8");
  }
  return root;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("wiki-lint", () => {
  it("passes on valid relative links and ignores external URLs and code examples", () => {
    const root = createFixture({
      "wiki/index.md": [
        "# Wiki",
        "- [Glossary](./glossary.md#health-status)",
        "- [External](https://example.com/docs)",
        "- Inline code `[Broken](./missing.md)` is ignored",
        "```md",
        "[Also Ignored](./does-not-exist.md)",
        "```",
      ].join("\n"),
      "wiki/glossary.md": "# Glossary\n",
    });

    expect(lintWiki(root)).toEqual([]);
  });

  it("rejects broken links, root-relative paths, and links escaping wiki/", () => {
    const root = createFixture({
      "README.md": "# Root\n",
      "wiki/index.md": [
        "- [Broken](./nope.md)",
        "- [Root Relative](/glossary.md)",
        "- [Escape](../README.md)",
      ].join("\n"),
      "wiki/glossary.md": "# Glossary\n",
    });

    expect(lintWiki(root)).toEqual([
      "wiki/index.md: broken link './nope.md'",
      "wiki/index.md: use file-relative link instead of '/glossary.md'",
      "wiki/index.md: link '../README.md' escapes wiki/ directory",
    ]);
  });

  it("enforces module-to-wiki coverage in strict mode only", () => {
    const root = createFixture({
      "wiki/index.md": "# Wiki\n",
      "wiki/modules/health.md": "# Health\n",
      "packages/domain/src/health/index.ts": "export {};\n",
      "apps/api/src/modules/billing/index.ts": "export {};\n",
    });

    expect(lintWiki(root)).toEqual([]);
    expect(lintWiki(root, { strict: true })).toEqual([
      "wiki/modules/billing.md: missing doc for module 'billing'",
    ]);
  });
});
