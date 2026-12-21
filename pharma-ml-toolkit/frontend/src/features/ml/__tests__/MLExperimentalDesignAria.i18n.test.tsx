import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r569 + the r570 sweep's factor/goal templates — the ML
 * page's experimental-design ARIA lane, the thirty-rounds aria-label
 * firing) — the RSM stage's aria chrome rides the live locale through
 * the ``mlExperimentalDesign`` branch: the fifteen static labels (the
 * design select ``designAria``, the alpha-type select
 * ``alphaTypeAria``, the center-points/seed inputs
 * (``centerPointsAria``, ``seedAria``), the randomize/blocks checkboxes
 * (``randomizeAria``, ``blocksAria``), the dataset select
 * ``datasetAria``, the confidence input ``confidenceAria``, the predict
 * model-id/points controls (``predictModelIdAria``, ``predictPointsAria``),
 * and the contour factor-x/factor-y/mode/grid/response controls
 * (``contourFactorXAria``, ``contourFactorYAria``, ``contourModeAria``,
 * ``contourGridAria``, ``contourResponseAria``)) plus the eleven
 * template arias staged by the r570 sweep (``factorNameAriaTemplate``,
 * ``factorLowAriaTemplate``, ``factorHighAriaTemplate``,
 * ``factorUnitAriaTemplate``, ``removeFactorAriaTemplate``,
 * ``responseColumnAriaTemplate``, ``goalForAriaTemplate``,
 * ``lowForAriaTemplate``, ``highForAriaTemplate``,
 * ``targetForAriaTemplate``, ``weightForAriaTemplate``) with the
 * machine factor indices, column names, and response names riding the
 * {0} slots.
 *
 * The English values are byte-identical to the page's pre-flight aria
 * literals; every VALUE stays machine — the demo factor names/ranges/
 * units, the design and run-type vocabulary, the factor indices, the
 * response names, the goal option values, and the JSON points
 * placeholder (a pure VALUE). The machine token (rsm) stays Latin
 * inside the Persian prose; the bare ``design``/``mode`` visible labels
 * stay machine page-local (the n_jobs precedent).
 *
 * Services are mocked at the network boundary only; the page, its
 * subcomponents, their state machines, and the DOM are the real ones.
 */

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list },
}));

