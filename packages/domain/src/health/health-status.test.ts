import { describe, expect, it } from "vitest";
import {
  aggregateHealthReport,
  aggregateHealthState,
  type ServiceCheck,
} from "../index.ts";

describe("health-status", () => {
  it("returns ok when all checks pass or no checks are registered", () => {
    expect(aggregateHealthState([])).toBe("ok");
    const checks: ServiceCheck[] = [
      { name: "runtime", state: "ok" },
      { name: "clock", state: "ok", detail: "monotonic" },
    ];
    expect(aggregateHealthState(checks)).toBe("ok");
  });

  it("returns degraded when at least one check is degraded and none are down", () => {
    const checks: ServiceCheck[] = [
      { name: "runtime", state: "ok" },
      { name: "cache", state: "degraded", detail: "high latency" },
    ];
    expect(aggregateHealthState(checks)).toBe("degraded");
  });

  it("returns down when any check is down", () => {
    const checks: ServiceCheck[] = [
      { name: "runtime", state: "ok" },
      { name: "cache", state: "degraded" },
      { name: "database", state: "down", detail: "connection refused" },
    ];
    expect(aggregateHealthState(checks)).toBe("down");
  });

  it("aggregates a complete HealthStatus report with checkedAt timestamp", () => {
    const checks: ServiceCheck[] = [{ name: "api", state: "ok" }];
    const report = aggregateHealthReport(checks, "2026-12-09T12:00:00.000Z");

    expect(report).toEqual({
      status: "ok",
      checkedAt: "2026-12-09T12:00:00.000Z",
      checks: [{ name: "api", state: "ok" }],
    });
  });
});
