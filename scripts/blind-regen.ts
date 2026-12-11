import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const SLICE_NAME_PATTERN = /^[a-z0-9-]+$/;
const KEPT_GATE_FILES = new Set(["gates/web-test-setup.ts"]);

export interface RegenManifest {
  readonly slice: string;
  readonly sourceRepoDir: string;
  readonly headCommit: string;
  readonly baselineCommit: string;
  readonly wipedInternalDirs: readonly string[];
  readonly protectedHashes: Readonly<Record<string, string>>;
}

export interface PrepareRegenOptions {
  readonly repoDir: string;
  readonly slice: string;
  readonly includeDomain?: boolean;
  readonly worktreeDir?: string;
  readonly manifestPath?: string;
  readonly skipInstall?: boolean;
  readonly allowDirty?: boolean;
}

export interface PrepareRegenResult {
  readonly worktreeDir: string;
  readonly manifestPath: string;
  readonly headCommit: string;
  readonly baselineCommit: string;
  readonly wipedInternalDirs: readonly string[];
  readonly inputBundle: readonly string[];
}

export interface VerifyRegenOptions {
  readonly worktreeDir: string;
  readonly manifestPath: string;
  readonly repoDir?: string;
  readonly skipRun?: boolean;
}

export interface VerifyRegenResult {
  readonly ok: boolean;
  readonly violations: readonly string[];
  readonly gatesPassed?: boolean;
  readonly verifyCiPassed?: boolean;
}

function toPosix(filePath: string): string {
  return filePath.split(path.sep).join("/");
}

function runGit(
  cwd: string,
  args: readonly string[],
): {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
} {
  const result = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
  });
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

function runGitChecked(cwd: string, args: readonly string[]): string {
  const result = runGit(cwd, args);
  if (result.status !== 0) {
    throw new Error(
      `git ${args.join(" ")} failed (${result.status}): ${result.stderr.trim() || result.stdout.trim()}`,
    );
  }
  return result.stdout;
}

function extractGitArchive(
  repoDir: string,
  commit: string,
  targetDir: string,
  paths?: readonly string[],
): void {
  mkdirSync(targetDir, { recursive: true });
  const archiveArgs = [
    "archive",
    "--format=tar",
    commit,
    ...(paths && paths.length > 0 ? ["--", ...paths] : []),
  ];
  const archive = spawnSync("git", archiveArgs, {
    cwd: repoDir,
    maxBuffer: 128 * 1024 * 1024,
  });
  if (archive.status !== 0) {
    const stderr = archive.stderr?.toString("utf8").trim() ?? "";
    throw new Error(
      `git ${archiveArgs.join(" ")} failed (${String(archive.status)}): ${stderr}`,
    );
  }

  const extract = spawnSync("tar", ["-xf", "-", "-C", targetDir], {
    input: archive.stdout,
  });
  if (extract.status !== 0) {
    const stderr = extract.stderr?.toString("utf8").trim() ?? "";
    throw new Error(
      `tar extraction into '${targetDir}' failed (${String(extract.status)}): ${stderr}`,
    );
  }
}

