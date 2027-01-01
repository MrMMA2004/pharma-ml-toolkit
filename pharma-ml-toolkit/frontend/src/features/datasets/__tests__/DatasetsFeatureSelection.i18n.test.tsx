import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dsStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView, FramePreview } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r539 — the folded feature-selection prose lane, the
 * thirty-rounds firing continuing) — the r444 BACT fold that lives
 * inside the Clean / Standardize / Select Columns stage rides the live
 * locale: the three loader-policy chip titles (numeric kept /
 * categorical kept / dropped by the loader) and the real load_dataset
 * policy paragraph ride the ``datasetsFeatureSelection`` branch while
 * every VALUE stays machine — the backend's own column names riding
 * the chips, the chip counts in the title suffixes, the none
 * fallback for an empty chip group, and the load_dataset engine token
 * (Latin inside the Persian prose too) — so only the fold's prose
 * localizes; the page is not restructured (the fold stays mounted
 * inside the clean stage region, below whose workbenches it always
 * rode).
 *
 * Provenance: the ``datasetsFeatureSelection`` dictionary branch and
 * the DatasetsPage ride were landed by the concurrent authoring
 * session (verified compiling); this twin is the lane's verification
 * layer, authored in the same completion round. The clean stage's own
 * workbench chrome (needDataset, the Standardize workbench) is the
 * concurrent r538 ``datasetsClean`` lane — pinned here only as the
 * stage-position fact and as the vehicle for the stage-supported
 * service interaction, never as this lane's chrome.
 *
 * The English values are byte-identical to the fold's pre-flight
 * literals; the Persian is a real translation with the load_dataset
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

/** The fold's full machine vocabulary: all three chip groups carry
 * the backend's own column names over a loaded frame. */
const DATASET: DatasetView = {
  dataset_id: "ds-1",
  name: "solubility.csv",
  source_filename: "solubility.csv",
  size_bytes: 4096,
  shape: [128, 8],
  columns: [
    "smiles",
    "solubility",
    "molwt",
    "logp",
    "tpsa",
    "ring_class",
    "compound_id",
    "date_recorded",
  ],
  target: "solubility",
  task: "regression",
  n_features: 3,
  feature_names: ["molwt", "logp", "tpsa"],
  classes: null,
  class_counts: null,
  dropped_columns: ["compound_id", "date_recorded"],
  categorical_columns: ["ring_class"],
  summary: {},
  created_at: "2026-11-21T00:00:00Z",
};

/** A sparser frame: the categorical chip group is empty, so its
 * machine fallback (the none word under the zero count) shows. */
const SPARSE: DatasetView = {
  dataset_id: "ds-2",
  name: "sparse.csv",
  source_filename: "sparse.csv",
  size_bytes: 1024,
  shape: [64, 4],
  columns: ["smiles", "solubility", "molwt", "compound_id"],
  target: "solubility",
  task: "regression",
  n_features: 1,
  feature_names: ["molwt"],
  classes: null,
  class_counts: null,
  dropped_columns: ["compound_id"],
  categorical_columns: [],
  summary: {},
  created_at: "2026-11-21T00:00:00Z",
};

const FRAME: FramePreview = {
  columns: ["smiles", "solubility", "molwt"],
  dtypes: { smiles: "object", solubility: "float64", molwt: "float64" },
  n_rows: 128,
  returned: 10,
  rows: [["CCO", -1.2, 46.07], ["CCC", -0.4, 44.1]],
};

/** The clean stage's own nav label (the English drive). */
const CLEAN_STAGE = "Clean / Standardize / Select Columns";

/** Escape a chip title for a substring regex (the absence checks —
 * the title rides the DOM with a variable count suffix). */
function reTitle(value: string): RegExp {
  return new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
}

/** The fold's chip grid: the parent of its policy note. The same
 * column names also appear in the workbenches mounted below and in the
 * active-learning feature checkboxes, so chip assertions scope here. */
function foldFor(noteText: string): HTMLElement {
  const note = screen.getByText(noteText);
  const container = note.parentElement;
  if (container === null) {
    throw new Error("the feature-selection fold has no container");
  }
  return container;
}

/** Return the Standardize workbench panel (the fold sits above it). */
function standardizePanel(): HTMLElement {
  const heading = screen.getByText(en.datasetsClean.standardizeTitle);
  const panel = heading.closest("div.rounded-lg");
  if (!(panel instanceof HTMLElement)) {
    throw new Error("the Standardize workbench was not found");
  }
  return panel;
}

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

