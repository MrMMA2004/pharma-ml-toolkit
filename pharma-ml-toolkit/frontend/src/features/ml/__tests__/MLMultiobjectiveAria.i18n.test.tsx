import { screen, waitFor } from "@testing-library/react";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r564 — the ML page's multi-objective ARIA lane + the
 * r570 sweep's objective template, the thirty-rounds aria-label firing)
 * — the stage's four parameter controls carry their accessible names
 * from the ``mlMultiobjective`` branch: the model text input
 * (``modelAria``), the task select (``taskAria``), the sampler select
 * (``samplerAria``), and the weight_mode select (``weightModeAria`` —
 * the ``weight_mode`` machine enum token stays Latin inside the Persian
 * prose), plus the per-objective checkboxes' template aria
 * (``objectiveAriaTemplate``, "multiobjective objective {0}", staged by
 * the r570 sweep) with the objective ids riding the {0} slots.
 *
 * The English values are byte-identical to the page's pre-flight aria
 * literals; every VALUE stays machine — the seeded model name, the
 * task/sampler/weight_mode option values, the objective ids, and the
 * registry ledger keys. The bare task/sampler/weights visible labels
 * stay machine page-local (the n_jobs precedent).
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
  provenance: {
    backend: "pharmaml.ml.multiobjective",
    source: "the best-of-ml-python HPO/AutoML leaders reviewed file by file — optuna/optuna (the multi-objective study)",
    n_repositories: 3,
    transfers_exactly: "the Pareto order, the exact 2-D hypervolume, NSGA-II's crowding distance, and the MOEA/D Tchebycheff decomposition",
    shipped_checkpoints: 0,
    shipped_checkpoints_note: "no pretrained anything ships — the study runs in-tree over the seeded synthetic dataset on every request",
    disclaimer: "every objective value is a cross-validated statistic over the synthetic dataset",
  },
  optimize_url: "/api/v1/multiobjective/optimize",
  note: "sync-only light compute — bounded trials over a small dense synthetic frame",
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

describe("the ML multi-objective ARIA lane under the live locale (r564)", () => {
  it("renders the stage's aria chrome from the dictionary with the machine knobs standing", async () => {
    await renderAtStage("Multi-objective Optimization");
    await waitFor(() => {
      expect(screen.getByText(/Every objective is minimized/)).toBeInTheDocument();
    });

    // the four parameter controls carry their accessible names from the
    // branch (the pre-flight aria literals, byte-identical)
    const modelInput = screen.getByLabelText(
      en.mlMultiobjective.modelAria,
    ) as HTMLInputElement;
    expect(modelInput).toHaveValue("random_forest");
    expect(
      screen.getByLabelText(en.mlMultiobjective.taskAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlMultiobjective.samplerAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlMultiobjective.weightModeAria),
    ).toBeInTheDocument();

    // the per-objective checkboxes carry the template aria with the
    // machine objective ids in the {0} slots (the r570 sweep key)
    expect(
      screen.getByLabelText("multiobjective objective score"),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText("multiobjective objective fit_seconds"),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText("multiobjective objective score_seconds"),
    ).toBeInTheDocument();

    // the machine option values + the bare request-key visible labels
    // stay machine page-local (never dictionary chrome)
    expect(screen.getByText("task")).toBeInTheDocument();
    expect(screen.getByText("sampler")).toBeInTheDocument();
    expect(screen.getByText("weights")).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "classification" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "regression" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "tpe" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "spread" })).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the aria names follow, the machine knobs survive", async () => {
    await renderAtStage("Multi-objective Optimization");
    await waitFor(() => {
      expect(screen.getByText(/Every objective is minimized/)).toBeInTheDocument();
    });

    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the four aria names follow the branch (the weight_mode machine
    // enum token stays Latin inside the Persian prose)
    expect(fa.mlMultiobjective.weightModeAria).toContain("weight_mode");
    expect(
      screen.getByLabelText(fa.mlMultiobjective.modelAria),
    ).toHaveValue("random_forest");
    expect(
      screen.getByLabelText(fa.mlMultiobjective.taskAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlMultiobjective.samplerAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlMultiobjective.weightModeAria),
    ).toBeInTheDocument();

    // the objective template aria follows with the machine ids in the
    // {0} slots; the ids themselves stay Latin
    expect(
      screen.getByLabelText(
        fa.mlMultiobjective.objectiveAriaTemplate.replace("{0}", "score"),
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText("multiobjective objective score"),
    ).not.toBeInTheDocument();

    // the machine option values survive the switch
    expect(
      screen.getByRole("option", { name: "classification" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "tpe" })).toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlMultiobjective).sort()).toEqual(
      Object.keys(en.mlMultiobjective).sort(),
    );

    // the English frozen anchors (the pre-flight aria literals verbatim)
    for (const [key, literal] of Object.entries({
      "modelAria": "multiobjective model",
      "taskAria": "multiobjective task",
      "samplerAria": "multiobjective sampler",
      "weightModeAria": "multiobjective weight_mode",
      "objectiveAriaTemplate": "multiobjective objective {0}",
    })) {
      expect((en.mlMultiobjective as Record<string, string>)[key]).toBe(literal);
    }

    // the machine token stays Latin inside the Persian aria prose
    expect(fa.mlMultiobjective.weightModeAria).toContain("weight_mode");

    // the Persian aria values are real Persian (Arabic-script characters)
    for (const key of [
      "modelAria",
      "taskAria",
      "samplerAria",
      "weightModeAria",
      "objectiveAriaTemplate",
    ] as const) {
      expect(
        /[\u0600-\u06FF]/.test(fa.mlMultiobjective[key]),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
