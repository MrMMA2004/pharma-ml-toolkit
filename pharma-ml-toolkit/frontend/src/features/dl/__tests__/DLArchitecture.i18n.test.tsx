import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 22 — the DL page-body's Select Architecture
 * lane, the Deep Learning workspace continuing, the third round of
 * the four-rounds firing) — the lane rides the live locale through
 * the new ``dlArchitecture`` branch: the catalog table's six column
 * headers, the GPU cell's template and its not-stated fallback, the
 * selected-row marker, the task-mismatch cell with its tooltip
 * template, the two empty-catalog rows, the table note, and the
 * selected-entry card's description/GPU/signature templates.
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; every VALUE stays machine — the network/class/task/
 * engine/defaults vocabulary, the GPU classification and device
 * parameter, the catalog notes, the hyperparameter key vocabulary —
 * so only the chrome localizes (the GPU header and the GPU cell
 * template keep the canonical Latin token form in both locales).
 * The machine tokens (GPU, torch, 422) stay Latin inside the Persian
 * prose.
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

/** The task-mismatch lane: the dataset's task is SUITED (regression)
 * but differs from the classifier family's task — the classifier rows
 * stay disabled with the branch's mismatch cell and the tooltip
 * template filled with the machine task vocabulary (selectedTask null
 * would leave ALL rows usable, so the fixture rides a real task). */
