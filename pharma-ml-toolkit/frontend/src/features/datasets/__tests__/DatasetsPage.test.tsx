import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dsStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, api } from "@/services/api/client";
import type { DatasetView, FramePreview } from "@/services/datasets/client";
import { en, fmt, fmt2 } from "@/services/i18n";

/**
 * part13 Phase 3 — the Datasets workspace's first workflow stage as a
 * complete component-level user flow:
 *
 *   dataset import    — file selection gates the Upload button; the
 *                       multipart request carries the real File;
 *   validation errors — the typed ApiError surfaces verbatim;
 *   progress display  — the JobRunCard renders the tracked view's
 *                       state chip, percentage, stage, and Cancel;
 *   job cancellation  — the cooperative cancel action fires;
 *   job completion    — the completed result relay selects the
 *                       registered dataset end to end;
 *   the registry      — the honest empty state, the real row table,
 *                       row selection, and the preview's row-limit
 *                       control (the table interaction lane);
 *   failure states    — the registry's own API error banner.
 *
 * Services are mocked at the network boundary only; the component,
 * its state machine, and the DOM are the real ones.
 */

const jobState = vi.hoisted(() => {
  const state: {
    snapshots: Record<string, { view: Record<string, unknown> } | null>;
    cancels: string[];
    refreshes: string[];
  } = { snapshots: {}, cancels: [], refreshes: [] };
  return state;
});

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
  // part25 Phase 9 — the bulk lifecycle lanes (trash / bulk-delete /
  // bulk-restore / dependencies)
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
vi.mock("@/services/chemistry/client", async (importOriginal) => {
  // the real module keeps its types + parsers (the page narrows
  // untrusted payloads through the REAL parseStandardizeReport /
  // parseFramesRegisterReport); only the networked chemistryApi
  // surface is mocked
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

// part23 §5.1 — the chemistry figures lane rides the typed viz
// client; only the networked chem surface is mocked (the real module
// keeps the pre-flight bounds + types the page calls)
const vizMocks = vi.hoisted(() => ({ chem: vi.fn() }));
vi.mock("@/services/visualization/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/visualization/client")>();
  return {
    ...actual,
    vizApi: {
      ...actual.vizApi,
      chem: vizMocks.chem,
    },
  };
});

// part23 §5.1 — the plotly chunk is stubbed at the component boundary
// (the md/dl tests' own pattern) with an attribute probe that exposes
// the real `data` prop the page feeds it (the SensitivityTornado
// convention), so the new chart lanes assert ACTUAL trace data
vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: {
    readonly data: readonly Record<string, unknown>[];
    readonly ariaLabel: string;
    readonly emptyHint?: string;
  }) => (
    <div
      data-testid="plotly-stub"
      data-aria-label={props.ariaLabel}
      data-empty-hint={props.emptyHint ?? ""}
      data-trace-count={String(props.data.length)}
      data-trace-type={String(props.data[0]?.["type"] ?? "none")}
      data-trace-orientation={String(props.data[0]?.["orientation"] ?? "")}
      data-trace-names={JSON.stringify(
        props.data.map((trace) => trace["name"] ?? ""),
      )}
      data-trace-x={JSON.stringify(
        props.data.map((trace) => trace["x"] ?? []),
      )}
      data-trace-y={JSON.stringify(
        props.data.map((trace) => trace["y"] ?? []),
      )}
      data-trace-customdata={JSON.stringify(
        props.data.map((trace) => trace["customdata"] ?? []),
      )}
    />
  ),
}));

// the stat lane's raw REST client — stubbed so no accidental fetch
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

beforeEach(() => {
  jobState.snapshots = {};
  jobState.cancels = [];
  jobState.refreshes = [];
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [] });
  datasetsMocks.upload.mockReset();
  datasetsMocks.view.mockReset();
  datasetsMocks.preview.mockReset();
  datasetsMocks.remove.mockReset();
  datasetsMocks.trash.mockReset();
  datasetsMocks.trash.mockResolvedValue([]);
  datasetsMocks.bulkDelete.mockReset();
  datasetsMocks.bulkRestore.mockReset();
  datasetsMocks.dependencies.mockReset();
  jobsMocks.result.mockReset();
  chemistryMocks.standardize.mockReset();
  chemistryMocks.registerFrames.mockReset();
  chemistryMocks.registerFeatureFrames.mockReset();
  chemistryMocks.featureFramesEstimate.mockReset();
  // part27 Phase 9 — the pre-run estimate's standing default (the
  // feature-frame card fires the estimate whenever the mode is
  // active, so every test entering the card needs a promise answer)
  chemistryMocks.featureFramesEstimate.mockResolvedValue({
    families: {
      ecfp: {
        width: 2048,
        columnsPrefix: "ecfp_bit_",
        controls: [
          "as_counts",
          "include_chirality",
          "morgan_bits",
          "morgan_radius",
        ],
        cost: "linear",
      },
    },
    columns: 2048,
    nRows: 128,
    itemsizeBytes: 8,
    estimatedBytes: 2048 * 128 * 8,
    note: "arithmetic estimate: columns x rows x itemsize",
  });
  // part23 §2.1 — the compute-lane additions exercise these lanes
  chemistryMocks.descriptors.mockReset();
  chemistryMocks.fingerprints.mockReset();
  artifactsMocks.download.mockReset();
  datasetsMocks.endpoint.mockReset();
  // part23 §5.1 — the scientific-plots lanes (the stat POST, the split
  // lane, the column pulls and the chem figures client)
  vizMocks.chem.mockReset();
  datasetsMocks.split.mockReset();
  datasetsMocks.column.mockReset();
  vi.mocked(api.post).mockReset();
  vi.mocked(api.get).mockReset();
});

describe("the Import stage — file selection, submission, validation errors", () => {
  it("renders the honest empty registry until a file is imported", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [] });
    await renderAtStage("Inspect");

    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalledTimes(1);
    });
    expect(
      screen.getByText("No datasets registered yet — import one above."),
    ).toBeInTheDocument();
  });

  it("keeps Upload disabled until a file is selected, then submits the real File", async () => {
    await renderAtStage("Import");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    const uploadButton = screen.getByRole("button", { name: "Upload" });
    expect(uploadButton).toBeDisabled();

    const fileInput = screen.getByLabelText("CSV / TSV / TXT / XLSX / SDF / MOL / SMI file");
    const file = new File(["smiles,solubility\nCCO,-1.2\n"], "solubility.csv", {
      type: "text/csv",
    });
    await userEvent.upload(fileInput, file);
    expect(uploadButton).toBeEnabled();

    datasetsMocks.upload.mockResolvedValueOnce({
      mode: "job",
      job: { job_id: "job-77" },
    });
    await userEvent.click(uploadButton);

    await waitFor(() => {
      expect(datasetsMocks.upload).toHaveBeenCalledWith(file, {
        target: null,
        task: null,
        mode: "job",
      });
    });
    // the tracked job card appears — the honest "waiting" state
    expect(await screen.findByText("Tracking job…")).toBeInTheDocument();
  });

  it("surfaces the typed ApiError verbatim — never a silent failure", async () => {
    await renderAtStage("Import");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    const fileInput = screen.getByLabelText("CSV / TSV / TXT / XLSX / SDF / MOL / SMI file");
    await userEvent.upload(
      fileInput,
      new File(["bad"], "bad.csv", { type: "text/csv" }),
    );
    datasetsMocks.upload.mockRejectedValueOnce(
      new ApiError(422, "non-numeric target column"),
    );
    await userEvent.click(screen.getByRole("button", { name: "Upload" }));

    expect(await screen.findByText(/API 422: non-numeric target column/)).toBeInTheDocument();
    // no job card was born — the failed request leaves nothing tracked
    expect(screen.queryByText("Tracking job…")).not.toBeInTheDocument();
  });

  it("accepts the molecule file families honestly (DS-4: the accept list + the label)", async () => {
    await renderAtStage("Import");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    const fileInput = screen.getByLabelText("CSV / TSV / TXT / XLSX / SDF / MOL / SMI file");
    // the accept attribute carries the molecule suffixes the backend
    // now ingests — the Import stage's label updates HONESTLY, it does
    // not just widen the gate silently
    expect(fileInput).toHaveAttribute(
      "accept",
      expect.stringContaining(".sdf"),
    );
    expect(fileInput.getAttribute("accept")).toContain(".mol");
    expect(fileInput.getAttribute("accept")).toContain(".smi");
    // and the conversion path is stated, not implied
    expect(
      screen.getByText(/sdf_to_table/i, { selector: "p" }),
    ).toBeInTheDocument();
  });
});

