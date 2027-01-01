import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dsStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView, FramePreview } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r586 — the placeholder long tail, the thirty-rounds
 * firing r562-r591 continuing, wave 3, the Datasets tail lane) — a
 * VERIFICATION-ONLY lane: every candidate the sweep surfaced is a PURE
 * VALUE example, so ZERO dictionary keys were staged and the page is
 * untouched. The lane's four machine literals, each judged on its own
 * context:
 *
 *   * ``placeholder="smiles"`` (the similarity-heatmap's smiles-column
 *     input) — the literal column name the backend's own tables carry;
 *   * ``placeholder="MolWt, LogP"`` (the descriptor-distributions'
 *     columns input) — the RDKit descriptor column names, a comma
 *     list of the exact values the route takes;
 *   * ``placeholder="mol_id"`` (the table-comparison's id-column
 *     input) — the literal id column name;
 *   * ``placeholder={"CCO\nCCC\nc1ccccc1"}`` (the descriptor-generation
 *     stage's direct-SMILES textarea — the sweep's one extra find) —
 *     three real SMILES structures, the pure-value placeholder family
 *     the wave-1 brief's machine list names (ethanol-class examples).
 *
 * None of the four wraps an instruction in prose (no "e.g."/, no "no
 * lower bound" phrasing) — they are the machine vocabulary verbatim,
 * and the LABELS around them (chemSmilesLabel, chemColumnsLabel,
 * chemIdColumnLabel, directInputLabel) already ride the
 * ``datasetsVisualize`` / ``datasetsDescriptorGeneration`` branches —
 * so the chrome localizes around machine values, exactly as the
 * Phase-6 rule draws the line. This twin pins that state: the labels
 * ride the dictionary, the placeholders stay the page-local machine
 * literals in BOTH locales, the machine placeholder vocabulary rides
 * the request payload verbatim, and neither branch ever carries the
 * machine examples as dictionary values. Services are mocked at the
 * network boundary only; the page, its state machines, and the DOM
 * are the real ones.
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
}));
const catalogMocks = vi.hoisted(() => ({ search: vi.fn(), estimate: vi.fn() }));
vi.mock("@/services/chemistry/client", async (importOriginal) => {
  // the real module keeps its types + parsers; only the networked
  // chemistryApi surface and the panel's catalogApi are mocked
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
// at the module boundary so the page renders without a network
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
    <div
      data-testid="plotly-stub"
      data-aria-label={props.ariaLabel}
      data-trace-count={String(props.data.length)}
    />
  ),
}));

// the raw REST client — stubbed so no accidental fetch ever leaves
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

/** `POST /api/v1/visualization/chem` — the similarity-heatmap answer
 * (the artifact + the honest meta; no inline arrays ride it). */
