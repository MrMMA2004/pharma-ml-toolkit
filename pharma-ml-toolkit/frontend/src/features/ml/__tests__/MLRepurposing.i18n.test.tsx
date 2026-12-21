import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r516 — the ML page-body's drug repurposing lane,
 * the thirty-rounds firing continuing) — the stage rides the live
 * locale through the new ``mlRepurposing`` branch: the intro note,
 * the registry line over the backend's own strategy/metric/schema
 * vocabulary, the eleven SuggestedValueInput field labels with their
 * one-line explanations, the Run-the-screen button with its busy
 * label, the result line with the {0}-slot machine telemetry (and the
 * stopped-before-diverging suffix), the per-profile header, the three
 * table headers, and the provenance line.
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; every VALUE stays machine — the request's parameter block,
 * the screen geometry and counts, the epochs/RMSE/rmse/accuracy
 * telemetry, the cell/drug ids, the predicted IC50 estimates, and the
 * backend's own screen label + disclaimer rendered verbatim. The
 * machine tokens (ml/response_model.py, CaDRReS, DeepResponse,
 * RepurposingInferenceEngine, SELFormer/CNN/FiLM, SYNTHETIC, IC50,
 * rmse, accuracy) stay Latin inside the Persian prose. The
 * SuggestedValueInput renders type="text", so jest-dom reads the
 * STRINGIFIED machine value — toHaveValue("12"), never toHaveValue(12).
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
  repurposingRegistry: vi.fn(),
  repurposingScreen: vi.fn(),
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
      repurposingRegistry: mlMocks.repurposingRegistry,
      repurposingScreen: mlMocks.repurposingScreen,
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
  dataset_id: "ds-1", name: "rp-fixture.csv", source_filename: "rp-fixture.csv",
  size_bytes: 512, shape: [12, 4], columns: ["smiles", "grp", "x"], target: "y",
  task: "regression", n_features: 1, feature_names: ["x"], classes: null, class_counts: null,
  dropped_columns: [], categorical_columns: ["smiles", "grp"], summary: {},
  created_at: "2026-11-28T00:00:00Z",
};

const RP_PROVENANCE = {
  backend: "pharmaml.ml.response_model",
  source: "CSB5/CaDRReS + burakcan-izmirli/DeepResponse + SmritiChawla/Precily",
  n_repositories: 3,
  shipped_checkpoints: 0,
  shipped_checkpoints_note: "the SELFormer/CNN/FiLM hybrid is NOT shipped — this lane ships the recommender that trains in-tree",
  screen: "SYNTHETIC — the stand-in for a GDSC-sized table",
  disclaimer: "predicted IC50 values are model estimates over the synthetic screen — repurposing candidates are ranked hypotheses for triage, never clinical recommendations",
};

const RP_REGISTRY = {
  split_strategies: {
    within_table: ["random", "cell_stratified", "drug_stratified", "drug_cell_stratified"],
    cross_domain: "cross_domain_split — the fifth strategy",
    source: "DeepResponse's five split strategies, verbatim",
  },
  model: { family: "caDRReS-style matrix factorisation", formulation: "S = mu + b_p + b_q + P.Q^T", direction: "the matrix reads IC50 (lower = more sensitive)", telemetry_fields: ["history", "observed_rmse", "stopped_early"], history_note: "the trainer has no live per-epoch callback" },
  hyperparameters: { n_factors: { default: 3, max: 10 }, lr: { default: 0.05, min: 0.001, max: 0.5 }, max_epochs: { default: 200, max: 1000 }, seed: { default: 42, max: 2147483647 }, note: "the backend's own defaults are n_factors=10 / lr=0.01" },
  screen: { defaults: { n_cells: 12, n_drugs: 8, n_features: 6, noise: 0.3, observed: 0.8, seed: 42 }, bounds: { n_cells: "4..40", n_drugs: "3..30", n_features: "2..20", observed: "0.3..1.0" }, label: "SYNTHETIC — a seeded IC50 screen" },
  repurposing: { schema: ["cell_line", "drug", "predicted_ic50", "rank"], ordering: "most-sensitive first — lowest predicted IC50 = rank 1", source: "DeepResponse's RepurposingInferenceEngine concept", response_limits: { profiles: "1..8", top_k_per_profile: "1..10" } },
  metrics: { keys: ["rmse", "mae", "r2", "pcc", "scc", "accuracy", "precision", "recall", "f1", "mcc"], threshold: 6.0, note: "DeepResponse's metric contract on the observed entries" },
  provenance: RP_PROVENANCE,
  screen_url: "/api/v1/repurposing/screen",
  note: "sync-only light compute — dense bounded matrices",
};

