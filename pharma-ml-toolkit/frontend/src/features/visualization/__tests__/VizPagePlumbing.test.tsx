import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { VisualizationPage } from "@/features/visualization/VisualizationPage";

/**
 * part27 Phase 5 (r458) — the TENTH and final workspace rides the
 * shared WorkflowShell: this suite pins the shell mount (the boundary
 * banner, the seven-lane stage rail with the folded compare stage, the
 * overviewExtra content that must survive the migration) and the
 * global-search stage-request plumbing (the exact-section pair honored
 * once, a non-stage id degrading to the Overview, the nonce re-fire) —
 * the r450/r457 pattern carried to the last migrated workspace.
 *
 * Services are mocked at the network boundary only; the page
 * component, its state machine, the shell and the DOM are real. The
 * DemoDataSection is stubbed at the module boundary exactly the way
 * the page's own suite stubs it (its lane lives in its own suite) —
 * the page's own registry / paste-lane lanes stay live over the mocked
 * artifactsApi + vizApi.
 */

vi.mock("@/components/demo/DemoDataSection", () => ({
  DemoDataSection: () => <section aria-label="demo data stub" />,
}));

const artifactsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  view: vi.fn(),
  delete: vi.fn(),
  download: vi.fn(),
}));
vi.mock("@/services/artifacts/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/artifacts/client")>();
  return {
    ...actual,
    artifactsApi: {
      ...actual.artifactsApi,
      list: artifactsMocks.list,
      view: artifactsMocks.view,
      delete: artifactsMocks.delete,
      download: artifactsMocks.download,
    },
  };
});

const vizMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  stat: vi.fn(),
  interactive: vi.fn(),
  exportTable: vi.fn(),
  report: vi.fn(),
  concentrationProfile: vi.fn(),
  doseAccumulation: vi.fn(),
  mdSeries: vi.fn(),
}));
vi.mock("@/services/visualization/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/visualization/client")>();
  return {
    ...actual,
    vizApi: {
      ...actual.vizApi,
      catalog: vizMocks.catalog,
      stat: vizMocks.stat,
      interactive: vizMocks.interactive,
      exportTable: vizMocks.exportTable,
      report: vizMocks.report,
      concentrationProfile: vizMocks.concentrationProfile,
      doseAccumulation: vizMocks.doseAccumulation,
      mdSeries: vizMocks.mdSeries,
    },
  };
});

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/services/datasets/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/datasets/client")>();
  return {
    ...actual,
    datasetsApi: {
      ...actual.datasetsApi,
      list: datasetsMocks.list,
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
  jobsApi: { result: vi.fn() },
}));

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

// the raw REST client — stubbed so no accidental fetch ever leaves
vi.mock("@/services/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/client")>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } };
});

const CATALOG = {
  families: [
    {
      family: "stat",
      kinds: ["histogram"],
      formats: ["PNG", "SVG"],
      backend: "matplotlib",
    },
  ],
  palette: [],
  export_formats: ["csv"],
  report_themes: ["auto"],
};

beforeEach(() => {
  vi.clearAllMocks();
  artifactsMocks.list.mockResolvedValue([]);
  vizMocks.catalog.mockResolvedValue(CATALOG);
  datasetsMocks.list.mockResolvedValue({ datasets: [] });
});

