import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DockingPage } from "@/features/docking/DockingPage";

/**
 * part27 Phase 5 (r450) — the Docking workspace rides the shared
 * WorkflowShell: this suite pins the shell mount (the boundary banner,
 * the ten-lane stage rail, the overviewExtra content that must survive
 * the migration) and the global-search stage-request plumbing (the
 * exact-section pair honored once, a non-stage id degrading to the
 * Overview, the nonce re-fire) — the r448 GenerativePage pattern
 * carried to the sixth migrated workspace.
 *
 * Services are mocked at the network boundary only; the page
 * component, its state machine, the shell and the DOM are real.
 */

const dockingMocks = vi.hoisted(() => ({
  engines: vi.fn(),
  dockstringTargets: vi.fn(),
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
    },
  };
});

const samplesMocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/services/samples/client", () => ({
  samplesApi: { list: samplesMocks.list },
}));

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

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: { readonly ariaLabel: string }) => (
    <div data-testid="plotly-stub" data-aria-label={props.ariaLabel} />
  ),
}));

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
  samplesMocks.list.mockResolvedValue({ samples: [] });
});

describe("the Docking shell mount (part27 Phase 5, r450)", () => {
  it("renders the boundary banner, the stage rail, and the overview content that survives the migration", async () => {
    render(<DockingPage />);

    // the research boundary banner rides the shell on every stage
    expect(
      screen.getByText(/Research hypothesis ranking only/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/never use these outputs for clinical or regulatory decisions/i),
    ).toBeInTheDocument();

    // the stage rail: Overview + the ten number-prefixed lanes (the
    // first, a mid-sequence lane, the Visualize lane the r442 draft
    // missed entirely, and the last numbered stage)
    for (const label of [
      "Overview",
      "1 · Select Ligands",
      "4 · Define Binding Site/Grid",
      "6 · Run Docking",
      "9 · Visualize",
      "10 · Export",
    ]) {
      expect(
        screen.getByRole("button", { name: label }),
      ).toBeInTheDocument();
    }

    // the registry cards render the trued stage vocabulary (the r442
    // draft's label forks are gone: Select Ligands, Prepare Receptor,
    // Configure Engine, Run Docking — and the Visualize lane that
    // lived unregistered carries a card now)
    expect(
      screen.getByRole("heading", { name: "Select Ligands" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Prepare Receptor" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Configure Engine" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Run Docking" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Visualize" }),
    ).toBeInTheDocument();

    // the overviewExtra slot: the demo-data entry point + the page's
    // own §11.5 orientation, verbatim from the pre-migration header
    // (dropping real overview content was never an option)
    expect(
      screen.getByRole("heading", { name: "Demo data" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/The §11.5 workflow on the REAL backend/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/digest-verified figure\/table exports/i),
    ).toBeInTheDocument();

    // the catalog fetches fired on mount
    await waitFor(() =>
      expect(dockingMocks.engines).toHaveBeenCalled(),
    );
    await waitFor(() =>
      expect(dockingMocks.dockstringTargets).toHaveBeenCalled(),
    );
  });
});

describe("the global-search stage-request plumbing (part27 Phase 5, r450)", () => {
  it("routes a known stage id to that exact stage and consumes the request once", async () => {
    const onConsumed = vi.fn();
    render(
      <DockingPage
        stageRequest={{ stageId: "receptor", nonce: 1 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    // the Prepare Receptor stage is active: the nav button carries
    // aria-current and the stage's own content renders (the honest
    // import lane + the pasted-receptor paste lane)
    expect(
      screen.getByRole("button", { name: "3 · Prepare Receptor" }),
    ).toHaveAttribute("aria-current", "step");
    expect(
      screen.getByLabelText("receptor format"),
    ).toBeInTheDocument();
    expect(onConsumed).toHaveBeenCalledTimes(1);
  });

  it("degrades a non-stage id to the Overview — never a wrong-section jump", async () => {
    const onConsumed = vi.fn();
    render(
      <DockingPage
        stageRequest={{ stageId: "vina", nonce: 2 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    // "vina" is a DOCKING-ENGINE id (the engine trio the Configure
    // Engine stage selects between), never a stage id — a plausible
    // confusion the registry guard must not honor: the Overview stands
    expect(
      screen.getByRole("button", { name: "Overview" }),
    ).toHaveAttribute("aria-current", "step");
    await waitFor(() => expect(onConsumed).toHaveBeenCalledTimes(1));
  });

  it("a null request is a no-op (no consumption, overview stands)", () => {
    const onConsumed = vi.fn();
    render(<DockingPage stageRequest={null} onStageRequestConsumed={onConsumed} />);
    expect(
      screen.getByRole("button", { name: "Overview" }),
    ).toHaveAttribute("aria-current", "step");
    expect(onConsumed).not.toHaveBeenCalled();
  });

  it("repeated requests to the same stage re-fire through the nonce", async () => {
    const onConsumed = vi.fn();
    const view = render(
      <DockingPage
        stageRequest={{ stageId: "export", nonce: 3 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    expect(
      screen.getByRole("button", { name: "10 · Export" }),
    ).toHaveAttribute("aria-current", "step");
    // the export stage's own content renders (the workflow's own
    // artifacts card — the ownership rule, riding the Export stage)
    expect(
      await screen.findByRole("heading", { name: "Docking workflow artifacts" }),
    ).toBeInTheDocument();
    // a second request with the same stage id but a new nonce re-routes
    // (the user navigated away in between; the pair re-consumes)
    view.rerender(
      <DockingPage
        stageRequest={{ stageId: "export", nonce: 4 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    expect(
      screen.getByRole("button", { name: "10 · Export" }),
    ).toHaveAttribute("aria-current", "step");
    expect(onConsumed).toHaveBeenCalledTimes(2);
  });
});
