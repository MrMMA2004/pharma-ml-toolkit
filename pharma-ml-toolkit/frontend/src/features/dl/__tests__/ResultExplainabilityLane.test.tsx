import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { gotoStage, renderAtStage } from "./dlStageNav";
import type { JobView } from "@/services/jobs/types";

/**
 * part26 R15 — the DL train result card's "Explainability & plots"
 * lane as a complete component-level user flow over the full DLPage:
 *
 *   the tabular train   — job mode, the result relayed through the
 *                         job tracker (the model card + training
 *                         summary render, then the lane under them);
 *   the explainer       — the honest SHAP refusal for a torch network
 *                         (never a tree family; the refusal names
 *                         what the engine DOES cover and the GNN
 *                         lane's own explainability card), and the
 *                         request is never fired;
 *   the gallery         — the loss-curve chart family over the run's
 *                         OWN per-epoch history (the final answer's
 *                         training bundle, the same points the
 *                         Monitor stream carried), real trace payloads
 *                         at the PlotlyFigure boundary; an answer
 *                         with no training bundle draws NO chart and
 *                         says so.
 *
 * Services are mocked at the network boundary only (the
 * EvaluateStageCharts convention); the component, its state machine,
 * and the REAL runtime parsers (parseDLTuneResult / parseDLModelView
 * / parseDLTrainingSummary — the actual module functions) run the
 * real code.
 */

const jobState = vi.hoisted(() => {
  const state: {
    snapshots: Record<string, { view: Record<string, unknown> } | null>;
    cancels: string[];
  } = { snapshots: {}, cancels: [] };
  return state;
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: (jobId: string | null) => ({
    snapshot: jobId === null ? null : jobState.snapshots[jobId] ?? null,
    cancel: jobId === null
      ? vi.fn()
      : vi.fn(async () => {
          jobState.cancels.push(jobId);
        }),
    refresh: vi.fn(),
  }),
}));

const dlMocks = vi.hoisted(() => ({
  networks: vi.fn(),
  train: vi.fn(),
}));
vi.mock("@/services/dl/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/dl/client")>();
  return {
    ...actual,
    dlApi: {
      networks: dlMocks.networks,
      train: dlMocks.train,
      gnnTrain: vi.fn(),
      gnnPredict: vi.fn(),
      cnnTrain: vi.fn(),
      cnnPredict: vi.fn(),
      autoencoderTrain: vi.fn(),
      autoencoderEncode: vi.fn(),
      lossCurveFigure: vi.fn(),
      saveCheckpoint: vi.fn(),
    },
  };
});

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn(), view: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list, view: datasetsMocks.view },
}));

const jobsMocks = vi.hoisted(() => ({ result: vi.fn() }));
vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: jobsMocks.result },
}));

const mlMocks = vi.hoisted(() => ({ predict: vi.fn(), explain: vi.fn() }));
vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    mlApi: { ...actual.mlApi, predict: mlMocks.predict, explain: mlMocks.explain },
  };
});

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

const plotlyState = vi.hoisted(() => ({
  figures: new Map<
    string,
    { readonly data: readonly Record<string, unknown>[] }
  >(),
}));

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: {
    readonly data: readonly Record<string, unknown>[];
    readonly ariaLabel: string;
  }) => {
    plotlyState.figures.set(props.ariaLabel, { data: [...props.data] });
    return (
      <div data-testid="plotly-stub" data-aria-label={props.ariaLabel} />
    );
  },
}));

const CATALOG = {
  networks: [
    {
      network: "deep_mlp_classifier",
      class: "DeepMLPClassifier",
      module: "pharmaml.ml.neural",
      task: "classification",
      engine: "torch",
      defaults: { hidden_layers: [64, 32], epochs: 40, batch_size: 32 },
      train_url: "/api/v1/dl/train",
    },
  ],
  predict_url: "/api/v1/ml/predict",
  note: "predictions for a DL-trained model run through the single session prediction path",
  gnn: {
    convs: [],
    pools: [],
    defaults: {},
    train_url: "/api/v1/dl/gnn-train",
    predict_url: "/api/v1/dl/gnn-predict",
    note: "",
  },
};

/** The tabular train answer's model view with the §2.3 training bundle. */
function dlTrainResult(withTraining: boolean): Record<string, unknown> {
  return {
    model: {
      model_id: "mdl-dlr15000001",
      name: "deep_mlp_classifier",
      task: "classification",
      dataset_id: "ds-binary",
      target: "y",
      features: ["x1", "x2"],
      n_train_rows: 24,
      best_params: { network: "deep_mlp_classifier" },
      cv_scores: null,
      cv_mean: null,
      cv_std: null,
      fit_seconds: 1.25,
      created_at: "2026-12-05T00:00:00Z",
      engine: "torch",
      predict_url: "/api/v1/ml/predict",
      ...(withTraining
        ? {
            training: {
              optimizer: "Adam",
              loss_function: "CrossEntropyLoss",
              device_requested: "auto",
              device_used: "cpu",
              epochs_requested: 3,
              epochs_run: 3,
              n_parameters: 2521,
              early_stopping: {
                patience: 10,
                stopped_early: false,
                stopped_at_epoch: null,
                best_val_loss: 0.61,
              },
              history: [
                { epoch: 1, train_loss: 0.9, val_loss: 0.8 },
                { epoch: 2, train_loss: 0.7, val_loss: 0.61 },
                { epoch: 3, train_loss: 0.6, val_loss: 0.65 },
              ],
            },
          }
        : {}),
    },
  };
}

