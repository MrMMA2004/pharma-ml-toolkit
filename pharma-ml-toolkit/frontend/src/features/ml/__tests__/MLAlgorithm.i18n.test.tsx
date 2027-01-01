import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 23 — the ML page-body's Select Algorithm lane,
 * the Machine Learning workspace continuing, the fourth round of the
 * four-rounds firing closing) — the lane rides the live locale through
 * the new ``mlAlgorithm`` branch: the empty-state pointer (no suited
 * dataset), the task-filter line with its busy suffix, the catalog
 * table's four column headers, the availability cell's vocabulary
 * with the requires template, the empty-catalog row, and the
 * one-source-of-truth table note.
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; every VALUE stays machine — the entry names, the task
 * vocabulary, the availability, the requires dependency names, the
 * notes, the MEASURED compute note (the host's own report, rendered
 * verbatim, never localized) — so only the chrome localizes. The
 * machine tokens (classification / regression, list_models) stay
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
  name: "catalog-fixture.csv",
  source_filename: "catalog-fixture.csv",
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

/** The catalog fixture: one available entry and one unavailable entry
 * (with its optional dependency) — both machine rows render through the
 * localized chrome. */
const CATALOG = {
  models: [
    {
      name: "random_forest",
      task: "classification",
      available: true,
      requires: null,
      notes: "The bagged-tree ensemble family.",
    },
    {
      name: "xgboost",
      task: "classification",
      available: false,
      requires: "xgboost",
      notes: "The boosting family.",
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockReset().mockResolvedValue(DATASET);
  mlMocks.trained.mockReset().mockResolvedValue({ models: [] });
  // the catalog fetch fires on the dataset selection (task-synced) —
  // the effect chains .then directly, so the mock must resolve
  mlMocks.catalog.mockReset().mockResolvedValue(CATALOG);
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Open the Select Algorithm stage with the fixture dataset selected
 * first (the row click at the Select Dataset stage drives the
 * selection exactly the way a user does). */
async function openAlgorithmWithSelection(): Promise<void> {
  await renderAtStage("Select Dataset");
  await waitFor(() => {
    expect(datasetsMocks.list).toHaveBeenCalled();
  });
  await userEvent.click(screen.getByText(DATASET.name));
  await waitFor(() => {
    expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
  });
  await userEvent.click(
    screen.getByRole("button", { name: /Select Algorithm/ }),
  );
  await waitFor(() => {
    expect(screen.getAllByText("random_forest").length).toBeGreaterThan(0);
  });
}

describe("the ML Select Algorithm lane under the live locale (phase 6 flight 23)", () => {
  it("renders the catalog chrome from the dictionary with the machine rows standing", async () => {
    await openAlgorithmWithSelection();

    // the four column headers ride the branch (the English values are
    // the pre-flight literals verbatim)
    for (const header of ["Name", "Task", "Available", "Notes"]) {
      expect(
        screen.getByRole("columnheader", { name: header }),
      ).toBeInTheDocument();
    }

    // the task-filter line rides the template with the machine task
    expect(screen.getByText("task filter: classification")).toBeInTheDocument();

    // the machine rows stand (the catalog's own vocabulary)
    expect(screen.getByText("random_forest")).toBeInTheDocument();
    expect(screen.getByText("The bagged-tree ensemble family.")).toBeInTheDocument();

    // the availability vocabulary rides the branch with the machine
    // requires slot
    expect(screen.getByText("yes")).toBeInTheDocument();
    expect(screen.getByText("unavailable (requires xgboost)")).toBeInTheDocument();

    // the one-source-of-truth note rides the branch (the pre-flight
    // literal verbatim, the list_models token machine)
    expect(screen.getByText(en.mlAlgorithm.tableNote)).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine rows and the tokens survive", async () => {
    await openAlgorithmWithSelection();

    // the English forms stand first
    expect(
      screen.getByRole("columnheader", { name: "Name" }),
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
      screen.getByRole("columnheader", { name: fa.mlAlgorithm.headerName }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: fa.mlAlgorithm.headerAvailable }),
    ).toBeInTheDocument();

    // the task-filter line follows the template with the machine task
    expect(screen.getByText("پالایهٔ کار: classification")).toBeInTheDocument();

    // the availability vocabulary follows with the machine requires slot
    expect(screen.getByText(fa.mlAlgorithm.availableYes)).toBeInTheDocument();
    expect(
      screen.getByText("ناموجود (نیازمندِ xgboost)"),
    ).toBeInTheDocument();

    // the machine rows survive (the catalog's own vocabulary)
    expect(screen.getByText("random_forest")).toBeInTheDocument();
    expect(screen.getByText("The boosting family.")).toBeInTheDocument();

    // the table note follows with the list_models token staying Latin
    const note = screen.getByText(/یک منبعِ حقیقت: تصویرِ list_models/);
    expect(note.textContent ?? "").toContain("list_models");
    expect(
      screen.queryByText(en.mlAlgorithm.tableNote),
    ).not.toBeInTheDocument();
  });

  it("the row click drives the machine selection: the Train button arms for the available entry only", async () => {
    await openAlgorithmWithSelection();

    // the unavailable row's click is refused (the machine VALUE — no
    // selection fires for an entry whose dependency is not built)
    await userEvent.click(screen.getByText("xgboost"));
    await gotoStage("Train");
    expect(
      screen.getByRole("button", { name: /Train the model/ }),
    ).toBeDisabled();

    // the available row's click arms the drive (back to the stage —
    // the shell renders one stage at a time, page state rides along)
    await gotoStage("Select Algorithm");
    await waitFor(() => {
      expect(screen.getAllByText("random_forest").length).toBeGreaterThan(0);
    });
    await userEvent.click(screen.getAllByText("random_forest")[0]!);
    await gotoStage("Train");
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /Train the model/ }),
      ).toBeEnabled();
    });
  });

  it("the empty-state pointer and the empty-catalog row ride the branch under the live locale", async () => {
    // no dataset selected — the stage renders its empty state (the
    // single render drives the whole member: the empty state first,
    // then the selection through the same DOM)
    await renderAtStage("Select Algorithm");
    expect(screen.getByText(en.mlAlgorithm.emptyState)).toBeInTheDocument();

    // an empty catalog renders the honest empty row (a dataset is
    // selected; the catalog fetch resolves with no entries)
    mlMocks.catalog.mockResolvedValue({ models: [] });
    await gotoStage("Select Dataset");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });
    await userEvent.click(screen.getByText(DATASET.name));
    await gotoStage("Select Algorithm");
    await waitFor(() => {
      expect(
        screen.getByText(en.mlAlgorithm.catalogEmptyRow),
      ).toBeInTheDocument();
    });

    // the runtime switch — the empty row follows the branch
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    expect(
      screen.getByText(fa.mlAlgorithm.catalogEmptyRow),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(en.mlAlgorithm.catalogEmptyRow),
    ).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlAlgorithm).sort()).toEqual(
      Object.keys(en.mlAlgorithm).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    expect(en.mlAlgorithm.emptyState).toBe(
      "Select a dataset whose task is one of the registry's two (classification / regression) — the catalog filter syncs with the dataset's own task.",
    );
    expect(en.mlAlgorithm.taskFilterTemplate).toBe("task filter: {0}");
    expect(en.mlAlgorithm.fetchingCatalog).toBe(" — fetching the catalog…");
    expect(en.mlAlgorithm.availableUnavailable).toBe("unavailable");
    expect(en.mlAlgorithm.requiresTemplate).toBe(" (requires {0})");
    expect(en.mlAlgorithm.catalogEmptyRow).toBe(
      "The registry catalog returned no entries for this task.",
    );

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.mlAlgorithm.emptyState).toContain("classification / regression");
    expect(fa.mlAlgorithm.tableNote).toContain("list_models");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.mlAlgorithm)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