describe("the JobRunCard — progress display + cooperative cancellation", () => {
  it("renders the tracked view's state, percentage, stage, and the Cancel action", async () => {
    jobState.snapshots["job-77"] = {
      view: {
        state: "RUNNING",
        operation: "dataset_upload",
        progress: 42,
        stage: "parsing rows",
        error: null,
        result_ready: false,
      },
    };
    await renderAtStage("Import");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    const fileInput = screen.getByLabelText("CSV / TSV / TXT / XLSX / SDF / MOL / SMI file");
    await userEvent.upload(
      fileInput,
      new File(["smiles\nCCO\n"], "mini.csv", { type: "text/csv" }),
    );
    datasetsMocks.upload.mockResolvedValueOnce({
      mode: "job",
      job: { job_id: "job-77" },
    });
    await userEvent.click(screen.getByRole("button", { name: "Upload" }));

    expect(await screen.findByText("RUNNING")).toBeInTheDocument();
    expect(screen.getByText(/42% · parsing rows/)).toBeInTheDocument();
    expect(screen.getByText(/dataset_upload · the registered dataset view/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(jobState.cancels).toEqual(["job-77"]);
  });

  it("relays the completed job's result into the registry selection — the workflow's end-to-end", async () => {
    jobState.snapshots["job-77"] = {
      view: {
        state: "COMPLETED",
        operation: "dataset_upload",
        progress: 100,
        stage: "done",
        error: null,
        result_ready: true,
      },
    };
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    datasetsMocks.view.mockResolvedValue(DATASET);
    datasetsMocks.preview.mockResolvedValue(FRAME);
    jobsMocks.result.mockResolvedValueOnce({ result: { dataset_id: "ds-1" } });

    await renderAtStage("Import");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    const fileInput = screen.getByLabelText("CSV / TSV / TXT / XLSX / SDF / MOL / SMI file");
    await userEvent.upload(
      fileInput,
      new File(["smiles\nCCO\n"], "mini.csv", { type: "text/csv" }),
    );
    datasetsMocks.upload.mockResolvedValueOnce({
      mode: "job",
      job: { job_id: "job-77" },
    });
    await userEvent.click(screen.getByRole("button", { name: "Upload" }));

    // the completed relay fetched the result, refreshed the registry,
    // and selected the registered dataset — all through the real page
    await waitFor(() => {
      expect(jobsMocks.result).toHaveBeenCalledWith("job-77");
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
      expect(datasetsMocks.preview).toHaveBeenCalledWith("ds-1", 10);
    });
    await gotoStage("Inspect");
    // the selected card renders the real summary line
    expect(
      await screen.findByText("128 rows × 6 columns · 4 numeric features · target solubility · task regression"),
    ).toBeInTheDocument();
  });
});

describe("the Inspect stage — the registry table and the row-limit control", () => {
  it("lists the registered datasets and selects one on a row click", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    datasetsMocks.view.mockResolvedValue(DATASET);
    datasetsMocks.preview.mockResolvedValue(FRAME);
    await renderAtStage("Inspect");

    const row = await screen.findByText("solubility.csv");
    const registryRow = row.closest("tr")!;
    expect(within(registryRow).getByText("128")).toBeInTheDocument(); // rows
    expect(within(registryRow).getByText("6")).toBeInTheDocument(); // columns

    await userEvent.click(row);
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
      expect(datasetsMocks.preview).toHaveBeenCalledWith("ds-1", 10);
    });
    expect(
      screen.getByText("128 rows × 6 columns · 4 numeric features · target solubility · task regression"),
    ).toBeInTheDocument();
  });

  it("re-fetches the preview with the chosen row limit — the table interaction lane", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    datasetsMocks.view.mockResolvedValue(DATASET);
    datasetsMocks.preview.mockResolvedValue(FRAME);
    await renderAtStage("Inspect");

    await userEvent.click(await screen.findByText("solubility.csv"));
    await waitFor(() => {
      expect(datasetsMocks.preview).toHaveBeenCalledWith("ds-1", 10);
    });

    datasetsMocks.preview.mockClear();
    const rowsLimit = screen.getByLabelText(/rows/);
    await userEvent.selectOptions(rowsLimit, "25");

    await waitFor(() => {
      expect(datasetsMocks.preview).toHaveBeenCalledWith("ds-1", 25);
    });
  });

  it("shows the registry's own API error honestly when the list fails", async () => {
    datasetsMocks.list.mockRejectedValueOnce(new ApiError(500, "database locked"));
    await renderAtStage("Inspect");

    expect(await screen.findByText(/API 500: database locked/)).toBeInTheDocument();
    expect(
      screen.getByText("No datasets registered yet — import one above."),
    ).toBeInTheDocument();
  });
});

describe("the §3.1 deletion lane — the two-step gate over the typed evict", () => {
  it("arms the confirmation with the dataset's name and metadata — no request yet", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    await renderAtStage("Inspect");

    const deleteAction = await screen.findByRole("button", {
      name: "Delete dataset solubility.csv",
    });
    await userEvent.click(deleteAction);

    expect(
      screen.getByText(/Delete dataset .solubility\.csv.\?/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/128 rows × 6 columns/),
    ).toBeInTheDocument();
    // the confirmation's scope note carries the dataset id too
    expect(
      screen.getAllByText(/ds-1/).length,
    ).toBeGreaterThanOrEqual(2);
    expect(datasetsMocks.remove).not.toHaveBeenCalled();
  });

  it("the row's Delete action never selects the row (the propagation guard)", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    await renderAtStage("Inspect");

    await userEvent.click(
      await screen.findByRole("button", { name: "Delete dataset solubility.csv" }),
    );

    expect(datasetsMocks.view).not.toHaveBeenCalled();
    expect(datasetsMocks.preview).not.toHaveBeenCalled();
  });

  it("Cancel disarms the gate without any request", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    await renderAtStage("Inspect");

    await userEvent.click(
      await screen.findByRole("button", { name: "Delete dataset solubility.csv" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByText(/Delete dataset .solubility\.csv.\?/)).toBeNull();
    expect(datasetsMocks.remove).not.toHaveBeenCalled();
  });

  it("confirm evicts through the typed client, refreshes the registry, and reports it", async () => {
    datasetsMocks.list.mockResolvedValueOnce({ datasets: [DATASET] });
    datasetsMocks.list.mockResolvedValue({ datasets: [] });
    datasetsMocks.remove.mockResolvedValue(undefined);
    await renderAtStage("Inspect");

    await userEvent.click(
      await screen.findByRole("button", { name: "Delete dataset solubility.csv" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Delete dataset" }));

    await waitFor(() => {
      expect(datasetsMocks.remove).toHaveBeenCalledTimes(1);
    });
    expect(datasetsMocks.remove).toHaveBeenCalledWith("ds-1");
    await waitFor(() => {
      // the registry refresh re-lists after the evict
      expect(datasetsMocks.list.mock.calls.length).toBeGreaterThanOrEqual(2);
    });
    expect(
      await screen.findByText(/Deleted .solubility\.csv. from the registry\./),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Delete dataset .solubility\.csv.\?/)).toBeNull();
  });

  it("deleting the selected dataset clears the selection — never a dangling record", async () => {
    datasetsMocks.list.mockResolvedValueOnce({ datasets: [DATASET] });
    datasetsMocks.list.mockResolvedValue({ datasets: [] });
    datasetsMocks.view.mockResolvedValue(DATASET);
    datasetsMocks.preview.mockResolvedValue(FRAME);
    datasetsMocks.remove.mockResolvedValue(undefined);
    await renderAtStage("Inspect");

    // select the dataset first (the selection card renders)
    await userEvent.click(await screen.findByText("solubility.csv"));
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
    });
    // then delete that same dataset through the gate
    await userEvent.click(
      screen.getByRole("button", { name: "Delete dataset solubility.csv" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Delete dataset" }));

    await waitFor(() => {
      expect(datasetsMocks.remove).toHaveBeenCalledWith("ds-1");
    });
    await waitFor(() => {
      // the selection card is gone — the deleted record cannot stay selected
      expect(screen.queryByText("solubility.csv")).toBeNull();
    });
  });

  it("the honest 404 lane — already-gone reconciles the registry instead of erroring", async () => {
    datasetsMocks.list.mockResolvedValueOnce({ datasets: [DATASET] });
    datasetsMocks.list.mockResolvedValue({ datasets: [] });
    datasetsMocks.remove.mockRejectedValueOnce(
      new ApiError(404, { detail: "Unknown dataset_id." }),
    );
    await renderAtStage("Inspect");

    await userEvent.click(
      await screen.findByRole("button", { name: "Delete dataset solubility.csv" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Delete dataset" }));

    await waitFor(() => {
      expect(
        screen.getByText(/was already gone \(404\) — registry refreshed\./),
      ).toBeInTheDocument();
    });
    expect(screen.queryByText(/Request failed:/)).toBeNull();
    expect(screen.queryByText(/Delete dataset .solubility\.csv.\?/)).toBeNull();
  });

  it("a hard failure stays on the confirmation card, surfaced verbatim", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    datasetsMocks.remove.mockRejectedValueOnce(new ApiError(500, "locked"));
    await renderAtStage("Inspect");

    await userEvent.click(
      await screen.findByRole("button", { name: "Delete dataset solubility.csv" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Delete dataset" }));

    expect(await screen.findByText(/API 500: locked/)).toBeInTheDocument();
    // the gate stays armed for a retry or an explicit cancel
    expect(
      screen.getByText(/Delete dataset .solubility\.csv.\?/),
    ).toBeInTheDocument();
  });
});

// ------------------------------------------------- DS-1: the strategy lane

describe("the Split stage's DS-1 strategy lane — scaffold/group-honest splits", () => {
  const SCAFFOLD_REPORT = {
    target: "solubility",
    stratified: false,
    random_state: 42,
    strategy: "scaffold" as const,
    smiles_column: "smiles",
    group_column: null,
    group_census: {
      sides: {
        train: { n_groups: 5, top_groups: [["c1ccccc1", 40]] },
        test: { n_groups: 2, top_groups: [["", 10]] },
      },
      shared_groups: [],
    },
    sides: {
      train: { rows: 96, columns: ["smiles", "solubility"], preview: FRAME },
      test: { rows: 32, columns: ["smiles", "solubility"], preview: FRAME },
    },
    n_rows: 128,
  };

  it("sends the scaffold strategy through and renders the group census + leakage verdict", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    datasetsMocks.view.mockResolvedValue(DATASET);
    datasetsMocks.preview.mockResolvedValue(FRAME);
    datasetsMocks.split.mockReset().mockResolvedValueOnce(SCAFFOLD_REPORT);
    await renderAtStage("Inspect");

    await userEvent.click(await screen.findByText("solubility.csv"));
    await gotoStage("Split / Leakage Audit");
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
    });

    // the strategy selector: auto → scaffold
    await userEvent.selectOptions(screen.getByLabelText(en.datasetsSplitLeakageAudit.strategyLabel), "scaffold");
    // the SMILES column select appears beside the chemistry stage's own
    // (and DS-2's stage-4 select — same label there; assert the trio,
    // then drive the split one, the last of the three)
    // r456 — the shell migration gates the stages, so exactly ONE
    // "SMILES column" select renders now (the split stage's own;
    // pre-migration three answered to the label simultaneously across
    // the visible stages — the trio assertion rode that DOM)
    const smilesSelects = screen.getAllByLabelText(en.datasetsSplitLeakageAudit.smilesColumnLabel);
    expect(smilesSelects).toHaveLength(1);
    expect(smilesSelects[0] ?? null).toHaveValue(""); // the auto-detect default

    await userEvent.click(screen.getByRole("button", { name: en.datasetsSplitLeakageAudit.splitButton }));

    await waitFor(() => {
      expect(datasetsMocks.split).toHaveBeenCalledWith(
        "ds-1",
        expect.objectContaining({
          strategy: "scaffold",
          test_size: 0.2,
          random_state: 42,
          mode: "sync",
        }),
      );
    });
    // the auto-detect lane sends no explicit smiles_column
    expect(
      (datasetsMocks.split.mock.calls[0]![1] as Record<string, unknown>)
        .smiles_column,
    ).toBeUndefined();

    // per-side group counts + the leakage verdict line (the census
    // chrome rides the branch templates, the machine counts ride them)
    expect(
      await screen.findByText(
        fmt(en.datasetsSplitLeakageAudit.sideGroupsSuffixTemplate, "5"),
        { exact: false },
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        fmt(en.datasetsSplitLeakageAudit.sideGroupsSuffixTemplate, "2"),
        { exact: false },
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        `${en.datasetsSplitLeakageAudit.sharedGroupsZeroLead}${fmt(
          en.datasetsSplitLeakageAudit.scaffoldHoldoutSuffixTemplate,
          "smiles",
        )}.`,
      ),
    ).toBeInTheDocument();
  });

  it("the group strategy keeps the run gated until a group column is picked", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    datasetsMocks.view.mockResolvedValue(DATASET);
    datasetsMocks.preview.mockResolvedValue(FRAME);
    await renderAtStage("Inspect");

    await userEvent.click(await screen.findByText("solubility.csv"));
    await gotoStage("Split / Leakage Audit");
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
    });

    await userEvent.selectOptions(screen.getByLabelText(en.datasetsSplitLeakageAudit.strategyLabel), "group");
    const run = screen.getByRole("button", { name: en.datasetsSplitLeakageAudit.splitButton });
    expect(run).toBeDisabled();
    expect(screen.getByText(en.datasetsSplitLeakageAudit.groupColumnRequiredNote)).toBeInTheDocument();

    await userEvent.selectOptions(
      screen.getByLabelText(en.datasetsSplitLeakageAudit.groupColumnLabel),
      "smiles",
    );
    expect(screen.getByRole("button", { name: en.datasetsSplitLeakageAudit.splitButton })).toBeEnabled();
  });

  it("the legacy auto lane sends no strategy — the boolean behavior unchanged", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    datasetsMocks.view.mockResolvedValue(DATASET);
    datasetsMocks.preview.mockResolvedValue(FRAME);
    datasetsMocks.split.mockReset().mockResolvedValueOnce({
      ...SCAFFOLD_REPORT,
      strategy: null,
      smiles_column: null,
      group_census: null,
    });
    await renderAtStage("Inspect");

    await userEvent.click(await screen.findByText("solubility.csv"));
    await gotoStage("Split / Leakage Audit");
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
    });

    await userEvent.click(screen.getByRole("button", { name: en.datasetsSplitLeakageAudit.splitButton }));
    await waitFor(() => {
      expect(datasetsMocks.split).toHaveBeenCalledWith(
        "ds-1",
        expect.objectContaining({ test_size: 0.2, mode: "sync" }),
      );
    });
    const body = datasetsMocks.split.mock.calls[0]![1] as Record<string, unknown>;
    expect(body.strategy).toBeUndefined();
    // the legacy answer renders without any census line
    expect(screen.queryByText(/shared groups/)).toBeNull();
  });
});