describe("the Visualization shell mount (part27 Phase 5, r458)", () => {
  it("renders the boundary banner, the stage rail, and the overview content that survives the migration", async () => {
    render(<VisualizationPage />);

    // the alignment boundary banner rides the shell on every stage
    // (the comparison workspace's own honest-limitation statement).
    // Scoped to the shell's boundary banner at r459: the registry
    // introduction's limitation line renders the same honest
    // statement on the Overview (the r459 exit-gate catch — the
    // five-line introduction finally renders).
    const boundary = document.querySelector("[data-workflow-boundary]");
    expect(boundary).not.toBeNull();
    expect(
      within(boundary as HTMLElement).getByText(
        /a comparison is only as aligned as its sources/i,
      ),
    ).toBeInTheDocument();
    expect(
      within(boundary as HTMLElement).getByText(
        /must be stated by you, not inferred by the chart/i,
      ),
    ).toBeInTheDocument();

    // the stage rail: Overview + the seven number-prefixed lanes (the
    // second label carries the r443 rename, the sixth the FOLD — the
    // old stage-6 Filter/Compare + stage-7 Cross-workflow lanes ride
    // the single registry `compare` stage)
    for (const label of [
      "Overview",
      "1 · Select Dataset/Analysis Result",
      "2 · Choose Visualization",
      "3 · Variables",
      "4 · Generate",
      "5 · Inspect",
      "6 · Compare",
      "7 · Export",
    ]) {
      expect(
        screen.getByRole("button", { name: label }),
      ).toBeInTheDocument();
    }

    // the registry cards render the trued stage vocabulary (the
    // Overview's own card grid — the r443 renames live, the old
    // "Select Visualization" / "Configure Variables" / "Filter/Compare"
    // / "Cross-workflow" labels gone)
    expect(
      screen.getByRole("heading", { name: "Select Dataset/Analysis Result" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Choose Visualization" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Variables" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Compare" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Filter/Compare" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Cross-workflow" }),
    ).not.toBeInTheDocument();

    // the overviewExtra slot: the demo-data entry point + the page's
    // own §11.8 orientation, its arrow chain trued to the registry
    // labels (dropping real overview content was never an option)
    expect(
      screen.getByRole("region", { name: "demo data stub" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/comparison workspace — it charts the outputs other/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/chemistry figures in Datasets, PK\/PD figures in PK\/PD/i),
    ).toBeInTheDocument();

    // the registry + catalog fetches fired on mount
    await waitFor(() => expect(artifactsMocks.list).toHaveBeenCalled());
    await waitFor(() => expect(vizMocks.catalog).toHaveBeenCalled());
  });

  it("the select-source lane rides its own stage — the registry gallery with it, the other lanes not", async () => {
    render(<VisualizationPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "1 · Select Dataset/Analysis Result" }),
    );
    // the stage-1 source card renders (the paste lanes live here)
    expect(
      screen.getByText("The paste lanes"),
    ).toBeInTheDocument();
    // the stage-2 catalog card does NOT render outside its stage
    expect(
      screen.queryByText("The plot families"),
    ).not.toBeInTheDocument();
  });

  it("the folded compare stage carries BOTH the filter/compare card and the cross-workflow rollup", async () => {
    render(<VisualizationPage />);
    await userEvent.click(screen.getByRole("button", { name: "6 · Compare" }));
    // the r442 draft's stage-6 lane…
    expect(
      screen.getByText("Filter & compare"),
    ).toBeInTheDocument();
    // …and its stage-7 lane, both under the single registry stage
    expect(
      screen.getByText("Cross-workflow comparison"),
    ).toBeInTheDocument();
  });
});

describe("the global-search stage-request plumbing (part27 Phase 5, r458)", () => {
  it("routes a known stage id to that exact stage and consumes the request once", async () => {
    const onConsumed = vi.fn();
    render(
      <VisualizationPage
        stageRequest={{ stageId: "compare", nonce: 1 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    // the folded Compare stage is active: the nav button carries
    // aria-current and BOTH folded cards render
    expect(
      screen.getByRole("button", { name: "6 · Compare" }),
    ).toHaveAttribute("aria-current", "step");
    expect(
      screen.getByText("Cross-workflow comparison"),
    ).toBeInTheDocument();
    expect(onConsumed).toHaveBeenCalledTimes(1);
  });

  it("degrades a non-stage id to the Overview — never a wrong-section jump", async () => {
    const onConsumed = vi.fn();
    render(
      <VisualizationPage
        stageRequest={{ stageId: "filter", nonce: 2 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    // "filter" is the old stage-6 lane's verb ("Filter/Compare" — the
    // pre-migration heading), never a registry stage id — a plausible
    // confusion the registry guard must not honor: the Overview stands
    expect(
      screen.getByRole("button", { name: "Overview" }),
    ).toHaveAttribute("aria-current", "step");
    await waitFor(() => expect(onConsumed).toHaveBeenCalledTimes(1));
  });

  it("a null request is a no-op (no consumption, overview stands)", () => {
    const onConsumed = vi.fn();
    render(<VisualizationPage stageRequest={null} onStageRequestConsumed={onConsumed} />);
    expect(
      screen.getByRole("button", { name: "Overview" }),
    ).toHaveAttribute("aria-current", "step");
    expect(onConsumed).not.toHaveBeenCalled();
  });

  it("repeated requests to the same stage re-fire through the nonce", async () => {
    const onConsumed = vi.fn();
    const view = render(
      <VisualizationPage
        stageRequest={{ stageId: "export", nonce: 3 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    expect(
      screen.getByRole("button", { name: "7 · Export" }),
    ).toHaveAttribute("aria-current", "step");
    // a second request with the same stage id but a new nonce re-routes
    // (the user navigated away in between; the pair re-consumes)
    view.rerender(
      <VisualizationPage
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
