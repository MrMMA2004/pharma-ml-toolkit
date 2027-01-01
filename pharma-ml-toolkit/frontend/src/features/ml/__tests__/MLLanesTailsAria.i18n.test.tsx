import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AlgorithmCatalogLane } from "@/features/ml/AlgorithmCatalogLane";
import { CleaningSamplingLane } from "@/features/ml/CleaningSamplingLane";
import { DistributionsLane } from "@/features/ml/DistributionsLane";
import { FeatureSelectionLane } from "@/features/ml/FeatureSelectionLane";
import { ResultExplainabilityLane } from "@/features/ml/ResultExplainabilityLane";
import type { DatasetView } from "@/services/datasets/client";
import type { TopKReportView, TrainedModelView } from "@/services/ml/client";
import type {
  AlgorithmCardView,
  AlgorithmCategoryView,
} from "@/services/ml/algorithmCatalog";
import type { DistributionCatalogView } from "@/services/ml/distributions";
import type {
  CleaningCatalogView,
  SamplingCatalogView,
} from "@/services/ml/dataCleaning";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r588 — the ML page's five small-lane ARIA tails, the
 * thirty-rounds aria-label firing) — the five annex lanes' aria chrome
 * rides the live locale through each lane's OWN branch:
 *
 * * ``mlDistributions`` — the Distributions card's five inputs
 *   (``familyKindAria``, ``evaluationPointsAria``,
 *   ``quantileProbabilitiesAria``, ``sampleSizeAria``, ``randomSeedAria``);
 * * ``mlFeatureSelection`` — the Feature Selection lane's four arias
 *   (``selectionMethodAria``, ``topKAria``, ``cvFoldsAria``,
 *   ``frequencyTableAria``);
 * * ``mlAlgorithmCatalog`` — the Algorithm Catalog lane's section aria
 *   (``laneSectionAria``) and its search input (``searchInputAria``);
 * * ``mlCleaningSampling`` — the Cleaning/Sampling lane's section aria
 *   (``laneSectionAria``);
 * * ``mlExplainability`` — the train result card's SHAP controls
 *   (``maxRowsAria``, ``figureArtifactsAria``).
 *
 * The English values are byte-identical to the lanes' pre-flight aria
 * literals; every VALUE stays machine — the kind option tokens, the
 * per-parameter aria template `${kind} parameter ${key}` (the backend's
 * own kind and parameter-key vocabulary), the category keys riding
 * ?category=, the design ids, the max-rows default, and the SHAP
 * engine/badge prose. The machine tokens (Top-K's k, fold, part25,
 * SHAP) stay Latin inside the Persian aria prose.
 *
 * Services are mocked at the network boundary only; the five components
 * bind the dictionary themselves (the standalone render IS the page's
 * lane), and the DOM is the real one.
 */

const distributionsMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  evaluate: vi.fn(),
  quantiles: vi.fn(),
  sample: vi.fn(),
  summary: vi.fn(),
  diagnostics: vi.fn(),
}));
vi.mock("@/services/ml/distributions", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/ml/distributions")>();
  return {
    ...actual,
    distributionsApi: {
      ...actual.distributionsApi,
      catalog: distributionsMocks.catalog,
      evaluate: distributionsMocks.evaluate,
      quantiles: distributionsMocks.quantiles,
      sample: distributionsMocks.sample,
      summary: distributionsMocks.summary,
      diagnostics: distributionsMocks.diagnostics,
    },
  };
});

const algorithmCatalogMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  search: vi.fn(),
}));
vi.mock("@/services/ml/algorithmCatalog", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/services/ml/algorithmCatalog")
    >();
  return {
    ...actual,
    algorithmsApi: {
      ...actual.algorithmsApi,
      catalog: algorithmCatalogMocks.catalog,
      search: algorithmCatalogMocks.search,
    },
  };
});

const cleaningMocks = vi.hoisted(() => ({
  cleaningCatalog: vi.fn(),
  preview: vi.fn(),
  apply: vi.fn(),
  undo: vi.fn(),
  derived: vi.fn(),
  samplingCatalog: vi.fn(),
  draw: vi.fn(),
}));
vi.mock("@/services/ml/dataCleaning", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/ml/dataCleaning")>();
  return {
    ...actual,
    cleaningApi: {
      ...actual.cleaningApi,
      catalog: cleaningMocks.cleaningCatalog,
      preview: cleaningMocks.preview,
      apply: cleaningMocks.apply,
      undo: cleaningMocks.undo,
      derived: cleaningMocks.derived,
    },
    samplingApi: {
      ...actual.samplingApi,
      catalog: cleaningMocks.samplingCatalog,
      draw: cleaningMocks.draw,
    },
  };
});

