import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DLPage } from "@/features/dl/DLPage";
import { en } from "@/services/i18n";
import type { DatasetView } from "@/services/datasets/client";

/**
 * part27 Phase 5 (r447) — the Deep Learning workspace rides the
 * shared WorkflowShell: this suite pins the shell mount (the boundary
 * banner, the fifteen-lane stage rail, the overviewExtra content that
 * must survive the migration) and the global-search stage-request
 * plumbing (the exact-section pair honored once, the retired r442
 * draft ids degrading to the Overview, the nonce re-fire) — the r446
 * MLPage pattern carried to the fourth migrated workspace.
 *
 * Services are mocked at the network boundary only; the page
 * component, its state machine, the shell and the DOM are real.
 */

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn(), view: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list, view: datasetsMocks.view },
}));

const dlMocks = vi.hoisted(() => ({
  networks: vi.fn(),
  train: vi.fn(),
}));
vi.mock("@/services/dl/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/dl/client")>();
  return {
    ...actual,
    dlApi: {
      ...actual.dlApi,
      networks: dlMocks.networks,
      train: dlMocks.train,
    },
  };
});

vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    mlApi: { ...actual.mlApi, predict: vi.fn() },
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
  name: "binary.csv",
  source_filename: "binary.csv",
  size_bytes: 512,
  shape: [24, 3],
  columns: ["x1", "x2"],
  target: "y",
  task: "classification",
  n_features: 2,
  feature_names: ["x1", "x2"],
  classes: [0, 1],
  class_counts: { "0": 12, "1": 12 },
  dropped_columns: [],
  categorical_columns: [],
  summary: {},
  created_at: "2026-11-28T00:00:00Z",
};

