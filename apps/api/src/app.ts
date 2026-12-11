import { Hono } from "hono";

import { HEALTH_ENDPOINT } from "@blueprint/domain";

import { type Clock, systemClock } from "./adapters/clock.ts";
import {
  createHealthModule,
  type HealthProbe,
} from "./modules/health/index.ts";

export function createApp(
  deps: {
    readonly clock?: Clock;
    readonly probes?: readonly HealthProbe[];
    readonly probeTimeoutMs?: number;
  } = {},
): Hono {
  const app = new Hono();

  app.onError((_error, c) => {
    return c.json({ error: "Internal Server Error" }, 500);
  });

  const health = createHealthModule({
    clock: deps.clock ?? systemClock,
    ...(deps.probes ? { probes: deps.probes } : {}),
    ...(deps.probeTimeoutMs !== undefined
      ? { probeTimeoutMs: deps.probeTimeoutMs }
      : {}),
  });

  app.get(HEALTH_ENDPOINT, async (c) => {
    const report = await health.getHealth();
    const statusCode = report.status === "down" ? 503 : 200;
    return c.json(report, statusCode);
  });

  return app;
}
