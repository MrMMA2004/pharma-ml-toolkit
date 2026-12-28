import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { DatasetView } from "@/services/datasets/client";
import type { MultitaskAnalyzeResponse } from "@/services/ml/client";
import { MultiTaskLearningLane } from "@/features/ml/MultiTaskLearningLane";

const apiMocks = vi.hoisted(() => ({
  multitaskAnalyze: vi.fn(),
}));

vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    mlApi: {
      ...actual.mlApi,
      multitaskAnalyze: apiMocks.multitaskAnalyze,
    },
  };
});

const DATASET: DatasetView = {
  dataset_id: "ds-multitask",
  name: "sparse-endpoints.csv",
  source_filename: "sparse-endpoints.csv",
  size_bytes: 4096,
  shape: [60, 4],
  columns: ["x1", "x2", "tox", "sol"],
  target: "tox",
  task: "regression",
  n_features: 2,
  feature_names: ["x1", "x2"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: [],
  summary: {},
  created_at: "2026-12-28T00:00:00Z",
};

const RESULT: MultitaskAnalyzeResponse = {
  mode: "sync",
  schema: "pharmaml-multitask/1",
  dataset_id: "ds-multitask",
  n_rows: 60,
  features: ["x1"],
  feature_columns: ["x1"],
  tasks: ["tox", "sol"],
  task_types: { tox: "regression", sol: "classification" },
  split: {
    test_size: 0.25,
    random_state: 42,
    n_rows_train: 45,
    n_rows_test: 15,
  },
  mask: {
    schema: "pharmaml-multitask/1",
    n_rows: 60,
    n_tasks: 2,
    n_labeled_total: 105,
    n_missing_total: 15,
    n_rows_complete: 45,
    n_rows_any: 60,
    n_rows_none: 0,
    per_task: [
      { task: "tox", n_labeled: 60, n_missing: 0, label_rate: 1 },
      { task: "sol", n_labeled: 45, n_missing: 15, label_rate: 0.75 },
    ],
  },
  per_task: [
    {
      task: "tox",
      task_type: "regression",
      model: "Ridge",
      n_train_labeled: 45,
      n_train_missing: 0,
      n_test_labeled: 15,
      n_test_missing: 0,
      metrics: { r2: 0.82, rmse: 0.21, mae: 0.14 },
    },
    {
      task: "sol",
      task_type: "classification",
      model: "LogisticRegression",
      n_train_labeled: 45,
      n_train_missing: 0,
      n_test_labeled: 0,
      n_test_missing: 15,
      metrics: { roc_auc: null, accuracy: null, f1: null },
    },
  ],
  notes: [
    "Missing labels are never imputed.",
    "Each task is trained independently.",
  ],
  engine: "pharmaml.ml.multitask",
};

describe("MultiTaskLearningLane", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMocks.multitaskAnalyze.mockReset().mockResolvedValue(RESULT);
  });

  it("submits selected features and task types, then renders honest mask metrics", async () => {
    const user = userEvent.setup();
    render(<MultiTaskLearningLane datasets={[DATASET]} />);

    await user.click(screen.getByRole("checkbox", { name: "Feature: x1" }));
    await user.click(screen.getByRole("checkbox", { name: "Task: tox" }));
    await user.click(screen.getByRole("checkbox", { name: "Task: sol" }));
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Task type: sol" }),
      "classification",
    );
    await user.click(
      screen.getByRole("button", { name: "Analyze masked-label tasks" }),
    );

    await waitFor(() => {
      expect(apiMocks.multitaskAnalyze).toHaveBeenCalledWith({
        dataset_id: "ds-multitask",
        feature_columns: ["x1"],
        task_columns: ["tox", "sol"],
        task_types: { tox: "regression", sol: "classification" },
        test_size: 0.25,
        random_state: 42,
      });
    });

    expect(await screen.findByText("Masked-label summary")).toBeInTheDocument();
    expect(screen.getByText(/15 missing labels/)).toBeInTheDocument();
    expect(screen.getByText("0.8200")).toBeInTheDocument();
    expect(
      screen.getByText("No labelled test rows — metrics not computed."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/not evidence of cross-task label transfer/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Multi-task analysis result" }),
    ).toBeInTheDocument();
  });

  it("keeps the run disabled until the minimum feature and task selection is met", () => {
    render(<MultiTaskLearningLane datasets={[DATASET]} />);
    expect(
      screen.getByRole("button", { name: "Analyze masked-label tasks" }),
    ).toBeDisabled();
    expect(apiMocks.multitaskAnalyze).not.toHaveBeenCalled();
  });

  it("shows a backend refusal without pretending an analysis succeeded", async () => {
    const user = userEvent.setup();
    apiMocks.multitaskAnalyze.mockRejectedValueOnce(
      new Error("422: task columns must contain numeric labels"),
    );
    render(<MultiTaskLearningLane datasets={[DATASET]} />);

    await user.click(screen.getByRole("checkbox", { name: "Feature: x1" }));
    await user.click(screen.getByRole("checkbox", { name: "Task: tox" }));
    await user.click(screen.getByRole("checkbox", { name: "Task: sol" }));
    await user.click(
      screen.getByRole("button", { name: "Analyze masked-label tasks" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "422: task columns must contain numeric labels",
    );
    expect(
      screen.queryByRole("region", { name: "Multi-task analysis result" }),
    ).not.toBeInTheDocument();
  });

  it("shows an import prompt when there is no live dataset", () => {
    render(<MultiTaskLearningLane datasets={[]} />);
    expect(
      screen.getByText(/Import a dataset with at least one numeric feature/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Analyze masked-label tasks" }),
    ).not.toBeInTheDocument();
  });
});
