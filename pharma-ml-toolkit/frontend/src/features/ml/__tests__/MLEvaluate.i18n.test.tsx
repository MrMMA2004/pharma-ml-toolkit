import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 33 — the ML page-body's Evaluate lane, the
 * thirty-rounds firing continuing) — the lane rides the live locale
 * through the new ``mlEvaluate`` branch: the model-selector label
 * with its select… placeholder, the predict button with its busy
 * label, the result line, the two table headers (row / prediction —
 * one per table), the rows-shown note, the probabilities chrome (the
 * title, the class chips, the rows note), the no-probabilities note,
 * and the empty-state pointer.
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; every VALUE stays machine — the model name/id options, the
 * predictions, the class values, the p(cls) column heads (the
 * payload's own formula display), the row counts. The machine token
 * predict_proba stays Latin inside the Persian prose (the checkbox's
 * own bare token stays page-local, the n_jobs precedent).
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
  trainedView: vi.fn(),
  predict: vi.fn(),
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
      trainedView: mlMocks.trainedView,
      predict: mlMocks.predict,
    },
  };
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: () => ({
    snapshot: null,
    cancel: vi.fn(),
    refresh: vi.fn(),
  }),
}));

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

// keeps the plotly bundle out of this lane's render
vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: { readonly ariaLabel: string }) => (
    <div data-testid="plotly-stub" data-aria-label={props.ariaLabel} />
  ),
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
  name: "evaluate-fixture.csv",
  source_filename: "evaluate-fixture.csv",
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
  // part30 Phase 3 — the fitted-estimator capability block the gate
  // reads (random_forest classifier: predict_proba truly exposed)
  capabilities: {
    predict: true,
    predict_proba: true,
    decision_function: false,
  },
};

/** The sync predict answer: 24 rows predicted with the probabilities
 * block over two classes (the table shows 20 of 24 — the honest cap
 * the note states). */
const PREDICT_ANSWER = {
  mode: "sync",
  model_id: "tm-1",
  n_rows: 24,
  predictions: Array.from({ length: 24 }, (_, i) => (i % 2)),
  probabilities: {
    classes: [0, 1],
    rows: Array.from({ length: 24 }, () => [0.75, 0.25]),
  },
  evaluation: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockReset().mockResolvedValue(DATASET);
  mlMocks.trained.mockReset().mockResolvedValue({ models: [TRAINED] });
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  mlMocks.trainedView.mockReset().mockResolvedValue(TRAINED);
  mlMocks.predict.mockReset().mockImplementation(async (req: { predictProba?: boolean }) => ({
    ...PREDICT_ANSWER,
    probabilities: req.predictProba === true ? PREDICT_ANSWER.probabilities : undefined,
  }));
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Open the Evaluate stage with the fixture dataset selected and the
 * session's one trained model armed (the row click at the Select
 * Dataset stage + the model option at the Evaluate stage drive the
 * selection exactly the way a user does). */
async function openEvaluateArmed(): Promise<void> {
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
  // the session registry carries the one trained model — its option
  // arms the predict lane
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
}

