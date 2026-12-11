import { serve } from "@hono/node-server";

import { createApp } from "./app.ts";
import { parseApiEnv } from "./env.ts";

const { port } = parseApiEnv(process.env);
const app = createApp();

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`API listening on http://localhost:${info.port}`);
});
