import { useMemo } from "react";

import { createHttpHealthApiClient } from "./api/client.ts";
import { HealthPanel } from "./features/health/index.ts";

export function App() {
  const client = useMemo(() => createHttpHealthApiClient(), []);

  return (
    <main>
      <h1>Agent Harness Blueprint</h1>
      <HealthPanel client={client} />
    </main>
  );
}
