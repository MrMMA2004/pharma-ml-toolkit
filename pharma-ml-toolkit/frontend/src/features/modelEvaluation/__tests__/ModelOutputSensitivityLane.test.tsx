import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ModelOutputSensitivityLane } from "@/features/modelEvaluation/ModelOutputSensitivityLane";
import type { DatasetView } from "@/services/datasets/client";
import type { FeaturePermutationResult, TrainedModelView } from "@/services/ml/client";

const permutation = vi.hoisted(() => vi.fn());
vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    mlApi: { ...actual.mlApi, featurePermutation: permutation },
  };
});

const DATASET: DatasetView = {
  dataset_id: "ds-train",
  name: "training.csv",
  source_filename: "training.csv",
  size_bytes: 100,
  shape: [40, 4],
  columns: ["x1", "x2", "x3", "y"],
  target: "y",
  task: "regression",
  n_features: 3,
  feature_names: ["x1", "x2", "x3"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: [],
  summary: {},
  created_at: "2026-12-01T00:00:00Z",
};

const INDEPENDENT_DATASET: DatasetView = {
  ...DATASET,
  dataset_id: "ds-independent",
  name: "independent.csv",
  source_filename: "independent.csv",
};

const MODEL: TrainedModelView = {
  model_id: "mdl-1",
  name: "DeepMLPRegressor",
  task: "regression",
  dataset_id: "ds-train",
  target: "y",
  features: ["x1", "x2", "x3"],
  n_train_rows: 40,
  best_params: {},
  cv_scores: null,
  cv_mean: null,
  cv_std: null,
  fit_seconds: 1,
  created_at: "2026-12-01T00:00:00Z",
};

const RESULT: FeaturePermutationResult = {
  model_id: "mdl-1",
  model_name: "DeepMLPRegressor",
  task: "regression",
  dataset_id: "ds-train",
  dataset_name: "training.csv",
  n_rows_available: 40,
  n_rows_sampled: 32,
  n_rows_complete: 31,
  n_rows_skipped: 1,
  n_samples: 31,
  n_features_total: 3,
  n_features_probed: 3,
  feature_columns: ["x1", "x2", "x3"],
  n_repeats: 5,
  seed: 42,
  output_index: 0,
  output_label: null,
  score_kind: "mean_prediction",
  ranking: [
    { feature: "x1", mean_output_drop: 0.6, absolute_mean_output_change: 0.6 },
    { feature: "x2", mean_output_drop: -0.2, absolute_mean_output_change: 0.2 },
    { feature: "x3", mean_output_drop: 0.05, absolute_mean_output_change: 0.05 },
  ],
  method: "feature_permutation",
  method_note: "feature permutation: 3 of 3 features, 5 repeats over 31 rows, seed=42",
  interpretation_note: "not a predictive-performance metric or causal effect",
};

beforeEach(() => {
  vi.clearAllMocks();
  permutation.mockResolvedValue(RESULT);
});

describe("shared model-output sensitivity lane", () => {
  it("uses the trained model feature contract and renders signed sensitivities", async () => {
    const onResult = vi.fn();
    render(
      <ModelOutputSensitivityLane
        model={MODEL}
        datasets={[DATASET, INDEPENDENT_DATASET]}
        onResult={onResult}
      />,
    );

    expect(await screen.findByText(/Prediction Output Sensitivity/)).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Sensitivity dataset" })).toHaveValue("ds-train");
    expect(screen.getByRole("checkbox", { name: "Probe feature: x1" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Probe feature: x3" })).toBeChecked();
    expect(screen.getByText(/not an accuracy metric, not a causal effect/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Run permutation sensitivity" }));
    await waitFor(() => expect(permutation).toHaveBeenCalledTimes(1));
    expect(permutation).toHaveBeenCalledWith({
      modelId: "mdl-1",
      datasetId: "ds-train",
      featureColumns: ["x1", "x2", "x3"],
      maxRows: 128,
      nRepeats: 5,
      seed: 42,
      outputIndex: 0,
    });
    expect(await screen.findByRole("table", { name: "Feature permutation output sensitivity" })).toBeInTheDocument();
    expect(within(screen.getByRole("table", { name: "Feature permutation output sensitivity" })).getByText("x1")).toBeInTheDocument();
    expect(screen.getByText("-0.20000")).toBeInTheDocument();
    await waitFor(() =>
      expect(onResult).toHaveBeenLastCalledWith(
        expect.objectContaining({
          title: "Prediction output sensitivity",
          rows: expect.arrayContaining([
            expect.objectContaining({
              kind: "feature_output_sensitivity",
              feature: "x1",
              mean_output_drop: 0.6,
            }),
          ]),
        }),
      ),
    );
  });

  it("requires an explicit feature subset for models wider than 64 inputs", async () => {
    const features = Array.from({ length: 65 }, (_, index) => `descriptor_${index}`);
    const wideModel: TrainedModelView = {
      ...MODEL,
      features,
    };
    const wideDataset: DatasetView = {
      ...DATASET,
      shape: [40, 66],
      columns: [...features, "y"],
      feature_names: features,
      n_features: 65,
    };

    render(
      <ModelOutputSensitivityLane
        model={wideModel}
        datasets={[wideDataset]}
      />,
    );

    expect(await screen.findByText(/more than 64 inputs/)).toBeInTheDocument();
    const runButton = screen.getByRole("button", { name: "Run permutation sensitivity" });
    expect(runButton).toBeDisabled();
    fireEvent.change(screen.getByRole("textbox", { name: "Filter sensitivity features" }), {
      target: { value: "descriptor_64" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "Probe feature: descriptor_64" }));
    expect(runButton).toBeEnabled();

    fireEvent.click(runButton);
    await waitFor(() => expect(permutation).toHaveBeenCalledTimes(1));
    expect(permutation.mock.calls[0]![0].featureColumns).toEqual(["descriptor_64"]);
  });

  it("shows a clear empty state if no registered dataset satisfies the model's input contract", () => {
    const incompatible: DatasetView = {
      ...DATASET,
      dataset_id: "bad-ds",
      name: "wrong-columns.csv",
      columns: ["different", "y"],
    };
    render(
      <ModelOutputSensitivityLane model={MODEL} datasets={[incompatible]} />,
    );
    expect(screen.getByText(/No registered dataset contains all 3 numeric ordered input features/)).toBeInTheDocument();
    expect(permutation).not.toHaveBeenCalled();
  });

  it("treats partial dataset registry views as incompatible instead of crashing", () => {
    const partialDataset = {
      ...DATASET,
      dataset_id: "partial-ds",
      name: "partial-registry-view.csv",
      columns: undefined,
      feature_names: undefined,
    } as unknown as DatasetView;

    render(
      <ModelOutputSensitivityLane
        model={MODEL}
        datasets={[partialDataset]}
      />,
    );

    expect(
      screen.getByText(/No registered dataset contains all 3 numeric ordered input features/),
    ).toBeInTheDocument();
    expect(permutation).not.toHaveBeenCalled();
  });

  it("uses classification probability output indices explicitly", async () => {
    const classifier: TrainedModelView = {
      ...MODEL,
      model_id: "mdl-cls",
      name: "DeepMLPClassifier",
      task: "classification",
      capabilities: {
        predict: true,
        predict_proba: true,
        decision_function: false,
      },
    };
    render(
      <ModelOutputSensitivityLane model={classifier} datasets={[DATASET]} />,
    );
    await screen.findByRole("spinbutton", { name: "Sensitivity output index" });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Sensitivity output index" }), {
      target: { value: "1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Run permutation sensitivity" }));
    await waitFor(() => expect(permutation).toHaveBeenCalledTimes(1));
    expect(permutation.mock.calls[0]![0].outputIndex).toBe(1);
  });
});
