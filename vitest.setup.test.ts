import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { createConsoleGuard } from "./vitest.setup.ts";

describe("vitest.setup console hygiene guard", () => {
  it("fails on unexpected console.error and console.warn calls", () => {
    const fakeConsole = {
      error: vi.fn(),
      warn: vi.fn(),
    };
    const guard = createConsoleGuard(fakeConsole);

    guard.beforeEach();
    fakeConsole.error("boom %d", 500);
    fakeConsole.warn("deprecated");

    expect(() => guard.afterEach()).toThrow(
      /Unexpected console output during test:[\s\S]*\[console\.error\] boom 500[\s\S]*\[console\.warn\] deprecated/,
    );
  });

  it("allows intentional console.error when explicitly spied and mocked", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    console.error("expected error message");
    expect(spy).toHaveBeenCalledWith("expected error message");
  });

  it("allows intentional console.warn when explicitly spied and mocked", () => {
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
    console.warn("expected warning message");
    expect(spy).toHaveBeenCalledWith("expected warning message");
  });

  describe("targeted spy restoration", () => {
    const target = {
      compute: () => "real",
    };

    beforeAll(() => {
      vi.spyOn(target, "compute").mockReturnValue("mocked");
    });

    afterAll(() => {
      vi.restoreAllMocks();
    });

    it("establishes an active unrelated spy before afterEach runs", () => {
      expect(vi.isMockFunction(target.compute)).toBe(true);
      expect(target.compute()).toBe("mocked");
    });

    it("preserves unrelated spies across vitest.setup afterEach cleanup", () => {
      expect(vi.isMockFunction(target.compute)).toBe(true);
      expect(target.compute()).toBe("mocked");
    });
  });
});
