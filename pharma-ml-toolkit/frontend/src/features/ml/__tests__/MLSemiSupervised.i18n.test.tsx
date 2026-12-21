import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r524 — the ML page-body's semi-supervised lane, the
 * thirty-rounds firing continuing) — the stage's twin cards ride the
 * live locale through the new ``mlSemiSupervised`` branch: the
 * select-first notes, the classification-only refusal note with its
 * {0} task slot, the method/base-estimator option display names, the
 * field labels, the Train buttons with their busy labels, the intro
 * notes, the labels-preview line with its registered/no-model
 * suffixes, the held-out evaluation card's chrome with its metric
 * badge labels and the negative-delta note, the regression card's
 * title, refusal note, intro note, result lines, and both the audit
 * and baseline tables' captions + headers.
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; every VALUE stays machine — the method/base-estimator
 * tokens, the bare request-key labels (mask_fraction, threshold,
 * k_best, max_iter, kernel, n_neighbors, gamma, ensemble_size,
 * accept_quantile, holdout_fraction), the result badges' own field
 * names (method:, n_labeled:, …), the params/classes/confidence
 * spans, and the stopping reason. The machine tokens
 * (mask_fraction, evaluate_semi_supervised, LogisticRegression,
 * ridge, scikit-learn, /api/v1/ml/predict) stay Latin inside the
 * Persian prose.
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
  catalog: vi.fn(),
  semiSupervisedRegressionTrain: vi.fn(),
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
      semiSupervisedRegressionTrain: mlMocks.semiSupervisedRegressionTrain,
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

const REGRESSION_DATASET: DatasetView = {
  dataset_id: "ds-ssr",
  name: "ssr-fixture.csv",
  source_filename: "ssr-fixture.csv",
  size_bytes: 640,
  shape: [60, 3],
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
  created_at: "2026-12-06T00:00:00Z",
};

const CLASSIFICATION_DATASET: DatasetView = {
  ...REGRESSION_DATASET,
  dataset_id: "ds-ssc",
  name: "ssc-fixture.csv",
  source_filename: "ssc-fixture.csv",
  target: "cls",
  task: "classification",
  classes: ["A", "B"],
  class_counts: { A: 30, B: 30 },
};

