import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * r762 — the Model registry card's import + apply lanes.
 *
 * The two new user flows over the real backend routes:
 *
 *   the import lane — the file input + the Import button over
 *                   `POST /api/v1/ml/import` (multipart): the
 *                   imported model's name/task/features count in the
 *                   status line, the sklearn version caution as its
 *                   own VISIBLE line (never silently dropped, never
 *                   an error — a version-skewed import is still an
 *                   import), the registry listing refreshing so the
 *                   row lands without a manual refresh, and the
 *                   route's typed 422s surfacing verbatim;
 *
 *   the apply lane  — the expanded record's own row: the dataset
 *                   select over the registry's own dataset listing +
 *                   the Predict button riding the SAME predict lane
 *                   the Evaluate stage uses, answered with the
 *                   bounded summary (the row count + the first few
 *                   predictions) — never the full table.
 *
 * The services are mocked at the module boundary only; the component,
 * its state machines, and the DOM are the real ones.
 */

const mlMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  trained: vi.fn(),
  trainedView: vi.fn(),
  evictTrained: vi.fn(),
  exportTrained: vi.fn(),
  importBundle: vi.fn(),
  predict: vi.fn(),
  multiresponsePredict: vi.fn(),
}));
vi.mock("@/services/ml/client", () => ({
  mlApi: {
    catalog: mlMocks.catalog,
    trained: mlMocks.trained,
    trainedView: mlMocks.trainedView,
    evictTrained: mlMocks.evictTrained,
    exportTrained: mlMocks.exportTrained,
    importBundle: mlMocks.importBundle,
    predict: mlMocks.predict,
    multiresponsePredict: mlMocks.multiresponsePredict,
  },
}));
const downloadMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: { download: downloadMock, list: vi.fn(async () => []) },
}));
const datasetsMocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list },
}));
const dlMocks = vi.hoisted(() => ({
  gnnPredict: vi.fn(),
  cnnPredict: vi.fn(),
  autoencoderEncode: vi.fn(),
  mpnnPredict: vi.fn(),
}));
vi.mock("@/services/dl/client", async () => {
  const actual = await vi.importActual<typeof import("@/services/dl/client")>(
    "@/services/dl/client",
  );
  return {
    ...actual,
    dlApi: {
      ...actual.dlApi,
      gnnPredict: dlMocks.gnnPredict,
      cnnPredict: dlMocks.cnnPredict,
      autoencoderEncode: dlMocks.autoencoderEncode,
      mpnnPredict: dlMocks.mpnnPredict,
    },
  };
});

import { ModelRegistry } from "@/components/registry/ModelRegistry";
import type { TrainedModelView } from "@/services/ml/client";
import type { DatasetView } from "@/services/datasets/client";
import { ApiError } from "@/services/api/client";
import { en } from "@/services/i18n";

const CATALOG = [
  {
    name: "logistic_regression",
    task: "classification",
    available: true,
    requires: null,
    notes: "the linear baseline",
    probability: "native",
    params: {},
  },
];

const TRAINED: TrainedModelView[] = [
  {
    model_id: "mdl-20250601-0001",
    name: "logistic_regression",
    task: "classification",
    dataset_id: "ds-20250601-0001",
    target: "activity",
    features: ["molwt", "logp", "tpsa"],
    n_train_rows: 96,
    best_params: { C: 1.0 },
    cv_scores: [0.9, 0.89],
    cv_mean: 0.895,
    cv_std: 0.02,
    fit_seconds: 0.19,
    created_at: "2025-06-01T10:00:03+00:00",
  },
];

const DATASET: DatasetView = {
  dataset_id: "ds-20250601-0001",
  name: "activity-fixture.csv",
  source_filename: "activity-fixture.csv",
  size_bytes: 512,
  shape: [96, 4],
  columns: ["molwt", "logp", "tpsa", "activity"],
  target: "activity",
  task: "classification",
  n_features: 3,
  feature_names: ["molwt", "logp", "tpsa"],
  classes: [0, 1],
  class_counts: { "0": 48, "1": 48 },
  dropped_columns: [],
  categorical_columns: [],
  summary: {},
  created_at: "2026-11-28T00:00:00Z",
};

const MULTI_MODEL: TrainedModelView = {
  ...TRAINED[0]!,
  model_id: "mresp-20270101-0001",
  name: "multiresponse-ridge",
  task: "multiresponse-regression",
  dataset_id: null,
  target: "y1|y2",
  features: ["x1", "x2", "x3"],
};

