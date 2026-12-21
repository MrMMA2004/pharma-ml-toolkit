import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dockStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";


/**
 * part23 Stage D §6.3/§6.4 — the stage-four manual grid box's six
 * fields (center x/y/z + size x/y/z) ride the shared
 * SuggestedValueInput, as a component-level user flow over the real
 * page mount:
 *
 *   the six §6.3 qualities — label · one-line scientific
 *                          explanation · default · suggested values ·
 *                          unit render on every field, and the hint
 *                          line carries NO invented valid range: the
 *                          route's own `DockRequest`/`CampaignRequest`
 *                          declare none on center/size (`list[float]`,
 *                          length 3 — routes/docking.py), so mirroring
 *                          one would be a client-side rule the backend
 *                          never made;
 *   the suggestions      — the size list is the honest science (18 Å
 *                          focused pocket · 22.5 Å the route's own
 *                          default edge · 30 Å the DOCKSTRING standard
 *                          edge — 57 of the benchmark's 58 targets
 *                          ship it); the center list carries only the
 *                          route's own default origin (the pocket
 *                          location is target-specific);
 *   the request          — a picked size suggestion and a typed
 *                          custom center ride the campaign submit body
 *                          under the SAME wire shape (center/size as
 *                          three-float arrays); the untouched fields
 *                          keep the route defaults, so the payload is
 *                          unchanged in shape;
 *   the honest failure   — a non-numeric draft shows the component's
 *                          own alert and never fires onChange, and an
 *                          emptied field keeps the previous number —
 *                          the request never loses a coordinate.
 *
 * Services are mocked at the network boundary only (the
 * StageDSuggestedInputs convention); the component, its state
 * machine, and the DOM are the real ones.
 */

vi.setConfig({ testTimeout: 20000 });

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
  campaign_id: "campaign-grid-box",
  census: { total: 1, docked: 1, remaining: 0, collisions: 0 },
  job: {
    job_id: "job-grid-box",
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
  // the r450 carry: the grid-box panel rides the Define Binding
  // Site/Grid stage (the campaign card the old sentinel awaited lives
  // on the Run Docking stage now)
  await renderAtStage("Define Binding Site/Grid");
}

/** The shared component renders the unit chip inside the label (so the
 * accessible name is e.g. "Center xÅ") and the chevron carries its own
 * aria-label ("Center x: show suggested values") — every field query
 * anchors on the label and excludes the chevron (the
 * HbondTimelineCard convention). */
const boxField = (label: string) =>
  screen.getByLabelText(new RegExp(`^${label}(?!:)`));

async function runCampaign() {
  // the r450 carry walk: the campaign lane rides the Run Docking stage
  await gotoStage("Run Docking");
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
  return dockingMocks.campaignSubmit.mock.calls[0]?.[0] as {
    center: number[];
    size: number[];
    spacing: number;
    exhaustiveness: number;
  };
}

