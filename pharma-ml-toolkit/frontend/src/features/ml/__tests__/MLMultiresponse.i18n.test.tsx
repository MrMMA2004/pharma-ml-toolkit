import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r526 — the ML page-body's multi-response regression
 * lane, the thirty-rounds firing continuing) — the stage rides the
 * live locale through the new ``mlMultiresponse`` branch: the intro
 * note, the base-estimator/missing-strategy/dataset field labels with
 * their option display names, the cv-folds/test-size/random-seed/
 * group-column/target-weights labels + placeholders, the two checkbox
 * labels, the feature/target columns templates, the Train button with
 * its busy label, the mechanism line with its supported/no-weights
 * phrases, the demo/dataset provenance phrases, the meta line, the
 * per-target MSE/explained-var labels, the aggregates line + suffix,
 * the correlation/residuals titles, the residual sample template, the
 * export button + artifact line, the predictions title, the Predict
 * button + busy label, the models-list title, and the session table's
 * headers.
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; every VALUE stays machine — the strategy labels and base
 * keys from the registry, the HelpTerm metric names (R2/RMSE/MAE),
 * the per-target metric numbers, the correlation matrix, the dataset
 * names, and the backends' own notes. The machine tokens
 * (ml/multiresponse.py, MultiOutputRegressor, RegressorChain, SVR,
 * GBR, joblib, SYNTHETIC, complete_case, per_target) stay Latin
 * inside the Persian prose.
 *
 * Services are mocked at the network boundary only; the page, its
 * subcomponents, their state machines, and the DOM are the real ones.
 */

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list },
}));

const mlMocks = vi.hoisted(() => ({
  trained: vi.fn(),
  catalog: vi.fn(),
  multiresponseRegistry: vi.fn(),
  multiresponseModels: vi.fn(),
  multiresponseTrain: vi.fn(),
}));
vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    mlApi: {
      ...actual.mlApi,
      trained: mlMocks.trained,
      catalog: mlMocks.catalog,
      multiresponseRegistry: mlMocks.multiresponseRegistry,
      multiresponseModels: mlMocks.multiresponseModels,
      multiresponseTrain: mlMocks.multiresponseTrain,
    },
  };
});

vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: vi.fn() },
}));

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

vi.mock("@/services/artifacts/client", async () => {
  const { createArtifactsClientMock } = await import("@/test/artifactsClientMock");
  return createArtifactsClientMock();
});

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: () => <div data-testid="plotly-stub" />,
}));

// the overview's demo-data lane rides the samples service — mocked
// at the module boundary so the Overview renders without a network
const samplesMocks = vi.hoisted(() => ({ list: vi.fn(), preview: vi.fn(), load: vi.fn() }));
vi.mock("@/services/samples/client", () => ({
  samplesApi: {
    list: samplesMocks.list,
    preview: samplesMocks.preview,
    load: samplesMocks.load,
  },
}));

const DATASET: DatasetView = {
  dataset_id: "ds-1", name: "mr-fixture.csv", source_filename: "mr-fixture.csv",
  size_bytes: 512, shape: [12, 4], columns: ["smiles", "grp", "x"], target: "y",
  task: "regression", n_features: 1, feature_names: ["x"], classes: null, class_counts: null,
  dropped_columns: [], categorical_columns: ["smiles", "grp"], summary: {},
  created_at: "2026-11-28T00:00:00Z",
};

const MR_REGISTRY = {
  strategies: [
    {
      key: "ridge",
      label: "Ridge",
      mechanism: "native",
      native_multi_output: true,
      sample_weight_support: true,
      notes: "the closed-form baseline: natively 2-D Y",
      base_keys: [],
      default_base: null,
    },
    {
      key: "multi_output",
      label: "MultiOutputRegressor (wrapper)",
      mechanism: "wrapper",
      native_multi_output: false,
      sample_weight_support: true,
      notes: "one clone of the base estimator per target",
      base_keys: ["ridge", "svr", "gradient_boosting"],
      default_base: "ridge",
    },
  ],
  missing_strategies: {
    complete_case: {
      label: "Complete-case analysis",
      description: "rows missing ANY target column are dropped once",
      mechanisms: ["native", "wrapper", "chain"],
    },
    per_target: {
      label: "Per-target fitting (masked multi-task)",
      description: "each target's clone is fit on that target's rows",
      mechanisms: ["wrapper"],
    },
  },
  metrics: ["r2", "rmse", "mae", "mse", "explained_variance"],
  max_sample_rows: 500,
  demo_dataset: {
    features: ["x1", "x2", "x3", "x4", "x5"],
    targets: ["response_a", "response_b", "response_c"],
    n_rows: 240,
    synthetic: true,
    seed: 42,
    note: "the seeded synthetic demonstration frame",
  },
  bounds: {
    max_rows: 5000,
    max_feature_columns: 100,
    max_target_columns: 32,
    max_predict_rows: 500,
    cv_folds: [2, 10],
  },
  scope_statement: "the mechanism is stated per strategy, never implied",
};

