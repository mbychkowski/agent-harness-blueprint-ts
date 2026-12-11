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
    "wiki/adr/index.md": "# ADRs\n",
    "wiki/adr/001-baseline.md": "# 001\n",
    "wiki/adr/log.md": "# Log\n",
    "wiki/designs/index.md": "# Designs\n",
    "wiki/designs/stage-1.md": "# Stage 1 Change Spec\n",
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
    "gates/web-test-setup.ts": "// setup only\n",
    "gates/health.api.test.ts": "// holdout gate\n",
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
  it("wipes target internal/ dirs, blinds gates except web-test-setup.ts, excludes wiki/designs/ from inputBundle, and verifies clean synthesis", () => {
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
    // Current-state ADRs are included (excluding index.md/log.md), while point-in-time wiki/designs/ RFCs are excluded
    expect(prepared.inputBundle).toContain("wiki/adr/001-baseline.md");
    expect(prepared.inputBundle).not.toContain("wiki/adr/index.md");
    expect(prepared.inputBundle).not.toContain("wiki/adr/log.md");
    expect(
      prepared.inputBundle.some((f) => f.startsWith("wiki/designs/")),
    ).toBe(false);

    expect(
      existsSync(
        path.join(
          worktreeDir,
          "apps/api/src/modules/health/internal/evaluate-health.ts",
        ),
      ),
    ).toBe(false);
    expect(existsSync(path.join(worktreeDir, "gates/health.api.test.ts"))).toBe(
      false,
    );
    expect(existsSync(path.join(worktreeDir, "gates/web-test-setup.ts"))).toBe(
      true,
    );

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
    // Holdout gate was restored verbatim
    expect(
      readFileSync(path.join(worktreeDir, "gates/health.api.test.ts"), "utf8"),
    ).toBe("// holdout gate\n");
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

  it("rejects tampering to wiki/ (including wiki/designs/), Layer 2 contracts, untracked gates/ files, git mv renames, and git commits", () => {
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
    git(worktreeDir, ["commit", "-m", "tamper commit"]);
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

  it("rejects dirty Layer 1/2/3 source repo (including gates/) unless allowDirty is set and rejects invalid slices", () => {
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
