import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const ROOT = process.cwd();
const WIKI_DIR = path.join(ROOT, "wiki");
const VALIDATE_PY = path.join(
  ROOT,
  ".agents",
  "skills",
  "okf-generate",
  "scripts",
  "validate.py",
);
const STRICT = process.argv.includes("--strict");

const ALLOWED_TYPES = new Set([
  "glossary",
  "domain-concept",
  "adr",
  "module",
  "design-spec",
]);

const BANNED_FILENAMES = new Set([
  "GLOSSARY.md",
  "GLOSSARY-MAP.md",
  "CONTEXT.md",
  "CONTEXT-MAP.md",
]);

const SKIP_DIRS = new Set([
  ".git",
  "node_modules",
  ".venv",
  ".egm",
  "dist",
  "coverage",
]);

const errors: string[] = [];

function detectPythonRunner(): { cmd: string; prefixArgs: string[] } | null {
  const candidates: Array<{ cmd: string; prefixArgs: string[] }> = [];
  const venvPython = path.join(ROOT, ".venv", "bin", "python3");
  if (existsSync(venvPython)) {
    candidates.push({ cmd: venvPython, prefixArgs: [] });
  }
  candidates.push({
    cmd: "uv",
    prefixArgs: ["run", "--with", "pyyaml", "python3"],
  });
  candidates.push({ cmd: "python3", prefixArgs: [] });

  for (const candidate of candidates) {
    const probe = spawnSync(
      candidate.cmd,
      [...candidate.prefixArgs, "-c", "import yaml"],
      { stdio: "ignore" },
    );
    if (probe.status === 0) {
      return candidate;
    }
  }
  return null;
}

function runUpstreamOkfValidator(): void {
  if (!existsSync(VALIDATE_PY)) {
    errors.push(
      `Missing upstream OKF validator at ${path.relative(ROOT, VALIDATE_PY)}. Run "pnpm skills:sync" (or "pnpm setup") first.`,
    );
    return;
  }

  const runner = detectPythonRunner();
  if (!runner) {
    errors.push(
      'PyYAML is required to run validate.py. Run "pnpm wiki:venv" (or "pnpm setup") to install it into .venv, or install pyyaml in Python.',
    );
    return;
  }

  const result = spawnSync(
    runner.cmd,
    [...runner.prefixArgs, VALIDATE_PY, WIKI_DIR, "--strict"],
    { encoding: "utf-8" },
  );

  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);

  if (result.status !== 0) {
    errors.push(
      `Upstream OKF validate.py --strict failed (exit ${result.status ?? "unknown"}).`,
    );
  }
}

function checkBannedPaths(dir: string): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    const relPath = path.relative(ROOT, fullPath).split(path.sep).join("/");

    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name) || relPath === ".agents/skills") {
        continue;
      }
      if (
        relPath === "docs/adr" ||
        relPath.endsWith("/docs/adr") ||
        relPath === "docs/designs" ||
        relPath.endsWith("/docs/designs")
      ) {
        errors.push(
          `Banned competing docs directory "${relPath}". Move ADRs to wiki/adr/ and promoted specs to wiki/designs/.`,
        );
        continue;
      }
      checkBannedPaths(fullPath);
    } else if (entry.isFile() && BANNED_FILENAMES.has(entry.name)) {
      errors.push(
        `Banned competing doc file "${relPath}". Consolidate glossary/context into OKF wiki/ concepts.`,
      );
    }
  }
}

function extractFrontmatterType(filePath: string): string | null {
  const lines = readFileSync(filePath, "utf-8").split(/\r?\n/);
  if (lines[0] !== "---") return null;
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (line === "---") break;
    const match = /^type:\s*(.+?)\s*$/.exec(line ?? "");
    if (match?.[1]) {
      return match[1].replace(/^["']|["']$/g, "").trim();
    }
  }
  return null;
}

function checkTaxonomy(dir: string): void {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      checkTaxonomy(fullPath);
    } else if (
      entry.isFile() &&
      entry.name.endsWith(".md") &&
      entry.name !== "index.md" &&
      entry.name !== "log.md"
    ) {
      const conceptType = extractFrontmatterType(fullPath);
      const relPath = path.relative(ROOT, fullPath).split(path.sep).join("/");
      if (!conceptType || !ALLOWED_TYPES.has(conceptType)) {
        errors.push(
          `Invalid or missing OKF type "${conceptType ?? "<none>"}" in "${relPath}". Allowed types: ${[...ALLOWED_TYPES].join(", ")}.`,
        );
      }
    }
  }
}

function checkModuleCoverage(): void {
  const moduleRoots = [
    path.join(ROOT, "packages", "domain", "src"),
    path.join(ROOT, "apps", "api", "src", "modules"),
    path.join(ROOT, "apps", "web", "src", "features"),
  ];

  const discovered = new Map<string, string[]>();

  for (const rootDir of moduleRoots) {
    if (!existsSync(rootDir) || !statSync(rootDir).isDirectory()) continue;
    for (const entry of readdirSync(rootDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
      const relDir = path
        .relative(ROOT, path.join(rootDir, entry.name))
        .split(path.sep)
        .join("/");
      const list = discovered.get(entry.name) ?? [];
      list.push(relDir);
      discovered.set(entry.name, list);
    }
  }

  for (const [moduleName, locations] of discovered.entries()) {
    const docPath = path.join(WIKI_DIR, "modules", `${moduleName}.md`);
    if (!existsSync(docPath)) {
      errors.push(
        `Missing OKF module doc "wiki/modules/${moduleName}.md" for ${locations.join(", ")}.`,
      );
    }
  }
}

runUpstreamOkfValidator();
checkBannedPaths(ROOT);
checkTaxonomy(WIKI_DIR);
if (STRICT) {
  checkModuleCoverage();
}

if (errors.length > 0) {
  console.error("\nwiki-lint failed:");
  for (const error of errors) {
    console.error(`  - ${error}`);
  }
  process.exit(1);
}

console.log(
  `wiki-lint passed${STRICT ? " (strict: module coverage verified)" : ""}.`,
);
