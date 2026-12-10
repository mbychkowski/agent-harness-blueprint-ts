import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { parseDocument } from "yaml";

export interface LintWikiOptions {
  rootDir: string;
  strict?: boolean;
}

const ALLOWED_TYPES = new Set([
  "glossary",
  "domain-concept",
  "adr",
  "module",
  "design-spec",
]);

const ALLOWED_STATUSES = new Set(["draft", "stable", "deprecated"]);

const BANNED_FILENAMES = new Set([
  "GLOSSARY.md",
  "GLOSSARY-MAP.md",
  "CONTEXT.md",
  "CONTEXT-MAP.md",
]);

const SKIP_DIRS = new Set([".git", "node_modules", ".egm", "dist", "coverage"]);

const ACTOR_RE = /^([^\s/:]+\/\S+|[A-Za-z][A-Za-z0-9+.-]*:\S+)$/;
const RFC3339_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const LOG_DATE_HEADING_RE = /^##\s+(.+?)\s*$/;
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const EXTERNAL_SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

function toPosix(p: string): string {
  return p.split(path.sep).join("/");
}

function relToRoot(rootDir: string, fullPath: string): string {
  return toPosix(path.relative(rootDir, fullPath));
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isValidIsoDate(dateStr: string): boolean {
  const match = ISO_DATE_RE.exec(dateStr);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

function isValidRfc3339(value: unknown): boolean {
  if (typeof value !== "string" || !RFC3339_RE.test(value)) return false;
  const datePart = value.slice(0, 10);
  if (!isValidIsoDate(datePart)) return false;
  return !Number.isNaN(Date.parse(value));
}

function splitFrontmatter(content: string): {
  hasFrontmatter: boolean;
  closed: boolean;
  rawFrontmatter: string;
  body: string;
} {
  const lines = content.split(/\r?\n/);
  if (lines[0] !== "---") {
    return {
      hasFrontmatter: false,
      closed: true,
      rawFrontmatter: "",
      body: content,
    };
  }
  for (let i = 1; i < lines.length; i++) {
    if (lines[i] === "---") {
      return {
        hasFrontmatter: true,
        closed: true,
        rawFrontmatter: lines.slice(1, i).join("\n"),
        body: lines.slice(i + 1).join("\n"),
      };
    }
  }
  return {
    hasFrontmatter: true,
    closed: false,
    rawFrontmatter: lines.slice(1).join("\n"),
    body: "",
  };
}

function parseFrontmatter(
  relPath: string,
  content: string,
  errors: string[],
): { data: Record<string, unknown> | null; body: string } {
  const split = splitFrontmatter(content);
  if (!split.hasFrontmatter) {
    errors.push(`Missing YAML frontmatter in "${relPath}".`);
    return { data: null, body: split.body };
  }
  if (!split.closed) {
    errors.push(`Unclosed YAML frontmatter delimiter "---" in "${relPath}".`);
    return { data: null, body: split.body };
  }

  const doc = parseDocument(split.rawFrontmatter, { uniqueKeys: true });
  if (doc.errors.length > 0) {
    for (const err of doc.errors) {
      errors.push(`Invalid YAML frontmatter in "${relPath}": ${err.message}`);
    }
    return { data: null, body: split.body };
  }

  const parsed: unknown = doc.toJS();
  if (!isPlainRecord(parsed)) {
    errors.push(
      `YAML frontmatter in "${relPath}" must be a key-value mapping.`,
    );
    return { data: null, body: split.body };
  }

  return { data: parsed, body: split.body };
}

function stripCodeFromMarkdown(body: string): string {
  const lines = body.split(/\r?\n/);
  const kept: string[] = [];
  let fenceChar: "`" | "~" | null = null;
  let fenceLen = 0;

  for (const line of lines) {
    const trimmed = line.trimStart();
    if (fenceChar === null) {
      const openMatch = /^(`{3,}|~{3,})/.exec(trimmed);
      if (openMatch?.[1]) {
        fenceChar = openMatch[1][0] as "`" | "~";
        fenceLen = openMatch[1].length;
        continue;
      }
      kept.push(line.replace(/`[^`]*`/g, ""));
    } else {
      const closeRe = new RegExp(`^${fenceChar}{${fenceLen},}\\s*$`);
      if (closeRe.test(trimmed)) {
        fenceChar = null;
        fenceLen = 0;
      }
    }
  }

  return kept.join("\n");
}

function isInsideDir(baseDir: string, targetPath: string): boolean {
  const rel = path.relative(baseDir, targetPath);
  return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
}

function checkBodyLinks(
  rootDir: string,
  wikiDir: string,
  filePath: string,
  body: string,
  errors: string[],
): void {
  const relPath = relToRoot(rootDir, filePath);
  const cleaned = stripCodeFromMarkdown(body);
  const linkRe = /(?<!!)\[[^\]]*\]\(([^)]+)\)/g;

  for (const match of cleaned.matchAll(linkRe)) {
    const rawDest = match[1]?.trim() ?? "";
    if (!rawDest) continue;

    let dest = rawDest;
    if (dest.startsWith("<")) {
      const closeIdx = dest.indexOf(">");
      if (closeIdx > 1) {
        dest = dest.slice(1, closeIdx);
      }
    } else {
      dest = dest.split(/\s+/)[0] ?? "";
    }

    if (!dest || dest.startsWith("#") || EXTERNAL_SCHEME_RE.test(dest)) {
      continue;
    }

    if (dest.startsWith("/")) {
      errors.push(
        `Use file-relative links instead of bundle-root "${dest}" in "${relPath}".`,
      );
      continue;
    }

    const pathOnly = dest.split("#")[0]?.split("?")[0] ?? "";
    if (!pathOnly) continue;

    let decoded: string;
    try {
      decoded = decodeURIComponent(pathOnly);
    } catch {
      errors.push(
        `Malformed percent-encoding in link "${dest}" in "${relPath}".`,
      );
      continue;
    }

    const resolved = path.resolve(path.dirname(filePath), decoded);
    if (!isInsideDir(wikiDir, resolved)) {
      errors.push(
        `Link "${dest}" in "${relPath}" escapes the wiki/ root directory.`,
      );
      continue;
    }

    if (!existsSync(resolved)) {
      errors.push(`Broken link "${dest}" in "${relPath}" (target not found).`);
    }
  }
}

function checkBannedPaths(
  rootDir: string,
  dir: string,
  errors: string[],
): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    const relPath = relToRoot(rootDir, fullPath);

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
      checkBannedPaths(rootDir, fullPath, errors);
    } else if (entry.isFile() && BANNED_FILENAMES.has(entry.name)) {
      errors.push(
        `Banned competing doc file "${relPath}". Consolidate glossary/context into wiki/ concepts.`,
      );
    }
  }
}

function checkActorTimestamp(
  relPath: string,
  fieldName: string,
  value: unknown,
  errors: string[],
): void {
  if (!isPlainRecord(value)) {
    errors.push(
      `"${fieldName}" in "${relPath}" must be an object with "by" and "at".`,
    );
    return;
  }
  if (typeof value.by !== "string" || !ACTOR_RE.test(value.by)) {
    errors.push(
      `Invalid "${fieldName}.by" in "${relPath}" (expected "<tool>/<model>" or "<scheme>:<id>").`,
    );
  }
  if (!isValidRfc3339(value.at)) {
    errors.push(
      `Invalid "${fieldName}.at" in "${relPath}" (expected RFC 3339 UTC timestamp, e.g. "2026-12-09T00:00:00Z").`,
    );
  }
}

function checkRootIndex(
  rootDir: string,
  wikiDir: string,
  errors: string[],
): void {
  const rootIndexPath = path.join(wikiDir, "index.md");
  if (!existsSync(rootIndexPath)) {
    errors.push('Missing required root index "wiki/index.md".');
    return;
  }

  const relPath = relToRoot(rootDir, rootIndexPath);
  const content = readFileSync(rootIndexPath, "utf-8");
  const { data, body } = parseFrontmatter(relPath, content, errors);

  if (data) {
    if (data.okf_version !== "0.3") {
      errors.push(
        `Root "wiki/index.md" must declare quoted string okf_version: "0.3".`,
      );
    }
    if (!isNonEmptyString(data.title)) {
      errors.push('Root "wiki/index.md" must declare a non-empty "title".');
    }
    if (!isNonEmptyString(data.description)) {
      errors.push(
        'Root "wiki/index.md" must declare a non-empty "description".',
      );
    }
    if (!isNonEmptyString(data.license)) {
      errors.push('Root "wiki/index.md" must declare a non-empty "license".');
    }
  }

  checkBodyLinks(rootDir, wikiDir, rootIndexPath, body, errors);
}

function checkLogFile(
  rootDir: string,
  wikiDir: string,
  filePath: string,
  errors: string[],
): void {
  const relPath = relToRoot(rootDir, filePath);
  const content = readFileSync(filePath, "utf-8");
  const split = splitFrontmatter(content);

  if (split.hasFrontmatter) {
    errors.push(`"${relPath}" must stay strictly frontmatter-free.`);
  }

  let prevDate: string | null = null;
  const cleaned = stripCodeFromMarkdown(content);
  for (const line of cleaned.split(/\r?\n/)) {
    const match = LOG_DATE_HEADING_RE.exec(line);
    if (!match?.[1]) continue;
    const heading = match[1];
    if (!isValidIsoDate(heading)) {
      errors.push(
        `Invalid date heading "## ${heading}" in "${relPath}" (expected "## YYYY-MM-DD").`,
      );
      continue;
    }
    if (prevDate !== null && heading >= prevDate) {
      errors.push(
        `Out-of-order or duplicate date heading "## ${heading}" after "## ${prevDate}" in "${relPath}" (must be newest-first).`,
      );
    }
    prevDate = heading;
  }

  checkBodyLinks(rootDir, wikiDir, filePath, content, errors);
}

function checkConceptFile(
  rootDir: string,
  wikiDir: string,
  filePath: string,
  errors: string[],
): void {
  const relPath = relToRoot(rootDir, filePath);
  const content = readFileSync(filePath, "utf-8");
  const { data, body } = parseFrontmatter(relPath, content, errors);

  if (data) {
    const conceptType = data.type;
    if (typeof conceptType !== "string" || !ALLOWED_TYPES.has(conceptType)) {
      errors.push(
        `Invalid or missing type "${String(conceptType ?? "<none>")}" in "${relPath}". Allowed types: ${[...ALLOWED_TYPES].join(", ")}.`,
      );
    }

    if (!isNonEmptyString(data.title)) {
      errors.push(`Missing or empty "title" in "${relPath}".`);
    }

    if (!isNonEmptyString(data.description)) {
      errors.push(`Missing or empty "description" in "${relPath}".`);
    }

    if (data.tags !== undefined) {
      if (
        !Array.isArray(data.tags) ||
        data.tags.length === 0 ||
        !data.tags.every((tag) => isNonEmptyString(tag))
      ) {
        errors.push(
          `"tags" in "${relPath}" must be a non-empty YAML list of strings.`,
        );
      }
    }

    const status = data.status;
    if (typeof status !== "string" || !ALLOWED_STATUSES.has(status)) {
      errors.push(
        `Invalid or missing status "${String(status ?? "<none>")}" in "${relPath}". Allowed statuses: ${[...ALLOWED_STATUSES].join(", ")}.`,
      );
    }

    if (status === "deprecated" && !isNonEmptyString(data.superseded_by)) {
      errors.push(
        `Deprecated concept "${relPath}" must specify "superseded_by: /path/to/replacement.md".`,
      );
    }

    if (data.superseded_by !== undefined) {
      if (
        !isNonEmptyString(data.superseded_by) ||
        !data.superseded_by.startsWith("/")
      ) {
        errors.push(
          `"superseded_by" in "${relPath}" must be a bundle-root "/"-prefixed path (e.g. "/adr/002-new.md").`,
        );
      } else {
        const targetPath = path.resolve(wikiDir, data.superseded_by.slice(1));
        if (!isInsideDir(wikiDir, targetPath)) {
          errors.push(
            `"superseded_by" target "${data.superseded_by}" in "${relPath}" escapes wiki/.`,
          );
        } else if (!existsSync(targetPath)) {
          errors.push(
            `"superseded_by" target "${data.superseded_by}" in "${relPath}" does not exist.`,
          );
        }
      }
    }

    if (data.generated === undefined) {
      errors.push(`Missing "generated: { by, at }" in "${relPath}".`);
    } else {
      checkActorTimestamp(relPath, "generated", data.generated, errors);
    }

    if (data.verified !== undefined) {
      if (!Array.isArray(data.verified)) {
        errors.push(
          `"verified" in "${relPath}" must be a list of { by, at } objects.`,
        );
      } else {
        for (const [idx, entry] of data.verified.entries()) {
          checkActorTimestamp(relPath, `verified[${idx}]`, entry, errors);
        }
      }
    }
  }

  checkBodyLinks(rootDir, wikiDir, filePath, body, errors);
}

function walkWiki(
  rootDir: string,
  wikiDir: string,
  dir: string,
  errors: string[],
): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      walkWiki(rootDir, wikiDir, fullPath, errors);
      continue;
    }

    if (!entry.isFile() || !entry.name.endsWith(".md")) continue;

    if (fullPath === path.join(wikiDir, "index.md")) {
      continue;
    }

    if (entry.name === "index.md") {
      const relPath = relToRoot(rootDir, fullPath);
      const content = readFileSync(fullPath, "utf-8");
      if (splitFrontmatter(content).hasFrontmatter) {
        errors.push(
          `Subdirectory index "${relPath}" must stay strictly frontmatter-free.`,
        );
      }
      checkBodyLinks(rootDir, wikiDir, fullPath, content, errors);
      continue;
    }

    if (entry.name === "log.md") {
      checkLogFile(rootDir, wikiDir, fullPath, errors);
      continue;
    }

    checkConceptFile(rootDir, wikiDir, fullPath, errors);
  }
}

function checkModuleCoverage(
  rootDir: string,
  wikiDir: string,
  errors: string[],
): void {
  const moduleRoots = [
    path.join(rootDir, "packages", "domain", "src"),
    path.join(rootDir, "apps", "api", "src", "modules"),
    path.join(rootDir, "apps", "web", "src", "features"),
  ];

  const discovered = new Map<string, string[]>();

  for (const rootModuleDir of moduleRoots) {
    if (!existsSync(rootModuleDir) || !statSync(rootModuleDir).isDirectory()) {
      continue;
    }
    for (const entry of readdirSync(rootModuleDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
      const relDir = relToRoot(rootDir, path.join(rootModuleDir, entry.name));
      const list = discovered.get(entry.name) ?? [];
      list.push(relDir);
      discovered.set(entry.name, list);
    }
  }

  for (const [moduleName, locations] of discovered.entries()) {
    const docPath = path.join(wikiDir, "modules", `${moduleName}.md`);
    if (!existsSync(docPath)) {
      errors.push(
        `Missing wiki module doc "wiki/modules/${moduleName}.md" for ${locations.join(", ")}.`,
      );
    }
  }
}

export function lintWiki(options: LintWikiOptions): string[] {
  const rootDir = path.resolve(options.rootDir);
  const wikiDir = path.join(rootDir, "wiki");
  const errors: string[] = [];

  checkBannedPaths(rootDir, rootDir, errors);

  if (!existsSync(wikiDir) || !statSync(wikiDir).isDirectory()) {
    errors.push('Missing required "wiki/" directory.');
    return errors;
  }

  checkRootIndex(rootDir, wikiDir, errors);
  walkWiki(rootDir, wikiDir, wikiDir, errors);

  if (options.strict) {
    checkModuleCoverage(rootDir, wikiDir, errors);
  }

  return errors;
}

const isCli =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isCli) {
  const strict = process.argv.includes("--strict");
  const errors = lintWiki({ rootDir: process.cwd(), strict });

  if (errors.length > 0) {
    console.error("\nwiki-lint failed:");
    for (const error of errors) {
      console.error(`  - ${error}`);
    }
    process.exit(1);
  }

  console.log(
    `wiki-lint passed${strict ? " (strict: module coverage verified)" : ""}.`,
  );
}
