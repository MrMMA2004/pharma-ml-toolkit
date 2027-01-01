import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part30 Phase 3 (r730) — the predict_proba capability gate on the
 * Evaluate lane.
 *
 * The reported defect: the page's probability toggle defaulted to ON
 * with no knowledge of the fitted estimator, so an SVR / deep-MLP
 * regressor selection answered the backend's honest 422 every time.
 *
 * The contract this suite pins (the trained view's new
 * ``capabilities`` block is the gate's source of truth):
 *
 * - the toggle starts OFF (prediction-only is the default);
 * - a model whose fitted estimator does NOT expose ``predict_proba``
 *   renders the toggle DISABLED, UNCHECKED, and the localized
 *   explanation (both locales; the ``predict_proba`` token stays
 *   Latin inside the Persian prose per the standing convention);
 * - the request NEVER carries ``predictProba: true`` for an
 *   incapable model — the GUI does not knowingly submit an invalid
 *   request (the backend's 422 stays for malformed DIRECT calls);
 * - switching to a capable model re-enables the control.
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

vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: { download: vi.fn() },
  parseArtifactView: vi.fn(),
}));

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: { readonly ariaLabel: string }) => (
    <div data-testid="plotly-stub" data-aria-label={props.ariaLabel} />
  ),
}));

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
  name: "capability-fixture.csv",
  source_filename: "capability-fixture.csv",
  size_bytes: 512,
  shape: [24, 4],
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

/** An INCAPABLE fitted model: the SVR family — predict only. */
const SVR_TRAINED = {
  model_id: "tm-svr",
  name: "svm",
  task: "regression",
  dataset_id: "ds-1",
  target: "y",
  features: ["x"],
  n_train_rows: 20,
  best_params: {},
  cv_scores: [0.9, 0.9],
  cv_mean: 0.9,
  cv_std: 0.0,
  fit_seconds: 0.02,
  created_at: "2026-12-20T00:00:00Z",
  capabilities: {
    predict: true,
    predict_proba: false,
    decision_function: false,
  },
};

/** A CAPABLE fitted model: the random-forest classifier. */
const RF_TRAINED = {
  ...SVR_TRAINED,
  model_id: "tm-rf",
  name: "random_forest",
  task: "classification",
  capabilities: {
    predict: true,
    predict_proba: true,
    decision_function: false,
  },
};

