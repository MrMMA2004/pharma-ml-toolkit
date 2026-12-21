import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dsStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type {
  ArtifactView,
} from "@/services/artifacts/client";
import type { DatasetView, FramePreview } from "@/services/datasets/client";
import { en, fa, fmt } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r543 — the Datasets Export stage lane, the
 * thirty-rounds firing continuing, the workspace closing) — the Export
 * stage rides the live locale: the format label, the export pair with
 * its busy label, the download button template, and the artifact
 * line's three-slot template ride the ``datasetsExport`` branch while
 * every VALUE stays machine — the format options (CSV, TSV, XLSX),
 * the artifact id, the byte count, the sha256 digest prefix, the
 * filename, and the handler-composed digest statuses — so only the
 * chrome localizes.
 *
 * PROVENANCE: the ``datasetsExport`` branch (en + fa) and the page
 * ride were landed by the concurrent authoring session (flight 65);
 * this twin is the lane's verification layer, authored afterwards —
 * it never modified the ride. The English values are byte-identical
 * to the stage's pre-flight literals; the Persian is a real
 * translation with the machine tokens (sha256, digest) kept Latin
 * inside the Persian prose. Services are mocked at the network
 * boundary only; the page, its state machines, and the DOM are the
 * real ones.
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

// the export lane's own ride: the table-export route rides the raw
// typed client (api.post) — the network boundary for this stage
const apiMocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/services/api/client", async (importOriginal) => {
  // the real module keeps its types + the ApiError class the page
  // imports; only the networked api surface is mocked
  const actual = await importOriginal<typeof import("@/services/api/client")>();
  return { ...actual, api: apiMocks };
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

