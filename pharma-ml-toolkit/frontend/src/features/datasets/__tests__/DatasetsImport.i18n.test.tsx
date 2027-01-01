import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./dsStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/services/api/client";
import type { DatasetView, FramePreview } from "@/services/datasets/client";

/**
 * part27 Phase 6 (flight 13 — the Datasets page-body's Import stage
 * lane, the FIRST of the nine workflow pages' bodies) — the Import
 * stage plus the page's shared upload-flow machinery rides the live
 * locale: the §11.1 orientation prose, the upload card's labels,
 * placeholders and the engine parse note, the JobRunCard chrome
 * (Tracking / Cancel / the progress template / the queued fallback /
 * the upload result label), the ErrorBanner prefix, and the
 * PreviewTable footer. The English values are byte-identical to the
 * page's pre-flight literals; every VALUE stays machine — the
 * accept-suffix list, the job states, the operations, the progress
 * numbers, the backend stage words, the row counts, the typed
 * ApiError messages — so only the chrome localizes.
 *
 * Services are mocked at the network boundary only; the page, its
 * subcomponents, their state machines, and the DOM are the real
 * ones.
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

import { en, fa, fmt2 } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

beforeEach(() => {
  jobState.snapshots = {};
  jobState.cancels = [];
  jobState.refreshes = [];
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [] });
  datasetsMocks.upload.mockReset();
  datasetsMocks.view.mockReset();
  datasetsMocks.preview.mockReset();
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

describe("the Import stage lane under the live locale (phase 6 flight 13)", () => {
  it("renders the Import card chrome from the dictionary with the machine accept list", async () => {
    await renderAtStage("Import");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    // the chrome rides the dictionary (the English values are the
    // pre-flight literals verbatim)
    expect(screen.getByText(en.datasetsImport.fileLabel)).toBeInTheDocument();
    expect(screen.getByText(en.datasetsImport.targetLabel)).toBeInTheDocument();
    expect(screen.getByText(en.datasetsImport.taskLabel)).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(en.datasetsImport.targetPlaceholder),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(en.datasetsImport.taskPlaceholder),
    ).toBeInTheDocument();
    const uploadButton = screen.getByRole("button", {
      name: en.datasetsImport.uploadButton,
    });
    expect(uploadButton).toBeDisabled();
    // the engine parse note states the conversion path
    expect(screen.getByText(en.datasetsImport.parseNote)).toBeInTheDocument();
    // every VALUE stays machine: the accept suffix list is the
    // backend's own ingestion vocabulary, verbatim
    const fileInput = screen.getByLabelText(en.datasetsImport.fileLabel);
    expect(fileInput).toHaveAttribute(
      "accept",
      ".csv,.tsv,.txt,.xlsx,.xls,.xlsm,.sdf,.mol,.smi,.gz",
    );
  });

  it("renders the Overview orientation prose from the dictionary", async () => {
    await renderAtStage();
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });
    // the §11.1 orientation lane — the page's own caller-owned
    // statement — rides the live-locale dictionary
    expect(screen.getByText(en.datasetsImport.orientation)).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the Import chrome follows, the machine values stay", async () => {
    await renderAtStage("Import");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the chrome follows the live locale
    expect(screen.getByText(fa.datasetsImport.fileLabel)).toBeInTheDocument();
    expect(screen.getByText(fa.datasetsImport.targetLabel)).toBeInTheDocument();
    expect(screen.getByText(fa.datasetsImport.taskLabel)).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(fa.datasetsImport.targetPlaceholder),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(fa.datasetsImport.taskPlaceholder),
    ).toBeInTheDocument();
    // the English chrome is gone
    expect(
      screen.queryByText(en.datasetsImport.fileLabel),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByPlaceholderText(en.datasetsImport.targetPlaceholder),
    ).not.toBeInTheDocument();
    // the parse note rides the Persian with the Latin engine tokens
    const persianNote = screen.getByText(fa.datasetsImport.parseNote);
    expect(persianNote).toHaveTextContent("load_dataset");
    expect(persianNote).toHaveTextContent("sdf_to_table / smi_to_csv");
    // every VALUE stays machine: the accept suffix list survives the
    // switch untouched
    const fileInput = screen.getByLabelText(fa.datasetsImport.fileLabel);
    expect(fileInput).toHaveAttribute(
      "accept",
      ".csv,.tsv,.txt,.xlsx,.xls,.xlsm,.sdf,.mol,.smi,.gz",
    );
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("rides the JobRunCard chrome from the live dictionary with the machine job view", async () => {
    jobState.snapshots["job-77"] = {
      view: {
        state: "RUNNING",
        operation: "dataset_upload",
        progress: 45,
        stage: null,
        error: null,
        result_ready: false,
      },
    };
    await renderAtStage("Import");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    const fileInput = screen.getByLabelText(en.datasetsImport.fileLabel);
    await userEvent.upload(
      fileInput,
      new File(["smiles\nCCO\n"], "mini.csv", { type: "text/csv" }),
    );
    datasetsMocks.upload.mockResolvedValueOnce({
      mode: "job",
      job: { job_id: "job-77" },
    });
    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsImport.uploadButton }),
    );

    // the English chrome with the machine view values
    expect(await screen.findByText("RUNNING")).toBeInTheDocument();
    expect(
      screen.getByText(fmt2(en.datasetsImport.progressTemplate, "45", en.datasetsImport.queuedStage)),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/dataset_upload · the registered dataset view/),
    ).toBeInTheDocument();

    // the runtime switch: the card chrome follows while the machine
    // state, operation and progress number stay
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the machine state chip survives the switch verbatim
    expect(screen.getByText("RUNNING")).toBeInTheDocument();
    expect(
      screen.getByText(fmt2(fa.datasetsImport.progressTemplate, "45", fa.datasetsImport.queuedStage)),
    ).toBeInTheDocument();
    // the result label rides the dictionary at the upload site; the
    // operation stays machine
    expect(
      screen.getByText(/dataset_upload · /),
    ).toHaveTextContent(fa.datasetsImport.resultLabelUpload);
    // the machine progress number rides the Persian template
    expect(
      screen.getByText(fmt2(fa.datasetsImport.progressTemplate, "45", fa.datasetsImport.queuedStage)),
    ).toHaveTextContent("45");
  });

  it("rides the ErrorBanner prefix from the live dictionary with the machine error", async () => {
    await renderAtStage("Import");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    const fileInput = screen.getByLabelText(en.datasetsImport.fileLabel);
    await userEvent.upload(
      fileInput,
      new File(["bad"], "bad.csv", { type: "text/csv" }),
    );
    datasetsMocks.upload.mockRejectedValueOnce(
      new ApiError(422, "non-numeric target column"),
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsImport.uploadButton }),
    );

    // the English prefix with the machine ApiError message verbatim
    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain("Request failed:");
    expect(banner.textContent).toContain("API 422: non-numeric target column");

    // the switch re-renders the prefix from the live dictionary while
    // the machine error message stays verbatim (the r485 lesson: the
    // banner renders at request time, never a frozen closure)
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    const persianBanner = screen.getByRole("alert");
    expect(persianBanner.textContent).toContain(
      fa.datasetsImport.requestFailedPrefix,
    );
    expect(persianBanner.textContent).toContain("API 422: non-numeric target column");
    expect(persianBanner.textContent).not.toContain("Request failed:");
  });

  it("renders the PreviewTable footer through the live templates with the machine counts", async () => {
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    datasetsMocks.view.mockResolvedValue(DATASET);
    datasetsMocks.preview.mockResolvedValue(FRAME);
    await renderAtStage("Inspect");

    await userEvent.click(await screen.findByText("solubility.csv"));
    await waitFor(() => {
      expect(datasetsMocks.preview).toHaveBeenCalledWith("ds-1", 10);
    });

    // the English footer note with the machine row counts
    expect(
      screen.getByText(fmt2(en.datasetsImport.previewNoteTemplate, "10", "128")),
    ).toBeInTheDocument();

    // the runtime switch re-renders the footer from the LIVE
    // dictionary with the machine counts riding through
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    const persianFooter = screen.getByText(
      fmt2(fa.datasetsImport.previewNoteTemplate, "10", "128"),
    );
    expect(persianFooter).toBeInTheDocument();
    expect(
      screen.queryByText(fmt2(en.datasetsImport.previewNoteTemplate, "10", "128")),
    ).not.toBeInTheDocument();
    expect(persianFooter).toHaveTextContent("10");
    expect(persianFooter).toHaveTextContent("128");
  });
});

describe("the flight-13 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales", () => {
    expect(Object.keys(fa.datasetsImport).sort()).toEqual(
      Object.keys(en.datasetsImport).sort(),
    );
    // the English literals are the pre-flight literals (spot pins)
    expect(en.datasetsImport.fileLabel).toBe(
      "CSV / TSV / TXT / XLSX / SDF / MOL / SMI file",
    );
    expect(en.datasetsImport.targetPlaceholder).toBe("auto-detect");
    expect(en.datasetsImport.taskPlaceholder).toBe("inferred");
    expect(en.datasetsImport.uploadButton).toBe("Upload");
    expect(en.datasetsImport.uploading).toBe("Uploading…");
    expect(en.datasetsImport.requestFailedPrefix).toBe("Request failed:");
    expect(en.datasetsImport.trackingJob).toBe("Tracking job…");
    expect(en.datasetsImport.cancelJob).toBe("Cancel");
    expect(en.datasetsImport.queuedStage).toBe("queued");
    expect(en.datasetsImport.progressTemplate).toBe("{0}% · {1}");
    expect(en.datasetsImport.resultLabelUpload).toBe(
      "the registered dataset view",
    );
    expect(en.datasetsImport.parseNote).toContain("load_dataset");
    expect(en.datasetsImport.parseNote).toContain("sdf_to_table /");
    expect(en.datasetsImport.parseNote).toContain("smi_to_csv");
    expect(en.datasetsImport.parseNote).toContain("never silently dropped");
    expect(en.datasetsImport.previewNoteTemplate).toBe(
      "{0} of {1} rows shown — the backend keeps the authoritative frame; workflows reference the dataset ID.",
    );
  });

  it("keeps the Latin engine tokens and the placeholders through the Persian", () => {
    // the canonical Latin tokens stay Latin inside the Persian prose
    expect(fa.datasetsImport.parseNote).toContain("load_dataset");
    expect(fa.datasetsImport.parseNote).toContain("sdf_to_table");
    expect(fa.datasetsImport.parseNote).toContain("smi_to_csv");
    expect(fa.datasetsImport.parseNote).toContain(".sdf / .sdf.gz / .mol / .smi");
    expect(fa.datasetsImport.parseNote).toContain("SMILES");
    expect(fa.datasetsImport.fileLabel).toContain(
      "CSV / TSV / TXT / XLSX / SDF / MOL / SMI",
    );
    expect(fa.datasetsImport.orientation).toContain("API");
    // the placeholders survive verbatim in both locales
    const twoSlot = ["progressTemplate", "previewNoteTemplate"] as const;
    for (const locale of [en, fa]) {
      for (const key of twoSlot) {
        expect(locale.datasetsImport[key]).toMatch(/\{0\}/);
        expect(locale.datasetsImport[key]).toMatch(/\{1\}/);
      }
    }
    // the Persian is real Persian
    for (const key of [
      "orientation",
      "fileLabel",
      "targetLabel",
      "taskLabel",
      "uploadButton",
      "uploading",
      "parseNote",
      "resultLabelUpload",
      "trackingJob",
      "queuedStage",
      "requestFailedPrefix",
      "previewNoteTemplate",
    ] as const) {
      expect(fa.datasetsImport[key]).toMatch(/[\u0600-\u06FF]/);
    }
  });
});
