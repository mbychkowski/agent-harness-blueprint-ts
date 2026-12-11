import { describe, expect, it } from "vitest";

import { HEALTH_ENDPOINT, parseHealthStatus } from "@blueprint/domain";

import { createFakeClock } from "./adapters/clock.fake.ts";
import { createApp } from "./app.ts";

describe("GET /api/health", () => {
  it("returns 200 with a valid HealthStatus JSON payload when ok or degraded", async () => {
    const clock = createFakeClock("2026-12-10T12:00:00.000Z");
    const app = createApp({
      clock,
      probes: [
        () => ({ name: "api", state: "ok" }),
        () => ({ name: "cache", state: "degraded", detail: "high latency" }),
      ],
    });

    const response = await app.request(HEALTH_ENDPOINT);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(parseHealthStatus(await response.json())).toEqual({
      status: "degraded",
      checkedAt: "2026-12-10T12:00:00.000Z",
      checks: [
        { name: "api", state: "ok" },
        { name: "cache", state: "degraded", detail: "high latency" },
      ],
    });
  });

  it("returns 503 with a valid HealthStatus JSON payload when down", async () => {
    const clock = createFakeClock("2026-12-10T12:05:00.000Z");
    const app = createApp({
      clock,
      probes: [
        () => ({ name: "database", state: "down", detail: "unreachable" }),
      ],
    });

    const response = await app.request(HEALTH_ENDPOINT);

    expect(response.status).toBe(503);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(parseHealthStatus(await response.json())).toEqual({
      status: "down",
      checkedAt: "2026-12-10T12:05:00.000Z",
      checks: [{ name: "database", state: "down", detail: "unreachable" }],
    });
  });

  it("returns a safe 500 JSON error envelope on unhandled route exceptions", async () => {
    const app = createApp({
      clock: {
        now() {
          throw new Error("sensitive internal error");
        },
      },
    });

    const response = await app.request(HEALTH_ENDPOINT);

    expect(response.status).toBe(500);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toEqual({ error: "Internal Server Error" });
  });
});
