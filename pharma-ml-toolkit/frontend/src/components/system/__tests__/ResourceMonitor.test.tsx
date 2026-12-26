/**
 * part16 §8 — the floating Performance Monitoring panel panel's own contract.
 *
 * The interaction vocabulary of the directive, one lane per clause:
 * compact summary + detailed view, collapsible/expandable, movable by
 * dragging (and by keyboard arrows), resizable within the clamped
 * limits, openable/closable through the persisted visible preference,
 * position + preferred size remembered across remounts. The metrics
 * vocabulary: system-level and application-process clearly separated,
 * GPU degrading gracefully to its honest "not available" line, absent
 * stdlib-fallback numbers rendered as the dash — NEVER simulated —
 * and the polling cadence read from the settings store's interval
 * (the §10 preference the settings panel already owns).
 *
 * part25 Phase 11 items 67/68 — the upgrade lanes, added below: the
 * accessible progress meters for the bounded percentages (with the
 * honest no-bar-when-null rule — never a fabricated 0), tabular-nums
 * on every numeric renderer, the "last update HH:MM:SS" line stamped
 * only by successful fetches, and the item-68 preservation clauses —
 * drag move, keyboard move, the clamped resize and the settings-store
 * cadence were already pinned above; the hidden-document pause gets
 * its own lane here.
 */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const resourcesMock = vi.hoisted(() => vi.fn());
const schedulerMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/system/client", () => ({
  systemApi: {
    resources: () => resourcesMock(),
    computeScheduler: () => schedulerMock(),
  },
}));

import { ResourceMonitorHost } from "@/components/system/ResourceMonitor";
import { en } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";
import {
  PANEL_MAX_WIDTH,
  PANEL_MIN_WIDTH,
  PANEL_STORAGE_KEY,
} from "@/services/system/panelState";
import type { ResourceSnapshot } from "@/services/system/types";

const DISK = {
  path: "/app/pharma-ml-toolkit",
  total: 50_000_000_000,
  used: 28_000_000_000,
  free: 22_000_000_000,
};

function psutilSnapshot(): ResourceSnapshot {
  return {
    source: "psutil",
    backend: { name: "pharmaml", version: "1.2.240" },
    system: {
      cpu_count: 8,
      cpu_percent: 23.5,
      loadavg: [1.1, 0.8, 0.6],
      memory: {
        total: 16_000_000_000,
        available: 6_200_000_000,
        used: 9_800_000_000,
        percent: 61.2,
      },
      swap: {
        total: 4_000_000_000,
        used: 500_000_000,
        free: 3_500_000_000,
        percent: 12.5,
      },
      disk: DISK,
      cpu_temperature: {
        available: true,
        celsius: 42.5,
        label: "coretemp",
        reason: null,
        provider: "psutil",
        sensor_label: "coretemp Package id 0",
        error_code: null,
        last_updated: 1_797_633_976.0,
        stale: false,
      },
      notes: [],
    },
    process: {
      pid: 12345,
      cpu_percent: 4.2,
      memory_rss_bytes: 250_000_000,
      num_threads: 18,
    },
    jobs: {
      active: 2,
      by_state: {
        QUEUED: 1,
        RUNNING: 1,
        CANCELLATION_REQUESTED: 0,
        CANCELLED: 0,
        COMPLETED: 0,
        FAILED: 0,
      },
    },
    gpu: { available: false, note: "GPU monitoring is deliberately absent" },
  };
}

function fallbackSnapshot(): ResourceSnapshot {
  return {
    source: "stdlib-fallback",
    backend: { name: "pharmaml", version: "1.2.240" },
    system: {
      cpu_count: 8,
      cpu_percent: null,
      loadavg: [0.9, 0.7, 0.5],
      cpu_temperature: null,
      memory: null,
      swap: null,
      disk: DISK,
      notes: [
        "memory, swap and cpu_percent are absent without psutil — nulled, never fabricated",
      ],
    },
    process: {
      pid: 12345,
      cpu_percent: null,
      memory_rss_bytes: 260_000_000,
      num_threads: null,
    },
    jobs: {
      active: 0,
      by_state: {
        QUEUED: 0,
        RUNNING: 0,
        CANCELLATION_REQUESTED: 0,
        CANCELLED: 0,
        COMPLETED: 0,
        FAILED: 0,
      },
    },
    gpu: { available: false, note: "GPU monitoring is deliberately absent" },
  };
}

