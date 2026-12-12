import { describe, expect, it } from "vitest";

import {
  aggregateHealthReport,
  HEALTH_ENDPOINT,
  HEALTH_HTTP_STATUS,
  HEALTH_STATES,
  parseHealthStatus,
  type ServiceCheck,
} from "../packages/domain/src/health/index.ts";

const CHECKED_AT = "2026-12-09T12:00:00.000Z";

function expectPlainTextError(fn: () => unknown): Error {
  let caught: unknown;
  try {
    fn();
  } catch (error) {
    caught = error;
  }

  expect(caught).toBeInstanceOf(Error);
  const err = caught as Error;
  expect(err.message.trim().length).toBeGreaterThan(0);
  expect(err.message).not.toMatch(/^\s*[[{]/);
  expect(err.message).not.toContain('"code"');
  return err;
}

describe("health domain gate (public seam)", () => {
  it("exports canonical health endpoint, states, and HTTP status mappings", () => {
    expect(HEALTH_ENDPOINT).toBe("/api/health");
    expect(HEALTH_STATES).toEqual(["ok", "degraded", "down"]);
    expect(HEALTH_HTTP_STATUS).toEqual({
      ok: 200,
      degraded: 200,
      down: 503,
    });
    for (const state of HEALTH_STATES) {
      expect(typeof HEALTH_HTTP_STATUS[state]).toBe("number");
    }
  });

  it("aggregates check precedence: ok < degraded < down", () => {
    expect(aggregateHealthReport([], CHECKED_AT)).toEqual({
      status: "ok",
      checkedAt: CHECKED_AT,
      checks: [],
    });

    const okChecks: ServiceCheck[] = [
      { name: "api", state: "ok", detail: "ready" },
    ];
    expect(aggregateHealthReport(okChecks, CHECKED_AT).status).toBe("ok");

    const degradedChecks: ServiceCheck[] = [
      { name: "runtime", state: "ok" },
      { name: "cache", state: "degraded", detail: "high latency" },
    ];
    expect(aggregateHealthReport(degradedChecks, CHECKED_AT).status).toBe(
      "degraded",
    );

    const downChecks: ServiceCheck[] = [
      ...degradedChecks,
      { name: "database", state: "down", detail: "connection refused" },
    ];
    expect(aggregateHealthReport(downChecks, CHECKED_AT).status).toBe("down");
  });

  it("defensively copies checks so caller mutation cannot alter the report", () => {
    const inputChecks: ServiceCheck[] = [{ name: "api", state: "ok" }];
    const report = aggregateHealthReport(inputChecks, CHECKED_AT);

    inputChecks.push({ name: "database", state: "down" });

    expect(report.checks).toEqual([{ name: "api", state: "ok" }]);
  });

  it("rejects non-ISO-8601 and date-only checkedAt timestamps in aggregateHealthReport", () => {
    for (const invalidTimestamp of [
      "not-a-timestamp",
      "",
      "2026-12-09",
      "December 9, 2026",
    ]) {
      expectPlainTextError(() =>
        aggregateHealthReport([{ name: "api", state: "ok" }], invalidTimestamp),
      );
    }
  });

  describe("parseHealthStatus", () => {
    it("parses valid payloads and strips unknown keys", () => {
      const parsed = parseHealthStatus({
        status: "degraded",
        checkedAt: CHECKED_AT,
        extraTop: "ignored",
        checks: [
          { name: "runtime", state: "ok", extraCheck: 123 },
          { name: "cache", state: "degraded", detail: "high latency" },
        ],
      });

      expect(parsed).toEqual({
        status: "degraded",
        checkedAt: CHECKED_AT,
        checks: [
          { name: "runtime", state: "ok" },
          { name: "cache", state: "degraded", detail: "high latency" },
        ],
      });
    });

    it("rejects explicit undefined check detail values", () => {
      expectPlainTextError(() =>
        parseHealthStatus({
          status: "ok",
          checkedAt: CHECKED_AT,
          checks: [{ name: "runtime", state: "ok", detail: undefined }],
        }),
      );
    });

    it("rejects invalid states, timestamps (including date-only and non-ISO strings), empty names, and non-object inputs with plain-text errors", () => {
      expectPlainTextError(() =>
        parseHealthStatus({
          status: "healthy",
          checkedAt: "not-a-timestamp",
          checks: [{ name: "", state: "broken" }],
        }),
      );
      for (const invalidTimestamp of ["2026-12-09", "December 9, 2026"]) {
        expectPlainTextError(() =>
          parseHealthStatus({
            status: "ok",
            checkedAt: invalidTimestamp,
            checks: [],
          }),
        );
      }
      expectPlainTextError(() => parseHealthStatus("not-an-object"));
      expectPlainTextError(() => parseHealthStatus(null));
    });
  });
});
