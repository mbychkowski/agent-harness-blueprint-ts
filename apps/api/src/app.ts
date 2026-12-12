import { Hono } from "hono";

import { HEALTH_ENDPOINT, HEALTH_HTTP_STATUS } from "@blueprint/domain";

import { type Clock, systemClock } from "./adapters/clock.ts";
import {
  createHealthModule,
  DEFAULT_PROBE_TIMEOUT_MS,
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
    probeTimeoutMs: deps.probeTimeoutMs ?? DEFAULT_PROBE_TIMEOUT_MS,
  });

  app.get(HEALTH_ENDPOINT, async (c) => {
    const report = await health.getHealth();
    return c.json(report, HEALTH_HTTP_STATUS[report.status]);
  });

  return app;
}
