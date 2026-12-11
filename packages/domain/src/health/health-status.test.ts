import { describe, expect, it } from "vitest";
import { aggregateHealthReport, type ServiceCheck } from "./index.ts";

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
});
