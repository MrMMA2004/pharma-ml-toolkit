import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MultitaskPanel } from "@/features/datasets/MultitaskPanel";
import { ApiError, api } from "@/services/api/client";
import type { DatasetView } from "@/services/datasets/client";

/**
 * part35 follow-up — the multi-task panel contract: the real request
 * body to the multi-task route, the disabled state until one feature
 * and two task columns are chosen, the rendered answer, and the
 * engine's typed refusal shown verbatim in the alert.
 */

vi.mock("@/services/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/client")>();
  return { ...actual, api: { ...actual.api, post: vi.fn() } };
});

const DATASET: DatasetView = {
  dataset_id: "ds-mt",
  name: "multitask.csv",
  source_filename: "multitask.csv",
  size_bytes: 2048,
  shape: [30, 5],
  columns: ["x1", "x2", "y_a", "y_b", "y_c"],
  target: "y_a",
  task: "regression",
  n_features: 2,
  feature_names: ["x1", "x2"],
  classes: [],
  class_counts: {},
  dropped_columns: ["y_a", "y_b", "y_c"],
  categorical_columns: [],
  summary: {},
  created_at: "2026-12-28T00:00:00Z",
};

// the route's real answer shape: { dataset_id, result: {schema,
// features, tasks, per_task, ...}, engine } — the panel renders the
// schema line + the per_task table + the Download JSON button
const ANSWER = {
  dataset_id: "ds-mt",
  result: {
    schema: "pharmaml-multitask/1",
    features: ["x1", "x2"],
    tasks: ["y_a", "y_b"],
    task_types: { y_a: "regression", y_b: "regression" },
    n_rows: 30,
    split: { test_size: 0.25, random_state: 42, n_rows_train: 22, n_rows_test: 8 },
    mask: {
      schema: "pharmaml-multitask/1",
      per_task: [
        { task: "y_a", n_labeled: 22, n_missing: 8, label_rate: 0.7333 },
        { task: "y_b", n_labeled: 18, n_missing: 12, label_rate: 0.6 },
      ],
    },
    per_task: [
      {
        task: "y_a",
        task_type: "regression",
        model: "Ridge",
        n_train_labeled: 16,
        n_train_missing: 6,
        n_test_labeled: 6,
        n_test_missing: 2,
        metrics: { r2: 0.81, rmse: 0.4 },
      },
      {
        task: "y_b",
        task_type: "regression",
        model: "Ridge",
        n_train_labeled: 13,
        n_train_missing: 9,
        n_test_labeled: 5,
        n_test_missing: 3,
        metrics: { r2: 0.62, rmse: 0.7 },
      },
    ],
    notes: [],
  },
  engine: "pharmaml.ml.multitask",
};

// the ANALYZE route's flat answer (the r773 lane): the mask, the
// split and per_task ride the top level, never wrapped in `result`
const ANALYZE_ANSWER = {
  mode: "sync",
  schema: "pharmaml-multitask/1",
  features: ["x1", "x2"],
  tasks: ["y_a", "y_b"],
  task_types: { y_a: "regression", y_b: "regression" },
  n_rows: 30,
  dataset_id: "ds-mt",
  split: { test_size: 0.25, random_state: 42, n_rows_train: 22, n_rows_test: 8 },
  mask: {
    schema: "pharmaml-multitask/1",
    n_rows: 30,
    n_tasks: 2,
    n_rows_complete: 18,
    n_rows_any: 6,
    n_rows_none: 6,
    per_task: [
      { task: "y_a", n_labeled: 22, n_missing: 8, label_rate: 0.7333 },
      { task: "y_b", n_labeled: 18, n_missing: 12, label_rate: 0.6 },
    ],
  },
  per_task: [
    {
      task: "y_a",
      task_type: "regression",
      model: "Ridge",
      n_train_labeled: 16,
      n_train_missing: 6,
      n_test_labeled: 6,
      n_test_missing: 2,
      metrics: { r2: 0.81, rmse: 0.4 },
    },
    {
      task: "y_b",
      task_type: "regression",
      model: "Ridge",
      n_train_labeled: 13,
      n_train_missing: 9,
      n_test_labeled: 5,
      n_test_missing: 3,
      metrics: { r2: 0.62, rmse: 0.7 },
    },
  ],
  notes: ["one estimator per task on its own labelled rows"],
  engine: "pharmaml.ml.multitask",
};

function chooseFeaturesAndTasks() {
  fireEvent.click(screen.getByRole("checkbox", { name: "x1" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "x2" }));
  fireEvent.change(
    screen.getByLabelText(/Task columns/),
    { target: { value: "y_a, y_b" } },
  );
}

