import {
  HEALTH_ENDPOINT,
  HEALTH_HTTP_STATUS,
  type HealthStatus,
  parseHealthStatus,
} from "@blueprint/domain";

interface HealthRequestOptions {
  readonly signal?: AbortSignal;
}

export interface HealthApiClient {
  fetchHealth(options?: HealthRequestOptions): Promise<HealthStatus>;
}

export function createHttpHealthApiClient(
  baseUrl = "",
  fetchImpl: typeof fetch = globalThis.fetch,
): HealthApiClient {
  return {
    async fetchHealth(options?: HealthRequestOptions): Promise<HealthStatus> {
      const init: RequestInit | undefined = options?.signal
        ? { signal: options.signal }
        : undefined;
      const response = await fetchImpl(`${baseUrl}${HEALTH_ENDPOINT}`, init);
      const contentType = response.headers.get("content-type") ?? "";
      const isJson = contentType.includes("application/json");

      if (response.ok) {
        if (!isJson) {
          throw new Error(
            `Health request returned non-JSON response (${response.status})`,
          );
        }
        return parseHealthStatus(await response.json());
      }
      if (response.status === HEALTH_HTTP_STATUS.down && isJson) {
        return parseHealthStatus(await response.json());
      }
      throw new Error(`Health request failed with status ${response.status}`);
    },
  };
}
