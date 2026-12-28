import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r567 — the ML page's conformal ARIA lane, the
 * thirty-rounds aria-label firing) — the Explainability & Uncertainty
 * stage's conformal panel carries its aria chrome from the
 * ``mlExplainability`` branch: the alpha/calibration-rows/test-rows
 * inputs (``alphaAria``, ``calibrationRowsAria``, ``testRowsAria``),
 * the regression model's SMILES-column select (``smilesColumnAria``),
 * the classification model's conditional-mode select
 * (``conditionalModeAria``), and the four result tables
 * (``intervalRowsAria``, ``coverageTableAria``, ``labelSetRowsAria``,
 * ``perClassCoverageTableAria``).
 *
 * The English values are byte-identical to the page's pre-flight aria
 * literals; every VALUE stays machine — the alpha/rows defaults, the
 * column names, the interval bounds, the coverage rows' group names and
 * counts, the prediction sets, and the classes. The machine token
 * (conformal) stays Latin inside the Persian prose.
 *
 * Services are mocked at the network boundary only; the page, its
 * subcomponents, the runtime parsers (the REAL ones, spread from the
 * actual module), and the DOM are the real ones.
 */

const datasetsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  view: vi.fn(),
  column: vi.fn(),
  columns: vi.fn(),
}));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: {
    list: datasetsMocks.list,
    view: datasetsMocks.view,
    column: datasetsMocks.column,
    columns: datasetsMocks.columns,
  },
}));

const mlMocks = vi.hoisted(() => ({
  trained: vi.fn(),
  trainedView: vi.fn(),
  catalog: vi.fn(),
  admetEndpoints: vi.fn(),
  dtaRegistry: vi.fn(),
}));
const conformalMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  conformalRegression: vi.fn(),
  conformalClassification: vi.fn(),
}));
vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    mlApi: {
      ...actual.mlApi,
      trained: mlMocks.trained,
      trainedView: mlMocks.trainedView,
      catalog: mlMocks.catalog,
      admetEndpoints: mlMocks.admetEndpoints,
      dtaRegistry: mlMocks.dtaRegistry,
    },
    modelEvaluationApi: {
      ...actual.modelEvaluationApi,
      catalog: conformalMocks.catalog,
      conformalRegression: conformalMocks.conformalRegression,
      conformalClassification: conformalMocks.conformalClassification,
    },
  };
});

const jobsMocks = vi.hoisted(() => ({ result: vi.fn() }));
vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: jobsMocks.result },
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
  dataset_id: "ds-1",
  name: "conformal-fixture.csv",
  source_filename: "conformal-fixture.csv",
  size_bytes: 512,
  shape: [12, 3],
  columns: ["smiles", "x", "y"],
  target: "y",
  task: "regression",
  n_features: 1,
  feature_names: ["x"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: ["smiles"],
  summary: {},
  created_at: "2026-11-29T00:00:00Z",
};

const INDEPENDENT_DATASET: DatasetView = {
  ...DATASET,
  dataset_id: "ds-2",
  name: "independent-conformal-fixture.csv",
  source_filename: "independent-conformal-fixture.csv",
};

const INDEPENDENT_BATCH = {
  dataset_id: "ds-2",
  dataset_name: INDEPENDENT_DATASET.name,
  columns: [
    { name: "x", dtype: "float64", numeric: true, unit: null, non_null: 12 },
    { name: "y", dtype: "float64", numeric: true, unit: null, non_null: 12 },
    { name: "smiles", dtype: "object", numeric: false, unit: null, non_null: 12 },
  ],
  n_rows: 12,
  returned: 12,
  truncated: false,
  sampling_method: "none",
  row_index: Array.from({ length: 12 }, (_, index) => index),
  values: {
    x: [101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112],
    y: [100.9, 102.1, 103.0, 104.2, 105.1, 105.9, 107.2, 108.1, 108.8, 110.2, 111.1, 111.9],
    smiles: [
      "c1ccccc1", "c1ccccc1", "CCO", "CCO", "c1ccccc1", "CCO",
      "c1ccccc1", "CCO", "c1ccccc1", "CCO", "c1ccccc1", "CCO",
    ],
  },
  null_masks: {
    x: Array.from({ length: 12 }, () => false),
    y: Array.from({ length: 12 }, () => false),
    smiles: Array.from({ length: 12 }, () => false),
  },
};

