import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const MODULE_ROOTS = [
  path.join("packages", "domain", "src"),
  path.join("apps", "api", "src", "modules"),
  path.join("apps", "web", "src", "features"),
];

const INDEXED_WIKI_SECTIONS = ["modules", "adr", "designs"];

const LINK_PATTERN = /(?<!!)\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
const HEADING_PATTERN = /^#{1,6}\s+(.+?)\s*#*$/gm;
const DEPRECATED_STATUS_PATTERN =
  /^\s*(?:-\s*)?(?:\*\*)?Status:(?:\*\*)?\s*Deprecated\b/im;

function walkMarkdownFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkMarkdownFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function stripFencedCode(markdown: string): string {
  return markdown.replace(/```[\s\S]*?```/g, "").replace(/~~~[\s\S]*?~~~/g, "");
}

function stripCode(markdown: string): string {
  return stripFencedCode(markdown).replace(/`[^`\n]+`/g, "");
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

function extractHeadingSlugs(filePath: string): Set<string> {
  const content = stripFencedCode(readFileSync(filePath, "utf8"));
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

function checkLinks(
  rootDir: string,
  wikiDir: string,
  filePath: string,
  headingCache: Map<string, Set<string>>,
  errors: string[],
): void {
  const relFile = path.relative(wikiDir, filePath);
  const content = stripCode(readFileSync(filePath, "utf8"));

  const getSlugs = (mdPath: string): Set<string> => {
    let cached = headingCache.get(mdPath);
    if (!cached) {
      cached = extractHeadingSlugs(mdPath);
      headingCache.set(mdPath, cached);
    }
    return cached;
  };

  for (const match of content.matchAll(LINK_PATTERN)) {
    const rawTarget = match[1];
    if (!rawTarget || /^(?:https?:|mailto:)/i.test(rawTarget)) {
      continue;
    }

    const hashIndex = rawTarget.indexOf("#");
    const targetPath =
      hashIndex === -1 ? rawTarget : rawTarget.slice(0, hashIndex);
    const fragment = hashIndex === -1 ? "" : rawTarget.slice(hashIndex + 1);

    if (!targetPath) {
      if (fragment && !getSlugs(filePath).has(fragment.toLowerCase())) {
        errors.push(`wiki/${relFile}: broken anchor '${rawTarget}'`);
      }
      continue;
    }

    if (targetPath.startsWith("/")) {
      errors.push(
        `wiki/${relFile}: use file-relative link instead of '${rawTarget}'`,
      );
      continue;
    }

    const resolved = path.resolve(path.dirname(filePath), targetPath);
    const relativeToRoot = path.relative(rootDir, resolved);
    if (relativeToRoot.startsWith("..") || path.isAbsolute(relativeToRoot)) {
      errors.push(
        `wiki/${relFile}: link '${rawTarget}' escapes repository root`,
      );
      continue;
    }

    if (!existsSync(resolved) || !statSync(resolved).isFile()) {
      errors.push(`wiki/${relFile}: broken link '${rawTarget}'`);
      continue;
    }

    if (
      fragment &&
      resolved.endsWith(".md") &&
      !getSlugs(resolved).has(fragment.toLowerCase())
    ) {
      errors.push(`wiki/${relFile}: broken anchor '${rawTarget}'`);
    }
  }
}

function hasHeadingAndBody(filePath: string): boolean {
  const lines = readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  const hasHeading = lines.some((line) => /^#\s+\S/.test(line));
  const hasBody = lines.some((line) => !line.startsWith("#"));
  return hasHeading && hasBody;
}

function checkModuleCoverage(
  rootDir: string,
  wikiDir: string,
  errors: string[],
): void {
  const modules = new Set<string>();
  for (const relRoot of MODULE_ROOTS) {
    const absRoot = path.join(rootDir, relRoot);
    if (!existsSync(absRoot)) {
      continue;
    }
    for (const entry of readdirSync(absRoot, { withFileTypes: true })) {
      if (entry.isDirectory() && !entry.name.startsWith(".")) {
        modules.add(entry.name);
      }
    }
  }

  const modulesWikiDir = path.join(wikiDir, "modules");
  for (const name of [...modules].sort()) {
    const docPath = path.join(modulesWikiDir, `${name}.md`);
    if (!existsSync(docPath)) {
      errors.push(`wiki/modules/${name}.md: missing doc for module '${name}'`);
    } else if (!hasHeadingAndBody(docPath)) {
      errors.push(
        `wiki/modules/${name}.md: module doc must contain a heading and body content`,
      );
    }
  }

  if (existsSync(modulesWikiDir) && statSync(modulesWikiDir).isDirectory()) {
    for (const entry of readdirSync(modulesWikiDir, { withFileTypes: true })) {
      if (
        !entry.isFile() ||
        !entry.name.endsWith(".md") ||
        entry.name === "index.md"
      ) {
        continue;
      }
      const name = entry.name.slice(0, -3);
      if (modules.has(name)) {
        continue;
      }
      const content = readFileSync(
        path.join(modulesWikiDir, entry.name),
        "utf8",
      );
      if (!DEPRECATED_STATUS_PATTERN.test(content)) {
        errors.push(
          `wiki/modules/${entry.name}: orphaned doc (no matching code module '${name}')`,
        );
      }
    }
  }
}

function checkSectionIndexes(wikiDir: string, errors: string[]): void {
  for (const section of INDEXED_WIKI_SECTIONS) {
    const sectionDir = path.join(wikiDir, section);
    if (!existsSync(sectionDir) || !statSync(sectionDir).isDirectory()) {
      continue;
    }

    const docs = readdirSync(sectionDir, { withFileTypes: true })
      .filter(
        (entry) =>
          entry.isFile() &&
          entry.name.endsWith(".md") &&
          entry.name !== "index.md",
      )
      .map((entry) => entry.name)
      .sort();

    if (docs.length === 0) {
      continue;
    }

    const indexPath = path.join(sectionDir, "index.md");
    if (!existsSync(indexPath)) {
      errors.push(
        `wiki/${section}/index.md: required section index is missing`,
      );
      continue;
    }

    const indexContent = stripCode(readFileSync(indexPath, "utf8"));
    const linkedTargets = new Set<string>();
    for (const match of indexContent.matchAll(LINK_PATTERN)) {
      const rawTarget = match[1];
      if (!rawTarget || /^(?:https?:|mailto:|#)/i.test(rawTarget)) {
        continue;
      }
      const [targetPath = ""] = rawTarget.split("#");
      if (targetPath && !targetPath.startsWith("/")) {
        linkedTargets.add(path.resolve(sectionDir, targetPath));
      }
    }

    for (const docName of docs) {
      const docPath = path.join(sectionDir, docName);
      if (!linkedTargets.has(docPath)) {
        errors.push(`wiki/${section}/index.md: missing link to './${docName}'`);
      }
    }
  }
}

export function lintWiki(
  rootDir: string,
  options: { readonly strict?: boolean } = {},
): string[] {
  const wikiDir = path.join(rootDir, "wiki");
  const errors: string[] = [];

  if (!existsSync(wikiDir) || !statSync(wikiDir).isDirectory()) {
    return ["wiki/: directory does not exist"];
  }

  if (!existsSync(path.join(wikiDir, "index.md"))) {
    errors.push("wiki/index.md: required root index file is missing");
  }

  const headingCache = new Map<string, Set<string>>();
  for (const filePath of walkMarkdownFiles(wikiDir)) {
    checkLinks(rootDir, wikiDir, filePath, headingCache, errors);
  }

  if (options.strict) {
    checkModuleCoverage(rootDir, wikiDir, errors);
    checkSectionIndexes(wikiDir, errors);
  }

  return errors;
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  const strict = process.argv.includes("--strict");
  const errors = lintWiki(process.cwd(), { strict });
  if (errors.length > 0) {
    for (const error of errors) {
      console.error(`ERROR: ${error}`);
    }
    process.exit(1);
  }
  console.log(`wiki-lint passed${strict ? " (strict)" : ""} with zero errors.`);
}
