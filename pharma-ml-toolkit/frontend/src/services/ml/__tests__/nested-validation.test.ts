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

describe("advancedValidationApi.nested", () => {
  it("posts the registered-dataset nested validation contract and returns the server result", async () => {
    const result = {
      run_id: "nested-run-1",
      dataset_id: "dataset-1",
      task: "regression",
      model: "ridge",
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

    const answer = await advancedValidationApi.nested({
      dataset_id: "dataset-1",
      model: "ridge",
      features: ["x1", "x2"],
      target: "pIC50",
      outer_folds: 3,
      inner_folds: 2,
      group: "scaffold",
      seed: 42,
    });

    expect(apiMocks.post).toHaveBeenCalledWith(
      "/api/v1/ml/advanced-validation/nested",
      {
        dataset_id: "dataset-1",
        model: "ridge",
        features: ["x1", "x2"],
        target: "pIC50",
        outer_folds: 3,
        inner_folds: 2,
        group: "scaffold",
        seed: 42,
      },
    );
    expect(answer).toEqual(result);
    expect(answer["limitations"]).toContain("fixed tuning procedure");
  });

  it("refuses a malformed non-object response", async () => {
    apiMocks.post.mockResolvedValueOnce([{"run_id":"bad"}]);
    await expect(
      advancedValidationApi.nested({
        dataset_id: "dataset-1",
        model: "ridge",
        features: ["x1"],
        target: "pIC50",
        outer_folds: 3,
        inner_folds: 2,
        group: null,
        seed: 7,
      }),
    ).rejects.toThrow(/invalid result object/i);
  });
});