describe("the Clean/Standardize stage — DS-2's derived-dataset action", () => {
  it("runs the standardization job and relays the report end-to-end: the honest counts, the rejected rows, the derived dataset's select action, the registry refresh", async () => {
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
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    datasetsMocks.view.mockResolvedValue(DATASET);
    datasetsMocks.preview.mockResolvedValue(FRAME);
    chemistryMocks.standardize.mockResolvedValueOnce({
      mode: "job",
      job: { job_id: "job-std" },
    });
    jobsMocks.result.mockResolvedValueOnce({
      result: {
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
      },
    });

    await renderAtStage("Inspect");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalledTimes(1);
    });

    // select the registered dataset — the guessed SMILES column arms
    // the stage-4 action (stdColumn prefilled from the view)
    await userEvent.click(await screen.findByText("solubility.csv"));
    await gotoStage("Clean / Standardize / Select Columns");
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
    });

    const runButton = await screen.findByRole("button", {
      name: en.datasetsClean.standardizeButton,
    });
    // the default lanes: the REINVENT chain on, uncharge on, no
    // tautomer pass — the pre-guessed column keeps it enabled
    expect(runButton).toBeEnabled();
    await userEvent.click(runButton);

    await waitFor(() => {
      expect(chemistryMocks.standardize).toHaveBeenCalledWith("ds-1", {
        column: "smiles",
        ops: ["reinvent"],
        neutralize: true,
        mode: "job",
      });
    });

    // the completed job relayed the report: the counts line, the
    // honest rejected table, the derived dataset identity, and the
    // registry refresh (the derived record lands in the list call)
    await waitFor(() => {
      expect(jobsMocks.result).toHaveBeenCalledWith("job-std");
      expect(datasetsMocks.list).toHaveBeenCalledTimes(2);
    });
    expect(
      await screen.findByText(/5 rows → 2 changed · 1 unchanged · 2 rejected/),
    ).toBeInTheDocument();
    // the honest rejected table: unparseable garbage and the
    // chain-rejected methane row, each with its reason
    expect(screen.getByText(/not-a-smiles/)).toBeInTheDocument();
    expect(screen.getByText(/rejected-by-standardization-chain/)).toBeInTheDocument();
    expect(
      screen.getByText(/solubility\.csv \(standardized\) \(ds-2-std\)/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/the source is untouched/),
    ).toBeInTheDocument();

    // the derived-dataset select action re-selects through the real lane
    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsClean.selectDerivedButton }),
    );
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-2-std");
      expect(datasetsMocks.preview).toHaveBeenCalledWith("ds-2-std", 10);
    });
  });

  it("gates the run honestly: no selected dataset, no column, no pass — no request", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    datasetsMocks.view.mockResolvedValue(DATASET);
    datasetsMocks.preview.mockResolvedValue(FRAME);
    await renderAtStage("Inspect");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    // before a selection the stage-4 action is inert
    expect(
      screen.queryByRole("button", { name: en.datasetsClean.standardizeButton }),
    ).toBeNull();

    await userEvent.click(await screen.findByText("solubility.csv"));
    await gotoStage("Clean / Standardize / Select Columns");
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
    });

    // both passes off -> no ops -> the button stays disabled
    await userEvent.click(screen.getByLabelText(en.datasetsClean.chainCheck));
    const runButton = screen.getByRole("button", {
      name: en.datasetsClean.standardizeButton,
    });
    expect(runButton).toBeDisabled();
    expect(chemistryMocks.standardize).not.toHaveBeenCalled();
  });
});

describe("the Clean/Prepare stage — DS-5's endpoint-preparation lane", () => {
  it("runs the sync preparation over the potency engine and renders the report's counts + the derived dataset's select action, the registry refresh riding the same lane", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    datasetsMocks.view.mockResolvedValue(DATASET);
    datasetsMocks.preview.mockResolvedValue(FRAME);
    datasetsMocks.endpoint.mockResolvedValueOnce({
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
    });

    await renderAtStage("Inspect");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalledTimes(1);
    });

    // select the registered dataset — the endpoint lane arms on the
    // selection (auto-detect column, nM, pIC50, median defaults)
    await userEvent.click(await screen.findByText("solubility.csv"));
    await gotoStage("Clean / Standardize / Select Columns");
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
    });

    const runButton = await screen.findByRole("button", {
      name: en.datasetsClean.prepareButton,
    });
    expect(runButton).toBeEnabled();
    await userEvent.click(runButton);

    await waitFor(() => {
      expect(datasetsMocks.endpoint).toHaveBeenCalledWith("ds-1", {
        value_column: null,
        unit: "nM",
        out_col: "pIC50",
        aggregate: "median",
        mode: "sync",
      });
    });

    // the registry refresh rides the same completion (the derived
    // record lands in the list call)
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalledTimes(2);
    });

    // the report's honest counts render: 4 in -> 1 out with every
    // dropped row bucketed (1 unparsable, 1 missing SMILES, 1
    // censored magnitude kept, 1 duplicate collapsed)
    expect(
      await screen.findByText(/4 rows in → 1 out/),
    ).toBeInTheDocument();
    expect(screen.getByText(/target pIC50 \(regression\)/)).toBeInTheDocument();
    expect(screen.getByText(/the source is untouched/)).toBeInTheDocument();

    // the derived-dataset select action re-selects through the real lane
    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsClean.selectDerivedButton }),
    );
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-2-ep");
    });
  });

  it("gates the run honestly — a blank output column disables the button, and the engine's own 422 surfaces verbatim", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    datasetsMocks.view.mockResolvedValue(DATASET);
    datasetsMocks.preview.mockResolvedValue(FRAME);
    datasetsMocks.endpoint.mockRejectedValueOnce(
      new ApiError(
        422,
        "out_col 'SMILES' collides with a reserved result column -- pick a different name",
      ),
    );

    await renderAtStage("Inspect");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });
    await userEvent.click(await screen.findByText("solubility.csv"));
    await gotoStage("Clean / Standardize / Select Columns");
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
    });

    // blank output column -> the button stays disabled, no request
    const outInput = screen.getByLabelText(en.datasetsClean.outputColumnAria);
    await userEvent.clear(outInput);
    const runButton = screen.getByRole("button", {
      name: en.datasetsClean.prepareButton,
    });
    expect(runButton).toBeDisabled();
    expect(datasetsMocks.endpoint).not.toHaveBeenCalled();

    // a filled name runs and the honest refusal surfaces verbatim
    await userEvent.type(outInput, "pIC50");
    await userEvent.click(runButton);
    expect(
      await screen.findByText(/collides with a reserved result column/),
    ).toBeInTheDocument();
    expect(datasetsMocks.endpoint).toHaveBeenCalledTimes(1);
  });
});

