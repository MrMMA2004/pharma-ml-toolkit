import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/services/api/client";
import {
  mlApi,
  parseMLCrossValidationResult,
} from "@/services/ml/client";

const apiMocks = vi.hoisted(() => ({ post: vi.fn() }));

vi.mock("@/services/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/client")>();
  return { ...actual, api: { ...actual.api, post: apiMocks.post } };
});

const METRICS = {
  accuracy: 0.84,
  balanced_accuracy: 0.83,
  f1_macro: 0.83,
};

const CV_RESULT = {
  dataset_id: "ds-ml-cv",
  model: "random_forest_classifier",
  task: "classification",
  strategy: "stratified",
  folds: 2,
  seed: 17,
  metric_mean: METRICS,
  metric_std: {
    accuracy: 0.02,
    balanced_accuracy: 0.02,
    f1_macro: 0.03,
  },
  fold_results: [
    {
      fold: 1,
      seed: 17,
      train_rows: 36,
      validation_rows: 36,
      fit_seconds: 0.8,
      metrics: METRICS,
      training: { estimator_per_fold: "fresh_instance", device_used: "cpu" },
    },
    {
      fold: 2,
      seed: 18,
      train_rows: 36,
      validation_rows: 36,
      fit_seconds: 0.9,
      metrics: METRICS,
      training: { estimator_per_fold: "fresh_instance", device_used: "cpu" },
    },
  ],
  protocol: {
    outer_validation_used_for_fitting_or_preprocessing: false,
    preprocessing_fit_scope: "outer_training_fold_only",
    hyperparameter_policy: "fixed_across_folds_no_tuning",
  },
};

const OPTIONS = {
  datasetId: "ds-ml-cv",
  model: "random_forest_classifier",
  modelParams: { n_estimators: 64, max_depth: 8 },
  preprocess: true,
  folds: 2,
  strategy: "group" as const,
  groupColumn: "batch",
  smilesColumn: null,
  seed: 17,
  mode: "job" as const,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("mlApi.crossValidate", () => {
  it("POSTs explicit group-CV options and narrows a managed-job response", async () => {
    apiMocks.post.mockResolvedValueOnce({
      mode: "job",
      job: {
        job_id: "job-ml-cv",
        operation: "ml.cross-validation",
        workspace: "machine-learning",
        state: "QUEUED",
        created_at: "2026-12-29T00:00:00Z",
        started_at: null,
        completed_at: null,
        progress: 0,
        stage: "queued",
        configuration: {},
        cancellation: "cooperative",
        error: null,
      },
    });

    const answer = await mlApi.crossValidate(OPTIONS);

    expect(apiMocks.post).toHaveBeenCalledWith(
      "/api/v1/ml/cross-validation",
      {
        dataset_id: "ds-ml-cv",
        model: "random_forest_classifier",
        model_params: { n_estimators: 64, max_depth: 8 },
        preprocess: true,
        folds: 2,
        strategy: "group",
        group_column: "batch",
        smiles_column: null,
        seed: 17,
        mode: "job",
      },
    );
    expect(answer.mode).toBe("job");
    if (answer.mode !== "job") throw new Error("unreachable");
    expect(answer.job.job_id).toBe("job-ml-cv");
    expect(answer.job.cancellation).toBe("cooperative");
  });

  it("parses a sync answer into aggregate and per-fold metrics", async () => {
    apiMocks.post.mockResolvedValueOnce({ mode: "sync", ...CV_RESULT });

    const answer = await mlApi.crossValidate({
      ...OPTIONS,
      mode: "sync",
      strategy: "stratified",
      groupColumn: null,
    });

    expect(answer.mode).toBe("sync");
    if (answer.mode !== "sync") throw new Error("unreachable");
    expect(answer.result.metric_mean.accuracy).toBe(0.84);
    expect(answer.result.fold_results).toHaveLength(2);
    expect(
      answer.result.protocol.outer_validation_used_for_fitting_or_preprocessing,
    ).toBe(false);
  });

  it("surfaces API errors without hiding the backend's detail", async () => {
    apiMocks.post.mockRejectedValueOnce(
      new ApiError(422, "group CV needs exactly one group label per row"),
    );
    const thrown = await mlApi.crossValidate(OPTIONS).catch((error) => error);
    expect(thrown).toBeInstanceOf(ApiError);
    expect((thrown as ApiError).status).toBe(422);
    expect((thrown as ApiError).detail).toContain("exactly one group label");
  });
});

describe("parseMLCrossValidationResult", () => {
  it("rejects a response that does not confirm outer-fold isolation", () => {
    const broken = {
      ...CV_RESULT,
      protocol: {
        ...CV_RESULT.protocol,
        outer_validation_used_for_fitting_or_preprocessing: true,
      },
    };
    expect(() => parseMLCrossValidationResult(broken)).toThrow(
      /outer validation isolation was not confirmed/,
    );
  });

  it("rejects group folds without explicit group-disjoint evidence", () => {
    const broken = {
      ...CV_RESULT,
      strategy: "group",
    };
    expect(() => parseMLCrossValidationResult(broken)).toThrow(
      /group\/scaffold separation was not confirmed/,
    );
  });

  it("accepts group folds only when every fold confirms disjoint groups", () => {
    const grouped = {
      ...CV_RESULT,
      strategy: "group",
      fold_results: CV_RESULT.fold_results.map((fold) => ({
        ...fold,
        groups_disjoint: true,
        group_count_train: 8,
        group_count_validation: 4,
      })),
    };
    const parsed = parseMLCrossValidationResult(grouped);
    expect(parsed.strategy).toBe("group");
    expect(parsed.fold_results.every((fold) => fold.groups_disjoint)).toBe(true);
  });

  it("rejects inconsistent aggregate metric keys and non-finite fold metrics", () => {
    const broken = {
      ...CV_RESULT,
      fold_results: [
        {
          ...CV_RESULT.fold_results[0],
          metrics: { accuracy: Number.NaN, balanced_accuracy: 0.83 },
        },
        CV_RESULT.fold_results[1],
      ],
    };
    expect(() => parseMLCrossValidationResult(broken)).toThrow(
      /expected a finite number/,
    );
  });

  it("rejects a fold table whose length does not match the declared fold count", () => {
    const broken = {
      ...CV_RESULT,
      fold_results: [CV_RESULT.fold_results[0]],
    };
    expect(() => parseMLCrossValidationResult(broken)).toThrow(
      /fold_results length does not match folds/,
    );
  });
});
