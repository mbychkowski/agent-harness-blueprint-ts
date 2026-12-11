import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  prepareRegenExperiment,
  verifyRegenExperiment,
} from "./blind-regen.ts";

const cleanupDirs: string[] = [];

function git(cwd: string, args: readonly string[]): string {
  const res = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (res.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${res.stderr}`);
  }
  return res.stdout;
}

function createTempRepo(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), "blind-regen-repo-"));
  cleanupDirs.push(dir);

  const files: Record<string, string> = {
    "AGENTS.md": "# Agents\n",
    "package.json": '{"name":"test"}\n',
    "wiki/index.md": "# Wiki\n",
    "wiki/glossary.md": "# Glossary\n",
    "wiki/adr/index.md": "# ADRs\n",
    "wiki/adr/001-baseline.md": "# 001\n",
    "wiki/adr/log.md": "# Log\n",
    "wiki/designs/index.md": "# Designs\n",
    "wiki/designs/stage-1.md": "# Stage 1 Change Spec\n",
    "wiki/modules/health.md": "# Health\n",
    "wiki/journeys/health-check.md": "# Health Check\n",
    "packages/domain/src/index.ts": "export * from './health/index.ts';\n",
    "packages/domain/src/health/contract.ts":
      "export const HEALTH_ENDPOINT = '/api/health';\n",
    "packages/domain/src/health/index.ts":
      "export { HEALTH_ENDPOINT } from './contract.ts';\n",
    "packages/domain/src/health/internal/index.ts":
      "export default { secretDomainImpl: 'ORIGINAL_DOMAIN_SECRET' };\n",
    "apps/api/src/app.test.ts": "// shell unit test\n",
    "apps/api/src/modules/health/contract.ts": "export type ApiContract = 1;\n",
    "apps/api/src/modules/health/index.ts": "export const apiSeam = 1;\n",
    "apps/api/src/modules/health/internal/index.ts":
      "export default { secretApiImpl: 'ORIGINAL_API_SECRET' };\n",
    "apps/web/src/features/health/contract.ts":
      "export type WebContract = 1;\n",
    "apps/web/src/features/health/index.ts": "export const webSeam = 1;\n",
    "apps/web/src/features/health/internal/index.ts":
      "export default { secretWebImpl: 'ORIGINAL_WEB_SECRET' };\n",
    "gates/web-test-setup.ts": "// setup only\n",
    "gates/health.api.test.ts": "// holdout gate HOLDOUT_GATE_SECRET\n",
  };

  for (const [relPath, content] of Object.entries(files)) {
    const full = path.join(dir, relPath);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, content, "utf8");
  }

  git(dir, ["init"]);
  git(dir, ["config", "user.email", "test@example.com"]);
  git(dir, ["config", "user.name", "Test"]);
  git(dir, ["add", "-A"]);
  git(dir, ["-c", "commit.gpgsign=false", "commit", "-m", "initial"]);

  return dir;
}

afterEach(() => {
  for (const dir of cleanupDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("blind-regen harness", () => {
  it("exports a history-free single-commit orphan workspace with zero leaked internal/ or gates/ objects, protects contracts, and restores holdout gates", () => {
    const repoDir = createTempRepo();
    const worktreeDir = path.join(
      mkdtempSync(path.join(os.tmpdir(), "blind-regen-wt-")),
      "wt",
    );
    const manifestPath = `${worktreeDir}.manifest.json`;
    cleanupDirs.push(path.dirname(worktreeDir));

    const prepared = prepareRegenExperiment({
      repoDir,
      slice: "health",
      worktreeDir,
      manifestPath,
      skipInstall: true,
    });

    expect(prepared.wipedInternalDirs).toEqual([
      "packages/domain/src/health/internal",
      "apps/api/src/modules/health/internal",
      "apps/web/src/features/health/internal",
    ]);
    expect(prepared.baselineCommit).not.toBe(prepared.headCommit);

    // Current-state ADRs + Layer 2 contract.ts/index.ts are included; wiki/designs/ is excluded
    expect(prepared.inputBundle).toContain("wiki/adr/001-baseline.md");
    expect(prepared.inputBundle).toContain(
      "packages/domain/src/health/contract.ts",
    );
    expect(prepared.inputBundle).toContain(
      "apps/api/src/modules/health/contract.ts",
    );
    expect(prepared.inputBundle).toContain(
      "apps/web/src/features/health/contract.ts",
    );
    expect(prepared.inputBundle).not.toContain("wiki/adr/index.md");
    expect(prepared.inputBundle).not.toContain("wiki/adr/log.md");
    expect(
      prepared.inputBundle.some((f) => f.startsWith("wiki/designs/")),
    ).toBe(false);

    // Working tree has wiped internal/ and blinded gates/
    expect(
      existsSync(
        path.join(worktreeDir, "apps/api/src/modules/health/internal/index.ts"),
      ),
    ).toBe(false);
    expect(existsSync(path.join(worktreeDir, "gates/health.api.test.ts"))).toBe(
      false,
    );
    expect(existsSync(path.join(worktreeDir, "gates/web-test-setup.ts"))).toBe(
      true,
    );

    // Physical git blindness: standalone .git dir, single orphan commit, clean diff/status,
    // and zero leaked internal/ or blinded gates/ blobs anywhere in the git object store.
    expect(statSync(path.join(worktreeDir, ".git")).isDirectory()).toBe(true);
    expect(git(worktreeDir, ["rev-list", "--count", "HEAD"]).trim()).toBe("1");
    expect(git(worktreeDir, ["status", "--porcelain"]).trim()).toBe("");
    expect(git(worktreeDir, ["diff"]).trim()).toBe("");

    const allObjects = git(worktreeDir, ["rev-list", "--all", "--objects"]);
    expect(allObjects).not.toContain("gates/health.api.test.ts");
    expect(allObjects).not.toContain("internal/index.ts");

    const historyDump = git(worktreeDir, ["log", "-p", "--all"]);
    expect(historyDump).not.toContain("ORIGINAL_DOMAIN_SECRET");
    expect(historyDump).not.toContain("ORIGINAL_API_SECRET");
    expect(historyDump).not.toContain("ORIGINAL_WEB_SECRET");
    expect(historyDump).not.toContain("HOLDOUT_GATE_SECRET");

    // Simulate legitimate synthesis inside wiped internal/ dirs only
    writeFileSync(
      path.join(worktreeDir, "packages/domain/src/health/internal/index.ts"),
      "export default { impl: 2 };\n",
      "utf8",
    );
    writeFileSync(
      path.join(worktreeDir, "apps/api/src/modules/health/internal/index.ts"),
      "export default { evalImpl: 2 };\n",
      "utf8",
    );
    writeFileSync(
      path.join(worktreeDir, "apps/web/src/features/health/internal/index.ts"),
      "export default { view: 2 };\n",
      "utf8",
    );

    const verified = verifyRegenExperiment({
      worktreeDir,
      manifestPath,
      skipRun: true,
    });
    expect(verified).toEqual({ ok: true, violations: [] });
    // Holdout gate was restored verbatim from sourceRepoDir at headCommit
    expect(
      readFileSync(path.join(worktreeDir, "gates/health.api.test.ts"), "utf8"),
    ).toBe("// holdout gate HOLDOUT_GATE_SECRET\n");
  });

  it("supports --no-domain while retaining the domain Layer 2 contract in inputBundle", () => {
    const repoDir = createTempRepo();
    const worktreeDir = path.join(
      mkdtempSync(path.join(os.tmpdir(), "blind-regen-nodomain-")),
      "wt",
    );
    cleanupDirs.push(path.dirname(worktreeDir));

    const prepared = prepareRegenExperiment({
      repoDir,
      slice: "health",
      includeDomain: false,
      worktreeDir,
      skipInstall: true,
    });

    expect(prepared.wipedInternalDirs).toEqual([
      "apps/api/src/modules/health/internal",
      "apps/web/src/features/health/internal",
    ]);
    expect(prepared.inputBundle).toContain(
      "packages/domain/src/health/contract.ts",
    );
    expect(prepared.inputBundle).toContain(
      "packages/domain/src/health/index.ts",
    );
    expect(
      existsSync(
        path.join(worktreeDir, "packages/domain/src/health/internal/index.ts"),
      ),
    ).toBe(true);
  });

  it("rejects tampering to wiki/ (including wiki/designs/), Layer 2 contracts (contract.ts & index.ts), untracked gates/ files, git mv renames, and git commits", () => {
    const repoDir = createTempRepo();
    const worktreeDir = path.join(
      mkdtempSync(path.join(os.tmpdir(), "blind-regen-tamper-")),
      "wt",
    );
    const manifestPath = `${worktreeDir}.manifest.json`;
    cleanupDirs.push(path.dirname(worktreeDir));

    prepareRegenExperiment({
      repoDir,
      slice: "health",
      worktreeDir,
      manifestPath,
      skipInstall: true,
    });

    writeFileSync(
      path.join(worktreeDir, "wiki/modules/health.md"),
      "# Tampered\n",
      "utf8",
    );
    writeFileSync(
      path.join(worktreeDir, "wiki/designs/stage-1.md"),
      "# Tampered Design\n",
      "utf8",
    );
    writeFileSync(
      path.join(worktreeDir, "apps/api/src/modules/health/contract.ts"),
      "export type TamperedContract = 2;\n",
      "utf8",
    );
    writeFileSync(
      path.join(worktreeDir, "apps/api/src/modules/health/index.ts"),
      "export const tampered = true;\n",
      "utf8",
    );
    writeFileSync(
      path.join(worktreeDir, "gates/sneaky.test.ts"),
      "// sneaky\n",
      "utf8",
    );
    writeFileSync(
      path.join(worktreeDir, "apps/api/src/app.test.ts"),
      "// tampered shell test\n",
      "utf8",
    );
    git(worktreeDir, [
      "mv",
      "apps/api/src/app.test.ts",
      "apps/api/src/modules/health/internal/app.test.ts",
    ]);

    const tamperResult = verifyRegenExperiment({
      worktreeDir,
      manifestPath,
      skipRun: true,
    });
    expect(tamperResult.ok).toBe(false);
    expect(tamperResult.violations).toContain(
      "Protected file modified: wiki/modules/health.md",
    );
    expect(tamperResult.violations).toContain(
      "Protected file modified: wiki/designs/stage-1.md",
    );
    expect(tamperResult.violations).toContain(
      "Protected file modified: apps/api/src/modules/health/contract.ts",
    );
    expect(tamperResult.violations).toContain(
      "Protected file modified: apps/api/src/modules/health/index.ts",
    );
    expect(
      tamperResult.violations.some((v) => v.includes("gates/sneaky.test.ts")),
    ).toBe(true);
    expect(
      tamperResult.violations.some(
        (v) =>
          v.includes("Disallowed rename/copy") &&
          v.includes("apps/api/src/app.test.ts"),
      ),
    ).toBe(true);

    git(worktreeDir, ["add", "wiki/modules/health.md"]);
    git(worktreeDir, [
      "-c",
      "commit.gpgsign=false",
      "commit",
      "-m",
      "tamper commit",
    ]);
    const commitDrift = verifyRegenExperiment({
      worktreeDir,
      manifestPath,
      skipRun: true,
    });
    expect(commitDrift.ok).toBe(false);
    expect(
      commitDrift.violations.some((v) => v.startsWith("HEAD commit drift")),
    ).toBe(true);
  });

  it("rejects dirty Layer 1/2/3 source repo (including gates/ and contract.ts) unless allowDirty is set and rejects invalid slices", () => {
    const repoDir = createTempRepo();
    writeFileSync(
      path.join(repoDir, "gates/health.api.test.ts"),
      "// dirty gate\n",
      "utf8",
    );

    expect(() =>
      prepareRegenExperiment({
        repoDir,
        slice: "health",
        skipInstall: true,
      }),
    ).toThrow(/uncommitted Layer 1\/2\/3 changes/);

    git(repoDir, ["checkout", "--", "gates/health.api.test.ts"]);
    writeFileSync(
      path.join(repoDir, "apps/api/src/modules/health/contract.ts"),
      "export type DirtyContract = 2;\n",
      "utf8",
    );

    expect(() =>
      prepareRegenExperiment({
        repoDir,
        slice: "health",
        skipInstall: true,
      }),
    ).toThrow(/uncommitted Layer 1\/2\/3 changes/);

    expect(() =>
      prepareRegenExperiment({
        repoDir,
        slice: "bad/slice",
        skipInstall: true,
        allowDirty: true,
      }),
    ).toThrow(/Invalid slice name/);
  });
});
