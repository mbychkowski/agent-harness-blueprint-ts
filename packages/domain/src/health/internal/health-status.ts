import * as z from "zod/mini";

import { HEALTH_STATES } from "../contract.ts";

const HealthStateSchema = z.enum(HEALTH_STATES);
const CheckedAtSchema = z.iso.datetime();

const ServiceCheckSchema = z.readonly(
  z.object({
    name: z.string().check(z.minLength(1)),
    state: HealthStateSchema,
    detail: z.exactOptional(z.string()),
  }),
);

const HealthStatusSchema = z.readonly(
  z.object({
    status: HealthStateSchema,
    checkedAt: CheckedAtSchema,
    checks: z.readonly(z.array(ServiceCheckSchema)),
  }),
);

type HealthState = z.infer<typeof HealthStateSchema>;
type ServiceCheck = z.infer<typeof ServiceCheckSchema>;
type HealthStatus = z.infer<typeof HealthStatusSchema>;

export function parseHealthPayload(input: unknown): HealthStatus {
  const result = HealthStatusSchema.safeParse(input);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `${i.path.join(".") || "payload"}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid HealthStatus payload: ${issues}`);
  }
  return result.data;
}

function aggregateHealthState(checks: readonly ServiceCheck[]): HealthState {
  if (checks.some((check) => check.state === "down")) {
    return "down";
  }
  if (checks.some((check) => check.state === "degraded")) {
    return "degraded";
  }
  return "ok";
}

export function buildHealthReport(
  checks: readonly ServiceCheck[],
  checkedAt: string,
): HealthStatus {
  const checkedAtResult = CheckedAtSchema.safeParse(checkedAt);
  if (!checkedAtResult.success) {
    throw new Error(`Invalid HealthStatus checkedAt timestamp: ${checkedAt}`);
  }

  return {
    status: aggregateHealthState(checks),
    checkedAt: checkedAtResult.data,
    checks: [...checks],
  };
}