/** Select the dataset the way a user does: the registry row (the
 * fold's own feed — the view + preview request pair). */
async function selectTheDataset(dataset: DatasetView = DATASET): Promise<void> {
  datasetsMocks.list.mockResolvedValue({ datasets: [dataset] });
  datasetsMocks.view.mockResolvedValue(dataset);
  datasetsMocks.preview.mockResolvedValue(FRAME);
  await renderAtStage("Inspect");
  await waitFor(() => {
    expect(datasetsMocks.list).toHaveBeenCalled();
  });
  await userEvent.click(screen.getByText(dataset.name));
  await waitFor(() => {
    expect(datasetsMocks.view).toHaveBeenCalledWith(dataset.dataset_id);
  });
}

describe("the folded feature-selection prose inside the Clean stage (r539)", () => {
  it("renders the loader-policy fold from the dictionary with the machine column vocabulary", async () => {
    await selectTheDataset();
    await gotoStage(CLEAN_STAGE);

    // the three chip titles ride the dictionary with the machine
    // counts in their suffixes (the English values are the fold's
    // pre-flight literals verbatim)
    expect(
      screen.getByText(`${en.datasetsFeatureSelection.chipsKeptTitle} (3)`),
    ).toBeInTheDocument();
    expect(
      screen.getByText(`${en.datasetsFeatureSelection.chipsCategoricalTitle} (1)`),
    ).toBeInTheDocument();
    expect(
      screen.getByText(`${en.datasetsFeatureSelection.chipsDroppedTitle} (2)`),
    ).toBeInTheDocument();

    // the policy paragraph rides the dictionary with the engine's own
    // Latin token
    const note = screen.getByText(en.datasetsFeatureSelection.loaderPolicyNote);
    expect(note).toBeInTheDocument();
    expect(note).toHaveTextContent("load_dataset");

    // every VALUE stays machine: the backend's own column names ride
    // the chips (scoped to the fold's chip grid — the same names
    // legitimately appear in the workbenches' select options and the
    // active-learning feature checkboxes)
    const fold = foldFor(en.datasetsFeatureSelection.loaderPolicyNote);
    for (const name of ["molwt", "logp", "tpsa", "ring_class", "compound_id", "date_recorded"]) {
      expect(
        within(fold).getByText(name, { selector: "span" }),
      ).toBeInTheDocument();
    }

    // the fold's own feed — the selection's request pair — fired with
    // the machine payload
    expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
    expect(datasetsMocks.preview).toHaveBeenCalledWith("ds-1", 10);

    // the fold stays mounted INSIDE the clean stage: the stage's own
    // Standardize workbench (the r538 lane's chrome — pinned here only
    // as the stage-position fact) renders below it
    expect(
      screen.getByText(en.datasetsClean.standardizeTitle),
    ).toBeInTheDocument();
    // and the r538 lane's need-dataset pointer is correctly gone once
    // the fold's feed armed the stage
    expect(
      screen.queryByText(en.datasetsClean.needDataset),
    ).not.toBeInTheDocument();
  });

  it("keeps the fold off the stage until a dataset is selected", async () => {
    await renderAtStage(CLEAN_STAGE);
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    // the stage's empty state is the r538 lane's pointer (the fold
    // rides the SAME card, gated on the selection)
    expect(screen.getByText(en.datasetsClean.needDataset)).toBeInTheDocument();

    // the fold never renders un-armed — no chip titles, no counts, no
    // policy note
    expect(
      screen.queryByText(reTitle(en.datasetsFeatureSelection.chipsKeptTitle)),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(reTitle(en.datasetsFeatureSelection.chipsCategoricalTitle)),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(reTitle(en.datasetsFeatureSelection.chipsDroppedTitle)),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(en.datasetsFeatureSelection.loaderPolicyNote),
    ).not.toBeInTheDocument();
    // no selection — the fold's feed never fired
    expect(datasetsMocks.view).not.toHaveBeenCalled();
  });

  it("renders the machine fallback for an empty chip group with its zero count", async () => {
    await selectTheDataset(SPARSE);
    await gotoStage(CLEAN_STAGE);

    // the empty categorical group carries its machine zero count and
    // the none fallback — the page-local machine word, never the
    // branch's chrome
    expect(
      screen.getByText(`${en.datasetsFeatureSelection.chipsCategoricalTitle} (0)`),
    ).toBeInTheDocument();
    // r769 (the part35 Phase 4 union): the cheminformatics panels'
    // empty-state chrome renders two more plain "none" texts beside
    // the fold's categorical fallback -- measured 3 on the union tree.
    expect(screen.getAllByText("none")).toHaveLength(3);
    // part35 follow-up: the scoped fold pin.
    const fold = foldFor(en.datasetsFeatureSelection.loaderPolicyNote);
    expect(within(fold).getAllByText("none")).toHaveLength(1);
    // the other two groups still carry their machine column names
    expect(
      screen.getByText(`${en.datasetsFeatureSelection.chipsKeptTitle} (1)`),
    ).toBeInTheDocument();
    expect(
      screen.getByText(`${en.datasetsFeatureSelection.chipsDroppedTitle} (1)`),
    ).toBeInTheDocument();
    expect(within(fold).getByText("molwt", { selector: "span" })).toBeInTheDocument();
    expect(
      within(fold).getByText("compound_id", { selector: "span" }),
    ).toBeInTheDocument();
    // the policy note rides the dictionary unchanged
    expect(
      screen.getByText(en.datasetsFeatureSelection.loaderPolicyNote),
    ).toBeInTheDocument();
  });

  it("drives the stage's standardize interaction: the machine payload pinned, the fold stays mounted", async () => {
    // the stage-supported service interaction (the workbench below the
    // fold) rides the never-landing promise so the busy state holds
    chemistryMocks.standardize.mockImplementation(
      () => new Promise(() => undefined),
    );
    await selectTheDataset();
    await gotoStage(CLEAN_STAGE);

    // arm the workbench the way a user does: pick the SMILES column
    // (the r538 lane's label — the vehicle, not this lane's chrome)
    const columnSelect = within(standardizePanel()).getByLabelText(
      en.datasetsClean.smilesColumnLabel,
    );
    await userEvent.selectOptions(columnSelect, "smiles");
    const button = screen.getByRole("button", {
      name: en.datasetsClean.standardizeButton,
    });
    await userEvent.click(button);

    // the interaction fires with its machine payload (the ops list is
    // the default checkbox state — chain + neutralize, no tautomer)
    expect(chemistryMocks.standardize).toHaveBeenCalledWith("ds-1", {
      column: "smiles",
      ops: ["reinvent"],
      neutralize: true,
      mode: "job",
    });

    // the busy label rides the r538 lane's dictionary; the action
    // disarms itself while it runs
    expect(screen.getByText(en.datasetsClean.submittingLabel)).toBeInTheDocument();
    expect(button).toBeDisabled();

    // the fold keeps riding above the interaction — the chip titles,
    // the machine columns and the policy note stay mounted
    expect(
      screen.getByText(`${en.datasetsFeatureSelection.chipsKeptTitle} (3)`),
    ).toBeInTheDocument();
    expect(
      within(foldFor(en.datasetsFeatureSelection.loaderPolicyNote)).getByText(
        "molwt",
        { selector: "span" },
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.datasetsFeatureSelection.loaderPolicyNote),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the fold's chrome follows, the machine vocabulary stays", async () => {
    await selectTheDataset();
    await gotoStage(CLEAN_STAGE);
    // the English fold is mounted
    expect(
      screen.getByText(en.datasetsFeatureSelection.loaderPolicyNote),
    ).toBeInTheDocument();

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });

    // the fold's chrome follows the live locale — the three chip
    // titles with their machine counts in the suffixes
    expect(
      screen.getByText(`${fa.datasetsFeatureSelection.chipsKeptTitle} (3)`),
    ).toBeInTheDocument();
    expect(
      screen.getByText(`${fa.datasetsFeatureSelection.chipsCategoricalTitle} (1)`),
    ).toBeInTheDocument();
    expect(
      screen.getByText(`${fa.datasetsFeatureSelection.chipsDroppedTitle} (2)`),
    ).toBeInTheDocument();
    // the Persian policy paragraph with the Latin engine token inside
    const note = screen.getByText(fa.datasetsFeatureSelection.loaderPolicyNote);
    expect(note).toHaveTextContent("load_dataset");

    // the English chrome is gone
    expect(
      screen.queryByText(en.datasetsFeatureSelection.loaderPolicyNote),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(reTitle(en.datasetsFeatureSelection.chipsKeptTitle)),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(reTitle(en.datasetsFeatureSelection.chipsDroppedTitle)),
    ).not.toBeInTheDocument();

    // every VALUE stays machine: the backend's own column names and
    // the none-less counts survive the switch verbatim
    const fold = foldFor(fa.datasetsFeatureSelection.loaderPolicyNote);
    expect(within(fold).getByText("molwt", { selector: "span" })).toBeInTheDocument();
    expect(
      within(fold).getByText("compound_id", { selector: "span" }),
    ).toBeInTheDocument();
    expect(within(fold).getByText("ring_class", { selector: "span" })).toBeInTheDocument();

    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the whole fold in Persian from the start: the fa stage vocabulary opens the stage", async () => {
    await selectTheDataset();
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    await gotoStage(fa.stageVocabulary.datasets.clean.label);

    // the fold rides the Persian from the first paint — the chip
    // titles with the machine counts, the policy note with the
    // load_dataset token kept Latin inside the Persian prose
    expect(
      screen.getByText(`${fa.datasetsFeatureSelection.chipsKeptTitle} (3)`),
    ).toBeInTheDocument();
    expect(
      screen.getByText(`${fa.datasetsFeatureSelection.chipsCategoricalTitle} (1)`),
    ).toBeInTheDocument();
    expect(
      screen.getByText(`${fa.datasetsFeatureSelection.chipsDroppedTitle} (2)`),
    ).toBeInTheDocument();
    const note = screen.getByText(fa.datasetsFeatureSelection.loaderPolicyNote);
    expect(note).toHaveTextContent("load_dataset");

    // every VALUE stays machine: the backend's own column names ride
    // the chips under the Persian chrome
    const fold = foldFor(fa.datasetsFeatureSelection.loaderPolicyNote);
    expect(within(fold).getByText("molwt", { selector: "span" })).toBeInTheDocument();
    expect(within(fold).getByText("tpsa", { selector: "span" })).toBeInTheDocument();
    expect(
      within(fold).getByText("date_recorded", { selector: "span" }),
    ).toBeInTheDocument();

    // the English chrome never rendered in this drive
    expect(
      screen.queryByText(en.datasetsFeatureSelection.loaderPolicyNote),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(reTitle(en.datasetsFeatureSelection.chipsKeptTitle)),
    ).not.toBeInTheDocument();
  });
});

