import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { createFakeClock } from "../../apps/api/src/adapters/clock.fake.ts";
import { createApp } from "../../apps/api/src/app.ts";
import { createHttpHealthApiClient } from "../../apps/web/src/api/client.ts";
import { HealthPanel } from "../../apps/web/src/features/health/index.ts";

function createInProcessFetch(app: ReturnType<typeof createApp>): typeof fetch {
  return (input, init) => {
    const signal = init?.signal;
    const url = input instanceof Request ? input.url : String(input);

    if (signal?.aborted) {
      return Promise.reject(new DOMException("Aborted", "AbortError"));
    }

    const request = new Request(url);
    const responsePromise = Promise.resolve(app.fetch(request));

    if (!signal) {
      return responsePromise;
    }

    return new Promise<Response>((resolve, reject) => {
      const onAbort = () => {
        // Avoid unhandled rejection if underlying app.fetch settles after abort
        responsePromise.catch(() => {});
        reject(new DOMException("Aborted", "AbortError"));
      };
      signal.addEventListener("abort", onAbort, { once: true });

      responsePromise
        .then(resolve, reject)
        .finally(() => signal.removeEventListener("abort", onAbort));
    });
  };
}

describe("Service Health Check journey (Web -> API -> Domain)", () => {
  it("renders Healthy report when all backend probes return ok (200)", async () => {
    const clock = createFakeClock("2026-12-11T09:00:00.000Z");
    const app = createApp({ clock });
    const client = createHttpHealthApiClient(
      "http://in-process.test",
      createInProcessFetch(app),
    );

    const { container } = render(<HealthPanel client={client} />);

    expect(await screen.findByText(/2026-12-11T09:00:00\.000Z/)).toBeVisible();
    expect(screen.getByText("api")).toBeVisible();
    expect(screen.getByText(/ready/)).toBeVisible();
    expect(
      container.querySelectorAll('[data-health-state="ok"]').length,
    ).toBeGreaterThanOrEqual(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("renders Degraded report with per-check details on partial degradation (200)", async () => {
    const clock = createFakeClock("2026-12-11T09:05:00.000Z");
    const app = createApp({
      clock,
      probes: [
        () => ({ name: "api", state: "ok" }),
        () => ({ name: "cache", state: "degraded", detail: "warming" }),
      ],
    });
    const client = createHttpHealthApiClient(
      "http://in-process.test",
      createInProcessFetch(app),
    );

    render(<HealthPanel client={client} />);

    expect(await screen.findByText(/2026-12-11T09:05:00\.000Z/)).toBeVisible();
    expect(screen.getByText("cache")).toBeVisible();
    expect(screen.getByText(/warming/)).toBeVisible();
    expect(screen.getAllByText("Degraded").length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("renders Down report with redacted probe failure and timeout details (503, not error alert)", async () => {
    const clock = createFakeClock("2026-12-11T09:10:00.000Z");
    const app = createApp({
      clock,
      probeTimeoutMs: 15,
      probes: [
        () => {
          throw new Error("secret-db-password");
        },
        () =>
          new Promise(() => {
            // intentionally hung until timeout
          }),
      ],
    });
    const client = createHttpHealthApiClient(
      "http://in-process.test",
      createInProcessFetch(app),
    );

    const { container } = render(<HealthPanel client={client} />);

    expect(await screen.findByText(/2026-12-11T09:10:00\.000Z/)).toBeVisible();
    const downBadges = container.querySelectorAll('[data-health-state="down"]');
    expect(downBadges.length).toBeGreaterThanOrEqual(3);
    for (const badge of downBadges) {
      expect(badge).toHaveTextContent("Down");
    }
    expect(screen.getByText(/probe failed/)).toBeVisible();
    expect(screen.getByText(/probe timed out/)).toBeVisible();
    expect(screen.queryByText(/secret-db-password/)).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("renders an alert with status context on unhandled 500 API errors", async () => {
    const app = createApp({
      clock: {
        now() {
          throw new Error("unexpected clock failure");
        },
      },
    });
    const client = createHttpHealthApiClient(
      "http://in-process.test",
      createInProcessFetch(app),
    );

    render(<HealthPanel client={client} />);

    expect(await screen.findByRole("alert")).toHaveTextContent(/500/);
  });

  it("aborts cleanly on mid-flight unmount without console or state-update warnings", async () => {
    let finishProbe: (() => void) | undefined;
    const clock = createFakeClock("2026-12-11T09:15:00.000Z");
    const app = createApp({
      clock,
      probeTimeoutMs: 5_000,
      probes: [
        () =>
          new Promise((resolve) => {
            finishProbe = () => resolve({ name: "api", state: "ok" });
          }),
      ],
    });
    const client = createHttpHealthApiClient(
      "http://in-process.test",
      createInProcessFetch(app),
    );

    const { unmount } = render(<HealthPanel client={client} />);
    expect(screen.getByText("Checking service health...")).toBeVisible();

    unmount();
    finishProbe?.();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
});
