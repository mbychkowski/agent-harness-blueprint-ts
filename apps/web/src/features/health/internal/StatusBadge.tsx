import type { HealthState } from "@blueprint/domain";

const LABELS: Record<HealthState, string> = {
  ok: "Healthy",
  degraded: "Degraded",
  down: "Down",
};

export function StatusBadge({ state }: { readonly state: HealthState }) {
  return <span>{LABELS[state]}</span>;
}