const MULTI_DATASET: DatasetView = {
  ...DATASET,
  dataset_id: "ds-multi-20270101-0001",
  name: "two-target-batch.csv",
  source_filename: "two-target-batch.csv",
  columns: ["x1", "x2", "x3", "y1", "y2"],
  target: "y1",
  task: "regression",
  n_features: 3,
  feature_names: ["x1", "x2", "x3"],
  classes: [],
  class_counts: {},
};

/** The r762 import answer — the route's own shape, verbatim. */
function importAnswer(overrides?: {
  readonly versionWarning?: string | null;
  readonly datasetId?: string | null;
}) {
  return {
    imported: true,
    model: {
      ...TRAINED[0]!,
      model_id: "mdl-imported-0001",
      name: "imported_ridge",
      task: "regression",
      dataset_id: overrides?.datasetId ?? null,
      n_train_rows: 0,
      fit_seconds: 0.0,
    },
    bundle: {
      name: "imported_ridge",
      task: "regression",
      features: ["molwt", "logp", "tpsa"],
      target: "y",
      best_params: { alpha: 1.0 },
      metrics: { rmse: 0.4 },
      pharmaml_version: "1.2.240",
      sklearn_version: "1.5.0",
      trained_at: "2026-12-01T00:00:00Z",
      feature_ranges: true,
      feature_distributions: false,
      size_bytes: 1837,
    },
    version_warning:
      overrides?.versionWarning === undefined
        ? "trained with sklearn 1.5.0, runtime is 1.4.2 — re-validate predictions before drawing conclusions"
        : overrides.versionWarning,
    remaining: 3,
  };
}

beforeEach(() => {
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [...CATALOG] });
  mlMocks.trained.mockReset().mockResolvedValue({ models: [...TRAINED] });
  mlMocks.trainedView.mockReset().mockResolvedValue(TRAINED[0]);
  mlMocks.evictTrained.mockReset();
  mlMocks.exportTrained.mockReset();
  mlMocks.importBundle.mockReset();
  mlMocks.predict.mockReset();
  mlMocks.multiresponsePredict.mockReset();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  dlMocks.gnnPredict.mockReset();
  dlMocks.cnnPredict.mockReset();
  dlMocks.autoencoderEncode.mockReset();
  dlMocks.mpnnPredict.mockReset();
  downloadMock.mockReset();
  vi.stubGlobal(
    "URL",
    Object.assign(URL, {
      createObjectURL: vi.fn(() => "blob:registry-import"),
      revokeObjectURL: vi.fn(),
    }),
  );
});

