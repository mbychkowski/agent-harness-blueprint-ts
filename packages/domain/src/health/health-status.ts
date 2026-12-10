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

export type HealthReport = HealthStatus;

export function aggregateHealthState(
  checks: readonly ServiceCheck[],
): HealthState {
  if (checks.some((check) => check.state === "down")) {
    return "down";
  }
  if (checks.some((check) => check.state === "degraded")) {
    return "degraded";
  }
  return "ok";
}

export function aggregateHealthReport(
  checks: readonly ServiceCheck[],
  checkedAt: string,
): HealthStatus {
  return {
    status: aggregateHealthState(checks),
    checkedAt,
    checks: [...checks],
  };
}
