import { beforeEach, describe, expect, it, vi } from "vitest";

const apiMocks = vi.hoisted(() => ({
  post: vi.fn(),
}));

vi.mock("@/services/api/client", () => ({
  api: {
    post: apiMocks.post,
  },
}));

import {
  mlApi,
  type MultitaskAnalyzeRequest,
} from "@/services/ml/client";

const REQUEST: MultitaskAnalyzeRequest = {
  dataset_id: "ds-1",
  feature_columns: ["x1", "x2"],
  task_columns: ["tox", "sol"],
  task_types: { tox: "regression", sol: "classification" },
  test_size: 0.25,
  random_state: 42,
};

const RESPONSE = {
  mode: "sync",
  schema: "pharmaml-multitask/1",
  dataset_id: "ds-1",
  n_rows: 20,
  features: ["x1", "x2"],
  feature_columns: ["x1", "x2"],
  tasks: ["tox", "sol"],
  task_types: { tox: "regression", sol: "classification" },
  split: {
    test_size: 0.25,
    random_state: 42,
    n_rows_train: 15,
    n_rows_test: 5,
  },
  mask: {
    schema: "pharmaml-multitask/1",
    n_rows: 20,
    n_tasks: 2,
    n_labeled_total: 32,
    n_missing_total: 8,
    n_rows_complete: 12,
    n_rows_any: 20,
    n_rows_none: 0,
    per_task: [
      { task: "tox", n_labeled: 20, n_missing: 0, label_rate: 1 },
      { task: "sol", n_labeled: 12, n_missing: 8, label_rate: 0.6 },
    ],
  },
  per_task: [
    {
      task: "tox",
      task_type: "regression",
      model: "Ridge",
      n_train_labeled: 15,
      n_train_missing: 0,
      n_test_labeled: 5,
      n_test_missing: 0,
      metrics: { r2: 0.8, rmse: 0.3, mae: 0.2 },
    },
    {
      task: "sol",
      task_type: "classification",
      model: "LogisticRegression",
      n_train_labeled: 8,
      n_train_missing: 7,
      n_test_labeled: 4,
      n_test_missing: 1,
      metrics: { roc_auc: null, accuracy: 0.75, f1: 0.7 },
    },
  ],
  notes: ["Missing labels are never imputed."],
  engine: "pharmaml.ml.multitask",
};

describe("mlApi.multitaskAnalyze", () => {
  beforeEach(() => {
    apiMocks.post.mockReset().mockResolvedValue(RESPONSE);
  });

  it("calls the registered route and narrows the masked-label result", async () => {
    const result = await mlApi.multitaskAnalyze(REQUEST);

    expect(apiMocks.post).toHaveBeenCalledWith(
      "/api/v1/ml/multitask/analyze",
      REQUEST,
    );
    expect(result.mask.per_task[1]?.n_missing).toBe(8);
    expect(result.per_task[1]?.metrics.roc_auc).toBeNull();
    expect(result.per_task[1]?.metrics.accuracy).toBe(0.75);
    expect(result.engine).toBe("pharmaml.ml.multitask");
  });

  it("rejects malformed or unexpected response envelopes", async () => {
    apiMocks.post.mockResolvedValueOnce({
      ...RESPONSE,
      schema: "future/unknown",
    });
    await expect(mlApi.multitaskAnalyze(REQUEST)).rejects.toThrow(
      /unexpected schema/,
    );
  });

  it("rejects a metric payload containing a numeric string", async () => {
    const hostile = JSON.parse(JSON.stringify(RESPONSE));
    hostile.per_task[0].metrics.rmse = "0.3";
    apiMocks.post.mockResolvedValueOnce(hostile);
    await expect(mlApi.multitaskAnalyze(REQUEST)).rejects.toThrow(
      /metrics.rmse must be a finite number or null/,
    );
  });
});
