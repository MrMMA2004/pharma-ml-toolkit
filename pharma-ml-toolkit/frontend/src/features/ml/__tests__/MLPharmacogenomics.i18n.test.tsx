import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r520 — the ML page-body's pharmacogenomics lane,
 * the thirty-rounds firing continuing) — the stage rides the live
 * locale through the new ``mlPharmacogenomics`` branch: the intro
 * note with the GDSC-ANOVA prose, the registry line over the
 * feasibility gates with the backend's own percent-convention
 * riding the {0} slot, the two SuggestedValueInput field labels
 * with their one-line explanations, the Run-the-ANOVA button with
 * its busy label, the result line with the {0}-slot machine screen
 * and volcano counts, the top-associations title, the nine table
 * headers, the mean-effects ruler line, and the provenance line.
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; every VALUE stays machine — the request's seed/top_k,
 * the screen geometry and counts, the association statistics
 * (delta, signed d, p, q, FDR, verdict), the ruler's guarded and
 * normalized correlations, and the backend's own percent-convention
 * + screen label + disclaimer rendered verbatim. The machine
 * tokens (ml/pharmacogenomics.py, GDSC, ANOVA, Storey-Tibshirani,
 * SYNTHETIC, pearson/spearman/kendall) stay Latin inside the
 * Persian prose. Four canonical-Latin headers (n+ / n−, p, q,
 * FDR %) keep the backend's own tokens in BOTH locales — an honest
 * exemption, not a translation miss. The SuggestedValueInput
 * renders type="text", so jest-dom reads the STRINGIFIED machine
 * value — toHaveValue("42"), never toHaveValue(42).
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
  pharmacogenomicsRegistry: vi.fn(),
  pharmacogenomicsAnalyze: vi.fn(),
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
      pharmacogenomicsRegistry: mlMocks.pharmacogenomicsRegistry,
      pharmacogenomicsAnalyze: mlMocks.pharmacogenomicsAnalyze,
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
  dataset_id: "ds-1",
  name: "pgx-fixture.csv",
  source_filename: "pgx-fixture.csv",
  size_bytes: 512,
  shape: [12, 4],
  columns: ["smiles", "grp", "x"],
  target: "y",
  task: "regression",
  n_features: 1,
  feature_names: ["x"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: ["smiles", "grp"],
  summary: {},
  created_at: "2026-11-28T00:00:00Z",
};

const PG_PROVENANCE = {
  backend: "pharmaml.ml.pharmacogenomics",
  source:
    "five repositories reviewed file by file — CancerRxGene/gdsctools + TangYiChing/GDSC_DataParser + daisybio/drevalpy + CBIIT/cellminercdb + cBioPortal/cbioportal",
  n_repositories: 5,
  shipped_tables: 0,
  shipped_tables_note: "no real GDSC, CCLE, CTRP or DepMap table ships with the toolkit",
  shipped_checkpoints: 0,
  shipped_checkpoints_note:
    "no pretrained predictor ships — this lane ships the statistical association layer itself",
  screen:
    "SYNTHETIC — the backend's own seeded demo screen with planted TP53/KRAS associations",
  disclaimer:
    "p-values, q-values, effect sizes and rankings are statistics over the synthetic screen — associations are triage hypotheses, never clinical recommendations",
};