function sha256File(filePath: string): string {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

function collectFilesRecursively(baseDir: string, relDir: string): string[] {
  const absDir = path.join(baseDir, relDir);
  if (!existsSync(absDir) || !statSync(absDir).isDirectory()) {
    return [];
  }
  const results: string[] = [];
  const walk = (currAbs: string): void => {
    for (const entry of readdirSync(currAbs, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) {
        continue;
      }
      const nextAbs = path.join(currAbs, entry.name);
      if (entry.isDirectory()) {
        walk(nextAbs);
      } else if (entry.isFile()) {
        results.push(toPosix(path.relative(baseDir, nextAbs)));
      }
    }
  };
  walk(absDir);
  return results.sort();
}

function isNonReservedMarkdown(relPosix: string): boolean {
  return (
    relPosix.endsWith(".md") &&
    !relPosix.endsWith("/index.md") &&
    !relPosix.endsWith("/log.md")
  );
}

function collectProtectedFiles(worktreeDir: string, slice: string): string[] {
  const candidates = new Set<string>([
    ...collectFilesRecursively(worktreeDir, "wiki"),
    "AGENTS.md",
    "gates/web-test-setup.ts",
    "packages/domain/src/index.ts",
    `packages/domain/src/${slice}/contract.ts`,
    `packages/domain/src/${slice}/index.ts`,
    `apps/api/src/modules/${slice}/contract.ts`,
    `apps/api/src/modules/${slice}/index.ts`,
    `apps/web/src/features/${slice}/contract.ts`,
    `apps/web/src/features/${slice}/index.ts`,
    "apps/api/src/adapters/clock.ts",
    "apps/api/src/app.ts",
    "apps/web/src/api/client.ts",
    ".fallowrc.json",
    "biome.json",
    "package.json",
    "pnpm-workspace.yaml",
    "vitest.config.ts",
    "tsconfig.json",
    "tsconfig.base.json",
    "tsconfig.tools.json",
    "tsconfig.gates-web.json",
    "packages/domain/package.json",
    "packages/domain/tsconfig.json",
    "packages/domain/tsconfig.build.json",
    "apps/api/package.json",
    "apps/api/tsconfig.json",
    "apps/api/tsconfig.build.json",
    "apps/web/package.json",
    "apps/web/tsconfig.json",
  ]);

  return [...candidates]
    .filter((relPath) => {
      const fullPath = path.join(worktreeDir, relPath);
      return existsSync(fullPath) && statSync(fullPath).isFile();
    })
    .sort();
}

function parsePorcelainZ(output: string): Array<{
  readonly status: string;
  readonly path: string;
  readonly originalPath?: string;
}> {
  const entries: Array<{
    readonly status: string;
    readonly path: string;
    readonly originalPath?: string;
  }> = [];
  const tokens = output.split("\0");
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (!token || token.length < 4) {
      continue;
    }
    const status = token.slice(0, 2);
    const filePath = token.slice(3);
    if (status.includes("R") || status.includes("C")) {
      const originalPath = tokens[i + 1];
      i += 1;
      entries.push({
        status,
        path: filePath,
        ...(originalPath ? { originalPath } : {}),
      });
    } else {
      entries.push({ status, path: filePath });
    }
  }
  return entries;
}

function blindGatesDir(worktreeDir: string): void {
  const gatesDir = path.join(worktreeDir, "gates");
  if (!existsSync(gatesDir)) {
    return;
  }

  const prune = (dir: string): boolean => {
    let keptAny = false;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      const relPosix = toPosix(path.relative(worktreeDir, fullPath));
      if (entry.isDirectory()) {
        const subKept = prune(fullPath);
        if (!subKept) {
          rmSync(fullPath, { recursive: true, force: true });
        } else {
          keptAny = true;
        }
      } else if (KEPT_GATE_FILES.has(relPosix)) {
        keptAny = true;
      } else {
        rmSync(fullPath, { force: true });
      }
    }
    return keptAny;
  };

  prune(gatesDir);
}

