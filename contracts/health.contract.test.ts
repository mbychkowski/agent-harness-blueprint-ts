import { describe, expect, it } from "vitest";

import { createFakeClock } from "../apps/api/src/adapters/clock.fake.ts";
import { createApp } from "../apps/api/src/app.ts";
import { createHttpHealthApiClient } from "../apps/web/src/api/client.ts";

function createInProcessFetch(app: ReturnType<typeof createApp>): typeof fetch {
  return (input, init) => {
    const request =
      input instanceof Request ? input : new Request(String(input), init);
    return Promise.resolve(app.fetch(request));
  };
}

describe("API <-> Web health contract (in-process)", () => {
  it("round-trips 200 OK and degraded payloads from Hono to the web HTTP client", async () => {
    const clock = createFakeClock("2026-12-11T09:00:00.000Z");
    const app = createApp({
      clock,
      probes: [
        () => ({ name: "api", state: "ok" }),
        () => ({ name: "cache", state: "degraded", detail: "warming" }),
      ],
    });
    const client = createHttpHealthApiClient(
      "http://in-process.test",
      createInProcessFetch(app),
    );

    await expect(client.fetchHealth()).resolves.toEqual({
      status: "degraded",
      checkedAt: "2026-12-11T09:00:00.000Z",
      checks: [
        { name: "api", state: "ok" },
        { name: "cache", state: "degraded", detail: "warming" },
      ],
    });
  });

  it("round-trips 503 down payloads from Hono to the web HTTP client", async () => {
    const clock = createFakeClock("2026-12-11T09:05:00.000Z");
    const app = createApp({
      clock,
      probes: [
        () => ({ name: "database", state: "down", detail: "unreachable" }),
      ],
    });
    const client = createHttpHealthApiClient(
      "http://in-process.test",
      createInProcessFetch(app),
    );

    await expect(client.fetchHealth()).resolves.toEqual({
      status: "down",
      checkedAt: "2026-12-11T09:05:00.000Z",
      checks: [{ name: "database", state: "down", detail: "unreachable" }],
    });
  });

  it("propagates 500 JSON errors cleanly when the API hits onError", async () => {
    const app = createApp({
      clock: {
        now() {
          throw new Error("unexpected clock failure");
        },
      },
    });
    const client = createHttpHealthApiClient(
      "http://in-process.test",
      createInProcessFetch(app),
    );

    await expect(client.fetchHealth()).rejects.toThrow(
      "Health request failed with status 500",
    );
  });
});
