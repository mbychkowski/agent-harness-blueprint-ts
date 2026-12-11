import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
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

function git(cwd: string, args: readonly string[]): void {
  const res = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (res.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${res.stderr}`);
  }
}

function createTempRepo(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), "blind-regen-repo-"));
  cleanupDirs.push(dir);

  const files: Record<string, string> = {
    "AGENTS.md": "# Agents\n",
    "package.json": '{"name":"test"}\n',
    "wiki/index.md": "# Wiki\n",
    "wiki/glossary.md": "# Glossary\n",
    "wiki/modules/health.md": "# Health\n",
    "wiki/journeys/health-check.md": "# Health Check\n",
    "packages/domain/src/index.ts": "export * from './health/index.ts';\n",
    "packages/domain/src/health/index.ts":
      "export const HEALTH_ENDPOINT = '/api/health';\n",
    "packages/domain/src/health/internal/health-status.ts":
      "export const impl = 1;\n",
    "apps/api/src/app.test.ts": "// shell unit test\n",
    "apps/api/src/modules/health/index.ts": "export const apiSeam = 1;\n",
    "apps/api/src/modules/health/internal/evaluate-health.ts":
      "export const evalImpl = 1;\n",
    "apps/web/src/features/health/index.ts": "export const webSeam = 1;\n",
    "apps/web/src/features/health/internal/HealthPanel.tsx":
      "export const view = 1;\n",
    "contracts/web-test-setup.ts": "// setup only\n",
    "contracts/health/health-api.contract.test.ts": "// holdout oracle\n",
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
  git(dir, ["commit", "-m", "initial"]);

  return dir;
}

afterEach(() => {
  for (const dir of cleanupDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("blind-regen harness", () => {
  it("wipes target internal/ dirs, blinds contracts except web-test-setup.ts, and verifies clean internal-only synthesis", () => {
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
    // Target internal files were wiped
    expect(
      existsSync(
        path.join(
          worktreeDir,
          "apps/api/src/modules/health/internal/evaluate-health.ts",
        ),
      ),
    ).toBe(false);
    // Holdout test files were blinded, while assertion-free web-test-setup.ts remains for typecheck
    expect(
      existsSync(
        path.join(worktreeDir, "contracts/health/health-api.contract.test.ts"),
      ),
    ).toBe(false);
    expect(
      existsSync(path.join(worktreeDir, "contracts/web-test-setup.ts")),
    ).toBe(true);

    // Physical blinding: isolated git repo has 1 commit and cannot see source commit,
    // original internal/ files, or holdout contracts/ via git show/log/diff.
    expect(prepared.baselineCommit).not.toBe(prepared.sourceHeadCommit);
    const logCount = spawnSync("git", ["rev-list", "--count", "HEAD"], {
      cwd: worktreeDir,
      encoding: "utf8",
    });
    expect(logCount.stdout.trim()).toBe("1");
    const leakShow = spawnSync("git", ["show", prepared.sourceHeadCommit], {
      cwd: worktreeDir,
      encoding: "utf8",
    });
    expect(leakShow.status).not.toBe(0);
    const leakCheckout = spawnSync(
      "git",
      ["checkout", "HEAD", "--", "apps/api/src/modules/health/internal"],
      { cwd: worktreeDir, encoding: "utf8" },
    );
    expect(leakCheckout.status).not.toBe(0);

    // Simulate legitimate synthesis inside wiped internal/ dirs only
    writeFileSync(
      path.join(
        worktreeDir,
        "packages/domain/src/health/internal/health-status.ts",
      ),
      "export const impl = 2;\n",
      "utf8",
    );
    writeFileSync(
      path.join(
        worktreeDir,
        "apps/api/src/modules/health/internal/evaluate-health.ts",
      ),
      "export const evalImpl = 2;\n",
      "utf8",
    );
    writeFileSync(
      path.join(
        worktreeDir,
        "apps/web/src/features/health/internal/HealthPanel.tsx",
      ),
      "export const view = 2;\n",
      "utf8",
    );

    const verified = verifyRegenExperiment({
      worktreeDir,
      manifestPath,
      skipRun: true,
    });
    expect(verified).toEqual({ ok: true, violations: [] });
    // Holdout oracle was restored verbatim
    expect(
      readFileSync(
        path.join(worktreeDir, "contracts/health/health-api.contract.test.ts"),
        "utf8",
      ),
    ).toBe("// holdout oracle\n");
  });

  it("supports --no-domain by leaving packages/domain/src/<slice>/internal untouched", () => {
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
    // Domain Layer 2 seam stays in inputBundle even with --no-domain
    expect(prepared.inputBundle).toContain(
      "packages/domain/src/health/index.ts",
    );
    expect(
      existsSync(
        path.join(
          worktreeDir,
          "packages/domain/src/health/internal/health-status.ts",
        ),
      ),
    ).toBe(true);
  });

  it("rejects tampering to wiki/, Layer 2 seams, untracked contracts/ files, and git commits", () => {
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

    // Tamper with Layer 1 wiki, Layer 2 seam, and plant untracked file in contracts/
    writeFileSync(
      path.join(worktreeDir, "wiki/modules/health.md"),
      "# Tampered\n",
      "utf8",
    );
    writeFileSync(
      path.join(worktreeDir, "apps/api/src/modules/health/index.ts"),
      "export const tampered = true;\n",
      "utf8",
    );
    writeFileSync(
      path.join(worktreeDir, "contracts/sneaky.test.ts"),
      "// sneaky\n",
      "utf8",
    );

    // Also test unhashed out-of-bounds edit and git mv rename tamper into wiped internal/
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
      "Protected file modified: apps/api/src/modules/health/index.ts",
    );
    expect(
      tamperResult.violations.some((v) =>
        v.includes("contracts/sneaky.test.ts"),
      ),
    ).toBe(true);
    expect(
      tamperResult.violations.some(
        (v) =>
          v.includes("Disallowed rename/copy") &&
          v.includes("apps/api/src/app.test.ts"),
      ),
    ).toBe(true);

    // Also test HEAD commit drift tamper
    git(worktreeDir, ["add", "wiki/modules/health.md"]);
    git(worktreeDir, [
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.com",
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

  it("rejects dirty Layer 1/2/3 source repo unless allowDirty is set and rejects invalid slices", () => {
    const repoDir = createTempRepo();
    writeFileSync(path.join(repoDir, "wiki/index.md"), "# Dirty\n", "utf8");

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
