import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 16 — the ML page-body's Target & Features
 * lane, the first workspace of the standing two-workspaces directive
 * continuing) — the lane rides the live locale through the new
 * ``mlTargetFeatures`` branch: the empty-state pointer, the three
 * read-only chip templates (target / task / the numeric-features
 * count) with their fallback values, the feature-chips section title
 * (the FeatureChips component's own chrome — the none fallback and
 * the +N-more overflow template — reads the SAME branch directly),
 * and the loader-policy note.
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; every VALUE stays machine — the backend's target/task
 * vocabulary, the n_features count, the feature column names — so
 * only the chrome localizes. The JSON token stays Latin inside the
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

/** The fallback lane: no target, no task — the chips render their
 * fallback chrome (the machine answer is the absence itself). */
const UNTYPED_DATASET: DatasetView = {
  ...DATASET,
  dataset_id: "ds-2",
  name: "untyped-fixture.csv",
  target: null,
  task: null,
};

/** The overflow lane: 30 feature columns — the chips render the
 * first 24 and the +N-more template carries the remainder. */
const WIDE_DATASET: DatasetView = {
  ...DATASET,
  dataset_id: "ds-3",
  name: "wide-fixture.csv",
  shape: [12, 32],
  n_features: 30,
  feature_names: Array.from(
    { length: 30 },
    (_, i) => `f${String(i + 1).padStart(2, "0")}`,
  ),
};

