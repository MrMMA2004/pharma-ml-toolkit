import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./dlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import type { JobView } from "@/services/jobs/types";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (wave 1, round r573 of the aria-label long tail —
 * the thirty-rounds firing r562-r591 continuing) — the explain
 * sub-lane's two aria-labels plus its two prose-carrying knob
 * labels ride the ``dlGnn`` branch (explainMethodAria /
 * graphsToExplainAria / itersLabel / labelsInputLabel); the
 * molecular annex's three aria-labels ride the ``dlMpnn`` branch
 * (molecularDatasetAria / smilesColumnAria / smilesPredictAria);
 * the convolutional annex's two aria-labels and the result card's
 * artifacts title ride the ``dlSequence`` branch (cnnSourceAria /
 * cnnTaskAria / workflowArtifactsTitle); the representation
 * annex's aria-label rides the ``dlAutoencoder`` branch
 * (latentDimAria); and the page-wide error banner's prefix rides
 * the page's entry branch (``dlSelectDataset`` —
 * requestFailedPrefix, the datasetsImport precedent).
 *
 * Every VALUE stays machine — the pure route-vocabulary labels
 * (method, top_k, seed, hidden, depth, epochs, lr) are the
 * request's own vocabulary, the placeholders argmax / [0, 1] / the
 * JSON blocks / the SMILES sample are machine values, and the
 * backend's own error string renders verbatim. The machine tokens
 * (GNN, pgexplainer, iters, SMILES, CNN, JSON) stay Latin inside
 * the Persian prose.
 *
 * Services are mocked at the network boundary only; the page, its
 * subcomponents, their state machines, and the DOM are the real
 * ones.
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
    cancel: vi.fn(),
    refresh: vi.fn(),
  }),
}));

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn(), view: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list, view: datasetsMocks.view },
}));