const METRICS_A = {
  r2: 0.997, rmse: 0.104, mae: 0.082, mse: 0.0108,
  explained_variance: 0.997, n_test_rows: 60,
};
const METRICS_B = {
  r2: 0.993, rmse: 0.141, mae: 0.114, mse: 0.0199,
  explained_variance: 0.993, n_test_rows: 60,
};

function trainResponse() {
  return {
    model: {
      model_id: "mresp-test000001",
      name: "multiresponse-ridge",
      task: "multiresponse-regression",
      dataset_id: null,
      target: "response_a|response_b|response_c",
      features: ["x1", "x2", "x3", "x4", "x5"],
      n_train_rows: 180,
      best_params: {},
      cv_scores: [{ fold: 0 }, { fold: 1 }, { fold: 2 }],
      cv_mean: 0.995,
      cv_std: null,
      fit_seconds: 0.12,
      created_at: "2026-11-25T06:00:00Z",
      multiresponse: {
        target_names: ["response_a", "response_b", "response_c"],
        target_order: ["response_a", "response_b", "response_c"],
        mechanism: "native",
        missing_strategy: "complete_case",
        per_target_metrics: {
          response_a: METRICS_A,
          response_b: METRICS_B,
          response_c: METRICS_A,
        },
        aggregate_metrics: {
          uniform: { r2: 0.995, rmse: 0.124 },
          weighted: { r2: 0.996, rmse: 0.117 },
        },
        n_test_rows: 60,
      },
    },
    run_id: "run-test0000001",
    provenance: {
      source: "demo",
      dataset_id: null,
      dataset_name: "synthetic-multiresponse-demo",
      synthetic: true,
      note: "the seeded synthetic demonstration frame",
    },
    configuration: {
      strategy: "ridge",
      mechanism: "native",
      params: {},
      preprocess: true,
      target_scaling: false,
      test_size: 0.25,
      cv_folds: 3,
      missing: "complete_case",
      group_column: null,
      sample_weight_column: null,
      target_weights: null,
      random_state: 42,
    },
    data: {
      n_rows: 240,
      usable_rows_per_target: {
        response_a: 240,
        response_b: 200,
        response_c: 240,
      },
      missing_counts_per_target: { response_a: 0, response_b: 40, response_c: 0 },
      dropped_train_rows: 0,
      split: {
        strategy: "shuffle_split",
        train_rows: 180,
        test_rows: 60,
        n_train_groups: null,
        n_test_groups: null,
        group_overlap: [],
        test_size: 0.25,
        random_state: 42,
      },
    },
    per_target_metrics: {
      response_a: METRICS_A,
      response_b: METRICS_B,
      response_c: METRICS_A,
    },
    aggregate_metrics: {
      uniform: { r2: 0.995, rmse: 0.124, mae: 0.099, mse: 0.0155, explained_variance: 0.995 },
      weighted: { r2: 0.996, rmse: 0.117, mae: 0.093, mse: 0.0138, explained_variance: 0.996 },
    },
    residuals: {
      per_target: {
        response_a: {
          actual: [0.1, 0.2, 0.3],
          predicted: [0.11, 0.19, 0.31],
          residual: [-0.01, 0.01, -0.01],
          n_rows: 60,
          n_sampled: 3,
        },
        response_b: {
          actual: [0.5, 0.4, 0.3],
          predicted: [0.49, 0.41, 0.29],
          residual: [0.01, -0.01, 0.01],
          n_rows: 60,
          n_sampled: 3,
        },
        response_c: {
          actual: [-0.2, 0.0, 0.2],
          predicted: [-0.19, 0.01, 0.21],
          residual: [-0.01, -0.01, -0.01],
          n_rows: 60,
          n_sampled: 3,
        },
      },
      max_rows: 500,
    },
    target_correlation_matrix: {
      response_a: { response_a: 1.0, response_b: 0.464, response_c: 0.219 },
      response_b: { response_a: 0.464, response_b: 1.0, response_c: 0.127 },
      response_c: { response_a: 0.219, response_b: 0.127, response_c: 1.0 },
    },
    cv: {
      folds: 3,
      per_target: {
        response_a: { r2_mean: 0.997, r2_std: 0.001, r2_folds: [0.996, 0.997, 0.998] },
        response_b: { r2_mean: 0.993, r2_std: 0.002, r2_folds: [0.991, 0.993, 0.995] },
        response_c: { r2_mean: 0.994, r2_std: 0.001, r2_folds: [0.993, 0.994, 0.995] },
      },
      aggregate: { r2_uniform: 0.995, r2_weighted: 0.996 },
      folds_table: [{ fold: 0 }, { fold: 1 }, { fold: 2 }],
    },
    contract: {
      target_names: ["response_a", "response_b", "response_c"],
      target_order: ["response_a", "response_b", "response_c"],
    },
    fit_seconds: 0.12,
    max_sample_rows: 500,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  mlMocks.trained.mockReset().mockResolvedValue({ models: [] });
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  mlMocks.multiresponseRegistry.mockReset().mockResolvedValue(MR_REGISTRY);
  mlMocks.multiresponseModels.mockReset().mockResolvedValue({ models: [], metrics: [] });
  mlMocks.multiresponseTrain.mockReset();
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the ML multi-response regression lane under the live locale (r526)", () => {
  it("renders the stage's chrome from the dictionary with the machine rows standing", async () => {
    await renderAtStage("Multi-Response Regression");

    // the intro note rides the branch (the strategy names + the
    // backends' own scope statement stay machine)
    await waitFor(() => {
      expect(screen.getByText(/The part17 §5 \(M1\) lane/)).toBeInTheDocument();
    });
    const intro = screen.getByText(/The part17 §5 \(M1\) lane/);
    expect(intro.textContent ?? "").toContain("ml/multiresponse.py");
    expect(intro.textContent ?? "").toContain("MultiOutputRegressor");
    expect(intro.textContent ?? "").toContain("RegressorChain");

    // the field labels + option display names ride the branch; the
    // bare request-key labels stay machine
    expect(screen.getByText("strategy")).toBeInTheDocument();
    expect(screen.getByText(en.mlMultiresponse.missingStrategyLabel)).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "complete_case (drop rows missing any target)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "per_target (masked multi-task, wrapper only)" }),
    ).toBeInTheDocument();
    expect(screen.getByText(en.mlMultiresponse.datasetLabel)).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "demo (synthetic, 240x5+3)" }),
    ).toBeInTheDocument();
    expect(screen.getByText(en.mlMultiresponse.cvFoldsLabel)).toBeInTheDocument();
    expect(screen.getByText(en.mlMultiresponse.testSizeLabel)).toBeInTheDocument();
    expect(screen.getByText(en.mlMultiresponse.randomSeedLabel)).toBeInTheDocument();
    expect(screen.getByText(en.mlMultiresponse.groupColumnLabel)).toBeInTheDocument();
    expect(screen.getByText(en.mlMultiresponse.targetWeightsLabel)).toBeInTheDocument();
    expect(screen.getByText(en.mlMultiresponse.featurePreprocessLabel)).toBeInTheDocument();
    expect(screen.getByText(en.mlMultiresponse.targetScalingLabel)).toBeInTheDocument();

    // the columns templates + mechanism line ride the branch
    expect(screen.getByText("feature columns (0 selected)")).toBeInTheDocument();
    expect(screen.getByText(/target columns \(0 selected, ≥ 2 required/)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText("mechanism native · sample weights supported")).toBeInTheDocument();
    });

    // the train button rides the branch; the predictions block is
    // gated behind a result (the honest arming — no train, no block)
    expect(
      screen.getByRole("button", { name: en.mlMultiresponse.trainButton }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(en.mlMultiresponse.predictionsTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.mlMultiresponse.predictButton }),
    ).not.toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the tokens stay Latin, the machine rows survive", async () => {
    await renderAtStage("Multi-Response Regression");
    await waitFor(() => {
      expect(screen.getByText(/The part17 §5 \(M1\) lane/)).toBeInTheDocument();
    });

    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the intro follows with the tokens Latin
    const intro = screen.getByText(/مسیرِ part17 §5/);
    expect(intro.textContent ?? "").toContain("ml/multiresponse.py");
    expect(intro.textContent ?? "").toContain("MultiOutputRegressor");
    expect(screen.queryByText(/The part17 §5 \(M1\) lane/)).not.toBeInTheDocument();

    // the labels + options follow; the registry's own strategy labels
    // and the bare request-key labels stay machine
    expect(screen.getByText("strategy")).toBeInTheDocument();
    expect(screen.getByText(fa.mlMultiresponse.missingStrategyLabel)).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "complete_case (انداختنِ ردیف‌های فاقدِ هر هدف)" }),
    ).toBeInTheDocument();
    expect(screen.getByText(fa.mlMultiresponse.datasetLabel)).toBeInTheDocument();
    expect(screen.getByText(fa.mlMultiresponse.cvFoldsLabel)).toBeInTheDocument();
    expect(screen.getByText(fa.mlMultiresponse.groupColumnLabel)).toBeInTheDocument();
    expect(screen.getByText("ستون‌های ویژگی (0 برگزیده)")).toBeInTheDocument();
    expect(screen.getByText(/ستون‌های هدف \(0 برگزیده، ≥ ۲ لازم/)).toBeInTheDocument();
    expect(screen.getByText("سازوکار native · وزن‌های نمونه پشتیبانی می‌شوند")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.mlMultiresponse.trainButton }),
    ).toBeInTheDocument();
  });

  it("the demo train drive: the result lines + session table ride the templates with the machine payloads standing", async () => {
    const train = trainResponse();
    mlMocks.multiresponseTrain.mockResolvedValueOnce(train);
    mlMocks.multiresponseModels.mockResolvedValue({
      models: [train.model],
      metrics: ["r2", "rmse"],
    });
    await renderAtStage("Multi-Response Regression");

    // check the feature and target columns (the demo frame's own)
    await userEvent.click(await screen.findByLabelText("x1"));
    await userEvent.click(await screen.findByLabelText("x2"));
    await userEvent.click(await screen.findByLabelText("x3"));
    await userEvent.click(await screen.findByLabelText("x4"));
    await userEvent.click(await screen.findByLabelText("x5"));
    await userEvent.click(await screen.findByLabelText("response_a"));
    await userEvent.click(await screen.findByLabelText("response_b"));
    await userEvent.click(await screen.findByLabelText("response_c"));

    await userEvent.click(
      screen.getByRole("button", { name: en.mlMultiresponse.trainButton }),
    );
    await waitFor(() => {
      expect(mlMocks.multiresponseTrain).toHaveBeenCalledTimes(1);
    });
    // the demo selection + defaults become the honest machine request
    expect(mlMocks.multiresponseTrain).toHaveBeenCalledWith({
      dataset_id: null,
      feature_columns: ["x1", "x2", "x3", "x4", "x5"],
      target_columns: ["response_a", "response_b", "response_c"],
      strategy: "ridge",
      params: null,
      preprocess: true,
      target_scaling: false,
      test_size: 0.25,
      cv_folds: 3,
      missing: "complete_case",
      group_column: null,
      sample_weight_column: null,
      target_weights: null,
      random_state: 42,
    });

    // the provenance phrase + meta line ride the branch with the
    // machine telemetry in the slots
    await waitFor(() => {
      expect(
        screen.getByText(/the seeded SYNTHETIC demo frame — every number is a model estimate/),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByText(/· split shuffle_split \(180 train \/ 60 test\)/),
    ).toBeInTheDocument();
    expect(screen.getByText(/· fit 0\.12s · model mresp-test000001 · run run-test0000001/)).toBeInTheDocument();

    // the per-target MSE line + the aggregates line + the residual
    // sample ride the templates
    expect(screen.getAllByText(/60 test rows/).length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText(/aggregates — uniform: R2 0\.995 RMSE 0\.124/)).toBeInTheDocument();
    expect(screen.getByText(/response_a: 3 of 60 test rows sampled \(the bound is 500/)).toBeInTheDocument();
    expect(screen.getByText(en.mlMultiresponse.correlationTitle)).toBeInTheDocument();
    expect(screen.getByText(en.mlMultiresponse.residualsTitle)).toBeInTheDocument();
    expect(screen.getByText(en.mlMultiresponse.exportButton)).toBeInTheDocument();

    // the predictions block arms with the result (the model id input
    // + the Predict button ride the branch inside the result block)
    expect(screen.getByText(en.mlMultiresponse.predictionsTitle)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlMultiresponse.predictButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(en.mlMultiresponse.predictModelIdPlaceholder),
    ).toBeInTheDocument();

    // the models comparison table fills after the train
    await waitFor(() => {
      expect(screen.getByText(en.mlMultiresponse.modelsListTitle)).toBeInTheDocument();
    });
    expect(screen.getByRole("columnheader", { name: "model" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "strategy" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "per-target R2" })).toBeInTheDocument();
    expect(screen.getByText("mresp-test000001")).toBeInTheDocument();

    // the runtime switch — the Persian lines follow with the machine
    // telemetry surviving
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    expect(
      screen.getByText(/قابِ نمایشیِ SYNTHETICِ بذاشده — هر عدد یک برآوردِ مدل/),
    ).toBeInTheDocument();
    expect(screen.getByText(/· تفکیک shuffle_split \(180 آموزش \/ 60 آزمون\)/)).toBeInTheDocument();
    expect(screen.getByText(/مجموع‌ها — یکنواخت: R2 0\.995 RMSE 0\.124/)).toBeInTheDocument();
    expect(screen.getByText(fa.mlMultiresponse.correlationTitle)).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "مدل" })).toBeInTheDocument();
    expect(screen.getByText("mresp-test000001")).toBeInTheDocument();
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /رگرسیونِ چندپاسخی/ }),
    );

    await waitFor(() => {
      expect(screen.getByText(/مسیرِ part17 §5/)).toBeInTheDocument();
    });
    expect(screen.getByText(fa.mlMultiresponse.datasetLabel)).toBeInTheDocument();
    expect(screen.getByText(fa.mlMultiresponse.cvFoldsLabel)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.mlMultiresponse.trainButton }),
    ).toBeInTheDocument();
    expect(screen.queryByText(en.mlMultiresponse.datasetLabel)).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlMultiresponse).sort()).toEqual(
      Object.keys(en.mlMultiresponse).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the JSX &apos; renders the real apostrophe)
    for (const [key, literal] of Object.entries({
      "baseEstimatorLabel": "base estimator (per-target clone source)",
      "missingStrategyLabel": "missing-value strategy",
      "completeCaseOption": "complete_case (drop rows missing any target)",
      "perTargetOption": "per_target (masked multi-task, wrapper only)",
      "datasetLabel": "dataset (empty = the seeded SYNTHETIC demo frame)",
      "demoOption": "demo (synthetic, 240x5+3)",
      "cvFoldsLabel": "cv folds",
      "testSizeLabel": "test size",
      "randomSeedLabel": "random seed",
      "groupColumnLabel": "group column (optional — group-aware split)",
      "groupColumnPlaceholder": "e.g. batch",
      "targetWeightsLabel": "target weights (optional, comma-separated, one per target)",
      "targetWeightsPlaceholder": "e.g. 3, 1, 1",
      "featurePreprocessLabel": "feature preprocessing (impute + scale)",
      "targetScalingLabel": "per-target scaling (train-fit, inverse on predict)",
      "featureColumnsTemplate": "feature columns ({0} selected)",
      "targetColumnsTemplate": "target columns ({0} selected, ≥ 2 required — the stable order is the selection order)",
      "trainButton": "Train the multi-response model",
      "trainingLabel": "Training…",
      "mechanismLineTemplate": "mechanism {0} · {1}",
      "sampleWeightsSupportedPhrase": "sample weights supported",
      "noSampleWeightsPhrase": "no sample weights in its fit",
      "registryLoadingPhrase": "the registry loads on mount",
      "demoProvenancePhrase": "the seeded SYNTHETIC demo frame — every number is a model estimate over generated data, never an experimental fact",
      "datasetProvenanceTemplate": "dataset {0}",
      "metaLineTemplate": "· split {0} ({1} train / {2} test) · usable rows per target {3} · fit {4}s · model {5} · run {6}",
      "mseLabel": "MSE",
      "explainedVarLabel": "explained var",
      "testRowsSuffixTemplate": "{0} test rows",
      "aggregatesLineTemplate": "aggregates — uniform: R2 {0} RMSE {1} · weighted: R2 {2} RMSE {3} · CV {4}",
      "aggregatesSuffix": " (the aggregate rides alongside, never instead — a weak target cannot hide)",
      "correlationTitle": "target correlation matrix (complete-case Pearson)",
      "residualsTitle": "predicted vs actual (residual analysis, per target)",
      "residualSampleTemplate": "{0}: {1} of {2} test rows sampled (the bound is {3}, reported — never silent)",
      "exportButton": "Export the model (joblib artifact)",
      "exportArtifactTemplate": "artifact {0} · {1} · {2} bytes (digest-verified download below)",
      "predictionsTitle": "predictions (the STABLE contract target order, raw units) — rows as a JSON array",
      "predictModelIdPlaceholder": "model id (a train above fills it)",
      "predictButton": "Predict",
      "predictingLabel": "Predicting…",
      "modelsListTitle": "the session's multi-response models — the comparison surface (per-target R2 side by side)",
      "headerModel": "model",
      "headerStrategy": "strategy",
      "headerTargets": "targets",
      "headerPerTargetR2": "per-target R2",
      "headerUniformR2": "uniform R2",
    })) {
      expect((en.mlMultiresponse as Record<string, string>)[key]).toBe(literal);
    }
    expect(en.mlMultiresponse.introNote).toBe(
      "The part17 §5 (M1) lane over the REAL in-tree backend (ml/multiresponse.py): the generic multi-target supervised pipeline the domain lanes (drug-response, response models, multi-objective HPO) never were — the strategy registry with each mechanism STATED (native 2-D Y: PLS2 / MultiTaskElasticNet / Ridge / KNN / trees / MLP; wrapper: MultiOutputRegressor per-target clones — the only honest route for SVR/GBR; chain: RegressorChain's predicted-target feed), the split-first leakage-safe trainer (feature preprocessing and per-target scalars fit on the train partition only), the per-target evaluation surface (R2 / RMSE / MAE / MSE / explained variance per target — never hidden behind the uniform/weighted aggregates reported alongside), the bounded residual samples, the target correlation matrix, k-fold CV over the same full procedure, the §5.6 persistence contract riding every model, ordered multi-column predictions with per-target inverse scaling, and the joblib export through the REAL save_model lane. The per_target missing lane rides the wrapper mechanism only — the masked multi-task approach, implemented and tested; the seeded demo frame is SYNTHETIC and labelled so wherever it travels.",
    );

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.mlMultiresponse.introNote).toContain("ml/multiresponse.py");
    expect(fa.mlMultiresponse.introNote).toContain("MultiOutputRegressor");
    expect(fa.mlMultiresponse.introNote).toContain("SVR/GBR");
    expect(fa.mlMultiresponse.introNote).toContain("per_target");
    expect(fa.mlMultiresponse.introNote).toContain("SYNTHETIC");
    expect(fa.mlMultiresponse.completeCaseOption).toContain("complete_case");
    expect(fa.mlMultiresponse.perTargetOption).toContain("per_target");
    expect(fa.mlMultiresponse.demoProvenancePhrase).toContain("SYNTHETIC");
    expect(fa.mlMultiresponse.exportButton).toContain("joblib");
    expect(fa.mlMultiresponse.mechanismLineTemplate).toContain("سازوکار {0} · {1}");
    expect(fa.mlMultiresponse.mseLabel).toBe("MSE");
    expect(fa.mlMultiresponse.headerPerTargetR2).toContain("R2");

    // the placeholder parity — every slot the English template carries
    // renders in BOTH locales
    expect(en.mlMultiresponse.featureColumnsTemplate).toContain("{0}");
    expect(fa.mlMultiresponse.featureColumnsTemplate).toContain("{0}");
    expect(en.mlMultiresponse.metaLineTemplate).toContain("{6}");
    expect(fa.mlMultiresponse.metaLineTemplate).toContain("{6}");
    expect(en.mlMultiresponse.aggregatesLineTemplate).toContain("{4}");
    expect(fa.mlMultiresponse.aggregatesLineTemplate).toContain("{4}");
    expect(en.mlMultiresponse.residualSampleTemplate).toContain("{3}");
    expect(fa.mlMultiresponse.residualSampleTemplate).toContain("{3}");
    expect(en.mlMultiresponse.exportArtifactTemplate).toContain("{2}");
    expect(fa.mlMultiresponse.exportArtifactTemplate).toContain("{2}");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters; the genuinely-Latin canonical values —
    // the MSE metric name — are exempted by name)
    const latinExempt = new Set(["mseLabel"]);
    for (const [key, value] of Object.entries(fa.mlMultiresponse)) {
      if (latinExempt.has(key)) {
        expect(value).toBe("MSE");
        continue;
      }
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