describe("the Descriptor/Fingerprint register lane — DS-3's derived-dataset action", () => {
  it("runs the register job and relays the report end-to-end: the honest counts, the rejected rows, the derived dataset's select action, the Machine-Learning navigate hint, the registry refresh", async () => {
    jobState.snapshots["job-reg"] = {
      view: {
        state: "COMPLETED",
        operation: "chemistry.frames.register",
        progress: 100,
        stage: "done",
        error: null,
        result_ready: true,
      },
    };
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    datasetsMocks.view.mockResolvedValue(DATASET);
    datasetsMocks.preview.mockResolvedValue(FRAME);
    chemistryMocks.registerFrames.mockResolvedValueOnce({
      mode: "job",
      job: { job_id: "job-reg" },
    });
    jobsMocks.result.mockResolvedValueOnce({
      result: {
        source_dataset_id: "ds-1",
        column: "smiles",
        featurization: "descriptors",
        counts: { n_rows: 8, kept: 6, rejected: 2, features_appended: 217 },
        rejected: [
          { row: 1, input: "not-a-smiles", reason: "unparseable" },
          { row: 2, input: "[H]", reason: "descriptor-computation-failure" },
        ],
        provenance: {
          kind: "derived-descriptors",
          source_dataset_id: "ds-1",
          column: "smiles",
          descriptor_set: "morgan",
          n_features: 217,
          target: "solubility",
        },
        dataset: {
          dataset_id: "ds-2-desc",
          name: "solubility.csv (descriptors)",
          shape: [6, 219],
          columns: ["smiles", "solubility"],
          target: "solubility",
        },
      },
    });
    const onNavigate = vi.fn();

    await renderAtStage("Inspect", { onNavigate });
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalledTimes(1);
    });

    // select the registered dataset — the guessed SMILES column arms
    // the register lane (no pull needed: the engine re-reads the
    // source column server-side)
    await userEvent.click(await screen.findByText("solubility.csv"));
    await gotoStage("Descriptor / Fingerprint Generation");
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
    });

    const registerButton = await screen.findByRole("button", {
      name: "Register as derived dataset",
    });
    expect(registerButton).toBeEnabled();
    await userEvent.click(registerButton);

    await waitFor(() => {
      expect(chemistryMocks.registerFrames).toHaveBeenCalledWith("ds-1", {
        column: "smiles",
        featurization: "descriptors",
        descriptorSet: "morgan",
        kind: "morgan",
        radius: 2,
        nBits: 2048,
        asCounts: false,
        includeChirality: false,
        target: null,
        mode: "job",
      });
    });

    // the completed job relayed the report: the counts line, the
    // honest rejected table, the derived identity, the registry
    // refresh
    await waitFor(() => {
      expect(jobsMocks.result).toHaveBeenCalledWith("job-reg");
      expect(datasetsMocks.list).toHaveBeenCalledTimes(2);
    });
    expect(
      await screen.findByText(
        /8 rows → 6 kept · 2 rejected · 217 feature columns appended/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/not-a-smiles/)).toBeInTheDocument();
    expect(
      screen.getByText(/descriptor-computation-failure/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/solubility\.csv \(descriptors\) \(ds-2-desc\)/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/kind "derived-descriptors" from ds-1/),
    ).toBeInTheDocument();

    // the navigate hint: the shell's own workspace switcher hands
    // the workflow over to the ML stage
    await userEvent.click(
      screen.getByRole("button", { name: "Continue in Machine Learning" }),
    );
    expect(onNavigate).toHaveBeenCalledWith("machine-learning");

    // the derived-dataset select action re-selects through the real lane
    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsClean.selectDerivedButton }),
    );
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-2-desc");
      expect(datasetsMocks.preview).toHaveBeenCalledWith("ds-2-desc", 10);
    });
  });

  it("switches the featurization select to the fingerprints branch — the request carries the branch + the fp knobs", async () => {
    jobState.snapshots["job-reg-fp"] = {
      view: {
        state: "COMPLETED",
        operation: "chemistry.frames.register",
        progress: 100,
        stage: "done",
        error: null,
        result_ready: true,
      },
    };
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    datasetsMocks.view.mockResolvedValue(DATASET);
    datasetsMocks.preview.mockResolvedValue(FRAME);
    chemistryMocks.registerFrames.mockResolvedValueOnce({
      mode: "job",
      job: { job_id: "job-reg-fp" },
    });
    jobsMocks.result.mockResolvedValueOnce({
      result: {
        source_dataset_id: "ds-1",
        column: "smiles",
        featurization: "fingerprints",
        counts: { n_rows: 8, kept: 7, rejected: 1, features_appended: 2048 },
        rejected: [
          { row: 1, input: "not-a-smiles", reason: "unparseable" },
        ],
        provenance: {
          kind: "derived-fingerprints",
          source_dataset_id: "ds-1",
          column: "smiles",
          fingerprint_kind: "morgan",
          radius: 2,
          n_bits: 2048,
          as_counts: false,
          include_chirality: false,
          target: "solubility",
        },
        dataset: {
          dataset_id: "ds-2-fp",
          name: "solubility.csv (fingerprints)",
          shape: [7, 2050],
          columns: ["smiles", "solubility"],
          target: "solubility",
        },
      },
    });

    await renderAtStage("Inspect");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalledTimes(1);
    });
    await userEvent.click(await screen.findByText("solubility.csv"));
    await gotoStage("Descriptor / Fingerprint Generation");
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
    });

    // the featurization select: switch to the fingerprints branch
    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: "featurization" }),
      "fingerprints",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Register as derived dataset" }),
    );
    await waitFor(() => {
      expect(chemistryMocks.registerFrames).toHaveBeenCalledWith("ds-1", {
        column: "smiles",
        featurization: "fingerprints",
        descriptorSet: "morgan",
        kind: "morgan",
        radius: 2,
        nBits: 2048,
        asCounts: false,
        includeChirality: false,
        target: null,
        mode: "job",
      });
    });
    expect(
      await screen.findByText(
        /kind "derived-fingerprints" from ds-1/,
      ),
    ).toBeInTheDocument();
    // no navigate prop -> the hint button stays absent
    expect(
      screen.queryByRole("button", { name: "Continue in Machine Learning" }),
    ).toBeNull();
  });

  it("R433: the feature-frame mode — the playground families ride the register lane with the engine's own vocabulary, and the report renders the per-family columns", async () => {
    jobState.snapshots["job-ff"] = {
      view: {
        state: "COMPLETED",
        operation: "chemistry.feature-frames.register",
        progress: 100,
        stage: "done",
        error: null,
        result_ready: true,
      },
    };
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    datasetsMocks.view.mockResolvedValue(DATASET);
    datasetsMocks.preview.mockResolvedValue(FRAME);
    chemistryMocks.registerFeatureFrames.mockResolvedValueOnce({
      mode: "job",
      job: { job_id: "job-ff" },
    });
    jobsMocks.result.mockResolvedValueOnce({
      result: {
        source_dataset_id: "ds-1",
        column: "smiles",
        families: ["estate", "erg", "shape_3d"],
        families_columns: { estate: 79, erg: 315, shape_3d: 9 },
        families_failures: { estate: 0, erg: 2, shape_3d: 0 },
        counts: { n_rows: 8, n_kept: 7, n_rejected: 1, n_features: 403 },
        rejected: [
          { row: 1, input: "not-a-smiles", reason: "unparseable-or-computation-failure" },
        ],
        dataset: {
          dataset_id: "ds-2-ff",
          name: "solubility.csv (feature-frame)",
          shape: [7, 405],
          columns: ["smiles", "solubility"],
          target: "solubility",
        },
      },
    });

    await renderAtStage("Inspect");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalledTimes(1);
    });
    await userEvent.click(await screen.findByText("solubility.csv"));
    await gotoStage("Descriptor / Fingerprint Generation");
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
    });

    // switch to the feature-frame mode: the family checklist appears
    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: "featurization" }),
      "feature-frame",
    );
    // the default family (ecfp) rides along unless toggled off; add
    // the two playground count families
    await userEvent.click(screen.getByRole("checkbox", { name: "estate" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "erg" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "shape_3d" }));
    const conformerInput = screen.getByRole("spinbutton", { name: "3D conformers per molecule (1–10)" });
    await userEvent.clear(conformerInput);
    await userEvent.type(conformerInput, "5");
    await userEvent.click(
      screen.getByRole("button", { name: "Register as derived dataset" }),
    );
    await waitFor(() => {
      expect(chemistryMocks.registerFeatureFrames).toHaveBeenCalledWith("ds-1", {
        column: "smiles",
        families: ["ecfp", "estate", "erg", "shape_3d"],
        morganRadius: 2,
        morganBits: 2048,
        asCounts: false,
        includeChirality: false,
        nConformers: 5,
        nJobs: 1,
        target: null,
        mode: "job",
      });
    });

    // the completed job relayed the report: the counts line, the
    // per-family column counts, the derived identity
    await waitFor(() => {
      expect(jobsMocks.result).toHaveBeenCalledWith("job-ff");
      expect(datasetsMocks.list).toHaveBeenCalledTimes(2);
    });
    expect(
      await screen.findByText(
        /8 rows → 7 kept · 1 rejected · 403 feature columns appended/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("estate: 79 columns")).toBeInTheDocument();
    // part27 Phase 9 — the per-family honest failure counts render
    // only when non-zero (the zero family stays clean)
    expect(
      screen.getByText(
        /erg: 315 columns — 2 rows failed this family's pipeline \(kept as NaN\)/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/kind "derived-feature-frame" from ds-1/),
    ).toBeInTheDocument();
  });

  it("part27 Phase 9: the pre-run estimate — the engine's plan answers the widths, the control schema rides each family, and an honest failure degrades the card (never blocks it)", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    datasetsMocks.view.mockResolvedValue(DATASET);
    datasetsMocks.preview.mockResolvedValue(FRAME);
    // the standing estimate answer (the effect re-fires on every
    // family/knob change, so a Once answer would be consumed by the
    // first fire before the assertions)
    chemistryMocks.featureFramesEstimate.mockResolvedValue({
      families: {
        ecfp: {
          width: 2048,
          columnsPrefix: "ecfp_bit_",
          controls: [
            "as_counts",
            "include_chirality",
            "morgan_bits",
            "morgan_radius",
          ],
          cost: "linear",
        },
        maccs: {
          width: 167,
          columnsPrefix: "maccs_bit_",
          controls: [],
          cost: "linear",
        },
        shape_3d: {
          width: 9,
          columnsPrefix: "d3d_",
          controls: ["n_conformers"],
          cost: "expensive_per_molecule",
        },
      },
      columns: 2048 + 167 + 9,
      nRows: 128,
      itemsizeBytes: 8,
      estimatedBytes: (2048 + 167 + 9) * 128 * 8,
      note: "arithmetic estimate: columns x rows x itemsize",
    });

    await renderAtStage("Inspect");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalledTimes(1);
    });
    await userEvent.click(await screen.findByText("solubility.csv"));
    await gotoStage("Descriptor / Fingerprint Generation");
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
    });
    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: "featurization" }),
      "feature-frame",
    );
    // the default family's estimate fires with the dataset's own row
    // count and the card's current knobs
    await waitFor(() => {
      expect(chemistryMocks.featureFramesEstimate).toHaveBeenCalledWith(
        ["ecfp"],
        128,
        {
          morganRadius: 2,
          morganBits: 2048,
          asCounts: false,
          includeChirality: false,
          nConformers: 3,
        },
      );
    });
    // add the fixed-width and the 3D family: the estimate re-fires
    await userEvent.click(screen.getByRole("checkbox", { name: "maccs" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "shape_3d" }));
    const conformerInput = screen.getByRole("spinbutton", { name: "3D conformers per molecule (1–10)" });
    await userEvent.clear(conformerInput);
    await userEvent.type(conformerInput, "5");
    await waitFor(() => {
      expect(chemistryMocks.featureFramesEstimate).toHaveBeenCalledWith(
        ["ecfp", "maccs", "shape_3d"],
        128,
        {
          morganRadius: 2,
          morganBits: 2048,
          asCounts: false,
          includeChirality: false,
          nConformers: 5,
        },
      );
    });

    // the estimate block: the total plan, the per-family widths with
    // the family-aware control schema, the fixed-width honesty, the
    // EXPENSIVE 3D cost class
    const estimate = await screen.findByTestId("ff-estimate");
    expect(estimate).toHaveTextContent(/plan for 128 rows: 2224 feature columns/);
    expect(estimate).toHaveTextContent(/2\.2 MB frame estimate/);
    expect(estimate).toHaveTextContent(
      /knobs: as_counts, include_chirality, morgan_bits, morgan_radius/,
    );
    expect(estimate).toHaveTextContent(
      "maccs: 167 columns (fixed width — no knob)",
    );
    expect(estimate).toHaveTextContent(
      /shape_3d: 9 columns \(knobs: n_conformers\) — EXPENSIVE per molecule/,
    );

    await userEvent.clear(conformerInput);
    await userEvent.type(conformerInput, "11");
    expect(screen.getByRole("button", { name: "Register as derived dataset" })).toBeDisabled();
    expect(await screen.findByRole("alert")).toHaveTextContent("3D conformers must be an integer from 1 to 10.");
    await userEvent.clear(conformerInput);
    await userEvent.type(conformerInput, "5");

    // the honest degradation: a failing estimate degrades to the
    // note, never blocks the card
    chemistryMocks.featureFramesEstimate.mockRejectedValueOnce(
      new Error("network down"),
    );
    await userEvent.click(screen.getByRole("checkbox", { name: "erg" }));
    expect(
      await screen.findByTestId("ff-estimate-error"),
    ).toHaveTextContent(/estimate unavailable: network down/);
    // the register action stays enabled — the lane itself is intact
    expect(
      screen.getByRole("button", { name: "Register as derived dataset" }),
    ).toBeEnabled();
  });

  it("gates the run honestly: no selected dataset or column — no request", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    datasetsMocks.view.mockResolvedValue(DATASET);
    datasetsMocks.preview.mockResolvedValue(FRAME);
    await renderAtStage("Descriptor / Fingerprint Generation");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    // before a selection the register action is inert
    const registerButton = screen.getByRole("button", {
      name: "Register as derived dataset",
    });
    expect(registerButton).toBeDisabled();
    expect(chemistryMocks.registerFrames).not.toHaveBeenCalled();
  });
});

