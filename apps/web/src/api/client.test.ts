import { afterEach, describe, expect, it, vi } from "vitest";

import { createHttpHealthApiClient } from "./client.ts";

describe("createHttpHealthApiClient", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("decodes a valid 200 JSON payload into HealthStatus", async () => {
    const payload = {
      status: "ok",
      checkedAt: "2026-12-10T12:00:00.000Z",
      checks: [{ name: "runtime", state: "ok" }],
    };
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const client = createHttpHealthApiClient("https://example.test");
    const result = await client.fetchHealth();

    expect(fetchMock).toHaveBeenCalledWith("https://example.test/api/health");
    expect(result).toEqual(payload);
  });

  it("decodes a 503 JSON HealthStatus payload when the API reports down", async () => {
    const payload = {
      status: "down",
      checkedAt: "2026-12-10T12:00:00.000Z",
      checks: [{ name: "database", state: "down", detail: "unreachable" }],
    };
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify(payload), {
        status: 503,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const client = createHttpHealthApiClient();
    await expect(client.fetchHealth()).resolves.toEqual(payload);
  });

  it("rejects with HTTP status message on non-JSON 503 and other non-2xx responses", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response("Service Unavailable", { status: 503 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "boom" }), {
          status: 500,
          headers: { "content-type": "application/json" },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const client = createHttpHealthApiClient();
    await expect(client.fetchHealth()).rejects.toThrow(
      "Health request failed with status 503",
    );
    await expect(client.fetchHealth()).rejects.toThrow(
      "Health request failed with status 500",
    );
  });

  it("rejects malformed 200 JSON payloads with a clean domain validation error", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ status: "bogus", checkedAt: "" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const client = createHttpHealthApiClient();
    await expect(client.fetchHealth()).rejects.toThrow(
      /^Invalid HealthStatus payload: /,
    );
  });
});