const CHEM_ANSWER = {
  artifact: {
    artifact_id: "art-chem-1",
    kind: "figure",
    filename: "chem-similarity-heatmap.png",
    content_type: "image/png",
    size_bytes: 8192,
    sha256: "d".repeat(64),
  },
  kind: "similarity-heatmap",
  dataset_id: "ds-1",
  n_valid_molecules: 8,
  molecule_cap: 64,
  dataset_a: null,
  dataset_b: null,
  id_column: null,
  pool_size: null,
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
  chemistryMocks.descriptors.mockReset();
  chemistryMocks.fingerprints.mockReset();
  catalogMocks.search.mockReset().mockResolvedValue({ total: 0, entries: [] });
  catalogMocks.estimate
    .mockReset()
    .mockResolvedValue({ columns: 0, n_rows: 0, estimated_bytes: 0, note: "arithmetic" });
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

describe("the r586 machine-placeholder verification lane (the sweep's findings stay machine)", () => {
  it("the three chem kind inputs keep their pure-value placeholders under the English dictionary labels", async () => {
    await selectTheDataset();
    await gotoStage("Visualize");

    // the similarity-heatmap's smiles-column input: the label rides
    // the dictionary, the placeholder is the literal column name
    await userEvent.click(
      screen.getByRole("button", { name: "similarity-heatmap" }),
    );
    const smilesInput = screen.getByLabelText(
      en.datasetsVisualize.chemSmilesLabel,
    );
    expect(smilesInput).toHaveAttribute("placeholder", "smiles");

    // the descriptor-distributions' columns input: the label rides
    // the dictionary, the placeholder is the RDKit column-name list
    await userEvent.click(
      screen.getByRole("button", { name: "descriptor-distributions" }),
    );
    const columnsInput = screen.getByLabelText(
      en.datasetsVisualize.chemColumnsLabel,
    );
    expect(columnsInput).toHaveAttribute("placeholder", "MolWt, LogP");

    // the table-comparison's id-column input: the label rides the
    // dictionary, the placeholder is the literal id column name
    await userEvent.click(
      screen.getByRole("button", { name: "table-comparison" }),
    );
    const idInput = screen.getByLabelText(
      en.datasetsVisualize.chemIdColumnLabel,
    );
    expect(idInput).toHaveAttribute("placeholder", "mol_id");
  });

  it("the descriptor-generation direct-SMILES textarea keeps its machine placeholder (the sweep's one extra find)", async () => {
    await renderAtStage(
      en.stageVocabulary.datasets["descriptor-generation"].label,
    );
    // the source toggle's label rides the dictionary; the option
    // VALUES stay machine ("column" / "direct")
    await userEvent.selectOptions(
      screen.getByLabelText(en.datasetsDescriptorGeneration.smilesSourceLabel),
      "direct",
    );
    // the direct-input label rides the dictionary; the placeholder is
    // three real SMILES structures — the pure-value family
    const textarea = screen.getByLabelText(
      en.datasetsDescriptorGeneration.directInputLabel,
    );
    expect(textarea).toHaveAttribute("placeholder", "CCO\nCCC\nc1ccccc1");
  });

  it("the machine placeholder vocabulary rides the request verbatim (the examples are the route's own tokens)", async () => {
    vizMocks.chem.mockResolvedValueOnce(CHEM_ANSWER);
    await selectTheDataset();
    await gotoStage("Visualize");
    await userEvent.click(
      screen.getByRole("button", { name: "similarity-heatmap" }),
    );
    // the loader's own guess pre-fills the input with the literal
    // column name the placeholder advertises — the machine value
    expect(
      screen.getByLabelText(en.datasetsVisualize.chemSmilesLabel),
    ).toHaveValue("smiles");
    await userEvent.click(
      screen.getByRole("button", {
        name: en.datasetsVisualize.chemRenderButton,
      }),
    );
    await waitFor(() => {
      expect(vizMocks.chem).toHaveBeenCalledTimes(1);
    });
    // the request carries the machine column name verbatim
    expect(vizMocks.chem.mock.calls[0]![0]).toMatchObject({
      kind: "similarity-heatmap",
      datasetId: "ds-1",
      smilesColumn: "smiles",
    });
    // the machine answer renders its meta line verbatim
    expect(
      await screen.findByText(/similarity-heatmap — dataset ds-1/),
    ).toBeInTheDocument();
    expect(screen.getByText(/8 valid molecules/)).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the labels follow the dictionary, all four placeholders stay machine", async () => {
    await selectTheDataset();
    await gotoStage("Visualize");

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the kind buttons are machine tokens — they drive the Persian
    // labels; each input's placeholder stays the page-local machine
    // literal under the Persian chrome
    await userEvent.click(
      screen.getByRole("button", { name: "similarity-heatmap" }),
    );
    expect(
      screen.getByLabelText(fa.datasetsVisualize.chemSmilesLabel),
    ).toHaveAttribute("placeholder", "smiles");
    await userEvent.click(
      screen.getByRole("button", { name: "descriptor-distributions" }),
    );
    expect(
      screen.getByLabelText(fa.datasetsVisualize.chemColumnsLabel),
    ).toHaveAttribute("placeholder", "MolWt, LogP");
    await userEvent.click(
      screen.getByRole("button", { name: "table-comparison" }),
    );
    expect(
      screen.getByLabelText(fa.datasetsVisualize.chemIdColumnLabel),
    ).toHaveAttribute("placeholder", "mol_id");
    // the English labels are gone (the chrome localized around the
    // machine values)
    expect(
      screen.queryByLabelText(en.datasetsVisualize.chemSmilesLabel),
    ).not.toBeInTheDocument();

    // the descriptor-generation card: the fa labels ride the
    // dictionary, the textarea's placeholder stays machine
    await gotoStage(fa.stageVocabulary.datasets["descriptor-generation"].label);
    await userEvent.selectOptions(
      screen.getByLabelText(fa.datasetsDescriptorGeneration.smilesSourceLabel),
      "direct",
    );
    expect(
      screen.getByLabelText(fa.datasetsDescriptorGeneration.directInputLabel),
    ).toHaveAttribute("placeholder", "CCO\nCCC\nc1ccccc1");

    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });
});

describe("the r586 dictionaries (the data guards — no key staged)", () => {
  it("keeps the label branches bilingual and never carries the machine placeholder examples as dictionary values", () => {
    // the two branches the placeholders' surrounding labels ride stay
    // key-for-key bilingual
    expect(Object.keys(fa.datasetsVisualize).sort()).toEqual(
      Object.keys(en.datasetsVisualize).sort(),
    );
    expect(Object.keys(fa.datasetsDescriptorGeneration).sort()).toEqual(
      Object.keys(en.datasetsDescriptorGeneration).sort(),
    );
    // the machine placeholder literals never became dictionary values
    // (the verification-only judgment, pinned from the data side too)
    for (const machineLiteral of ([
      "smiles",
      "MolWt, LogP",
      "mol_id",
      "CCO\nCCC\nc1ccccc1",
    ] as const)) {
      expect(Object.values(en.datasetsVisualize)).not.toContain(machineLiteral);
      expect(Object.values(fa.datasetsVisualize)).not.toContain(machineLiteral);
      expect(Object.values(en.datasetsDescriptorGeneration)).not.toContain(
        machineLiteral,
      );
      expect(Object.values(fa.datasetsDescriptorGeneration)).not.toContain(
        machineLiteral,
      );
    }
  });

  it("keeps the machine tokens Latin inside the Persian labels that wrap the machine placeholders", () => {
    // the Persian labels carry the machine vocabulary verbatim around
    // the untranslated placeholder examples
    expect(fa.datasetsVisualize.chemSmilesLabel).toContain("smiles");
    expect(fa.datasetsVisualize.chemSmilesLabel).toContain(
      "similarity-heatmap",
    );
    // the labels are real Persian
    expect(fa.datasetsVisualize.chemSmilesLabel).toMatch(/[\u0600-\u06FF]/);
    expect(fa.datasetsVisualize.chemColumnsLabel).toMatch(/[\u0600-\u06FF]/);
    expect(fa.datasetsVisualize.chemIdColumnLabel).toMatch(/[\u0600-\u06FF]/);
    expect(fa.datasetsDescriptorGeneration.directInputLabel).toMatch(
      /[\u0600-\u06FF]/,
    );
  });
});
