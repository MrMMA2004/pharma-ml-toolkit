import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MDPage } from "@/features/md/MDPage";

/**
 * part27 Phase 5 (r455) — the Molecular Dynamics Analysis workspace
 * rides the shared WorkflowShell: this suite pins the shell mount (the
 * boundary banner, the seven-lane stage rail, the overviewExtra
 * content that must survive the migration) and the global-search
 * stage-request plumbing (the exact-section pair honored once, a
 * non-stage id degrading to the Overview, the nonce re-fire) — the
 * r450 DockingPage pattern carried to the seventh migrated workspace.
 *
 * Services are mocked at the network boundary only; the page
 * component, its state machine, the shell and the DOM are real.
 */

const mdMocks = vi.hoisted(() => ({ catalog: vi.fn() }));
vi.mock("@/services/md/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/md/client")>();
  return {
    ...actual,
    mdApi: {
      ...actual.mdApi,
      catalog: mdMocks.catalog,
    },
  };
});

const samplesMocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/services/samples/client", () => ({
  samplesApi: { list: samplesMocks.list },
}));

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

vi.mock("@/services/jobs/client", () => ({
  jobsApi: { status: vi.fn(), cancel: vi.fn(), list: vi.fn(), result: vi.fn() },
}));

vi.mock("@/services/artifacts/client", async () => {
  const { createArtifactsClientMock } = await import("@/test/artifactsClientMock");
  return createArtifactsClientMock();
});

beforeEach(() => {
  vi.clearAllMocks();
  mdMocks.catalog.mockResolvedValue({ groups: [] });
  samplesMocks.list.mockResolvedValue({ samples: [] });
});

describe("the Molecular Dynamics shell mount (part27 Phase 5, r455)", () => {
  it("renders the boundary banner, the stage rail, and the overview content that survives the migration", async () => {
    render(<MDPage />);

    // the analysis-inherits boundary banner rides the shell on every
    // stage
    expect(
      screen.getByText(/Every analysis inherits the source simulation/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/never treat these outputs as clinical or regulatory evidence/i),
    ).toBeInTheDocument();

    // the stage rail: Overview + the seven number-prefixed lanes (the
    // first, the mid-sequence Validate lane, the r443-renamed Execute
    // and Inspect lanes, and the last numbered stage)
    for (const label of [
      "Overview",
      "1 · Load Topology/Trajectory",
      "2 · Validate",
      "4 · Run Selected Analysis",
      "5 · Inspect",
      "7 · Export",
    ]) {
      expect(
        screen.getByRole("button", { name: label }),
      ).toBeInTheDocument();
    }

    // the registry cards render the trued stage vocabulary (the page's
    // own "Execute"/"Inspect Results" headings are gone — the r443-
    // renamed registry labels are the shell's headings now)
    expect(
      screen.getByRole("heading", { name: "Load Topology/Trajectory" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Run Selected Analysis" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Inspect" }),
    ).toBeInTheDocument();

    // the overviewExtra slot: the demo-data entry point + the page's
    // own §11.7 orientation, its arrow chain trued to the registry
    // labels (dropping real overview content was never an option)
    expect(
      screen.getByRole("heading", { name: "Demo data" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/trajectory ANALYSIS over the REAL MD backend/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/no MD engine is bundled or launched/i),
    ).toBeInTheDocument();

    // the catalog fetch fired on mount
    await waitFor(() => expect(mdMocks.catalog).toHaveBeenCalled());
  });
});

describe("the global-search stage-request plumbing (part27 Phase 5, r455)", () => {
  it("routes a known stage id to that exact stage and consumes the request once", async () => {
    const onConsumed = vi.fn();
    render(
      <MDPage
        stageRequest={{ stageId: "select-analysis", nonce: 1 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    // the Select Analysis stage is active: the nav button carries
    // aria-current and the stage's own content renders (the catalog
    // card the mode buttons ride)
    expect(
      screen.getByRole("button", { name: "3 · Select Analysis" }),
    ).toHaveAttribute("aria-current", "step");
    expect(screen.getByText("Analysis catalog")).toBeInTheDocument();
    expect(onConsumed).toHaveBeenCalledTimes(1);
  });

  it("degrades a non-stage id to the Overview — never a wrong-section jump", async () => {
    const onConsumed = vi.fn();
    render(
      <MDPage
        stageRequest={{ stageId: "xvg", nonce: 2 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    // "xvg" is an ANALYSIS-KEY id (the xvg-stats mode the Select
    // Analysis stage selects between), never a stage id — a plausible
    // confusion the registry guard must not honor: the Overview stands
    expect(
      screen.getByRole("button", { name: "Overview" }),
    ).toHaveAttribute("aria-current", "step");
    await waitFor(() => expect(onConsumed).toHaveBeenCalledTimes(1));
  });

  it("a null request is a no-op (no consumption, overview stands)", () => {
    const onConsumed = vi.fn();
    render(<MDPage stageRequest={null} onStageRequestConsumed={onConsumed} />);
    expect(
      screen.getByRole("button", { name: "Overview" }),
    ).toHaveAttribute("aria-current", "step");
    expect(onConsumed).not.toHaveBeenCalled();
  });

  it("repeated requests to the same stage re-fire through the nonce", async () => {
    const onConsumed = vi.fn();
    const view = render(
      <MDPage
        stageRequest={{ stageId: "export", nonce: 3 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    expect(
      screen.getByRole("button", { name: "7 · Export" }),
    ).toHaveAttribute("aria-current", "step");
    // the export stage's own content renders (the workflow's own
    // artifacts card — the ownership rule, riding the Export stage)
    expect(
      await screen.findByRole("heading", { name: "Molecular-dynamics workflow artifacts" }),
    ).toBeInTheDocument();
    // a second request with the same stage id but a new nonce re-routes
    // (the user navigated away in between; the pair re-consumes)
    view.rerender(
      <MDPage
        stageRequest={{ stageId: "export", nonce: 4 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    expect(
      screen.getByRole("button", { name: "7 · Export" }),
    ).toHaveAttribute("aria-current", "step");
    expect(onConsumed).toHaveBeenCalledTimes(2);
  });
});
