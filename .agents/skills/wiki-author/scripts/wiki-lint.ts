import {
  existsSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
} from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { isMap, parseDocument, visit } from "yaml";

export interface WikiLintOptions {
  readonly strict?: boolean;
  readonly now?: Date;
}

export interface WikiLintResult {
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
}

const MODULE_ROOTS = [
  path.join("packages", "domain", "src"),
  path.join("apps", "api", "src", "modules"),
  path.join("apps", "web", "src", "features"),
];

const INDEXED_WIKI_SECTIONS = ["modules", "adr", "designs", "journeys"];

const RESERVED_FILENAMES = new Set(["index.md", "log.md"]);

const MANAGED_SECTION_TYPES: Readonly<Record<string, string>> = {
  adr: "ADR",
  modules: "Module Spec",
  journeys: "User Journey",
  designs: "Design Spec",
};

const KNOWN_CONCEPT_TYPES = new Set([
  "Glossary",
  "ADR",
  "Module Spec",
  "User Journey",
  "Design Spec",
  "Attested Computation",
]);

const VALID_STATUSES = new Set(["draft", "stable", "deprecated"]);

const CORE_YAML_TAGS = new Set([
  "tag:yaml.org,2002:str",
  "tag:yaml.org,2002:int",
  "tag:yaml.org,2002:float",
  "tag:yaml.org,2002:bool",
  "tag:yaml.org,2002:null",
  "tag:yaml.org,2002:seq",
  "tag:yaml.org,2002:map",
]);

const INLINE_LINK_PATTERN = /(?<!!)\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
const IMAGE_PATTERN = /!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
const REF_LINK_DEF_PATTERN = /^\[([^^\]][^\]]*)\]:\s*<?([^>\s]+)>?/gm;
const HEADING_PATTERN = /^#{1,6}\s+(.+?)\s*#*$/gm;
const FOOTNOTE_REF_PATTERN = /\[\^([^\s\]]+)\](?!:)/g;
const FOOTNOTE_DEF_PATTERN = /^\[\^([^\s\]]+)\]:/gm;
const URI_SCHEME_PATTERN = /^[A-Za-z][A-Za-z0-9+.-]+:/;
const EXTERNAL_URL_PATTERN =
  /(?!file:)\b[A-Za-z][A-Za-z0-9+.-]*:\/\/[^\s)>\]]+/gi;
