import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./dockStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";


/**
 * DOCK-2 (the roadmap's row 20) — the durable, resumable campaign
 * lane as a component-level user flow over the real page mount:
 *
 *   the campaign card   — the Run Docking stage renders the campaign
 *                         card (the id input, the === name ===-marked
 *                         ligand blocks paste lane, the skip-existing
 *                         toggle, the census readout);
 *   the paste pre-flight — a malformed ligand block (a name that is
 *                         not filename-safe) is refused HERE, the
 *                         request never fired (the DL-1 rule);
 *   the run             — the campaignSubmit request carries the
 *                         parsed entries + the same box/spacing the
 *                         dock lane rides through the typed service
 *                         layer;
 *   the resume census   — the relayed result renders the census view
 *                         (N docked, M to go) + the per-ligand rows
 *                         with the skipped rows highlighted (the
 *                         roadmap's own "vitest resume-control test").
 *
 * Services are mocked at the network boundary only; the component,
 * its state machine, the runtime parsers (parseCampaignResultView —
 * the REAL one, spread from the actual module), and the DOM are the
 * real ones.
 */

const jobState = vi.hoisted(() => {
  const state: {
    snapshots: Record<string, { view: Record<string, unknown> } | null>;
  } = { snapshots: {} };
  return state;
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: (jobId: string | null) => ({
    snapshot: jobId === null ? null : jobState.snapshots[jobId] ?? null,
    cancel: vi.fn(),
    refresh: vi.fn(),
  }),
}));

const dockingMocks = vi.hoisted(() => ({
  engines: vi.fn(),
  dockstringTargets: vi.fn(),
  campaignSubmit: vi.fn(),
  campaignCensus: vi.fn(),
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
      campaignSubmit: dockingMocks.campaignSubmit,
      campaignCensus: dockingMocks.campaignCensus,
    },
  };
});

const jobsMocks = vi.hoisted(() => ({ result: vi.fn() }));
vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: jobsMocks.result },
}));

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

vi.mock("@/services/artifacts/client", async () => {
  const { createArtifactsClientMock } = await import("@/test/artifactsClientMock");
  return createArtifactsClientMock();
});

const CAMPAIGN_RESULT = {
  campaign_id: "campaign-abc123",
  n_ligands: 3,
  n_ok: 3,
  n_failed: 0,
  n_skipped: 3,
  rows: [
    { log_file: "/data/campaigns/x/out/lig1.log", ok: true, skipped: true, seconds: 0.0, error: null },
    { log_file: "/data/campaigns/x/out/lig2.log", ok: true, skipped: true, seconds: 0.0, error: null },
    { log_file: "/data/campaigns/x/out/lig3.log", ok: true, skipped: true, seconds: 0.0, error: null },
  ],
  census: { total: 3, docked: 3, remaining: 0, collisions: 0 },
  note:
    "the durable, resumable campaign over the REAL engine: " +
    "run_vina_batch(skip_existing) writing every pose + log under the " +
    "campaign folder — cancel at ligand N and every completed pose " +
    "survives on disk; re-submit with the same campaign_id to skip the " +
    "completed ligands (the engine's own file-presence heuristic: it " +
    "does not match ligand content, configuration, engine, or seed — " +
    "its stated caveat). The conf is Vina's own vocabulary (the box " +
    "sized in Å directly; spacing is stated, never applied).",
};

beforeEach(() => {
  vi.clearAllMocks();
  jobState.snapshots = {};
  dockingMocks.engines.mockResolvedValue({
    engines: [
      {
        name: "vina",
        bundled: true,
        launchable: false,
        boundary_note: "engine resolves and launches on this host",
      },
    ],
    platform: "linux",
    dockstring: { n_targets: 58, objectives: ["qed"] },
  });
  dockingMocks.dockstringTargets.mockResolvedValue({
    total: 0,
    targets: [],
  });
});

