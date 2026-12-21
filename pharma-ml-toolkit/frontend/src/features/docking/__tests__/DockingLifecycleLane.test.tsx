import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dockStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";


/**
 * R434 (part26 Phase 2 / R11) — the DockingPage lifecycle-guard
 * migration, as a component-level user flow over the real page mount:
 *
 *   the occupation   — once the job-mode dock submits and the tracked
 *                      job reads RUNNING, the button is disabled with
 *                      the running label (no duplicate active
 *                      submission);
 *   the release      — when the authoritative REST read proves the
 *                      job COMPLETED, the button RE-ENABLES for a
 *                      valid new run (the old dockJobId !== null gate
 *                      never released — one job left the lane locked
 *                      forever; runActive releases on terminal).
 *
 * services mocked at the network boundary only; the page, the guard
 * hook, the tracker and the DOM are real.
 */

const dockingMocks = vi.hoisted(() => ({
  engines: vi.fn(),
  dockstringTargets: vi.fn(),
  dock: vi.fn(),
}));

const jobsMocks = vi.hoisted(() => ({
  status: vi.fn(),
  cancel: vi.fn(),
  list: vi.fn(),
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

vi.mock("@/services/jobs/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/jobs/client")>();
  return {
    ...actual,
    jobsApi: {
      ...actual.jobsApi,
      status: jobsMocks.status,
      cancel: jobsMocks.cancel,
      list: jobsMocks.list,
    },
  };
});

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: () => <div data-testid="plotly-stub" />,
}));

vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: { download: vi.fn(), list: vi.fn(async () => []) },
}));

const JOB_ID = "job-dock-lifecycle-1";

function jobView(state: string) {
  return {
    job_id: JOB_ID,
    operation: "dock",
    workspace: "docking",
    state,
    created_at: "2026-12-06T12:00:00Z",
    started_at: "2026-12-06T12:00:01Z",
    completed_at: state === "COMPLETED" ? "2026-12-06T12:00:10Z" : null,
    progress: state === "COMPLETED" ? 1 : 0.1,
    stage: state === "COMPLETED" ? "done" : "docking",
    configuration: {},
    cancellation: "none",
    error: null,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  dockingMocks.engines.mockResolvedValue({
    engines: [],
    platform: "test",
    dockstring: { n_targets: 0, objectives: [] },
  });
  dockingMocks.dockstringTargets.mockResolvedValue({
    total: 0,
    targets: [],
  });
  // the authoritative REST read: RUNNING until the test flips it
  jobsMocks.status.mockResolvedValue(jobView("RUNNING"));
  jobsMocks.list.mockResolvedValue({ jobs: [] });
});

describe("the dock lane's lifecycle guard (R434 part26 R11)", () => {
  it("occupies the lane while RUNNING and re-enables on COMPLETED", async () => {
    dockingMocks.dock.mockResolvedValue({
      mode: "job",
      job: jobView("RUNNING"),
    });

    const user = userEvent.setup();
    // the r450 multi-stage carry walk: the ligand list (stage 1), the
    // receptor paste lane (stage 3), and the dock submit (stage 6) are
    // separate shell stages now — the test walks the rail exactly the
    // way a user does, the page-level state carrying between stages
    await renderAtStage("Select Ligands");

    // fill the form: one ligand SMILES + a receptor block
    await user.type(
      screen.getByLabelText("the ligand SMILES list"),
      "CCO",
    );
    await gotoStage("Prepare Receptor");
    await user.type(
      screen.getByLabelText("the pasted receptor text"),
      "ATOM      1  CA  ALA A   1      1.000  2.000  3.000",
    );
    await gotoStage("Run Docking");

    const submit = screen.getByRole("button", { name: "Dock ligands" });
    expect(submit).toBeEnabled();
    await user.click(submit);

    // the job submitted; the tracked job reads RUNNING — the lane is
    // occupied (no duplicate active submission)
    await waitFor(
      () => {
        expect(
          screen.getByRole("button", { name: /running…|submitting…/i }),
        ).toBeDisabled();
      },
      { timeout: 5000 },
    );
    expect(dockingMocks.dock).toHaveBeenCalledTimes(1);

    // the authoritative read flips to COMPLETED — the button
    // re-enables for a valid new run (the old gate never released)
    jobsMocks.status.mockResolvedValue(jobView("COMPLETED"));
    await waitFor(
      () => {
        expect(
          screen.getByRole("button", { name: "Dock ligands" }),
        ).toBeEnabled();
      },
      { timeout: 8000 },
    );
  });
});
