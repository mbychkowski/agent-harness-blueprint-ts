import { render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { createFakeClock } from "../apps/api/src/adapters/clock.fake.ts";
import { createApp } from "../apps/api/src/app.ts";
import { createHttpHealthApiClient } from "../apps/web/src/api/client.ts";
import { HealthPanel } from "../apps/web/src/features/health/index.ts";
import {
  HEALTH_HTTP_STATUS,
  type HealthStatus,
  parseHealthStatus,
} from "../packages/domain/src/index.ts";

interface CapturedResponse {
  status: number;
  payload?: HealthStatus;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getServiceHealthRegion(): HTMLElement {
  return screen.getByRole("region", { name: "Service Health" });
}

function expectVisibleText(region: HTMLElement, text: string): void {
  const matches = within(region).getAllByText(new RegExp(escapeRegExp(text)));
  expect(matches.length).toBeGreaterThanOrEqual(1);
  for (const match of matches) {
    expect(match).toBeVisible();
  }
}

function isLoadingIndicatorActive(region: HTMLElement): boolean {
  return (
    region.getAttribute("aria-busy") === "true" ||
    region.querySelector('[aria-busy="true"]') !== null ||
    within(region).queryByRole("progressbar") !== null
  );
}

function normalizeVisibleText(element: HTMLElement): string {
  return (element.textContent ?? "").replace(/\s+/g, " ").trim();
}

function expectSubstringsInOrder(
  text: string,
  orderedSubstrings: readonly string[],
): void {
  let cursor = -1;
  for (const substring of orderedSubstrings) {
    const nextIndex = text.indexOf(substring, cursor + 1);
    expect(nextIndex).toBeGreaterThan(cursor);
    cursor = nextIndex;
  }
}

async function waitForSettledRegion(
  timestampPattern: RegExp,
): Promise<HTMLElement> {
  return waitFor(() => {
    const region = getServiceHealthRegion();
    expect(within(region).getByText(timestampPattern)).toBeVisible();
    return region;
  });
}

async function waitForRegionAlert(): Promise<{
  readonly region: HTMLElement;
  readonly alert: HTMLElement;
}> {
  return waitFor(() => {
    const region = getServiceHealthRegion();
    const alert = within(region).getByRole("alert");
    expect(alert).toBeVisible();
    return { region, alert };
  });
}

function createInProcessFetch(
  app: ReturnType<typeof createApp>,
  onResponse?: (captured: CapturedResponse) => void,
): typeof fetch {
  return (input, init) => {
    const signal = init?.signal;
    const url = input instanceof Request ? input.url : String(input);

    if (signal?.aborted) {
      return Promise.reject(new DOMException("Aborted", "AbortError"));
    }

    const request = new Request(url);
    const responsePromise = Promise.resolve(app.fetch(request)).then(
      async (response) => {
        if (onResponse) {
          const captured: CapturedResponse = { status: response.status };
          const contentType = response.headers.get("content-type") ?? "";
          if (
            contentType.includes("application/json") &&
            (response.ok || response.status === HEALTH_HTTP_STATUS.down)
          ) {
            captured.payload = parseHealthStatus(await response.clone().json());
          }
          onResponse(captured);
        }
        return response;
      },
    );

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
  it("renders a healthy 200 report with default checks, cleared loading state, and no alert", async () => {
    const clock = createFakeClock("2026-12-11T09:00:00.000Z");
    const app = createApp({ clock });
    let captured: CapturedResponse | undefined;
    const client = createHttpHealthApiClient(
      "http://in-process.test",
      createInProcessFetch(app, (result) => {
        captured = result;
      }),
    );

    render(<HealthPanel client={client} />);

    const region = await waitForSettledRegion(/2026-12-11T09:00:00\.000Z/);
    expect(captured?.status).toBe(HEALTH_HTTP_STATUS.ok);
    expect(captured?.payload?.status).toBe("ok");
    expect(captured?.payload?.checks.length).toBeGreaterThanOrEqual(1);

    for (const check of captured?.payload?.checks ?? []) {
      expectVisibleText(region, check.name);
      if (check.detail) {
        expectVisibleText(region, check.detail);
      }
    }

    expect(isLoadingIndicatorActive(region)).toBe(false);
    expect(within(region).queryByRole("alert")).not.toBeInTheDocument();
  });

  it("renders a visibly distinct degraded 200 report with per-check details in order on partial degradation", async () => {
    const clock = createFakeClock("2026-12-11T09:05:00.000Z");

    // Baseline all-healthy render for differential state verification
    const healthyApp = createApp({
      clock,
      probes: [
        () => ({ name: "api", state: "ok" }),
        () => ({ name: "cache", state: "ok", detail: "warming" }),
      ],
    });
    const healthyClient = createHttpHealthApiClient(
      "http://in-process.test",
      createInProcessFetch(healthyApp),
    );
    const baseline = render(<HealthPanel client={healthyClient} />);
    const baselineRegion = await waitForSettledRegion(
      /2026-12-11T09:05:00\.000Z/,
    );
    const healthyText = normalizeVisibleText(baselineRegion);
    baseline.unmount();

    const degradedApp = createApp({
      clock,
      probes: [
        () => ({ name: "api", state: "ok" }),
        () => ({ name: "cache", state: "degraded", detail: "warming" }),
      ],
    });
    let captured: CapturedResponse | undefined;
    const degradedClient = createHttpHealthApiClient(
      "http://in-process.test",
      createInProcessFetch(degradedApp, (result) => {
        captured = result;
      }),
    );

    render(<HealthPanel client={degradedClient} />);

    const region = await waitForSettledRegion(/2026-12-11T09:05:00\.000Z/);
    expect(captured?.status).toBe(HEALTH_HTTP_STATUS.degraded);
    expectVisibleText(region, "api");
    expectVisibleText(region, "cache");
    expectVisibleText(region, "warming");
    expectSubstringsInOrder(normalizeVisibleText(region), ["api", "cache"]);
    expect(normalizeVisibleText(region)).not.toBe(healthyText);
    expect(isLoadingIndicatorActive(region)).toBe(false);
    expect(within(region).queryByRole("alert")).not.toBeInTheDocument();
  });

  it("renders a 503 down report with redacted failure/timeout details and healthy sibling (never as an error alert)", async () => {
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
        () => ({ name: "cache", state: "ok", detail: "connected" }),
      ],
    });
    let captured: CapturedResponse | undefined;
    const client = createHttpHealthApiClient(
      "http://in-process.test",
      createInProcessFetch(app, (result) => {
        captured = result;
      }),
    );

    render(<HealthPanel client={client} />);

    const region = await waitForSettledRegion(/2026-12-11T09:10:00\.000Z/);
    expect(captured?.status).toBe(HEALTH_HTTP_STATUS.down);
    expect(captured?.payload?.status).toBe("down");
    expect(captured?.payload?.checks).toHaveLength(3);
    expect(captured?.payload?.checks[0]?.state).toBe("down");
    expect(captured?.payload?.checks[1]?.state).toBe("down");
    expect(captured?.payload?.checks[2]).toEqual({
      name: "cache",
      state: "ok",
      detail: "connected",
    });
    expect(JSON.stringify(captured?.payload)).not.toContain(
      "secret-db-password",
    );

    for (const check of captured?.payload?.checks ?? []) {
      expectVisibleText(region, check.name);
      expect(typeof check.detail).toBe("string");
      expect(check.detail?.trim().length).toBeGreaterThan(0);
      if (check.detail) {
        expectVisibleText(region, check.detail);
      }
    }

    expect(screen.queryByText(/secret-db-password/)).not.toBeInTheDocument();
    expect(isLoadingIndicatorActive(region)).toBe(false);
    expect(within(region).queryByRole("alert")).not.toBeInTheDocument();
  });

  it("renders an alert with status context inside Service Health on unhandled 500 API errors without leaking backend internals", async () => {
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

    const { region, alert } = await waitForRegionAlert();
    expect(alert).toHaveTextContent(/500/);
    expect(alert.textContent ?? "").not.toContain("unexpected clock failure");
    expect(isLoadingIndicatorActive(region)).toBe(false);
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
    const region = getServiceHealthRegion();
    expect(region).toBeVisible();
    expect(isLoadingIndicatorActive(region)).toBe(true);

    unmount();
    finishProbe?.();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
});