const dlMocks = vi.hoisted(() => ({
  networks: vi.fn(),
  train: vi.fn(),
  gnnTrain: vi.fn(),
  cnnTrain: vi.fn(),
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
      cnnTrain: dlMocks.cnnTrain,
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

/** The molecular fixture — a regression view over a SMILES column
 * (the lane's own task), its columns feeding the select's machine
 * option tokens. */
const MPNN_VIEW: DatasetView = {
  dataset_id: "ds-mpnn0001",
  name: "molecules.csv",
  source_filename: "molecules.csv",
  size_bytes: 512,
  shape: [40, 2],
  columns: ["smiles", "y"],
  target: "y",
  task: "regression",
  n_features: 1,
  feature_names: ["smiles"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: ["smiles"],
  summary: {},
  created_at: "2026-11-28T00:00:00Z",
};

const NETWORK_CATALOG = {
  networks: [],
  predict_url: "/api/v1/ml/predict",
  note: "",
  gnn: {
    convs: ["gcn", "sage", "gin", "gat", "edge"],
    pools: ["mean", "sum", "max", "topk", "sag"],
    defaults: {},
    train_url: "/api/v1/dl/gnn-train",
    predict_url: "/api/v1/dl/gnn-predict",
    note: "",
  },
};

const GNN_TRAIN_RESULT = {
  model: {
    model_id: "mdl-gnnaa000111",
    name: "gnn_graph_classifier",
    task: "classification",
    dataset_id: "",
    target: "",
    features: [],
    n_train_rows: 18,
    best_params: { network: "gnn", conv: "gcn", pool: "mean" },
    cv_scores: null,
    cv_mean: null,
    cv_std: null,
    fit_seconds: 2.5,
    created_at: "2026-11-21T00:00:00Z",
    engine: "torch",
    graph_model: true,
    predict_url: "/api/v1/dl/gnn-predict",
  },
  train_accuracy: 1.0,
  loss_history_tail: [0.71, 0.52, 0.33, 0.14, 0.05],
  n_graphs: 18,
  classes: [0, 1, 2],
  conv: "gcn",
  pool: "mean",
};

const CNN_TRAIN_RESULT = {
  model: {
    model_id: "mdl-cnnaa000111",
    name: "sequence_cnn_classification",
    task: "classification",
    dataset_id: "",
    target: "",
    features: [],
    n_train_rows: 40,
    best_params: { network: "sequence_cnn" },
    cv_scores: null,
    cv_mean: null,
    cv_std: null,
    fit_seconds: 1.2,
    created_at: "2026-11-27T00:00:00Z",
    engine: "torch",
    sequence_model: true,
    predict_url: "/api/v1/dl/cnn-predict",
  },
  seq_len: 16,
  n_channels: 3,
  n_iter: 25,
  classes: [0, 1],
  train_accuracy: 1.0,
};

function completedJobView(jobId: string, operation: string): JobView {
  return {
    job_id: jobId,
    operation,
    category: "deep-learning",
    state: "COMPLETED",
    progress: 100,
    stage: "done",
    error: null,
    created_at: "2026-11-21T00:00:00Z",
    started_at: "2026-11-21T00:00:01Z",
    finished_at: "2026-11-21T00:00:04Z",
    configuration: {},
    result_ready: true,
  } as unknown as JobView;
}

beforeEach(() => {
  vi.clearAllMocks();
  jobState.snapshots = {};
  jobState.cancels = [];
  datasetsMocks.list.mockReset().mockResolvedValue({
    datasets: [
      {
        dataset_id: "ds-mpnn0001",
        name: "molecules.csv",
        shape: [40, 2],
        target: "y",
        task: "regression",
        created_at: "2026-11-28T00:00:00Z",
      },
    ],
  });
  datasetsMocks.view.mockReset().mockResolvedValue(MPNN_VIEW);
  dlMocks.networks.mockReset().mockResolvedValue(NETWORK_CATALOG);
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  dlMocks.gnnTrain.mockReset().mockResolvedValue({
    mode: "job",
    job: completedJobView("job-gnn-x", "dl.gnn-train"),
  });
  jobState.snapshots["job-gnn-x"] = {
    view: completedJobView("job-gnn-x", "dl.gnn-train") as unknown as Record<string, unknown>,
  };
  jobsMocks.result.mockReset().mockResolvedValue({ result: GNN_TRAIN_RESULT });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Open the graph annex and train its model exactly the way a user
 * does — the completed job's authoritative REST result arms the
 * explain card (the lane's aria'd controls stand only armed). */
async function openGnnAndTrain(): Promise<void> {
  await renderAtStage("GNN / MPNN — the graph lane");
  await userEvent.click(
    screen.getByRole("button", { name: en.dlGnn.trainButton }),
  );
  await waitFor(() => {
    expect(screen.getByText(en.dlGnn.explainHeader)).toBeInTheDocument();
  });
}

describe("the DL explain/molecular/cnn/autoencoder lanes' aria-labels under the live locale (phase 6 wave 1 r573)", () => {
  it("renders the explain sub-lane's aria and knob labels from the dictionary with the machine vocabulary standing", async () => {
    await openGnnAndTrain();

    // the two aria-labels ride the branch (the English values are
    // the pre-flight literals verbatim)
    const method = screen.getByRole("combobox", {
      name: en.dlGnn.explainMethodAria,
    }) as HTMLSelectElement;
    expect(method).toHaveValue("gnnexplainer");
    for (const token of ["gnnexplainer", "pgexplainer", "attention", "subgraphx"]) {
      expect(within(method).getByRole("option", { name: token })).toBeInTheDocument();
    }
    const graphs = screen.getByRole("textbox", {
      name: en.dlGnn.graphsToExplainAria,
    }) as HTMLTextAreaElement;
    expect(graphs).toHaveValue("");

    // the two prose-carrying knob labels ride the branch; the pure
    // route-vocabulary labels (method, top_k, seed) stay machine —
    // seed stands on BOTH the train card and the explain card
    expect(screen.getByText(en.dlGnn.itersLabel)).toBeInTheDocument();
    expect(screen.getByText(en.dlGnn.labelsInputLabel)).toBeInTheDocument();
    for (const label of ["method", "top_k"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getAllByText("seed").length).toBeGreaterThanOrEqual(2);

    // the pure-VALUE placeholders stay machine (argmax, [0, 1], the
    // JSON sample shapes) — never dictionary chrome; the explain
    // textarea's own placeholder is the route's JSON shape
    expect(screen.getByPlaceholderText("argmax")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("[0, 1]")).toBeInTheDocument();
    expect(graphs.getAttribute("placeholder") ?? "").toContain('"graphs"');
    // the iters input's prose placeholder rides the branch
    expect(
      screen.getByPlaceholderText(en.dlGnn.itersPlaceholder),
    ).toBeInTheDocument();
  });

  it("renders the molecular annex's three aria-labels from the dictionary with the machine rows standing", async () => {
    await renderAtStage("D-MPNN — the molecular lane");
    await screen.findByRole("heading", { name: "D-MPNN — the molecular lane" });

    // the three aria-labels ride the branch
    expect(
      screen.getByRole("combobox", { name: en.dlMpnn.molecularDatasetAria }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: en.dlMpnn.smilesColumnAria }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: en.dlMpnn.smilesPredictAria }),
    ).toBeInTheDocument();

    // the visible knob labels stay the route's own machine
    // vocabulary; the predict textarea's SMILES sample placeholder
    // stays a machine VALUE
    for (const label of ["hidden", "depth", "epochs", "lr", "seed"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    const predictArea = screen.getByRole("textbox", {
      name: en.dlMpnn.smilesPredictAria,
    }) as HTMLTextAreaElement;
    expect(predictArea.placeholder).toContain("CCO\nCCN\nc1ccccc1");

    // the unarmed option displays ride the branch
    expect(
      screen.getByRole("option", { name: en.dlMpnn.datasetOptionPlaceholder }),
    ).toBeInTheDocument();
  });

  it("renders the convolutional annex's aria-labels from the dictionary; the artifacts title rides the branch after the train", async () => {
    await renderAtStage("Sequence CNN — the convolutional lane");
    await screen.findByRole("heading", { name: "Sequence CNN — the convolutional lane" });

    // the source select's aria rides the branch; the task select
    // stands only under the inline source — the flip arms it
    const source = screen.getByRole("combobox", {
      name: en.dlSequence.cnnSourceAria,
    }) as HTMLSelectElement;
    expect(source).toHaveValue("synthetic");
    expect(
      screen.queryByRole("combobox", { name: en.dlSequence.cnnTaskAria }),
    ).not.toBeInTheDocument();
    await userEvent.selectOptions(source, "inline");
    const task = screen.getByRole("combobox", {
      name: en.dlSequence.cnnTaskAria,
    }) as HTMLSelectElement;
    expect(task).toHaveValue("classification");
    expect(
      Array.from(task.querySelectorAll("option")).map((option) => option.value),
    ).toEqual(["classification", "regression"]);

    // flip back and train the synthetic fixture — the completed
    // job's result card carries the artifacts title from the branch
    await userEvent.selectOptions(source, "synthetic");
    dlMocks.cnnTrain.mockResolvedValue({
      mode: "job",
      job: completedJobView("job-cnn-1", "dl.cnn-train"),
    });
    jobState.snapshots["job-cnn-1"] = {
      view: completedJobView("job-cnn-1", "dl.cnn-train") as unknown as Record<string, unknown>,
    };
    jobsMocks.result.mockResolvedValue({ result: CNN_TRAIN_RESULT });
    await userEvent.click(
      screen.getByRole("button", { name: en.dlSequence.trainButton }),
    );
    expect(
      await screen.findByText(en.dlSequence.workflowArtifactsTitle),
    ).toBeInTheDocument();
  });

  it("renders the representation annex's aria-label from the dictionary", async () => {
    await renderAtStage("Tabular autoencoder — the representation lane");
    await screen.findByRole("heading", {
      name: "Tabular autoencoder — the representation lane",
    });

    // the latent-dim aria rides the branch; the visible epochs
    // label stays machine and the hidden placeholder rides the
    // branch
    expect(
      screen.getByRole("spinbutton", { name: en.dlAutoencoder.latentDimAria }),
    ).toBeInTheDocument();
    expect(screen.getByText("epochs")).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(en.dlAutoencoder.hiddenPlaceholder),
    ).toBeInTheDocument();
  });

  it("the error banner's prefix rides the entry branch; the message stays the machine error string", async () => {
    await renderAtStage("D-MPNN — the molecular lane");
    await screen.findByRole("heading", { name: "D-MPNN — the molecular lane" });

    // the view request fails — the banner's prefix comes from the
    // dictionary while the backend's own message rides verbatim
    datasetsMocks.view.mockRejectedValueOnce(
      new Error("view failed: engine offline"),
    );
    fireEvent.change(
      screen.getByRole("combobox", { name: en.dlMpnn.molecularDatasetAria }),
      { target: { value: "ds-mpnn0001" } },
    );
    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain(en.dlSelectDataset.requestFailedPrefix);
    expect(banner.textContent).toContain("view failed: engine offline");

    // the runtime switch — the prefix follows the live locale (the
    // real-Persian literal anchor rides alongside the dictionary ref)
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    expect(
      await screen.findByText(/درخواست شکست خورد:/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.dlSelectDataset.requestFailedPrefix),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(en.dlSelectDataset.requestFailedPrefix),
    ).not.toBeInTheDocument();
    expect(screen.getByText("view failed: engine offline")).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the annexes' aria follows, the machine rows survive", async () => {
    // the molecular annex first (the English forms stand first)
    await renderAtStage("D-MPNN — the molecular lane");
    expect(
      screen.getByRole("combobox", { name: en.dlMpnn.molecularDatasetAria }),
    ).toBeInTheDocument();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the three aria-labels re-render from the LIVE dictionary (the
    // machine token SMILES stays Latin inside the Persian prose)
    expect(
      screen.getByRole("combobox", { name: fa.dlMpnn.molecularDatasetAria }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: fa.dlMpnn.smilesColumnAria }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: fa.dlMpnn.smilesPredictAria }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("combobox", { name: en.dlMpnn.molecularDatasetAria }),
    ).not.toBeInTheDocument();

    // the machine knob labels and the SMILES sample placeholder
    // survive verbatim
    for (const label of ["hidden", "depth", "epochs", "lr", "seed"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    const faPredictArea = screen.getByRole("textbox", {
      name: fa.dlMpnn.smilesPredictAria,
    }) as HTMLTextAreaElement;
    expect(faPredictArea.placeholder).toContain("CCO\nCCN\nc1ccccc1");

    // the convolutional annex under Persian — the source/task aria
    // follows the branch (CNN stays Latin)
    await userEvent.click(
      screen.getByRole("button", { name: "14 · CNNِ دنباله‌ای — مسیرِ کانولوشنی" }),
    );
    const source = screen.getByRole("combobox", {
      name: fa.dlSequence.cnnSourceAria,
    }) as HTMLSelectElement;
    await userEvent.selectOptions(source, "inline");
    const task = screen.getByRole("combobox", {
      name: fa.dlSequence.cnnTaskAria,
    }) as HTMLSelectElement;
    expect(task).toHaveValue("classification");

    // the representation annex under Persian — the latent-dim aria
    // follows the branch
    await userEvent.click(
      screen.getByRole("button", { name: "15 · خودرمزگذارِ جدولی — مسیرِ بازنمایی" }),
    );
    expect(
      screen.getByRole("spinbutton", { name: fa.dlAutoencoder.latentDimAria }),
    ).toBeInTheDocument();

    // the explain sub-lane under Persian — train from scratch under
    // the live locale, then the aria'd controls follow the branch
    // while the machine vocabulary survives
    await userEvent.click(
      screen.getByRole("button", { name: "12 · GNN / MPNN — مسیرِ گراف" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: fa.dlGnn.trainButton }),
    );
    await waitFor(() => {
      expect(screen.getByText(fa.dlGnn.explainHeader)).toBeInTheDocument();
    });
    expect(
      screen.getByRole("combobox", { name: fa.dlGnn.explainMethodAria }),
    ).toHaveValue("gnnexplainer");
    expect(
      screen.getByRole("textbox", { name: fa.dlGnn.graphsToExplainAria }),
    ).toBeInTheDocument();
    expect(screen.getByText(fa.dlGnn.itersLabel)).toBeInTheDocument();
    expect(screen.getByText(fa.dlGnn.labelsInputLabel)).toBeInTheDocument();
    for (const label of ["method", "top_k"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getAllByText("seed").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByPlaceholderText("argmax")).toBeInTheDocument();
  });

  it("renders the molecular annex in Persian from the start through the flight-4 stage vocabulary", async () => {
    // the stage nav itself rides the flight-4 stage vocabulary, so
    // the Persian-labeled button opens the annex
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: "13 · D-MPNN — مسیرِ مولکولی" }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole("combobox", { name: fa.dlMpnn.molecularDatasetAria }),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByRole("combobox", { name: en.dlMpnn.molecularDatasetAria }),
    ).not.toBeInTheDocument();

    // the machine knob labels stand under the Persian locale too
    expect(screen.getByText("hidden")).toBeInTheDocument();
    expect(screen.getByText("depth")).toBeInTheDocument();
  });

  it("the data guards: the identical key inventories, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventories (a missing or extra key is a red test)
    expect(Object.keys(fa.dlGnn).sort()).toEqual(
      Object.keys(en.dlGnn).sort(),
    );
    expect(Object.keys(fa.dlMpnn).sort()).toEqual(
      Object.keys(en.dlMpnn).sort(),
    );
    expect(Object.keys(fa.dlSequence).sort()).toEqual(
      Object.keys(en.dlSequence).sort(),
    );
    expect(Object.keys(fa.dlAutoencoder).sort()).toEqual(
      Object.keys(en.dlAutoencoder).sort(),
    );
    expect(Object.keys(fa.dlSelectDataset).sort()).toEqual(
      Object.keys(en.dlSelectDataset).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the JSX &apos; entity renders the apostrophe)
    expect(en.dlGnn.explainMethodAria).toBe("the explain method");
    expect(en.dlGnn.graphsToExplainAria).toBe("the graphs to explain");
    expect(en.dlGnn.itersLabel).toBe("iters (optimizer methods)");
    expect(en.dlGnn.labelsInputLabel).toBe(
      "labels (pgexplainer only — JSON list)",
    );
    expect(en.dlMpnn.molecularDatasetAria).toBe("the molecular lane's dataset");
    expect(en.dlMpnn.smilesColumnAria).toBe("the SMILES column");
    expect(en.dlMpnn.smilesPredictAria).toBe("the SMILES to predict");
    expect(en.dlSequence.cnnSourceAria).toBe("cnn source");
    expect(en.dlSequence.cnnTaskAria).toBe("cnn task");
    expect(en.dlSequence.workflowArtifactsTitle).toBe(
      "Deep-learning workflow artifacts",
    );
    expect(en.dlAutoencoder.latentDimAria).toBe("autoencoder latent dim");
    expect(en.dlSelectDataset.requestFailedPrefix).toBe("Request failed:");

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.dlGnn.itersLabel).toContain("iters");
    expect(fa.dlGnn.labelsInputLabel).toContain("labels");
    expect(fa.dlGnn.labelsInputLabel).toContain("pgexplainer");
    expect(fa.dlMpnn.molecularDatasetAria).toContain("مولکولی");
    expect(fa.dlMpnn.smilesColumnAria).toContain("SMILES");
    expect(fa.dlMpnn.smilesPredictAria).toContain("SMILES");
    expect(fa.dlSequence.cnnSourceAria).toContain("CNN");
    expect(fa.dlSequence.cnnTaskAria).toContain("CNN");
    expect(fa.dlAutoencoder.latentDimAria).toContain("خودرمزگذار");

    // the Persian branches are real Persian (every value carries
    // Arabic-script characters)
    for (const value of [
      fa.dlGnn.explainMethodAria,
      fa.dlGnn.graphsToExplainAria,
      fa.dlGnn.itersLabel,
      fa.dlGnn.labelsInputLabel,
      fa.dlMpnn.molecularDatasetAria,
      fa.dlMpnn.smilesColumnAria,
      fa.dlMpnn.smilesPredictAria,
      fa.dlSequence.cnnSourceAria,
      fa.dlSequence.cnnTaskAria,
      fa.dlSequence.workflowArtifactsTitle,
      fa.dlAutoencoder.latentDimAria,
      fa.dlSelectDataset.requestFailedPrefix,
    ]) {
      expect(/[\u0600-\u06FF]/.test(value), "not real Persian").toBe(true);
    }
  });
});
