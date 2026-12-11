import { describe, expect, it, vi } from "vitest";

import { HEALTH_ENDPOINT } from "@blueprint/domain";

import { createHttpHealthApiClient } from "./client.ts";

describe("createHttpHealthApiClient", () => {
  it("decodes a valid 200 JSON payload into HealthStatus and forwards AbortSignal", async () => {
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

    const controller = new AbortController();
    const client = createHttpHealthApiClient("https://example.test", fetchMock);
    const result = await client.fetchHealth({ signal: controller.signal });

    expect(fetchMock).toHaveBeenCalledWith(
      `https://example.test${HEALTH_ENDPOINT}`,
      { signal: controller.signal },
    );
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

    const client = createHttpHealthApiClient("", fetchMock);
    await expect(client.fetchHealth()).resolves.toEqual(payload);
  });

  it("rejects non-JSON 200 responses (e.g., SPA HTML fallback) with a clean error", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response("<!doctype html><html></html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      }),
    );

    const client = createHttpHealthApiClient("", fetchMock);
    await expect(client.fetchHealth()).rejects.toThrow(
      "Health request returned non-JSON response (200)",
    );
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

    const client = createHttpHealthApiClient("", fetchMock);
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

    const client = createHttpHealthApiClient("", fetchMock);
    let caught: unknown;
    try {
      await client.fetchHealth();
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(Error);
    const message = (caught as Error).message;
    expect(message.trim().length).toBeGreaterThan(0);
    expect(message).not.toMatch(/^\s*[[{]/);
    expect(message).not.toContain('"code"');
  });
});
