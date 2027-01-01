import { screen, waitFor, within } from "@testing-library/react";
import { renderAtStage } from "./dlStageNav";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (round r513 of the thirty-rounds firing — the DL
 * page-body's Save Checkpoint / Export lane, the Deep Learning
 * workspace continuing) — the lane rides the live locale through the
 * new ``dlSaveCheckpoint`` branch: the three sub-card headers, the
 * three action buttons with their busy labels, the source/format/
 * mode/level/scope labels with the two export-source option
 * displays, the three policy notes, the efficiency empty state, the
 * download template, and the two artifact-line templates. Every
 * VALUE — the artifact ids/sizes/kinds/digests, the option tokens
 * (predictions/evaluation, csv/tsv/xlsx, quantize_int8/quantize_nf4/
 * prune, local/global) — stays machine (page-local); the machine
 * tokens (POST /api/v1/artifacts/model, joblib, POST
 * /api/v1/visualization/table, POST /api/v1/dl/efficiency, int8,
 * NF4, RMSE) stay Latin inside the Persian prose. Services are
 * mocked at the network boundary only.
 */

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn(), view: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list, view: datasetsMocks.view },
}));

const dlMocks = vi.hoisted(() => ({
  networks: vi.fn(),
  train: vi.fn(),
}));
vi.mock("@/services/dl/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/dl/client")>();
  return {
    ...actual,
    dlApi: {
      ...actual.dlApi,
      networks: dlMocks.networks,
      train: dlMocks.train,
    },
  };
});

vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    mlApi: { ...actual.mlApi, predict: vi.fn() },
  };
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: () => ({
    snapshot: null,
    cancel: vi.fn(),
    refresh: vi.fn(),
  }),
}));

const jobsMocks = vi.hoisted(() => ({ result: vi.fn() }));
vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: jobsMocks.result },
}));

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

vi.mock("@/services/artifacts/client", async () => {
  const { createArtifactsClientMock } = await import("@/test/artifactsClientMock");
  return createArtifactsClientMock();
});

// keeps the plotly bundle out of this lane's render
vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: { readonly ariaLabel: string }) => (
    <div data-testid="plotly-stub" data-aria-label={props.ariaLabel} />
  ),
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
  name: "torch-fixture.csv",
  source_filename: "torch-fixture.csv",
  size_bytes: 512,
  shape: [24, 3],
  columns: ["x1", "x2"],
  target: "y",
  task: "classification",
  n_features: 2,
  feature_names: ["x1", "x2"],
  classes: [0, 1],
  class_counts: { "0": 12, "1": 12 },
  dropped_columns: ["id"],
  categorical_columns: ["x1", "x2"],
  summary: {},
  created_at: "2026-11-28T00:00:00Z",
};

