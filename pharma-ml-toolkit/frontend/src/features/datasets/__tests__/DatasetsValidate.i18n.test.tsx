import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dsStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView, FramePreview } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r537 — the Datasets Validate stage lane, the
 * thirty-rounds firing continuing) — the Validate stage rides the live
 * locale: the profile action's button label with its busy label, the
 * pre-run empty state, and the stage-local ProfileVariables evidence
 * table's eight column headers ride the ``datasetsValidate`` branch
 * while every VALUE stays machine — the profile_frame table-level
 * keys (n, n_var, n_cells, n_cells_missing, n_duplicates,
 * memory_bytes) with their numbers, the per-variable stats (kinds,
 * counts, means, min/max), the backend's own column names, and the
 * backend's own error string — so only the chrome localizes. The
 * DataQualityCard mounted below the lane keeps its own
 * component-local chrome until its own flight lands (pinned here only
 * as the mount fact, never as this lane's chrome).
 *
 * The English values are byte-identical to the stage's pre-flight
 * literals; the Persian is a real translation with the profile_frame
 * token kept Latin inside the Persian prose. Services are mocked at
 * the network boundary only; the page, its state machines, and the
 * DOM are the real ones.
 */

const datasetsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  upload: vi.fn(),
  view: vi.fn(),
  preview: vi.fn(),
  profile: vi.fn(),
  split: vi.fn(),
  column: vi.fn(),
  remove: vi.fn(),
  endpoint: vi.fn(),
  trash: vi.fn(),
  bulkDelete: vi.fn(),
  bulkRestore: vi.fn(),
  dependencies: vi.fn(),
}));

vi.mock("@/services/datasets/client", () => ({
  datasetsApi: {
    list: datasetsMocks.list,
    upload: datasetsMocks.upload,
    view: datasetsMocks.view,
    preview: datasetsMocks.preview,
    profile: datasetsMocks.profile,
    split: datasetsMocks.split,
    column: datasetsMocks.column,
    remove: datasetsMocks.remove,
    endpoint: datasetsMocks.endpoint,
    trash: datasetsMocks.trash,
    bulkDelete: datasetsMocks.bulkDelete,
    bulkRestore: datasetsMocks.bulkRestore,
    dependencies: datasetsMocks.dependencies,
  },
}));

const chemistryMocks = vi.hoisted(() => ({
  descriptors: vi.fn(),
  fingerprints: vi.fn(),
  standardize: vi.fn(),
  registerFrames: vi.fn(),
  registerFeatureFrames: vi.fn(),
}));
vi.mock("@/services/chemistry/client", async (importOriginal) => {
  // the real module keeps its types + parsers; only the networked
  // chemistryApi surface is mocked
  const actual = await importOriginal<typeof import("@/services/chemistry/client")>();
  return {
    ...actual,
    chemistryApi: {
      descriptors: chemistryMocks.descriptors,
      fingerprints: chemistryMocks.fingerprints,
      standardize: chemistryMocks.standardize,
      registerFrames: chemistryMocks.registerFrames,
      registerFeatureFrames: chemistryMocks.registerFeatureFrames,
    },
  };
});

const artifactsMocks = vi.hoisted(() => ({ download: vi.fn() }));
vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: { download: artifactsMocks.download, list: vi.fn(async () => []) },
}));

const jobsMocks = vi.hoisted(() => ({ result: vi.fn() }));
vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: jobsMocks.result },
}));

const vizMocks = vi.hoisted(() => ({ chem: vi.fn() }));
vi.mock("@/services/visualization/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/visualization/client")>();
  return { ...actual, vizApi: { ...actual.vizApi, chem: vizMocks.chem } };
});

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

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: {
    readonly data: readonly Record<string, unknown>[];
    readonly ariaLabel: string;
  }) => (
    <div data-testid="plotly-stub" data-aria-label={props.ariaLabel} />
  ),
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

