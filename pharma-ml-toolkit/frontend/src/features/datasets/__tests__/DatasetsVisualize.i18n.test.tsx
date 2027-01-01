import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dsStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { api } from "@/services/api/client";
import type {
  ColumnValues,
  DatasetView,
  FramePreview,
} from "@/services/datasets/client";
import { en, fa, fmt, fmt2 } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r542 — the Datasets Visualize stage lane, the
 * thirty-rounds firing continuing) — the stage's two cards ride the
 * live locale: the histogram card's numeric-column label, the compute
 * pair with its busy label, the figure-artifact template, the pre-run
 * empty state, and the download template; and the chemistry figures
 * card's title with its long description, the registered-dataset label
 * with its empty option, the three kind-conditional input labels with
 * the comparison's empty option, the render pair with its busy label,
 * the route note, and the no-datasets pointer — all through the
 * ``datasetsVisualize`` branch while every VALUE stays machine — the
 * stats dict's keys and numbers, the backend's own column names, the
 * chem kind tokens (descriptor-distributions, similarity-heatmap,
 * table-comparison), the dataset names and row counts in the options,
 * the figure result line and its two answer sentences, the artifact
 * metadata (bytes, content_type, sha256), and the handler-composed
 * digest statuses — so only the chrome localizes.
 *
 * Provenance: the ``datasetsVisualize`` branch and the page ride were
 * landed by the concurrent authoring session (flight 64); THIS twin is
 * the lane's verification layer only. The English values are
 * byte-identical to the stage's pre-flight literals; the Persian is a
 * real translation with the machine tokens (Tanimoto, matplotlib,
 * POST /api/v1/visualization/chem, bins, smiles, similarity-heatmap)
 * kept Latin inside the Persian prose. Services are mocked at the
 * network boundary only; the page, its state machines, the inline
 * histogram's PlotlyFigure probe, and the DOM are the real ones.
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
// at the module boundary so the page renders without a network
const samplesMocks = vi.hoisted(() => ({ list: vi.fn(), preview: vi.fn(), load: vi.fn() }));
vi.mock("@/services/samples/client", () => ({
  samplesApi: {
    list: samplesMocks.list,
    preview: samplesMocks.preview,
    load: samplesMocks.load,
  },
}));

// the stage's inline histogram rides the PlotlyFigure component —
// stubbed at the component boundary (the DatasetsValidate exemplar's
// mock discipline) with the attribute probe that exposes the real
// `data` prop the page feeds it, so the twin asserts the backend's
// OWN bins (the machine trace), never a fabricated bar
vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: {
    readonly data: readonly Record<string, unknown>[];
    readonly ariaLabel: string;
  }) => (
    <div
      data-testid="plotly-stub"
      data-aria-label={props.ariaLabel}
      data-trace-count={String(props.data.length)}
      data-trace-type={String(props.data[0]?.["type"] ?? "none")}
      data-trace-x={JSON.stringify(
        props.data.map((trace) => trace["x"] ?? []),
      )}
      data-trace-y={JSON.stringify(
        props.data.map((trace) => trace["y"] ?? []),
      )}
    />
  ),
}));

// the stat lane's raw REST client (`POST /api/v1/visualization/stat`)
// — stubbed so no accidental fetch rides the run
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

/** The column pull's own answer (the machine payload the run posts). */
const STAT_COLUMN: ColumnValues = {
  column: "molwt",
  dtype: "float64",
  n_rows: 6,
  returned: 6,
  truncated: false,
  values: [10, 20, 30, 40, 50, 60],
};

/** `POST /api/v1/visualization/stat` — the backend's own histogram
 * answer (the stats dict with its `centers`/`counts` bins + the
 * registered figure artifact). */
