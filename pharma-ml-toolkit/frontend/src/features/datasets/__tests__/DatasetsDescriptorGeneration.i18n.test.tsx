import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dsStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CHEMISTRY_MAX_SMILES } from "@/services/chemistry/client";
import type { ColumnValues, DatasetView, FramePreview } from "@/services/datasets/client";
import { en, fa, fmt, fmt3 } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r540 — the Datasets Descriptor / Fingerprint
 * Generation stage lane, the thirty-rounds firing continuing) — the
 * stage rides the live locale through the ``datasetsDescriptorGeneration``
 * branch, and the delegated DescriptorCatalogPanel binds the SAME branch
 * itself (the DistributionsLane precedent). The page carries the SMILES
 * source toggle with its two options, the column pull pair, the
 * direct-input label with its cap note and the parsed-count line's
 * over/within-cap suffixes, the arming empty state, the Descriptors and
 * Fingerprints card titles with their scientific explanations, the
 * descriptor-set label with its preview template, the compute pairs
 * with their busy label, and the catalog-applied status with its clear
 * action; the panel carries its aria label, the search chrome, the
 * family/kind filter labels with all seven option labels, the status
 * line's busy/total/selected phrases, the sr-only caption and select
 * header, the four table headers, the row-select template, the
 * undocumented-unit fallback, the item-20 estimate template, the honest
 * rdkit-only note, and the Apply pair — while every VALUE stays machine
 * — the catalog entry ids/labels/units/costs, the pulled column's own
 * summary, the SMILES lines, the counts, the descriptor-set and fp-kind
 * option tokens, and the request payloads' engine vocabulary — so only
 * the chrome localizes.
 *
 * HONEST PROVENANCE: the branch, the page ride, and the delegated
 * panel binding were landed by the concurrent authoring session
 * (r540, flight 62 — verified compiling); this twin is the lane's
 * verification, not its author. The English values are byte-identical
 * to the stage's pre-flight literals (the frozen anchors); the Persian
 * is a real translation under the flight-1 rules (SMILES, RDKit,
 * Mordred, Morgan stay Latin inside the Persian prose). Services are
 * mocked at the network/service boundary only; the page, its state
 * machines, the panel, and the DOM are the real ones.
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
  featureFramesEstimate: vi.fn(),
}));
const catalogMocks = vi.hoisted(() => ({ search: vi.fn(), estimate: vi.fn() }));
vi.mock("@/services/chemistry/client", async (importOriginal) => {
  // the real module keeps its types + parsers (and the
  // CHEMISTRY_MAX_SMILES cap); only the networked chemistryApi surface
  // and the panel's catalogApi are mocked
  const actual = await importOriginal<typeof import("@/services/chemistry/client")>();
  return {
    ...actual,
    chemistryApi: {
      descriptors: chemistryMocks.descriptors,
      fingerprints: chemistryMocks.fingerprints,
      standardize: chemistryMocks.standardize,
      registerFrames: chemistryMocks.registerFrames,
      registerFeatureFrames: chemistryMocks.registerFeatureFrames,
      featureFramesEstimate: chemistryMocks.featureFramesEstimate,
    },
    catalogApi: {
      search: catalogMocks.search,
      estimate: catalogMocks.estimate,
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

/** The column-pull lane's machine answer (the pulled SMILES column). */
const COLUMN: ColumnValues = {
  column: "smiles",
  dtype: "object",
  n_rows: 128,
  returned: 3,
  truncated: false,
  values: ["CCO", "CCC", "c1ccccc1"],
};

/** The backend catalog's own machine entries (ids/units/costs verbatim). */
const MOLWT = {
  id: "rdkit.MolWt",
  kind: "descriptor",
  family: "rdkit_2d",
  label: "MolWt",
  description: "Molecular weight (RDDkit docstring)",
  unit: "g/mol",
  cost: "cheap",
  missing_behavior: "row_dropped",
  controls: {},
  engine_family: null,
  apply_route: "descriptors",
  compute_kind: null,
};

const MORGAN_FP = {
  id: "fp.morgan",
  kind: "fingerprint",
  family: "fingerprint",
  label: "Morgan (ECFP-style)",
  description: "Circular-environment fingerprint.",
  unit: null,
  cost: "cheap",
  missing_behavior: "row_dropped",
  controls: {
    radius: { min: 0, max: 6, default: 2 },
    n_bits: { min: 33, max: 16384, default: 2048 },
    counts: { default: false },
    chirality: { default: false },
  },
  engine_family: "ecfp",
  apply_route: "frames",
  compute_kind: "morgan",
};

const FCFP_FP = {
  id: "fp.fcfp",
  kind: "fingerprint",
  family: "fingerprint",
  label: "FCFP",
  description: "Feature-invariant circular fingerprint.",
  unit: null,
  cost: "cheap",
  missing_behavior: "row_dropped",
  controls: {
    radius: { min: 0, max: 6, default: 2 },
    n_bits: { min: 33, max: 16384, default: 2048 },
    chirality: { default: false },
  },
  engine_family: "fcfp",
  apply_route: "feature-frames",
  compute_kind: null,
};

const PATTERN_FP = {
  id: "fp.pattern",
  kind: "fingerprint",
  family: "fingerprint",
  label: "Pattern",
  description: "Substructure screening fingerprint.",
  unit: null,
  cost: "moderate",
  missing_behavior: "row_dropped",
  controls: {},
  engine_family: "pattern",
  apply_route: "feature-frames",
  compute_kind: null,
};

const CATALOG = { total: 2, entries: [MOLWT, MORGAN_FP] };

const ESTIMATE = {
  columns: 1,
  n_rows: 2,
  estimated_bytes: 2048,
  note: "arithmetic",
};

beforeEach(() => {
  jobState.snapshots = {};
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
  chemistryMocks.featureFramesEstimate.mockReset().mockResolvedValue({
    families: {},
    columns: 0,
    nRows: 0,
    itemsizeBytes: 4,
    estimatedBytes: 0,
    note: "test estimate",
  });
  chemistryMocks.descriptors.mockReset();
  chemistryMocks.fingerprints.mockReset();
  catalogMocks.search.mockReset().mockResolvedValue(CATALOG);
  catalogMocks.estimate.mockReset().mockResolvedValue(ESTIMATE);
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

/** Open the direct-input lane: the toggle plus two typed lines. */
async function openDirectWithTwoLines(): Promise<void> {
  await renderAtStage("Descriptor / Fingerprint Generation");
  await waitFor(() => {
    expect(datasetsMocks.list).toHaveBeenCalled();
  });
  await userEvent.selectOptions(
    screen.getByLabelText(en.datasetsDescriptorGeneration.smilesSourceLabel),
    "direct",
  );
  await userEvent.type(
    screen.getByLabelText(en.datasetsDescriptorGeneration.directInputLabel),
    "CCO{enter}{enter}CCC{enter}",
  );
}

describe("the Descriptor / Fingerprint Generation stage lane under the live locale (r540)", () => {
  it("renders the source toggle and the arming empty state from the dictionary, the lane honestly disarmed", async () => {
    await renderAtStage("Descriptor / Fingerprint Generation");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    // the source toggle rides the dictionary (the English values are
    // the pre-flight literals verbatim)
    const source = screen.getByLabelText(
      en.datasetsDescriptorGeneration.smilesSourceLabel,
    );
    expect(source).toBeInTheDocument();
    expect(
      within(source).getByRole("option", {
        name: en.datasetsDescriptorGeneration.sourceOptionColumn,
      }),
    ).toBeInTheDocument();
    expect(
      within(source).getByRole("option", {
        name: en.datasetsDescriptorGeneration.sourceOptionDirect,
      }),
    ).toBeInTheDocument();
    // the column-pull pair: the label rides the dictionary, the button
    // stays honestly disabled (no dataset selected)
    expect(
      screen.getByLabelText(en.datasetsDescriptorGeneration.smilesColumnLabel),
    ).toBeInTheDocument();
    const pull = screen.getByRole("button", {
      name: en.datasetsDescriptorGeneration.pullButton,
    });
    expect(pull).toBeInTheDocument();
    expect(pull).toBeDisabled();
    // the arming empty state rides the dictionary
    expect(
      screen.getByText(en.datasetsDescriptorGeneration.needSmiles),
    ).toBeInTheDocument();
    // the cards stay un-mounted until a source arms them — so the
    // delegated panel never fired its catalog search either
    expect(
      screen.queryByText(en.datasetsDescriptorGeneration.descriptorsTitle),
    ).not.toBeInTheDocument();
    expect(catalogMocks.search).not.toHaveBeenCalled();
    expect(datasetsMocks.column).not.toHaveBeenCalled();
    expect(chemistryMocks.descriptors).not.toHaveBeenCalled();
    expect(chemistryMocks.fingerprints).not.toHaveBeenCalled();
  });

  it("switches to the direct-input lane: the label, the note, the parsed-count line, the cards, and the machine set options", async () => {
    await openDirectWithTwoLines();

    // the direct-input chrome rides the dictionary
    expect(
      screen.getByLabelText(en.datasetsDescriptorGeneration.directInputLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.datasetsDescriptorGeneration.directNote),
    ).toBeInTheDocument();
    // the parsed-count line: the template fill joined with the
    // within-cap suffix (two adjacent text nodes)
    expect(
      screen.getByText(
        fmt(en.datasetsDescriptorGeneration.directCountTemplate, "2") +
          en.datasetsDescriptorGeneration.withinCapSuffix,
      ),
    ).toBeInTheDocument();

    // the two cards ride the dictionary (the fingerprints title is
    // anchored through its note — the family filter option shares the
    // literal "Fingerprints")
    expect(
      screen.getByText(en.datasetsDescriptorGeneration.descriptorsTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.datasetsDescriptorGeneration.descriptorsNote),
    ).toBeInTheDocument();
    const fingerprintsCard = screen.getByText(
      en.datasetsDescriptorGeneration.fingerprintsNote,
    ).parentElement;
    expect(
      within(fingerprintsCard as HTMLElement).getByText(
        en.datasetsDescriptorGeneration.fingerprintsTitle,
      ),
    ).toBeInTheDocument();

    // every VALUE stays machine: the descriptor-set option tokens and
    // the preview of the default set
    const setSelect = screen.getByLabelText(
      en.datasetsDescriptorGeneration.descriptorSetLabel,
    );
    for (const option of ["Morgan (RDKit)", "RDKit descriptors (all)", "Mordred"]) {
      expect(
        within(setSelect).getByRole("option", { name: option }),
      ).toBeInTheDocument();
    }
    expect(
      screen.getByText(
        fmt(en.datasetsDescriptorGeneration.descriptorSetPreviewTemplate, "morgan"),
      ),
    ).toBeInTheDocument();
    // the compute pair rides the dictionary
    expect(
      screen.getByRole("button", {
        name: en.datasetsDescriptorGeneration.computeDescriptorsButton,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: en.datasetsDescriptorGeneration.generateFingerprintsButton,
      }),
    ).toBeInTheDocument();
  });

  it("the delegated panel rides the same branch: the search chrome, the seven option labels, the machine catalog values, the idle Apply", async () => {
    await openDirectWithTwoLines();

    // the panel's own chrome rides the SAME branch (the delegated
    // DistributionsLane precedent)
    const panel = screen.getByRole("region", {
      name: en.datasetsDescriptorGeneration.panelAria,
    });
    expect(panel).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.datasetsDescriptorGeneration.searchLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(en.datasetsDescriptorGeneration.searchPlaceholder),
    ).toBeInTheDocument();
    const family = screen.getByLabelText(
      en.datasetsDescriptorGeneration.familyLabel,
    );
    expect(family).toBeInTheDocument();
    for (const option of [
      en.datasetsDescriptorGeneration.familyAllOption,
      en.datasetsDescriptorGeneration.familyRdkit2dOption,
      en.datasetsDescriptorGeneration.familyFingerprintOption,
      en.datasetsDescriptorGeneration.familyMordredOption,
    ]) {
      expect(within(family).getByRole("option", { name: option })).toBeInTheDocument();
    }
    const kind = screen.getByLabelText(
      en.datasetsDescriptorGeneration.kindLabel,
    );
    for (const option of [
      en.datasetsDescriptorGeneration.kindBothOption,
      en.datasetsDescriptorGeneration.kindDescriptorOption,
      en.datasetsDescriptorGeneration.kindFingerprintOption,
    ]) {
      expect(within(kind).getByRole("option", { name: option })).toBeInTheDocument();
    }

    // the status line's total phrase; the machine VALUES render
    // verbatim (the backend's own entry ids/units/costs/families)
    expect(
      await screen.findByText(
        fmt(en.datasetsDescriptorGeneration.totalEntriesTemplate, "2"),
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("rdkit.MolWt")).toBeInTheDocument();
    expect(screen.getByText("g/mol")).toBeInTheDocument();
    // both machine rows carry their own machine cost verbatim
    expect(screen.getAllByText("cheap").length).toBe(2);
    expect(screen.getByText("rdkit_2d")).toBeInTheDocument();
    expect(screen.getByText("fp.morgan")).toBeInTheDocument();
    // the undocumented-unit fallback rides the dictionary
    expect(
      screen.getByText(en.datasetsDescriptorGeneration.undocumentedUnit),
    ).toBeInTheDocument();

    // the table chrome (scoped: "Family" is also the filter's label)
    const table = screen.getByRole("table");
    expect(
      within(table).getByText(en.datasetsDescriptorGeneration.captionSrOnly),
    ).toBeInTheDocument();
    expect(
      within(table).getByText(en.datasetsDescriptorGeneration.selectHeaderSrOnly),
    ).toBeInTheDocument();
    for (const header of [
      en.datasetsDescriptorGeneration.headerDescriptor,
      en.datasetsDescriptorGeneration.headerFamily,
      en.datasetsDescriptorGeneration.headerUnit,
      en.datasetsDescriptorGeneration.headerCost,
    ]) {
      expect(within(table).getByText(header)).toBeInTheDocument();
    }
    // the idle Apply rides the dictionary
    expect(
      screen.getByRole("button", {
        name: en.datasetsDescriptorGeneration.applyIdleButton,
      }),
    ).toBeInTheDocument();
  });

  it("drives the panel's selection: the estimate, the honest rdkit-only gate, the Apply pair, the applied status with its clear action", async () => {
    await openDirectWithTwoLines();

    // select the rdkit entry the way a user does: the row checkbox
    // (the aria label rides the row-select template)
    const molwt = screen.getByLabelText(
      fmt(en.datasetsDescriptorGeneration.selectRowTemplate, "MolWt"),
    );
    await userEvent.click(molwt);
    // the estimate request carries the machine selection and the
    // lane's own row count (two direct lines)
    await waitFor(() => {
      expect(catalogMocks.estimate).toHaveBeenCalledWith(
        [{ id: "rdkit.MolWt", params: {} }],
        2,
      );
    });
    // the estimate line rides the template with the machine memory format
    expect(
      screen.getByTestId("catalog-estimate"),
    ).toHaveTextContent(
      fmt3(
        en.datasetsDescriptorGeneration.estimateTemplate,
        "2",
        "1",
        "2.0 KiB",
      ),
    );
    // the status line's selected suffix
    expect(
      screen.getByText(
        fmt(en.datasetsDescriptorGeneration.totalEntriesTemplate, "2") +
          fmt(en.datasetsDescriptorGeneration.selectedSuffixTemplate, "1"),
      ),
    ).toBeInTheDocument();

    // the honest gate: adding the fingerprint entry disarms Apply and
    // renders the rdkit-only note
    await userEvent.click(
      screen.getByLabelText(
        fmt(en.datasetsDescriptorGeneration.selectRowTemplate, "Morgan (ECFP-style)"),
      ),
    );
    expect(
      screen.getByText(en.datasetsDescriptorGeneration.catalogMixedRoutesNote),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: fmt(en.datasetsDescriptorGeneration.applyCatalogCountTemplate, "2"),
      }),
    ).toBeDisabled();
    // un-selecting it re-arms the lane
    await userEvent.click(
      screen.getByLabelText(
        fmt(en.datasetsDescriptorGeneration.selectRowTemplate, "Morgan (ECFP-style)"),
      ),
    );
    expect(
      screen.queryByText(en.datasetsDescriptorGeneration.catalogMixedRoutesNote),
    ).not.toBeInTheDocument();

    // the Apply pair rides the dictionary; the applied status + clear
    await userEvent.click(
      screen.getByRole("button", {
        name: fmt(en.datasetsDescriptorGeneration.applyCountTemplate, "1"),
      }),
    );
    expect(
      screen.getByText(
        fmt(en.datasetsDescriptorGeneration.catalogAppliedTemplate, "1"),
      ),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsDescriptorGeneration.clearButton }),
    );
    expect(
      screen.queryByText(
        fmt(en.datasetsDescriptorGeneration.catalogAppliedTemplate, "1"),
      ),
    ).not.toBeInTheDocument();
  });

  it("pins the compute request payloads: the default set, then the catalog-applied exact columns over rdkit_all", async () => {
    chemistryMocks.descriptors.mockResolvedValue({
      mode: "job",
      job: { job_id: "job-direct-desc" },
    });
    await openDirectWithTwoLines();

    // the first request: the parsed lines, the default set, no columns
    await userEvent.click(
      screen.getByRole("button", {
        name: en.datasetsDescriptorGeneration.computeDescriptorsButton,
      }),
    );
    await waitFor(() => {
      expect(chemistryMocks.descriptors).toHaveBeenCalledTimes(1);
    });
    expect(chemistryMocks.descriptors).toHaveBeenCalledWith(["CCO", "CCC"], {
      descriptorSet: "morgan",
      mode: "job",
    });

    // Applying an exact catalog selection switches to the only
    // descriptor engine that consumes stable rdkit.* column IDs.
    await userEvent.click(
      screen.getByLabelText(
        fmt(en.datasetsDescriptorGeneration.selectRowTemplate, "MolWt"),
      ),
    );
    await userEvent.click(
      screen.getByRole("button", {
        name: fmt(en.datasetsDescriptorGeneration.applyCountTemplate, "1"),
      }),
    );
    expect(
      screen.getByLabelText(en.datasetsDescriptorGeneration.descriptorSetLabel),
    ).toHaveValue("rdkit_all");
    expect(
      screen.getByText(
        fmt(en.datasetsDescriptorGeneration.descriptorSetPreviewTemplate, "rdkit_all"),
      ),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", {
        name: en.datasetsDescriptorGeneration.computeDescriptorsButton,
      }),
    );
    await waitFor(() => {
      expect(chemistryMocks.descriptors).toHaveBeenCalledTimes(2);
    });
    expect(chemistryMocks.descriptors).toHaveBeenNthCalledWith(2, ["CCO", "CCC"], {
      descriptorSet: "rdkit_all",
      columns: ["rdkit.MolWt"],
      mode: "job",
    });

    // Manually switching engines must never silently drop the selected IDs.
    await userEvent.selectOptions(
      screen.getByLabelText(en.datasetsDescriptorGeneration.descriptorSetLabel),
      "morgan",
    );
    expect(screen.getByText(en.datasetsDescriptorGeneration.exactColumnNote)).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: en.datasetsDescriptorGeneration.computeDescriptorsButton,
      }),
    ).toBeDisabled();

    await userEvent.selectOptions(
      screen.getByLabelText(en.datasetsDescriptorGeneration.descriptorSetLabel),
      "rdkit_all",
    );
    expect(
      screen.getByRole("button", {
        name: en.datasetsDescriptorGeneration.computeDescriptorsButton,
      }),
    ).toBeEnabled();
  });

  it("rides the busy label from the dictionary while the descriptors compute runs", async () => {
    chemistryMocks.descriptors.mockImplementation(
      () => new Promise(() => undefined),
    );
    await openDirectWithTwoLines();
    await userEvent.click(
      screen.getByRole("button", {
        name: en.datasetsDescriptorGeneration.computeDescriptorsButton,
      }),
    );
    // the busy label rides the dictionary; the action disarms itself
    expect(
      screen.getByText(en.datasetsDescriptorGeneration.submittingLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: en.datasetsDescriptorGeneration.submittingLabel,
      }),
    ).toBeDisabled();
    // no job card yet — the payload has not landed
    expect(jobsMocks.result).not.toHaveBeenCalled();
  });

  it("drives the column source: the pull request, its busy label, then the pulled lines ride the compute request", async () => {
    datasetsMocks.column.mockResolvedValue(COLUMN);
    await selectTheDataset();
    await gotoStage("Descriptor / Fingerprint Generation");

    await userEvent.selectOptions(
      screen.getByLabelText(en.datasetsDescriptorGeneration.smilesColumnLabel),
      "smiles",
    );
    const pull = screen.getByRole("button", {
      name: en.datasetsDescriptorGeneration.pullButton,
    });
    await waitFor(() => {
      expect(pull).toBeEnabled();
    });
    await userEvent.click(pull);
    // the pull rides the backend's own route vocabulary
    expect(datasetsMocks.column).toHaveBeenCalledWith("ds-1", "smiles");

    // the pulled column's own summary stays machine verbatim
    await waitFor(() => {
      expect(screen.getByText("3/128 values (object)")).toBeInTheDocument();
    });
    // the pulled column arms the cards (the panel rides the same drive)
    expect(
      screen.getByText(en.datasetsDescriptorGeneration.descriptorsTitle),
    ).toBeInTheDocument();
    chemistryMocks.descriptors.mockResolvedValue({
      mode: "job",
      job: { job_id: "job-col-desc" },
    });
    await userEvent.click(
      screen.getByRole("button", {
        name: en.datasetsDescriptorGeneration.computeDescriptorsButton,
      }),
    );
    // the request carries EXACTLY the pulled lines
    await waitFor(() => {
      expect(chemistryMocks.descriptors).toHaveBeenCalledWith(
        ["CCO", "CCC", "c1ccccc1"],
        { descriptorSet: "morgan", mode: "job" },
      );
    });
  });

  it("applies a catalog Morgan fingerprint through the existing derived-dataset registration lane", async () => {
    datasetsMocks.column.mockResolvedValue(COLUMN);
    chemistryMocks.registerFrames.mockResolvedValue({
      mode: "job",
      job: { job_id: "job-catalog-fingerprint" },
    });
    await selectTheDataset();
    await gotoStage("Descriptor / Fingerprint Generation");

    await userEvent.selectOptions(
      screen.getByLabelText(en.datasetsDescriptorGeneration.smilesColumnLabel),
      "smiles",
    );
    await userEvent.click(
      screen.getByRole("button", {
        name: en.datasetsDescriptorGeneration.pullButton,
      }),
    );
    await waitFor(() => {
      expect(screen.getByText("3/128 values (object)")).toBeInTheDocument();
    });

    await userEvent.click(
      screen.getByLabelText(
        fmt(en.datasetsDescriptorGeneration.selectRowTemplate, MORGAN_FP.label),
      ),
    );
    await userEvent.click(
      screen.getByRole("button", {
        name: fmt(en.datasetsDescriptorGeneration.applyCatalogCountTemplate, "1"),
      }),
    );

    // The stable ID selected in the catalog must drive the existing
    // register lane; it is not recomputed or guessed by the page.
    await userEvent.click(
      screen.getByRole("button", { name: "Register as derived dataset" }),
    );
    await waitFor(() => {
      expect(chemistryMocks.registerFrames).toHaveBeenCalledWith(
        "ds-1",
        expect.objectContaining({
          column: "smiles",
          featurization: "fingerprints",
          kind: "morgan",
          radius: 2,
          nBits: 2048,
          asCounts: false,
          includeChirality: false,
          catalogSelection: [
            {
              id: "fp.morgan",
              params: {
                radius: 2,
                n_bits: 2048,
                counts: false,
                chirality: false,
              },
            },
          ],
          target: null,
          mode: "job",
        }),
      );
    });
  });

  it("applies multiple family catalog entries through the 20-family derived registration path", async () => {
    catalogMocks.search.mockResolvedValue({
      total: 2,
      entries: [PATTERN_FP, FCFP_FP],
    });
    datasetsMocks.column.mockResolvedValue(COLUMN);
    chemistryMocks.registerFeatureFrames.mockResolvedValue({
      mode: "job",
      job: { job_id: "job-catalog-feature-frames" },
    });
    await selectTheDataset();
    await gotoStage("Descriptor / Fingerprint Generation");

    await userEvent.selectOptions(
      screen.getByLabelText(en.datasetsDescriptorGeneration.smilesColumnLabel),
      "smiles",
    );
    await userEvent.click(
      screen.getByRole("button", {
        name: en.datasetsDescriptorGeneration.pullButton,
      }),
    );
    await waitFor(() => {
      expect(screen.getByText("3/128 values (object)")).toBeInTheDocument();
    });

    // Pattern declares no Morgan controls; FCFP is deliberately second.
    // Its radius must still flow into the shared FeatureConfig.
    await userEvent.click(
      screen.getByLabelText(
        fmt(en.datasetsDescriptorGeneration.selectRowTemplate, PATTERN_FP.label),
      ),
    );
    await userEvent.click(
      screen.getByLabelText(
        fmt(en.datasetsDescriptorGeneration.selectRowTemplate, FCFP_FP.label),
      ),
    );
    const radius = await screen.findByLabelText(
      en.datasetsDescriptorGeneration.catalogControlRadius,
    );
    fireEvent.change(radius, { target: { value: "3" } });
    await userEvent.click(
      screen.getByRole("button", {
        name: fmt(en.datasetsDescriptorGeneration.applyCatalogCountTemplate, "2"),
      }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Register as derived dataset" }),
    );

    await waitFor(() => {
      expect(chemistryMocks.registerFeatureFrames).toHaveBeenCalledWith(
        "ds-1",
        expect.objectContaining({
          column: "smiles",
          families: ["pattern", "fcfp"],
          morganRadius: 3,
          morganBits: 2048,
          asCounts: false,
          includeChirality: false,
          nConformers: 3,
          nJobs: 1,
          catalogSelection: [
            { id: "fp.pattern", params: {} },
            {
              id: "fp.fcfp",
              params: { radius: 3, n_bits: 2048, chirality: false },
            },
          ],
          target: null,
          mode: "job",
        }),
      );
    });
  });

  it("the column pull's busy label rides the dictionary while the pull runs", async () => {
    datasetsMocks.column.mockImplementation(() => new Promise(() => undefined));
    await selectTheDataset();
    await gotoStage("Descriptor / Fingerprint Generation");
    await userEvent.selectOptions(
      screen.getByLabelText(en.datasetsDescriptorGeneration.smilesColumnLabel),
      "smiles",
    );
    await userEvent.click(
      screen.getByRole("button", {
        name: en.datasetsDescriptorGeneration.pullButton,
      }),
    );
    expect(
      screen.getByText(en.datasetsDescriptorGeneration.pullingLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: en.datasetsDescriptorGeneration.pullingLabel,
      }),
    ).toBeDisabled();
  });

  it("the over-cap verdict: 501 lines render the alert with the machine cap and never post", async () => {
    await openDirectWithTwoLines();
    // one bulk change event, not 1000+ keystrokes — the textarea's
    // onChange sees the same value either way
    fireEvent.change(
      screen.getByLabelText(en.datasetsDescriptorGeneration.directInputLabel),
      { target: { value: "C\n".repeat(501) } },
    );
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      fmt(en.datasetsDescriptorGeneration.directCountTemplate, "501"),
    );
    expect(alert).toHaveTextContent(
      fmt(
        en.datasetsDescriptorGeneration.overCapSuffixTemplate,
        String(CHEMISTRY_MAX_SMILES),
      ),
    );
    expect(
      screen.getByRole("button", {
        name: en.datasetsDescriptorGeneration.computeDescriptorsButton,
      }),
    ).toBeDisabled();
    expect(chemistryMocks.descriptors).not.toHaveBeenCalled();
    expect(chemistryMocks.fingerprints).not.toHaveBeenCalled();
  });

  it("renders the machine error string verbatim through the shared error banner", async () => {
    chemistryMocks.descriptors.mockRejectedValue(
      new Error("descriptors failed: engine offline"),
    );
    await openDirectWithTwoLines();
    await userEvent.click(
      screen.getByRole("button", {
        name: en.datasetsDescriptorGeneration.computeDescriptorsButton,
      }),
    );
    // the backend's own error string stays machine, verbatim
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Request failed: descriptors failed: engine offline",
    );
    expect(
      screen.getByText("descriptors failed: engine offline"),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the page and the delegated panel follow, the machine values stay", async () => {
    await openDirectWithTwoLines();
    await screen.findByText("rdkit.MolWt");

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the page chrome follows the live locale
    expect(
      screen.getByText(fa.datasetsDescriptorGeneration.directInputLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.datasetsDescriptorGeneration.descriptorsTitle),
    ).toBeInTheDocument();
    const fingerprintsCard = screen.getByText(
      fa.datasetsDescriptorGeneration.fingerprintsNote,
    ).parentElement;
    expect(
      within(fingerprintsCard as HTMLElement).getByText(
        fa.datasetsDescriptorGeneration.fingerprintsTitle,
      ),
    ).toBeInTheDocument();
    // the delegated panel follows through the SAME branch
    expect(
      screen.getByRole("region", { name: fa.datasetsDescriptorGeneration.panelAria }),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.datasetsDescriptorGeneration.searchLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(fa.datasetsDescriptorGeneration.searchPlaceholder),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.datasetsDescriptorGeneration.familyLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        fmt(fa.datasetsDescriptorGeneration.totalEntriesTemplate, "2"),
      ),
    ).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(
      within(table).getByText(fa.datasetsDescriptorGeneration.headerUnit),
    ).toBeInTheDocument();
    // the English chrome is gone
    expect(
      screen.queryByText(en.datasetsDescriptorGeneration.descriptorsTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("region", {
        name: en.datasetsDescriptorGeneration.panelAria,
      }),
    ).not.toBeInTheDocument();
    // every VALUE stays machine: the catalog entries, the set options,
    // the preview, the count line
    expect(screen.getByText("rdkit.MolWt")).toBeInTheDocument();
    expect(screen.getByText("g/mol")).toBeInTheDocument();
    expect(screen.getAllByText("cheap").length).toBe(2);
    expect(screen.getByText("Morgan (RDKit)")).toBeInTheDocument();
    // the preview's chrome follows the locale while its VALUE stays
    // machine ("morgan")
    expect(
      screen.getByText(
        fmt(fa.datasetsDescriptorGeneration.descriptorSetPreviewTemplate, "morgan"),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        fmt(fa.datasetsDescriptorGeneration.directCountTemplate, "2") +
          fa.datasetsDescriptorGeneration.withinCapSuffix,
      ),
    ).toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the whole lane in Persian from the start: the empty state, the direct-input chrome, the count line, the panel", async () => {
    await renderAtStage();
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    await gotoStage(
      fa.stageVocabulary.datasets["descriptor-generation"].label,
    );

    // the arming empty state rides the Persian with the SMILES token
    // kept Latin inside the Persian prose
    const empty = screen.getByText(fa.datasetsDescriptorGeneration.needSmiles);
    expect(empty).toHaveTextContent("SMILES");

    // the source toggle rides the Persian; the machine value stays
    await userEvent.selectOptions(
      screen.getByLabelText(fa.datasetsDescriptorGeneration.smilesSourceLabel),
      "direct",
    );
    expect(
      screen.getByLabelText(fa.datasetsDescriptorGeneration.directInputLabel),
    ).toBeInTheDocument();
    await userEvent.type(
      screen.getByLabelText(fa.datasetsDescriptorGeneration.directInputLabel),
      "CCO{enter}CCC",
    );
    // the parsed-count line + the within-cap suffix (the machine cap
    // "1-500" stays Latin inside the Persian prose)
    expect(
      screen.getByText(
        fmt(fa.datasetsDescriptorGeneration.directCountTemplate, "2") +
          fa.datasetsDescriptorGeneration.withinCapSuffix,
      ),
    ).toBeInTheDocument();

    // the cards and the delegated panel ride the Persian chrome
    expect(
      screen.getByText(fa.datasetsDescriptorGeneration.descriptorsTitle),
    ).toBeInTheDocument();
    const fingerprintsCard = screen.getByText(
      fa.datasetsDescriptorGeneration.fingerprintsNote,
    ).parentElement;
    expect(
      within(fingerprintsCard as HTMLElement).getByText(
        fa.datasetsDescriptorGeneration.fingerprintsTitle,
      ),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(
        fmt(fa.datasetsDescriptorGeneration.totalEntriesTemplate, "2"),
      ),
    ).toBeInTheDocument();
    // the machine VALUES ride verbatim under the Persian chrome
    expect(screen.getByText("rdkit.MolWt")).toBeInTheDocument();
    expect(screen.getByText("g/mol")).toBeInTheDocument();
    expect(screen.getByText("Morgan (RDKit)")).toBeInTheDocument();
    // the English chrome never rendered in this drive
    expect(
      screen.queryByText(en.datasetsDescriptorGeneration.needSmiles),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(en.datasetsDescriptorGeneration.descriptorsTitle),
    ).not.toBeInTheDocument();
  });
});