beforeEach(() => {
  window.localStorage.clear();
  getSettingsStore().reset();
  resourcesMock.mockReset().mockResolvedValue(psutilSnapshot());
});

afterEach(() => {
  vi.useRealTimers();
});

async function renderPanel() {
  render(<ResourceMonitorHost />);
  const panel = await screen.findByRole("complementary", {
    name: "Performance monitoring",
  });
  return panel;
}

describe("the floating Performance Monitoring panel (§8)", () => {
  it("renders the real CPU temperature reading in the expanded System section (r656)", async () => {
    const panel = await renderPanel();
    // the temperature row rides the EXPANDED view — toggle it open
    await userEvent.click(screen.getByRole("button", { name: "Toggle detail" }));
    expect(await screen.findByText("CPU temperature")).toBeInTheDocument();
    expect(await screen.findByText("42.5 °C")).toBeInTheDocument();
    // the honest note is absent when the reading is real
    expect(
      screen.queryByText(en.resourceMonitor.rows.cpuTemperatureUnavailableHost),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(
        new RegExp(
          "^" +
            en.resourceMonitor.rows.cpuTemperatureUnavailableHostTemplate.replace(
              "{0}",
              ".*",
            ) +
            "$",
        ),
      ),
    ).not.toBeInTheDocument();
    expect(panel).toBeInTheDocument();
  });

  it("labels a stale last-valid reading and names the sensor family (part29 Phase E)", async () => {
    const base = psutilSnapshot();
    const stale = {
      ...base,
      system: {
        ...base.system,
        cpu_temperature: {
          ...(base.system.cpu_temperature ?? {
            available: true,
            celsius: 42.5,
            label: "coretemp",
            reason: null,
            provider: "psutil",
            sensor_label: null,
            error_code: null,
            last_updated: null,
            stale: false,
          }),
          stale: true,
          sensor_label: "coretemp Package id 0",
          provider: "psutil",
        },
      },
    };
    resourcesMock.mockReturnValue(stale);
    render(<ResourceMonitorHost />);
    await screen.findByText("CPU 23.5%");
    await userEvent.click(screen.getByRole("button", { name: "Toggle detail" }));
    // the value still renders (the LAST real one)…
    expect(await screen.findByText("42.5 °C")).toBeInTheDocument();
    // …the sensor identity line names the family + the provider…
    expect(
      screen.getByText("coretemp Package id 0 · psutil"),
    ).toBeInTheDocument();
    // …and the stale labelling states it honestly (part29 §6: cache the
    // last valid value briefly and LABEL the stale data)
    expect(
      screen.getByText(
        "stale reading — the sensor did not answer the last probe; the value is the last real one",
      ),
    ).toBeInTheDocument();
    // the unavailable note must NOT render alongside the stale value
    expect(
      screen.queryByText(en.resourceMonitor.rows.cpuTemperatureUnavailableHost),
    ).not.toBeInTheDocument();
  });

  it("renders the user's own CPU/memory warning thresholds as labeled markers, off by default (r657)", async () => {
    // default: the thresholds are OFF (null) — no markers, no badges
    await renderPanel();
    await screen.findByText("CPU 23.5%");
    await userEvent.click(screen.getByRole("button", { name: "Toggle detail" }));
    expect(
      screen.queryByTestId("user-threshold-marker"),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("cpu-threshold-note")).not.toBeInTheDocument();

    // the user sets thresholds through the store — the markers render,
    // and the memory value (61.2) above the 50% threshold carries the
    // honest user-set badge; the CPU value (23.5) below its 80% does not
    getSettingsStore().update({
      resourceMonitor: { cpuThresholdPercent: 80, memoryThresholdPercent: 50 },
    });
    await screen.findByText("CPU 23.5%");
    const markers = await screen.findAllByTestId("user-threshold-marker");
    expect(markers).toHaveLength(2);
    const memoryNote = await screen.findByTestId("memory-threshold-note");
    expect(memoryNote.textContent).toContain("above your threshold");
    expect(memoryNote.textContent).toContain("50%");
    expect(screen.queryByTestId("cpu-threshold-note")).not.toBeInTheDocument();
  });

  it("renders the honest unavailable CPU temperature as ONE neutral informational line with the provider's own reason (r656/r762)", async () => {
    const base = psutilSnapshot();
    const unavailable = {
      ...base,
      system: {
        ...base.system,
        cpu_temperature: {
          available: false,
          celsius: null,
          label: null,
          reason: "no CPU sensor exposed by this provider",
          provider: "psutil",
          sensor_label: null,
          error_code: "sensor-table-empty",
          last_updated: null,
          stale: false,
        },
      },
    };
    resourcesMock.mockReturnValue(unavailable);
    render(<ResourceMonitorHost />);
    await screen.findByText("CPU 23.5%");
    // the rows ride the EXPANDED view — toggle it open first
    await userEvent.click(screen.getByRole("button", { name: "Toggle detail" }));
    // the em dash renders for the missing value; the ONE neutral line
    // carries the host statement + the provider + its own reason, with
    // the typed error_code in the diagnostics tail — no number is ever
    // fabricated
    const tempRow = await screen.findByText("CPU temperature");
    expect(tempRow).toBeInTheDocument();
    const line = await screen.findByTestId("cpu-temperature-reason");
    expect(line).toHaveTextContent(
      "CPU temperature not available on this host — psutil: no CPU sensor exposed by this provider (sensor-table-empty)",
    );
    // r762 — the honest-unavailable capability state is NEUTRAL: the
    // muted informational styling, never a destructive/error banner
    // class (a host without the provider API is a capability
    // statement, not a failure)
    expect(line.className).toContain("text-[var(--color-muted-foreground)]");
    expect(line.className).not.toContain("destructive");
    // the typed error_code also rides the title attribute — the
    // hover/AT lane keeps the Support diagnostics available
    expect(line).toHaveAttribute("title", "sensor-table-empty");
    // the separate two-line render (the old unavailable note + the
    // standalone reason line) is gone — one line, one statement
    expect(
      screen.queryByText(
        "CPU temperature not available from this provider — no value is estimated",
      ),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/^no CPU sensor exposed by this provider$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\d+\.\d °C/)).not.toBeInTheDocument();
  });

  it("degrades to the bare host statement when an older backend sends no provider/reason (r762)", async () => {
    // an unavailable block WITHOUT provider/reason/error_code (the
    // tolerant pre-r656 wire): the line states the host fact only —
    // never a dangling "— " separator
    const base = psutilSnapshot();
    const bare = {
      ...base,
      system: {
        ...base.system,
        cpu_temperature: {
          available: false,
          celsius: null,
          label: null,
          reason: null,
          provider: null,
          sensor_label: null,
          error_code: null,
          last_updated: null,
          stale: false,
        },
      },
    };
    resourcesMock.mockReturnValue(bare);
    render(<ResourceMonitorHost />);
    await screen.findByText("CPU 23.5%");
    await userEvent.click(screen.getByRole("button", { name: "Toggle detail" }));
    const line = await screen.findByTestId("cpu-temperature-reason");
    expect(line).toHaveTextContent(
      en.resourceMonitor.rows.cpuTemperatureUnavailableHost,
    );
    expect(line.textContent ?? "").not.toContain("— ");
    expect(line).not.toHaveAttribute("title");
    expect(screen.queryByText(/\d+\.\d °C/)).not.toBeInTheDocument();
  });

  it("mounts visible by default with the compact summary from the first snapshot", async () => {
    const panel = await renderPanel();

    expect(resourcesMock).toHaveBeenCalledTimes(1);
    expect(panel).toBeInTheDocument();
    // the compact summary: CPU, RAM, active jobs, backend version
    expect(screen.getByText("CPU 23.5%")).toBeInTheDocument();
    expect(screen.getByText("RAM 61.2%")).toBeInTheDocument();
    expect(screen.getByText("Jobs 2")).toBeInTheDocument();
    expect(screen.getByText("v1.2.240")).toBeInTheDocument();
    // compact means compact: the detailed sections are absent
    expect(
      screen.queryByRole("region", { name: "System — host" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Application — backend process" }),
    ).not.toBeInTheDocument();
  });

  it("expands into the two clearly separated metric sections", async () => {
    await renderPanel();

    await userEvent.click(screen.getByRole("button", { name: "Toggle detail" }));

    const system = screen.getByRole("region", { name: "System — host" });
    const application = screen.getByRole("region", {
      name: "Application — backend process",
    });
    expect(system).toBeInTheDocument();
    expect(application).toBeInTheDocument();
    // system-level vocabulary
    expect(screen.getByText("CPU cores")).toBeInTheDocument();
    expect(screen.getByText("8")).toBeInTheDocument();
    expect(screen.getByText("1.1 / 0.8 / 0.6")).toBeInTheDocument();
    expect(screen.getByText(/9.1 GB \/ 14.9 GB/)).toBeInTheDocument();
    // application-process vocabulary
    expect(screen.getByText("Memory (RSS)")).toBeInTheDocument();
    expect(screen.getByText("238.4 MB")).toBeInTheDocument();
    expect(screen.getByText("Threads")).toBeInTheDocument();
    expect(screen.getByText("18")).toBeInTheDocument();
    // the jobs-by-state rows ride the application section
    expect(application.textContent).toContain("QUEUED1");
    expect(application.textContent).toContain("RUNNING1");
    // GPU degrades gracefully to the honest line (part23 §1.3: the
    // telemetry-unavailable statement, distinct from compute support)
    expect(
      screen.getByText(
        "GPU — telemetry unavailable (CPU-only operation supported; " +
          "distinct from GPU compute support)",
      ),
    ).toBeInTheDocument();
    // collapse again — the sections fold away
    await userEvent.click(screen.getByRole("button", { name: "Toggle detail" }));
    expect(
      screen.queryByRole("region", { name: "System — host" }),
    ).not.toBeInTheDocument();
  });

  it("renders the honest dash for the stdlib-fallback absent numbers — never zero", async () => {
    resourcesMock.mockResolvedValue(fallbackSnapshot());
    const panel = await renderPanel();

    // CPU percent is absent: the dash, not a fabricated 0.0%
    expect(screen.getByText("CPU —")).toBeInTheDocument();
    expect(screen.getByText("RAM —")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Toggle detail" }));
    expect(panel.textContent).toContain("nulled, never fabricated");
    // the source chip states the degraded origin
    expect(screen.getByText("stdlib-fallback")).toBeInTheDocument();
  });

  it("renders the honest unavailable state when the fetch fails — no fabricated numbers", async () => {
    resourcesMock.mockRejectedValue(
      new Error("the backend endpoint is not configured yet"),
    );
    const panel = await renderPanel();

    expect(
      screen.getByText("Performance snapshot unavailable"),
    ).toBeInTheDocument();
    expect(panel.textContent).toContain("the backend endpoint is not configured yet");
    // nothing simulated: no percentage numbers anywhere
    expect(panel.textContent?.includes("%")).toBe(false);
  });

  it("polls at the settings interval and stops entirely once closed", async () => {
    vi.useFakeTimers();
    render(<ResourceMonitorHost />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByRole("complementary", { name: "Performance monitoring" })).toBeInTheDocument();
    expect(resourcesMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });
    expect(resourcesMock).toHaveBeenCalledTimes(2);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });
    expect(resourcesMock).toHaveBeenCalledTimes(3);

    // the interval preference re-keys the cadence live (§10's setting)
    act(() => {
      getSettingsStore().update({ resourceMonitor: { updateIntervalMs: 500 } });
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    const afterRekey = resourcesMock.mock.calls.length;
    expect(afterRekey).toBeGreaterThanOrEqual(4);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(resourcesMock.mock.calls.length).toBeGreaterThan(afterRekey);

    // closing stops every cadence — no background polling while closed
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    const closedBaseline = resourcesMock.mock.calls.length;
    fireEvent.click(
      screen.getByRole("button", { name: "Close performance monitoring" }),
    );
    expect(
      screen.queryByRole("complementary", { name: "Performance monitoring" }),
    ).not.toBeInTheDocument();
    expect(getSettingsStore().snapshot().resourceMonitor.visible).toBe(false);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(resourcesMock.mock.calls.length).toBe(closedBaseline);
  });

  it("moves by dragging the header strip and remembers the position", async () => {
    const panel = await renderPanel();
    const strip = screen.getByTestId("monitor-drag");

    // the default pocket: x = innerWidth - 320 - 16 (jsdom: 1024 -> 688)
    expect(panel.style.left).toBe("688px");
    expect(panel.style.top).toBe("88px");

    fireEvent.pointerDown(strip, { clientX: 698, clientY: 98 });
    fireEvent.pointerMove(document.documentElement, {
      clientX: 718,
      clientY: 138,
    });
    fireEvent.pointerUp(document.documentElement, {
      clientX: 718,
      clientY: 138,
    });

    // dragged by (+20, +40) and clamped live — the r405 §6.2 width-aware
    // clamp: the panel's right edge (width 64) stays 8 px inside the 768 px
    // jsdom viewport, so x clamps at 768 - 64 - 8 = 696 (was 708 under the
    // old width-blind 60 px grip margin that let the panel hang off-screen
    // at narrow widths — the 390 px sweep catch)
    expect(panel.style.left).toBe("696px");
    expect(panel.style.top).toBe("128px");
    // "remembers its last position" — persisted to the pocket
    const saved = JSON.parse(
      window.localStorage.getItem(PANEL_STORAGE_KEY) ?? "{}",
    );
    expect(saved.x).toBe(696);
    expect(saved.y).toBe(128);
  });

  it("moves by keyboard arrows on the drag strip (the accessible move)", async () => {
    const panel = await renderPanel();
    const strip = screen.getByTestId("monitor-drag");
    strip.focus();

    await userEvent.keyboard("{ArrowLeft}");
    expect(panel.style.left).toBe("678px");
    await userEvent.keyboard("{ArrowDown}");
    expect(panel.style.top).toBe("98px");
    const saved = JSON.parse(
      window.localStorage.getItem(PANEL_STORAGE_KEY) ?? "{}",
    );
    expect(saved.x).toBe(678);
    expect(saved.y).toBe(98);
  });

  it("resizes within the clamped limits and the size survives a remount", async () => {
    const first = render(<ResourceMonitorHost />);
    const panel = await screen.findByRole("complementary", {
      name: "Performance monitoring",
    });
    const handle = screen.getByTestId("monitor-resize");

    fireEvent.pointerDown(handle, { clientX: 1008, clientY: 200 });
    fireEvent.pointerMove(document.documentElement, {
      clientX: 1308,
      clientY: 200,
    });
    fireEvent.pointerUp(document.documentElement, {
      clientX: 1308,
      clientY: 200,
    });

    // +300 wanted over the limit — clamped at the max width
    expect(panel.style.width).toBe(`${PANEL_MAX_WIDTH}px`);
    const saved = JSON.parse(
      window.localStorage.getItem(PANEL_STORAGE_KEY) ?? "{}",
    );
    expect(saved.width).toBe(PANEL_MAX_WIDTH);

    // "remembers its preferred size" across a full remount
    first.unmount();
    render(<ResourceMonitorHost />);
    const remounted = await screen.findByRole("complementary", {
      name: "Performance monitoring",
    });
    expect(remounted.style.width).toBe(`${PANEL_MAX_WIDTH}px`);
  });

  it("keeps the width inside the limits on a keyboard resize", async () => {
    const panel = await renderPanel();
    const handle = screen.getByTestId("monitor-resize");
    handle.focus();

    await userEvent.keyboard("{ArrowRight}");
    // the keyboard lane also honors the clamp (320 default -> 330)
    expect(panel.style.width).toBe("330px");
    for (let i = 0; i < 30; i += 1) {
      await userEvent.keyboard("{ArrowRight}");
    }
    expect(parseInt(panel.style.width, 10)).toBe(PANEL_MAX_WIDTH);
    await userEvent.keyboard("{ArrowLeft}");
    expect(parseInt(panel.style.width, 10)).toBe(PANEL_MAX_WIDTH - 10);
    expect(PANEL_MIN_WIDTH).toBe(280);
    expect(PANEL_MAX_WIDTH).toBe(480);
  });

  it("toggles open/closed through the persisted visible preference", async () => {
    await renderPanel();
    const entry = screen.getByRole("button", { name: "Performance monitoring" });

    expect(entry).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(entry);
    expect(
      screen.queryByRole("complementary", { name: "Performance monitoring" }),
    ).not.toBeInTheDocument();
    expect(entry).toHaveAttribute("aria-expanded", "false");
    expect(getSettingsStore().snapshot().resourceMonitor.visible).toBe(false);

    await userEvent.click(entry);
    await screen.findByRole("complementary", { name: "Performance monitoring" });
    expect(entry).toHaveAttribute("aria-expanded", "true");
  });

  it("closes on Escape while the panel holds focus — but not for a page-wide Escape", async () => {
    await renderPanel();
    const strip = screen.getByTestId("monitor-drag");

    // an Escape aimed elsewhere (the page, a dialog) never sweeps the
    // floating panel away
    await userEvent.keyboard("{Escape}");
    expect(
      screen.getByRole("complementary", { name: "Performance monitoring" }),
    ).toBeInTheDocument();

    // the panel holds focus -> its own Escape closes it
    strip.focus();
    await userEvent.keyboard("{Escape}");
    await waitFor(() =>
      expect(
        screen.queryByRole("complementary", { name: "Performance monitoring" }),
      ).not.toBeInTheDocument(),
    );
    expect(getSettingsStore().snapshot().resourceMonitor.visible).toBe(false);
  });
});

describe("part25 Phase 11 items 67/68 — meters, tabular digits, last update (and the preserved clauses)", () => {
  it("renders accessible progress meters for the five bounded percentages in the expanded view", async () => {
    await renderPanel();
    // wait for the first snapshot to commit before expanding (the
    // panel mounts one beat ahead of its first answer)
    await screen.findByText("CPU 23.5%");
    await userEvent.click(screen.getByRole("button", { name: "Toggle detail" }));

    // role + the stated 0..100 bounds + the rounded integer aria-valuenow
    const cpu = screen.getByRole("progressbar", { name: "CPU utilization" });
    expect(cpu).toHaveAttribute("aria-valuemin", "0");
    expect(cpu).toHaveAttribute("aria-valuemax", "100");
    expect(cpu).toHaveAttribute("aria-valuenow", "24"); // Math.round(23.5)
    expect(screen.getByRole("progressbar", { name: "Memory usage" })).toHaveAttribute("aria-valuenow", "61");
    // Math.round(12.5) rounds half up — pinned so a rounding change shows
    expect(screen.getByRole("progressbar", { name: "Swap usage" })).toHaveAttribute("aria-valuenow", "13");
    expect(screen.getByRole("progressbar", { name: "Disk usage" })).toHaveAttribute("aria-valuenow", "56");
    expect(screen.getByRole("progressbar", { name: "Process CPU" })).toHaveAttribute("aria-valuenow", "4");

    // the fill carries the exact clamped percent: 61.2 straight from the
    // wire, 56.0 derived from 28 GB used of 50 GB total
    const memory = screen.getByRole("progressbar", { name: "Memory usage" });
    const memoryFill = memory.firstElementChild?.firstElementChild as HTMLElement | undefined;
    expect(memoryFill?.style.width).toBe("61.2%");
    const disk = screen.getByRole("progressbar", { name: "Disk usage" });
    const diskFill = disk.firstElementChild?.firstElementChild as HTMLElement | undefined;
    expect(diskFill?.style.width).toBe("56%");

    // the caption rides next to the bar with its unit (11px, tabular)
    expect(memory.querySelector("span")?.textContent).toBe("61.2%");
    expect(disk.querySelector("span")?.textContent).toBe("56.0%");
  });

  it("renders NO bar and NO aria-valuenow for the fallback's absent percentages — never a fabricated 0", async () => {
    resourcesMock.mockResolvedValue(fallbackSnapshot());
    await renderPanel();
    // the fallback snapshot committed once the compact dash shows
    await screen.findByText("CPU —");
    await userEvent.click(screen.getByRole("button", { name: "Toggle detail" }));

    // the four absent lanes lose their progressbar role entirely — no
    // aria-valuenow, no zero-width fill pretending the answer is 0%
    expect(screen.queryByRole("progressbar", { name: "CPU utilization" })).not.toBeInTheDocument();
    expect(screen.queryByRole("progressbar", { name: "Memory usage" })).not.toBeInTheDocument();
    expect(screen.queryByRole("progressbar", { name: "Swap usage" })).not.toBeInTheDocument();
    expect(screen.queryByRole("progressbar", { name: "Process CPU" })).not.toBeInTheDocument();

    // disk is known even under the stdlib fallback — the one honest bar,
    // and no bar anywhere claims 0
    const bars = screen.getAllByRole("progressbar");
    expect(bars).toHaveLength(1);
    expect(bars[0]).toHaveAttribute("aria-label", "Disk usage");
    expect(bars[0]).not.toHaveAttribute("aria-valuenow", "0");
  });

  it("carries tabular-nums on every numeric renderer so digits align", async () => {
    await renderPanel();
    // the compact summary spans (findByText: the first cell doubles as
    // the wait for the snapshot to commit)
    expect(await screen.findByText("CPU 23.5%")).toHaveClass("tabular-nums");
    expect(screen.getByText("RAM 61.2%")).toHaveClass("tabular-nums");
    expect(screen.getByText("Jobs 2")).toHaveClass("tabular-nums");
    expect(screen.getByText("v1.2.240")).toHaveClass("tabular-nums");

    await userEvent.click(screen.getByRole("button", { name: "Toggle detail" }));
    // the Row value spans (the exact values + units stay)
    expect(screen.getByText("238.4 MB")).toHaveClass("tabular-nums");
    expect(screen.getByText("12345")).toHaveClass("tabular-nums");
    // the meter caption span
    const cpu = screen.getByRole("progressbar", { name: "CPU utilization" });
    expect(cpu.querySelector("span")).toHaveClass("tabular-nums");
  });

  it("stamps the last successful fetch as a UTC HH:MM:SS line and refreshes it on every poll", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2025-06-01T10:00:00.000Z"));
    render(<ResourceMonitorHost />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    // the ISO-string slice: locale-independent, deterministic (UTC)
    expect(screen.getByTestId("resmon-last-update").textContent).toBe("last update 10:00:00");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });
    // the second successful poll restamps — the fake clock reads 10:00:02
    expect(screen.getByTestId("resmon-last-update").textContent).toBe("last update 10:00:02");
  });

  it("omits the last-update line until the first successful snapshot arrives", async () => {
    resourcesMock.mockRejectedValue(new Error("endpoint down"));
    await renderPanel();

    await screen.findByText("Performance snapshot unavailable");
    expect(screen.queryByTestId("resmon-last-update")).not.toBeInTheDocument();
  });

  it("keeps the previous stamp when a poll fails — only successful fetches restamp", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2025-06-01T12:00:00.000Z"));
    resourcesMock
      .mockResolvedValueOnce(psutilSnapshot())
      .mockRejectedValueOnce(new Error("transient backend hiccup"));
    render(<ResourceMonitorHost />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByTestId("resmon-last-update").textContent).toBe("last update 12:00:00");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });
    // the failed poll neither blanks the snapshot nor restamps the line
    expect(screen.getByTestId("resmon-last-update").textContent).toBe("last update 12:00:00");
    expect(screen.getByText("CPU 23.5%")).toBeInTheDocument();
  });

  it("keeps the compact summary untouched — meters stay expanded-only, the stamp rides below", async () => {
    await renderPanel();

    // the four compact cells stay exactly as §8 pinned them (findByText
    // doubles as the wait for the snapshot's commit)
    expect(await screen.findByText("CPU 23.5%")).toBeInTheDocument();
    expect(screen.getByText("RAM 61.2%")).toBeInTheDocument();
    expect(screen.getByText("Jobs 2")).toBeInTheDocument();
    expect(screen.getByText("v1.2.240")).toBeInTheDocument();
    // no meter leaks into the compact body
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    // the last-update line closes the compact body too
    expect(screen.getByTestId("resmon-last-update")).toBeInTheDocument();
  });

  it("pauses every fetch while the document is hidden and resumes when it returns (item 68)", async () => {
    vi.useFakeTimers();
    render(<ResourceMonitorHost />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(resourcesMock).toHaveBeenCalledTimes(1);

    const setHidden = (hidden: boolean): void => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        get: () => hidden,
      });
    };
    try {
      // hidden: the loop keeps its cadence but never fetches — nobody
      // is watching, so there is no monitoring overhead
      setHidden(true);
      fireEvent(document, new Event("visibilitychange"));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_000);
      });
      expect(resourcesMock).toHaveBeenCalledTimes(1);

      // visible again: the running loop resumes the fetches
      setHidden(false);
      fireEvent(document, new Event("visibilitychange"));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2_000);
      });
      expect(resourcesMock.mock.calls.length).toBeGreaterThan(1);
    } finally {
      // restore jsdom's own prototype getter for the rest of the file
      delete (document as { hidden?: boolean }).hidden;
    }
  });
});

