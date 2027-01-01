import { beforeEach, describe, expect, it, vi } from "vitest";

const apiMocks = vi.hoisted(() => ({ post: vi.fn() }));

vi.mock("@/services/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/client")>();
  return { ...actual, api: { ...actual.api, post: apiMocks.post } };
});

import { advancedValidationApi } from "@/services/ml/advancedValidation";
import { parseMLNestedValidationResult } from "@/services/ml/client";

beforeEach(() => {
  vi.clearAllMocks();
});

const REQUEST = {
  dataset_id: "dataset-1",
  features: ["x1", "x2"],
  target: "pIC50",
  task: "regression" as const,
  outer_folds: 3,
  inner_folds: 2,
  group: "scaffold",
  seed: 42,
};

describe("advancedValidationApi.nested", () => {
  it("posts the current registered-dataset request and returns the nested result", async () => {
    const result = {
      dataset_id: "dataset-1",
      task: "regression",
      model: "ridge",
      metric: "mean_absolute_error",
      features: ["x1", "x2"],
      target: "pIC50",
      group: "scaffold",
      outer_folds: 3,
      inner_folds: 2,
      seed: 42,
      folds: [
        { fold: 1, train_rows: 48, test_rows: 24, mae: 0.21, selected_alpha: 1 },
        { fold: 2, train_rows: 48, test_rows: 24, mae: 0.19, selected_alpha: 10 },
        { fold: 3, train_rows: 48, test_rows: 24, mae: 0.22, selected_alpha: 0.1 },
      ],
      mean_mae: 0.2067,
      limitations: "Estimates a fixed tuning procedure only.",
    };
    apiMocks.post.mockResolvedValueOnce(result);

    const answer = await advancedValidationApi.nested(REQUEST);

    expect(apiMocks.post).toHaveBeenCalledWith(
      "/api/v1/ml/advanced-validation/nested",
      REQUEST,
    );
    expect(answer).toEqual(result);
    expect(answer["limitations"]).toContain("fixed tuning procedure");
  });

  it("parses logistic balanced accuracy and fails closed on malformed scores", () => {
    const source = {
      dataset_id: "dataset-2",
      task: "classification",
      model: "logistic_regression",
      metric: "balanced_accuracy",
      features: ["morgan_1"],
      target: "class",
      group: null,
      outer_folds: 2,
      inner_folds: 3,
      seed: 7,
      folds: [
        { fold: 1, train_rows: 48, test_rows: 24, balanced_accuracy: 0.8, selected_C: 1 },
        { fold: 2, train_rows: 48, test_rows: 24, balanced_accuracy: 0.75, selected_C: 1 },
      ],
      mean_balanced_accuracy: 0.775,
      limitations: "Group choice remains the user's responsibility.",
    };
    expect(parseMLNestedValidationResult(source).metric_name).toBe("balanced_accuracy");
    expect(() => parseMLNestedValidationResult({
      ...source,
      folds: [
        { fold: 1, train_rows: 48, test_rows: 24, balanced_accuracy: Number.NaN },
        { fold: 2, train_rows: 48, test_rows: 24, balanced_accuracy: 0.7, selected_C: 1 },
      ],
    })).toThrow(/finite outer-fold metric/i);
  });

  it("rejects malformed non-object responses", async () => {
    apiMocks.post.mockResolvedValueOnce([{ run_id: "bad" }]);
    await expect(advancedValidationApi.nested(REQUEST)).rejects.toThrow(
      /invalid result object/i,
    );
  });
});
