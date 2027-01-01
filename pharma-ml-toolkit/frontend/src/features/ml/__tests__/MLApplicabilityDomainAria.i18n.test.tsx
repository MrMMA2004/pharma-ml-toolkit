import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r562 — the ML page's Applicability Domain ARIA lane,
 * the thirty-rounds aria-label firing opening) — the stage's ten
 * aria-labelled controls ride the live locale through the
 * ``mlApplicabilityDomain`` branch: the kNN sub-lane's two matrix
 * textareas + the metric select (``knnTrainMatrixAria``,
 * ``knnTestMatrixAria``, ``knnMetricAria``), the domain-box sub-lane's
 * metadata/rows textareas + the bridge-dataset select
 * (``boxMetadataAria``, ``boxRowsAria``, ``boxBridgeDatasetAria``), and
 * the drift sub-lane's four selects (``driftReferenceKindAria``,
 * ``driftReferenceModelAria``, ``driftReferenceDatasetAria``,
 * ``driftCurrentDatasetAria``).
 *
 * The English values are byte-identical to the page's pre-flight aria
 * literals; every VALUE stays machine — the seeded matrix/metadata/rows
 * textarea payloads, the k/percentile/metric bare request-key labels
 * (page-local, the n_jobs precedent), the euclidean/manhattan/cosine
 * option values, the dataset option names and row counts, and the
 * trained-model option names. The machine tokens (x_train, x_test, kNN,
 * JSON) stay Latin inside the Persian prose.
 *
 * Services are mocked at the network boundary only; the page, its
 * subcomponents, their state machines, and the DOM are the real ones.
 */

const datasetsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  view: vi.fn(),
  column: vi.fn(),
}));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: {
    list: datasetsMocks.list,
    view: datasetsMocks.view,
    column: datasetsMocks.column,
  },
}));

const mlMocks = vi.hoisted(() => ({
  trained: vi.fn(),
  catalog: vi.fn(),
  trainedView: vi.fn(),
  knnDomain: vi.fn(),
  domainBoxCheck: vi.fn(),
  drift: vi.fn(),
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
      knnDomain: mlMocks.knnDomain,
      domainBoxCheck: mlMocks.domainBoxCheck,
      drift: mlMocks.drift,
    },
  };
});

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
  name: "ad-fixture.csv",
  source_filename: "ad-fixture.csv",
  size_bytes: 512,
  shape: [12, 4],
  columns: ["smiles", "grp", "x"],
  target: "y",
  task: "regression",
  n_features: 1,
  feature_names: ["x"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: ["smiles", "grp"],
  summary: {},
  created_at: "2026-11-28T00:00:00Z",
};

/** The session's one trained regression model — arming the drift
 * reference-model select's option list. */
