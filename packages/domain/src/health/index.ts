import {
  buildHealthReport,
  parseHealthPayload,
} from "./internal/health-status.ts";

export const HEALTH_ENDPOINT = "/api/health" as const;

export type HealthState = "ok" | "degraded" | "down";

export interface ServiceCheck {
  readonly name: string;
  readonly state: HealthState;
  readonly detail?: string;
}

export interface HealthStatus {
  readonly status: HealthState;
  readonly checkedAt: string;
  readonly checks: readonly ServiceCheck[];
}

export function parseHealthStatus(input: unknown): HealthStatus {
  return parseHealthPayload(input);
}

export function aggregateHealthReport(
  checks: readonly ServiceCheck[],
  checkedAt: string,
): HealthStatus {
  return buildHealthReport(checks, checkedAt);
}
