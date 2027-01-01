import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dsStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView, FramePreview } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r538 — the Datasets Clean/Standardize stage lane, the
 * thirty-rounds firing continuing) — the Clean stage rides the live
 * locale: the need-dataset pointer, the Standardize workbench's title,
 * SMILES-column label, the tautomer/REINVENT4-chain/uncharge checkbox
 * labels, the action button with its busy label and the provenance
 * note, the Prepare-endpoint workbench's title, the endpoint/unit/
 * output/duplicate labels with the auto-detect option and the aria
 * name, and the two derived-dataset select actions ride the
 * ``datasetsClean`` branch while every VALUE stays machine — the
 * report counts lines, the ops vocabulary (canonical_tautomer /
 * reinvent), the rejected-rows table, the derived dataset identities,
 * the unit and duplicate-aggregate vocabularies, the backend's own
 * column names, and the backend's own error strings — so only the
 * chrome localizes.
 *
 * PROVENANCE: the ``datasetsClean`` branch (20 keys — the 19 the
 * concurrent session landed + the endpointNote repair the completion
 * pass caught) and the page ride
 * were landed by the concurrent authoring session (round r538); this
 * twin is the lane's verification only — never an edit of the
 * substrate. Services are mocked at the network boundary only; the
 * page, its state machines, and the DOM are the real ones.
 */

const jobState = vi.hoisted(() => {
  const state: {
    snapshots: Record<string, { view: Record<string, unknown> } | null>;
    cancels: string[];
    refreshes: string[];
  } = { snapshots: {}, cancels: [], refreshes: [] };
  return state;
});

// the JobRunCard the standardization action mounts rides the tracked
// job view — mocked at the tracker boundary (the DatasetsImport twin's
// own pattern) so the card renders without a live WS stream
vi.mock("@/hooks/useJobTracking", () => ({
  useJob: (jobId: string | null) => ({
    snapshot: jobId === null ? null : jobState.snapshots[jobId] ?? null,
    cancel: jobId === null
      ? vi.fn()
      : vi.fn(async () => {
          jobState.cancels.push(jobId);
        }),
    refresh: jobId === null
      ? vi.fn()
      : vi.fn(async () => {
          jobState.refreshes.push(jobId);
        }),
  }),
}));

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
  // the real module keeps its types + parsers (the page narrows the
  // job relay through the REAL parseStandardizeReport); only the
  // networked chemistryApi surface is mocked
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

/** The backend's own standardization report (the machine payload the
 * completed job relays through the REAL parseStandardizeReport). */
const STD_REPORT = {
  source_dataset_id: "ds-1",
  column: "smiles",
  ops: ["reinvent"],
  counts: { n_rows: 5, changed: 2, unchanged: 1, rejected: 2 },
  rejected: [
    { row: 2, input: "not-a-smiles", reason: "unparseable" },
    { row: 3, input: "C", reason: "rejected-by-standardization-chain" },
  ],
  provenance: {
    kind: "standardized",
    source_dataset_id: "ds-1",
    column: "smiles",
    ops: ["reinvent"],
    neutralize: true,
  },
  dataset: {
    dataset_id: "ds-2-std",
    name: "solubility.csv (standardized)",
    shape: [3, 2],
    columns: ["smiles", "solubility"],
    target: "solubility",
  },
};

/** The backend's own sync endpoint answer (the machine payload). */
const EP_RESPONSE = {
  mode: "sync",
  source_dataset_id: "ds-1",
  dataset: {
    ...DATASET,
    dataset_id: "ds-2-ep",
    name: "solubility.csv (pIC50)",
    shape: [1, 4],
    target: "pIC50",
    task: "regression",
  },
  report: {
    smiles_col: "smiles",
    endpoint_col: "solubility",
    unit: "nM",
    aggregate: "median",
    upper_limit: 1e9,
    rows_in: 4,
    rows_missing_smiles: 1,
    rows_unparsable: 1,
    rows_out_of_range: 0,
    rows_censored: 1,
    rows_valid: 2,
    duplicates_collapsed: 1,
    rows_out: 1,
  },
};

