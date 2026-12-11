import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const MODULE_ROOTS = [
  path.join("packages", "domain", "src"),
  path.join("apps", "api", "src", "modules"),
  path.join("apps", "web", "src", "features"),
];

const LINK_PATTERN = /(?<!!)\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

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

function stripCode(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, "")
    .replace(/~~~[\s\S]*?~~~/g, "")
    .replace(/`[^`\n]+`/g, "");
}

function checkLinks(wikiDir: string, filePath: string, errors: string[]): void {
  const relFile = path.relative(wikiDir, filePath);
  const content = stripCode(readFileSync(filePath, "utf8"));

  for (const match of content.matchAll(LINK_PATTERN)) {
    const rawTarget = match[1];
    if (!rawTarget || /^(?:https?:|mailto:|#)/i.test(rawTarget)) {
      continue;
    }

    const [targetPath = ""] = rawTarget.split("#");
    if (!targetPath) {
      continue;
    }

    if (targetPath.startsWith("/")) {
      errors.push(
        `wiki/${relFile}: use file-relative link instead of '${rawTarget}'`,
      );
      continue;
    }

    const resolved = path.resolve(path.dirname(filePath), targetPath);
    const relativeToWiki = path.relative(wikiDir, resolved);
    if (relativeToWiki.startsWith("..") || path.isAbsolute(relativeToWiki)) {
      errors.push(
        `wiki/${relFile}: link '${rawTarget}' escapes wiki/ directory`,
      );
      continue;
    }

    if (!existsSync(resolved) || !statSync(resolved).isFile()) {
      errors.push(`wiki/${relFile}: broken link '${rawTarget}'`);
    }
  }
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

  for (const name of [...modules].sort()) {
    const docPath = path.join(wikiDir, "modules", `${name}.md`);
    if (!existsSync(docPath)) {
      errors.push(`wiki/modules/${name}.md: missing doc for module '${name}'`);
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

  for (const filePath of walkMarkdownFiles(wikiDir)) {
    checkLinks(wikiDir, filePath, errors);
  }

  if (options.strict) {
    checkModuleCoverage(rootDir, wikiDir, errors);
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
