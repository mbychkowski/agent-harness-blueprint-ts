import type { HealthState } from "@blueprint/domain";

export interface StatusBadgeProps {
  readonly state: HealthState;
}

const LABELS: Record<HealthState, string> = {
  ok: "Healthy",
  degraded: "Degraded",
  down: "Down",
};

export function StatusBadge({ state }: StatusBadgeProps) {
  return <span data-health-state={state}>{LABELS[state]}</span>;
}