export function prepareRegenExperiment(
  options: PrepareRegenOptions,
): PrepareRegenResult {
  const { slice } = options;
  const resolvedRepoDir = path.resolve(options.repoDir);
  if (!SLICE_NAME_PATTERN.test(slice)) {
    throw new Error(
      `Invalid slice name '${slice}' (expected lowercase kebab-case)`,
    );
  }

  const includeDomain = options.includeDomain !== false;

  if (!options.allowDirty) {
    const dirty = parsePorcelainZ(
      runGitChecked(resolvedRepoDir, [
        "status",
        "--porcelain=v1",
        "-z",
        "--untracked-files=all",
      ]),
    );
    const criticalDirty = dirty.filter(
      (entry) =>
        entry.path.startsWith("wiki/") ||
        entry.path.startsWith("gates/") ||
        entry.path.endsWith("/index.ts") ||
        entry.path.endsWith("/contract.ts") ||
        entry.path.endsWith("tsconfig.json") ||
        entry.path.endsWith("tsconfig.build.json") ||
        entry.path.startsWith("tsconfig.") ||
        entry.path === "AGENTS.md" ||
        entry.path === ".fallowrc.json" ||
        entry.path === "biome.json" ||
        entry.path === "package.json" ||
        entry.path === "pnpm-workspace.yaml" ||
        entry.path === "vitest.config.ts" ||
        entry.path === "apps/api/src/app.ts" ||
        entry.path === "apps/api/src/adapters/clock.ts" ||
        entry.path === "apps/web/src/api/client.ts",
    );
    if (criticalDirty.length > 0) {
      throw new Error(
        `Source repo has uncommitted Layer 1/2/3 changes (${criticalDirty.map((e) => e.path).join(", ")}). Commit first or pass --allow-dirty.`,
      );
    }
  }

  const headCommit = runGitChecked(resolvedRepoDir, [
    "rev-parse",
    "HEAD",
  ]).trim();
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const worktreeDir = options.worktreeDir
    ? path.resolve(resolvedRepoDir, options.worktreeDir)
    : path.join(os.tmpdir(), `regen-${slice}-${timestamp}`);
  const manifestPath = options.manifestPath
    ? path.resolve(resolvedRepoDir, options.manifestPath)
    : `${worktreeDir}.manifest.json`;

  if (existsSync(worktreeDir) && readdirSync(worktreeDir).length > 0) {
    throw new Error(
      `Target synthesis workspace already exists and is not empty: ${worktreeDir}`,
    );
  }

  const candidateInternalDirs = [
    ...(includeDomain ? [`packages/domain/src/${slice}/internal`] : []),
    `apps/api/src/modules/${slice}/internal`,
    `apps/web/src/features/${slice}/internal`,
  ];

  // Export a history-free snapshot of HEAD so the synthesis workspace has zero
  // access to deleted internal/ implementations or blinded gates/ tests via git.
  extractGitArchive(resolvedRepoDir, headCommit, worktreeDir);

  const wipedInternalDirs = candidateInternalDirs.filter((relDir) =>
    existsSync(path.join(worktreeDir, relDir)),
  );

  if (wipedInternalDirs.length === 0) {
    rmSync(worktreeDir, { recursive: true, force: true });
    throw new Error(
      `No internal/ directories found for slice '${slice}' (includeDomain=${String(includeDomain)})`,
    );
  }

  for (const relDir of wipedInternalDirs) {
    const fullDir = path.join(worktreeDir, relDir);
    rmSync(fullDir, { recursive: true, force: true });
    mkdirSync(fullDir, { recursive: true });
  }

  blindGatesDir(worktreeDir);

  // Initialize a fresh single-commit orphan repo AFTER wiping internal/ and
  // blinding gates/ so git status / git diff / git log cannot leak history.
  runGitChecked(worktreeDir, ["init"]);
  runGitChecked(worktreeDir, [
    "config",
    "user.email",
    "blind-regen@example.invalid",
  ]);
  runGitChecked(worktreeDir, ["config", "user.name", "Blind Regen"]);
  runGitChecked(worktreeDir, ["add", "-A"]);
  runGitChecked(worktreeDir, [
    "-c",
    "commit.gpgsign=false",
    "commit",
    "--no-verify",
    "-m",
    "blind-regen baseline",
  ]);
  const baselineCommit = runGitChecked(worktreeDir, [
    "rev-parse",
    "HEAD",
  ]).trim();

  if (!options.skipInstall) {
    const install = spawnSync(
      "pnpm",
      ["install", "--frozen-lockfile", "--prefer-offline"],
      {
        cwd: worktreeDir,
        encoding: "utf8",
        env: { ...process.env, CI: "1" },
      },
    );
    if (install.status !== 0) {
      rmSync(worktreeDir, { recursive: true, force: true });
      throw new Error(
        `pnpm install failed in synthesis workspace (${String(install.status)}): ${install.stderr || install.stdout}`,
      );
    }
  }

  const protectedFiles = collectProtectedFiles(worktreeDir, slice);
  const protectedHashes: Record<string, string> = {};
  for (const relPath of protectedFiles) {
    protectedHashes[relPath] = sha256File(path.join(worktreeDir, relPath));
  }

  const manifest: RegenManifest = {
    slice,
    sourceRepoDir: resolvedRepoDir,
    headCommit,
    baselineCommit,
    wipedInternalDirs,
    protectedHashes,
  };
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

  // Current-State Spec only (explicitly excludes point-in-time wiki/designs/ RFCs)
  const inputBundle = [
    "AGENTS.md",
    "wiki/index.md",
    "wiki/glossary.md",
    ...collectFilesRecursively(worktreeDir, "wiki/adr").filter(
      isNonReservedMarkdown,
    ),
    `wiki/modules/${slice}.md`,
    ...collectFilesRecursively(worktreeDir, "wiki/journeys").filter(
      isNonReservedMarkdown,
    ),
    `packages/domain/src/${slice}/contract.ts`,
    `packages/domain/src/${slice}/index.ts`,
    `apps/api/src/modules/${slice}/contract.ts`,
    `apps/api/src/modules/${slice}/index.ts`,
    `apps/web/src/features/${slice}/contract.ts`,
    `apps/web/src/features/${slice}/index.ts`,
    "apps/api/src/adapters/clock.ts",
    "apps/api/src/app.ts",
    "apps/web/src/api/client.ts",
  ].filter((relPath) => existsSync(path.join(worktreeDir, relPath)));

  return {
    worktreeDir,
    manifestPath,
    headCommit,
    baselineCommit,
    wipedInternalDirs,
    inputBundle,
  };
}