const SCREEN_ANSWER = {
  request: { n_cells: 12, n_drugs: 8, n_features: 6, n_factors: 3, lr: 0.05, max_epochs: 200, noise: 0.3, observed: 0.8, seed: 42, top_k: 5, profiles: 3 },
  screen: {
    cells: ["C01", "C02", "C03"],
    drugs: ["D01", "D02", "D03", "D04", "D05", "D06", "D07", "D08"],
    features: ["F1", "F2", "F3", "F4", "F5", "F6"],
    n_cells: 12, n_drugs: 8, n_features: 6, n_observed: 77, n_entries: 96,
    observed_fraction: 0.802,
    label: "SYNTHETIC seeded screen — not real pharmacology",
  },
  training: {
    epochs_run: 143, max_epochs: 200, stopped_early: false, observed_rmse: 0.512,
    first_epoch_rmse: 1.918, first_epoch: 1, first_epoch_ndcg: 0.61, n_factors: 3,
    note: "never a fabricated epoch stream",
  },
  metrics: { rmse: 0.512, mae: 0.401, r2: 0.79, pcc: 0.89, scc: 0.88, accuracy: 0.9, precision: 0.8, recall: 0.75, f1: 0.77, mcc: 0.7 },
  candidates: {
    n_profiles: 3,
    n_ranked_rows_total: 24,
    top_k: 5,
    per_profile: {
      C01: [
        { drug: "D03", predicted_ic50: 2.11, rank: 1 },
        { drug: "D07", predicted_ic50: 2.84, rank: 2 },
        { drug: "D01", predicted_ic50: 3.05, rank: 3 },
        { drug: "D05", predicted_ic50: 3.42, rank: 4 },
        { drug: "D02", predicted_ic50: 3.97, rank: 5 },
      ],
      C02: [
        { drug: "D05", predicted_ic50: 2.44, rank: 1 },
        { drug: "D01", predicted_ic50: 2.9, rank: 2 },
        { drug: "D08", predicted_ic50: 3.16, rank: 3 },
        { drug: "D03", predicted_ic50: 3.58, rank: 4 },
        { drug: "D06", predicted_ic50: 3.71, rank: 5 },
      ],
      C03: [
        { drug: "D08", predicted_ic50: 2.63, rank: 1 },
        { drug: "D02", predicted_ic50: 2.72, rank: 2 },
        { drug: "D04", predicted_ic50: 3.21, rank: 3 },
        { drug: "D05", predicted_ic50: 3.66, rank: 4 },
        { drug: "D07", predicted_ic50: 3.88, rank: 5 },
      ],
    },
    ordering: "lowest predicted IC50 = rank 1 (most sensitive first)",
  },

  provenance: RP_PROVENANCE,
  note: "ranked hypotheses for triage, never clinical recommendations",
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  mlMocks.trained.mockReset().mockResolvedValue({ models: [] });
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  mlMocks.repurposingRegistry.mockReset().mockResolvedValue(RP_REGISTRY);
  mlMocks.repurposingScreen.mockReset();
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the ML drug repurposing lane under the live locale (r516)", () => {
  it("renders the stage's chrome from the dictionary with the machine knobs standing", async () => {
    await renderAtStage("Drug Repurposing");

    // the intro note + registry line ride the branch (the machine
    // strategy/schema vocabulary rides the slots)
    await waitFor(() => {
      expect(screen.getByText(/The part13 Phase-5 lane/)).toBeInTheDocument();
    });
    const intro = screen.getByText(/The part13 Phase-5 lane/);
    expect(intro.textContent ?? "").toContain("ml/response_model.py");
    expect(intro.textContent ?? "").toContain("SELFormer/CNN/FiLM");
    expect(
      screen.getByText(/Strategies: random · cell_stratified/),
    ).toBeInTheDocument();
    expect(intro.textContent ?? "").toContain(
      "the metric contract: 10 keys at threshold 6",
    );
    expect(intro.textContent ?? "").toContain(
      "cell_line / drug / predicted_ic50 / rank",
    );

    // the eleven field labels ride the branch (the SuggestedValueInput
    // accessible names are the visible labels); the values stay machine
    for (const label of [
      en.mlRepurposing.nCellsLabel, en.mlRepurposing.nDrugsLabel,
      en.mlRepurposing.nFeaturesLabel, en.mlRepurposing.nFactorsLabel,
      en.mlRepurposing.learningRateLabel, en.mlRepurposing.maxEpochsLabel,
      en.mlRepurposing.noiseScaleLabel, en.mlRepurposing.observedShareLabel,
      en.mlRepurposing.seedLabel, en.mlRepurposing.topKPerProfileLabel,
      en.mlRepurposing.profilesLabel,
    ] as const) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(
      screen.getByRole("button", { name: en.mlRepurposing.runScreenButton }),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the tokens stay Latin, the machine values survive", async () => {
    await renderAtStage("Drug Repurposing");
    await waitFor(() => {
      expect(screen.getByText(/Strategies: random · cell_stratified/)).toBeInTheDocument();
    });

    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the intro + registry line follow with the tokens Latin
    const intro = screen.getByText(/مسیرِ Phase-5ِ part13/);
    expect(intro.textContent ?? "").toContain("CaDRReS");
    expect(intro.textContent ?? "").toContain("SYNTHETIC");
    expect(intro.textContent ?? "").toContain("راهبردها: random · cell_stratified");
    expect(screen.queryByText(/The part13 Phase-5 lane/)).not.toBeInTheDocument();

    // the field labels follow through the branch while the input
    // VALUES stay machine (the text input's value is the STRINGIFIED
    // machine state)
    expect(screen.getByLabelText(fa.mlRepurposing.nCellsLabel)).toHaveValue("12");
    expect(screen.getByLabelText(fa.mlRepurposing.seedLabel)).toHaveValue("42");
    expect(
      screen.getByRole("button", { name: fa.mlRepurposing.runScreenButton }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(en.mlRepurposing.nCellsLabel)).not.toBeInTheDocument();
  });

  it("the screen drive: the result line + the candidate tables ride the templates with the machine payloads standing", async () => {
    mlMocks.repurposingScreen.mockResolvedValueOnce(SCREEN_ANSWER);
    await renderAtStage("Drug Repurposing");
    await userEvent.click(
      screen.getByRole("button", { name: en.mlRepurposing.runScreenButton }),
    );
    await waitFor(() => {
      expect(mlMocks.repurposingScreen).toHaveBeenCalledTimes(1);
    });
    // the default parameter block becomes the honest machine request
    expect(mlMocks.repurposingScreen).toHaveBeenCalledWith({
      n_cells: 12,
      n_drugs: 8,
      n_features: 6,
      n_factors: 3,
      lr: 0.05,
      max_epochs: 200,
      noise: 0.3,
      observed: 0.8,
      seed: 42,
      top_k: 5,
      profiles: 3,
    });

    // the result line rides the template with the machine slots
    await waitFor(() => {
      expect(screen.getByText(/12×8 screen/)).toBeInTheDocument();
    });
    const line = screen.getByText(/12×8 screen/);
    expect(line.textContent ?? "").toContain("12×8 screen (SYNTHETIC)");
    expect(line.textContent ?? "").toContain("77/96 observed entries (80%)");
    expect(line.textContent ?? "").toContain(
      "the fit: 143/200 epochs (observed RMSE 0.512)",
    );
    expect(line.textContent ?? "").toContain("rmse 0.512 · accuracy 0.900");

    // the per-profile header + the table headers ride the branch
    expect(screen.getByText(/C01 — top 5 of 8/)).toBeInTheDocument();
    expect(
      screen.getAllByText(en.mlRepurposing.headerPredicted).length,
    ).toBeGreaterThanOrEqual(3);
    expect(screen.getAllByText("D03").length).toBeGreaterThanOrEqual(2);

    // the provenance line rides the template with the machine
    // screen label + disclaimer slots
    const provenance = screen.getByText(/^provenance pharmaml\.ml\.response_model/);
    expect(provenance.textContent ?? "").toContain(
      "SYNTHETIC — the stand-in for a GDSC-sized table",
    );
    expect(provenance.textContent ?? "").toContain(
      "never clinical recommendations",
    );

    // the runtime switch — the Persian result line follows with the
    // machine telemetry surviving
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    const persianLine = screen.getByText(/صفحهٔ 12×8/);
    expect(persianLine.textContent ?? "").toContain("صفحهٔ 12×8 (SYNTHETIC)");
    expect(persianLine.textContent ?? "").toContain("77/96 ورودیِ مشاهده‌شده (80%)");
    expect(persianLine.textContent ?? "").toContain("برازش: 143/200 epoch");
    expect(persianLine.textContent ?? "").toContain("rmse 0.512 · accuracy 0.900");
    // the three per-profile tables each carry the Persian header
    expect(
      screen.getAllByText(fa.mlRepurposing.headerPredicted).length,
    ).toBeGreaterThanOrEqual(3);
    expect(
      screen.getAllByText(fa.mlRepurposing.headerDrug).length,
    ).toBeGreaterThanOrEqual(3);
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /بازکاربردِ دارو/ }),
    );

    await waitFor(() => {
      expect(screen.getByText(/مسیرِ Phase-5ِ part13/)).toBeInTheDocument();
    });
    expect(screen.getByLabelText(fa.mlRepurposing.nCellsLabel)).toHaveValue("12");
    expect(
      screen.getByRole("button", { name: fa.mlRepurposing.runScreenButton }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(en.mlRepurposing.nCellsLabel)).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlRepurposing).sort()).toEqual(
      Object.keys(en.mlRepurposing).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    for (const [key, literal] of Object.entries({
      "registryLineTemplate": "Strategies: {0}; the metric contract: {1} keys at threshold {2}; the candidate schema {3} — {4}.",
      "nCellsLabel": "Cell lines",
      "nCellsExplanation": "Rows of the synthetic screen — each cell line contributes one genomic profile and one IC50 entry per drug.",
      "nFactorsLabel": "Latent factors",
      "nFactorsExplanation": "Dimension of the shared cell–drug latent space the factorisation learns (the CaDRReS paper's f=10 runs sit at the cap).",
      "learningRateExplanation": "Step size of the matrix-factorisation gradient updates; the paper's runs used 0.01.",
      "runScreenButton": "Run the screen",
      "fittingLabel": "Fitting…",
      "resultLineTemplate": "{0}×{1} screen (SYNTHETIC) · {2}/{3} observed entries ({4}%) · the fit: {5}/{6} epochs (observed RMSE {7}{8}) · rmse {9} · accuracy {10}",
      "stoppedEarlySuffix": ", stopped before diverging",
      "profileHeaderTemplate": "{0} — top {1} of {2} (lowest predicted IC50 = rank 1)",
      "headerRank": "rank",
      "headerDrug": "drug",
      "headerPredicted": "predicted IC50 (model estimate)",
      "provenanceLineTemplate": "provenance {0} — {1} shipped checkpoints (the honest absence, stated) · the served screen: {2} · {3}",
    })) {
      expect((en.mlRepurposing as Record<string, string>)[key]).toBe(literal);
    }

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.mlRepurposing.introNote).toContain("CaDRReS");
    expect(fa.mlRepurposing.introNote).toContain("RepurposingInferenceEngine");
    expect(fa.mlRepurposing.registryLineTemplate).toContain("راهبردها");
    expect(fa.mlRepurposing.nFactorsExplanation).toContain("f=10");
    expect(fa.mlRepurposing.resultLineTemplate).toContain("SYNTHETIC");
    expect(fa.mlRepurposing.resultLineTemplate).toContain("rmse");
    expect(fa.mlRepurposing.headerPredicted).toContain("IC50");
    expect(fa.mlRepurposing.provenanceLineTemplate).toContain("provenance");

    // the placeholder parity — every slot the English template carries
    // renders in BOTH locales
    expect(en.mlRepurposing.introNote).toContain("ml/response_model.py");
    expect(fa.mlRepurposing.introNote).toContain("ml/response_model.py");
    expect(en.mlRepurposing.resultLineTemplate).toContain("{10}");
    expect(fa.mlRepurposing.resultLineTemplate).toContain("{10}");
    expect(en.mlRepurposing.profileHeaderTemplate).toContain("rank 1");
    expect(fa.mlRepurposing.profileHeaderTemplate).toContain("رتبهٔ ۱");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.mlRepurposing)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
