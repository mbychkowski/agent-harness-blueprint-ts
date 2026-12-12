import { render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { HealthApiClient } from "../apps/web/src/api/client.ts";
import { HealthPanel } from "../apps/web/src/features/health/index.ts";
import {
  HEALTH_STATES,
  type HealthStatus,
} from "../packages/domain/src/index.ts";

const STACK_FRAME_PATTERN = /\bat\s+\S+\s*\(/;

function getServiceHealthRegion(): HTMLElement {
  return screen.getByRole("region", { name: "Service Health" });
}

function isLoadingIndicatorActive(region: HTMLElement): boolean {
  return (
    region.getAttribute("aria-busy") === "true" ||
    region.querySelector('[aria-busy="true"]') !== null ||
    within(region).queryByRole("progressbar") !== null
  );
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function expectVisibleText(region: HTMLElement, text: string): void {
  const matches = within(region).getAllByText(new RegExp(escapeRegExp(text)));
  expect(matches.length).toBeGreaterThanOrEqual(1);
  for (const match of matches) {
    expect(match).toBeVisible();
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

describe("HealthPanel web feature gate (public seam)", () => {
  it("renders a Service Health region landmark with WAI-ARIA loading state that clears on settle", async () => {
    let resolveHealth: ((status: HealthStatus) => void) | undefined;
    const deferredClient: HealthApiClient = {
      fetchHealth: () =>
        new Promise<HealthStatus>((resolve) => {
          resolveHealth = resolve;
        }),
    };

    render(<HealthPanel client={deferredClient} />);

    const loadingRegion = getServiceHealthRegion();
    expect(loadingRegion).toBeVisible();
    expect(isLoadingIndicatorActive(loadingRegion)).toBe(true);

    resolveHealth?.({
      status: "ok",
      checkedAt: "2026-12-09T12:00:00.000Z",
      checks: [{ name: "api", state: "ok" }],
    });

    const settledRegion = await waitForSettledRegion(
      /2026-12-09T12:00:00\.000Z/,
    );
    expect(settledRegion).toBeVisible();
    expect(isLoadingIndicatorActive(settledRegion)).toBe(false);
  });

  it("renders verbatim timestamp, all check names and optional details in configured order, and no alert on valid down reports", async () => {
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

    render(<HealthPanel client={fakeClient} />);

    const region = await waitForSettledRegion(/2026-12-09T12:00:00\.000Z/);
    expect(isLoadingIndicatorActive(region)).toBe(false);
    expect(within(region).queryByRole("alert")).not.toBeInTheDocument();

    for (const token of [
      "api",
      "ready",
      "cache",
      "warming",
      "database",
      "unreachable",
    ]) {
      expectVisibleText(region, token);
    }

    expectSubstringsInOrder(normalizeVisibleText(region), [
      "api",
      "cache",
      "database",
    ]);
  });

  it("renders distinct visible text indicators for overall status and per-check states across ok, degraded, and down", async () => {
    const checkedAt = "2026-12-09T12:00:00.000Z";

    // Isolate overall status (empty checks list) across all three HealthStates
    const overallTexts: string[] = [];
    for (const status of HEALTH_STATES) {
      const client: HealthApiClient = {
        fetchHealth: async () => ({
          status,
          checkedAt,
          checks: [],
        }),
      };

      const { unmount } = render(<HealthPanel client={client} />);
      const region = await waitForSettledRegion(/2026-12-09T12:00:00\.000Z/);
      expect(isLoadingIndicatorActive(region)).toBe(false);
      expect(within(region).queryByRole("alert")).not.toBeInTheDocument();
      overallTexts.push(normalizeVisibleText(region));
      unmount();
    }
    expect(new Set(overallTexts).size).toBe(HEALTH_STATES.length);

    // Isolate per-check state under a fixed overall "down" status
    const perCheckTexts: string[] = [];
    for (const state of HEALTH_STATES) {
      const client: HealthApiClient = {
        fetchHealth: async () => ({
          status: "down",
          checkedAt,
          checks: [
            { name: "api", state },
            { name: "database", state: "down" },
          ],
        }),
      };

      const { unmount } = render(<HealthPanel client={client} />);
      const region = await waitForSettledRegion(/2026-12-09T12:00:00\.000Z/);
      expect(within(region).queryByRole("alert")).not.toBeInTheDocument();
      perCheckTexts.push(normalizeVisibleText(region));
      unmount();
    }
    expect(new Set(perCheckTexts).size).toBe(HEALTH_STATES.length);
  });

  it("renders Error.message in role='alert' inside Service Health and safe non-empty fallback on non-Error or whitespace-only Error rejections", async () => {
    const errorClient: HealthApiClient = {
      fetchHealth: async () => {
        throw new Error("API unavailable");
      },
    };

    const first = render(<HealthPanel client={errorClient} />);
    const { region: firstRegion, alert: firstAlert } =
      await waitForRegionAlert();
    expect(firstAlert).toHaveTextContent("API unavailable");
    expect(firstAlert.textContent ?? "").not.toMatch(STACK_FRAME_PATTERN);
    expect(isLoadingIndicatorActive(firstRegion)).toBe(false);
    first.unmount();

    const nonErrorStringClient: HealthApiClient = {
      fetchHealth: async () => {
        throw "secret-raw-failure";
      },
    };

    const second = render(<HealthPanel client={nonErrorStringClient} />);
    const { region: secondRegion, alert: secondAlert } =
      await waitForRegionAlert();
    const secondText = (secondAlert.textContent ?? "").trim();
    expect(secondText.length).toBeGreaterThan(0);
    expect(secondText).not.toContain("secret-raw-failure");
    expect(secondText).not.toContain("[object Object]");
    expect(isLoadingIndicatorActive(secondRegion)).toBe(false);
    second.unmount();

    const nonErrorObjectClient: HealthApiClient = {
      fetchHealth: async () => {
        throw { secret: "raw-object-secret" };
      },
    };

    const third = render(<HealthPanel client={nonErrorObjectClient} />);
    const { region: thirdRegion, alert: thirdAlert } =
      await waitForRegionAlert();
    const thirdText = (thirdAlert.textContent ?? "").trim();
    expect(thirdText.length).toBeGreaterThan(0);
    expect(thirdText).not.toContain("raw-object-secret");
    expect(thirdText).not.toContain("[object Object]");
    expect(isLoadingIndicatorActive(thirdRegion)).toBe(false);
    third.unmount();

    const emptyErrorClient: HealthApiClient = {
      fetchHealth: async () => {
        throw new Error("   ");
      },
    };

    const fourth = render(<HealthPanel client={emptyErrorClient} />);
    const { region: fourthRegion, alert: fourthAlert } =
      await waitForRegionAlert();
    expect((fourthAlert.textContent ?? "").trim().length).toBeGreaterThan(0);
    expect(isLoadingIndicatorActive(fourthRegion)).toBe(false);
    fourth.unmount();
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