const NETWORK_CATALOG = {
  networks: [
    {
      network: "deep_mlp_classifier",
      class: "DeepMLPClassifier",
      module: "pharmaml.ml.neural",
      task: "classification",
      engine: "torch",
      defaults: { epochs: 120 },
      train_url: "/api/v1/dl/train",
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockReset().mockResolvedValue(DATASET);
  dlMocks.networks.mockReset().mockResolvedValue(NETWORK_CATALOG);
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the DL Save Checkpoint / Export lane under the live locale (phase 6 round r513)", () => {
  it("renders the three sub-cards' chrome from the dictionary with the option tokens standing", async () => {
    await renderAtStage("Save Checkpoint / Export");
    await waitFor(() => {
      expect(screen.getByText(en.dlSaveCheckpoint.checkpointNote)).toBeInTheDocument();
    });

    // the three sub-card headers + the action buttons ride the branch
    for (const header of [
      en.dlSaveCheckpoint.checkpointHeader,
      en.dlSaveCheckpoint.exportHeader,
      en.dlSaveCheckpoint.efficiencyHeader,
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
    for (const name of [
      en.dlSaveCheckpoint.saveButton,
      en.dlSaveCheckpoint.exportButton,
      en.dlSaveCheckpoint.efficiencyButton,
    ]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }

    // the checkpoint note carries the machine tokens Latin
    const note = screen.getByText(/`POST \/api\/v1\/artifacts\/model`/);
    expect(note.textContent ?? "").toContain("joblib");

    // the export note rides the template with the MACHINE row cap in
    // the {0} slot (the loader's own number, never localized)
    const exportNote = screen.getByText(/Exports the LAST predictions block from Evaluate/);
    expect(exportNote.textContent ?? "").toContain("5000-row cap");
    expect(exportNote.textContent ?? "").toContain("POST /api/v1/visualization/table");

    // the efficiency policy note carries the machine tokens Latin
    const effNote = screen.getByText(/`POST \/api\/v1\/dl\/efficiency`/);
    for (const token of ["int8", "NF4", "RMSE"]) {
      expect(effNote.textContent ?? "").toContain(token);
    }
  });

  it("the efficiency empty state + the source/format/mode option displays: the machine tokens, the localized displays", async () => {
    await renderAtStage("Save Checkpoint / Export");
    // no trained model — the efficiency lab's honest empty state stands
    await waitFor(() => {
      expect(screen.getByText(en.dlSaveCheckpoint.efficiencyEmptyState)).toBeInTheDocument();
    });
    // the export-source select: the option DISPLAYS ride the branch
    // while the option VALUES stay machine
    const source = screen.getByLabelText("export source");
    expect(source).toHaveValue("predictions");
    for (const name of [
      en.dlSaveCheckpoint.sourceOptionPredictions,
      en.dlSaveCheckpoint.sourceOptionEvaluation,
    ]) {
      expect(within(source).getByRole("option", { name })).toBeInTheDocument();
    }

    // the format options + the efficiency mode options stay machine
    // (page-local tokens, never chrome)
    const format = screen.getByLabelText("format");
    for (const token of ["CSV", "TSV", "XLSX"]) {
      expect(within(format).getByRole("option", { name: token })).toBeInTheDocument();
    }
    const mode = screen.getByLabelText("the efficiency mode");
    expect(mode).toHaveValue("quantize_int8");
    for (const token of ["quantize_int8", "quantize_nf4", "prune"]) {
      expect(within(mode).getByRole("option", { name: token })).toBeInTheDocument();
    }

    // the action buttons are honestly disabled (no trained model,
    // no predictions block yet)
    for (const name of [
      en.dlSaveCheckpoint.saveButton,
      en.dlSaveCheckpoint.exportButton,
      en.dlSaveCheckpoint.efficiencyButton,
    ]) {
      expect(screen.getByRole("button", { name })).toBeDisabled();
    }
  });

  it("switches to Persian at runtime: the chrome follows, the option VALUES + tokens stay machine, the notes keep their tokens Latin", async () => {
    await renderAtStage("Save Checkpoint / Export");
    await waitFor(() => {
      expect(screen.getByText(en.dlSaveCheckpoint.checkpointNote)).toBeInTheDocument();
    });

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });

    // the document-level language follows
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the three sub-card headers re-render from the LIVE dictionary
    for (const header of [
      fa.dlSaveCheckpoint.checkpointHeader,
      fa.dlSaveCheckpoint.exportHeader,
      fa.dlSaveCheckpoint.efficiencyHeader,
    ]) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }

    // the export-source option DISPLAYS follow while the select's VALUE
    // stays the machine token; the aria chrome follows the locale too
    // (the r562-591 aria long-tail class)
    const source = screen.getByLabelText(fa.dlSaveCheckpoint.exportSourceAria);
    expect(source).toHaveValue("predictions");
    expect(
      within(source).getByRole("option", {
        name: fa.dlSaveCheckpoint.sourceOptionPredictions,
      }),
    ).toBeInTheDocument();

    // the format option tokens stay machine
    const format = screen.getByLabelText(fa.dlSaveCheckpoint.exportFormatLabel);
    expect(within(format).getByRole("option", { name: "CSV" })).toBeInTheDocument();

    // the three policy notes follow with the machine tokens staying
    // Latin inside the Persian prose
    const checkpointNote = screen.getByText(/`POST \/api\/v1\/artifacts\/model`/);
    expect(checkpointNote.textContent ?? "").toContain("joblib");
    const exportNote = screen.getByText(/آخرین بلوکِ پیش‌بینی‌ها از ارزیابی را صادرات/);
    expect(exportNote.textContent ?? "").toContain("POST /api/v1/visualization/table");
    expect(exportNote.textContent ?? "").toContain("5000-ردیفی");
    const effNote = screen.getByText(/`POST \/api\/v1\/dl\/efficiency`/);
    for (const token of ["int8", "NF4"]) {
      expect(effNote.textContent ?? "").toContain(token);
    }

    // the honest disabled states + the efficiency empty state survive
    expect(
      screen.getByRole("button", { name: fa.dlSaveCheckpoint.saveButton }),
    ).toBeDisabled();
    expect(
      screen.getByText(fa.dlSaveCheckpoint.efficiencyEmptyState),
    ).toBeInTheDocument();
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    // the stage nav itself rides the flight-4 stage vocabulary, so
    // the Persian-labeled button opens the stage
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: "11 · ذخیرهٔ نقطهٔ بازگشت / برون‌ریزی" }),
    );
    await waitFor(() => {
      expect(screen.getByText(fa.dlSaveCheckpoint.checkpointHeader)).toBeInTheDocument();
    });
    expect(
      screen.queryByText(en.dlSaveCheckpoint.checkpointHeader),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(fa.dlSaveCheckpoint.efficiencyEmptyState),
    ).toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.dlSaveCheckpoint).sort()).toEqual(
      Object.keys(en.dlSaveCheckpoint).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    expect(en.dlSaveCheckpoint.checkpointHeader).toBe(
      "Checkpoint (model persistence)",
    );
    expect(en.dlSaveCheckpoint.efficiencyEmptyState).toBe(
      "Train a network in stage 6 first — the efficiency lab reads the trained model's own weight matrices.",
    );
    expect(en.dlSaveCheckpoint.exportNote).toContain(
      "with the backend's own {0}-row cap mirrored client-side",
    );

    // the machine tokens stay Latin inside the Persian prose
    for (const token of ["`POST /api/v1/artifacts/model`", "joblib"]) {
      expect(fa.dlSaveCheckpoint.checkpointNote).toContain(token);
    }
    for (const token of [
      "`POST /api/v1/dl/efficiency`",
      "int8",
      "NF4",
      "RMSE",
      "local/global",
    ]) {
      expect(fa.dlSaveCheckpoint.efficiencyNote).toContain(token);
    }

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters) — with ONE honest canonical-Latin
    // exception: the rmse header is the backend's own token and
    // keeps the Latin form in BOTH locales (a token, not a
    // translation miss)
    const canonicalLatinKeys = new Set(["headerRmse"]);
    for (const [key, value] of Object.entries(fa.dlSaveCheckpoint)) {
      if (canonicalLatinKeys.has(key)) {
        expect(value).toBe(
          (en.dlSaveCheckpoint as Record<string, string>)[key],
        );
        continue;
      }
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
