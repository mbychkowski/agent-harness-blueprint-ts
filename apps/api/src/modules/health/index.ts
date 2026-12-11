import type { HealthStatus } from "@blueprint/domain";

import type { Clock } from "../../adapters/clock.ts";
import {
  evaluateHealth,
  type HealthProbe,
} from "./internal/evaluate-health.ts";

export type { HealthProbe };

export interface HealthModuleDependencies {
  readonly clock: Clock;
  readonly probes?: readonly HealthProbe[];
}

export interface HealthModule {
  getHealth(): Promise<HealthStatus>;
}

export function createHealthModule(
  deps: HealthModuleDependencies,
): HealthModule {
  const probes = deps.probes ?? [];
  return {
    getHealth: () => evaluateHealth(deps.clock, probes),
  };
}
