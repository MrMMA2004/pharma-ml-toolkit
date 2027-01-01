import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./dockStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";


/**
 * part23 Stage D §6.3/§6.4 — the Run Docking stage's exhaustiveness
 * knob rides the shared SuggestedValueInput, as a component-level user
 * flow over the real page mount:
 *
 *   the six §6.3 qualities — the label, the one-line scientific
 *                          explanation and the route's own bound
 *                          (`exhaustiveness: int = Field(default=8,
 *                          ge=1, le=64)`) render on the field;
 *   the suggestions      — the chevron opens the suggestion list and
 *                          clicking a suggestion fires the change into
 *                          the page state (the input is still freely
 *                          typeable — the list never constrains);
 *   the request          — the picked value rides the campaign submit
 *                          body under the SAME wire key
 *                          (`exhaustiveness` — the campaign lane carries
 *                          the same box/engine config the dock lane
 *                          rides);
 *   the honest null      — emptying the field never sends a missing
 *                          number: the previous value is retained (the
 *                          form always sends one).
 *
 * Services are mocked at the network boundary only; the component, its
 * state machine, and the DOM are the real ones.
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

const CAMPAIGN_ACCEPT = {
  mode: "job",
  campaign_id: "campaign-stage-d",
  census: { total: 1, docked: 1, remaining: 0, collisions: 0 },
  job: {
    job_id: "job-stage-d",
    operation: "docking.campaign",
    category: "docking",
    state: "RUNNING",
    progress: 0,
    stage: "queued",
    error: null,
    created_at: "2026-11-28T00:00:00Z",
    configuration: {},
    result_ready: false,
  },
};

async function renderDockingPage() {
  // the r450 carry: the §6.3 dock-form knobs (exhaustiveness, seed)
  // and the campaign lane both ride the Run Docking stage
  await renderAtStage("Run Docking");
}

describe("DockingPage — the exhaustiveness knob rides the shared SuggestedValueInput", () => {
  it("renders the §6.3 qualities and rides the picked value through the campaign request", async () => {
    await renderDockingPage();

    // the label + the one-line scientific explanation render, and the
    // route's own bound rides the hint line verbatim
    expect(screen.getByText("Exhaustiveness")).toBeInTheDocument();
    expect(
      screen.getByText(
        /How many independent docking searches run per ligand; higher values explore more poses at proportional runtime/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/valid range 1–64/)).toBeInTheDocument();
    expect(screen.getByText(/default 8/)).toBeInTheDocument();

    // the chevron opens the suggestion list; the default entry is
    // marked; clicking a suggestion fires the change into the page state
    await userEvent.click(
      screen.getByRole("button", {
        name: "Exhaustiveness: show suggested values",
      }),
    );
    const list = screen.getByRole("listbox", {
      name: "Exhaustiveness suggested values",
    });
    expect(
      within(list).getByRole("option", { name: /^8/ }),
    ).toBeInTheDocument();
    await userEvent.click(within(list).getByRole("option", { name: "32" }));
    expect(screen.getByLabelText("Exhaustiveness")).toHaveValue("32");

    // the picked value rides the request under the SAME wire key
    await userEvent.type(
      screen.getByLabelText("the campaign ligand PDBQT blocks"),
      "=== lig1 ===\nROOT\nENDROOT\nTER\nEND",
    );
    dockingMocks.campaignSubmit.mockResolvedValue(CAMPAIGN_ACCEPT);
    await userEvent.click(
      screen.getByRole("button", { name: /Run the campaign/ }),
    );
    await waitFor(() => {
      expect(dockingMocks.campaignSubmit).toHaveBeenCalledTimes(1);
    });
    const payload = dockingMocks.campaignSubmit.mock.calls[0]?.[0] as Record<
      string,
      unknown
    >;
    expect(payload["exhaustiveness"]).toBe(32);
  });

  it("keeps the previous value when the field is emptied — the request never loses the number", async () => {
    await renderDockingPage();

    const input = screen.getByLabelText("Exhaustiveness") as HTMLInputElement;
    // the honest §6.3 emptying semantics: the component fires null, the
    // form (which always sends a number) retains the previous value
    fireEvent.change(input, { target: { value: "" } });
    fireEvent.blur(input);
    // the field snaps back to the retained value once the blur commits
    expect(screen.getByLabelText("Exhaustiveness")).toHaveValue("8");

    await userEvent.type(
      screen.getByLabelText("the campaign ligand PDBQT blocks"),
      "=== lig1 ===\nROOT\nENDROOT\nTER\nEND",
    );
    dockingMocks.campaignSubmit.mockResolvedValue(CAMPAIGN_ACCEPT);
    await userEvent.click(
      screen.getByRole("button", { name: /Run the campaign/ }),
    );
    await waitFor(() => {
      expect(dockingMocks.campaignSubmit).toHaveBeenCalledTimes(1);
    });
    const payload = dockingMocks.campaignSubmit.mock.calls[0]?.[0] as Record<
      string,
      unknown
    >;
    expect(payload["exhaustiveness"]).toBe(8);
  });
});
