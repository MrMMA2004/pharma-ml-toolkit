import { screen, waitFor } from "@testing-library/react";
import { renderAtStage } from "./dlStageNav";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (round r511 of the thirty-rounds firing — the DL
 * page-body's Visualize lane, the Deep Learning workspace continuing)
 * — the lane rides the live locale through the new ``dlVisualize``
 * branch: the format label, the Register button with its busy label,
 * the download button's template (the machine filename rides the
 * slot), the publication figure note, and the artifact line as a
 * template (the machine artifact id/size/digest ride the slots).
 *
 * The format OPTION names — PNG/SVG/TIFF/JPEG — stay machine
 * (page-local). The English values are the pre-flight literals
 * verbatim; the Persian is a real translation (the machine tokens —
 * POST /api/v1/artifacts/figure, §17, sha256 — stay Latin inside the
 * Persian prose).
 *
 * Services are mocked at the network boundary only; the page, its
 * subcomponents, their state machines, and the DOM are the real
 * ones.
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

describe("the DL Visualize lane under the live locale (phase 6 round r511)", () => {
  it("renders the format label + the Register button + the figure note from the dictionary", async () => {
    await renderAtStage("Visualize");
    await waitFor(() => {
      expect(screen.getByText(en.dlVisualize.figureNote)).toBeInTheDocument();
    });

    // the format label rides the branch (the English value is the
    // pre-flight literal verbatim); the OPTION names stay machine
    expect(screen.getByText(en.dlVisualize.formatLabel)).toBeInTheDocument();
    for (const format of ["PNG", "SVG", "TIFF", "JPEG"]) {
      expect(screen.getByRole("option", { name: format })).toBeInTheDocument();
    }

    // the Register button rides the branch
    expect(
      screen.getByRole("button", { name: en.dlVisualize.registerButton }),
    ).toBeInTheDocument();

    // the publication figure note carries the machine tokens Latin
    const note = screen.getByText(/The artifact preserves the fit's own diagnosis/);
    expect(note.textContent ?? "").toContain("`POST /api/v1/artifacts/figure`");
    expect(note.textContent ?? "").toContain("the four-format export stack");
  });

  it("the register button is honestly disabled below two telemetry points; the artifact line + the download stay down", async () => {
    await renderAtStage("Visualize");
    await waitFor(() => {
      expect(screen.getByText(en.dlVisualize.figureNote)).toBeInTheDocument();
    });

    // the machine state drives the button — zero telemetry points at
    // rest, and a loss curve needs at least two (the honest disabled
    // state, never a page-side pretence)
    const button = screen.getByRole("button", {
      name: en.dlVisualize.registerButton,
    });
    expect(button).toBeDisabled();

    // no figure artifact was registered — the download button and
    // the artifact line template are BOTH down (figureArtifact null)
    expect(screen.queryByRole("button", { name: /^Download / })).not.toBeInTheDocument();
    expect(
      screen.queryByText(/— the download rides the token-header lane/),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/bytes · sha256/),
    ).not.toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the option names stay machine, the tokens stay Latin", async () => {
    await renderAtStage("Visualize");
    await waitFor(() => {
      expect(screen.getByText(en.dlVisualize.figureNote)).toBeInTheDocument();
    });

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });

    // the document-level language follows
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the format label + the Register button re-render from the LIVE
    // dictionary; the honest disabled state survives the switch
    expect(screen.getByText(fa.dlVisualize.formatLabel)).toBeInTheDocument();
    const button = screen.getByRole("button", {
      name: fa.dlVisualize.registerButton,
    });
    expect(button).toBeDisabled();

    // the OPTION names stay machine (the format tokens, page-local)
    expect(screen.getByRole("option", { name: "PNG" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "TIFF" })).toBeInTheDocument();

    // the publication note follows with the machine tokens staying
    // Latin inside the Persian prose
    const note = screen.getByText(/مصنوع، تشخیصِ خودِ برازش را/);
    expect(note.textContent ?? "").toContain("`POST /api/v1/artifacts/figure`");
    expect(note.textContent ?? "").toContain("پشتهٔ صادراتِ چهارقالبی");
    expect(
      screen.queryByText(en.dlVisualize.figureNote),
    ).not.toBeInTheDocument();
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    // the stage nav itself rides the flight-4 stage vocabulary, so
    // the Persian-labeled button opens the stage
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: "10 · تجسم" }),
    );
    await waitFor(() => {
      expect(screen.getByText(fa.dlVisualize.formatLabel)).toBeInTheDocument();
    });
    expect(
      screen.queryByText(en.dlVisualize.formatLabel),
    ).not.toBeInTheDocument();
    // the OPTION names never localized
    expect(screen.getByRole("option", { name: "SVG" })).toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.dlVisualize).sort()).toEqual(
      Object.keys(en.dlVisualize).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    expect(en.dlVisualize.registerButton).toBe("Register the loss-curve figure");
    expect(en.dlVisualize.downloadTemplate).toBe("Download {0}");
    expect(en.dlVisualize.artifactLineTemplate).toBe(
      "artifact {0} · {1} bytes · sha256 {2}… — the download rides the token-header lane and verifies the served digest.",
    );

    // the machine tokens stay Latin inside the Persian prose
    for (const token of ["`POST /api/v1/artifacts/figure`", "TIFF"]) {
      expect(fa.dlVisualize.figureNote).toContain(token);
    }
    expect(fa.dlVisualize.artifactLineTemplate).toContain("sha256");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.dlVisualize)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
