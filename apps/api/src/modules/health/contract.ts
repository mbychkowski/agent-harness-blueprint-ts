import type { HealthStatus, ServiceCheck } from "@blueprint/domain";

import type { Clock } from "../../adapters/clock.ts";

export const DEFAULT_PROBE_TIMEOUT_MS = 5_000 as const;

export type HealthProbe = () => ServiceCheck | Promise<ServiceCheck>;

export interface HealthModuleDependencies {
  readonly clock: Clock;
  readonly probes?: readonly HealthProbe[];
  readonly probeTimeoutMs?: number;
}

export interface HealthModule {
  getHealth(): Promise<HealthStatus>;
}

export type CreateHealthModule = (
  deps: HealthModuleDependencies,
) => HealthModule;