const CLASSIFICATION_BATCH = {
  ...INDEPENDENT_BATCH,
  values: {
    ...INDEPENDENT_BATCH.values,
    y: [0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 1, 0],
  },
};

const TRAINED_REGRESSION = {
  model_id: "mdl-cf1",
  name: "ridge",
  task: "regression",
  dataset_id: "ds-1",
  target: "y",
  features: ["x"],
  n_train_rows: 12,
  best_params: {},
  cv_scores: [0.9, 0.91],
  cv_mean: 0.905,
  cv_std: 0.005,
  fit_seconds: 0.02,
  created_at: "2026-11-29T00:00:00Z",
};

const TRAINED_CLASSIFICATION = {
  ...TRAINED_REGRESSION,
  model_id: "mdl-cf2",
  name: "random_forest",
  task: "classification",
};

const REGRESSION_PAYLOAD = {
  alpha: 0.1,
  radius: 0.25,
  n_calibration: 8,
  rank: 7,
  mean_width: 0.5,
  feature_names: ["x"],
  intervals: [
    { prediction: 1.2, lower: 0.95, upper: 1.45 },
    { prediction: 2.4, lower: 2.15, upper: 2.65 },
    { prediction: 3.6, lower: 3.35, upper: 3.85 },
    { prediction: 4.8, lower: 4.55, upper: 5.05 },
  ],
  empirical: { n_test: 4, n_covered: 4, coverage: 1.0 },
  coverage_diagnostics: {
    mode: "scaffold",
    confidence: 0.95,
    overall: {
      group: "overall",
      n_test: 4,
      n_covered: 4,
      coverage: 1.0,
      lower: 0.51,
      upper: 1.0,
      mean_size: 0.5,
    },
    groups: [
      {
        group: "c1ccccc1",
        n_test: 2,
        n_covered: 2,
        coverage: 1.0,
        lower: 0.34,
        upper: 1.0,
        mean_size: 0.5,
      },
      {
        group: "CCO",
        n_test: 2,
        n_covered: 2,
        coverage: 1.0,
        lower: 0.34,
        upper: 1.0,
        mean_size: 0.5,
      },
    ],
  },
};

const CLASSIFICATION_PAYLOAD = {
  alpha: 0.1,
  conditional: "split",
  classes: [0, 1],
  n_calibration: 8,
  threshold: 0.35,
  class_thresholds: { "0": 0.32, "1": 0.38 },
  calibration_summary: null,
  sets: [
    { prediction_set: [0, 1], set_size: 2, covered: true },
    { prediction_set: [1], set_size: 1, covered: true },
    { prediction_set: [0], set_size: 1, covered: false },
    { prediction_set: [0, 1], set_size: 2, covered: null },
  ],
  empirical: {
    n_test: 4,
    n_covered: 2,
    coverage: 0.5,
    mean_set_size: 1.5,
  },
  per_class: {
    mode: "class",
    confidence: 0.95,
    overall: {
      group: "overall",
      n_test: 4,
      n_covered: 2,
      coverage: 0.5,
      lower: 0.15,
      upper: 0.85,
      mean_size: 1.5,
    },
    groups: [
      {
        group: "0",
        n_test: 2,
        n_covered: 1,
        coverage: 0.5,
        lower: 0.09,
        upper: 0.91,
        mean_size: 1.5,
      },
      {
        group: "1",
        n_test: 2,
        n_covered: 1,
        coverage: 0.5,
        lower: 0.09,
        upper: 0.91,
        mean_size: 1.5,
      },
    ],
  },
};

