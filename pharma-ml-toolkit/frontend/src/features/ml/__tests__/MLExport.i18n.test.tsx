import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r528 — the ML page-body's export lane, the
 * thirty-rounds firing continuing) — the stage rides the live locale
 * through the new ``mlExport`` branch: the Export button with its busy
 * label, the download button with its {0}-slot machine filename, the
 * export note naming the table-artifact route, and the artifact line
 * with the machine id/size/digest. The bare ``format`` request-key
 * label and the CSV/TSV/XLSX option values stay machine (the n_jobs
 * precedent), and the digest-verified status line stays the machine
 * telemetry it is.
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; every VALUE stays machine — the prediction/probability
 * export rows, the artifact id/filename/size/sha256, and the digest
 * status. The machine tokens (POST /api/v1/visualization/table,
 * Evaluate, sha256) stay Latin inside the Persian prose.
 *
 * Services are mocked at the network boundary only (the raw REST
 * client's post lane included — the export route is the one place the
 * page rides it directly); the page, its subcomponents, their state
 * machines, and the DOM are the real ones.
 */

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn(), view: vi.fn() }));
// the shared save lane (the absorbed freebuff followups): jsdom has no
// createObjectURL/Tauri host, so the real saveDownloadedBlob would throw
// before the status line renders — mock it resolved like every other
// save-lane consumer test does
const saveLaneMocks = vi.hoisted(() => ({
  saveDownloadedBlob: vi.fn(),
  // part29 Phase C (r722) — the immediate-save lane the preferred UX
  // contract rides: export registers the artifact AND saves it in ONE
  // click (the full view+download+verify+save contract mocked resolved)
  saveArtifact: vi.fn(),
}));
vi.mock("@/services/artifacts/download", () => ({
  saveDownloadedBlob: saveLaneMocks.saveDownloadedBlob,
  saveArtifact: saveLaneMocks.saveArtifact,
}));

vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list, view: datasetsMocks.view },
}));

const mlMocks = vi.hoisted(() => ({
  trained: vi.fn(),
  catalog: vi.fn(),
  trainedView: vi.fn(),
  predict: vi.fn(),
}));
vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    mlApi: {
      ...actual.mlApi,
      trained: mlMocks.trained,
      catalog: mlMocks.catalog,
      trainedView: mlMocks.trainedView,
      predict: mlMocks.predict,
    },
  };
});

// the export route is the page's ONE direct raw-REST call — the post
// lane is stubbed at the module boundary (get stays real: the un-driven
// mount lanes keep their caught-fetch behavior)
const apiMocks = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock("@/services/api/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/api/client")>();
  return {
    ...actual,
    api: { ...actual.api, post: apiMocks.post },
  };
});

vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: vi.fn() },
}));

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

// the REAL parseArtifactView rides the page (the export answer is
// narrowed exactly as in production); only the download lane is faked
const artifactsMocks = vi.hoisted(() => ({ download: vi.fn() }));
vi.mock("@/services/artifacts/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/artifacts/client")>();
  return {
    ...actual,
    artifactsApi: {
      ...actual.artifactsApi,
      download: artifactsMocks.download, list: vi.fn(async () => []) },
  };
});

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: () => <div data-testid="plotly-stub" />,
}));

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

const DATASET: DatasetView = {
  dataset_id: "ds-1",
  name: "export-fixture.csv",
  source_filename: "export-fixture.csv",
  size_bytes: 512,
  shape: [24, 4],
  columns: ["smiles", "grp", "x"],
  target: "y",
  task: "classification",
  n_features: 1,
  feature_names: ["x"],
  classes: [0, 1],
  class_counts: { "0": 12, "1": 12 },
  dropped_columns: [],
  categorical_columns: ["smiles", "grp"],
  summary: {},
  created_at: "2026-11-28T00:00:00Z",
};

/** The session's one trained classification model — arming the
 * Evaluate stage's predict lane (the LAST predictions block the
 * export consumes). */
const TRAINED = {
  model_id: "tm-1",
  name: "random_forest",
  task: "classification",
  dataset_id: "ds-1",
  target: "y",
  features: ["x"],
  n_train_rows: 20,
  best_params: {},
  cv_scores: [1.0, 1.0],
  cv_mean: 1.0,
  cv_std: 0.0,
  fit_seconds: 0.02,
  created_at: "2026-11-28T00:00:00Z",
};

/** The sync predict answer: 24 rows with the probabilities block over
 * two classes (the export rows ride the shared builder — one
 * prediction column plus one probability column per class). */
const PREDICT_ANSWER = {
  mode: "sync",
  model_id: "tm-1",
  n_rows: 24,
  predictions: Array.from({ length: 24 }, (_, i) => (i % 2)),
  probabilities: {
    classes: [0, 1],
    rows: Array.from({ length: 24 }, () => [0.75, 0.25]),
  },
  evaluation: null,
};

