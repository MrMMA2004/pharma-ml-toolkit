import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dsStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView, FramePreview } from "@/services/datasets/client";
import { en } from "@/services/i18n";

/**
 * part23 Stage D §6.3/§6.4 — the Datasets workspace's own suggested
 * value fields, as a component-level user flow over the real page
 * mount:
 *
 *   the split knobs        — test size / validation size / random seed
 *                            ride the shared SuggestedValueInput; the
 *                            suggestions are schema-anchored (datasets.py
 *                            SplitRequest: test_size `gt=0.0, lt=1.0`,
 *                            default 0.2; random_state `int = 42` — an
 *                            OPEN interval and a bound-less int mirror
 *                            no closed min/max, never an invented one);
 *   the optional val side  — emptying the validation size rides null
 *                            (no validation side), exactly the old
 *                            "none" placeholder semantics;
 *   the request            — the picked suggestion rides the split
 *                            request under the SAME wire keys
 *                            (test_size / val_size / random_state).
 *
 * Services are mocked at the network boundary only; the component, its
 * state machine, and the DOM are the real ones.
 */

const jobState = vi.hoisted(() => {
  const state: {
    snapshots: Record<string, { view: Record<string, unknown> } | null>;
  } = { snapshots: {} };
  return state;
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: (jobId: string | null) => ({
    snapshot: jobId === null ? null : jobState.snapshots[jobId] ?? null,
    cancel: vi.fn(),
    refresh: vi.fn(),
  }),
}));

const datasetsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  view: vi.fn(),
  preview: vi.fn(),
  split: vi.fn(),
}));

vi.mock("@/services/datasets/client", () => ({
  datasetsApi: {
    list: datasetsMocks.list,
    view: datasetsMocks.view,
    preview: datasetsMocks.preview,
    split: datasetsMocks.split,
  },
}));

const chemistryMocks = vi.hoisted(() => ({
  descriptors: vi.fn(),
  fingerprints: vi.fn(),
}));
vi.mock("@/services/chemistry/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/chemistry/client")>();
  return {
    ...actual,
    CHEMISTRY_MAX_SMILES: actual.CHEMISTRY_MAX_SMILES,
    chemistryApi: {
      descriptors: chemistryMocks.descriptors,
      fingerprints: chemistryMocks.fingerprints,
    },
  };
});

const jobsMocks = vi.hoisted(() => ({ result: vi.fn() }));
vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: jobsMocks.result },
}));

vi.mock("@/services/artifacts/client", async () => {
  const { createArtifactsClientMock } = await import("@/test/artifactsClientMock");
  return createArtifactsClientMock();
});

vi.mock("@/services/visualization/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/visualization/client")>();
  return {
    ...actual,
    vizApi: { ...actual.vizApi, chem: vi.fn(), stat: vi.fn() },
  };
});

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: () => <div data-testid="plotly-stub" />,
}));

vi.mock("@/services/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/client")>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn() } };
});

