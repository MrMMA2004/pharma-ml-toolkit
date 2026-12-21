import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa, fmt } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r527 — the ML page-body's experimental-design (RSM)
 * lane, the thirty-rounds firing continuing) — the stage rides the live
 * locale through the new ``mlExperimentalDesign`` branch: the intro
 * note, the registry line over the engine's own design/goal/demo
 * vocabulary, the factor editor (the table headers, the remove button,
 * the add-factor button, the machine name/low/high/unit inputs), the
 * design configuration (the machine ``design`` label, the alpha-type
 * label with its three options, the center-points/seed labels, the
 * randomize and blocks toggles, the Generate button), the fit
 * configuration (the observed-results label with its demo option, the
 * confidence label, the Fit/Export-bundle buttons), the prediction
 * lane (the model-id label, the points label, the Predict button), the
 * contour lane (the factor-x/y labels, the machine ``mode`` label with
 * its two options, the grid-points label, the response label, the
 * Explore button), the desirability lane (the goals title with its
 * response/goal/low/high/target/weight headers and the four goal
 * options, the Optimise button), and every result template (the design
 * line with the alpha and census suffixes, the run table's headers,
 * the fit line with the dropped suffix and the provenance phrase, the
 * per-response statistics line, the coefficient table's headers, the
 * ANOVA line with its null/present phrases, the diagnostics line, the
 * models table's headers, and the bundle artifact line).
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; every VALUE stays machine — the factor names/ranges/units,
 * the design and run-type vocabulary, the run ids/orders/blocks, the
 * coded and actual levels, the coefficient labels/estimates/statistics,
 * the model ids, the artifact filename/size/digest, the engine's own
 * assumptions/export notes, and the aria-labelled editor chrome. The
 * machine tokens (ml/rsm.py, CCD, Box-Behnken, Derringer-Suich,
 * joblib, SYNTHETIC, R2, RMSE, PRESS, ANOVA, (2k)^(1/4)) stay Latin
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
  rsmRegistry: vi.fn(),
  rsmDesign: vi.fn(),
  rsmFit: vi.fn(),
  rsmPredict: vi.fn(),
  rsmContour: vi.fn(),
  rsmOptimize: vi.fn(),
  rsmModels: vi.fn(),
  rsmExport: vi.fn(),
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
      rsmRegistry: mlMocks.rsmRegistry,
      rsmDesign: mlMocks.rsmDesign,
      rsmFit: mlMocks.rsmFit,
      rsmPredict: mlMocks.rsmPredict,
      rsmContour: mlMocks.rsmContour,
      rsmOptimize: mlMocks.rsmOptimize,
      rsmModels: mlMocks.rsmModels,
      rsmExport: mlMocks.rsmExport,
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
  dataset_id: "ds-1", name: "doe-fixture.csv", source_filename: "doe-fixture.csv",
  size_bytes: 512, shape: [12, 4], columns: ["smiles", "grp", "x"], target: "y",
  task: "regression", n_features: 1, feature_names: ["x"], classes: null, class_counts: null,
  dropped_columns: [], categorical_columns: ["smiles", "grp"], summary: {},
  created_at: "2026-11-28T00:00:00Z",
};

// -- the §6 R1 engine's own vocabulary, stubbed field-for-field off
// the route's real shape (the pre-i18n lane test's own registry) ------

const DEMO_FACTORS = [
  { name: "temperature_c", low: 50.0, high: 90.0, unit: "degC" },
  { name: "ph", low: 5.0, high: 9.0, unit: "pH" },
  { name: "substrate_mM", low: 10.0, high: 50.0, unit: "mM" },
];

const RSM_REGISTRY = {
  designs: [
    {
      key: "ccd",
      label: "Central Composite Design",
      alpha_types: ["rotatable", "faced", "custom"],
      min_factors: 2,
      max_factors: 10,
      runs_formula: "2^k + 2k + centers (x replicates)",
      blocking: true,
      note: "the classic CCD: the axial runs sit OUTSIDE the declared ranges",
    },
    {
      key: "box_behnken",
      label: "Box-Behnken Design",
      alpha_types: null,
      min_factors: 3,
      max_factors: 10,
      runs_formula: "4 * k(k-1)/2 + centers (x replicates)",
      blocking: false,
      note: "all levels inside [-1, +1]",
    },
    {
      key: "full_factorial",
      label: "Full 2^k Factorial",
      alpha_types: null,
      min_factors: 2,
      max_factors: 8,
      runs_formula: "2^k + centers (x replicates)",
      blocking: false,
      note: "the first-order screen",
    },
  ],
  goals: ["maximize", "minimize", "target", "range"],
  model: {
    order: "second-order polynomial in coded factors",
    terms: "1 intercept + k linear + k(k-1)/2 interaction + k quadratic",
    term_count_formula: "1 + 2k + k(k-1)/2",
  },
  bounds: {
    min_factors: 2,
    max_factors: 10,
    max_design_runs: 512,
    max_responses: 8,
    grid_points: [5, 60],
    confidence: "(0.5, 1.0)",
    max_constraints: 16,
    seed: [0, 2147483647],
  },
  demo_dataset: {
    name: "synthetic-rsm-demo",
    synthetic: true,
    factors: DEMO_FACTORS.map((f) => ({
      ...f,
      center: (f.low + f.high) / 2,
      half_range: (f.high - f.low) / 2,
    })),
    responses: ["yield_pct", "purity_pct"],
    runs: 17,
    design: "ccd rotatable (2^3 + 2*3 axial + 3 centers, un-randomised)",
    noise: false,
    note: "the KNOWN noise-free quadratic surfaces",
  },
  scope_statement:
    "RSM is a designed-experiment modelling discipline — NOT the generic multi-response ML",
};

