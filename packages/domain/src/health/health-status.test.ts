import { describe, expect, it } from "vitest";

import {
  aggregateHealthReport,
  HEALTH_ENDPOINT,
  parseHealthStatus,
  type ServiceCheck,
} from "./index.ts";

const CHECKED_AT = "2026-12-09T12:00:00.000Z";

describe("health-status", () => {
  it("exports the canonical health endpoint path", () => {
    expect(HEALTH_ENDPOINT).toBe("/api/health");
  });

  it("aggregates check precedence: ok < degraded < down", () => {
    expect(aggregateHealthReport([], CHECKED_AT)).toEqual({
      status: "ok",
      checkedAt: CHECKED_AT,
      checks: [],
    });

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

  it("rejects non-ISO checkedAt timestamps in aggregateHealthReport", () => {
    expect(() =>
      aggregateHealthReport([{ name: "api", state: "ok" }], "not-a-timestamp"),
    ).toThrow(/Invalid HealthStatus checkedAt timestamp/);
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

    it("enforces exactOptionalPropertyTypes for check detail", () => {
      expect(() =>
        parseHealthStatus({
          status: "ok",
          checkedAt: CHECKED_AT,
          checks: [{ name: "runtime", state: "ok", detail: undefined }],
        }),
      ).toThrow(/Invalid HealthStatus payload: checks\.0\.detail:/);
    });

    it("rejects invalid timestamps, empty names, and unknown states with clean errors", () => {
      expect(() =>
        parseHealthStatus({
          status: "healthy",
          checkedAt: "not-a-timestamp",
          checks: [{ name: "", state: "broken" }],
        }),
      ).toThrow(
        /Invalid HealthStatus payload:.*status:.*checkedAt:.*checks\.0\.name:.*checks\.0\.state:/,
      );
    });

    it("uses payload path fallback for non-object inputs without raw Zod JSON", () => {
      let caught: unknown;
      try {
        parseHealthStatus("not-an-object");
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(Error);
      const message = (caught as Error).message;
      expect(message).toMatch(/^Invalid HealthStatus payload: payload: /);
      expect(message).not.toContain('"code"');
      expect(message).not.toContain("[{");
    });
  });
});
