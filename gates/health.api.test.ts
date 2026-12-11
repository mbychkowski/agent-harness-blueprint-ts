import { afterEach, describe, expect, it, vi } from "vitest";

import { createFakeClock } from "../apps/api/src/adapters/clock.fake.ts";
import { createHealthModule } from "../apps/api/src/modules/health/index.ts";

afterEach(() => {
  vi.useRealTimers();
});

describe("health API module gate (public seam)", () => {
  it("runs the default api check when probes are omitted or empty", async () => {
    const clock = createFakeClock("2026-12-09T10:30:00.000Z");

    const omittedReport = await createHealthModule({ clock }).getHealth();
    expect(omittedReport).toEqual({
      status: "ok",
      checkedAt: "2026-12-09T10:30:00.000Z",
      checks: [{ name: "api", state: "ok", detail: "ready" }],
    });

    const emptyReport = await createHealthModule({
      clock,
      probes: [],
    }).getHealth();
    expect(emptyReport).toEqual(omittedReport);
  });

  it("preserves probe order and redacts sync throws and async rejections without leaking secrets", async () => {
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
        async () => Promise.reject(new Error("secret-token expired")),
        () => ({ name: "cache", state: "ok", detail: "connected" }),
      ],
    }).getHealth();

    expect(downReport).toEqual({
      status: "down",
      checkedAt: "2026-12-09T10:30:05.000Z",
      checks: [
        { name: "probe-1", state: "down", detail: "probe failed" },
        { name: "probe-2", state: "down", detail: "probe failed" },
        { name: "cache", state: "ok", detail: "connected" },
      ],
    });
    expect(JSON.stringify(downReport)).not.toContain("secret");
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

    expect(report).toEqual({
      status: "down",
      checkedAt: "2026-12-09T10:35:00.000Z",
      checks: [
        { name: "fast-a", state: "ok" },
        { name: "fast-b", state: "degraded", detail: "slow" },
        { name: "probe-3", state: "down", detail: "probe timed out" },
      ],
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("defaults probeTimeoutMs to 5000 ms when omitted", async () => {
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

    await vi.advanceTimersByTimeAsync(4_999);
    expect(settled).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    const report = await reportPromise;

    expect(settled).toBe(true);
    expect(report).toEqual({
      status: "down",
      checkedAt: "2026-12-09T10:38:00.000Z",
      checks: [{ name: "probe-1", state: "down", detail: "probe timed out" }],
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("clears probe timeout timers immediately when all probes resolve early", async () => {
    vi.useFakeTimers();

    const clock = createFakeClock("2026-12-09T10:40:00.000Z");
    const health = createHealthModule({
      clock,
      probeTimeoutMs: 5_000,
      probes: [() => ({ name: "api", state: "ok" })],
    });

    const report = await health.getHealth();
    expect(report.status).toBe("ok");
    expect(vi.getTimerCount()).toBe(0);
  });
});
