import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const apiMock = vi.hoisted(() => ({
  nested: vi.fn(),
  uncertainty: vi.fn(),
  probabilityCalibration: vi.fn(),
}));
const nestedJobsMock = vi.hoisted(() => ({
  list: vi.fn(),
  start: vi.fn(),
  status: vi.fn(),
  cancel: vi.fn(),
  resume: vi.fn(),
}));

vi.mock("@/services/ml/advancedValidation", () => ({
  advancedValidationApi: apiMock,
  nestedValidationJobsApi: nestedJobsMock,
}));

import { AdvancedValidationPanel } from "@/features/ml/AdvancedValidationPanel";
import type { DatasetView } from "@/services/datasets/client";

const DATASETS: readonly DatasetView[] = [
  {
    dataset_id: "ds-train",
    name: "train.csv",
    source_filename: "train.csv",
    size_bytes: 4096,
    shape: [60, 4],
    columns: ["sample_id", "x1", "x2", "response"],
    target: "response",
    task: "regression",
    n_features: 2,
    feature_names: ["x1", "x2"],
    classes: null,
    class_counts: null,
    dropped_columns: [],
    categorical_columns: ["sample_id"],
    summary: {},
    created_at: "2026-12-30T00:00:00Z",
  },
  {
    dataset_id: "ds-cal",
    name: "calibration.csv",
    source_filename: "calibration.csv",
    size_bytes: 2048,
    shape: [30, 4],
    columns: ["sample_id", "x1", "x2", "response"],
    target: "response",
    task: "regression",
    n_features: 2,
    feature_names: ["x1", "x2"],
    classes: null,
    class_counts: null,
    dropped_columns: [],
    categorical_columns: ["sample_id"],
    summary: {},
    created_at: "2026-12-30T00:00:00Z",
  },
  {
    dataset_id: "ds-test",
    name: "test.csv",
    source_filename: "test.csv",
    size_bytes: 2048,
    shape: [35, 4],
    columns: ["sample_id", "x1", "x2", "response"],
    target: "response",
    task: "regression",
    n_features: 2,
    feature_names: ["x1", "x2"],
    classes: null,
    class_counts: null,
    dropped_columns: [],
    categorical_columns: ["sample_id"],
    summary: {},
    created_at: "2026-12-30T00:00:00Z",
  },
];

const SELECTED = DATASETS[0] as DatasetView;

const NESTED_RESULT = {
  model: "ridge",
  metric: "mean_absolute_error",
  mean_mae: 0.14,
  outer_folds: 3,
  inner_folds: 2,
  folds: [
    { fold: 1, mae: 0.12, selected_alpha: 1.0 },
    { fold: 2, mae: 0.18, selected_alpha: 0.1 },
    { fold: 3, mae: 0.12, selected_alpha: 1.0 },
  ],
  limitations: "Nested CV estimates this fixed tuning procedure, not a final fitted model.",
};

const UNCERTAINTY_RESULT = {
  task: "regression",
  alpha: 0.1,
  n_train: 60,
  n_calibration: 30,
  n_test: 35,
  coverage: 0.914,
  mean_width: 0.84,
  radius: 0.42,
  execution: { model_persisted: false },
  partitions: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  nestedJobsMock.list.mockResolvedValue([]);
});

