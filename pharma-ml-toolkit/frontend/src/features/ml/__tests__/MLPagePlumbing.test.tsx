import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MLPage } from "@/features/ml/MLPage";
import type { DatasetView } from "@/services/datasets/client";

/**
 * part27 Phase 5 (r446) — the Machine Learning workspace rides the
 * shared WorkflowShell: this suite pins the shell mount (the boundary
 * banner, the twenty-nine-lane stage rail, the overviewExtra content
 * that must survive the migration) and the global-search
 * stage-request plumbing (the exact-section pair honored once, the
 * retired r442 draft ids degrading to the Overview, the nonce
 * re-fire) — the r444 BacteriologyPage pattern carried to the third
 * migrated workspace.
 *
 * Services are mocked at the network boundary only; the page
 * component, its state machine, the shell and the DOM are real.
 */

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn(), view: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list, view: datasetsMocks.view },
}));

const mlMocks = vi.hoisted(() => ({
  trained: vi.fn(),
  catalog: vi.fn(),
}));
vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    mlApi: {
      ...actual.mlApi,
      trained: mlMocks.trained,
      catalog: mlMocks.catalog,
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

// keeps the plotly bundle out of this lane's render
vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: { readonly ariaLabel: string }) => (
    <div data-testid="plotly-stub" data-aria-label={props.ariaLabel} />
  ),
}));

const DATASET: DatasetView = {
  dataset_id: "ds-1",
  name: "scaffold-fixture.csv",
  source_filename: "scaffold-fixture.csv",
  size_bytes: 512,
  shape: [12, 4],
  columns: ["smiles", "grp", "x"],
  target: "y",
  task: "classification",
  n_features: 1,
  feature_names: ["x"],
  classes: [0, 1],
  class_counts: { "0": 6, "1": 6 },
  dropped_columns: [],
  categorical_columns: ["smiles", "grp"],
  summary: {},
  created_at: "2026-11-28T00:00:00Z",
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockResolvedValue(DATASET);
  mlMocks.trained.mockResolvedValue({ models: [] });
});

describe("the ML shell mount (part27 Phase 5, r446)", () => {
  it("renders the boundary banner, the stage rail, and the overview content that survives the migration", async () => {
    render(<MLPage />);

    // the research boundary banner rides the shell on every stage
    expect(screen.getByText(/Research modeling only/i)).toBeInTheDocument();
    expect(
      screen.getByText(/never use these outputs for clinical or regulatory decisions/i),
    ).toBeInTheDocument();

    // the stage rail: Overview + the twenty-nine number-prefixed lanes
    // (the first, a mid-sequence specialist lane, and the last annex)
    for (const label of [
      "Overview",
      "1 · Select Dataset",
      "12 · Drug–Target Interaction",
      "22 · Export",
      "29 · AD Method Catalog",
    ]) {
      expect(
        screen.getByRole("button", { name: label }),
      ).toBeInTheDocument();
    }

    // the registry cards render the trued stage vocabulary (the r442
    // draft's twelve-stage fork is gone: the combined Target & Features
    // lane, Compare, and the annex lanes all carry cards now)
    expect(
      screen.getByRole("heading", { name: "Target & Features" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Compare" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Reinforcement Learning" }),
    ).toBeInTheDocument();

    // the overviewExtra slot: the demo-data entry point + the page's
    // own honest-state orientation, verbatim from the pre-migration
    // header (dropping real overview content was never an option)
    expect(
      screen.getByRole("heading", { name: "Demo data" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/State, honestly:/i)).toBeInTheDocument();
    expect(
      screen.getByText(/No feature on this page is a claim that was not executed/i),
    ).toBeInTheDocument();

    // the registry fetch fired on mount
    await waitFor(() => expect(datasetsMocks.list).toHaveBeenCalled());
    await waitFor(() => expect(mlMocks.trained).toHaveBeenCalled());
  });
});

describe("the global-search stage-request plumbing (part27 Phase 5, r446)", () => {
  it("routes a known stage id to that exact stage and consumes the request once", async () => {
    const onConsumed = vi.fn();
    render(
      <MLPage
        stageRequest={{ stageId: "select-dataset", nonce: 1 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    // the Select Dataset stage is active: the nav button carries
    // aria-current and the stage's own content renders (the registry
    // row from the mocked list)
    expect(
      screen.getByRole("button", { name: "1 · Select Dataset" }),
    ).toHaveAttribute("aria-current", "step");
    expect(
      await screen.findAllByText("scaffold-fixture.csv"),
    ).not.toHaveLength(0);
    expect(onConsumed).toHaveBeenCalledTimes(1);
  });

  it("degrades a retired r442 draft id to the Overview — never a wrong-section jump", async () => {
    const onConsumed = vi.fn();
    render(
      <MLPage
        stageRequest={{ stageId: "target", nonce: 2 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    // the r442 draft registry carried "target" as its own stage id;
    // the r446 truing merged it into "target-features" — the retired
    // id no longer routes anywhere, so the Overview stands
    expect(
      screen.getByRole("button", { name: "Overview" }),
    ).toHaveAttribute("aria-current", "step");
    await waitFor(() => expect(onConsumed).toHaveBeenCalledTimes(1));
  });

  it("a null request is a no-op (no consumption, overview stands)", () => {
    const onConsumed = vi.fn();
    render(<MLPage stageRequest={null} onStageRequestConsumed={onConsumed} />);
    expect(
      screen.getByRole("button", { name: "Overview" }),
    ).toHaveAttribute("aria-current", "step");
    expect(onConsumed).not.toHaveBeenCalled();
  });

  it("repeated requests to the same stage re-fire through the nonce", async () => {
    const onConsumed = vi.fn();
    const view = render(
      <MLPage
        stageRequest={{ stageId: "export", nonce: 3 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    expect(
      screen.getByRole("button", { name: "22 · Export" }),
    ).toHaveAttribute("aria-current", "step");
    // the Export stage's own content renders (honestly disabled until
    // a predictions block exists)
    expect(
      screen.getByRole("button", { name: /Export the predictions/ }),
    ).toBeDisabled();
    // a second request with the same stage id but a new nonce re-routes
    // (the user navigated away in between; the pair re-consumes)
    view.rerender(
      <MLPage
        stageRequest={{ stageId: "export", nonce: 4 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    expect(
      screen.getByRole("button", { name: "22 · Export" }),
    ).toHaveAttribute("aria-current", "step");
    expect(onConsumed).toHaveBeenCalledTimes(2);
  });
});