const CATALOG_PAYLOAD = {
  notes: ["empirical coverage is empirical, never the conformal guarantee"],
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET, INDEPENDENT_DATASET] });
  datasetsMocks.columns.mockReset().mockResolvedValue(INDEPENDENT_BATCH);
  datasetsMocks.view.mockReset().mockResolvedValue(DATASET);
  datasetsMocks.column.mockReset().mockImplementation(
    async (_datasetId: string, column: string, _limit: number) => {
      if (column === "x") {
        return {
          column,
          dtype: "float64",
          n_rows: 12,
          returned: 12,
          truncated: false,
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        };
      }
      if (column === "y") {
        return {
          column,
          dtype: "float64",
          n_rows: 12,
          returned: 12,
          truncated: false,
          values: [0.9, 2.1, 3.0, 4.2, 5.1, 5.9, 7.2, 8.1, 8.8, 10.2, 11.1, 11.9],
        };
      }
      return {
        column,
        dtype: "object",
        n_rows: 12,
        returned: 12,
        truncated: false,
        values: [
          "c1ccccc1",
          "c1ccccc1",
          "CCO",
          "CCO",
          "c1ccccc1",
          "CCO",
          "c1ccccc1",
          "CCO",
          "c1ccccc1",
          "CCO",
          "c1ccccc1",
          "CCO",
        ],
      };
    },
  );
  mlMocks.trained.mockReset().mockResolvedValue({
    models: [TRAINED_REGRESSION, TRAINED_CLASSIFICATION],
  });
  mlMocks.trainedView.mockReset().mockImplementation(
    async (modelId: string) =>
      modelId === "mdl-cf2" ? TRAINED_CLASSIFICATION : TRAINED_REGRESSION,
  );
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  mlMocks.admetEndpoints.mockReset().mockResolvedValue({
    endpoints: [],
    categories: [],
    radial_axes: [],
    low_confidence_endpoints: [],
    provenance: {
      backend: "pharmaml.ml.admet",
      source: "",
      n_endpoints: 0,
      n_learned_endpoints: 0,
      shipped_ensembles: 0,
      shipped_ensembles_note: "",
      low_performance_threshold: 0.6,
      disclaimer: "",
    },
    score_url: "",
    note: "",
  });
  mlMocks.dtaRegistry.mockReset().mockResolvedValue({
    alphabets: {
      protein: { n_symbols: 25, padding_code: 0, symbols: { A: 1 }, encoding: "", source: "" },
      smiles_isomeric: { n_symbols: 64, padding_code: 0, symbols: { C: 42 }, encoding: "", source: "" },
      smiles_canonical: { n_symbols: 62, padding_code: 0, symbols: { "#": 1 }, encoding: "", source: "" },
    },
    amino_acids: Array.from("ACDEFGHIKLMNPQRSTVWY"),
    protein_features: { n_base: 23, base_columns: ["prot_length"], n_dipeptide_extras: 401, n_with_dipeptides: 424, note: "" },
    ligand_features: { family: "ecfp", n_bits: 2048, source: "" },
    paired_width: { base: 2071, with_dipeptides: 2472 },
    metrics: [{ name: "deepdta_rm2", description: "" }],
    demo_frame: { rows: 12, note: "" },
    provenance: {
      backend: "pharmaml.ml.dta",
      source: "",
      n_alphabets: 3,
      shipped_checkpoints: 0,
      shipped_checkpoints_note: "",
      disclaimer: "",
    },
    features_url: "/api/v1/dta/features",
    note: "",
  });
  conformalMocks.catalog.mockReset().mockResolvedValue(CATALOG_PAYLOAD);
  conformalMocks.conformalRegression.mockReset();
  conformalMocks.conformalClassification.mockReset();
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Open the Explainability & Uncertainty stage with the fixture dataset
 * selected and the named trained model armed (the row click at the
 * Select Dataset stage + the Compare row click drive the selection
 * exactly the way a user does). */
