import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const resourcesMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/system/client", () => ({
  systemApi: { resources: () => resourcesMock() },
}));

type Listener = (envelope: Record<string, unknown>) => void;
const listeners = new Set<Listener>();
vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: (cb: Listener) => {
      listeners.add(cb);
      return () => undefined;
    },
    onStateChange: () => () => undefined,
  }),
}));

import { ResourceMonitorHost } from "@/components/system/ResourceMonitor";
import { JobCompletionToasts } from "@/components/settings/JobCompletionToasts";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 6 — the App-shell chrome) — the shell-level
 * surfaces ride the live locale: the header tagline (the wordmark
 * above it stays the component literal — the twin pins that rule),
 * the job-completion toast lane (the machine job id flows through
 * the positional template, the kind label resolves the dictionary),
 * and the floating resource monitor's own chrome (the accessibility
 * names, the section titles, the health tooltip pair, the fetching
 * line, the telemetry row/meter labels — every VALUE stays machine).
 */

function psutilSnapshot() {
  return {
    source: "psutil",
    backend: { name: "pharmaml", version: "1.2.296" },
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
      disk: { path: "/app", total: 50_000_000_000, used: 28_000_000_000, free: 22_000_000_000 },
      notes: [],
    },
    process: { pid: 4242, cpu_percent: 2.5, memory_rss_bytes: 180_000_000, num_threads: 9 },
    jobs: {
      active: 3,
      by_state: {
        QUEUED: 1,
        RUNNING: 2,
        CANCELLATION_REQUESTED: 0,
        CANCELLED: 0,
        COMPLETED: 0,
        FAILED: 0,
      },
    },
    gpu: { available: false, note: "GPU monitoring is deliberately absent" },
  };
}

function envelope(event_type: string, event_id: string, job_id: string) {
  return {
    event_id,
    sequence: 1,
    job_id,
    event_type,
    timestamp: "2026-12-12T12:00:00Z",
    payload: {},
  };
}

describe("the App-shell chrome under the live locale (phase 6 flight 6)", () => {
  beforeEach(() => {
    listeners.clear();
    resourcesMock.mockReset();
    vi.useFakeTimers();
    window.localStorage.clear();
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
    getSettingsStore().reset();
    window.localStorage.clear();
    getSettingsStore().update({ resourceMonitor: { visible: true, updateIntervalMs: 1000 } });
  });

  it("renders the monitor chrome from the dictionary: the accessibility names + section titles + row labels", async () => {
    resourcesMock.mockResolvedValue(psutilSnapshot());
    render(<ResourceMonitorHost />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByRole("complementary", { name: en.resourceMonitor.panelAria })).toBeInTheDocument();
    // expand the detail (the panel opens collapsed at the compact
    // summary — the section titles + rows render expanded only)
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: en.resourceMonitor.toggleAria }));
    });
    // the two section titles render (visible + aria)
    expect(screen.getByText(en.resourceMonitor.systemSection)).toBeInTheDocument();
    // the row/meter labels render the English dictionary values
    expect(screen.getByText(en.resourceMonitor.rows.cpuCores)).toBeInTheDocument();
    expect(screen.getByText(en.resourceMonitor.rows.backend)).toBeInTheDocument();
    expect(screen.getByText(en.resourceMonitor.rows.jobsActive)).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the monitor chrome follows, the machine values stay machine", async () => {
    resourcesMock.mockResolvedValue(psutilSnapshot());
    render(<ResourceMonitorHost />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByRole("complementary", { name: en.resourceMonitor.panelAria })).toBeInTheDocument();
    // the runtime switch through the real settings store
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    expect(screen.getByRole("complementary", { name: fa.resourceMonitor.panelAria })).toBeInTheDocument();
    // expand the detail under the Persian locale (the collapsed panel
    // shows the compact summary only)
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: fa.resourceMonitor.toggleAria }));
    });
    expect(screen.getByText(fa.resourceMonitor.systemSection)).toBeInTheDocument();
    expect(screen.getByText(fa.resourceMonitor.rows.backend)).toBeInTheDocument();
    // the canonical machine acronyms stay Latin inside the Persian prose
    expect(fa.resourceMonitor.rows.cpuCores).toContain("CPU");
    expect(fa.resourceMonitor.rows.pid).toBe("PID");
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("toasts the terminal job events through the live locale's template", async () => {
    render(<JobCompletionToasts />);
    const cb = [...listeners][0]!;
    await act(async () => {
      cb(envelope("job.completed", "e1", "job-a") as never);
    });
    expect(screen.getByText("Job job-a completed")).toBeInTheDocument();
    // the runtime switch: the next toast renders the Persian template
    // with the machine job id through the positional placeholder
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    await act(async () => {
      cb(envelope("job.failed", "e2", "job-b") as never);
    });
    expect(screen.getByText("کار job-b ناموفق بود")).toBeInTheDocument();
    // the already-shown toast re-renders live into the new locale —
    // the machine job id survives inside the Persian template
    expect(screen.getByText("کار job-a کامل شد")).toBeInTheDocument();
  });
});

describe("the appShell dictionaries (the data guards)", () => {
  it("keeps the English literals byte-identical to the pre-flight component chrome", () => {
    expect(en.appShell.tagline).toBe("Offline computational pharmacy workbench");
    expect(en.appShell.jobToast).toBe("Job {0} {1}");
    expect(en.appShell.jobCompleted).toBe("completed");
    expect(en.appShell.jobFailed).toBe("failed");
    expect(en.appShell.jobCancelled).toBe("cancelled");
    expect(en.resourceMonitor.panelAria).toBe("Performance monitoring");
    expect(en.resourceMonitor.moveAria).toBe("Move panel (drag or arrow keys)");
    expect(en.resourceMonitor.closeAria).toBe("Close performance monitoring");
    expect(en.resourceMonitor.fetching).toBe("fetching the first snapshot…");
    expect(en.resourceMonitor.systemSection).toBe("System — host");
    expect(en.resourceMonitor.applicationSection).toBe("Application — backend process");
    expect(en.resourceMonitor.rows.cpuCores).toBe("CPU cores");
    expect(en.resourceMonitor.rows.loadAverage).toBe("Load average (1/5/15)");
    expect(en.resourceMonitor.rows.memoryRss).toBe("Memory (RSS)");
    expect(en.resourceMonitor.rows.jobsActive).toBe("Jobs (active)");
    expect(en.resourceMonitor.rows.gpuTemp).toBe("GPU temp");
  });

  it("carries the identical key inventory in both locales with real Persian", () => {
    expect(Object.keys(fa.appShell).sort()).toEqual(Object.keys(en.appShell).sort());
    expect(Object.keys(fa.resourceMonitor).sort()).toEqual(Object.keys(en.resourceMonitor).sort());
    expect(Object.keys(fa.resourceMonitor.rows).sort()).toEqual(
      Object.keys(en.resourceMonitor.rows).sort(),
    );
    for (const [key, line] of Object.entries(fa.resourceMonitor.rows)) {
      // PID is the machine-acronym exception: canonical Latin, never
      // transliterated (the mixed-script rule)
      if (key === "pid") {
        expect(line).toBe("PID");
        continue;
      }
      expect(line).toMatch(/[\u0600-\u06FF]/);
    }
    expect(fa.appShell.tagline).toMatch(/[\u0600-\u06FF]/);
    expect(fa.appShell.jobToast).toContain("{0}");
    expect(fa.appShell.jobToast).toContain("{1}");
    // the template placeholders survive the translation (the machine
    // job id and the kind label flow through positionally)
    expect(fa.appShell.jobToast).toBe("کار {0} {1}");
  });
});
