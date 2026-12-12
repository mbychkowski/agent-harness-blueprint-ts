import { describe, expect, it } from "vitest";

import { createFakeClock } from "../apps/api/src/adapters/clock.fake.ts";
import { createApp } from "../apps/api/src/app.ts";
import { createHttpHealthApiClient } from "../apps/web/src/api/client.ts";
import { HEALTH_HTTP_STATUS } from "../packages/domain/src/health/index.ts";

function createInProcessFetch(
  app: ReturnType<typeof createApp>,
  onStatus?: (status: number) => void,
): typeof fetch {
  return async (input, init) => {
    const request =
      input instanceof Request ? input : new Request(String(input), init);
    const response = await app.fetch(request);
    onStatus?.(response.status);
    return response;
  };
}

describe("API <-> Web health HTTP gate (in-process)", () => {
  it("round-trips ok and degraded payloads with HEALTH_HTTP_STATUS 200", async () => {
    const clock = createFakeClock("2026-12-11T09:00:00.000Z");
    const okApp = createApp({
      clock,
      probes: [() => ({ name: "api", state: "ok" })],
    });
    let okStatus: number | undefined;
    const okClient = createHttpHealthApiClient(
      "http://in-process.test",
      createInProcessFetch(okApp, (status) => {
        okStatus = status;
      }),
    );

    await expect(okClient.fetchHealth()).resolves.toEqual({
      status: "ok",
      checkedAt: "2026-12-11T09:00:00.000Z",
      checks: [{ name: "api", state: "ok" }],
    });
    expect(okStatus).toBe(HEALTH_HTTP_STATUS.ok);

    const degradedApp = createApp({
      clock,
      probes: [
        () => ({ name: "api", state: "ok" }),
        () => ({ name: "cache", state: "degraded", detail: "warming" }),
      ],
    });
    let degradedStatus: number | undefined;
    const degradedClient = createHttpHealthApiClient(
      "http://in-process.test",
      createInProcessFetch(degradedApp, (status) => {
        degradedStatus = status;
      }),
    );

    await expect(degradedClient.fetchHealth()).resolves.toEqual({
      status: "degraded",
      checkedAt: "2026-12-11T09:00:00.000Z",
      checks: [
        { name: "api", state: "ok" },
        { name: "cache", state: "degraded", detail: "warming" },
      ],
    });
    expect(degradedStatus).toBe(HEALTH_HTTP_STATUS.degraded);
  });

  it("round-trips down payloads with HEALTH_HTTP_STATUS 503", async () => {
    const clock = createFakeClock("2026-12-11T09:05:00.000Z");
    const app = createApp({
      clock,
      probes: [
        () => ({ name: "database", state: "down", detail: "unreachable" }),
      ],
    });
    let downStatus: number | undefined;
    const client = createHttpHealthApiClient(
      "http://in-process.test",
      createInProcessFetch(app, (status) => {
        downStatus = status;
      }),
    );

    await expect(client.fetchHealth()).resolves.toEqual({
      status: "down",
      checkedAt: "2026-12-11T09:05:00.000Z",
      checks: [{ name: "database", state: "down", detail: "unreachable" }],
    });
    expect(downStatus).toBe(HEALTH_HTTP_STATUS.down);
  });

  it("propagates 500 JSON errors cleanly with status code context when the API hits onError", async () => {
    const app = createApp({
      clock: {
        now() {
          throw new Error("unexpected clock failure");
        },
      },
    });
    let errorStatus: number | undefined;
    const client = createHttpHealthApiClient(
      "http://in-process.test",
      createInProcessFetch(app, (status) => {
        errorStatus = status;
      }),
    );

    await expect(client.fetchHealth()).rejects.toThrow(/500/);
    expect(errorStatus).toBe(500);
  });
});
