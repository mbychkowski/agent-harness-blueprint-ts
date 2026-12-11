import { format } from "node:util";

import { afterEach, beforeEach, type MockInstance, vi } from "vitest";

let unexpectedCalls: string[] = [];
let errorSpy: MockInstance | undefined;
let warnSpy: MockInstance | undefined;

beforeEach(() => {
  unexpectedCalls = [];
  const originalError = console.error;
  const originalWarn = console.warn;

  errorSpy = vi.spyOn(console, "error").mockImplementation((...args) => {
    unexpectedCalls.push(`[console.error] ${format(...args)}`);
    originalError.apply(console, args);
  });

  warnSpy = vi.spyOn(console, "warn").mockImplementation((...args) => {
    unexpectedCalls.push(`[console.warn] ${format(...args)}`);
    originalWarn.apply(console, args);
  });
});

afterEach(() => {
  errorSpy?.mockRestore();
  warnSpy?.mockRestore();
  errorSpy = undefined;
  warnSpy = undefined;

  if (unexpectedCalls.length > 0) {
    const messages = unexpectedCalls.join("\n");
    unexpectedCalls = [];
    throw new Error(
      `Unexpected console output during test:\n${messages}\n\nIf this output is intentional, spy and mock it explicitly with vi.spyOn(console, "error").mockImplementation(() => {}).`,
    );
  }
});
