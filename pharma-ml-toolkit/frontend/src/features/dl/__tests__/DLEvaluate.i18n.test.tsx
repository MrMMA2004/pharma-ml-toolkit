import { screen, waitFor } from "@testing-library/react";
import { renderAtStage } from "./dlStageNav";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (round r509 of the thirty-rounds firing — the DL
 * page-body's Evaluate lane, the Deep Learning workspace continuing)
 * — the lane rides the live locale through the new ``dlEvaluate``
 * branch: the probabilities toggle label, the Predict button with its
 * busy label, the result summary line as a template (the machine
 * model id and row count ride the slots), the two chrome headers, and
 * the empty-state pointer.
 *
 * Every VALUE — the predictions, the class probabilities, the p(cls)
 * column heads — stays machine. The English values are the
 * pre-flight literals verbatim; the Persian is a real translation
 * (the machine tokens — POST /api/v1/ml/predict, `predict_proba`,
 * 422 — stay Latin inside the Persian prose).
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

describe("the DL Evaluate lane under the live locale (phase 6 round r509)", () => {
  it("renders the toggle + the button + the empty-state pointer from the dictionary", async () => {
    await renderAtStage("Evaluate — Inspect Predictions");
    await waitFor(() => {
      expect(screen.getByText(en.dlEvaluate.emptyState)).toBeInTheDocument();
    });

    // the probabilities toggle's label rides the branch (the
    // English value is the pre-flight literal verbatim)
    expect(
      screen.getByText(en.dlEvaluate.probabilitiesLabel),
    ).toBeInTheDocument();

    // the Predict button rides the branch
    expect(
      screen.getByRole("button", { name: en.dlEvaluate.predictButton }),
    ).toBeInTheDocument();

    // the empty-state pointer carries the machine tokens Latin
    const pointer = screen.getByText(/Train above first — predictions run through/);
    expect(pointer.textContent ?? "").toContain("`POST /api/v1/ml/predict`");
    expect(pointer.textContent ?? "").toContain("`predict_proba`");
    expect(pointer.textContent ?? "").toContain("422");
  });

  it("the empty-state drive: the button is honestly disabled (no trained model), the result line and the table are down", async () => {
    await renderAtStage("Evaluate — Inspect Predictions");
    await waitFor(() => {
      expect(screen.getByText(en.dlEvaluate.emptyState)).toBeInTheDocument();
    });

    // the machine state drives the button — no trained model, no
    // prediction can honestly fire (the disabled state, never a
    // page-side pretence)
    const button = screen.getByRole("button", {
      name: en.dlEvaluate.predictButton,
    });
    expect(button).toBeDisabled();

    // the result line's template + the table's chrome headers stay
    // down with no result (predictResult is null)
    expect(
      screen.queryByText(/rows · the model's own training dataset/),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("columnheader", { name: en.dlEvaluate.headerRow }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("columnheader", { name: en.dlEvaluate.headerPrediction }),
    ).not.toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the disabled state survives, the tokens stay Latin", async () => {
    await renderAtStage("Evaluate — Inspect Predictions");
    await waitFor(() => {
      expect(screen.getByText(en.dlEvaluate.emptyState)).toBeInTheDocument();
    });

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });

    // the document-level language follows
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the toggle's label + the button re-render from the LIVE
    // dictionary; the honest disabled state survives the switch
    expect(
      screen.getByText(fa.dlEvaluate.probabilitiesLabel),
    ).toBeInTheDocument();
    const button = screen.getByRole("button", {
      name: fa.dlEvaluate.predictButton,
    });
    expect(button).toBeDisabled();

    // the empty-state pointer follows with the machine tokens
    // staying Latin inside the Persian prose
    const pointer = screen.getByText(/اول بالا را آموزش بدهید — پیش‌بینی‌ها از طریقِ/);
    expect(pointer.textContent ?? "").toContain("`POST /api/v1/ml/predict`");
    expect(pointer.textContent ?? "").toContain("`predict_proba`");
    expect(
      screen.queryByText(en.dlEvaluate.emptyState),
    ).not.toBeInTheDocument();
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    // the stage nav itself rides the flight-4 stage vocabulary, so
    // the Persian-labeled button opens the stage
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: "9 · ارزیابی — بررسیِ پیش‌بینی‌ها" }),
    );
    await waitFor(() => {
      expect(screen.getByText(fa.dlEvaluate.emptyState)).toBeInTheDocument();
    });
    expect(
      screen.queryByText(en.dlEvaluate.emptyState),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(fa.dlEvaluate.probabilitiesLabel),
    ).toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.dlEvaluate).sort()).toEqual(
      Object.keys(en.dlEvaluate).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    expect(en.dlEvaluate.probabilitiesLabel).toBe(
      "probabilities (classifiers only)",
    );
    expect(en.dlEvaluate.resultLineTemplate).toBe(
      "model {0} · {1} rows · the model's own training dataset",
    );
    expect(en.dlEvaluate.predictingLabel).toBe("Predicting…");

    // the machine tokens stay Latin inside the Persian prose
    for (const token of ["`POST /api/v1/ml/predict`", "`predict_proba`", "422"]) {
      expect(fa.dlEvaluate.emptyState).toContain(token);
    }

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.dlEvaluate)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