const PG_REGISTRY = {
  associations: {
    family: "the classic GDSC ANOVA (gdsctools' anova.py)",
    design_matrix:
      "[1 | tissue dummies (reference = first sorted level) | msi | feature]",
    feasibility_gates: {
      drug: ">= 6 non-NA IC50 values",
      feature: ">= 3 positives AND >= 3 negatives",
      msi: ">= 2 lines each side",
      tissue: "dropped when a single tissue remains",
    },
    row_schema: ["drug", "feature", "pvalue", "qvalue", "fdr_percent"],
    ordering: "sorted by pvalue ascending, stable",
  },
  effect_sizes: {
    keys: ["effect_size", "glass_pos", "glass_neg", "delta_mean"],
    note: "Cohen's d on the pooled ddof=1 variance",
  },
  multiple_testing: {
    methods: ["bh_fdr", "qvalue"],
    bh_fdr: "step-up with the monotone back-substitution",
    qvalue: "the λ grid with the cubic spline",
    percent_convention: "gdsctools' convention: FDR_THRESHOLD = 25 means 25 %",
  },
  volcano: {
    transforms: "x = sign(delta_mean) · effect_size; y = -log10(p)",
    hit_rule: "pvalue <= 0.001 AND fdr_percent <= 25",
    verdicts: "sensitive (green) / resistant (red)",
    additional_fdr_lines: [0.01, 0.1, 10.0],
  },
  evaluation: {
    ruler: "overall + tissue + cell-residual + drug",
    guarded_metrics: ["pearson", "spearman", "kendall"],
    guards: "a constant prediction scores 0.0",
    normalized_metric: "the score on the residuals beyond the ruler",
  },
  screen: {
    geometry: { n_cells: 40, n_drugs: 12, n_features: 10 },
    planted_associations: "TP53_mut (-0.8 on five of the twelve drugs)",
    label: "SYNTHETIC — the backend's own seeded demo screen",
    scale: "the natural-log µM scale",
    missing: "~15 % untested",
  },
  provenance: PG_PROVENANCE,
  analyze_url: "/api/v1/pharmacogenomics/analyze",
  note: "sync-only light compute — a 40x12 screen",
};

