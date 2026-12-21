import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r518 — the ML page-body's cancer cell-line
 * drug-response lane, the thirty-rounds firing continuing) — the stage
 * rides the live locale through the new ``mlDrugResponse`` branch:
 * the intro note, the registry line over the backend's own
 * metric/schema/rule vocabulary, the twelve SuggestedValueInput field
 * labels with their one-line explanations, the Run-the-analysis
 * button with its busy label, the result line with the {0}-slot
 * machine telemetry, the per-cell profile header, the ranking headers,
 * the biomarker header with its two headers, and the provenance line.
 * Every VALUE stays machine — the request's parameter block, the
 * screen telemetry, the cell/drug/feature ids, the predicted scores
 * and biomarker weights, and the backend's own screen label +
 * disclaimer verbatim; the machine tokens (ml/drugresponse.py,
 * CaDRReS, W w_d, SYNTHETIC, pearson r, rmse, logit) stay Latin
 * inside the Persian prose. The SuggestedValueInput renders
 * type="text", so jest-dom reads the STRINGIFIED machine value —
 * toHaveValue("12"), never toHaveValue(12).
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
  drugResponseRegistry: vi.fn(),
  drugResponseAnalyze: vi.fn(),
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
      drugResponseRegistry: mlMocks.drugResponseRegistry,
      drugResponseAnalyze: mlMocks.drugResponseAnalyze,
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
  dataset_id: "ds-1", name: "dr-fixture.csv", source_filename: "dr-fixture.csv",
  size_bytes: 512, shape: [12, 4], columns: ["smiles", "grp", "x"], target: "y",
  task: "regression", n_features: 1, feature_names: ["x"], classes: null, class_counts: null,
  dropped_columns: [], categorical_columns: ["smiles", "grp"], summary: {},
  created_at: "2026-11-28T00:00:00Z",
};


const DR_PROVENANCE = {
  backend: "pharmaml.ml.drugresponse",
  source: "CSOgroup/CaDRReS + SmritiChawla/Precily + burakcan-izmirli/DeepResponse",
  n_repositories: 3,
  shipped_checkpoints: 0,
  shipped_checkpoints_note: "no pretrained checkpoints ship — DeepCDR's multi-omics CNN and the external VAE weights stay external",
  screen: "SYNTHETIC — the stand-in for a CCLE/GDSC-sized table",
  disclaimer: "predicted response scores are model estimates over the synthetic screen — sensitivity rankings and biomarker weights are triage hypotheses, never clinical recommendations",
};


const DR_REGISTRY = {
  model: { family: "CaDRReS-style bilinear factorisation with a sigmoid link", formulation: "gamma = X.W; the score is the sigmoid of the bilinear form", direction: "the score is the sigmoid-linked response — higher = stronger predicted response; the sensitivity ranking is most-responsive first: highest predicted score = rank 1", telemetry_fields: ["train_losses", "final_loss", "n_observed", "pearson_r", "n_epochs"], history_note: "the trainer has no live per-epoch callback" },
  hyperparameters: { n_factors: { default: 3, max: 10 }, lr: { default: 0.1, min: 0.001, max: 0.5 }, epochs: { default: 200, max: 1000 }, l2: { default: 0.001, max: 1.0 }, seed: { default: 42, max: 2147483647 }, note: "the backend's own defaults are n_factors=10 / lr=0.1" },
  screen: { defaults: { n_cells: 12, n_drugs: 4, n_features: 8, noise: 0.05, observed: 0.85, seed: 42 }, bounds: { n_cells: "4..40", n_drugs: "2..30", n_features: "2..20", observed: "0.5..1.0" }, label: "SYNTHETIC — a seeded response screen", scale: "one response scale only — never mixed" },
  sensitivity_ranking: { schema: ["cell_line", "drug", "predicted_score", "rank"], ordering: "most-responsive first — highest predicted score = rank 1", source: "the model's whole drug axis scored per cell profile", response_limits: { profiles: "1..8", top_k_per_profile: "1..10" } },
  biomarkers: { schema: ["feature", "weight"], ordering: "sorted by |weight| descending then feature name ascending", source: "DrugResponseModel.explain_drug — the composed W w_d readout", response_limits: { top_k_per_drug: "1..10" } },
  cross_validation: { n_folds: "2..5", rule: "folds split cell lines, never (cell line, drug) pairs — n_folds must not exceed the cell count (the backend's own 422)", summary: "the across-fold means of the metric contract" },
  metrics: { keys: ["pearson", "spearman", "rmse", "mae", "n"], note: "the four numbers every response paper reports, plus n" },
  provenance: DR_PROVENANCE,
  analyze_url: "/api/v1/drugresponse/analyze",
  note: "sync-only light compute — dense bounded matrices",
};