function designResponse() {
  return {
    factors: RSM_REGISTRY.demo_dataset.factors,
    design: {
      type: "ccd",
      alpha: 1.681792830507429,
      alpha_type: "rotatable",
      n_factors: 3,
      runs: 17,
      center_points: 3,
      replicates: 1,
      randomized: false,
      seed: 42,
      blocks: false,
    },
    runs: [
      {
        run_id: "r001",
        run_order: 1,
        block: 1,
        run_type: "factorial",
        coded: { temperature_c: -1, ph: -1, substrate_mM: -1 },
        actual: { temperature_c: 50, ph: 5, substrate_mM: 10 },
      },
      {
        run_id: "r004",
        run_order: 2,
        block: 1,
        run_type: "axial",
        coded: { temperature_c: 1.681793, ph: 0, substrate_mM: 0 },
        actual: { temperature_c: 103.63586, ph: 7, substrate_mM: 30 },
      },
      {
        run_id: "r015",
        run_order: 3,
        block: 1,
        run_type: "center",
        coded: { temperature_c: 0, ph: 0, substrate_mM: 0 },
        actual: { temperature_c: 70, ph: 7, substrate_mM: 30 },
      },
    ],
    run_type_counts: { factorial: 8, axial: 6, center: 3 },
    assumptions: [
      "the rotatable alpha (1.682 = (2*3)**(1/4)) places the axial runs OUTSIDE the declared factor ranges",
      "the coded levels are exact transforms of the declared ranges",
    ],
    export_note:
      "the design table exports through the EXISTING generic table lane",
  };
}

const COEF_ROWS = (response: string) => [
  {
    term: "intercept",
    label: "Intercept",
    kind: "intercept",
    estimate: response === "yield_pct" ? 78.0 : 92.0,
    std_error: 0.01,
    t: 7800.0,
    p: 1e-20,
    ci_low: 77.98,
    ci_high: 78.02,
  },
  {
    term: "x1",
    label: "temperature_c (linear)",
    kind: "linear",
    estimate: response === "yield_pct" ? 4.0 : -3.0,
    std_error: 0.01,
    t: 400.0,
    p: 1e-16,
    ci_low: 3.98,
    ci_high: 4.02,
  },
];

const FIT_STATS = {
  n_runs: 17,
  df_residual: 7,
  rank: 10,
  r2: 1.0,
  adj_r2: 1.0,
  pred_r2: 1.0,
  rmse: 1e-13,
  press: 1e-24,
  confidence: 0.95,
  outliers_flagged: 0,
  influential_flagged: 0,
  cooks_threshold: 0.235,
  machine_precision_fit: true,
  diagnostics_note:
    "the fit is at machine precision (rmse at the float noise floor)",
  thresholds_note:
    "outlier flag: |internal studentised residual| > 3; influential flag: Cook's distance > max(1, 4/n)",
};

function fitResponse() {
  return {
    model: {
      model_id: "rsm-test000001",
      name: "rsm-yield_pct-purity_pct",
      task: "rsm-fit",
      dataset_id: null,
      target: "yield_pct|purity_pct",
      features: ["temperature_c", "ph", "substrate_mM"],
      n_train_rows: 17,
      best_params: {},
      cv_scores: null,
      cv_mean: null,
      cv_std: null,
      fit_seconds: 0.05,
      created_at: "2026-01-01T00:00:00Z",
      rsm: {
        kind: "rsm",
        factors: ["temperature_c", "ph", "substrate_mM"],
        responses: ["yield_pct", "purity_pct"],
        n_terms: 10,
        design_meta: { type: "ccd", alpha: 1.681793, alpha_type: "rotatable" },
        df_residual: 7,
        rank: 10,
      },
    },
    run_id: "run-test000001",
    provenance: {
      source: "demo",
      dataset_id: null,
      dataset_name: "synthetic-rsm-demo",
      synthetic: true,
      note: "the seeded SYNTHETIC demonstration experiment",
    },
    configuration: {
      factors: RSM_REGISTRY.demo_dataset.factors,
      response_columns: ["yield_pct", "purity_pct"],
      design_meta: { type: "ccd", alpha: 1.681793, alpha_type: "rotatable" },
      confidence: 0.95,
    },
    data: {
      n_runs: 17,
      dropped_rows: 0,
      terms: [
        { key: "intercept", kind: "intercept", label: "Intercept" },
        { key: "x1", kind: "linear", label: "temperature_c (linear)" },
      ],
      hierarchy_notes: [],
      aliasing: null,
    },
    coefficients: {
      yield_pct: COEF_ROWS("yield_pct"),
      purity_pct: COEF_ROWS("purity_pct"),
    },
    anova: {
      yield_pct: {
        regression: { ss: 1200.0, df: 9, ms: 133.3, f: 1e12, p: 1e-20 },
        residual: { ss: 0.0, df: 7, ms: 0.0 },
        total: { ss: 1200.0, df: 16 },
        pure_error: { ss: 0.0, df: 2, ms: 0.0 },
        lack_of_fit: {
          ss: 0.0,
          df: 5,
          ms: 0.0,
          f: null,
          p: null,
          note: "the pure-error variance is exactly zero — UNDEFINED",
        },
        terms: [],
      },
      purity_pct: {},
    },
    diagnostics: {
      yield_pct: [
        {
          run: 1,
          observed: 78.0,
          fitted: 78.0,
          residual: 0.0,
          studentized: 0.0,
          leverage: 0.2,
          cooks_distance: 0.0,
          outlier_flag: false,
          influential_flag: false,
        },
      ],
      purity_pct: [],
    },
    fit_statistics: {
      yield_pct: FIT_STATS,
      purity_pct: FIT_STATS,
    },
    fit_seconds: 0.05,
  };
}

