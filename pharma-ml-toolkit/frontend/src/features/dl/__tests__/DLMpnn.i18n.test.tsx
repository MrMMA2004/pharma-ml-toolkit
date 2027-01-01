import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./dlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 40 — the DL page's molecular-annex lane, the
 * thirty-rounds firing continuing) — the D-MPNN annex's two cards (the
 * train-over-a-SMILES-column card, the predict-on-molecules card) ride
 * the live locale through the new ``dlMpnn`` branch: the lineage note,
 * the card headers and descriptions, the dataset/SMILES-column labels
 * with their placeholder displays, the buttons with their busy labels,
 * the task-gate template (the machine task value riding the slot),
 * the predict result/count templates, the rejected-cell template, the
 * three table headers, and the two policy notes.
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; every VALUE stays machine — the route-vocabulary labels
 * (hidden/depth/epochs/lr/seed), the aria-labels, the dataset and
 * column tokens, the row indexes and prediction numbers. The machine
 * tokens (POST /api/v1/dl/mpnn-train, DMPNN, chemprop, SMILES) stay
 * Latin inside the Persian prose — the SMILES table header keeps the
 * canonical Latin form in BOTH locales (the SMILES vocabulary never
 * translates).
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
  mpnnTrain: vi.fn(),
  mpnnPredict: vi.fn(),
}));
vi.mock("@/services/dl/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/dl/client")>();
  return {
    ...actual,
    dlApi: {
      ...actual.dlApi,
      networks: dlMocks.networks,
      train: dlMocks.train,
      mpnnTrain: dlMocks.mpnnTrain,
      mpnnPredict: dlMocks.mpnnPredict,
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

/** The task-gate fixture — a classification view: the honest gate
 * renders the branch's template with the machine task value riding
 * the {0} slot (the view's own task token, never localized). */
const CLASSIFIED_VIEW: DatasetView = {
  ...MPNN_VIEW,
  task: "classification",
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
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Open the molecular annex's stage the way a user does (the nav rail). */
async function openMolecularLane(): Promise<void> {
  await renderAtStage("D-MPNN — the molecular lane");
  await screen.findByRole("heading", { name: "D-MPNN — the molecular lane" });
}

describe("the DL D-MPNN annex lane under the live locale (phase 6 flight 40)", () => {
  it("renders the two cards' chrome from the dictionary with the machine rows standing", async () => {
    await openMolecularLane();

    // the lineage note + the train card's header/description ride the
    // branch (the English values are the pre-flight literals verbatim)
    expect(screen.getByText(en.dlMpnn.lineageNote)).toBeInTheDocument();
    expect(screen.getByText(en.dlMpnn.trainHeader)).toBeInTheDocument();
    const description = screen.getByText(/re-read server-side/);
    expect(description.textContent ?? "").toContain("the seeded held-out carve");

    // the two placeholder displays ride the branch (unarmed lane)
    expect(
      screen.getByRole("option", { name: en.dlMpnn.datasetOptionPlaceholder }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: en.dlMpnn.smilesOptionPlaceholder }),
    ).toBeInTheDocument();

    // the unarmed predict note rides the branch; the machine knob
    // labels stand verbatim (the route's own vocabulary)
    expect(screen.getByText(en.dlMpnn.predictEmptyNote)).toBeInTheDocument();
    for (const machineLabel of ["hidden", "depth", "epochs", "lr", "seed"]) {
      expect(screen.getByText(machineLabel)).toBeInTheDocument();
    }

    // the train button rides the branch (disabled until the lane is
    // armed — the honest pre-flight gate)
    expect(
      screen.getByRole("button", { name: en.dlMpnn.trainButton }),
    ).toBeDisabled();

    // the train note rides the branch with its machine tokens Latin
    const note = screen.getByText(/The lane rides `POST \/api\/v1\/dl\/mpnn-train`/);
    expect(note.textContent ?? "").toContain("DMPNN");
    expect(note.textContent ?? "").toContain("chemprop");

    // the predict card's header/description ride the branch
    expect(screen.getByText(en.dlMpnn.predictHeader)).toBeInTheDocument();
    const predictDescription = screen.getByText(/over raw SMILES/);
    expect(predictDescription.textContent ?? "").toContain("/api/v1/dl/mpnn-predict");
  });

  it("switches to Persian at runtime: the chrome follows, the tokens stay Latin, the machine rows survive", async () => {
    await openMolecularLane();

    // the English forms stand first
    expect(screen.getByText(en.dlMpnn.trainHeader)).toBeInTheDocument();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });

    // the document-level language follows
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the card header re-renders from the LIVE dictionary
    expect(screen.getByText(fa.dlMpnn.trainHeader)).toBeInTheDocument();
    expect(
      screen.queryByText(en.dlMpnn.trainHeader),
    ).not.toBeInTheDocument();

    // the placeholder displays + the unarmed note follow the branch
    expect(
      screen.getByRole("option", { name: fa.dlMpnn.datasetOptionPlaceholder }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: fa.dlMpnn.smilesOptionPlaceholder }),
    ).toBeInTheDocument();
    expect(screen.getByText(fa.dlMpnn.predictEmptyNote)).toBeInTheDocument();

    // the train note follows with the canonical machine tokens staying
    // Latin inside the Persian prose
    const note = screen.getByText(/برازشِ واقعیِ/);
    expect(note.textContent ?? "").toContain("POST /api/v1/dl/mpnn-train");
    expect(note.textContent ?? "").toContain("DMPNN");
    expect(note.textContent ?? "").toContain("chemprop");

    // the machine knob labels survive verbatim (the route vocabulary)
    for (const machineLabel of ["hidden", "depth", "epochs", "lr", "seed"]) {
      expect(screen.getByText(machineLabel)).toBeInTheDocument();
    }
  });

  it("the dataset pick arms the machine column tokens; the task gate rides the template with the machine task value", async () => {
    await openMolecularLane();

    // the molecular lane's own dataset pick — the SMILES column select
    // populates from the lane's own view with the machine column tokens
    fireEvent.change(screen.getByLabelText("the molecular lane's dataset"), {
      target: { value: "ds-mpnn0001" },
    });
    await screen.findByRole("option", { name: "smiles" });
    const columnSelect = screen.getByLabelText("the SMILES column");
    expect(
      Array.from(columnSelect.querySelectorAll("option")).map(
        (option) => option.value,
      ),
    ).toEqual(["", "smiles"]);
    fireEvent.change(columnSelect, { target: { value: "smiles" } });
    await waitFor(() => {
      expect(screen.getByRole("button", { name: en.dlMpnn.trainButton })).toBeEnabled();
    });

    // the task-gate fixture: a classification view renders the branch's
    // template with the machine task value riding the {0} slot — the
    // honest refusal, and the train button stays disabled
    datasetsMocks.view.mockResolvedValue(CLASSIFIED_VIEW);
    fireEvent.change(screen.getByLabelText("the molecular lane's dataset"), {
      target: { value: "ds-mpnn0001" },
    });
    const gate = await screen.findByText(/the D-MPNN is a regressor/);
    expect(gate.textContent ?? "").toContain("this dataset's task is classification");
    expect(
      screen.getByRole("button", { name: en.dlMpnn.trainButton }),
    ).toBeDisabled();
    expect(dlMocks.mpnnTrain).not.toHaveBeenCalled();
  });

  it("renders the annex in Persian from the start through the flight-4 stage vocabulary", async () => {
    // the stage nav itself rides the flight-4 stage vocabulary, so
    // the Persian-labeled button opens the annex
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /مسیرِ مولکولی/ }),
    );
    await waitFor(() => {
      expect(screen.getByText(fa.dlMpnn.predictEmptyNote)).toBeInTheDocument();
    });
    expect(
      screen.queryByText(en.dlMpnn.predictEmptyNote),
    ).not.toBeInTheDocument();

    // the machine knob labels stand under the Persian locale too (the
    // route's own vocabulary — hidden/depth/seed stay Latin page-local)
    expect(screen.getByText("seed")).toBeInTheDocument();
    expect(screen.getByText("depth")).toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the canonical header Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.dlMpnn).sort()).toEqual(
      Object.keys(en.dlMpnn).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    expect(en.dlMpnn.trainHeader).toBe("Train over a SMILES column");
    expect(en.dlMpnn.datasetOptionPlaceholder).toBe("— pick a dataset —");
    expect(en.dlMpnn.smilesOptionPlaceholder).toBe("— pick —");
    expect(en.dlMpnn.taskGateTemplate).toBe(
      "this dataset's task is {0} — the D-MPNN is a regressor; the lane needs a regression target (the route's own refusal)",
    );
    expect(en.dlMpnn.predictEmptyNote).toBe("train a molecular model above first");
    expect(en.dlMpnn.predictResultTemplate).toBe("{0} prediction(s) · {1} rejected");
    expect(en.dlMpnn.rejectedCellTemplate).toBe("rejected: {0}");
    expect(en.dlMpnn.headerRow).toBe("row");
    expect(en.dlMpnn.headerPrediction).toBe("prediction");

    // the machine tokens stay Latin inside the Persian prose
    for (const token of ["POST /api/v1/dl/mpnn-train", "DMPNN", "chemprop"]) {
      expect(fa.dlMpnn.trainNote).toContain(token);
    }
    expect(fa.dlMpnn.predictDescription).toContain("/api/v1/dl/mpnn-predict");
    expect(fa.dlMpnn.smilesInputLabel).toContain("SMILES");

    // the canonical-token key keeps the Latin form in BOTH locales
    // (the SMILES header — the SMILES vocabulary never translates)
    expect(fa.dlMpnn.headerSmiles).toBe(en.dlMpnn.headerSmiles);
    expect(en.dlMpnn.headerSmiles).toBe("SMILES");

    // the Persian branch is real Persian (every OTHER value carries
    // Arabic-script characters)
    const canonicalTokenKeys = new Set(["headerSmiles"]);
    for (const [key, value] of Object.entries(fa.dlMpnn)) {
      if (canonicalTokenKeys.has(key)) {
        continue;
      }
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
