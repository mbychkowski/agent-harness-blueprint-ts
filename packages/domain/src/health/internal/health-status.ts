import { z } from "zod";

export const HealthStateSchema = z.enum(["ok", "degraded", "down"]);

export const ServiceCheckSchema = z
  .object({
    name: z.string().min(1),
    state: HealthStateSchema,
    detail: z.exactOptional(z.string()),
  })
  .readonly();

export const HealthStatusSchema = z
  .object({
    status: HealthStateSchema,
    checkedAt: z.string().min(1),
    checks: z.array(ServiceCheckSchema).readonly(),
  })
  .readonly();

export type HealthState = z.infer<typeof HealthStateSchema>;
export type ServiceCheck = z.infer<typeof ServiceCheckSchema>;
export type HealthStatus = z.infer<typeof HealthStatusSchema>;
export type HealthReport = HealthStatus;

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
  return {
    status: aggregateHealthState(checks),
    checkedAt,
    checks: [...checks],
  };
}