const MISMATCHED_DATASET: DatasetView = {
  ...DATASET,
  dataset_id: "ds-2",
  name: "regression-fixture.csv",
  task: "regression",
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
      gpu_support: {
        classification: "cpu-first",
        device_param: "device",
        note: "The tabular families train CPU-first; the device parameter is accepted but the estimator does not dispatch CUDA itself.",
      },
    },
    {
      network: "deep_mlp_regressor",
      class: "DeepMLPRegressor",
      module: "pharmaml.ml.neural",
      task: "regression",
      engine: "torch",
      defaults: { epochs: 120 },
      train_url: "/api/v1/dl/train",
      gpu_support: null,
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

/** Open the Select Architecture stage with the fixture dataset
 * selected first (the row click at the Select Dataset stage drives
 * the selection exactly the way a user does). */
async function openArchitectureWithSelection(): Promise<void> {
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
}

describe("the DL Select Architecture lane under the live locale (phase 6 flight 22)", () => {
  it("renders the catalog table's chrome from the dictionary with the machine rows standing", async () => {
    await openArchitectureWithSelection();

    // the six column headers ride the branch (the English values are
    // the pre-flight literals verbatim)
    for (const header of [
      "Network",
      "Class",
      "Task",
      "Engine",
      "Signature defaults",
      "GPU",
    ]) {
      expect(
        screen.getByRole("columnheader", { name: header }),
      ).toBeInTheDocument();
    }

    // the machine rows stand (the catalog's own vocabulary — both
    // rows carry the same engine/defaults, so the exact-match lookups
    // are plural)
    expect(screen.getByText("DeepMLPClassifier")).toBeInTheDocument();
    expect(screen.getAllByText("torch").length).toBeGreaterThan(0);
    expect(screen.getAllByText("epochs=120").length).toBeGreaterThan(0);

    // the GPU cell rides the template with the machine classification
    // and device param (the canonical Latin token form)
    expect(screen.getByText("GPU: cpu-first — device")).toBeInTheDocument();
    expect(screen.getByText("GPU: not stated by this catalog")).toBeInTheDocument();

    // the table note rides the branch (the pre-flight literal verbatim)
    expect(screen.getByText(en.dlArchitecture.tableNote)).toBeInTheDocument();
  });

  it("the selected-entry card rides the branch templates with the machine vocabulary", async () => {
    await openArchitectureWithSelection();

    // the row click drives the selection exactly the way a user does
    await userEvent.click(screen.getByText("deep_mlp_classifier"));

    // the selected marker rides the branch
    expect(screen.getByText(en.dlArchitecture.selectedMarker)).toBeInTheDocument();

    // the card's title is the machine class (the class name renders
    // in the table row AND the card title — the existence proof is
    // plural); the description rides the template with the machine
    // module/engine/task values
    expect(screen.getAllByText("DeepMLPClassifier").length).toBeGreaterThan(1);
    expect(
      screen.getByText("pharmaml.ml.neural · engine torch · classification"),
    ).toBeInTheDocument();

    // the GPU support note rides the template with the machine
    // classification, device param, and the catalog's own note
    const gpuNote = screen.getByText(/GPU support: cpu-first/);
    expect(gpuNote.textContent ?? "").toContain("device");
    expect(gpuNote.textContent ?? "").toContain("request parameter");
    expect(gpuNote.textContent ?? "").toContain(
      "The tabular families train CPU-first",
    );

    // the signature note rides the template with the machine
    // hyperparameter vocabulary (the backend's own key list)
    const sigNote = screen.getByText(/The full signature defaults/);
    expect(sigNote.textContent ?? "").toContain("hidden_layers");
    expect(sigNote.textContent ?? "").toContain("422");
  });

  it("the task-mismatch row: the cell rides the branch, the tooltip template carries the machine values", async () => {
    // the regression fixture: the dataset's task is suited but
    // differs from the classifier family — the classifier rows stay
    // disabled with the branch's cell and the tooltip template
    datasetsMocks.list.mockResolvedValue({ datasets: [MISMATCHED_DATASET] });
    datasetsMocks.view.mockResolvedValue(MISMATCHED_DATASET);
    await renderAtStage("Select Dataset");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });
    await userEvent.click(screen.getByText("regression-fixture.csv"));
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-2");
    });
    await gotoStage("Select Architecture");
    await waitFor(() => {
      expect(screen.getAllByText("deep_mlp_classifier").length).toBeGreaterThan(0);
    });

    // the mismatch cell rides the page's own branch (the backend's
    // own task vocabulary stays machine inside the tooltip)
    const cell = screen.getByText(en.dlArchitecture.mismatchCell);
    expect(cell.textContent ?? "").toContain("422");
    expect(
      screen.getByTitle(
        "network deep_mlp_classifier is a classification family but the dataset is regression",
      ),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine rows and the canonical tokens survive", async () => {
    await openArchitectureWithSelection();

    // the English forms stand first
    expect(
      screen.getByRole("columnheader", { name: "Network" }),
    ).toBeInTheDocument();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });

    // the document-level language follows
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the headers follow the Persian branch
    expect(
      screen.getByRole("columnheader", { name: fa.dlArchitecture.headerNetwork }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: fa.dlArchitecture.headerSignatureDefaults }),
    ).toBeInTheDocument();

    // the machine rows survive (the catalog's own vocabulary)
    expect(screen.getByText("DeepMLPClassifier")).toBeInTheDocument();
    expect(screen.getAllByText("epochs=120").length).toBeGreaterThan(0);

    // the GPU cell keeps the canonical Latin token form with the
    // machine values
    expect(screen.getByText("GPU: cpu-first — device")).toBeInTheDocument();

    // the table note follows with the torch token staying Latin
    const note = screen.getByText(/چهار خانوادهٔ جدولیِ torch/);
    expect(note.textContent ?? "").toContain("torch");
    expect(
      screen.queryByText(en.dlArchitecture.tableNote),
    ).not.toBeInTheDocument();
  });

  it("the empty-catalog rows ride the branch under the live locale", async () => {
    // the catalog carried no entries and no error — the honest
    // empty row rides the branch
    dlMocks.networks.mockResolvedValue({ networks: [] });
    await renderAtStage("Select Dataset");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });
    await userEvent.click(screen.getByText(DATASET.name));
    await gotoStage("Select Architecture");
    expect(
      screen.getByText(en.dlArchitecture.catalogEmptyRow),
    ).toBeInTheDocument();

    // the runtime switch — the empty row follows the branch
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    expect(
      screen.getByText(fa.dlArchitecture.catalogEmptyRow),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(en.dlArchitecture.catalogEmptyRow),
    ).not.toBeInTheDocument();
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    // the stage nav itself rides the flight-4 stage vocabulary, so
    // the Persian-labeled button opens the stage
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /انتخاب معماری/ }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole("columnheader", { name: fa.dlArchitecture.headerNetwork }),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByRole("columnheader", { name: "Network" }),
    ).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.dlArchitecture).sort()).toEqual(
      Object.keys(en.dlArchitecture).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    expect(en.dlArchitecture.headerNetwork).toBe("Network");
    expect(en.dlArchitecture.headerSignatureDefaults).toBe("Signature defaults");
    expect(en.dlArchitecture.gpuCellTemplate).toBe("GPU: {0} — {1}");
    expect(en.dlArchitecture.gpuNotStated).toBe("GPU: not stated by this catalog");
    expect(en.dlArchitecture.selectedMarker).toBe("selected");
    expect(en.dlArchitecture.mismatchCell).toBe("task mismatch — the backend's 422");
    expect(en.dlArchitecture.mismatchTitleTemplate).toBe(
      "network {0} is a {1} family but the dataset is {2}",
    );
    expect(en.dlArchitecture.catalogEmptyRow).toBe("the torch catalog carried no entries");
    expect(en.dlArchitecture.cardDescriptionTemplate).toBe("{0} · engine {1} · {2}");
    expect(en.dlArchitecture.signatureNoteTemplate).toContain(
      "the vocabulary is {0}).",
    );

    // the machine tokens stay Latin inside the Persian prose
    for (const token of ["torch"]) {
      expect(fa.dlArchitecture.catalogEmptyRow).toContain(token);
    }
    expect(fa.dlArchitecture.mismatchCell).toContain("422");
    expect(fa.dlArchitecture.signatureNoteTemplate).toContain("422");

    // the two canonical-token keys keep the Latin form in BOTH
    // locales (the GPU header and the GPU cell template — the CPU/
    // RAM/PID/GPU canonical-token rule); every OTHER value carries
    // Arabic-script characters (the Persian branch is real Persian)
    const canonicalTokenKeys = new Set(["headerGpu", "gpuCellTemplate"]);
    for (const [key, value] of Object.entries(fa.dlArchitecture)) {
      if (canonicalTokenKeys.has(key)) {
        expect(value).toBe(
          (en.dlArchitecture as Record<string, string>)[key],
        );
        continue;
      }
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
