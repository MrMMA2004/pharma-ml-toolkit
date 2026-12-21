import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (round r507 of the thirty-rounds firing — the DL
 * page-body's Monitor lane, the Deep Learning workspace continuing) —
 * the lane rides the live locale through the new ``dlMonitor``
 * branch: the empty-state pointer (train first), the two legend
 * entries, the live stats line as a four-slot template (the machine
 * epoch/loss/stale values ride the slots), the telemetry table's five
 * chrome headers, the no-telemetry note, and the closing reading
 * note.
 *
 * Every VALUE — the epoch counters, the losses, the stale counts —
 * stays machine. The English values are the pre-flight literals
 * verbatim; the Persian is a real translation (the machine token
 * `training.metrics` stays Latin inside the Persian prose).
 *
 * Services are mocked at the network boundary only (the train answer
 * carries a RUNNING job view so the running branch stands); the
 * page, its subcomponents, their state machines, and the DOM are
 * the real ones.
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
 * rides (the job-tracking snapshot itself stays null, so the run
 * card stands at its honest pending line). */
const RUNNING_JOB = {
  job_id: "job-r507-monitor",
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
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the DL Monitor lane under the live locale (phase 6 round r507)", () => {
  it("renders the empty-state pointer at rest (no train job yet) with the closing note", async () => {
    await renderAtStage("Monitor");
    await waitFor(() => {
      expect(screen.getByText(en.dlMonitor.emptyState)).toBeInTheDocument();
    });

    // the empty-state pointer carries the machine token Latin
    const pointer = screen.getByText(/Train above first — the Monitor accumulates/);
    expect(pointer.textContent ?? "").toContain("`training.metrics`");

    // the running branch is DOWN (no job — the legend, the stats
    // line, and the telemetry table are all absent)
    expect(screen.queryByText(en.dlMonitor.legendTrainLoss)).not.toBeInTheDocument();
    expect(screen.queryByText(en.dlMonitor.noTelemetryNote)).not.toBeInTheDocument();

    // the closing reading note rides the branch
    const note = screen.getByText(/Falling train loss with a flattening validation loss/);
    expect(note.textContent ?? "").toContain("`training.metrics`");
    expect(note.textContent ?? "").toContain("—");
  });

  it("the running branch: a fired train job flips the lane — the empty-state pointer is gone, the legend + the no-telemetry note stand", async () => {
    // the full user drive — the dataset row, the network row, the
    // Train click (the route answers with the running job view)
    dlMocks.train.mockResolvedValue({ mode: "job", job: RUNNING_JOB });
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
      screen.getByRole("button", { name: en.dlTrain.trainButton }),
    );
    // the run card stands at its honest pending line (the snapshot
    // is null — the job IS running, never a fabricated state)
    await waitFor(() => {
      expect(screen.getByText("Tracking job…")).toBeInTheDocument();
    });

    await gotoStage("Monitor");

    // the empty-state pointer is GONE — the running branch stands
    expect(screen.queryByText(en.dlMonitor.emptyState)).not.toBeInTheDocument();

    // the two legend entries ride the branch (the machine-styled
    // colour dashes carry no text)
    expect(screen.getByText(en.dlMonitor.legendTrainLoss)).toBeInTheDocument();
    expect(screen.getByText(en.dlMonitor.legendValLoss)).toBeInTheDocument();

    // no telemetry envelope ever landed on the mocked WS bus — the
    // honest no-telemetry note stands (the table stays down with it)
    expect(screen.getByText(en.dlMonitor.noTelemetryNote)).toBeInTheDocument();
    expect(
      screen.queryByRole("columnheader", { name: en.dlMonitor.headerEpoch }),
    ).not.toBeInTheDocument();

    // the closing note keeps standing through the flip
    expect(screen.getByText(en.dlMonitor.monitorNote)).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the pointer and the note follow, the token stays Latin", async () => {
    await renderAtStage("Monitor");
    await waitFor(() => {
      expect(screen.getByText(en.dlMonitor.emptyState)).toBeInTheDocument();
    });

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });

    // the document-level language follows
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the empty-state pointer re-renders from the LIVE dictionary
    // with the machine token staying Latin
    const pointer = screen.getByText(/اول بالا را آموزش بدهید — پایشگر پوشه‌هایِ/);
    expect(pointer.textContent ?? "").toContain("`training.metrics`");
    expect(
      screen.queryByText(en.dlMonitor.emptyState),
    ).not.toBeInTheDocument();

    // the closing note follows with the token staying Latin
    const note = screen.getByText(/زیانِ آموزشِ سقوط‌کننده با زیانِ اعتبارسنجیِ تخت‌شونده/);
    expect(note.textContent ?? "").toContain("`training.metrics`");
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    // the stage nav itself rides the flight-4 stage vocabulary, so
    // the Persian-labeled button opens the stage
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: "8 · پایش" }),
    );
    await waitFor(() => {
      expect(screen.getByText(fa.dlMonitor.emptyState)).toBeInTheDocument();
    });
    expect(
      screen.queryByText(en.dlMonitor.emptyState),
    ).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.dlMonitor).sort()).toEqual(
      Object.keys(en.dlMonitor).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    expect(en.dlMonitor.statsTemplate).toBe(
      "{0} epochs seen · epoch {1}/{2} · best validation loss {3} · {4} stale (the early-stop counter)",
    );
    expect(en.dlMonitor.noTelemetryNote).toBe(
      "No telemetry envelopes yet — the per-epoch metrics arrive on the WS bus as the epochs complete.",
    );
    expect(en.dlMonitor.headerStale).toBe("stale");

    // the machine tokens stay Latin inside the Persian prose
    for (const key of ["emptyState", "monitorNote"] as const) {
      expect(fa.dlMonitor[key]).toContain("`training.metrics`");
    }

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.dlMonitor)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
