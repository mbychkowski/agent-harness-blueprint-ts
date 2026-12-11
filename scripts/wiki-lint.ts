import { lstatSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

import { parseDocument } from "yaml";

export interface LintWikiOptions {
  rootDir: string;
  strict?: boolean;
}

export interface LintResult {
  readonly errors: string[];
  readonly warnings: string[];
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
const RFC3339_UTC_RE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?Z$/;
const LOG_DATE_HEADING_RE = /^##\s+(.+?)\s*$/;
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const EXTERNAL_SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;
const REF_LINK_DEF_RE = /^[ \t]{0,3}\[[^\]]+\]:[ \t]*\S/m;
const INLINE_CODE_SPAN_RE =
  /(?<!`)(`+)(?!`)(?:(?!\r?\n[ \t]*\r?\n)[\s\S])*?(?<!`)\1(?!`)/g;
const ADR_PATH_RE = /^adr\/\d{3}-[a-z0-9-]+\.md$/;
const MODULE_PATH_RE = /^modules\/([^/]+)\.md$/;
const DESIGN_PATH_RE = /^designs\/[^/]+\.md$/;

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

function isRegularFile(targetPath: string): boolean {
  return lstatSync(targetPath, { throwIfNoEntry: false })?.isFile() === true;
}

function isRealDirectory(targetPath: string): boolean {
  return (
    lstatSync(targetPath, { throwIfNoEntry: false })?.isDirectory() === true
  );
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
  if (typeof value !== "string") return false;
  const match = RFC3339_UTC_RE.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);

  if (month < 1 || month > 12) return false;
  if (hour < 0 || hour > 23) return false;
  if (minute < 0 || minute > 59) return false;
  if (second < 0 || second > 59) return false;

  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return false;
  }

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
    if (fenceChar === null) {
      const openMatch = /^( {0,3})(`{3,}|~{3,})(.*)$/.exec(line);
      if (openMatch?.[2]) {
        const candidateChar = openMatch[2][0] as "`" | "~";
        const infoString = openMatch[3] ?? "";
        if (candidateChar !== "`" || !infoString.includes("`")) {
          fenceChar = candidateChar;
          fenceLen = openMatch[2].length;
          kept.push("");
          continue;
        }
      }
      kept.push(line);
    } else {
      const closeRe = new RegExp(`^ {0,3}${fenceChar}{${fenceLen},}[ \\t]*$`);
      if (closeRe.test(line)) {
        fenceChar = null;
        fenceLen = 0;
      }
      kept.push("");
    }
  }

  return kept.join("\n").replace(INLINE_CODE_SPAN_RE, "");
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
): Set<string> {
  const relPath = relToRoot(rootDir, filePath);
  const cleaned = stripCodeFromMarkdown(body);
  const resolvedTargets = new Set<string>();

  if (REF_LINK_DEF_RE.test(cleaned)) {
    errors.push(
      `Reference-style link definitions are not allowed in "${relPath}". Use inline links like [Title](./file.md).`,
    );
  }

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

    const resolved = decoded.startsWith("/")
      ? path.resolve(wikiDir, decoded.slice(1))
      : path.resolve(path.dirname(filePath), decoded);

    if (!isInsideDir(wikiDir, resolved)) {
      errors.push(
        `Link "${dest}" in "${relPath}" escapes the wiki/ root directory.`,
      );
      continue;
    }

    if (!isRegularFile(resolved)) {
      errors.push(
        `Broken link "${dest}" in "${relPath}" (target is not a regular file).`,
      );
      continue;
    }

    resolvedTargets.add(resolved);
  }

  return resolvedTargets;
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
): Set<string> | null {
  const rootIndexPath = path.join(wikiDir, "index.md");
  const stat = lstatSync(rootIndexPath, { throwIfNoEntry: false });
  if (!stat) {
    errors.push('Missing required root index "wiki/index.md".');
    return null;
  }
  if (!stat.isFile()) {
    if (!stat.isSymbolicLink()) {
      errors.push('Root index "wiki/index.md" must be a regular file.');
    }
    return null;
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

  return checkBodyLinks(rootDir, wikiDir, rootIndexPath, body, errors);
}

function checkLogFile(
  rootDir: string,
  wikiDir: string,
  errors: string[],
): void {
  const logPath = path.join(wikiDir, "log.md");
  const stat = lstatSync(logPath, { throwIfNoEntry: false });
  if (!stat) {
    errors.push('Missing required root log "wiki/log.md".');
    return;
  }
  if (!stat.isFile()) {
    if (!stat.isSymbolicLink()) {
      errors.push('Root log "wiki/log.md" must be a regular file.');
    }
    return;
  }

  const relPath = relToRoot(rootDir, logPath);
  const content = readFileSync(logPath, "utf-8");
  const split = splitFrontmatter(content);

  if (split.hasFrontmatter) {
    errors.push(`"${relPath}" must stay strictly frontmatter-free.`);
  }

  let headingCount = 0;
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
    headingCount++;
    if (prevDate !== null && heading >= prevDate) {
      errors.push(
        `Out-of-order or duplicate date heading "## ${heading}" after "## ${prevDate}" in "${relPath}" (must be newest-first).`,
      );
    }
    prevDate = heading;
  }

  if (headingCount === 0) {
    errors.push(
      `"${relPath}" must contain at least one "## YYYY-MM-DD" date heading.`,
    );
  }

  checkBodyLinks(rootDir, wikiDir, logPath, content, errors);
}

