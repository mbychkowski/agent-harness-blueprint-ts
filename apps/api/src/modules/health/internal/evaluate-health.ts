import {
  aggregateHealthReport,
  type HealthStatus,
  type ServiceCheck,
} from "@blueprint/domain";

import type { Clock } from "../../../adapters/clock.ts";

export type HealthProbe = () => ServiceCheck | Promise<ServiceCheck>;

const defaultProbe: HealthProbe = () => ({
  name: "api",
  state: "ok",
  detail: "ready",
});

export async function evaluateHealth(
  clock: Clock,
  probes: readonly HealthProbe[],
): Promise<HealthStatus> {
  const activeProbes = probes.length > 0 ? probes : [defaultProbe];
  const results = await Promise.all(
    activeProbes.map(async (probe, index): Promise<ServiceCheck> => {
      try {
        return await probe();
      } catch (error) {
        return {
          name: `probe-${index + 1}`,
          state: "down",
          detail: error instanceof Error ? error.message : "unknown error",
        };
      }
    }),
  );

  return aggregateHealthReport(results, clock.now().toISOString());
}
