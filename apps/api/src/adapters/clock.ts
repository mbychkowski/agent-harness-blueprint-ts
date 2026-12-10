export interface Clock {
  now(): Date;
}

export const systemClock: Clock = {
  now: () => new Date(),
};

export interface FakeClock extends Clock {
  set(isoTimestamp: string): void;
  advanceMs(ms: number): void;
}

export function createFakeClock(
  initialIso = "2026-12-09T00:00:00.000Z",
): FakeClock {
  let currentMs = Date.parse(initialIso);
  if (Number.isNaN(currentMs)) {
    throw new Error(`Invalid ISO timestamp: ${initialIso}`);
  }

  return {
    now: () => new Date(currentMs),
    set: (isoTimestamp: string) => {
      const nextMs = Date.parse(isoTimestamp);
      if (Number.isNaN(nextMs)) {
        throw new Error(`Invalid ISO timestamp: ${isoTimestamp}`);
      }
      currentMs = nextMs;
    },
    advanceMs: (ms: number) => {
      currentMs += ms;
    },
  };
}