const ANALYZE_ANSWER = {
  request: { seed: 42, top_k: 5, include_msi: true },
  screen: {
    n_cells: 40,
    n_drugs: 12,
    n_features: 10,
    drugs: ["D01", "D02", "D03", "D04", "D05", "D06", "D07", "D08", "D09", "D10", "D11", "D12"],
    features: [
      "TP53_mut", "KRAS_mut", "BRAF_mut", "ARID1A_mut", "PTEN_mut",
      "PIK3CA_mut", "EGFR_mut", "STK11_mut", "CDKN2A_mut", "NRAS_mut",
    ],
    tissues: { lung: 13, breast: 14, colon: 13 },
    msi: { msi_positive: 4, msi_negative: 36 },
    n_observed: 408,
    n_entries: 480,
    observed_fraction: 0.85,
    label: "SYNTHETIC seeded screen — not real pharmacology",
  },
  associations: {
    n_rows: 108,
    n_drugs_tested: 12,
    n_features_tested: 9,
    top_k: 5,
    top: [
      {
        drug: "D01",
        feature: "TP53_mut",
        n_pos: 16,
        n_neg: 14,
        mean_pos: 0.31,
        mean_neg: 1.12,
        delta_mean: -0.81,
        effect_size: -1.24,
        glass_pos: -1.31,
        glass_neg: -1.18,
        t_pvalue: 0.0004,
        pvalue: 0.00021,
        qvalue: 0.014,
        fdr_percent: 1.4,
        tissue_pvalue: 0.44,
        msi_pvalue: 0.71,
        volcano_x: -1.24,
        volcano_y: 3.68,
        verdict: "sensitive",
      },
      {
        drug: "D02",
        feature: "KRAS_mut",
        n_pos: 15,
        n_neg: 13,
        mean_pos: 0.33,
        mean_neg: 1.05,
        delta_mean: -0.72,
        effect_size: -1.11,
        glass_pos: -1.16,
        glass_neg: -1.09,
        t_pvalue: 0.0006,
        pvalue: 0.00032,
        qvalue: 0.018,
        fdr_percent: 1.8,
        tissue_pvalue: 0.51,
        msi_pvalue: 0.66,
        volcano_x: -1.11,
        volcano_y: 3.49,
        verdict: "sensitive",
      },
    ],
    ordering: "sorted by pvalue ascending, stable",
  },
  volcano: {
    n_sensitive: 11,
    n_resistant: 2,
    n_not_significant: 95,
    hit_rule: "pvalue <= 0.001 AND fdr_percent <= 25",
  },
  evaluation: {
    n_observed: 408,
    ruler: "the tissue-aware mean-effects ruler",
    guarded: { pearson: 0.86, spearman: 0.83, kendall: 0.68 },
    naive_drug_mean: { pearson: 0.31, spearman: 0.29, kendall: 0.22 },
    naive_cell_mean: { pearson: 0.44, spearman: 0.4, kendall: 0.3 },
    normalized_beyond_drug_mean: { pearson: 0.79, spearman: 0.74 },
    guards_note: "a constant prediction scores 0",
    normalized_note: "the score beyond the naive drug-mean baseline",
  },
  provenance: PG_PROVENANCE,
  note: "p-values are statistics over the synthetic screen",
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  mlMocks.trained.mockReset().mockResolvedValue({ models: [] });
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  mlMocks.pharmacogenomicsRegistry.mockReset().mockResolvedValue(PG_REGISTRY);
  mlMocks.pharmacogenomicsAnalyze.mockReset();
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the ML pharmacogenomics lane under the live locale (r520)", () => {
  it("renders the stage's chrome from the dictionary with the machine knobs standing", async () => {
    await renderAtStage("Pharmacogenomics");

    // the intro note + the feasibility-gates registry line ride the
    // branch (the backend's own percent-convention rides the {0} slot)
    await waitFor(() => {
      expect(screen.getByText(/The part13 Phase-5 lane/)).toBeInTheDocument();
    });
    const intro = screen.getByText(/The part13 Phase-5 lane/);
    expect(intro.textContent ?? "").toContain("ml/pharmacogenomics.py");
    expect(intro.textContent ?? "").toContain("Storey-Tibshirani q-values");
    expect(intro.textContent ?? "").toContain(
      "The feasibility gates: a drug needs ≥ 6 non-NA IC50s, a feature ≥ 3 positives AND ≥ 3 negatives",
    );
    expect(intro.textContent ?? "").toContain(
      "gdsctools' convention: FDR_THRESHOLD = 25 means 25 %",
    );

    // the two field labels ride the branch; the values stay machine
    // at the route's defaults (the text input's value is the
    // STRINGIFIED machine state)
    expect(screen.getByLabelText(en.mlPharmacogenomics.seedLabel)).toHaveValue("42");
    expect(screen.getByLabelText(en.mlPharmacogenomics.topAssociationsLabel)).toHaveValue("5");
    expect(
      screen.getByRole("button", { name: en.mlPharmacogenomics.runAnovaButton }),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the tokens stay Latin, the machine values survive", async () => {
    await renderAtStage("Pharmacogenomics");
    await waitFor(() => {
      expect(screen.getByText(/The feasibility gates: a drug needs/)).toBeInTheDocument();
    });

    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the intro + registry line follow with the tokens Latin and the
    // backend's own percent-convention surviving verbatim
    const intro = screen.getByText(/مسیرِ Phase-5ِ part13/);
    expect(intro.textContent ?? "").toContain("GDSC");
    expect(intro.textContent ?? "").toContain("دروازه‌های امکان‌پذیری");
    expect(intro.textContent ?? "").toContain("IC50");
    expect(intro.textContent ?? "").toContain(
      "gdsctools' convention: FDR_THRESHOLD = 25 means 25 %",
    );
    expect(screen.queryByText(/The part13 Phase-5 lane/)).not.toBeInTheDocument();

    // the field labels follow while the VALUES stay machine
    expect(screen.getByLabelText(fa.mlPharmacogenomics.seedLabel)).toHaveValue("42");
    expect(
      screen.getByRole("button", { name: fa.mlPharmacogenomics.runAnovaButton }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(en.mlPharmacogenomics.seedLabel)).not.toBeInTheDocument();
  });

  it("the ANOVA drive: the result line + the association table ride the templates with the machine payloads standing", async () => {
    mlMocks.pharmacogenomicsAnalyze.mockResolvedValueOnce(ANALYZE_ANSWER);
    await renderAtStage("Pharmacogenomics");
    await userEvent.click(
      screen.getByRole("button", { name: en.mlPharmacogenomics.runAnovaButton }),
    );
    await waitFor(() => {
      expect(mlMocks.pharmacogenomicsAnalyze).toHaveBeenCalledTimes(1);
    });
    expect(mlMocks.pharmacogenomicsAnalyze).toHaveBeenCalledWith({
      seed: 42,
      top_k: 5,
    });

    // the result line rides the template with the machine slots
    await waitFor(() => {
      expect(screen.getByText(/40×12 screen/)).toBeInTheDocument();
    });
    const line = screen.getByText(/40×12 screen/);
    expect(line.textContent ?? "").toContain("40×12 screen (SYNTHETIC)");
    expect(line.textContent ?? "").toContain("408/480 observed entries (85%)");
    expect(line.textContent ?? "").toContain(
      "108 associations over 12 drugs × 9 features",
    );
    expect(line.textContent ?? "").toContain(
      "volcano: 11 sensitive / 2 resistant / 95 not significant",
    );

    // the top-associations title + the nine headers ride the branch;
    // the machine statistics stand
    expect(
      screen.getByText(
        en.mlPharmacogenomics.topTitleTemplate.replace("{0}", "2"),
      ),
    ).toBeInTheDocument();
    for (const key of [
      "headerDrug",
      "headerFeature",
      "headerCounts",
      "headerDelta",
      "headerSignedD",
      "headerP",
      "headerQ",
      "headerFdr",
      "headerVerdict",
    ] as const) {
      expect(screen.getByText(en.mlPharmacogenomics[key])).toBeInTheDocument();
    }
    expect(screen.getByText("TP53_mut")).toBeInTheDocument();
    expect(screen.getAllByText("sensitive").length).toBeGreaterThanOrEqual(1);

    // the ruler line rides the template with the machine correlations
    const ruler = screen.getByText(/the mean-effects ruler \(guarded pearson/);
    expect(ruler.textContent ?? "").toContain("pearson 0.860 · spearman 0.830 · kendall 0.680");
    expect(ruler.textContent ?? "").toContain(
      "normalized beyond the naive drug-mean ruler (pearson 0.790)",
    );

    // the provenance line rides the template with the machine
    // screen label + disclaimer slots
    const provenance = screen.getByText(/^provenance pharmaml\.ml\.pharmacogenomics/);
    expect(provenance.textContent ?? "").toContain("0 shipped tables, 0 shipped checkpoints");
    expect(provenance.textContent ?? "").toContain("never clinical recommendations");

    // the runtime switch — the Persian result line + ruler follow
    // with the machine statistics surviving
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    const persianLine = screen.getByText(/صفحهٔ 40×12/);
    expect(persianLine.textContent ?? "").toContain("صفحهٔ 40×12 (SYNTHETIC)");
    expect(persianLine.textContent ?? "").toContain("408/480 ورودیِ مشاهده‌شده (85%)");
    expect(persianLine.textContent ?? "").toContain("11 حساس / 2 مقاوم / 95 ناچیز");
    const persianRuler = screen.getByText(/خط‌کشِ میانگین‌اثری \(pearson/);
    expect(persianRuler.textContent ?? "").toContain(
      "pearson محافظت‌شده 0.860 · spearman 0.830 · kendall 0.680",
    );
    expect(persianRuler.textContent ?? "").toContain("(pearson 0.790)");
    expect(screen.getByText(fa.mlPharmacogenomics.headerVerdict)).toBeInTheDocument();
    // the canonical-Latin headers keep the backend's own tokens in
    // BOTH locales (the honest exemption)
    expect(screen.getByText("n+ / n−")).toBeInTheDocument();
    expect(screen.getByText("FDR %")).toBeInTheDocument();
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /داروژنومیک/ }),
    );

    await waitFor(() => {
      expect(screen.getByText(/مسیرِ Phase-5ِ part13/)).toBeInTheDocument();
    });
    expect(screen.getByLabelText(fa.mlPharmacogenomics.seedLabel)).toHaveValue("42");
    expect(
      screen.getByRole("button", { name: fa.mlPharmacogenomics.runAnovaButton }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(en.mlPharmacogenomics.seedLabel)).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlPharmacogenomics).sort()).toEqual(
      Object.keys(en.mlPharmacogenomics).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    for (const [key, literal] of Object.entries({
      "registryLineTemplate": "The feasibility gates: a drug needs ≥ 6 non-NA IC50s, a feature ≥ 3 positives AND ≥ 3 negatives; {0}.",
      "seedLabel": "Seed",
      "seedExplanation": "Fixes the synthetic screen the ANOVA runs over, so the association table reproduces.",
      "topAssociationsLabel": "Top associations",
      "topAssociationsExplanation": "Rows carried into the top-associations table, sorted by p-value.",
      "runAnovaButton": "Run the ANOVA",
      "analyzingLabel": "Analyzing…",
      "resultLineTemplate": "{0}×{1} screen (SYNTHETIC) · {2}/{3} observed entries ({4}%) · {5} associations over {6} drugs × {7} features · volcano: {8} sensitive / {9} resistant / {10} not significant",
      "topTitleTemplate": "Top {0} associations (statistic over the synthetic screen, sorted by p)",
      "headerCounts": "n+ / n−",
      "headerDelta": "Δ mean (ln µM)",
      "headerSignedD": "signed d",
      "headerP": "p",
      "headerQ": "q",
      "headerFdr": "FDR %",
      "headerVerdict": "verdict",
      "rulerLineTemplate": "the mean-effects ruler (guarded pearson {0} · spearman {1} · kendall {2}); normalized beyond the naive drug-mean ruler (pearson {3})",
      "provenanceLineTemplate": "provenance {0} — {1} shipped tables, {2} shipped checkpoints (the honest absence, stated) · the served screen: {3} · {4}",
    })) {
      expect((en.mlPharmacogenomics as Record<string, string>)[key]).toBe(literal);
    }
    expect(en.mlPharmacogenomics.introNote).toBe(
      "The part13 Phase-5 lane over the REAL in-tree backend (ml/pharmacogenomics.py — the classic GDSC ANOVA with its design matrix and feasibility gates, the Storey-Tibshirani q-values, the volcano verdicts, the guarded metric family and the additive mean-effects ruler): the seeded screen, the full association table, the top drug × feature rows, and the ruler's guarded + normalized scores. No real GDSC/CCLE/CTRP/DepMap table ships; the screen is SYNTHETIC — one response scale only (the natural-log µM scale), never real pharmacology, never a clinical recommendation.",
    );

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.mlPharmacogenomics.introNote).toContain("GDSC");
    expect(fa.mlPharmacogenomics.introNote).toContain("Storey-Tibshirani");
    expect(fa.mlPharmacogenomics.registryLineTemplate).toContain("IC50");
    expect(fa.mlPharmacogenomics.registryLineTemplate).toContain("≥ 6");
    expect(fa.mlPharmacogenomics.resultLineTemplate).toContain("SYNTHETIC");
    expect(fa.mlPharmacogenomics.topTitleTemplate).toContain("p");
    expect(fa.mlPharmacogenomics.rulerLineTemplate).toContain("pearson");
    expect(fa.mlPharmacogenomics.provenanceLineTemplate).toContain("provenance");

    // the placeholder parity — every slot the English template carries
    // renders in BOTH locales
    expect(en.mlPharmacogenomics.resultLineTemplate).toContain("{10}");
    expect(fa.mlPharmacogenomics.resultLineTemplate).toContain("{10}");
    expect(en.mlPharmacogenomics.rulerLineTemplate).toContain("{3}");
    expect(fa.mlPharmacogenomics.rulerLineTemplate).toContain("{3}");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters) — except the four canonical-Latin
    // headers (n+ / n−, p, q, FDR %) which keep the backend's own
    // statistical tokens in BOTH locales, an honest exemption
    expect(fa.mlPharmacogenomics.headerCounts).toBe(
      en.mlPharmacogenomics.headerCounts,
    );
    expect(fa.mlPharmacogenomics.headerP).toBe(en.mlPharmacogenomics.headerP);
    expect(fa.mlPharmacogenomics.headerQ).toBe(en.mlPharmacogenomics.headerQ);
    expect(fa.mlPharmacogenomics.headerFdr).toBe(
      en.mlPharmacogenomics.headerFdr,
    );
    for (const [key, value] of Object.entries(fa.mlPharmacogenomics)) {
      if (
        key === "headerCounts" ||
        key === "headerP" ||
        key === "headerQ" ||
        key === "headerFdr"
      ) {
        expect(
          (en.mlPharmacogenomics as Record<string, string>)[key],
        ).toBe(value);
        continue;
      }
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
