import { type HealthStatus, parseHealthStatus } from "@blueprint/domain";

export interface HealthApiClient {
  fetchHealth(): Promise<HealthStatus>;
}

export function createHttpHealthApiClient(baseUrl = ""): HealthApiClient {
  return {
    async fetchHealth(): Promise<HealthStatus> {
      const response = await fetch(`${baseUrl}/api/health`);
      const contentType = response.headers.get("content-type") ?? "";
      if (response.ok) {
        return parseHealthStatus(await response.json());
      }
      if (response.status === 503 && contentType.includes("application/json")) {
        return parseHealthStatus(await response.json());
      }
      throw new Error(`Health request failed with status ${response.status}`);
    },
  };
}