/** The backend's own profile_frame answer (the machine payload). */
const PROFILE: Readonly<Record<string, unknown>> = {
  n: 128,
  n_var: 6,
  n_cells: 768,
  n_cells_missing: 12,
  n_duplicates: 2,
  memory_bytes: 2048,
  variables: {
    smiles: { kind: "Categorical", n: 128, n_missing: 0, n_distinct: 120 },
    solubility: {
      kind: "Numeric",
      n: 128,
      n_missing: 2,
      n_distinct: 126,
      mean: -3.14,
      min: -8.9,
      max: 1.2,
    },
  },
};

beforeEach(() => {
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [] });
  datasetsMocks.upload.mockReset();
  datasetsMocks.view.mockReset();
  datasetsMocks.preview.mockReset();
  datasetsMocks.profile.mockReset();
  datasetsMocks.remove.mockReset();
  datasetsMocks.trash.mockReset().mockResolvedValue([]);
  datasetsMocks.bulkDelete.mockReset();
  datasetsMocks.bulkRestore.mockReset();
  datasetsMocks.dependencies.mockReset();
  jobsMocks.result.mockReset();
  chemistryMocks.standardize.mockReset();
  chemistryMocks.registerFrames.mockReset();
  chemistryMocks.registerFeatureFrames.mockReset();
  chemistryMocks.descriptors.mockReset();
  chemistryMocks.fingerprints.mockReset();
  artifactsMocks.download.mockReset();
  datasetsMocks.endpoint.mockReset();
  vizMocks.chem.mockReset();
  datasetsMocks.split.mockReset();
  datasetsMocks.column.mockReset();
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Select the dataset the way a user does: the registry row. */
async function selectTheDataset(): Promise<void> {
  datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockResolvedValue(DATASET);
  datasetsMocks.preview.mockResolvedValue(FRAME);
  await renderAtStage("Inspect");
  await waitFor(() => {
    expect(datasetsMocks.list).toHaveBeenCalled();
  });
  await userEvent.click(screen.getByText("solubility.csv"));
  await waitFor(() => {
    expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
  });
}

