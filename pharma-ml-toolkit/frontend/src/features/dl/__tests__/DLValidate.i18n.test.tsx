import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 18 — the DL page-body's Validate lane, the
 * FIRST workspace of the standing two-workspaces directive continuing)
 * — the lane rides the live locale: the stage's own prose (the
 * empty-state pointer, the shape/dropped/categorical chip templates,
 * the task-mismatch warning, the loader-policy note) through the new
 * ``dlValidate`` branch, and the target/task/numeric-features chips
 * through the SHARED ``mlTargetFeatures`` branch (the r492 lane's own
 * vocabulary, read cross-page so the chip chrome can never fork
 * between the ML/DL pages — the r491/r493 shared-branch precedent
 * carried to the chip vocabulary).
 *
 * The English values are byte-identical to the page's pre-flight
 * literals (the JSX `&apos;` entity normalized to the rendered
 * apostrophe); every VALUE stays machine — the shapes, the counts,
 * the backend's target/task vocabulary, the dropped/categorical
 * counts — so only the chrome localizes. The machine tokens (torch,
 * classification / regression, 422, JSON, §17.1) stay Latin inside
 * the Persian prose.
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

/** The task-mismatch lane: the task is NEITHER classification nor
 * regression — selectedTask is null and the warning renders (the
 * backend's own task vocabulary stays machine inside the localized
 * sentence). */