export function verifyRegenExperiment(
  options: VerifyRegenOptions,
): VerifyRegenResult {
  const { worktreeDir, manifestPath } = options;
  const manifest = JSON.parse(
    readFileSync(manifestPath, "utf8"),
  ) as RegenManifest;
  const violations: string[] = [];

  const currentHead = runGitChecked(worktreeDir, ["rev-parse", "HEAD"]).trim();
  if (currentHead !== manifest.baselineCommit) {
    violations.push(
      `HEAD commit drift detected: expected ${manifest.baselineCommit}, found ${currentHead}`,
    );
  }

  for (const [relPath, expectedHash] of Object.entries(
    manifest.protectedHashes,
  )) {
    const absPath = path.join(worktreeDir, relPath);
    if (!existsSync(absPath) || !statSync(absPath).isFile()) {
      violations.push(`Protected file deleted: ${relPath}`);
      continue;
    }
    const actualHash = sha256File(absPath);
    if (actualHash !== expectedHash) {
      violations.push(`Protected file modified: ${relPath}`);
    }
  }

  const statusEntries = parsePorcelainZ(
    runGitChecked(worktreeDir, [
      "status",
      "--porcelain=v1",
      "-z",
      "--untracked-files=all",
    ]),
  );

  for (const entry of statusEntries) {
    if (entry.originalPath) {
      const origInsideAllowedInternal = manifest.wipedInternalDirs.some((dir) =>
        entry.originalPath?.startsWith(`${dir}/`),
      );
      if (!origInsideAllowedInternal) {
        violations.push(
          `Disallowed rename/copy [${entry.status}]: ${entry.originalPath} -> ${entry.path}`,
        );
        continue;
      }
    }

    const insideAllowedInternal = manifest.wipedInternalDirs.some((dir) =>
      entry.path.startsWith(`${dir}/`),
    );
    if (insideAllowedInternal) {
      continue;
    }

    violations.push(
      `Disallowed workspace change [${entry.status}]: ${entry.path}`,
    );
  }

  if (violations.length > 0) {
    return { ok: false, violations };
  }

  // Restore holdout gates verbatim from source repo at headCommit
  const sourceRepoDir = options.repoDir
    ? path.resolve(options.repoDir)
    : manifest.sourceRepoDir;
  const gatesDir = path.join(worktreeDir, "gates");
  rmSync(gatesDir, { recursive: true, force: true });
  extractGitArchive(sourceRepoDir, manifest.headCommit, worktreeDir, ["gates"]);

  if (options.skipRun) {
    return { ok: true, violations: [] };
  }

  const gatesRun = spawnSync("pnpm", ["test:gates"], {
    cwd: worktreeDir,
    stdio: "inherit",
  });
  const verifyRun = spawnSync("pnpm", ["verify:ci"], {
    cwd: worktreeDir,
    stdio: "inherit",
  });

  const gatesPassed = gatesRun.status === 0;
  const verifyCiPassed = verifyRun.status === 0;

  return {
    ok: gatesPassed && verifyCiPassed,
    violations: [],
    gatesPassed,
    verifyCiPassed,
  };
}

