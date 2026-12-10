import type { HealthStatus } from "@blueprint/domain";

export interface HealthApiClient {
  fetchHealth(): Promise<HealthStatus>;
}

export function createHttpHealthApiClient(baseUrl = ""): HealthApiClient {
  return {
    async fetchHealth(): Promise<HealthStatus> {
      const response = await fetch(`${baseUrl}/api/health`);
      if (!response.ok) {
        throw new Error(`Health request failed with status ${response.status}`);
      }
      return (await response.json()) as HealthStatus;
    },
  };
}
