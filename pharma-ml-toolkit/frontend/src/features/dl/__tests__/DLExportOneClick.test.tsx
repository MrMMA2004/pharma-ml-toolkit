import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { gotoStage, renderAtStage } from "./dlStageNav";

import type { DatasetView } from "@/services/datasets/client";
import { en } from "@/services/i18n";

/**
 * r734 (part31 §4.8) — the Deep Learning page's export lane closes the
 * split-flow defect the prompt named: the old handleExport registered
 * the table artifact and STOPPED, leaving the actual save to a second
 * manual Download click (the ML page already had the one-click
 * contract).  This suite pins the repaired flow against the REAL page
 * DOM: the ONE "Export the predictions" click registers the artifact
 * AND immediately drives the verified save lane (``saveArtifact``),
 * the saved outcome line renders, the digest status renders, the retry
 * Download button stays armed, and a cancelled save dialog resolves
 * NEUTRAL (the cancelled line, the artifact still registered, the
 * retry button live -- never an error state).
 *
 * Services are mocked at the network boundary only (the raw REST
 * post lane included -- the export route is the one place the page
 * rides it directly); the page, its state machine and the DOM are the
 * real ones, and the REAL parseArtifactView narrows the export answer
 * exactly as in production.
 */

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn(), view: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list, view: datasetsMocks.view },
}));

const dlMocks = vi.hoisted(() => ({
  networks: vi.fn(),
  train: vi.fn(),
}));
vi.mock("@/services/dl/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/dl/client")>();
  return {
    ...actual,
    dlApi: {
      ...actual.dlApi,
      networks: dlMocks.networks,
      train: dlMocks.train,
    },
  };
});

const predictMocks = vi.hoisted(() => ({ predict: vi.fn() }));
vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    mlApi: { ...actual.mlApi, predict: predictMocks.predict },
  };
});

// the train job completes IMMEDIATELY (the relay's own completed-view
// effect fires jobsApi.result -> handleTrainResult -> trainedModel)
const JOB_VIEW = {
  job_id: "job-1",
  operation: "dl.train",
  state: "COMPLETED",
  progress: 100,
  stage: "done",
  error: null,
  result_ready: true,
};
vi.mock("@/hooks/useJobTracking", () => ({
  useJob: () => ({
    snapshot: { view: JOB_VIEW },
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

// the REAL parseArtifactView rides the page (the export answer is
// narrowed exactly as in production); only the download lane is faked
const artifactsMocks = vi.hoisted(() => ({ download: vi.fn() }));
vi.mock("@/services/artifacts/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/artifacts/client")>();
  return {
    ...actual,
    artifactsApi: {
      ...actual.artifactsApi,
      download: artifactsMocks.download,
    },
  };
});

// the shared save lane: jsdom has no createObjectURL / Tauri host, so
// the real lane would throw before the outcome line renders -- the
// immediate saveArtifact is the contract under test here
const saveLaneMocks = vi.hoisted(() => ({
  saveArtifact: vi.fn(),
  saveDownloadedBlob: vi.fn(),
}));
vi.mock("@/services/artifacts/download", () => ({
  saveArtifact: saveLaneMocks.saveArtifact,
  saveDownloadedBlob: saveLaneMocks.saveDownloadedBlob,
}));

// the export route is the page's ONE direct raw-REST call -- the post
// lane is stubbed at the module boundary
const apiMocks = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock("@/services/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/client")>();
  return {
    ...actual,
    api: { ...actual.api, post: apiMocks.post },
  };
});

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: () => <div data-testid="plotly-stub" />,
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
  name: "torch-fixture.csv",
  source_filename: "torch-fixture.csv",
  size_bytes: 512,
  shape: [24, 3],
  columns: ["x1", "x2"],
  target: "y",
  task: "classification",
  n_features: 2,
  feature_names: ["x1", "x2"],
  classes: [0, 1],
  class_counts: { "0": 12, "1": 12 },
  dropped_columns: ["id"],
  categorical_columns: ["x1", "x2"],
  summary: {},
  created_at: "2026-12-21T00:00:00Z",
};