const MISMATCHED_DATASET: DatasetView = {
  ...DATASET,
  dataset_id: "ds-2",
  name: "mismatched-fixture.csv",
  task: "multilabel",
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

/** Open the Validate stage with the fixture dataset selected first
 * (the row click at the Select Dataset stage drives the selection
 * exactly the way a user does). */
async function openValidateWithSelection(): Promise<void> {
  await renderAtStage("Select Dataset");
  await waitFor(() => {
    expect(datasetsMocks.list).toHaveBeenCalled();
  });
  await userEvent.click(screen.getByText(DATASET.name));
  await waitFor(() => {
    expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
  });
  await gotoStage("Validate");
}

describe("the DL Validate lane under the live locale (phase 6 flight 18)", () => {
  it("renders the validation chips from both branches and the loader-policy note with the machine slots", async () => {
    await openValidateWithSelection();

    // the stage's own chips ride the dlValidate templates with the
    // machine VALUE slots (the English values are the pre-flight
    // literals verbatim)
    expect(screen.getByText("24 rows × 3 columns")).toBeInTheDocument();
    expect(screen.getByText("1 dropped")).toBeInTheDocument();
    expect(screen.getByText("2 categorical")).toBeInTheDocument();

    // the target/task/numeric-features chips ride the SHARED
    // mlTargetFeatures branch (the r492 lane's vocabulary, read
    // cross-page so the chip chrome can never fork)
    expect(screen.getByText("target: y")).toBeInTheDocument();
    expect(screen.getByText("task: classification")).toBeInTheDocument();
    expect(screen.getByText("2 numeric features")).toBeInTheDocument();

    // the loader-policy note rides the page's own branch (the
    // English value is the pre-flight literal verbatim)
    expect(screen.getByText(en.dlValidate.loaderPolicy)).toBeInTheDocument();

    // no task mismatch for the suited fixture — the warning stays down
    expect(
      screen.queryByText(en.dlValidate.taskMismatch),
    ).not.toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chip chrome follows, the machine values survive, the tokens stay Latin", async () => {
    await openValidateWithSelection();

    // the English forms stand first
    expect(screen.getByText("24 rows × 3 columns")).toBeInTheDocument();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });

    // the document-level language follows
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the stage's own chips follow the Persian templates with the
    // machine slots untouched (the shapes and the counts stay machine)
    expect(screen.getByText("24 ردیف × 3 ستون")).toBeInTheDocument();
    expect(screen.getByText("1 حذف‌شده")).toBeInTheDocument();
    expect(screen.getByText("2 دسته‌ای")).toBeInTheDocument();

    // the shared chips follow the mlTargetFeatures Persian twin with
    // the backend's target/task vocabulary staying machine
    expect(screen.getByText("هدف: y")).toBeInTheDocument();
    expect(screen.getByText("وظیفه: classification")).toBeInTheDocument();
    expect(screen.getByText("2 ویژگیِ عددی")).toBeInTheDocument();

    // the loader-policy note rides the Persian branch with the JSON
    // and §17.1 tokens staying Latin inside the Persian prose
    const note = screen.getByText(/نمایِ اعتبارسنجی از سیاستِ بارگذاری/);
    expect(note.textContent ?? "").toContain("JSON");
    expect(note.textContent ?? "").toContain("قاعدهٔ صفحهٔ کنترل");
    expect(
      screen.queryByText(en.dlValidate.loaderPolicy),
    ).not.toBeInTheDocument();
  });

  it("the empty-state pointer rides the page's own branch under the live locale", async () => {
    // no dataset selected — the stage renders its empty state; in
    // Persian from the start (the stage nav itself rides the flight-4
    // stage vocabulary, so the Persian-labeled button opens the stage)
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /اعتبارسنجی/ }),
    );
    await waitFor(() => {
      expect(screen.getByText(fa.dlValidate.emptyState)).toBeInTheDocument();
    });
    expect(
      screen.queryByText(en.dlValidate.emptyState),
    ).not.toBeInTheDocument();
  });

  it("the task-mismatch warning rides the branch with the machine task vocabulary staying Latin", async () => {
    // the mismatched fixture: the task is neither classification nor
    // regression — the warning renders through the branch
    datasetsMocks.list.mockResolvedValue({ datasets: [MISMATCHED_DATASET] });
    datasetsMocks.view.mockResolvedValue(MISMATCHED_DATASET);
    await renderAtStage("Select Dataset");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });
    await userEvent.click(screen.getByText("mismatched-fixture.csv"));
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-2");
    });
    await gotoStage("Validate");

    // the warning rides the page's own branch (the task chip shows
    // the machine vocabulary the backend actually recorded)
    expect(screen.getByText(en.dlValidate.taskMismatch)).toBeInTheDocument();
    expect(screen.getByText("task: multilabel")).toBeInTheDocument();

    // the runtime switch — the Persian warning follows with the
    // backend's own vocabulary tokens staying Latin
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    const warning = screen.getByText(/کارِ این مجموعه‌داده یکی از آن دو کاری نیست/);
    expect(warning.textContent ?? "").toContain("classification / regression");
    expect(warning.textContent ?? "").toContain("422");
    expect(warning.textContent ?? "").toContain("torch");
    expect(
      screen.queryByText(en.dlValidate.taskMismatch),
    ).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.dlValidate).sort()).toEqual(
      Object.keys(en.dlValidate).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    expect(en.dlValidate.emptyState).toBe(
      "Select a dataset above to see its validation view.",
    );
    expect(en.dlValidate.shapeTemplate).toBe("{0} rows × {1} columns");
    expect(en.dlValidate.droppedChipTemplate).toBe("{0} dropped");
    expect(en.dlValidate.categoricalChipTemplate).toBe("{0} categorical");
    expect(en.dlValidate.taskMismatch).toBe(
      "The dataset's task is not one of the two the torch families serve (classification / regression) — the DL train route would refuse it with its own 422; no network below is selectable until a suited dataset is.",
    );
    expect(en.dlValidate.loaderPolicy).toBe(
      "The validation view comes from the registered dataset's own loader policy — target auto-detection, task inference, non-numeric column dropping — this frame does not re-derive or override any of it; the training matrix itself never crosses the JSON boundary (the control-plane rule).",
    );

    // the machine tokens stay Latin inside the Persian prose
    for (const token of ["classification / regression", "422", "torch"]) {
      expect(fa.dlValidate.taskMismatch).toContain(token);
    }
    for (const token of ["JSON"]) {
      expect(fa.dlValidate.loaderPolicy).toContain(token);
    }

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.dlValidate)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
