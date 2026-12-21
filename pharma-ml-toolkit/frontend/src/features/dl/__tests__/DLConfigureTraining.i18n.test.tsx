import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (round r503 of the thirty-rounds firing — the DL
 * page-body's Configure Training lane, the Deep Learning workspace
 * continuing) — the lane rides the live locale through the new
 * ``dlConfigureTraining`` branch: the three SuggestedValueInput
 * label/explanation pairs (Epochs, Batch size, Learning rate), the
 * four knob labels (weight decay, patience, the validation split,
 * the random seed), the device selector's explanation with its
 * measuring pending note, and the closing training note. The
 * `device` label itself is the request's own token vocabulary and
 * stays machine (page-local); the machine tokens (`patience`,
 * `device_used`, `device`, torch, NumPy) stay Latin inside the
 * Persian prose. The compute capability report rides a
 * never-resolving promise so the honest PENDING note stands
 * deterministically. Services are mocked at the network boundary
 * only; the page, its subcomponents, their state machines, and the
 * DOM are the real ones.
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

// the capability-report boundary: only the fetch is faked — a
// promise that never settles keeps the report PENDING so the honest
// pending note rides deterministically
const systemMocks = vi.hoisted(() => ({ computeDevices: vi.fn() }));
vi.mock("@/services/system/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/system/client")>();
  return {
    ...actual,
    systemApi: {
      ...actual.systemApi,
      computeDevices: systemMocks.computeDevices,
    },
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

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockReset().mockResolvedValue(DATASET);
  dlMocks.networks.mockReset().mockResolvedValue(NETWORK_CATALOG);
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  systemMocks.computeDevices
    .mockReset()
    .mockImplementation(() => new Promise<never>(() => undefined));
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Open the Configure Training stage with the fixture dataset
 * selected first (the row click at the Select Dataset stage drives
 * the selection exactly the way a user does). */
async function openConfigureTraining(): Promise<void> {
  await renderAtStage("Select Dataset");
  await waitFor(() => {
    expect(datasetsMocks.list).toHaveBeenCalled();
  });
  await userEvent.click(screen.getByText(DATASET.name));
  await waitFor(() => {
    expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
  });
  await gotoStage("Configure Training");
  await waitFor(() => {
    expect(screen.getByText(en.dlConfigureTraining.epochsLabel)).toBeInTheDocument();
  });
}

describe("the DL Configure Training lane under the live locale (phase 6 round r503)", () => {
  it("renders the knob chrome from the dictionary with the machine values standing", async () => {
    await openConfigureTraining();
    // the three SuggestedValueInput labels + explanations ride the
    // branch (the English values are the pre-flight literals verbatim)
    const labelExplanations = [
      [en.dlConfigureTraining.epochsLabel, /Full training passes over the dataset; more epochs fit longer/],
      [en.dlConfigureTraining.batchSizeLabel, /Samples per optimization step; larger batches smooth/],
      [en.dlConfigureTraining.learningRateLabel, /The optimizer's step size; too high diverges/],
    ] as const;
    for (const [label, explanation] of labelExplanations) {
      expect(screen.getByText(label)).toBeInTheDocument();
      expect(screen.getByText(explanation)).toBeInTheDocument();
    }
    // the four knob labels ride the branch
    for (const label of [
      en.dlConfigureTraining.weightDecayLabel,
      en.dlConfigureTraining.patienceLabel,
      en.dlConfigureTraining.valSplitLabel,
      en.dlConfigureTraining.seedLabel,
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    // the machine VALUES stand in the inputs (never localized)
    expect(screen.getByLabelText("Epochs")).toHaveValue("40");
    expect(screen.getByLabelText("Batch size")).toHaveValue("32");
    expect(screen.getByLabelText("Learning rate")).toHaveValue("0.001");
    // the closing training note rides the branch
    expect(
      screen.getByText(en.dlConfigureTraining.trainingNote),
    ).toBeInTheDocument();
  });

  it("the device pending note stands while the capability measurement never lands; the offered tokens stay machine", async () => {
    await openConfigureTraining();
    // the explanation rides the branch with the `device` key token
    const explanation = screen.getByText(/The torch device the train request asks for/);
    expect(explanation.textContent ?? "").toContain("`device`");
    // the honest PENDING note rides the branch (the report never
    // landed — the compute fetch was faked to never settle)
    expect(
      screen.getByText(en.dlConfigureTraining.devicePendingNote),
    ).toBeInTheDocument();
    // the device label itself stays machine (page-local)
    expect(screen.getByText("device")).toBeInTheDocument();
    // the offered option tokens stay machine — auto and cpu only,
    // cuda is never offered unverified
    const select = screen.getByLabelText("device");
    expect(within(select).getByRole("option", { name: "auto" })).toBeInTheDocument();
    expect(within(select).getByRole("option", { name: "cpu" })).toBeInTheDocument();
    expect(
      within(select).queryByRole("option", { name: "cuda" }),
    ).not.toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine values survive, the tokens stay Latin", async () => {
    await openConfigureTraining();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });

    // the document-level language follows
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the labels + knobs re-render from the LIVE dictionary
    for (const label of [
      fa.dlConfigureTraining.epochsLabel,
      fa.dlConfigureTraining.patienceLabel,
      fa.dlConfigureTraining.weightDecayLabel,
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    // the machine VALUES survive in the inputs (never localized)
    expect(screen.getByLabelText(fa.dlConfigureTraining.epochsLabel)).toHaveValue("40");
    expect(screen.getByLabelText(fa.dlConfigureTraining.learningRateLabel)).toHaveValue("0.001");
    // the device label stays machine; the pending note follows
    expect(screen.getByText("device")).toBeInTheDocument();
    expect(
      screen.getByText(fa.dlConfigureTraining.devicePendingNote),
    ).toBeInTheDocument();
    // the closing note follows with the machine tokens Latin
    const note = screen.getByText(/کنترل‌هایِ خودِ حلقهٔ Adamِ دسته‌کوچک/);
    for (const token of ["`patience`", "`device_used`", "torch", "NumPy"]) {
      expect(note.textContent ?? "").toContain(token);
    }
    expect(
      screen.queryByText(en.dlConfigureTraining.trainingNote),
    ).not.toBeInTheDocument();
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    // the stage nav itself rides the flight-4 stage vocabulary, so
    // the Persian-labeled button opens the stage
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: "6 · پیکربندیِ آموزش" }),
    );
    await waitFor(() => {
      expect(
        screen.getByText(fa.dlConfigureTraining.epochsLabel),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByText(en.dlConfigureTraining.epochsLabel),
    ).not.toBeInTheDocument();
    // the machine device label never localized
    expect(screen.getByText("device")).toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.dlConfigureTraining).sort()).toEqual(
      Object.keys(en.dlConfigureTraining).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    expect(en.dlConfigureTraining.devicePendingNote).toBe(
      "measuring the host's compute capability…",
    );
    expect(en.dlConfigureTraining.patienceLabel).toBe(
      "patience (early stopping)",
    );
    expect(en.dlConfigureTraining.trainingNote).toContain(
      "the train answer reports the device ACTUALLY used",
    );

    // the machine tokens stay Latin inside the Persian prose
    for (const token of ["torch", "`device`", "cuda"]) {
      expect(fa.dlConfigureTraining.deviceExplanation).toContain(token);
    }
    for (const token of ["`patience`", "`device_used`", "torch", "NumPy"]) {
      expect(fa.dlConfigureTraining.trainingNote).toContain(token);
    }

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.dlConfigureTraining)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
