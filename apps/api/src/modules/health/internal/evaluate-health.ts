import {
  aggregateHealthReport,
  type HealthStatus,
  type ServiceCheck,
} from "@blueprint/domain";

import type { Clock } from "../../../adapters/clock.ts";

export type HealthProbe = () => ServiceCheck | Promise<ServiceCheck>;

const DEFAULT_PROBE_TIMEOUT_MS = 5_000;

const defaultProbe: HealthProbe = () => ({
  name: "api",
  state: "ok",
  detail: "ready",
});

class ProbeTimeoutError extends Error {
  constructor() {
    super("probe timed out");
    this.name = "ProbeTimeoutError";
  }
}

async function runProbeWithTimeout(
  probe: HealthProbe,
  timeoutMs: number,
): Promise<ServiceCheck> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const probePromise = Promise.resolve().then(() => probe());
    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(new ProbeTimeoutError());
      }, timeoutMs);
    });
    return await Promise.race([probePromise, timeoutPromise]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export async function evaluateHealth(
  clock: Clock,
  probes: readonly HealthProbe[],
  probeTimeoutMs = DEFAULT_PROBE_TIMEOUT_MS,
): Promise<HealthStatus> {
  const activeProbes = probes.length > 0 ? probes : [defaultProbe];
  const results = await Promise.all(
    activeProbes.map(async (probe, index): Promise<ServiceCheck> => {
      try {
        return await runProbeWithTimeout(probe, probeTimeoutMs);
      } catch (error) {
        return {
          name: `probe-${index + 1}`,
          state: "down",
          detail:
            error instanceof ProbeTimeoutError
              ? "probe timed out"
              : "probe failed",
        };
      }
    }),
  );

  return aggregateHealthReport(results, clock.now().toISOString());
}
