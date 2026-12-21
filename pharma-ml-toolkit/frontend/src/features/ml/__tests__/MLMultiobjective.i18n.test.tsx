import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r522 — the ML page-body's multi-objective
 * optimization lane, the thirty-rounds firing continuing) — the stage
 * rides the live locale through the new ``mlMultiobjective`` branch:
 * the intro note, the registry line over the tunable-objective
 * ledger, the model label (the task/sampler/weights bare request-key
 * labels stay machine, the n_jobs precedent), the nine field labels
 * with their explanations, the Run-the-study button with its busy
 * label, the result line with the {0}-slot machine telemetry (and the
 * under-ref suffix), the front/corners/shortlist titles, the best-for
 * line, and the provenance line. Every VALUE stays machine — the
 * selections, the objective ids, the trial params and values, the
 * indicator, and the backend's own reports verbatim; the machine
 * tokens (ml/multiobjective.py, optuna, NSGA-II, MOEA/D, sklearn,
 * SYNTHETIC, hypervolume) stay Latin inside the Persian prose. The
 * SuggestedValueInput renders type="text", so jest-dom reads the
 * STRINGIFIED machine value — toHaveValue("20"), never toHaveValue(20).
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
  multiobjectiveRegistry: vi.fn(),
  multiobjectiveOptimize: vi.fn(),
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
      multiobjectiveRegistry: mlMocks.multiobjectiveRegistry,
      multiobjectiveOptimize: mlMocks.multiobjectiveOptimize,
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
  dataset_id: "ds-1", name: "moo-fixture.csv", source_filename: "moo-fixture.csv",
  size_bytes: 512, shape: [12, 4], columns: ["smiles", "grp", "x"], target: "y",
  task: "classification", n_features: 1, feature_names: ["x"], classes: null, class_counts: null,
  dropped_columns: [], categorical_columns: ["smiles", "grp"], summary: {},
  created_at: "2026-11-28T00:00:00Z",
};

const MO_PROVENANCE = {
  backend: "pharmaml.ml.multiobjective",
  source: "the best-of-ml-python HPO/AutoML leaders reviewed file by file — optuna/optuna (the multi-objective study); facebook/Ax + BoTorch; facebookresearch/nevergrad",
  n_repositories: 3,
  transfers_exactly: "the Pareto order, the exact 2-D hypervolume (the staircase sweep), NSGA-II's crowding distance, and the MOEA/D Tchebycheff decomposition — pure NumPy",
  stays_upstream: "EHVI needs a GP posterior over a vector objective (this house's GP is scalar); MOTPE and NSGA-II's genetic operators stay upstream; the exact hypervolume beyond two objectives is not vendored",
  shipped_checkpoints: 0,
  shipped_checkpoints_note: "no pretrained anything ships — the study runs in-tree over the seeded synthetic dataset on every request",
  dataset: "the served dataset is the route's own SYNTHETIC seeded stand-in (80 rows x 6 features, default_rng(seed)) — no real dataset ships with this route",
  disclaimer: "every objective value is a cross-validated statistic over the synthetic dataset — front members are model estimates for triage, never experimental facts and never a deployment recommendation",
};

