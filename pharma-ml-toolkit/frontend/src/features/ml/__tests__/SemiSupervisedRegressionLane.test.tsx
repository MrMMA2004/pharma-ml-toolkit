import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { gotoStage, renderAtStage } from "./mlStageNav";

/**
 * part26 R21 — the semi-supervised REGRESSION card (the stage-18 twin
 * of the classification card) as a component-level user flow over the
 * real page mount:
 *
 *   the mirror gate — a classification dataset renders the honest
 *                     refusal (the lane fits CONTINUOUS targets only)
 *                     and never fires a request the backend would 422;
 *   the round trip  — over a regression dataset the knobs become the
 *                     honest request (ensemble-agreement
 *                     self-training, marker-native unlabeled pool, the
 *                     seeded reproducibility knobs) and the answer
 *                     renders the per-iteration pseudo-label audit +
 *                     the mandated supervised-baseline comparison
 *                     (MAE/RMSE/R2 for BOTH models on the same
 *                     holdout);
 *   the honest verdict — an out-of-range mask_fraction is refused
 *                     client-side, the request never fires.
 */

const datasetsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  view: vi.fn(),
  column: vi.fn(),
}));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: {
    list: datasetsMocks.list,
    view: datasetsMocks.view,
    column: datasetsMocks.column,
  },
}));

const mlMocks = vi.hoisted(() => ({
  trained: vi.fn(),
  trainedView: vi.fn(),
  catalog: vi.fn(),
  train: vi.fn(),
  admetEndpoints: vi.fn(),
  dtaRegistry: vi.fn(),
  semiSupervisedRegressionTrain: vi.fn(),
}));
vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    mlApi: {
      ...actual.mlApi,
      trained: mlMocks.trained,
      trainedView: mlMocks.trainedView,
      catalog: mlMocks.catalog,
      train: mlMocks.train,
      admetEndpoints: mlMocks.admetEndpoints,
      dtaRegistry: mlMocks.dtaRegistry,
      semiSupervisedRegressionTrain:
        mlMocks.semiSupervisedRegressionTrain,
    },
  };
});

vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: vi.fn() },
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
  PlotlyFigure: () => <div data-testid="plotly-stub" />,
}));

const REGRESSION_DATASET: DatasetView = {
  dataset_id: "ds-ssr",
  name: "ssr-fixture.csv",
  source_filename: "ssr-fixture.csv",
  size_bytes: 640,
  shape: [60, 3],
  columns: ["smiles", "x", "y"],
  target: "y",
  task: "regression",
  n_features: 1,
  feature_names: ["x"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: ["smiles"],
  summary: {},
  created_at: "2026-12-06T00:00:00Z",
};

const CLASSIFICATION_DATASET: DatasetView = {
  ...REGRESSION_DATASET,
  dataset_id: "ds-ssc",
  name: "ssc-fixture.csv",
  source_filename: "ssc-fixture.csv",
  target: "cls",
  task: "classification",
  classes: ["A", "B"],
  class_counts: { A: 30, B: 30 },
};

const SSR_VIEW = {
  method: "ensemble_self_training_regression",
  params: { ensemble_size: 5, accept_quantile: 0.5 },
  datasetId: "ds-ssr",
  target: "y",
  nLabeledStart: 40,
  nLabeledEnd: 47,
  nPseudoLabeled: 7,
  stoppingReason: "max-iterations",
  fitSeconds: 0.312,
  iterations: [
    {
      iteration: 1,
      nCandidateUnlabeled: 30,
      nAccepted: 4,
      nRejected: 26,
      meanUncertainty: 0.412,
      acceptThreshold: 0.5,
      pseudoValues: [1.1, 2.2, 3.3, 4.4],
      uncertainties: [0.1, 0.2, 0.3, 0.4],
    },
    {
      iteration: 2,
      nCandidateUnlabeled: 26,
      nAccepted: 3,
      nRejected: 23,
      meanUncertainty: 0.388,
      acceptThreshold: 0.5,
      pseudoValues: [5.5, 6.6, 7.7],
      uncertainties: [0.15, 0.25, 0.35],
    },
  ],
  baselineComparison: {
    holdoutSize: 12,
    supervised: { mae: 0.9123, rmse: 1.2101, r2: 0.7941 },
    semiSupervised: { mae: 0.8034, rmse: 1.1022, r2: 0.8412 },
  },
  modelId: "mdl-ssr-1",
  predictUrl: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockResolvedValue({
    datasets: [REGRESSION_DATASET, CLASSIFICATION_DATASET],
  });
  datasetsMocks.view.mockImplementation(
    async (datasetId: string) =>
      datasetId === "ds-ssr" ? REGRESSION_DATASET : CLASSIFICATION_DATASET,
  );
  datasetsMocks.column.mockResolvedValue({
    column: "x",
    dtype: "float64",
    n_rows: 60,
    returned: 60,
    truncated: false,
    values: Array.from({ length: 60 }, (_, i) => i),
  });
  mlMocks.trained.mockResolvedValue({ models: [] });
  mlMocks.trainedView.mockResolvedValue(null);
  mlMocks.catalog.mockResolvedValue({ models: [] });
  mlMocks.admetEndpoints.mockResolvedValue({
    endpoints: [],
    categories: [],
    radial_axes: [],
    low_confidence_endpoints: [],
    provenance: {
      backend: "pharmaml.ml.admet",
      source: "",
      n_endpoints: 0,
      n_learned_endpoints: 0,
      shipped_ensembles: 0,
      shipped_ensembles_note: "",
      low_performance_threshold: 0.6,
      disclaimer: "",
    },
    score_url: "",
    note: "",
  });
  mlMocks.dtaRegistry.mockResolvedValue({
    alphabets: {
      protein: {
        n_symbols: 25,
        padding_code: 0,
        symbols: { A: 1 },
        encoding: "1-based labels",
        source: "",
      },
      smiles_isomeric: {
        n_symbols: 64,
        padding_code: 0,
        symbols: { C: 42 },
        encoding: "encoded as-is",
        source: "",
      },
      smiles_canonical: {
        n_symbols: 62,
        padding_code: 0,
        symbols: { "#": 1 },
        encoding: "the 62-symbol canonical set",
        source: "",
      },
    },
    amino_acids: Array.from("ACDEFGHIKLMNPQRSTVWY"),
    protein_features: { kind: "one-hot", width: 25 },
    ligand_features: {
      family: "ecfp",
      n_bits: 2048,
      source: "",
    },
    paired_width: { base: 2071, with_dipeptides: 2472 },
    metrics: [{ name: "deepdta_rm2", description: "" }],
    demo_frame: { rows: 12, note: "" },
    provenance: {
      backend: "pharmaml.ml.dta",
      source: "",
      n_alphabets: 3,
      shipped_checkpoints: 0,
      shipped_checkpoints_note: "",
      disclaimer: "",
    },
    features_url: "/api/v1/dta/features",
    note: "",
  });
});