/** The table-artifact route's own answer (the raw wire shape the page
 * narrows through the REAL parseArtifactView). */
const EXPORT_WIRE = {
  artifact: {
    artifact_id: "art-export-1",
    kind: "table",
    filename: "ml-predictions.tsv",
    content_type: "text/tab-separated-values",
    size_bytes: 4321,
    sha256: "ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12",
    created_at: "2026-12-05T00:00:00Z",
    meta: { workflow: "machine-learning" },
    provenance: {},
    download_url: "/api/v1/artifacts/art-export-1/download",
  },
};

/** The immediate-save lane's own answer (the SavedArtifact shape the
 * page's export drive narrows from the mocked saveArtifact). */
const SAVED_ANSWER = {
  saved: true,
  channel: "browser-anchor",
  filename: "ml-predictions.tsv",
  path: null,
  size_bytes: 4321,
  sha256: "ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12",
  actual_sha256: "ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12",
  digest_verified: true,
  read_back_verified: null,
  cancelled: false,
};

beforeEach(() => {
  saveLaneMocks.saveDownloadedBlob.mockReset().mockResolvedValue(undefined);
  saveLaneMocks.saveArtifact
    .mockReset()
    .mockResolvedValue(SAVED_ANSWER);
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockReset().mockResolvedValue(DATASET);
  mlMocks.trained.mockReset().mockResolvedValue({ models: [TRAINED] });
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  mlMocks.trainedView.mockReset().mockResolvedValue(TRAINED);
  mlMocks.predict.mockReset().mockResolvedValue(PREDICT_ANSWER);
  artifactsMocks.download.mockReset();
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Arm the export the way a user does: select the fixture dataset,
 * open Evaluate, arm the session's one trained model, run the predict
 * (the LAST predictions block), then walk to the Export stage. */
async function openExportArmed(): Promise<void> {
  await renderAtStage("Select Dataset");
  await waitFor(() => {
    expect(datasetsMocks.list).toHaveBeenCalled();
  });
  await userEvent.click(screen.getAllByText(DATASET.name)[0]!);
  await waitFor(() => {
    expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
  });
  await userEvent.click(
    screen.getByRole("button", { name: /Evaluate — Inspect Predictions/ }),
  );
  const modelSelect = await waitFor(() => {
    const select = screen.getByLabelText(
      en.mlEvaluate.modelSelectLabel,
    ) as HTMLSelectElement;
    expect(select.options.length).toBeGreaterThan(1);
    return select;
  });
  await userEvent.selectOptions(modelSelect, "tm-1");
  await waitFor(() => {
    expect(mlMocks.trainedView).toHaveBeenCalledWith("tm-1");
  });
  await userEvent.click(
    screen.getByRole("button", { name: en.mlEvaluate.predictButton }),
  );
  await waitFor(() => {
    expect(
      screen.getByText(/model tm-1 over dataset ds-1 · 24 rows predicted/),
    ).toBeInTheDocument();
  });
  await userEvent.click(
    screen.getByRole("button", { name: /22 · Export$/ }),
  );
}

describe("the ML export lane under the live locale (r528)", () => {
  it("renders the stage's chrome from the dictionary with the machine knobs standing", async () => {
    await renderAtStage("Export");

    // the export button rides the branch, honestly disabled until a
    // predictions block exists (the plumbing test's own contract)
    expect(
      screen.getByRole("button", { name: en.mlExport.exportButton }),
    ).toBeDisabled();

    // the export note rides the branch with the machine route token
    const note = screen.getByText(en.mlExport.exportNote);
    expect(note.textContent ?? "").toContain(
      "POST /api/v1/visualization/table",
    );
    expect(note.textContent ?? "").toContain("Evaluate");

    // the bare ``format`` request-key label stays machine (the n_jobs
    // precedent) with the format option values never localized
    expect(screen.getByText("format")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "CSV" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "TSV" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "XLSX" })).toBeInTheDocument();
    const format = screen.getByLabelText("format") as HTMLSelectElement;
    expect(format.value).toBe("csv");

    // no artifact yet — no download button, no artifact line
    expect(
      screen.queryByRole("button", { name: /Download/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/artifact art-export-1/),
    ).not.toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the tokens stay Latin, the machine knobs survive", async () => {
    await renderAtStage("Export");

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the export button + note follow; the route token stays Latin
    expect(
      screen.getByRole("button", { name: fa.mlExport.exportButton }),
    ).toBeDisabled();
    const note = screen.getByText(fa.mlExport.exportNote);
    expect(note.textContent ?? "").toContain(
      "POST /api/v1/visualization/table",
    );
    expect(note.textContent ?? "").toContain("Evaluate");
    expect(
      screen.queryByText(en.mlExport.exportNote),
    ).not.toBeInTheDocument();

    // the machine format label + option values survive the switch
    expect(screen.getByText("format")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "CSV" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "XLSX" })).toBeInTheDocument();
    const format = screen.getByLabelText("format") as HTMLSelectElement;
    expect(format.value).toBe("csv");
  });

  it("the export + download drives: the request rides the machine rows, the artifact line follows the template, the digest verifies", async () => {
    apiMocks.post.mockResolvedValueOnce(EXPORT_WIRE);
    artifactsMocks.download.mockResolvedValueOnce({
      blob: new Blob(["rows"]),
      filename: "ml-predictions.tsv",
      sha256: "ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12",
      actual_sha256: "ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12",
      digest_verified: true,
    });
    await openExportArmed();

    // the export round trip — the TSV choice + the LAST predictions
    // block's rows ride the request (the prediction column plus one
    // probability column per class)
    await userEvent.selectOptions(screen.getByLabelText("format"), "tsv");
    await userEvent.click(
      screen.getByRole("button", { name: en.mlExport.exportButton }),
    );
    await waitFor(() => {
      expect(apiMocks.post).toHaveBeenCalledTimes(1);
    });
    const [path, body] = apiMocks.post.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(path).toBe("/api/v1/visualization/table");
    expect(body["format"]).toBe("tsv");
    expect(body["filename"]).toBe("ml-predictions");
    const rows = body["rows"] as Record<string, unknown>[];
    expect(rows.length).toBe(24);
    expect(rows[0]).toEqual({
      prediction: 0,
      probability_0: 0.75,
      probability_1: 0.25,
    });

    // the artifact line rides the template with the machine telemetry
    // (the REAL parser narrowed the route's own wire answer)
    await waitFor(() => {
      expect(
        screen.getByText(/artifact art-export-1 · 4321 bytes/),
      ).toBeInTheDocument();
    });
    const artifactLine = screen.getByText(/artifact art-export-1/);
    expect(artifactLine.textContent ?? "").toContain(
      "sha256 ab12cd34ef56ab12…",
    );

    // the download button rides the {0}-slot machine filename; the
    // digest-verified download lane verifies the served digest
    await userEvent.click(
      screen.getByRole("button", { name: "Download ml-predictions.tsv" }),
    );
    await waitFor(() => {
      expect(artifactsMocks.download).toHaveBeenCalledWith("art-export-1");
    });
    await waitFor(() => {
      expect(
        screen.getByText(/digest verified: ab12cd34ef56ab12…/),
      ).toBeInTheDocument();
    });

    // the runtime switch — the artifact line + download button follow
    // the Persian templates with the machine telemetry surviving
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    const persianLine = screen.getByText(/مصنوع art-export-1 · 4321 بایت/);
    expect(persianLine.textContent ?? "").toContain(
      "sha256 ab12cd34ef56ab12…",
    );
    expect(
      screen.getByRole("button", { name: /باریابیِ ml-predictions\.tsv/ }),
    ).toBeInTheDocument();
    expect(screen.getByText(fa.mlExport.exportNote)).toBeInTheDocument();
    // the digest status is machine telemetry — it survives verbatim
    expect(
      screen.getByText(/digest verified: ab12cd34ef56ab12…/),
    ).toBeInTheDocument();
    expect(screen.getByText("format")).toBeInTheDocument();
    expect(
      screen.queryByText(en.mlExport.exportNote),
    ).not.toBeInTheDocument();
  });

  it("the part29 preferred contract: the export registers AND immediately saves in one click — the saved line follows the live locale", async () => {
    apiMocks.post.mockResolvedValueOnce(EXPORT_WIRE);
    saveLaneMocks.saveArtifact.mockResolvedValueOnce(SAVED_ANSWER);
    await openExportArmed();

    await userEvent.selectOptions(screen.getByLabelText("format"), "tsv");
    await userEvent.click(
      screen.getByRole("button", { name: en.mlExport.exportButton }),
    );
    await waitFor(() => {
      expect(apiMocks.post).toHaveBeenCalledTimes(1);
    });

    // THE CONTRACT: the artifact registered by the route is fed to the
    // full verified save lane IMMEDIATELY — one click, not two
    await waitFor(() => {
      expect(saveLaneMocks.saveArtifact).toHaveBeenCalledTimes(1);
    });
    expect(saveLaneMocks.saveArtifact).toHaveBeenCalledWith({
      artifact_id: "art-export-1",
      filename: "ml-predictions.tsv",
      sha256: "ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12",
    });

    // the saved line rides the template with the machine telemetry
    // (filename, byte count, the save channel)
    await waitFor(() => {
      expect(
        screen.getByText(/saved ml-predictions\.tsv/),
      ).toBeInTheDocument();
    });
    const savedLine = screen.getByText(/saved ml-predictions\.tsv/);
    expect(savedLine.textContent ?? "").toContain("4321 bytes");
    expect(savedLine.textContent ?? "").toContain("browser-anchor");

    // the digest status surfaces from the save's own verification
    await waitFor(() => {
      expect(
        screen.getByText(/digest verified: ab12cd34ef56ab12…/),
      ).toBeInTheDocument();
    });

    // the re-download button still stands (a retry lane, not the
    // primary save)
    expect(
      screen.getByRole("button", { name: "Download ml-predictions.tsv" }),
    ).toBeInTheDocument();

    // the runtime switch — the saved line follows the Persian
    // template with the machine telemetry surviving
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    await waitFor(() => {
      expect(
        screen.getByText(/ذخیره شد ml-predictions\.tsv/),
      ).toBeInTheDocument();
    });
    const persianSaved = screen.getByText(/ذخیره شد ml-predictions\.tsv/);
    expect(persianSaved.textContent ?? "").toContain("4321 بایت");
    expect(persianSaved.textContent ?? "").toContain("browser-anchor");
  });

  it("a cancelled save dialog is neutral: nothing written, the artifact stays registered for retry", async () => {
    apiMocks.post.mockResolvedValueOnce(EXPORT_WIRE);
    saveLaneMocks.saveArtifact.mockResolvedValueOnce({
      ...SAVED_ANSWER,
      saved: false,
      cancelled: true,
      size_bytes: 0,
    });
    await openExportArmed();

    await userEvent.click(
      screen.getByRole("button", { name: en.mlExport.exportButton }),
    );

    // the cancellation is a neutral state line — NOT an error banner
    await waitFor(() => {
      expect(
        screen.getByText(en.mlExport.saveCancelledLine),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByText(/the prediction set carries/),
    ).not.toBeInTheDocument();

    // the artifact line + the re-download button still stand
    await waitFor(() => {
      expect(
        screen.getByText(/artifact art-export-1 · 4321 bytes/),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByRole("button", { name: "Download ml-predictions.tsv" }),
    ).toBeInTheDocument();
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    // the stage nav itself rides the flight-4 stage vocabulary, so
    // the Persian-labeled button opens the stage
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /برون‌ریزی/ }),
    );

    // the Persian chrome renders from the LIVE dictionary from the
    // start, with the machine format knobs standing
    await waitFor(() => {
      expect(screen.getByText(fa.mlExport.exportNote)).toBeInTheDocument();
    });
    expect(
      screen.getByRole("button", { name: fa.mlExport.exportButton }),
    ).toBeDisabled();
    expect(screen.getByText("format")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "CSV" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "TSV" })).toBeInTheDocument();
    expect(
      screen.queryByText(en.mlExport.exportNote),
    ).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlExport).sort()).toEqual(
      Object.keys(en.mlExport).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim)
    expect(en.mlExport.exportButton).toBe("Export the predictions");
    expect(en.mlExport.exportingLabel).toBe("Exporting…");
    expect(en.mlExport.downloadButtonTemplate).toBe("Download {0}");
    expect(en.mlExport.exportNote).toBe(
      "Exports the LAST predictions block from Evaluate — the prediction column plus one probability column per class — as a real registered table artifact (POST /api/v1/visualization/table), then immediately saves it: the native save dialog inside the desktop host, a browser download otherwise, with the served digest verified before any byte is written.",
    );
    expect(en.mlExport.artifactLineTemplate).toBe(
      "artifact {0} · {1} bytes · sha256 {2}… — the download rides the token-header lane and verifies the served digest.",
    );
    expect(en.mlExport.savedLineTemplate).toBe(
      "saved {0} · {1} bytes via the {2} lane — the digest was verified before the write",
    );
    expect(en.mlExport.saveCancelledLine).toBe(
      "the save dialog was cancelled — nothing was written; the artifact stays registered, so the Download button can retry any time",
    );

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.mlExport.exportNote).toContain(
      "POST /api/v1/visualization/table",
    );
    expect(fa.mlExport.exportNote).toContain("Evaluate");
    expect(fa.mlExport.artifactLineTemplate).toContain("sha256");
    expect(fa.mlExport.artifactLineTemplate).toContain("digest");
    expect(fa.mlExport.savedLineTemplate).toContain("digest");

    // the placeholder parity — every slot the English template carries
    // renders in BOTH locales
    expect(en.mlExport.downloadButtonTemplate).toContain("{0}");
    expect(fa.mlExport.downloadButtonTemplate).toContain("{0}");
    expect(en.mlExport.artifactLineTemplate).toContain("{2}");
    expect(fa.mlExport.artifactLineTemplate).toContain("{2}");
    expect(en.mlExport.savedLineTemplate).toContain("{2}");
    expect(fa.mlExport.savedLineTemplate).toContain("{2}");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.mlExport)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
