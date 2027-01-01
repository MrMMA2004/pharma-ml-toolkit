import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 37 — the ML page-body's Compare lane, the
 * thirty-rounds firing continuing) — the lane rides the live locale
 * through the new ``mlCompare`` branch: the refresh button, the
 * session count template, the table's chrome column headers (Name /
 * Task / Created — the payload's own projection headers model_id, CV
 * mean, CV std, CV scores, fit s, train rows stay machine page-local),
 * the empty row, and the sort note.
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; every VALUE stays machine — the registry rows (the model
 * names/ids/tasks, the CV numbers, the fit seconds, the train row
 * counts, the timestamps). The machine tokens (CV mean, tune) stay
 * Latin inside the Persian prose.
 *
 * Services are mocked at the network boundary only; the page, its
 * subcomponents, their state machines, and the DOM are the real ones.
 */

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn(), view: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list, view: datasetsMocks.view },
}));

const mlMocks = vi.hoisted(() => ({
  trained: vi.fn(),
  catalog: vi.fn(),
  trainedView: vi.fn(),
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
      trainedView: mlMocks.trainedView,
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
  name: "compare-fixture.csv",
  source_filename: "compare-fixture.csv",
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

/** The session registry's own rows — one with CV scores and one
 * without (the — em-dash fallbacks the sort note states). */
const TRAINED_WITH_CV = {
  model_id: "tm-cv",
  name: "random_forest",
  task: "classification",
  dataset_id: "ds-1",
  target: "y",
  features: ["x"],
  n_train_rows: 8,
  best_params: {},
  cv_scores: [0.9, 0.91],
  cv_mean: 0.905,
  cv_std: 0.005,
  fit_seconds: 0.02,
  created_at: "2026-11-28T00:00:01Z",
};

const TRAINED_WITHOUT_CV = {
  model_id: "tm-nocv",
  name: "svc",
  task: "classification",
  dataset_id: "ds-1",
  target: "y",
  features: ["x"],
  n_train_rows: 8,
  best_params: {},
  cv_scores: null,
  cv_mean: null,
  cv_std: null,
  fit_seconds: 0.01,
  created_at: "2026-11-28T00:00:02Z",
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockReset().mockResolvedValue(DATASET);
  mlMocks.trained.mockReset().mockResolvedValue({
    models: [TRAINED_WITHOUT_CV, TRAINED_WITH_CV],
  });
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  mlMocks.trainedView.mockReset().mockResolvedValue(TRAINED_WITH_CV);
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the ML Compare lane under the live locale (phase 6 flight 37)", () => {
  it("renders the stage's chrome from the dictionary with the machine rows standing", async () => {
    await renderAtStage("Compare");

    // the refresh button + the session count ride the branch (the
    // English values are the pre-flight literals verbatim)
    expect(
      screen.getByRole("button", { name: en.mlCompare.refreshButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/2 models trained this session/),
    ).toBeInTheDocument();

    // the chrome headers ride the branch; the payload's own
    // projection headers stay machine. The stage ALSO mounts the full
    // ModelRegistry annex (the catalog + trained tables), whose own
    // English columnheaders interleave — Name rides the compare table
    // alone, Task all three tables, Created the compare table plus the
    // annex's trained table
    for (const [header, atLeast] of [
      ["Name", 1],
      ["Task", 3],
      ["Created", 2],
    ] as const) {
      expect(
        screen.getAllByRole("columnheader", { name: header }).length,
      ).toBeGreaterThanOrEqual(atLeast);
    }
    for (const header of [
      "model_id",
      "CV mean",
      "CV std",
      "CV scores",
      "fit s",
      "train rows",
    ]) {
      expect(
        screen.getByRole("columnheader", { name: header }),
      ).toBeInTheDocument();
    }

    // the machine rows stand (the registry's own values, never
    // localized — the CV numbers formatted machine; the model name
    // rides BOTH the compare row and the registry annex's Model cell)
    expect(
      screen.getAllByText("random_forest").length,
    ).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("tm-cv")).toBeInTheDocument();
    expect(screen.getByText("0.9050")).toBeInTheDocument();
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);

    // the sort note rides the branch (the pre-flight literal
    // verbatim, the CV / tune tokens machine)
    expect(screen.getByText(en.mlCompare.sortNote)).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine rows and the tokens survive", async () => {
    await renderAtStage("Compare");

    // the English forms stand first
    expect(
      screen.getByRole("button", { name: en.mlCompare.refreshButton }),
    ).toBeInTheDocument();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });

    // the document-level language follows
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the refresh button + the session count follow the branch with
    // the machine count riding the slot
    expect(
      screen.getByRole("button", { name: fa.mlCompare.refreshButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/2 مدل در این نشست آموزش دیده است/),
    ).toBeInTheDocument();

    // the chrome headers follow; the payload's own projection headers
    // stay machine
    expect(
      screen.getByRole("columnheader", { name: fa.mlCompare.headerName }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: fa.mlCompare.headerTask }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: fa.mlCompare.headerCreated }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "model_id" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "CV mean" }),
    ).toBeInTheDocument();

    // the machine rows survive (the registry's own values — the
    // model name rides BOTH the compare row and the registry annex's
    // Model cell)
    expect(
      screen.getAllByText("random_forest").length,
    ).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("tm-cv")).toBeInTheDocument();
    expect(screen.getByText("0.9050")).toBeInTheDocument();

    // the sort note follows with the tokens staying Latin
    const note = screen.getByText(/مرتب‌شده با CV mean/);
    expect(note.textContent ?? "").toContain("tune");
    expect(
      screen.queryByText(en.mlCompare.sortNote),
    ).not.toBeInTheDocument();
  });

  it("the row click drives the machine selection: the refresh lane re-queries the registry", async () => {
    await renderAtStage("Compare");

    // the refresh button re-queries the session registry (the
    // machine drive)
    await userEvent.click(
      screen.getByRole("button", { name: en.mlCompare.refreshButton }),
    );
    await waitFor(() => {
      expect(mlMocks.trained.mock.calls.length).toBeGreaterThan(1);
    });

    // the row click arms the evaluate lane's model (the machine
    // selection drive)
    await userEvent.click(screen.getByText("tm-cv"));
    await waitFor(() => {
      expect(mlMocks.trainedView).toHaveBeenCalledWith("tm-cv");
    });
  });

  it("the empty registry renders the empty row under the live locale", async () => {
    mlMocks.trained.mockResolvedValue({ models: [] });
    await renderAtStage("Compare");

    // the honest empty row rides the branch
    expect(screen.getByText(en.mlCompare.emptyRow)).toBeInTheDocument();
    expect(
      screen.getByText(/0 models trained this session/),
    ).toBeInTheDocument();

    // the runtime switch — the empty row + the count follow
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    expect(screen.getByText(fa.mlCompare.emptyRow)).toBeInTheDocument();
    expect(
      screen.getByText(/0 مدل در این نشست آموزش دیده است/),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(en.mlCompare.emptyRow),
    ).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlCompare).sort()).toEqual(
      Object.keys(en.mlCompare).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    expect(en.mlCompare.refreshButton).toBe("Refresh the trained registry");
    expect(en.mlCompare.sessionCountTemplate).toBe(
      "{0} models trained this session",
    );
    expect(en.mlCompare.headerName).toBe("Name");
    expect(en.mlCompare.headerTask).toBe("Task");
    expect(en.mlCompare.headerCreated).toBe("Created");
    expect(en.mlCompare.emptyRow).toBe(
      "No trained models in this session yet — train one in stage 7.",
    );
    expect(en.mlCompare.sortNote).toBe(
      "Sorted by CV mean over the session registry's own CV columns — models without CV (tune off, or the semi-supervised registry entries) show — and sort last. Selecting a row arms the Evaluate and Applicability Domain stages with that model's view.",
    );

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.mlCompare.sortNote).toContain("CV mean");
    expect(fa.mlCompare.sortNote).toContain("tune");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.mlCompare)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