const DATASET: DatasetView = {
  dataset_id: "ds-1",
  name: "solubility.csv",
  source_filename: "solubility.csv",
  size_bytes: 2048,
  shape: [128, 6],
  columns: ["smiles", "solubility"],
  target: "solubility",
  task: "regression",
  n_features: 4,
  feature_names: ["molwt", "logp"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: [],
  summary: {},
  created_at: "2026-11-21T00:00:00Z",
};

const FRAME: FramePreview = {
  columns: ["smiles", "solubility"],
  dtypes: { smiles: "object", solubility: "float64" },
  n_rows: 128,
  returned: 10,
  rows: [["CCO", -1.2], ["CCC", -0.4]],
};

const SPLIT_REPORT = {
  target: "solubility",
  stratified: true,
  random_state: 42,
  strategy: null,
  smiles_column: null,
  group_column: null,
  group_census: null,
  sides: {
    train: { rows: 96, columns: ["smiles", "solubility"] },
    test: { rows: 32, columns: ["smiles", "solubility"] },
  },
  n_rows: 128,
};

beforeEach(() => {
  vi.clearAllMocks();
  jobState.snapshots = {};
  datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockResolvedValue(DATASET);
  datasetsMocks.preview.mockResolvedValue(FRAME);
  datasetsMocks.split.mockResolvedValue(SPLIT_REPORT);
});

describe("part23 Stage D §6.3 — the Datasets split knobs ride the shared SuggestedValueInput", () => {
  it("renders the §6.3 qualities and rides the picked suggestion through the split request", async () => {
    await renderAtStage("Inspect");
    await userEvent.click(await screen.findByText("solubility.csv"));
    await gotoStage("Split / Leakage Audit");
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
    });

    // the labels + the one-line scientific explanations render; the
    // hint carries the schema's own default (0.2) — the OPEN interval
    // (gt=0, lt=1) mirrors no closed min/max, and random_state
    // declares no bound, so none is invented
    expect(screen.getByLabelText(en.datasetsSplitLeakageAudit.testSizeLabel)).toBeInTheDocument();
    expect(
      screen.getByText(
        new RegExp(en.datasetsSplitLeakageAudit.testSizeExplanation),
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/default 0\.2/)).toBeInTheDocument();
    expect(screen.getByLabelText(en.datasetsSplitLeakageAudit.valSizeLabel)).toBeInTheDocument();
    expect(screen.getByLabelText(en.datasetsSplitLeakageAudit.randomSeedLabel)).toBeInTheDocument();
    expect(screen.getByText(/default 42/)).toBeInTheDocument();

    // the chevron opens the suggestion list; 0.25 is a starting point,
    // the input stays freely typeable
    await userEvent.click(
      screen.getByRole("button", { name: "Test size: show suggested values" }),
    );
    const list = screen.getByRole("listbox", {
      name: "Test size suggested values",
    });
    expect(
      within(list).getByRole("option", { name: /^0\.2\(default\)/ }),
    ).toBeInTheDocument();
    await userEvent.click(within(list).getByRole("option", { name: "0.25" }));
    expect(screen.getByLabelText("Test size")).toHaveValue("0.25");

    // the validation side picks its own suggestion (0.1)
    await userEvent.click(
      screen.getByRole("button", {
        name: "Validation size: show suggested values",
      }),
    );
    const valList = screen.getByRole("listbox", {
      name: "Validation size suggested values",
    });
    await userEvent.click(within(valList).getByRole("option", { name: "0.1" }));

    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsSplitLeakageAudit.splitButton }),
    );
    await waitFor(() => {
      expect(datasetsMocks.split).toHaveBeenCalledWith(
        "ds-1",
        expect.objectContaining({
          test_size: 0.25,
          val_size: 0.1,
          random_state: 42,
          mode: "sync",
        }),
      );
    });
  });

  it("rides null for the optional validation side — emptying it never sends a fabricated number", async () => {
    await renderAtStage("Inspect");
    await userEvent.click(await screen.findByText("solubility.csv"));
    await gotoStage("Split / Leakage Audit");
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
    });

    // pick 0.2, then empty the field: the null propagates (no
    // validation side — the old "none" placeholder's own semantics)
    await userEvent.click(
      screen.getByRole("button", {
        name: "Validation size: show suggested values",
      }),
    );
    const valList = screen.getByRole("listbox", {
      name: "Validation size suggested values",
    });
    await userEvent.click(within(valList).getByRole("option", { name: "0.2" }));
    expect(screen.getByLabelText("Validation size")).toHaveValue("0.2");

    await userEvent.clear(screen.getByLabelText("Validation size"));

    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsSplitLeakageAudit.splitButton }),
    );
    await waitFor(() => {
      expect(datasetsMocks.split).toHaveBeenCalledWith(
        "ds-1",
        expect.objectContaining({
          test_size: 0.2,
          val_size: null,
          random_state: 42,
        }),
      );
    });
  });
});
