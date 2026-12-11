import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const DOMAIN_DIR = path.join(REPO_ROOT, "packages", "domain");
const ALLOWED_RUNTIME_DEPS = new Set(["zod"]);
const NODE_PROTOCOL_IMPORT =
  /(?:from\s+["']node:|import\s*\(\s*["']node:|import\s+["']node:)/;

function walkProdFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkProdFiles(fullPath));
    } else if (
      entry.isFile() &&
      entry.name.endsWith(".ts") &&
      !entry.name.endsWith(".test.ts") &&
      !entry.name.endsWith(".d.ts")
    ) {
      results.push(fullPath);
    }
  }
  return results;
}

describe("packages/domain purity invariants", () => {
  it("declares only allowlisted runtime dependencies in package.json", () => {
    const raw = JSON.parse(
      readFileSync(path.join(DOMAIN_DIR, "package.json"), "utf8"),
    ) as { dependencies?: Record<string, string> };
    const deps = Object.keys(raw.dependencies ?? {});
    const disallowed = deps.filter((dep) => !ALLOWED_RUNTIME_DEPS.has(dep));

    expect(disallowed).toEqual([]);
  });

  it("contains zero node:* imports in production source files", () => {
    const prodFiles = walkProdFiles(path.join(DOMAIN_DIR, "src"));
    const offenders = prodFiles
      .filter((file) => NODE_PROTOCOL_IMPORT.test(readFileSync(file, "utf8")))
      .map((file) => path.relative(REPO_ROOT, file));

    expect(offenders).toEqual([]);
  });
});
