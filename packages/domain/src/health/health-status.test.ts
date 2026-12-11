import { describe, expect, it } from "vitest";

import {
  aggregateHealthReport,
  parseHealthStatus,
  type ServiceCheck,
} from "./index.ts";

const CHECKED_AT = "2026-12-09T12:00:00.000Z";

describe("health-status", () => {
  it("returns ok when all checks pass or no checks are registered", () => {
    expect(aggregateHealthReport([], CHECKED_AT).status).toBe("ok");
    const checks: ServiceCheck[] = [
      { name: "runtime", state: "ok" },
      { name: "clock", state: "ok", detail: "monotonic" },
    ];
    expect(aggregateHealthReport(checks, CHECKED_AT).status).toBe("ok");
  });

  it("returns degraded when at least one check is degraded and none are down", () => {
    const checks: ServiceCheck[] = [
      { name: "runtime", state: "ok" },
      { name: "cache", state: "degraded", detail: "high latency" },
    ];
    expect(aggregateHealthReport(checks, CHECKED_AT).status).toBe("degraded");
  });

  it("returns down when any check is down", () => {
    const checks: ServiceCheck[] = [
      { name: "runtime", state: "ok" },
      { name: "cache", state: "degraded" },
      { name: "database", state: "down", detail: "connection refused" },
    ];
    expect(aggregateHealthReport(checks, CHECKED_AT).status).toBe("down");
  });

  it("aggregates a complete HealthStatus report with checkedAt timestamp", () => {
    const checks: ServiceCheck[] = [{ name: "api", state: "ok" }];
    const report = aggregateHealthReport(checks, CHECKED_AT);

    expect(report).toEqual({
      status: "ok",
      checkedAt: CHECKED_AT,
      checks: [{ name: "api", state: "ok" }],
    });
  });

  describe("parseHealthStatus", () => {
    it("parses valid payloads with and without check detail", () => {
      const parsed = parseHealthStatus({
        status: "degraded",
        checkedAt: CHECKED_AT,
        checks: [
          { name: "runtime", state: "ok" },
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

    it("strips unknown keys from top-level payload and checks", () => {
      const parsed = parseHealthStatus({
        status: "ok",
        checkedAt: CHECKED_AT,
        extraTop: "ignored",
        checks: [{ name: "runtime", state: "ok", extraCheck: 123 }],
      });

      expect(parsed).toEqual({
        status: "ok",
        checkedAt: CHECKED_AT,
        checks: [{ name: "runtime", state: "ok" }],
      });
    });

    it("rejects explicit detail: undefined to match exactOptionalPropertyTypes", () => {
      expect(() =>
        parseHealthStatus({
          status: "ok",
          checkedAt: CHECKED_AT,
          checks: [{ name: "runtime", state: "ok", detail: undefined }],
        }),
      ).toThrow(/Invalid HealthStatus payload: checks\.0\.detail:/);
    });

    it("rejects empty check name and invalid ISO-8601 checkedAt", () => {
      expect(() =>
        parseHealthStatus({
          status: "ok",
          checkedAt: "",
          checks: [{ name: "", state: "ok" }],
        }),
      ).toThrow(/Invalid HealthStatus payload:.*checkedAt:.*checks\.0\.name:/);

      expect(() =>
        parseHealthStatus({
          status: "ok",
          checkedAt: "not-a-timestamp",
          checks: [{ name: "runtime", state: "ok" }],
        }),
      ).toThrow(/Invalid HealthStatus payload: checkedAt:/);
    });

    it("rejects invalid top-level status and check state enum values", () => {
      expect(() =>
        parseHealthStatus({
          status: "healthy",
          checkedAt: CHECKED_AT,
          checks: [{ name: "runtime", state: "broken" }],
        }),
      ).toThrow(/Invalid HealthStatus payload:.*status:.*checks\.0\.state:/);
    });

    it("rejects missing checks array", () => {
      expect(() =>
        parseHealthStatus({
          status: "ok",
          checkedAt: CHECKED_AT,
        }),
      ).toThrow(/Invalid HealthStatus payload: checks:/);
    });

    it("uses payload path fallback for non-object inputs and formats clean errors", () => {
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