const mlMocks = vi.hoisted(() => ({
  featureSelection: vi.fn(),
  explain: vi.fn(),
}));
vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    mlApi: {
      ...actual.mlApi,
      featureSelection: mlMocks.featureSelection,
      explain: mlMocks.explain,
    },
  };
});

// the PlotlyFigure boundary stays stubbed (the chart family's own arias
// are the chart lane's machine vocabulary, outside this round's mandate)
vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: () => <div data-testid="plotly-stub" />,
}));

// one continuous family so the per-parameter aria template renders with
// the backend's own kind and parameter-key vocabulary
const DISTRIBUTIONS_CATALOG = {
  kinds: ["normal"],
  continuous: ["normal"],
  discrete: [],
  specs: {
    normal: {
      kind: "normal",
      family: "continuous",
      parameters: { mu: "the location", sigma: "the scale (must be > 0)" },
      units: "probability per unit",
    },
  },
} as unknown as DistributionCatalogView;

const CATEGORIES: AlgorithmCategoryView[] = [
  { category: "clustering", nAlgorithms: 5, algorithms: ["DBSCAN", "GAN"] },
];
const DBSCAN_CARD = {
  name: "DBSCAN",
  categories: ["clustering"],
  task: "clustering",
  schema: '{"dataset_id": str, "eps": float|null, "min_samples": int}',
  hyperparameters: {
    eps: "the neighborhood radius (blank = the k-distance estimate)",
    min_samples: "the core-point density floor",
  },
  validation: "noise report; silhouette only where k >= 2",
  resources: "sklearn.neighbors",
  limitations: "no k; noise rows labelled -1",
  persistence: "joblib through the save_model lane",
  engine: "sklearn.cluster.DBSCAN",
  status: "native",
  tags: ["density", "noise"],
} as unknown as AlgorithmCardView;
const ALL_CATALOG = {
  kind: "all",
  view: { categories: CATEGORIES, nEntries: 13 },
};
const CLUSTERING_ANSWER = {
  kind: "one",
  category: "clustering",
  cards: [DBSCAN_CARD],
};

const CLEANING_CATALOG: CleaningCatalogView = {
  kinds: [
    { kind: "rename", description: "rename columns", params: { mapping: "dict" }, learning: false },
    { kind: "missing", description: "handle nulls", params: { strategy: "drop_rows" }, learning: true },
  ],
  learningKinds: ["missing"],
  fitFrameRule: "learning operations fit on the training fold",
  dryRunRule: "the route applies learning ops on the training fold only",
  undoRule: "the route keeps an undo log of every applied op",
};

const SAMPLING_CATALOG: SamplingCatalogView = {
  honestyRule: "sampling never silently drops rows",
  probability: ["simple_random", "stratified"],
  nonProbability: ["convenience"],
  designs: {
    stratified: {
      design: "stratified", probability: true, representative: true,
      params: { stratum: "str (required)" },
      inclusion: "pi = n_h/N_h",
    },
  },
  splitsNote:
    "Sampling describes a population; the model splits live in pharmaml.ml.splits.",
};

const DATASET: DatasetView = {
  dataset_id: "ds-tails", name: "descriptors.csv", shape: [163, 8],
  columns: ["molwt", "logp", "tpsa"], feature_names: ["molwt", "logp", "tpsa"],
} as unknown as DatasetView;

const SUPERVISED_REPORT = {
  method: "f_classif",
  k: 2,
  cv: 5,
  randomState: null,
  featureIds: ["molwt", "logp", "tpsa"],
  engineVersion: "1.2.291",
  datasetId: "ds-tails",
  perFold: [
    {
      fold: 0,
      selected: ["molwt", "logp"],
      scores: { molwt: 12.1, logp: 8.2, tpsa: 1.1 },
    },
  ],
  frequency: [
    { feature: "molwt", foldsSelected: 5 },
    { feature: "logp", foldsSelected: 5 },
    { feature: "tpsa", foldsSelected: 0 },
  ],
  selectedColumns: ["molwt", "logp"],
  claimsPredictiveRelevance: true,
  selectionNote:
    "supervised scores are fit inside each CV fold (never on the full dataset)",
  scores: null,
  fewerThanKReason: null,
} as unknown as TopKReportView;