const PREDICT_ANSWER = {
  mode: "sync",
  model_id: "tm-svr",
  n_rows: 24,
  predictions: Array.from({ length: 24 }, (_, i) => i * 0.5),
  evaluation: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockReset().mockResolvedValue(DATASET);
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  mlMocks.predict.mockReset().mockResolvedValue(PREDICT_ANSWER);
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Open Evaluate with the given registry armed, selecting one model. */
async function openEvaluateWith(
  registry: readonly unknown[],
  selectId: string,
): Promise<void> {
  mlMocks.trained.mockReset().mockResolvedValue({ models: registry });
  mlMocks.trainedView.mockReset().mockImplementation(async (id: string) => {
    const found = registry.find(
      (m) => (m as { model_id: string }).model_id === id,
    );
    return found ?? registry[0];
  });
  await renderAtStage("Select Dataset");
  await waitFor(() => {
    expect(datasetsMocks.list).toHaveBeenCalled();
  });
  await userEvent.click(screen.getAllByText(DATASET.name)[0]!);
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
  await userEvent.selectOptions(modelSelect, selectId);
  await waitFor(() => {
    expect(mlMocks.trainedView).toHaveBeenCalledWith(selectId);
  });
}

describe("the predict_proba capability gate (part30 Phase 3)", () => {
  it("defaults prediction-only: the toggle starts unchecked for a capable model", async () => {
    await openEvaluateWith([RF_TRAINED], "tm-rf");
    const box = screen.getByRole("checkbox", { name: "predict_proba" }) as HTMLInputElement;
    // §3.3 — prediction-only is the default, even when capable
    expect(box.checked).toBe(false);
    expect(box).toBeEnabled();
  });

  it("an incapable model renders the toggle disabled + cleared with the localized explanation", async () => {
    await openEvaluateWith([SVR_TRAINED], "tm-svr");
    const box = screen.getByRole("checkbox", { name: "predict_proba" }) as HTMLInputElement;
    expect(box.checked).toBe(false);
    expect(box).toBeDisabled();
    // the explanation names the reason honestly (the fitted model
    // does not expose predict_proba — the backend would refuse)
    expect(
      screen.getByText(en.mlEvaluate.probabilityUnavailableNote),
    ).toBeInTheDocument();
    // the capable-model explanation is absent
    expect(
      screen.queryByText(fa.mlEvaluate.probabilityUnavailableNote),
    ).not.toBeInTheDocument();
  });

  it("never submits predictProba true for the incapable model — the GUI does not knowingly submit an invalid request", async () => {
    await openEvaluateWith([SVR_TRAINED], "tm-svr");
    await userEvent.click(
      screen.getByRole("button", { name: en.mlEvaluate.predictButton }),
    );
    await waitFor(() => {
      expect(mlMocks.predict).toHaveBeenCalledTimes(1);
    });
    expect(mlMocks.predict).toHaveBeenCalledWith({
      modelId: "tm-svr",
      datasetId: "ds-1",
      predictProba: false,
    });
  });

  it("the capable model's toggle flips and the request carries the user's choice", async () => {
    await openEvaluateWith([RF_TRAINED], "tm-rf");
    const box = screen.getByRole("checkbox", { name: "predict_proba" }) as HTMLInputElement;
    await userEvent.click(box);
    expect(box.checked).toBe(true);
    await userEvent.click(
      screen.getByRole("button", { name: en.mlEvaluate.predictButton }),
    );
    await waitFor(() => {
      expect(mlMocks.predict).toHaveBeenCalledTimes(1);
    });
    expect(mlMocks.predict).toHaveBeenCalledWith({
      modelId: "tm-rf",
      datasetId: "ds-1",
      predictProba: true,
    });
  });

  it("switching from the incapable model to the capable one re-enables the cleared control", async () => {
    await openEvaluateWith([SVR_TRAINED, RF_TRAINED], "tm-svr");
    const box = screen.getByRole("checkbox", { name: "predict_proba" }) as HTMLInputElement;
    expect(box).toBeDisabled();
    expect(box.checked).toBe(false);

    // switch to the capable model exactly the way a user does
    const modelSelect = screen.getByLabelText(
      en.mlEvaluate.modelSelectLabel,
    ) as HTMLSelectElement;
    await userEvent.selectOptions(modelSelect, "tm-rf");
    await waitFor(() => {
      expect(mlMocks.trainedView).toHaveBeenCalledWith("tm-rf");
    });
    const boxAfter = await waitFor(() => {
      const b = screen.getByRole("checkbox", { name: "predict_proba" }) as HTMLInputElement;
      expect(b).toBeEnabled();
      return b;
    });
    expect(boxAfter.checked).toBe(false);
    // the incapable explanation is gone
    expect(
      screen.queryByText(en.mlEvaluate.probabilityUnavailableNote),
    ).not.toBeInTheDocument();
  });

  it("the Persian lane: the explanation renders from the fa dictionary with the Latin token standing", async () => {
    // the runtime-switch lane (the live-locale contract): arm in
    // English, then flip the store — the explanation follows live
    await openEvaluateWith([SVR_TRAINED], "tm-svr");
    expect(
      screen.getByText(en.mlEvaluate.probabilityUnavailableNote),
    ).toBeInTheDocument();
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    await waitFor(() => {
      expect(
        screen.getByText(fa.mlEvaluate.probabilityUnavailableNote),
      ).toBeInTheDocument();
    });
    // the machine token stays Latin inside the Persian prose
    expect(fa.mlEvaluate.probabilityUnavailableNote).toContain(
      "predict_proba",
    );
    expect(
      screen.queryByText(en.mlEvaluate.probabilityUnavailableNote),
    ).not.toBeInTheDocument();
  });
});
