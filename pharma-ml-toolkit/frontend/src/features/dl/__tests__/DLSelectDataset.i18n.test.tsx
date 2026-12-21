import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./dlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 17 — the DL page-body's Select Dataset lane,
 * the SECOND workspace of the standing two-workspaces directive
 * opening) — the lane rides the live locale: the §6.2 orientation
 * prose pair (the overviewExtra's caller-owned honesty statement, the
 * mlSelectDataset precedent) through the new ``dlSelectDataset``
 * branch, and the registry table's chrome through the SHARED
 * ``datasetsInspect`` branch (the r491 shared-branch precedent — the
 * DATASET REGISTRY's own vocabulary, the same six headers the
 * Datasets Inspect and ML Select Dataset stages render, read
 * cross-page so the chrome can never fork). The empty-registry
 * pointer (its own sentence, distinct from the Datasets page's
 * "import one above") rides the page's own branch.
 *
 * The English values are byte-identical to the page's pre-flight
 * literals (the JSX `&apos;` entity normalized to the rendered
 * apostrophe); every VALUE stays machine — the dataset names, the ids,
 * the row/column counts, the created timestamps, the backend's
 * target/task vocabulary, the "—" fallbacks — so only the chrome
 * localizes. The machine tokens (`training.metrics`,
 * `/api/v1/ml/predict`, joblib, Python, API) stay Latin inside the
 * Persian prose.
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
  dropped_columns: [],
  categorical_columns: [],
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

describe("the DL Select Dataset lane under the live locale (phase 6 flight 17)", () => {
  it("renders the registry chrome from the SHARED branch with the machine rows", async () => {
    await renderAtStage("Select Dataset");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    // the registry table's chrome rides the SHARED datasetsInspect
    // branch (the registry's own vocabulary — the English values are
    // the pre-flight literals verbatim, the same headers the
    // Datasets/ML registries render)
    expect(screen.getByText(en.datasetsInspect.headerName)).toBeInTheDocument();
    expect(screen.getByText(en.datasetsInspect.headerRows)).toBeInTheDocument();
    expect(screen.getByText(en.datasetsInspect.headerColumns)).toBeInTheDocument();
    expect(screen.getByText(en.datasetsInspect.headerTarget)).toBeInTheDocument();
    expect(screen.getByText(en.datasetsInspect.headerTask)).toBeInTheDocument();
    expect(screen.getByText(en.datasetsInspect.headerCreated)).toBeInTheDocument();

    // the machine rows survive verbatim (the values never localize)
    expect(screen.getByText("torch-fixture.csv")).toBeInTheDocument();
    expect(screen.getByText("24")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("y")).toBeInTheDocument();
    expect(screen.getByText("classification")).toBeInTheDocument();
    expect(screen.getByText("2026-11-28T00:00:00Z")).toBeInTheDocument();
  });

  it("renders the overview's §6.2 orientation prose from the dictionary and switches it at runtime with the tokens Latin", async () => {
    await renderAtStage();

    // the orientation pair rides the dlSelectDataset branch (the
    // English values are the pre-flight literals verbatim)
    expect(
      screen.getByText(en.dlSelectDataset.orientationWorkflow),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dlSelectDataset.orientationHonesty),
    ).toBeInTheDocument();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });

    // the orientation pair re-renders from the LIVE dictionary with
    // the canonical machine tokens staying Latin inside the Persian
    const p2 = screen.getByText(/وضعیت، با صداقت/);
    expect(p2.textContent ?? "").toContain("training.metrics");
    expect(p2.textContent ?? "").toContain("/api/v1/ml/predict");
    expect(p2.textContent ?? "").toContain("joblib");
    expect(
      screen.queryByText(en.dlSelectDataset.orientationHonesty),
    ).not.toBeInTheDocument();
    // the API token stays Latin in P1
    const p1 = screen.getByText(/گردش‌کارِ کاملِ متوالی/);
    expect(p1.textContent ?? "").toContain("Python");
  });

  it("switches to Persian at runtime: the chrome follows, the machine values survive, the tokens stay Latin", async () => {
    await renderAtStage("Select Dataset");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    // the English forms stand first
    expect(screen.getByText(en.datasetsInspect.headerName)).toBeInTheDocument();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });

    // the document-level language follows
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the registry chrome follows the SHARED branch's Persian twin
    expect(screen.getByText(fa.datasetsInspect.headerName)).toBeInTheDocument();
    expect(screen.getByText(fa.datasetsInspect.headerRows)).toBeInTheDocument();
    expect(screen.getByText(fa.datasetsInspect.headerColumns)).toBeInTheDocument();
    expect(screen.getByText(fa.datasetsInspect.headerTarget)).toBeInTheDocument();
    expect(screen.getByText(fa.datasetsInspect.headerTask)).toBeInTheDocument();
    expect(screen.getByText(fa.datasetsInspect.headerCreated)).toBeInTheDocument();
    expect(
      screen.queryByText(en.datasetsInspect.headerName),
    ).not.toBeInTheDocument();

    // the machine rows survive verbatim inside the Persian chrome
    expect(screen.getByText("torch-fixture.csv")).toBeInTheDocument();
    expect(screen.getByText("classification")).toBeInTheDocument();
    expect(screen.getByText("2026-11-28T00:00:00Z")).toBeInTheDocument();
  });

  it("the empty-registry pointer rides the page's own branch under the live locale", async () => {
    // the pointer is its OWN sentence (distinct from the Datasets
    // page's "import one above" lane) — render with an empty registry
    // from the start, in Persian from the start
    datasetsMocks.list.mockResolvedValue({ datasets: [] });
    getSettingsStore().update({ language: "fa" });
    renderAtStage();
    // the stage nav itself rides the flight-4 stage vocabulary — the
    // Persian-labeled button opens the stage
    await userEvent.click(
      screen.getByRole("button", { name: /انتخاب مجموعه‌داده/ }),
    );
    await waitFor(() => {
      expect(screen.getByText(fa.dlSelectDataset.emptyRegistry)).toBeInTheDocument();
    });
    expect(
      screen.queryByText(en.dlSelectDataset.emptyRegistry),
    ).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.dlSelectDataset).sort()).toEqual(
      Object.keys(en.dlSelectDataset).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    expect(en.dlSelectDataset.orientationWorkflow).toBe(
      "The complete sequential workflow — select dataset, validate, preprocess, select the torch architecture, configure the model and the training, train, monitor the live loss and validation curves, evaluate, inspect predictions, visualize, save the checkpoint, export — every step runs the real Python backend through the local API.",
    );
    expect(en.dlSelectDataset.orientationHonesty.startsWith("State, honestly: the train lane runs as a managed background job")).toBe(true);
    expect(en.dlSelectDataset.orientationHonesty.endsWith("No feature on this page is a claim that was not executed.")).toBe(true);
    expect(en.dlSelectDataset.emptyRegistry).toBe(
      "No datasets registered yet — import one in the Datasets workspace.",
    );

    // the machine tokens stay Latin inside the Persian prose
    for (const token of ["training.metrics", "/api/v1/ml/predict", "joblib"]) {
      expect(fa.dlSelectDataset.orientationHonesty).toContain(token);
    }
    expect(fa.dlSelectDataset.orientationWorkflow).toContain("Python");
    expect(fa.dlSelectDataset.orientationWorkflow).toContain("API");

    // the Persian branches are real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.dlSelectDataset)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
