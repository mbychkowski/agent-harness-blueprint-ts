import { describe, expect, it } from "vitest";

import { parseApiEnv } from "./env.ts";

describe("parseApiEnv", () => {
  it("defaults PORT to 3001 when omitted or explicitly undefined", () => {
    expect(parseApiEnv({})).toEqual({ port: 3001 });
    expect(parseApiEnv({ PORT: undefined })).toEqual({ port: 3001 });
  });

  it("parses valid base-10 port integers including boundaries", () => {
    expect(parseApiEnv({ PORT: "1" })).toEqual({ port: 1 });
    expect(parseApiEnv({ PORT: "8080" })).toEqual({ port: 8080 });
    expect(parseApiEnv({ PORT: "65535" })).toEqual({ port: 65535 });
  });

  it.each([
    { label: "empty string", value: "" },
    { label: "surrounding whitespace", value: " 8080 " },
    { label: "whitespace only", value: "   " },
    { label: "negative sign", value: "-1" },
    { label: "positive sign", value: "+3001" },
    { label: "non-numeric", value: "abc" },
    { label: "decimal", value: "3001.5" },
    { label: "zero (below range)", value: "0" },
    { label: "above 65535", value: "65536" },
  ])("rejects invalid PORT ($label) without leaking raw value", ({ value }) => {
    const sentinelValue = value === "abc" ? "secret-not-a-port" : value;

    let caught: unknown;
    try {
      parseApiEnv({ PORT: sentinelValue });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(Error);
    const message = (caught as Error).message;
    expect(message).toMatch(/^Invalid API environment configuration: PORT: /);
    if (sentinelValue.trim().length > 0 && sentinelValue !== "0") {
      expect(message).not.toContain(sentinelValue);
    }
  });
});
