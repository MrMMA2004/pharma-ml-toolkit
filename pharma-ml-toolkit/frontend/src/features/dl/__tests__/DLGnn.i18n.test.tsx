import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./dlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 38 — the DL page's graph-annex lane, the
 * thirty-rounds firing continuing) — the GNN annex's three cards (the
 * graph train card, the predict-on-graphs card, the edge-attribution
 * card) ride the live locale through the new ``dlGnn`` branch: the
 * lineage note, the card headers and descriptions, the source/motif/
 * weight-decay knob chrome, the option display names, the inline-block
 * label with its validation note, the buttons with their busy labels,
 * the fixture line as a two-slot template (the machine graph count and
 * seed ride the slots), the predict result/summary templates, the two
 * table headers, the two empty-state pointers, and the two policy
 * notes.
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; every VALUE stays machine — the route-vocabulary labels
 * (seed/conv/pool/hidden/layers/epochs/lr, heads (gat), ratio
 * (topk/sag), method/top_k, the option token ids), the aria-labels and
 * the JSON placeholders never localize. The machine tokens (POST
 * /api/v1/dl/gnn-train, POST /api/v1/dl/gnn-explain, GraphClassifier,
 * torch, loss_history_) stay Latin inside the Persian prose.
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
  gnnTrain: vi.fn(),
  gnnPredict: vi.fn(),
  gnnExplain: vi.fn(),
}));
vi.mock("@/services/dl/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/dl/client")>();
  return {
    ...actual,
    dlApi: {
      ...actual.dlApi,
      networks: dlMocks.networks,
      train: dlMocks.train,
      gnnTrain: dlMocks.gnnTrain,
      gnnPredict: dlMocks.gnnPredict,
      gnnExplain: dlMocks.gnnExplain,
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

/** The catalog fixture carrying the backend's own live GNN vocabulary
 * — the conv/pool selects read these tokens straight off the catalog
 * (never re-declared in the page, never localized). */
const NETWORK_CATALOG = {
  networks: [],
  predict_url: "/api/v1/ml/predict",
  note: "predictions for a DL-trained model run through the single session prediction path",
  gnn: {
    convs: ["gcn", "sage", "gin", "gat", "edge"],
    pools: ["mean", "sum", "max", "topk", "sag"],
    defaults: { hidden: 16, layers: 2, lr: 0.05, epochs: 200 },
    train_url: "/api/v1/dl/gnn-train",
    predict_url: "/api/v1/dl/gnn-predict",
    note: "graph models predict through their own path — never the tabular one",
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

/** Open the graph annex's stage the way a user does (the nav rail). */
async function openGraphLane(): Promise<void> {
  await renderAtStage("GNN / MPNN — the graph lane");
  await screen.findByRole("heading", { name: "GNN / MPNN — the graph lane" });
}

describe("the DL GNN annex lane under the live locale (phase 6 flight 38)", () => {
  it("renders the three cards' chrome from the dictionary with the machine rows standing", async () => {
    await openGraphLane();

    // the lineage note and the train card's header/description ride the
    // branch (the English values are the pre-flight literals verbatim)
    expect(screen.getByText(en.dlGnn.lineageNote)).toBeInTheDocument();
    expect(screen.getByText(en.dlGnn.trainHeader)).toBeInTheDocument();
    const description = screen.getByText(/synthetic motifs or inline graphs/);
    expect(description.textContent ?? "").toContain("job mode, stage-level telemetry");

    // the wired knob labels ride the branch
    expect(screen.getByText(en.dlGnn.motifCountLabel)).toBeInTheDocument();
    expect(screen.getByText(en.dlGnn.weightDecayLabel)).toBeInTheDocument();

    // the source select's display names ride the branch (the tokens
    // synthetic/inline stay machine in the value attribute)
    expect(
      screen.getByRole("option", { name: en.dlGnn.sourceOptionSynthetic }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: en.dlGnn.sourceOptionInline }),
    ).toBeInTheDocument();

    // the machine rows stand — the route's own vocabulary labels and
    // the catalog's own conv/pool tokens, never localized
    for (const machineLabel of ["seed", "epochs", "heads (gat)", "ratio (topk/sag)"]) {
      expect(screen.getByText(machineLabel)).toBeInTheDocument();
    }
    const convSelect = screen.getByLabelText("gnn conv");
    expect(
      Array.from(convSelect.querySelectorAll("option")).map((option) => option.value),
    ).toEqual(["gcn", "sage", "gin", "gat", "edge"]);
    const poolSelect = screen.getByLabelText("gnn pool");
    expect(
      Array.from(poolSelect.querySelectorAll("option")).map((option) => option.value),
    ).toEqual(["mean", "sum", "max", "topk", "sag"]);

    // the train button + the fixture line (the machine graph count and
    // seed ride the template's slots — the loader's own values)
    expect(screen.getByRole("button", { name: en.dlGnn.trainButton })).toBeInTheDocument();
    expect(
      screen.getByText("synthetic motif fixture · 18 graphs · seed 11"),
    ).toBeInTheDocument();

    // the predict card's empty state + the explain card's empty state
    // ride the branch (no trained model yet)
    expect(screen.getByText(en.dlGnn.predictHeader)).toBeInTheDocument();
    expect(
      screen.getByText(/Train above first — a mismatched node-feature width/),
    ).toBeInTheDocument();
    expect(screen.getByText(en.dlGnn.explainHeader)).toBeInTheDocument();
    expect(screen.getByText(en.dlGnn.explainEmptyState)).toBeInTheDocument();

    // the train note rides the branch with its machine tokens Latin
    const note = screen.getByText(/The lane rides `POST \/api\/v1\/dl\/gnn-train`/);
    expect(note.textContent ?? "").toContain("torch");
    expect(note.textContent ?? "").toContain("loss_history_");
  });

  it("switches to Persian at runtime: the chrome follows, the tokens stay Latin, the machine values survive", async () => {
    await openGraphLane();

    // the English forms stand first
    expect(screen.getByText(en.dlGnn.trainHeader)).toBeInTheDocument();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });

    // the document-level language follows
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the card header re-renders from the LIVE dictionary
    expect(screen.getByText(fa.dlGnn.trainHeader)).toBeInTheDocument();
    expect(
      screen.queryByText(en.dlGnn.trainHeader),
    ).not.toBeInTheDocument();

    // the fixture line follows with the machine graph count and seed
    // surviving in the {0}/{1} slots (the loader's own values)
    const fixture = screen.getByText(/گراف · بذرِ/);
    expect(fixture.textContent ?? "").toContain("18");
    expect(fixture.textContent ?? "").toContain("11");

    // the train note follows with the canonical machine tokens staying
    // Latin inside the Persian prose
    const note = screen.getByText(/برازشِ واقعیِ/);
    expect(note.textContent ?? "").toContain("POST /api/v1/dl/gnn-train");
    expect(note.textContent ?? "").toContain("torch");
    expect(note.textContent ?? "").toContain("loss_history_");

    // the machine knob labels survive verbatim (the route vocabulary);
    // the conv select's aria chrome follows the locale (the r562-591
    // aria long-tail class)
    for (const machineLabel of ["seed", "epochs", "heads (gat)", "ratio (topk/sag)"]) {
      expect(screen.getByText(machineLabel)).toBeInTheDocument();
    }
    const convSelect = screen.getByLabelText(fa.dlGnn.gnnConvAria);
    expect(
      Array.from(convSelect.querySelectorAll("option")).map((option) => option.value),
    ).toEqual(["gcn", "sage", "gin", "gat", "edge"]);

    // the explain card's empty state follows the branch
    expect(screen.getByText(fa.dlGnn.explainEmptyState)).toBeInTheDocument();
    expect(
      screen.queryByText(en.dlGnn.explainEmptyState),
    ).not.toBeInTheDocument();
  });

  it("the source drive flips the inline lane, the motif count flips the machine slot", async () => {
    await openGraphLane();

    // flip the source to inline exactly the way a user does — the
    // inline block's label and validation note ride the branch and
    // the fixture line flips to the inline note
    await userEvent.selectOptions(screen.getByLabelText("gnn source"), "inline");
    expect(screen.getByText(en.dlGnn.inlineBlockLabel)).toBeInTheDocument();
    expect(
      screen.getByText(/Every row validates BEFORE any request fires/),
    ).toBeInTheDocument();
    expect(screen.getByText(en.dlGnn.inlineFixtureNote)).toBeInTheDocument();
    expect(
      screen.queryByText(/synthetic motif fixture · 18 graphs/),
    ).not.toBeInTheDocument();

    // flip back to the synthetic fixture and drive the motif count —
    // the template's {0} slot follows the knob's own machine value
    await userEvent.selectOptions(screen.getByLabelText("gnn source"), "synthetic");
    const motifCount = await screen.findByLabelText(en.dlGnn.motifCountLabel);
    await userEvent.clear(motifCount);
    await userEvent.type(motifCount, "25");
    expect(
      screen.getByText("synthetic motif fixture · 25 graphs · seed 11"),
    ).toBeInTheDocument();
  });

  it("renders the annex in Persian from the start through the flight-4 stage vocabulary", async () => {
    // the stage nav itself rides the flight-4 stage vocabulary, so
    // the Persian-labeled button opens the annex
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /مسیرِ گراف/ }),
    );
    await waitFor(() => {
      expect(screen.getByText(fa.dlGnn.trainHeader)).toBeInTheDocument();
    });
    expect(screen.getByText(fa.dlGnn.explainEmptyState)).toBeInTheDocument();
    expect(
      screen.queryByText(en.dlGnn.explainEmptyState),
    ).not.toBeInTheDocument();

    // the machine knob labels stand under the Persian locale too (the
    // route's own vocabulary — the knob TEXT stays Latin page-local);
    // the conv select's aria chrome follows the locale (the r562-591
    // aria long-tail class)
    expect(screen.getByText("seed")).toBeInTheDocument();
    expect(screen.getByLabelText(fa.dlGnn.gnnConvAria)).toBeInTheDocument();
    expect(
      Array.from(
        screen.getByLabelText(fa.dlGnn.gnnConvAria).querySelectorAll("option"),
      ).map((option) => option.value),
    ).toEqual(["gcn", "sage", "gin", "gat", "edge"]);
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.dlGnn).sort()).toEqual(
      Object.keys(en.dlGnn).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe,
    // the typographic ’ stays typographic)
    expect(en.dlGnn.trainHeader).toBe("Train a graph model");
    expect(en.dlGnn.sourceOptionSynthetic).toBe("synthetic motifs");
    expect(en.dlGnn.motifCountLabel).toBe("motif count (10–500)");
    expect(en.dlGnn.weightDecayLabel).toBe("weight decay");
    expect(en.dlGnn.syntheticFixtureTemplate).toBe(
      "synthetic motif fixture · {0} graphs · seed {1}",
    );
    expect(en.dlGnn.inlineFixtureNote).toBe("inline graphs · job mode");
    expect(en.dlGnn.predictResultTemplate).toBe(
      "model {0} · {1} graphs · classes {2}",
    );
    expect(en.dlGnn.explainSelectionTemplate).toBe(
      "model {0} · sync · method {1} · masked forward passes",
    );
    expect(en.dlGnn.explainResultTemplate).toBe(
      "{0} graph(s) explained · top_k {1} · seed {2}",
    );
    expect(en.dlGnn.itersPlaceholder).toBe("engine default");
    expect(en.dlGnn.predictEmptyState).toBe(
      "Train above first — a mismatched node-feature width surfaces the backend’s own 422 verbatim (“the GNN was trained on W-wide node features; graph i has V”), never a silent failure.",
    );

    // the machine tokens stay Latin inside the Persian prose
    for (const token of ["POST /api/v1/dl/gnn-train", "torch", "loss_history_"]) {
      expect(fa.dlGnn.trainNote).toContain(token);
    }
    expect(fa.dlGnn.explainDescription).toContain("/api/v1/dl/gnn-explain");
    expect(fa.dlGnn.explainNote).toContain("fidelity_plus/minus");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.dlGnn)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