const TRAINED = {
  model_id: "tm-ad",
  name: "random_forest",
  task: "regression",
  dataset_id: "ds-1",
  target: "y",
  features: ["x"],
  n_train_rows: 8,
  best_params: {},
  cv_scores: null,
  cv_mean: null,
  cv_std: null,
  fit_seconds: 0.02,
  created_at: "2026-11-28T00:00:00Z",
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({
    datasets: [DATASET],
  });
  datasetsMocks.view.mockReset().mockResolvedValue(DATASET);
  datasetsMocks.column.mockReset();
  mlMocks.trained.mockReset().mockResolvedValue({ models: [TRAINED] });
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  mlMocks.trainedView.mockReset().mockResolvedValue(TRAINED);
  mlMocks.knnDomain.mockReset();
  mlMocks.domainBoxCheck.mockReset();
  mlMocks.drift.mockReset();
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the ML Applicability Domain ARIA lane under the live locale (r562)", () => {
  it("renders the stage's aria chrome from the dictionary with the machine knobs standing", async () => {
    await renderAtStage("Applicability Domain");

    // the kNN sub-lane's two matrices + the metric select carry their
    // accessible names from the branch (the pre-flight aria literals,
    // byte-identical)
    const trainArea = screen.getByLabelText(
      en.mlApplicabilityDomain.knnTrainMatrixAria,
    ) as HTMLTextAreaElement;
    const testArea = screen.getByLabelText(
      en.mlApplicabilityDomain.knnTestMatrixAria,
    ) as HTMLTextAreaElement;
    expect(trainArea).toBeInTheDocument();
    expect(testArea).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlApplicabilityDomain.knnMetricAria),
    ).toBeInTheDocument();

    // the seeded machine matrices survive (the payloads, never localized)
    expect(trainArea.value).toContain("1.2 0.4 38.5");
    expect(testArea.value).toContain("1.4 0.5 39.1");

    // the box sub-lane's two textareas + the bridge select carry their
    // names from the branch; the none-option rides the branch
    expect(
      screen.getByLabelText(en.mlApplicabilityDomain.boxMetadataAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlApplicabilityDomain.boxRowsAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlApplicabilityDomain.boxBridgeDatasetAria),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", {
        name: en.mlApplicabilityDomain.boxBridgeNoneOption,
      }),
    ).toBeInTheDocument();

    // the drift sub-lane's kind/model/current selects render (the
    // reference kind defaults to "model"); the reference-dataset select
    // arrives after the kind switch
    expect(
      screen.getByLabelText(en.mlApplicabilityDomain.driftReferenceKindAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlApplicabilityDomain.driftReferenceModelAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlApplicabilityDomain.driftCurrentDatasetAria),
    ).toBeInTheDocument();
    await userEvent.selectOptions(
      screen.getByLabelText(en.mlApplicabilityDomain.driftReferenceKindAria),
      "dataset",
    );
    expect(
      screen.getByLabelText(
        en.mlApplicabilityDomain.driftReferenceDatasetAria,
      ),
    ).toBeInTheDocument();

    // the machine knobs stay machine page-local (the bare request-key
    // labels + the option values, never dictionary chrome)
    expect(screen.getByText("k")).toBeInTheDocument();
    expect(screen.getByText("percentile")).toBeInTheDocument();
    expect(screen.getByText("metric")).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "euclidean" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "manhattan" }),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the aria names follow, the machine payloads survive", async () => {
    await renderAtStage("Applicability Domain");

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the kNN sub-lane's three aria names follow with the machine
    // tokens Latin inside the Persian prose
    const trainArea = screen.getByLabelText(
      fa.mlApplicabilityDomain.knnTrainMatrixAria,
    ) as HTMLTextAreaElement;
    expect(
      screen.getByLabelText(fa.mlApplicabilityDomain.knnTestMatrixAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlApplicabilityDomain.knnMetricAria),
    ).toBeInTheDocument();
    expect(fa.mlApplicabilityDomain.knnTrainMatrixAria).toContain("x_train");
    expect(fa.mlApplicabilityDomain.knnTestMatrixAria).toContain("x_test");
    expect(fa.mlApplicabilityDomain.knnMetricAria).toContain("kNN");

    // the seeded machine matrices survive the switch
    expect(trainArea.value).toContain("1.2 0.4 38.5");

    // the box + drift sub-lanes' aria names follow (the JSON token stays
    // Latin inside the Persian metadata aria)
    expect(
      screen.getByLabelText(fa.mlApplicabilityDomain.boxMetadataAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlApplicabilityDomain.boxRowsAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlApplicabilityDomain.boxBridgeDatasetAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlApplicabilityDomain.driftReferenceKindAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlApplicabilityDomain.driftReferenceModelAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlApplicabilityDomain.driftCurrentDatasetAria),
    ).toBeInTheDocument();
    await userEvent.selectOptions(
      screen.getByLabelText(fa.mlApplicabilityDomain.driftReferenceKindAria),
      "dataset",
    );
    expect(
      screen.getByLabelText(
        fa.mlApplicabilityDomain.driftReferenceDatasetAria,
      ),
    ).toBeInTheDocument();

    // the English aria names are gone (the switch is real, not additive)
    expect(
      screen.queryByLabelText(en.mlApplicabilityDomain.knnTrainMatrixAria),
    ).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlApplicabilityDomain).sort()).toEqual(
      Object.keys(en.mlApplicabilityDomain).sort(),
    );

    // the English frozen anchors (the pre-flight aria literals verbatim)
    for (const [key, literal] of Object.entries({
      "knnTrainMatrixAria": "the x_train matrix",
      "knnTestMatrixAria": "the x_test matrix",
      "knnMetricAria": "the kNN metric",
      "boxMetadataAria": "the persisted bundle's metadata JSON",
      "boxRowsAria": "the rows to check",
      "boxBridgeDatasetAria": "the box-bridge dataset",
      "driftReferenceKindAria": "the drift reference kind",
      "driftReferenceModelAria": "the drift reference model",
      "driftReferenceDatasetAria": "the drift reference dataset",
      "driftCurrentDatasetAria": "the drift current dataset",
    })) {
      expect((en.mlApplicabilityDomain as Record<string, string>)[key]).toBe(
        literal,
      );
    }

    // the machine tokens stay Latin inside the Persian aria prose
    expect(fa.mlApplicabilityDomain.knnTrainMatrixAria).toContain("x_train");
    expect(fa.mlApplicabilityDomain.knnTestMatrixAria).toContain("x_test");
    expect(fa.mlApplicabilityDomain.knnMetricAria).toContain("kNN");
    expect(fa.mlApplicabilityDomain.boxMetadataAria).toContain("JSON");

    // the Persian branch is real Persian (every new aria value carries
    // Arabic-script characters)
    for (const key of [
      "knnTrainMatrixAria",
      "knnTestMatrixAria",
      "knnMetricAria",
      "boxMetadataAria",
      "boxRowsAria",
      "boxBridgeDatasetAria",
      "driftReferenceKindAria",
      "driftReferenceModelAria",
      "driftReferenceDatasetAria",
      "driftCurrentDatasetAria",
    ] as const) {
      expect(
        /[\u0600-\u06FF]/.test(fa.mlApplicabilityDomain[key]),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