describe("MultitaskPanel (part35 follow-up)", () => {
  beforeEach(() => {
    vi.mocked(api.post).mockReset();
  });

  it("disables the run button until a feature and two task columns are chosen", () => {
    render(<MultitaskPanel datasets={[DATASET]} selectedId="ds-mt" />);
    const button = screen.getByRole("button", { name: "Train multi-task" });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: "x1" }));
    fireEvent.change(screen.getByLabelText(/Task columns/), {
      target: { value: "y_a" },
    });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Task columns/), {
      target: { value: "y_a, y_b" },
    });
    expect((button as HTMLButtonElement).disabled).toBe(false);
  });

  it("sends the real request body and renders the answer", async () => {
    vi.mocked(api.post).mockResolvedValue(ANSWER);
    render(<MultitaskPanel datasets={[DATASET]} selectedId="ds-mt" />);
    chooseFeaturesAndTasks();
    fireEvent.click(screen.getByRole("button", { name: "Train multi-task" }));
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith("/api/v1/ml/multitask/train", {
        dataset_id: "ds-mt",
        feature_columns: ["x1", "x2"],
        task_columns: ["y_a", "y_b"],
        task_types: undefined,
        test_size: 0.25,
        random_state: 42,
      });
    });
    await waitFor(() => {
      expect(screen.getByText(/pharmaml-multitask\/1/)).toBeTruthy();
    });
    // the per_task table renders the engine's rows (task, type, the
    // labelled counts, the metrics) from the wrapped `result` member
    expect(screen.getByText("y_a")).toBeTruthy();
    expect(screen.getByText("y_b")).toBeTruthy();
    expect(screen.getByText(/"r2":0.81/)).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Download JSON" }),
    ).toBeTruthy();
  });

  it("shows the engine's typed refusal verbatim", async () => {
    vi.mocked(api.post).mockRejectedValue(
      new ApiError(422, "task column 'y_b' is not numeric"),
    );
    render(<MultitaskPanel datasets={[DATASET]} selectedId="ds-mt" />);
    chooseFeaturesAndTasks();
    fireEvent.click(screen.getByRole("button", { name: "Train multi-task" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("API 422");
    expect(alert.textContent).toContain("task column 'y_b' is not numeric");
    expect(screen.queryByText(/pharmaml-multitask\/1/)).toBeNull();
  });

  it("shows the empty-registry note when no dataset exists", () => {
    render(<MultitaskPanel datasets={[]} selectedId={null} />);
    expect(screen.getByText("No datasets available.")).toBeTruthy();
  });

  // -- r776: the analyze lane (the r773-registered SPA panel) ---------

  it("sends the analyze request body and renders the label-mask verdict", async () => {
    vi.mocked(api.post).mockResolvedValue(ANALYZE_ANSWER);
    render(<MultitaskPanel datasets={[DATASET]} selectedId="ds-mt" />);
    chooseFeaturesAndTasks();
    fireEvent.click(
      screen.getByRole("button", { name: "Analyze masked labels" }),
    );
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith("/api/v1/ml/multitask/analyze", {
        dataset_id: "ds-mt",
        feature_columns: ["x1", "x2"],
        task_columns: ["y_a", "y_b"],
        task_types: undefined,
        test_size: 0.25,
        random_state: 42,
      });
    });
    const block = await screen.findByTestId("multitask-analyze");
    // the mask verdict renders: the row-coverage line, the per-task
    // labelled/missing/rate table
    expect(block.textContent).toContain("30");
    expect(block.textContent).toContain("18 / 6 / 6");
    expect(block.textContent).toContain("73.3%");
    expect(block.textContent).toContain("60.0%");
    // the split record renders the engine's own numbers
    expect(block.textContent).toContain("22 train / 8 test");
    // the per-task estimator table renders the metrics verbatim
    expect(block.textContent).toContain('"r2":0.81');
    // the engine notes render
    expect(block.textContent).toContain("one estimator per task");
    expect(
      screen.getByRole("button", { name: "Download JSON" }),
    ).toBeTruthy();
  });

  it("shows the analyze refusal verbatim without the verdict block", async () => {
    vi.mocked(api.post).mockRejectedValue(
      new ApiError(422, "columns ['x9'] are not in the dataset"),
    );
    render(<MultitaskPanel datasets={[DATASET]} selectedId="ds-mt" />);
    chooseFeaturesAndTasks();
    fireEvent.click(
      screen.getByRole("button", { name: "Analyze masked labels" }),
    );
    const alerts = await screen.findAllByRole("alert");
    expect(alerts.some((a) => a.textContent?.includes("API 422"))).toBe(true);
    expect(screen.queryByTestId("multitask-analyze")).toBeNull();
  });
});
