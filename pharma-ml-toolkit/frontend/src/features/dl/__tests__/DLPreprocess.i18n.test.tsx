import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 20 — the DL page-body's Preprocess lane, the
 * Deep Learning workspace continuing, the four-rounds firing opening)
 * — the lane rides the live locale through the new ``dlPreprocess``
 * branch: the empty-state pointer and the no-toggle honesty note
 * (the {0} slot carrying the machine column count).
 *
 * The English values are byte-identical to the page's pre-flight
 * literals (the JSX `&apos;` entity normalized to the rendered
 * apostrophe); the column-count VALUE stays machine — the count the
 * loader recorded, never localized. The machine tokens
 * (POST /api/v1/dl/train, fit, torch) stay Latin inside the Persian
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

/** A wider fixture — the machine column-count slot must follow the
 * loader's own count (5), never a localized or fixed value. */
const WIDE_DATASET: DatasetView = {
  ...DATASET,
  dataset_id: "ds-2",
  name: "wide-fixture.csv",
  n_features: 5,
  feature_names: ["x1", "x2", "x3", "x4", "x5"],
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

/** Open the Preprocess stage with the fixture dataset selected first
 * (the row click at the Select Dataset stage drives the selection
 * exactly the way a user does). */
async function openPreprocessWithSelection(): Promise<void> {
  await renderAtStage("Select Dataset");
  await waitFor(() => {
    expect(datasetsMocks.list).toHaveBeenCalled();
  });
  await userEvent.click(screen.getByText(DATASET.name));
  await waitFor(() => {
    expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
  });
  await gotoStage("Preprocess");
}

describe("the DL Preprocess lane under the live locale (phase 6 flight 20)", () => {
  it("renders the no-toggle policy note from the dictionary with the machine column-count slot", async () => {
    await openPreprocessWithSelection();

    // the note's distinctive head rides the branch (the English
    // value is the pre-flight literal verbatim — the {0} slot filled
    // with the machine count the loader recorded)
    expect(
      screen.getByText(/There is no preprocess toggle on this lane/),
    ).toBeInTheDocument();
    const note = screen.getByText(/the estimator's internal policy/);
    expect(note.textContent ?? "").toContain("POST /api/v1/dl/train");
    expect(note.textContent ?? "").toContain("`fit`");
    expect(note.textContent ?? "").toContain("torch");
    expect(note.textContent ?? "").toContain("the 2-column numeric frame");

    // the empty-state pointer stays down (a dataset is selected)
    expect(
      screen.queryByText(en.dlPreprocess.emptyState),
    ).not.toBeInTheDocument();
  });

  it("switches to Persian at runtime: the note follows, the tokens stay Latin, the machine count survives", async () => {
    await openPreprocessWithSelection();

    // the English forms stand first
    expect(
      screen.getByText(/There is no preprocess toggle on this lane/),
    ).toBeInTheDocument();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });

    // the document-level language follows
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the note re-renders from the LIVE dictionary with the canonical
    // machine tokens staying Latin inside the Persian prose and the
    // machine column count surviving in the {0} slot
    const note = screen.getByText(/هیچ اهرمِ پیش‌پردازشی وجود ندارد/);
    expect(note.textContent ?? "").toContain("POST /api/v1/dl/train");
    expect(note.textContent ?? "").toContain("`fit`");
    expect(note.textContent ?? "").toContain("torch");
    expect(note.textContent ?? "").toContain("قابِ عددیِ 2-ستونی");
    expect(
      screen.queryByText(/There is no preprocess toggle on this lane/),
    ).not.toBeInTheDocument();
  });

  it("the machine column-count slot flips with the selected dataset's own count", async () => {
    // the wider fixture: the loader's own count is 5 — the note's
    // machine slot must follow it, never a localized or fixed value
    datasetsMocks.list.mockResolvedValue({ datasets: [WIDE_DATASET] });
    datasetsMocks.view.mockResolvedValue(WIDE_DATASET);
    await renderAtStage("Select Dataset");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });
    await userEvent.click(screen.getByText(WIDE_DATASET.name));
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-2");
    });
    await gotoStage("Preprocess");

    const note = screen.getByText(/There is no preprocess toggle on this lane/);
    expect(note.textContent ?? "").toContain("the 5-column numeric frame");
    expect(note.textContent ?? "").not.toContain("the 2-column numeric frame");
  });

  it("renders the empty-state pointer in Persian from the start through the flight-4 stage vocabulary", async () => {
    // no dataset selected — the stage renders its empty state; in
    // Persian from the start (the stage nav itself rides the flight-4
    // stage vocabulary, so the Persian-labeled button opens the stage)
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /پیش‌پردازش/ }),
    );
    await waitFor(() => {
      expect(screen.getByText(fa.dlPreprocess.emptyState)).toBeInTheDocument();
    });
    expect(
      screen.queryByText(en.dlPreprocess.emptyState),
    ).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.dlPreprocess).sort()).toEqual(
      Object.keys(en.dlPreprocess).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    expect(en.dlPreprocess.emptyState).toBe(
      "Select a dataset above — its numeric feature matrix is what the network trains on.",
    );
    expect(en.dlPreprocess.policyNoteTemplate).toBe(
      "There is no preprocess toggle on this lane — that is the backend's own design, stated honestly: the DL train route (`POST /api/v1/dl/train`) passes the dataset's numeric feature matrix straight to the torch estimator, whose own `fit` standardises per-feature on the training rows only (and regression targets too), so the validation split never leaks into the scaling — the estimator's internal policy, not a page-side pretence. Non-numeric columns were already dropped by the loader (stage 2's count); the matrix the network sees is the {0}-column numeric frame.",
    );

    // the machine tokens stay Latin inside the Persian prose
    for (const token of ["POST /api/v1/dl/train", "`fit`", "torch"]) {
      expect(fa.dlPreprocess.policyNoteTemplate).toContain(token);
    }

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.dlPreprocess)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
