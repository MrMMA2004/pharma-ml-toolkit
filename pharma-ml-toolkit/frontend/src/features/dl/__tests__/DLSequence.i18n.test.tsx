import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./dlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 42 — the DL page's convolutional-annex lane,
 * the thirty-rounds firing continuing) — the sequence-CNN annex's two
 * cards (the train-a-sequence-model card, the predict-on-sequences
 * card) ride the live locale through the new ``dlSequence`` branch:
 * the lineage note, the card headers and descriptions, the source/
 * motif knob chrome with the option display names, the inline-block
 * label with its validation note, the buttons with their busy labels,
 * the fixture line as a two-slot template (the machine sequence count
 * and seed ride the slots), the predict result/classes templates, the
 * two table headers, the empty-state pointer, and the two policy
 * notes.
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; every VALUE stays machine — the route-vocabulary labels
 * (task/seed/channels/kernel (odd)/layers/epochs/lr), the task option
 * tokens (classification/regression), the aria-labels and the JSON
 * placeholders never localize. The machine tokens (POST
 * /api/v1/dl/cnn-train, SequenceCNN, training.metrics, on_epoch) stay
 * Latin inside the Persian prose.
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
  cnnTrain: vi.fn(),
  cnnPredict: vi.fn(),
}));
vi.mock("@/services/dl/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/dl/client")>();
  return {
    ...actual,
    dlApi: {
      ...actual.dlApi,
      networks: dlMocks.networks,
      train: dlMocks.train,
      cnnTrain: dlMocks.cnnTrain,
      cnnPredict: dlMocks.cnnPredict,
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
  networks: [],
  predict_url: "/api/v1/ml/predict",
  note: "",
  gnn: {
    convs: ["gcn"],
    pools: ["mean"],
    defaults: {},
    train_url: "/api/v1/dl/gnn-train",
    predict_url: "/api/v1/dl/gnn-predict",
    note: "",
  },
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

/** Open the convolutional annex's stage the way a user does (the rail). */
async function openSequenceLane(): Promise<void> {
  await renderAtStage("Sequence CNN — the convolutional lane");
  await screen.findByRole("heading", {
    name: "Sequence CNN — the convolutional lane",
  });
}

describe("the DL sequence-CNN annex lane under the live locale (phase 6 flight 42)", () => {
  it("renders the two cards' chrome from the dictionary with the machine rows standing", async () => {
    await openSequenceLane();

    // the lineage note + the train card's header/description ride the
    // branch (the English values are the pre-flight literals verbatim)
    expect(screen.getByText(en.dlSequence.lineageNote)).toBeInTheDocument();
    expect(screen.getByText(en.dlSequence.trainHeader)).toBeInTheDocument();
    const description = screen.getByText(/channels · kernel · layers/);
    expect(description.textContent ?? "").toContain(
      "the estimator’s real per-epoch telemetry",
    );

    // the source select's display names ride the branch (the tokens
    // synthetic/inline stay machine in the value attribute)
    expect(
      screen.getByRole("option", { name: en.dlSequence.sourceOptionSynthetic }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: en.dlSequence.sourceOptionInline }),
    ).toBeInTheDocument();

    // the wired motif knob rides the branch; the machine knob labels
    // stand verbatim (the route's own vocabulary)
    expect(screen.getByText(en.dlSequence.motifCountLabel)).toBeInTheDocument();
    for (const machineLabel of [
      "seed",
      "channels",
      "kernel (odd)",
      "layers",
      "epochs",
      "lr",
    ]) {
      expect(screen.getByText(machineLabel)).toBeInTheDocument();
    }

    // the train button + the fixture line (the machine sequence count
    // and seed ride the template's slots — the loader's own values)
    expect(
      screen.getByRole("button", { name: en.dlSequence.trainButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("synthetic motif fixture · 40 sequences · seed 0"),
    ).toBeInTheDocument();

    // the predict card's header + empty-state pointer ride the branch
    expect(screen.getByText(en.dlSequence.predictHeader)).toBeInTheDocument();
    expect(
      screen.getByText(/Train above first — a mismatched channel width/),
    ).toBeInTheDocument();

    // the train note rides the branch with its machine tokens Latin
    const note = screen.getByText(/The lane rides `POST \/api\/v1\/dl\/cnn-train`/);
    expect(note.textContent ?? "").toContain("SequenceCNN");
    expect(note.textContent ?? "").toContain("training.metrics");
    expect(note.textContent ?? "").toContain("on_epoch");
  });

  it("switches to Persian at runtime: the chrome follows, the tokens stay Latin, the machine values survive", async () => {
    await openSequenceLane();

    // the English forms stand first
    expect(screen.getByText(en.dlSequence.trainHeader)).toBeInTheDocument();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });

    // the document-level language follows
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the card header re-renders from the LIVE dictionary
    expect(screen.getByText(fa.dlSequence.trainHeader)).toBeInTheDocument();
    expect(
      screen.queryByText(en.dlSequence.trainHeader),
    ).not.toBeInTheDocument();

    // the fixture line follows with the machine sequence count and
    // seed surviving in the {0}/{1} slots (the loader's own values)
    const fixture = screen.getByText(/دنباله · بذرِ/);
    expect(fixture.textContent ?? "").toContain("40");
    expect(fixture.textContent ?? "").toContain("0");

    // the train note follows with the canonical machine tokens staying
    // Latin inside the Persian prose
    const note = screen.getByText(/برازشِ واقعیِ/);
    expect(note.textContent ?? "").toContain("POST /api/v1/dl/cnn-train");
    expect(note.textContent ?? "").toContain("SequenceCNN");
    expect(note.textContent ?? "").toContain("training.metrics");

    // the machine knob labels survive verbatim (the route vocabulary)
    for (const machineLabel of [
      "seed",
      "channels",
      "kernel (odd)",
      "layers",
      "epochs",
      "lr",
    ]) {
      expect(screen.getByText(machineLabel)).toBeInTheDocument();
    }
  });

  it("the source drive flips the inline lane with its machine task tokens", async () => {
    await openSequenceLane();

    // flip the source to inline exactly the way a user does — the
    // task select appears with the machine task tokens (the route's
    // own vocabulary, never localized) and the inline block's label
    // and validation note ride the branch
    await userEvent.selectOptions(screen.getByLabelText("cnn source"), "inline");
    const taskSelect = screen.getByLabelText("cnn task");
    expect(
      Array.from(taskSelect.querySelectorAll("option")).map(
        (option) => option.value,
      ),
    ).toEqual(["classification", "regression"]);
    expect(screen.getByText(en.dlSequence.inlineBlockLabel)).toBeInTheDocument();
    expect(
      screen.getByText(/Every row validates BEFORE any request fires/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/A plain tabular matrix is refused/),
    ).toBeInTheDocument();
    expect(screen.getByText(en.dlSequence.inlineFixtureNote)).toBeInTheDocument();
    expect(
      screen.queryByText(/synthetic motif fixture · 40 sequences/),
    ).not.toBeInTheDocument();

    // flip back to the synthetic fixture — the motif knob returns
    await userEvent.selectOptions(screen.getByLabelText("cnn source"), "synthetic");
    expect(
      screen.getByText("synthetic motif fixture · 40 sequences · seed 0"),
    ).toBeInTheDocument();
  });

  it("renders the annex in Persian from the start through the flight-4 stage vocabulary", async () => {
    // the stage nav itself rides the flight-4 stage vocabulary, so
    // the Persian-labeled button opens the annex
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /کانولوشنی/ }),
    );
    await waitFor(() => {
      expect(screen.getByText(fa.dlSequence.trainHeader)).toBeInTheDocument();
    });

    // the predict card's empty-state pointer follows the branch
    expect(
      screen.getByText(/اول بالا را آموزش بدهید/),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Train above first — a mismatched channel width/),
    ).not.toBeInTheDocument();

    // the machine knob labels stand under the Persian locale too (the
    // route's own vocabulary — seed/lr stay Latin page-local)
    expect(screen.getByText("seed")).toBeInTheDocument();
    expect(screen.getByText("lr")).toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.dlSequence).sort()).toEqual(
      Object.keys(en.dlSequence).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe,
    // the typographic ’ stays typographic)
    expect(en.dlSequence.trainHeader).toBe("Train a sequence model");
    expect(en.dlSequence.sourceOptionInline).toBe("inline sequences");
    expect(en.dlSequence.motifCountLabel).toBe("motif count (10–500)");
    expect(en.dlSequence.inlineBlockLabel).toBe("inline sequences + labels (JSON)");
    expect(en.dlSequence.syntheticFixtureTemplate).toBe(
      "synthetic motif fixture · {0} sequences · seed {1}",
    );
    expect(en.dlSequence.inlineFixtureNote).toBe("inline sequences · job mode");
    expect(en.dlSequence.predictResultTemplate).toBe(
      "model {0} · {1} sequences",
    );
    expect(en.dlSequence.predictClassesTemplate).toBe(" · classes {0}");
    expect(en.dlSequence.predictEmptyState).toBe(
      "Train above first — a mismatched channel width surfaces the backend's own 422 verbatim, never a silent failure.",
    );

    // the machine tokens stay Latin inside the Persian prose
    for (const token of ["POST /api/v1/dl/cnn-train", "SequenceCNN", "training.metrics"]) {
      expect(fa.dlSequence.trainNote).toContain(token);
    }
    expect(fa.dlSequence.predictDescription).toContain("/api/v1/dl/cnn-predict");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.dlSequence)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
