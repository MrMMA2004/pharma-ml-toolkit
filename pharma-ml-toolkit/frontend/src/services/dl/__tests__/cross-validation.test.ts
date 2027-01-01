import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/services/api/client";
import {
  dlApi,
  parseDLCrossValidationResult,
} from "@/services/dl/client";

const apiMocks = vi.hoisted(() => ({ post: vi.fn() }));

vi.mock("@/services/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/client")>();
  return { ...actual, api: { ...actual.api, post: apiMocks.post } };
});

const METRICS = {
  accuracy: 0.84,
  balanced_accuracy: 0.83,
  precision_macro: 0.84,
  recall_macro: 0.83,
  f1_macro: 0.83,
};

const CV_RESULT = {
  dataset_id: "ds-cv",
  network: "deep_mlp_classifier",
  task: "classification",
  strategy: "stratified",
  folds: 2,
  seed: 17,
  metric_mean: METRICS,
  metric_std: {
    accuracy: 0.02,
    balanced_accuracy: 0.02,
    precision_macro: 0.02,
    recall_macro: 0.02,
    f1_macro: 0.02,
  },
  fold_results: [
    {
      fold: 1,
      seed: 17,
      train_rows: 36,
      validation_rows: 36,
      fit_seconds: 1.1,
      metrics: METRICS,
      training: { device_used: "cpu", epochs_run: 4 },
    },
    {
      fold: 2,
      seed: 18,
      train_rows: 36,
      validation_rows: 36,
      fit_seconds: 1.2,
      metrics: METRICS,
      training: { device_used: "cpu", epochs_run: 3 },
    },
  ],
  protocol: {
    outer_validation_used_for_fitting_or_early_stopping: false,
    hyperparameter_policy: "fixed_across_folds_no_tuning",
  },
};

const OPTIONS = {
  datasetId: "ds-cv",
  network: "deep_mlp_classifier" as const,
  hyperparams: { hidden_layers: [8], epochs: 4 },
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

describe("dlApi.crossValidate", () => {
  it("POSTs explicit group CV settings and narrows a job answer", async () => {
    apiMocks.post.mockResolvedValueOnce({
      mode: "job",
      job: {
        job_id: "job-cv",
        operation: "dl.cross-validation",
        workspace: "deep-learning",
        state: "QUEUED",
        created_at: "2026-12-29T00:00:00Z",
        progress: 0,
        stage: "queued",
        configuration: {},
        cancellation: "cooperative",
        error: null,
      },
    });

    const answer = await dlApi.crossValidate(OPTIONS);

    expect(apiMocks.post).toHaveBeenCalledWith(
      "/api/v1/dl/cross-validation",
      {
        dataset_id: "ds-cv",
        network: "deep_mlp_classifier",
        hyperparams: { hidden_layers: [8], epochs: 4 },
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
    expect(answer.job.job_id).toBe("job-cv");
    expect(answer.job.cancellation).toBe("cooperative");
  });

  it("parses a sync answer into aggregate and per-fold metrics", async () => {
    apiMocks.post.mockResolvedValueOnce({ mode: "sync", ...CV_RESULT });

    const answer = await dlApi.crossValidate({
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
      answer.result.protocol.outer_validation_used_for_fitting_or_early_stopping,
    ).toBe(false);
  });

  it("surfaces API errors without hiding the backend's detail", async () => {
    apiMocks.post.mockRejectedValueOnce(
      new ApiError(422, "group CV needs exactly one group label per row"),
    );
    const thrown = await dlApi.crossValidate(OPTIONS).catch((error) => error);
    expect(thrown).toBeInstanceOf(ApiError);
    expect((thrown as ApiError).status).toBe(422);
    expect((thrown as ApiError).detail).toContain("exactly one group label");
  });
});

describe("parseDLCrossValidationResult", () => {
  it("rejects a response that does not confirm outer-fold isolation", () => {
    const broken = {
      ...CV_RESULT,
      protocol: {
        ...CV_RESULT.protocol,
        outer_validation_used_for_fitting_or_early_stopping: true,
      },
    };
    expect(() => parseDLCrossValidationResult(broken)).toThrow(
      /outer validation isolation was not confirmed/,
    );
  });

  it("rejects a result with an incomplete fold table", () => {
    const broken = {
      ...CV_RESULT,
      fold_results: [CV_RESULT.fold_results[0]],
    };
    expect(() => parseDLCrossValidationResult(broken)).toThrow(
      /fold_results length does not match folds/,
    );
  });

  it("rejects non-finite per-fold metrics", () => {
    const broken = {
      ...CV_RESULT,
      fold_results: [
        {
          ...CV_RESULT.fold_results[0],
          metrics: { ...METRICS, accuracy: Number.NaN },
        },
        CV_RESULT.fold_results[1],
      ],
    };
    expect(() => parseDLCrossValidationResult(broken)).toThrow(
      /expected a finite number/,
    );
  });
});