describe("the DOCK-2 campaign lane of the Docking workspace", () => {
  it("renders the campaign card and arms the resume lane", async () => {
    await renderAtStage("Run Docking");

    // the campaign card renders in the Run Docking stage
    const card = await screen.findByTestId("campaign-card");
    expect(card).toBeInTheDocument();
    expect(
      screen.getByText(/durable, resumable campaign/i),
    ).toBeInTheDocument();
    // the paste lane + the census read + the skip toggle
    expect(
      screen.getByLabelText("the campaign ligand PDBQT blocks"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Run the campaign/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /read the census/ }),
    ).toBeInTheDocument();
    // the skip-existing toggle rides the resume lane by default
    // (the campaign card's own checkbox, scoped to the card)
    const toggle = screen
      .getAllByRole("checkbox")
      .find((box) => box.closest('[data-testid="campaign-card"]') !== null);
    expect(toggle).toBeDefined();
    expect(toggle).toBeChecked();
  });

  it("refuses a non-filename-safe ligand name HERE (never fired)", async () => {
    await renderAtStage("Run Docking");

    await screen.findByTestId("campaign-card");
    // a ligand name with a path-traversal character: the paste
    // pre-flight refuses before any request fires (the DL-1 rule)
    await userEvent.type(
      screen.getByLabelText("the campaign ligand PDBQT blocks"),
      "=== ../escape ===\nROOT\nENDROOT\nTER\nEND",
    );

    await userEvent.click(
      screen.getByRole("button", { name: /Run the campaign/ }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(/filename-safe/i),
      ).toBeInTheDocument();
    });
    expect(dockingMocks.campaignSubmit).not.toHaveBeenCalled();
  });

  it("runs the campaign and renders the resume census + the skipped rows", async () => {
    await renderAtStage("Run Docking");

    await screen.findByTestId("campaign-card");
    // the === name ===-marked blocks: three ligands
    await userEvent.type(
      screen.getByLabelText("the campaign ligand PDBQT blocks"),
      "=== lig1 ===\nROOT\nENDROOT\nTER\nEND\n=== lig2 ===\nROOT\nENDROOT\nTER\nEND\n=== lig3 ===\nROOT\nENDROOT\nTER\nEND",
    );

    dockingMocks.campaignSubmit.mockResolvedValue({
      mode: "job",
      campaign_id: "campaign-abc123",
      census: { total: 3, docked: 3, remaining: 0, collisions: 0 },
      job: {
        job_id: "job-dock2",
        operation: "docking.campaign",
        category: "docking",
        state: "RUNNING",
        progress: 0,
        stage: "queued",
        error: null,
        created_at: "2026-11-29T00:00:00Z",
        started_at: "2026-11-29T00:00:01Z",
        finished_at: null,
        configuration: {},
        result_ready: false,
      },
    });
    jobsMocks.result.mockResolvedValue({ result: CAMPAIGN_RESULT });
    jobState.snapshots["job-dock2"] = {
      view: {
        job_id: "job-dock2",
        operation: "docking.campaign",
        category: "docking",
        state: "COMPLETED",
        progress: 100,
        stage: "done",
        error: null,
        created_at: "2026-11-29T00:00:00Z",
        started_at: "2026-11-29T00:00:01Z",
        finished_at: "2026-11-29T00:00:10Z",
        configuration: {},
        result_ready: true,
      },
    };

    await userEvent.click(
      screen.getByRole("button", { name: /Run the campaign/ }),
    );

    await waitFor(() => {
      expect(dockingMocks.campaignSubmit).toHaveBeenCalledTimes(1);
    });
    const options = dockingMocks.campaignSubmit.mock.calls[0]![0] as {
      campaignId: string | null;
      ligands: { name: string; text: string }[];
      skipExisting: boolean;
    };
    // the parsed entries ride the request: three named blocks
    expect(options.campaignId).toBeNull();
    expect(options.ligands).toHaveLength(3);
    expect(options.ligands[0]?.name).toEqual("lig1");
    expect(options.skipExisting).toBe(true);

    // the relayed result renders the resume census view + the
    // skipped rows (the roadmap's own resume-control clause)
    expect(
      await screen.findByTestId("campaign-result-view"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/3 ligands · 3 ok · 0 failed · 3 skipped/),
    ).toBeInTheDocument();
    // the census view at submit painted (docked 3, to go 0)
    expect(screen.getByTestId("campaign-census-view")).toHaveTextContent(
      /3 already docked · 0 to go/,
    );
    // every skipped row carries the data-skipped attribute (3 rows)
    const resultView = screen.getByTestId("campaign-result-view");
    const skippedCells = resultView.querySelectorAll(
      "[data-skipped='true']",
    );
    expect(skippedCells.length).toEqual(3);
  });
});
