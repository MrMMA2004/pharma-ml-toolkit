import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./dlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (wave 1, round r572 of the aria-label long tail —
 * the thirty-rounds firing r562-r591 continuing) — the Save
 * Checkpoint / Export stage's three select aria-labels ride the
 * ``dlSaveCheckpoint`` branch (exportSourceAria / efficiencyModeAria
 * / pruningScopeAria) and the graph annex's three select
 * aria-labels ride the ``dlGnn`` branch (gnnSourceAria /
 * gnnConvAria / gnnPoolAria).
 *
 * Every VALUE stays machine — the option tokens
 * (predictions/evaluation, csv/tsv/xlsx, quantize_int8/
 * quantize_nf4/prune, local/global, gcn/sage/gin/gat/edge,
 * mean/sum/max/topk/sag) are the route's own vocabulary, the
 * visible source/format/mode/level/scope labels and the knob labels
 * (seed/conv/pool/hidden/layers/epochs/lr) are page-local machine
 * chrome. The machine tokens (GNN, conv, pool) stay Latin inside the
 * Persian aria prose.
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

/** The catalog with the graph annex's own live vocabulary — the
 * conv/pool selects populate from the backend's own CONV_NAMES /
 * POOL_NAMES (never re-declared here). */
const NETWORK_CATALOG = {
  networks: [],
  predict_url: "/api/v1/ml/predict",
  note: "",
  gnn: {
    convs: ["gcn", "sage", "gin", "gat", "edge"],
    pools: ["mean", "sum", "max", "topk", "sag"],
    defaults: {},
    train_url: "/api/v1/dl/gnn-train",
    predict_url: "/api/v1/dl/gnn-predict",
    note: "",
  },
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

describe("the DL export/efficiency and GNN lanes' aria-labels under the live locale (phase 6 wave 1 r572)", () => {
  it("renders the export and efficiency sub-cards' aria-labels from the dictionary with the option tokens standing", async () => {
    await renderAtStage("Save Checkpoint / Export");
    await waitFor(() => {
      expect(screen.getByText(en.dlSaveCheckpoint.checkpointNote)).toBeInTheDocument();
    });

    // the export-source select: the aria rides the branch while the
    // option VALUES stay machine and the option DISPLAYS ride the
    // branch
    const source = screen.getByRole("combobox", {
      name: en.dlSaveCheckpoint.exportSourceAria,
    }) as HTMLSelectElement;
    expect(source).toHaveValue("predictions");
    for (const name of [
      en.dlSaveCheckpoint.sourceOptionPredictions,
      en.dlSaveCheckpoint.sourceOptionEvaluation,
    ]) {
      expect(within(source).getByRole("option", { name })).toBeInTheDocument();
    }

    // the efficiency mode select: the aria rides the branch; the
    // option tokens are the route's own machine vocabulary
    const mode = screen.getByRole("combobox", {
      name: en.dlSaveCheckpoint.efficiencyModeAria,
    }) as HTMLSelectElement;
    expect(mode).toHaveValue("quantize_int8");
    for (const token of ["quantize_int8", "quantize_nf4", "prune"]) {
      expect(within(mode).getByRole("option", { name: token })).toBeInTheDocument();
    }

    // the pruning scope select stands only under the prune mode —
    // the flip arms it exactly the way a user does; its aria rides
    // the branch while the option tokens stay machine
    expect(
      screen.queryByRole("combobox", { name: en.dlSaveCheckpoint.pruningScopeAria }),
    ).not.toBeInTheDocument();
    await userEvent.selectOptions(mode, "prune");
    const scope = screen.getByRole("combobox", {
      name: en.dlSaveCheckpoint.pruningScopeAria,
    }) as HTMLSelectElement;
    expect(scope).toHaveValue("local");
    for (const token of ["local", "global"]) {
      expect(within(scope).getByRole("option", { name: token })).toBeInTheDocument();
    }

    // the format option tokens stay machine (the page-local
    // vocabulary)
    const format = screen.getByLabelText(en.dlSaveCheckpoint.exportFormatLabel);
    for (const token of ["CSV", "TSV", "XLSX"]) {
      expect(within(format).getByRole("option", { name: token })).toBeInTheDocument();
    }
  });

  it("renders the graph annex's three aria-labels from the dictionary with the live vocabularies standing", async () => {
    await renderAtStage("GNN / MPNN — the graph lane");
    await waitFor(() => {
      expect(screen.getByText(en.dlGnn.trainHeader)).toBeInTheDocument();
    });

    // the three select aria-labels ride the branch
    const source = screen.getByRole("combobox", {
      name: en.dlGnn.gnnSourceAria,
    }) as HTMLSelectElement;
    expect(source).toHaveValue("synthetic");
    expect(screen.getByText("seed")).toBeInTheDocument();
    const conv = screen.getByRole("combobox", {
      name: en.dlGnn.gnnConvAria,
    }) as HTMLSelectElement;
    expect(
      Array.from(conv.querySelectorAll("option")).map((option) => option.value),
    ).toEqual(["gcn", "sage", "gin", "gat", "edge"]);
    const pool = screen.getByRole("combobox", {
      name: en.dlGnn.gnnPoolAria,
    }) as HTMLSelectElement;
    expect(
      Array.from(pool.querySelectorAll("option")).map((option) => option.value),
    ).toEqual(["mean", "sum", "max", "topk", "sag"]);

    // the visible knob labels stay the route's own machine
    // vocabulary (page-local chrome)
    for (const label of ["conv", "pool", "hidden", "layers", "epochs", "lr"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });

  it("switches to Persian at runtime: both lanes' aria follows, the machine tokens survive", async () => {
    // the save stage first (the English forms stand first)
    await renderAtStage("Save Checkpoint / Export");
    await waitFor(() => {
      expect(screen.getByText(en.dlSaveCheckpoint.checkpointNote)).toBeInTheDocument();
    });

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the export-source select re-renders its aria from the LIVE
    // dictionary; the option VALUES stay machine and the DISPLAYS
    // follow the branch
    const source = screen.getByRole("combobox", {
      name: fa.dlSaveCheckpoint.exportSourceAria,
    }) as HTMLSelectElement;
    expect(source).toHaveValue("predictions");
    expect(
      within(source).getByRole("option", {
        name: fa.dlSaveCheckpoint.sourceOptionPredictions,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("combobox", { name: en.dlSaveCheckpoint.exportSourceAria }),
    ).not.toBeInTheDocument();

    // the efficiency mode's aria follows; the option tokens stay
    // machine under the Persian locale too (the route vocabulary)
    const mode = screen.getByRole("combobox", {
      name: fa.dlSaveCheckpoint.efficiencyModeAria,
    }) as HTMLSelectElement;
    for (const token of ["quantize_int8", "quantize_nf4", "prune"]) {
      expect(within(mode).getByRole("option", { name: token })).toBeInTheDocument();
    }

    // the graph annex under Persian — the three aria-labels follow
    // the branch (GNN/conv/pool stay Latin inside the Persian aria
    // prose) while the machine knob labels and the live vocabularies
    // survive verbatim
    await userEvent.click(
      screen.getByRole("button", { name: "12 · GNN / MPNN — مسیرِ گراف" }),
    );
    const conv = screen.getByRole("combobox", {
      name: fa.dlGnn.gnnConvAria,
    }) as HTMLSelectElement;
    expect(
      Array.from(conv.querySelectorAll("option")).map((option) => option.value),
    ).toEqual(["gcn", "sage", "gin", "gat", "edge"]);
    expect(
      screen.getByRole("combobox", { name: fa.dlGnn.gnnSourceAria }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: fa.dlGnn.gnnPoolAria }),
    ).toBeInTheDocument();
    expect(screen.getByText("conv")).toBeInTheDocument();
    expect(screen.getByText("pool")).toBeInTheDocument();
  });

  it("renders the save lane in Persian from the start through the flight-4 stage vocabulary", async () => {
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

    // the export-source aria stands in Persian from the start; the
    // option VALUE stays the machine token
    const source = screen.getByRole("combobox", {
      name: fa.dlSaveCheckpoint.exportSourceAria,
    }) as HTMLSelectElement;
    expect(source).toHaveValue("predictions");
  });

  it("the data guards: the identical key inventories, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventories (a missing or extra key is a red test)
    expect(Object.keys(fa.dlSaveCheckpoint).sort()).toEqual(
      Object.keys(en.dlSaveCheckpoint).sort(),
    );
    expect(Object.keys(fa.dlGnn).sort()).toEqual(
      Object.keys(en.dlGnn).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim)
    expect(en.dlSaveCheckpoint.exportSourceAria).toBe("export source");
    expect(en.dlSaveCheckpoint.efficiencyModeAria).toBe("the efficiency mode");
    expect(en.dlSaveCheckpoint.pruningScopeAria).toBe("the pruning scope");
    expect(en.dlGnn.gnnSourceAria).toBe("gnn source");
    expect(en.dlGnn.gnnConvAria).toBe("gnn conv");
    expect(en.dlGnn.gnnPoolAria).toBe("gnn pool");

    // the machine tokens stay Latin inside the Persian aria prose
    expect(fa.dlGnn.gnnSourceAria).toContain("GNN");
    expect(fa.dlGnn.gnnConvAria).toContain("conv");
    expect(fa.dlGnn.gnnConvAria).toContain("GNN");
    expect(fa.dlGnn.gnnPoolAria).toContain("pool");
    expect(fa.dlGnn.gnnPoolAria).toContain("GNN");

    // the Persian branches are real Persian (every value carries
    // Arabic-script characters)
    for (const value of [
      fa.dlSaveCheckpoint.exportSourceAria,
      fa.dlSaveCheckpoint.efficiencyModeAria,
      fa.dlSaveCheckpoint.pruningScopeAria,
      fa.dlGnn.gnnSourceAria,
      fa.dlGnn.gnnConvAria,
      fa.dlGnn.gnnPoolAria,
    ]) {
      expect(/[\u0600-\u06FF]/.test(value), "not real Persian").toBe(true);
    }
  });
});