describe("the Validate stage lane under the live locale (phase 6 r537)", () => {
  it("renders the profile action chrome from the dictionary with the disabled idle state", async () => {
    await renderAtStage("Validate");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    // the chrome rides the dictionary (the English values are the
    // pre-flight literals verbatim)
    const button = screen.getByRole("button", {
      name: en.datasetsValidate.profileButton,
    });
    expect(button).toBeInTheDocument();
    // no dataset selected — the action stays honestly disabled
    expect(button).toBeDisabled();
    // the pre-run empty state rides the dictionary
    expect(screen.getByText(en.datasetsValidate.emptyState)).toBeInTheDocument();
    // no request yet — the lane never fires un-armed
    expect(datasetsMocks.profile).not.toHaveBeenCalled();
    // the DataQualityCard below keeps its OWN component-local chrome
    // (its own lane to come — pinned here only as the mount fact)
    expect(
      screen.getByText("Data Quality — Scientific Validation"),
    ).toBeInTheDocument();
  });

  it("drives the profile click: the machine payload renders under the dictionary headers", async () => {
    datasetsMocks.profile.mockResolvedValue({ profile: PROFILE });
    await selectTheDataset();
    await gotoStage("Validate");
    const button = screen.getByRole("button", {
      name: en.datasetsValidate.profileButton,
    });
    await waitFor(() => {
      expect(button).toBeEnabled();
    });

    await userEvent.click(button);
    // the request rides the backend's own route vocabulary
    expect(datasetsMocks.profile).toHaveBeenCalledWith("ds-1", {
      mode: "sync",
    });

    // every VALUE stays machine: the table-level badges render the
    // profile_frame vocabulary verbatim with its numbers
    await waitFor(() => {
      expect(screen.getByText("n: 128")).toBeInTheDocument();
    });
    expect(screen.getByText("n_var: 6")).toBeInTheDocument();
    expect(screen.getByText("n_cells: 768")).toBeInTheDocument();
    expect(screen.getByText("n_cells_missing: 12")).toBeInTheDocument();
    expect(screen.getByText("n_duplicates: 2")).toBeInTheDocument();
    expect(screen.getByText("memory_bytes: 2048")).toBeInTheDocument();
    // the empty state is gone — the evidence replaced it
    expect(
      screen.queryByText(en.datasetsValidate.emptyState),
    ).not.toBeInTheDocument();

    // the evidence table's eight column headers ride the dictionary
    expect(
      screen.getByText(en.datasetsValidate.headerColumn),
    ).toBeInTheDocument();
    expect(screen.getByText(en.datasetsValidate.headerKind)).toBeInTheDocument();
    expect(screen.getByText(en.datasetsValidate.headerN)).toBeInTheDocument();
    expect(
      screen.getByText(en.datasetsValidate.headerMissing),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.datasetsValidate.headerDistinct),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.datasetsValidate.headerMean),
    ).toBeInTheDocument();
    expect(screen.getByText(en.datasetsValidate.headerMin)).toBeInTheDocument();
    expect(screen.getByText(en.datasetsValidate.headerMax)).toBeInTheDocument();

    // the machine rows: the backend's own column names, kinds and
    // stats render verbatim (non-integer numbers at 4 decimals)
    expect(screen.getByText("smiles")).toBeInTheDocument();
    expect(screen.getByText("solubility")).toBeInTheDocument();
    expect(screen.getByText("Categorical")).toBeInTheDocument();
    expect(screen.getByText("Numeric")).toBeInTheDocument();
    expect(screen.getByText("-3.1400")).toBeInTheDocument();
    expect(screen.getByText("-8.9000")).toBeInTheDocument();
    expect(screen.getByText("1.2000")).toBeInTheDocument();
  });

  it("rides the busy label from the dictionary while the profile runs", async () => {
    datasetsMocks.profile.mockImplementation(
      () => new Promise(() => undefined),
    );
    await selectTheDataset();
    await gotoStage("Validate");
    const button = screen.getByRole("button", {
      name: en.datasetsValidate.profileButton,
    });

    await userEvent.click(button);
    // the busy label rides the dictionary; the action disarms itself
    expect(
      screen.getByText(en.datasetsValidate.profilingLabel),
    ).toBeInTheDocument();
    expect(button).toBeDisabled();
    // no evidence yet — the machine payload has not landed
    expect(screen.queryByText("n: 128")).not.toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine payload stays", async () => {
    datasetsMocks.profile.mockResolvedValue({ profile: PROFILE });
    await selectTheDataset();
    await gotoStage("Validate");
    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsValidate.profileButton }),
    );
    await waitFor(() => {
      expect(screen.getByText("n: 128")).toBeInTheDocument();
    });

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the chrome follows the live locale
    expect(
      screen.getByText(fa.datasetsValidate.headerColumn),
    ).toBeInTheDocument();
    expect(screen.getByText(fa.datasetsValidate.headerKind)).toBeInTheDocument();
    expect(screen.getByText(fa.datasetsValidate.headerN)).toBeInTheDocument();
    expect(
      screen.getByText(fa.datasetsValidate.headerMissing),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.datasetsValidate.headerDistinct),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.datasetsValidate.headerMean),
    ).toBeInTheDocument();
    expect(screen.getByText(fa.datasetsValidate.headerMin)).toBeInTheDocument();
    expect(screen.getByText(fa.datasetsValidate.headerMax)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.datasetsValidate.profileButton }),
    ).toBeInTheDocument();
    // the English chrome is gone
    expect(
      screen.queryByText(en.datasetsValidate.headerColumn),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.datasetsValidate.profileButton }),
    ).not.toBeInTheDocument();
    // every VALUE stays machine: the badges, the column names, the
    // stats numbers survive the switch verbatim
    expect(screen.getByText("n: 128")).toBeInTheDocument();
    expect(screen.getByText("memory_bytes: 2048")).toBeInTheDocument();
    expect(screen.getByText("smiles")).toBeInTheDocument();
    expect(screen.getByText("Categorical")).toBeInTheDocument();
    expect(screen.getByText("-3.1400")).toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the whole lane in Persian from the start: the empty state, the busy label, the headers", async () => {
    await selectTheDataset();
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    await gotoStage(fa.stageVocabulary.datasets.validate.label);

    // the pre-run empty state rides the Persian with the
    // profile_frame token kept Latin inside the Persian prose
    const empty = screen.getByText(fa.datasetsValidate.emptyState);
    expect(empty).toHaveTextContent("profile_frame");

    datasetsMocks.profile.mockResolvedValue({ profile: PROFILE });
    const button = screen.getByRole("button", {
      name: fa.datasetsValidate.profileButton,
    });
    await userEvent.click(button);
    expect(datasetsMocks.profile).toHaveBeenCalledWith("ds-1", {
      mode: "sync",
    });
    await waitFor(() => {
      expect(
        screen.getByText(fa.datasetsValidate.headerColumn),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(fa.datasetsValidate.headerMean)).toBeInTheDocument();
    // the machine payload rides verbatim under the Persian chrome
    expect(screen.getByText("n: 128")).toBeInTheDocument();
    expect(screen.getByText("smiles")).toBeInTheDocument();
    expect(screen.getByText("Numeric")).toBeInTheDocument();
    // the English chrome never rendered in this drive
    expect(
      screen.queryByText(en.datasetsValidate.headerColumn),
    ).not.toBeInTheDocument();
  });

  it("renders the machine error string verbatim through the shared error banner", async () => {
    datasetsMocks.profile.mockRejectedValue(
      new Error("profile failed: engine offline"),
    );
    await selectTheDataset();
    await gotoStage("Validate");
    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsValidate.profileButton }),
    );

    // the backend's own error string stays machine, verbatim
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Request failed: profile failed: engine offline",
    );
    expect(
      screen.getByText("profile failed: engine offline"),
    ).toBeInTheDocument();
  });
});

