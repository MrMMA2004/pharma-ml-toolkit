import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r566 — the ML page's semi-supervised regression ARIA
 * lane, the thirty-rounds aria-label firing) — the part26 R21 regression
 * card's seven parameter controls carry their accessible names from the
 * ``mlSemiSupervised`` branch: the base-estimator select
 * (``regressionBaseEstimatorAria``), the mask-fraction input
 * (``regressionMaskFractionAria``), the ensemble-size input
 * (``regressionEnsembleSizeAria``), the accept-quantile input
 * (``regressionAcceptQuantileAria``), the max-iterations input
 * (``regressionMaxIterationsAria``), the holdout-fraction input
 * (``regressionHoldoutFractionAria``), and the random-state input
 * (``regressionRandomStateAria``).
 *
 * The English values are byte-identical to the page's pre-flight aria
 * literals; every VALUE stays machine — the seeded number defaults, the
 * base-estimator option keys from the registry, and the marker-native
 * PLACEHOLDER (a pure machine value — the masked multi-task lane's own
 * marker token, never localized, no dictionary key staged for it). The
 * bare request-key visible labels (mask_fraction, ensemble_size,
 * accept_quantile, max_iter, holdout_fraction, random state) stay
 * machine page-local (the n_jobs precedent).
 *
 * Services are mocked at the network boundary only; the page, its
 * subcomponents, their state machines, and the DOM are the real ones.
 */

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn(), view: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list, view: datasetsMocks.view },
}));

