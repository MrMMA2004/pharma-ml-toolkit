import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ConformalEvaluationLane } from "@/features/modelEvaluation/ConformalEvaluationLane";
import { en } from "@/services/i18n";
import type { DatasetView } from "@/services/datasets/client";
import type { TrainedModelView } from "@/services/ml/client";

const mocks = vi.hoisted(() => ({
  columns: vi.fn(),
  catalog: vi.fn(),
  conformalRegression: vi.fn(),
  conformalClassification: vi.fn(),
}));

vi.mock("@/services/datasets/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/datasets/client")>();
  return {
    ...actual,
    datasetsApi: { ...actual.datasetsApi, columns: mocks.columns },
  };
});

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: { readonly ariaLabel: string }) => (
    <div data-testid="plotly-stub" data-aria-label={props.ariaLabel} />
  ),
}));

vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    modelEvaluationApi: {
      ...actual.modelEvaluationApi,
      catalog: mocks.catalog,
      conformalRegression: mocks.conformalRegression,
      conformalClassification: mocks.conformalClassification,
    },
  };
});

const TRAINING_DATASET: DatasetView = {
  dataset_id: "train-ds",
  name: "training.csv",
  source_filename: "training.csv",
  size_bytes: 100,
  shape: [6, 2],
  columns: ["x1", "y"],
  target: "y",
  task: "regression",
  n_features: 1,
  feature_names: ["x1"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: [],
  summary: {},
  created_at: "2026-12-01T00:00:00Z",
};

const INDEPENDENT_DATASET: DatasetView = {
  ...TRAINING_DATASET,
  dataset_id: "external-ds",
  name: "independent.csv",
  source_filename: "independent.csv",
};

const REGRESSION_MODEL: TrainedModelView = {
  model_id: "model-reg",
  name: "RandomForestRegressor",
  task: "regression",
  dataset_id: "train-ds",
  target: "y",
  features: ["x1"],
  n_train_rows: 6,
  best_params: {},
  cv_scores: null,
  cv_mean: null,
  cv_std: null,
  fit_seconds: 0.1,
  created_at: "2026-12-01T00:00:00Z",
};

const CLASSIFICATION_MODEL: TrainedModelView = {
  ...REGRESSION_MODEL,
  model_id: "model-cls",
  name: "RandomForestClassifier",
  task: "classification",
};

const BATCH = {
  dataset_id: "external-ds",
  dataset_name: "independent.csv",
  columns: [
    { name: "x1", dtype: "float64", numeric: true, unit: null, non_null: 6 },
    { name: "y", dtype: "float64", numeric: true, unit: null, non_null: 6 },
  ],
  n_rows: 6,
  returned: 6,
  truncated: false,
  sampling_method: "none",
  row_index: [0, 1, 2, 3, 4, 5],
  values: { x1: [1, 2, 3, 4, 5, 6], y: [10, 20, 30, 40, 50, 60] },
  null_masks: { x1: [false, false, false, false, false, false], y: [false, false, false, false, false, false] },
};

const REGRESSION_RESULT = {
  alpha: 0.1,
  radius: 1.25,
  n_calibration: 4,
  rank: 5,
  mean_width: 2.5,
  feature_names: ["x1"],
  intervals: [
    { prediction: 25, lower: 23.75, upper: 26.25 },
    { prediction: 35, lower: 33.75, upper: 36.25 },
  ],
  empirical: { n_test: 2, n_covered: 2, coverage: 1 },
  coverage_diagnostics: {
    mode: "scaffold",
    confidence: 0.95,
    overall: {
      group: "overall",
      n_test: 2,
      n_covered: 2,
      coverage: 1,
      lower: 0.34,
      upper: 1,
      mean_size: 2.5,
    },
    groups: [{
      group: "C1",
      n_test: 2,
      n_covered: 2,
      coverage: 1,
      lower: 0.34,
      upper: 1,
      mean_size: 2.5,
    }],
  },
};

const CLASSIFICATION_RESULT = {
  alpha: 0.1,
  conditional: "split",
  classes: ["active", "inactive"],
  n_calibration: 4,
  threshold: 0.2,
  class_thresholds: null,
  calibration_summary: null,
  sets: [
    { prediction_set: ["active"], set_size: 1, covered: true },
    { prediction_set: ["inactive"], set_size: 1, covered: true },
  ],
  empirical: { n_test: 2, n_covered: 2, coverage: 1, mean_set_size: 1 },
  per_class: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.columns.mockResolvedValue(BATCH);
  mocks.catalog.mockResolvedValue({ notes: [] });
  mocks.conformalRegression.mockResolvedValue(REGRESSION_RESULT);
  mocks.conformalClassification.mockResolvedValue(CLASSIFICATION_RESULT);
});