async function selectDataset(name: string): Promise<void> {
  const rows = await screen.findAllByText(name);
  await userEvent.click(rows[0]!);
  await waitFor(() => {
    expect(datasetsMocks.view).toHaveBeenCalled();
  });
}

describe("part26 R21 — the semi-supervised regression card", () => {
  it("refuses classification datasets by design — the mirror gate, never a doomed request", async () => {
    await renderAtStage("Select Dataset");
    await selectDataset("ssc-fixture.csv");
    // the semi-supervised cards render on their own stage
    await gotoStage("Semi-supervised Learning");

    expect(
      await screen.findByText(
        /The semi-supervised regression lane refuses classification datasets by design/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: /Train semi-supervised regression/,
      }),
    ).toBeNull();
    expect(mlMocks.semiSupervisedRegressionTrain).not.toHaveBeenCalled();
  });

  it("trains over the regression dataset and renders the audit + the baseline comparison", { timeout: 30000 }, async () => {
    await renderAtStage("Select Dataset");
    await selectDataset("ssr-fixture.csv");
    await gotoStage("Semi-supervised Learning");

    // the card arms over the regression dataset (the twin of the
    // classification card's gate)
    const runButton = await screen.findByRole("button", {
      name: /Train semi-supervised regression/,
    });
    expect(runButton).toBeEnabled();

    mlMocks.semiSupervisedRegressionTrain.mockResolvedValue({
      mode: "sync",
      semiSupervisedRegression: SSR_VIEW,
    });
    await userEvent.click(
      screen.getByRole("button", {
        name: /Train semi-supervised regression/,
      }),
    );

    await waitFor(() => {
      expect(mlMocks.semiSupervisedRegressionTrain).toHaveBeenCalledTimes(1);
    });
    const options = mlMocks.semiSupervisedRegressionTrain.mock
      .calls[0]![0] as Record<string, unknown>;
    // the honest request: the registered regression dataset, the
    // marker-native unlabeled pool (mask empty), the seeded knobs
    expect(options.datasetId).toBe("ds-ssr");
    expect(options.baseEstimator).toBeNull();
    expect(options.maskFraction).toBeNull();
    expect(options.ensembleSize).toBe(5);
    expect(options.acceptQuantile).toBe(0.5);
    expect(options.maxIter).toBe(5);
    expect(options.holdoutFraction).toBe(0.3);
    expect(options.randomState).toBe(42);
    expect(options.mode).toBe("sync");

    // the answer renders: the summary badges, the per-iteration audit,
    // and BOTH rows of the mandated baseline comparison
    expect(
      await screen.findByText(/labeled rows: 40 → 47 \(\+7 pseudo\)/),
    ).toBeInTheDocument();
    expect(screen.getByText(/stopping: max-iterations/)).toBeInTheDocument();
    expect(screen.getByText(/holdout: 12 rows/)).toBeInTheDocument();
    // iteration 1's audit row
    expect(screen.getByText("0.412")).toBeInTheDocument();
    expect(screen.getByText("0.388")).toBeInTheDocument();
    // the baseline comparison — both models on the same holdout
    expect(screen.getByText("supervised baseline")).toBeInTheDocument();
    expect(screen.getByText("semi-supervised")).toBeInTheDocument();
    expect(screen.getByText("0.9123")).toBeInTheDocument();
    expect(screen.getByText("0.8034")).toBeInTheDocument();
    expect(screen.getByText("0.7941")).toBeInTheDocument();
    expect(screen.getByText("0.8412")).toBeInTheDocument();
  });

  it("refuses an out-of-range mask_fraction client-side — the request never fires", { timeout: 30000 }, async () => {
    await renderAtStage("Select Dataset");
    await selectDataset("ssr-fixture.csv");
    await gotoStage("Semi-supervised Learning");

    await screen.findByRole("button", {
      name: /Train semi-supervised regression/,
    });
    await userEvent.type(
      screen.getByLabelText("the semi-supervised regression mask fraction"),
      "0.95",
    );
    await userEvent.click(
      screen.getByRole("button", {
        name: /Train semi-supervised regression/,
      }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(
          /mask_fraction must be a fraction in \[0\.05, 0\.9\]/,
        ),
      ).toBeInTheDocument();
    });
    expect(mlMocks.semiSupervisedRegressionTrain).not.toHaveBeenCalled();
  });
});
