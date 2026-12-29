import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DLCrossValidationLane } from "@/features/modelEvaluation/DLCrossValidationLane";
import type { DatasetView } from "@/services/datasets/client";
import type { DLModelView, DLCrossValidationResult } from "@/services/dl/client";

const crossValidate = vi.hoisted(() => vi.fn());
vi.mock("@/services/dl/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/dl/client")>();
  return { ...actual, dlApi: { ...actual.dlApi, crossValidate } };
});
vi.mock("@/hooks/useJobTracking", () => ({
  useJob: () => ({ snapshot: null, cancel: vi.fn(), refresh: vi.fn() }),
}));

const DATASET: DatasetView = {
  dataset_id: "ds-cv",
  name: "qsar.csv",
  source_filename: "qsar.csv",
  size_bytes: 4096,
  shape: [72, 4],
  columns: ["x1", "x2", "batch", "y"],
  target: "y",
  task: "classification",
  n_features: 2,
  feature_names: ["x1", "x2"],
  classes: [0, 1],
  class_counts: { "0": 36, "1": 36 },
  dropped_columns: ["batch"],
  categorical_columns: [],
  summary: {},
  created_at: "2026-12-01T00:00:00Z",
};

const MODEL: DLModelView = {
  model_id: "mdl-cv",
  name: "deep_mlp_classifier",
  task: "classification",
  dataset_id: "ds-cv",
  target: "y",
  features: ["x1", "x2"],
  n_train_rows: 72,
  best_params: { network: "deep_mlp_classifier", hidden_layers: [8], epochs: 4 },
  cv_scores: null,
  cv_mean: null,
  cv_std: null,
  fit_seconds: 1.2,
  created_at: "2026-12-01T00:00:00Z",
  engine: "torch",
  predict_url: "/api/v1/ml/predict",
  training: null,
};

const RESULT: DLCrossValidationResult = {
  dataset_id: "ds-cv",
  network: "deep_mlp_classifier",
  task: "classification",
  strategy: "stratified",
  folds: 3,
  seed: 42,
  metric_mean: {
    accuracy: 0.85,
    balanced_accuracy: 0.84,
    precision_macro: 0.85,
    recall_macro: 0.84,
    f1_macro: 0.84,
  },
  metric_std: {
    accuracy: 0.02,
    balanced_accuracy: 0.02,
    precision_macro: 0.02,
    recall_macro: 0.02,
    f1_macro: 0.02,
  },
  fold_results: [
    {
      fold: 1,
      seed: 42,
      train_rows: 48,
      validation_rows: 24,
      fit_seconds: 1.1,
      metrics: { accuracy: 0.85, balanced_accuracy: 0.84, precision_macro: 0.85, recall_macro: 0.84, f1_macro: 0.84 },
      training: { device_used: "cpu", epochs_run: 4 },
    },
    {
      fold: 2,
      seed: 43,
      train_rows: 48,
      validation_rows: 24,
      fit_seconds: 1.2,
      metrics: { accuracy: 0.83, balanced_accuracy: 0.82, precision_macro: 0.83, recall_macro: 0.82, f1_macro: 0.82 },
      training: { device_used: "cpu", epochs_run: 4 },
    },
    {
      fold: 3,
      seed: 44,
      train_rows: 48,
      validation_rows: 24,
      fit_seconds: 1.0,
      metrics: { accuracy: 0.87, balanced_accuracy: 0.86, precision_macro: 0.87, recall_macro: 0.86, f1_macro: 0.86 },
      training: { device_used: "cpu", epochs_run: 3 },
    },
  ],
  protocol: {
    outer_validation_used_for_fitting_or_early_stopping: false,
    selection_warning: "Use nested CV for unbiased post-selection estimates.",
  },
};

describe("DLCrossValidationLane", () => {
  beforeEach(() => {
    crossValidate.mockReset();
  });

  it("submits a fixed tabular model configuration and exports fold results", async () => {
    crossValidate.mockResolvedValue({ mode: "sync", result: RESULT });
    const onResult = vi.fn();
    render(
      <DLCrossValidationLane
        model={MODEL}
        datasets={[DATASET]}
        onResult={onResult}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Run cross-validation" }));

    await waitFor(() => expect(crossValidate).toHaveBeenCalledTimes(1));
    expect(crossValidate).toHaveBeenCalledWith(
      expect.objectContaining({
        datasetId: "ds-cv",
        network: "deep_mlp_classifier",
        folds: 5,
        strategy: "auto",
        mode: "job",
      }),
    );
    expect(await screen.findByTestId("dl-cv-result")).toBeTruthy();
    expect(screen.getAllByText("0.85000").length).toBeGreaterThan(0);
    await waitFor(() =>
      expect(onResult).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "DL cross-validation",
          figures: expect.arrayContaining([
            expect.objectContaining({ id: "dl-cv-accuracy" }),
          ]),
          rows: expect.arrayContaining([
            expect.objectContaining({
              kind: "cross_validation_summary",
              accuracy: 0.85,
              sd_accuracy: 0.02,
              outer_validation_isolated: true,
            }),
            expect.objectContaining({
              kind: "cross_validation_fold",
              fold: 1,
              accuracy: 0.85,
              device_used: "cpu",
              epochs_run: 4,
            }),
          ]),
        }),
      ),
    );
  });

  it("requires a group metadata column for group CV", async () => {
    crossValidate.mockResolvedValue({ mode: "sync", result: RESULT });
    render(<DLCrossValidationLane model={MODEL} datasets={[DATASET]} />);
    fireEvent.change(screen.getByLabelText("CV strategy"), {
      target: { value: "group" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Run cross-validation" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(crossValidate).not.toHaveBeenCalled();
  });

  it("fails closed for models outside the supported tabular Torch family", () => {
    render(
      <DLCrossValidationLane
        model={{ ...MODEL, name: "gnn_graph_classifier" }}
        datasets={[DATASET]}
      />,
    );
    expect(
      screen.getByText(/available for DeepMLP, ResidualMLP and TabularTransformer/i),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Run cross-validation" }),
    ).toBeNull();
  });
});
