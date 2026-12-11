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
  it("passes on valid wiki links, repo source links, heading anchors, and ignores code blocks", () => {
    const root = createFixture({
      "packages/domain/src/health/index.ts": "export {};\n",
      "wiki/index.md": [
        "# Wiki",
        "- [Glossary](./glossary.md#healthstatus)",
        "- [Source](../packages/domain/src/health/index.ts)",
        "- [Same File](#wiki)",
        "- [External](https://example.com/docs)",
        "- Inline code `[Broken](./missing.md)` is ignored",
        "```md",
        "[Also Ignored](./does-not-exist.md)",
        "```",
      ].join("\n"),
      "wiki/glossary.md": "# Glossary\n\n## HealthStatus\n\nSnapshot.\n",
    });

    expect(lintWiki(root)).toEqual([]);
  });

  it("rejects broken links, broken anchors, root-relative paths, and links escaping repo root", () => {
    const root = createFixture({
      "wiki/index.md": [
        "- [Broken](./nope.md)",
        "- [Bad Anchor](./glossary.md#does-not-exist)",
        "- [Bad Local Anchor](#missing-heading)",
        "- [Root Relative](/glossary.md)",
        "- [Escape Repo](../../outside.md)",
      ].join("\n"),
      "wiki/glossary.md": "# Glossary\n",
    });

    expect(lintWiki(root)).toEqual([
      "wiki/index.md: broken link './nope.md'",
      "wiki/index.md: broken anchor './glossary.md#does-not-exist'",
      "wiki/index.md: broken anchor '#missing-heading'",
      "wiki/index.md: use file-relative link instead of '/glossary.md'",
      "wiki/index.md: link '../../outside.md' escapes repository root",
    ]);
  });

  it("enforces module coverage, non-empty docs, orphan detection, and index links in strict mode", () => {
    const root = createFixture({
      "wiki/index.md": "# Wiki\n",
      "wiki/modules/index.md": "# Modules\n\n- [Health](./health.md)\n",
      "wiki/modules/health.md": "# Health\n\nPublic contract.\n",
      "wiki/modules/empty.md": "# Empty\n",
      "wiki/modules/stale.md": "# Stale\n\nNo code module left.\n",
      "wiki/modules/retired.md":
        "# Retired\n\n- **Status:** Deprecated\n\nReplaced.\n",
      "wiki/adr/index.md": "# ADRs\n",
      "wiki/adr/001-decision.md": "# 001\n\nDecision.\n",
      "packages/domain/src/health/index.ts": "export {};\n",
      "packages/domain/src/empty/index.ts": "export {};\n",
      "apps/api/src/modules/billing/index.ts": "export {};\n",
    });

    expect(lintWiki(root)).toEqual([]);
    expect(lintWiki(root, { strict: true })).toEqual([
      "wiki/modules/billing.md: missing doc for module 'billing'",
      "wiki/modules/empty.md: module doc must contain a heading and body content",
      "wiki/modules/stale.md: orphaned doc (no matching code module 'stale')",
      "wiki/modules/index.md: missing link to './empty.md'",
      "wiki/modules/index.md: missing link to './retired.md'",
      "wiki/modules/index.md: missing link to './stale.md'",
      "wiki/adr/index.md: missing link to './001-decision.md'",
    ]);
  });
});
