import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (wave 1, round r571 of the aria-label long tail —
 * the thirty-rounds firing r562-r591 continuing) — the transformer
 * card's four knob aria-labels ride the ``dlConfigureModel`` branch
 * (transformerDModelAria / transformerHeadsAria /
 * transformerBlocksAria / transformerFeedforwardAria) and the tune
 * lane's three aria-labels ride the ``dlTrain`` branch
 * (tuneToggleAria / searchBlockAria / tuneSamplerAria).
 *
 * Every VALUE stays machine — the VISIBLE key labels
 * (d_model (divisible by heads), heads, blocks, feedforward) are the
 * request's own vocabulary, the knob numbers (32/4/2/64) are the
 * page's own defaults, the n_trials/sampler/seed labels and the
 * option tokens tpe/random are the route's own vocabulary, and the
 * search block's JSON sample is the machine seed. The machine tokens
 * (d_model, heads, blocks, feedforward, tune) stay Latin inside the
 * Persian aria prose.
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

/** The MLP-family catalog — the Train lane's drive (an entry a user
 * can arm the train selection with). */
const MLP_CATALOG = {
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

/** The tabular-Transformer catalog — picking its row arms
 * ``isTransformerNetwork`` so the transformer card's four aria'd
 * knobs stand. */
const TRANSFORMER_CATALOG = {
  networks: [
    {
      network: "tabular_transformer_classifier",
      class: "TabularTransformerClassifier",
      module: "pharmaml.ml.neural",
      task: "classification",
      engine: "torch",
      defaults: { d_model: 64 },
      train_url: "/api/v1/dl/train",
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockReset().mockResolvedValue(DATASET);
  dlMocks.networks.mockReset().mockResolvedValue(MLP_CATALOG);
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Open the Configure Model stage with the fixture dataset AND the
 * tabular Transformer picked (the two row clicks drive the
 * selections exactly the way a user does — the transformer card
 * only stands with the family picked). */
async function openTransformerConfigureModel(): Promise<void> {
  dlMocks.networks.mockResolvedValue(TRANSFORMER_CATALOG);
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
    expect(screen.getAllByText("tabular_transformer_classifier").length).toBeGreaterThan(0);
  });
  await userEvent.click(screen.getByText("tabular_transformer_classifier"));
  await gotoStage("Configure Model");
  await waitFor(() => {
    expect(screen.getByText("d_model (divisible by heads)")).toBeInTheDocument();
  });
}

/** Open the Train stage with the fixture dataset AND network
 * selected (the selection line only stands with an entry picked). */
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

describe("the DL transformer and tune lanes' aria-labels under the live locale (phase 6 wave 1 r571)", () => {
  it("renders the transformer card's four aria-labels from the dictionary with the machine keys and values standing", async () => {
    await openTransformerConfigureModel();

    // the four knob aria-labels ride the branch (the English values
    // are the pre-flight literals verbatim); the VISIBLE key labels
    // and the knob VALUES stay machine
    expect(
      screen.getByRole("spinbutton", { name: en.dlConfigureModel.transformerDModelAria }),
    ).toHaveValue(32);
    expect(
      screen.getByRole("spinbutton", { name: en.dlConfigureModel.transformerHeadsAria }),
    ).toHaveValue(4);
    expect(
      screen.getByRole("spinbutton", { name: en.dlConfigureModel.transformerBlocksAria }),
    ).toHaveValue(2);
    expect(
      screen.getByRole("spinbutton", { name: en.dlConfigureModel.transformerFeedforwardAria }),
    ).toHaveValue(64);
    for (const key of ["d_model (divisible by heads)", "heads", "blocks", "feedforward"]) {
      expect(screen.getByText(key)).toBeInTheDocument();
    }
  });

  it("renders the tune lane's three aria-labels from the dictionary with the machine vocabulary standing", async () => {
    await openTrainWithSelection();

    // the toggle's aria rides the branch; the tune block is DOWN at
    // rest so the other two aria'd controls do not stand yet
    expect(
      screen.getByRole("checkbox", { name: en.dlTrain.tuneToggleAria }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("textbox", { name: en.dlTrain.searchBlockAria }),
    ).not.toBeInTheDocument();

    // the flip — the checkbox click arms the search lane exactly the
    // way a user does
    await userEvent.click(
      screen.getByRole("checkbox", { name: en.dlTrain.tuneToggleAria }),
    );

    // the search block's textarea and the sampler's select carry
    // their aria from the branch; the machine controls stand
    const block = screen.getByRole("textbox", {
      name: en.dlTrain.searchBlockAria,
    }) as HTMLTextAreaElement;
    expect(block.value).toContain('"learning_rate"');
    expect(block.value).toContain('"hidden_layers"');
    expect(screen.getByText("n_trials")).toBeInTheDocument();
    expect(screen.getByLabelText("n_trials")).toHaveValue(12);
    const sampler = screen.getByRole("combobox", {
      name: en.dlTrain.tuneSamplerAria,
    }) as HTMLSelectElement;
    expect(sampler).toHaveValue("tpe");
    expect(within(sampler).getByRole("option", { name: "tpe" })).toBeInTheDocument();
    expect(within(sampler).getByRole("option", { name: "random" })).toBeInTheDocument();
    expect(screen.getByText("sampler")).toBeInTheDocument();
    expect(screen.getByText("seed")).toBeInTheDocument();
  });

  it("switches to Persian at runtime: both lanes' aria follows, the machine rows and tokens survive", async () => {
    // the transformer card first (the English forms stand first)
    await openTransformerConfigureModel();
    expect(
      screen.getByRole("spinbutton", { name: en.dlConfigureModel.transformerDModelAria }),
    ).toBeInTheDocument();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the four aria-labels re-render from the LIVE dictionary (the
    // machine tokens d_model/heads/blocks/feedforward stay Latin
    // inside the Persian aria prose)
    for (const aria of [
      fa.dlConfigureModel.transformerDModelAria,
      fa.dlConfigureModel.transformerHeadsAria,
      fa.dlConfigureModel.transformerBlocksAria,
      fa.dlConfigureModel.transformerFeedforwardAria,
    ]) {
      expect(screen.getByRole("spinbutton", { name: aria })).toBeInTheDocument();
    }
    expect(
      screen.queryByRole("spinbutton", { name: en.dlConfigureModel.transformerDModelAria }),
    ).not.toBeInTheDocument();

    // the VISIBLE key labels and the knob VALUES stay machine
    for (const key of ["d_model (divisible by heads)", "heads", "blocks", "feedforward"]) {
      expect(screen.getByText(key)).toBeInTheDocument();
    }
    expect(
      screen.getByRole("spinbutton", { name: fa.dlConfigureModel.transformerDModelAria }),
    ).toHaveValue(32);

    // the tune lane under Persian — the aria names follow the branch
    // while the machine vocabulary survives verbatim (the exact
    // name: the Configure Training button also carries آموزش)
    await userEvent.click(
      screen.getByRole("button", { name: "7 · آموزش" }),
    );
    // the toggle's visible label follows the LIVE dictionary (the
    // real-Persian literal anchor)
    expect(
      await screen.findByText(/جست‌وجویِ ابرپارامترها/),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("checkbox", { name: fa.dlTrain.tuneToggleAria }),
    );
    const sampler = screen.getByRole("combobox", {
      name: fa.dlTrain.tuneSamplerAria,
    }) as HTMLSelectElement;
    expect(sampler).toHaveValue("tpe");
    expect(
      within(sampler).getByRole("option", { name: "random" }),
    ).toBeInTheDocument();
    expect(screen.getByText("n_trials")).toBeInTheDocument();
    const block = screen.getByRole("textbox", {
      name: fa.dlTrain.searchBlockAria,
    }) as HTMLTextAreaElement;
    expect(block.value).toContain('"learning_rate"');
  });

  it("renders the tune lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    // the stage nav itself rides the flight-4 stage vocabulary, so
    // the Persian-labeled button opens the stage
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: "7 · آموزش" }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole("checkbox", { name: fa.dlTrain.tuneToggleAria }),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByRole("checkbox", { name: en.dlTrain.tuneToggleAria }),
    ).not.toBeInTheDocument();

    // the tune block is DOWN at rest — arm it exactly as a user does
    // before the machine knob labels can stand
    await userEvent.click(
      screen.getByRole("checkbox", { name: fa.dlTrain.tuneToggleAria }),
    );

    // the machine knob labels stand under the Persian locale too
    expect(screen.getByText("n_trials")).toBeInTheDocument();
    expect(screen.getByText("sampler")).toBeInTheDocument();
  });

  it("the data guards: the identical key inventories, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventories (a missing or extra key is a red test)
    expect(Object.keys(fa.dlConfigureModel).sort()).toEqual(
      Object.keys(en.dlConfigureModel).sort(),
    );
    expect(Object.keys(fa.dlTrain).sort()).toEqual(
      Object.keys(en.dlTrain).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim)
    expect(en.dlConfigureModel.transformerDModelAria).toBe("transformer d_model");
    expect(en.dlConfigureModel.transformerHeadsAria).toBe("transformer heads");
    expect(en.dlConfigureModel.transformerBlocksAria).toBe("transformer blocks");
    expect(en.dlConfigureModel.transformerFeedforwardAria).toBe(
      "transformer feedforward",
    );
    expect(en.dlTrain.tuneToggleAria).toBe("arm the hyperparameter search");
    expect(en.dlTrain.searchBlockAria).toBe("the tune search block");
    expect(en.dlTrain.tuneSamplerAria).toBe("the tune sampler");

    // the machine tokens stay Latin inside the Persian aria prose
    expect(fa.dlConfigureModel.transformerDModelAria).toContain("d_model");
    expect(fa.dlConfigureModel.transformerHeadsAria).toContain("heads");
    expect(fa.dlConfigureModel.transformerBlocksAria).toContain("blocks");
    expect(fa.dlConfigureModel.transformerFeedforwardAria).toContain("feedforward");
    expect(fa.dlTrain.searchBlockAria).toContain("tune");

    // the Persian branches are real Persian (every value carries
    // Arabic-script characters)
    for (const value of [
      fa.dlConfigureModel.transformerDModelAria,
      fa.dlConfigureModel.transformerHeadsAria,
      fa.dlConfigureModel.transformerBlocksAria,
      fa.dlConfigureModel.transformerFeedforwardAria,
      fa.dlTrain.tuneToggleAria,
      fa.dlTrain.searchBlockAria,
      fa.dlTrain.tuneSamplerAria,
    ]) {
      expect(/[\u0600-\u06FF]/.test(value), "not real Persian").toBe(true);
    }
  });
});