// ---------------------------------------------------------------------------
// part27 Phase 8 (r604/r605 — the thirty-rounds firing) — the central
// compute lane's budget section in the expanded panel

describe("part27 Phase 8 — the compute-budget section (r604/r605)", () => {
  it("renders the live budgets from the scheduler answer when expanded", async () => {
    resourcesMock.mockResolvedValue(psutilSnapshot());
    schedulerMock.mockResolvedValue({
      enabled: true,
      measuredAt: "2026-12-15T12:00:00+00:00",
      workerBudget: { max: 7, inUse: 3, free: 4 },
      nativeThreadBudget: { max: 8, inUse: 6, free: 2 },
      ramBudget: { budgetBytes: 1_600_000_000, inUseBytes: 600_000_000, freeBytes: 1_000_000_000 },
      liveJobs: ["job-abc", "job-def"],
      admissions: [
        {
          jobId: "job-abc",
          requestedWorkers: 4,
          admittedWorkers: 3,
          nativeThreadsPerWorker: 2,
          totalNativeThreads: 6,
          ramEstimateBytes: 600_000_000,
          advisory:
            "worker budget clamp: requested 4, the remaining global budget admits 3",
          admittedAt: "2026-12-15T11:59:00+00:00",
        },
      ],
    });
    await renderPanel();
    // the section rides the EXPANDED view only — expand it
    await userEvent.click(
      screen.getByRole("button", { name: "Toggle detail" }),
    );
    const section = await screen.findByTestId("compute-budget-section");
    expect(section).toBeInTheDocument();
    expect(
      screen.getByText("Worker budget (in use / max)"),
    ).toBeInTheDocument();
    expect(screen.getByText("3 / 7")).toBeInTheDocument();
    expect(screen.getByText("6 / 8")).toBeInTheDocument();
    expect(screen.getByText("job-abc, job-def")).toBeInTheDocument();
    expect(
      screen.getByText(
        "worker budget clamp: requested 4, the remaining global budget admits 3",
      ),
    ).toBeInTheDocument();
  });

  it("the disabled scheduler renders the honest note, never a fabricated budget", async () => {
    resourcesMock.mockResolvedValue(psutilSnapshot());
    schedulerMock.mockResolvedValue({
      enabled: false,
      measuredAt: "2026-12-15T12:00:00+00:00",
      note: "The central ComputeScheduler is not wired on this backend instance",
    });
    await renderPanel();
    await userEvent.click(
      screen.getByRole("button", { name: "Toggle detail" }),
    );
    const section = await screen.findByTestId("compute-budget-section");
    expect(section).toBeInTheDocument();
    expect(
      screen.getByText(/the central compute lane is not wired/),
    ).toBeInTheDocument();
    expect(screen.queryByText("3 / 7")).toBeNull();
  });

  it("a failed scheduler fetch never fails the resource snapshot (honest degradation)", async () => {
    resourcesMock.mockResolvedValue(psutilSnapshot());
    schedulerMock.mockRejectedValue(new Error("route absent"));
    await renderPanel();
    // the host metrics still render (the panel did not error out)
    expect(await screen.findByText(/v1\.2\.240/)).toBeInTheDocument();
    // and no budget section exists at all
    expect(screen.queryByTestId("compute-budget-section")).toBeNull();
  });
});