const mlMocks = vi.hoisted(() => ({
  trained: vi.fn(),
  catalog: vi.fn(),
  semiSupervisedRegressionTrain: vi.fn(),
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
      semiSupervisedRegressionTrain: mlMocks.semiSupervisedRegressionTrain,
    },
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

vi.mock("@/services/artifacts/client", async () => {
  const { createArtifactsClientMock } = await import("@/test/artifactsClientMock");
  return createArtifactsClientMock();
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

const REGRESSION_DATASET: DatasetView = {
  dataset_id: "ds-ssr",
  name: "ssr-fixture.csv",
  source_filename: "ssr-fixture.csv",
  size_bytes: 640,
  shape: [60, 3],
  columns: ["smiles", "x", "y"],
  target: "y",
  task: "regression",
  n_features: 1,
  feature_names: ["x"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: ["smiles"],
  summary: {},
  created_at: "2026-12-06T00:00:00Z",
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({
    datasets: [REGRESSION_DATASET],
  });
  datasetsMocks.view.mockReset().mockResolvedValue(REGRESSION_DATASET);
  mlMocks.trained.mockReset().mockResolvedValue({ models: [] });
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  mlMocks.semiSupervisedRegressionTrain.mockReset();
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Open the semi-supervised stage with the regression fixture dataset
 * selected — the row click at the Select Dataset stage drives the
 * selection exactly the way a user does (the regression card arms). */
async function openSemiRegression(): Promise<void> {
  await renderAtStage("Select Dataset");
  await waitFor(() => {
    expect(datasetsMocks.list).toHaveBeenCalled();
  });
  await userEvent.click(screen.getAllByText(REGRESSION_DATASET.name)[0]!);
  await waitFor(() => {
    expect(datasetsMocks.view).toHaveBeenCalledWith("ds-ssr");
  });
  await userEvent.click(
    screen.getByRole("button", { name: /Semi-supervised Learning/ }),
  );
}

describe("the ML semi-supervised regression ARIA lane under the live locale (r566)", () => {
  it("renders the regression card's aria chrome from the dictionary with the machine knobs standing", async () => {
    await openSemiRegression();

    // the regression card arms over the regression fixture (the
    // classification card's refusal lane is the mirror case)
    expect(
      screen.getByText(en.mlSemiSupervised.regressionTitle),
    ).toBeInTheDocument();

    // the seven parameter controls carry their accessible names from
    // the branch (the pre-flight aria literals, byte-identical)
    expect(
      screen.getByLabelText(en.mlSemiSupervised.regressionBaseEstimatorAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlSemiSupervised.regressionMaskFractionAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlSemiSupervised.regressionEnsembleSizeAria),
    ).toHaveValue(5);
    expect(
      screen.getByLabelText(en.mlSemiSupervised.regressionAcceptQuantileAria),
    ).toHaveValue(0.5);
    expect(
      screen.getByLabelText(en.mlSemiSupervised.regressionMaxIterationsAria),
    ).toHaveValue(5);
    expect(
      screen.getByLabelText(en.mlSemiSupervised.regressionHoldoutFractionAria),
    ).toHaveValue(0.3);
    expect(
      screen.getByLabelText(en.mlSemiSupervised.regressionRandomStateAria),
    ).toHaveValue(42);

    // the marker-native placeholder stays a MACHINE value (the masked
    // multi-task lane's own marker token — never a dictionary key)
    const maskFraction = screen.getByLabelText(
      en.mlSemiSupervised.regressionMaskFractionAria,
    ) as HTMLInputElement;
    expect(maskFraction.placeholder).toBe("marker-native");

    // the bare request-key visible labels stay machine page-local
    expect(screen.getByText("mask_fraction")).toBeInTheDocument();
    expect(screen.getByText("ensemble_size")).toBeInTheDocument();
    expect(screen.getByText("accept_quantile")).toBeInTheDocument();
    expect(screen.getByText("max_iter")).toBeInTheDocument();
    expect(screen.getByText("holdout_fraction")).toBeInTheDocument();
    expect(screen.getByText("random state")).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the aria names follow, the machine knobs survive", async () => {
    await openSemiRegression();

    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the seven aria names follow the branch with the machine number
    // defaults surviving in the inputs
    expect(
      screen.getByLabelText(fa.mlSemiSupervised.regressionBaseEstimatorAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlSemiSupervised.regressionMaskFractionAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlSemiSupervised.regressionEnsembleSizeAria),
    ).toHaveValue(5);
    expect(
      screen.getByLabelText(fa.mlSemiSupervised.regressionAcceptQuantileAria),
    ).toHaveValue(0.5);
    expect(
      screen.getByLabelText(fa.mlSemiSupervised.regressionMaxIterationsAria),
    ).toHaveValue(5);
    expect(
      screen.getByLabelText(fa.mlSemiSupervised.regressionHoldoutFractionAria),
    ).toHaveValue(0.3);
    expect(
      screen.getByLabelText(fa.mlSemiSupervised.regressionRandomStateAria),
    ).toHaveValue(42);
    expect(
      screen.queryByLabelText(
        en.mlSemiSupervised.regressionMaskFractionAria,
      ),
    ).not.toBeInTheDocument();

    // the marker-native placeholder stays machine through the switch
    const maskFraction = screen.getByLabelText(
      fa.mlSemiSupervised.regressionMaskFractionAria,
    ) as HTMLInputElement;
    expect(maskFraction.placeholder).toBe("marker-native");
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlSemiSupervised).sort()).toEqual(
      Object.keys(en.mlSemiSupervised).sort(),
    );

    // the English frozen anchors (the pre-flight aria literals verbatim)
    for (const [key, literal] of Object.entries({
      "regressionBaseEstimatorAria": "the semi-supervised regression base estimator",
      "regressionMaskFractionAria": "the semi-supervised regression mask fraction",
      "regressionEnsembleSizeAria": "the semi-supervised regression ensemble size",
      "regressionAcceptQuantileAria": "the semi-supervised regression accept quantile",
      "regressionMaxIterationsAria": "the semi-supervised regression max iterations",
      "regressionHoldoutFractionAria": "the semi-supervised regression holdout fraction",
      "regressionRandomStateAria": "the semi-supervised regression random state",
    })) {
      expect((en.mlSemiSupervised as Record<string, string>)[key]).toBe(literal);
    }

    // the Persian aria values are real Persian (Arabic-script characters)
    for (const key of [
      "regressionBaseEstimatorAria",
      "regressionMaskFractionAria",
      "regressionEnsembleSizeAria",
      "regressionAcceptQuantileAria",
      "regressionMaxIterationsAria",
      "regressionHoldoutFractionAria",
      "regressionRandomStateAria",
    ] as const) {
      expect(
        /[\u0600-\u06FF]/.test(fa.mlSemiSupervised[key]),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