// --------------------------------------- part23 §2.1: the compute-lane additions

describe("the part23 §2.1 compute-lane additions", () => {
  /** A COMPLETED job snapshot the JobRunCard relays immediately. */
  const completedView = (operation: string) => ({
    view: {
      state: "COMPLETED",
      operation,
      progress: 100,
      stage: "done",
      error: null,
      result_ready: true,
    },
  });

  it("(a) direct-SMILES mode posts the parsed lines (empty lines ignored) and renders the preview", async () => {
    jobState.snapshots["job-direct-desc"] = completedView("chemistry.descriptors");
    chemistryMocks.descriptors.mockResolvedValueOnce({
      mode: "job",
      job: { job_id: "job-direct-desc" },
    });
    jobsMocks.result.mockResolvedValueOnce({
      result: {
        shape: [2, 2],
        columns: ["SMILES", "MolWt"],
        rows: [["CCO", 46.07], ["CCC", 44.1]],
        index: ["0", "1"],
        rejected: [],
      },
    });

    await renderAtStage("Descriptor / Fingerprint Generation");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalledTimes(1);
    });

    // the source toggle: dataset column -> direct SMILES input (no
    // dataset, no pull — the textarea alone arms the compute buttons)
    await userEvent.selectOptions(
      screen.getByLabelText(en.datasetsDescriptorGeneration.smilesSourceLabel),
      "direct",
    );
    const textarea = screen.getByLabelText(en.datasetsDescriptorGeneration.directInputLabel);
    // one SMILES per line with empty lines between/after — ignored
    await userEvent.type(textarea, "CCO{enter}{enter}CCC{enter}");
    expect(await screen.findByText(/2 SMILES parsed/)).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsDescriptorGeneration.computeDescriptorsButton }),
    );

    // the request carries EXACTLY the parsed non-empty lines
    await waitFor(() => {
      expect(chemistryMocks.descriptors).toHaveBeenCalledWith(["CCO", "CCC"], {
        descriptorSet: "morgan",
        mode: "job",
      });
    });
    // the completed job's frame preview renders (the real payload cells)
    expect(
      await screen.findByText(/2 molecules × 2 descriptor columns/),
    ).toBeInTheDocument();
    expect(screen.getByText("46.0700")).toBeInTheDocument();
  });

  it("the direct lane's honest bounds — an empty list or a list over the engines' 500 cap never posts", async () => {
    await renderAtStage("Descriptor / Fingerprint Generation");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });
    await userEvent.selectOptions(
      screen.getByLabelText(en.datasetsDescriptorGeneration.smilesSourceLabel),
      "direct",
    );

    // an empty textarea: the honest error, no request
    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsDescriptorGeneration.computeDescriptorsButton }),
    );
    expect(
      await screen.findByText(/Enter at least one SMILES/),
    ).toBeInTheDocument();
    expect(chemistryMocks.descriptors).not.toHaveBeenCalled();

    // 501 lines: the over-cap verdict renders and the button disarms.
    // (One bulk change event, not 1000+ keystrokes — the textarea's
    // onChange sees the same value either way, and the keystroke lane
    // is already covered by the tests above.)
    const textarea = screen.getByLabelText(en.datasetsDescriptorGeneration.directInputLabel);
    fireEvent.change(textarea, {
      target: { value: "C\n".repeat(501) },
    });
    expect(
      await screen.findByText(/over the engines' 500-line cap/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.datasetsDescriptorGeneration.computeDescriptorsButton }),
    ).toBeDisabled();
    expect(chemistryMocks.descriptors).not.toHaveBeenCalled();
  });

  it("(b) the per-row rejects render with the input and the reason after a fingerprint compute — and the invalid count is the true one", async () => {
    jobState.snapshots["job-direct-fp"] = completedView("chemistry.fingerprints");
    chemistryMocks.fingerprints.mockResolvedValueOnce({
      mode: "job",
      job: { job_id: "job-direct-fp" },
    });
    jobsMocks.result.mockResolvedValueOnce({
      result: {
        shape: [1, 512],
        dtype: "uint8",
        invalid_indices: [1],
        rejected: [
          { row: 1, input: "not-a-molecule", reason: "unparseable" },
        ],
        matrix: [[1, 0, 1, 0]],
      },
    });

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
      "CCO{enter}not-a-molecule",
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsDescriptorGeneration.generateFingerprintsButton }),
    );

    await waitFor(() => {
      expect(chemistryMocks.fingerprints).toHaveBeenCalledWith(
        ["CCO", "not-a-molecule"],
        {
          kind: "morgan",
          radius: 2,
          nBits: 2048,
          asCounts: false,
          includeChirality: false,
          mode: "job",
        },
      );
    });
    // the true invalid count (the engine's complement set)
    expect(
      await screen.findByText(/1 × 512 matrix · uint8 · 1 invalid SMILES/),
    ).toBeInTheDocument();
    // the register lane's own honest table, mirrored below the result:
    // the offending input AND its reason, never a silent drop
    expect(screen.getByText("not-a-molecule")).toBeInTheDocument();
    expect(screen.getByText("unparseable")).toBeInTheDocument();
  });

  it("releases the prior descriptor job and relays the next fingerprint job", async () => {
    jobState.snapshots["job-sequential-desc"] = completedView("chemistry.descriptors");
    jobState.snapshots["job-sequential-fp"] = completedView("chemistry.fingerprints");
    chemistryMocks.descriptors.mockResolvedValueOnce({
      mode: "job",
      job: { job_id: "job-sequential-desc" },
    });
    chemistryMocks.fingerprints.mockResolvedValueOnce({
      mode: "job",
      job: { job_id: "job-sequential-fp" },
    });
    jobsMocks.result
      .mockResolvedValueOnce({
        result: {
          shape: [2, 2],
          columns: ["SMILES", "MolWt"],
          rows: [["CCO", 46.069], ["CCC", 44.095]],
          index: ["0", "2"],
          rejected: [
            { row: 1, input: "not-a-smiles", reason: "unparseable" },
          ],
        },
      })
      .mockResolvedValueOnce({
        result: {
          shape: [2, 2048],
          dtype: "uint8",
          invalid_indices: [1],
          rejected: [
            { row: 1, input: "not-a-smiles", reason: "unparseable" },
          ],
          matrix: [
            Array.from({ length: 2048 }, (_, index) => index % 2),
            Array.from({ length: 2048 }, (_, index) => (index + 1) % 2),
          ],
        },
      });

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
      "CCO{enter}not-a-smiles{enter}CCC",
    );

    await userEvent.click(
      screen.getByRole("button", {
        name: en.datasetsDescriptorGeneration.computeDescriptorsButton,
      }),
    );
    expect(
      await screen.findByText(/2 molecules × 2 descriptor columns/),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(jobsMocks.result).toHaveBeenCalledWith("job-sequential-desc");
    });

    await userEvent.click(
      screen.getByRole("button", {
        name: en.datasetsDescriptorGeneration.generateFingerprintsButton,
      }),
    );
    await waitFor(() => {
      expect(chemistryMocks.fingerprints).toHaveBeenCalledWith(
        ["CCO", "not-a-smiles", "CCC"],
        {
          kind: "morgan",
          radius: 2,
          nBits: 2048,
          asCounts: false,
          includeChirality: false,
          mode: "job",
        },
      );
    });

    expect(
      await screen.findByText(/2 × 2048 matrix · uint8 · 1 invalid SMILES/),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(jobsMocks.result).toHaveBeenNthCalledWith(
        2,
        "job-sequential-fp",
      );
    });
    expect(screen.getByText("not-a-smiles")).toBeInTheDocument();
    expect(screen.getByText("unparseable")).toBeInTheDocument();
  });

  it("(c) the missing-value statistics — null cells (NaN included), columns-with-missing, the worst columns", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    datasetsMocks.view.mockResolvedValue(DATASET);
    datasetsMocks.preview.mockResolvedValue(FRAME);
    datasetsMocks.column.mockResolvedValue({
      column: "smiles",
      dtype: "object",
      n_rows: 3,
      returned: 3,
      truncated: false,
      values: ["CCO", "CCC", "CCN"],
    });
    jobState.snapshots["job-miss"] = completedView("chemistry.descriptors");
    chemistryMocks.descriptors.mockResolvedValueOnce({
      mode: "job",
      job: { job_id: "job-miss" },
    });
    // MolWt misses row 2 (null); LogP misses rows 0 (null) and 1 (NaN —
    // the frame's own missing spelling); SMILES misses nothing
    jobsMocks.result.mockResolvedValueOnce({
      result: {
        shape: [3, 3],
        columns: ["SMILES", "MolWt", "LogP"],
        rows: [
          ["CCO", 46.07, null],
          ["CCC", 44.1, Number.NaN],
          ["CCN", null, 0.5],
        ],
        index: ["0", "1", "2"],
        rejected: [],
      },
    });

    await renderAtStage("Inspect");
    await userEvent.click(await screen.findByText("solubility.csv"));
    await gotoStage("Descriptor / Fingerprint Generation");
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
    });

    // the column-mode lane (unchanged): pull, then compute
    await userEvent.click(screen.getByRole("button", { name: en.datasetsDescriptorGeneration.pullButton }));
    await waitFor(() => {
      expect(datasetsMocks.column).toHaveBeenCalledWith("ds-1", "smiles");
    });
    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsDescriptorGeneration.computeDescriptorsButton }),
    );
    await waitFor(() => {
      expect(chemistryMocks.descriptors).toHaveBeenCalledWith(
        ["CCO", "CCC", "CCN"],
        { descriptorSet: "morgan", mode: "job" },
      );
    });

    // the labeled summary over the previewed rows + the worst columns
    expect(
      await screen.findByText(/Missing-value statistics — over the 3 previewed rows/),
    ).toBeInTheDocument();
    expect(screen.getByText(/3 null cells/)).toBeInTheDocument();
    expect(
      screen.getByText(/2 of 3 columns carry missing values/),
    ).toBeInTheDocument();
    expect(screen.getByText("LogP: 2")).toBeInTheDocument();
    expect(screen.getByText("MolWt: 1")).toBeInTheDocument();
  });

  it("(d) the configuration preview reflects the current selection next to the compute buttons", async () => {
    await renderAtStage("Descriptor / Fingerprint Generation");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });
    await userEvent.selectOptions(
      screen.getByLabelText(en.datasetsDescriptorGeneration.smilesSourceLabel),
      "direct",
    );

    // the honest defaults
    expect(screen.getByText("Descriptor set: morgan")).toBeInTheDocument();
    expect(
      screen.getByText("Morgan · radius 2 · 2048 bits · counts off"),
    ).toBeInTheDocument();

    // the descriptor lane's preview follows the set
    await userEvent.selectOptions(
      screen.getByLabelText(en.datasetsDescriptorGeneration.descriptorSetLabel),
      "rdkit_all",
    );
    expect(screen.getByText("Descriptor set: rdkit_all")).toBeInTheDocument();

    // the fingerprint lane's preview follows the knobs — part23
    // Stage D §6.3: the bits field is the shared SuggestedValueInput
    // (the old preset select + custom lane collapsed into one
    // editable field with a suggestion list)
    await userEvent.click(
      screen.getByRole("button", {
        name: "Fingerprint bits: show suggested values",
      }),
    );
    const bitsList = screen.getByRole("listbox", {
      name: "Fingerprint bits suggested values",
    });
    await userEvent.click(within(bitsList).getByRole("option", { name: "1024" }));
    expect(
      screen.getByText("Morgan · radius 2 · 1024 bits · counts off"),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText(/count representation/));
    expect(
      screen.getByText("Morgan · radius 2 · 1024 bits · counts on"),
    ).toBeInTheDocument();
  });

  it("(e) the bits field rejects out-of-range values honestly — an invalid width never reaches a request", async () => {
    await renderAtStage("Descriptor / Fingerprint Generation");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });
    await userEvent.selectOptions(
      screen.getByLabelText(en.datasetsDescriptorGeneration.smilesSourceLabel),
      "direct",
    );

    const bits = screen.getByLabelText("Fingerprint bits");
    const generate = screen.getByRole("button", {
      name: en.datasetsDescriptorGeneration.generateFingerprintsButton,
    });

    // below the API's floor of 33 — the shared component's honest
    // alert, and the action stays disabled
    await userEvent.clear(bits);
    await userEvent.type(bits, "16");
    expect(
      await screen.findByText(/below the valid range \(minimum 33\)/),
    ).toBeInTheDocument();
    expect(generate).toBeDisabled();

    // above the API's ceiling of 16384
    await userEvent.clear(bits);
    await userEvent.type(bits, "20000");
    expect(
      await screen.findByText(/above the valid range \(maximum 16384\)/),
    ).toBeInTheDocument();
    expect(generate).toBeDisabled();

    // a valid width re-arms the action and rides the preview — the
    // full 33..16384 range is typeable, never a preset-only field
    await userEvent.clear(bits);
    await userEvent.type(bits, "8192");
    expect(
      screen.getByText("Morgan · radius 2 · 8192 bits · counts off"),
    ).toBeInTheDocument();
    expect(generate).toBeEnabled();
    expect(chemistryMocks.fingerprints).not.toHaveBeenCalled();
  });

  it("(f) the export button registers the computed frame through the table-export service, then downloads it digest-verified", async () => {
    jobState.snapshots["job-export"] = completedView("chemistry.descriptors");
    chemistryMocks.descriptors.mockResolvedValueOnce({
      mode: "job",
      job: { job_id: "job-export" },
    });
    jobsMocks.result.mockResolvedValueOnce({
      result: {
        shape: [2, 2],
        columns: ["SMILES", "MolWt"],
        rows: [["CCO", 46.07], ["CCC", 44.1]],
        index: ["0", "1"],
        rejected: [],
      },
    });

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
      "CCO{enter}CCC",
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsDescriptorGeneration.computeDescriptorsButton }),
    );
    expect(
      await screen.findByText(/2 molecules × 2 descriptor columns/),
    ).toBeInTheDocument();

    // the computed frame registers through the rows-based
    // table-export service — the payload carries the real frame rows
    vi.mocked(api.post).mockClear();
    vi.mocked(api.post).mockResolvedValueOnce({
      artifact: {
        artifact_id: "art-77",
        filename: "descriptors.csv",
        size_bytes: 96,
        sha256: "a".repeat(64),
      },
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Export computed frame" }),
    );
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith("/api/v1/visualization/table", {
        rows: [
          { SMILES: "CCO", MolWt: 46.07 },
          { SMILES: "CCC", MolWt: 44.1 },
        ],
        format: "csv",
        filename: "descriptors",
      });
    });

    // the registered artifact's identity renders (stage 8's own line)
    expect(await screen.findByText(/artifact art-77/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Download descriptors\.csv/ }),
    ).toBeInTheDocument();

    // the digest-verified download rides the same lane as stage 8's
    artifactsMocks.download.mockResolvedValueOnce({
      blob: new Blob(["descriptors"], { type: "text/csv" }),
      filename: "descriptors.csv",
      sha256: "a".repeat(64),
      actual_sha256: "a".repeat(64),
      digest_verified: true,
    });
    URL.createObjectURL = vi.fn(() => "blob:descriptors");
    URL.revokeObjectURL = vi.fn();
    await userEvent.click(
      screen.getByRole("button", { name: /Download descriptors\.csv/ }),
    );
    expect(await screen.findByText(/digest verified/)).toBeInTheDocument();
    expect(artifactsMocks.download).toHaveBeenCalledWith("art-77");
  });
});

