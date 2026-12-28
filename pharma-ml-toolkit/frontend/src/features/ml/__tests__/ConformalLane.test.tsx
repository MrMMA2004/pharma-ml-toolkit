import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en } from "@/services/i18n";
import { gotoStage, renderAtStage } from "./mlStageNav";

const datasetsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  view: vi.fn(),
  columns: vi.fn(),
}));
vi.mock("@/services/datasets/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/datasets/client")>();
  return {
    ...actual,
    datasetsApi: {
      ...actual.datasetsApi,
      list: datasetsMocks.list,
      view: datasetsMocks.view,
      columns: datasetsMocks.columns,
    },
  };
});

const conformalMocks = vi.hoisted(() => ({
  conformalRegression: vi.fn(),
  conformalClassification: vi.fn(),
}));
const mlMocks = vi.hoisted(() => ({
  trained: vi.fn(),
  trainedView: vi.fn(),
  catalog: vi.fn(),
  train: vi.fn(),
  admetEndpoints: vi.fn(),
  dtaRegistry: vi.fn(),
}));
vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/ml/client")>();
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
    },
    modelEvaluationApi: {
      ...actual.modelEvaluationApi,
      catalog: vi.fn().mockResolvedValue({ notes: [] }),
      conformalRegression: conformalMocks.conformalRegression,
      conformalClassification: conformalMocks.conformalClassification,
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

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: { readonly ariaLabel: string }) => (
    <div data-testid="plotly-stub" data-aria-label={props.ariaLabel} />
  ),
}));

const TRAINING_DATASET: DatasetView = {
  dataset_id: "ds-train",
  name: "training.csv",
  source_filename: "training.csv",
  size_bytes: 512,
  shape: [12, 3],
  columns: ["x", "y", "smiles"],
  target: "y",
  task: "regression",
  n_features: 1,
  feature_names: ["x"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: ["smiles"],
  summary: {},
  created_at: "2026-11-29T00:00:00Z",
};

const INDEPENDENT_DATASET: DatasetView = {
  ...TRAINING_DATASET,
  dataset_id: "ds-independent",
  name: "independent.csv",
  source_filename: "independent.csv",
  columns: ["x", "y"],
  shape: [12, 2],
};

const TRAINED = {
  model_id: "mdl-cf1",
  name: "ridge",
  task: "regression",
  dataset_id: "ds-train",
  target: "y",
  features: ["x"],
  n_train_rows: 12,
  best_params: {},
  cv_scores: [0.9, 0.91],
  cv_mean: 0.905,
  cv_std: 0.005,
  fit_seconds: 0.02,
  created_at: "2026-11-29T00:00:00Z",
};

const BATCH = {
  dataset_id: "ds-independent",
  dataset_name: "independent.csv",
  columns: [
    { name: "x", dtype: "float64", numeric: true, unit: null, non_null: 12 },
    { name: "y", dtype: "float64", numeric: true, unit: null, non_null: 12 },
  ],
  n_rows: 12,
  returned: 12,
  truncated: false,
  sampling_method: "none",
  row_index: Array.from({ length: 12 }, (_, index) => index),
  values: {
    x: Array.from({ length: 12 }, (_, index) => index + 1),
    y: Array.from({ length: 12 }, (_, index) => (index + 1) * 1.25),
  },
  null_masks: {
    x: Array.from({ length: 12 }, () => false),
    y: Array.from({ length: 12 }, () => false),
  },
};

const REGRESSION_RESULT = {
  alpha: 0.1,
  radius: 0.25,
  n_calibration: 8,
  rank: 7,
  mean_width: 0.5,
  feature_names: ["x"],
  intervals: [
    { prediction: 1.2, lower: 0.95, upper: 1.45 },
    { prediction: 2.4, lower: 2.15, upper: 2.65 },
    { prediction: 3.6, lower: 3.35, upper: 3.85 },
    { prediction: 4.8, lower: 4.55, upper: 5.05 },
  ],
  empirical: { n_test: 4, n_covered: 4, coverage: 1.0 },
  coverage_diagnostics: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockResolvedValue({
    datasets: [TRAINING_DATASET, INDEPENDENT_DATASET],
  });
  datasetsMocks.view.mockResolvedValue(TRAINING_DATASET);
  datasetsMocks.columns.mockResolvedValue(BATCH);
  mlMocks.trained.mockResolvedValue({ models: [TRAINED] });
  mlMocks.trainedView.mockResolvedValue(TRAINED);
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
      protein: { n_symbols: 25, padding_code: 0, symbols: { A: 1 }, encoding: "", source: "" },
      smiles_isomeric: { n_symbols: 64, padding_code: 0, symbols: { C: 42 }, encoding: "", source: "" },
      smiles_canonical: { n_symbols: 62, padding_code: 0, symbols: { "#": 1 }, encoding: "", source: "" },
    },
    amino_acids: Array.from("ACDEFGHIKLMNPQRSTVWY"),
    protein_features: {
      n_base: 23,
      base_columns: ["prot_length"],
      n_dipeptide_extras: 401,
      n_with_dipeptides: 424,
      note: "",
    },
    ligand_features: { family: "ecfp", n_bits: 2048, source: "" },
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
  conformalMocks.conformalRegression.mockResolvedValue(REGRESSION_RESULT);
  conformalMocks.conformalClassification.mockReset();
});

