import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 15 — the ML page-body's Select Dataset lane,
 * the SECOND workspace of the two-workspaces directive) — the lane
 * rides the live locale: the §6.2 orientation prose pair (the
 * overviewExtra's caller-owned honesty statement) through the new
 * ``mlSelectDataset`` branch, and the registry table's chrome + the
 * selected card's profile line through the SHARED ``datasetsInspect``
 * branch (the r490 shared-branch precedent — the DATASET REGISTRY's
 * own vocabulary, the same literals the Datasets Inspect stage
 * renders). The empty-registry pointer (its own sentence, distinct
 * from the Datasets page's) and the selected card's §17.1
 * control-plane note ride the page's own branch.
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; every VALUE stays machine — the dataset names, the ids,
 * the row/column counts, the feature counts, the target/task
 * vocabulary, the created timestamps, the "—" fallbacks — so only the
 * chrome localizes. The machine tokens (REST, Plotly, SHAP, x_test,
 * shap_summary, dataset_id, §17.1) stay Latin inside the Persian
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

const mlMocks = vi.hoisted(() => ({
  trained: vi.fn(),
  catalog: vi.fn(),
}));
vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    mlApi: {
      ...actual.mlApi,
      trained: mlMocks.trained,
      catalog: mlMocks.catalog,
    },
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
  name: "scaffold-fixture.csv",
  source_filename: "scaffold-fixture.csv",
  size_bytes: 512,
  shape: [12, 4],
  columns: ["smiles", "grp", "x"],
  target: "y",
  task: "classification",
  n_features: 1,
  feature_names: ["x"],
  classes: [0, 1],
  class_counts: { "0": 6, "1": 6 },
  dropped_columns: [],
  categorical_columns: ["smiles", "grp"],
  summary: {},
  created_at: "2026-11-28T00:00:00Z",
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockReset().mockResolvedValue(DATASET);
  mlMocks.trained.mockReset().mockResolvedValue({ models: [] });
  // the catalog fetch fires on the dataset selection (task-synced) —
  // the effect chains .then directly, so the mock must resolve
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the ML Select Dataset lane under the live locale (phase 6 flight 15)", () => {
  it("renders the orientation prose from the dictionary and the registry chrome from the SHARED branch", async () => {
    await renderAtStage("Select Dataset");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    // the registry table's chrome rides the SHARED datasetsInspect
    // branch (the registry's own vocabulary — the English values are
    // the pre-flight literals verbatim)
    expect(screen.getByText(en.datasetsInspect.headerName)).toBeInTheDocument();
    expect(screen.getByText(en.datasetsInspect.headerRows)).toBeInTheDocument();
    expect(screen.getByText(en.datasetsInspect.headerColumns)).toBeInTheDocument();
    expect(screen.getByText(en.datasetsInspect.headerTarget)).toBeInTheDocument();
    expect(screen.getByText(en.datasetsInspect.headerTask)).toBeInTheDocument();
    expect(screen.getByText(en.datasetsInspect.headerCreated)).toBeInTheDocument();

    // the machine rows survive verbatim (the values never localize)
    expect(screen.getByText("scaffold-fixture.csv")).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.getByText("y")).toBeInTheDocument();
    expect(screen.getByText("classification")).toBeInTheDocument();
    expect(screen.getByText("2026-11-28T00:00:00Z")).toBeInTheDocument();

    // the registry row click opens the selected card (no auto-select —
    // the row click drives the selection like a user does)
    await userEvent.click(screen.getByText("scaffold-fixture.csv"));
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
    });

    // the selected card's profile line rides the shared five-slot
    // template with the machine slots
    expect(
      screen.getByText("12 rows × 4 columns · 1 numeric features · target y · task classification"),
    ).toBeInTheDocument();

    // the §17.1 control-plane note rides the page's own branch with
    // the dataset_id token verbatim inside it
    expect(
      screen.getByText(
        /reference this dataset_id; the authoritative frame stays/i,
      ),
    ).toBeInTheDocument();
  });

  it("renders the overview's §6.2 orientation prose from the dictionary", async () => {
    await renderAtStage();

    // the orientation pair rides the mlSelectDataset branch (the
    // English values are the pre-flight literals verbatim)
    expect(
      screen.getByText(en.mlSelectDataset.orientationWorkflow),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.mlSelectDataset.orientationHonesty),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine values survive, the tokens stay Latin", async () => {
    await renderAtStage("Select Dataset");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    // the English forms stand first
    expect(screen.getByText(en.datasetsInspect.headerName)).toBeInTheDocument();

    // the registry row click opens the selected card BEFORE the switch
    await userEvent.click(screen.getByText("scaffold-fixture.csv"));
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
    });
    expect(
      screen.getByText(en.mlSelectDataset.controlPlaneNote),
    ).toBeInTheDocument();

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
    // (the name now rides both the registry row and the selected
    // card's title — findAllByText carries the multiple matches)
    expect(
      await screen.findAllByText("scaffold-fixture.csv"),
    ).not.toHaveLength(0);
    expect(screen.getByText("classification")).toBeInTheDocument();
    expect(screen.getByText("2026-11-28T00:00:00Z")).toBeInTheDocument();

    // the selected card's profile line rides the shared Persian
    // template with the machine slots untouched
    expect(
      screen.getByText(
        "12 ردیف × 4 ستون · 1 ویژگیِ عددی · هدف y · وظیفه classification",
      ),
    ).toBeInTheDocument();

    // the control-plane note rides the page's Persian branch with the
    // dataset_id and §17.1 tokens staying Latin inside the Persian
    const note = screen.getByText(/ارجاع می‌دهند/);
    expect(note).toBeInTheDocument();
    expect(note.textContent ?? "").toContain("dataset_id");
    expect(note.textContent ?? "").toContain("قاعدهٔ صفحهٔ فرمان");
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
      expect(screen.getByText(fa.mlSelectDataset.emptyRegistry)).toBeInTheDocument();
    });
    expect(
      screen.queryByText(en.mlSelectDataset.emptyRegistry),
    ).not.toBeInTheDocument();
  });

  it("the overview's orientation prose switches at runtime with the tokens Latin inside the Persian", async () => {
    await renderAtStage();

    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });

    // the orientation pair re-renders from the LIVE dictionary
    expect(
      screen.getByText(fa.mlSelectDataset.orientationWorkflow),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.mlSelectDataset.orientationHonesty),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(en.mlSelectDataset.orientationWorkflow),
    ).not.toBeInTheDocument();

    // the canonical machine tokens stay Latin inside the Persian prose
    const p2 = screen.getByText(/وضعیت، با صداقت/);
    for (const token of ["REST", "Plotly", "SHAP", "x_test", "shap_summary"]) {
      expect(p2.textContent ?? "").toContain(token);
    }
    // the API token stays Latin in P1
    const p1 = screen.getByText(/گردش‌کارِ کاملِ متوالی/);
    expect(p1.textContent ?? "").toContain("Python");
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlSelectDataset).sort()).toEqual(
      Object.keys(en.mlSelectDataset).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    expect(en.mlSelectDataset.orientationWorkflow).toBe(
      "The complete sequential workflow — select dataset, target and features, preprocess, configure split/CV, algorithm, hyperparameters, train, evaluate, compare, applicability domain, semi-supervised learning, explainability, export — every step runs the real Python backend through the local API.",
    );
    expect(en.mlSelectDataset.orientationHonesty.startsWith("State, honestly: the train and semi-supervised lanes run as managed background jobs")).toBe(true);
    expect(en.mlSelectDataset.orientationHonesty.endsWith("No feature on this page is a claim that was not executed.")).toBe(true);
    expect(en.mlSelectDataset.emptyRegistry).toBe(
      "No datasets registered yet — import one in the Datasets workspace.",
    );
    expect(en.mlSelectDataset.controlPlaneNote).toBe(
      "The registered dataset's own view — the training, prediction and applicability-domain lanes below all reference this dataset_id; the authoritative frame stays server-side (the control-plane rule).",
    );

    // the machine tokens stay Latin inside the Persian prose
    for (const token of ["REST", "Plotly", "SHAP", "x_test", "shap_summary"]) {
      expect(fa.mlSelectDataset.orientationHonesty).toContain(token);
    }
    expect(fa.mlSelectDataset.orientationWorkflow).toContain("Python");
    expect(fa.mlSelectDataset.controlPlaneNote).toContain("dataset_id");
    expect(fa.mlSelectDataset.controlPlaneNote).toContain("قاعدهٔ صفحهٔ فرمان");

    // the Persian branches are real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.mlSelectDataset)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