describe("the import model bundle lane (r762)", () => {
  it("imports a bundle: the status line names the imported model, the version caution renders visibly, the listing refreshes", async () => {
    mlMocks.importBundle.mockResolvedValue(importAnswer());
    render(<ModelRegistry />);

    await waitFor(() => {
      expect(screen.getByText("1 / 16")).toBeTruthy();
    });

    // the file rides the input; the explicit Import button is the action
    const fileInput = screen.getByLabelText(
      en.modelRegistry.importFileAria,
    ) as HTMLInputElement;
    const bundle = new File([new Uint8Array([1, 2, 3])], "ridge.joblib", {
      type: "application/octet-stream",
    });
    await userEvent.upload(fileInput, bundle);
    expect(fileInput.files?.[0]?.name).toBe("ridge.joblib");

    await userEvent.click(
      screen.getByRole("button", { name: en.modelRegistry.importButton }),
    );

    // the multipart lane fired with the picked file
    await waitFor(() => {
      expect(mlMocks.importBundle).toHaveBeenCalledTimes(1);
    });
    expect(mlMocks.importBundle.mock.calls[0]![0]).toBeInstanceOf(File);
    expect(mlMocks.importBundle.mock.calls[0]![0].name).toBe("ridge.joblib");

    // the status line names the imported model + task + feature count
    await waitFor(() => {
      expect(
        screen.getByText(
          "imported imported_ridge — task regression · 3 features · registered in the session's trained registry",
        ),
      ).toBeTruthy();
    });
    expect(screen.getByText("model_family: tabular")).toBeInTheDocument();
    // the version caution renders as its own VISIBLE line, verbatim
    expect(
      screen.getByText(/trained with sklearn 1\.5\.0, runtime is 1\.4\.2/),
    ).toBeTruthy();
    // the registry listing refreshed through the import round
    await waitFor(() => {
      expect(mlMocks.trained).toHaveBeenCalledTimes(2);
    });
  });

  it("a matching version imports with NO caution line (null stays null — never a fabricated warning)", async () => {
    mlMocks.importBundle.mockResolvedValue(importAnswer({ versionWarning: null }));
    render(<ModelRegistry />);
    await waitFor(() => {
      expect(screen.getByText("1 / 16")).toBeTruthy();
    });

    const fileInput = screen.getByLabelText(
      en.modelRegistry.importFileAria,
    ) as HTMLInputElement;
    await userEvent.upload(fileInput, new File(["x"], "model.pkl"));
    await userEvent.click(
      screen.getByRole("button", { name: en.modelRegistry.importButton }),
    );

    await waitFor(() => {
      expect(mlMocks.importBundle).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(screen.getByText(/imported imported_ridge/)).toBeTruthy();
    });
    // the caution line is absent — null means agreement
    expect(
      screen.queryByText(/version caution/),
    ).not.toBeInTheDocument();
  });

  it("the route's typed 422 surfaces verbatim through the error banner", async () => {
    // the non-PharmaML-bundle refusal class (the accept attribute keeps
    // the wrong-suffix class out of the picker — that 422 stays the
    // direct-API lane's own)
    mlMocks.importBundle.mockRejectedValue(
      new ApiError(422, {
        detail:
          "the uploaded model bundle is not a PharmaML bundle — re-save the model with pharmaml.ml.persistence.save_model",
      }),
    );
    render(<ModelRegistry />);
    await waitFor(() => {
      expect(screen.getByText("1 / 16")).toBeTruthy();
    });

    const fileInput = screen.getByLabelText(
      en.modelRegistry.importFileAria,
    ) as HTMLInputElement;
    await userEvent.upload(fileInput, new File(["x"], "model.pkl"));
    await userEvent.click(
      screen.getByRole("button", { name: en.modelRegistry.importButton }),
    );

    // the route's own refusal words surface verbatim — never the bare
    // "API 422" that would swallow the typed detail
    await waitFor(() => {
      expect(
        screen.getByText(/not a PharmaML bundle — re-save the model/),
      ).toBeTruthy();
    });
    // no status line landed (the import failed)
    expect(screen.queryByText(/imported imported_ridge/)).not.toBeInTheDocument();
  });
});

describe("specialized DL import/apply lanes", () => {
  it("applies an imported GNN through its graph endpoint, never the tabular route", async () => {
    const graphModel = {
      ...TRAINED[0]!,
      model_id: "mdl-imported-graph",
      name: "portable_gnn",
      task: "classification",
      dataset_id: "",
      features: [],
      model_family: "graph",
    };
    mlMocks.trained.mockResolvedValue({ models: [graphModel] });
    mlMocks.trainedView.mockResolvedValue(graphModel);
    dlMocks.gnnPredict.mockResolvedValue({
      model_id: graphModel.model_id,
      n_graphs: 1,
      predictions: [1],
      classes: [0, 1],
      probabilities: [[0.1, 0.9]],
    });
    render(<ModelRegistry variant="reuse" />);
    await waitFor(() => {
      expect(screen.getByText("1 / 16")).toBeTruthy();
    });
    const table = await screen.findByLabelText("Trained models");
    await userEvent.click(
      within(table).getByLabelText("trained model mdl-imported-graph"),
    );

    const input = await screen.findByLabelText("new graph batch JSON");
    // trued r785: userEvent's keyboard syntax reads { } as key
    // descriptors, so the JSON batch rides a plain change event
    fireEvent.change(input, {
      target: { value: '{"graphs":[{"x":[[1,0],[0,1]],"edge_index":[[0,1],[1,0]]}]}' },
    });
    await userEvent.click(
      screen.getByRole("button", { name: en.modelRegistry.applyPredictButton }),
    );

    await waitFor(() => {
      expect(dlMocks.gnnPredict).toHaveBeenCalledWith({
        modelId: graphModel.model_id,
        graphs: [{ x: [[1, 0], [0, 1]], edge_index: [[0, 1], [1, 0]] }],
        probabilities: true,
      });
    });
    expect(mlMocks.predict).not.toHaveBeenCalled();
    expect(await screen.findByText(/"n_graphs": 1/)).toBeTruthy();
  });

  it("keeps the family label and save action visible in the DL reuse registry", async () => {
    const graphModel = {
      ...TRAINED[0]!,
      model_id: "mdl-imported-graph",
      model_family: "graph",
      features: [],
    };
    mlMocks.trained.mockResolvedValue({ models: [graphModel] });
    mlMocks.trainedView.mockResolvedValue(graphModel);
    render(<ModelRegistry variant="reuse" />);
    await waitFor(() => {
      expect(screen.getByText("1 / 16")).toBeTruthy();
    });
    expect(
      screen.getByRole("columnheader", { name: en.modelRegistry.headerActions }),
    ).toBeInTheDocument();
    const row = within(await screen.findByLabelText("Trained models")).getByLabelText(
      "trained model mdl-imported-graph",
    );
    await userEvent.click(row);
    expect(await screen.findByText("graph")).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: en.modelRegistry.exportAriaTemplate.replace("{0}", "logistic_regression"),
      }),
    ).toBeInTheDocument();
  });
});

