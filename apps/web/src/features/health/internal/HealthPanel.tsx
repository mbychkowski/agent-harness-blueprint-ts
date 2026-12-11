import { useEffect, useState } from "react";

import type { HealthStatus } from "@blueprint/domain";

import type { HealthApiClient } from "../../../api/client.ts";
import { StatusBadge } from "./StatusBadge.tsx";

interface HealthPanelProps {
  readonly client: HealthApiClient;
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export function HealthPanelView({ client }: HealthPanelProps) {
  const [report, setReport] = useState<HealthStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    client
      .fetchHealth({ signal: controller.signal })
      .then((nextReport) => {
        if (!controller.signal.aborted) {
          setReport(nextReport);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted && !isAbortError(err)) {
          setError(
            err instanceof Error && err.message.trim().length > 0
              ? err.message
              : "Failed to load health status",
          );
        }
      });

    return () => {
      controller.abort();
    };
  }, [client]);

  if (error) {
    return (
      <section aria-label="Service Health">
        <h2>Service Health</h2>
        <p role="alert">{error}</p>
      </section>
    );
  }

  if (!report) {
    return (
      <section aria-label="Service Health" aria-busy="true">
        <h2>Service Health</h2>
        <p>Checking service health...</p>
      </section>
    );
  }

  return (
    <section aria-label="Service Health">
      <h2>Service Health</h2>
      <p>
        Status: <StatusBadge state={report.status} />
      </p>
      <p>Checked at: {report.checkedAt}</p>
      <ul>
        {report.checks.map((check) => (
          <li key={check.name}>
            <strong>{check.name}</strong>: <StatusBadge state={check.state} />
            {check.detail ? ` (${check.detail})` : ""}
          </li>
        ))}
      </ul>
    </section>
  );
}