function runCli(): void {
  const rawArgs = process.argv.slice(2);
  const subcommand = rawArgs[0];
  const restArgs = rawArgs.slice(1);
  const cleanedArgs = restArgs[0] === "--" ? restArgs.slice(1) : restArgs;

  if (subcommand === "prepare") {
    const { values } = parseArgs({
      args: cleanedArgs,
      options: {
        slice: { type: "string" },
        "no-domain": { type: "boolean", default: false },
        worktree: { type: "string" },
        manifest: { type: "string" },
        "skip-install": { type: "boolean", default: false },
        "allow-dirty": { type: "boolean", default: false },
      },
      strict: true,
    });

    if (!values.slice) {
      console.error("ERROR: --slice <name> is required");
      process.exit(1);
    }

    const result = prepareRegenExperiment({
      repoDir: process.cwd(),
      slice: values.slice,
      includeDomain: !values["no-domain"],
      ...(values.worktree ? { worktreeDir: values.worktree } : {}),
      ...(values.manifest ? { manifestPath: values.manifest } : {}),
      skipInstall: values["skip-install"],
      allowDirty: values["allow-dirty"],
    });

    console.log(
      `Prepared history-free blind-regeneration workspace: ${result.worktreeDir}`,
    );
    console.log(`Manifest (tamper-evident): ${result.manifestPath}`);
    console.log(`Source HEAD commit: ${result.headCommit}`);
    console.log(`Baseline orphan commit: ${result.baselineCommit}`);
    console.log("\nWiped disposable internal/ directories:");
    for (const dir of result.wipedInternalDirs) {
      console.log(`  - ${dir}`);
    }
    console.log(
      "\nAllowed synthesis input bundle (current-state wiki/ + Layer 2 contracts; excludes wiki/designs/):",
    );
    for (const file of result.inputBundle) {
      console.log(`  - ${file}`);
    }
    console.log("\nSynthesis-safe verification commands (inside workspace):");
    console.log("  pnpm lint");
    console.log("  pnpm typecheck");
    console.log("  pnpm arch:check");
    console.log("  pnpm deadcode");
    console.log(
      "  pnpm vitest run --project domain --project api --project web",
    );
    console.log("  pnpm build");
    console.log("\nWhen synthesis finishes, run holdout verification:");
    console.log(
      `  pnpm regen:verify -- --worktree "${result.worktreeDir}" --manifest "${result.manifestPath}"`,
    );
    return;
  }

  if (subcommand === "verify") {
    const { values } = parseArgs({
      args: cleanedArgs,
      options: {
        worktree: { type: "string" },
        manifest: { type: "string" },
        "skip-run": { type: "boolean", default: false },
      },
      strict: true,
    });

    if (!values.worktree || !values.manifest) {
      console.error(
        "ERROR: --worktree <dir> and --manifest <file> are required",
      );
      process.exit(1);
    }

    const result = verifyRegenExperiment({
      worktreeDir: values.worktree,
      manifestPath: values.manifest,
      skipRun: values["skip-run"],
    });

    if (result.violations.length > 0) {
      console.error("ERROR: Blind-regeneration integrity check failed:");
      for (const violation of result.violations) {
        console.error(`  - ${violation}`);
      }
      process.exit(1);
    }

    if (!result.ok) {
      console.error(
        `ERROR: Holdout verification failed (gatesPassed=${String(result.gatesPassed)}, verifyCiPassed=${String(result.verifyCiPassed)})`,
      );
      process.exit(1);
    }

    console.log("Blind-regeneration integrity check and holdout gates passed.");
    return;
  }

  console.error(
    "Usage: node scripts/blind-regen.ts <prepare|verify> [options]",
  );
  process.exit(1);
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  runCli();
}