describe("DockingPage — the manual grid box rides the shared SuggestedValueInput", () => {
  it("renders the six §6.3 fields: no invented range, DOCKSTRING-grounded size suggestions, route-default centers", async () => {
    await renderDockingPage();

    // the six display labels are the inputs' accessible names, each
    // pre-filled at the route's own defaults
    for (const axis of ["x", "y", "z"] as const) {
      expect(boxField(`Center ${axis}`)).toHaveValue("0");
      expect(boxField(`Size ${axis}`)).toHaveValue("22.5");
    }

    // §6.4 rides the fields: the one-line scientific explanation per axis
    expect(
      screen.getAllByText(/search box's center along the receptor's/),
    ).toHaveLength(3);
    expect(
      screen.getAllByText(/edge length: it must enclose the ligand/),
    ).toHaveLength(3);

    // the honest bounds: the route declares NO numeric range on
    // center/size, so none of the six hint lines invents one (the
    // exhaustiveness field elsewhere on the page legitimately carries
    // "valid range 1–64" — these must not). Scoped to the grid-box
    // panel's own hint paragraphs: the part23 Stage D dock form now
    // also carries a Seed field elsewhere on the page whose default
    // (0) would otherwise inflate this count.
    const hintParas = screen
      .getAllByText(/· default /)
      .filter((el) => !el.textContent?.match(/valid range|minimum|maximum/));
    const centerHints = hintParas.filter((el) =>
      el.textContent?.includes("· default 0"),
    );
    const sizeHints = hintParas.filter((el) =>
      el.textContent?.includes("· default 22.5"),
    );
    expect(centerHints).toHaveLength(3);
    expect(sizeHints).toHaveLength(3);
    for (const hint of [...centerHints, ...sizeHints]) {
      expect(hint.textContent).not.toMatch(/valid range/);
      expect(hint.textContent).not.toMatch(/minimum|maximum/);
    }

    // the size suggestions are the science: the focused pocket, the
    // route's own default edge, and the DOCKSTRING standard edge
    await userEvent.click(
      screen.getByRole("button", { name: "Size x: show suggested values" }),
    );
    const sizeList = screen.getByRole("listbox", {
      name: "Size x suggested values",
    });
    expect(
      within(sizeList).getByRole("option", { name: "18" }),
    ).toBeInTheDocument();
    expect(
      within(sizeList).getByRole("option", { name: /^22\.5\s*\(default\)$/ }),
    ).toBeInTheDocument();
    expect(
      within(sizeList).getByRole("option", { name: "30" }),
    ).toBeInTheDocument();

    // the center's only suggestion is the route's own default origin
    // (the pocket location is target-specific — a DOCKSTRING row
    // fills all three)
    await userEvent.click(
      screen.getByRole("button", { name: "Center y: show suggested values" }),
    );
    const centerList = screen.getByRole("listbox", {
      name: "Center y suggested values",
    });
    expect(
      within(centerList).getByRole("option", { name: /^0\s*\(default\)$/ }),
    ).toBeInTheDocument();
  });

  it("a picked size suggestion and a typed custom center ride the campaign box under the same wire shape", async () => {
    await renderDockingPage();

    // a suggestion arms the field (the DOCKSTRING standard edge)
    await userEvent.click(
      screen.getByRole("button", { name: "Size x: show suggested values" }),
    );
    await userEvent.click(
      within(
        screen.getByRole("listbox", { name: "Size x suggested values" }),
      ).getByRole("option", { name: "30" }),
    );
    expect(boxField("Size x")).toHaveValue("30");

    // a custom typed center — the input is always freely typeable
    await userEvent.clear(boxField("Center x"));
    await userEvent.type(boxField("Center x"), "12.5");
    expect(boxField("Center x")).toHaveValue("12.5");

    const payload = await runCampaign();
    // the picked + typed values ride; the untouched axes keep the
    // route defaults — the three-float arrays are unchanged in shape
    expect(payload.center).toEqual([12.5, 0, 0]);
    expect(payload.size).toEqual([30, 22.5, 22.5]);
    // the untouched Stage-C/§6.3 knobs keep their own defaults
    expect(payload.spacing).toBe(0.375);
    expect(payload.exhaustiveness).toBe(8);
  });

  it("a non-numeric draft shows the honest alert; an emptied field keeps its number — the request never loses a coordinate", async () => {
    await renderDockingPage();

    // a non-numeric draft: the component's own honest alert, and
    // onChange never fires — the state keeps its number
    const sizeY = boxField("Size y");
    await userEvent.clear(sizeY);
    await userEvent.type(sizeY, "big");
    expect(screen.getByText(/The value must be a number/)).toBeInTheDocument();
    expect(sizeY).toHaveAttribute("aria-invalid", "true");

    // an emptied field keeps the previous number once the blur commits
    // (the form always sends three finite floats per array)
    const centerZ = boxField("Center z");
    fireEvent.change(centerZ, { target: { value: "" } });
    fireEvent.blur(centerZ);
    expect(boxField("Center z")).toHaveValue("0");

    const payload = await runCampaign();
    // neither the garbage draft nor the empty blur changed a coordinate
    expect(payload.center).toEqual([0, 0, 0]);
    expect(payload.size).toEqual([22.5, 22.5, 22.5]);
  });
});
