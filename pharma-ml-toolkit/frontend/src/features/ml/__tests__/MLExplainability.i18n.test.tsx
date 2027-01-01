import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { parseExplainResult } from "@/services/ml/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r525 — the ML page-body's explainability lane, the
 * thirty-rounds firing continuing) — the stage's two cards ride the
 * live locale through the new ``mlExplainability`` branch: the
 * select-first note, the max-rows and figure-artifacts labels, the
 * explain button with its busy label, the model/dataset line, the
 * intro note, the workflow-artifacts title, the conformal card's
 * title + description + labels + option display names + button +
 * intro note, and the catalog-error/slice/result-line templates with
 * the interval/label-set tables' headers.
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; every VALUE stays machine — the SHAP engine's own report
 * lines, the alpha/radius/coverage telemetry, the class names, the
 * plot aria/hover chrome, and the backend's own family-catalog
 * notes. The machine tokens (SHAP, /api/v1/ml/explain,
 * shap_summary, beeswarm, permutation-importance, prediction_sd,
 * uncertainty_threshold, conformal-regression,
 * conformal-classification, split, label, n_test, n_covered,
 * prediction_set, set_size) stay Latin inside the Persian prose.
 *
 * Services are mocked at the network boundary only; the page, its
 * subcomponents, their state machines, and the DOM are the real ones.
 */

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn(), view: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list, view: datasetsMocks.view },
}));

const mlMocks = vi.hoisted(() => ({
  trained: vi.fn(),
  trainedView: vi.fn(),
  catalog: vi.fn(),
  explain: vi.fn(),
  meCatalog: vi.fn(),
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
      explain: mlMocks.explain,
    },
    modelEvaluationApi: {
      ...actual.modelEvaluationApi,
      catalog: mlMocks.meCatalog,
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

const artifactsMocks = vi.hoisted(() => ({
  download: vi.fn(),
  list: vi.fn(),
}));
vi.mock("@/services/artifacts/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/artifacts/client")>();
  return {
    ...actual,
    artifactsApi: {
      ...actual.artifactsApi,
      download: artifactsMocks.download,
      list: artifactsMocks.list,
    },
  };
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
  name: "xai-fixture.csv",
  source_filename: "xai-fixture.csv",
  size_bytes: 512,
  shape: [24, 4],
  columns: ["smiles", "grp", "x"],
  target: "y",
  task: "classification",
  n_features: 1,
  feature_names: ["x"],
  classes: [0, 1],
  class_counts: { "0": 12, "1": 12 },
  dropped_columns: [],
  categorical_columns: ["smiles", "grp"],
  summary: {},
  created_at: "2026-11-28T00:00:00Z",
};

const INDEPENDENT_DATASET: DatasetView = {
  ...DATASET,
  dataset_id: "ds-2",
  name: "independent-xai-fixture.csv",
  source_filename: "independent-xai-fixture.csv",
};

const TRAINED = {
  model_id: "tm-1",
  name: "random_forest",
  task: "classification",
  dataset_id: "ds-1",
  target: "y",
  features: ["x"],
  n_train_rows: 20,
  best_params: {},
  cv_scores: [1.0, 1.0],
  cv_mean: 1.0,
  cv_std: 0.0,
  fit_seconds: 0.02,
  created_at: "2026-11-28T00:00:00Z",
};

// the sync SHAP answer, stubbed off the route's real wire shape and
// parsed through the REAL runtime parser (the engine's own report
// lines render verbatim inside the shared result card)
const EXPLAIN_WIRE = {
  explain: {
    model_id: "tm-1",
    model_name: "random_forest",
    task: "classification",
    engine: "shap_summary",
    n_rows_available: 24,
    n_samples: 24,
    n_features: 2,
    base_value: 0.5,
    ranking: [
      { feature: "x1", mean_abs_shap: 0.083 },
      { feature: "x2", mean_abs_shap: 0.041 },
    ],
    preview: {
      max_features: 50,
      features: ["x1", "x2"],
      values: [[0.1, -0.2], [-0.3, 0.05], [0.02, 0.11]],
      feature_values: [[1.0, 2.0], [0.5, 1.5], [1.2, 0.7]],
    },
    artifacts: [
      {
        artifact_id: "art-shap-imp",
        kind: "figure",
        filename: "shap-importance.png",
        content_type: "image/png",
        size_bytes: 4321,
        sha256: "a".repeat(64),
        created_at: "2026-12-05T00:00:02Z",
        meta: { model_id: "tm-1" },
        provenance: { workflow: "ml", model_id: "tm-1" },
        download_url: "/api/v1/artifacts/art-shap-imp/download",
      },
    ],
  },
};

const ME_CATALOG = {
  notes: ["the family catalog's own honest note renders verbatim"],
  paths: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET, INDEPENDENT_DATASET] });
  datasetsMocks.view.mockReset().mockResolvedValue(DATASET);
  mlMocks.trained.mockReset().mockResolvedValue({ models: [TRAINED] });
  mlMocks.trainedView.mockReset().mockResolvedValue(TRAINED);
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  mlMocks.explain.mockReset();
  mlMocks.meCatalog.mockReset().mockResolvedValue(ME_CATALOG);
  artifactsMocks.list.mockReset().mockResolvedValue([]);
  artifactsMocks.download.mockReset();
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Open the Explainability stage with the fixture dataset selected and
 * the session's one trained model armed (the row click at the Select
 * Dataset stage + the model option at the Evaluate stage drive the
 * selection exactly the way a user does). */
