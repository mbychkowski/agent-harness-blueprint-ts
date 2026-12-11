import { describe, expect, it } from "vitest";

import { createFakeClock } from "../../adapters/clock.fake.ts";
import { createHealthModule } from "./index.ts";

describe("health module (public seam)", () => {
  it("reports ok with deterministic timestamp from fake clock", async () => {
    const clock = createFakeClock("2026-12-09T10:30:00.000Z");
    const health = createHealthModule({ clock });

    const report = await health.getHealth();

    expect(report).toEqual({
      status: "ok",
      checkedAt: "2026-12-09T10:30:00.000Z",
      checks: [{ name: "api", state: "ok", detail: "ready" }],
    });
  });

  it("aggregates degraded and down probe outcomes", async () => {
    const clock = createFakeClock("2026-12-09T10:30:00.000Z");
    const health = createHealthModule({
      clock,
      probes: [
        () => ({ name: "api", state: "ok" }),
        async () => ({ name: "queue", state: "degraded", detail: "backlog" }),
      ],
    });

    const degradedReport = await health.getHealth();
    expect(degradedReport.status).toBe("degraded");

    clock.advanceMs(5_000);
    const failingHealth = createHealthModule({
      clock,
      probes: [
        () => {
          throw new Error("timeout");
        },
        () => {
          throw new Error("connection reset");
        },
      ],
    });

    const downReport = await failingHealth.getHealth();
    expect(downReport.status).toBe("down");
    expect(downReport.checkedAt).toBe("2026-12-09T10:30:05.000Z");
    expect(downReport.checks).toEqual([
      { name: "probe-1", state: "down", detail: "timeout" },
      { name: "probe-2", state: "down", detail: "connection reset" },
    ]);
  });
});
