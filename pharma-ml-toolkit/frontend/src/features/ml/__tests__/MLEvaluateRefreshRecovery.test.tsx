import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * r762 — the Evaluate lane's refresh-recovery contract (the reported
 * defect: after an app refresh the user selects a previously-trained
 * model in Evaluate and the Inspect Predictions button stays dead,
 * because the dataset pairing — selectedId — is lost with the page
 * state and nothing restores it).
 *
 * The contract this suite pins:
 *
 * - selecting a trained model whose view carries its own dataset_id
 *   RESTORES the dataset pairing (the id + the view, set directly —
 *   never through selectDataset, which would wipe the model selection
 *   the very call just armed), so Inspect Predictions re-enables and
 *   the request rides the restored dataset;
 * - when the pairing restore itself fails (the dataset evicted
 *   mid-session), the request still rides the view's own dataset_id
 *   — the belt-and-braces fallback, never a silent no-op while a
 *   pairing is recoverable from the view;
 * - when NO pairing is recoverable (the imported-bundle shape:
 *   dataset_id null by design), the button stays honestly disabled
 *   with the muted guidance note naming where the pairing comes from
 *   — never the silent dead button the report named.
 *
 * Services are mocked at the network boundary only; the page, its
 * state machine, the shell and the DOM are the real ones.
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
  name: "refresh-fixture.csv",
  source_filename: "refresh-fixture.csv",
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

/** A trained model whose view carries the dataset pairing. */
const PAIRED_TRAINED = {
  model_id: "tm-paired",
  name: "ridge",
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

/** The imported-bundle shape: dataset_id null by design. */
const UNPAIRED_TRAINED = {
  ...PAIRED_TRAINED,
  model_id: "tm-imported",
  name: "imported_ridge",
  dataset_id: null,
};

const PREDICT_ANSWER = {
  mode: "sync",
  model_id: "tm-paired",
  n_rows: 24,
  predictions: Array.from({ length: 24 }, (_, i) => i * 0.5),
  evaluation: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockReset().mockResolvedValue(DATASET);
  mlMocks.trained.mockReset().mockResolvedValue({
    models: [PAIRED_TRAINED],
  });
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  mlMocks.trainedView.mockReset().mockImplementation(async (id: string) =>
    id === "tm-imported" ? UNPAIRED_TRAINED : PAIRED_TRAINED,
  );
  mlMocks.predict.mockReset().mockResolvedValue(PREDICT_ANSWER);
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/**
 * Open Evaluate the way the refreshed user does: WITHOUT any dataset
 * selection (the refresh wiped the page state), straight to the model
 * select, then select the given model.
 */
async function openEvaluateAndSelectModel(selectId: string): Promise<void> {
  await renderAtStage("Select Dataset");
  await waitFor(() => {
    expect(datasetsMocks.list).toHaveBeenCalled();
  });
  // NOTE: no dataset row is clicked — this is the refresh state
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

describe("the Evaluate lane's refresh-recovery (r762)", () => {
  it("selecting a trained model restores the dataset pairing from the view — Inspect re-enables and rides the restored dataset", async () => {
    await openEvaluateAndSelectModel("tm-paired");

    // the restore fired: the model's own dataset view was fetched and
    // the pairing landed (selectedId) — the button is live again
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
    });
    const button = await waitFor(() => {
      const b = screen.getByRole("button", {
        name: en.mlEvaluate.predictButton,
      });
      expect(b).toBeEnabled();
      return b;
    });

    await userEvent.click(button);
    await waitFor(() => {
      expect(mlMocks.predict).toHaveBeenCalledTimes(1);
    });
    // the request rides the RESTORED pairing, never a silent no-op
    expect(mlMocks.predict).toHaveBeenCalledWith({
      modelId: "tm-paired",
      datasetId: "ds-1",
      predictProba: false,
    });
  });

  it("when the pairing restore fails (the dataset evicted), the belt-and-braces fallback still rides the view's own dataset_id", async () => {
    // the restore's dataset view fetch fails honestly — the evicted
    // mid-session case; selectedId stays null
    datasetsMocks.view.mockReset().mockRejectedValue(new Error("404: dataset gone"));
    await openEvaluateAndSelectModel("tm-paired");

    // the view still carries the recoverable pairing, so the button
    // arms through the fallback (selectedId ?? the view's dataset_id)
    const button = await waitFor(() => {
      const b = screen.getByRole("button", {
        name: en.mlEvaluate.predictButton,
      });
      expect(b).toBeEnabled();
      return b;
    });
    await userEvent.click(button);
    await waitFor(() => {
      expect(mlMocks.predict).toHaveBeenCalledTimes(1);
    });
    // never a silent no-op while a pairing is recoverable from the view
    expect(mlMocks.predict).toHaveBeenCalledWith({
      modelId: "tm-paired",
      datasetId: "ds-1",
      predictProba: false,
    });
  });

  it("an unpaired view (the imported bundle) keeps the button honestly disabled with the muted guidance note — never the silent dead button", async () => {
    mlMocks.trained.mockReset().mockResolvedValue({
      models: [UNPAIRED_TRAINED],
    });
    await openEvaluateAndSelectModel("tm-imported");

    const button = await waitFor(() => {
      const b = screen.getByRole("button", {
        name: en.mlEvaluate.predictButton,
      });
      expect(b).toBeDisabled();
      return b;
    });
    expect(button).toBeDisabled();
    // the muted note tells the user exactly where the pairing comes
    // from (the selectDatasetFirstNote pattern, like the existing
    // probabilityUnavailableNote)
    expect(
      await screen.findByText(en.mlEvaluate.selectDatasetFirstNote),
    ).toBeInTheDocument();
    // and no request ever fires — the disabled control is the gate
    expect(mlMocks.predict).not.toHaveBeenCalled();
  });
});