describe("the r539 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales", () => {
    expect(Object.keys(fa.datasetsFeatureSelection).sort()).toEqual(
      Object.keys(en.datasetsFeatureSelection).sort(),
    );
    // the frozen English anchors (the fold's pre-flight literals
    // verbatim)
    expect(en.datasetsFeatureSelection.chipsKeptTitle).toBe(
      "Numeric features (kept)",
    );
    expect(en.datasetsFeatureSelection.chipsCategoricalTitle).toBe(
      "Categorical (kept)",
    );
    expect(en.datasetsFeatureSelection.chipsDroppedTitle).toBe(
      "Dropped by the loader",
    );
    expect(en.datasetsFeatureSelection.loaderPolicyNote).toBe(
      "The real load_dataset policy: non-numeric, non-categorical columns (IDs, free text, dates) are dropped from the feature matrix; the target column is auto-detected and its task inferred. The full frame stays available to the backend — nothing is lost server-side.",
    );
    // the load_dataset engine token stays Latin inside the Persian prose
    expect(fa.datasetsFeatureSelection.loaderPolicyNote).toContain(
      "load_dataset",
    );
    // the Persian is real Persian (every value carries Arabic-script
    // characters)
    for (const key of Object.keys(fa.datasetsFeatureSelection)) {
      expect(
        fa.datasetsFeatureSelection[key as keyof typeof fa.datasetsFeatureSelection],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // two Persian anchors pinned literally (the dropped-chips title,
    // the kept title)
    expect(fa.datasetsFeatureSelection.chipsDroppedTitle).toBe(
      "کنارگذاشته‌های بارگذار",
    );
    expect(fa.datasetsFeatureSelection.chipsKeptTitle).toBe(
      "ویژگی‌های عددی (نگه‌داشته‌شده)",
    );
  });
});