function completedJobView(jobId: string): JobView {
  return {
    job_id: jobId,
    operation: "dl.train",
    category: "deep-learning",
    state: "COMPLETED",
    progress: 100,
    stage: "done",
    error: null,
    created_at: "2026-12-05T00:00:00Z",
    started_at: "2026-12-05T00:00:01Z",
    finished_at: "2026-12-05T00:00:04Z",
    configuration: {},
    result_ready: true,
  } as unknown as JobView;
}

beforeEach(() => {
  vi.clearAllMocks();
  jobState.snapshots = {};
  jobState.cancels = [];
  plotlyState.figures.clear();
  dlMocks.networks.mockResolvedValue(CATALOG);
  datasetsMocks.list.mockResolvedValue({
    datasets: [
      {
        dataset_id: "ds-binary",
        name: "binary.csv",
        shape: [24, 3],
        target: "y",
        task: "classification",
        created_at: "2026-12-05T00:00:00Z",
      },
    ],
  });
  datasetsMocks.view.mockResolvedValue({
    dataset_id: "ds-binary",
    name: "binary.csv",
    source_filename: "binary.csv",
    size_bytes: 256,
    shape: [24, 3],
    columns: ["x1", "x2", "y"],
    target: "y",
    task: "classification",
    n_features: 2,
    feature_names: ["x1", "x2"],
    classes: [0, 1],
    class_counts: { 0: 12, 1: 12 },
    dropped_columns: [],
    categorical_columns: [],
    summary: {},
    created_at: "2026-12-05T00:00:00Z",
  });
  dlMocks.train.mockResolvedValue({
    mode: "job",
    job: completedJobView("job-dl-r15"),
  });
  jobState.snapshots["job-dl-r15"] = {
    view: completedJobView("job-dl-r15") as unknown as Record<string, unknown>,
  };
  jobsMocks.result.mockResolvedValue({ result: dlTrainResult(true) });
});

async function driveToCompletedTrain() {
  const user = userEvent.setup();
  await renderAtStage("Select Dataset");
  await waitFor(() => {
    expect(screen.getByText("binary.csv")).toBeInTheDocument();
  });
  await user.click(screen.getByText("binary.csv"));
  await gotoStage("Select Architecture");
  await waitFor(() => {
    expect(screen.getByText("deep_mlp_classifier")).toBeInTheDocument();
  });
  await user.click(screen.getByText("deep_mlp_classifier"));
  await gotoStage("Train");
  const trainButton = await screen.findByText("Train the network");
  await user.click(trainButton);
  const lane = await screen.findByTestId("result-explainability");
  return { user, lane };
}

describe("part26 R15 — the DL train result card's explainability & plots lane", () => {
  it("refuses the SHAP lane honestly for a torch network and charts the run's own loss history", async () => {
    const { lane } = await driveToCompletedTrain();

    // the explainer: the honest refusal — never a doomed request
    const refusal = within(lane).getByText(
      /is not one of the families the SHAP explainer covers/,
    );
    expect(refusal.textContent).toContain("deep_mlp_classifier");
    expect(refusal.textContent).toContain("shap.TreeExplainer");
    expect(refusal.textContent).toContain("random forest");
    // the deep models' own explain lane is named
    expect(refusal.textContent).toContain("/api/v1/dl/gnn-explain");
    expect(mlMocks.explain).not.toHaveBeenCalled();

    // the gallery: the loss-curve family over the run's OWN history —
    // the shared LossCurveChart over the final answer's training
    // bundle (train + validation series, the run's real points)
    const lossLabel =
      "the completed run's train and validation loss per epoch (the training history)";
    const figure = plotlyState.figures.get(lossLabel);
    expect(figure).toBeDefined();
    const train = figure!.data.find((t) => t["name"] === "train loss")!;
    expect(train["x"]).toEqual([1, 2, 3]);
    expect(train["y"]).toEqual([0.9, 0.7, 0.6]);
    const val = figure!.data.find((t) => t["name"] === "validation loss")!;
    expect(val["x"]).toEqual([1, 2, 3]);
    expect(val["y"]).toEqual([0.8, 0.61, 0.65]);
    expect(
      within(lane).getByText(/Loss curves — the run's own per-epoch history/),
    ).toBeInTheDocument();
    expect(within(lane).getByText(/3 epochs/)).toBeInTheDocument();

    // the honest scope notes: no CV scores by design, the diagnostic
    // families ride the Evaluate stage's prediction pass
    expect(within(lane).getByText(/no CV in this path/)).toBeInTheDocument();
    expect(
      within(lane).getByText(/ride the Evaluate stage's prediction pass/),
    ).toBeInTheDocument();
  });

  it("draws no loss curve when the train answer carries no training bundle", async () => {
    jobsMocks.result.mockResolvedValue({
      result: dlTrainResult(false),
    });
    const { lane } = await driveToCompletedTrain();
    expect(
      within(lane).getByText(/No training bundle in this train answer/),
    ).toBeInTheDocument();
    expect(
      Array.from(plotlyState.figures.keys()).some((label) =>
        label.startsWith("the completed run's train and validation loss"),
      ),
    ).toBe(false);
    // the explainer refusal still renders (the model family decides,
    // never the training bundle's presence)
    expect(
      within(lane).getByText(
        /is not one of the families the SHAP explainer covers/,
      ),
    ).toBeInTheDocument();
    expect(mlMocks.explain).not.toHaveBeenCalled();
  });
});