// a SHAP-covered tree family with no CV scores (the gallery chart stays
// out of this twin's mandate); the explainer controls render up front
const TRAINED_MODEL = {
  model_id: "mdl-rf-tails",
  name: "random_forest",
  task: "classification",
  dataset_id: "ds-tails",
  target: "y",
  features: ["x1", "x2"],
  n_train_rows: 24,
  best_params: {},
  cv_scores: null,
  cv_mean: null,
  cv_std: null,
  fit_seconds: 0.02,
  created_at: "2026-12-05T00:00:00Z",
} as unknown as TrainedModelView;

beforeEach(() => {
  vi.clearAllMocks();
  distributionsMocks.catalog.mockReset().mockResolvedValue(DISTRIBUTIONS_CATALOG);
  algorithmCatalogMocks.catalog.mockReset().mockImplementation(
    (category?: string) =>
      category ? Promise.resolve(CLUSTERING_ANSWER) : Promise.resolve(ALL_CATALOG),
  );
  algorithmCatalogMocks.search.mockReset();
  cleaningMocks.cleaningCatalog.mockReset().mockResolvedValue(CLEANING_CATALOG);
  cleaningMocks.derived.mockReset().mockResolvedValue([]);
  cleaningMocks.samplingCatalog.mockReset().mockResolvedValue(SAMPLING_CATALOG);
  mlMocks.featureSelection.mockReset();
  mlMocks.explain.mockReset();
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Render the five annex lanes together (each binds the dictionary
 * itself — the standalone render IS the page's lanes). */
function renderTheFiveLanes() {
  return render(
    <>
      <DistributionsLane />
      <FeatureSelectionLane selected={DATASET} />
      <AlgorithmCatalogLane />
      <CleaningSamplingLane />
      <ResultExplainabilityLane
        model={TRAINED_MODEL}
        onDownloadArtifact={vi.fn()}
      />
    </>,
  );
}

describe("the ML page's five small-lane ARIA tails under the live locale (r588)", () => {
  it("renders the fourteen arias from the dictionaries with the machine knobs standing", async () => {
    mlMocks.featureSelection.mockResolvedValue({
      mode: "sync",
      report: SUPERVISED_REPORT,
    });
    renderTheFiveLanes();

    // the catalogs settle before the aria assertions read the controls
    expect(await screen.findByRole("option", { name: "normal" })).toBeInTheDocument();
    await screen.findByText("DBSCAN");

    // the Distributions card's five inputs carry their accessible names
    // from the ``mlDistributions`` branch (byte-identical to the
    // pre-flight literals)
    for (const aria of [
      en.mlDistributions.familyKindAria,
      en.mlDistributions.evaluationPointsAria,
      en.mlDistributions.quantileProbabilitiesAria,
      en.mlDistributions.sampleSizeAria,
      en.mlDistributions.randomSeedAria,
    ]) {
      expect(screen.getByLabelText(aria)).toBeInTheDocument();
    }
    // the per-parameter aria template stays MACHINE (the backend's own
    // kind and parameter-key vocabulary, never localized)
    expect(
      screen.getByLabelText("normal parameter mu"),
    ).toBeInTheDocument();

    // the Feature Selection lane's three always-mounted controls
    expect(
      screen.getByLabelText(en.mlFeatureSelection.selectionMethodAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlFeatureSelection.topKAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlFeatureSelection.cvFoldsAria),
    ).toBeInTheDocument();

    // the Algorithm Catalog lane's section and search input
    expect(
      screen.getByRole("region", {
        name: en.mlAlgorithmCatalog.laneSectionAria,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", {
        name: en.mlAlgorithmCatalog.searchInputAria,
      }),
    ).toBeInTheDocument();

    // the Cleaning/Sampling lane's section
    expect(
      screen.getByRole("region", {
        name: en.mlCleaningSampling.laneSectionAria,
      }),
    ).toBeInTheDocument();
    // the design select's option VALUE stays the machine request key
    // (the display label rides the branch, the id never localizes)
    const designSelect = screen.getByLabelText(
      en.mlCleaningSampling.designLabel,
    ) as HTMLSelectElement;
    expect(designSelect).toHaveValue("stratified");
    expect(
      screen.getByRole("option", {
        name: en.mlCleaningSampling.designStratified,
      }),
    ).toBeInTheDocument();

    // the train result card's two SHAP controls; the max-rows default
    // and the explainer badge stay machine
    expect(
      screen.getByLabelText(en.mlExplainability.maxRowsAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlExplainability.figureArtifactsAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlExplainability.maxRowsAria),
    ).toHaveValue(200);
    expect(
      screen.getByText("explainer: shap.TreeExplainer (shap_summary)"),
    ).toBeInTheDocument();

    // the frequency table's aria renders with the report: the click
    // drive sends the machine request vocabulary (f_classif, k, cv)
    await userEvent.selectOptions(screen.getByLabelText("Execution mode"), "sync");
    await userEvent.click(
      screen.getByRole("button", { name: en.mlFeatureSelection.runButton }),
    );
    expect(
      await screen.findByLabelText(en.mlFeatureSelection.frequencyTableAria),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(mlMocks.featureSelection.mock.calls[0]?.[0]).toMatchObject({
        datasetId: "ds-tails",
        k: 3,
        method: "f_classif",
        cv: 5,
        mode: "sync",
      });
    });

    // the Algorithm Catalog chip click sends the MACHINE category key
    // (the request vocabulary, never the label)
    await userEvent.click(
      screen.getByRole("button", { name: /Clustering \(unsupervised\) \(5\)/ }),
    );
    expect(algorithmCatalogMocks.catalog).toHaveBeenLastCalledWith(
      "clustering",
    );
  });

  it("switches to Persian at runtime: the fourteen aria names follow, the machine vocabulary survives", async () => {
    mlMocks.featureSelection.mockResolvedValue({
      mode: "sync",
      report: SUPERVISED_REPORT,
    });
    renderTheFiveLanes();
    expect(await screen.findByRole("option", { name: "normal" })).toBeInTheDocument();
    await screen.findByText("DBSCAN");

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the Distributions card's five Persian arias (the kind option
    // tokens stay machine Latin under the Persian locale)
    for (const aria of [
      fa.mlDistributions.familyKindAria,
      fa.mlDistributions.evaluationPointsAria,
      fa.mlDistributions.quantileProbabilitiesAria,
      fa.mlDistributions.sampleSizeAria,
      fa.mlDistributions.randomSeedAria,
    ]) {
      expect(screen.getByLabelText(aria)).toBeInTheDocument();
    }
    expect(
      screen.queryByLabelText(en.mlDistributions.familyKindAria),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("option", { name: "normal" })).toBeInTheDocument();
    // the machine parameter aria template stays English under fa
    expect(
      screen.getByLabelText("normal parameter mu"),
    ).toBeInTheDocument();

    // the Feature Selection lane's three always-mounted Persian arias
    expect(
      screen.getByLabelText(fa.mlFeatureSelection.selectionMethodAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlFeatureSelection.topKAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlFeatureSelection.cvFoldsAria),
    ).toBeInTheDocument();

    // the frequency table: the fa-phase click drive lands the report;
    // its aria rides the Persian branch while the machine rows stand
    await userEvent.click(
      screen.getByRole("button", { name: fa.mlFeatureSelection.runButton }),
    );
    expect(
      await screen.findByLabelText(fa.mlFeatureSelection.frequencyTableAria),
    ).toBeInTheDocument();
    expect(screen.getAllByText("5/5").length).toBe(2);

    // the Algorithm Catalog lane's Persian section + search arias
    expect(
      screen.getByRole("region", {
        name: fa.mlAlgorithmCatalog.laneSectionAria,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", {
        name: fa.mlAlgorithmCatalog.searchInputAria,
      }),
    ).toBeInTheDocument();
    // the catalog's own entry names stay machine
    expect(screen.getByText("DBSCAN")).toBeInTheDocument();

    // the Cleaning/Sampling lane's Persian section aria
    expect(
      screen.getByRole("region", {
        name: fa.mlCleaningSampling.laneSectionAria,
      }),
    ).toBeInTheDocument();
    // the design select's VALUE stays the machine request key under the
    // Persian locale while its display label rides the branch
    const designSelect = screen.getByLabelText(
      fa.mlCleaningSampling.designLabel,
    ) as HTMLSelectElement;
    expect(designSelect).toHaveValue("stratified");
    expect(
      screen.getByRole("option", {
        name: fa.mlCleaningSampling.designStratified,
      }),
    ).toBeInTheDocument();

    // the train result card's two Persian SHAP arias with the machine
    // badge and the machine max-rows default standing
    expect(
      screen.getByLabelText(fa.mlExplainability.maxRowsAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlExplainability.figureArtifactsAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlExplainability.maxRowsAria),
    ).toHaveValue(200);
    expect(
      screen.getByText("explainer: shap.TreeExplainer (shap_summary)"),
    ).toBeInTheDocument();
  });

  it(
    "the data guards: the identical key inventories, the English frozen anchors, the Persian real, the tokens Latin",
    () => {
      // the identical key inventories (a missing or extra key is a red test)
      expect(Object.keys(fa.mlDistributions).sort()).toEqual(
        Object.keys(en.mlDistributions).sort(),
      );
      expect(Object.keys(fa.mlFeatureSelection).sort()).toEqual(
        Object.keys(en.mlFeatureSelection).sort(),
      );
      expect(Object.keys(fa.mlAlgorithmCatalog).sort()).toEqual(
        Object.keys(en.mlAlgorithmCatalog).sort(),
      );
      expect(Object.keys(fa.mlCleaningSampling).sort()).toEqual(
        Object.keys(en.mlCleaningSampling).sort(),
      );
      expect(Object.keys(fa.mlExplainability).sort()).toEqual(
        Object.keys(en.mlExplainability).sort(),
      );

      // the English frozen anchors (the pre-flight aria literals verbatim)
      expect(en.mlDistributions.familyKindAria).toBe("Distribution kind");
      expect(en.mlDistributions.evaluationPointsAria).toBe(
        "Evaluation points",
      );
      expect(en.mlDistributions.quantileProbabilitiesAria).toBe(
        "Quantile probabilities",
      );
      expect(en.mlDistributions.sampleSizeAria).toBe("Sample size");
      expect(en.mlDistributions.randomSeedAria).toBe("Random seed");
      expect(en.mlFeatureSelection.selectionMethodAria).toBe(
        "The selection method",
      );
      expect(en.mlFeatureSelection.topKAria).toBe("The top-k bound");
      expect(en.mlFeatureSelection.cvFoldsAria).toBe(
        "The cross-validation fold count",
      );
      expect(en.mlFeatureSelection.frequencyTableAria).toBe(
        "The selection frequency table",
      );
      expect(en.mlAlgorithmCatalog.laneSectionAria).toBe(
        "Algorithm catalog",
      );
      expect(en.mlAlgorithmCatalog.searchInputAria).toBe("Search algorithms");
      expect(en.mlCleaningSampling.laneSectionAria).toBe(
        "Data cleaning and sampling",
      );
      expect(en.mlExplainability.maxRowsAria).toBe("SHAP max rows");
      expect(en.mlExplainability.figureArtifactsAria).toBe(
        "SHAP figure artifacts",
      );

      // the machine tokens stay Latin inside the Persian aria prose
      expect(fa.mlFeatureSelection.topKAria).toContain("top-k");
      expect(fa.mlFeatureSelection.cvFoldsAria).toContain("fold");
      expect(fa.mlFeatureSelection.cvFoldsAria).toContain("cross-validation");
      expect(fa.mlAlgorithmCatalog.laneSectionAria).toContain("کاتالوگِ الگوریتم‌ها");
      expect(fa.mlCleaningSampling.laneSectionAria).toContain("پاک‌سازیِ داده");
      expect(fa.mlExplainability.maxRowsAria).toContain("SHAP");
      expect(fa.mlExplainability.figureArtifactsAria).toContain("SHAP");

      // the Persian branches are real Persian (every value carries
      // Arabic-script characters)
      for (const [branchName, branch] of Object.entries({
        mlDistributions: fa.mlDistributions,
        mlFeatureSelection: fa.mlFeatureSelection,
        mlAlgorithmCatalog: fa.mlAlgorithmCatalog,
        mlCleaningSampling: fa.mlCleaningSampling,
        mlExplainability: fa.mlExplainability,
      })) {
        // the explainability branch carries four machine-in-both
        // column-header tokens (headerNTest/headerNCovered/
        // headerPredictionSet/headerSetSize — the r525 lane's own
        // adjudication) — exempt exactly those from the Persian rule
        const machineInBoth = new Set([
          "headerNTest",
          "headerNCovered",
          "headerPredictionSet",
          "headerSetSize",
        ]);
        for (const [key, value] of Object.entries(
          branch as Record<string, string>,
        )) {
          if (branchName === "mlExplainability" && machineInBoth.has(key)) {
            continue;
          }
          expect(
            /[\u0600-\u06FF]/.test(value),
            `the ${branchName}.${key} value is not real Persian`,
          ).toBe(true);
        }
      }
    },
  );
});
