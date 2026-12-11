import * as z from "zod/mini";

export const HEALTH_ENDPOINT = "/api/health" as const;

const HealthStateSchema = z.enum(["ok", "degraded", "down"]);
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

export type HealthState = z.infer<typeof HealthStateSchema>;
export type ServiceCheck = z.infer<typeof ServiceCheckSchema>;
export type HealthStatus = z.infer<typeof HealthStatusSchema>;

export function parseHealthStatus(input: unknown): HealthStatus {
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

export function aggregateHealthReport(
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
