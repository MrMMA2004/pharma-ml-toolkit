import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dockStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * r767 (the ظظظ.txt freeze lane) — the dock progress cap, pinned at
 * the component level.
 *
 * The dock job emits one ``job.progress`` envelope PER FINISHED
 * LIGAND (docking.py's own progress callback), and the DockingPage
 * render reads only the tail (the count line + the last payload) —
 * the exact r762 GenerativePage/DL-Monitor class the r762 round
 * capped on the sibling pages but missed here: the uncapped append
 * was O(run) growth with an O(n) spread-copy per envelope plus a
 * full 6,000-line page re-render, starving clicks on long dock runs
 * (the owner's "after several computations it stops responding").
 * The r767 fix caps the array to the last 200 envelopes: 220
 * envelopes must present as 200 seen while the LAST ligand stays
 * live in the count line (the tail, never the head).
 *
 * Services are mocked at the network boundary only; the page, the
 * REAL payload parser, the state machine, and the DOM are the real
 * ones. The WS bus is the captured-listener pattern (the
 * MonitorTelemetryCap suite's own harness).
 */

const dockingMocks = vi.hoisted(() => ({
  engines: vi.fn(),
  dockstringTargets: vi.fn(),
  dock: vi.fn(),
}));
vi.mock("@/services/docking/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/docking/client")>();
  return {
    ...actual,
    dockingApi: {
      ...actual.dockingApi,
      engines: dockingMocks.engines,
      dockstringTargets: dockingMocks.dockstringTargets,
      dock: dockingMocks.dock,
    },
  };
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: () => ({
    snapshot: null,
    cancel: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("@/services/jobs/client", () => ({
  jobsApi: { status: vi.fn(), cancel: vi.fn(), list: vi.fn(), result: vi.fn() },
}));

// the captured-listener WS bus: the dock telemetry effect registers
// its listener here and the test emits envelopes onto it
const streamState = vi.hoisted(() => ({
  listeners: [] as ((envelope: unknown) => void)[],
}));
vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: (listener: (envelope: unknown) => void) => {
      streamState.listeners.push(listener);
      return () => undefined;
    },
    onStateChange: () => () => undefined,
  }),
}));

vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: { download: vi.fn(), list: vi.fn(async () => []) },
}));

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: () => <div data-testid="plotly-stub" />,
}));

const JOB_ID = "job-dock-cap-1";

beforeEach(() => {
  vi.clearAllMocks();
  streamState.listeners = [];
  dockingMocks.engines.mockResolvedValue({
    engines: [],
    platform: "test",
    dockstring: { n_targets: 0, objectives: [] },
  });
  dockingMocks.dockstringTargets.mockResolvedValue({
    total: 0,
    targets: [],
  });
  dockingMocks.dock.mockResolvedValue({
    mode: "job",
    job: {
      job_id: JOB_ID,
      operation: "dock",
      workspace: "docking",
      state: "RUNNING",
      created_at: "2026-12-26T00:00:00Z",
      started_at: "2026-12-26T00:00:01Z",
      completed_at: null,
      progress: 0.05,
      stage: "docking",
      configuration: {},
      cancellation: "none",
      error: null,
    },
  });
});

describe("the dock lane's r767 progress cap", () => {
  it("caps the progress envelopes at the last 200 — 220 job.progress envelopes present as 200 with the last ligand live", async () => {
    // open the lanes exactly the way a user does: the ligand list
    // (stage 1), the receptor paste (stage 3), the dock submit
    // (stage 6)
    await renderAtStage("Select Ligands");
    await userEvent.type(
      screen.getByLabelText("the ligand SMILES list"),
      "CCO",
    );
    await gotoStage("Prepare Receptor");
    await userEvent.type(
      screen.getByLabelText("the pasted receptor text"),
      "ATOM      1  CA  ALA A   1      1.000  2.000  3.000",
    );
    await gotoStage("Run Docking");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Dock ligands" }));

    // the dock submitted in job mode — the telemetry subscription
    // arms on the job id
    await waitFor(() => {
      expect(dockingMocks.dock).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(streamState.listeners.length).toBeGreaterThan(0);
    });

    // 220 real job.progress envelopes arrive over the bus — 20 past
    // the 200-envelope window the count line reads
    await act(async () => {
      for (let i = 1; i <= 220; i += 1) {
        for (const listener of [...streamState.listeners]) {
          listener({
            job_id: JOB_ID,
            event_type: "job.progress",
            payload: { progress: 50, stage: `ligand-${i}` },
          });
        }
      }
    });

    // the count line reads the CAPPED window (200, never 220) while
    // the LAST ligand stays live — the head (ligand-1) fell out of
    // the window silently (the generous timeout: 220 sequential
    // setState re-renders of the 6,000-line page are the slow part)
    const lines = await screen.findAllByText(
      /job\.progress envelopes/,
      {},
      { timeout: 10000 },
    );
    const texts = lines.map((el) => (el.textContent ?? "").replace(/\s+/g, " ").trim());
    // the r450 shell renders one lane at a time, but the page keeps the
    // count line mounted wherever the job card rides — the CAPPED
    // reading must appear on every instance
    expect(texts).toContain("200 job.progress envelopes · last: 50% · ligand-220");
  });
});