beforeEach(() => {
  jobState.snapshots = {};
  jobState.cancels = [];
  jobState.refreshes = [];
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

/** Select the dataset the way a user does: the registry row on the
 * Inspect stage — the selection pre-guesses the SMILES column and so
 * arms both workbenches the way the ride ships. */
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

/** Return a Clean-stage workbench panel by its title text (the stage
 * also mounts the SAR, scaffold, similarity, active-learning, multitask
 * and transfer panels, so their shared labels are scoped out). */
function workbench(title: string): HTMLElement {
  const heading = screen.getByText(title);
  const panel = heading.closest("div.rounded-lg");
  if (!(panel instanceof HTMLElement)) {
    throw new Error(`workbench not found: ${title}`);
  }
  return panel;
}

describe("the Clean stage lane under the live locale (phase 6 r538)", () => {
  it("renders the need-dataset pointer from the dictionary with both workbenches honestly unmounted", async () => {
    await renderAtStage("Clean / Standardize / Select Columns");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    // the pointer rides the dictionary (the English value verbatim)
    expect(
      screen.getByText(en.datasetsClean.needDataset),
    ).toBeInTheDocument();
    // no dataset selected — neither workbench mounts, so neither
    // action exists and neither engine is ever armed
    expect(
      screen.queryByRole("button", { name: en.datasetsClean.standardizeButton }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.datasetsClean.prepareButton }),
    ).not.toBeInTheDocument();
    expect(chemistryMocks.standardize).not.toHaveBeenCalled();
    expect(datasetsMocks.endpoint).not.toHaveBeenCalled();
  });

  it("renders both workbenches' chrome from the dictionary with the machine vocabularies", async () => {
    await selectTheDataset();
    await gotoStage("Clean / Standardize / Select Columns");

    // the pointer is gone — the workbenches replaced it
    expect(
      screen.queryByText(en.datasetsClean.needDataset),
    ).not.toBeInTheDocument();

    // the Standardize workbench rides the dictionary
    expect(
      screen.getByText(en.datasetsClean.standardizeTitle),
    ).toBeInTheDocument();
    // r769 (the part35 Phase 4 union): the SAR/similarity/scaffold/
    // active-learning panels ride the same Clean stage card and each
    // carries its own SMILES-column label -- the part35 follow-up
    // scopes the shared-label query to the Standardize workbench.
    const standardizePanel = workbench(en.datasetsClean.standardizeTitle);
    expect(
      within(standardizePanel).getByText(en.datasetsClean.smilesColumnLabel),
    ).toBeInTheDocument();
    const tautomerBox = screen.getByLabelText(en.datasetsClean.tautomerCheck);
    const chainBox = screen.getByLabelText(en.datasetsClean.chainCheck);
    const unchargeBox = screen.getByLabelText(en.datasetsClean.unchargeCheck);
    // the shipped defaults: the tautomer pass off, the REINVENT4 chain
    // and its uncharge step on
    expect(tautomerBox).not.toBeChecked();
    expect(chainBox).toBeChecked();
    expect(unchargeBox).toBeChecked();
    // the pre-guessed column keeps the action armed at idle
    const runButton = screen.getByRole("button", {
      name: en.datasetsClean.standardizeButton,
    });
    expect(runButton).toBeEnabled();
    expect(
      screen.getByText(en.datasetsClean.standardizeNote),
    ).toBeInTheDocument();

    // the Prepare-endpoint workbench rides the dictionary
    expect(
      screen.getByText(en.datasetsClean.endpointTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.datasetsClean.endpointColumnLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.datasetsClean.endpointAutoOption),
    ).toBeInTheDocument();
    expect(screen.getByText(en.datasetsClean.unitLabel)).toBeInTheDocument();
    expect(
      screen.getByText(en.datasetsClean.outputColumnLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.datasetsClean.duplicateSmilesLabel),
    ).toBeInTheDocument();
    const outInput = screen.getByLabelText(en.datasetsClean.outputColumnAria);
    expect(outInput).toHaveValue("pIC50");
    const prepareButton = screen.getByRole("button", {
      name: en.datasetsClean.prepareButton,
    });
    expect(prepareButton).toBeEnabled();

    // every VALUE stays machine: the backend's own column names ride
    // both column selects, the placeholder stays, the engine's unit
    // vocabulary and the duplicate-aggregate vocabulary render
    // verbatim, and no busy label stands at idle
    // r769 (the part35 Phase 4 union): the Standardize + Endpoint pair
    // kept their two, and the four cheminformatics panels' own
    // SMILES-column selects add five more -- measured 7 on the union
    // tree (the machine VALUE stays machine, now in seven options).
    expect(screen.getAllByRole("option", { name: "smiles" })).toHaveLength(7);
    // r769 (the part35 Phase 4 union): the same five added column
    // selects list every dataset column -- solubility rides them all
    // (measured 7 beside the workbench's own pair).
    expect(screen.getAllByRole("option", { name: "solubility" })).toHaveLength(7);
    expect(screen.getAllByRole("option", { name: "select…" }).length).toBeGreaterThanOrEqual(1);
    // part35 follow-up: the per-panel scoping pins the shared labels
    // to their own workbench panels (each panel exactly its one).
    const endpointPanel = workbench(en.datasetsClean.endpointTitle);
    expect(
      within(standardizePanel).getAllByRole("option", { name: "smiles" }),
    ).toHaveLength(1);
    expect(
      within(endpointPanel).getAllByRole("option", { name: "smiles" }),
    ).toHaveLength(1);
    expect(
      within(standardizePanel).getAllByRole("option", { name: "solubility" }),
    ).toHaveLength(1);
    expect(
      within(endpointPanel).getAllByRole("option", { name: "solubility" }),
    ).toHaveLength(1);
    expect(
      within(standardizePanel).getByRole("option", { name: "select…" }),
    ).toBeInTheDocument();
    for (const unit of ["nM", "uM", "µM", "mM", "M", "pM"]) {
      expect(screen.getByRole("option", { name: unit })).toBeInTheDocument();
    }
    for (const rule of ["median", "mean", "first", "keep"]) {
      expect(screen.getByRole("option", { name: rule })).toBeInTheDocument();
    }
    expect(
      screen.queryByText(en.datasetsClean.submittingLabel),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(en.datasetsClean.preparingLabel),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.datasetsClean.selectDerivedButton }),
    ).not.toBeInTheDocument();
  });

  it("drives the Standardize click: the ops payload pins and the completed job relays the machine report", async () => {
    jobState.snapshots["job-std"] = {
      view: {
        state: "COMPLETED",
        operation: "chemistry.standardize",
        progress: 100,
        stage: "done",
        error: null,
        result_ready: true,
      },
    };
    chemistryMocks.standardize.mockResolvedValueOnce({
      mode: "job",
      job: { job_id: "job-std" },
    });
    jobsMocks.result.mockResolvedValueOnce({ result: STD_REPORT });
    await selectTheDataset();
    await gotoStage("Clean / Standardize / Select Columns");

    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsClean.standardizeButton }),
    );
    // the request rides the engine's own route vocabulary: the
    // pre-guessed column, the default ops, the uncharge flag, job mode
    expect(chemistryMocks.standardize).toHaveBeenCalledWith("ds-1", {
      column: "smiles",
      ops: ["reinvent"],
      neutralize: true,
      mode: "job",
    });

    // the completed job: the machine state chip and operation render
    // verbatim, the result relay fires the REAL parse path
    await waitFor(() => {
      expect(jobsMocks.result).toHaveBeenCalledWith("job-std");
    });
    expect(screen.getByText("COMPLETED")).toBeInTheDocument();
    expect(
      screen.getByText(/chemistry\.standardize · the standardization report/),
    ).toBeInTheDocument();

    // every VALUE stays machine: the counts line, the ops word, the
    // honest rejected table, the derived identity
    expect(
      await screen.findByText(/5 rows → 2 changed · 1 unchanged · 2 rejected/),
    ).toBeInTheDocument();
    expect(screen.getByText(/not-a-smiles/)).toBeInTheDocument();
    expect(screen.getByText(/rejected-by-standardization-chain/)).toBeInTheDocument();
    expect(
      screen.getByText(/solubility\.csv \(standardized\) \(ds-2-std\)/),
    ).toBeInTheDocument();
    expect(screen.getByText(/— the source is untouched/)).toBeInTheDocument();
    // the derived-dataset select action rides the dictionary
    expect(
      screen.getByRole("button", { name: en.datasetsClean.selectDerivedButton }),
    ).toBeInTheDocument();
    // the registry refresh rides the same completion
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalledTimes(2);
    });

    // the select action re-selects through the real lane
    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsClean.selectDerivedButton }),
    );
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-2-std");
      expect(datasetsMocks.preview).toHaveBeenCalledWith("ds-2-std", 10);
    });
  });

  it("the tautomer checkbox arms the canonical_tautomer op in the request payload", async () => {
    chemistryMocks.standardize.mockResolvedValueOnce({
      mode: "job",
      job: { job_id: "job-taut" },
    });
    await selectTheDataset();
    await gotoStage("Clean / Standardize / Select Columns");

    // the knob interaction the stage supports: arming the tautomer
    // pass rides the engine's own ops vocabulary
    await userEvent.click(
      screen.getByLabelText(en.datasetsClean.tautomerCheck),
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsClean.standardizeButton }),
    );
    expect(chemistryMocks.standardize).toHaveBeenCalledWith("ds-1", {
      column: "smiles",
      ops: ["canonical_tautomer", "reinvent"],
      neutralize: true,
      mode: "job",
    });
  });

  it("drives the Prepare-endpoint click: the knob payload pins and the machine report renders", async () => {
    datasetsMocks.endpoint.mockResolvedValueOnce(EP_RESPONSE);
    await selectTheDataset();
    await gotoStage("Clean / Standardize / Select Columns");

    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsClean.prepareButton }),
    );
    // the request rides the engine's own route vocabulary: the
    // auto-detected column, the shipped nM/pIC50/median defaults
    expect(datasetsMocks.endpoint).toHaveBeenCalledWith("ds-1", {
      value_column: null,
      unit: "nM",
      out_col: "pIC50",
      aggregate: "median",
      mode: "sync",
    });

    // every VALUE stays machine: the honest counts line with every
    // dropped row bucketed, the derived identity with its target
    expect(
      await screen.findByText(/4 rows in → 1 out/),
    ).toBeInTheDocument();
    expect(screen.getByText(/target pIC50 \(regression\)/)).toBeInTheDocument();
    expect(screen.getByText(/— the source is untouched/)).toBeInTheDocument();
    // the derived-dataset select action rides the dictionary
    expect(
      screen.getByRole("button", { name: en.datasetsClean.selectDerivedButton }),
    ).toBeInTheDocument();
    // the registry refresh rides the same completion
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalledTimes(2);
    });
  });

  it("rides both busy labels from the dictionary while the engines run", async () => {
    chemistryMocks.standardize.mockImplementation(
      () => new Promise(() => undefined),
    );
    datasetsMocks.endpoint.mockImplementation(
      () => new Promise(() => undefined),
    );
    await selectTheDataset();
    await gotoStage("Clean / Standardize / Select Columns");

    const runButton = screen.getByRole("button", {
      name: en.datasetsClean.standardizeButton,
    });
    await userEvent.click(runButton);
    // the busy label rides the dictionary; the action disarms itself
    expect(
      screen.getByText(en.datasetsClean.submittingLabel),
    ).toBeInTheDocument();
    expect(runButton).toBeDisabled();
    // no evidence yet — the machine payload has not landed
    expect(screen.queryByText(/rows →/)).not.toBeInTheDocument();

    const prepareButton = screen.getByRole("button", {
      name: en.datasetsClean.prepareButton,
    });
    await userEvent.click(prepareButton);
    expect(
      screen.getByText(en.datasetsClean.preparingLabel),
    ).toBeInTheDocument();
    expect(prepareButton).toBeDisabled();
    expect(screen.queryByText(/rows in →/)).not.toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine report stays", async () => {
    datasetsMocks.endpoint.mockResolvedValueOnce(EP_RESPONSE);
    await selectTheDataset();
    await gotoStage("Clean / Standardize / Select Columns");
    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsClean.prepareButton }),
    );
    await waitFor(() => {
      expect(screen.getByText(/4 rows in → 1 out/)).toBeInTheDocument();
    });

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the chrome follows the live locale
    expect(
      screen.getByText(fa.datasetsClean.standardizeTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.datasetsClean.endpointTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.datasetsClean.prepareButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.datasetsClean.selectDerivedButton }),
    ).toBeInTheDocument();
    // the English chrome is gone
    expect(
      screen.queryByText(en.datasetsClean.endpointTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.datasetsClean.prepareButton }),
    ).not.toBeInTheDocument();
    // every VALUE stays machine: the counts line, the derived
    // identity's target, the unit vocabulary survive verbatim
    expect(screen.getByText(/4 rows in → 1 out/)).toBeInTheDocument();
    expect(screen.getByText(/target pIC50 \(regression\)/)).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "nM" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "median" })).toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the whole lane in Persian from the start: the labels, the Latin tokens, the machine options", async () => {
    await selectTheDataset();
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    await gotoStage(fa.stageVocabulary.datasets.clean.label);

    // the chrome rides the Persian from the first paint
    expect(
      screen.getByText(fa.datasetsClean.standardizeTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.datasetsClean.endpointTitle),
    ).toBeInTheDocument();
    // the canonical Latin engine token stays Latin inside the
    // Persian prose (the REINVENT4 chain, the auto-detect candidates)
    expect(
      screen.getByText(fa.datasetsClean.chainCheck),
    ).toHaveTextContent("REINVENT4");
    expect(
      screen.getByText(fa.datasetsClean.endpointAutoOption),
    ).toHaveTextContent("EC50");
    expect(
      screen.getByText(fa.datasetsClean.endpointAutoOption),
    ).toHaveTextContent("IC50");
    // every VALUE stays machine: the unit and aggregate vocabularies
    // and the backend's own column names render verbatim
    expect(screen.getByRole("option", { name: "nM" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "keep" })).toBeInTheDocument();
    // r769 (the part35 Phase 4 union): the Standardize + Endpoint pair
    // kept their two, and the four cheminformatics panels' own
    // SMILES-column selects add five more -- measured 7 on the union
    // tree (the machine VALUE stays machine, now in seven options).
    expect(screen.getAllByRole("option", { name: "smiles" })).toHaveLength(7);
    // part35 follow-up: the per-panel scoping in the fa lane.
    const standardizePanel = workbench(fa.datasetsClean.standardizeTitle);
    const endpointPanel = workbench(fa.datasetsClean.endpointTitle);
    expect(
      within(standardizePanel).getAllByRole("option", { name: "smiles" }),
    ).toHaveLength(1);
    expect(
      within(endpointPanel).getAllByRole("option", { name: "smiles" }),
    ).toHaveLength(1);

    datasetsMocks.endpoint.mockResolvedValueOnce(EP_RESPONSE);
    await userEvent.click(
      screen.getByRole("button", { name: fa.datasetsClean.prepareButton }),
    );
    // the request payload stays machine under the Persian chrome
    expect(datasetsMocks.endpoint).toHaveBeenCalledWith("ds-1", {
      value_column: null,
      unit: "nM",
      out_col: "pIC50",
      aggregate: "median",
      mode: "sync",
    });
    expect(
      await screen.findByText(/4 rows in → 1 out/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.datasetsClean.selectDerivedButton }),
    ).toBeInTheDocument();
    // the English chrome never rendered in this drive
    expect(
      screen.queryByText(en.datasetsClean.endpointTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.datasetsClean.prepareButton }),
    ).not.toBeInTheDocument();
  });

  it("renders the machine error strings verbatim through the shared error banner", async () => {
    chemistryMocks.standardize.mockRejectedValueOnce(
      new Error("standardize failed: the engine is offline"),
    );
    datasetsMocks.endpoint.mockRejectedValueOnce(
      new Error("endpoint prepare failed: the magnitude column is unparsable"),
    );
    await selectTheDataset();
    await gotoStage("Clean / Standardize / Select Columns");

    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsClean.standardizeButton }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsClean.prepareButton }),
    );

    // the backend's own error strings stay machine, verbatim, behind
    // the shared banner's dictionary prefix
    const alerts = await screen.findAllByRole("alert");
    const text = alerts.map((alert) => alert.textContent).join(" ");
    expect(text).toContain("Request failed:");
    expect(text).toContain("standardize failed: the engine is offline");
    expect(text).toContain(
      "endpoint prepare failed: the magnitude column is unparsable",
    );
  });
});