const RSM_EXPORT_ARTIFACT = {
  artifact_id: "art-rsm-1",
  kind: "model",
  filename: "rsm-rsm-test000001.joblib",
  content_type: "application/octet-stream",
  size_bytes: 4096,
  sha256: "ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12",
  created_at: "2026-01-01T00:00:00Z",
  meta: {},
  provenance: {},
  download_url: "/api/v1/artifacts/art-rsm-1/download",
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  mlMocks.trained.mockReset().mockResolvedValue({ models: [] });
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  mlMocks.rsmRegistry.mockReset().mockResolvedValue(RSM_REGISTRY);
  mlMocks.rsmDesign.mockReset();
  mlMocks.rsmFit.mockReset();
  mlMocks.rsmPredict.mockReset();
  mlMocks.rsmContour.mockReset();
  mlMocks.rsmOptimize.mockReset();
  mlMocks.rsmModels.mockReset().mockResolvedValue({ models: [] });
  mlMocks.rsmExport.mockReset();
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the ML experimental-design (RSM) lane under the live locale (r527)", () => {
  it("renders the stage's chrome from the dictionary with the machine knobs standing", async () => {
    await renderAtStage("Experimental Design & Response Surface");

    // the intro + registry lines ride the branch (the engine's own
    // scope statement and vocabulary stay machine)
    await waitFor(() => {
      expect(screen.getByText(/The part17 §6 \(R1\) lane/)).toBeInTheDocument();
    });
    const intro = screen.getByText(/The part17 §6 \(R1\) lane/);
    expect(intro.textContent ?? "").toContain("ml/rsm.py");
    expect(intro.textContent ?? "").toContain("Derringer-Suich");
    expect(intro.textContent ?? "").toContain("SYNTHETIC");
    await waitFor(() => {
      expect(
        screen.getByText(/Central Composite Design · Box-Behnken Design · Full 2\^k Factorial/),
      ).toBeInTheDocument();
    });
    const registryLine = screen.getByText(/Central Composite Design · Box-Behnken/);
    expect(registryLine.textContent ?? "").toContain("goals: maximize / minimize / target / range");
    expect(registryLine.textContent ?? "").toContain("synthetic-rsm-demo");
    expect(registryLine.textContent ?? "").toContain("yield_pct + purity_pct");

    // the factor editor rides the branch with the machine inputs
    // standing (the demo's declared factors pre-fill)
    expect(screen.getByText(en.mlExperimentalDesign.factorsTitle)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByLabelText("rsm factor 1 name")).toHaveValue("temperature_c");
    });
    expect(screen.getByLabelText("rsm factor 1 name")).toHaveValue("temperature_c");
    expect(screen.getByLabelText("rsm factor 1 low")).toHaveValue(50);
    expect(screen.getByLabelText("rsm factor 1 high")).toHaveValue(90);
    expect(screen.getByLabelText("rsm factor 3 unit")).toHaveValue("mM");
    expect(
      screen.getByRole("columnheader", { name: en.mlExperimentalDesign.headerName }),
    ).toBeInTheDocument();
    // low/high headers ride BOTH tables (the factor editor + the
    // desirability goals) — the exact multiplicity
    expect(
      screen.getAllByRole("columnheader", { name: en.mlExperimentalDesign.headerLow }).length,
    ).toBe(2);
    expect(
      screen.getAllByRole("columnheader", { name: en.mlExperimentalDesign.headerHigh }).length,
    ).toBe(2);
    expect(
      screen.getByRole("columnheader", { name: en.mlExperimentalDesign.headerUnit }),
    ).toBeInTheDocument();
    // the remove button rides the branch once per factor row
    expect(screen.getAllByText(en.mlExperimentalDesign.removeButton).length).toBe(3);
    expect(
      screen.getByRole("button", { name: en.mlExperimentalDesign.addFactorButton }),
    ).toBeInTheDocument();

    // the design configuration rides the branch (the bare ``design``
    // request-key label stays machine, the n_jobs precedent)
    expect(screen.getByText("design")).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Central Composite Design" }),
    ).toBeInTheDocument();
    expect(screen.getByText(en.mlExperimentalDesign.alphaTypeLabel)).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: en.mlExperimentalDesign.alphaRotatableOption }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: en.mlExperimentalDesign.alphaFacedOption }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: en.mlExperimentalDesign.alphaCustomOption }),
    ).toBeInTheDocument();
    expect(screen.getByText(en.mlExperimentalDesign.centerPointsLabel)).toBeInTheDocument();
    expect(screen.getByText(en.mlExperimentalDesign.seedLabel)).toBeInTheDocument();
    expect(screen.getByLabelText("rsm center points")).toHaveValue(3);
    expect(screen.getByLabelText("rsm seed")).toHaveValue(42);
    expect(screen.getByText(en.mlExperimentalDesign.randomizeLabel)).toBeInTheDocument();
    expect(screen.getByText(en.mlExperimentalDesign.blocksLabel)).toBeInTheDocument();
    expect(screen.getByLabelText("rsm randomize")).toBeChecked();
    expect(screen.getByLabelText("rsm blocks")).not.toBeChecked();
    expect(
      screen.getByRole("button", { name: en.mlExperimentalDesign.generateButton }),
    ).toBeInTheDocument();

    // the fit configuration rides the branch (the machine knobs stand)
    expect(screen.getByText(en.mlExperimentalDesign.observedLabel)).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: en.mlExperimentalDesign.demoExperimentOption }),
    ).toBeInTheDocument();
    expect(screen.getByText(en.mlExperimentalDesign.confidenceLabel)).toBeInTheDocument();
    expect(screen.getByLabelText("rsm confidence")).toHaveValue(0.95);
    expect(
      screen.getByRole("button", { name: en.mlExperimentalDesign.fitButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlExperimentalDesign.exportBundleButton }),
    ).toBeDisabled();

    // the prediction lane rides the branch
    expect(screen.getByText(en.mlExperimentalDesign.predictModelIdLabel)).toBeInTheDocument();
    expect(screen.getByText(en.mlExperimentalDesign.pointsLabel)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlExperimentalDesign.predictSurfaceButton }),
    ).toBeInTheDocument();

    // the contour lane rides the branch (the bare ``mode`` label and
    // the factor options stay machine)
    expect(screen.getByText(en.mlExperimentalDesign.factorXLabel)).toBeInTheDocument();
    expect(screen.getByText(en.mlExperimentalDesign.factorYLabel)).toBeInTheDocument();
    const factorX = screen.getByLabelText("rsm contour factor x") as HTMLSelectElement;
    expect(factorX.value).toBe("temperature_c");
    const factorY = screen.getByLabelText("rsm contour factor y") as HTMLSelectElement;
    expect(factorY.value).toBe("ph");
    expect(screen.getByText("mode")).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: en.mlExperimentalDesign.responseSurfaceOption }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: en.mlExperimentalDesign.desirabilityOverlayOption }),
    ).toBeInTheDocument();
    expect(screen.getByText(en.mlExperimentalDesign.gridPointsLabel)).toBeInTheDocument();
    expect(screen.getByLabelText("rsm contour grid")).toHaveValue(21);
    // the contour response label rides the branch (it renders in BOTH
    // places: the goals table's header + the contour select's label —
    // the exact multiplicity); the response options stay machine
    expect(
      screen.getAllByText(en.mlExperimentalDesign.contourResponseLabel).length,
    ).toBe(2);
    expect(screen.getByRole("option", { name: "yield_pct" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlExperimentalDesign.exploreButton }),
    ).toBeInTheDocument();

    // the desirability lane rides the branch with the goal options
    // (one select per demo response)
    expect(screen.getByText(en.mlExperimentalDesign.goalsTitle)).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: en.mlExperimentalDesign.headerResponse }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: en.mlExperimentalDesign.headerGoal }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: en.mlExperimentalDesign.headerTarget }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: en.mlExperimentalDesign.headerWeight }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("option", { name: en.mlExperimentalDesign.goalMaximizeOption }).length,
    ).toBe(2);
    expect(
      screen.getAllByRole("option", { name: en.mlExperimentalDesign.goalMinimizeOption }).length,
    ).toBe(2);
    expect(
      screen.getAllByRole("option", { name: en.mlExperimentalDesign.goalTargetOption }).length,
    ).toBe(2);
    expect(
      screen.getAllByRole("option", { name: en.mlExperimentalDesign.goalRangeOption }).length,
    ).toBe(2);
    const goalSelect = screen.getByLabelText("rsm goal for yield_pct") as HTMLSelectElement;
    expect(goalSelect.value).toBe("maximize");
    expect(
      screen.getByRole("button", { name: en.mlExperimentalDesign.optimiseButton }),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the tokens stay Latin, the machine knobs survive", async () => {
    await renderAtStage("Experimental Design & Response Surface");
    await waitFor(() => {
      expect(screen.getByText(/Central Composite Design · Box-Behnken/)).toBeInTheDocument();
    });

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the intro follows with the tokens Latin
    const intro = screen.getByText(/مسیرِ part17 §6 \(R1\)/);
    expect(intro.textContent ?? "").toContain("ml/rsm.py");
    expect(intro.textContent ?? "").toContain("Derringer-Suich");
    expect(intro.textContent ?? "").toContain("SYNTHETIC");
    expect(screen.queryByText(/The part17 §6 \(R1\) lane/)).not.toBeInTheDocument();

    // the registry line follows the Persian template with the engine's
    // own vocabulary surviving in its slots
    const registryLine = screen.getByText(/رجیستری: Central Composite Design/);
    expect(registryLine.textContent ?? "").toContain("هدف‌ها: maximize / minimize / target / range");
    expect(registryLine.textContent ?? "").toContain("17 اجرا");
    expect(registryLine.textContent ?? "").toContain("yield_pct + purity_pct");

    // the factor editor follows with the machine inputs surviving
    expect(screen.getByText(fa.mlExperimentalDesign.factorsTitle)).toBeInTheDocument();
    expect(screen.getByLabelText(fmt(fa.mlExperimentalDesign.factorNameAriaTemplate, "1"))).toHaveValue("temperature_c");
    expect(screen.getByLabelText(fmt(fa.mlExperimentalDesign.factorLowAriaTemplate, "1"))).toHaveValue(50);
    expect(
      screen.getAllByText(fa.mlExperimentalDesign.removeButton).length,
    ).toBe(3);
    expect(screen.getByRole("columnheader", { name: "نام" })).toBeInTheDocument();

    // the design configuration follows; the bare machine labels stay
    expect(screen.getByText("design")).toBeInTheDocument();
    expect(screen.getByText(fa.mlExperimentalDesign.alphaTypeLabel)).toBeInTheDocument();
    expect(screen.getByText(fa.mlExperimentalDesign.seedLabel)).toBeInTheDocument();
    expect(screen.getByText("بذر")).toBeInTheDocument();
    expect(screen.getByLabelText(fa.mlExperimentalDesign.seedAria)).toHaveValue(42);
    expect(screen.getByLabelText(fa.mlExperimentalDesign.centerPointsAria)).toHaveValue(3);
    expect(
      screen.getByRole("button", { name: fa.mlExperimentalDesign.generateButton }),
    ).toBeInTheDocument();

    // the fit + prediction + contour + desirability lanes follow
    expect(screen.getByText(fa.mlExperimentalDesign.observedLabel)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.mlExperimentalDesign.fitButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.mlExperimentalDesign.exportBundleButton }),
    ).toBeDisabled();
    expect(screen.getByText(fa.mlExperimentalDesign.predictModelIdLabel)).toBeInTheDocument();
    expect(screen.getByText(fa.mlExperimentalDesign.pointsLabel)).toBeInTheDocument();
    expect(screen.getByText(fa.mlExperimentalDesign.factorXLabel)).toBeInTheDocument();
    expect(screen.getByText(fa.mlExperimentalDesign.factorYLabel)).toBeInTheDocument();
    expect(screen.getByText("mode")).toBeInTheDocument();
    expect(screen.getByText(fa.mlExperimentalDesign.gridPointsLabel)).toBeInTheDocument();
    expect(screen.getByLabelText(fa.mlExperimentalDesign.contourGridAria)).toHaveValue(21);
    expect(screen.getByText(fa.mlExperimentalDesign.goalsTitle)).toBeInTheDocument();
    const goalSelect = screen.getByLabelText(fmt(fa.mlExperimentalDesign.goalForAriaTemplate, "yield_pct")) as HTMLSelectElement;
    expect(goalSelect.value).toBe("maximize");
    expect(
      screen.getAllByRole("option", { name: fa.mlExperimentalDesign.goalMaximizeOption }).length,
    ).toBe(2);
    expect(
      screen.getByRole("button", { name: fa.mlExperimentalDesign.optimiseButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.mlExperimentalDesign.exploreButton }),
    ).toBeInTheDocument();
    expect(screen.queryByText(en.mlExperimentalDesign.factorsTitle)).not.toBeInTheDocument();
  });

  it("the design + fit + bundle drives: the result lines ride the templates with the machine payloads standing", async () => {
    const fit = fitResponse();
    mlMocks.rsmDesign.mockResolvedValueOnce(designResponse());
    mlMocks.rsmFit.mockResolvedValueOnce(fit);
    mlMocks.rsmModels.mockReset().mockResolvedValue({ models: [fit.model] });
    mlMocks.rsmExport.mockResolvedValueOnce(RSM_EXPORT_ARTIFACT);
    await renderAtStage("Experimental Design & Response Surface");
    await waitFor(() => {
      expect(screen.getByLabelText("rsm factor 1 name")).toHaveValue("temperature_c");
    });

    // the design round trip — the demo factors + the defaults become
    // the honest machine request
    await userEvent.click(
      screen.getByRole("button", { name: en.mlExperimentalDesign.generateButton }),
    );
    await waitFor(() => {
      expect(mlMocks.rsmDesign).toHaveBeenCalledTimes(1);
    });
    expect(mlMocks.rsmDesign).toHaveBeenCalledWith({
      factors: [
        { name: "temperature_c", low: 50, high: 90, unit: "degC" },
        { name: "ph", low: 5, high: 9, unit: "pH" },
        { name: "substrate_mM", low: 10, high: 50, unit: "mM" },
      ],
      design: "ccd",
      alpha_type: "rotatable",
      center_points: 3,
      randomize: true,
      seed: 42,
      blocks: false,
    });

    // the design line rides the template with the machine telemetry
    // (the alpha + census suffixes follow)
    await waitFor(() => {
      expect(screen.getByText(/ccd · 17 runs · centers 3 · replicates 1/)).toBeInTheDocument();
    });
    const designLine = screen.getByText(/ccd · 17 runs · centers 3 · replicates 1/);
    expect(designLine.textContent ?? "").toContain("blocks no");
    expect(designLine.textContent ?? "").toContain(" · alpha 1.682");
    expect(designLine.textContent ?? "").toContain(
      "census factorial: 8 · axial: 6 · center: 3",
    );
    // the run table's headers ride the branch; the run ids and the
    // run-type vocabulary stay machine
    expect(
      screen.getByRole("columnheader", { name: en.mlExperimentalDesign.headerOrder }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: en.mlExperimentalDesign.headerRun }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: en.mlExperimentalDesign.headerType }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: en.mlExperimentalDesign.headerBlock }),
    ).toBeInTheDocument();
    expect(screen.getByText("r001")).toBeInTheDocument();
    expect(screen.getByText("factorial")).toBeInTheDocument();
    expect(screen.getByText("axial")).toBeInTheDocument();
    // the honest assumptions — the rotatable CCD's axial disclosure
    expect(
      screen.getByText(/places the axial runs OUTSIDE the declared factor ranges/),
    ).toBeInTheDocument();

    // the fit round trip — the demo experiment becomes the honest
    // request (no dataset selected)
    await userEvent.click(
      screen.getByRole("button", { name: en.mlExperimentalDesign.fitButton }),
    );
    await waitFor(() => {
      expect(mlMocks.rsmFit).toHaveBeenCalledTimes(1);
    });
    expect(mlMocks.rsmFit).toHaveBeenCalledWith({
      response_columns: ["yield_pct", "purity_pct"],
    });

    // the fit line rides the template with the machine slots (the
    // demo's provenance phrase follows)
    await waitFor(() => {
      expect(
        screen.getByText(/temperature_c · ph · substrate_mM → yield_pct · purity_pct/),
      ).toBeInTheDocument();
    });
    const fitLine = screen.getByText(
      /temperature_c · ph · substrate_mM → yield_pct · purity_pct/,
    );
    expect(fitLine.textContent ?? "").toContain("17 runs");
    expect(fitLine.textContent ?? "").toContain("10 terms · df 7");
    expect(fitLine.textContent ?? "").toContain("SYNTHETIC demo (labelled)");

    // the per-response statistics lines ride the template with the
    // machine precision telemetry standing (one per response)
    expect(
      screen.getAllByText(/R2 1\.0000 · adj 1\.0000 · pred 1\.0000/).length,
    ).toBe(2);
    const yieldStats = screen.getByText(/yield_pct \(R2 1\.0000/);
    expect(yieldStats.textContent ?? "").toContain("RMSE 1.00e-13");
    // the machine-precision diagnostics note rides the stats
    expect(
      screen.getAllByText(/the fit is at machine precision/).length,
    ).toBe(2);

    // the coefficient table's headers ride the branch (both responses)
    expect(
      screen.getAllByRole("columnheader", { name: en.mlExperimentalDesign.headerTerm }).length,
    ).toBe(2);
    expect(
      screen.getAllByRole("columnheader", { name: en.mlExperimentalDesign.headerEstimate }).length,
    ).toBe(2);
    expect(
      screen.getAllByRole("columnheader", { name: en.mlExperimentalDesign.headerStdError }).length,
    ).toBe(2);
    expect(
      screen.getAllByRole("columnheader", { name: en.mlExperimentalDesign.headerCi95 }).length,
    ).toBe(2);
    expect(screen.getAllByText("Intercept").length).toBe(2);
    expect(screen.getAllByText("temperature_c (linear)").length).toBe(2);

    // the ANOVA lines ride the template with the present phrases
    expect(
      screen.getAllByText(/ANOVA — regression F 10000000 · pure error present/).length,
    ).toBe(1);
    expect(
      screen.getAllByText(/ANOVA — regression F — · pure error present/).length,
    ).toBe(1);
    // the diagnostics line rides the template with the machine
    // leverage/Cook values standing
    expect(
      screen.getByText(/fitted-vs-observed: 1 rows — the first residual 0\.00/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/fitted-vs-observed: 0 rows — the first residual —/),
    ).toBeInTheDocument();

    // the models comparison table fills after the fit (the model id
    // also pre-fills the prediction lane's machine input)
    expect(screen.getByText("rsm-test000001")).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: en.mlExperimentalDesign.headerModel }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: en.mlExperimentalDesign.headerRank }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("rsm predict model id")).toHaveValue("rsm-test000001");

    // the bundle export drive — the fitted model id rides the request
    // and the artifact line follows the template
    await userEvent.click(
      screen.getByRole("button", { name: en.mlExperimentalDesign.exportBundleButton }),
    );
    await waitFor(() => {
      expect(mlMocks.rsmExport).toHaveBeenCalledWith("rsm-test000001");
    });
    await waitFor(() => {
      expect(
        screen.getByText(/artifact rsm-rsm-test000001\.joblib · 4096 B/),
      ).toBeInTheDocument();
    });
    const artifactLine = screen.getByText(/artifact rsm-rsm-test000001\.joblib/);
    expect(artifactLine.textContent ?? "").toContain("digest ab12cd34ef56ab12…");

    // the runtime switch — the Persian templates follow with the
    // machine telemetry surviving
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    const persianDesignLine = screen.getByText(/ccd · 17 اجرا · مراکز 3 · تکرارها 1/);
    expect(persianDesignLine.textContent ?? "").toContain("بلوک‌ها نه");
    expect(persianDesignLine.textContent ?? "").toContain("آلفا 1.682");
    expect(persianDesignLine.textContent ?? "").toContain(
      "سرشماری factorial: 8 · axial: 6 · center: 3",
    );
    expect(
      screen.getByRole("columnheader", { name: "ترتیب" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: fa.mlExperimentalDesign.headerType }),
    ).toBeInTheDocument();
    expect(screen.getByText("r001")).toBeInTheDocument();
    const persianFitLine = screen.getByText(
      /temperature_c · ph · substrate_mM → yield_pct · purity_pct · 17 اجرا/,
    );
    expect(persianFitLine.textContent ?? "").toContain("10 جمله · df 7");
    expect(persianFitLine.textContent ?? "").toContain("نمایشیِ SYNTHETIC (برچسب‌دار)");
    expect(
      screen.getAllByRole("columnheader", { name: fa.mlExperimentalDesign.headerTerm }).length,
    ).toBe(2);
    expect(
      screen.getByText(/مصنوع rsm-rsm-test000001\.joblib · 4096 بایت/),
    ).toBeInTheDocument();
    const persianArtifactLine = screen.getByText(/مصنوع rsm-rsm-test000001\.joblib/);
    expect(persianArtifactLine.textContent ?? "").toContain("digest ab12cd34ef56ab12…");
    expect(
      screen.queryByText(/SYNTHETIC demo \(labelled\)/),
    ).not.toBeInTheDocument();
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    // the stage nav itself rides the flight-4 stage vocabulary, so
    // the Persian-labeled button opens the stage
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /طراحیِ آزمایش و سطحِ پاسخ/ }),
    );

    // the Persian chrome renders from the LIVE dictionary from the
    // start, with the machine factor editor standing
    await waitFor(() => {
      expect(screen.getByText(/مسیرِ part17 §6 \(R1\)/)).toBeInTheDocument();
    });
    expect(screen.getByText(fa.mlExperimentalDesign.factorsTitle)).toBeInTheDocument();
    expect(screen.getByText(fa.mlExperimentalDesign.observedLabel)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.mlExperimentalDesign.generateButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.mlExperimentalDesign.fitButton }),
    ).toBeInTheDocument();
    expect(screen.getByText("design")).toBeInTheDocument();
    expect(
      screen.queryByText(en.mlExperimentalDesign.factorsTitle),
    ).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlExperimentalDesign).sort()).toEqual(
      Object.keys(en.mlExperimentalDesign).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    for (const [key, literal] of Object.entries({
      "registryLineTemplate": "registry: {0} — goals: {1} · the demo frame: {2} ({3} runs, {4}, synthetic)",
      "factorsTitle": "factors (the declared ranges drive the coded transform)",
      "alphaTypeLabel": "alpha type (CCD)",
      "alphaRotatableOption": "rotatable — (2k)^(1/4)",
      "alphaFacedOption": "faced — alpha = 1",
      "centerPointsLabel": "center points",
      "seedLabel": "seed",
      "randomizeLabel": "randomize within blocks",
      "blocksLabel": "two-block CCD split",
      "generateButton": "Generate design",
      "designLineTemplate": "{0} · {1} runs · centers {2} · replicates {3} · blocks {4}",
      "alphaSuffixTemplate": " · alpha {0}",
      "censusSuffixTemplate": " · census {0}",
      "observedLabel": "observed results (empty = the seeded SYNTHETIC demo experiment)",
      "demoExperimentOption": "demo (synthetic, 17 runs, KNOWN surfaces)",
      "confidenceLabel": "confidence",
      "fitButton": "Fit response surface",
      "exportBundleButton": "Export the bundle (joblib)",
      "artifactLineTemplate": "artifact {0} · {1} B · digest {2}…",
      "fitLineTemplate": "{0} → {1} · {2} runs{3} · {4} terms · df {5} · {6}",
      "syntheticDemoPhrase": "SYNTHETIC demo (labelled)",
      "aliasingTemplate": "aliasing disclosure: {0}",
      "responseStatsTemplate": "{0} (R2 {1} · adj {2} · pred {3} · RMSE {4} · outliers {5} · influential {6})",
      "anovaLineTemplate": "ANOVA — regression F {0} · pure error {1} · lack-of-fit {2} (nulls where the data cannot support the test — never invented)",
      "pureErrorNullPhrase": "null (no replicates)",
      "presentPhrase": "present",
      "diagnosticsLineTemplate": "fitted-vs-observed: {0} rows — the first residual {1} · leverage {2} · Cook's {3}",
      "goalsTitle": "desirability goals (one per response — the bounds fall back to the OBSERVED design min/max when left empty, stated per goal)",
      "optimiseButton": "Optimise the responses",
      "combinedDesirabilityTemplate": "combined desirability {0}",
      "sensitivityTemplate": "sensitivity: {0}",
      "extrapolationTemplate": "extrapolation flagged on {0} point(s) — {1}",
      "fixedFactorsTemplate": "other factors held fixed: {0}",
      "pointsLabel": "points (JSON array of factor rows, ACTUAL units)",
    })) {
      expect((en.mlExperimentalDesign as Record<string, string>)[key]).toBe(literal);
    }
    expect(en.mlExperimentalDesign.introNote).toBe(
      "The part17 §6 (R1) lane over the REAL in-tree backend (ml/rsm.py): the design generators (the CCD with its rotatable alpha disclosed — the axial runs sit OUTSIDE the declared ranges, stated never hidden; Box-Behnken; the full 2^k factorial), the coded/actual run tables with blocks and seeded randomisation, the second-order fit with its ANOVA partition (pure error / lack-of-fit only where replicated design points exist — nulls elsewhere, never invented), the diagnostics (R2 / adj R2 / pred R2 / PRESS / leverage / studentised residuals / Cook's distance with STATED thresholds), hierarchy notes (flagged, never auto-removed), the aliasing disclosure, the contour and desirability grids, the Derringer-Suich multi-response optimiser (confined to the declared ranges — it cannot extrapolate by construction), and the joblib export through the REAL save_model lane. The seeded demo experiment is SYNTHETIC with KNOWN noise-free surfaces — labelled so wherever it travels.",
    );

    // the machine tokens stay Latin inside the Persian prose
    for (const token of [
      "ml/rsm.py", "CCD", "Box-Behnken", "Derringer-Suich", "joblib",
      "SYNTHETIC", "PRESS", "ANOVA",
    ]) {
      expect(fa.mlExperimentalDesign.introNote).toContain(token);
    }
    expect(fa.mlExperimentalDesign.exportBundleButton).toContain("joblib");
    expect(fa.mlExperimentalDesign.syntheticDemoPhrase).toContain("SYNTHETIC");
    expect(fa.mlExperimentalDesign.artifactLineTemplate).toContain("digest");
    expect(fa.mlExperimentalDesign.responseStatsTemplate).toContain("R2");
    expect(fa.mlExperimentalDesign.responseStatsTemplate).toContain("RMSE");
    expect(fa.mlExperimentalDesign.anovaLineTemplate).toContain("ANOVA");
    expect(fa.mlExperimentalDesign.diagnosticsLineTemplate).toContain("Cook");
    expect(fa.mlExperimentalDesign.pointsLabel).toContain("JSON");
    expect(fa.mlExperimentalDesign.alphaRotatableOption).toContain("(2k)^(1/4)");

    // the placeholder parity — every slot the English template carries
    // renders in BOTH locales
    for (const key of [
      "registryLineTemplate", "designLineTemplate", "alphaSuffixTemplate",
      "censusSuffixTemplate", "fitLineTemplate", "droppedSuffixTemplate",
      "responseStatsTemplate", "anovaLineTemplate", "diagnosticsLineTemplate",
      "artifactLineTemplate", "extrapolationTemplate",
      "combinedDesirabilityTemplate", "sensitivityTemplate",
      "fixedFactorsTemplate",
    ] as const) {
      const enTemplate = en.mlExperimentalDesign[key];
      const faTemplate = fa.mlExperimentalDesign[key];
      expect((enTemplate.match(/\{\d+\}/g) ?? []).length).toBe(
        (faTemplate.match(/\{\d+\}/g) ?? []).length,
      );
    }

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters; the genuinely-Latin canonical values —
    // the alpha-type option display names and the bare statistical
    // header tokens t / p / CI (95%) / d / D — are exempted by name)
    const latinExempt = new Set([
      "alphaRotatableOption", "alphaFacedOption",
      "headerT", "headerP", "headerCi95", "headerD", "headerDAlternative",
    ]);
    for (const [key, value] of Object.entries(fa.mlExperimentalDesign)) {
      if (latinExempt.has(key)) {
        expect(value).toBe(
          (en.mlExperimentalDesign as Record<string, string>)[key],
        );
        continue;
      }
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
