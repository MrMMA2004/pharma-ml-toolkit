import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r568 — the ML page's multi-response ARIA lane, the
 * thirty-rounds aria-label firing) — the stage's sixteen aria-labelled
 * controls carry their accessible names from the ``mlMultiresponse``
 * branch: the strategy select (``strategyAria``), the base-estimator
 * select (``baseEstimatorAria``), the missing-strategy select
 * (``missingStrategyAria``), the dataset select (``datasetAria``), the
 * cv-folds/test-size/random-seed/group-column/target-weights inputs
 * (``cvFoldsAria``, ``testSizeAria``, ``randomSeedAria``,
 * ``groupColumnAria``, ``targetWeightsAria``), the preprocess and
 * target-scaling checkboxes (``preprocessAria``, ``targetScalingAria``),
 * the per-column checkboxes (``featureColumnAriaTemplate``,
 * ``targetColumnAriaTemplate`` with the machine column names in the {0}
 * slots), the residual-target select (``residualTargetAria``), and the
 * predict rows textarea + predict model id input (``predictRowsAria``,
 * ``predictModelIdAria``).
 *
 * The English values are byte-identical to the page's pre-flight aria
 * literals; every VALUE stays machine — the strategy labels and base
 * keys from the registry, the demo feature/target column names, the
 * number defaults, the JSON predict-rows placeholder (a pure VALUE),
 * and the target names. The bare ``strategy`` visible label stays
 * machine page-local (the n_jobs precedent).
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