describe("the apply-to-dataset lane (r762)", () => {
  it("predicts the row's model over the picked dataset through the same predict lane, bounded summary in the answer", async () => {
    mlMocks.predict.mockResolvedValue({
      mode: "sync",
      model_id: "mdl-20250601-0001",
      n_rows: 96,
      predictions: [0.1, 0.9, 0.4, 0.7, 0.3, 0.55],
      evaluation: null,
    });
    render(<ModelRegistry />);
    await waitFor(() => {
      expect(screen.getByText("1 / 16")).toBeTruthy();
    });

    // the apply lane rides the EXPANDED record row — open it
    // trued r785: the registry renders two tables (catalog + trained)
    // — the apply lane rides the TRAINED table's own aria label
    const trainedTable = await screen.findByLabelText("Trained models");
    const row = within(trainedTable).getByLabelText(
      "trained model mdl-20250601-0001",
    );
    await userEvent.click(row);
    await waitFor(() => {
      expect(mlMocks.trainedView).toHaveBeenCalledWith("mdl-20250601-0001");
    });

    // the dataset select over the registry's own listing
    const datasetSelect = (await screen.findByLabelText(
      en.modelRegistry.applyDatasetLabel,
    )) as HTMLSelectElement;
    await userEvent.selectOptions(
      datasetSelect,
      "ds-20250601-0001",
    );

    await userEvent.click(
      screen.getByRole("button", { name: en.modelRegistry.applyPredictButton }),
    );

    await waitFor(() => {
      expect(mlMocks.predict).toHaveBeenCalledTimes(1);
    });
    // the same predict lane the Evaluate stage rides — no new contract
    expect(mlMocks.predict).toHaveBeenCalledWith({
      modelId: "mdl-20250601-0001",
      datasetId: "ds-20250601-0001",
      predictProba: false,
    });
    // the bounded summary: the row count + the first few predictions
    await waitFor(() => {
      expect(
        screen.getByText(/96 rows predicted — first 5: /),
      ).toBeTruthy();
    });
    expect(screen.getByText(/0\.1, 0\.9, 0\.4, 0\.7, 0\.3/)).toBeTruthy();
  });

  it("the predict refusal surfaces verbatim through the lane's error banner — never a fabricated summary", async () => {
    mlMocks.predict.mockRejectedValue(
      new ApiError(422, {
        detail:
          "the dataset's feature columns do not match the model's training features",
      }),
    );
    render(<ModelRegistry />);
    await waitFor(() => {
      expect(screen.getByText("1 / 16")).toBeTruthy();
    });

    const trainedTable = await screen.findByLabelText("Trained models");
    const row = within(trainedTable).getByLabelText(
      "trained model mdl-20250601-0001",
    );
    await userEvent.click(row);
    const datasetSelect = (await screen.findByLabelText(
      en.modelRegistry.applyDatasetLabel,
    )) as HTMLSelectElement;
    await userEvent.selectOptions(datasetSelect, "ds-20250601-0001");
    await userEvent.click(
      screen.getByRole("button", { name: en.modelRegistry.applyPredictButton }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(/do not match the model's training features/),
      ).toBeTruthy();
    });
    expect(screen.queryByText(/rows predicted/)).not.toBeInTheDocument();
  });

  it("does not route specialized DL models through the generic tabular predictor", async () => {
    const graphModel: TrainedModelView = {
      ...TRAINED[0]!,
      model_id: "mdl-graph-specialist-0001",
      name: "graph-classifier",
      task: "gnn-classification",
      features: ["x1", "x2", "x3"],
    };
    mlMocks.trained.mockResolvedValue({ models: [graphModel] });
    mlMocks.trainedView.mockResolvedValue(graphModel);
    render(<ModelRegistry variant="reuse" />);
    await waitFor(() => {
      expect(screen.getByText("1 / 16")).toBeTruthy();
    });
    const trainedTable = await screen.findByLabelText("Trained models");
    await userEvent.click(
      within(trainedTable).getByLabelText(
        "trained model mdl-graph-specialist-0001",
      ),
    );
    const predictButton = await screen.findByRole("button", {
      name: en.modelRegistry.applyPredictButton,
    });
    expect(predictButton).toBeDisabled();
    expect(
      screen.getByText(en.modelRegistry.applyUnsupportedNote),
    ).toBeTruthy();
    expect(mlMocks.predict).not.toHaveBeenCalled();
    expect(mlMocks.multiresponsePredict).not.toHaveBeenCalled();
  });

  it.each([
    ["sequence_cnn_regression", "regression"],
    ["dmpnn_molecular_regressor", "regression"],
  ] as const)(
    "keeps the dedicated %s model out of generic tabular Apply",
    async (name, task) => {
      const specialist: TrainedModelView = {
        ...TRAINED[0]!,
        model_id: `mdl-specialist-${name}`,
        name,
        task,
        dataset_id: null,
        features: [],
      };
      mlMocks.trained.mockResolvedValue({ models: [specialist] });
      mlMocks.trainedView.mockResolvedValue(specialist);

      render(<ModelRegistry variant="reuse" />);
      const trainedTable = await screen.findByLabelText("Trained models");
      await userEvent.click(
        await within(trainedTable).findByLabelText(
          `trained model mdl-specialist-${name}`,
        ),
      );

      const predictButton = await screen.findByRole("button", {
        name: en.modelRegistry.applyPredictButton,
      });
      expect(predictButton).toBeDisabled();
      expect(
        screen.getByText(en.modelRegistry.applyUnsupportedNote),
      ).toBeTruthy();
      expect(mlMocks.predict).not.toHaveBeenCalled();
      expect(mlMocks.multiresponsePredict).not.toHaveBeenCalled();
    },
  );

  it("reuses a stored multi-response model through its native dataset prediction route", async () => {
    mlMocks.trained.mockResolvedValue({ models: [...TRAINED, MULTI_MODEL] });
    mlMocks.trainedView.mockResolvedValue(MULTI_MODEL);
    datasetsMocks.list.mockResolvedValue({
      datasets: [DATASET, MULTI_DATASET],
    });
    mlMocks.multiresponsePredict.mockResolvedValue({
      model_id: MULTI_MODEL.model_id,
      target_names: ["y1", "y2"],
      target_units: { y1: "mg/L", y2: "logP" },
      predictions: [{ y1: 1.25, y2: -0.75 }, { y1: 1.4, y2: -0.6 }],
      n_rows: 2,
      note: "predictions preserve target order and original units",
    });

    render(<ModelRegistry />);
    await waitFor(() => {
      expect(screen.getByText("2 / 16")).toBeTruthy();
    });

    const trainedTable = await screen.findByLabelText("Trained models");
    await userEvent.click(
      within(trainedTable).getByLabelText(
        "trained model mresp-20270101-0001",
      ),
    );

    const datasetSelect = (await screen.findByLabelText(
      en.modelRegistry.applyDatasetLabel,
    )) as HTMLSelectElement;
    await userEvent.selectOptions(
      datasetSelect,
      "ds-multi-20270101-0001",
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.modelRegistry.applyPredictButton }),
    );

    await waitFor(() => {
      expect(mlMocks.multiresponsePredict).toHaveBeenCalledWith({
        model_id: "mresp-20270101-0001",
        dataset_id: "ds-multi-20270101-0001",
      });
    });
    expect(mlMocks.predict).not.toHaveBeenCalled();
    expect(
      screen.getByText(
        "2 rows × 2 targets predicted — first row: y1: 1.25, y2: -0.75",
      ),
    ).toBeTruthy();
    expect(screen.getByText(/POST \/api\/v1\/multiresponse\/predict/)).toBeTruthy();
  });
});