const NETWORK_CATALOG = {
  networks: [
    {
      network: "deep_mlp_classifier",
      class: "DeepMLPClassifier",
      module: "pharmaml.ml.neural",
      task: "classification",
      engine: "torch",
      defaults: { epochs: 120 },
      train_url: "/api/v1/dl/train",
    },
  ],
};

/** The train job's result -- the DLModelView the relay parses. */
const TRAINED_MODEL = {
  model_id: "tm-1",
  name: "deep_mlp_classifier",
  task: "classification",
  dataset_id: "ds-1",
  target: "y",
  features: ["x1", "x2"],
  n_train_rows: 20,
  best_params: {},
  cv_scores: [1.0, 1.0],
  cv_mean: 1.0,
  cv_std: 0.0,
  fit_seconds: 0.02,
  created_at: "2026-12-21T00:00:00Z",
  engine: "torch",
  predict_url: "/api/v1/dl/tm-1/predict",
  training: null,
};

/** The sync predict answer arming the LAST predictions block. */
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

/** The table-artifact route's own answer (the raw wire shape the page
 * narrows through the REAL parseArtifactView). */
const EXPORT_WIRE = {
  artifact: {
    artifact_id: "art-dl-export-1",
    kind: "table",
    filename: "dl-predictions.csv",
    content_type: "text/csv",
    size_bytes: 4321,
    sha256: "ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12",
    created_at: "2026-12-21T00:00:00Z",
    meta: { workflow: "deep-learning" },
    provenance: {},
    download_url: "/api/v1/artifacts/art-dl-export-1/download",
  },
};

/** The immediate-save lane's own answer (SavedArtifact). */
const SAVED_ANSWER = {
  saved: true,
  channel: "browser-anchor",
  filename: "dl-predictions.csv",
  path: null,
  size_bytes: 4321,
  sha256: "ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12",
  actual_sha256: "ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12",
  digest_verified: true,
  read_back_verified: null,
  cancelled: false,
};

/** The cancelled-dialog outcome -- the NEUTRAL resolution. */
const CANCELLED_ANSWER = {
  saved: false,
  channel: "browser-anchor",
  filename: "dl-predictions.csv",
  path: null,
  size_bytes: null,
  sha256: null,
  actual_sha256: null,
  digest_verified: null,
  read_back_verified: null,
  cancelled: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockReset().mockResolvedValue(DATASET);
  dlMocks.networks.mockReset().mockResolvedValue(NETWORK_CATALOG);
  dlMocks.train.mockReset().mockResolvedValue({
    mode: "job",
    job: { ...JOB_VIEW },
  });
  predictMocks.predict.mockReset().mockResolvedValue(PREDICT_ANSWER);
  jobsMocks.result.mockReset().mockResolvedValue({
    result: { model: TRAINED_MODEL, tune: null },
  });
  apiMocks.post.mockReset().mockResolvedValue(EXPORT_WIRE);
  saveLaneMocks.saveArtifact.mockReset().mockResolvedValue(SAVED_ANSWER);
  saveLaneMocks.saveDownloadedBlob.mockReset().mockResolvedValue(undefined);
  artifactsMocks.download.mockReset().mockResolvedValue({
    blob: new Blob(["x"], { type: "text/csv" }),
    filename: "dl-predictions.csv",
    digest_verified: true,
    actual_sha256: "ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12",
    content_type: "text/csv",
    artifact_id: "art-dl-export-1",
  });
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
});

/** Arm the export exactly the way a user does: select the dataset,
 * select the architecture, train (the job completes through the
 * relay), run the predict (the LAST predictions block), then walk to
 * the Save Checkpoint / Export stage. */
