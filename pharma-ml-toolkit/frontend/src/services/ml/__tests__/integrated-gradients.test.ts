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
  parseIntegratedGradientsResult,
} from "@/services/ml/client";

const RESULT = {
  attribution: {
    model_id: "mdl-ig",
    model_name: "deep_mlp_classifier",
    task: "classification",
    dataset_id: "ds-1",
    dataset_name: "qsar.csv",
    row_index: 3,
    n_features: 2,
    steps: 64,
    seed: 42,
    output_index: 1,
    output_label: 1,
    score_kind: "predicted_probability",
    output_value: 0.81,
    baseline_output_value: 0.4,
    baseline_strategy: "dataset_median",
    baseline_rows_sampled: 24,
    baseline_rows_complete: 24,
    baseline_rows_skipped: 0,
    convergence_delta: 0.0002,
    ranking: [
      {
        feature: "x1",
        input_value: 1.5,
        baseline_value: 0.7,
        attribution: 0.31,
        absolute_attribution: 0.31,
      },
      {
        feature: "x2",
        input_value: 0.3,
        baseline_value: 0.6,
        attribution: 0.0998,
        absolute_attribution: 0.0998,
      },
    ],
    method: "integrated_gradients",
    method_note: "torch autograd; 64 midpoint steps; dataset median baseline",
    interpretation_note: "not a causal effect",
  },
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Integrated Gradients result parser", () => {
  it("narrows the raw attribution response and its model-output contract", () => {
    const parsed = parseIntegratedGradientsResult(
      JSON.parse(JSON.stringify(RESULT)),
      "integrated-gradients result",
    );
    expect(parsed.model_id).toBe("mdl-ig");
    expect(parsed.score_kind).toBe("predicted_probability");
    expect(parsed.output_label).toBe(1);
    expect(parsed.baseline_strategy).toBe("dataset_median");
    expect(parsed.convergence_delta).toBe(0.0002);
    expect(parsed.ranking.map((row) => row.feature)).toEqual(["x1", "x2"]);
  });

  it("accepts a zero baseline only with zero dataset-baseline counts", () => {
    const zero = JSON.parse(JSON.stringify(RESULT));
    zero.attribution.baseline_strategy = "zero";
    zero.attribution.baseline_rows_sampled = 0;
    zero.attribution.baseline_rows_complete = 0;
    zero.attribution.baseline_rows_skipped = 0;
    const parsed = parseIntegratedGradientsResult(zero, "zero baseline");
    expect(parsed.baseline_strategy).toBe("zero");
    expect(parsed.baseline_rows_sampled).toBe(0);
  });

  it("rejects inconsistent baseline-row accounting", () => {
    const hostile = JSON.parse(JSON.stringify(RESULT));
    hostile.attribution.baseline_rows_skipped = 1;
    expect(() =>
      parseIntegratedGradientsResult(hostile, "integrated gradients"),
    ).toThrow(/inconsistent feature, step, or baseline counts/);
  });

  it("rejects a malformed attribution magnitude", () => {
    const hostile = JSON.parse(JSON.stringify(RESULT));
    hostile.attribution.ranking[0].absolute_attribution = 0.2;
    expect(() =>
      parseIntegratedGradientsResult(hostile, "integrated gradients"),
    ).toThrow(/ranking\[0\] is malformed/);
  });

  it("rejects a ranking that is not ordered by absolute attribution", () => {
    const hostile = JSON.parse(JSON.stringify(RESULT));
    hostile.attribution.ranking.reverse();
    expect(() =>
      parseIntegratedGradientsResult(hostile, "integrated gradients"),
    ).toThrow(/ordered by absolute attribution/);
  });

  it("rejects a regression response with a probability output index", () => {
    const hostile = JSON.parse(JSON.stringify(RESULT));
    hostile.attribution.task = "regression";
    hostile.attribution.score_kind = "original_scale_prediction";
    hostile.attribution.output_label = null;
    hostile.attribution.output_index = 1;
    expect(() =>
      parseIntegratedGradientsResult(hostile, "integrated gradients"),
    ).toThrow(/regression output_index must be zero/);
  });
});

describe("Integrated Gradients ML service", () => {
  it("sends the generated request DTO and parses the response", async () => {
    apiPost.mockResolvedValue(RESULT);
    const parsed = await mlApi.integratedGradients({
      modelId: "mdl-ig",
      datasetId: "ds-1",
      rowIndex: 3,
      steps: 64,
      baseline: "dataset_median",
      maxBaselineRows: 128,
      seed: 42,
      outputIndex: 1,
    });
    expect(apiPost).toHaveBeenCalledWith(
      "/api/v1/ml/integrated-gradients",
      {
        model_id: "mdl-ig",
        dataset_id: "ds-1",
        row_index: 3,
        steps: 64,
        baseline: "dataset_median",
        max_baseline_rows: 128,
        seed: 42,
        output_index: 1,
      },
    );
    expect(parsed.ranking).toHaveLength(2);
  });
});