describe("the r538 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales with the frozen anchors", () => {
    expect(Object.keys(fa.datasetsClean).sort()).toEqual(
      Object.keys(en.datasetsClean).sort(),
    );
    expect(Object.keys(en.datasetsClean)).toHaveLength(20);
    // the frozen English anchors (the LIVE en values, exact string
    // equality — the ride's pre-flight literals verbatim)
    expect(en.datasetsClean.needDataset).toBe(
      "Select a dataset in Inspect to see the loader's column policy and arm the standardization action.",
    );
    expect(en.datasetsClean.standardizeTitle).toBe(
      "Standardize — the Clean stage's verb (the REINVENT-style engine)",
    );
    expect(en.datasetsClean.chainCheck).toBe(
      "REINVENT4 chain (fragment → salts → uncharge → cleanup → gates)",
    );
    expect(en.datasetsClean.standardizeNote).toBe(
      "The standardized frame registers as a NEW derived dataset (provenance — source id, column, ops — carried in its view); the source dataset is never modified. Rows the engine rejects are reported below, never silently dropped.",
    );
    expect(en.datasetsClean.smilesColumnLabel).toBe("SMILES column");
    expect(en.datasetsClean.submittingLabel).toBe("Submitting…");
    expect(en.datasetsClean.endpointAutoOption).toBe(
      "auto-detect (EC50 / IC50 candidates)",
    );
    expect(en.datasetsClean.outputColumnAria).toBe("Output column name");
    // the r538 close's endpointNote repair (the completion pass caught
    // the frozen note; the 20th key landed with this firing's close)
    expect(en.datasetsClean.endpointNote).toBe(
      "The engine converts the magnitude column to −log10(value [M]) with the unit respected and registers a NEW derived dataset whose target IS the converted column (task: regression) — exactly the regression target every QSAR model expects. Censored </> magnitudes keep their value; every dropped row is bucketed in the report, never silently dropped; the source dataset is untouched.",
    );
    // the canonical Latin machine tokens stay Latin inside the LIVE
    // Persian prose
    expect(fa.datasetsClean.smilesColumnLabel).toContain("SMILES");
    expect(fa.datasetsClean.chainCheck).toContain("REINVENT4");
    expect(fa.datasetsClean.endpointTitle).toContain("pIC50/pKi");
    expect(fa.datasetsClean.endpointAutoOption).toContain("EC50");
    expect(fa.datasetsClean.duplicateSmilesLabel).toContain("SMILES");
    // the Persian is real Persian (every value carries Arabic-script
    // characters)
    for (const key of Object.keys(fa.datasetsClean)) {
      expect(
        fa.datasetsClean[key as keyof typeof fa.datasetsClean],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // Persian anchors pinned literally (the busy pair)
    expect(fa.datasetsClean.submittingLabel).toBe("در حالِ ارسال…");
    expect(fa.datasetsClean.preparingLabel).toBe("در حالِ آماده‌سازی…");
  });
});