const ANALYZE_ANSWER = {
  request: { n_cells: 12, n_drugs: 4, n_features: 8, n_factors: 3, lr: 0.1, epochs: 200, l2: 0.001, noise: 0.05, observed: 0.85, seed: 42, top_k: 5, profiles: 3, n_folds: 3 },
  screen: {
    cells: ["CELL_00", "CELL_01", "CELL_02"],
    drugs: ["DRUG_00", "DRUG_01", "DRUG_02", "DRUG_03"],
    features: ["gene_00", "gene_01", "gene_02", "gene_03", "gene_04", "gene_05", "gene_06", "gene_07"],
    n_cells: 12, n_drugs: 4, n_features: 8, n_observed: 40, n_entries: 48,
    observed_fraction: 0.833,
    label: "SYNTHETIC seeded screen — not real pharmacology",
  },
  training: { epochs_run: 200, max_epochs: 200, final_loss: 0.045, first_loss: 0.121, n_observed: 40, pearson_r: 0.93, n_factors: 3, note: "never a fabricated epoch stream" },
  metrics: { pearson: 0.93, spearman: 0.9, rmse: 0.087, mae: 0.069, n: 40 },
  ranking: {
    n_profiles: 3, n_ranked_rows_total: 12, top_k: 5,
    per_cell: {
      CELL_00: [
        { drug: "DRUG_00", predicted_score: 0.912, rank: 1 },
        { drug: "DRUG_01", predicted_score: 0.844, rank: 2 },
        { drug: "DRUG_02", predicted_score: 0.701, rank: 3 },
        { drug: "DRUG_03", predicted_score: 0.355, rank: 4 },
      ],
      CELL_01: [
        { drug: "DRUG_01", predicted_score: 0.887, rank: 1 },
        { drug: "DRUG_00", predicted_score: 0.796, rank: 2 },
        { drug: "DRUG_03", predicted_score: 0.412, rank: 3 },
        { drug: "DRUG_02", predicted_score: 0.389, rank: 4 },
      ],
      CELL_02: [
        { drug: "DRUG_02", predicted_score: 0.901, rank: 1 },
        { drug: "DRUG_01", predicted_score: 0.733, rank: 2 },
        { drug: "DRUG_00", predicted_score: 0.552, rank: 3 },
        { drug: "DRUG_03", predicted_score: 0.301, rank: 4 },
      ],
    },
    ordering: "highest predicted response score = rank 1",
  },
  biomarkers: {
    n_drugs: 4, top_k: 5,
    per_drug: {
      DRUG_00: [{ feature: "gene_03", weight: 0.412 }, { feature: "gene_07", weight: -0.365 }],
      DRUG_01: [{ feature: "gene_07", weight: 0.388 }, { feature: "gene_02", weight: 0.341 }],
      DRUG_02: [{ feature: "gene_02", weight: 0.355 }, { feature: "gene_05", weight: 0.298 }],
      DRUG_03: [{ feature: "gene_01", weight: 0.322 }, { feature: "gene_06", weight: -0.287 }],
    },
    ordering: "sorted by |weight| descending then feature name",
  },
  cross_validation: {
    n_folds: 3,
    folds: [
      { fold: 1, n_test_cells: 4, n_observed: 13, metrics: { pearson: 0.89, spearman: 0.87, rmse: 0.108, mae: 0.088, n: 13 } },
      { fold: 2, n_test_cells: 4, n_observed: 14, metrics: { pearson: 0.86, spearman: 0.84, rmse: 0.121, mae: 0.096, n: 14 } },
      { fold: 3, n_test_cells: 4, n_observed: 13, metrics: { pearson: 0.9, spearman: 0.88, rmse: 0.107, mae: 0.086, n: 13 } },
    ],
    summary: { pearson: 0.883, spearman: 0.863, rmse: 0.112, mae: 0.09, n: 13.3 },
    note: "folds split cell lines, never (cell line, drug) pairs",
  },
  provenance: DR_PROVENANCE,
  note: "triage hypotheses, never clinical recommendations",
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  mlMocks.trained.mockReset().mockResolvedValue({ models: [] });
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  mlMocks.drugResponseRegistry.mockReset().mockResolvedValue(DR_REGISTRY);
  mlMocks.drugResponseAnalyze.mockReset();
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the ML cancer cell-line drug-response lane under the live locale (r518)", () => {
  it("renders the stage's chrome from the dictionary with the machine knobs standing", async () => {
    await renderAtStage("Cancer Cell-Line Drug Response");

    // the intro note + registry line ride the branch (the machine
    // schema/rule vocabulary composed through the slots)
    await waitFor(() => {
      expect(screen.getByText(/The part13 Phase-5 lane/)).toBeInTheDocument();
    });
    const intro = screen.getByText(/The part13 Phase-5 lane/);
    expect(intro.textContent ?? "").toContain("ml/drugresponse.py");
    expect(intro.textContent ?? "").toContain("the composed W w_d biomarker readout");
    expect(intro.textContent ?? "").toContain("The metric contract: 5 keys");
    expect(intro.textContent ?? "").toContain("cell_line / drug / predicted_score / rank");
    expect(intro.textContent ?? "").toContain(
      "folds split cell lines, never (cell line, drug) pairs",
    );

    // the thirteen field labels ride the branch (the SuggestedValueInput
    // accessible names are the visible labels); the values stay
    // machine at the route's defaults
    for (const label of [
      en.mlDrugResponse.nCellsLabel, en.mlDrugResponse.nDrugsLabel,
      en.mlDrugResponse.nFeaturesLabel, en.mlDrugResponse.nFactorsLabel,
      en.mlDrugResponse.learningRateLabel, en.mlDrugResponse.epochsLabel,
      en.mlDrugResponse.ridgePenaltyLabel, en.mlDrugResponse.noiseScaleLabel,
      en.mlDrugResponse.observedShareLabel, en.mlDrugResponse.seedLabel,
      en.mlDrugResponse.topKPerProfileLabel, en.mlDrugResponse.profilesLabel,
      en.mlDrugResponse.cvFoldsLabel,
    ] as const) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(
      screen.getByRole("button", { name: en.mlDrugResponse.runAnalysisButton }),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the tokens stay Latin, the machine values survive", async () => {
    await renderAtStage("Cancer Cell-Line Drug Response");
    await waitFor(() => {
      expect(screen.getByText(/The metric contract: 5 keys/)).toBeInTheDocument();
    });

    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the intro + registry line follow with the tokens Latin
    const intro = screen.getByText(/مسیرِ Phase-5ِ part13/);
    expect(intro.textContent ?? "").toContain("ml/drugresponse.py");
    expect(intro.textContent ?? "").toContain("CaDRReS");
    expect(intro.textContent ?? "").toContain("قراردادِ سنجه: 5 کلید");
    expect(intro.textContent ?? "").toContain("cell_line / drug / predicted_score / rank");
    expect(screen.queryByText(/The part13 Phase-5 lane/)).not.toBeInTheDocument();

    // the field labels follow through the branch while the input
    // VALUES stay machine (the text input's value is the STRINGIFIED
    // machine state)
    expect(screen.getByLabelText(fa.mlDrugResponse.nCellsLabel)).toHaveValue("12");
    expect(screen.getByLabelText(fa.mlDrugResponse.cvFoldsLabel)).toHaveValue("3");
    expect(
      screen.getByRole("button", { name: fa.mlDrugResponse.runAnalysisButton }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(en.mlDrugResponse.nCellsLabel)).not.toBeInTheDocument();
  });

  it("the analyze drive: the result line + the ranking/biomarker tables ride the templates with the machine payloads standing", async () => {
    mlMocks.drugResponseAnalyze.mockResolvedValueOnce(ANALYZE_ANSWER);
    await renderAtStage("Cancer Cell-Line Drug Response");
    await userEvent.click(
      screen.getByRole("button", { name: en.mlDrugResponse.runAnalysisButton }),
    );
    await waitFor(() => {
      expect(mlMocks.drugResponseAnalyze).toHaveBeenCalledTimes(1);
    });
    // the default parameter block becomes the honest machine request
    expect(mlMocks.drugResponseAnalyze).toHaveBeenCalledWith({
      n_cells: 12, n_drugs: 4, n_features: 8, n_factors: 3, lr: 0.1, epochs: 200,
      l2: 0.001, noise: 0.05, observed: 0.85, seed: 42, top_k: 5, profiles: 3, n_folds: 3,
    });

    // the result line rides the template with the machine slots
    await waitFor(() => {
      expect(screen.getByText(/12×4 screen/)).toBeInTheDocument();
    });
    const line = screen.getByText(/12×4 screen/);
    expect(line.textContent ?? "").toContain("12×4 screen (SYNTHETIC)");
    expect(line.textContent ?? "").toContain("40/48 observed entries (83%)");
    expect(line.textContent ?? "").toContain(
      "the fit: 200/200 epochs (final loss 0.0450, pearson r 0.930)",
    );
    expect(line.textContent ?? "").toContain("rmse 0.087");
    expect(line.textContent ?? "").toContain(
      "cross-cell-line CV: 3 folds, mean rmse 0.112",
    );

    // the profile headers + the ranking/biomarker headers ride the
    // branch; the machine ids + estimates stand
    expect(screen.getByText(/CELL_00 — top 4 of 4/)).toBeInTheDocument();
    expect(
      screen.getAllByText(en.mlDrugResponse.headerPredicted).length,
    ).toBeGreaterThanOrEqual(3);
    expect(
      screen.getAllByText(/biomarker weights \(the composed W w_d readout\)/).length,
    ).toBeGreaterThanOrEqual(4);
    expect(
      screen.getAllByText(en.mlDrugResponse.headerWeight).length,
    ).toBeGreaterThanOrEqual(4);
    expect(screen.getAllByText("gene_03").length).toBeGreaterThanOrEqual(1);

    // the runtime switch — the Persian result line follows with the
    // machine telemetry surviving
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    const persianLine = screen.getByText(/صفحهٔ 12×4/);
    expect(persianLine.textContent ?? "").toContain("صفحهٔ 12×4 (SYNTHETIC)");
    expect(persianLine.textContent ?? "").toContain("40/48 ورودیِ مشاهده‌شده (83%)");
    expect(persianLine.textContent ?? "").toContain("pearson r 0.930");
    expect(persianLine.textContent ?? "").toContain("rmse 0.087");
    expect(persianLine.textContent ?? "").toContain("میانگینِ rmse 0.112");
    // the ranking + biomarker tables each carry the Persian headers
    expect(
      screen.getAllByText(fa.mlDrugResponse.headerWeight).length,
    ).toBeGreaterThanOrEqual(3);
    expect(
      screen.getAllByText(fa.mlDrugResponse.headerPredicted).length,
    ).toBeGreaterThanOrEqual(3);
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /پاسخِ داروییِ ردهٔ سلولیِ سرطان/ }),
    );

    await waitFor(() => {
      expect(screen.getByText(/مسیرِ Phase-5ِ part13/)).toBeInTheDocument();
    });
    expect(screen.getByLabelText(fa.mlDrugResponse.nCellsLabel)).toHaveValue("12");
    expect(
      screen.getByRole("button", { name: fa.mlDrugResponse.runAnalysisButton }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(en.mlDrugResponse.nCellsLabel)).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlDrugResponse).sort()).toEqual(
      Object.keys(en.mlDrugResponse).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    for (const [key, literal] of Object.entries({
      "registryLineTemplate": "The metric contract: {0} keys; the ranking schema {1} — {2}; {3}.",
      "ridgePenaltyLabel": "L2 penalty",
      "ridgePenaltyExplanation": "Ridge shrinkage on the factor weights — larger values trade fit for stability.",
      "cvFoldsLabel": "CV folds",
      "cvFoldsExplanation": "Cross-cell-line folds behind the generalization RMSE — folds split cell lines, so folds may not exceed the cell count.",
      "runAnalysisButton": "Run the analysis",
      "fittingLabel": "Fitting…",
      "resultLineTemplate": "{0}×{1} screen (SYNTHETIC) · {2}/{3} observed entries ({4}%) · the fit: {5}/{6} epochs (final loss {7}, pearson r {8}) · rmse {9} · cross-cell-line CV: {10} folds, mean rmse {11}",
      "profileHeaderTemplate": "{0} — top {1} of {2} (highest predicted score = rank 1)",
      "headerRank": "rank",
      "headerDrug": "drug",
      "headerPredicted": "predicted score (model estimate)",
      "biomarkerHeaderTemplate": "{0} — top {1} biomarker weights (the composed W w_d readout)",
      "headerFeature": "feature",
      "headerWeight": "weight (logit contribution)",
      "provenanceLineTemplate": "provenance {0} — {1} shipped checkpoints (the honest absence, stated) · the served screen: {2} · {3}",
    })) {
      expect((en.mlDrugResponse as Record<string, string>)[key]).toBe(literal);
    }
    expect(en.mlDrugResponse.introNote).toBe(
      "The part13 Phase-5 lane over the REAL in-tree backend (ml/drugresponse.py — the CaDRReS-style bilinear factorisation with its sigmoid link, the per-cell sensitivity ranking, the composed W w_d biomarker readout, and the cross-cell-line validation folds): the seeded screen, the fit, the predicted response-score matrix, the metric contract on the observed entries, and the ranked drugs per cell profile. No pretrained checkpoints ship; the screen is SYNTHETIC — one response scale only, never real pharmacology, never a clinical recommendation.",
    );

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.mlDrugResponse.introNote).toContain("ml/drugresponse.py");
    expect(fa.mlDrugResponse.introNote).toContain("W w_d");
    expect(fa.mlDrugResponse.registryLineTemplate).toContain("رتبه‌بندی");
    expect(fa.mlDrugResponse.resultLineTemplate).toContain("SYNTHETIC");
    expect(fa.mlDrugResponse.resultLineTemplate).toContain("pearson r");
    expect(fa.mlDrugResponse.resultLineTemplate).toContain("rmse");
    expect(fa.mlDrugResponse.biomarkerHeaderTemplate).toContain("W w_d");
    expect(fa.mlDrugResponse.headerWeight).toContain("logit");
    expect(fa.mlDrugResponse.provenanceLineTemplate).toContain("provenance");

    // the placeholder parity — every slot the English template carries
    // renders in BOTH locales
    expect(en.mlDrugResponse.resultLineTemplate).toContain("{11}");
    expect(fa.mlDrugResponse.resultLineTemplate).toContain("{11}");
    expect(en.mlDrugResponse.cvFoldsExplanation).toContain("cell count");
    expect(fa.mlDrugResponse.cvFoldsExplanation).toContain("رده‌های سلولی");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.mlDrugResponse)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
