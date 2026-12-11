import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { HealthApiClient } from "../../apps/web/src/api/client.ts";
import { HealthPanel } from "../../apps/web/src/features/health/index.ts";
import type { HealthStatus } from "../../packages/domain/src/index.ts";

describe("HealthPanel web feature contract (public seam)", () => {
  it("renders a Service Health region landmark and loading text while fetching", () => {
    const pendingClient: HealthApiClient = {
      fetchHealth: () =>
        new Promise(() => {
          // intentionally unresolved to observe loading state
        }),
    };

    render(<HealthPanel client={pendingClient} />);

    expect(
      screen.getByRole("region", { name: "Service Health" }),
    ).toBeVisible();
    expect(screen.getByText("Checking service health...")).toBeVisible();
  });

  it("renders Healthy, Degraded, and Down badges with data-health-state, timestamp, and check details", async () => {
    const fakeClient: HealthApiClient = {
      fetchHealth: async () => ({
        status: "down",
        checkedAt: "2026-12-09T12:00:00.000Z",
        checks: [
          { name: "api", state: "ok", detail: "ready" },
          { name: "cache", state: "degraded", detail: "warming" },
          { name: "database", state: "down", detail: "unreachable" },
        ],
      }),
    };

    const { container } = render(<HealthPanel client={fakeClient} />);

    expect(await screen.findByText(/2026-12-09T12:00:00\.000Z/)).toBeVisible();
    expect(screen.getByText("api")).toBeVisible();
    expect(screen.getByText("cache")).toBeVisible();
    expect(screen.getByText("database")).toBeVisible();
    expect(screen.getByText(/ready/)).toBeVisible();
    expect(screen.getByText(/warming/)).toBeVisible();
    expect(screen.getByText(/unreachable/)).toBeVisible();

    const okBadge = container.querySelector('[data-health-state="ok"]');
    const degradedBadge = container.querySelector(
      '[data-health-state="degraded"]',
    );
    const downBadges = container.querySelectorAll('[data-health-state="down"]');

    expect(okBadge).toHaveTextContent("Healthy");
    expect(degradedBadge).toHaveTextContent("Degraded");
    expect(downBadges.length).toBeGreaterThanOrEqual(2);
    for (const badge of downBadges) {
      expect(badge).toHaveTextContent("Down");
    }
  });

  it("renders Error.message in role='alert' and falls back on non-Error rejections", async () => {
    const errorClient: HealthApiClient = {
      fetchHealth: async () => {
        throw new Error("API unavailable");
      },
    };

    const { unmount } = render(<HealthPanel client={errorClient} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "API unavailable",
    );
    unmount();

    const nonErrorClient: HealthApiClient = {
      fetchHealth: async () => {
        throw "plain string failure";
      },
    };

    render(<HealthPanel client={nonErrorClient} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Failed to load health status",
    );
  });

  it("aborts in-flight requests on unmount and ignores AbortError and late settlements silently", async () => {
    let capturedSignal: AbortSignal | undefined;
    let rejectPending: ((reason?: unknown) => void) | undefined;

    const abortingClient: HealthApiClient = {
      fetchHealth: (options) => {
        capturedSignal = options?.signal;
        return new Promise<HealthStatus>((_resolve, reject) => {
          rejectPending = reject;
        });
      },
    };

    const first = render(<HealthPanel client={abortingClient} />);
    expect(capturedSignal).toBeDefined();
    expect(capturedSignal?.aborted).toBe(false);

    first.unmount();
    expect(capturedSignal?.aborted).toBe(true);
    rejectPending?.(new DOMException("Aborted", "AbortError"));
    await new Promise((resolve) => setTimeout(resolve, 0));

    let resolveLate: ((value: HealthStatus) => void) | undefined;
    const lateClient: HealthApiClient = {
      fetchHealth: () =>
        new Promise<HealthStatus>((resolve) => {
          resolveLate = resolve;
        }),
    };

    const second = render(<HealthPanel client={lateClient} />);
    second.unmount();
    resolveLate?.({
      status: "ok",
      checkedAt: "2026-12-09T12:00:00.000Z",
      checks: [{ name: "api", state: "ok" }],
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
});