const INTERNAL_SEGMENT_PATTERN = /(?:^|\/)internal(?:\/|$)/i;
const CONCRETE_INTERNAL_PATH_PATTERN =
  /(?:^|[\s`'(/])internal\/[A-Za-z0-9._-]/i;
const ANY_INTERNAL_DIR_PATTERN = /(?:^|[^\w-])internal\//i;
const TEST_OR_FAKE_PATTERN = /\.(?:test|fake)\.[^/]+$/i;
const ACTOR_SCHEME_PATTERN = /^[A-Za-z][A-Za-z0-9._-]*:(?!\/\/)\S+$/;
const ACTOR_PRODUCER_PATTERN = /^[^\s/:]+\/[^\s/]+$/;

const FULL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_TIME_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?([Zz]|([+-])(\d{2}):(\d{2}))$/;

type EffectiveStatus = "draft" | "stable" | "deprecated" | "invalid";

interface ParsedDocument {
  readonly filePath: string;
  readonly relPosix: string;
  readonly hasFrontmatter: boolean;
  readonly frontmatter: Record<string, unknown> | null;
  readonly body: string;
  readonly conceptType: string | null;
  readonly effectiveStatus: EffectiveStatus;
  readonly sourceIds: ReadonlySet<string>;
}

function toPosix(filePath: string): string {
  return filePath.split(path.sep).join("/");
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAbsent(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0)
  );
}

function asList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [value];
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isValidActor(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0) {
    return false;
  }
  return ACTOR_SCHEME_PATTERN.test(value) || ACTOR_PRODUCER_PATTERN.test(value);
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return isLeap ? 29 : 28;
  }
  if (month === 4 || month === 6 || month === 9 || month === 11) {
    return 30;
  }
  return 31;
}

function isValidCalendarDate(
  year: number,
  month: number,
  day: number,
): boolean {
  return (
    month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month)
  );
}

function parseRfc3339(value: unknown): number | null {
  if (typeof value !== "string") {
    return null;
  }

  const dateMatch = FULL_DATE_PATTERN.exec(value);
  if (dateMatch) {
    const year = Number(dateMatch[1]);
    const month = Number(dateMatch[2]);
    const day = Number(dateMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      return null;
    }
    return Date.UTC(year, month - 1, day);
  }

  const dtMatch = DATE_TIME_PATTERN.exec(value);
  if (!dtMatch) {
    return null;
  }

  const year = Number(dtMatch[1]);
  const month = Number(dtMatch[2]);
  const day = Number(dtMatch[3]);
  const hour = Number(dtMatch[4]);
  const minute = Number(dtMatch[5]);
  const second = Number(dtMatch[6]);
  const fracRaw = dtMatch[7] ?? "";
  const tzToken = dtMatch[8] ?? "Z";

  if (!isValidCalendarDate(year, month, day)) {
    return null;
  }
  if (
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 60
  ) {
    return null;
  }

  let offsetMinutes = 0;
  if (tzToken !== "Z" && tzToken !== "z") {
    const sign = dtMatch[9] === "-" ? -1 : 1;
    const offH = Number(dtMatch[10]);
    const offM = Number(dtMatch[11]);
    if (offH < 0 || offH > 23 || offM < 0 || offM > 59) {
      return null;
    }
    offsetMinutes = sign * (offH * 60 + offM);
  }

  const ms = fracRaw ? Number(fracRaw.slice(0, 3).padEnd(3, "0")) : 0;
  const clampedSecond = second === 60 ? 59 : second;
  const utcMs = Date.UTC(year, month - 1, day, hour, minute, clampedSecond, ms);
  return utcMs - offsetMinutes * 60_000;
}

function isWithinRealDir(parentReal: string, candidatePath: string): boolean {
  let candidateReal: string;
  try {
    candidateReal = realpathSync(candidatePath);
  } catch {
    return false;
  }
  const rel = path.relative(parentReal, candidateReal);
  return !rel.startsWith("..") && !path.isAbsolute(rel);
}

function existsCaseSensitiveFile(
  baseDir: string,
  relPosixPath: string,
  dirCache: Map<string, Set<string>>,
  allowDirectory = false,
): boolean {
  const segments = relPosixPath.split("/").filter((s) => s.length > 0);
  if (segments.length === 0) {
    return (
      allowDirectory && existsSync(baseDir) && statSync(baseDir).isDirectory()
    );
  }

  let current = baseDir;
  for (const segment of segments) {
    let entries = dirCache.get(current);
    if (!entries) {
      if (!existsSync(current) || !statSync(current).isDirectory()) {
        return false;
      }
      entries = new Set(readdirSync(current));
      dirCache.set(current, entries);
    }
    if (!entries.has(segment)) {
      return false;
    }
    current = path.join(current, segment);
  }

  try {
    const stats = statSync(current);
    return stats.isFile() || (allowDirectory && stats.isDirectory());
  } catch {
    return false;
  }
}

function walkMarkdownFiles(wikiDir: string, wikiReal: string): string[] {
  const results: string[] = [];

  const visitDir = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      // OKF §3.2(4): dot-files and dot-directories are not part of the bundle
      if (entry.name.startsWith(".")) {
        continue;
      }
      const fullPath = path.join(dir, entry.name);
      if (entry.isSymbolicLink() && !isWithinRealDir(wikiReal, fullPath)) {
        continue;
      }
      let stats: ReturnType<typeof statSync>;
      try {
        stats = statSync(fullPath);
      } catch {
        continue;
      }
      if (stats.isDirectory()) {
        visitDir(fullPath);
      } else if (stats.isFile() && entry.name.endsWith(".md")) {
        results.push(fullPath);
      }
    }
  };

  visitDir(wikiDir);
  return results.sort();
}

function stripFencedCode(markdown: string): string {
  return markdown.replace(/```[\s\S]*?```/g, "").replace(/~~~[\s\S]*?~~~/g, "");
}

function stripCode(markdown: string): string {
  return stripFencedCode(markdown).replace(/`[^`\n]+`/g, "");
}

function stripExternalUrls(markdown: string): string {
  return markdown.replace(EXTERNAL_URL_PATTERN, "");
}

function slugifyHeading(heading: string): string {
  return heading
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[`*_~]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-");
}

function extractHeadingSlugsFromBody(body: string): Set<string> {
  const content = stripFencedCode(body);
  const slugs = new Set<string>();
  const counts = new Map<string, number>();

  for (const match of content.matchAll(HEADING_PATTERN)) {
    const rawHeading = match[1];
    if (!rawHeading) {
      continue;
    }
    const base = slugifyHeading(rawHeading);
    if (!base) {
      continue;
    }
    const seen = counts.get(base) ?? 0;
    counts.set(base, seen + 1);
    slugs.add(seen === 0 ? base : `${base}-${seen}`);
  }

  return slugs;
}

function hasHeadingAndBodyContent(body: string): boolean {
  const lines = body
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  const hasHeading = lines.some((line) => /^#\s+\S/.test(line));
  const hasBody = lines.some((line) => !line.startsWith("#"));
  return hasHeading && hasBody;
}

function splitFrontmatter(
  rawContent: string,
  label: string,
  errors: string[],
): {
  readonly hasFrontmatter: boolean;
  readonly frontmatter: Record<string, unknown> | null;
  readonly body: string;
} {
  const normalized = rawContent.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  if (lines[0] !== "---") {
    return { hasFrontmatter: false, frontmatter: null, body: normalized };
  }

  let closingIndex = -1;
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i] === "---") {
      closingIndex = i;
      break;
    }
  }

  if (closingIndex === -1) {
    errors.push(`${label}: unclosed YAML frontmatter block`);
    return { hasFrontmatter: true, frontmatter: null, body: "" };
  }

  const yamlText = lines.slice(1, closingIndex).join("\n");
  const body = lines.slice(closingIndex + 1).join("\n");

  if (yamlText.trim().length === 0) {
    errors.push(`${label}: empty YAML frontmatter block`);
    return { hasFrontmatter: true, frontmatter: null, body };
  }

  const doc = parseDocument(yamlText, {
    schema: "core",
    version: "1.2",
    uniqueKeys: true,
  });

  if (doc.errors.length > 0) {
    for (const err of doc.errors) {
      const firstLine = err.message.split("\n")[0] ?? err.message;
      errors.push(`${label}: invalid YAML frontmatter (${firstLine})`);
    }
    return { hasFrontmatter: true, frontmatter: null, body };
  }

  const customTags = new Set<string>();
  visit(doc, (_key, node) => {
    if (
      node &&
      typeof node === "object" &&
      "tag" in node &&
      typeof node.tag === "string" &&
      !CORE_YAML_TAGS.has(node.tag)
    ) {
      customTags.add(node.tag);
    }
  });
  for (const warn of doc.warnings) {
    if (/tag/i.test(warn.message)) {
      const tagMatch = /(!\S+)/.exec(warn.message);
      customTags.add(tagMatch?.[1] ?? warn.message);
    }
  }
  for (const tag of customTags) {
    errors.push(`${label}: custom YAML tag '${tag}' is not allowed`);
  }

  if (!isMap(doc.contents)) {
    errors.push(`${label}: frontmatter must be a YAML mapping`);
    return { hasFrontmatter: true, frontmatter: null, body };
  }

  const parsed: unknown = doc.toJS({ mapAsMap: false });
  if (!isPlainObject(parsed)) {
    errors.push(`${label}: frontmatter must be a YAML mapping`);
    return { hasFrontmatter: true, frontmatter: null, body };
  }

  return { hasFrontmatter: true, frontmatter: parsed, body };
}

function getManagedExpectedType(relPosix: string): string | null {
  if (relPosix === "glossary.md") {
    return "Glossary";
  }
  const firstSegment = relPosix.split("/")[0];
  if (firstSegment && firstSegment in MANAGED_SECTION_TYPES) {
    return MANAGED_SECTION_TYPES[firstSegment] ?? null;
  }
  return null;
}

function validateUsageWindow(
  value: unknown,
  label: string,
  fieldPath: string,
  errors: string[],
): void {
  if (isAbsent(value)) {
    return;
  }
  if (!isPlainObject(value)) {
    errors.push(
      `${label}: ${fieldPath} must be a mapping with 'from' and 'to'`,
    );
    return;
  }
  const fromMs = parseRfc3339(value.from);
  const toMs = parseRfc3339(value.to);
  if (fromMs === null) {
    errors.push(
      `${label}: invalid RFC 3339 timestamp '${String(value.from)}' in ${fieldPath}.from`,
    );
  }
  if (toMs === null) {
    errors.push(
      `${label}: invalid RFC 3339 timestamp '${String(value.to)}' in ${fieldPath}.to`,
    );
  }
  if (fromMs !== null && toMs !== null && fromMs > toMs) {
    errors.push(`${label}: ${fieldPath}.from must be <= to`);
  }
}

interface ResolveInBundleResult {
  readonly resolvedAbs: string | null;
  readonly fragment: string;
}

function resolveInBundleTarget(
  rawTarget: string,
  filePath: string,
  wikiDir: string,
  wikiReal: string,
  dirCache: Map<string, Set<string>>,
  label: string,
  kind: string,
  errors: string[],
  options: {
    readonly warnOnLeadingSlash?: boolean;
    readonly warnings?: string[];
    readonly allowDirectory?: boolean;
  } = {},
): ResolveInBundleResult {
  if (URI_SCHEME_PATTERN.test(rawTarget)) {
    if (/^file:/i.test(rawTarget)) {
      errors.push(
        `${label}: ${kind} '${rawTarget}' uses forbidden file: URI scheme`,
      );
    }
    return { resolvedAbs: null, fragment: "" };
  }

  const hashIndex = rawTarget.indexOf("#");
  const rawPath = hashIndex === -1 ? rawTarget : rawTarget.slice(0, hashIndex);
  const fragment = hashIndex === -1 ? "" : rawTarget.slice(hashIndex + 1);

  if (!rawPath) {
    return { resolvedAbs: filePath, fragment };
  }

  if (rawPath.includes("\\")) {
    errors.push(
      `${label}: ${kind} '${rawTarget}' must use forward slashes '/'`,
    );
    return { resolvedAbs: null, fragment };
  }

  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(rawPath);
  } catch {
    errors.push(
      `${label}: malformed percent-encoding in ${kind} '${rawTarget}'`,
    );
    return { resolvedAbs: null, fragment };
  }

  if (decodedPath.includes("\\")) {
    errors.push(
      `${label}: ${kind} '${rawTarget}' must use forward slashes '/'`,
    );
    return { resolvedAbs: null, fragment };
  }

  if (INTERNAL_SEGMENT_PATTERN.test(decodedPath)) {
    errors.push(
      `${label}: ${kind} '${rawTarget}' must not reference internal/`,
    );
    return { resolvedAbs: null, fragment };
  }

  if (
    decodedPath.startsWith("/") &&
    options.warnOnLeadingSlash &&
    options.warnings
  ) {
    options.warnings.push(
      `${label}: prefer file-relative link instead of '${rawTarget}' in Markdown body`,
    );
  }

  const resolved = decodedPath.startsWith("/")
    ? path.resolve(wikiDir, decodedPath.slice(1))
    : path.resolve(path.dirname(filePath), decodedPath);

  const relToWiki = toPosix(path.relative(wikiDir, resolved));
  if (relToWiki.startsWith("..") || path.isAbsolute(relToWiki)) {
    errors.push(`${label}: ${kind} '${rawTarget}' escapes wiki/ bundle root`);
    return { resolvedAbs: null, fragment };
  }

  if (
    !existsCaseSensitiveFile(
      wikiDir,
      relToWiki,
      dirCache,
      options.allowDirectory === true,
    )
  ) {
    errors.push(`${label}: broken ${kind} '${rawTarget}'`);
    return { resolvedAbs: null, fragment };
  }

  if (!isWithinRealDir(wikiReal, resolved)) {
    errors.push(`${label}: ${kind} '${rawTarget}' escapes wiki/ bundle root`);
    return { resolvedAbs: null, fragment };
  }

  return { resolvedAbs: resolved, fragment };
}

function isPathLikeSourceResource(resource: string): boolean {
  if (URI_SCHEME_PATTERN.test(resource)) {
    return true;
  }
  if (
    resource.startsWith("/") ||
    resource.startsWith("./") ||
    resource.startsWith("../")
  ) {
    return true;
  }
  return (
    !/\s/.test(resource) && (resource.endsWith(".md") || resource.includes("/"))
  );
}

function validateBlueprintBindings(
  fm: Record<string, unknown>,
  effectiveStatus: EffectiveStatus,
  rootDir: string,
  rootReal: string,
  dirCache: Map<string, Set<string>>,
  label: string,
  errors: string[],
): void {
  const legacyRenames = [
    ["x-blueprint-seams", "x-blueprint-contracts"],
    ["x-blueprint-oracles", "x-blueprint-gates"],
  ] as const;

  for (const [legacyKey, replacementKey] of legacyRenames) {
    if (Object.hasOwn(fm, legacyKey)) {
      errors.push(
        `${label}: legacy key '${legacyKey}' was renamed to '${replacementKey}'`,
      );
    }
  }

  const keys = [
    "x-blueprint-contracts",
    "x-blueprint-gates",
    "x-blueprint-config",
  ] as const;

  for (const key of keys) {
    const raw = fm[key];
    if (isAbsent(raw)) {
      continue;
    }
    if (!Array.isArray(raw)) {
      errors.push(
        `${label}: ${key} must be a list of repo-root-relative paths`,
      );
      continue;
    }

    for (const item of raw) {
      if (!isNonEmptyString(item)) {
        errors.push(`${label}: ${key} entries must be non-empty strings`);
        continue;
      }
      if (item.includes("\\")) {
        errors.push(
          `${label}: ${key} entry '${item}' must use forward slashes '/'`,
        );
        continue;
      }
      const segments = item.split("/");
      if (item.startsWith("/") || segments.includes("..")) {
        errors.push(
          `${label}: ${key} entry '${item}' must be a repo-root-relative path without '..' segments`,
        );
        continue;
      }
      if (INTERNAL_SEGMENT_PATTERN.test(item)) {
        errors.push(
          `${label}: ${key} entry '${item}' must not reference internal/`,
        );
        continue;
      }
      if (key === "x-blueprint-contracts" && TEST_OR_FAKE_PATTERN.test(item)) {
        errors.push(
          `${label}: ${key} entry '${item}' must not reference test or fake files`,
        );
        continue;
      }

      if (effectiveStatus !== "deprecated") {
        if (!existsCaseSensitiveFile(rootDir, item, dirCache)) {
          errors.push(`${label}: ${key} target '${item}' does not exist`);
          continue;
        }
        const absTarget = path.resolve(rootDir, item);
        if (!isWithinRealDir(rootReal, absTarget)) {
          errors.push(
            `${label}: ${key} target '${item}' escapes repository root`,
          );
        }
      }
    }
  }
}

function parseAndValidateDoc(
  filePath: string,
  rootDir: string,
  rootReal: string,
  wikiDir: string,
  wikiReal: string,
  dirCache: Map<string, Set<string>>,
  strict: boolean,
  nowMs: number,
  errors: string[],
  warnings: string[],
): ParsedDocument {
  const relPosix = toPosix(path.relative(wikiDir, filePath));
  const label = `wiki/${relPosix}`;
  const rawContent = readFileSync(filePath, "utf8");
  const { hasFrontmatter, frontmatter, body } = splitFrontmatter(
    rawContent,
    label,
    errors,
  );
  const fileName = path.basename(filePath);
  const isRootIndex = relPosix === "index.md";
  const isReserved = RESERVED_FILENAMES.has(fileName);
  const sourceIds = new Set<string>();

  if (isRootIndex) {
    if (!hasFrontmatter || !frontmatter) {
      if (!hasFrontmatter) {
        errors.push(
          `${label}: bundle-root index.md requires OKF v0.3 frontmatter`,
        );
      }
    } else {
      if (!isAbsent(frontmatter.type)) {
        errors.push(
          `${label}: reserved bundle-root index.md must not define 'type'`,
        );
      }
      if (frontmatter.okf_version !== "0.3") {
        errors.push(`${label}: okf_version must be the quoted string "0.3"`);
      }
      if (!isNonEmptyString(frontmatter.title)) {
        errors.push(
          `${label}: bundle-root index.md requires non-empty 'title'`,
        );
      }
      if (!isNonEmptyString(frontmatter.description)) {
        errors.push(
          `${label}: bundle-root index.md requires non-empty 'description'`,
        );
      }
      if (!isNonEmptyString(frontmatter.license)) {
        errors.push(
          `${label}: bundle-root index.md requires non-empty 'license'`,
        );
      } else if (
        frontmatter.license.startsWith("/") ||
        frontmatter.license.startsWith("./") ||
        frontmatter.license.startsWith("../")
      ) {
        resolveInBundleTarget(
          frontmatter.license,
          filePath,
          wikiDir,
          wikiReal,
          dirCache,
          label,
          "license path",
          errors,
        );
      }
    }

    return {
      filePath,
      relPosix,
      hasFrontmatter,
      frontmatter,
      body,
      conceptType: null,
      effectiveStatus: "stable",
      sourceIds,
    };
  }

  if (isReserved) {
    if (hasFrontmatter) {
      if (fileName === "index.md") {
        errors.push(
          `${label}: subdirectory index.md must not have frontmatter`,
        );
      } else {
        errors.push(`${label}: log.md must not have frontmatter`);
      }
    }
    return {
      filePath,
      relPosix,
      hasFrontmatter,
      frontmatter: null,
      body,
      conceptType: null,
      effectiveStatus: "stable",
      sourceIds,
    };
  }

  // Non-reserved markdown file (Concept)
  const reportTypeOrMetaIssue = (msg: string): void => {
    if (strict) {
      errors.push(msg);
    } else {
      warnings.push(msg);
    }
  };

  let conceptType: string | null = null;
  let effectiveStatus: EffectiveStatus = "stable";

  if (!hasFrontmatter || !frontmatter) {
    if (!hasFrontmatter) {
      reportTypeOrMetaIssue(
        `${label}: non-reserved markdown file is missing frontmatter 'type'`,
      );
    }
    return {
      filePath,
      relPosix,
      hasFrontmatter,
      frontmatter: null,
      body,
      conceptType: null,
      effectiveStatus: "stable",
      sourceIds,
    };
  }

  if (!isNonEmptyString(frontmatter.type)) {
    reportTypeOrMetaIssue(
      `${label}: non-reserved markdown file is missing frontmatter 'type'`,
    );
  } else {
    conceptType = frontmatter.type.trim();
    const expectedManaged = getManagedExpectedType(relPosix);
    if (expectedManaged) {
      if (conceptType !== expectedManaged) {
        reportTypeOrMetaIssue(
          `${label}: expected type '${expectedManaged}' in managed section (found '${conceptType}')`,
        );
      }
    } else if (strict && !KNOWN_CONCEPT_TYPES.has(conceptType)) {
      warnings.push(
        `${label}: unknown concept type '${conceptType}' outside canonical set`,
      );
    }
  }

  if (!isNonEmptyString(frontmatter.title)) {
    reportTypeOrMetaIssue(`${label}: concept is missing non-empty 'title'`);
  }
  if (!isNonEmptyString(frontmatter.description)) {
    reportTypeOrMetaIssue(
      `${label}: concept is missing non-empty 'description'`,
    );
  }

  if (!isAbsent(frontmatter.tags)) {
    for (const tag of asList(frontmatter.tags)) {
      if (!isNonEmptyString(tag)) {
        errors.push(`${label}: tags must contain non-empty strings`);
        break;
      }
    }
  }

  if (isAbsent(frontmatter.status)) {
    effectiveStatus = "stable";
  } else if (
    typeof frontmatter.status === "string" &&
    VALID_STATUSES.has(frontmatter.status)
  ) {
    effectiveStatus = frontmatter.status as EffectiveStatus;
  } else {
    errors.push(
      `${label}: invalid status '${String(frontmatter.status)}' (expected draft, stable, or deprecated)`,
    );
    effectiveStatus = "invalid";
  }

  if (
    !isAbsent(frontmatter.superseded_by) &&
    effectiveStatus !== "deprecated"
  ) {
    errors.push(
      `${label}: superseded_by is only valid when status is 'deprecated'`,
    );
  } else if (
    effectiveStatus === "deprecated" &&
    isAbsent(frontmatter.superseded_by)
  ) {
    warnings.push(`${label}: deprecated concept has no superseded_by target`);
  }

  if (!isAbsent(frontmatter.stale_after)) {
    const staleMs = parseRfc3339(frontmatter.stale_after);
    if (staleMs === null) {
      errors.push(
        `${label}: invalid RFC 3339 timestamp '${String(frontmatter.stale_after)}' in stale_after`,
      );
    } else if (nowMs >= staleMs) {
      warnings.push(
        `${label}: concept is stale (stale_after ${String(frontmatter.stale_after)})`,
      );
    }
  }

  let generatedAtMs: number | null = null;
  if (!isAbsent(frontmatter.generated)) {
    if (!isPlainObject(frontmatter.generated)) {
      errors.push(`${label}: generated must be a mapping`);
    } else {
      if (!isValidActor(frontmatter.generated.by)) {
        errors.push(
          `${label}: invalid actor '${String(frontmatter.generated.by)}' in generated.by`,
        );
      }
      if (!isAbsent(frontmatter.generated.at)) {
        const atMs = parseRfc3339(frontmatter.generated.at);
        if (atMs === null) {
          errors.push(
            `${label}: invalid RFC 3339 timestamp '${String(frontmatter.generated.at)}' in generated.at`,
          );
        } else {
          generatedAtMs = atMs;
        }
      }
    }
  }

  const validVerifiedTimestamps: number[] = [];
  if (!isAbsent(frontmatter.verified)) {
    const items = asList(frontmatter.verified);
    items.forEach((entry, idx) => {
      if (!isPlainObject(entry)) {
        errors.push(`${label}: verified[${idx}] must be a mapping`);
        return;
      }
      const actorOk = isValidActor(entry.by);
      if (!actorOk) {
        errors.push(
          `${label}: invalid actor '${String(entry.by)}' in verified[${idx}].by`,
        );
      }
      const atMs = parseRfc3339(entry.at);
      if (atMs === null) {
        errors.push(
          `${label}: invalid RFC 3339 timestamp '${String(entry.at)}' in verified[${idx}].at`,
        );
      }
      if (actorOk && atMs !== null) {
        validVerifiedTimestamps.push(atMs);
      }
    });
  }

  if (effectiveStatus === "stable") {
    const currentVerified = validVerifiedTimestamps.filter(
      (atMs) => generatedAtMs === null || atMs >= generatedAtMs,
    );
    if (currentVerified.length === 0) {
      if (validVerifiedTimestamps.length > 0) {
        warnings.push(
          `${label}: stable concept is unverified (all verified events predate generated.at)`,
        );
      } else {
        warnings.push(`${label}: stable concept is unverified`);
      }
    }
  }

  validateUsageWindow(frontmatter.usage_window, label, "usage_window", errors);

  if (!isAbsent(frontmatter.sources)) {
    const sourcesList = asList(frontmatter.sources);
    sourcesList.forEach((entry, idx) => {
      if (!isPlainObject(entry)) {
        errors.push(`${label}: sources[${idx}] must be a mapping`);
        return;
      }
      if (!isNonEmptyString(entry.resource)) {
        errors.push(
          `${label}: sources[${idx}].resource must be a non-empty string`,
        );
      } else if (isPathLikeSourceResource(entry.resource)) {
        resolveInBundleTarget(
          entry.resource,
          filePath,
          wikiDir,
          wikiReal,
          dirCache,
          label,
          `sources[${idx}].resource`,
          errors,
        );
      }

      if (!isAbsent(entry.id)) {
        if (!isNonEmptyString(entry.id) || /\s/.test(entry.id)) {
          errors.push(
            `${label}: sources[${idx}].id must be a non-empty string without whitespace`,
          );
        } else if (sourceIds.has(entry.id)) {
          errors.push(`${label}: duplicate sources[].id '${entry.id}'`);
        } else {
          sourceIds.add(entry.id);
        }
      }

      if (!isAbsent(entry.title) && !isNonEmptyString(entry.title)) {
        errors.push(
          `${label}: sources[${idx}].title must be a non-empty string`,
        );
      }

      if (!isAbsent(entry.author) && !isValidActor(entry.author)) {
        errors.push(
          `${label}: invalid actor '${String(entry.author)}' in sources[${idx}].author`,
        );
      }

      if (
        !isAbsent(entry.usage_count) &&
        (typeof entry.usage_count !== "number" ||
          !Number.isFinite(entry.usage_count) ||
          entry.usage_count < 0)
      ) {
        errors.push(
          `${label}: sources[${idx}].usage_count must be a non-negative finite number`,
        );
      }

      if (!isAbsent(entry.last_modified)) {
        if (parseRfc3339(entry.last_modified) === null) {
          errors.push(
            `${label}: invalid RFC 3339 timestamp '${String(entry.last_modified)}' in sources[${idx}].last_modified`,
          );
        }
      }

      validateUsageWindow(
        entry.usage_window,
        label,
        `sources[${idx}].usage_window`,
        errors,
      );
    });
  }

  // Other OKF standard path fields (§6.2, §10.2)
  for (const pathKey of ["resource", "computation"] as const) {
    const val = frontmatter[pathKey];
    if (!isAbsent(val)) {
      if (!isNonEmptyString(val)) {
        errors.push(`${label}: ${pathKey} must be a non-empty string`);
      } else {
        resolveInBundleTarget(
          val,
          filePath,
          wikiDir,
          wikiReal,
          dirCache,
          label,
          pathKey,
          errors,
        );
      }
    }
  }

  for (const nestedKey of ["executor", "attester"] as const) {
    const obj = frontmatter[nestedKey];
    if (isPlainObject(obj) && !isAbsent(obj.resource)) {
      if (!isNonEmptyString(obj.resource)) {
        errors.push(
          `${label}: ${nestedKey}.resource must be a non-empty string`,
        );
      } else {
        resolveInBundleTarget(
          obj.resource,
          filePath,
          wikiDir,
          wikiReal,
          dirCache,
          label,
          `${nestedKey}.resource`,
          errors,
        );
      }
    }
  }

  validateBlueprintBindings(
    frontmatter,
    effectiveStatus,
    rootDir,
    rootReal,
    dirCache,
    label,
    errors,
  );

  return {
    filePath,
    relPosix,
    hasFrontmatter,
    frontmatter,
    body,
    conceptType,
    effectiveStatus,
    sourceIds,
  };
}

function checkSupersededByTarget(
  doc: ParsedDocument,
  docsByPath: ReadonlyMap<string, ParsedDocument>,
  wikiDir: string,
  wikiReal: string,
  dirCache: Map<string, Set<string>>,
  errors: string[],
): void {
  if (
    doc.effectiveStatus !== "deprecated" ||
    !doc.frontmatter ||
    isAbsent(doc.frontmatter.superseded_by)
  ) {
    return;
  }

  const label = `wiki/${doc.relPosix}`;
  const raw = doc.frontmatter.superseded_by;
  if (!isNonEmptyString(raw)) {
    errors.push(`${label}: superseded_by must be a non-empty path string`);
    return;
  }
  if (raw.includes("#")) {
    errors.push(`${label}: superseded_by '${raw}' must not contain a fragment`);
    return;
  }

  const { resolvedAbs } = resolveInBundleTarget(
    raw,
    doc.filePath,
    wikiDir,
    wikiReal,
    dirCache,
    label,
    "superseded_by",
    errors,
  );
  if (!resolvedAbs) {
    return;
  }
  if (resolvedAbs === doc.filePath) {
    errors.push(`${label}: superseded_by must not reference itself`);
    return;
  }
  const targetDoc = docsByPath.get(resolvedAbs);
  if (!targetDoc || targetDoc.conceptType === null) {
    errors.push(
      `${label}: superseded_by '${raw}' must target a valid concept with 'type'`,
    );
  }
}

function checkBodyLinksFootnotesAndInternals(
  doc: ParsedDocument,
  docsByPath: ReadonlyMap<string, ParsedDocument>,
  wikiDir: string,
  wikiReal: string,
  dirCache: Map<string, Set<string>>,
  headingCache: Map<string, Set<string>>,
  errors: string[],
  warnings: string[],
): void {
  const label = `wiki/${doc.relPosix}`;
  const strippedAllCode = stripCode(doc.body);

  const getSlugs = (mdPath: string): Set<string> => {
    let cached = headingCache.get(mdPath);
    if (!cached) {
      const targetDoc = docsByPath.get(mdPath);
      const bodyToScan = targetDoc
        ? targetDoc.body
        : readFileSync(mdPath, "utf8");
      cached = extractHeadingSlugsFromBody(bodyToScan);
      headingCache.set(mdPath, cached);
    }
    return cached;
  };

  const bodyTargets: Array<{
    readonly rawTarget: string;
    readonly allowDirectory: boolean;
  }> = [];
  for (const match of strippedAllCode.matchAll(INLINE_LINK_PATTERN)) {
    if (match[1]) {
      bodyTargets.push({ rawTarget: match[1], allowDirectory: true });
    }
  }
  for (const match of strippedAllCode.matchAll(IMAGE_PATTERN)) {
    if (match[1]) {
      bodyTargets.push({ rawTarget: match[1], allowDirectory: false });
    }
  }
  for (const match of strippedAllCode.matchAll(REF_LINK_DEF_PATTERN)) {
    if (match[2]) {
      bodyTargets.push({ rawTarget: match[2], allowDirectory: true });
    }
  }

  for (const { rawTarget, allowDirectory } of bodyTargets) {
    const { resolvedAbs, fragment } = resolveInBundleTarget(
      rawTarget,
      doc.filePath,
      wikiDir,
      wikiReal,
      dirCache,
      label,
      "link",
      errors,
      { warnOnLeadingSlash: true, warnings, allowDirectory },
    );

    if (
      resolvedAbs &&
      fragment &&
      resolvedAbs.endsWith(".md") &&
      statSync(resolvedAbs).isFile() &&
      !getSlugs(resolvedAbs).has(fragment.toLowerCase())
    ) {
      errors.push(`${label}: broken anchor '${rawTarget}'`);
    }
  }

  // Footnote attribution check (§4.2, §5.1)
  if (!RESERVED_FILENAMES.has(path.basename(doc.filePath))) {
    const refLabels = new Set<string>();
    const defLabels = new Set<string>();
    for (const match of strippedAllCode.matchAll(FOOTNOTE_REF_PATTERN)) {
      if (match[1]) {
        refLabels.add(match[1]);
      }
    }
    for (const match of strippedAllCode.matchAll(FOOTNOTE_DEF_PATTERN)) {
      if (match[1]) {
        defLabels.add(match[1]);
      }
    }

    for (const ref of refLabels) {
      if (!doc.sourceIds.has(ref)) {
        errors.push(
          `${label}: footnote '[^${ref}]' has no matching sources[].id`,
        );
      }
      if (!defLabels.has(ref)) {
        errors.push(
          `${label}: footnote '[^${ref}]' is missing its '[^${ref}]: ...' definition`,
        );
      }
    }
    for (const def of defLabels) {
      if (!refLabels.has(def)) {
        errors.push(`${label}: unused footnote definition '[^${def}]:'`);
      }
    }
  }

  // Surgical */internal/* ban (Rule 18 Tiers 2 & 3)
  if (
    !RESERVED_FILENAMES.has(path.basename(doc.filePath)) &&
    doc.effectiveStatus !== "deprecated"
  ) {
    const firstSegment = doc.relPosix.split("/")[0];
    if (firstSegment === "modules" || firstSegment === "journeys") {
      if (ANY_INTERNAL_DIR_PATTERN.test(stripExternalUrls(doc.body))) {
        errors.push(
          `${label}: module and journey specs must not reference 'internal/'`,
        );
      }
    } else if (
      CONCRETE_INTERNAL_PATH_PATTERN.test(
        stripExternalUrls(stripFencedCode(doc.body)),
      )
    ) {
      errors.push(
        `${label}: concrete 'internal/<file>' path reference is forbidden in wiki/`,
      );
    }
  }
}

function hasNonEmptyBindingArray(
  fm: Record<string, unknown> | null,
  key: string,
): boolean {
  if (!fm) {
    return false;
  }
  const value = fm[key];
  return Array.isArray(value) && value.length > 0;
}

function extractIndexLinkedTargets(
  indexDoc: ParsedDocument,
  wikiDir: string,
): Set<string> {
  const indexBody = stripCode(indexDoc.body);
  const indexDir = path.dirname(indexDoc.filePath);
  const rawTargets: string[] = [];

  for (const match of indexBody.matchAll(INLINE_LINK_PATTERN)) {
    if (match[1]) {
      rawTargets.push(match[1]);
    }
  }
  for (const match of indexBody.matchAll(REF_LINK_DEF_PATTERN)) {
    if (match[2]) {
      rawTargets.push(match[2]);
    }
  }

  const linkedTargets = new Set<string>();
  for (const rawTarget of rawTargets) {
    if (URI_SCHEME_PATTERN.test(rawTarget) || rawTarget.startsWith("#")) {
      continue;
    }
    const [targetPath = ""] = rawTarget.split("#");
    if (!targetPath) {
      continue;
    }
    try {
      const decoded = decodeURIComponent(targetPath);
      const resolved = decoded.startsWith("/")
        ? path.resolve(wikiDir, decoded.slice(1))
        : path.resolve(indexDir, decoded);
      linkedTargets.add(resolved);
    } catch {
      // Malformed URI already reported by body link check
    }
  }

  return linkedTargets;
}

function checkStrictCoverage(
  rootDir: string,
  wikiDir: string,
  docsByPath: ReadonlyMap<string, ParsedDocument>,
  errors: string[],
  warnings: string[],
): void {
  // Rule 22: Spec-first module coverage
  const codeModules = new Set<string>();
  for (const relRoot of MODULE_ROOTS) {
    const absRoot = path.join(rootDir, relRoot);
    if (!existsSync(absRoot)) {
      continue;
    }
    for (const entry of readdirSync(absRoot, { withFileTypes: true })) {
      if (entry.isDirectory() && !entry.name.startsWith(".")) {
        codeModules.add(entry.name);
      }
    }
  }

  const modulesWikiDir = path.join(wikiDir, "modules");
  for (const name of [...codeModules].sort()) {
    const docPath = path.join(modulesWikiDir, `${name}.md`);
    const parsedDoc = docsByPath.get(docPath);
    if (!parsedDoc) {
      errors.push(`wiki/modules/${name}.md: missing doc for module '${name}'`);
      continue;
    }
    if (!hasHeadingAndBodyContent(parsedDoc.body)) {
      errors.push(
        `wiki/modules/${name}.md: module doc must contain a heading and body content`,
      );
    }
    if (parsedDoc.effectiveStatus === "deprecated") {
      errors.push(
        `wiki/modules/${name}.md: active code module '${name}' cannot have status 'deprecated'`,
      );
    } else if (parsedDoc.effectiveStatus === "draft") {
      warnings.push(
        `wiki/modules/${name}.md: active code module '${name}' is still marked status 'draft'`,
      );
    }
  }

  // Recursive module & journey concept checks (OKF §3 nested subdirectories)
  for (const parsedDoc of docsByPath.values()) {
    if (RESERVED_FILENAMES.has(path.basename(parsedDoc.filePath))) {
      continue;
    }
    const segments = parsedDoc.relPosix.split("/");
    const section = segments[0];

    if (section === "modules" && parsedDoc.effectiveStatus === "stable") {
      const moduleKey = (segments[1] ?? "").replace(/\.md$/, "");
      if (!codeModules.has(moduleKey)) {
        errors.push(
          `wiki/${parsedDoc.relPosix}: orphaned stable module doc (no matching code module '${moduleKey}')`,
        );
      }
      if (
        !hasNonEmptyBindingArray(parsedDoc.frontmatter, "x-blueprint-contracts")
      ) {
        errors.push(
          `wiki/${parsedDoc.relPosix}: stable Module Spec requires at least one x-blueprint-contracts entry`,
        );
      }
      if (
        !hasNonEmptyBindingArray(parsedDoc.frontmatter, "x-blueprint-gates")
      ) {
        errors.push(
          `wiki/${parsedDoc.relPosix}: stable Module Spec requires at least one x-blueprint-gates entry`,
        );
      }
    }

    if (
      section === "journeys" &&
      parsedDoc.effectiveStatus === "stable" &&
      !hasNonEmptyBindingArray(parsedDoc.frontmatter, "x-blueprint-gates")
    ) {
      errors.push(
        `wiki/${parsedDoc.relPosix}: stable User Journey requires at least one x-blueprint-gates entry`,
      );
    }

    if (
      (section === "modules" ||
        section === "journeys" ||
        parsedDoc.conceptType === "Module Spec" ||
        parsedDoc.conceptType === "User Journey") &&
      parsedDoc.effectiveStatus !== "deprecated" &&
      parsedDoc.frontmatter &&
      Array.isArray(parsedDoc.frontmatter["x-blueprint-gates"])
    ) {
      for (const entry of parsedDoc.frontmatter["x-blueprint-gates"]) {
        if (isNonEmptyString(entry) && !entry.startsWith("gates/")) {
          errors.push(
            `wiki/${parsedDoc.relPosix}: x-blueprint-gates entry '${entry}' on Module Spec / User Journey must live under 'gates/'`,
          );
        }
      }
    }
  }

  // Rule 24: Recursive section indexes (supports inline + ref links, excludes images)
  for (const section of INDEXED_WIKI_SECTIONS) {
    const sectionDir = path.join(wikiDir, section);
    const sectionDocs = [...docsByPath.values()]
      .filter(
        (doc) =>
          doc.relPosix.startsWith(`${section}/`) &&
          !RESERVED_FILENAMES.has(path.basename(doc.filePath)),
      )
      .sort((a, b) => a.relPosix.localeCompare(b.relPosix));

    if (sectionDocs.length === 0) {
      continue;
    }

    const rootIndexPath = path.join(sectionDir, "index.md");
    const rootIndexDoc = docsByPath.get(rootIndexPath);
    if (!rootIndexDoc) {
      errors.push(
        `wiki/${section}/index.md: required section index is missing`,
      );
      continue;
    }

    const rootLinked = extractIndexLinkedTargets(rootIndexDoc, wikiDir);
    const dirIndexCache = new Map<string, Set<string>>();
    const checkedSubdirLinks = new Set<string>();

    for (const doc of sectionDocs) {
      const docDir = path.dirname(doc.filePath);
      if (docDir === sectionDir) {
        const docName = path.basename(doc.filePath);
        if (!rootLinked.has(doc.filePath)) {
          errors.push(
            `wiki/${section}/index.md: missing link to './${docName}'`,
          );
        }
        continue;
      }

      // Nested concept inside wiki/<section>/<subdir>/...
      const subdirIndexPath = path.join(docDir, "index.md");
      const subdirIndexDoc = docsByPath.get(subdirIndexPath);
      if (subdirIndexDoc) {
        let subdirLinked = dirIndexCache.get(docDir);
        if (!subdirLinked) {
          subdirLinked = extractIndexLinkedTargets(subdirIndexDoc, wikiDir);
          dirIndexCache.set(docDir, subdirLinked);
        }
        const docName = path.basename(doc.filePath);
        if (!subdirLinked.has(doc.filePath)) {
          const indexRel = toPosix(path.relative(wikiDir, subdirIndexPath));
          errors.push(`wiki/${indexRel}: missing link to './${docName}'`);
        }

        // Also ensure parent directory index links this nested subdirectory or its index.md
        if (!checkedSubdirLinks.has(docDir)) {
          checkedSubdirLinks.add(docDir);
          const relSubdir = toPosix(path.relative(sectionDir, docDir));
          const topSubdir = path.join(
            sectionDir,
            relSubdir.split("/")[0] ?? "",
          );
          const topSubdirIndex = path.join(topSubdir, "index.md");
          if (
            !rootLinked.has(topSubdir) &&
            !rootLinked.has(topSubdirIndex) &&
            !rootLinked.has(docDir) &&
            !rootLinked.has(subdirIndexPath)
          ) {
            errors.push(
              `wiki/${section}/index.md: missing link to './${relSubdir}/'`,
            );
          }
        }
      } else if (!rootLinked.has(doc.filePath)) {
        const relFromSection = toPosix(path.relative(sectionDir, doc.filePath));
        errors.push(
          `wiki/${section}/index.md: missing link to './${relFromSection}'`,
        );
      }
    }
  }
}

export function lintWiki(
  rootDir: string,
  options: WikiLintOptions = {},
): WikiLintResult {
  const wikiDir = path.join(rootDir, "wiki");
  const errors: string[] = [];
  const warnings: string[] = [];
  const strict = options.strict === true;
  const nowMs = (options.now ?? new Date()).getTime();

  if (!existsSync(wikiDir) || !statSync(wikiDir).isDirectory()) {
    return { errors: ["wiki/: directory does not exist"], warnings };
  }

  const rootReal = realpathSync(rootDir);
  const wikiReal = realpathSync(wikiDir);
  const dirCache = new Map<string, Set<string>>();

  if (!existsSync(path.join(wikiDir, "index.md"))) {
    errors.push("wiki/index.md: required root index file is missing");
  }

  const files = walkMarkdownFiles(wikiDir, wikiReal);
  const docsByPath = new Map<string, ParsedDocument>();

  for (const filePath of files) {
    const parsed = parseAndValidateDoc(
      filePath,
      rootDir,
      rootReal,
      wikiDir,
      wikiReal,
      dirCache,
      strict,
      nowMs,
      errors,
      warnings,
    );
    docsByPath.set(filePath, parsed);
  }

  const headingCache = new Map<string, Set<string>>();
  for (const doc of docsByPath.values()) {
    checkSupersededByTarget(
      doc,
      docsByPath,
      wikiDir,
      wikiReal,
      dirCache,
      errors,
    );
    checkBodyLinksFootnotesAndInternals(
      doc,
      docsByPath,
      wikiDir,
      wikiReal,
      dirCache,
      headingCache,
      errors,
      warnings,
    );
  }

  if (strict) {
    checkStrictCoverage(rootDir, wikiDir, docsByPath, errors, warnings);
  }

  return { errors, warnings };
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  const strict = process.argv.includes("--strict");
  const { errors, warnings } = lintWiki(process.cwd(), { strict });
  for (const warning of warnings) {
    console.warn(`WARN: ${warning}`);
  }
  if (errors.length > 0) {
    for (const error of errors) {
      console.error(`ERROR: ${error}`);
    }
    process.exit(1);
  }
  const warningNote =
    warnings.length > 0 ? ` (${warnings.length} warning(s))` : "";
  console.log(
    `wiki-lint passed${strict ? " (strict)" : ""} with zero errors${warningNote}.`,
  );
}