const STAT_ANSWER = {
  kind: "histogram",
  n_points: 6,
  stats: {
    n: 6,
    rule: "auto",
    n_bins: 3,
    edges: [10, 26.667, 43.333, 60],
    counts: [2, 2, 2],
    centers: [18.333, 35, 51.667],
    bin_width: 16.667,
    mean: 35,
  },
  artifact: {
    artifact_id: "art-stat-1",
    kind: "figure",
    filename: "stat-histogram.png",
    content_type: "image/png",
    size_bytes: 4096,
    sha256: "f".repeat(64),
  },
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
  artifactsMocks.download.mockReset().mockResolvedValue({
    blob: new Blob(["png"], { type: "image/png" }),
    filename: "stat-histogram.png",
    sha256: "f".repeat(64),
    actual_sha256: "f".repeat(64),
    digest_verified: true,
  });
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
  datasetsMocks.endpoint.mockReset();
  vizMocks.chem.mockReset();
  datasetsMocks.split.mockReset();
  datasetsMocks.column.mockReset();
  vi.mocked(api.post).mockReset();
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

/** The inline-histogram stub by its machine aria label (the one chart
 * the stage renders; the probe never fabricates a trace). */
function chartByLabel(label: string): HTMLElement {
  const el = screen
    .getAllByTestId("plotly-stub")
    .find((node) => node.getAttribute("data-aria-label") === label);
  expect(el).toBeDefined();
  return el!;
}

describe("the Visualize stage lane under the live locale (r542)", () => {
  it("renders the two cards' chrome from the dictionary with the disabled idle state", async () => {
    await renderAtStage("Visualize");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    // the histogram card's chrome rides the dictionary (the English
    // values are the pre-flight literals verbatim)
    expect(
      screen.getByLabelText(en.datasetsVisualize.numericColumnLabel),
    ).toBeInTheDocument();
    const button = screen.getByRole("button", {
      name: en.datasetsVisualize.computeButton,
    });
    expect(button).toBeInTheDocument();
    // no dataset selected — the action stays honestly disabled
    expect(button).toBeDisabled();
    // the pre-run empty state rides the dictionary
    expect(
      screen.getByText(en.datasetsVisualize.emptyState),
    ).toBeInTheDocument();
    // the chem card's chrome rides the dictionary: the title, the
    // long description, the labels, the render pair, the route note
    expect(screen.getByText(en.datasetsVisualize.chemTitle)).toBeInTheDocument();
    expect(
      screen.getByText(en.datasetsVisualize.chemDescription),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.datasetsVisualize.chemDatasetLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.datasetsVisualize.chemDatasetEmptyOption),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: en.datasetsVisualize.chemRenderButton,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.datasetsVisualize.chemRouteNote),
    ).toBeInTheDocument();
    // the registry is empty — the no-datasets pointer rides the dictionary
    expect(
      screen.getByText(en.datasetsVisualize.chemNoDatasets),
    ).toBeInTheDocument();
    // the three kind buttons stay machine (the route's own tokens)
    expect(
      screen.getByRole("button", { name: "descriptor-distributions" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "similarity-heatmap" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "table-comparison" }),
    ).toBeInTheDocument();
    // no request yet — the lane never fires un-armed
    expect(datasetsMocks.column).not.toHaveBeenCalled();
    expect(vi.mocked(api.post)).not.toHaveBeenCalled();
    expect(vizMocks.chem).not.toHaveBeenCalled();
  });

  it("drives the stat click: the machine payload and the backend's own bins render under the dictionary chrome", async () => {
    datasetsMocks.column.mockResolvedValue(STAT_COLUMN);
    vi.mocked(api.post).mockResolvedValueOnce(STAT_ANSWER);
    await selectTheDataset();
    await gotoStage("Visualize");

    // the loader auto-picks the first feature column; the run posts
    // the pulled values verbatim
    expect(
      screen.getByLabelText(en.datasetsVisualize.numericColumnLabel),
    ).toHaveValue("molwt");
    await userEvent.click(
      screen.getByRole("button", {
        name: en.datasetsVisualize.computeButton,
      }),
    );
    await waitFor(() => {
      expect(datasetsMocks.column).toHaveBeenCalledWith("ds-1", "molwt");
    });
    // the request rides the route's own vocabulary (machine verbatim)
    expect(vi.mocked(api.post)).toHaveBeenCalledWith(
      "/api/v1/visualization/stat",
      {
        kind: "histogram",
        values: [10, 20, 30, 40, 50, 60],
        bins: "auto",
        whis: 1.5,
        n_boot: 200,
        seed: 0,
        format: "PNG",
        with_artifact: true,
      },
    );

    // every VALUE stays machine: the stats dict's keys and numbers
    // render verbatim (arrays at their own string form)
    await waitFor(() => {
      expect(screen.getByText("n: 6")).toBeInTheDocument();
    });
    expect(screen.getByText("rule: auto")).toBeInTheDocument();
    expect(screen.getByText("n_bins: 3")).toBeInTheDocument();
    expect(screen.getByText("bin_width: 16.667")).toBeInTheDocument();
    expect(screen.getByText("mean: 35")).toBeInTheDocument();
    expect(screen.getByText("counts: 2,2,2")).toBeInTheDocument();
    expect(screen.getByText("centers: 18.333,35,51.667")).toBeInTheDocument();
    // the empty state is gone — the evidence replaced it
    expect(
      screen.queryByText(en.datasetsVisualize.emptyState),
    ).not.toBeInTheDocument();

    // the inline histogram: ONE bar trace over the answer's own bins
    // (the machine aria label + the backend-computed centers/counts)
    const stub = await waitFor(() => {
      const el = chartByLabel(
        "the molwt histogram's backend-computed bins, inline",
      );
      expect(el.getAttribute("data-trace-count")).toBe("1");
      return el;
    });
    expect(stub.getAttribute("data-trace-type")).toBe("bar");
    expect(JSON.parse(stub.getAttribute("data-trace-x") ?? "[]")).toEqual([
      [18.333, 35, 51.667],
    ]);
    expect(JSON.parse(stub.getAttribute("data-trace-y") ?? "[]")).toEqual([
      [2, 2, 2],
    ]);

    // the artifact line + the download button ride the dictionary
    // templates with the machine filename and byte count
    expect(
      await screen.findByText(
        fmt2(en.datasetsVisualize.figureArtifactTemplate, "stat-histogram.png", "4096"),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: fmt(en.datasetsVisualize.downloadTemplate, "stat-histogram.png"),
      }),
    ).toBeInTheDocument();

    // the digest-verified download rides the artifact registry lane;
    // the handler-composed status stays machine
    artifactsMocks.download.mockResolvedValueOnce({
      blob: new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], { type: "image/png" }),
      filename: "stat-histogram.png",
      sha256: "f".repeat(64),
      actual_sha256: "f".repeat(64),
      digest_verified: true,
    });
    URL.createObjectURL = vi.fn(() => "blob:stat");
    URL.revokeObjectURL = vi.fn();
    await userEvent.click(
      screen.getByRole("button", {
        name: fmt(en.datasetsVisualize.downloadTemplate, "stat-histogram.png"),
      }),
    );
    expect(
      await screen.findByText("digest verified: ffffffffffffffff…"),
    ).toBeInTheDocument();
    expect(artifactsMocks.download).toHaveBeenCalledWith("art-stat-1");
  });

  it("rides the busy label from the dictionary while the stat engine runs", async () => {
    datasetsMocks.column.mockImplementation(
      () => new Promise(() => undefined),
    );
    await selectTheDataset();
    await gotoStage("Visualize");
    const button = screen.getByRole("button", {
      name: en.datasetsVisualize.computeButton,
    });

    await userEvent.click(button);
    // the busy label rides the dictionary; the action disarms itself
    expect(
      screen.getByText(en.datasetsVisualize.computingLabel),
    ).toBeInTheDocument();
    expect(button).toBeDisabled();
    // the pull never resolved — no POST, no evidence yet
    expect(vi.mocked(api.post)).not.toHaveBeenCalled();
    expect(screen.queryByText("n: 6")).not.toBeInTheDocument();
  });

  it("drives the chem figure click: the machine answer rides the dictionary templates, never a fabricated preview", async () => {
    vizMocks.chem.mockResolvedValueOnce(CHEM_ANSWER);
    await selectTheDataset();
    await gotoStage("Visualize");

    // the chem dataset select follows the selection; the dataset
    // option's name and row count stay machine
    expect(
      screen.getByLabelText(en.datasetsVisualize.chemDatasetLabel),
    ).toHaveValue("ds-1");
    expect(
      screen.getByRole("option", { name: "solubility.csv · 128 rows" }),
    ).toBeInTheDocument();
    // the similarity kind's conditional label appears (the kind
    // buttons are the machine tokens); the loader's own smiles guess
    // rides the input (never re-typed)
    await userEvent.click(
      screen.getByRole("button", { name: "similarity-heatmap" }),
    );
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
    // the request rides the route's own payload shape (machine)
    expect(vizMocks.chem.mock.calls[0]![0]).toEqual({
      kind: "similarity-heatmap",
      datasetId: "ds-1",
      columns: null,
      smilesColumn: "smiles",
      bins: 25,
      maxColumns: 9,
      annotate: null,
      datasetBId: null,
      idColumn: null,
      format: "PNG",
      dpi: 150,
    });

    // the machine answer: the meta line + the artifact route (the two
    // answer sentences and the artifact metadata stay machine)
    expect(
      await screen.findByText(/similarity-heatmap — dataset ds-1/),
    ).toBeInTheDocument();
    expect(screen.getByText(/8 valid molecules/)).toBeInTheDocument();
    expect(screen.getByText(/cap 64/)).toBeInTheDocument();
    expect(
      screen.getByText(
        /the route answered with the registered figure artifact — no inline arrays ride the response/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/sha256 dddddddddddddddd…\)/),
    ).toBeInTheDocument();
    // the download button rides the dictionary template with the
    // machine filename
    expect(
      screen.getByRole("button", {
        name: fmt(
          en.datasetsVisualize.downloadTemplate,
          "chem-similarity-heatmap.png",
        ),
      }),
    ).toBeInTheDocument();
    // no fabricated preview: no chart stub carries a similarity aria
    expect(
      screen
        .queryAllByTestId("plotly-stub")
        .filter((node) =>
          (node.getAttribute("data-aria-label") ?? "").includes(
            "similarity",
          ),
        ),
    ).toHaveLength(0);
    // the no-datasets pointer is gone (the registry carries the dataset)
    expect(
      screen.queryByText(en.datasetsVisualize.chemNoDatasets),
    ).not.toBeInTheDocument();
  });

  it("rides the chem busy label from the dictionary while the figure renders", async () => {
    vizMocks.chem.mockImplementation(() => new Promise(() => undefined));
    await selectTheDataset();
    await gotoStage("Visualize");
    const button = screen.getByRole("button", {
      name: en.datasetsVisualize.chemRenderButton,
    });

    await userEvent.click(button);
    // the busy label rides the dictionary; the action disarms itself
    expect(
      screen.getByText(en.datasetsVisualize.chemRenderingLabel),
    ).toBeInTheDocument();
    expect(button).toBeDisabled();
    // the request fired once; the answer never landed — no meta line
    expect(vizMocks.chem).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByText(/similarity-heatmap — dataset ds-1/),
    ).not.toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine payload stays", async () => {
    datasetsMocks.column.mockResolvedValue(STAT_COLUMN);
    vi.mocked(api.post).mockResolvedValueOnce(STAT_ANSWER);
    await selectTheDataset();
    await gotoStage("Visualize");
    await userEvent.click(
      screen.getByRole("button", {
        name: en.datasetsVisualize.computeButton,
      }),
    );
    await waitFor(() => {
      expect(screen.getByText("n: 6")).toBeInTheDocument();
    });

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the chrome follows the live locale (the histogram card + the
    // chem card)
    expect(
      screen.getByLabelText(fa.datasetsVisualize.numericColumnLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: fa.datasetsVisualize.computeButton,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmt2(
        fa.datasetsVisualize.figureArtifactTemplate,
        "stat-histogram.png",
        "4096",
      )),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: fmt(
          fa.datasetsVisualize.downloadTemplate,
          "stat-histogram.png",
        ),
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(fa.datasetsVisualize.chemTitle)).toBeInTheDocument();
    expect(
      screen.getByText(fa.datasetsVisualize.chemDatasetLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.datasetsVisualize.chemColumnsLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: fa.datasetsVisualize.chemRenderButton,
      }),
    ).toBeInTheDocument();
    // the English chrome is gone
    expect(
      screen.queryByLabelText(en.datasetsVisualize.numericColumnLabel),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: en.datasetsVisualize.computeButton,
      }),
    ).not.toBeInTheDocument();

    // the kind-conditional comparison inputs ride the Persian (the
    // machine kind button drives them); the pre-flight's own machine
    // error composes under the Persian request-failed prefix
    await userEvent.click(
      screen.getByRole("button", { name: "table-comparison" }),
    );
    expect(
      screen.getByLabelText(fa.datasetsVisualize.chemSecondDatasetLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.datasetsVisualize.chemSecondDatasetEmptyOption),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.datasetsVisualize.chemIdColumnLabel),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", {
        name: fa.datasetsVisualize.chemRenderButton,
      }),
    );
    // the shared stage section renders its own banner beside the stage's
    // error banner — at least one carries the machine string verbatim
    // under the Persian chrome
    const alerts = await screen.findAllByRole("alert");
    expect(
      alerts.some(
        (candidate) =>
          candidate.textContent?.includes(
            "chemistry figures: table-comparison needs a second dataset",
          ) && candidate.textContent?.includes("درخواست شکست خورد:"),
      ),
    ).toBe(true);
    expect(vizMocks.chem).not.toHaveBeenCalled();

    // every VALUE stays machine: the stats badges, both selects'
    // options (the dataset + the comparison's second dataset), the
    // inline histogram's own aria + bins survive the switch verbatim
    expect(screen.getByText("n: 6")).toBeInTheDocument();
    expect(screen.getByText("mean: 35")).toBeInTheDocument();
    expect(screen.getByText("counts: 2,2,2")).toBeInTheDocument();
    expect(
      screen.getAllByRole("option", { name: "solubility.csv · 128 rows" }),
    ).toHaveLength(2);
    const stub = chartByLabel(
      "the molwt histogram's backend-computed bins, inline",
    );
    expect(stub.getAttribute("data-trace-count")).toBe("1");
    expect(JSON.parse(stub.getAttribute("data-trace-x") ?? "[]")).toEqual([
      [18.333, 35, 51.667],
    ]);
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the whole lane in Persian from the start: the empty state, the run, the artifact line", async () => {
    await selectTheDataset();
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    await gotoStage(fa.stageVocabulary.datasets.visualize.label);

    // the pre-run empty state rides the Persian with the bins token
    // kept Latin inside the Persian prose
    const empty = screen.getByText(fa.datasetsVisualize.emptyState);
    expect(empty).toHaveTextContent("bins");
    // the Persian route note keeps the route token Latin
    const note = screen.getByText(fa.datasetsVisualize.chemRouteNote);
    expect(note).toHaveTextContent("POST /api/v1/visualization/chem");
    // the dataset select's empty option rides the Persian; the
    // option's own name + row count stay machine
    expect(
      screen.getByText(fa.datasetsVisualize.chemDatasetEmptyOption),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "solubility.csv · 128 rows" }),
    ).toBeInTheDocument();
    // the no-datasets pointer is gone (the registry carries the dataset)
    expect(
      screen.queryByText(fa.datasetsVisualize.chemNoDatasets),
    ).not.toBeInTheDocument();

    datasetsMocks.column.mockResolvedValue(STAT_COLUMN);
    vi.mocked(api.post).mockResolvedValueOnce(STAT_ANSWER);
    await userEvent.click(
      screen.getByRole("button", {
        name: fa.datasetsVisualize.computeButton,
      }),
    );
    // the machine request rides verbatim under the Persian chrome
    expect(datasetsMocks.column).toHaveBeenCalledWith("ds-1", "molwt");
    expect(vi.mocked(api.post)).toHaveBeenCalledWith(
      "/api/v1/visualization/stat",
      {
        kind: "histogram",
        values: [10, 20, 30, 40, 50, 60],
        bins: "auto",
        whis: 1.5,
        n_boot: 200,
        seed: 0,
        format: "PNG",
        with_artifact: true,
      },
    );
    await waitFor(() => {
      expect(screen.getByText("n: 6")).toBeInTheDocument();
    });
    // the Persian artifact line renders with the machine filename
    // and byte count in its slots
    expect(
      await screen.findByText(
        fmt2(
          fa.datasetsVisualize.figureArtifactTemplate,
          "stat-histogram.png",
          "4096",
        ),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: fmt(
          fa.datasetsVisualize.downloadTemplate,
          "stat-histogram.png",
        ),
      }),
    ).toBeInTheDocument();
    // the English chrome never rendered in this drive
    expect(
      screen.queryByRole("button", {
        name: en.datasetsVisualize.computeButton,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(en.datasetsVisualize.emptyState),
    ).not.toBeInTheDocument();
  });

  it("renders the machine error string verbatim through the shared error banner", async () => {
    datasetsMocks.column.mockRejectedValue(
      new Error("column failed: engine offline"),
    );
    await selectTheDataset();
    await gotoStage("Visualize");
    await userEvent.click(
      screen.getByRole("button", {
        name: en.datasetsVisualize.computeButton,
      }),
    );

    // the backend's own error string stays machine, verbatim
    // (trued r785: the tanimoto-matrix panel's own 64-row bound alert
    // renders alongside -- pick the error banner, not any alert)
    const alerts = await screen.findAllByRole("alert");
    const banner = alerts.find((element) =>
      element.textContent?.includes("Request failed:"),
    );
    expect(banner).toBeDefined();
    expect(banner).toHaveTextContent(
      "Request failed: column failed: engine offline",
    );
    expect(
      screen.getByText("column failed: engine offline"),
    ).toBeInTheDocument();
  });
});