async function openSaveArmed(): Promise<void> {
  await renderAtStage("Select Dataset");
  await waitFor(() => {
    expect(datasetsMocks.list).toHaveBeenCalled();
  });
  await userEvent.click(screen.getByText(DATASET.name));
  await waitFor(() => {
    expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
  });
  await gotoStage("Select Architecture");
  await waitFor(() => {
    expect(screen.getAllByText("deep_mlp_classifier").length).toBeGreaterThan(0);
  });
  await userEvent.click(screen.getByText("deep_mlp_classifier"));
  await gotoStage("Train");
  const trainButton = await screen.findByRole("button", {
    name: en.dlTrain.trainButton,
  });
  await userEvent.click(trainButton);
  await waitFor(() => {
    expect(dlMocks.train).toHaveBeenCalled();
  });
  // the train job completes through the relay -> trainedModel stands
  await waitFor(() => {
    expect(jobsMocks.result).toHaveBeenCalledWith("job-1");
  });
  await gotoStage("Evaluate — Inspect Predictions");
  const predictButton = await screen.findByRole("button", {
    name: en.dlEvaluate.predictButton,
  });
  await waitFor(() => {
    expect(predictButton).toBeEnabled();
  });
  await userEvent.click(predictButton);
  await waitFor(() => {
    expect(predictMocks.predict).toHaveBeenCalled();
  });
  await gotoStage("Save Checkpoint / Export");
  await screen.findByRole("button", { name: en.dlSaveCheckpoint.exportButton });
}

describe("the DL export one-click flow (r734 part31 §4.8)", () => {
  it("ONE click registers the artifact AND immediately saves it through the verified lane", async () => {
    await openSaveArmed();

    await userEvent.click(
      screen.getByRole("button", { name: en.dlSaveCheckpoint.exportButton }),
    );

    // the registration call rode the raw post lane
    await waitFor(() => {
      expect(apiMocks.post).toHaveBeenCalledWith(
        "/api/v1/visualization/table",
        expect.objectContaining({ filename: "dl-predictions", format: "csv" }),
      );
    });
    // the IMMEDIATE save fired with the parsed artifact's identity
    await waitFor(() => {
      expect(saveLaneMocks.saveArtifact).toHaveBeenCalledTimes(1);
    });
    expect(saveLaneMocks.saveArtifact).toHaveBeenCalledWith({
      artifact_id: "art-dl-export-1",
      filename: "dl-predictions.csv",
      sha256: "ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12",
    });
    // the saved outcome line renders from the dictionary template
    await waitFor(() => {
      expect(
        screen.getByText(/saved dl-predictions\.csv · 4321 bytes via the browser-anchor lane/),
      ).toBeInTheDocument();
    });
    // the digest-verified status line renders (the one-click telemetry)
    expect(
      screen.getByText(/digest verified: ab12cd34ef56ab12…/),
    ).toBeInTheDocument();
    // the retry Download button stays armed (the artifact line stands)
    expect(
      screen.getByRole("button", { name: /dl-predictions\.csv/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/art-dl-export-1/),
    ).toBeInTheDocument();
  });

  it("a cancelled save dialog resolves NEUTRAL: the cancelled line, the artifact registered, the retry button live", async () => {
    saveLaneMocks.saveArtifact.mockReset().mockResolvedValue(CANCELLED_ANSWER);
    await openSaveArmed();

    await userEvent.click(
      screen.getByRole("button", { name: en.dlSaveCheckpoint.exportButton }),
    );

    // the save WAS attempted (one click, one attempt)
    await waitFor(() => {
      expect(saveLaneMocks.saveArtifact).toHaveBeenCalledTimes(1);
    });
    // the cancelled line renders -- never an error banner
    await waitFor(() => {
      expect(
        screen.getByText(en.dlSaveCheckpoint.saveCancelledLine),
      ).toBeInTheDocument();
    });
    // no digest status stands for a cancelled save (the neutral state)
    expect(
      screen.queryByText(/digest verified/),
    ).not.toBeInTheDocument();
    // the artifact stays registered with its retry button
    expect(
      screen.getByRole("button", { name: /dl-predictions\.csv/ }),
    ).toBeInTheDocument();
    // the retry click rides the verified download lane
    await userEvent.click(
      screen.getByRole("button", { name: /dl-predictions\.csv/ }),
    );
    await waitFor(() => {
      expect(artifactsMocks.download).toHaveBeenCalledWith("art-dl-export-1");
    });
    await waitFor(() => {
      expect(saveLaneMocks.saveDownloadedBlob).toHaveBeenCalled();
    });
    // the retry's own digest status line replaces the neutral state
    await waitFor(() => {
      expect(
        screen.getByText(/digest verified: ab12cd34ef56ab12…/),
      ).toBeInTheDocument();
    });
  });
});