async function openExplainabilityArmed(): Promise<void> {
  await renderAtStage("Select Dataset");
  await waitFor(() => {
    expect(datasetsMocks.list).toHaveBeenCalled();
  });
  await userEvent.click(screen.getAllByText(DATASET.name)[0]!);
  await waitFor(() => {
    expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
  });
  await userEvent.click(
    screen.getByRole("button", { name: /Evaluate — Inspect Predictions/ }),
  );
  const modelSelect = await waitFor(() => {
    const select = screen.getByLabelText(
      en.mlEvaluate.modelSelectLabel,
    ) as HTMLSelectElement;
    expect(select.options.length).toBeGreaterThan(1);
    return select;
  });
  await userEvent.selectOptions(modelSelect, "tm-1");
  await waitFor(() => {
    expect(mlMocks.trainedView).toHaveBeenCalledWith("tm-1");
  });
  await userEvent.click(
    screen.getByRole("button", { name: /Explainability & Uncertainty/ }),
  );
}

describe("the ML explainability lane under the live locale (r525)", () => {
  it("renders the twin cards' chrome from the dictionary with the machine knobs standing", async () => {
    await openExplainabilityArmed();

    // the explain card's labels + intro + model line ride the branch
    await waitFor(() => {
      expect(screen.getByText(en.mlExplainability.maxRowsLabel)).toBeInTheDocument();
    });
    expect(screen.getByText(en.mlExplainability.figureArtifactsLabel)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlExplainability.explainButton }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("model random_forest · dataset ds-1")).toHaveLength(2);
    await waitFor(() => {
      expect(screen.getByText(/The explain lane rides POST \/api\/v1\/ml\/explain/)).toBeInTheDocument();
    });
    const intro = screen.getByText(/The explain lane rides POST/);
    expect(intro.textContent ?? "").toContain("shap_summary");
    expect(intro.textContent ?? "").toContain("permutation-importance");
    expect(intro.textContent ?? "").toContain("prediction_sd");

    // the conformal card's header + labels + options ride the branch
    expect(screen.getByText(en.mlExplainability.conformalTitle)).toBeInTheDocument();
    expect(screen.getByText(en.mlExplainability.conformalDescription)).toBeInTheDocument();
    expect(screen.getByText(en.mlExplainability.alphaLabel)).toBeInTheDocument();
    expect(screen.getByText(en.mlExplainability.calibrationRowsLabel)).toBeInTheDocument();
    expect(screen.getByText(en.mlExplainability.testRowsLabel)).toBeInTheDocument();
    expect(screen.getByText(en.mlExplainability.conditionalLabel)).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "split (marginal)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "label (label-conditional)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlExplainability.conformalButton }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText(/The calibration and test slices ride/)).toBeInTheDocument();
    });
    // the backend's own catalog note renders verbatim beside it
    expect(
      screen.getByText(/the family catalog's own honest note/),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the tokens stay Latin, the machine knobs survive", async () => {
    await openExplainabilityArmed();
    await waitFor(() => {
      expect(screen.getByText(en.mlExplainability.conformalTitle)).toBeInTheDocument();
    });

    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the explain card follows with the tokens Latin
    expect(screen.getByText(fa.mlExplainability.maxRowsLabel)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.mlExplainability.explainButton }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("مدل random_forest · مجموعه‌داده ds-1")).toHaveLength(2);
    const intro = screen.getByText(/مسیرِ تفسیر سوارِ POST/);
    expect(intro.textContent ?? "").toContain("shap_summary");
    expect(intro.textContent ?? "").toContain("permutation-importance");
    expect(screen.queryByText(/The explain lane rides POST/)).not.toBeInTheDocument();

    // the conformal card follows; the tokens + option values survive
    expect(screen.getByText(fa.mlExplainability.conformalTitle)).toBeInTheDocument();
    expect(screen.getByText(fa.mlExplainability.alphaLabel)).toBeInTheDocument();
    expect(screen.getByText(fa.mlExplainability.calibrationRowsLabel)).toBeInTheDocument();
    expect(screen.getByText(fa.mlExplainability.conditionalLabel)).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "split (حاشیه‌ای)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "label (شرطی-بر-برچسب)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.mlExplainability.conformalButton }),
    ).toBeInTheDocument();
    // the backend's own catalog note survives verbatim
    expect(
      screen.getByText(/the family catalog's own honest note/),
    ).toBeInTheDocument();
  });

  it("the explain drive: the round trip fires and the shared result card renders the engine's own report", async () => {
    mlMocks.explain.mockResolvedValueOnce({
      mode: "sync",
      explain: parseExplainResult(EXPLAIN_WIRE, "r525 fixture"),
    });
    await openExplainabilityArmed();
    await waitFor(() => {
      expect(screen.getByText(en.mlExplainability.explainButton)).toBeInTheDocument();
    });

    await userEvent.click(
      screen.getByRole("button", { name: en.mlExplainability.explainButton }),
    );
    await waitFor(() => {
      expect(mlMocks.explain).toHaveBeenCalledTimes(1);
    });
    // the default knobs become the honest machine request
    expect(mlMocks.explain).toHaveBeenCalledWith({
      modelId: "tm-1",
      datasetId: null,
      maxRows: 200,
      figure: true,
      mode: "sync",
    });

    // the shared result card renders the engine's own answer verbatim
    // (machine report lines, never dictionary chrome)
    await waitFor(() => {
      expect(screen.getByText("engine: shap_summary")).toBeInTheDocument();
    });
    expect(screen.getByText("model: random_forest")).toBeInTheDocument();
    expect(screen.getByText("explained 24 of 24 rows")).toBeInTheDocument();

    // the runtime switch — the card + its report survive
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    expect(
      screen.getByRole("button", { name: fa.mlExplainability.explainButton }),
    ).toBeInTheDocument();
    expect(screen.getByText("engine: shap_summary")).toBeInTheDocument();
    expect(
      screen.getByText(fa.mlExplainability.workflowArtifactsTitle),
    ).toBeInTheDocument();
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /تفسیرپذیری و عدم‌قطعیت/ }),
    );

    // no trained model selected yet — the Persian select-first notes
    // render on both cards
    expect(screen.getByText(fa.mlExplainability.selectFirstNote)).toBeInTheDocument();
    expect(
      screen.getByText(fa.mlExplainability.conformalSelectFirstNote),
    ).toBeInTheDocument();
    expect(screen.queryByText(en.mlExplainability.selectFirstNote)).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlExplainability).sort()).toEqual(
      Object.keys(en.mlExplainability).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the JSX &apos; renders the real apostrophe)
    for (const [key, literal] of Object.entries({
      "maxRowsLabel": "max rows",
      "figureArtifactsLabel": "figure artifacts",
      "explainButton": "Run the SHAP explanation",
      "explainingLabel": "Explaining…",
      "modelDatasetLineTemplate": "model {0} · dataset {1}",
      "workflowArtifactsTitle": "ML workflow artifacts",
      "conformalTitle": "Conformal calibration",
      "alphaLabel": "alpha",
      "calibrationRowsLabel": "calibration rows",
      "testRowsLabel": "test rows",
      "smilesColumnLabel": "SMILES column (scaffold coverage)",
      "smilesNoneOption": "(none — no coverage table)",
      "conditionalLabel": "conditional mode",
      "conditionalSplitOption": "split (marginal)",
      "conditionalLabelOption": "label (label-conditional)",
      "conformalButton": "Run the conformal calibration",
      "calibratingLabel": "Calibrating…",
      "catalogErrorTemplate": "the family catalog could not be fetched: {0}",
      "sliceLineTemplate": "slice assembled: {0} calibration rows · {1} test rows · skipped {2} non-numeric/label-less rows · dataset {3} rows",
      "sliceTruncatedSuffix": " (column fetches truncated)",
      "sliceSmilesSuffixTemplate": " · SMILES column \"{0}\"",
      "regLineTemplate": "split-conformal intervals — alpha {0} · radius {1} · mean width {2} · {3} calibration rows · rank {4}",
      "intervalPlotTitle": "interval plot — the prediction per test row with the conformal lower/upper bounds",
      "noIntervalsNote": "the answer carries no per-row intervals — no interval plot is possible; the aggregate blocks below stay the honest summary",
      "headerRow": "row",
      "headerPrediction": "prediction",
      "headerLower": "lower",
      "headerUpper": "upper",
      "first20IntervalsTemplate": "first 20 of {0} interval rows rendered",
      "empiricalCoverageTemplate": "empirical coverage (never the guarantee): {0}{1} covered{2}",
      "headerScaffoldGroup": "scaffold/group",
      "headerNTest": "n_test",
      "headerMeanSize": "mean size",
      "clsLineTemplate": "conformal label sets — alpha {0} · conditional {1} · {2} calibration rows · classes {3}{4}",
      "thresholdSuffixTemplate": " · threshold {0}",
      "labelThresholdsTemplate": "label-conditional thresholds: {0}",
      "headerPredictionSet": "prediction_set",
      "headerSetSize": "set_size",
      "headerCovered": "covered",
      "first20LabelSetsTemplate": "first 20 of {0} label-set rows rendered",
      "clsNoPlotNote": "label sets are categorical — no numeric lower/upper per row, so no interval plot exists for this lane; the empirical coverage line and the per-class table stay the honest summary",
      "clsEmpiricalTemplate": "empirical coverage (never the guarantee): {0}{1} covered{2} · mean set size {3}",
      "headerClass": "class",
    })) {
      expect((en.mlExplainability as Record<string, string>)[key]).toBe(literal);
    }
    expect(en.mlExplainability.selectFirstNote).toBe(
      "Select a trained model in Evaluate or Compare — the SHAP explanation runs over that model's own training dataset's feature matrix (a bounded, explicitly reported sample).",
    );
    expect(en.mlExplainability.introNote).toBe(
      "The explain lane rides POST /api/v1/ml/explain — the real pharmaml.ml.explain.shap_summary engine (the tree-family SHAP lane) over the first max_rows rows of the model's dataset: the per-feature mean |SHAP| ranking, the bounded beeswarm preview, and the optional importance + beeswarm figure artifacts (digest-verified downloads below). Non-tree estimators are refused honestly with the engine's own message naming the permutation-importance sibling. The uncertainty surface that also runs today is the Applicability Domain stage's bootstrap ensemble (stage 10): per-row prediction_sd, the uncertainty_threshold cut and the reliable verdict.",
    );
    expect(en.mlExplainability.conformalDescription).toBe(
      "Distribution-free interval and label-set calibration for a selected model, evaluated only on a separate registered dataset distinct from its training data — through the model-evaluation family's conformal-regression and conformal-classification routes.",
    );

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.mlExplainability.selectFirstNote).toContain("SHAP");
    expect(fa.mlExplainability.introNote).toContain("/api/v1/ml/explain");
    expect(fa.mlExplainability.introNote).toContain("shap_summary");
    expect(fa.mlExplainability.introNote).toContain("beeswarm");
    expect(fa.mlExplainability.introNote).toContain("permutation-importance");
    expect(fa.mlExplainability.introNote).toContain("prediction_sd");
    expect(fa.mlExplainability.conformalDescription).toContain("conformal-regression");
    expect(fa.mlExplainability.conformalDescription).toContain("conformal-classification");
    expect(fa.mlExplainability.conformalIntroNote).toContain("Split/CV");
    expect(fa.mlExplainability.regLineTemplate).toContain("alpha {0}");
    expect(fa.mlExplainability.sliceSmilesSuffixTemplate).toContain("SMILES");
    expect(fa.mlExplainability.headerNTest).toBe("n_test");
    expect(fa.mlExplainability.headerPredictionSet).toBe("prediction_set");

    // the placeholder parity — every slot the English template carries
    // renders in BOTH locales
    expect(en.mlExplainability.modelDatasetLineTemplate).toContain("{1}");
    expect(fa.mlExplainability.modelDatasetLineTemplate).toContain("{1}");
    expect(en.mlExplainability.regLineTemplate).toContain("{4}");
    expect(fa.mlExplainability.regLineTemplate).toContain("{4}");
    expect(en.mlExplainability.clsLineTemplate).toContain("{4}");
    expect(fa.mlExplainability.clsLineTemplate).toContain("{4}");
    expect(en.mlExplainability.clsEmpiricalTemplate).toContain("{3}");
    expect(fa.mlExplainability.clsEmpiricalTemplate).toContain("{3}");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters; the genuinely-Latin canonical values —
    // the payload column names n_test/n_covered/prediction_set/set_size
    // — are exempted by name)
    const latinExempt = new Set([
      "headerNTest", "headerNCovered", "headerPredictionSet", "headerSetSize",
    ]);
    for (const [key, value] of Object.entries(fa.mlExplainability)) {
      if (latinExempt.has(key)) {
        continue;
      }
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
