import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 44 — the DL page's representation-annex lane,
 * the thirty-rounds firing continuing) — the tabular-autoencoder annex
 * card rides the live locale through the new ``dlAutoencoder`` branch:
 * the lineage note, the card's header/description, the latent-dim and
 * hidden-stack knob labels with the hidden placeholder, the train
 * button with its busy label, the selection line as a two-slot
 * template (the machine dataset id and feature count ride the slots),
 * the unarmed pointer, the encode button with its busy label and its
 * companion note, the heuristic note template (the engine's own note
 * riding the slot), and the closing policy note.
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; every VALUE stays machine — the epochs knob label (the
 * route's own vocabulary), the aria-label, the train/encode result
 * report lines, and the latent-projection chart chrome (a sibling
 * helper's own surface). The machine tokens (POST
 * /api/v1/dl/autoencoder-train, POST /api/v1/dl/autoencoder-encode,
 * unsupervised) stay Latin inside the Persian prose.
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
  autoencoderTrain: vi.fn(),
  autoencoderEncode: vi.fn(),
}));
vi.mock("@/services/dl/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/dl/client")>();
  return {
    ...actual,
    dlApi: {
      ...actual.dlApi,
      networks: dlMocks.networks,
      train: dlMocks.train,
      autoencoderTrain: dlMocks.autoencoderTrain,
      autoencoderEncode: dlMocks.autoencoderEncode,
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

/** Open the representation annex's stage the way a user does (the rail). */
async function openAutoencoderLane(): Promise<void> {
  await renderAtStage("Tabular autoencoder — the representation lane");
  await screen.findByRole("heading", {
    name: "Tabular autoencoder — the representation lane",
  });
}

/** Select the fixture dataset at the Select Dataset stage (the row
 * click drives the page's own selection lane), then open the annex. */
async function openAutoencoderWithSelection(): Promise<void> {
  await renderAtStage("Select Dataset");
  const nameCell = await screen.findByText(DATASET.name);
  await userEvent.click(nameCell.closest("tr") as HTMLElement);
  await waitFor(() => {
    expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
  });
  await gotoStage("Tabular autoencoder — the representation lane");
}

describe("the DL tabular-autoencoder annex lane under the live locale (phase 6 flight 44)", () => {
  it("renders the card's chrome from the dictionary with the machine rows standing", async () => {
    await openAutoencoderLane();

    // the lineage note + the card's header/description ride the branch
    // (the English values are the pre-flight literals verbatim)
    expect(screen.getByText(en.dlAutoencoder.lineageNote)).toBeInTheDocument();
    expect(screen.getByText(en.dlAutoencoder.trainHeader)).toBeInTheDocument();
    const description = screen.getByText(/the bottleneck/);
    expect(description.textContent ?? "").toContain(
      "the scatter-plotable projection",
    );

    // the wired knob labels + the hidden placeholder ride the branch
    expect(screen.getByText(en.dlAutoencoder.latentDimLabel)).toBeInTheDocument();
    expect(screen.getByText(en.dlAutoencoder.hiddenLabel)).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(en.dlAutoencoder.hiddenPlaceholder),
    ).toBeInTheDocument();

    // the machine knob label stands verbatim (the route's own
    // vocabulary — epochs never localizes on this route)
    expect(screen.getByText("epochs")).toBeInTheDocument();

    // the unarmed pointer rides the branch; the train button stays
    // disabled (no dataset selected — the honest gate)
    expect(
      screen.getByText(en.dlAutoencoder.selectDatasetNote),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.dlAutoencoder.trainButton }),
    ).toBeDisabled();

    // the closing policy note rides the branch with its machine
    // tokens Latin
    const note = screen.getByText(/one path per model class, never two/);
    expect(note.textContent ?? "").toContain("`POST /api/v1/dl/autoencoder-train`");
    expect(note.textContent ?? "").toContain("`POST /api/v1/dl/autoencoder-encode`");
    expect(note.textContent ?? "").toContain("`unsupervised`");
  });

  it("switches to Persian at runtime: the chrome follows, the tokens stay Latin, the machine row survives", async () => {
    await openAutoencoderLane();

    // the English forms stand first
    expect(screen.getByText(en.dlAutoencoder.trainHeader)).toBeInTheDocument();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });

    // the document-level language follows
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the card header re-renders from the LIVE dictionary; the
    // unarmed pointer follows; the placeholder follows
    expect(screen.getByText(fa.dlAutoencoder.trainHeader)).toBeInTheDocument();
    expect(
      screen.queryByText(en.dlAutoencoder.trainHeader),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(fa.dlAutoencoder.selectDatasetNote),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(fa.dlAutoencoder.hiddenPlaceholder),
    ).toBeInTheDocument();

    // the machine knob label survives verbatim (the route vocabulary)
    expect(screen.getByText("epochs")).toBeInTheDocument();

    // the closing note follows with the canonical machine tokens
    // staying Latin inside the Persian prose
    const note = screen.getByText(/مسیر با `POST/);
    expect(note.textContent ?? "").toContain("POST /api/v1/dl/autoencoder-train");
    expect(note.textContent ?? "").toContain("POST /api/v1/dl/autoencoder-encode");
    expect(note.textContent ?? "").toContain("unsupervised");
  });

  it("the selection drive: the template's machine slots follow the selected dataset's own values", async () => {
    await openAutoencoderWithSelection();

    // the selection line rides the branch's template with the machine
    // dataset id and feature count in the {0}/{1} slots — the loader's
    // own values; the train button arms
    expect(screen.getByText("dataset ds-1 · 2 features")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.dlAutoencoder.trainButton }),
    ).toBeEnabled();
    expect(
      screen.queryByText(en.dlAutoencoder.selectDatasetNote),
    ).not.toBeInTheDocument();

    // the runtime switch — the selection line follows with the
    // machine slot values surviving
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    const selection = screen.getByText(/مجموعه‌دادهٔ ds-1/);
    expect(selection.textContent ?? "").toContain("2");
  });

  it("renders the annex in Persian from the start through the flight-4 stage vocabulary", async () => {
    // the stage nav itself rides the flight-4 stage vocabulary, so
    // the Persian-labeled button opens the annex
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /خودرمزگذارِ جدولی/ }),
    );
    await waitFor(() => {
      expect(screen.getByText(fa.dlAutoencoder.selectDatasetNote)).toBeInTheDocument();
    });
    expect(
      screen.queryByText(en.dlAutoencoder.selectDatasetNote),
    ).not.toBeInTheDocument();

    // the machine knob label stands under the Persian locale too (the
    // route's own vocabulary — epochs stays Latin page-local)
    expect(screen.getByText("epochs")).toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.dlAutoencoder).sort()).toEqual(
      Object.keys(en.dlAutoencoder).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    expect(en.dlAutoencoder.trainHeader).toBe("Train an autoencoder");
    expect(en.dlAutoencoder.latentDimLabel).toBe("latent dim");
    expect(en.dlAutoencoder.hiddenLabel).toBe("hidden (JSON list)");
    expect(en.dlAutoencoder.hiddenPlaceholder).toBe(
      "[16] — the encoder stack, the decoder mirrors",
    );
    expect(en.dlAutoencoder.selectionTemplate).toBe(
      "dataset {0} · {1} features",
    );
    expect(en.dlAutoencoder.selectDatasetNote).toBe("select a dataset above");
    expect(en.dlAutoencoder.heuristicNoteTemplate).toBe(
      "{0} — the reconstruction error is a heuristic ranking, never ground truth (the dedicated anomaly lane owns Isolation Forest).",
    );

    // the machine tokens stay Latin inside the Persian prose
    for (const token of [
      "POST /api/v1/dl/autoencoder-train",
      "POST /api/v1/dl/autoencoder-encode",
      "unsupervised",
    ]) {
      expect(fa.dlAutoencoder.trainNote).toContain(token);
    }
    expect(fa.dlAutoencoder.heuristicNoteTemplate).toContain("Isolation Forest");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.dlAutoencoder)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