/** The backend's own registered-artifact answer (the machine payload). */
const ARTIFACT: ArtifactView = {
  artifact_id: "art-1",
  kind: "table",
  filename: "solubility.csv",
  content_type: "text/csv",
  size_bytes: 96,
  sha256: "a".repeat(64),
  created_at: "2026-11-21T00:00:00Z",
  meta: {},
  provenance: {},
  download_url: "/api/v1/artifacts/art-1/download",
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
  apiMocks.get.mockReset();
  apiMocks.post.mockReset();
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

describe("the Export stage lane under the live locale (r543)", () => {
  it("renders the export chrome from the dictionary with the honestly disabled idle state", async () => {
    await renderAtStage("Export");
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    // the chrome rides the dictionary (the English values are the
    // pre-flight literals verbatim); the label wraps the select
    expect(screen.getByText(en.datasetsExport.formatLabel)).toBeInTheDocument();
    const select = screen.getByLabelText(en.datasetsExport.formatLabel);
    expect(select).toHaveValue("csv");
    // the machine format vocabulary stays verbatim (never localized)
    expect(screen.getByRole("option", { name: "CSV" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "TSV" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "XLSX" })).toBeInTheDocument();
    // no dataset selected — the action stays honestly disabled
    const button = screen.getByRole("button", {
      name: en.datasetsExport.exportButton,
    });
    expect(button).toBeInTheDocument();
    expect(button).toBeDisabled();
    // idle: the busy label never renders un-armed
    expect(
      screen.queryByText(en.datasetsExport.exportingLabel),
    ).not.toBeInTheDocument();
    // no request yet — the lane never fires un-armed
    expect(apiMocks.post).not.toHaveBeenCalled();
    // no artifact chrome yet — nothing registered, nothing to download
    expect(screen.queryByText(/sha256/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Download/ }),
    ).not.toBeInTheDocument();
  });

  it("drives the export click: the request payload pin, the machine artifact line, the download button, and the format re-drive", async () => {
    apiMocks.post.mockResolvedValue({ artifact: ARTIFACT });
    await selectTheDataset();
    await gotoStage("Export");
    const button = screen.getByRole("button", {
      name: en.datasetsExport.exportButton,
    });
    await waitFor(() => {
      expect(button).toBeEnabled();
    });

    await userEvent.click(button);
    // the request rides the backend's own route vocabulary with the
    // machine payload (the registry id, the machine format)
    expect(apiMocks.post).toHaveBeenNthCalledWith(
      1,
      "/api/v1/artifacts/table",
      { dataset_id: "ds-1", format: "csv" },
    );

    // the registered artifact's identity renders through the
    // dictionary template with every VALUE machine: the id, the byte
    // count, the sha256 digest prefix, the frozen tail
    const line = await screen.findByText(/artifact art-1 · 96 bytes · sha256/);
    expect(line).toHaveTextContent("aaaaaaaaaaaaaaaa");
    expect(line).toHaveTextContent(
      "the download rides the token-header lane and verifies the served digest",
    );
    // the download button rides the template with the machine filename
    const download = screen.getByRole("button", {
      name: fmt(en.datasetsExport.downloadButtonTemplate, ARTIFACT.filename),
    });
    expect(download).toBeInTheDocument();

    // the format select re-drives the request: the machine format
    // vocabulary (xlsx) rides the second payload verbatim
    const select = screen.getByLabelText(en.datasetsExport.formatLabel);
    await userEvent.selectOptions(select, "xlsx");
    expect(select).toHaveValue("xlsx");
    await userEvent.click(button);
    expect(apiMocks.post).toHaveBeenNthCalledWith(
      2,
      "/api/v1/artifacts/table",
      { dataset_id: "ds-1", format: "xlsx" },
    );
  });

  it("drives the verified download: the digest status composes from the machine answer", async () => {
    apiMocks.post.mockResolvedValue({ artifact: ARTIFACT });
    await selectTheDataset();
    await gotoStage("Export");
    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsExport.exportButton }),
    );
    expect(
      await screen.findByText(/artifact art-1 · 96 bytes · sha256/),
    ).toBeInTheDocument();

    // the download rides the artifact registry lane (the §15
    // token-header raw lane), the digest verified locally
    artifactsMocks.download.mockResolvedValueOnce({
      blob: new Blob(["solubility"], { type: "text/csv" }),
      filename: "solubility.csv",
      sha256: "a".repeat(64),
      actual_sha256: "a".repeat(64),
      digest_verified: true,
    });
    URL.createObjectURL = vi.fn(() => "blob:export");
    URL.revokeObjectURL = vi.fn();
    await userEvent.click(
      screen.getByRole("button", {
        name: fmt(en.datasetsExport.downloadButtonTemplate, ARTIFACT.filename),
      }),
    );
    expect(artifactsMocks.download).toHaveBeenCalledWith("art-1");
    const verified = await screen.findByText(/digest verified/);
    expect(verified).toHaveTextContent("digest verified: aaaaaaaaaaaaaaaa…");

    // the honest null (an insecure context) keeps the machine status
    // verbatim — the route's promise was received either way
    artifactsMocks.download.mockResolvedValueOnce({
      blob: new Blob(["solubility"], { type: "text/csv" }),
      filename: "solubility.csv",
      sha256: "a".repeat(64),
      actual_sha256: null,
      digest_verified: null,
    });
    await userEvent.click(
      screen.getByRole("button", {
        name: fmt(en.datasetsExport.downloadButtonTemplate, ARTIFACT.filename),
      }),
    );
    await screen.findByText(/local digest unavailable/);
    expect(
      screen.getByText(/local digest unavailable/),
    ).toHaveTextContent(
      "downloaded; local digest unavailable (insecure context) — the route's X-Artifact-SHA256 was received",
    );
  });

  it("rides the busy label from the dictionary while the export runs", async () => {
    apiMocks.post.mockImplementation(() => new Promise(() => undefined));
    await selectTheDataset();
    await gotoStage("Export");
    const button = screen.getByRole("button", {
      name: en.datasetsExport.exportButton,
    });

    await userEvent.click(button);
    // the busy label rides the dictionary; the action disarms itself
    expect(
      screen.getByText(en.datasetsExport.exportingLabel),
    ).toBeInTheDocument();
    expect(button).toBeDisabled();
    // no artifact line yet — the machine payload has not landed
    expect(
      screen.queryByText(/artifact art-1/),
    ).not.toBeInTheDocument();
  });

  it("renders the machine error string verbatim through the shared error banner", async () => {
    apiMocks.post.mockRejectedValue(
      new Error("table export failed: registry offline"),
    );
    await selectTheDataset();
    await gotoStage("Export");
    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsExport.exportButton }),
    );

    // the backend's own error string stays machine, verbatim, behind
    // the localized prefix
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Request failed: table export failed: registry offline",
    );
    expect(
      screen.getByText("table export failed: registry offline"),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine artifact identity stays", async () => {
    apiMocks.post.mockResolvedValue({ artifact: ARTIFACT });
    await selectTheDataset();
    await gotoStage("Export");
    await userEvent.click(
      screen.getByRole("button", { name: en.datasetsExport.exportButton }),
    );
    await screen.findByText(/artifact art-1 · 96 bytes · sha256/);

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the chrome follows the live locale
    expect(screen.getByText(fa.datasetsExport.formatLabel)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.datasetsExport.exportButton }),
    ).toBeInTheDocument();
    // the download button rides the Persian template with the machine
    // filename verbatim
    expect(
      screen.getByRole("button", {
        name: fmt(fa.datasetsExport.downloadButtonTemplate, ARTIFACT.filename),
      }),
    ).toBeInTheDocument();
    // the artifact line rides the Persian template with every VALUE
    // machine (the Latin sha256 token stays Latin inside the Persian
    // prose)
    const line = screen.getByText(/آرتیفکت art-1 · 96 بایت · sha256/);
    expect(line).toHaveTextContent("aaaaaaaaaaaaaaaa");
    // the English chrome is gone
    expect(
      screen.queryByText(en.datasetsExport.formatLabel),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.datasetsExport.exportButton }),
    ).not.toBeInTheDocument();
    // the machine format vocabulary survives the switch verbatim
    expect(screen.getByRole("option", { name: "CSV" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "XLSX" })).toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the whole lane in Persian from the start: the format label, the request, the artifact line, the download", async () => {
    await selectTheDataset();
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    await gotoStage(fa.stageVocabulary.datasets.export.label);

    // the Persian format label rides the branch; the machine format
    // options stay Latin verbatim under the Persian chrome
    expect(screen.getByText(fa.datasetsExport.formatLabel)).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "CSV" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "XLSX" })).toBeInTheDocument();

    apiMocks.post.mockResolvedValue({ artifact: ARTIFACT });
    const button = screen.getByRole("button", {
      name: fa.datasetsExport.exportButton,
    });
    await userEvent.click(button);
    // the request still rides the machine route + payload vocabulary
    expect(apiMocks.post).toHaveBeenCalledWith("/api/v1/artifacts/table", {
      dataset_id: "ds-1",
      format: "csv",
    });

    // the Persian artifact line renders with the machine values; the
    // Latin machine tokens (sha256, digest) stay Latin inside the
    // Persian prose
    const line = await screen.findByText(/آرتیفکت art-1 · 96 بایت · sha256/);
    expect(line).toHaveTextContent("aaaaaaaaaaaaaaaa");
    expect(line.textContent).toContain("sha256");
    expect(line.textContent).toContain("digest");
    // the Persian download button with the machine filename
    expect(
      screen.getByRole("button", {
        name: fmt(fa.datasetsExport.downloadButtonTemplate, ARTIFACT.filename),
      }),
    ).toBeInTheDocument();
    // the English chrome never rendered in this drive
    expect(
      screen.queryByText(en.datasetsExport.formatLabel),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.datasetsExport.exportButton }),
    ).not.toBeInTheDocument();
  });
});

