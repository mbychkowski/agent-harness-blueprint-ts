import { afterEach, describe, expect, it, vi } from "vitest";

import { createFakeClock } from "../apps/api/src/adapters/clock.fake.ts";
import {
  createHealthModule,
  DEFAULT_PROBE_TIMEOUT_MS,
} from "../apps/api/src/modules/health/index.ts";
import { parseHealthStatus } from "../packages/domain/src/health/index.ts";

const STACK_FRAME_PATTERN = /\bat\s+\S+\s*\(/;
const TS_LINE_PATTERN = /\.ts:\d+/;

afterEach(() => {
  vi.useRealTimers();
});

describe("health API module gate (public seam)", () => {
  it("exports the canonical default probe timeout constant", () => {
    expect(DEFAULT_PROBE_TIMEOUT_MS).toBe(5_000);
  });

  it("runs a valid healthy default check when probes are omitted or empty", async () => {
    const clock = createFakeClock("2026-12-09T10:30:00.000Z");

    const omittedReport = await createHealthModule({ clock }).getHealth();
    expect(() => parseHealthStatus(omittedReport)).not.toThrow();
    expect(omittedReport.status).toBe("ok");
    expect(omittedReport.checkedAt).toBe("2026-12-09T10:30:00.000Z");
    expect(omittedReport.checks.length).toBeGreaterThanOrEqual(1);
    for (const check of omittedReport.checks) {
      expect(check.state).toBe("ok");
      expect(check.name.trim().length).toBeGreaterThan(0);
    }

    const emptyReport = await createHealthModule({
      clock,
      probes: [],
    }).getHealth();
    expect(emptyReport).toEqual(omittedReport);
  });

  it("preserves probe order and redacts sync throws, async Error rejections, and non-Error rejections without leaking secrets or stack traces", async () => {
    const clock = createFakeClock("2026-12-09T10:30:00.000Z");
    const degradedReport = await createHealthModule({
      clock,
      probes: [
        () => ({ name: "api", state: "ok" }),
        async () => ({ name: "queue", state: "degraded", detail: "backlog" }),
      ],
    }).getHealth();

    expect(degradedReport).toEqual({
      status: "degraded",
      checkedAt: "2026-12-09T10:30:00.000Z",
      checks: [
        { name: "api", state: "ok" },
        { name: "queue", state: "degraded", detail: "backlog" },
      ],
    });

    clock.advanceMs(5_000);
    const downReport = await createHealthModule({
      clock,
      probes: [
        () => {
          throw new Error("postgres://secret-host:5432 connection refused");
        },
        async () => Promise.reject(new Error("secret-token-xyz auth failure")),
        async () => Promise.reject("secret-non-error-payload"),
        () => ({ name: "cache", state: "ok", detail: "connected" }),
      ],
    }).getHealth();

    expect(() => parseHealthStatus(downReport)).not.toThrow();
    expect(downReport.status).toBe("down");
    expect(downReport.checkedAt).toBe("2026-12-09T10:30:05.000Z");
    expect(downReport.checks).toHaveLength(4);
    expect(downReport.checks[3]).toEqual({
      name: "cache",
      state: "ok",
      detail: "connected",
    });

    for (const index of [0, 1, 2] as const) {
      const failedCheck = downReport.checks[index];
      expect(failedCheck).toBeDefined();
      expect(failedCheck?.state).toBe("down");
      expect(failedCheck?.name.trim().length).toBeGreaterThan(0);
      expect(typeof failedCheck?.detail).toBe("string");
      expect(failedCheck?.detail?.trim().length).toBeGreaterThan(0);
    }

    const serialized = JSON.stringify(downReport);
    for (const secret of [
      "postgres://",
      "secret-host",
      "5432",
      "connection refused",
      "secret-token-xyz",
      "secret-non-error-payload",
      "secret",
    ]) {
      expect(serialized).not.toContain(secret);
    }
    expect(serialized).not.toMatch(STACK_FRAME_PATTERN);
    expect(serialized).not.toMatch(TS_LINE_PATTERN);
  });

  it("executes probes concurrently, isolates timeouts, and clears pending timers on settle", async () => {
    vi.useFakeTimers();

    const clock = createFakeClock("2026-12-09T10:35:00.000Z");
    const health = createHealthModule({
      clock,
      probeTimeoutMs: 50,
      probes: [
        () =>
          new Promise((resolve) => {
            setTimeout(() => resolve({ name: "fast-a", state: "ok" }), 30);
          }),
        () =>
          new Promise((resolve) => {
            setTimeout(
              () =>
                resolve({
                  name: "fast-b",
                  state: "degraded",
                  detail: "slow",
                }),
              30,
            );
          }),
        () =>
          new Promise(() => {
            // intentionally never resolves
          }),
      ],
    });

    const reportPromise = health.getHealth();

    // Advance exactly 50ms: both 30ms probes must complete concurrently (not 60ms)
    // while the hung third probe hits the 50ms timeout.
    await vi.advanceTimersByTimeAsync(50);
    const report = await reportPromise;

    expect(() => parseHealthStatus(report)).not.toThrow();
    expect(report.status).toBe("down");
    expect(report.checkedAt).toBe("2026-12-09T10:35:00.000Z");
    expect(report.checks).toHaveLength(3);
    expect(report.checks[0]).toEqual({ name: "fast-a", state: "ok" });
    expect(report.checks[1]).toEqual({
      name: "fast-b",
      state: "degraded",
      detail: "slow",
    });
    expect(report.checks[2]?.state).toBe("down");
    expect(report.checks[2]?.name.trim().length).toBeGreaterThan(0);
    expect(typeof report.checks[2]?.detail).toBe("string");
    expect(report.checks[2]?.detail?.trim().length).toBeGreaterThan(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("defaults probeTimeoutMs to DEFAULT_PROBE_TIMEOUT_MS when omitted", async () => {
    vi.useFakeTimers();

    const clock = createFakeClock("2026-12-09T10:38:00.000Z");
    const health = createHealthModule({
      clock,
      probes: [
        () =>
          new Promise(() => {
            // intentionally never resolves
          }),
      ],
    });

    let settled = false;
    const reportPromise = health.getHealth().then((result) => {
      settled = true;
      return result;
    });

    await vi.advanceTimersByTimeAsync(DEFAULT_PROBE_TIMEOUT_MS - 1);
    expect(settled).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    const report = await reportPromise;

    expect(settled).toBe(true);
    expect(() => parseHealthStatus(report)).not.toThrow();
    expect(report.status).toBe("down");
    expect(report.checkedAt).toBe("2026-12-09T10:38:00.000Z");
    expect(report.checks).toHaveLength(1);
    expect(report.checks[0]?.state).toBe("down");
    expect(report.checks[0]?.name.trim().length).toBeGreaterThan(0);
    expect(typeof report.checks[0]?.detail).toBe("string");
    expect(report.checks[0]?.detail?.trim().length).toBeGreaterThan(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("clears probe timeout timers immediately when all probes resolve early", async () => {
    vi.useFakeTimers();

    const clock = createFakeClock("2026-12-09T10:40:00.000Z");
    const health = createHealthModule({
      clock,
      probeTimeoutMs: DEFAULT_PROBE_TIMEOUT_MS,
      probes: [() => ({ name: "api", state: "ok" })],
    });

    const report = await health.getHealth();
    expect(report.status).toBe("ok");
    expect(vi.getTimerCount()).toBe(0);
  });
});