const MO_REGISTRY = {
  order: {
    convention: "the optuna convention — every objective is MINIMIZED; 'score' rides the negated mean CV score",
    dominates: "a dominates b iff a is at least as good on every objective and strictly better on at least one",
    pareto_indices: "the non-dominated set, ascending input order",
    complexity: "pairwise O(n^2 * k) at study scale — the honest cost",
  },
  indicator: { family: "the exact 2-D dominated hypervolume (the staircase sweep)", reference_contract: "the WFG contract — the reference point must dominate every point", report_reference: "the observed nadir padded by 10 % of the ideal-to-nadir range per axis", curve: "the per-trial indicator under that same FIXED reference", two_d_only: "the exact sweep is 2-D only — a 3-objective study reports null" },
  spread: { family: "NSGA-II's crowding distance (boundaries +inf)", rule: "the two extremes of every objective gain +inf and each interior point gains the normalised neighbour gap", json_note: "boundary members' +inf reads as null in JSON" },
  decomposition: { family: "the MOEA/D Tchebycheff decomposition", form: "max_j w_j |v_j - ideal_j|, minimized", rule: "a zero weight is the corner subproblem that optimizes its objective alone" },
  study: {
    samplers: ["random", "tpe"], samplers_note: "the decomposition drives BOTH existing samplers as front-chasers",
    weight_modes: { spread: "Das & Dennis's simplex-lattice weight set, deterministic spread, corner-heavy prefix, cycled", random: "seeded uniform simplex draws — the Dirichlet(1,...,1) shortcut, Optuna's own approach" },
    n_objectives: "a Pareto study needs at least two objectives",
    drift_note: "the ideal point advances as the front does — the hypervolume curve is the convergence check",
  },
  tunable_objectives: {
    ledger: { score: { cross_validate_key: "test_score", sign: -1 }, fit_seconds: { cross_validate_key: "fit_time", sign: 1 }, score_seconds: { cross_validate_key: "score_time", sign: 1 } },
    note: "'score' = the negated mean CV score; 'fit_seconds' / 'score_seconds' = the mean fold times",
    bounds: "2..3 distinct entries per request",
  },
  report: {
    schema: ["objective_names", "front (the non-dominated MOTrial members in study order)", "crowding (aligned with the front)", "ref", "hypervolume", "hypervolume_curve", "n_trials"],
    best_for: "the front member minimizing one named objective (its endpoint); an unknown name or an empty front raises",
    prune: "up to keep front members by full-front crowding, largest first — a one-shot selection",
  },
  request: {
    defaults: { model: "random_forest", task: "classification", objectives: ["score", "fit_seconds"], n_trials: 20, cv: 3, sampler: "tpe", seed: 42, weight_mode: "spread", n_weight_vectors: 8, shortlist_keep: 5 },
    bounds: { n_trials: "1..60", cv: "2..5", dimensions: "1..4", n_weight_vectors: "2..32", shortlist_keep: "1..10", seed: "0..2147483647" },
    dimension_kinds: ["uniform", "loguniform", "randint"],
    model_note: "the model is any sklearn registry name — the backend's own build_model validates it",
  },
  dataset: { geometry: { n_samples: 80, n_features: 6 }, label: "SYNTHETIC — the route's own seeded stand-in (default_rng(seed)); no real dataset ships" },
  provenance: MO_PROVENANCE, optimize_url: "/api/v1/multiobjective/optimize",
  note: "sync-only light compute — bounded trials over a small dense synthetic frame",
};


function trialRow(
  number: number,
  params: Record<string, number>,
  values: number[],
  crowding?: number | null,
  boundary = false,
) {
  return { number, params, values,
    weights: values.map(() => 1 / values.length),
    scalar: values.length > 0 ? values.reduce((acc, v) => acc + v / values.length, 0) : null,
    ...(crowding === undefined ? {} : { crowding, crowding_is_boundary: boundary }) };
}

