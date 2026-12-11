import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { HealthApiClient } from "../../api/client.ts";
import { HealthPanel } from "./index.ts";

afterEach(() => {
  cleanup();
});

describe("HealthPanel (public feature seam)", () => {
  it("renders aggregated status and checks from a fake HealthApiClient", async () => {
    const fakeClient: HealthApiClient = {
      fetchHealth: async () => ({
        status: "degraded",
        checkedAt: "2026-12-09T12:00:00.000Z",
        checks: [
          { name: "api", state: "ok", detail: "ready" },
          { name: "cache", state: "degraded", detail: "warming" },
        ],
      }),
    };

    render(<HealthPanel client={fakeClient} />);

    expect(await screen.findByText(/2026-12-09T12:00:00\.000Z/)).toBeVisible();
    expect(screen.getByText("api")).toBeVisible();
    expect(screen.getByText("cache")).toBeVisible();
    expect(screen.getAllByText("Degraded").length).toBeGreaterThanOrEqual(1);
  });

  it("renders an alert when the health client rejects", async () => {
    const failingClient: HealthApiClient = {
      fetchHealth: async () => {
        throw new Error("API unavailable");
      },
    };

    render(<HealthPanel client={failingClient} />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "API unavailable",
    );
  });

  it("aborts the in-flight request signal on unmount", () => {
    let capturedSignal: AbortSignal | undefined;
    const pendingClient: HealthApiClient = {
      fetchHealth: (options) => {
        capturedSignal = options?.signal;
        return new Promise(() => {
          // intentionally unresolved until unmount
        });
      },
    };

    const { unmount } = render(<HealthPanel client={pendingClient} />);
    expect(capturedSignal).toBeDefined();
    expect(capturedSignal?.aborted).toBe(false);

    unmount();
    expect(capturedSignal?.aborted).toBe(true);
  });
});
