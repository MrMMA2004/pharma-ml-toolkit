import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (round r501 of the thirty-rounds firing — the DL
 * page-body's Configure Model lane, the Deep Learning workspace
 * continuing) — the lane rides the live locale through the new
 * ``dlConfigureModel`` branch: the hidden-layers label with its
 * placeholder, the batchnorm checkbox label, and the ternary note that
 * flips with the selected family (the MLP note vs the tabular
 * Transformer note). The architecture KEY labels — d_model
 * (divisible by heads), heads, blocks, feedforward, dropout,
 * activation — stay machine in the page source (page-local, never
 * dictionary chrome); the machine tokens (relu, tanh, gelu,
 * sigmoid, dropout, d_model/heads/n_blocks/dim_feedforward, 422)
 * stay Latin inside the Persian prose. Services are mocked at the
 * network boundary only.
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

/** The MLP-family catalog — the default drive (no network picked yet,
 * so the MLP branch of the ternary note stands). */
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
 * ``isTransformerNetwork`` and flips the ternary note. */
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

/** Open the Configure Model stage with the fixture dataset selected
 * first (the row click at the Select Dataset stage drives the
 * selection exactly the way a user does). */
async function openConfigureModel(): Promise<void> {
  await renderAtStage("Select Dataset");
  await waitFor(() => {
    expect(datasetsMocks.list).toHaveBeenCalled();
  });
  await userEvent.click(screen.getByText(DATASET.name));
  await waitFor(() => {
    expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
  });
  await gotoStage("Configure Model");
}

describe("the DL Configure Model lane under the live locale (phase 6 round r501)", () => {
  it("renders the MLP branch's chrome from the dictionary with the machine keys standing", async () => {
    await openConfigureModel();

    // the labels ride the branch (the English values are the
    // pre-flight literals verbatim); the machine KEY labels stand
    expect(
      screen.getByText(en.dlConfigureModel.hiddenLayersLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(en.dlConfigureModel.hiddenLayersPlaceholder),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dlConfigureModel.batchnormLabel),
    ).toBeInTheDocument();
    expect(screen.getByText("activation")).toBeInTheDocument();
    expect(screen.getByText("dropout")).toBeInTheDocument();

    // the MLP note rides the branch with the machine activation
    // tokens standing verbatim
    const note = screen.getByText(/The overrides validate BEFORE any request fires/);
    for (const token of ["`relu`", "`tanh`", "`gelu`", "`sigmoid`", "`dropout`"]) {
      expect(note.textContent ?? "").toContain(token);
    }
    // the transformer note does not stand on the MLP branch
    expect(
      screen.queryByText(/The tabular Transformer \(part18/),
    ).not.toBeInTheDocument();
  });

  it("the ternary note flips with the selected family: the transformer catalog drives the other branch", async () => {
    dlMocks.networks.mockResolvedValue(TRANSFORMER_CATALOG);
    await renderAtStage("Select Dataset");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });
    await userEvent.click(screen.getByText(DATASET.name));
    await gotoStage("Select Architecture");
    await waitFor(() => {
      expect(screen.getAllByText("tabular_transformer_classifier").length).toBeGreaterThan(0);
    });
    // the row click arms isTransformerNetwork exactly the way a user does
    await userEvent.click(screen.getByText("tabular_transformer_classifier"));
    await gotoStage("Configure Model");

    // the transformer note stands; the MLP note is gone
    const note = screen.getByText(/The tabular Transformer \(part18/);
    expect(note.textContent ?? "").toContain("d_model/heads/n_blocks/dim_feedforward");
    expect(note.textContent ?? "").toContain("422");
    expect(
      screen.queryByText(/The overrides validate BEFORE any request fires/),
    ).not.toBeInTheDocument();

    // the transformer's own machine KEY labels stand (page-local);
    // the MLP-only controls are gone
    for (const key of ["d_model (divisible by heads)", "heads", "blocks", "feedforward"]) {
      expect(screen.getByText(key)).toBeInTheDocument();
    }
    expect(
      screen.queryByText(en.dlConfigureModel.hiddenLayersLabel),
    ).not.toBeInTheDocument();
  });

  it("switches to Persian at runtime: the MLP chrome follows, the machine keys and tokens stay Latin", async () => {
    await openConfigureModel();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });

    // the document-level language follows
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the labels re-render from the LIVE dictionary
    expect(
      screen.getByText(fa.dlConfigureModel.hiddenLayersLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.dlConfigureModel.batchnormLabel),
    ).toBeInTheDocument();

    // the note follows with the machine activation tokens staying
    // Latin inside the Persian prose
    const note = screen.getByText(/بازنویسی‌ها پیش از شلیکِ هر درخواست/);
    for (const token of ["`relu`", "`tanh`", "`dropout`"]) {
      expect(note.textContent ?? "").toContain(token);
    }

    // the architecture KEY labels stay machine (page-local)
    expect(screen.getByText("activation")).toBeInTheDocument();
    expect(screen.getByText("dropout")).toBeInTheDocument();
    expect(
      screen.queryByText(en.dlConfigureModel.hiddenLayersLabel),
    ).not.toBeInTheDocument();
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    // the stage nav itself rides the flight-4 stage vocabulary, so
    // the Persian-labeled button opens the stage
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: "5 · پیکربندیِ مدل" }),
    );
    await waitFor(() => {
      expect(
        screen.getByText(fa.dlConfigureModel.hiddenLayersLabel),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByText(en.dlConfigureModel.hiddenLayersLabel),
    ).not.toBeInTheDocument();
    // the machine KEY labels never localized
    expect(screen.getByText("activation")).toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.dlConfigureModel).sort()).toEqual(
      Object.keys(en.dlConfigureModel).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    expect(en.dlConfigureModel.hiddenLayersLabel).toBe(
      "hidden layers (JSON list)",
    );
    expect(en.dlConfigureModel.hiddenLayersPlaceholder).toBe(
      "[64, 32] — empty = the signature default",
    );
    expect(en.dlConfigureModel.mlpNote).toContain(
      "the estimator validates `dropout` in [0, 1)",
    );

    // the machine tokens stay Latin inside the Persian prose
    for (const token of ["d_model/heads/n_blocks/dim_feedforward", "422"]) {
      expect(fa.dlConfigureModel.transformerNote).toContain(token);
    }
    for (const token of ["`relu`", "`tanh`", "`gelu`", "`sigmoid`", "`dropout`"]) {
      expect(fa.dlConfigureModel.mlpNote).toContain(token);
    }

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.dlConfigureModel)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