describe("the r543 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales", () => {
    expect(Object.keys(fa.datasetsExport).sort()).toEqual(
      Object.keys(en.datasetsExport).sort(),
    );
    expect(Object.keys(en.datasetsExport)).toHaveLength(5);
    // the frozen English anchors (the pre-flight literals verbatim)
    expect(en.datasetsExport.formatLabel).toBe("format");
    expect(en.datasetsExport.exportButton).toBe("Export the dataset");
    expect(en.datasetsExport.exportingLabel).toBe("Exporting…");
    expect(en.datasetsExport.downloadButtonTemplate).toBe("Download {0}");
    expect(en.datasetsExport.artifactLineTemplate).toBe(
      "artifact {0} · {1} bytes · sha256 {2}… — the download rides the token-header lane and verifies the served digest.",
    );
    // the machine tokens stay Latin inside the Persian prose: the
    // positional placeholders and the sha256/digest vocabulary
    expect(fa.datasetsExport.downloadButtonTemplate).toContain("{0}");
    expect(fa.datasetsExport.artifactLineTemplate).toContain("{0}");
    expect(fa.datasetsExport.artifactLineTemplate).toContain("{1}");
    expect(fa.datasetsExport.artifactLineTemplate).toContain("{2}");
    expect(fa.datasetsExport.artifactLineTemplate).toContain("sha256");
    expect(fa.datasetsExport.artifactLineTemplate).toContain("digest");
    // the Persian is real Persian (every value carries Arabic-script
    // characters)
    for (const key of Object.keys(fa.datasetsExport)) {
      expect(
        fa.datasetsExport[key as keyof typeof fa.datasetsExport],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian anchor pinned literally (the busy label)
    expect(fa.datasetsExport.exportingLabel).toBe("در حالِ برون‌بری…");
  });
});
