import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { lintWiki } from "./wiki-lint.ts";

const tempDirs: string[] = [];

function createFixture(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "wiki-lint-"));
  tempDirs.push(root);
  for (const [relPath, content] of Object.entries(files)) {
    const fullPath = path.join(root, relPath);
    mkdirSync(path.dirname(fullPath), { recursive: true });
    writeFileSync(fullPath, content, "utf8");
  }
  return root;
}

const VALID_ROOT_INDEX = [
  "---",
  'okf_version: "0.3"',
  "title: Test Knowledge Base",
  "description: Minimal conformant OKF v0.3 bundle for unit tests.",
  "license: MIT",
  "---",
  "",
  "# Test Knowledge Base",
  "",
  "- [Glossary](./glossary.md)",
  "",
].join("\n");

const VALID_GLOSSARY = [
  "---",
  "type: Glossary",
  "title: Ubiquitous Glossary",
  "description: Core domain terms.",
  "status: stable",
  'generated: { by: "antigravity/gemini-4", at: "2026-12-11T10:00:00Z" }',
  'verified: { by: "human:reviewer", at: "2026-12-11T10:05:00Z" }',
  "---",
  "",
  "# Ubiquitous Glossary",
  "",
  "## HealthStatus",
  "",
  "Snapshot of service health. Internals live under `internal/`.",
  "",
].join("\n");

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("wiki-lint (OKF v0.3)", () => {
  it("passes with zero errors and zero warnings on a conformant OKF v0.3 bundle", () => {
    const root = createFixture({
      "packages/domain/src/health/index.ts": "export {};\n",
      "gates/health.http.test.ts": "export {};\n",
      "wiki/index.md": [
        "---",
        'okf_version: "0.3"',
        "title: Blueprint Wiki",
        "description: Living specification bundle.",
        "license: MIT",
        "---",
        "",
        "# Blueprint Wiki",
        "",
        "- [Glossary](./glossary.md#healthstatus)",
        "- [Modules](./modules/index.md)",
        "- [Journeys](./journeys/index.md)",
        "- [Same File](#blueprint-wiki)",
        "- [External](https://example.com/docs)",
        "- Inline code `[Broken](./missing.md)` is ignored",
        "```md",
        "[Also Ignored](./does-not-exist.md)",
        "```",
      ].join("\n"),
      "wiki/glossary.md": VALID_GLOSSARY,
      "wiki/modules/index.md": "# Modules\n\n- [Health](./health.md)\n",
      "wiki/modules/health.md": [
        "---",
        "type: Module Spec",
        "title: Health Module",
        "description: Public health contract.",
        "tags: [health, reference]",
        "status: stable",
        'generated: { by: "antigravity/gemini-4", at: "2026-12-11T10:00:00Z" }',
        "verified:",
        '  - { by: "process:verify-ci", at: "2026-12-11T10:00:00Z" }',
        "sources:",
        "  - id: glossary-ref",
        "    resource: /glossary.md",
        "    title: Glossary",
        '    author: "team:platform"',
        "    usage_count: 10",
        '    last_modified: "2026-12-10"',
        '    usage_window: { from: "2026-12-01", to: "2026-12-10" }',
        "x-blueprint-contracts:",
        "  - packages/domain/src/health/index.ts",
        "x-blueprint-gates:",
        "  - gates/health.http.test.ts",
        "---",
        "",
        "# Health Module",
        "",
        "See [HealthStatus](../glossary.md#healthstatus).[^glossary-ref]",
        "",
        "[^glossary-ref]: Glossary",
      ].join("\n"),
      "wiki/journeys/index.md":
        "# Journeys\n\n- [Health Check](./health-check.md)\n",
      "wiki/journeys/health-check.md": [
        "---",
        "type: User Journey",
        "title: Service Health Check",
        "description: Operator verifies live health.",
        "status: stable",
        'generated: { by: "antigravity/gemini-4", at: "2026-12-11T10:00:00Z" }',
        'verified: { by: "human:reviewer", at: "2026-12-11T10:05:00Z" }',
        "x-blueprint-gates:",
        "  - gates/health.http.test.ts",
        "---",
        "",
        "# Service Health Check",
        "",
        "Uses [Health Module](../modules/health.md).",
      ].join("\n"),
      // Dot-files and dot-dirs must be ignored per OKF §3.2(4)
      "wiki/.hidden/ignored.md": "not frontmatter at all [broken](./nope.md)\n",
      "wiki/.notes.md": "ignored dotfile\n",
      // Reserved log.md without frontmatter is valid per OKF §9
      "wiki/modules/log.md": "# Log\n\n## 2026-12-11\n* Created health.\n",
    });

    const result = lintWiki(root, {
      strict: true,
      now: new Date("2026-12-11T12:00:00Z"),
    });
    expect(result).toEqual({ errors: [], warnings: [] });
  });

  it("validates YAML 1.2 frontmatter syntax, unique keys, custom tags, and reserved index/log rules", () => {
    const root = createFixture({
      "wiki/index.md": [
        "---",
        "okf_version: 0.3",
        "type: ShouldNotExist",
        "title: Root",
        "---",
        "",
        "# Root",
      ].join("\n"),
      "wiki/modules/index.md": [
        "---",
        "title: Forbidden Frontmatter",
        "---",
        "",
        "# Modules",
      ].join("\n"),
      "wiki/log.md": [
        "---",
        "title: Forbidden Log Frontmatter",
        "---",
        "",
        "# Log",
      ].join("\n"),
      "wiki/dup.md": [
        "---",
        "type: Note",
        "title: One",
        "title: Two",
        "description: Duplicate key test.",
        "---",
        "",
        "# Dup",
      ].join("\n"),
      "wiki/custom-tag.md": [
        "---",
        "type: !custom Note",
        "title: Custom Tag",
        "description: Uses custom YAML tag.",
        "---",
        "",
        "# Custom",
      ].join("\n"),
      "wiki/unclosed.md": "---\ntype: Note\n# Missing close\n",
    });

    const { errors } = lintWiki(root);
    expect(errors).toContain(
      'wiki/index.md: okf_version must be the quoted string "0.3"',
    );
    expect(errors).toContain(
      "wiki/index.md: reserved bundle-root index.md must not define 'type'",
    );
    expect(errors).toContain(
      "wiki/index.md: bundle-root index.md requires non-empty 'description'",
    );
    expect(errors).toContain(
      "wiki/index.md: bundle-root index.md requires non-empty 'license'",
    );
    expect(errors).toContain(
      "wiki/modules/index.md: subdirectory index.md must not have frontmatter",
    );
    expect(errors).toContain("wiki/log.md: log.md must not have frontmatter");
    expect(errors.some((e) => e.startsWith("wiki/dup.md: invalid YAML"))).toBe(
      true,
    );
    expect(
      errors.some(
        (e) =>
          e.startsWith("wiki/custom-tag.md:") && e.includes("custom YAML tag"),
      ),
    ).toBe(true);
    expect(errors).toContain(
      "wiki/unclosed.md: unclosed YAML frontmatter block",
    );
  });

  it("enforces managed vs custom concept type rules and missing type behavior", () => {
    const root = createFixture({
      "wiki/index.md": VALID_ROOT_INDEX,
      "wiki/glossary.md": [
        "---",
        "type: WrongType",
        "title: Glossary",
        "description: Wrong type in managed file.",
        "status: draft",
        "---",
        "",
        "# Glossary",
      ].join("\n"),
      "wiki/adr/index.md": "# ADRs\n\n- [001](./001-test.md)\n",
      "wiki/adr/001-test.md": [
        "---",
        "type: Note",
        "title: 001",
        "description: Wrong type in adr.",
        "status: draft",
        "---",
        "",
        "# 001",
      ].join("\n"),
      "wiki/untyped.md": "# Plain markdown without frontmatter\n",
      "wiki/playbooks/oncall.md": [
        "---",
        "type: Playbook",
        "title: Oncall Playbook",
        "description: Custom section type.",
        "status: draft",
        "---",
        "",
        "# Oncall",
      ].join("\n"),
    });

    const nonStrict = lintWiki(root, { strict: false });
    expect(nonStrict.errors).toEqual([]);
    expect(nonStrict.warnings).toContain(
      "wiki/glossary.md: expected type 'Glossary' in managed section (found 'WrongType')",
    );
    expect(nonStrict.warnings).toContain(
      "wiki/adr/001-test.md: expected type 'ADR' in managed section (found 'Note')",
    );
    expect(nonStrict.warnings).toContain(
      "wiki/untyped.md: non-reserved markdown file is missing frontmatter 'type'",
    );
    expect(
      nonStrict.warnings.some((w) => w.startsWith("wiki/playbooks/oncall.md:")),
    ).toBe(false);

    const strict = lintWiki(root, { strict: true });
    expect(strict.errors).toContain(
      "wiki/glossary.md: expected type 'Glossary' in managed section (found 'WrongType')",
    );
    expect(strict.errors).toContain(
      "wiki/adr/001-test.md: expected type 'ADR' in managed section (found 'Note')",
    );
    expect(strict.errors).toContain(
      "wiki/untyped.md: non-reserved markdown file is missing frontmatter 'type'",
    );
    // Custom section unknown type warns in strict, never errors (OKF §4.1 / §11.2)
    expect(
      strict.errors.some((e) => e.startsWith("wiki/playbooks/oncall.md:")),
    ).toBe(false);
    expect(strict.warnings).toContain(
      "wiki/playbooks/oncall.md: unknown concept type 'Playbook' outside canonical set",
    );
  });

  it("validates RFC 3339 timestamps, actors, footnotes, status, superseded_by, and OKF §11.2 null/empty fields", () => {
    const root = createFixture({
      "wiki/index.md": VALID_ROOT_INDEX,
      "wiki/glossary.md": VALID_GLOSSARY,
      "wiki/adr/index.md":
        "# ADRs\n\n- [001](./001-old.md)\n- [002](./002-new.md)\n",
      "wiki/adr/001-old.md": [
        "---",
        "type: ADR",
        "title: 001 Old",
        "description: Deprecated ADR.",
        "status: deprecated",
        "superseded_by: /adr/002-new.md",
        "stale_after: null",
        "tags: []",
        'verified: ""',
        "---",
        "",
        "# 001 Old",
      ].join("\n"),
      "wiki/adr/002-new.md": [
        "---",
        "type: ADR",
        "title: 002 New",
        "description: Replacement ADR.",
        "status: stable",
        'generated: { by: "antigravity/gemini-4", at: "2026-12-11T10:00:00Z" }',
        'verified: { by: "human:reviewer", at: "2026-12-11T10:00:00Z" }',
        "---",
        "",
        "# 002 New",
      ].join("\n"),
      "wiki/bad-meta.md": [
        "---",
        "type: Reference",
        "title: Bad Metadata",
        "description: Triggers metadata checks.",
        "status: active",
        "superseded_by: /glossary.md",
        'stale_after: "2026-02-30"',
        'generated: { by: "https://example.com", at: "2026-12-11T10:00:00" }',
        "verified:",
        '  - { by: "bad actor", at: "2026-12-11T25:00:00Z" }',
        "sources:",
        "  - id: dup-src",
        "    resource: scope descriptor for queries",
        "    usage_count: -5",
        '    usage_window: { from: "2026-12-12", to: "2026-12-10" }',
        "  - id: dup-src",
        "    resource: file:///etc/passwd",
        "---",
        "",
        "# Bad Metadata",
        "",
        "Claim with missing source.[^missing-src]",
        "Claim with missing definition.[^dup-src]",
        "",
        "[^unused-def]: Never cited",
      ].join("\n"),
    });

    const { errors } = lintWiki(root);
    // Valid deprecated ADR with OKF §11.2 null/empty optional keys produces no errors
    expect(errors.some((e) => e.startsWith("wiki/adr/001-old.md:"))).toBe(
      false,
    );

    expect(errors).toContain(
      "wiki/bad-meta.md: invalid status 'active' (expected draft, stable, or deprecated)",
    );
    expect(errors).toContain(
      "wiki/bad-meta.md: superseded_by is only valid when status is 'deprecated'",
    );
    expect(errors).toContain(
      "wiki/bad-meta.md: invalid RFC 3339 timestamp '2026-02-30' in stale_after",
    );
    expect(errors).toContain(
      "wiki/bad-meta.md: invalid actor 'https://example.com' in generated.by",
    );
    expect(errors).toContain(
      "wiki/bad-meta.md: invalid RFC 3339 timestamp '2026-12-11T10:00:00' in generated.at",
    );
    expect(errors).toContain(
      "wiki/bad-meta.md: invalid actor 'bad actor' in verified[0].by",
    );
    expect(errors).toContain(
      "wiki/bad-meta.md: invalid RFC 3339 timestamp '2026-12-11T25:00:00Z' in verified[0].at",
    );
    expect(errors).toContain(
      "wiki/bad-meta.md: sources[0].usage_count must be a non-negative finite number",
    );
    expect(errors).toContain(
      "wiki/bad-meta.md: sources[0].usage_window.from must be <= to",
    );
    expect(errors).toContain(
      "wiki/bad-meta.md: duplicate sources[].id 'dup-src'",
    );
    expect(errors).toContain(
      "wiki/bad-meta.md: sources[1].resource 'file:///etc/passwd' uses forbidden file: URI scheme",
    );
    expect(errors).toContain(
      "wiki/bad-meta.md: footnote '[^missing-src]' has no matching sources[].id",
    );
    expect(errors).toContain(
      "wiki/bad-meta.md: footnote '[^dup-src]' is missing its '[^dup-src]: ...' definition",
    );
    expect(errors).toContain(
      "wiki/bad-meta.md: unused footnote definition '[^unused-def]:'",
    );
  });

  it("emits non-blocking warnings for stale_after and unverified trust tiers (OKF §5.3, §5.5, §11.2)", () => {
    const root = createFixture({
      "wiki/index.md": VALID_ROOT_INDEX,
      "wiki/glossary.md": VALID_GLOSSARY,
      "wiki/stale-and-unverified.md": [
        "---",
        "type: Reference",
        "title: Stale Concept",
        "description: Past review date and edited after last human verification.",
        "status: stable",
        'stale_after: "2026-12-01"',
        'generated: { by: "antigravity/gemini-4", at: "2026-12-10T12:00:00Z" }',
        'verified: { by: "human:reviewer", at: "2026-12-09T12:00:00Z" }',
        "---",
        "",
        "# Stale Concept",
        "",
        "Needs review.",
      ].join("\n"),
    });

    const result = lintWiki(root, {
      strict: false,
      now: new Date("2026-12-11T00:00:00Z"),
    });
    expect(result.errors).toEqual([]);
    expect(result.warnings).toContain(
      "wiki/stale-and-unverified.md: concept is stale (stale_after 2026-12-01)",
    );
    expect(result.warnings).toContain(
      "wiki/stale-and-unverified.md: stable concept is unverified (all verified events predate generated.at)",
    );
  });

  it("enforces OKF §6 bundle-boundary links, bare-relative resolution, case sensitivity, symlinks, and body leading-/ warning", () => {
    const root = createFixture({
      "package.json": "{}\n",
      "wiki/index.md": VALID_ROOT_INDEX,
      "wiki/glossary.md": VALID_GLOSSARY,
      "wiki/links.md": [
        "---",
        "type: Reference",
        "title: Link Checks",
        "description: Tests OKF §6 link resolution.",
        "status: draft",
        "---",
        "",
        "# Link Checks",
        "",
        "- [Bare Relative](glossary.md#healthstatus)",
        "- [Root Relative Body](/glossary.md)",
        "- [Escape Bundle](../package.json)",
        "- [Case Mismatch](./Glossary.md)",
        "- [File Scheme](file:///etc/passwd)",
        "- [Broken Anchor](./glossary.md#nope)",
        "- [Bad Encoding](./%E0%A4%A.md)",
        "- [Symlink Escape](./escape-link.md)",
      ].join("\n"),
    });

    symlinkSync(
      path.join(root, "package.json"),
      path.join(root, "wiki", "escape-link.md"),
    );

    const { errors, warnings } = lintWiki(root);
    // Bare relative link works cleanly
    expect(errors.some((e) => e.includes("glossary.md#healthstatus"))).toBe(
      false,
    );
    // Leading-/ in body is valid OKF §6, emits style warning only
    expect(warnings).toContain(
      "wiki/links.md: prefer file-relative link instead of '/glossary.md' in Markdown body",
    );
    expect(errors.some((e) => e.includes("'/glossary.md'"))).toBe(false);

    expect(errors).toContain(
      "wiki/links.md: link '../package.json' escapes wiki/ bundle root",
    );
    expect(errors).toContain("wiki/links.md: broken link './Glossary.md'");
    expect(errors).toContain(
      "wiki/links.md: link 'file:///etc/passwd' uses forbidden file: URI scheme",
    );
    expect(errors).toContain(
      "wiki/links.md: broken anchor './glossary.md#nope'",
    );
    expect(errors).toContain(
      "wiki/links.md: malformed percent-encoding in link './%E0%A4%A.md'",
    );
    expect(errors).toContain(
      "wiki/links.md: link './escape-link.md' escapes wiki/ bundle root",
    );
  });

  it("enforces surgical */internal/* bans and x-blueprint-* bindings across active and deprecated concepts", () => {
    const root = createFixture({
      "packages/domain/src/health/index.ts": "export {};\n",
      "packages/domain/src/health/internal/secret.ts": "export {};\n",
      "packages/domain/src/health/health.test.ts": "export {};\n",
      "wiki/index.md": VALID_ROOT_INDEX,
      "wiki/glossary.md": VALID_GLOSSARY,
      "wiki/modules/index.md":
        "# Modules\n\n- [Health](./health.md)\n- [Retired](./retired.md)\n",
      "wiki/modules/health.md": [
        "---",
        "type: Module Spec",
        "title: Health",
        "description: Leaks internal details.",
        "status: stable",
        'generated: { by: "antigravity/gemini-4", at: "2026-12-11T10:00:00Z" }',
        'verified: { by: "human:reviewer", at: "2026-12-11T10:00:00Z" }',
        "x-blueprint-contracts:",
        "  - packages/domain/src/health/internal/secret.ts",
        "  - packages/domain/src/health/health.test.ts",
        "  - packages/domain/src/missing/index.ts",
        "  - ../escape.ts",
        "---",
        "",
        "# Health",
        "",
        "Implementation details live in internal/ directory.",
      ].join("\n"),
      "wiki/modules/retired.md": [
        "---",
        "type: Module Spec",
        "title: Retired",
        "description: Deprecated module whose old seam file was deleted.",
        "status: deprecated",
        "superseded_by: /modules/health.md",
        "x-blueprint-contracts:",
        "  - packages/domain/src/deleted-module/index.ts",
        "---",
        "",
        "# Retired",
        "",
        "Replaced by [Health](./health.md).",
      ].join("\n"),
      "wiki/designs/index.md": "# Designs\n\n- [Spec](./spec.md)\n",
      "wiki/designs/spec.md": [
        "---",
        "type: Design Spec",
        "title: Spec",
        "description: Tests Tier 2 internal/<file> ban vs fenced example.",
        "status: draft",
        "---",
        "",
        "# Spec",
        "",
        "Abstract `internal/` mention is allowed in design specs, and fenced examples are skipped:",
        "",
        "```text",
        "internal/example-only.ts",
        "```",
        "",
        "But inline `internal/health-status.ts` is caught.",
      ].join("\n"),
    });

    const { errors } = lintWiki(root);
    // Deprecated module skips on-disk existence check for historical x-blueprint-contracts
    expect(errors.some((e) => e.startsWith("wiki/modules/retired.md:"))).toBe(
      false,
    );

    expect(errors).toContain(
      "wiki/modules/health.md: x-blueprint-contracts entry 'packages/domain/src/health/internal/secret.ts' must not reference internal/",
    );
    expect(errors).toContain(
      "wiki/modules/health.md: x-blueprint-contracts entry 'packages/domain/src/health/health.test.ts' must not reference test or fake files",
    );
    expect(errors).toContain(
      "wiki/modules/health.md: x-blueprint-contracts target 'packages/domain/src/missing/index.ts' does not exist",
    );
    expect(errors).toContain(
      "wiki/modules/health.md: x-blueprint-contracts entry '../escape.ts' must be a repo-root-relative path without '..' segments",
    );
    expect(errors).toContain(
      "wiki/modules/health.md: module and journey specs must not reference 'internal/'",
    );
    expect(errors).toContain(
      "wiki/designs/spec.md: concrete 'internal/<file>' path reference is forbidden in wiki/",
    );
  });

  it("enforces spec-first module coverage, journey gates, non-empty bodies, and section indexes in strict mode", () => {
    const root = createFixture({
      "packages/domain/src/health/index.ts": "export {};\n",
      "packages/domain/src/empty/index.ts": "export {};\n",
      "apps/api/src/modules/billing/index.ts": "export {};\n",
      "gates/health.http.test.ts": "export {};\n",
      "wiki/index.md": VALID_ROOT_INDEX,
      "wiki/glossary.md": VALID_GLOSSARY,
      "wiki/modules/index.md": "# Modules\n\n- [Health](./health.md)\n",
      "wiki/modules/health.md": [
        "---",
        "type: Module Spec",
        "title: Health",
        "description: Active health module.",
        "status: stable",
        'generated: { by: "antigravity/gemini-4", at: "2026-12-11T10:00:00Z" }',
        'verified: { by: "human:reviewer", at: "2026-12-11T10:00:00Z" }',
        "x-blueprint-contracts:",
        "  - packages/domain/src/health/index.ts",
        "x-blueprint-gates:",
        "  - gates/health.http.test.ts",
        "---",
        "",
        "# Health",
        "",
        "Public contract.",
      ].join("\n"),
      // Frontmatter only + heading (no body text!) must fail non-empty check
      "wiki/modules/empty.md": [
        "---",
        "type: Module Spec",
        "title: Empty",
        "description: Heading only.",
        "status: draft",
        "---",
        "",
        "# Empty",
      ].join("\n"),
      // Spec-first draft without code is ALLOWED
      "wiki/modules/upcoming.md": [
        "---",
        "type: Module Spec",
        "title: Upcoming",
        "description: Spec-first draft before code exists.",
        "status: draft",
        "---",
        "",
        "# Upcoming",
        "",
        "Planned seam.",
      ].join("\n"),
      // Stable module without code or bindings FAILS
      "wiki/modules/orphan.md": [
        "---",
        "type: Module Spec",
        "title: Orphan",
        "description: Stable without code.",
        "status: stable",
        'generated: { by: "antigravity/gemini-4", at: "2026-12-11T10:00:00Z" }',
        'verified: { by: "human:reviewer", at: "2026-12-11T10:00:00Z" }',
        "---",
        "",
        "# Orphan",
        "",
        "No matching code directory.",
      ].join("\n"),
      // Stable journey without x-blueprint-gates FAILS
      "wiki/journeys/index.md": "# Journeys\n\n- [Checkout](./checkout.md)\n",
      "wiki/journeys/checkout.md": [
        "---",
        "type: User Journey",
        "title: Checkout",
        "description: Missing oracle binding.",
        "status: stable",
        'generated: { by: "antigravity/gemini-4", at: "2026-12-11T10:00:00Z" }',
        'verified: { by: "human:reviewer", at: "2026-12-11T10:00:00Z" }',
        "---",
        "",
        "# Checkout",
        "",
        "Journey body.",
      ].join("\n"),
    });

    const strict = lintWiki(root, { strict: true });
    expect(strict.errors).toContain(
      "wiki/modules/billing.md: missing doc for module 'billing'",
    );
    expect(strict.errors).toContain(
      "wiki/modules/empty.md: module doc must contain a heading and body content",
    );
    expect(strict.errors).toContain(
      "wiki/modules/orphan.md: orphaned stable module doc (no matching code module 'orphan')",
    );
    expect(strict.errors).toContain(
      "wiki/modules/orphan.md: stable Module Spec requires at least one x-blueprint-contracts entry",
    );
    expect(strict.errors).toContain(
      "wiki/modules/orphan.md: stable Module Spec requires at least one x-blueprint-gates entry",
    );
    expect(strict.errors).toContain(
      "wiki/journeys/checkout.md: stable User Journey requires at least one x-blueprint-gates entry",
    );
    expect(strict.errors).toContain(
      "wiki/modules/index.md: missing link to './empty.md'",
    );
    expect(strict.errors).toContain(
      "wiki/modules/index.md: missing link to './orphan.md'",
    );
    expect(strict.errors).toContain(
      "wiki/modules/index.md: missing link to './upcoming.md'",
    );
    // Draft module without code does NOT trigger orphan or seam-binding errors
    expect(
      strict.errors.some((e) => e.startsWith("wiki/modules/upcoming.md:")),
    ).toBe(false);
  });

  it("allows valid directory links in Markdown bodies (OKF §6.1 & §8) while keeping frontmatter path fields file-only", () => {
    const root = createFixture({
      "wiki/index.md": [
        "---",
        'okf_version: "0.3"',
        "title: Dir Links",
        "description: Tests OKF directory links.",
        "license: MIT",
        "---",
        "",
        "# Dir Links",
        "",
        "- [Modules Dir](./modules/)",
        "- [Bare Dir](modules)",
        "- [Case Mismatch Dir](./Modules/)",
        "- [Glossary](./glossary.md)",
      ].join("\n"),
      "wiki/glossary.md": VALID_GLOSSARY,
      "wiki/modules/index.md": "# Modules\n",
      "wiki/bad-frontmatter-dir.md": [
        "---",
        "type: Reference",
        "title: Bad Dir Path Field",
        "description: Frontmatter path field pointing to a directory.",
        "status: draft",
        "computation: /modules/",
        "---",
        "",
        "# Bad",
      ].join("\n"),
    });

    const { errors } = lintWiki(root);
    expect(errors.some((e) => e.includes("'./modules/'"))).toBe(false);
    expect(errors.some((e) => e.includes("'modules'"))).toBe(false);
    expect(errors).toContain("wiki/index.md: broken link './Modules/'");
    expect(errors).toContain(
      "wiki/bad-frontmatter-dir.md: broken computation '/modules/'",
    );
  });

  it("does not false-positive on external https:// URLs containing /internal/ while still catching local internal/ leaks", () => {
    const root = createFixture({
      "packages/domain/src/health/index.ts": "export {};\n",
      "gates/health.http.test.ts": "export {};\n",
      "wiki/index.md": VALID_ROOT_INDEX,
      "wiki/glossary.md": VALID_GLOSSARY,
      "wiki/modules/index.md": "# Modules\n\n- [Health](./health.md)\n",
      "wiki/modules/health.md": [
        "---",
        "type: Module Spec",
        "title: Health",
        "description: External URL with /internal/ path segment.",
        "status: stable",
        'generated: { by: "antigravity/gemini-4", at: "2026-12-11T10:00:00Z" }',
        'verified: { by: "process:verify-ci", at: "2026-12-11T10:00:00Z" }',
        "x-blueprint-contracts:",
        "  - packages/domain/src/health/index.ts",
        "x-blueprint-gates:",
        "  - gates/health.http.test.ts",
        "---",
        "",
        "# Health",
        "",
        "See external [Runbook](https://docs.example.com/internal/runbook) and bare https://status.example.com/internal/checks.",
      ].join("\n"),
      "wiki/adr/index.md": "# ADRs\n\n- [001](./001-ext.md)\n",
      "wiki/adr/001-ext.md": [
        "---",
        "type: ADR",
        "title: 001 External URL",
        "description: External URL in ADR.",
        "status: stable",
        'generated: { by: "antigravity/gemini-4", at: "2026-12-11T10:00:00Z" }',
        'verified: { by: "process:verify-ci", at: "2026-12-11T10:00:00Z" }',
        "---",
        "",
        "# 001 External URL",
        "",
        "Reference: https://example.com/internal/guide.html",
      ].join("\n"),
    });

    const result = lintWiki(root, { strict: true });
    expect(result).toEqual({ errors: [], warnings: [] });
  });

  it("rejects deprecated docs shadowing active code modules, warns on draft docs with active code, checks nested concepts recursively, and supports reference-style index links without counting images", () => {
    const root = createFixture({
      "packages/domain/src/payments/index.ts": "export {};\n",
      "packages/domain/src/search/index.ts": "export {};\n",
      "wiki/index.md": VALID_ROOT_INDEX,
      "wiki/glossary.md": VALID_GLOSSARY,
      "wiki/modules/index.md": [
        "# Modules",
        "",
        "- [Payments][payments-ref]",
        "- ![Search Icon](./search.md)",
        "",
        "[payments-ref]: ./payments.md",
      ].join("\n"),
      // Active code module marked deprecated MUST fail strict
      "wiki/modules/payments.md": [
        "---",
        "type: Module Spec",
        "title: Payments",
        "description: Deprecated doc shadowing live code.",
        "status: deprecated",
        "superseded_by: /modules/search.md",
        "---",
        "",
        "# Payments",
        "",
        "Body.",
      ].join("\n"),
      // Active code module still in draft MUST warn in strict
      "wiki/modules/search.md": [
        "---",
        "type: Module Spec",
        "title: Search",
        "description: Draft doc for live code.",
        "status: draft",
        "---",
        "",
        "# Search",
        "",
        "Body.",
      ].join("\n"),
      // Nested stable journey missing x-blueprint-gates AND unlinked from index
      "wiki/journeys/index.md": "# Journeys\n\n- [Billing](./billing/)\n",
      "wiki/journeys/billing/index.md": "# Billing Journeys\n",
      "wiki/journeys/billing/checkout.md": [
        "---",
        "type: User Journey",
        "title: Nested Checkout",
        "description: Nested journey missing oracle binding and index link.",
        "status: stable",
        'generated: { by: "antigravity/gemini-4", at: "2026-12-11T10:00:00Z" }',
        'verified: { by: "human:reviewer", at: "2026-12-11T10:00:00Z" }',
        "---",
        "",
        "# Nested Checkout",
        "",
        "Journey steps.",
      ].join("\n"),
    });

    const strict = lintWiki(root, { strict: true });
    // Reference-style link in modules/index.md satisfies payments.md
    expect(strict.errors).not.toContain(
      "wiki/modules/index.md: missing link to './payments.md'",
    );
    // Image embed ![](...) MUST NOT satisfy index link for search.md
    expect(strict.errors).toContain(
      "wiki/modules/index.md: missing link to './search.md'",
    );
    // Active code module with status: deprecated errors in strict
    expect(strict.errors).toContain(
      "wiki/modules/payments.md: active code module 'payments' cannot have status 'deprecated'",
    );
    // Active code module with status: draft warns in strict
    expect(strict.warnings).toContain(
      "wiki/modules/search.md: active code module 'search' is still marked status 'draft'",
    );
    // Nested stable journey is caught recursively for gate + index coverage
    expect(strict.errors).toContain(
      "wiki/journeys/billing/checkout.md: stable User Journey requires at least one x-blueprint-gates entry",
    );
    expect(strict.errors).toContain(
      "wiki/journeys/billing/index.md: missing link to './checkout.md'",
    );
  });

  it("enforces gates/ prefix on x-blueprint-gates for Module Spec and User Journey, allows tool gates on ADRs, and rejects legacy keys unconditionally", () => {
    const root = createFixture({
      "packages/domain/src/health/index.ts": "export {};\n",
      "apps/web/src/features/health/health.test.tsx": "export {};\n",
      "gates/health.http.test.ts": "export {};\n",
      "scripts/tool.test.ts": "export {};\n",
      "wiki/index.md": VALID_ROOT_INDEX,
      "wiki/glossary.md": VALID_GLOSSARY,
      "wiki/modules/index.md":
        "# Modules\n\n- [Health](./health.md)\n- [Old](./old.md)\n",
      "wiki/modules/health.md": [
        "---",
        "type: Module Spec",
        "title: Health",
        "description: Binds co-located test outside gates/.",
        "status: stable",
        'generated: { by: "antigravity/gemini-4", at: "2026-12-11T10:00:00Z" }',
        'verified: { by: "process:verify-ci", at: "2026-12-11T10:00:00Z" }',
        "x-blueprint-contracts:",
        "  - packages/domain/src/health/index.ts",
        "x-blueprint-gates:",
        "  - apps/web/src/features/health/health.test.tsx",
        "---",
        "",
        "# Health",
        "",
        "Public contract.",
      ].join("\n"),
      "wiki/modules/old.md": [
        "---",
        "type: Module Spec",
        "title: Old",
        "description: Uses legacy empty/null keys on deprecated concept.",
        "status: deprecated",
        "superseded_by: /modules/health.md",
        "x-blueprint-seams: []",
        "x-blueprint-oracles: null",
        "---",
        "",
        "# Old",
        "",
        "Legacy.",
      ].join("\n"),
      "wiki/adr/index.md": "# ADRs\n\n- [001](./001-tool.md)\n",
      "wiki/adr/001-tool.md": [
        "---",
        "type: ADR",
        "title: 001 Tooling",
        "description: ADR binding tool test outside gates/.",
        "status: stable",
        'generated: { by: "antigravity/gemini-4", at: "2026-12-11T10:00:00Z" }',
        'verified: { by: "process:verify-ci", at: "2026-12-11T10:00:00Z" }',
        "x-blueprint-gates:",
        "  - scripts/tool.test.ts",
        "---",
        "",
        "# 001 Tooling",
        "",
        "Decision.",
      ].join("\n"),
    });

    const nonStrict = lintWiki(root, { strict: false });
    expect(nonStrict.errors).toContain(
      "wiki/modules/old.md: legacy key 'x-blueprint-seams' was renamed to 'x-blueprint-contracts'",
    );
    expect(nonStrict.errors).toContain(
      "wiki/modules/old.md: legacy key 'x-blueprint-oracles' was renamed to 'x-blueprint-gates'",
    );

    const strict = lintWiki(root, { strict: true });
    expect(strict.errors).toContain(
      "wiki/modules/health.md: x-blueprint-gates entry 'apps/web/src/features/health/health.test.tsx' on Module Spec / User Journey must live under 'gates/'",
    );
    expect(
      strict.errors.some((e) => e.startsWith("wiki/adr/001-tool.md:")),
    ).toBe(false);
  });
});