describe("the ML multi-response ARIA lane under the live locale (r568)", () => {
  it("renders the stage's aria chrome from the dictionary with the machine knobs standing", async () => {
    await renderAtStage("Multi-Response Regression");
    await waitFor(() => {
      expect(screen.getByText(/The part17 §5 \(M1\) lane/)).toBeInTheDocument();
    });

    // the fourteen static aria labels come from the branch (the
    // pre-flight aria literals, byte-identical); the machine number
    // defaults survive in the inputs
    expect(
      screen.getByLabelText(en.mlMultiresponse.strategyAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlMultiresponse.missingStrategyAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlMultiresponse.datasetAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlMultiresponse.cvFoldsAria),
    ).toHaveValue(3);
    expect(
      screen.getByLabelText(en.mlMultiresponse.testSizeAria),
    ).toHaveValue(0.25);
    expect(
      screen.getByLabelText(en.mlMultiresponse.randomSeedAria),
    ).toHaveValue(42);
    expect(
      screen.getByLabelText(en.mlMultiresponse.groupColumnAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlMultiresponse.targetWeightsAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlMultiresponse.preprocessAria),
    ).toBeChecked();
    expect(
      screen.getByLabelText(en.mlMultiresponse.targetScalingAria),
    ).toBeInTheDocument();
    // the predict rows + model-id arias render only AFTER a train (the
    // export sub-lane's gate) — the armed test below pins both (en +
    // fa), the at-rest render cannot carry them

    // the registry's own machine strategy labels ride the options
    expect(
      screen.getByRole("option", { name: "Ridge" }),
    ).toBeInTheDocument();

    // the wrapper strategy arms the base-estimator select — its aria
    // rides the branch with the registry's own machine base keys
    await userEvent.selectOptions(
      screen.getByLabelText(en.mlMultiresponse.strategyAria),
      "multi_output",
    );
    expect(
      screen.getByLabelText(en.mlMultiresponse.baseEstimatorAria),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "ridge" }),
    ).toBeInTheDocument();

    // the per-column checkboxes carry the template aria with the demo
    // frame's machine column names in the {0} slots
    expect(
      screen.getByLabelText("feature column x1"),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText("feature column x5"),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText("target column response_a"),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText("target column response_c"),
    ).toBeInTheDocument();

    // the bare ``strategy`` visible label stays machine page-local
    expect(screen.getByText("strategy")).toBeInTheDocument();

    // the predict rows textarea's JSON placeholder is pinned by the
    // armed test below (the predict sub-lane renders post-train only)
  });

  it("the train drive arms the residual-target select aria; the runtime Persian switch follows", async () => {
    mlMocks.multiresponseTrain.mockResolvedValueOnce(trainResponse());
    await renderAtStage("Multi-Response Regression");
    await waitFor(() => {
      expect(screen.getByText(/The part17 §5 \(M1\) lane/)).toBeInTheDocument();
    });

    // check the demo frame's feature and target columns first (the
    // template arias name the very checkboxes being clicked)
    await userEvent.click(
      await screen.findByLabelText("feature column x1"),
    );
    await userEvent.click(
      await screen.findByLabelText("feature column x2"),
    );
    await userEvent.click(
      await screen.findByLabelText("feature column x3"),
    );
    await userEvent.click(
      await screen.findByLabelText("feature column x4"),
    );
    await userEvent.click(
      await screen.findByLabelText("feature column x5"),
    );
    await userEvent.click(
      await screen.findByLabelText("target column response_a"),
    );
    await userEvent.click(
      await screen.findByLabelText("target column response_b"),
    );
    await userEvent.click(
      await screen.findByLabelText("target column response_c"),
    );

    // the train drive (the demo frame's three targets selected through
    // the column checkboxes)
    await userEvent.click(
      screen.getByRole("button", { name: en.mlMultiresponse.trainButton }),
    );
    await waitFor(() => {
      expect(mlMocks.multiresponseTrain).toHaveBeenCalledTimes(1);
    });

    // the predict sub-lane (now rendered) carries the machine JSON
    // placeholder verbatim — a VALUE, never localized
    const rowsArea = await screen.findByLabelText(
      en.mlMultiresponse.predictRowsAria,
    );
    expect((rowsArea as HTMLTextAreaElement).placeholder).toContain(
      '"x1":0.5',
    );

    // the residual-target select carries its aria from the branch with
    // the machine target names riding the options
    const residualSelect = await screen.findByLabelText(
      en.mlMultiresponse.residualTargetAria,
    ) as HTMLSelectElement;
    expect(residualSelect.options.length).toBe(3);

    // the runtime switch — every static aria name follows the branch
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    expect(
      screen.getByLabelText(fa.mlMultiresponse.strategyAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlMultiresponse.missingStrategyAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlMultiresponse.datasetAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlMultiresponse.cvFoldsAria),
    ).toHaveValue(3);
    expect(
      screen.getByLabelText(fa.mlMultiresponse.predictRowsAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlMultiresponse.predictModelIdAria),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText(en.mlMultiresponse.strategyAria),
    ).not.toBeInTheDocument();

    // the residual-target aria follows with the machine options intact
    const persianResidual = screen.getByLabelText(
      fa.mlMultiresponse.residualTargetAria,
    ) as HTMLSelectElement;
    expect(persianResidual.options.length).toBe(3);

    // the per-column template arias follow with the machine column
    // names riding the {0} slots (Latin)
    expect(
      screen.getByLabelText(
        fa.mlMultiresponse.featureColumnAriaTemplate.replace("{0}", "x1"),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(
        fa.mlMultiresponse.targetColumnAriaTemplate.replace(
          "{0}",
          "response_a",
        ),
      ),
    ).toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlMultiresponse).sort()).toEqual(
      Object.keys(en.mlMultiresponse).sort(),
    );

    // the English frozen anchors (the pre-flight aria literals verbatim)
    for (const [key, literal] of Object.entries({
      "strategyAria": "multiresponse strategy",
      "baseEstimatorAria": "multiresponse base estimator",
      "missingStrategyAria": "multiresponse missing strategy",
      "datasetAria": "multiresponse dataset",
      "cvFoldsAria": "multiresponse cv folds",
      "testSizeAria": "multiresponse test size",
      "randomSeedAria": "multiresponse random seed",
      "groupColumnAria": "multiresponse group column",
      "targetWeightsAria": "multiresponse target weights",
      "preprocessAria": "multiresponse preprocess",
      "targetScalingAria": "multiresponse target scaling",
      "residualTargetAria": "multiresponse residual target",
      "predictRowsAria": "multiresponse predict rows",
      "predictModelIdAria": "multiresponse predict model id",
      "featureColumnAriaTemplate": "feature column {0}",
      "targetColumnAriaTemplate": "target column {0}",
    })) {
      expect((en.mlMultiresponse as Record<string, string>)[key]).toBe(literal);
    }

    // the CV machine token stays Latin inside the Persian cv-folds aria
    expect(fa.mlMultiresponse.cvFoldsAria).toContain("CV");

    // the Persian aria values are real Persian (Arabic-script characters)
    for (const key of [
      "strategyAria",
      "baseEstimatorAria",
      "missingStrategyAria",
      "datasetAria",
      "cvFoldsAria",
      "testSizeAria",
      "randomSeedAria",
      "groupColumnAria",
      "targetWeightsAria",
      "preprocessAria",
      "targetScalingAria",
      "residualTargetAria",
      "predictRowsAria",
      "predictModelIdAria",
      "featureColumnAriaTemplate",
      "targetColumnAriaTemplate",
    ] as const) {
      expect(
        /[\u0600-\u06FF]/.test(fa.mlMultiresponse[key]),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