const NETWORK_CATALOG = {
  networks: [
    {
      network: "deep_mlp_classifier",
      class: "DeepMLPClassifier",
      module: "pharmaml.ml.neural",
      task: "classification",
      engine: "torch",
      defaults: { epochs: 120 },
      train_url: "/api/v1/dl/train",
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockResolvedValue(DATASET);
  dlMocks.networks.mockResolvedValue(NETWORK_CATALOG);
});

describe("the DL shell mount (part27 Phase 5, r447)", () => {
  it("renders the boundary banner, the stage rail, and the overview content that survives the migration", async () => {
    render(<DLPage />);

    // the research boundary banner rides the shell on every stage
    expect(screen.getByText(/Research modeling only/i)).toBeInTheDocument();
    expect(
      screen.getByText(/never use these outputs for clinical or regulatory decisions/i),
    ).toBeInTheDocument();

    // the stage rail: Overview + the fifteen number-prefixed lanes
    // (the first, a mid-sequence lane, the last numbered stage, and
    // the last annex)
    for (const label of [
      "Overview",
      "1 · Select Dataset",
      "8 · Monitor",
      "11 · Save Checkpoint / Export",
      "15 · Tabular autoencoder — the representation lane",
    ]) {
      expect(
        screen.getByRole("button", { name: label }),
      ).toBeInTheDocument();
    }

    // the registry cards render the trued stage vocabulary (the r442
    // draft's eight-stage fork is gone: Configure Model and Configure
    // Training as their own stages, Monitor, Visualize, and the four
    // annex lanes all carry cards now)
    expect(
      screen.getByRole("heading", { name: "Configure Model" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Monitor" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Visualize" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "GNN / MPNN — the graph lane" }),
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

    // the registry + the network catalog fetches fired on mount
    await waitFor(() => expect(datasetsMocks.list).toHaveBeenCalled());
    await waitFor(() => expect(dlMocks.networks).toHaveBeenCalled());
  });
});

describe("the global-search stage-request plumbing (part27 Phase 5, r447)", () => {
  it("routes a known stage id to that exact stage and consumes the request once", async () => {
    const onConsumed = vi.fn();
    render(
      <DLPage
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
      await screen.findAllByText("binary.csv"),
    ).not.toHaveLength(0);
    expect(onConsumed).toHaveBeenCalledTimes(1);
  });

  it("degrades a retired r442 draft id to the Overview — never a wrong-section jump", async () => {
    const onConsumed = vi.fn();
    render(
      <DLPage
        stageRequest={{ stageId: "architecture", nonce: 2 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    // the r442 draft registry carried "architecture" as its own stage
    // id; the r447 truing split it into "select-architecture" (and
    // split the draft's single "configure" into Configure Model +
    // Configure Training) — the retired id no longer routes anywhere,
    // so the Overview stands
    expect(
      screen.getByRole("button", { name: "Overview" }),
    ).toHaveAttribute("aria-current", "step");
    await waitFor(() => expect(onConsumed).toHaveBeenCalledTimes(1));
  });

  it("a null request is a no-op (no consumption, overview stands)", () => {
    const onConsumed = vi.fn();
    render(<DLPage stageRequest={null} onStageRequestConsumed={onConsumed} />);
    expect(
      screen.getByRole("button", { name: "Overview" }),
    ).toHaveAttribute("aria-current", "step");
    expect(onConsumed).not.toHaveBeenCalled();
  });

  it("repeated requests to the same stage re-fire through the nonce", async () => {
    const onConsumed = vi.fn();
    const view = render(
      <DLPage
        stageRequest={{ stageId: "save-checkpoint", nonce: 3 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    expect(
      screen.getByRole("button", { name: "11 · Save Checkpoint / Export" }),
    ).toHaveAttribute("aria-current", "step");
    // the checkpoint stage's own content renders (honestly disabled
    // until a trained network exists)
    expect(
      screen.getByRole("button", { name: /Save the checkpoint/i }),
    ).toBeDisabled();
    // a second request with the same stage id but a new nonce re-routes
    // (the user navigated away in between; the pair re-consumes)
    view.rerender(
      <DLPage
        stageRequest={{ stageId: "save-checkpoint", nonce: 4 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    expect(
      screen.getByRole("button", { name: "11 · Save Checkpoint / Export" }),
    ).toHaveAttribute("aria-current", "step");
    expect(onConsumed).toHaveBeenCalledTimes(2);
  });
});


describe("ML capability reuse in the tabular DL workflow", () => {
  it("exposes the leakage-aware ML feature selector after a tabular dataset is selected", async () => {
    render(
      <DLPage
        stageRequest={{ stageId: "select-dataset", nonce: 10 }}
        onStageRequestConsumed={vi.fn()}
      />,
    );

    await userEvent.click(await screen.findByText("binary.csv"));
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
    });
    await userEvent.click(
      screen.getByRole("button", { name: "3 · Preprocess" }),
    );

    expect(
      await screen.findByText(en.mlFeatureSelection.title),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/does not silently alter the registered dataset or the DL model's input columns/i),
    ).toBeInTheDocument();
  });
});


describe("shared model-evaluation capabilities in DL", () => {
  it("mounts the independent-data conformal evaluator in the Evaluate stage", async () => {
    render(
      <DLPage
        stageRequest={{ stageId: "evaluate-predictions", nonce: 11 }}
        onStageRequestConsumed={vi.fn()}
      />,
    );

    expect(
      await screen.findByText(en.mlExplainability.conformalTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.mlExplainability.conformalSelectFirstNote),
    ).toBeInTheDocument();
  });
});


describe("shared model-output sensitivity in DL", () => {
  it("mounts the reusable permutation-sensitivity lane in Evaluate", async () => {
    render(
      <DLPage
        stageRequest={{ stageId: "evaluate-predictions", nonce: 12 }}
        onStageRequestConsumed={vi.fn()}
      />,
    );

    expect(
      await screen.findByText(/Prediction Output Sensitivity — Feature Permutation/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Train or select a supervised tabular model to inspect its prediction sensitivity/i),
    ).toBeInTheDocument();
  });
});
