import { beforeEach, describe, expect, it, vi } from "vitest";

const apiMocks = vi.hoisted(() => ({ post: vi.fn() }));

vi.mock("@/services/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/client")>();
  return { ...actual, api: { ...actual.api, post: apiMocks.post } };
});

import { advancedValidationApi } from "@/services/ml/advancedValidation";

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

  it("rejects malformed non-object responses", async () => {
    apiMocks.post.mockResolvedValueOnce([{ run_id: "bad" }]);
    await expect(advancedValidationApi.nested(REQUEST)).rejects.toThrow(
      /invalid result object/i,
    );
  });
});
