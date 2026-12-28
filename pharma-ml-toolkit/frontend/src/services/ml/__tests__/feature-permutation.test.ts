import { beforeEach, describe, expect, it, vi } from "vitest";

const apiPost = vi.hoisted(() => vi.fn());

vi.mock("@/services/api/client", () => ({
  api: {
    get: vi.fn(),
    post: apiPost,
    delete: vi.fn(),
  },
}));

import {
  mlApi,
  parseFeaturePermutationResult,
} from "@/services/ml/client";

const RESULT = {
  sensitivity: {
    model_id: "mdl-1",
    model_name: "DeepMLPRegressor",
    task: "regression",
    dataset_id: "ds-2",
    dataset_name: "independent.csv",
    n_rows_available: 40,
    n_rows_sampled: 32,
    n_rows_complete: 31,
    n_rows_skipped: 1,
    n_samples: 31,
    n_features_total: 3,
    n_features_probed: 2,
    feature_columns: ["x1", "x3"],
    n_repeats: 3,
    seed: 7,
    output_index: 0,
    output_label: null,
    score_kind: "mean_prediction",
    ranking: [
      { feature: "x1", mean_output_drop: 0.5, absolute_mean_output_change: 0.5 },
      { feature: "x3", mean_output_drop: -0.1, absolute_mean_output_change: 0.1 },
    ],
    method: "feature_permutation",
    method_note: "feature permutation: 2 of 3 features, 3 repeats over 31 rows, seed=7",
    interpretation_note: "not a predictive-performance metric or causal effect",
  },
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("feature-permutation result parser", () => {
  it("strictly narrows the signed output-sensitivity result", () => {
    const parsed = parseFeaturePermutationResult(
      JSON.parse(JSON.stringify(RESULT)),
      "feature-permutation result",
    );
    expect(parsed.model_id).toBe("mdl-1");
    expect(parsed.task).toBe("regression");
    expect(parsed.feature_columns).toEqual(["x1", "x3"]);
    expect(parsed.ranking[0]?.mean_output_drop).toBe(0.5);
    expect(parsed.ranking[1]?.mean_output_drop).toBe(-0.1);
    expect(parsed.score_kind).toBe("mean_prediction");
    expect(parsed.n_rows_skipped).toBe(1);
    expect(parsed.n_rows_sampled).toBe(32);
  });

  it("rejects inconsistent row and feature counts", () => {
    const hostile = JSON.parse(JSON.stringify(RESULT));
    hostile.sensitivity.n_rows_skipped = 4;
    expect(() =>
      parseFeaturePermutationResult(hostile, "sensitivity"),
    ).toThrow(/inconsistent row, feature, or repeat counts/);
  });

  it("rejects rows whose absolute change does not match the signed value", () => {
    const hostile = JSON.parse(JSON.stringify(RESULT));
    hostile.sensitivity.ranking[0].absolute_mean_output_change = 0.4;
    expect(() =>
      parseFeaturePermutationResult(hostile, "sensitivity"),
    ).toThrow(/ranking\[0\] is malformed/);
  });

  it("rejects a ranking feature outside the requested feature set", () => {
    const hostile = JSON.parse(JSON.stringify(RESULT));
    hostile.sensitivity.ranking[0].feature = "not-selected";
    expect(() =>
      parseFeaturePermutationResult(hostile, "sensitivity"),
    ).toThrow(/ranking\[0\] is malformed/);
  });

  it("rejects a sample count larger than the source or mismatched sampled accounting", () => {
    const tooMany = JSON.parse(JSON.stringify(RESULT));
    tooMany.sensitivity.n_rows_sampled = 41;
    expect(() => parseFeaturePermutationResult(tooMany, "sensitivity")).toThrow(
      /inconsistent row, feature, or repeat counts/,
    );
    const inconsistent = JSON.parse(JSON.stringify(RESULT));
    inconsistent.sensitivity.n_rows_sampled = 33;
    expect(() => parseFeaturePermutationResult(inconsistent, "sensitivity")).toThrow(
      /inconsistent row, feature, or repeat counts/,
    );
  });

  it("requires probability output metadata for classification", () => {
    const hostile = JSON.parse(JSON.stringify(RESULT));
    hostile.sensitivity.task = "classification";
    expect(() =>
      parseFeaturePermutationResult(hostile, "sensitivity"),
    ).toThrow(/score_kind does not match/);
  });
});

describe("feature-permutation ML service", () => {
  it("sends the generated request DTO and parses the response", async () => {
    apiPost.mockResolvedValue(RESULT);
    const parsed = await mlApi.featurePermutation({
      modelId: "mdl-1",
      datasetId: "ds-2",
      featureColumns: ["x1", "x3"],
      maxRows: 32,
      nRepeats: 3,
      seed: 7,
      outputIndex: 0,
    });
    expect(apiPost).toHaveBeenCalledWith(
      "/api/v1/ml/feature-permutation",
      {
        model_id: "mdl-1",
        dataset_id: "ds-2",
        feature_columns: ["x1", "x3"],
        max_rows: 32,
        n_repeats: 3,
        seed: 7,
        output_index: 0,
      },
    );
    expect(parsed.ranking).toHaveLength(2);
  });
});
