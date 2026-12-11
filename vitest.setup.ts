import { format } from "node:util";

import { afterEach, beforeEach, type MockInstance, vi } from "vitest";

interface ConsoleTarget {
  error: (...args: unknown[]) => void;
  warn: (...args: unknown[]) => void;
}

export function createConsoleGuard(target: ConsoleTarget = console): {
  beforeEach: () => void;
  afterEach: () => void;
} {
  let unexpectedCalls: string[] = [];
  let errorSpy: MockInstance | undefined;
  let warnSpy: MockInstance | undefined;

  return {
    beforeEach() {
      unexpectedCalls = [];
      const originalError = target.error;
      const originalWarn = target.warn;

      errorSpy = vi.spyOn(target, "error").mockImplementation((...args) => {
        unexpectedCalls.push(`[console.error] ${format(...args)}`);
        originalError.apply(target, args);
      });

      warnSpy = vi.spyOn(target, "warn").mockImplementation((...args) => {
        unexpectedCalls.push(`[console.warn] ${format(...args)}`);
        originalWarn.apply(target, args);
      });
    },

    afterEach() {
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
    },
  };
}

const guard = createConsoleGuard();
beforeEach(() => {
  guard.beforeEach();
});
afterEach(() => {
  guard.afterEach();
});