const SSR_VIEW = {
  method: "ensemble_self_training_regression",
  params: { ensemble_size: 5, accept_quantile: 0.5 },
  datasetId: "ds-ssr",
  target: "y",
  nLabeledStart: 40,
  nLabeledEnd: 47,
  nPseudoLabeled: 7,
  stoppingReason: "max-iterations",
  fitSeconds: 0.312,
  iterations: [
    {
      iteration: 1,
      nCandidateUnlabeled: 30,
      nAccepted: 4,
      nRejected: 26,
      meanUncertainty: 0.412,
      acceptThreshold: 0.5,
      pseudoValues: [1.1, 2.2, 3.3, 4.4],
      uncertainties: [0.1, 0.2, 0.3, 0.4],
    },
    {
      iteration: 2,
      nCandidateUnlabeled: 26,
      nAccepted: 3,
      nRejected: 23,
      meanUncertainty: 0.388,
      acceptThreshold: 0.5,
      pseudoValues: [5.5, 6.6, 7.7],
      uncertainties: [0.15, 0.25, 0.35],
    },
  ],
  baselineComparison: {
    holdoutSize: 12,
    supervised: { mae: 0.9123, rmse: 1.2101, r2: 0.7941 },
    semiSupervised: { mae: 0.8034, rmse: 1.1022, r2: 0.8412 },
  },
  modelId: "mdl-ssr-1",
  predictUrl: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({
    datasets: [CLASSIFICATION_DATASET, REGRESSION_DATASET],
  });
  datasetsMocks.view.mockReset().mockImplementation(
    async (datasetId: string) =>
      datasetId === "ds-ssr" ? REGRESSION_DATASET : CLASSIFICATION_DATASET,
  );
  mlMocks.trained.mockReset().mockResolvedValue({ models: [] });
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  mlMocks.semiSupervisedRegressionTrain.mockReset();
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Open the semi-supervised stage with the named fixture dataset
 * selected — the row click at the Select Dataset stage drives the
 * selection exactly the way a user does. */
async function openSemiWith(dataset: DatasetView): Promise<void> {
  await renderAtStage("Select Dataset");
  await waitFor(() => {
    expect(datasetsMocks.list).toHaveBeenCalled();
  });
  await userEvent.click(screen.getAllByText(dataset.name)[0]!);
  await waitFor(() => {
    expect(datasetsMocks.view).toHaveBeenCalledWith(dataset.dataset_id);
  });
  await userEvent.click(
    screen.getByRole("button", { name: /Semi-supervised Learning/ }),
  );
}

describe("the ML semi-supervised lane under the live locale (r524)", () => {
  it("renders the classification card's chrome from the dictionary with the machine knobs standing", async () => {
    await openSemiWith(CLASSIFICATION_DATASET);

    // the intro note rides the branch (the mask_fraction token and
    // the /api/v1/ml/predict route stay Latin)
    await waitFor(() => {
      expect(screen.getByText(/The unlabeled pool arrives/)).toBeInTheDocument();
    });
    const intro = screen.getByText(/The unlabeled pool arrives/);
    expect(intro.textContent ?? "").toContain("mask_fraction");
    expect(intro.textContent ?? "").toContain("/api/v1/ml/predict");

    // the option display names + labels ride the branch; the bare
    // request-key labels and the select values stay machine
    expect(screen.getByText("method")).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "self-training" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "label spreading" }),
    ).toBeInTheDocument();
    expect(screen.getByText(en.mlSemiSupervised.baseEstimatorLabel)).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "backend default (LogisticRegression)" }),
    ).toBeInTheDocument();
    expect(screen.getByText("mask_fraction")).toBeInTheDocument();
    expect(screen.getByText("threshold")).toBeInTheDocument();
    expect(screen.getByText("k_best")).toBeInTheDocument();
    expect(screen.getByText("max_iter")).toBeInTheDocument();
    expect(screen.getByText("kernel")).toBeInTheDocument();
    expect(screen.getByText("gamma")).toBeInTheDocument();

    // the train button + the held-out evaluation card ride the branch
    expect(
      screen.getByRole("button", { name: en.mlSemiSupervised.trainButton }),
    ).toBeInTheDocument();
    expect(screen.getByText(en.mlSemiSupervised.heldoutTitle)).toBeInTheDocument();
    expect(screen.getByText(en.mlSemiSupervised.engineBadge)).toBeInTheDocument();
    expect(
      screen.getByText(/method self_training · 3 seeded repeats/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlSemiSupervised.evaluateButton }),
    ).toBeInTheDocument();
    expect(screen.getByText(en.mlSemiSupervised.evalNote)).toBeInTheDocument();

    // the regression card renders its refusal note over the task slot
    expect(screen.getByText(/The semi-supervised regression lane refuses/)).toBeInTheDocument();
    const refusal = screen.getByText(/The semi-supervised regression lane refuses/);
    expect(refusal.textContent ?? "").toContain("this dataset's task is classification");
  });

  it("switches to Persian at runtime: the chrome follows, the tokens stay Latin, the machine knobs survive", async () => {
    await openSemiWith(CLASSIFICATION_DATASET);
    await waitFor(() => {
      expect(screen.getByText(/The unlabeled pool arrives/)).toBeInTheDocument();
    });

    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the intro follows with the tokens Latin
    const intro = screen.getByText(/حوضهٔ بدون‌برچسب همان‌طور/);
    expect(intro.textContent ?? "").toContain("mask_fraction");
    expect(intro.textContent ?? "").toContain("/api/v1/ml/predict");
    expect(screen.queryByText(/The unlabeled pool arrives/)).not.toBeInTheDocument();

    // the option display names + the held-out card follow; the bare
    // request-key labels and the method value stay machine
    expect(screen.getByText("method")).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "خود-آموزی" }),
    ).toBeInTheDocument();
    expect(screen.getByText(fa.mlSemiSupervised.baseEstimatorLabel)).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "پیش‌فرضِ پس‌اند (LogisticRegression)" }),
    ).toBeInTheDocument();
    expect(screen.getByText("mask_fraction")).toBeInTheDocument();
    expect(screen.getByText(fa.mlSemiSupervised.heldoutTitle)).toBeInTheDocument();
    expect(screen.getByText(fa.mlSemiSupervised.engineBadge)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.mlSemiSupervised.trainButton }),
    ).toBeInTheDocument();
    const refusal = screen.getByText(/آگاهانه مجموعه‌داده‌های طبقه‌بندی را رد می‌کند/);
    expect(refusal.textContent ?? "").toContain("taskِ این مجموعه‌داده classification است");
  });

  it("the regression drive: the result lines + both tables ride the templates with the machine payloads standing", async () => {
    mlMocks.semiSupervisedRegressionTrain.mockResolvedValueOnce({
      mode: "sync",
      semiSupervisedRegression: SSR_VIEW,
    });
    await openSemiWith(REGRESSION_DATASET);

    // the regression card's title + intro + knobs ride the branch
    expect(screen.getByText(en.mlSemiSupervised.regressionTitle)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText(/Bootstrap clones vote per unlabeled row/)).toBeInTheDocument();
    });
    expect(screen.getByText(en.mlSemiSupervised.baseEstimatorLabel)).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "backend default (ridge)" }),
    ).toBeInTheDocument();
    expect(screen.getByText("ensemble_size")).toBeInTheDocument();
    expect(screen.getByText("accept_quantile")).toBeInTheDocument();
    expect(screen.getByText("holdout_fraction")).toBeInTheDocument();

    // the train round trip — the knobs become the honest machine request
    await userEvent.click(
      screen.getByRole("button", { name: en.mlSemiSupervised.regressionTrainButton }),
    );
    await waitFor(() => {
      expect(mlMocks.semiSupervisedRegressionTrain).toHaveBeenCalledTimes(1);
    });
    expect(mlMocks.semiSupervisedRegressionTrain).toHaveBeenCalledWith({
      datasetId: "ds-ssr",
      baseEstimator: null,
      maskFraction: null,
      ensembleSize: 5,
      acceptQuantile: 0.5,
      maxIter: 5,
      holdoutFraction: 0.3,
      randomState: 42,
      mode: "sync",
    });

    // the result lines ride the templates with the machine slots
    await waitFor(() => {
      expect(screen.getByText("labeled rows: 40 → 47 (+7 pseudo)")).toBeInTheDocument();
    });
    expect(screen.getByText("stopping: max-iterations")).toBeInTheDocument();
    expect(screen.getByText("fit: 0.31s")).toBeInTheDocument();
    expect(screen.getByText("holdout: 12 rows")).toBeInTheDocument();

    // the audit + baseline tables' captions + headers ride the branch
    expect(screen.getByText(en.mlSemiSupervised.auditCaption)).toBeInTheDocument();
    expect(screen.getByText(en.mlSemiSupervised.headerCandidates)).toBeInTheDocument();
    expect(screen.getByText(en.mlSemiSupervised.headerMeanSigma)).toBeInTheDocument();
    expect(screen.getByText(en.mlSemiSupervised.headerThreshold)).toBeInTheDocument();
    expect(screen.getByText(en.mlSemiSupervised.baselineCaption)).toBeInTheDocument();
    expect(screen.getByText(en.mlSemiSupervised.headerMae)).toBeInTheDocument();
    expect(screen.getByText(en.mlSemiSupervised.headerR2)).toBeInTheDocument();
    expect(screen.getByText(en.mlSemiSupervised.rowSupervisedBaseline)).toBeInTheDocument();
    expect(screen.getByText(en.mlSemiSupervised.rowSemiSupervisedRow)).toBeInTheDocument();

    // the runtime switch — the Persian lines follow with the machine
    // telemetry surviving
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    expect(screen.getByText("ردیف‌های برچسب‌دار: 40 → 47 (+7 شبه)")).toBeInTheDocument();
    expect(screen.getByText("ایستش: max-iterations")).toBeInTheDocument();
    expect(screen.getByText("کنارگذاشته: 12 ردیف")).toBeInTheDocument();
    expect(screen.getByText(fa.mlSemiSupervised.auditCaption)).toBeInTheDocument();
    expect(screen.getByText(fa.mlSemiSupervised.headerCandidates)).toBeInTheDocument();
    expect(screen.getByText(fa.mlSemiSupervised.rowSupervisedBaseline)).toBeInTheDocument();
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /یادگیریِ نیمه‌نظارتی/ }),
    );

    // no dataset selected yet — the Persian select-first notes render
    expect(screen.getByText(fa.mlSemiSupervised.selectFirstNote)).toBeInTheDocument();
    expect(screen.getByText(fa.mlSemiSupervised.selectFirstRegressionNote)).toBeInTheDocument();
    expect(screen.queryByText(en.mlSemiSupervised.selectFirstNote)).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlSemiSupervised).sort()).toEqual(
      Object.keys(en.mlSemiSupervised).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the JSX &apos;/&quot; render the real apostrophe/quote)
    for (const [key, literal] of Object.entries({
      "selectFirstNote": "Select a dataset first — the semi-supervised lane runs over the registered frame.",
      "methodSelfTrainingOption": "self-training",
      "baseEstimatorLabel": "base estimator",
      "baseDefaultOption": "backend default (LogisticRegression)",
      "trainButton": "Train semi-supervised",
      "labelsPreviewTemplate": "labels preview (first {0} of {1}): {2}",
      "registeredSuffixTemplate": " — registered as {0}; predictions run through /api/v1/ml/predict",
      "noModelSuffix": " — this method fits without a scikit-learn predict surface; no model registered",
      "heldoutTitle": "Held-out evaluation",
      "evalSpecNoteTemplate": "method {0} · 3 seeded repeats · test_size 0.25 · random_state 42",
      "evaluateButton": "Evaluate vs the labelled-only baseline",
      "heldoutAccuracyLabel": "held-out accuracy:",
      "deltaVsBaselineLabel": "delta vs baseline:",
      "repeatsLabel": "repeats:",
      "regressionTitle": "Semi-supervised regression",
      "regressionTrainButton": "Train semi-supervised regression",
      "labeledRowsTemplate": "labeled rows: {0} → {1} (+{2} pseudo)",
      "stoppingTemplate": "stopping: {0}",
      "fitSecondsTemplate": "fit: {0}s",
      "holdoutRowsTemplate": "holdout: {0} rows",
      "auditCaption": "the per-iteration pseudo-label audit",
      "headerMeanSigma": "mean σ",
      "headerR2": "R²",
      "rowSupervisedBaseline": "supervised baseline",
    })) {
      expect((en.mlSemiSupervised as Record<string, string>)[key]).toBe(literal);
    }
    expect(en.mlSemiSupervised.classificationOnlyNoteTemplate).toBe(
      "The backend limits semi-supervised training to classification datasets and refuses others with its own 422 (\"semi-supervised training is a classification surface\"); this dataset's task is {0} — the card stays disabled rather than firing a request the backend will refuse.",
    );
    expect(en.mlSemiSupervised.introNote).toBe(
      "The unlabeled pool arrives the way the backend understands it: leave mask_fraction empty when the target column already carries the unlabeled marker (-1), or carve a seeded fraction of labels out. The fitted model registers in the session's model store (task classification), so its predictions run through the single /api/v1/ml/predict path — select it in Evaluate.",
    );
    expect(en.mlSemiSupervised.regressionRefusalNoteTemplate).toBe(
      "The semi-supervised regression lane refuses classification datasets by design — its ensemble-agreement self-training fits CONTINUOUS targets only; this dataset's task is {0} — the classification card above is the one for it (each surface refuses the other's datasets, never a request the backend will 422).",
    );

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.mlSemiSupervised.classificationOnlyNoteTemplate).toContain("422");
    expect(fa.mlSemiSupervised.introNote).toContain("mask_fraction");
    expect(fa.mlSemiSupervised.introNote).toContain("/api/v1/ml/predict");
    expect(fa.mlSemiSupervised.registeredSuffixTemplate).toContain("/api/v1/ml/predict");
    expect(fa.mlSemiSupervised.noModelSuffix).toContain("scikit-learn");
    expect(fa.mlSemiSupervised.engineBadge).toContain("evaluate_semi_supervised");
    expect(fa.mlSemiSupervised.evalSpecNoteTemplate).toContain("test_size 0.25");
    expect(fa.mlSemiSupervised.evalSpecNoteTemplate).toContain("random_state 42");
    expect(fa.mlSemiSupervised.baseDefaultOption).toContain("LogisticRegression");
    expect(fa.mlSemiSupervised.regressionBaseDefaultOption).toContain("ridge");
    expect(fa.mlSemiSupervised.regressionTitle).toContain("رگرسیونِ نیمه‌نظارتی");
    expect(fa.mlSemiSupervised.headerMae).toBe("MAE");
    expect(fa.mlSemiSupervised.headerR2).toBe("R²");

    // the placeholder parity — every slot the English template carries
    // renders in BOTH locales
    expect(en.mlSemiSupervised.labelsPreviewTemplate).toContain("{2}");
    expect(fa.mlSemiSupervised.labelsPreviewTemplate).toContain("{2}");
    expect(en.mlSemiSupervised.labeledRowsTemplate).toContain("{2}");
    expect(fa.mlSemiSupervised.labeledRowsTemplate).toContain("{2}");
    expect(en.mlSemiSupervised.evalSpecNoteTemplate).toContain("{0}");
    expect(fa.mlSemiSupervised.evalSpecNoteTemplate).toContain("{0}");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters; the genuinely-Latin canonical values —
    // the MAE/RMSE/R² metric names and the machine-field table
    // headers — are exempted by name)
    const latinExempt = new Set([
      "headerMae", "headerRmse", "headerR2",
    ]);
    for (const [key, value] of Object.entries(fa.mlSemiSupervised)) {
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