function expectedConceptTypeForPath(relToWiki: string): string {
  if (relToWiki === "glossary.md") return "glossary";
  if (relToWiki.startsWith("adr/")) return "adr";
  if (relToWiki.startsWith("modules/")) return "module";
  if (relToWiki.startsWith("designs/")) return "design-spec";
  return "domain-concept";
}

function checkConceptFile(
  rootDir: string,
  wikiDir: string,
  filePath: string,
  moduleStatuses: Map<string, string | undefined>,
  errors: string[],
  warnings: string[],
): void {
  const relPath = relToRoot(rootDir, filePath);
  const relToWiki = toPosix(path.relative(wikiDir, filePath));
  const content = readFileSync(filePath, "utf-8");
  const { data, body } = parseFrontmatter(relPath, content, errors);

  const expectedType = expectedConceptTypeForPath(relToWiki);
  if (relToWiki.startsWith("adr/") && !ADR_PATH_RE.test(relToWiki)) {
    errors.push(
      `Invalid ADR filename "${relPath}" (expected "wiki/adr/NNN-slug.md" with 3-digit prefix).`,
    );
  } else if (
    relToWiki.startsWith("modules/") &&
    !MODULE_PATH_RE.test(relToWiki)
  ) {
    errors.push(
      `Invalid module doc path "${relPath}" (expected "wiki/modules/<name>.md").`,
    );
  } else if (
    relToWiki.startsWith("designs/") &&
    !DESIGN_PATH_RE.test(relToWiki)
  ) {
    errors.push(
      `Invalid design spec path "${relPath}" (expected "wiki/designs/<slug>.md").`,
    );
  }

  const moduleMatch = MODULE_PATH_RE.exec(relToWiki);
  if (moduleMatch?.[1]) {
    moduleStatuses.set(
      moduleMatch[1],
      typeof data?.status === "string" ? data.status : undefined,
    );
  }

  if (data) {
    const conceptType = data.type;
    if (typeof conceptType !== "string" || !ALLOWED_TYPES.has(conceptType)) {
      errors.push(
        `Invalid or missing type "${String(conceptType ?? "<none>")}" in "${relPath}". Allowed types: ${[...ALLOWED_TYPES].join(", ")}.`,
      );
    } else if (conceptType !== expectedType) {
      errors.push(
        `Type "${conceptType}" does not match path "${relPath}" (expected type "${expectedType}").`,
      );
    }

    if (!isNonEmptyString(data.title)) {
      errors.push(`Missing or empty "title" in "${relPath}".`);
    }

    if (!isNonEmptyString(data.description)) {
      errors.push(`Missing or empty "description" in "${relPath}".`);
    }

    if (
      !Array.isArray(data.tags) ||
      data.tags.length === 0 ||
      !data.tags.every((tag) => isNonEmptyString(tag))
    ) {
      errors.push(
        `"tags" in "${relPath}" must be a non-empty YAML list of strings.`,
      );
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
      if (status !== "deprecated") {
        errors.push(
          `"superseded_by" in "${relPath}" is only allowed when status is "deprecated".`,
        );
      } else if (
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
        } else if (targetPath === filePath) {
          errors.push(
            `"superseded_by" in "${relPath}" cannot reference itself.`,
          );
        } else if (!isRegularFile(targetPath)) {
          errors.push(
            `"superseded_by" target "${data.superseded_by}" in "${relPath}" does not exist or is not a regular file.`,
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

    if (
      isPlainRecord(data.generated) &&
      isValidRfc3339(data.generated.at) &&
      Array.isArray(data.verified) &&
      data.verified.length > 0
    ) {
      const generatedAt = data.generated.at as string;
      const generatedMs = Date.parse(generatedAt);
      let latestVerifiedMs = Number.NEGATIVE_INFINITY;
      let latestVerifiedAt = "";

      for (const entry of data.verified) {
        if (isPlainRecord(entry) && isValidRfc3339(entry.at)) {
          const verifiedAt = entry.at as string;
          const verifiedMs = Date.parse(verifiedAt);
          if (verifiedMs > latestVerifiedMs) {
            latestVerifiedMs = verifiedMs;
            latestVerifiedAt = verifiedAt;
          }
        }
      }

      if (
        latestVerifiedMs !== Number.NEGATIVE_INFINITY &&
        generatedMs > latestVerifiedMs
      ) {
        warnings.push(
          `Stale verification in "${relPath}": generated.at (${generatedAt}) is newer than latest verified.at (${latestVerifiedAt}).`,
        );
      }
    }
  }

  checkBodyLinks(rootDir, wikiDir, filePath, body, errors);
}

function walkWiki(
  rootDir: string,
  wikiDir: string,
  dir: string,
  rootIndexTargets: Set<string> | null,
  moduleStatuses: Map<string, string | undefined>,
  errors: string[],
  warnings: string[],
): void {
  const indexPath = path.join(dir, "index.md");
  let indexTargets: Set<string> | null = null;

  if (dir === wikiDir) {
    indexTargets = rootIndexTargets;
  } else {
    const indexStat = lstatSync(indexPath, { throwIfNoEntry: false });
    if (!indexStat) {
      errors.push(
        `Missing required directory index "${relToRoot(rootDir, indexPath)}".`,
      );
    } else if (indexStat.isFile()) {
      const relPath = relToRoot(rootDir, indexPath);
      const content = readFileSync(indexPath, "utf-8");
      if (splitFrontmatter(content).hasFrontmatter) {
        errors.push(
          `Subdirectory index "${relPath}" must stay strictly frontmatter-free.`,
        );
      }
      indexTargets = checkBodyLinks(
        rootDir,
        wikiDir,
        indexPath,
        content,
        errors,
      );
    } else if (!indexStat.isSymbolicLink()) {
      errors.push(
        `Subdirectory index "${relToRoot(rootDir, indexPath)}" must be a regular file.`,
      );
    }
  }

  const rootLogPath = path.join(wikiDir, "log.md");

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const fullPath = path.join(dir, entry.name);
    const relPath = relToRoot(rootDir, fullPath);

    if (entry.isSymbolicLink()) {
      errors.push(`Symlink "${relPath}" is not allowed inside wiki/.`);
      continue;
    }

    if (entry.isDirectory()) {
      const subIndexPath = path.join(fullPath, "index.md");
      if (
        indexTargets !== null &&
        isRegularFile(subIndexPath) &&
        !indexTargets.has(subIndexPath)
      ) {
        errors.push(
          `Unlinked subdirectory "${relPath}" must be linked via "${relToRoot(rootDir, subIndexPath)}" from "${relToRoot(rootDir, indexPath)}".`,
        );
      }
      walkWiki(
        rootDir,
        wikiDir,
        fullPath,
        rootIndexTargets,
        moduleStatuses,
        errors,
        warnings,
      );
      continue;
    }

    if (!entry.isFile() || !entry.name.endsWith(".md")) continue;

    if (entry.name === "index.md") {
      continue;
    }

    if (indexTargets !== null && !indexTargets.has(fullPath)) {
      errors.push(
        `Unlinked file "${relPath}" must be linked from "${relToRoot(rootDir, indexPath)}".`,
      );
    }

    if (fullPath === rootLogPath) {
      continue;
    }

    checkConceptFile(
      rootDir,
      wikiDir,
      fullPath,
      moduleStatuses,
      errors,
      warnings,
    );
  }
}

function checkModuleCoverage(
  rootDir: string,
  wikiDir: string,
  moduleStatuses: Map<string, string | undefined>,
  errors: string[],
): void {
  const moduleRoots = [
    path.join(rootDir, "packages", "domain", "src"),
    path.join(rootDir, "apps", "api", "src", "modules"),
    path.join(rootDir, "apps", "web", "src", "features"),
  ];

  const discovered = new Map<string, string[]>();

  for (const rootModuleDir of moduleRoots) {
    if (!isRealDirectory(rootModuleDir)) {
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
    if (!isRegularFile(docPath)) {
      errors.push(
        `Missing wiki module doc "wiki/modules/${moduleName}.md" for ${locations.join(", ")}.`,
      );
    }
  }

  for (const [moduleName, status] of moduleStatuses.entries()) {
    if (status !== "deprecated" && !discovered.has(moduleName)) {
      errors.push(
        `Stale wiki module doc "wiki/modules/${moduleName}.md" (status: ${status ?? "unknown"}) has no matching module directory in packages/domain/src/, apps/api/src/modules/, or apps/web/src/features/.`,
      );
    }
  }
}

export function lintWiki(options: LintWikiOptions): LintResult {
  const rootDir = path.resolve(options.rootDir);
  const wikiDir = path.join(rootDir, "wiki");
  const errors: string[] = [];
  const warnings: string[] = [];

  checkBannedPaths(rootDir, rootDir, errors);

  if (!isRealDirectory(wikiDir)) {
    errors.push('Missing required "wiki/" directory.');
    return { errors, warnings };
  }

  const rootIndexTargets = checkRootIndex(rootDir, wikiDir, errors);
  checkLogFile(rootDir, wikiDir, errors);

  const moduleStatuses = new Map<string, string | undefined>();
  walkWiki(
    rootDir,
    wikiDir,
    wikiDir,
    rootIndexTargets,
    moduleStatuses,
    errors,
    warnings,
  );

  if (options.strict) {
    checkModuleCoverage(rootDir, wikiDir, moduleStatuses, errors);
  }

  return { errors, warnings };
}

const isCli =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isCli) {
  const strict = process.argv.includes("--strict");
  const { errors, warnings } = lintWiki({ rootDir: process.cwd(), strict });

  if (warnings.length > 0) {
    console.warn("\nwiki-lint warnings:");
    for (const warning of warnings) {
      console.warn(`  - ${warning}`);
    }
  }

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
