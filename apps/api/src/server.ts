import { serve } from "@hono/node-server";

import { createApp } from "./app.ts";
import { parseApiEnv } from "./env.ts";

const { port } = parseApiEnv(process.env);
const app = createApp();

const server = serve({ fetch: app.fetch, port }, (info) => {
  console.log(`API listening on http://localhost:${info.port}`);
});

function shutdown(signal: NodeJS.Signals): void {
  console.log(`Received ${signal}, shutting down API server...`);
  server.close(() => {
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