describe("shared conformal evaluation lane", () => {
  it("excludes the model's training dataset and uses disjoint rows from an independent dataset", async () => {
    const onResult = vi.fn();
    render(
      <ConformalEvaluationLane
        model={REGRESSION_MODEL}
        datasets={[TRAINING_DATASET, INDEPENDENT_DATASET]}
        onResult={onResult}
      />,
    );

    const datasetPicker = await screen.findByRole("combobox", {
      name: "Independent calibration dataset",
    });
    expect(within(datasetPicker).queryByRole("option", { name: /training.csv/ })).not.toBeInTheDocument();
    expect(within(datasetPicker).getByRole("option", { name: /independent.csv/ })).toBeInTheDocument();
    expect(datasetPicker).toHaveValue("external-ds");
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: "Conformal target column" })).toHaveValue("y"),
    );

    const confirmation = screen.getByRole("checkbox");
    fireEvent.click(confirmation);
    fireEvent.click(screen.getByRole("button", { name: en.mlExplainability.conformalButton }));

    await waitFor(() => expect(mocks.conformalRegression).toHaveBeenCalledTimes(1));
    expect(mocks.columns).toHaveBeenCalledWith(
      "external-ds",
      ["x1", "y"],
      { limit: 300, sampling: "evenly" },
    );

    const request = mocks.conformalRegression.mock.calls[0]![0] as {
      modelId: string;
      xCal: number[][];
      xTest: number[][];
    };
    expect(request.xCal).toHaveLength(4);
    expect(request.xTest).toHaveLength(2);
    const calibrationRows = new Set(request.xCal.map((row) => row[0]!));
    const testRows = request.xTest.map((row) => row[0]!);
    expect(testRows.every((row: number) => !calibrationRows.has(row))).toBe(true);
    expect(request.modelId).toBe("model-reg");
    expect(screen.getByText(/empirical coverage \(never the guarantee\)/)).toBeInTheDocument();
    expect(screen.getByRole("table", { name: en.mlExplainability.coverageTableAria })).toBeInTheDocument();
    expect(screen.getByText("C1")).toBeInTheDocument();
    await waitFor(() =>
      expect(onResult).toHaveBeenLastCalledWith(
        expect.objectContaining({
          title: "Conformal prediction and coverage evaluation",
          rows: expect.arrayContaining([
            expect.objectContaining({ kind: "conformal_regression" }),
            expect.objectContaining({ kind: "conformal_interval" }),
          ]),
          figures: expect.arrayContaining([
            expect.objectContaining({ id: "shared-conformal-intervals" }),
          ]),
        }),
      ),
    );
  });

  it("supports classification conformal sets through the same independent-data contract", async () => {
    const classificationBatch = {
      ...BATCH,
      columns: [
        BATCH.columns[0],
        { name: "y", dtype: "string", numeric: false, unit: null, non_null: 6 },
      ],
      values: {
        x1: [1, 2, 3, 4, 5, 6],
        y: ["active", "inactive", "active", "inactive", "active", "inactive"],
      },
    };
    mocks.columns.mockResolvedValue(classificationBatch);

    render(
      <ConformalEvaluationLane
        model={CLASSIFICATION_MODEL}
        datasets={[TRAINING_DATASET, INDEPENDENT_DATASET]}
      />,
    );
    await screen.findByRole("combobox", { name: "Independent calibration dataset" });
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: "Conformal target column" })).toHaveValue("y"),
    );
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: en.mlExplainability.conformalButton }));

    await waitFor(() => expect(mocks.conformalClassification).toHaveBeenCalledTimes(1));
    expect(mocks.conformalClassification.mock.calls[0]![0].modelId).toBe("model-cls");
    expect(screen.getByText(/mean set size/)).toBeInTheDocument();
  });

  it("requires the independence attestation before making a request", async () => {
    render(
      <ConformalEvaluationLane
        model={REGRESSION_MODEL}
        datasets={[TRAINING_DATASET, INDEPENDENT_DATASET]}
      />,
    );
    await screen.findByRole("combobox", { name: "Independent calibration dataset" });
    const runButton = screen.getByRole("button", { name: en.mlExplainability.conformalButton });
    expect(runButton).toBeDisabled();
    expect(mocks.columns).not.toHaveBeenCalled();
  });

  it("refuses to offer the model's training dataset as calibration data", () => {
    render(
      <ConformalEvaluationLane
        model={REGRESSION_MODEL}
        datasets={[TRAINING_DATASET]}
      />,
    );
    expect(screen.getByText(/No independent dataset is available/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: en.mlExplainability.conformalButton })).not.toBeInTheDocument();
  });
});