describe("the ML Evaluate lane under the live locale (phase 6 flight 33)", () => {
  it("renders the stage's chrome from the dictionary with the machine rows standing", async () => {
    await openEvaluateArmed();

    // the selector label + the placeholder ride the branch (the
    // English values are the pre-flight literals verbatim)
    expect(
      screen.getByText(en.mlEvaluate.modelSelectLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: en.mlEvaluate.modelSelectPlaceholder }),
    ).toBeInTheDocument();

    // the machine option composes the registry's own values (never
    // localized)
    expect(
      screen.getByRole("option", { name: "random_forest · tm-1" }),
    ).toBeInTheDocument();

    // the predict_proba token stays machine (the bare request key,
    // page-local — the n_jobs precedent)
    expect(screen.getByText("predict_proba")).toBeInTheDocument();

    // the predict button rides the branch
    expect(
      screen.getByRole("button", { name: en.mlEvaluate.predictButton }),
    ).toBeEnabled();

    // the empty-state pointer rides the branch until the answer lands
    expect(screen.getByText(en.mlEvaluate.emptyState)).toBeInTheDocument();

    // the probabilities chrome coverage needs the user's true ask —
    // part30 Phase 3 §3.3 flipped the default to prediction-only, so
    // the toggle goes ON first, exactly the way a user would
    await userEvent.click(screen.getByRole("checkbox", { name: "predict_proba" }));

    // the machine answer: the result line + the table's chrome
    // headers + the rows-shown note
    await userEvent.click(
      screen.getByRole("button", { name: en.mlEvaluate.predictButton }),
    );
    await waitFor(() => {
      expect(mlMocks.predict).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(
        screen.getByText(/model tm-1 over dataset ds-1 · 24 rows predicted/),
      ).toBeInTheDocument();
    });
    const headers = screen.getAllByRole("columnheader", {
      name: en.mlEvaluate.headerRow,
    });
    expect(headers.length).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByRole("columnheader", { name: en.mlEvaluate.headerPrediction }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/20 of 24 rows shown — the backend keeps/),
    ).toBeInTheDocument();

    // the probabilities chrome rides the branch with the machine
    // class values in the chips and the p(cls) heads machine
    expect(
      screen.getByText(en.mlEvaluate.probabilitiesTitle),
    ).toBeInTheDocument();
    expect(screen.getByText("class 0")).toBeInTheDocument();
    expect(screen.getByText("class 1")).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "p(0)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/20 of 24 probability rows × first 2 of 2 classes/),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine rows and the tokens survive", async () => {
    await openEvaluateArmed();
    // the probabilities chrome coverage rides the user's true ask
    // (part30 default is prediction-only)
    await userEvent.click(screen.getByRole("checkbox", { name: "predict_proba" }));
    await userEvent.click(
      screen.getByRole("button", { name: en.mlEvaluate.predictButton }),
    );
    await waitFor(() => {
      expect(
        screen.getByText(/model tm-1 over dataset ds-1 · 24 rows predicted/),
      ).toBeInTheDocument();
    });

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });

    // the document-level language follows
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the result line follows the template with the machine values in
    // its slots
    expect(
      screen.getByText(/مدلِ tm-1 روی مجموعه‌دادهٔ ds-1 · 24 ردیف پیش‌بینی شد/),
    ).toBeInTheDocument();

    // the headers follow the branch (both tables)
    const headers = screen.getAllByRole("columnheader", {
      name: fa.mlEvaluate.headerRow,
    });
    expect(headers.length).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByRole("columnheader", { name: fa.mlEvaluate.headerPrediction }),
    ).toBeInTheDocument();

    // the p(cls) heads stay machine (the payload's own display)
    expect(
      screen.getByRole("columnheader", { name: "p(0)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "p(1)" }),
    ).toBeInTheDocument();

    // the probabilities chrome follows with the machine class values
    // riding the slots
    expect(
      screen.getByText(fa.mlEvaluate.probabilitiesTitle),
    ).toBeInTheDocument();
    expect(screen.getByText(/کلاس 0/)).toBeInTheDocument();
    expect(
      screen.getByText(/20 از 24 ردیفِ احتمال/),
    ).toBeInTheDocument();

    // the predict button + the placeholder follow; the machine
    // predict_proba token stays page-local
    expect(
      screen.getByRole("button", { name: fa.mlEvaluate.predictButton }),
    ).toBeInTheDocument();
    expect(screen.getByText("predict_proba")).toBeInTheDocument();
    expect(
      screen.queryByText(en.mlEvaluate.probabilitiesTitle),
    ).not.toBeInTheDocument();
  });

  it("the machine payload drive: the predict request carries the machine ids and the toggle state", async () => {
    await openEvaluateArmed();

    // the predict_proba toggle's VALUE is machine state — part30
    // Phase 3 §3.3: prediction-only is the DEFAULT; flip it on and
    // the request carries the user's true choice
    const box = screen.getByRole("checkbox", { name: "predict_proba" });
    expect((box as HTMLInputElement).checked).toBe(false);
    expect(box).toBeEnabled();
    await userEvent.click(box);
    expect((box as HTMLInputElement).checked).toBe(true);

    await userEvent.click(
      screen.getByRole("button", { name: en.mlEvaluate.predictButton }),
    );
    await waitFor(() => {
      expect(mlMocks.predict).toHaveBeenCalledTimes(1);
    });
    expect(mlMocks.predict).toHaveBeenCalledWith({
      modelId: "tm-1",
      datasetId: "ds-1",
      predictProba: true,
    });
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    // the stage nav itself rides the flight-4 stage vocabulary, so
    // the Persian-labeled button opens the stage
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /ارزیابی — بررسیِ پیش‌بینی‌ها/ }),
    );

    // the Persian chrome renders from the LIVE dictionary from the
    // start, with the machine predict_proba token standing
    await waitFor(() => {
      expect(
        screen.getByText(fa.mlEvaluate.modelSelectLabel),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(fa.mlEvaluate.predictButton)).toBeInTheDocument();
    expect(screen.getByText(fa.mlEvaluate.emptyState)).toBeInTheDocument();
    expect(screen.getByText("predict_proba")).toBeInTheDocument();
    expect(
      screen.queryByText(en.mlEvaluate.modelSelectLabel),
    ).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlEvaluate).sort()).toEqual(
      Object.keys(en.mlEvaluate).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    expect(en.mlEvaluate.modelSelectLabel).toBe("Trained model");
    expect(en.mlEvaluate.modelSelectPlaceholder).toBe("select…");
    expect(en.mlEvaluate.predictButton).toBe("Inspect predictions");
    expect(en.mlEvaluate.predictingLabel).toBe("Predicting…");
    expect(en.mlEvaluate.resultLineTemplate).toBe(
      "model {0} over dataset {1} · {2} rows predicted",
    );
    expect(en.mlEvaluate.headerRow).toBe("row");
    expect(en.mlEvaluate.headerPrediction).toBe("prediction");
    expect(en.mlEvaluate.rowsShownNoteTemplate).toBe(
      "20 of {0} rows shown — the backend keeps the authoritative prediction set; the Export stage registers the full rows as the table artifact.",
    );
    expect(en.mlEvaluate.probabilitiesTitle).toBe(
      "Probabilities (predict_proba over the classes)",
    );
    expect(en.mlEvaluate.classChipTemplate).toBe("class {0}");
    expect(en.mlEvaluate.probabilitiesRowsNoteTemplate).toBe(
      "20 of {0} probability rows × first {1} of {2} classes shown — the authoritative matrices stay in the prediction payload; Export carries them.",
    );
    expect(en.mlEvaluate.noProbabilitiesNote).toBe(
      "No probabilities block in this answer — either the toggle was off, or the estimator does not expose predict_proba (the backend refuses that combination with its own 422 detail).",
    );
    expect(en.mlEvaluate.emptyState).toBe(
      "The predict lane runs sync in dataset mode over the selected dataset's feature matrix; a model without predict_proba answers the backend's honest refusal verbatim in the error banner above.",
    );

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.mlEvaluate.probabilitiesTitle).toContain("predict_proba");
    expect(fa.mlEvaluate.noProbabilitiesNote).toContain("predict_proba");
    expect(fa.mlEvaluate.noProbabilitiesNote).toContain("422");
    expect(fa.mlEvaluate.emptyState).toContain("predict_proba");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.mlEvaluate)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