const OPTIMIZE_ANSWER = {
  request: {
    model: "random_forest", task: "classification", objectives: ["score", "fit_seconds"],
    dimensions: [
      { name: "n_estimators", kind: "randint", low: 10, high: 80 },
      { name: "max_depth", kind: "randint", low: 2, high: 10 },
    ],
    n_trials: 20, cv: 3, sampler: "tpe", seed: 42, weight_mode: "spread", n_weight_vectors: 8, shortlist_keep: 5,
  },
  dataset: {
    n_samples: 80, n_features: 6, task: "classification",
    label: "SYNTHETIC — the route's own seeded stand-in, not a real dataset",
  },
  study: {
    n_trials: 20, n_objectives: 2, objective_names: ["score", "fit_seconds"],
    sampler: "tpe", weight_mode: "spread", n_weight_vectors: 8, n_front: 4,
    objectives_note: "every objective is minimized — 'score' is the negated mean CV score, so a lower score value means a MORE accurate model",
  },
  front: [
    trialRow(3, { n_estimators: 74, max_depth: 9 }, [-0.94, 0.281], null, true),
    trialRow(7, { n_estimators: 41, max_depth: 6 }, [-0.91, 0.152], 0.31),
    trialRow(11, { n_estimators: 23, max_depth: 5 }, [-0.86, 0.081], 0.47),
    trialRow(16, { n_estimators: 12, max_depth: 3 }, [-0.79, 0.037], null, true),
  ],
  crowding_note: "NSGA-II crowding aligned with the front; boundary members carry +inf and read as null here — null is never a zero spread",
  indicator: {
    ref: [-0.5, 0.36],
    hypervolume: 0.1342,
    hypervolume_curve: [0.01, 0.04, 0.09, 0.12, 0.1342],
    two_d_only: "the exact sweep is 2-D only — null here means a 3-objective study",
    curve_note: "the per-trial indicator under the FIXED reference — monotonically non-decreasing",
  },
  best_for: {
    score: trialRow(3, { n_estimators: 74, max_depth: 9 }, [-0.94, 0.281]),
    fit_seconds: trialRow(16, { n_estimators: 12, max_depth: 3 }, [-0.79, 0.037]),
  },
  best_for_note: "the front endpoint minimizing each named objective — the trade-off corners of the accuracy-vs-cost menu",
  shortlist: {
    keep: 5, n_front: 4, n_trials: 20,
    trials: [
      trialRow(11, { n_estimators: 23, max_depth: 5 }, [-0.86, 0.081], 0.47),
      trialRow(7, { n_estimators: 41, max_depth: 6 }, [-0.91, 0.152], 0.31),
    ],
    note: "selected by full-front crowding, largest first — a one-shot selection",
  },
  provenance: MO_PROVENANCE,
  timings_note: "the seed fixes the dataset; the fit/score-seconds columns are wall-clock fold timings that vary run-to-run",
  note: "every objective value is a cross-validated statistic over the synthetic dataset — front members are model estimates for triage, never experimental facts",
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  mlMocks.trained.mockReset().mockResolvedValue({ models: [] });
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  mlMocks.multiobjectiveRegistry.mockReset().mockResolvedValue(MO_REGISTRY);
  mlMocks.multiobjectiveOptimize.mockReset();
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the ML multi-objective optimization lane under the live locale (r522)", () => {
  it("renders the stage's chrome from the dictionary with the machine knobs standing", async () => {
    await renderAtStage("Multi-objective Optimization");

    // the intro note + registry line ride the branch (the machine
    // ledger keys ride the {0} slot)
    await waitFor(() => {
      expect(screen.getByText(/The multi-objective lane/)).toBeInTheDocument();
    });
    const intro = screen.getByText(/The multi-objective lane/);
    expect(intro.textContent ?? "").toContain("ml/multiobjective.py");
    expect(intro.textContent ?? "").toContain("NSGA-II's crowding");
    expect(
      screen.getByText(/Every objective is minimized — 'score' rides/),
    ).toBeInTheDocument();
    expect(intro.textContent ?? "").toContain("score · fit_seconds · score_seconds");

    // the model label rides the branch; the bare task/sampler/weights
    // request-key labels and the objective ids stay machine; the input's
    // accessible name stays the machine aria-label (aria-label wins over
    // the wrapping label), so the chrome is asserted via the label text.
    expect(screen.getByText(en.mlMultiobjective.modelLabel)).toBeInTheDocument();
    expect(screen.getByLabelText("multiobjective model")).toHaveValue("random_forest");
    expect(screen.getByText("task")).toBeInTheDocument();
    expect(screen.getByText("sampler")).toBeInTheDocument();
    expect(screen.getByText("weights")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "classification" })).toBeInTheDocument();
    expect(screen.getByText("fit_seconds")).toBeInTheDocument();

    // the nine field labels ride the branch; the values stay machine
    // (the text input's value is the STRINGIFIED machine state)
    for (const label of [
      en.mlMultiobjective.trialsLabel, en.mlMultiobjective.cvFoldsLabel,
      en.mlMultiobjective.seedLabel, en.mlMultiobjective.weightVectorsLabel,
      en.mlMultiobjective.shortlistKeepLabel, en.mlMultiobjective.nEstimatorsLowLabel,
      en.mlMultiobjective.nEstimatorsHighLabel, en.mlMultiobjective.maxDepthLowLabel,
      en.mlMultiobjective.maxDepthHighLabel,
    ] as const) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(
      screen.getByRole("button", { name: en.mlMultiobjective.runStudyButton }),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the tokens stay Latin, the machine knobs survive", async () => {
    await renderAtStage("Multi-objective Optimization");
    await waitFor(() => {
      expect(screen.getByText(/Every objective is minimized/)).toBeInTheDocument();
    });

    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the intro + registry line follow with the tokens Latin
    const intro = screen.getByText(/مسیرِ بهینه‌سازیِ چندهدفه/);
    expect(intro.textContent ?? "").toContain("optuna");
    expect(intro.textContent ?? "").toContain("MOEA/D");
    expect(intro.textContent ?? "").toContain("هر هدف کمینه می‌شود");
    expect(intro.textContent ?? "").toContain("score · fit_seconds · score_seconds");
    expect(screen.queryByText(/The part13 §12 lane/)).not.toBeInTheDocument();

    // the model label follows; the bare request-key labels + the
    // option values stay machine, and the aria chrome follows the
    // locale too (the r562-591 aria long-tail class)
    expect(screen.getByText(fa.mlMultiobjective.modelLabel)).toBeInTheDocument();
    expect(screen.getByLabelText(fa.mlMultiobjective.modelAria)).toHaveValue("random_forest");
    expect(screen.getByText("task")).toBeInTheDocument();
    expect(screen.getByText("sampler")).toBeInTheDocument();
    expect(screen.getByText("weights")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "classification" })).toBeInTheDocument();
    expect(screen.getByLabelText(fa.mlMultiobjective.trialsLabel)).toHaveValue("20");
    expect(
      screen.getByRole("button", { name: fa.mlMultiobjective.runStudyButton }),
    ).toBeInTheDocument();
  });

  it("the study drive: the result line + the front/corners/shortlist ride the templates with the machine payloads standing", async () => {
    mlMocks.multiobjectiveOptimize.mockResolvedValueOnce(OPTIMIZE_ANSWER);
    await renderAtStage("Multi-objective Optimization");
    await userEvent.click(
      screen.getByRole("button", { name: en.mlMultiobjective.runStudyButton }),
    );
    await waitFor(() => {
      expect(mlMocks.multiobjectiveOptimize).toHaveBeenCalledTimes(1);
    });
    // the default parameter block becomes the honest machine request
    expect(mlMocks.multiobjectiveOptimize).toHaveBeenCalledWith({
      model: "random_forest", task: "classification", objectives: ["score", "fit_seconds"],
      dimensions: [
        { name: "n_estimators", kind: "randint", low: 10, high: 80 },
        { name: "max_depth", kind: "randint", low: 2, high: 10 },
      ],
      n_trials: 20, cv: 3, sampler: "tpe", seed: 42,
      weight_mode: "spread", n_weight_vectors: 8, shortlist_keep: 5,
    });

    // the result line rides the template with the machine slots
    await waitFor(() => {
      expect(screen.getByText(/20 trials over 80×6/)).toBeInTheDocument();
    });
    const line = screen.getByText(/20 trials over 80×6/);
    expect(line.textContent ?? "").toContain("(SYNTHETIC) · front 4 · score vs fit_seconds");
    expect(line.textContent ?? "").toContain("sampler tpe (spread weights)");
    expect(line.textContent ?? "").toContain("hypervolume 0.1342");
    expect(line.textContent ?? "").toContain("under ref [-0.500, 0.360]");
    expect(line.textContent ?? "").toContain("curve 5 points");

    // the front/corners/best-for/shortlist chrome rides the branch
    expect(
      screen.getByText(/The non-dominated front \(4 members/),
    ).toBeInTheDocument();
    expect(screen.getByText(en.mlMultiobjective.cornersTitle)).toBeInTheDocument();
    expect(
      screen.getByText(/best score: trial #3/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Shortlist — keep 5 by full-front crowding/),
    ).toBeInTheDocument();
    // the MoTrialTable's own machine columns stand page-local (both
    // the front and shortlist tables carry them)
    expect(
      screen.getAllByRole("columnheader", { name: "scalar" }).length,
    ).toBeGreaterThanOrEqual(2);
    expect(
      screen.getAllByRole("columnheader", { name: "crowding" }).length,
    ).toBeGreaterThanOrEqual(2);

    // the runtime switch — the Persian line follows with the machine
    // telemetry surviving
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    const persianLine = screen.getByText(/20 آزمون رویِ 80×6/);
    expect(persianLine.textContent ?? "").toContain("جبهه 4 · score vs fit_seconds");
    expect(persianLine.textContent ?? "").toContain("نمونه‌گیر tpe (spread وزن)");
    expect(persianLine.textContent ?? "").toContain("hypervolume 0.1342");
    expect(persianLine.textContent ?? "").toContain("زیرِ مرجعِ [-0.500, 0.360]");
    expect(persianLine.textContent ?? "").toContain("منحنی 5 نقطه");
    expect(screen.getByText(fa.mlMultiobjective.frontTitleTemplate.replace("{0}", "4"))).toBeInTheDocument();
    expect(screen.getByText(fa.mlMultiobjective.cornersTitle)).toBeInTheDocument();
    expect(screen.getByText(fa.mlMultiobjective.bestForLineTemplate.replace("{0}", "score").replace("{1}", "3").replace("{2}", "n_estimators=74, max_depth=9").replace("{3}", "-0.940 / 0.281"))).toBeInTheDocument();
    expect(
      screen.getAllByRole("columnheader", { name: "scalar" }).length,
    ).toBeGreaterThanOrEqual(2);
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /بهینه‌سازیِ چندهدفه/ }),
    );

    await waitFor(() => {
      expect(screen.getByText(/مسیرِ بهینه‌سازیِ چندهدفه/)).toBeInTheDocument();
    });
    expect(screen.getByText(fa.mlMultiobjective.modelLabel)).toBeInTheDocument();
    expect(screen.getByLabelText(fa.mlMultiobjective.trialsLabel)).toHaveValue("20");
    expect(
      screen.getByRole("button", { name: fa.mlMultiobjective.runStudyButton }),
    ).toBeInTheDocument();
    expect(screen.queryByText(en.mlMultiobjective.modelLabel)).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlMultiobjective).sort()).toEqual(
      Object.keys(en.mlMultiobjective).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the JSX &apos; renders the real apostrophe)
    for (const [key, literal] of Object.entries({
      "registryLineTemplate": "Every objective is minimized — 'score' rides the negated mean CV score; the tunable ledger: {0}.",
      "modelLabel": "model (any sklearn registry name)", "trialsLabel": "Trials",
      "trialsExplanation": "Candidate configurations the study evaluates — each is scored by its cross-validated objectives.",
      "nEstimatorsLowLabel": "n_estimators low",
      "nEstimatorsLowExplanation": "Inclusive lower bound of the n_estimators search dimension (integral, low < high).",
      "runStudyButton": "Run the study", "optimizingLabel": "Optimizing…",
      "resultLineTemplate": "{0} trials over {1}×{2} (SYNTHETIC) · front {3} · {4} · sampler {5} ({6} weights) · hypervolume {7}{8} · curve {9} points",
      "refSuffixTemplate": " under ref [{0}]", "bestForLineTemplate": "best {0}: trial #{1} ( {2} ) — {3}",
      "frontTitleTemplate": "The non-dominated front ({0} members — every objective value a labelled statistic over the synthetic frame)",
      "cornersTitle": "Trade-off corners (the front member minimizing each objective)",
      "shortlistTitleTemplate": "Shortlist — keep {0} by full-front crowding ( {1} rows)",
      "provenanceLineTemplate": "provenance {0} — {1} shipped checkpoints (the honest absence, stated) · the served dataset: {2} · {3}",
    })) {
      expect((en.mlMultiobjective as Record<string, string>)[key]).toBe(literal);
    }
    expect(en.mlMultiobjective.introNote).toBe(
      "The multi-objective lane over the REAL in-tree backend (ml/multiobjective.py — the optuna minimize convention and the Pareto order, the exact 2-D hypervolume staircase, NSGA-II's crowding, the MOEA/D Tchebycheff decomposition driving both samplers): the seeded 80×6 SYNTHETIC frame, the cross-validated study over the sklearn registry model, the non-dominated front with its aligned crowding, the per-objective trade-off corners and the crowding-pruned shortlist. No real dataset ships with this route; every objective value is a cross-validated statistic — front members are model estimates for triage, never experimental facts.",
    );

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.mlMultiobjective.introNote).toContain("optuna");
    expect(fa.mlMultiobjective.introNote).toContain("NSGA-II");
    expect(fa.mlMultiobjective.registryLineTemplate).toContain("«score»");
    expect(fa.mlMultiobjective.modelLabel).toContain("sklearn");
    expect(fa.mlMultiobjective.nEstimatorsLowLabel).toContain("n_estimators");
    expect(fa.mlMultiobjective.resultLineTemplate).toContain("SYNTHETIC");
    expect(fa.mlMultiobjective.resultLineTemplate).toContain("hypervolume");
    expect(fa.mlMultiobjective.provenanceLineTemplate).toContain("provenance");

    // the placeholder parity — every slot the English template carries
    // renders in BOTH locales
    expect(en.mlMultiobjective.resultLineTemplate).toContain("{9}");
    expect(fa.mlMultiobjective.resultLineTemplate).toContain("{9}");
    expect(en.mlMultiobjective.refSuffixTemplate).toContain("{0}");
    expect(fa.mlMultiobjective.refSuffixTemplate).toContain("{0}");
    expect(en.mlMultiobjective.frontTitleTemplate).toContain("{0}");
    expect(fa.mlMultiobjective.frontTitleTemplate).toContain("{0}");
    expect(en.mlMultiobjective.bestForLineTemplate).toContain("{3}");
    expect(fa.mlMultiobjective.bestForLineTemplate).toContain("{3}");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.mlMultiobjective)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