describe("AdvancedValidationPanel", () => {
  it("runs nested validation and publishes fold results for stage download", async () => {
    const user = userEvent.setup();
    const onResult = vi.fn();
    nestedJobsMock.start.mockResolvedValueOnce({
      run_id: "ncv-test-run",
      job_id: "job-test-run",
      state: "QUEUED",
      completed_folds: 0,
      total_folds: 3,
      request_hash: "test-request-hash",
    });
    nestedJobsMock.status.mockResolvedValueOnce({
      run_id: "ncv-test-run",
      state: "COMPLETED",
      completed_folds: 3,
      total_folds: 3,
      folds: NESTED_RESULT.folds,
      progress: { completed: 3, total: 3, percent: 100 },
      result: NESTED_RESULT,
    });

    render(
      <AdvancedValidationPanel
        datasets={DATASETS}
        selected={SELECTED}
        onResult={onResult}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Run analysis" }));

    await waitFor(() => {
      expect(nestedJobsMock.start).toHaveBeenCalledWith(
        expect.objectContaining({
          dataset_id: "ds-train",
          features: ["x1", "x2"],
          target: "response",
          task: "regression",
          outer_folds: 3,
          inner_folds: 3,
          seed: 42,
        }),
      );
    });
    expect(await screen.findByText("Analysis completed")).toBeInTheDocument();
    expect(onResult).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Nested validation",
        rows: expect.arrayContaining([
          expect.objectContaining({ section: "folds", fold: 1, mae: 0.12 }),
        ]),
        figures: expect.arrayContaining([
          expect.objectContaining({ id: "advanced-validation-nested-folds" }),
        ]),
      }),
    );
  });

  it("requires three distinct registered partitions before uncertainty analysis", async () => {
    const user = userEvent.setup();
    const onResult = vi.fn();
    render(
      <AdvancedValidationPanel
        datasets={DATASETS}
        selected={SELECTED}
        onResult={onResult}
      />,
    );

    await user.selectOptions(screen.getByLabelText("Analysis"), "uncertainty");
    await user.selectOptions(screen.getByLabelText("Training dataset"), "ds-train");
    await user.selectOptions(screen.getByLabelText("Calibration dataset"), "ds-cal");
    await user.selectOptions(screen.getByLabelText("Test dataset"), "ds-test");
    await user.clear(screen.getByLabelText("Leakage-unit key"));
    await user.type(screen.getByLabelText("Leakage-unit key"), "sample_id");
    apiMock.uncertainty.mockResolvedValueOnce(UNCERTAINTY_RESULT);

    await user.click(screen.getByRole("button", { name: "Run analysis" }));

    await waitFor(() => {
      expect(apiMock.uncertainty).toHaveBeenCalledWith(
        expect.objectContaining({
          train_dataset_id: "ds-train",
          calibration_dataset_id: "ds-cal",
          test_dataset_id: "ds-test",
          features: ["x1", "x2"],
          target: "response",
          key: "sample_id",
          task: "regression",
          alpha: 0.1,
        }),
      );
    });
    expect(await screen.findByText("Analysis completed")).toBeInTheDocument();
    expect(onResult).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Held-out conformal uncertainty",
        figures: expect.arrayContaining([
          expect.objectContaining({ id: "advanced-validation-conformal-coverage" }),
        ]),
      }),
    );
  });

  it("routes probability recalibration to its own endpoint and explains it is not conformal", async () => {
    const user = userEvent.setup();
    const onResult = vi.fn();
    apiMock.probabilityCalibration.mockResolvedValueOnce({
      task: "binary_probability_recalibration",
      positive_label: "active",
      uncalibrated: { binary_brier: 0.18, log_loss: 0.62 },
      recalibrated: { binary_brier: 0.12, log_loss: 0.41 },
      limitations: "This is not conformal calibration.",
      partitions: [],
    });
    render(
      <AdvancedValidationPanel
        datasets={DATASETS}
        selected={SELECTED}
        onResult={onResult}
      />,
    );

    await user.selectOptions(screen.getByLabelText("Analysis"), "probability-calibration");
    await user.selectOptions(screen.getByLabelText("Training dataset"), "ds-train");
    await user.selectOptions(screen.getByLabelText("Calibration dataset"), "ds-cal");
    await user.selectOptions(screen.getByLabelText("Test dataset"), "ds-test");
    await user.clear(screen.getByLabelText("Target"));
    await user.type(screen.getByLabelText("Target"), "label");
    await user.clear(screen.getByLabelText("Positive class label"));
    await user.type(screen.getByLabelText("Positive class label"), "active");
    await user.clear(screen.getByLabelText("Leakage-unit key"));
    await user.type(screen.getByLabelText("Leakage-unit key"), "compound_id");

    await user.click(screen.getByRole("button", { name: "Run analysis" }));

    await waitFor(() => {
      expect(apiMock.probabilityCalibration).toHaveBeenCalledWith(
        expect.objectContaining({
          train_dataset_id: "ds-train",
          calibration_dataset_id: "ds-cal",
          test_dataset_id: "ds-test",
          features: ["x1", "x2"],
          target: "label",
          key: "compound_id",
          positive_label: "active",
        }),
      );
    });
    expect(onResult).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Binary probability recalibration",
        figures: expect.arrayContaining([
          expect.objectContaining({ id: "advanced-validation-probability-calibration" }),
        ]),
      }),
    );
  });
});
