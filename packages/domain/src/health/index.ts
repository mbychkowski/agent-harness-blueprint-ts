import type {
  HealthDomainContract,
  HealthStatus,
  ServiceCheck,
} from "./contract.ts";
import implementation from "./internal/index.ts";

export {
  HEALTH_ENDPOINT,
  HEALTH_HTTP_STATUS,
  HEALTH_STATES,
  type HealthState,
  type HealthStatus,
  type ServiceCheck,
} from "./contract.ts";

const impl: HealthDomainContract = implementation;

export function parseHealthStatus(input: unknown): HealthStatus {
  return impl.parseHealthStatus(input);
}

export function aggregateHealthReport(
  checks: readonly ServiceCheck[],
  checkedAt: string,
): HealthStatus {
  return impl.aggregateHealthReport(checks, checkedAt);
}
