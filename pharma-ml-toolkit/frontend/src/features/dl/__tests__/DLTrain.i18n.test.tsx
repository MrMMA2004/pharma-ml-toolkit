import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (round r505 of the thirty-rounds firing — the DL
 * page-body's Train lane, the Deep Learning workspace continuing) —
 * the lane rides the live locale through the new ``dlTrain`` branch:
 * the tune toggle's label with its DL-1 badge, the search block's
 * label, the tune policy note, the trials table's three chrome
 * headers, the objective note, the Train button with its busy label,
 * the selection line's template, and the closing job-mode note.
 *
 * Every VALUE stays machine — the tune summary verdict line is the
 * study's own machine report rendered verbatim; the n_trials/
 * sampler/seed labels and the option tokens tpe/random stay machine
 * (page-local). The English values are the pre-flight literals
 * verbatim; the Persian is a real translation (the machine tokens —
 * POST /api/v1/dl/train, `tune: true`, `fit(X, y, on_epoch=…)`,
 * accuracy / R² — stay Latin inside the Persian prose).
 *
 * Services are mocked at the network boundary only; the page, its
 * subcomponents, their state machines, and the DOM are the real
 * ones.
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

/** Open the Train stage with the fixture dataset AND network selected
 * (the two row clicks drive the selections exactly the way a user
 * does — the selection line only stands with an entry picked). */
async function openTrainWithSelection(): Promise<void> {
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
  await waitFor(() => {
    expect(
      screen.getByRole("button", { name: en.dlTrain.trainButton }),
    ).toBeInTheDocument();
  });
}

describe("the DL Train lane under the live locale (phase 6 round r505)", () => {
  it("renders the lane's chrome from the dictionary with the machine state standing", async () => {
    await openTrainWithSelection();

    // the toggle's label + the DL-1 badge ride the branch (the
    // English values are the pre-flight literals verbatim)
    expect(screen.getByText(en.dlTrain.tuneToggleLabel)).toBeInTheDocument();
    expect(screen.getByText(en.dlTrain.tuneBadge)).toBeInTheDocument();
    // the machine aria-label stands (page-local)
    expect(
      screen.getByRole("checkbox", { name: "arm the hyperparameter search" }),
    ).toBeInTheDocument();

    // the selection line rides the template with the machine values
    // in the slots (the network id and the dataset name)
    const selection = screen.getByText(/deep_mlp_classifier on torch-fixture\.csv/);
    expect(selection.textContent ?? "").toContain("· job mode");

    // the Train button rides the branch (armed — both selections made)
    const button = screen.getByRole("button", { name: en.dlTrain.trainButton });
    expect(button).toBeEnabled();

    // the closing job-mode note rides the branch
    expect(screen.getByText(en.dlTrain.trainNote)).toBeInTheDocument();

    // the tune block is DOWN at rest (the toggle un-checked)
    expect(
      screen.queryByText(en.dlTrain.searchBlockLabel),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(en.dlTrain.tuneNote)).not.toBeInTheDocument();
  });

  it("the tune-toggle flip: the search block appears with its badge label, the note, and the machine controls", async () => {
    await openTrainWithSelection();

    // the flip — the checkbox click arms the search lane
    await userEvent.click(
      screen.getByRole("checkbox", { name: "arm the hyperparameter search" }),
    );

    // the search block's label + the tune note appear from the branch
    expect(screen.getByText(en.dlTrain.searchBlockLabel)).toBeInTheDocument();
    const note = screen.getByText(/`POST \/api\/v1\/dl\/train` with `tune: true`/);
    expect(note.textContent ?? "").toContain("accuracy / R²");

    // the machine controls stand (page-local labels, never chrome)
    expect(screen.getByText("n_trials")).toBeInTheDocument();
    expect(screen.getByText("sampler")).toBeInTheDocument();
    expect(screen.getByText("seed")).toBeInTheDocument();
    // (a number input — jest-dom parses its value as a number)
    expect(screen.getByLabelText("n_trials")).toHaveValue(12);
    const sampler = screen.getByLabelText("the tune sampler");
    expect(within(sampler).getByRole("option", { name: "tpe" })).toBeInTheDocument();
    expect(within(sampler).getByRole("option", { name: "random" })).toBeInTheDocument();

    // the search block textarea carries the machine JSON sample
    const block = screen.getByLabelText("the tune search block") as HTMLTextAreaElement;
    expect(block.value).toContain('"learning_rate"');
    expect(block.value).toContain('"hidden_layers"');

    // the Train button keeps its dictionary label through the flip
    expect(
      screen.getByRole("button", { name: en.dlTrain.trainButton }),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine values survive, the tokens stay Latin", async () => {
    await openTrainWithSelection();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });

    // the document-level language follows
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the toggle's label + badge re-render from the LIVE dictionary
    // (TPE/Random stays Latin inside the Persian badge)
    expect(screen.getByText(fa.dlTrain.tuneToggleLabel)).toBeInTheDocument();
    expect(screen.getByText(fa.dlTrain.tuneBadge)).toBeInTheDocument();
    expect(fa.dlTrain.tuneBadge).toContain("TPE/Random");

    // the Train button follows
    expect(
      screen.getByRole("button", { name: fa.dlTrain.trainButton }),
    ).toBeInTheDocument();

    // the selection line follows with the machine values surviving
    // in the slots (the network id and the dataset name)
    const selection = screen.getByText(/deep_mlp_classifier رویِ torch-fixture\.csv/);
    expect(selection.textContent ?? "").toContain("حالتِ کار");

    // the closing note follows with the machine tokens staying Latin
    const note = screen.getByText(/مسیرِ آموزش با `POST \/api\/v1\/dl\/train`/);
    expect(note.textContent ?? "").toContain("`fit(X, y, on_epoch=…)`");
    expect(
      screen.queryByText(en.dlTrain.trainNote),
    ).not.toBeInTheDocument();
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    // the stage nav itself rides the flight-4 stage vocabulary, so
    // the Persian-labeled button opens the stage (the exact name —
    // the Configure Training button also carries آموزش)
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: "7 · آموزش" }),
    );
    await waitFor(() => {
      expect(screen.getByText(fa.dlTrain.tuneToggleLabel)).toBeInTheDocument();
    });
    expect(
      screen.queryByText(en.dlTrain.tuneToggleLabel),
    ).not.toBeInTheDocument();
    expect(screen.getByText(fa.dlTrain.tuneBadge)).toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.dlTrain).sort()).toEqual(
      Object.keys(en.dlTrain).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    expect(en.dlTrain.trainButton).toBe("Train the network");
    expect(en.dlTrain.submittingLabel).toBe("Submitting…");
    expect(en.dlTrain.selectionTemplate).toBe("{0} on {1} · job mode");
    expect(en.dlTrain.tuneBadge).toBe("DL-1 · the in-house TPE/Random engine");
    expect(en.dlTrain.objectiveNote).toContain(
      "the objective column rides the study's own smaller-is-better convention",
    );

    // the machine tokens stay Latin inside the Persian prose
    for (const token of ["`POST /api/v1/dl/train`", "`tune: true`", "accuracy / R²"]) {
      expect(fa.dlTrain.tuneNote).toContain(token);
    }
    for (const token of ["`POST /api/v1/dl/train`", "`fit(X, y, on_epoch=…)`"]) {
      expect(fa.dlTrain.trainNote).toContain(token);
    }

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.dlTrain)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