describe("the r540 dictionaries (the data guards)", () => {
  it("carries the identical sixty-four-key inventory in both locales", () => {
    expect(Object.keys(fa.datasetsDescriptorGeneration).sort()).toEqual(
      Object.keys(en.datasetsDescriptorGeneration).sort(),
    );
    expect(Object.keys(en.datasetsDescriptorGeneration).length).toBe(64);
  });

  it("keeps the frozen English anchors and the Latin machine tokens inside the Persian", () => {
    // the frozen English anchors (the pre-flight literals verbatim)
    expect(en.datasetsDescriptorGeneration.smilesSourceLabel).toBe("SMILES source");
    expect(en.datasetsDescriptorGeneration.computeDescriptorsButton).toBe(
      "Compute descriptors",
    );
    expect(en.datasetsDescriptorGeneration.submittingLabel).toBe("Submitting…");
    expect(en.datasetsDescriptorGeneration.needSmiles).toBe(
      "Pull a SMILES column to arm the chemistry engines.",
    );
    expect(en.datasetsDescriptorGeneration.catalogAppliedTemplate).toBe(
      "{0} catalog column(s) applied to the next RDKit descriptors run",
    );
    expect(en.datasetsDescriptorGeneration.estimateTemplate).toBe(
      "Estimate for {0} rows: {1} columns, {2}.",
    );
    // the machine tokens stay Latin inside the Persian prose
    expect(fa.datasetsDescriptorGeneration.smilesSourceLabel).toContain("SMILES");
    expect(fa.datasetsDescriptorGeneration.directNote).toContain("SMILES");
    expect(fa.datasetsDescriptorGeneration.familyRdkit2dOption).toContain("RDKit");
    expect(fa.datasetsDescriptorGeneration.familyMordredOption).toContain("Mordred");
    expect(fa.datasetsDescriptorGeneration.descriptorsNote).toContain("Morgan");
    expect(fa.datasetsDescriptorGeneration.catalogAppliedTemplate).toContain("RDKit");
    expect(fa.datasetsDescriptorGeneration.exactColumnNote).toContain("RDKit");
    expect(fa.datasetsDescriptorGeneration.withinCapSuffix).toContain("1-500");
  });

  it("is real Persian (every value carries Arabic-script) with one literal anchor pinned", () => {
    for (const key of Object.keys(fa.datasetsDescriptorGeneration)) {
      expect(
        fa.datasetsDescriptorGeneration[key as keyof typeof fa.datasetsDescriptorGeneration],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian anchor pinned literally (the busy label)
    expect(fa.datasetsDescriptorGeneration.submittingLabel).toBe("در حالِ ارسال…");
  });
});