async function driveToConformalReady(independent = true) {
  datasetsMocks.list.mockResolvedValue({
    datasets: independent
      ? [TRAINING_DATASET, INDEPENDENT_DATASET]
      : [TRAINING_DATASET],
  });
  await renderAtStage("Select Dataset");
  const rows = await screen.findAllByText("training.csv");
  await userEvent.click(rows[0]!);
  await waitFor(() => expect(datasetsMocks.view).toHaveBeenCalled());

  await gotoStage("Compare");
  const trainedRows = await screen.findAllByText("mdl-cf1");
  await userEvent.click(trainedRows[0]!);
  await waitFor(() => expect(mlMocks.trainedView).toHaveBeenCalledWith("mdl-cf1"));
  await gotoStage("Explainability & Uncertainty");
}

describe("shared conformal evaluator in the Machine Learning workspace", () => {
  it("uses an independent dataset and disjoint seeded calibration/test rows", async () => {
    await driveToConformalReady();

    expect(
      await screen.findByText(en.mlExplainability.conformalDescription),
    ).toBeInTheDocument();

    expect(
      await screen.findByText(/Prediction Output Sensitivity — Feature Permutation/i),
    ).toBeInTheDocument();

    const datasetPicker = screen.getByRole("combobox", {
      name: en.mlExplainability.independentDatasetAria,
    });
    expect(within(datasetPicker).queryByRole("option", { name: /training.csv/ })).not.toBeInTheDocument();
    expect(within(datasetPicker).getByRole("option", { name: /independent.csv/ })).toBeInTheDocument();
    expect(datasetPicker).toHaveValue("ds-independent");
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: en.mlExplainability.targetColumnAria })).toHaveValue("y"),
    );

    expect(screen.getByRole("button", { name: en.mlExplainability.conformalButton })).toBeDisabled();
    await userEvent.clear(screen.getByRole("spinbutton", { name: en.mlExplainability.calibrationRowsAria }));
    await userEvent.type(screen.getByRole("spinbutton", { name: en.mlExplainability.calibrationRowsAria }), "8");
    await userEvent.clear(screen.getByRole("spinbutton", { name: en.mlExplainability.testRowsAria }));
    await userEvent.type(screen.getByRole("spinbutton", { name: en.mlExplainability.testRowsAria }), "4");
    await userEvent.click(
      screen.getByRole("checkbox", {
        name: en.mlExplainability.independenceAttestation,
      }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.mlExplainability.conformalButton }),
    );

    await waitFor(() => expect(conformalMocks.conformalRegression).toHaveBeenCalledTimes(1));
    expect(datasetsMocks.columns).toHaveBeenCalledWith(
      "ds-independent",
      ["x", "y"],
      { limit: 12, sampling: "evenly" },
    );

    const request = conformalMocks.conformalRegression.mock.calls[0]![0] as {
      modelId: string;
      xCal: number[][];
      xTest: number[][];
      yCal: number[];
      yTest: number[];
    };
    expect(request.modelId).toBe("mdl-cf1");
    expect(request.xCal).toHaveLength(8);
    expect(request.xTest).toHaveLength(4);
    expect(request.yCal).toHaveLength(8);
    expect(request.yTest).toHaveLength(4);
    const calibrationRows = new Set(request.xCal.map((row) => row[0]));
    expect(request.xTest.every((row) => !calibrationRows.has(row[0]))).toBe(true);
    expect(await screen.findByText(/empirical coverage \\(never the guarantee\\)/)).toBeInTheDocument();
  });

  it("does not offer or evaluate the model's training dataset as conformal data", async () => {
    await driveToConformalReady(false);

    expect(
      await screen.findByText(en.mlExplainability.noIndependentDatasetNote),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.mlExplainability.conformalButton }),
    ).not.toBeInTheDocument();
    expect(datasetsMocks.columns).not.toHaveBeenCalled();
    expect(conformalMocks.conformalRegression).not.toHaveBeenCalled();
  });
});