describe("the r537 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales", () => {
    expect(Object.keys(fa.datasetsValidate).sort()).toEqual(
      Object.keys(en.datasetsValidate).sort(),
    );
    // the frozen English anchors (the pre-flight literals verbatim —
    // the JSX &apos; entity normalized to the rendered apostrophe)
    expect(en.datasetsValidate.profileButton).toBe("Profile the dataset");
    expect(en.datasetsValidate.profilingLabel).toBe("Profiling…");
    expect(en.datasetsValidate.emptyState).toBe(
      "profile_frame's table-level statistics and the per-variable profiles (missing values, distinct counts, constants, duplicate rows) render here after the run.",
    );
    expect(en.datasetsValidate.headerColumn).toBe("column");
    expect(en.datasetsValidate.headerKind).toBe("kind");
    expect(en.datasetsValidate.headerN).toBe("n");
    expect(en.datasetsValidate.headerMissing).toBe("missing");
    expect(en.datasetsValidate.headerDistinct).toBe("distinct");
    expect(en.datasetsValidate.headerMean).toBe("mean");
    expect(en.datasetsValidate.headerMin).toBe("min");
    expect(en.datasetsValidate.headerMax).toBe("max");
    // the profile_frame token stays Latin inside the Persian prose
    expect(fa.datasetsValidate.emptyState).toContain("profile_frame");
    // the Persian is real Persian (every value carries Arabic-script
    // characters)
    for (const key of Object.keys(fa.datasetsValidate)) {
      expect(
        fa.datasetsValidate[key as keyof typeof fa.datasetsValidate],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian anchor pinned literally (the busy label)
    expect(fa.datasetsValidate.profilingLabel).toBe("در حالِ پروفایل‌سازی…");
  });
});
