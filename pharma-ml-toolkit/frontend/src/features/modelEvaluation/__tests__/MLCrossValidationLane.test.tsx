import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MLCrossValidationLane } from "@/features/modelEvaluation/MLCrossValidationLane";
import type { DatasetView } from "@/services/datasets/client";
import {
  parseMLCrossValidationResult,
  type MLCrossValidationResult,
  type TrainedModelView,
} from "@/services/ml/client";

const { crossValidate, jobResult, cancelJob } = vi.hoisted(() => ({
  crossValidate: vi.fn(),
  jobResult: vi.fn(),
  cancelJob: vi.fn(),
}));

vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    mlApi: { ...actual.mlApi, crossValidate },
  };
});

vi.mock("@/services/jobs/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/jobs/client")>();
  return {
    ...actual,
    jobsApi: { ...actual.jobsApi, result: jobResult },
  };
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: (jobId: string | null) => ({
    snapshot:
      jobId === "job-ml-cv"
        ? {
            view: {
              state: "COMPLETED",
              result_ready: true,
              progress: 100,
              stage: "completed",
              error: null,
            },
          }
        : null,
    cancel: cancelJob,
    refresh: vi.fn(),
  }),
}));

const DATASET: DatasetView = {
  dataset_id: "ds-ml-cv",
  name: "qsar.csv",
  source_filename: "qsar.csv",
  size_bytes: 4096,
  shape: [72, 5],
  columns: ["x1", "x2", "batch", "smiles", "y"],
  target: "y",
  task: "classification",
  n_features: 2,
  feature_names: ["x1", "x2"],
  classes: [0, 1],
  class_counts: { "0": 36, "1": 36 },
  dropped_columns: ["batch", "smiles"],
  categorical_columns: [],
  summary: {},
  created_at: "2026-12-01T00:00:00Z",
};

const MODEL: TrainedModelView = {
  model_id: "mdl-ml-cv",
  name: "random_forest_classifier",
  task: "classification",
  dataset_id: "ds-ml-cv",
  target: "y",
  features: ["x1", "x2"],
  n_train_rows: 72,
  best_params: { n_estimators: 32, random_state: 42 },
  cv_scores: null,
  cv_mean: null,
  cv_std: null,
  fit_seconds: 1.2,
  created_at: "2026-12-01T00:00:00Z",
};

const RESULT: MLCrossValidationResult = {
  dataset_id: "ds-ml-cv",
  model: "random_forest_classifier",
  task: "classification",
  strategy: "stratified",
  folds: 3,
  seed: 42,
  metric_mean: { accuracy: 0.75, f1_macro: 0.74 },
  metric_std: { accuracy: 0.05, f1_macro: 0.06 },
  fold_results: [
    {
      fold: 1,
      seed: 42,
      train_rows: 48,
      validation_rows: 24,
      fit_seconds: 0.1,
      metrics: { accuracy: 0.7, f1_macro: 0.69 },
      training: { device_used: "cpu" },
    },
    {
      fold: 2,
      seed: 42,
      train_rows: 48,
      validation_rows: 24,
      fit_seconds: 0.1,
      metrics: { accuracy: 0.8, f1_macro: 0.79 },
      training: { device_used: "cpu" },
    },
    {
      fold: 3,
      seed: 42,
      train_rows: 48,
      validation_rows: 24,
      fit_seconds: 0.1,
      metrics: { accuracy: 0.75, f1_macro: 0.74 },
      training: { device_used: "cpu" },
    },
  ],
  protocol: {
    outer_validation_used_for_fitting_or_preprocessing: false,
    hyperparameter_policy: "fixed_across_folds_no_tuning",
    selection_warning: "Use nested CV for post-selection estimates.",
  },
};

describe("MLCrossValidationLane", () => {
  beforeEach(() => {
    crossValidate.mockReset();
    jobResult.mockReset();
    cancelJob.mockReset();
    crossValidate.mockResolvedValue({
      mode: "job",
      job: { job_id: "job-ml-cv" },
    });
    jobResult.mockResolvedValue({ result: RESULT });
  });

  it("submits the saved classical model configuration and relays fold results", async () => {
    const onResult = vi.fn();
    render(
      <MLCrossValidationLane
        model={MODEL}
        datasets={[DATASET]}
        onResult={onResult}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Run cross-validation" }),
    );

    await waitFor(() => {
      expect(crossValidate).toHaveBeenCalledWith({
        datasetId: "ds-ml-cv",
        model: "random_forest_classifier",
        modelParams: { n_estimators: 32, random_state: 42 },
        preprocess: true,
        folds: 5,
        strategy: "auto",
        groupColumn: null,
        smilesColumn: null,
        seed: 42,
        mode: "job",
      });
    });

    await screen.findByTestId("ml-cv-result");
    expect(jobResult).toHaveBeenCalledWith("job-ml-cv");
    expect(screen.getAllByText("0.75000").length).toBe(2);
    await waitFor(() => {
      expect(
        onResult.mock.calls.some((call) => {
          const payload = call[0];
          return (
            payload?.title === "ML cross-validation" &&
            payload.rows?.length === 4 &&
            payload.figures?.length === 2
          );
        }),
      ).toBe(true);
    });
  });

  it("requires a metadata group column before submitting grouped folds", async () => {
    render(
      <MLCrossValidationLane
        model={MODEL}
        datasets={[DATASET]}
      />,
    );
    fireEvent.change(screen.getByLabelText("ML CV strategy"), {
      target: { value: "group" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Run cross-validation" }),
    );
    expect(
      (await screen.findByRole("alert")).textContent,
    ).toContain("Select a metadata column for Group K-Fold.");
    expect(crossValidate).not.toHaveBeenCalled();
  });

  it("rejects a response that does not confirm outer-fold isolation", () => {
    expect(() =>
      parseMLCrossValidationResult({
        ...RESULT,
        protocol: {
          ...RESULT.protocol,
          outer_validation_used_for_fitting_or_preprocessing: true,
        },
      }),
    ).toThrow(/outer validation isolation was not confirmed/i);
  });
});
