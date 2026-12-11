export const HEALTH_ENDPOINT = "/api/health" as const;

export const HEALTH_STATES = ["ok", "degraded", "down"] as const;

export type HealthState = (typeof HEALTH_STATES)[number];

export const HEALTH_HTTP_STATUS = {
  ok: 200,
  degraded: 200,
  down: 503,
} as const satisfies Record<HealthState, number>;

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

export interface HealthDomainContract {
  parseHealthStatus(input: unknown): HealthStatus;
  aggregateHealthReport(
    checks: readonly ServiceCheck[],
    checkedAt: string,
  ): HealthStatus;
}