// ---------------------------------- part23 §5.1: the workflow's own scientific plots

/**
 * part23 phase 5.1 — the Datasets workflow draws its own scientific
 * plots (the audit's weakest-owner finding), each chart asserted over
 * its ACTUAL trace data (the SensitivityTornado convention), never a
 * smoke render:
 *
 *   the inline histogram  — stage 7 renders the stat answer's own
 *                           `centers`/`counts` bins as one bar trace
 *                           (the same bars the backend figure drew),
 *                           the deferral note gone, the artifact
 *                           registration kept;
 *   the honest empty      — a stat answer without plottable bins
 *                           renders the empty hint, never a fabricated
 *                           chart;
 *   the missing-value plot — one horizontal bar per column with
 *                           missing cells (customdata [column, missing,
 *                           total] + the hovertemplate), the stated
 *                           note when the frame carries none;
 *   the split diagnostics — the side sizes as bars + one grouped
 *                           trace per target-balance label (a side
 *                           without the label leaves an honest null);
 *   the chemistry figures — the lane relocated from the Visualization
 *                           workspace: the typed client rides the
 *                           route's own payload shape; the response
 *                           carries the artifact + meta only, so the
 *                           lane states that honestly and routes to
 *                           the digest-verified download.
 */
describe("part23 §5.1 — the workflow's own scientific plots", () => {
  /** A COMPLETED job snapshot the JobRunCard relays immediately. */
  const completedView = (operation: string) => ({
    view: {
      state: "COMPLETED",
      operation,
      progress: 100,
      stage: "done",
      error: null,
      result_ready: true,
    },
  });

  /** Select the one registered dataset (the flows below all need it). */
  async function selectDataset(user: ReturnType<typeof userEvent.setup>) {
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    datasetsMocks.view.mockResolvedValue(DATASET);
    datasetsMocks.preview.mockResolvedValue(FRAME);
    await renderAtStage("Inspect");
    await user.click(await screen.findByText("solubility.csv"));
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
    });
  }

  /** The chart stub with the given aria label (several may be mounted). */
  function chartByLabel(label: string): HTMLElement {
    const el = screen
      .getAllByTestId("plotly-stub")
      .find((node) => node.getAttribute("data-aria-label") === label);
    expect(el).toBeDefined();
    return el!;
  }

  const STAT_COLUMN = {
    column: "molwt",
    dtype: "float64",
    n_rows: 6,
    returned: 6,
    truncated: false,
    values: [10, 20, 30, 40, 50, 60],
  };

  it("stage 7 renders the histogram's backend-computed bins as an inline bar trace", async () => {
    const user = userEvent.setup();
    datasetsMocks.column.mockResolvedValue(STAT_COLUMN);
    vi.mocked(api.post).mockResolvedValueOnce({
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
      data: { values: [10, 20, 30, 40, 50, 60] },
    });
    await selectDataset(user);
    await gotoStage("Visualize");

    // the loader auto-picks the first feature column; the run posts the
    // pulled values verbatim
    expect(screen.getByLabelText(en.datasetsVisualize.numericColumnLabel)).toHaveValue("molwt");
    await user.click(screen.getByRole("button", { name: en.datasetsVisualize.computeButton }));
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith("/api/v1/visualization/stat", {
        kind: "histogram",
        values: [10, 20, 30, 40, 50, 60],
        bins: "auto",
        whis: 1.5,
        n_boot: 200,
        seed: 0,
        format: "PNG",
        with_artifact: true,
      });
    });

    // the inline chart: ONE bar trace over the answer's own bins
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
    // the artifact registration stays; the deferral note is gone
    expect(
      await screen.findByText(
        fmt2(en.datasetsVisualize.figureArtifactTemplate, "stat-histogram.png", "4096"),
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Visualization workspace row/)).toBeNull();
    // the digest-verified download routes to the registered figure
    expect(
      screen.getByRole("button", {
        name: fmt(en.datasetsVisualize.downloadTemplate, "stat-histogram.png"),
      }),
    ).toBeInTheDocument();
  });

  it("a stat answer without plottable bins renders the honest empty hint, never a fabricated chart", async () => {
    const user = userEvent.setup();
    datasetsMocks.column.mockResolvedValue(STAT_COLUMN);
    vi.mocked(api.post).mockResolvedValueOnce({
      kind: "histogram",
      n_points: 6,
      stats: { n: 6, mean: 35 },
      artifact: null,
      data: { values: [10, 20, 30, 40, 50, 60] },
    });
    await selectDataset(user);
    await gotoStage("Visualize");

    await user.click(screen.getByRole("button", { name: en.datasetsVisualize.computeButton }));
    const stub = await waitFor(() =>
      chartByLabel("the molwt histogram's backend-computed bins, inline"),
    );
    expect(stub.getAttribute("data-trace-count")).toBe("0");
    expect(stub.getAttribute("data-empty-hint")).toBe(
      "the stat answer carried no plottable bins — the registered figure artifact below is the rendering",
    );
  });

  it("the missing-value plot draws one horizontal bar per column with missing cells (customdata + hovertemplate)", async () => {
    const user = userEvent.setup();
    jobState.snapshots["job-miss-chart"] = completedView(
      "chemistry.descriptors",
    );
    datasetsMocks.column.mockResolvedValue({
      column: "smiles",
      dtype: "object",
      n_rows: 3,
      returned: 3,
      truncated: false,
      values: ["CCO", "CCC", "CCN"],
    });
    chemistryMocks.descriptors.mockResolvedValueOnce({
      mode: "job",
      job: { job_id: "job-miss-chart" },
    });
    // MolWt misses row 2; LogP misses rows 0 (null) and 1 (NaN)
    jobsMocks.result.mockResolvedValueOnce({
      result: {
        shape: [3, 3],
        columns: ["SMILES", "MolWt", "LogP"],
        rows: [
          ["CCO", 46.07, null],
          ["CCC", 44.1, Number.NaN],
          ["CCN", null, 0.5],
        ],
        index: ["0", "1", "2"],
        rejected: [],
      },
    });
    await selectDataset(user);
    await gotoStage("Descriptor / Fingerprint Generation");

    await user.click(screen.getByRole("button", { name: en.datasetsDescriptorGeneration.pullButton }));
    await user.click(
      screen.getByRole("button", { name: en.datasetsDescriptorGeneration.computeDescriptorsButton }),
    );
    await waitFor(() => {
      expect(jobsMocks.result).toHaveBeenCalledWith("job-miss-chart");
    });

    // the chart: ONE horizontal bar trace, worst column at the top
    // (plotly draws bottom-up, so the array is reversed)
    const stub = await waitFor(() =>
      chartByLabel("the 2 columns carrying missing cells, horizontal bars"),
    );
    expect(stub.getAttribute("data-trace-count")).toBe("1");
    expect(stub.getAttribute("data-trace-type")).toBe("bar");
    expect(stub.getAttribute("data-trace-orientation")).toBe("h");
    expect(JSON.parse(stub.getAttribute("data-trace-x") ?? "[]")).toEqual([
      [1, 2],
    ]);
    expect(JSON.parse(stub.getAttribute("data-trace-y") ?? "[]")).toEqual([
      ["MolWt", "LogP"],
    ]);
    expect(
      JSON.parse(stub.getAttribute("data-trace-customdata") ?? "[]"),
    ).toEqual([[["MolWt", 1, 3], ["LogP", 2, 3]]]);
  });

  it("a frame with no missing values states it — no blank, no fabricated bars", async () => {
    const user = userEvent.setup();
    jobState.snapshots["job-clean"] = completedView("chemistry.descriptors");
    datasetsMocks.column.mockResolvedValue({
      column: "smiles",
      dtype: "object",
      n_rows: 2,
      returned: 2,
      truncated: false,
      values: ["CCO", "CCC"],
    });
    chemistryMocks.descriptors.mockResolvedValueOnce({
      mode: "job",
      job: { job_id: "job-clean" },
    });
    jobsMocks.result.mockResolvedValueOnce({
      result: {
        shape: [2, 2],
        columns: ["SMILES", "MolWt"],
        rows: [["CCO", 46.07], ["CCC", 44.1]],
        index: ["0", "1"],
        rejected: [],
      },
    });
    await selectDataset(user);
    await gotoStage("Descriptor / Fingerprint Generation");

    await user.click(screen.getByRole("button", { name: en.datasetsDescriptorGeneration.pullButton }));
    await user.click(
      screen.getByRole("button", { name: en.datasetsDescriptorGeneration.computeDescriptorsButton }),
    );

    expect(
      await screen.findByText(/no missing values detected — nothing to plot/),
    ).toBeInTheDocument();
    // no chart stub carries the missing-value aria label (queryAll —
    // a page with no chart at all is the honest expectation here)
    expect(
      screen
        .queryAllByTestId("plotly-stub")
        .filter((node) =>
          (node.getAttribute("data-aria-label") ?? "").includes(
            "missing cells",
          ),
        ),
    ).toHaveLength(0);
  });

  it("the split diagnostics chart draws the side sizes + one grouped trace per target-balance label", async () => {
    const user = userEvent.setup();
    datasetsMocks.split.mockResolvedValueOnce({
      target: "solubility",
      stratified: true,
      random_state: 42,
      strategy: null,
      smiles_column: null,
      group_column: null,
      group_census: null,
      sides: {
        train: {
          rows: 96,
          columns: ["smiles", "solubility"],
          target_balance: { high: 70, low: 26 },
          preview: FRAME,
        },
        test: {
          rows: 32,
          columns: ["smiles", "solubility"],
          target_balance: { high: 24 },
          preview: FRAME,
        },
      },
      n_rows: 128,
    });
    await selectDataset(user);
    await gotoStage("Split / Leakage Audit");

    await user.click(screen.getByRole("button", { name: en.datasetsSplitLeakageAudit.splitButton }));
    await waitFor(() => {
      expect(datasetsMocks.split).toHaveBeenCalledTimes(1);
    });

    // three bar traces: the rows + one per balance label (sorted); the
    // test side lacks "low", so its bar is an honest null, never a zero
    const stub = await waitFor(() =>
      chartByLabel("the split's side sizes in rows: train, test"),
    );
    expect(stub.getAttribute("data-trace-count")).toBe("3");
    expect(stub.getAttribute("data-trace-type")).toBe("bar");
    expect(JSON.parse(stub.getAttribute("data-trace-names") ?? "[]")).toEqual([
      "rows",
      "high",
      "low",
    ]);
    expect(JSON.parse(stub.getAttribute("data-trace-x") ?? "[]")).toEqual([
      ["train", "test"],
      ["train", "test"],
      ["train", "test"],
    ]);
    expect(JSON.parse(stub.getAttribute("data-trace-y") ?? "[]")).toEqual([
      [96, 32],
      [70, 24],
      [26, null],
    ]);
  });

  it("the similarity-heatmap generate rides the typed client with the route's own payload shape", async () => {
    const user = userEvent.setup();
    vizMocks.chem.mockResolvedValueOnce({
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
    });
    await selectDataset(user);
    await gotoStage("Visualize");

    await user.click(
      screen.getByRole("button", { name: "similarity-heatmap" }),
    );
    // the lane defaults to the selected dataset, and the smiles
    // column carries the loader's own guess (never re-typed)
    expect(screen.getByLabelText("registered dataset")).toHaveValue("ds-1");
    expect(
      screen.getByLabelText(/smiles column \(similarity-heatmap\)/),
    ).toHaveValue("smiles");
    await user.click(
      screen.getByRole("button", { name: en.datasetsVisualize.chemRenderButton }),
    );

    await waitFor(() => {
      expect(vizMocks.chem).toHaveBeenCalledTimes(1);
    });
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

    // the honest answer: the meta + the artifact route (the response
    // carries no inline arrays — never a fabricated preview)
    expect(
      await screen.findByText(/similarity-heatmap — dataset ds-1/),
    ).toBeInTheDocument();
    expect(screen.getByText(/8 valid molecules/)).toBeInTheDocument();
    expect(
      screen.getByText(
        /the route answered with the registered figure artifact — no inline arrays ride the response/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: fmt(en.datasetsVisualize.downloadTemplate, "chem-similarity-heatmap.png"),
      }),
    ).toBeInTheDocument();
    expect(
      screen
        .queryAllByTestId("plotly-stub")
        .filter((node) =>
          (node.getAttribute("data-aria-label") ?? "").includes(
            "similarity",
          ),
        ),
    ).toHaveLength(0);

    // the digest-verified download rides the artifact registry lane
    artifactsMocks.download.mockResolvedValueOnce({
      blob: new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], { type: "image/png" }),
      filename: "chem-similarity-heatmap.png",
      sha256: "d".repeat(64),
      actual_sha256: "d".repeat(64),
      digest_verified: true,
    });
    URL.createObjectURL = vi.fn(() => "blob:chem");
    URL.revokeObjectURL = vi.fn();
    await user.click(
      screen.getByRole("button", {
        name: fmt(en.datasetsVisualize.downloadTemplate, "chem-similarity-heatmap.png"),
      }),
    );
    expect(await screen.findByText(/digest verified/)).toBeInTheDocument();
    expect(artifactsMocks.download).toHaveBeenCalledWith("art-chem-1");
  });

  it("the descriptor-distributions kind carries the optional columns subset and states the artifact honestly", async () => {
    const user = userEvent.setup();
    vizMocks.chem.mockResolvedValueOnce({
      artifact: {
        artifact_id: "art-chem-2",
        kind: "figure",
        filename: "chem-descriptor-distributions.png",
        content_type: "image/png",
        size_bytes: 12288,
        sha256: "e".repeat(64),
      },
      kind: "descriptor-distributions",
      dataset_id: "ds-1",
      n_valid_molecules: null,
      molecule_cap: null,
      dataset_a: null,
      dataset_b: null,
      id_column: null,
      pool_size: null,
    });
    await selectDataset(user);
    await gotoStage("Visualize");

    // the default kind is descriptor-distributions
    await user.type(
      screen.getByLabelText(/columns \(comma separated, optional\)/),
      "MolWt, LogP",
    );
    await user.click(
      screen.getByRole("button", { name: en.datasetsVisualize.chemRenderButton }),
    );

    await waitFor(() => {
      expect(vizMocks.chem).toHaveBeenCalledTimes(1);
    });
    expect(vizMocks.chem.mock.calls[0]![0]).toEqual({
      kind: "descriptor-distributions",
      datasetId: "ds-1",
      columns: ["MolWt", "LogP"],
      smilesColumn: null,
      bins: 25,
      maxColumns: 9,
      annotate: null,
      datasetBId: null,
      idColumn: null,
      format: "PNG",
      dpi: 150,
    });
    // the descriptor-specific honest note: no distribution arrays ride
    // the response, so the histograms ARE the artifact
    expect(
      await screen.findByText(
        /no distribution arrays ride the response, so there is nothing to plot inline/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: fmt(en.datasetsVisualize.downloadTemplate, "chem-descriptor-distributions.png"),
      }),
    ).toBeInTheDocument();
  });

  it("the table-comparison kind carries the second dataset + id column", async () => {
    const user = userEvent.setup();
    vizMocks.chem.mockResolvedValueOnce({
      artifact: {
        artifact_id: "art-chem-3",
        kind: "figure",
        filename: "chem-table-comparison.png",
        content_type: "image/png",
        size_bytes: 20480,
        sha256: "b".repeat(64),
      },
      kind: "table-comparison",
      dataset_id: "ds-1",
      n_valid_molecules: null,
      molecule_cap: null,
      dataset_a: "ds-1",
      dataset_b: "ds-1",
      id_column: "mol_id",
      pool_size: null,
    });
    await selectDataset(user);
    await gotoStage("Visualize");

    await user.click(screen.getByRole("button", { name: "table-comparison" }));
    await user.selectOptions(screen.getByLabelText("second dataset"), "ds-1");
    await user.type(screen.getByLabelText(/id column \(both tables\)/), "mol_id");
    await user.click(
      screen.getByRole("button", { name: en.datasetsVisualize.chemRenderButton }),
    );

    await waitFor(() => {
      expect(vizMocks.chem).toHaveBeenCalledTimes(1);
    });
    const payload = vizMocks.chem.mock.calls[0]![0];
    expect(payload.kind).toBe("table-comparison");
    expect(payload.datasetId).toBe("ds-1");
    expect(payload.datasetBId).toBe("ds-1");
    expect(payload.idColumn).toBe("mol_id");
    expect(
      await screen.findByText(/vs ds-1 on mol_id/),
    ).toBeInTheDocument();
  });

  it("the chem lane without a dataset is the pre-flight's own labeled error, never a request", async () => {
    const user = userEvent.setup();
    // no dataset selected — the lane's dataset select stays empty
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    await renderAtStage("Inspect");
    await screen.findByText("solubility.csv");
    await gotoStage("Visualize");

    await user.click(
      screen.getByRole("button", { name: en.datasetsVisualize.chemRenderButton }),
    );
    expect(
      await screen.findByText(
        /chemistry figures: pick a registered dataset first/,
      ),
    ).toBeInTheDocument();
    expect(vizMocks.chem).not.toHaveBeenCalled();
  });

  it("exposes the dataset matrix and ROI tools inside the Datasets Visualize stage", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    await renderAtStage("Inspect");
    await screen.findByText("solubility.csv");
    await gotoStage("Visualize");

    expect(
      screen.getByRole("heading", { name: "Dataset matrix tools" }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("heading", {
        name: "Image Lab — matrix explorer and ROI",
      }),
    ).toHaveLength(1);
    expect(
      screen.getAllByRole("region", { name: "Matrix heatmap explorer" }),
    ).toHaveLength(1);
    // The freeform matrix emits a stage result: both Plotly figures and
    // ROI rows must reach the shared workflow download surface.
    expect(
      await screen.findByRole("heading", { name: "Visualization — Dataset visualization" }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getAllByTestId("plotly-stub").length).toBeGreaterThanOrEqual(2);
    });
  });
});