/** The empty-chips lane: zero feature columns — the none fallback. */
const BARE_DATASET: DatasetView = {
  ...DATASET,
  dataset_id: "ds-4",
  name: "bare-fixture.csv",
  n_features: 0,
  feature_names: [],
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

/** Open the Target & Features stage with the fixture dataset
 * selected first (the row click at the Select Dataset stage drives
 * the selection exactly the way a user does). */
async function openStageWithSelection(): Promise<void> {
  await renderAtStage("Select Dataset");
  await waitFor(() => {
    expect(datasetsMocks.list).toHaveBeenCalled();
  });
  await userEvent.click(screen.getByText(DATASET.name));
  await waitFor(() => {
    expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
  });
  await gotoStage("Target & Features");
}

describe("the ML Target & Features lane under the live locale (phase 6 flight 16)", () => {
  it("renders the selected dataset's chips, the feature-chips chrome, and the loader-policy note from the dictionary", async () => {
    await openStageWithSelection();

    // the three read-only chips ride the templates with the machine
    // VALUE slots (the English values are the pre-flight literals
    // verbatim — the prefix and the spacing ride the template)
    expect(screen.getByText("target: y")).toBeInTheDocument();
    expect(screen.getByText("task: classification")).toBeInTheDocument();
    expect(screen.getByText("1 numeric features")).toBeInTheDocument();

    // the feature-chips section title rides the branch (the count is
    // the machine slot the component composes)
    expect(
      screen.getByText("Feature columns (the training matrix) (1)"),
    ).toBeInTheDocument();
    // the machine column name survives verbatim inside the chips
    expect(screen.getByText("x")).toBeInTheDocument();

    // the loader-policy note rides the page's own branch
    expect(
      screen.getByText(en.mlTargetFeatures.loaderPolicyNote),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine values survive, the token stays Latin", async () => {
    await openStageWithSelection();

    // the English forms stand first
    expect(screen.getByText("target: y")).toBeInTheDocument();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });

    // the document-level language follows
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the chips follow the Persian templates with the machine slots
    // untouched (the backend's target/task vocabulary stays machine)
    expect(screen.getByText("هدف: y")).toBeInTheDocument();
    expect(screen.getByText("وظیفه: classification")).toBeInTheDocument();
    expect(screen.getByText("1 ویژگیِ عددی")).toBeInTheDocument();

    // the feature-chips title follows with the machine count slot
    expect(
      screen.getByText("ستون‌های ویژگی (ماتریسِ آموزش) (1)"),
    ).toBeInTheDocument();
    // the machine column name survives verbatim inside the Persian
    expect(screen.getByText("x")).toBeInTheDocument();

    // the loader-policy note rides the Persian branch with the JSON
    // token staying Latin inside the Persian prose
    const note = screen.getByText(/سیاستِ بارگذارِ خودِ مجموعه‌دادهٔ ثبت‌شده/);
    expect(note.textContent ?? "").toContain("JSON");
    expect(screen.queryByText(en.mlTargetFeatures.loaderPolicyNote)).not.toBeInTheDocument();
  });

  it("the empty-state pointer rides the page's own branch under the live locale", async () => {
    // no dataset selected — the stage renders its empty state; in
    // Persian from the start (the stage nav itself rides the flight-4
    // stage vocabulary, so the Persian-labeled button opens the stage)
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /هدف و ویژگی‌ها/ }),
    );
    await waitFor(() => {
      expect(screen.getByText(fa.mlTargetFeatures.emptyState)).toBeInTheDocument();
    });
    expect(
      screen.queryByText(en.mlTargetFeatures.emptyState),
    ).not.toBeInTheDocument();
  });

  it("the fallback chips render through the templates when the dataset carries no target/task", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [UNTYPED_DATASET] });
    // the view mock returns THIS lane's fixture (the fallback lane)
    datasetsMocks.view.mockResolvedValue(UNTYPED_DATASET);
    await renderAtStage("Select Dataset");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });
    await userEvent.click(screen.getByText("untyped-fixture.csv"));
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-2");
    });
    await gotoStage("Target & Features");

    // the English fallbacks (the pre-flight literals verbatim)
    expect(screen.getByText("target: none (auto-detected)")).toBeInTheDocument();
    expect(screen.getByText("task: inferred")).toBeInTheDocument();

    // the runtime switch — the Persian fallbacks follow
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    expect(screen.getByText("هدف: ندارد (خودکار یافت‌شده)")).toBeInTheDocument();
    expect(screen.getByText("وظیفه: استنباط‌شده")).toBeInTheDocument();
  });

  it("the FeatureChips chrome rides the branch: the +N-more overflow and the none fallback", async () => {
    // the overflow lane: 30 columns render the first 24 chips and
    // the +N-more template carries the remainder (6 more)
    datasetsMocks.list.mockResolvedValue({ datasets: [WIDE_DATASET] });
    // the view mock returns THIS lane's fixture (the overflow lane)
    datasetsMocks.view.mockResolvedValue(WIDE_DATASET);
    await renderAtStage("Select Dataset");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });
    await userEvent.click(screen.getByText("wide-fixture.csv"));
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-3");
    });
    await gotoStage("Target & Features");
    expect(screen.getByText("Feature columns (the training matrix) (30)")).toBeInTheDocument();
    expect(screen.getByText("f01")).toBeInTheDocument();
    expect(screen.getByText("f24")).toBeInTheDocument();
    expect(screen.queryByText("f25")).not.toBeInTheDocument();
    expect(screen.getByText("+6 more")).toBeInTheDocument();

    // the runtime switch — the overflow template follows with the
    // machine count slot untouched
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    expect(screen.getByText("‎+6 بیشتر")).toBeInTheDocument();
  });

  it("the FeatureChips none-fallback rides the branch under the live locale", async () => {
    // the none-fallback lane (a fresh render, empty feature list)
    datasetsMocks.list.mockResolvedValue({ datasets: [BARE_DATASET] });
    datasetsMocks.view.mockResolvedValue(BARE_DATASET);
    await renderAtStage("Select Dataset");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });
    await userEvent.click(screen.getByText("bare-fixture.csv"));
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-4");
    });
    await gotoStage("Target & Features");
    expect(screen.getByText("Feature columns (the training matrix) (0)")).toBeInTheDocument();
    expect(screen.getByText(en.mlTargetFeatures.chipsNone)).toBeInTheDocument();
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(screen.getByText(fa.mlTargetFeatures.chipsNone)).toBeInTheDocument();
    });
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlTargetFeatures).sort()).toEqual(
      Object.keys(en.mlTargetFeatures).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    expect(en.mlTargetFeatures.emptyState).toBe(
      "Select a dataset above to see its target and feature columns.",
    );
    expect(en.mlTargetFeatures.targetChipTemplate).toBe("target: {0}");
    expect(en.mlTargetFeatures.targetFallback).toBe("none (auto-detected)");
    expect(en.mlTargetFeatures.taskChipTemplate).toBe("task: {0}");
    expect(en.mlTargetFeatures.taskFallback).toBe("inferred");
    expect(en.mlTargetFeatures.numericFeaturesTemplate).toBe(
      "{0} numeric features",
    );
    expect(en.mlTargetFeatures.featureChipsTitle).toBe(
      "Feature columns (the training matrix)",
    );
    expect(en.mlTargetFeatures.chipsNone).toBe("none");
    expect(en.mlTargetFeatures.chipsMoreTemplate).toBe("+{0} more");
    expect(en.mlTargetFeatures.loaderPolicyNote).toBe(
      "The target and feature columns come from the registered dataset's own loader policy (target auto-detection, task inference, non-numeric column dropping) — this frame does not re-derive or override them; the matrix itself never crosses the JSON boundary.",
    );

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.mlTargetFeatures.loaderPolicyNote).toContain("JSON");

    // the Persian branches are real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.mlTargetFeatures)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