describe("the r542 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales", () => {
    expect(Object.keys(fa.datasetsVisualize).sort()).toEqual(
      Object.keys(en.datasetsVisualize).sort(),
    );
    expect(Object.keys(en.datasetsVisualize)).toHaveLength(19);
    // the frozen English anchors (the pre-flight literals verbatim —
    // the LIVE en branch, exact string equality)
    expect(en.datasetsVisualize.numericColumnLabel).toBe("Numeric column");
    expect(en.datasetsVisualize.computeButton).toBe("Histogram + stats");
    expect(en.datasetsVisualize.computingLabel).toBe("Computing…");
    expect(en.datasetsVisualize.downloadTemplate).toBe("Download {0}");
    expect(en.datasetsVisualize.figureArtifactTemplate).toBe(
      "figure artifact registered: {0} ({1} bytes) — the download rides the token-header lane and verifies the served digest.",
    );
    expect(en.datasetsVisualize.emptyState).toBe(
      "The stat engine computes the distribution's statistics and registers a real figure artifact — the histogram's own bins render inline after the run.",
    );
    expect(en.datasetsVisualize.chemTitle).toBe("Chemistry figures");
    expect(en.datasetsVisualize.chemDatasetLabel).toBe("registered dataset");
    expect(en.datasetsVisualize.chemDatasetEmptyOption).toBe(
      "— pick a registered dataset —",
    );
    expect(en.datasetsVisualize.chemSmilesLabel).toBe(
      "smiles column (similarity-heatmap)",
    );
    expect(en.datasetsVisualize.chemColumnsLabel).toBe(
      "columns (comma separated, optional)",
    );
    expect(en.datasetsVisualize.chemSecondDatasetLabel).toBe("second dataset");
    expect(en.datasetsVisualize.chemSecondDatasetEmptyOption).toBe(
      "— pick the other dataset —",
    );
    expect(en.datasetsVisualize.chemIdColumnLabel).toBe(
      "id column (both tables)",
    );
    expect(en.datasetsVisualize.chemRenderButton).toBe("Generate the figure");
    expect(en.datasetsVisualize.chemRenderingLabel).toBe("Rendering figure…");
    // the long chem prose anchors (distinctive forms)
    expect(en.datasetsVisualize.chemDescription).toContain(
      "the Tanimoto similarity heatmap, and the ligand-set comparison (a second dataset + an id column)",
    );
    expect(en.datasetsVisualize.chemRouteNote).toContain(
      "POST /api/v1/visualization/chem — the figure registers as a real artifact",
    );
    expect(en.datasetsVisualize.chemNoDatasets).toContain(
      "import one in the Import stage to draw its chemistry figures",
    );
    // the machine tokens stay Latin inside the Persian prose
    expect(fa.datasetsVisualize.emptyState).toContain("bins");
    expect(fa.datasetsVisualize.chemDescription).toContain("Tanimoto");
    expect(fa.datasetsVisualize.chemDescription).toContain("matplotlib");
    expect(fa.datasetsVisualize.chemRouteNote).toContain(
      "POST /api/v1/visualization/chem",
    );
    expect(fa.datasetsVisualize.chemSmilesLabel).toContain(
      "similarity-heatmap",
    );
    expect(fa.datasetsVisualize.chemSmilesLabel).toContain("smiles");
    // the Persian is real Persian (every value carries Arabic-script
    // characters)
    for (const key of Object.keys(fa.datasetsVisualize)) {
      expect(
        fa.datasetsVisualize[key as keyof typeof fa.datasetsVisualize],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian anchor pinned literally (the busy label)
    expect(fa.datasetsVisualize.computingLabel).toBe("در حالِ محاسبه…");
    expect(fa.datasetsVisualize.chemTitle).toBe("نمودارهای شیمی");
  });
});