async function openConformalWith(modelId: string): Promise<void> {
  await renderAtStage("Select Dataset");
  const rows = await screen.findAllByText("conformal-fixture.csv");
  await userEvent.click(rows[0]!);
  await waitFor(() => {
    expect(datasetsMocks.view).toHaveBeenCalled();
  });
  await gotoStage("Compare");
  const trainedRows = await screen.findAllByText(modelId);
  await userEvent.click(trainedRows[0]!);
  await gotoStage("Explainability & Uncertainty");
}

describe("the ML conformal ARIA lane under the live locale (r567)", () => {
  it("renders the regression conformal panel's aria chrome from the dictionary with the machine knobs standing", async () => {
    await openConformalWith("mdl-cf1");

    // the four inputs/selects carry their accessible names from the
    // branch (the pre-flight aria literals, byte-identical); the
    // regression model arms the SMILES-column select
    expect(
      screen.getByLabelText(en.mlExplainability.alphaAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlExplainability.calibrationRowsAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlExplainability.testRowsAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlExplainability.smilesColumnAria),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", {
        name: en.mlExplainability.smilesNoneOption,
      }),
    ).toBeInTheDocument();

    // the machine column names ride the select's options verbatim
    expect(
      within(
        screen.getByLabelText(en.mlExplainability.smilesColumnAria),
      ).getByRole("option", { name: "smiles" }),
    ).toBeInTheDocument();

    // the calibration drive: the interval + coverage tables carry their
    // aria names from the branch with the machine rows standing
    await userEvent.click(
      screen.getByRole("checkbox", {
        name: en.mlExplainability.independenceAttestation,
      }),
    );
    conformalMocks.conformalRegression.mockResolvedValueOnce(REGRESSION_PAYLOAD);
    await userEvent.click(
      screen.getByRole("button", {
        name: en.mlExplainability.conformalButton,
      }),
    );
    await waitFor(() => {
      expect(conformalMocks.conformalRegression).toHaveBeenCalledTimes(1);
    });
    expect(
      await screen.findByLabelText(en.mlExplainability.intervalRowsAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlExplainability.coverageTableAria),
    ).toBeInTheDocument();

    // the machine interval bounds render verbatim inside the table
    const intervalsTable = screen.getByLabelText(
      en.mlExplainability.intervalRowsAria,
    );
    expect(intervalsTable).toHaveTextContent("2.1500");
    expect(intervalsTable).toHaveTextContent("2.6500");
    const coverageTable = screen.getByLabelText(
      en.mlExplainability.coverageTableAria,
    );
    expect(coverageTable).toHaveTextContent("c1ccccc1");
    expect(coverageTable).toHaveTextContent("CCO");
  });

  it("switches to Persian at runtime: the conformal panel's aria names follow, the machine rows survive", async () => {
    await openConformalWith("mdl-cf1");

    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the input arias follow with the conformal token Latin inside the
    // Persian prose
    expect(fa.mlExplainability.alphaAria).toContain("conformal");
    expect(
      screen.getByLabelText(fa.mlExplainability.alphaAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlExplainability.calibrationRowsAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlExplainability.testRowsAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlExplainability.smilesColumnAria),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText(en.mlExplainability.alphaAria),
    ).not.toBeInTheDocument();

    // the machine column names survive the switch
    expect(
      within(
        screen.getByLabelText(fa.mlExplainability.smilesColumnAria),
      ).getByRole("option", { name: "smiles" }),
    ).toBeInTheDocument();

    // the calibration drive under the Persian locale: both tables carry
    // their Persian aria names with the machine rows standing
    await userEvent.click(
      screen.getByRole("checkbox", {
        name: fa.mlExplainability.independenceAttestation,
      }),
    );
    conformalMocks.conformalRegression.mockResolvedValueOnce(REGRESSION_PAYLOAD);
    await userEvent.click(
      screen.getByRole("button", {
        name: fa.mlExplainability.conformalButton,
      }),
    );
    await waitFor(() => {
      expect(conformalMocks.conformalRegression).toHaveBeenCalledTimes(1);
    });
    const intervalsTable = await screen.findByLabelText(
      fa.mlExplainability.intervalRowsAria,
    );
    expect(intervalsTable).toHaveTextContent("2.1500");
    expect(
      screen.getByLabelText(fa.mlExplainability.coverageTableAria),
    ).toHaveTextContent("CCO");
  });

  it("the classification lane: the conditional-mode aria + the label-set and per-class tables ride the branch", async () => {
    await openConformalWith("mdl-cf2");

    // the classification model swaps the SMILES-column select for the
    // conditional-mode select; its aria rides the branch
    expect(
      screen.getByLabelText(en.mlExplainability.conditionalModeAria),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", {
        name: en.mlExplainability.conditionalSplitOption,
      }),
    ).toBeInTheDocument();

    // the classification drive: the label-set + per-class coverage
    // tables carry their aria names from the branch
    datasetsMocks.columns.mockResolvedValueOnce(CLASSIFICATION_BATCH);
    await userEvent.click(
      screen.getByRole("checkbox", {
        name: en.mlExplainability.independenceAttestation,
      }),
    );
    conformalMocks.conformalClassification.mockResolvedValueOnce(
      CLASSIFICATION_PAYLOAD,
    );
    await userEvent.click(
      screen.getByRole("button", {
        name: en.mlExplainability.conformalButton,
      }),
    );
    await waitFor(() => {
      expect(conformalMocks.conformalClassification).toHaveBeenCalledTimes(1);
    });
    expect(
      await screen.findByLabelText(en.mlExplainability.labelSetRowsAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlExplainability.perClassCoverageTableAria),
    ).toBeInTheDocument();

    // the machine prediction sets render verbatim (the class tokens are
    // the backend's own vocabulary)
    const setsTable = screen.getByLabelText(
      en.mlExplainability.labelSetRowsAria,
    );
    expect(setsTable).toHaveTextContent("0 | 1");

    // the runtime switch — the classification panel's aria names follow
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    expect(
      screen.getByLabelText(fa.mlExplainability.conditionalModeAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlExplainability.labelSetRowsAria),
    ).toHaveTextContent("0 | 1");
    expect(
      screen.getByLabelText(fa.mlExplainability.perClassCoverageTableAria),
    ).toBeInTheDocument();
    expect(fa.mlExplainability.labelSetRowsAria).toContain("conformal");
    expect(fa.mlExplainability.perClassCoverageTableAria).toContain("conformal");
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlExplainability).sort()).toEqual(
      Object.keys(en.mlExplainability).sort(),
    );

    // the English frozen anchors (the pre-flight aria literals verbatim)
    for (const [key, literal] of Object.entries({
      "alphaAria": "conformal alpha",
      "calibrationRowsAria": "conformal calibration rows",
      "testRowsAria": "conformal test rows",
      "smilesColumnAria": "conformal smiles column",
      "conditionalModeAria": "conformal conditional mode",
      "intervalRowsAria": "conformal interval rows",
      "coverageTableAria": "conformal coverage table",
      "labelSetRowsAria": "conformal label-set rows",
      "perClassCoverageTableAria": "conformal per-class coverage table",
    })) {
      expect((en.mlExplainability as Record<string, string>)[key]).toBe(literal);
    }

    // the conformal machine token stays Latin inside the Persian aria prose
    for (const key of [
      "alphaAria",
      "calibrationRowsAria",
      "testRowsAria",
      "smilesColumnAria",
      "conditionalModeAria",
      "intervalRowsAria",
      "coverageTableAria",
      "labelSetRowsAria",
      "perClassCoverageTableAria",
    ] as const) {
      expect(fa.mlExplainability[key]).toContain("conformal");
      expect(
        /[\u0600-\u06FF]/.test(fa.mlExplainability[key]),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }

    // the SMILES token stays Latin inside the Persian smiles-column aria
    expect(fa.mlExplainability.smilesColumnAria).toContain("SMILES");
  });
});
