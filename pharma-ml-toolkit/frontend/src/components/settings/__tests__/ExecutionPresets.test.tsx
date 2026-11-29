import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * INT-4 (the roadmap's row 22) — the execution-presets picker, wired.
 *
 * The roadmap's acceptance: selecting the LOW preset prefills the ML
 * form's n_jobs through the store — the preset maps onto the EXISTING
 * execution-defaults field (`execution.defaultParallelism`), which is
 * exactly the value the ML form's n_jobs prefill reads.
 *
 * Also pinned: the picker renders the ENGINE's own table (labels +
 * the trades evidence + the live-memory recommendation sentence); the
 * parallelism input itself stays in sync after a preset click.
 */

const presetsMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/system/client", () => ({
  systemApi: { presets: () => presetsMock() },
}));

import { SettingsEntry } from "@/components/settings/SettingsEntry";
import { getSettingsStore } from "@/services/settings/store";

const PRESETS_VIEW = {
  presets: [
    {
      key: "balanced",
      label: "Balanced (default)",
      n_jobs: -1,
      chunk_rows: 50000,
      trades: "Full CPU use and the default streaming chunk size.",
    },
    {
      key: "eco",
      label: "Low-memory (eco)",
      n_jobs: 1,
      chunk_rows: 10000,
      trades:
        "One worker and 10k-row chunks: slower, but a fraction of the peak RAM.",
    },
  ],
  recommendation: {
    preset: "balanced",
    threshold_bytes: 2147483648,
    rule: "eco only when snapshot().memory_bytes is not None and is under the threshold",
  },
  snapshot: {
    cpu_count: 8,
    memory_bytes: 16 * (1 << 30),
    memory_source: "cgroup+meminfo",
  },
  stored_preset: "balanced",
};

beforeEach(() => {
  window.localStorage.clear();
  getSettingsStore().reset();
  window.localStorage.clear();
  presetsMock.mockReset();
  presetsMock.mockResolvedValue(PRESETS_VIEW);
});

describe("the execution-presets picker — the INT-4 acceptance", () => {
  it("selecting the LOW preset prefills the ML form's n_jobs via the store", async () => {
    const user = userEvent.setup();
    render(<SettingsEntry />);
    await user.click(screen.getByRole("button", { name: "Settings" }));

    // the picker is mounted from the engine's own table
    const picker = await screen.findByTestId("execution-presets");
    expect(picker).toHaveTextContent("Balanced (default)");
    expect(picker).toHaveTextContent("Low-memory (eco)");
    // the live-memory recommendation sentence renders with its evidence
    expect(picker).toHaveTextContent(/does not signal low memory/);
    expect(picker).toHaveTextContent(/16\.0 GiB via cgroup\+meminfo/);

    // default parallelism 1 = the eco policy's n_jobs: eco starts checked
    const ecoRadio = screen.getByRole("radio", {
      name: "Low-memory (eco)",
    }) as HTMLInputElement;
    expect(ecoRadio.checked).toBe(true);
    expect(getSettingsStore().snapshot().execution.defaultParallelism).toBe(1);

    // selecting BALANCED maps its own n_jobs (-1) onto the store
    await user.click(screen.getByRole("radio", { name: "Balanced (default)" }));
    expect(
      getSettingsStore().snapshot().execution.defaultParallelism,
    ).toBe(-1);

    // and selecting LOW again maps 1 — the ML form's prefill reads
    // exactly this value
    await user.click(screen.getByRole("radio", { name: "Low-memory (eco)" }));
    expect(
      getSettingsStore().snapshot().execution.defaultParallelism,
    ).toBe(1);
  });

  it("keeps the n_jobs input in sync after a preset click", async () => {
    const user = userEvent.setup();
    render(<SettingsEntry />);
    await user.click(screen.getByRole("button", { name: "Settings" }));
    await screen.findByTestId("execution-presets");

    await user.click(screen.getByRole("radio", { name: "Balanced (default)" }));
    const input = screen.getByLabelText(/Default parallelism \(n_jobs\)/, {
      selector: "input",
    }) as HTMLInputElement;
    expect(input.value).toBe("-1");
  });

  it("renders honestly when the presets lane is unreachable — the n_jobs field stands alone", async () => {
    presetsMock.mockRejectedValue(new Error("network down"));
    const user = userEvent.setup();
    render(<SettingsEntry />);
    await user.click(screen.getByRole("button", { name: "Settings" }));

    expect(
      await screen.findByText(/presets lane is unreachable/),
    ).toBeInTheDocument();
    // the standalone field is still there, still functional
    expect(
      screen.getByLabelText(/Default parallelism \(n_jobs\)/, {
        selector: "input",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("execution-presets")).not.toBeInTheDocument();
  });
});
