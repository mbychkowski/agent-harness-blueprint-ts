import { z } from "zod";

const ApiEnvSchema = z.object({
  PORT: z
    .string()
    .regex(/^\d+$/, "must be an unsigned decimal integer")
    .transform((value) => Number.parseInt(value, 10))
    .pipe(z.number().int().min(1).max(65535))
    .default(3001),
});

export function parseApiEnv(raw: NodeJS.ProcessEnv): {
  readonly port: number;
} {
  const result = ApiEnvSchema.safeParse({ PORT: raw.PORT });
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `${i.path.join(".") || "env"}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid API environment configuration: ${issues}`);
  }
  return { port: result.data.PORT };
}
