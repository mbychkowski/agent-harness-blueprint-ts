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

  it("rejects with HTTP status message on non-2xx responses", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("Service Unavailable", { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);

    const client = createHttpHealthApiClient();
    await expect(client.fetchHealth()).rejects.toThrow(
      "Health request failed with status 503",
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