describe("Image Lab ownership — registered-dataset visualization", () => {
  it("builds a bounded matrix from the selected dataset and publishes it to the Datasets result/download stage", async () => {
    const user = userEvent.setup();
    const matrixDataset: DatasetView = {
      ...DATASET,
      columns: ["smiles", "sample_id", "cell_line_a", "cell_line_b"],
      target: "cell_line_a",
      n_features: 2,
      feature_names: ["cell_line_a", "cell_line_b"],
      categorical_columns: ["smiles", "sample_id"],
    };
    datasetsMocks.list.mockResolvedValue({ datasets: [matrixDataset] });
    datasetsMocks.view.mockResolvedValue(matrixDataset);
    datasetsMocks.preview.mockResolvedValue({
      ...FRAME,
      columns: matrixDataset.columns,
    });
    vi.mocked(api.post).mockResolvedValueOnce({
      dataset_id: "ds-1",
      dataset_name: "solubility.csv",
      columns: ["cell_line_a", "cell_line_b"],
      row_labels: ["compound-01", "compound-02"],
      matrix: [[1, 2], [2, null]],
      source_rows: 2,
      n_rows: 2,
      n_columns: 2,
      missing_cells: 1,
      truncated: false,
      standardization: "none",
      notes: [],
      source_immutable: true,
    });

    await renderAtStage("Inspect");
    await user.click(await screen.findByText("solubility.csv"));
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
    });
    await gotoStage("Visualize");

    await user.click(screen.getByLabelText("cell_line_a"));
    await user.click(screen.getByLabelText("cell_line_b"));
    await user.click(screen.getByRole("button", { name: "Build matrix" }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith("/api/v1/visualization/matrix", {
        dataset_id: "ds-1",
        columns: ["cell_line_a", "cell_line_b"],
        row_label: null,
        row_limit: 200,
        standardize: false,
      });
    });
    await waitFor(() => {
      expect(
        screen.getAllByTestId("plotly-stub").some(
          (node) => node.getAttribute("data-aria-label") ===
            "Image Lab numeric dataset heatmap; click a cell to inspect its value",
        ),
      ).toBe(true);
      expect(
        screen.getByRole("heading", { name: "Visualization — Dataset visualization" }),
      ).toBeInTheDocument();
    });
  });
});
