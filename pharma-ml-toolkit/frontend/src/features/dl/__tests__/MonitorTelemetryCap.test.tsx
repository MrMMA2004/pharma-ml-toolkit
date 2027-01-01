import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fmtN } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * r762 (task 3-f2) — the Monitor lane's telemetry cap, pinned at the
 * component level.
 *
 * The per-epoch `training.metrics` envelopes accumulate into the
 * loss-curve state array; the render reads the tail (the stats line's
 * epoch counter + the latest row) and the chart re-renders per
 * envelope, so the UNCAPPED append was pure O(epochs) growth with an
 * ever-larger re-render per epoch — the freeze class after a long
 * train job. The r762 fix caps the array to the last 400 points: 401
 * envelopes must present as 400 points seen while the LAST epoch stays
 * live in the stats line (the tail, never the head).
 *
 * Services are mocked at the network boundary only (the train answer
 * carries a RUNNING job view so the Monitor lane's running branch
 * stands); the page, the REAL payload parser, the state machine, and
 * the DOM are the real ones. The WS bus is the captured-listener
 * pattern (the PkpdFit suite's own harness).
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

vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    mlApi: { ...actual.mlApi, predict: vi.fn() },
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

// the captured-listener WS bus: the Monitor effect registers its
// telemetry listener here and the test emits envelopes onto it
const streamState = vi.hoisted(() => ({
  listeners: [] as ((envelope: unknown) => void)[],
}));
vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: (listener: (envelope: unknown) => void) => {
      streamState.listeners.push(listener);
      return () => undefined;
    },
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

vi.mock("@/components/demo/DemoDataSection", () => ({
  DemoDataSection: () => <section aria-label="demo data stub" />,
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
  created_at: "2026-11-28T00:00:00Z",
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

/** The train answer's job view — the running job the Monitor lane
 *  rides (the job-tracking snapshot itself stays null, so the run
 *  card stands at its honest pending line). */
const RUNNING_JOB = {
  job_id: "job-r762-dl-cap",
  operation: "dl.train",
  category: "deep-learning",
  state: "RUNNING",
  progress: 5,
  stage: "queued",
  error: null,
  created_at: "2026-11-28T00:00:00Z",
  configuration: {},
  result_ready: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockReset().mockResolvedValue(DATASET);
  dlMocks.networks.mockReset().mockResolvedValue(NETWORK_CATALOG);
  dlMocks.train.mockReset().mockResolvedValue({
    mode: "job",
    job: RUNNING_JOB,
  });
  jobsMocks.result.mockReset();
  streamState.listeners = [];
  window.localStorage.clear();
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the Monitor lane's r762 telemetry cap", () => {
  it("caps the loss-curve points at the last 400 — 401 training.metrics envelopes present as 400 epochs seen with the last epoch live", async () => {
    // the full user drive — the dataset row, the network row, the
    // Train click (the route answers with the running job view), then
    // the Monitor stage where the telemetry subscription stands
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
    await userEvent.click(
      screen.getByRole("button", { name: "Train the network" }),
    );
    await waitFor(() => {
      expect(dlMocks.train).toHaveBeenCalledTimes(1);
    });
    // the telemetry subscription is armed on the train job id (the
    // Monitor effect registers once the id lands in state)
    await waitFor(() => {
      expect(streamState.listeners.length).toBeGreaterThan(0);
    });

    await gotoStage("Monitor");
    // the running branch stands — the no-telemetry note until the
    // envelopes land
    expect(
      await screen.findByText(en.dlMonitor.noTelemetryNote),
    ).toBeInTheDocument();

    // 401 real per-epoch envelopes arrive over the bus — one past the
    // 400-point window the loss curve plots
    await act(async () => {
      for (let epoch = 1; epoch <= 401; epoch += 1) {
        for (const listener of [...streamState.listeners]) {
          listener({
            job_id: RUNNING_JOB.job_id,
            event_type: "training.metrics",
            payload: {
              epoch,
              epochs: 500,
              train_loss: 0.9,
              val_loss: 0.8,
              best_val: 0.5,
              stale: 0,
            },
          });
        }
      }
    });

    // the stats line reads the CAPPED window (400 epochs seen, never
    // 401) while the LAST epoch stays live in the slots — the head
    // (epoch 1) fell out of the window silently
    const line = await screen.findByText(/epochs seen/);
    const text = (line.textContent ?? "").replace(/\s+/g, " ").trim();
    expect(text).toBe(
      fmtN(en.dlMonitor.statsTemplate, ["400", "401", "500", "0.5000", "0"]),
    );
    // the telemetry table rides the same capped window (400 rows)
    const rows = screen
      .getAllByRole("row")
      .filter((row) => /401\/500/.test(row.textContent ?? ""));
    expect(rows).toHaveLength(1);
  });
});
