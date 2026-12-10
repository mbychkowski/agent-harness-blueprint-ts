import { Hono } from "hono";
import { type Clock, systemClock } from "./adapters/clock.ts";
import {
  createHealthModule,
  type HealthProbe,
} from "./modules/health/index.ts";

export interface AppDependencies {
  readonly clock?: Clock;
  readonly probes?: readonly HealthProbe[];
}

export function createApp(deps: AppDependencies = {}): Hono {
  const app = new Hono();
  const health = createHealthModule({
    clock: deps.clock ?? systemClock,
    ...(deps.probes ? { probes: deps.probes } : {}),
  });

  app.get("/api/health", async (c) => {
    const report = await health.getHealth();
    const statusCode = report.status === "down" ? 503 : 200;
    return c.json(report, statusCode);
  });

  return app;
}