const mlMocks = vi.hoisted(() => ({
  trained: vi.fn(),
  catalog: vi.fn(),
  rsmRegistry: vi.fn(),
  rsmDesign: vi.fn(),
  rsmFit: vi.fn(),
  rsmPredict: vi.fn(),
  rsmContour: vi.fn(),
  rsmOptimize: vi.fn(),
  rsmModels: vi.fn(),
  rsmExport: vi.fn(),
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
      rsmRegistry: mlMocks.rsmRegistry,
      rsmDesign: mlMocks.rsmDesign,
      rsmFit: mlMocks.rsmFit,
      rsmPredict: mlMocks.rsmPredict,
      rsmContour: mlMocks.rsmContour,
      rsmOptimize: mlMocks.rsmOptimize,
      rsmModels: mlMocks.rsmModels,
      rsmExport: mlMocks.rsmExport,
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

const DATASET: DatasetView = {
  dataset_id: "ds-1", name: "doe-fixture.csv", source_filename: "doe-fixture.csv",
  size_bytes: 512, shape: [12, 4], columns: ["smiles", "grp", "x"], target: "y",
  task: "regression", n_features: 1, feature_names: ["x"], classes: null, class_counts: null,
  dropped_columns: [], categorical_columns: ["smiles", "grp"], summary: {},
  created_at: "2026-11-28T00:00:00Z",
};

const DEMO_FACTORS = [
  { name: "temperature_c", low: 50.0, high: 90.0, unit: "degC" },
  { name: "ph", low: 5.0, high: 9.0, unit: "pH" },
  { name: "substrate_mM", low: 10.0, high: 50.0, unit: "mM" },
];

const RSM_REGISTRY = {
  designs: [
    {
      key: "ccd",
      label: "Central Composite Design",
      alpha_types: ["rotatable", "faced", "custom"],
      min_factors: 2,
      max_factors: 10,
      runs_formula: "2^k + 2k + centers (x replicates)",
      blocking: true,
      note: "the classic CCD: the axial runs sit OUTSIDE the declared ranges",
    },
    {
      key: "box_behnken",
      label: "Box-Behnken Design",
      alpha_types: null,
      min_factors: 3,
      max_factors: 10,
      runs_formula: "4 * k(k-1)/2 + centers (x replicates)",
      blocking: false,
      note: "all levels inside [-1, +1]",
    },
    {
      key: "full_factorial",
      label: "Full 2^k Factorial",
      alpha_types: null,
      min_factors: 2,
      max_factors: 8,
      runs_formula: "2^k + centers (x replicates)",
      blocking: false,
      note: "the first-order screen",
    },
  ],
  goals: ["maximize", "minimize", "target", "range"],
  model: {
    order: "second-order polynomial in coded factors",
    terms: "1 intercept + k linear + k(k-1)/2 interaction + k quadratic",
    term_count_formula: "1 + 2k + k(k-1)/2",
  },
  bounds: {
    min_factors: 2,
    max_factors: 10,
    max_design_runs: 512,
    max_responses: 8,
    grid_points: [5, 60],
    confidence: "(0.5, 1.0)",
    max_constraints: 16,
    seed: [0, 2147483647],
  },
  demo_dataset: {
    name: "synthetic-rsm-demo",
    synthetic: true,
    factors: DEMO_FACTORS.map((f) => ({
      ...f,
      center: (f.low + f.high) / 2,
      half_range: (f.high - f.low) / 2,
    })),
    responses: ["yield_pct", "purity_pct"],
    runs: 17,
    design: "ccd rotatable (2^3 + 2*3 axial + 3 centers, un-randomised)",
    noise: false,
    note: "the KNOWN noise-free quadratic surfaces",
  },
  scope_statement:
    "RSM is a designed-experiment modelling discipline — NOT the generic multi-response ML",
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [DATASET] });
  mlMocks.trained.mockReset().mockResolvedValue({ models: [] });
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  mlMocks.rsmRegistry.mockReset().mockResolvedValue(RSM_REGISTRY);
  mlMocks.rsmDesign.mockReset();
  mlMocks.rsmFit.mockReset();
  mlMocks.rsmPredict.mockReset();
  mlMocks.rsmContour.mockReset();
  mlMocks.rsmOptimize.mockReset();
  mlMocks.rsmModels.mockReset().mockResolvedValue({ models: [] });
  mlMocks.rsmExport.mockReset();
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the ML experimental-design ARIA lane under the live locale (r569)", () => {
  it("renders the RSM stage's aria chrome from the dictionary with the machine knobs standing", async () => {
    await renderAtStage("Experimental Design & Response Surface");
    await waitFor(() => {
      expect(screen.getByText(/The part17 §6 \(R1\) lane/)).toBeInTheDocument();
    });

    // the fifteen static arias come from the branch (the pre-flight
    // aria literals, byte-identical); the machine defaults survive in
    // the inputs
    expect(
      screen.getByLabelText(en.mlExperimentalDesign.designAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlExperimentalDesign.alphaTypeAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlExperimentalDesign.centerPointsAria),
    ).toHaveValue(3);
    expect(
      screen.getByLabelText(en.mlExperimentalDesign.seedAria),
    ).toHaveValue(42);
    expect(
      screen.getByLabelText(en.mlExperimentalDesign.randomizeAria),
    ).toBeChecked();
    expect(
      screen.getByLabelText(en.mlExperimentalDesign.blocksAria),
    ).not.toBeChecked();
    expect(
      screen.getByLabelText(en.mlExperimentalDesign.datasetAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlExperimentalDesign.confidenceAria),
    ).toHaveValue(0.95);
    expect(
      screen.getByLabelText(en.mlExperimentalDesign.predictModelIdAria),
    ).toBeInTheDocument();
    const pointsArea = screen.getByLabelText(
      en.mlExperimentalDesign.predictPointsAria,
    ) as HTMLTextAreaElement;
    expect(pointsArea).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlExperimentalDesign.contourFactorXAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlExperimentalDesign.contourFactorYAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlExperimentalDesign.contourModeAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlExperimentalDesign.contourGridAria),
    ).toHaveValue(21);
    expect(
      screen.getByLabelText(en.mlExperimentalDesign.contourResponseAria),
    ).toBeInTheDocument();

    // the JSON points placeholder stays a MACHINE value (never a key)
    expect(pointsArea.placeholder).toBe(
      '[{"temperature_c": 70, "ph": 7, "substrate_mM": 30}]',
    );

    // the factor editor's template arias carry the machine factor
    // indices in the {0} slots with the demo values standing
    expect(
      screen.getByLabelText("rsm factor 1 name"),
    ).toHaveValue("temperature_c");
    expect(screen.getByLabelText("rsm factor 1 low")).toHaveValue(50);
    expect(screen.getByLabelText("rsm factor 2 high")).toHaveValue(9);
    expect(screen.getByLabelText("rsm factor 3 unit")).toHaveValue("mM");
    expect(
      screen.getByLabelText("rsm remove factor 1"),
    ).toBeInTheDocument();

    // the goal editor's template arias carry the machine response names
    // in the {0} slots with the machine option values standing
    const goalSelect = screen.getByLabelText(
      "rsm goal for yield_pct",
    ) as HTMLSelectElement;
    expect(goalSelect.value).toBe("maximize");
    // empty number inputs read as null (the input is type="number")
    expect(screen.getByLabelText("rsm low for yield_pct")).toHaveValue(null);
    expect(screen.getByLabelText("rsm high for purity_pct")).toHaveValue(null);
    expect(screen.getByLabelText("rsm target for purity_pct")).toBeDisabled();
    expect(screen.getByLabelText("rsm weight for yield_pct")).toHaveValue(1);

    // the fit's dataset select arms the response-column checkboxes —
    // their template aria carries the machine column names
    await userEvent.selectOptions(
      screen.getByLabelText(en.mlExperimentalDesign.datasetAria),
      "ds-1",
    );
    expect(
      screen.getByLabelText("rsm response column smiles"),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText("rsm response column x"),
    ).toBeInTheDocument();

    // the machine design labels + the bare visible labels stay machine
    expect(
      screen.getByRole("option", { name: "Central Composite Design" }),
    ).toBeInTheDocument();
    expect(screen.getByText("design")).toBeInTheDocument();
    expect(screen.getByText("mode")).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the aria names follow, the machine knobs survive", async () => {
    await renderAtStage("Experimental Design & Response Surface");
    await waitFor(() => {
      expect(screen.getByText(/The part17 §6 \(R1\) lane/)).toBeInTheDocument();
    });

    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the fifteen static arias follow the branch with the machine
    // defaults surviving
    expect(
      screen.getByLabelText(fa.mlExperimentalDesign.designAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlExperimentalDesign.centerPointsAria),
    ).toHaveValue(3);
    expect(
      screen.getByLabelText(fa.mlExperimentalDesign.seedAria),
    ).toHaveValue(42);
    expect(
      screen.getByLabelText(fa.mlExperimentalDesign.contourGridAria),
    ).toHaveValue(21);
    expect(
      screen.queryByLabelText(en.mlExperimentalDesign.designAria),
    ).not.toBeInTheDocument();

    // the rsm machine token stays Latin inside the Persian aria prose
    expect(fa.mlExperimentalDesign.designAria).toContain("rsm");
    expect(fa.mlExperimentalDesign.contourModeAria).toContain("rsm");

    // the factor/goal template arias follow with the machine factor
    // indices and response names riding the {0} slots
    expect(
      screen.getByLabelText(
        fa.mlExperimentalDesign.factorNameAriaTemplate.replace("{0}", "1"),
      ),
    ).toHaveValue("temperature_c");
    expect(
      screen.getByLabelText(
        fa.mlExperimentalDesign.factorLowAriaTemplate.replace("{0}", "1"),
      ),
    ).toHaveValue(50);
    expect(
      screen.getByLabelText(
        fa.mlExperimentalDesign.factorHighAriaTemplate.replace("{0}", "2"),
      ),
    ).toHaveValue(9);
    expect(
      screen.getByLabelText(
        fa.mlExperimentalDesign.factorUnitAriaTemplate.replace("{0}", "3"),
      ),
    ).toHaveValue("mM");
    const goalSelect = screen.getByLabelText(
      fa.mlExperimentalDesign.goalForAriaTemplate.replace(
        "{0}",
        "yield_pct",
      ),
    ) as HTMLSelectElement;
    expect(goalSelect.value).toBe("maximize");
    expect(
      screen.getByLabelText(
        fa.mlExperimentalDesign.weightForAriaTemplate.replace(
          "{0}",
          "yield_pct",
        ),
      ),
    ).toHaveValue(1);
    expect(
      screen.queryByLabelText("rsm goal for yield_pct"),
    ).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlExperimentalDesign).sort()).toEqual(
      Object.keys(en.mlExperimentalDesign).sort(),
    );

    // the English frozen anchors (the pre-flight aria literals verbatim)
    for (const [key, literal] of Object.entries({
      "designAria": "rsm design",
      "alphaTypeAria": "rsm alpha type",
      "centerPointsAria": "rsm center points",
      "seedAria": "rsm seed",
      "randomizeAria": "rsm randomize",
      "blocksAria": "rsm blocks",
      "datasetAria": "rsm dataset",
      "confidenceAria": "rsm confidence",
      "predictModelIdAria": "rsm predict model id",
      "predictPointsAria": "rsm predict points",
      "contourFactorXAria": "rsm contour factor x",
      "contourFactorYAria": "rsm contour factor y",
      "contourModeAria": "rsm contour mode",
      "contourGridAria": "rsm contour grid",
      "contourResponseAria": "rsm contour response",
      "factorNameAriaTemplate": "rsm factor {0} name",
      "factorLowAriaTemplate": "rsm factor {0} low",
      "factorHighAriaTemplate": "rsm factor {0} high",
      "factorUnitAriaTemplate": "rsm factor {0} unit",
      "removeFactorAriaTemplate": "rsm remove factor {0}",
      "responseColumnAriaTemplate": "rsm response column {0}",
      "goalForAriaTemplate": "rsm goal for {0}",
      "lowForAriaTemplate": "rsm low for {0}",
      "highForAriaTemplate": "rsm high for {0}",
      "targetForAriaTemplate": "rsm target for {0}",
      "weightForAriaTemplate": "rsm weight for {0}",
    })) {
      expect((en.mlExperimentalDesign as Record<string, string>)[key]).toBe(
        literal,
      );
    }

    // the rsm machine token stays Latin inside every Persian aria value
    for (const key of [
      "designAria",
      "alphaTypeAria",
      "centerPointsAria",
      "seedAria",
      "randomizeAria",
      "blocksAria",
      "datasetAria",
      "confidenceAria",
      "predictModelIdAria",
      "predictPointsAria",
      "contourFactorXAria",
      "contourFactorYAria",
      "contourModeAria",
      "contourGridAria",
      "contourResponseAria",
      "factorNameAriaTemplate",
      "factorLowAriaTemplate",
      "factorHighAriaTemplate",
      "factorUnitAriaTemplate",
      "removeFactorAriaTemplate",
      "responseColumnAriaTemplate",
      "goalForAriaTemplate",
      "lowForAriaTemplate",
      "highForAriaTemplate",
      "targetForAriaTemplate",
      "weightForAriaTemplate",
    ] as const) {
      expect(fa.mlExperimentalDesign[key]).toContain("rsm");
      expect(
        /[\u0600-\u06FF]/.test(fa.mlExperimentalDesign[key]),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
