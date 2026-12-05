import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowDownToLine,
  Activity,
  Braces,
  Brain,
  ClipboardCheck,
  Database,
  Dna,
  Filter,
  FlaskConical,
  GitCompare,
  Info,
  Layers,
  Network,
  Pill,
  Radar,
  Scale,
  SlidersHorizontal,
  Sparkles,
  Target,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DemoDataSection } from "@/components/demo/DemoDataSection";
import { SuggestedValueInput } from "@/components/inputs/SuggestedValueInput";
import { HelpTerm } from "@/components/help/HelpTerm";
import {
  ReinforceLane,
  UnsupervisedLearningLane,
} from "@/features/ml/UnsupervisedLearningLane";
import { DistributionsLane } from "@/features/ml/DistributionsLane";
import { CleaningSamplingLane } from "@/features/ml/CleaningSamplingLane";
import { AlgorithmCatalogLane } from "@/features/ml/AlgorithmCatalogLane";
import { FeatureSelectionLane } from "@/features/ml/FeatureSelectionLane";
import { AdCatalogLane } from "@/features/ml/AdCatalogLane";
import { RunLineage } from "@/components/runs/RunLineage";
import { ModelRegistry } from "@/components/registry/ModelRegistry";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useJob } from "@/hooks/useJobTracking";
import { jobsApi } from "@/services/jobs/client";
import { api, ApiError } from "@/services/api/client";
import { getSettingsStore } from "@/services/settings/store";
import {
  datasetsApi,
  type DatasetView,
  type SplitStrategy,
} from "@/services/datasets/client";
import {
  artifactsApi,
  parseArtifactView,
  type ArtifactView,
} from "@/services/artifacts/client";
import { EvaluationCharts, formatValue, buildPredictionExportRows } from "@/components/evaluation/EvaluationCharts";
import {
  AD_MAX_FEATURES,
  ADMET_MAX_SMILES,
  DTA_MAX_PAIRS,
  EXPLAIN_MAX_ROWS,
  mlApi,
  modelEvaluationApi,
  MODEL_EVALUATION_CONDITIONAL_LITERALS,
  parseADAnalyzeResult,
  parseSemiSupervisedResult,
  parseSemiSupervisedEvaluation,
  parseTrainResult,
  parseWilliamsResult,
  type ADAnalyzeResult,
  type ADFrameRow,
  type DomainBoxReport,
  type DriftResult,
  type KnnDomainResult,
  type KnnMetric,
  type ConformalClassificationResult,
  type ConformalIntervalRow,
  type ConformalRegressionResult,
  type DriftFeatureRow,
  type ModelEvaluationCatalog,
  type AdmetEndpointsResponse,
  type AdmetScoreResponse,
  type AdmetScoreRow,
  type DtaFeaturesResponse,
  type DtaPairCard,
  type DtaRegistryResponse,
  type DrugResponseAnalyzeResponse,
  type DrugResponseRegistryResponse,
  type ExplainResult,
  type ModelCatalogEntry,
  type MultiobjectiveOptimizeResponse,
  type MultiobjectiveRegistryResponse,
  type MultiobjectiveTrialRow,
  type MultiresponseModelView,
  type MultiresponsePredictResponse,
  type MultiresponseRegistryResponse,
  type MultiresponseResidualBlock,
  type MultiresponseTrainResponse,
  type RsmContourResponse,
  type RsmDesignResponse,
  type RsmFitResponse,
  type RsmGoalSpec,
  type RsmModelView,
  type RsmOptimizeResponse,
  type RsmPredictResponse,
  type RsmRegistryResponse,
  type PredictResponse,
  type PharmacogenomicsAnalyzeResponse,
  type PharmacogenomicsRegistryResponse,
  type RepurposingRegistryResponse,
  type RepurposingScreenResponse,
  type SemiSupervisedEvaluation,
  type SemiSupervisedRegressionView,
  type SemiSupervisedView,
  type TrainSplitBlock,
  type TrainedModelView,
  type WilliamsFrameRow,
  type WilliamsResultPayload,
  type WilliamsTestRow,
  type WorkflowRunRecordView,
  type WorkflowRunsResponse,
  type WorkflowStepsResponse,
  type WorkflowTemplateView,
  type WorkflowTemplatesResponse,
  type WorkflowValidateResponse,
  WORKFLOW_JOB_MAX_NODES,
  WORKFLOW_MAX_SEED,
  WORKFLOW_MAX_SYNTHETIC,
  WORKFLOW_MIN_SYNTHETIC,
  WORKFLOW_SYNC_MAX_NODES,
  parseWorkflowRunRecord,
} from "@/services/ml/client";
import type { components } from "@/types/api.d";
import { WorkflowArtifactsCard } from "@/components/artifacts/WorkflowArtifactsCard";
import {
  PlotlyFigure,
  type PlotPoint,
  type PlotTrace,
} from "@/components/charts/PlotlyFigure";

/**
 * The Machine Learning workspace — part11 §11.2's complete sequential
 * workflow:
 *
 * Select Dataset → Target & Features → Preprocess → Configure
 * Split/CV → Algorithm → Hyperparameters → Train → Evaluate →
 * Compare → Applicability Domain → ADMET Profile → Drug–Target
 * Interaction → Drug Repurposing → Cancer Cell-Line Drug Response →
 * Pharmacogenomics → Multi-objective Optimization → Workflow
 * Builder → Semi-supervised Learning → Explainability → Export
 *
 * Every control below executes the REAL backend through the typed
 * service layer (no fabricated data, no disabled pretend buttons):
 * the catalog/train/predict lanes ride routes/ml.py, the AD stage
 * rides routes/applicability_domain.py with x_test assembled through
 * the bounded column bridge, the semi-supervised lane rides
 * routes/semi_supervised.py behind the backend's own
 * classification-only gate, the explainability stage rides the
 * /ml/explain SHAP lane (the real shap_summary engine over a bounded
 * sample — the r289 queue row, closed), the drug-repurposing lane
 * rides routes/repurposing.py over the seeded SYNTHETIC screen
 * (every predicted value a labelled model estimate), the cancer
 * cell-line drug-response lane rides routes/drugresponse.py over
 * the seeded SYNTHETIC screen (the bilinear CaDRReS-style fit, the
 * sensitivity ranking, the biomarker readout, and the
 * cross-cell-line folds — every predicted value a labelled model
 * estimate, one response scale only), the multi-objective
 * optimization lane rides routes/multiobjective.py over the seeded
 * SYNTHETIC frame (the Pareto front with its aligned crowding, the
 * exact 2-D hypervolume indicator, the per-objective trade-off
 * corners — every objective value a labelled statistic), and the
 * export registers a real table artifact downloaded through the
 * token-header lane with digest verification.
 */

type VisualizationTableRequest = components["schemas"]["VisualizationTableRequest"];

/** The backend's own table-export row cap (visualization.py's `_MAX_ROWS`). */
const TABLE_EXPORT_MAX_ROWS = 5000;

/** The repurposing screen's parameter block (the route's own defaults). */
type RepurposingParams = {
  n_cells: number;
  n_drugs: number;
  n_features: number;
  n_factors: number;
  lr: number;
  max_epochs: number;
  noise: number;
  observed: number;
  seed: number;
  top_k: number;
  profiles: number;
};

const REPURPOSING_DEFAULTS: RepurposingParams = {
  n_cells: 12,
  n_drugs: 8,
  n_features: 6,
  n_factors: 3,
  lr: 0.05,
  max_epochs: 200,
  noise: 0.3,
  observed: 0.8,
  seed: 42,
  top_k: 5,
  profiles: 3,
};

/**
 * part23 Stage D §6.3 — one parameter's full contract for the shared
 * SuggestedValueInput: sentence-case label, one-line scientific
 * explanation (§6.4), suggestion set, and the range mirrored from the
 * route's own pydantic schema (never invented here).
 */
type ParamSpec<K extends string> = {
  readonly key: K;
  readonly label: string;
  readonly explanation: string;
  /** Suggested starting values — every one inside the mirrored range. */
  readonly suggestions: readonly number[];
  readonly step: number;
  /** The backend schema's own inclusive bounds (omitted = none declared). */
  readonly min?: number;
  readonly max?: number;
  readonly integer?: boolean;
  /** The schema's own default, surfaced on the hint line and in the list. */
  readonly defaultValue: number;
};

/**
 * The repurposing stage's numeric controls. Every bound mirrors
 * routes/repurposing.py RepurposingScreenRequest verbatim: n_cells
 * `ge=4, le=_MAX_CELLS(40)`, n_drugs `ge=3, le=30`, n_features
 * `ge=2, le=20`, n_factors `ge=1, le=10`, lr `ge=0.001, le=0.5`,
 * max_epochs `ge=1, le=1000`, noise `ge=0, le=2.0`, observed
 * `ge=0.3, le=1.0`, seed `ge=0, le=2147483647`, top_k `ge=1, le=10`,
 * profiles `ge=1, le=8`. The continuous knobs (lr) carry a log-spaced
 * suggestion set anchored on the route's own default (0.05) and the
 * CaDRReS paper's runs (lr=0.01, f=10, 500 epochs — the registry's
 * own note); the discrete ones anchor on the schema's endpoints.
 */
const RP_FIELDS: readonly ParamSpec<keyof RepurposingParams>[] = [
  {
    key: "n_cells",
    label: "Cell lines",
    explanation:
      "Rows of the synthetic screen — each cell line contributes one genomic profile and one IC50 entry per drug.",
    suggestions: [8, 12, 24, 40],
    step: 1,
    min: 4,
    max: 40,
    integer: true,
    defaultValue: 12,
  },
  {
    key: "n_drugs",
    label: "Drugs",
    explanation:
      "Columns of the synthetic cell × drug IC50 matrix the recommender factorises.",
    suggestions: [4, 8, 16, 30],
    step: 1,
    min: 3,
    max: 30,
    integer: true,
    defaultValue: 8,
  },
  {
    key: "n_features",
    label: "Genomic features",
    explanation:
      "Baseline feature columns per cell line that drive the recommender's feature side.",
    suggestions: [4, 6, 12, 20],
    step: 1,
    min: 2,
    max: 20,
    integer: true,
    defaultValue: 6,
  },
  {
    key: "n_factors",
    label: "Latent factors",
    explanation:
      "Dimension of the shared cell–drug latent space the factorisation learns (the CaDRReS paper's f=10 runs sit at the cap).",
    suggestions: [3, 5, 10],
    step: 1,
    min: 1,
    max: 10,
    integer: true,
    defaultValue: 3,
  },
  {
    key: "lr",
    label: "Learning rate",
    explanation:
      "Step size of the matrix-factorisation gradient updates; the paper's runs used 0.01.",
    suggestions: [0.001, 0.01, 0.05, 0.1],
    step: 0.001,
    min: 0.001,
    max: 0.5,
    defaultValue: 0.05,
  },
  {
    key: "max_epochs",
    label: "Max epochs",
    explanation:
      "Pass ceiling of the fit — training stops early once the observed RMSE stops improving.",
    suggestions: [50, 100, 200, 500, 1000],
    step: 10,
    min: 1,
    max: 1000,
    integer: true,
    defaultValue: 200,
  },
  {
    key: "noise",
    label: "Noise scale",
    explanation:
      "Standard deviation of the Gaussian noise mixed into the synthetic IC50 values — higher noise makes the recovery harder.",
    suggestions: [0, 0.1, 0.3, 0.5, 1],
    step: 0.05,
    min: 0,
    max: 2,
    defaultValue: 0.3,
  },
  {
    key: "observed",
    label: "Observed share",
    explanation:
      "Fraction of cell–drug entries the fit sees; the rest are held out and predicted.",
    suggestions: [0.3, 0.5, 0.8, 1],
    step: 0.05,
    min: 0.3,
    max: 1,
    defaultValue: 0.8,
  },
  {
    key: "seed",
    label: "Seed",
    explanation:
      "Fixes the screen's RNG so the same geometry and the same fit reproduce.",
    suggestions: [0, 42, 123, 2024],
    step: 1,
    min: 0,
    max: 2147483647,
    integer: true,
    defaultValue: 42,
  },
  {
    key: "top_k",
    label: "Top-k per profile",
    explanation:
      "Ranked candidates returned per cell profile, most sensitive (lowest predicted IC50) first.",
    suggestions: [1, 5, 10],
    step: 1,
    min: 1,
    max: 10,
    integer: true,
    defaultValue: 5,
  },
  {
    key: "profiles",
    label: "Profiles",
    explanation:
      "How many cell-line profiles get a ranked candidate table in the answer.",
    suggestions: [1, 3, 8],
    step: 1,
    min: 1,
    max: 8,
    integer: true,
    defaultValue: 3,
  },
];

/** The drug-response analyze's parameter block (the route's own defaults). */
type DrugResponseParams = {
  n_cells: number;
  n_drugs: number;
  n_features: number;
  n_factors: number;
  lr: number;
  epochs: number;
  l2: number;
  noise: number;
  observed: number;
  seed: number;
  top_k: number;
  profiles: number;
  n_folds: number;
};

const DRUG_RESPONSE_DEFAULTS: DrugResponseParams = {
  n_cells: 12,
  n_drugs: 4,
  n_features: 8,
  n_factors: 3,
  lr: 0.1,
  epochs: 200,
  l2: 0.001,
  noise: 0.05,
  observed: 0.85,
  seed: 42,
  top_k: 5,
  profiles: 3,
  n_folds: 3,
};

/**
 * The drug-response stage's numeric controls. Every bound mirrors
 * routes/drugresponse.py DrugResponseAnalyzeRequest verbatim:
 * n_cells `ge=4, le=40`, n_drugs `ge=2, le=30`, n_features
 * `ge=2, le=20`, n_factors `ge=1, le=10`, lr `ge=0.001, le=0.5`,
 * epochs `ge=1, le=1000`, l2 `ge=0.0, le=1.0`, noise `ge=0.0,
 * le=0.5`, observed `ge=0.5, le=1.0`, seed `ge=0, le=2147483647`,
 * top_k `ge=1, le=10`, profiles `ge=1, le=8`, n_folds `ge=2, le=5`.
 * The continuous knobs (lr, l2) carry log-spaced suggestion sets
 * anchored on the schema's own defaults.
 */
const DR_FIELDS: readonly ParamSpec<keyof DrugResponseParams>[] = [
  {
    key: "n_cells",
    label: "Cell lines",
    explanation:
      "Rows of the synthetic screen — the bilinear model pools them through shared cell factors.",
    suggestions: [8, 12, 24, 40],
    step: 1,
    min: 4,
    max: 40,
    integer: true,
    defaultValue: 12,
  },
  {
    key: "n_drugs",
    label: "Drugs",
    explanation:
      "Columns of the synthetic cell × drug response-score matrix.",
    suggestions: [2, 4, 12, 30],
    step: 1,
    min: 2,
    max: 30,
    integer: true,
    defaultValue: 4,
  },
  {
    key: "n_features",
    label: "Genomic features",
    explanation:
      "Feature columns composing the biomarker readout (the composed W w_d weights).",
    suggestions: [4, 8, 12, 20],
    step: 1,
    min: 2,
    max: 20,
    integer: true,
    defaultValue: 8,
  },
  {
    key: "n_factors",
    label: "Latent factors",
    explanation:
      "Rank of the bilinear cell–drug factorisation — the dimension of the shared latent space.",
    suggestions: [3, 5, 10],
    step: 1,
    min: 1,
    max: 10,
    integer: true,
    defaultValue: 3,
  },
  {
    key: "lr",
    label: "Learning rate",
    explanation:
      "Step size of the gradient updates over the observed entries.",
    suggestions: [0.001, 0.01, 0.05, 0.1],
    step: 0.001,
    min: 0.001,
    max: 0.5,
    defaultValue: 0.1,
  },
  {
    key: "epochs",
    label: "Epochs",
    explanation:
      "Full passes of the fit over the observed entries.",
    suggestions: [50, 100, 200, 500, 1000],
    step: 10,
    min: 1,
    max: 1000,
    integer: true,
    defaultValue: 200,
  },
  {
    key: "l2",
    label: "L2 penalty",
    explanation:
      "Ridge shrinkage on the factor weights — larger values trade fit for stability.",
    suggestions: [0, 0.0001, 0.001, 0.01, 0.1],
    step: 0.001,
    min: 0,
    max: 1,
    defaultValue: 0.001,
  },
  {
    key: "noise",
    label: "Noise scale",
    explanation:
      "Standard deviation of the Gaussian noise mixed into the synthetic response scores.",
    suggestions: [0, 0.05, 0.1, 0.25, 0.5],
    step: 0.01,
    min: 0,
    max: 0.5,
    defaultValue: 0.05,
  },
  {
    key: "observed",
    label: "Observed share",
    explanation:
      "Fraction of cell–drug entries the fit sees — the rest are held out and predicted.",
    suggestions: [0.5, 0.75, 0.85, 1],
    step: 0.05,
    min: 0.5,
    max: 1,
    defaultValue: 0.85,
  },
  {
    key: "seed",
    label: "Seed",
    explanation:
      "Fixes the synthetic screen and the fit's RNG so the run reproduces.",
    suggestions: [0, 42, 123, 2024],
    step: 1,
    min: 0,
    max: 2147483647,
    integer: true,
    defaultValue: 42,
  },
  {
    key: "top_k",
    label: "Top-k per profile",
    explanation:
      "Ranked drugs returned per cell profile, highest predicted sensitivity score first.",
    suggestions: [1, 5, 10],
    step: 1,
    min: 1,
    max: 10,
    integer: true,
    defaultValue: 5,
  },
  {
    key: "profiles",
    label: "Profiles",
    explanation:
      "Cell profiles whose ranked drug tables are returned in the answer.",
    suggestions: [1, 3, 8],
    step: 1,
    min: 1,
    max: 8,
    integer: true,
    defaultValue: 3,
  },
  {
    key: "n_folds",
    label: "CV folds",
    explanation:
      "Cross-cell-line folds behind the generalization RMSE — folds split cell lines, so folds may not exceed the cell count.",
    suggestions: [2, 3, 5],
    step: 1,
    min: 2,
    max: 5,
    integer: true,
    defaultValue: 3,
  },
];

/** The pharmacogenomics analyze's parameter block (the route's own defaults). */
type PharmacogenomicsParams = {
  seed: number;
  top_k: number;
};

const PHARMACOGENOMICS_DEFAULTS: PharmacogenomicsParams = {
  seed: 42,
  top_k: 5,
};

/**
 * The pharmacogenomics stage's numeric controls. Bounds mirror
 * routes/pharmacogenomics.py PharmacogenomicsAnalyzeRequest: seed
 * `ge=0, le=_MAX_SEED(2147483647)`, top_k `ge=1, le=_MAX_TOP_K(20)`.
 */
const PG_FIELDS: readonly ParamSpec<keyof PharmacogenomicsParams>[] = [
  {
    key: "seed",
    label: "Seed",
    explanation:
      "Fixes the synthetic screen the ANOVA runs over, so the association table reproduces.",
    suggestions: [0, 42, 123, 2024],
    step: 1,
    min: 0,
    max: 2147483647,
    integer: true,
    defaultValue: 42,
  },
  {
    key: "top_k",
    label: "Top associations",
    explanation:
      "Rows carried into the top-associations table, sorted by p-value.",
    suggestions: [5, 10, 20],
    step: 1,
    min: 1,
    max: 20,
    integer: true,
    defaultValue: 5,
  },
];

/** The multiobjective optimize's parameter block (the route's own
 * defaults — the two default dimensions ride as editable integral
 * randint bounds). */
type MultiobjectiveParams = {
  model: string;
  task: "classification" | "regression";
  objectives: string[];
  sampler: "random" | "tpe";
  weight_mode: "spread" | "random";
  n_trials: number;
  cv: number;
  seed: number;
  n_weight_vectors: number;
  shortlist_keep: number;
  n_estimators_low: number;
  n_estimators_high: number;
  max_depth_low: number;
  max_depth_high: number;
};

const MULTIOBJECTIVE_DEFAULTS: MultiobjectiveParams = {
  model: "random_forest",
  task: "classification",
  objectives: ["score", "fit_seconds"],
  sampler: "tpe",
  weight_mode: "spread",
  n_trials: 20,
  cv: 3,
  seed: 42,
  n_weight_vectors: 8,
  shortlist_keep: 5,
  n_estimators_low: 10,
  n_estimators_high: 80,
  max_depth_low: 2,
  max_depth_high: 10,
};

/** The multiobjective lane's numeric keys (the four dimension-bound
 * rows ride as editable integral randint bounds). */
type MultiobjectiveNumberKey =
  | "n_trials"
  | "cv"
  | "seed"
  | "n_weight_vectors"
  | "shortlist_keep"
  | "n_estimators_low"
  | "n_estimators_high"
  | "max_depth_low"
  | "max_depth_high";

/**
 * The multiobjective stage's numeric controls. Bounds mirror
 * routes/multiobjective.py MultiObjectiveOptimizeRequest verbatim:
 * n_trials `ge=1, le=_MAX_TRIALS(60)`, cv `ge=2, le=_MAX_CV(5)`,
 * seed `ge=0, le=2147483647`, n_weight_vectors `ge=2, le=32`,
 * shortlist_keep `ge=1, le=10`. The four dimension-bound rows carry
 * NO min/max: SpaceDimension declares only `low < high` (an integral
 * rule, gated client-side) — no numeric bound exists to mirror, so
 * none is invented; the suggestions anchor on the schema's own
 * default dimensions (n_estimators 10..80, max_depth 2..10).
 */
const MO_FIELDS: readonly ParamSpec<MultiobjectiveNumberKey>[] = [
  {
    key: "n_trials",
    label: "Trials",
    explanation:
      "Candidate configurations the study evaluates — each is scored by its cross-validated objectives.",
    suggestions: [10, 20, 40, 60],
    step: 1,
    min: 1,
    max: 60,
    integer: true,
    defaultValue: 20,
  },
  {
    key: "cv",
    label: "CV folds",
    explanation:
      "Folds behind every trial's cross-validated objective values.",
    suggestions: [2, 3, 5],
    step: 1,
    min: 2,
    max: 5,
    integer: true,
    defaultValue: 3,
  },
  {
    key: "seed",
    label: "Seed",
    explanation:
      "Fixes the synthetic frame and the sampler's draws so the front reproduces.",
    suggestions: [0, 42, 123, 2024],
    step: 1,
    min: 0,
    max: 2147483647,
    integer: true,
    defaultValue: 42,
  },
  {
    key: "n_weight_vectors",
    label: "Weight vectors",
    explanation:
      "MOEA/D simplex weights that spread the search across the objectives.",
    suggestions: [4, 8, 16, 32],
    step: 1,
    min: 2,
    max: 32,
    integer: true,
    defaultValue: 8,
  },
  {
    key: "shortlist_keep",
    label: "Shortlist keep",
    explanation:
      "Front members kept after the crowding-distance prune — the sparse, well-spread corners.",
    suggestions: [1, 3, 5, 10],
    step: 1,
    min: 1,
    max: 10,
    integer: true,
    defaultValue: 5,
  },
  {
    key: "n_estimators_low",
    label: "n_estimators low",
    explanation:
      "Inclusive lower bound of the n_estimators search dimension (integral, low < high).",
    suggestions: [10, 25, 50],
    step: 1,
    integer: true,
    defaultValue: 10,
  },
  {
    key: "n_estimators_high",
    label: "n_estimators high",
    explanation:
      "Inclusive upper bound of the n_estimators search dimension (integral, low < high).",
    suggestions: [50, 80, 200],
    step: 1,
    integer: true,
    defaultValue: 80,
  },
  {
    key: "max_depth_low",
    label: "max_depth low",
    explanation:
      "Inclusive lower bound of the max_depth search dimension (integral, low < high).",
    suggestions: [2, 3, 5],
    step: 1,
    integer: true,
    defaultValue: 2,
  },
  {
    key: "max_depth_high",
    label: "max_depth high",
    explanation:
      "Inclusive upper bound of the max_depth search dimension (integral, low < high).",
    suggestions: [6, 10, 20],
    step: 1,
    integer: true,
    defaultValue: 10,
  },
];

/** The tunable-objective checkboxes (the backend's own ledger keys). */
const MO_OBJECTIVES: readonly string[] = [
  "score",
  "fit_seconds",
  "score_seconds",
];

/** The multiobjective lane's trial table — the front and the
 * crowding-pruned shortlist share the same honest shape: the
 * objective-named value columns, the scalar, and the crowding cell
 * (boundary members carry the +inf extremes and read as
 * "boundary", an interior null reads as "null" — never a zero
 * spread). */
function MoTrialTable({
  rows,
  objectiveNames,
}: {
  rows: readonly MultiobjectiveTrialRow[];
  objectiveNames: readonly string[];
}) {
  return (
    <table className="mt-1 w-full text-xs">
      <thead>
        <tr className="text-[var(--color-muted-foreground)]">
          <th className="py-1 text-left font-normal">#</th>
          <th className="text-left font-normal">params</th>
          {objectiveNames.map((name) => (
            <th key={name} className="text-right font-normal">
              {name}
            </th>
          ))}
          <th className="text-right font-normal">scalar</th>
          <th className="text-right font-normal">crowding</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr
            key={row.number}
            className="border-t border-[var(--color-border)]"
          >
            <td className="py-1 font-mono">{row.number}</td>
            <td className="font-mono">
              {Object.entries(row.params)
                .map(([name, value]) => `${name}=${value}`)
                .join(", ")}
            </td>
            {row.values.map((value, i) => (
              <td key={i} className="text-right font-mono">
                {value.toFixed(3)}
              </td>
            ))}
            <td className="text-right font-mono">
              {row.scalar?.toFixed(3) ?? "null"}
            </td>
            <td className="text-right font-mono">
              {row.crowding_is_boundary
                ? "boundary"
                : (row.crowding?.toFixed(3) ?? "null")}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * ML-2 — the distance-only lane's own matrix parser: one row per
 * line, whitespace/comma-separated finite numbers, every malformed
 * cell a labeled error (the paste lanes' own convention).
 */
function parseMatrixLines(text: string, label: string): number[][] {
  const rows: number[][] = [];
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
  lines.forEach((line, i) => {
    const cells = line.split(/[\s,]+/).filter((cell) => cell !== "");
    const row: number[] = [];
    cells.forEach((cell, j) => {
      const value = Number(cell);
      if (!Number.isFinite(value)) {
        throw new Error(
          `${label} row ${i + 1}, cell ${j + 1}: "${cell}" is not a finite number`,
        );
      }
      row.push(value);
    });
    if (row.length < 2) {
      throw new Error(
        `${label} row ${i + 1}: a matrix row needs at least 2 feature columns`,
      );
    }
    rows.push(row);
  });
  return rows;
}

/**
 * ML-2 — the box lane's own JSON parsers: the metadata block is one
 * JSON object (the persisted bundle's sidecar), the rows are one JSON
 * object per line; every malformed line is a labeled error.
 */
function parseJsonObject(text: string, label: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(`${label}: ${(error as Error).message}`);
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error(`${label}: expected a single JSON object`);
  }
  return parsed as Record<string, unknown>;
}

function parseJsonRowLines(text: string): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = [];
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
  lines.forEach((line, i) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch (error) {
      throw new Error(`rows line ${i + 1}: ${(error as Error).message}`);
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      throw new Error(`rows line ${i + 1}: expected a JSON object row`);
    }
    rows.push(parsed as Record<string, unknown>);
  });
  return rows;
}

/**
 * ML-2 — the distance-only lane's own editable samples (twelve
 * train rows + three query rows over three descriptor columns, the
 * honest 10-row minimum the route itself enforces).
 */
const KNN_TRAIN_SAMPLE = [
  "1.2 0.4 38.5", "1.6 0.7 41.2", "2.1 1.1 44.9", "2.8 1.4 47.0",
  "3.3 1.9 49.8", "3.9 2.2 52.6", "4.4 2.6 55.1", "5.0 3.0 57.4",
  "5.7 3.4 59.9", "6.2 3.7 62.3", "6.9 4.1 64.8", "7.5 4.5 67.2",
].join("\n");

const KNN_TEST_SAMPLE = [
  "1.4 0.5 39.1", "6.8 4.0 64.2", "12.9 9.5 118.6",
].join("\n");

/**
 * ML-2 — the box lane's own editable samples: a persisted bundle's
 * metadata block (the sidecar `save_model` writes, `feature_ranges`
 * inside) + three query rows (one below the box, one above it, one
 * inside).
 */
const BOX_METADATA_SAMPLE = JSON.stringify(
  {
    name: "rf-solubility",
    task: "regression",
    features: ["molwt", "logp", "tpsa"],
    feature_ranges: {
      molwt: { min: 130.2, max: 614.6 },
      logp: { min: -2.1, max: 7.4 },
      tpsa: { min: 0.0, max: 155.9 },
    },
  },
  null,
  2,
);

const BOX_ROWS_SAMPLE = [
  { molwt: 250.3, logp: 2.4, tpsa: 46.5 },
  { molwt: 720.9, logp: 1.1, tpsa: 88.0 },
  { molwt: 180.2, logp: -3.5, tpsa: 21.6 },
]
  .map((row) => JSON.stringify(row))
  .join("\n");

function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    const detail =
      typeof error.detail === "object" && error.detail !== null
        ? JSON.stringify(error.detail)
        : String(error.detail);
    return `API ${error.status}: ${detail}`;
  }
  return error instanceof Error ? error.message : String(error);
}

/** A dismissible error banner (§8.3: clear, actionable errors). */
function ErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="rounded-md border border-[var(--color-destructive)] bg-[var(--color-destructive)]/10 px-3 py-2 text-sm text-[var(--color-foreground)]"
    >
      <span className="font-medium">Request failed:</span>{" "}
      <span className="text-[var(--color-muted-foreground)]">{message}</span>
    </div>
  );
}

/** The §13 live job card: WS-driven state, progress, cancel, result relay. */
function JobRunCard({
  jobId,
  resultLabel,
  onResult,
}: {
  jobId: string;
  resultLabel: string;
  onResult: (result: unknown) => void;
}) {
  const { snapshot, cancel } = useJob(jobId);
  const relayed = useRef(false);
  const [relayError, setRelayError] = useState<string | null>(null);
  const view = snapshot?.view ?? null;

  useEffect(() => {
    if (
      view !== null &&
      view.state === "COMPLETED" &&
      view.result_ready &&
      !relayed.current
    ) {
      relayed.current = true;
      jobsApi
        .result(jobId)
        .then((response) => onResult(response.result))
        .catch((error) => setRelayError(describeError(error)));
    }
  }, [view, jobId, onResult]);

  if (view === null) {
    return <p className="text-sm text-[var(--color-muted-foreground)]">Tracking job…</p>;
  }
  const terminal = view.state === "COMPLETED" || view.state === "CANCELLED" || view.state === "FAILED";
  return (
    <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] font-semibold tracking-wide text-[var(--color-muted-foreground)]">
          {view.state}
        </span>
        <span className="text-xs text-[var(--color-muted-foreground)]">
          {view.operation} · {resultLabel}
        </span>
        {!terminal ? (
          <Button size="sm" variant="outline" onClick={() => void cancel()}>
            Cancel
          </Button>
        ) : null}
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--color-muted)]">
        <div
          className="h-full rounded-full bg-[var(--color-primary)] transition-[width]"
          style={{ width: `${Math.min(100, Math.max(0, view.progress))}%` }}
        />
      </div>
      <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
        {view.progress}% · {view.stage || "queued"}
      </p>
      {view.error !== null ? (
        <p className="mt-2 text-xs text-[var(--color-destructive)]">{view.error}</p>
      ) : null}
      {relayError !== null ? <ErrorBanner message={relayError} /> : null}
    </div>
  );
}

/** A numbered workflow stage header (§11.2's fixed order). */
function StageHeader({
  index,
  title,
  hint,
  icon,
  children,
}: {
  index: number;
  title: string;
  hint: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-8">
      <div className="flex items-center gap-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--color-muted)] text-xs font-semibold text-[var(--color-muted-foreground)]">
          {index}
        </span>
        <h2 className="text-lg font-semibold text-[var(--color-foreground)]">{title}</h2>
        <span className="text-xs text-[var(--color-muted-foreground)]">{hint}</span>
        <span aria-hidden className="flex items-center text-[var(--color-muted-foreground)]">{icon}</span>
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}



/**
 * Validate the hyperparameter overrides BEFORE any request fires
 * (§8.1): empty → null (the registry's own defaults); a JSON object
 * → the overrides; anything else → the thrown reason the inline
 * error renders verbatim.
 */
function validateModelParams(text: string): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (trimmed === "") {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (error) {
    throw new Error(
      `invalid JSON — ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    Array.isArray(parsed)
  ) {
    throw new Error(
      "model_params must be a JSON object of estimator parameter overrides, or empty for the registry's own defaults",
    );
  }
  return parsed as Record<string, unknown>;
}

/** The physchem panel's own display order (11 properties, the
 * backend's own key set — never renamed here). */
const ADMET_PHYSCHEM_ORDER: readonly string[] = [
  "molecular_weight",
  "logP",
  "hydrogen_bond_acceptors",
  "hydrogen_bond_donors",
  "Lipinski",
  "QED",
  "stereo_centers",
  "tpsa",
  "PAINS_alert",
  "BRENK_alert",
  "NIH_alert",
] as const;

const ADMET_PHYSCHEM_LABELS: Readonly<Record<string, string>> = {
  molecular_weight: "MW (Da)",
  logP: "Crippen LogP",
  hydrogen_bond_acceptors: "H-bond acceptors",
  hydrogen_bond_donors: "H-bond donors",
  Lipinski: "Lipinski (of 4)",
  QED: "QED",
  stereo_centers: "stereo centres",
  tpsa: "TPSA (A²)",
  PAINS_alert: "PAINS alerts",
  BRENK_alert: "BRENK alerts",
  NIH_alert: "NIH alerts",
};

/** One molecule's ADMET scorecard row — the honest per-row verdict. */
function AdmetMoleculeCard({ row }: { row: AdmetScoreRow }) {
  if (!row.valid) {
    return (
      <div className="mt-3 rounded-lg border border-[var(--color-border)] p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-[var(--color-foreground)]">
            {row.smiles}
          </span>
          <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
            invalid SMILES — reported per-row
          </span>
        </div>
        <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
          {row.error}
        </p>
      </div>
    );
  }
  const alertTotal =
    (row.physchem["PAINS_alert"] ?? 0) +
    (row.physchem["BRENK_alert"] ?? 0) +
    (row.physchem["NIH_alert"] ?? 0);
  return (
    <div className="mt-3 rounded-lg border border-[var(--color-border)] p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs text-[var(--color-foreground)]">
          {row.smiles}
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          valid
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          Lipinski {row.physchem["Lipinski"] ?? 0}/4
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          {alertTotal} structural alerts (PAINS/BRENK/NIH)
        </span>
      </div>
      <div className="mt-2 grid gap-x-6 gap-y-1 md:grid-cols-2">
        <table className="w-full border-collapse text-xs">
          <tbody>
            {ADMET_PHYSCHEM_ORDER.slice(0, 6).map((key) => (
              <tr key={key}>
                <td className="py-0.5 pr-3 text-[var(--color-muted-foreground)]">
                  {ADMET_PHYSCHEM_LABELS[key] ?? key}
                </td>
                <td className="py-0.5 text-right font-mono text-[var(--color-foreground)]">
                  {(row.physchem[key] ?? 0).toFixed(
                    key === "molecular_weight" || key === "tpsa" ? 1 : 2,
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <table className="w-full border-collapse text-xs">
          <tbody>
            {ADMET_PHYSCHEM_ORDER.slice(6).map((key) => (
              <tr key={key}>
                <td className="py-0.5 pr-3 text-[var(--color-muted-foreground)]">
                  {ADMET_PHYSCHEM_LABELS[key] ?? key}
                </td>
                <td className="py-0.5 text-right font-mono text-[var(--color-foreground)]">
                  {(row.physchem[key] ?? 0).toFixed(
                    key === "tpsa" ? 1 : 2,
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
        Radial summary (0–100, DrugBank percentiles — the offline stand-ins)
      </p>
      <div className="mt-1 space-y-1">
        {Object.entries(row.radial).map(([label, score]) => (
          <div key={label} className="flex items-center gap-2">
            <span className="w-44 shrink-0 text-xs text-[var(--color-muted-foreground)]">
              {label}
            </span>
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--color-muted)]">
              <span
                className="block h-full rounded-full bg-[var(--color-primary)]"
                style={{ width: `${Math.max(0, Math.min(100, score)).toFixed(1)}%` }}
              />
            </span>
            <span className="w-12 shrink-0 text-right font-mono text-xs text-[var(--color-foreground)]">
              {score.toFixed(1)}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
        low-confidence endpoints (vendor&apos;s own &lt;0.6 quality rule):{" "}
        {row.low_confidence_endpoints.length > 0
          ? row.low_confidence_endpoints.join(", ")
          : "none"}
      </p>
    </div>
  );
}

/** One drug–target pair card — the honest per-row verdict (the
 * ligand validity + the protein composition + the affinity presence). */
function DtaPairCardView({ row }: { row: DtaPairCard }) {
  const topAac = Object.entries(row.protein_row.aac)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  return (
    <div className="mt-3 rounded-lg border border-[var(--color-border)] p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs text-[var(--color-foreground)]">
          {row.smiles}
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          {row.valid ? "kept" : "dropped (invalid SMILES)"}
        </span>
        {row.affinity !== null ? (
          <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
            affinity {row.affinity}
          </span>
        ) : null}
      </div>
      <div className="mt-2 grid gap-x-6 gap-y-1 text-xs md:grid-cols-2">
        <div>
          <p className="text-[var(--color-muted-foreground)]">
            protein ({row.protein_row.prot_length} residues):{" "}
            <span className="font-mono">
              {row.protein.slice(0, 24)}
              {row.protein.length > 24 ? "…" : ""}
            </span>
          </p>
          <p className="mt-1 text-[var(--color-muted-foreground)]">
            standard{" "}
            {(row.protein_row.prot_standard_fraction * 100).toFixed(1)}% ·
            non-standard{" "}
            {(row.protein_row.prot_nonstandard_fraction * 100).toFixed(1)}%
          </p>
        </div>
        <div>
          <p className="text-[var(--color-muted-foreground)]">
            top AAC components:
          </p>
          <div className="mt-1 space-y-1">
            {topAac.map(([symbol, fraction]) => (
              <div key={symbol} className="flex items-center gap-2">
                <span className="w-8 shrink-0 font-mono text-[var(--color-foreground)]">
                  {symbol}
                </span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--color-muted)]">
                  <span
                    className="block h-full rounded-full bg-[var(--color-primary)]"
                    style={{
                      width: `${Math.max(0, Math.min(100, fraction * 100)).toFixed(1)}%`,
                    }}
                  />
                </span>
                <span className="w-12 shrink-0 text-right font-mono text-[var(--color-foreground)]">
                  {(fraction * 100).toFixed(1)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function MLPage() {
  // stage 1: the dataset registry + selection
  const [datasets, setDatasets] = useState<readonly DatasetView[]>([]);
  const [registryError, setRegistryError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<DatasetView | null>(null);
  const [selectionError, setSelectionError] = useState<string | null>(null);

  // stage 3: preprocess
  const [preprocess, setPreprocess] = useState(true);

  // stage 4: split/cv configuration
  const [cv, setCv] = useState(5);
  const [tune, setTune] = useState(true);
  // stage 4 (ML-3): the train lane's split section — "none" keeps the
  // legacy full-frame fit byte-identical; a strategy carves the held-out
  // side through the same ml/splits engine the Datasets stage rides
  const [splitStrategy, setSplitStrategy] = useState<"none" | SplitStrategy>("none");
  const [splitSmilesColumn, setSplitSmilesColumn] = useState("");
  const [splitGroupColumn, setSplitGroupColumn] = useState("");
  const [splitTestSize, setSplitTestSize] = useState(0.2);
  // part16 §5.2 -- the conservative default (the API's own default
  // changed with it): -1 (all cores) stays selectable in this field,
  // but the form opens sequential -- the all-cores default is the
  // TerminatedWorkerError mechanism on constrained machines.
  const [nJobs, setNJobs] = useState(() =>
    // part16 §10 — the scientific execution default rides the settings
    // store (validated, persisted); the shipped default stays the r344
    // conservative 1
    getSettingsStore().snapshot().execution.defaultParallelism,
  );
  const [randomState, setRandomState] = useState(42);

  // stage 5: the algorithm catalog
  const [catalog, setCatalog] = useState<readonly ModelCatalogEntry[]>([]);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [selectedModel, setSelectedModel] = useState<string>("");
  const [catalogBusy, setCatalogBusy] = useState(false);

  // stage 6: hyperparameter overrides (JSON, validated on submit)
  const [modelParamsText, setModelParamsText] = useState("");
  const [modelParamsError, setModelParamsError] = useState<string | null>(null);

  // stage 7: train
  const [trainJobId, setTrainJobId] = useState<string | null>(null);
  const [trainError, setTrainError] = useState<string | null>(null);
  const [trainBusy, setTrainBusy] = useState(false);
  const [trainedModel, setTrainedModel] = useState<TrainedModelView | null>(null);
  // stage 7 (ML-3): the carve block of the last completed train
  const [trainedSplit, setTrainedSplit] = useState<TrainSplitBlock | null>(null);

  // stage 8: evaluate (predict, dataset mode, sync)
  const [trainedModels, setTrainedModels] = useState<readonly TrainedModelView[]>([]);
  const [trainedListError, setTrainedListError] = useState<string | null>(null);
  const [selectedTrainedId, setSelectedTrainedId] = useState<string | null>(null);
  const [selectedTrained, setSelectedTrained] = useState<TrainedModelView | null>(null);
  const [predictProba, setPredictProba] = useState(true);
  const [predictBusy, setPredictBusy] = useState(false);
  const [predictError, setPredictError] = useState<string | null>(null);
  const [predictResult, setPredictResult] = useState<PredictResponse | null>(null);

  // stage 10: applicability domain
  const [adXTest, setAdXTest] = useState<readonly (readonly number[])[] | null>(null);
  const [adAssembly, setAdAssembly] = useState<{
    rows: number;
    datasetRows: number;
    skipped: number;
    truncated: boolean;
  } | null>(null);
  const [adAssemblyError, setAdAssemblyError] = useState<string | null>(null);
  const [adBusy, setAdBusy] = useState(false);
  const [adK, setAdK] = useState(5);
  const [adPercentile, setAdPercentile] = useState(95);
  const [adNModels, setAdNModels] = useState(30);
  const [adUncertainty, setAdUncertainty] = useState(true);
  const [adFigure, setAdFigure] = useState(false);
  const [adJobId, setAdJobId] = useState<string | null>(null);
  const [adError, setAdError] = useState<string | null>(null);
  const [adResult, setAdResult] = useState<ADAnalyzeResult | null>(null);
  const [adArtifactStatus, setAdArtifactStatus] = useState<string | null>(null);

  // stage 10b: the leverage/Williams regression lane (B-4, part12 Phase 2)
  const [williamsResidualLimit, setWilliamsResidualLimit] = useState(3);
  const [williamsFigure, setWilliamsFigure] = useState(true);
  const [williamsBusy, setWilliamsBusy] = useState(false);
  const [williamsJobId, setWilliamsJobId] = useState<string | null>(null);
  const [williamsError, setWilliamsError] = useState<string | null>(null);
  const [williamsResult, setWilliamsResult] = useState<WilliamsResultPayload | null>(null);
  const [williamsArtifactStatus, setWilliamsArtifactStatus] = useState<string | null>(null);

  // stage 10d (ML-2): the distance-only kNN sub-lane — two raw
  // matrices, no trained model needed (the unsupervised case)
  const [knnTrainText, setKnnTrainText] = useState(KNN_TRAIN_SAMPLE);
  const [knnTestText, setKnnTestText] = useState(KNN_TEST_SAMPLE);
  const [knnK, setKnnK] = useState(5);
  const [knnPercentile, setKnnPercentile] = useState(95);
  const [knnMetric, setKnnMetric] = useState<KnnMetric>("euclidean");
  const [knnBusy, setKnnBusy] = useState(false);
  const [knnError, setKnnError] = useState<string | null>(null);
  const [knnResult, setKnnResult] = useState<KnnDomainResult | null>(null);

  // stage 10e (ML-2): the domain-box check sub-lane — the persisted
  // bundle's feature_ranges box vs pasted/bridged rows
  const [boxMetadataText, setBoxMetadataText] = useState(BOX_METADATA_SAMPLE);
  const [boxRowsText, setBoxRowsText] = useState(BOX_ROWS_SAMPLE);
  const [boxBridgeDatasetId, setBoxBridgeDatasetId] = useState("");
  const [boxBridgeBusy, setBoxBridgeBusy] = useState(false);
  const [boxNote, setBoxNote] = useState<string | null>(null);
  const [boxBusy, setBoxBusy] = useState(false);
  const [boxError, setBoxError] = useState<string | null>(null);
  const [boxResult, setBoxResult] = useState<DomainBoxReport | null>(null);

  // stage 10f (ML-5): the data-drift lane — the batch-level AD
  // companion ("has the whole distribution moved?", the engine's own
  // framing): the training frame of a session-trained model (or a
  // registered dataset) vs a registered current dataset, PSI + KS
  // per feature with the credit-risk verdicts
  const [driftRefKind, setDriftRefKind] = useState<"model" | "dataset">("model");
  const [driftModelId, setDriftModelId] = useState("");
  const [driftDatasetId, setDriftDatasetId] = useState("");
  const [driftCurrentDatasetId, setDriftCurrentDatasetId] = useState("");
  const [driftBusy, setDriftBusy] = useState(false);
  const [driftError, setDriftError] = useState<string | null>(null);
  const [driftResult, setDriftResult] = useState<DriftResult | null>(null);

  // stage 10c: the ADMET profile (part13 Phase 5 — the vendored
  // admet_ai registry + the per-molecule physchem panel, dataset-free)
  const [admetSmilesText, setAdmetSmilesText] = useState(
    "CC(=O)Oc1ccccc1C(=O)O\nCN1C=NC2=C1C(=O)N(C)C(=O)N2C",
  );
  const [admetError, setAdmetError] = useState<string | null>(null);
  const [admetBusy, setAdmetBusy] = useState(false);
  const [admetResult, setAdmetResult] = useState<AdmetScoreResponse | null>(null);
  const [admetRegistry, setAdmetRegistry] = useState<AdmetEndpointsResponse | null>(null);

  // stage 11b: the drug–target interaction lane (part13 Phase 5 —
  // DeepDTA's alphabets + the paired ECFP/AAC featurization, dataset-free)
  const [dtaPairsText, setDtaPairsText] = useState(
    "CCO,MKTAYIAKQRQISFVKSHFSRQ,5.0\nCCN,GAVLILKKGGSSHHTRPFSL,5.5\nCCC,ACDEFGHIKLMNPQRSTVWY,6.0",
  );
  const [dtaDipeptides, setDtaDipeptides] = useState(false);
  const [dtaError, setDtaError] = useState<string | null>(null);
  const [dtaBusy, setDtaBusy] = useState(false);
  const [dtaResult, setDtaResult] = useState<DtaFeaturesResponse | null>(null);
  const [dtaRegistry, setDtaRegistry] = useState<DtaRegistryResponse | null>(null);

  // stage 12b: the drug repurposing lane (part13 Phase 5 — the
  // CaDRReS recommender + DeepResponse's ranking over the SYNTHETIC
  // seeded screen, dataset-free)
  const [rpParams, setRpParams] =
    useState<RepurposingParams>(REPURPOSING_DEFAULTS);
  const [rpError, setRpError] = useState<string | null>(null);
  const [rpBusy, setRpBusy] = useState(false);
  const [rpResult, setRpResult] = useState<RepurposingScreenResponse | null>(null);
  const [rpRegistry, setRpRegistry] = useState<RepurposingRegistryResponse | null>(null);

  // stage 13b: the cancer cell-line drug-response lane (part13 Phase 5
  // — the bilinear CaDRReS-style model + the sensitivity ranking +
  // the biomarker readout + the cross-cell-line folds over the
  // SYNTHETIC seeded screen, dataset-free)
  const [drParams, setDrParams] =
    useState<DrugResponseParams>(DRUG_RESPONSE_DEFAULTS);
  const [drError, setDrError] = useState<string | null>(null);
  const [drBusy, setDrBusy] = useState(false);
  const [drResult, setDrResult] = useState<DrugResponseAnalyzeResponse | null>(null);
  const [drRegistry, setDrRegistry] = useState<DrugResponseRegistryResponse | null>(null);
  // stage 14b: the pharmacogenomics lane (part13 Phase 5 — the
  // classic GDSC ANOVA over ml/pharmacogenomics.py)
  const [pgParams, setPgParams] = useState<PharmacogenomicsParams>(PHARMACOGENOMICS_DEFAULTS);
  const [pgResult, setPgResult] = useState<PharmacogenomicsAnalyzeResponse | null>(null);
  const [pgError, setPgError] = useState<string | null>(null);
  const [pgBusy, setPgBusy] = useState(false);
  const [pgRegistry, setPgRegistry] = useState<PharmacogenomicsRegistryResponse | null>(null);

  // stage 15b: the multi-objective optimization lane (part13 Phase
  // 5's last remainder item — the Pareto HPO study over
  // ml/multiobjective.py, dataset-free)
  const [moParams, setMoParams] = useState<MultiobjectiveParams>(
    MULTIOBJECTIVE_DEFAULTS,
  );
  const [moResult, setMoResult] = useState<MultiobjectiveOptimizeResponse | null>(null);
  const [moError, setMoError] = useState<string | null>(null);
  const [moBusy, setMoBusy] = useState(false);
  const [moRegistry, setMoRegistry] = useState<MultiobjectiveRegistryResponse | null>(null);

  // stage 20: the Multi-Response ML lane (part17 §5, the M1 lane —
  // the generic multi-output regression over the REAL in-tree
  // backend: the strategy registry with stated mechanisms, the
  // split-first leakage-safe trainer, the per-target evaluation
  // surface, the §5.6 persistence contract, predictions, export)
  const [mrRegistry, setMrRegistry] = useState<MultiresponseRegistryResponse | null>(null);
  const [mrStrategy, setMrStrategy] = useState("ridge");
  const [mrBase, setMrBase] = useState("ridge");
  const [mrMissing, setMrMissing] = useState<"complete_case" | "per_target">("complete_case");
  const [mrFeatureColumns, setMrFeatureColumns] = useState<string[]>([]);
  const [mrTargetColumns, setMrTargetColumns] = useState<string[]>([]);
  const [mrDatasetId, setMrDatasetId] = useState<string | null>(null);
  const [mrPreprocess, setMrPreprocess] = useState(true);
  const [mrTargetScaling, setMrTargetScaling] = useState(false);
  const [mrCvFolds, setMrCvFolds] = useState(3);
  const [mrTestSize, setMrTestSize] = useState(0.25);
  const [mrRandomState, setMrRandomState] = useState(42);
  const [mrGroupColumn, setMrGroupColumn] = useState("");
  const [mrWeightsText, setMrWeightsText] = useState("");
  const [mrResult, setMrResult] = useState<MultiresponseTrainResponse | null>(null);
  const [mrModels, setMrModels] = useState<readonly MultiresponseModelView[]>([]);
  const [mrError, setMrError] = useState<string | null>(null);
  const [mrBusy, setMrBusy] = useState(false);
  const [mrPredictRowsText, setMrPredictRowsText] = useState("");
  const [mrPredictModelId, setMrPredictModelId] = useState<string>("");
  const [mrPredictResult, setMrPredictResult] = useState<MultiresponsePredictResponse | null>(null);
  const [mrPredictError, setMrPredictError] = useState<string | null>(null);
  const [mrPredictBusy, setMrPredictBusy] = useState(false);
  const [mrExportArtifact, setMrExportArtifact] = useState<ArtifactView | null>(null);
  const [mrResidualTarget, setMrResidualTarget] = useState<string | null>(null);

  // stage 21: the Experimental Design & Response Surface lane (part17
  // §6, the R1 lane — the RSM engine over the REAL in-tree backend:
  // the design generators, the second-order fit with its ANOVA /
  // diagnostics, the contour / desirability grids, and the
  // Derringer-Suich optimiser; NO tenth workspace, the section lives
  // in THIS Machine Learning workspace)
  const [rsmRegistry, setRsmRegistry] = useState<RsmRegistryResponse | null>(null);
  const [rsmDesignKey, setRsmDesignKey] = useState<"ccd" | "box_behnken" | "full_factorial">("ccd");
  const [rsmAlphaType, setRsmAlphaType] = useState<"rotatable" | "faced" | "custom">("rotatable");
  const [rsmCenterPoints, setRsmCenterPoints] = useState(3);
  const [rsmRandomize, setRsmRandomize] = useState(true);
  const [rsmSeed, setRsmSeed] = useState(42);
  const [rsmBlocks, setRsmBlocks] = useState(false);
  const [rsmDesignResult, setRsmDesignResult] = useState<RsmDesignResponse | null>(null);
  const [rsmDesignError, setRsmDesignError] = useState<string | null>(null);
  const [rsmDesignBusy, setRsmDesignBusy] = useState(false);
  const [rsmDatasetId, setRsmDatasetId] = useState<string | null>(null);
  const [rsmResponseColumns, setRsmResponseColumns] = useState<string[]>([]);
  const [rsmConfidence, setRsmConfidence] = useState(0.95);
  const [rsmFitResult, setRsmFitResult] = useState<RsmFitResponse | null>(null);
  const [rsmModels, setRsmModels] = useState<readonly RsmModelView[]>([]);
  const [rsmFitError, setRsmFitError] = useState<string | null>(null);
  const [rsmFitBusy, setRsmFitBusy] = useState(false);
  const [rsmPredictModelId, setRsmPredictModelId] = useState<string>("");
  const [rsmPredictText, setRsmPredictText] = useState("");
  const [rsmPredictResult, setRsmPredictResult] = useState<RsmPredictResponse | null>(null);
  const [rsmPredictError, setRsmPredictError] = useState<string | null>(null);
  const [rsmPredictBusy, setRsmPredictBusy] = useState(false);
  const [rsmContourPairX, setRsmContourPairX] = useState<string | null>(null);
  const [rsmContourPairY, setRsmContourPairY] = useState<string | null>(null);
  const [rsmContourResponse, setRsmContourResponse] = useState<string | null>(null);
  const [rsmContourMode, setRsmContourMode] = useState<"response" | "desirability">("response");
  const [rsmContourGrid, setRsmContourGrid] = useState(21);
  const [rsmContourResult, setRsmContourResult] = useState<RsmContourResponse | null>(null);
  const [rsmContourError, setRsmContourError] = useState<string | null>(null);
  const [rsmContourBusy, setRsmContourBusy] = useState(false);
  const [rsmGoalChoices, setRsmGoalChoices] = useState<Record<string, { goal: RsmGoalSpec["goal"]; low: string; high: string; target: string; weight: string }>>({});
  const [rsmFactorRows, setRsmFactorRows] = useState<
    { name: string; low: string; high: string; unit: string }[]
  >([]);
  const [rsmOptimizeResult, setRsmOptimizeResult] = useState<RsmOptimizeResponse | null>(null);
  const [rsmOptimizeError, setRsmOptimizeError] = useState<string | null>(null);
  const [rsmOptimizeBusy, setRsmOptimizeBusy] = useState(false);
  const [rsmExportArtifact, setRsmExportArtifact] = useState<ArtifactView | null>(null);

  // stage 17: the Workflow Builder lane (part13 Phase 6, §8 — the
  // construct/save/reproduce surface over the r322 in-tree engine:
  // templates, the editable spec, validation, sync + job runs, the
  // bounded runs ledger)
  const [wfSteps, setWfSteps] = useState<WorkflowStepsResponse | null>(null);
  const [wfTemplates, setWfTemplates] =
    useState<WorkflowTemplatesResponse | null>(null);
  const [wfTemplateId, setWfTemplateId] = useState<string>("");
  const [wfSpecText, setWfSpecText] = useState<string>("");
  const [wfMode, setWfMode] = useState<"sync" | "job">("sync");
  const [wfSeed, setWfSeed] = useState(42);
  const [wfNSynthetic, setWfNSynthetic] = useState(30);
  const [wfValidate, setWfValidate] =
    useState<WorkflowValidateResponse | null>(null);
  const [wfRun, setWfRun] = useState<WorkflowRunRecordView | null>(null);
  const [wfRuns, setWfRuns] = useState<WorkflowRunsResponse | null>(null);
  const [wfJobId, setWfJobId] = useState<string | null>(null);
  const [wfError, setWfError] = useState<string | null>(null);
  const [wfBusy, setWfBusy] = useState(false);
  const [wfLedgerBusy, setWfLedgerBusy] = useState(false);
  // the r426 connect-up — the single-run detail drill-down (GET
  // /api/v1/workflow/runs/{run_id}, the detail lane's first consumer)
  const [wfDetailRunId, setWfDetailRunId] = useState<string | null>(null);
  const [wfDetails, setWfDetails] = useState<
    Readonly<Record<string, WorkflowRunRecordView>>
  >({});
  const [wfDetailBusyRunId, setWfDetailBusyRunId] = useState<string | null>(null);
  const [wfDetailError, setWfDetailError] = useState<string | null>(null);

  // stage 11: semi-supervised learning (classification-only)
  const [ssMethod, setSsMethod] = useState<
    "self_training" | "label_spreading" | "label_propagation"
  >("self_training");
  const [ssBaseEstimator, setSsBaseEstimator] = useState<string>("");
  const [ssMaskFractionText, setSsMaskFractionText] = useState("");
  const [ssThreshold, setSsThreshold] = useState(0.75);
  const [ssKBest, setSsKBest] = useState(10);
  const [ssMaxIter, setSsMaxIter] = useState(10);
  const [ssKernel, setSsKernel] = useState<"knn" | "rbf">("knn");
  const [ssNNeighbors, setSsNNeighbors] = useState(7);
  const [ssGamma, setSsGamma] = useState(20);
  const [ssRandomState, setSsRandomState] = useState(42);
  const [ssJobId, setSsJobId] = useState<string | null>(null);
  const [ssError, setSsError] = useState<string | null>(null);
  const [ssResult, setSsResult] = useState<SemiSupervisedView | null>(null);

  // stage 11b: the held-out evaluation lane (r303 — the /evaluate GUI
  // consumer over the REAL evaluate_semi_supervised engine)
  const [ssEvalBusy, setSsEvalBusy] = useState(false);
  const [ssEvalJobId, setSsEvalJobId] = useState<string | null>(null);
  const [ssEvalError, setSsEvalError] = useState<string | null>(null);
  const [ssEvalResult, setSsEvalResult] = useState<SemiSupervisedEvaluation | null>(null);

  // stage 11c: the semi-supervised REGRESSION lane (part26 R21 — a
  // separate surface BY DESIGN: ensemble-agreement self-training for
  // CONTINUOUS targets; the classification card above refuses
  // regression datasets and this card refuses classification ones)
  const [ssrBaseEstimator, setSsrBaseEstimator] = useState<string>("");
  const [ssrMaskFractionText, setSsrMaskFractionText] = useState("");
  const [ssrEnsembleSize, setSsrEnsembleSize] = useState(5);
  const [ssrAcceptQuantile, setSsrAcceptQuantile] = useState(0.5);
  const [ssrMaxIter, setSsrMaxIter] = useState(5);
  const [ssrHoldoutFraction, setSsrHoldoutFraction] = useState(0.3);
  const [ssrRandomState, setSsrRandomState] = useState(42);
  const [ssrBusy, setSsrBusy] = useState(false);
  const [ssrError, setSsrError] = useState<string | null>(null);
  const [ssrResult, setSsrResult] = useState<SemiSupervisedRegressionView | null>(null);

  // stage 12: explainability (the real SHAP lane)
  const [exMaxRows, setExMaxRows] = useState(200);
  const [exFigure, setExFigure] = useState(true);
  const [exBusy, setExBusy] = useState(false);
  const [exError, setExError] = useState<string | null>(null);
  const [exResult, setExResult] = useState<ExplainResult | null>(null);
  const [exArtifactStatuses, setExArtifactStatuses] = useState<
    Record<string, string>
  >({});

  // stage 12b: the ML-1 conformal panel (the model-evaluation family's
  // consumer — the calibration slice rides the bounded column bridge)
  const [cfAlpha, setCfAlpha] = useState(0.1);
  const [cfConditional, setCfConditional] = useState<"split" | "label">(
    "split",
  );
  const [cfCalRows, setCfCalRows] = useState(200);
  const [cfTestRows, setCfTestRows] = useState(100);
  const [cfSmilesColumn, setCfSmilesColumn] = useState("");
  const [cfBusy, setCfBusy] = useState(false);
  const [cfError, setCfError] = useState<string | null>(null);
  const [cfRegResult, setCfRegResult] = useState<ConformalRegressionResult | null>(null);
  const [cfClsResult, setCfClsResult] = useState<ConformalClassificationResult | null>(null);
  const [cfSlice, setCfSlice] = useState<{
    cal: number;
    test: number;
    datasetRows: number;
    skipped: number;
    truncated: boolean;
    smilesColumn: string | null;
  } | null>(null);
  const [cfCatalog, setCfCatalog] = useState<ModelEvaluationCatalog | null>(null);
  const [cfCatalogError, setCfCatalogError] = useState<string | null>(null);

  // stage 13: export + the verified download
  const [exportFormat, setExportFormat] = useState<"csv" | "tsv" | "xlsx">("csv");
  const [exportArtifact, setExportArtifact] = useState<ArtifactView | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const [digestStatus, setDigestStatus] = useState<string | null>(null);

  // the dataset's own task, narrowed to the registry's two literals
  const datasetTask = selected?.task;
  const selectedTask: "classification" | "regression" | null =
    datasetTask === "classification" || datasetTask === "regression"
      ? datasetTask
      : null;

  const refreshRegistry = useCallback(async () => {
    try {
      const response = await datasetsApi.list();
      setDatasets(response.datasets);
      setRegistryError(null);
    } catch (error) {
      setRegistryError(describeError(error));
    }
  }, []);

  const refreshTrained = useCallback(async () => {
    try {
      const response = await mlApi.trained();
      setTrainedModels(response.models);
      setTrainedListError(null);
    } catch (error) {
      setTrainedListError(describeError(error));
    }
  }, []);

  useEffect(() => {
    void refreshRegistry();
    void refreshTrained();
  }, [refreshRegistry, refreshTrained]);

  // the ADMET registry loads once on mount (the vocabulary line —
  // decorative context, not a gate: the score lane surfaces its own
  // errors and the card renders regardless)
  useEffect(() => {
    let cancelled = false;
    mlApi
      .admetEndpoints()
      .then((response) => {
        if (!cancelled) {
          setAdmetRegistry(response);
        }
      })
      .catch(() => {
        // the registry line stays absent — never a fabricated summary
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // the DTA registry loads once on mount (the vocabulary line —
  // decorative context, not a gate: the featurization lane surfaces
  // its own errors and the cards render regardless)
  useEffect(() => {
    let cancelled = false;
    mlApi
      .dtaRegistry()
      .then((response) => {
        if (!cancelled) {
          setDtaRegistry(response);
        }
      })
      .catch(() => {
        // the registry line stays absent — never a fabricated summary
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // the repurposing registry loads once on mount (the vocabulary
  // line — the same decorative-context contract as the DTA lane)
  useEffect(() => {
    let cancelled = false;
    mlApi
      .repurposingRegistry()
      .then((response) => {
        if (!cancelled) {
          setRpRegistry(response);
        }
      })
      .catch(() => {
        // the registry line stays absent — never a fabricated summary
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // the drug-response registry loads once on mount (the vocabulary
  // line — the same decorative-context contract as the DTA lane)
  useEffect(() => {
    let cancelled = false;
    mlApi
      .drugResponseRegistry()
      .then((response) => {
        if (!cancelled) {
          setDrRegistry(response);
        }
      })
      .catch(() => {
        // the registry line stays absent — never a fabricated summary
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // the pharmacogenomics registry loads once on mount (the
  // vocabulary line — the same decorative-context contract)
  useEffect(() => {
    let cancelled = false;
    mlApi
      .pharmacogenomicsRegistry()
      .then((response) => {
        if (!cancelled) {
          setPgRegistry(response);
        }
      })
      .catch(() => {
        // the registry line stays absent — never a fabricated summary
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // the multiobjective registry loads once on mount (the vocabulary
  // line — the same decorative-context contract)
  useEffect(() => {
    let cancelled = false;
    mlApi
      .multiobjectiveRegistry()
      .then((response) => {
        if (!cancelled) {
          setMoRegistry(response);
        }
      })
      .catch(() => {
        // the registry line stays absent — never a fabricated summary
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // the multiresponse registry loads once on mount (the §5 M1 lane's
  // own vocabulary line + the session's trained multiresponse models —
  // the comparison surface's initial fill)
  useEffect(() => {
    let cancelled = false;
    mlApi
      .multiresponseRegistry()
      .then((response) => {
        if (!cancelled) {
          setMrRegistry(response);
        }
      })
      .catch(() => {
        // the registry line stays absent — never a fabricated summary
      });
    mlApi
      .multiresponseModels()
      .then((response) => {
        if (!cancelled) {
          setMrModels(response.models);
        }
      })
      .catch(() => {
        // the models list stays empty — the comparison surface fills
        // after the first train
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // the RSM registry loads once on mount (the §6 R1 lane's own
  // vocabulary line + the session's fitted surfaces — the comparison
  // surface's initial fill)
  useEffect(() => {
    let cancelled = false;
    mlApi
      .rsmRegistry()
      .then((response) => {
        if (!cancelled) {
          setRsmRegistry(response);
          const demoFactors = response.demo_dataset.factors;
          if (demoFactors.length >= 2) {
            setRsmContourPairX(demoFactors[0]?.name ?? null);
            setRsmContourPairY(demoFactors[1]?.name ?? null);
          }
          const responses = response.demo_dataset.responses;
          if (responses.length > 0) {
            setRsmContourResponse(responses[0] ?? null);
          }
          // the factor editor starts from the demo's declared factors
          // (the user edits names/ranges/units per their own experiment)
          setRsmFactorRows(
            response.demo_dataset.factors.map((f) => ({
              name: f.name,
              low: String(f.low),
              high: String(f.high),
              unit: f.unit ?? "",
            })),
          );
          // the goal editor's default state: one row per demo response,
          // maximize for the first, minimize for the second (the demo's
          // two responses -- the user re-picks per their own experiment)
          const initial: Record<
            string,
            { goal: RsmGoalSpec["goal"]; low: string; high: string; target: string; weight: string }
          > = {};
          responses.forEach((r, i) => {
            initial[r] = {
              goal: i === 0 ? "maximize" : "minimize",
              low: "",
              high: "",
              target: "",
              weight: "1",
            };
          });
          setRsmGoalChoices(initial);
        }
      })
      .catch(() => {
        // the registry line stays absent — never a fabricated summary
      });
    mlApi
      .rsmModels()
      .then((response) => {
        if (!cancelled) {
          setRsmModels(response.models);
        }
      })
      .catch(() => {
        // the models list stays empty — the comparison surface fills
        // after the first fit
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // the workflow engine's own vocabulary loads once on mount (the
  // §8 registry line — the same decorative-context contract; the
  // builder's controls render regardless, the lanes surface their own
  // errors)
  useEffect(() => {
    let cancelled = false;
    mlApi
      .workflowSteps()
      .then((response) => {
        if (!cancelled) {
          setWfSteps(response);
        }
      })
      .catch(() => {
        // the registry line stays absent — never a fabricated summary
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // the workflow templates load once on mount (the first entry
  // seeds the builder's editable spec — §8's construct canvas starts
  // from a REAL saved template, never a fabricated chain)
  useEffect(() => {
    let cancelled = false;
    mlApi
      .workflowTemplates()
      .then((response) => {
        if (!cancelled) {
          setWfTemplates(response);
          const first = response.templates[0];
          if (first !== undefined) {
            setWfTemplateId(first.template_id);
            setWfSpecText(JSON.stringify(first.spec, null, 2));
          }
        }
      })
      .catch(() => {
        // the select renders empty without the templates — never a
        // fabricated chain
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // the catalog stays synced with the selected dataset's own task
  useEffect(() => {
    if (selectedTask === null) {
      setCatalog([]);
      return;
    }
    let cancelled = false;
    setCatalogBusy(true);
    // only_available=false: the stage surfaces the unavailable entries
    // too, disabled with the registry's own reason (no pretend rows)
    mlApi
      .catalog(selectedTask, false)
      .then((response) => {
        if (!cancelled) {
          setCatalog(response.models);
          setCatalogError(null);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setCatalogError(describeError(error));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setCatalogBusy(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedTask]);

  const selectDataset = useCallback(async (datasetId: string) => {
    setSelectedId(datasetId);
    setSelectionError(null);
    // dataset-bound stage state resets with the selection
    setTrainedModel(null);
    setTrainedSplit(null);
    setPredictResult(null);
    setSelectedTrained(null);
    setSelectedTrainedId(null);
    setAdXTest(null);
    setAdAssembly(null);
    setAdResult(null);
    setAdJobId(null);
    setAdArtifactStatus(null);
    setSsResult(null);
    setSsJobId(null);
    setExportArtifact(null);
    setDigestStatus(null);
    setSelectedModel("");
    setSplitSmilesColumn("");
    setSplitGroupColumn("");
    setCfRegResult(null);
    setCfClsResult(null);
    setCfSlice(null);
    setCfError(null);
    setCfSmilesColumn("");
    try {
      const view = await datasetsApi.view(datasetId);
      setSelected(view);
    } catch (error) {
      setSelected(null);
      setSelectionError(describeError(error));
    }
  }, []);

  const selectTrainedModel = useCallback(async (modelId: string) => {
    setSelectedTrainedId(modelId);
    setPredictResult(null);
    setAdXTest(null);
    setAdAssembly(null);
    setAdResult(null);
    setAdJobId(null);
    setAdArtifactStatus(null);
    setExportArtifact(null);
    setDigestStatus(null);
    try {
      setSelectedTrained(await mlApi.trainedView(modelId));
    } catch (error) {
      setSelectedTrained(null);
      setTrainedListError(describeError(error));
    }
  }, []);

  // stage 7: train (job mode — the backend's default lane)
  const handleTrain = useCallback(async () => {
    if (selectedId === null || selectedModel === "") {
      return;
    }
    // the JSON overrides validate BEFORE any request fires — an
    // invalid body never leaves the page (no doomed 422)
    let modelParams: Record<string, unknown> | null = null;
    try {
      modelParams = validateModelParams(modelParamsText);
      setModelParamsError(null);
    } catch (error) {
      setModelParamsError(
        error instanceof Error ? error.message : String(error),
      );
      return;
    }
    setTrainBusy(true);
    setTrainError(null);
    setTrainJobId(null);
    setTrainedModel(null);
    setTrainedSplit(null);
    try {
      const response = await mlApi.train({
        datasetId: selectedId,
        model: selectedModel,
        task: selectedTask,
        tune,
        cv,
        nJobs,
        preprocess,
        randomState,
        modelParams,
        // ML-3: the strategy section — null keeps the legacy full-frame
        // lane (the request carries no split key at all)
        split:
          splitStrategy === "none"
            ? null
            : {
                strategy: splitStrategy,
                smilesColumn:
                  splitStrategy === "scaffold" && splitSmilesColumn !== ""
                    ? splitSmilesColumn
                    : null,
                groupColumn:
                  splitStrategy === "group" && splitGroupColumn !== ""
                    ? splitGroupColumn
                    : null,
                testSize: splitTestSize,
              },
        mode: "job",
      });
      if (response.mode === "job") {
        setTrainJobId(response.job.job_id);
      }
    } catch (error) {
      setTrainError(describeError(error));
    } finally {
      setTrainBusy(false);
    }
  }, [
    selectedId,
    selectedModel,
    selectedTask,
    tune,
    cv,
    nJobs,
    preprocess,
    randomState,
    modelParamsText,
    splitStrategy,
    splitSmilesColumn,
    splitGroupColumn,
    splitTestSize,
  ]);

  // the train job's result IS `{model, split}` — the authoritative REST
  // relay, parsed at runtime (the ML-3 carve block rides the same
  // payload; null when the request carried no split section)
  const handleTrainResult = useCallback(
    (result: unknown) => {
      try {
        const { model: view, split } = parseTrainResult(
          result,
          "train result",
        );
        setTrainedModel(view);
        setTrainedSplit(split);
        setSelectedTrained(view);
        setSelectedTrainedId(view.model_id);
        void refreshTrained();
      } catch (error) {
        setTrainError(describeError(error));
      }
    },
    [refreshTrained],
  );

  // stage 8: predict (dataset mode, sync — the route's own lane)
  const handlePredict = useCallback(async () => {
    if (selectedId === null || selectedTrainedId === null) {
      return;
    }
    setPredictBusy(true);
    setPredictError(null);
    setPredictResult(null);
    try {
      setPredictResult(
        await mlApi.predict({
          modelId: selectedTrainedId,
          datasetId: selectedId,
          predictProba,
        }),
      );
    } catch (error) {
      // a model without predict_proba answers the backend's own 422
      // detail — surfaced here verbatim, no invented probabilities
      setPredictError(describeError(error));
    } finally {
      setPredictBusy(false);
    }
  }, [selectedId, selectedTrainedId, predictProba]);

  // stage 10: assemble x_test through the bounded column bridge
  const handleAssembleXTest = useCallback(async () => {
    if (selectedTrained === null) {
      return;
    }
    setAdAssemblyError(null);
    setAdResult(null);
    setAdJobId(null);
    setAdArtifactStatus(null);
    try {
      const datasetId = selectedTrained.dataset_id;
      const features = selectedTrained.features;
      if (features.length === 0) {
        throw new Error("the trained model's view carries no feature list");
      }
      if (features.length > AD_MAX_FEATURES) {
        throw new Error(
          `the model trained on ${features.length} features; the AD engine's own cap is ${AD_MAX_FEATURES}`,
        );
      }
      const columns = await Promise.all(
        features.map((name) => datasetsApi.column(datasetId, name, 500)),
      );
      const returned = Math.min(...columns.map((column) => column.returned));
      const datasetRows = columns[0]?.n_rows ?? 0;
      const truncated = columns.some((column) => column.truncated);
      const rows: number[][] = [];
      let skipped = 0;
      for (let i = 0; i < returned; i++) {
        const row: number[] = [];
        let numeric = true;
        for (const column of columns) {
          const value = column.values[i];
          if (typeof value === "number" && Number.isFinite(value)) {
            row.push(value);
          } else {
            numeric = false;
            break;
          }
        }
        if (numeric) {
          rows.push(row);
        } else {
          skipped += 1;
        }
      }
      if (rows.length === 0) {
        throw new Error(
          "no fully-numeric rows assembled from the feature columns",
        );
      }
      setAdXTest(rows);
      setAdAssembly({
        rows: rows.length,
        datasetRows,
        skipped,
        truncated,
      });
    } catch (error) {
      setAdXTest(null);
      setAdAssembly(null);
      setAdAssemblyError(describeError(error));
    }
  }, [selectedTrained]);

  // stage 10: the AD analyze (job mode — the route's default lane)
  const handleAnalyze = useCallback(async () => {
    if (selectedTrained === null || adXTest === null) {
      return;
    }
    setAdBusy(true);
    setAdError(null);
    setAdResult(null);
    setAdJobId(null);
    setAdArtifactStatus(null);
    try {
      const response = await mlApi.analyze({
        modelId: selectedTrained.model_id,
        datasetId: selectedTrained.dataset_id,
        xTest: adXTest,
        k: adK,
        percentile: adPercentile,
        nModels: adNModels,
        uncertainty: adUncertainty,
        figure: adFigure,
        mode: "job",
      });
      if (response.mode === "job") {
        setAdJobId(response.job.job_id);
      }
    } catch (error) {
      setAdError(describeError(error));
    } finally {
      setAdBusy(false);
    }
  }, [
    selectedTrained,
    adXTest,
    adK,
    adPercentile,
    adNModels,
    adUncertainty,
    adFigure,
  ]);

  const handleAnalyzeResult = useCallback((result: unknown) => {
    try {
      setAdResult(parseADAnalyzeResult(result, "ad analyze result"));
    } catch (error) {
      setAdError(describeError(error));
    }
  }, []);

  // stage 10b: the leverage/Williams lane — the regression companion,
  // over the SAME assembled x_test (training-only when not assembled)
  const isRegressionModel =
    selectedTrained !== null && selectedTrained.task === "regression";

  const handleWilliams = useCallback(async () => {
    if (selectedTrained === null) {
      return;
    }
    setWilliamsBusy(true);
    setWilliamsError(null);
    setWilliamsResult(null);
    setWilliamsJobId(null);
    setWilliamsArtifactStatus(null);
    try {
      const response = await mlApi.williams({
        modelId: selectedTrained.model_id,
        datasetId: selectedTrained.dataset_id,
        xTest: adXTest,
        residualLimit: williamsResidualLimit,
        figure: williamsFigure,
        mode: "job",
      });
      if (response.mode === "job") {
        setWilliamsJobId(response.job.job_id);
      }
    } catch (error) {
      setWilliamsError(describeError(error));
    } finally {
      setWilliamsBusy(false);
    }
  }, [selectedTrained, adXTest, williamsResidualLimit, williamsFigure]);

  const handleWilliamsResult = useCallback((result: unknown) => {
    try {
      setWilliamsResult(parseWilliamsResult(result, "williams result"));
    } catch (error) {
      setWilliamsError(describeError(error));
    }
  }, []);

  // stage 10d (ML-2): the distance-only AD — the matrix-only lane; the
  // pre-flight mirrors the route's own bounds (the 10-row minimum,
  // the feature-count match, the 1…50 k, the 50…<100 percentile) so
  // a doomed request is refused here, honestly, and every backend
  // 422 surfaces verbatim through describeError
  const handleKnnDomain = useCallback(async () => {
    setKnnBusy(true);
    setKnnError(null);
    setKnnResult(null);
    try {
      const xTrain = parseMatrixLines(knnTrainText, "the x_train matrix");
      const xTest = parseMatrixLines(knnTestText, "the x_test matrix");
      if (xTrain.length < 10) {
        throw new Error(
          `x_train carries ${xTrain.length} rows; the route's own minimum is 10`,
        );
      }
      const trainFeatures = xTrain[0]?.length ?? 0;
      const testFeatures = xTest[0]?.length ?? 0;
      if (trainFeatures !== testFeatures) {
        throw new Error(
          `x_train has ${trainFeatures} features; x_test has ${testFeatures} (they must match)`,
        );
      }
      if (trainFeatures > AD_MAX_FEATURES) {
        throw new Error(
          `x_train has ${trainFeatures} features; the limit is ${AD_MAX_FEATURES}`,
        );
      }
      if (knnK < 1 || knnK > 50) {
        throw new Error("k must stay inside the route's own 1…50 bound");
      }
      if (knnK > xTrain.length - 1) {
        throw new Error(
          `k=${knnK} needs at least ${knnK + 1} training rows to exclude each point's own self-match`,
        );
      }
      if (knnPercentile < 50 || knnPercentile >= 100) {
        throw new Error(
          "percentile must stay inside the route's own 50…<100 bound",
        );
      }
      const result = await mlApi.knnDomain({
        xTrain,
        xTest,
        k: knnK,
        percentile: knnPercentile,
        metric: knnMetric,
      });
      setKnnResult(result);
    } catch (error) {
      setKnnError(describeError(error));
    } finally {
      setKnnBusy(false);
    }
  }, [knnTrainText, knnTestText, knnK, knnPercentile, knnMetric]);

  // stage 10e (ML-2): the box check — the persisted bundle's own
  // feature_ranges box vs the pasted (or bridged) rows; an unchecked
  // answer carries the route's own reason, never an implied verdict
  const handleBoxCheck = useCallback(async () => {
    setBoxBusy(true);
    setBoxError(null);
    setBoxResult(null);
    try {
      const metadata = parseJsonObject(
        boxMetadataText,
        "the persisted bundle's metadata JSON",
      );
      const rows = parseJsonRowLines(boxRowsText);
      if (rows.length === 0) {
        throw new Error(
          "the rows to check are empty — paste JSON lines or bridge them from a registered dataset",
        );
      }
      const report = await mlApi.domainBoxCheck(metadata, rows);
      setBoxResult(report);
    } catch (error) {
      setBoxError(describeError(error));
    } finally {
      setBoxBusy(false);
    }
  }, [boxMetadataText, boxRowsText]);

  // stage 10e (ML-2): bridge the box features' columns from a
  // registered dataset — the SAME bounded column() lane the AD stage's
  // own assembly rides; the assembled rows fill the rows textarea
  // verbatim (JSON lines, visible + editable) so the check rides the
  // paste lane's own parser unchanged
  const handleBoxBridgeRows = useCallback(async () => {
    if (boxBridgeDatasetId === "") {
      return;
    }
    setBoxBridgeBusy(true);
    setBoxError(null);
    setBoxNote(null);
    try {
      const metadata = parseJsonObject(
        boxMetadataText,
        "the persisted bundle's metadata JSON",
      );
      const ranges =
        typeof metadata["feature_ranges"] === "object" &&
        metadata["feature_ranges"] !== null
          ? (metadata["feature_ranges"] as Record<string, unknown>)
          : null;
      if (ranges === null || Object.keys(ranges).length === 0) {
        throw new Error(
          "the metadata block carries no feature_ranges box — nothing to bridge the columns against",
        );
      }
      const features = Array.isArray(metadata["features"])
        ? (metadata["features"] as unknown[]).filter(
            (name): name is string =>
              typeof name === "string" && name in ranges,
          )
        : Object.keys(ranges);
      if (features.length === 0) {
        throw new Error(
          "the metadata block's box carries no feature columns present in the dataset",
        );
      }
      const columns = await Promise.all(
        features.map((name) => datasetsApi.column(boxBridgeDatasetId, name, 500)),
      );
      const returned = Math.min(...columns.map((column) => column.returned));
      const truncated = columns.some((column) => column.truncated);
      const rows: Record<string, number>[] = [];
      let skipped = 0;
      for (let i = 0; i < returned; i++) {
        const row: Record<string, number> = {};
        let numeric = true;
        for (let f = 0; f < features.length; f++) {
          const feature = features[f];
          if (feature === undefined) {
            numeric = false;
            break;
          }
          const value = columns[f]?.values[i];
          if (
            typeof value === "number" &&
            Number.isFinite(value)
          ) {
            row[feature] = value;
          } else {
            numeric = false;
            break;
          }
        }
        if (numeric) {
          rows.push(row);
        } else {
          skipped += 1;
        }
      }
      if (rows.length === 0) {
        throw new Error(
          "no fully-numeric rows assembled from the box's feature columns",
        );
      }
      setBoxRowsText(rows.map((row) => JSON.stringify(row)).join("\n"));
      setBoxResult(null);
      if (truncated) {
        setBoxNote(
          `the column bridge is bounded at 500 rows — the rows textarea carries the first ${returned} of the dataset's ${columns[0]?.n_rows ?? 0} rows`,
        );
      } else if (skipped > 0) {
        setBoxNote(
          `${rows.length} rows assembled; ${skipped} skipped for non-numeric cells (never fabricated)`,
        );
      } else {
        setBoxNote(
          `${rows.length} rows assembled from the box's ${features.length} feature columns`,
        );
      }
    } catch (error) {
      setBoxError(describeError(error));
    } finally {
      setBoxBridgeBusy(false);
    }
  }, [boxBridgeDatasetId, boxMetadataText]);

  // stage 10f (ML-5): score the drift — the pre-flight mirrors the
  // route's own exactly-one-reference contract so a doomed request is
  // refused here, honestly, and every backend 422 surfaces verbatim
  // through describeError
  const handleDrift = useCallback(async () => {
    setDriftBusy(true);
    setDriftError(null);
    setDriftResult(null);
    try {
      if (driftCurrentDatasetId === "") {
        throw new Error("select the current dataset (the new batch) first");
      }
      if (
        driftRefKind === "model"
          ? driftModelId === ""
          : driftDatasetId === ""
      ) {
        throw new Error(
          "give exactly one drift reference — a trained model or a " +
            "registered dataset; the route's own contract refuses " +
            "both/neither",
        );
      }
      const response = await mlApi.drift({
        modelId: driftRefKind === "model" ? driftModelId : null,
        datasetId: driftRefKind === "dataset" ? driftDatasetId : null,
        newDatasetId: driftCurrentDatasetId,
      });
      setDriftResult(response);
    } catch (error) {
      setDriftError(describeError(error));
    } finally {
      setDriftBusy(false);
    }
  }, [driftRefKind, driftModelId, driftDatasetId, driftCurrentDatasetId]);

  // stage 11: the semi-supervised train (classification-only gate)
  const isClassification = selected?.task === "classification";

  const handleSemiTrain = useCallback(async () => {
    if (selectedId === null || !isClassification) {
      return;
    }
    setSsError(null);
    setSsResult(null);
    setSsJobId(null);
    const trimmed = ssMaskFractionText.trim();
    let maskFraction: number | null = null;
    if (trimmed !== "") {
      maskFraction = Number(trimmed);
      if (
        !Number.isFinite(maskFraction) ||
        maskFraction < 0.05 ||
        maskFraction > 0.9
      ) {
        setSsError(
          "mask_fraction must be a fraction in [0.05, 0.9], or empty when the target column already carries the unlabeled marker",
        );
        return;
      }
    }
    try {
      const response = await mlApi.semiSupervisedTrain({
        datasetId: selectedId,
        method: ssMethod,
        baseEstimator: ssBaseEstimator === "" ? null : ssBaseEstimator,
        maskFraction,
        threshold: ssThreshold,
        kBest: ssKBest,
        maxIter: ssMaxIter,
        kernel: ssKernel,
        nNeighbors: ssNNeighbors,
        gamma: ssGamma,
        randomState: ssRandomState,
        mode: "job",
      });
      if (response.mode === "job") {
        setSsJobId(response.job.job_id);
      }
    } catch (error) {
      setSsError(describeError(error));
    }
  }, [
    selectedId,
    isClassification,
    ssMaskFractionText,
    ssMethod,
    ssBaseEstimator,
    ssThreshold,
    ssKBest,
    ssMaxIter,
    ssKernel,
    ssNNeighbors,
    ssGamma,
    ssRandomState,
  ]);

  const handleSemiResult = useCallback(
    (result: unknown) => {
      try {
        setSsResult(parseSemiSupervisedResult(result, "semi-supervised result"));
        void refreshTrained();
      } catch (error) {
        setSsError(describeError(error));
      }
    },
    [refreshTrained],
  );

  // stage 11c: the semi-supervised REGRESSION train (part26 R21 — the
  // regression-dataset gate mirrors the classification card's own:
  // each surface refuses the other's datasets rather than firing a
  // request the backend will 422)
  const isRegression = selected?.task === "regression";

  const handleSemiRegressionTrain = useCallback(async () => {
    if (selectedId === null || !isRegression) {
      return;
    }
    setSsrError(null);
    setSsrResult(null);
    const trimmed = ssrMaskFractionText.trim();
    let maskFraction: number | null = null;
    if (trimmed !== "") {
      maskFraction = Number(trimmed);
      if (
        !Number.isFinite(maskFraction) ||
        maskFraction < 0.05 ||
        maskFraction > 0.9
      ) {
        setSsrError(
          "mask_fraction must be a fraction in [0.05, 0.9], or empty when the target column already carries the unlabeled marker (-1)",
        );
        return;
      }
    }
    setSsrBusy(true);
    try {
      const response = await mlApi.semiSupervisedRegressionTrain({
        datasetId: selectedId,
        baseEstimator: ssrBaseEstimator === "" ? null : ssrBaseEstimator,
        maskFraction,
        ensembleSize: ssrEnsembleSize,
        acceptQuantile: ssrAcceptQuantile,
        maxIter: ssrMaxIter,
        holdoutFraction: ssrHoldoutFraction,
        randomState: ssrRandomState,
        mode: "sync",
      });
      setSsrResult(response.semiSupervisedRegression);
    } catch (error) {
      setSsrError(describeError(error));
    } finally {
      setSsrBusy(false);
    }
  }, [
    selectedId,
    isRegression,
    ssrMaskFractionText,
    ssrBaseEstimator,
    ssrEnsembleSize,
    ssrAcceptQuantile,
    ssrMaxIter,
    ssrHoldoutFraction,
    ssrRandomState,
  ]);

  // stage 10c: the ADMET scorecard (sync light compute — one button,
  // client-side validation first, the honest per-row verdicts)
  const handleAdmetScore = useCallback(async () => {
    const smiles = admetSmilesText
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    if (smiles.length === 0) {
      setAdmetResult(null);
      setAdmetError("the ADMET panel needs at least one SMILES line");
      return;
    }
    if (smiles.length > ADMET_MAX_SMILES) {
      setAdmetResult(null);
      setAdmetError(
        `the route caps a batch at ${ADMET_MAX_SMILES} SMILES; got ${smiles.length}`,
      );
      return;
    }
    setAdmetBusy(true);
    setAdmetError(null);
    try {
      const response = await mlApi.admetScore(smiles);
      setAdmetResult(response);
    } catch (error) {
      setAdmetResult(null);
      setAdmetError(describeError(error));
    } finally {
      setAdmetBusy(false);
    }
  }, [admetSmilesText]);

  // stage 12: the DTA paired featurization (sync light compute — one
  // button, client-side validation first, the honest per-row verdicts;
  // the backend's own 422s surface verbatim)
  const handleDtaFeatures = useCallback(async () => {
    const lines = dtaPairsText
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    if (lines.length === 0) {
      setDtaResult(null);
      setDtaError("the DTA lane needs at least one SMILES,PROTEIN line");
      return;
    }
    if (lines.length > DTA_MAX_PAIRS) {
      setDtaResult(null);
      setDtaError(
        `the route caps a batch at ${DTA_MAX_PAIRS} pairs; got ${lines.length}`,
      );
      return;
    }
    const pairs: {
      smiles: string;
      protein: string;
      affinity?: number;
    }[] = [];
    for (const [i, line] of lines.entries()) {
      const fields = line.split(",").map((field) => field.trim());
      const [smilesField, proteinField, affinityField] = fields;
      if (
        smilesField === undefined ||
        proteinField === undefined ||
        smilesField.length === 0 ||
        proteinField.length === 0
      ) {
        setDtaResult(null);
        setDtaError(
          `line ${i + 1} needs at least SMILES,PROTEIN (affinity is the optional third field)`,
        );
        return;
      }
      const pair: {
        smiles: string;
        protein: string;
        affinity?: number;
      } = { smiles: smilesField, protein: proteinField };
      if (affinityField !== undefined && affinityField.length > 0) {
        const affinity = Number(affinityField);
        if (!Number.isFinite(affinity)) {
          setDtaResult(null);
          setDtaError(`line ${i + 1}: the affinity must be a finite number`);
          return;
        }
        pair.affinity = affinity;
      }
      pairs.push(pair);
    }
    setDtaBusy(true);
    setDtaError(null);
    try {
      const response = await mlApi.dtaFeatures(pairs, dtaDipeptides);
      setDtaResult(response);
    } catch (error) {
      setDtaResult(null);
      setDtaError(describeError(error));
    } finally {
      setDtaBusy(false);
    }
  }, [dtaPairsText, dtaDipeptides]);

  // stage 12b: the drug repurposing screen (sync light compute — one
  // button, client-side validation before any request; the backend's
  // own 422s surface verbatim; every value a labelled model estimate)
  // part23 §6.3 — the shared SuggestedValueInput fires null when a
  // field is emptied; the form always sends a number, so the null
  // retains the previous value (the payload contract is unchanged)
  const updateRpParam = useCallback(
    (key: keyof RepurposingParams, value: number | null) => {
      if (value !== null) {
        setRpParams((prev) => ({ ...prev, [key]: value }));
      }
    },
    [],
  );

  const handleRepurposingScreen = useCallback(async () => {
    const p = rpParams;
    const fail = (message: string) => {
      setRpResult(null);
      setRpError(message);
    };
    if (Object.values(p).some((value) => !Number.isFinite(value))) {
      fail("every screen parameter must be a finite number");
      return;
    }
    if (p.n_cells < 4) {
      fail("the screen needs at least 4 cell lines (the backend's own bound)");
      return;
    }
    if (p.n_drugs < 3) {
      fail("the screen needs at least 3 drugs (the backend's own bound)");
      return;
    }
    if (p.n_features < 2) {
      fail("the screen needs at least 2 features (the backend's own bound)");
      return;
    }
    if (p.n_cells > 40 || p.n_drugs > 30 || p.n_features > 20) {
      fail("the route caps the screen at 40 cells × 30 drugs × 20 features (the sync-light budget)");
      return;
    }
    if (p.n_factors < 1 || p.n_factors > 10) {
      fail("the pharmacogenomic space is 1..10 factors");
      return;
    }
    if (p.lr < 0.001 || p.lr > 0.5) {
      fail("the learning rate must lie in 0.001..0.5");
      return;
    }
    if (p.max_epochs < 1 || p.max_epochs > 1000) {
      fail("the epoch ceiling is 1..1000 (the sync-light budget)");
      return;
    }
    if (p.observed < 0.3 || p.observed > 1.0) {
      fail("the observed fraction must lie in 0.3..1.0 (the backend's own bound)");
      return;
    }
    if (p.noise < 0 || p.noise > 2) {
      fail("the noise scale must lie in 0..2");
      return;
    }
    if (p.seed < 0) {
      fail("the seed must be non-negative");
      return;
    }
    if (p.top_k < 1 || p.top_k > 10) {
      fail("top-k per profile is 1..10");
      return;
    }
    if (p.profiles < 1 || p.profiles > 8) {
      fail("the answer carries 1..8 profiles");
      return;
    }
    setRpBusy(true);
    setRpError(null);
    try {
      const response = await mlApi.repurposingScreen({
        n_cells: p.n_cells,
        n_drugs: p.n_drugs,
        n_features: p.n_features,
        n_factors: p.n_factors,
        lr: p.lr,
        max_epochs: p.max_epochs,
        noise: p.noise,
        observed: p.observed,
        seed: p.seed,
        top_k: p.top_k,
        profiles: p.profiles,
      });
      setRpResult(response);
    } catch (error) {
      setRpResult(null);
      setRpError(describeError(error));
    } finally {
      setRpBusy(false);
    }
  }, [rpParams]);

  // stage 13b: the cancer cell-line drug-response analyze (sync light
  // compute — one button, client-side validation before any request;
  // the backend's own 422s surface verbatim; every value a labelled
  // model estimate, one response scale only)
  // part23 §6.3 — the null-on-empty retain rule (see updateRpParam)
  const updateDrParam = useCallback(
    (key: keyof DrugResponseParams, value: number | null) => {
      if (value !== null) {
        setDrParams((prev) => ({ ...prev, [key]: value }));
      }
    },
    [],
  );

  const handleDrugResponseAnalyze = useCallback(async () => {
    const p = drParams;
    const fail = (message: string) => {
      setDrResult(null);
      setDrError(message);
    };
    if (Object.values(p).some((value) => !Number.isFinite(value))) {
      fail("every analyze parameter must be a finite number");
      return;
    }
    if (p.n_cells < 4) {
      fail("the screen needs at least 4 cell lines (the backend's own bound)");
      return;
    }
    if (p.n_drugs < 2) {
      fail("the screen needs at least 2 drugs (the backend's own bound)");
      return;
    }
    if (p.n_features < 2) {
      fail("the screen needs at least 2 features (the backend's own bound)");
      return;
    }
    if (p.n_cells > 40 || p.n_drugs > 30 || p.n_features > 20) {
      fail("the route caps the screen at 40 cells × 30 drugs × 20 features (the sync-light budget)");
      return;
    }
    if (p.n_factors < 1 || p.n_factors > 10) {
      fail("the latent space is 1..10 factors");
      return;
    }
    if (p.lr < 0.001 || p.lr > 0.5) {
      fail("the learning rate must lie in 0.001..0.5");
      return;
    }
    if (p.epochs < 1 || p.epochs > 1000) {
      fail("the epoch ceiling is 1..1000 (the sync-light budget)");
      return;
    }
    if (p.l2 < 0 || p.l2 > 1) {
      fail("the L2 shrinkage must lie in 0..1");
      return;
    }
    if (p.noise < 0 || p.noise > 0.5) {
      fail("the noise scale must lie in 0..0.5");
      return;
    }
    if (p.observed < 0.5 || p.observed > 1.0) {
      fail("the observed fraction must lie in 0.5..1.0 (the backend's own bound)");
      return;
    }
    if (p.seed < 0) {
      fail("the seed must be non-negative");
      return;
    }
    if (p.top_k < 1 || p.top_k > 10) {
      fail("top-k per profile is 1..10");
      return;
    }
    if (p.profiles < 1 || p.profiles > 8) {
      fail("the answer carries 1..8 profiles");
      return;
    }
    if (p.n_folds < 2 || p.n_folds > 5) {
      fail("the cross-validation carries 2..5 folds");
      return;
    }
    if (p.n_folds > p.n_cells) {
      fail("the folds split cell lines — n_folds may not exceed the cell count (the backend's own 422)");
      return;
    }
    setDrBusy(true);
    setDrError(null);
    try {
      const response = await mlApi.drugResponseAnalyze({
        n_cells: p.n_cells,
        n_drugs: p.n_drugs,
        n_features: p.n_features,
        n_factors: p.n_factors,
        lr: p.lr,
        epochs: p.epochs,
        l2: p.l2,
        noise: p.noise,
        observed: p.observed,
        seed: p.seed,
        top_k: p.top_k,
        profiles: p.profiles,
        n_folds: p.n_folds,
      });
      setDrResult(response);
    } catch (error) {
      setDrResult(null);
      setDrError(describeError(error));
    } finally {
      setDrBusy(false);
    }
  }, [drParams]);

  // stage 14b: the pharmacogenomics analyze (sync light compute —
  // one button, client-side validation before any request; the
  // backend's own 422s surface verbatim; every p-value a labelled
  // statistic over the synthetic screen, one response scale only)
  // part23 §6.3 — the null-on-empty retain rule (see updateRpParam)
  const updatePgParam = useCallback(
    (key: keyof PharmacogenomicsParams, value: number | null) => {
      if (value !== null) {
        setPgParams((prev) => ({ ...prev, [key]: value }));
      }
    },
    [],
  );

  const handlePharmacogenomicsAnalyze = useCallback(async () => {
    const p = pgParams;
    const fail = (message: string) => {
      setPgResult(null);
      setPgError(message);
    };
    if (Object.values(p).some((value) => !Number.isFinite(value))) {
      fail("every analyze parameter must be a finite number");
      return;
    }
    if (p.seed < 0 || p.seed > 2147483647) {
      fail("the seed must lie in 0..2147483647 (the route's own bound)");
      return;
    }
    if (p.top_k < 1 || p.top_k > 20) {
      fail("the answer carries 1..20 associations (the route's own bound)");
      return;
    }
    setPgBusy(true);
    setPgError(null);
    try {
      const response = await mlApi.pharmacogenomicsAnalyze({
        seed: p.seed,
        top_k: p.top_k,
      });
      setPgResult(response);
    } catch (error) {
      setPgResult(null);
      setPgError(describeError(error));
    } finally {
      setPgBusy(false);
    }
  }, [pgParams]);

  // stage 15b: the multi-objective optimize (sync light compute —
  // one button, client-side validation before any request; the
  // backend's own 422s surface verbatim; every objective value a
  // labelled statistic over the synthetic frame)
  // part23 §6.3 — the null-on-empty retain rule (see updateRpParam)
  const updateMoParam = useCallback(
    (key: MultiobjectiveNumberKey, value: number | null) => {
      if (value !== null) {
        setMoParams((prev) => ({ ...prev, [key]: value }));
      }
    },
    [],
  );

  const toggleMoObjective = useCallback((label: string, checked: boolean) => {
    setMoParams((prev) => ({
      ...prev,
      objectives: checked
        ? [...prev.objectives, label]
        : prev.objectives.filter((name) => name !== label),
    }));
  }, []);

  const handleMultiobjectiveOptimize = useCallback(async () => {
    const p = moParams;
    const fail = (message: string) => {
      setMoResult(null);
      setMoError(message);
    };
    if (p.model.trim().length === 0 || p.model.length > 64) {
      fail("the model name must be 1..64 characters (the route's own bound)");
      return;
    }
    if (p.objectives.length < 2 || p.objectives.length > 3) {
      fail("a Pareto study needs 2..3 distinct objectives (the route's own bound)");
      return;
    }
    if (!Number.isInteger(p.n_trials) || p.n_trials < 1 || p.n_trials > 60) {
      fail("n_trials must be an integer in [1, 60] (the route's own bound)");
      return;
    }
    if (!Number.isInteger(p.cv) || p.cv < 2 || p.cv > 5) {
      fail("cv must be an integer in [2, 5] (the route's own bound)");
      return;
    }
    if (!Number.isInteger(p.seed) || p.seed < 0 || p.seed > 2147483647) {
      fail("the seed must lie in 0..2147483647 (the route's own bound)");
      return;
    }
    if (
      !Number.isInteger(p.n_weight_vectors) ||
      p.n_weight_vectors < 2 ||
      p.n_weight_vectors > 32
    ) {
      fail("n_weight_vectors must be an integer in [2, 32] (the route's own bound)");
      return;
    }
    if (
      !Number.isInteger(p.shortlist_keep) ||
      p.shortlist_keep < 1 ||
      p.shortlist_keep > 10
    ) {
      fail("shortlist_keep must be an integer in [1, 10] (the route's own bound)");
      return;
    }
    if (
      !Number.isInteger(p.n_estimators_low) ||
      !Number.isInteger(p.n_estimators_high) ||
      p.n_estimators_low >= p.n_estimators_high
    ) {
      fail("n_estimators needs integral bounds with low < high (the route's own rule)");
      return;
    }
    if (
      !Number.isInteger(p.max_depth_low) ||
      !Number.isInteger(p.max_depth_high) ||
      p.max_depth_low >= p.max_depth_high
    ) {
      fail("max_depth needs integral bounds with low < high (the route's own rule)");
      return;
    }
    setMoBusy(true);
    setMoError(null);
    try {
      const response = await mlApi.multiobjectiveOptimize({
        model: p.model.trim(),
        task: p.task,
        objectives: p.objectives,
        dimensions: [
          {
            name: "n_estimators",
            kind: "randint",
            low: p.n_estimators_low,
            high: p.n_estimators_high,
          },
          {
            name: "max_depth",
            kind: "randint",
            low: p.max_depth_low,
            high: p.max_depth_high,
          },
        ],
        n_trials: p.n_trials,
        cv: p.cv,
        sampler: p.sampler,
        seed: p.seed,
        weight_mode: p.weight_mode,
        n_weight_vectors: p.n_weight_vectors,
        shortlist_keep: p.shortlist_keep,
      });
      setMoResult(response);
    } catch (error) {
      setMoResult(null);
      setMoError(describeError(error));
    } finally {
      setMoBusy(false);
    }
  }, [moParams]);

  // the Multi-Response lane handlers (part17 §5 — the M1 lane: every
  // gate fires client-side BEFORE any request; the backend's own
  // typed errors ride the banner verbatim after)
  const mrSelectedStrategy = mrRegistry?.strategies.find((s) => s.key === mrStrategy) ?? null;

  const handleMrTrain = useCallback(async () => {
    if (mrFeatureColumns.length < 1) {
      setMrResult(null);
      setMrError("select at least one feature column (the route's own bound)");
      return;
    }
    if (mrTargetColumns.length < 2) {
      setMrResult(null);
      setMrError("multi-response training needs at least 2 target columns (the route's own bound)");
      return;
    }
    const overlap = mrFeatureColumns.filter((c) => mrTargetColumns.includes(c));
    if (overlap.length > 0) {
      setMrResult(null);
      setMrError(`columns cannot be both feature and target: ${overlap.join(", ")}`);
      return;
    }
    let targetWeights: number[] | null = null;
    const weightsText = mrWeightsText.trim();
    if (weightsText.length > 0) {
      const parts = weightsText.split(",").map((piece) => piece.trim());
      const parsed = parts.map((piece) => Number(piece));
      if (parsed.some((v) => !Number.isFinite(v) || v < 0)) {
        setMrResult(null);
        setMrError("target weights must be non-negative numbers, comma-separated (the route's own rule)");
        return;
      }
      if (parsed.length !== mrTargetColumns.length) {
        setMrResult(null);
        setMrError(
          `target weights need one entry per selected target (${mrTargetColumns.length} selected, ${parsed.length} given)`,
        );
        return;
      }
      if (parsed.reduce((a, b) => a + b, 0) <= 0) {
        setMrResult(null);
        setMrError("target weights must not all be zero (the route's own rule)");
        return;
      }
      targetWeights = parsed;
    }
    if (mrMissing === "per_target" && mrSelectedStrategy !== null && mrSelectedStrategy.mechanism !== "wrapper") {
      setMrResult(null);
      setMrError(
        "per_target missing handling rides the multi_output wrapper mechanism only — a native/chain estimator needs the complete Y block (the registry's own rule)",
      );
      return;
    }
    setMrBusy(true);
    setMrError(null);
    try {
      const params: Record<string, unknown> = {};
      const spec = mrSelectedStrategy;
      if (spec && (spec.mechanism === "wrapper" || spec.mechanism === "chain")) {
        params.base = mrBase;
      }
      const response = await mlApi.multiresponseTrain({
        dataset_id: mrDatasetId,
        feature_columns: mrFeatureColumns,
        target_columns: mrTargetColumns,
        strategy: mrStrategy,
        params: Object.keys(params).length > 0 ? params : null,
        preprocess: mrPreprocess,
        target_scaling: mrTargetScaling,
        test_size: mrTestSize,
        cv_folds: mrCvFolds,
        missing: mrMissing,
        group_column: mrGroupColumn.trim().length > 0 ? mrGroupColumn.trim() : null,
        sample_weight_column: null,
        target_weights: targetWeights,
        random_state: mrRandomState,
      });
      setMrResult(response);
      setMrResidualTarget(response.model.multiresponse.target_names[0] ?? null);
      setMrPredictModelId(response.model.model_id);
      const modelsResponse = await mlApi.multiresponseModels();
      setMrModels(modelsResponse.models);
    } catch (error) {
      setMrResult(null);
      setMrError(describeError(error));
    } finally {
      setMrBusy(false);
    }
  }, [
    mrFeatureColumns,
    mrTargetColumns,
    mrMissing,
    mrSelectedStrategy,
    mrDatasetId,
    mrStrategy,
    mrBase,
    mrPreprocess,
    mrTargetScaling,
    mrTestSize,
    mrCvFolds,
    mrGroupColumn,
    mrWeightsText,
    mrRandomState,
  ]);

  const handleMrPredict = useCallback(async () => {
    const text = mrPredictRowsText.trim();
    if (text.length === 0 || mrPredictModelId.length === 0) {
      setMrPredictResult(null);
      setMrPredictError("give a model id (a train above fills it) and rows as a JSON array");
      return;
    }
    let rows: unknown;
    try {
      rows = JSON.parse(text);
    } catch {
      setMrPredictResult(null);
      setMrPredictError("the rows must parse as JSON (an array of row objects)");
      return;
    }
    if (!Array.isArray(rows) || rows.length === 0) {
      setMrPredictResult(null);
      setMrPredictError("the rows must be a non-empty JSON array of row objects");
      return;
    }
    setMrPredictBusy(true);
    setMrPredictError(null);
    try {
      const response = await mlApi.multiresponsePredict({
        model_id: mrPredictModelId,
        rows,
      });
      setMrPredictResult(response);
    } catch (error) {
      setMrPredictResult(null);
      setMrPredictError(describeError(error));
    } finally {
      setMrPredictBusy(false);
    }
  }, [mrPredictRowsText, mrPredictModelId]);

  const handleMrExport = useCallback(async () => {
    const modelId = mrResult?.model.model_id;
    if (modelId === undefined) {
      return;
    }
    try {
      const artifact = await mlApi.multiresponseExport(modelId);
      setMrExportArtifact(artifact);
    } catch (error) {
      setMrError(describeError(error));
    }
  }, [mrResult]);

  // stage 21: the Experimental Design & Response Surface handlers
  // (part17 §6 — the R1 lane: every gate fires client-side BEFORE any
  // request; the backend's own typed errors ride the banner verbatim)
  const rsmParsedFactors = useMemo(() => {
    const rows: { name: string; low: number; high: number; unit: string | null }[] = [];
    for (const row of rsmFactorRows) {
      const low = Number(row.low);
      const high = Number(row.high);
      if (
        row.name.trim().length === 0 ||
        !Number.isFinite(low) ||
        !Number.isFinite(high)
      ) {
        return null;
      }
      rows.push({
        name: row.name.trim(),
        low,
        high,
        unit: row.unit.trim().length > 0 ? row.unit.trim() : null,
      });
    }
    const names = rows.map((r) => r.name);
    if (new Set(names).size !== names.length) {
      return null;
    }
    return rows;
  }, [rsmFactorRows]);

  const handleRsmDesign = useCallback(async () => {
    const factors = rsmParsedFactors;
    if (factors === null || factors.length < 2) {
      setRsmDesignResult(null);
      setRsmDesignError(
        "the design needs at least 2 valid factors (unique names, finite low < high)",
      );
      return;
    }
    if (factors.some((f) => f.low >= f.high)) {
      setRsmDesignResult(null);
      setRsmDesignError("every factor needs low < high (the route's own rule)");
      return;
    }
    setRsmDesignBusy(true);
    setRsmDesignError(null);
    try {
      const response = await mlApi.rsmDesign({
        factors,
        design: rsmDesignKey,
        alpha_type: rsmAlphaType,
        center_points: rsmCenterPoints,
        randomize: rsmRandomize,
        seed: rsmSeed,
        blocks: rsmBlocks,
      });
      setRsmDesignResult(response);
    } catch (error) {
      setRsmDesignResult(null);
      setRsmDesignError(describeError(error));
    } finally {
      setRsmDesignBusy(false);
    }
  }, [
    rsmParsedFactors,
    rsmDesignKey,
    rsmAlphaType,
    rsmCenterPoints,
    rsmRandomize,
    rsmSeed,
    rsmBlocks,
  ]);

  const handleRsmFit = useCallback(async () => {
    const factors = rsmParsedFactors;
    if (factors === null || factors.length < 2) {
      setRsmFitResult(null);
      setRsmFitError(
        "the fit needs at least 2 valid declared factors (the coding rides them)",
      );
      return;
    }
    if (rsmDatasetId !== null && rsmResponseColumns.length < 1) {
      setRsmFitResult(null);
      setRsmFitError(
        "a dataset fit needs at least one response column selected",
      );
      return;
    }
    setRsmFitBusy(true);
    setRsmFitError(null);
    try {
      const params: Record<string, unknown> =
        rsmDatasetId !== null
          ? {
              dataset_id: rsmDatasetId,
              factors,
              response_columns: rsmResponseColumns,
            }
          : {
              response_columns:
                rsmRegistry?.demo_dataset.responses ?? ["yield_pct", "purity_pct"],
            };
      const response = await mlApi.rsmFit(params);
      setRsmFitResult(response);
      setRsmPredictModelId(response.model.model_id);
      const modelsResponse = await mlApi.rsmModels();
      setRsmModels(modelsResponse.models);
    } catch (error) {
      setRsmFitResult(null);
      setRsmFitError(describeError(error));
    } finally {
      setRsmFitBusy(false);
    }
  }, [rsmParsedFactors, rsmDatasetId, rsmResponseColumns, rsmRegistry]);

  const handleRsmPredict = useCallback(async () => {
    const text = rsmPredictText.trim();
    if (text.length === 0 || rsmPredictModelId.length === 0) {
      setRsmPredictResult(null);
      setRsmPredictError(
        "give a model id (a fit above fills it) and points as a JSON array of factor rows",
      );
      return;
    }
    let points: unknown;
    try {
      points = JSON.parse(text);
    } catch {
      setRsmPredictResult(null);
      setRsmPredictError("the points must parse as JSON (an array of row objects)");
      return;
    }
    if (!Array.isArray(points) || points.length === 0) {
      setRsmPredictResult(null);
      setRsmPredictError("the points must be a non-empty JSON array of row objects");
      return;
    }
    setRsmPredictBusy(true);
    setRsmPredictError(null);
    try {
      const response = await mlApi.rsmPredict({
        model_id: rsmPredictModelId,
        points,
      });
      setRsmPredictResult(response);
    } catch (error) {
      setRsmPredictResult(null);
      setRsmPredictError(describeError(error));
    } finally {
      setRsmPredictBusy(false);
    }
  }, [rsmPredictText, rsmPredictModelId]);

  const handleRsmContour = useCallback(async () => {
    const modelId = rsmFitResult?.model.model_id;
    if (modelId === undefined) {
      setRsmContourResult(null);
      setRsmContourError("fit a surface first (the contour lane rides a fitted model)");
      return;
    }
    if (
      rsmContourPairX === null ||
      rsmContourPairY === null ||
      rsmContourPairX === rsmContourPairY
    ) {
      setRsmContourResult(null);
      setRsmContourError("the pair needs two DIFFERENT factors (the route's own rule)");
      return;
    }
    if (rsmContourMode === "response" && rsmContourResponse === null) {
      setRsmContourResult(null);
      setRsmContourError("the response mode needs the response name");
      return;
    }
    if (rsmContourMode === "desirability") {
      const modelResponses = rsmFitResult?.model.rsm.responses ?? [];
      const missingGoals = modelResponses.filter((r) => !(r in rsmGoalChoices));
      if (missingGoals.length > 0) {
        setRsmContourResult(null);
        setRsmContourError(
          `the desirability overlay needs a goal per response (missing: ${missingGoals.join(", ")})`,
        );
        return;
      }
    }
    setRsmContourBusy(true);
    setRsmContourError(null);
    try {
      const goals =
        rsmContourMode === "desirability"
          ? (rsmFitResult?.model.rsm.responses ?? []).map((r) => {
              const choice = rsmGoalChoices[r] ?? {
                goal: "maximize" as const,
                low: "",
                high: "",
                target: "",
                weight: "1",
              };
              return {
                response: r,
                goal: choice.goal,
                low: choice.low.trim().length > 0 ? Number(choice.low) : null,
                high: choice.high.trim().length > 0 ? Number(choice.high) : null,
                target:
                  choice.goal === "target" && choice.target.trim().length > 0
                    ? Number(choice.target)
                    : null,
                weight: Number(choice.weight) || 1,
              };
            })
          : null;
      const response = await mlApi.rsmContour({
        model_id: modelId,
        factor_x: rsmContourPairX,
        factor_y: rsmContourPairY,
        grid_points: rsmContourGrid,
        mode: rsmContourMode,
        response: rsmContourMode === "response" ? rsmContourResponse : null,
        goals,
      });
      setRsmContourResult(response);
    } catch (error) {
      setRsmContourResult(null);
      setRsmContourError(describeError(error));
    } finally {
      setRsmContourBusy(false);
    }
  }, [
    rsmFitResult,
    rsmContourPairX,
    rsmContourPairY,
    rsmContourMode,
    rsmContourResponse,
    rsmContourGrid,
    rsmGoalChoices,
  ]);

  const handleRsmOptimize = useCallback(async () => {
    const modelId = rsmFitResult?.model.model_id;
    if (modelId === undefined) {
      setRsmOptimizeResult(null);
      setRsmOptimizeError("fit a surface first (the optimiser rides a fitted model)");
      return;
    }
    const modelResponses = rsmFitResult?.model.rsm.responses ?? [];
    const goals: Record<string, unknown>[] = [];
    for (const r of modelResponses) {
      const choice = rsmGoalChoices[r];
      if (choice === undefined) {
        setRsmOptimizeResult(null);
        setRsmOptimizeError(
          `every model response needs a goal (missing: ${r})`,
        );
        return;
      }
      const weight = Number(choice.weight);
      if (!Number.isFinite(weight) || weight <= 0) {
        setRsmOptimizeResult(null);
        setRsmOptimizeError(`the weight for ${r} must be a positive number`);
        return;
      }
      goals.push({
        response: r,
        goal: choice.goal,
        low: choice.low.trim().length > 0 ? Number(choice.low) : null,
        high: choice.high.trim().length > 0 ? Number(choice.high) : null,
        target:
          choice.goal === "target" && choice.target.trim().length > 0
            ? Number(choice.target)
            : null,
        weight,
      });
    }
    setRsmOptimizeBusy(true);
    setRsmOptimizeError(null);
    try {
      const response = await mlApi.rsmOptimize({
        model_id: modelId,
        goals,
      });
      setRsmOptimizeResult(response);
    } catch (error) {
      setRsmOptimizeResult(null);
      setRsmOptimizeError(describeError(error));
    } finally {
      setRsmOptimizeBusy(false);
    }
  }, [rsmFitResult, rsmGoalChoices]);

  const handleRsmExport = useCallback(async () => {
    const modelId = rsmFitResult?.model.model_id;
    if (modelId === undefined) {
      return;
    }
    try {
      const artifact = await mlApi.rsmExport(modelId);
      setRsmExportArtifact(artifact);
    } catch (error) {
      setRsmFitError(describeError(error));
    }
  }, [rsmFitResult]);

  // stage 17: the Workflow Builder handlers (§8's construct/save/
  // reproduce surface — every gate fires client-side BEFORE any
  // request; the backend's own errors ride the banner verbatim after)
  const handleWfTemplateChange = useCallback(
    (templateId: string) => {
      setWfTemplateId(templateId);
      const template = wfTemplates?.templates.find(
        (t) => t.template_id === templateId,
      );
      if (template !== undefined) {
        setWfSpecText(JSON.stringify(template.spec, null, 2));
        setWfValidate(null);
        setWfRun(null);
        setWfJobId(null);
        setWfError(null);
      }
    },
    [wfTemplates],
  );

  /** Parse the editable spec — the thrown reason rides the banner
   * verbatim, never a silent fallback. */
  const parseWfSpec = useCallback((): Record<string, unknown> => {
    const trimmed = wfSpecText.trim();
    if (trimmed === "") {
      throw new Error("the spec is empty — load a template or paste a spec");
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch (error) {
      throw new Error(
        `invalid spec JSON — ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      throw new Error("the spec must be a JSON object (the route's own shape)");
    }
    return parsed as Record<string, unknown>;
  }, [wfSpecText]);

  const handleWorkflowValidate = useCallback(async () => {
    let spec: Record<string, unknown>;
    try {
      spec = parseWfSpec();
    } catch (error) {
      setWfValidate(null);
      setWfError(error instanceof Error ? error.message : String(error));
      return;
    }
    setWfBusy(true);
    setWfError(null);
    try {
      const response = await mlApi.workflowValidate(spec);
      setWfValidate(response);
    } catch (error) {
      setWfValidate(null);
      setWfError(describeError(error));
    } finally {
      setWfBusy(false);
    }
  }, [parseWfSpec]);

  const handleWorkflowRun = useCallback(async () => {
    let spec: Record<string, unknown>;
    try {
      spec = parseWfSpec();
    } catch (error) {
      setWfRun(null);
      setWfJobId(null);
      setWfError(error instanceof Error ? error.message : String(error));
      return;
    }
    if (
      !Number.isInteger(wfSeed) ||
      wfSeed < 0 ||
      wfSeed > WORKFLOW_MAX_SEED
    ) {
      setWfRun(null);
      setWfJobId(null);
      setWfError(
        `the seed must lie in 0..${WORKFLOW_MAX_SEED} (the route's own bound)`,
      );
      return;
    }
    if (
      !Number.isInteger(wfNSynthetic) ||
      wfNSynthetic < WORKFLOW_MIN_SYNTHETIC ||
      wfNSynthetic > WORKFLOW_MAX_SYNTHETIC
    ) {
      setWfRun(null);
      setWfJobId(null);
      setWfError(
        `n_synthetic must be an integer in [${WORKFLOW_MIN_SYNTHETIC}, ${WORKFLOW_MAX_SYNTHETIC}] (the route's own dial)`,
      );
      return;
    }
    const nodes = Array.isArray(spec["nodes"]) ? spec["nodes"].length : 0;
    const nodeCap =
      wfMode === "sync" ? WORKFLOW_SYNC_MAX_NODES : WORKFLOW_JOB_MAX_NODES;
    if (nodes > nodeCap) {
      setWfRun(null);
      setWfJobId(null);
      setWfError(
        `a ${wfMode}-mode run is bounded to ${nodeCap} nodes (the route's own bound — the spec carries ${nodes})`,
      );
      return;
    }
    setWfBusy(true);
    setWfError(null);
    setWfRun(null);
    setWfValidate(null);
    setWfJobId(null);
    try {
      const response = await mlApi.workflowRun({
        spec,
        seed: wfSeed,
        n_synthetic: wfNSynthetic,
        mode: wfMode,
      });
      if (response.mode === "sync") {
        setWfRun(response.run);
      } else {
        setWfJobId(response.job_id);
      }
    } catch (error) {
      setWfError(describeError(error));
    } finally {
      setWfBusy(false);
    }
  }, [parseWfSpec, wfMode, wfSeed, wfNSynthetic]);

  /** The job-mode COMPLETED relay — the authoritative REST result
   * parsed through the REAL run-record parser, never the WS payload
   * alone (§13). */
  const handleWfRunResult = useCallback((result: unknown) => {
    try {
      setWfRun(parseWorkflowRunRecord(result, "workflow job result"));
    } catch (error) {
      setWfError(describeError(error));
    }
  }, []);

  const handleWorkflowRunsLedger = useCallback(async () => {
    setWfLedgerBusy(true);
    try {
      const response = await mlApi.workflowRuns();
      setWfRuns(response);
    } catch (error) {
      setWfRuns(null);
      setWfError(describeError(error));
    } finally {
      setWfLedgerBusy(false);
    }
  }, []);

  // the r426 connect-up — the ledger drill-down: the DETAIL lane's
  // authoritative read (the full node records the summary row omits),
  // cached per run_id so a re-expand never refetches
  const toggleWorkflowRunDetail = useCallback(
    async (runId: string) => {
      if (wfDetailRunId === runId) {
        setWfDetailRunId(null);
        return;
      }
      setWfDetailRunId(runId);
      if (wfDetails[runId] !== undefined) {
        return;
      }
      setWfDetailError(null);
      setWfDetailBusyRunId(runId);
      try {
        const detail = await mlApi.workflowRunDetail(runId);
        setWfDetails((prev) => ({ ...prev, [runId]: detail }));
        setWfDetailBusyRunId(null);
      } catch (error) {
        setWfDetailError(describeError(error));
        setWfDetailBusyRunId(null);
      }
    },
    [wfDetailRunId, wfDetails],
  );

  // the r426 connect-up — the ledger drill-down's cell renderer (the
  // local narrows the Record index; a failed fetch never caches)
  const wfDetailCell = (runId: string): ReactNode => {
    const detail = wfDetails[runId];
    if (wfDetailBusyRunId === runId && detail === undefined) {
      return (
        <p className="text-xs text-[var(--color-muted-foreground)]">
          loading the run record…
        </p>
      );
    }
    if (detail === undefined) {
      return wfDetailError !== null ? (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
          {wfDetailError}
        </p>
      ) : null;
    }
    return <WorkflowRunDetailBlock run={detail} />;
  };

  // stage 17 derived: the selected template + the step-title lookup
  // (the chain renders the registry's own titles, never invented ones)
  const wfTemplate: WorkflowTemplateView | null =
    wfTemplates?.templates.find((t) => t.template_id === wfTemplateId) ??
    null;
  const wfStepTitles = new Map<string, string>(
    wfSteps?.steps.map((s) => [s.step_id, s.title] as [string, string]) ??
      [],
  );

  // stage 11b: the held-out evaluation (3 seeded repeats, test_size
  // 0.25 — the route's own defaults surfaced, one button, job lane)
  const handleSemiEvaluate = useCallback(async () => {
    if (selectedId === null || !isClassification) {
      return;
    }
    setSsEvalBusy(true);
    setSsEvalError(null);
    setSsEvalResult(null);
    setSsEvalJobId(null);
    try {
      const response = await mlApi.semiSupervisedEvaluate({
        datasetId: selectedId,
        method: ssMethod,
        testSize: 0.25,
        nRepeats: 3,
        randomState: 42,
        mode: "job",
      });
      if (response.mode === "job") {
        setSsEvalJobId(response.job.job_id);
      }
    } catch (error) {
      setSsEvalError(describeError(error));
    } finally {
      setSsEvalBusy(false);
    }
  }, [selectedId, isClassification, ssMethod]);

  const handleSemiEvaluateResult = useCallback(
    (result: unknown) => {
      try {
        const record = result as Record<string, unknown>;
        setSsEvalResult(
          parseSemiSupervisedEvaluation(
            record["evaluation"] ?? record,
            "semi evaluate result",
          ),
        );
      } catch (error) {
        setSsEvalError(describeError(error));
      }
    },
    [],
  );

  // stage 12: the SHAP explainability lane (sync by default; job mode
  // relays the same payload through the JobRunCard)
  const handleExplain = useCallback(async () => {
    if (selectedTrained === null) {
      return;
    }
    if (
      !Number.isInteger(exMaxRows) ||
      exMaxRows < 1 ||
      exMaxRows > EXPLAIN_MAX_ROWS
    ) {
      setExError(
        `max_rows must be an integer in [1, ${EXPLAIN_MAX_ROWS}] (the route's own bound)`,
      );
      return;
    }
    setExError(null);
    setExResult(null);
    setExArtifactStatuses({});
    setExBusy(true);
    try {
      const response = await mlApi.explain({
        modelId: selectedTrained.model_id,
        datasetId: null, // the model's own training dataset
        maxRows: exMaxRows,
        figure: exFigure,
        mode: "sync",
      });
      if (response.mode === "sync") {
        setExResult(response.explain);
      }
    } catch (error) {
      setExError(describeError(error));
    } finally {
      setExBusy(false);
    }
  }, [selectedTrained, exMaxRows, exFigure]);

  // stage 12b: the ML-1 conformal lane — the calibration slice rides the
  // bounded column bridge over the model's own dataset (the same
  // datasetsApi.column lane the AD stage uses; the SMILES column rides
  // along for the scaffold-wise coverage table when one is picked)
  const handleConformalRun = useCallback(async () => {
    if (selectedTrained === null) {
      return;
    }
    if (cfCalRows < 2 || cfTestRows < 1) {
      setCfError(
        "the calibration slice needs at least 2 rows and the test slice at least 1 (the routes' own bounds)",
      );
      return;
    }
    if (!(cfAlpha > 0 && cfAlpha < 1)) {
      setCfError("alpha must be strictly between 0 and 1");
      return;
    }
    setCfError(null);
    setCfBusy(true);
    setCfRegResult(null);
    setCfClsResult(null);
    setCfSlice(null);
    try {
      const datasetId = selectedTrained.dataset_id;
      const features = selectedTrained.features;
      if (features.length === 0) {
        throw new Error("the trained model's view carries no feature list");
      }
      const target = selectedTrained.target;
      if (target === null || target === "") {
        throw new Error(
          "the trained model's view carries no target column (the calibration labels)",
        );
      }
      const limit = cfCalRows + cfTestRows;
      const featureColumns = await Promise.all(
        features.map((name) => datasetsApi.column(datasetId, name, limit)),
      );
      const targetColumn = await datasetsApi.column(
        datasetId,
        target,
        limit,
      );
      const returned = Math.min(
        ...featureColumns.map((column) => column.returned),
        targetColumn.returned,
      );
      const datasetRows = targetColumn.n_rows ?? 0;
      const truncated =
        featureColumns.some((column) => column.truncated) ||
        targetColumn.truncated;
      const smilesColumn =
        cfSmilesColumn !== "" &&
        (selected?.columns ?? []).includes(cfSmilesColumn)
          ? cfSmilesColumn
          : null;
      const smilesColumnData =
        smilesColumn !== null
          ? await datasetsApi.column(datasetId, smilesColumn, limit)
          : null;
      const cal: number[][] = [];
      const test: number[][] = [];
      const yCal: number[] = [];
      const yTest: number[] = [];
      const testSmiles: string[] = [];
      const testLabels: (string | number)[] = [];
      const calLabels: (string | number)[] = [];
      const isRegression = selectedTrained.task === "regression";
      // cap the slice sizes to the rows the bridge actually assembled,
      // preserving the requested calibration:test ratio (the honest
      // small-dataset lane — the slice readout states the real sizes)
      const requested = cfCalRows + cfTestRows;
      const calTarget =
        returned >= requested
          ? cfCalRows
          : Math.max(2, Math.floor((cfCalRows / requested) * returned));
      const testTarget = Math.max(
        1,
        Math.min(cfTestRows, returned - calTarget),
      );
      let skipped = 0;
      for (let i = 0; i < returned; i++) {
        const row: number[] = [];
        let numeric = true;
        for (const column of featureColumns) {
          const value = column.values[i];
          if (typeof value === "number" && Number.isFinite(value)) {
            row.push(value);
          } else {
            numeric = false;
            break;
          }
        }
        const label = targetColumn.values[i];
        const labelOk = isRegression
          ? typeof label === "number" && Number.isFinite(label)
          : typeof label === "number" ||
            (typeof label === "string" && label !== "");
        if (!numeric || !labelOk) {
          skipped += 1;
          continue;
        }
        if (cal.length < calTarget) {
          cal.push(row);
          yCal.push(label as number);
          calLabels.push(label as string | number);
        } else if (test.length < testTarget) {
          test.push(row);
          yTest.push(label as number);
          testLabels.push(label as string | number);
          if (smilesColumnData !== null) {
            const smile = smilesColumnData.values[i];
            testSmiles.push(
              typeof smile === "string" ? smile : String(smile ?? ""),
            );
          }
        } else {
          break;
        }
      }
      if (cal.length < 2 || test.length < 1) {
        throw new Error(
          `the bounded column bridge assembled only ${cal.length} calibration rows and ${test.length} test rows (skipped ${skipped}) — lower the slice sizes or register a larger dataset`,
        );
      }
      setCfSlice({
        cal: cal.length,
        test: test.length,
        datasetRows,
        skipped,
        truncated,
        smilesColumn,
      });
      if (selectedTrained.task === "regression") {
        const result = await modelEvaluationApi.conformalRegression({
          modelId: selectedTrained.model_id,
          xCal: cal,
          yCal,
          xTest: test,
          yTest,
          alpha: cfAlpha,
          groups: null,
          smiles: smilesColumnData !== null ? testSmiles : null,
        });
        setCfRegResult(result);
      } else {
        const result = await modelEvaluationApi.conformalClassification({
          modelId: selectedTrained.model_id,
          xCal: cal,
          yCal: calLabels,
          xTest: test,
          yTest: testLabels,
          alpha: cfAlpha,
          conditional: cfConditional,
        });
        setCfClsResult(result);
      }
    } catch (error) {
      setCfError(describeError(error));
    } finally {
      setCfBusy(false);
    }
  }, [selectedTrained, cfCalRows, cfTestRows, cfAlpha, cfConditional, cfSmilesColumn, selected]);

  // stage 12b: the family catalog fetch — the four paths' own honesty
  // notes rendered beside the panel (fetched once per model selection)
  useEffect(() => {
    if (selectedTrained === null || cfCatalog !== null) {
      return;
    }
    let cancelled = false;
    modelEvaluationApi
      .catalog()
      .then((catalog) => {
        if (!cancelled) {
          setCfCatalog(catalog);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setCfCatalogError(describeError(error));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedTrained, cfCatalog]);

  // stage 12b: the SMILES column default — the dataset's own first
  // smiles-named column (the §15.4 detector's client-side echo; "" keeps
  // the panel honest: no SMILES, no scaffold-coverage table)
  useEffect(() => {
    if (selected === null) {
      return;
    }
    const candidate = selected.columns.find((name) =>
      name.toLowerCase().includes("smiles"),
    );
    setCfSmilesColumn(candidate ?? "");
  }, [selected]);

  // the shared digest-verified download lane (the artifacts client's
  // own raw lane — reused by the AD figure and the Export stage)
  const verifiedDownload = useCallback(
    async (artifact: ArtifactView): Promise<string> => {
      const download = await artifactsApi.download(artifact.artifact_id);
      let status: string;
      if (download.digest_verified === true) {
        status = `digest verified: ${download.actual_sha256?.slice(0, 16)}…`;
      } else if (download.digest_verified === null) {
        status =
          "downloaded; local digest unavailable (insecure context) — the route's X-Artifact-SHA256 was received";
      } else {
        status =
          "DIGEST MISMATCH — the downloaded bytes differ from the route's promise";
      }
      const url = URL.createObjectURL(download.blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = download.filename;
      anchor.click();
      URL.revokeObjectURL(url);
      return status;
    },
    [],
  );

  const handleAdArtifactDownload = useCallback(async () => {
    if (adResult?.artifact === null || adResult === null) {
      return;
    }
    setAdArtifactStatus(null);
    try {
      setAdArtifactStatus(await verifiedDownload(adResult.artifact));

    } catch (error) {
      setAdArtifactStatus(describeError(error));
    }
  }, [adResult, verifiedDownload]);

  const handleWilliamsArtifactDownload = useCallback(async () => {
    if (williamsResult === null || williamsResult.artifact === null) {
      return;
    }
    setWilliamsArtifactStatus(null);
    try {
      setWilliamsArtifactStatus(await verifiedDownload(williamsResult.artifact));
    } catch (error) {
      setWilliamsArtifactStatus(describeError(error));
    }
  }, [williamsResult, verifiedDownload]);

  const handleExplainArtifactDownload = useCallback(
    async (artifactId: string) => {
      const artifact = exResult?.artifacts.find(
        (a) => a.artifact_id === artifactId,
      );
      if (artifact === undefined || exResult === null) {
        return;
      }
      setExArtifactStatuses((prev) => ({ ...prev, [artifactId]: "…" }));
      try {
        const status = await verifiedDownload(artifact);
        setExArtifactStatuses((prev) => ({ ...prev, [artifactId]: status }));
      } catch (error) {
        setExArtifactStatuses((prev) => ({
          ...prev,
          [artifactId]: describeError(error),
        }));
      }
    },
    [exResult, verifiedDownload],
  );

  // stage 13: the export over the LAST predictions block
  const handleExport = useCallback(async () => {
    if (predictResult === null) {
      return;
    }
    setExportBusy(true);
    setExportError(null);
    setExportArtifact(null);
    setDigestStatus(null);
    try {
      const built = buildPredictionExportRows(predictResult);
      if (built.rows.length > TABLE_EXPORT_MAX_ROWS) {
        throw new Error(
          `the prediction set carries ${built.rows.length} rows; the table export route's own cap is ${TABLE_EXPORT_MAX_ROWS}`,
        );
      }
      if (built.rows.length === 0) {
        throw new Error("the prediction block carries no rows to export");
      }
      const request: VisualizationTableRequest = {
        rows: built.rows,
        format: exportFormat,
        filename: "ml-predictions",
      };
      const raw = await api.post<Record<string, unknown>>(
        "/api/v1/visualization/table",
        request,
      );
      const artifact = raw["artifact"];
      setExportArtifact(
        typeof artifact === "object" && artifact !== null
          ? parseArtifactView(artifact, "export artifact")
          : null,
      );
    } catch (error) {
      setExportError(describeError(error));
    } finally {
      setExportBusy(false);
    }
  }, [predictResult, exportFormat]);

  const handleDownload = useCallback(async () => {
    if (exportArtifact === null) {
      return;
    }
    setDigestStatus(null);
    try {
      setDigestStatus(await verifiedDownload(exportArtifact));
    } catch (error) {
      setDigestStatus(describeError(error));
    }
  }, [exportArtifact, verifiedDownload]);

  const compareModels = [...trainedModels].sort((a, b) => {
    if (a.cv_mean === null && b.cv_mean === null) {
      return 0;
    }
    if (a.cv_mean === null) {
      return 1;
    }
    if (b.cv_mean === null) {
      return -1;
    }
    return b.cv_mean - a.cv_mean;
  });

  const classificationCatalog = catalog.filter(
    (entry) =>
      (entry.task === "classification" || entry.task === "both") &&
      entry.available,
  );

  // part26 R21 — the regression-capable base estimators the
  // semi-supervised regression lane offers (the backend's own registry
  // resolves the name; ridge is its default)
  const regressionCatalog = catalog.filter(
    (entry) =>
      (entry.task === "regression" || entry.task === "both") &&
      entry.available,
  );

  return (
    <div className="mx-auto max-w-screen-2xl px-4 py-10 sm:px-6 lg:px-8">
      {/* §6.2 — the page lane spans to the wide canvas cap (1536px)
          with fluid padding matching the app shell header: the old
          max-w-7xl centered column starved the multi-stage workflow
          at 1440p+. The prose lane below stays narrow (a readable
          measure), while the parameter and result lanes ride
          responsive grids. */}
      <div className="max-w-3xl">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-foreground)]">
          Machine Learning
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted-foreground)]">
          The complete sequential workflow — select dataset, target and
          features, preprocess, configure split/CV, algorithm,
          hyperparameters, train, evaluate, compare, applicability
          domain, semi-supervised learning, explainability, export —
          every step runs the real Python backend through the local API.
        </p>
        <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
          State, honestly: the train and semi-supervised lanes run as
          managed background jobs with the authoritative REST result
          relay; the predict lane runs sync over the registered
          dataset&apos;s own feature matrix (its evaluation block now
          plots through the interactive Plotly lanes — the parity
          scatter with per-click sample metadata, the confusion
          heatmap, the AD query-distance view, the mean-|SHAP| bar);
          the applicability-domain stage assembles x_test through
          the bounded column bridge; the explainability stage runs
          the real shap_summary engine sync over a bounded sample
          (job mode available) and refuses non-tree estimators
          honestly. No feature on this page is a claim that was not
          executed.
        </p>
      </div>

      <div className="mt-6">
        {/* part16 §8 (Phase 5): the workspace's demo-data entry point */}
        <DemoDataSection
          workflow="machine-learning"
          onDatasetLoaded={() => void refreshRegistry()}
        />
      </div>

      <StageHeader
        index={1}
        title="Select Dataset"
        hint="the session registry, one dataset selected"
        icon={<Database aria-hidden className="h-4 w-4" />}
      >
        {registryError !== null ? <ErrorBanner message={registryError} /> : null}
        <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
          <div className="max-h-48 overflow-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 bg-[var(--color-muted)]">
                <tr>
                  {["Name", "Rows", "Columns", "Target", "Task", "Created"].map((header) => (
                    <th key={header} scope="col" className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {datasets.map((entry) => (
                  <tr
                    key={entry.dataset_id}
                    onClick={() => void selectDataset(entry.dataset_id)}
                    className={`cursor-pointer border-t border-[var(--color-border)] ${
                      entry.dataset_id === selectedId
                        ? "bg-[var(--color-accent)]"
                        : "bg-[var(--color-card)] hover:bg-[var(--color-accent)]/50"
                    }`}
                  >
                    <td className="whitespace-nowrap px-3 py-1.5 font-medium text-[var(--color-foreground)]">{entry.name}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.shape[0]}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.shape[1]}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.target ?? "—"}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.task ?? "—"}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.created_at}</td>
                  </tr>
                ))}
                {datasets.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-4 text-center text-[var(--color-muted-foreground)]">
                      No datasets registered yet — import one in the Datasets workspace.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
        {selectionError !== null ? <div className="mt-3"><ErrorBanner message={selectionError} /></div> : null}
        {selected !== null ? (
          <Card className="mt-4">
            <CardHeader>
              <CardTitle className="text-base">{selected.name}</CardTitle>
              <CardDescription>
                {selected.shape[0]} rows × {selected.shape[1]} columns ·{" "}
                {selected.n_features} numeric features · target{" "}
                {selected.target ?? "none"} · task {selected.task ?? "inferred"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-[var(--color-muted-foreground)]">
                The registered dataset&apos;s own view — the training,
                prediction and applicability-domain lanes below all
                reference this dataset_id; the authoritative frame stays
                server-side (§17.1&apos;s control-plane rule).
              </p>
            </CardContent>
          </Card>
        ) : null}
      </StageHeader>

      <StageHeader
        index={2}
        title="Target & Features"
        hint="read-only, from the registered dataset's own loader policy"
        icon={<Target aria-hidden className="h-4 w-4" />}
      >
        <Card>
          <CardContent>
            {selected === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                Select a dataset above to see its target and feature
                columns.
              </p>
            ) : (
              <div>
                <div className="flex flex-wrap gap-2">
                  <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                    target: {selected.target ?? "none (auto-detected)"}
                  </span>
                  <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                    task: {selected.task ?? "inferred"}
                  </span>
                  <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                    {selected.n_features} numeric features
                  </span>
                </div>
                <FeatureChips title="Feature columns (the training matrix)" columns={selected.feature_names} />
                <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                  The target and feature columns come from the
                  registered dataset&apos;s own loader policy
                  (target auto-detection, task inference, non-numeric
                  column dropping) — this frame does not re-derive or
                  override them; the matrix itself never crosses the
                  JSON boundary.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </StageHeader>

      <StageHeader
        index={3}
        title="Preprocess"
        hint="the training pipeline's own imputation and scaling"
        icon={<Filter aria-hidden className="h-4 w-4" />}
      >
        <Card>
          <CardContent>
            <label className="flex items-center gap-2 text-sm text-[var(--color-foreground)]">
              <input
                type="checkbox"
                checked={preprocess}
                onChange={(event) => setPreprocess(event.target.checked)}
                className="h-4 w-4"
              />
              preprocess (imputation + standardization inside the
              fitted pipeline)
            </label>
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              On, the train engine wraps the estimator in its own
              preprocessing pipeline (missing-value imputation and
              scaling fitted on the training folds only); off, the raw
              numeric feature matrix goes straight to the estimator —
              the backend&apos;s own train_model policy either way.
            </p>
          </CardContent>
        </Card>
      </StageHeader>

      <StageHeader
        index={4}
        title="Configure Split / CV"
        hint="cv folds, hyperparameter search, workers, seed"
        icon={<SlidersHorizontal aria-hidden className="h-4 w-4" />}
      >
        <Card>
          <CardContent>
            <div className="flex flex-wrap items-end gap-3">
              {/* part23 Stage D §6.3/§6.4 — the split/CV knobs ride the
                  shared SuggestedValueInput: label + one-line scientific
                  explanation + suggestions anchored on the backend's own
                  schema + the real bounds mirrored. cv: routes/ml.py
                  TrainRequest `cv: int = Field(default=5, ge=2, le=10)`.
                  random_state: `int = 42` — the schema declares NO bound,
                  so none is mirrored (never invented). test_size:
                  TrainSplitSpec `gt=0.0, lt=1.0` — an OPEN interval, so no
                  closed min/max is mirrored either; 0.2 is the schema's
                  own default and 0.25 the workflow lane's held-out
                  fallback. The form always sends a number, so a null (the
                  field emptied) keeps the previous value — the payload
                  contract is unchanged. */}
              <SuggestedValueInput
                label="CV folds"
                explanation="K-fold cross-validation refits the estimator k times and averages the held-out fold scores — cv_mean and cv_std estimate generalization."
                value={cv}
                onChange={(value) => {
                  if (value !== null) {
                    setCv(value);
                  }
                }}
                suggestions={[3, 5, 10]}
                min={2}
                max={10}
                integer
                defaultValue={5}
              />
              <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                <input
                  type="checkbox"
                  checked={tune}
                  onChange={(event) => setTune(event.target.checked)}
                  className="h-4 w-4"
                />
                tune (hyperparameter search)
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                n_jobs
                <input
                  type="number"
                  min={-1}
                  max={64}
                  value={nJobs}
                  onChange={(event) => setNJobs(Number(event.target.value))}
                  className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                />
              </label>
              <span className="basis-full text-[10px] leading-snug text-[var(--color-muted-foreground)]">
                n_jobs: parallel workers for training. 1 (safe default) trains
                sequentially — each model also runs its own internal workers at
                the same count, and BLAS threads are budgeted so layers never
                oversubscribe the machine. -1 requests all cores; a memory-aware
                guard may reduce it (reported in the result), never your data,
                folds, or search space.
              </span>
              <SuggestedValueInput
                label="Random seed"
                explanation="The RNG seed for the split and the estimator; fixing it makes the run reproducible."
                value={randomState}
                onChange={(value) => {
                  if (value !== null) {
                    setRandomState(value);
                  }
                }}
                suggestions={[0, 42, 123, 2024]}
                integer
                defaultValue={42}
              />
              <label className="text-xs text-[var(--color-muted-foreground)]">
                split strategy
                <select
                  value={splitStrategy}
                  onChange={(event) =>
                    setSplitStrategy(event.target.value as "none" | SplitStrategy)}
                  className="mt-1 w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                >
                  <option value="none">none (train on the full frame)</option>
                  <option value="random">random</option>
                  <option value="stratified">stratified</option>
                  <option value="scaffold">scaffold</option>
                  <option value="group">group</option>
                  <option value="kennard_stone">kennard_stone</option>
                  <option value="temporal">temporal</option>
                </select>
              </label>
              {splitStrategy === "scaffold" ? (
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  SMILES column
                  <select
                    value={splitSmilesColumn}
                    onChange={(event) => setSplitSmilesColumn(event.target.value)}
                    className="mt-1 w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  >
                    <option value="">auto-detect</option>
                    {(selected?.columns ?? []).map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </label>
              ) : null}
              {splitStrategy === "group" ? (
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  group column
                  <select
                    value={splitGroupColumn}
                    onChange={(event) => setSplitGroupColumn(event.target.value)}
                    className="mt-1 w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  >
                    <option value="">select…</option>
                    {(selected?.columns ?? []).map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </label>
              ) : null}
              {splitStrategy !== "none" ? (
                <SuggestedValueInput
                  label="Held-out size"
                  explanation="The held-out fraction used once for the final unbiased estimate."
                  value={splitTestSize}
                  onChange={(value) => {
                    if (value !== null) {
                      setSplitTestSize(value);
                    }
                  }}
                  suggestions={[0.2, 0.25, 0.3]}
                  step={0.05}
                  defaultValue={0.2}
                />
              ) : null}
            </div>
            {splitStrategy === "group" && splitGroupColumn === "" ? (
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                The group strategy needs an explicit group column — group labels are never guessed.
              </p>
            ) : null}
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              The cv folds (2-10), the hyperparameter search toggle, the
              worker count (-1 = all cores, the backend passes it
              through verbatim) and the seed feed the TrainRequest body
              verbatim — the split itself is the backend&apos;s own
              cross-validation structure over the registered frame.
              A split strategy beyond "none" additionally carves a
              strategy-aware held-out side BEFORE the fit (the same
              ml/splits engine the Datasets workspace&apos;s split stage
              rides): scaffold holds Bemis–Murcko families whole, group
              holds labeled cohorts whole, kennard_stone spreads the
              feature space, and temporal cuts in given order — the
              carve, its sides and its group census ride the train
              answer and the run record.
            </p>
          </CardContent>
        </Card>
      </StageHeader>

      <StageHeader
        index={5}
        title="Select Algorithm"
        hint="the registry catalog, task-synced"
        icon={<Layers aria-hidden className="h-4 w-4" />}
      >
        <Card>
          <CardContent>
            {selectedTask === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                Select a dataset whose task is one of the registry&apos;s
                two (classification / regression) — the catalog filter
                syncs with the dataset&apos;s own task.
              </p>
            ) : (
              <>
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  task filter: {selectedTask}
                  {catalogBusy ? " — fetching the catalog…" : ""}
                </p>
                {catalogError !== null ? <div className="mt-3"><ErrorBanner message={catalogError} /></div> : null}
                <div className="mt-3 overflow-hidden rounded-lg border border-[var(--color-border)]">
                  <div className="max-h-64 overflow-auto">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 bg-[var(--color-muted)]">
                        <tr>
                          {["Name", "Task", "Available", "Notes"].map((header) => (
                            <th key={header} scope="col" className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]">
                              {header}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {catalog.map((entry) => (
                          <tr
                            key={entry.name}
                            onClick={() => {
                              if (entry.available) {
                                setSelectedModel(entry.name);
                              }
                            }}
                            className={`border-t border-[var(--color-border)] ${
                              entry.available
                                ? `cursor-pointer ${
                                    entry.name === selectedModel
                                      ? "bg-[var(--color-accent)]"
                                      : "bg-[var(--color-card)] hover:bg-[var(--color-accent)]/50"
                                  }`
                                : "bg-[var(--color-card)] opacity-60"
                            }`}
                          >
                            <td className="whitespace-nowrap px-3 py-1.5 font-medium text-[var(--color-foreground)]">{entry.name}</td>
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.task}</td>
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {entry.available ? "yes" : "unavailable"}
                              {entry.requires !== null ? ` (requires ${entry.requires})` : ""}
                            </td>
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.notes}</td>
                          </tr>
                        ))}
                        {catalog.length === 0 && catalogBusy === false ? (
                          <tr>
                            <td colSpan={4} className="px-3 py-4 text-center text-[var(--color-muted-foreground)]">
                              The registry catalog returned no entries for this task.
                            </td>
                          </tr>
                        ) : null}
                      </tbody>
                    </table>
                  </div>
                </div>
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  One source of truth: the backend&apos;s own
                  list_models projection (name, task, available,
                  requires, notes). Unavailable entries stay visible,
                  disabled — their optional dependency is not built
                  into this offline bundle, and no request fires for
                  them.
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </StageHeader>

      <StageHeader
        index={6}
        title="Configure Hyperparameters"
        hint="estimator parameter overrides as JSON"
        icon={<Braces aria-hidden className="h-4 w-4" />}
      >
        <Card>
          <CardContent>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-[var(--color-foreground)]">
                model_params (JSON object of estimator parameter overrides)
              </span>
              <textarea
                value={modelParamsText}
                onChange={(event) => setModelParamsText(event.target.value)}
                placeholder='{"max_depth": 6} or empty for the registry defaults'
                rows={4}
                spellCheck={false}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs"
              />
            </label>
            {modelParamsError !== null ? (
              <p role="alert" className="mt-2 text-xs text-[var(--color-destructive)]">
                {modelParamsError}
              </p>
            ) : null}
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              Hyperparameter overrides pin the estimator&apos;s own
              capacity knobs — tree depth, regularisation strength,
              iteration counts — before the fit; empty leaves the
              registry&apos;s defaults in force. Validated on submit: the
              text must parse as a JSON object of parameter overrides,
              or stay empty — invalid JSON never leaves the page.
              With tune on, the registry&apos;s own hyperparameter
              search runs over its default grid; these overrides pin
              the estimator&apos;s fixed parameters either way.
            </p>
          </CardContent>
        </Card>
      </StageHeader>

      <StageHeader
        index={7}
        title="Train"
        hint="the REAL train_model engine as a managed job"
        icon={<Brain aria-hidden className="h-4 w-4" />}
      >
        <Card>
          <CardContent>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs text-[var(--color-muted-foreground)]">
                dataset {selectedId ?? "—"} · model {selectedModel || "—"} ·
                task {selectedTask ?? "inferred"} · cv {cv} · tune{" "}
                {tune ? "on" : "off"} · n_jobs {nJobs} · seed {randomState}
                {splitStrategy !== "none"
                  ? ` · split ${splitStrategy} (held-out ${splitTestSize})`
                  : " · split full frame"}
              </span>
              <Button
                size="sm"
                disabled={
                  selectedId === null ||
                  selectedModel === "" ||
                  selectedTask === null ||
                  (splitStrategy === "group" && splitGroupColumn === "") ||
                  trainBusy
                }
                onClick={() => void handleTrain()}
              >
                <Brain aria-hidden className="h-4 w-4" />
                {trainBusy ? "Submitting…" : "Train the model"}
              </Button>
            </div>
            {trainError !== null ? <div className="mt-3"><ErrorBanner message={trainError} /></div> : null}
            {trainJobId !== null ? (
              <div className="mt-3">
                <JobRunCard jobId={trainJobId} resultLabel="the trained model view" onResult={handleTrainResult} />
              </div>
            ) : null}
            {trainedModel !== null ? (
              <TrainedModelCard model={trainedModel} />
            ) : (
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                The train job registers the fitted model in the
                session&apos;s model store and relays its view — name,
                cv scores, best_params, fit_seconds — through the
                authoritative REST result.
              </p>
            )}
            {trainedSplit !== null ? (
              <div className="mt-3 rounded-lg border border-[var(--color-border)] p-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  strategy={trainedSplit.strategy} · held-out size{" "}
                  {trainedSplit.test_size} · seed {trainedSplit.random_state} ·{" "}
                  train {trainedSplit.sides.train.rows} of {trainedSplit.n_rows}{" "}
                  rows · held-out {trainedSplit.sides.heldout.rows}
                  {trainedSplit.group_census !== null
                    ? ` · ${trainedSplit.group_census.train.n_groups} train groups · ${trainedSplit.group_census.heldout.n_groups} held-out groups`
                    : ""}
                </p>
                {trainedSplit.group_census !== null ? (
                  trainedSplit.group_census.shared_groups.length === 0 ? (
                    <p className="mt-1 text-xs font-medium text-[var(--color-foreground)]">
                      0 shared groups across the sides — the honest carve
                      {trainedSplit.strategy === "scaffold" &&
                      trainedSplit.smiles_column !== null
                        ? ` (Bemis–Murcko families kept whole over “${trainedSplit.smiles_column}”)`
                        : trainedSplit.strategy === "group" &&
                            trainedSplit.group_column !== null
                          ? ` (cohorts kept whole over “${trainedSplit.group_column}”)`
                          : ""}
                      . The cv scores below are computed over the carved
                      train side only.
                    </p>
                  ) : (
                    <p className="mt-1 text-xs font-medium text-destructive">
                      {trainedSplit.group_census.shared_groups.length} shared
                      groups across the sides — a leakage verdict, not a
                      warning.
                    </p>
                  )
                ) : null}
                {/* part23 §5.2 — the carve's own split sizes as a real
                    bar chart (the response's sides block; no val side
                    exists in this schema, so none is drawn) */}
                <div className="mt-2">
                  <p className="mb-1 text-xs font-medium text-[var(--color-foreground)]">
                    carve sizes — train versus held-out rows
                  </p>
                  <PlotlyFigure
                    ariaLabel={`the carve's split sizes: ${trainedSplit.sides.train.rows} train rows and ${trainedSplit.sides.heldout.rows} held-out rows`}
                    height={160}
                    data={[
                      {
                        type: "bar",
                        name: "rows",
                        x: ["train", "held-out"],
                        y: [
                          trainedSplit.sides.train.rows,
                          trainedSplit.sides.heldout.rows,
                        ],
                        customdata: [
                          [
                            trainedSplit.strategy,
                            trainedSplit.n_rows > 0
                              ? `${((trainedSplit.sides.train.rows / trainedSplit.n_rows) * 100).toFixed(1)}% of ${trainedSplit.n_rows} rows`
                              : "share unknown",
                          ],
                          [
                            trainedSplit.strategy,
                            trainedSplit.n_rows > 0
                              ? `${((trainedSplit.sides.heldout.rows / trainedSplit.n_rows) * 100).toFixed(1)}% of ${trainedSplit.n_rows} rows`
                              : "share unknown",
                          ],
                        ],
                        hovertemplate:
                          "%{x}: %{y} rows · %{customdata[1]}" +
                          " · strategy %{customdata[0]}<extra></extra>",
                        marker: {
                          color: ["var(--chart-1)", "var(--chart-4)"],
                        },
                      },
                    ]}
                  />
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </StageHeader>

      <StageHeader
        index={8}
        title="Evaluate — Inspect Predictions"
        hint="the model's predictions over the selected dataset"
        icon={<ClipboardCheck aria-hidden className="h-4 w-4" />}
      >
        <Card>
          <CardContent>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-sm">
                <span className="mb-1 block font-medium text-[var(--color-foreground)]">Trained model</span>
                <select
                  value={selectedTrainedId ?? ""}
                  onChange={(event) => {
                    const modelId = event.target.value;
                    if (modelId !== "") {
                      void selectTrainedModel(modelId);
                    }
                  }}
                  className="w-56 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                >
                  <option value="">select…</option>
                  {trainedModels.map((model) => (
                    <option key={model.model_id} value={model.model_id}>
                      {model.name} · {model.model_id}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                <input
                  type="checkbox"
                  checked={predictProba}
                  onChange={(event) => setPredictProba(event.target.checked)}
                  className="h-4 w-4"
                />
                predict_proba
              </label>
              <Button
                size="sm"
                disabled={
                  selectedId === null ||
                  selectedTrainedId === null ||
                  predictBusy
                }
                onClick={() => void handlePredict()}
              >
                <ClipboardCheck aria-hidden className="h-4 w-4" />
                {predictBusy ? "Predicting…" : "Inspect predictions"}
              </Button>
            </div>
            {predictError !== null ? <div className="mt-3"><ErrorBanner message={predictError} /></div> : null}
            {predictResult !== null ? (
              <div className="mt-4">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  model {predictResult.model_id} over dataset{" "}
                  {selectedId ?? "—"} · {predictResult.n_rows} rows predicted
                </p>
                <div className="mt-2 overflow-hidden rounded-lg border border-[var(--color-border)]">
                  <div className="max-h-72 overflow-auto">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 bg-[var(--color-muted)]">
                        <tr>
                          <th scope="col" className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]">row</th>
                          <th scope="col" className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]">prediction</th>
                        </tr>
                      </thead>
                      <tbody>
                        {predictResult.predictions.slice(0, 20).map((prediction, i) => (
                          <tr key={i} className="border-t border-[var(--color-border)] bg-[var(--color-card)]">
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{i}</td>
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{formatValue(prediction)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                <p className="border-t border-transparent px-0 py-2 text-[11px] text-[var(--color-muted-foreground)]">
                  20 of {predictResult.n_rows} rows shown — the backend
                  keeps the authoritative prediction set; the Export
                  stage registers the full rows as the table artifact.
                </p>
                <EvaluationCharts
                  result={predictResult}
                  modelId={selectedTrainedId ?? predictResult.model_id}
                  datasetId={selectedId}
                />
                {predictResult.probabilities !== null ? (
                  <div className="mt-3">
                    <p className="text-xs font-medium text-[var(--color-foreground)]">
                      Probabilities (predict_proba over the classes)
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {predictResult.probabilities.classes.map((cls, i) => (
                        <span key={i} className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]">
                          class {String(cls)}
                        </span>
                      ))}
                    </div>
                    <div className="mt-2 overflow-hidden rounded-lg border border-[var(--color-border)]">
                      <div className="max-h-48 overflow-auto">
                        <table className="w-full border-collapse text-[11px]">
                          <thead className="sticky top-0 bg-[var(--color-muted)]">
                            <tr>
                              <th scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold">row</th>
                              {predictResult.probabilities.classes.slice(0, 6).map((cls, i) => (
                                <th key={i} scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold">
                                  p({String(cls)})
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {predictResult.probabilities.rows.slice(0, 20).map((row, i) => (
                              <tr key={i} className="border-t border-[var(--color-border)]">
                                <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{i}</td>
                                {row.slice(0, 6).map((value, j) => (
                                  <td key={j} className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">
                                    {typeof value === "number" ? value.toFixed(4) : formatValue(value)}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                      20 of {predictResult.probabilities.rows.length} probability
                      rows × first{" "}
                      {Math.min(6, predictResult.probabilities.classes.length)}{" "}
                      of {predictResult.probabilities.classes.length} classes
                      shown — the authoritative matrices stay in the
                      prediction payload; Export carries them.
                    </p>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    No probabilities block in this answer — either the
                    toggle was off, or the estimator does not expose
                    predict_proba (the backend refuses that combination
                    with its own 422 detail).
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                The predict lane runs sync in dataset mode over the
                selected dataset&apos;s feature matrix; a model without
                predict_proba answers the backend&apos;s honest refusal
                verbatim in the error banner above.
              </p>
            )}
          </CardContent>
        </Card>
      </StageHeader>

      <StageHeader
        index={9}
        title="Compare"
        hint="the session's trained models by CV mean"
        icon={<GitCompare aria-hidden className="h-4 w-4" />}
      >
        <Card>
          <CardContent>
            <div className="flex items-center gap-3">
              <Button size="sm" variant="outline" onClick={() => void refreshTrained()}>
                <GitCompare aria-hidden className="h-4 w-4" />
                Refresh the trained registry
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {trainedModels.length} models trained this session
              </span>
            </div>
            {trainedListError !== null ? <div className="mt-3"><ErrorBanner message={trainedListError} /></div> : null}
            <div className="mt-3 overflow-hidden rounded-lg border border-[var(--color-border)]">
              <div className="max-h-64 overflow-auto">
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 bg-[var(--color-muted)]">
                    <tr>
                      {["Name", "model_id", "Task", "CV mean", "CV std", "CV scores", "fit s", "train rows", "Created"].map((header) => (
                        <th key={header} scope="col" className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]">
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {compareModels.map((model) => (
                      <tr
                        key={model.model_id}
                        onClick={() => void selectTrainedModel(model.model_id)}
                        className={`cursor-pointer border-t border-[var(--color-border)] ${
                          model.model_id === selectedTrainedId
                            ? "bg-[var(--color-accent)]"
                            : "bg-[var(--color-card)] hover:bg-[var(--color-accent)]/50"
                        }`}
                      >
                        <td className="whitespace-nowrap px-3 py-1.5 font-medium text-[var(--color-foreground)]">{model.name}</td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{model.model_id}</td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{model.task}</td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                          {model.cv_mean === null ? "—" : model.cv_mean.toFixed(4)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                          {model.cv_std === null ? "—" : model.cv_std.toFixed(4)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                          {model.cv_scores === null
                            ? "—"
                            : model.cv_scores.map((score) => score.toFixed(3)).join(", ")}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{model.fit_seconds.toFixed(2)}</td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{model.n_train_rows}</td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{model.created_at}</td>
                      </tr>
                    ))}
                    {compareModels.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="px-3 py-4 text-center text-[var(--color-muted-foreground)]">
                          No trained models in this session yet — train one in stage 7.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              Sorted by CV mean over the session registry&apos;s own CV
              columns — models without CV (tune off, or the
              semi-supervised registry entries) show — and sort last.
              Selecting a row arms the Evaluate and Applicability Domain
              stages with that model&apos;s view.
            </p>
          </CardContent>
        </Card>
        <RunLineage className="mt-4" />
        <ModelRegistry className="mt-4" />
      </StageHeader>

      <StageHeader
        index={10}
        title="Applicability Domain"
        hint="the bounded column bridge + the bootstrap ensemble"
        icon={<Radar aria-hidden className="h-4 w-4" />}
      >
        <Card>
          <CardContent>
            {selectedTrained === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                Select a trained model in Evaluate or Compare — the AD
                analysis runs over that model&apos;s own training dataset
                and its feature list.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void handleAssembleXTest()}
                  >
                    Assemble x_test
                  </Button>
                  <span className="text-xs text-[var(--color-muted-foreground)]">
                    model {selectedTrained.name} · {selectedTrained.features.length}{" "}
                    features · dataset {selectedTrained.dataset_id}
                  </span>
                  {adAssembly !== null ? (
                    <span className="text-xs text-[var(--color-muted-foreground)]">
                      {adAssembly.rows} of {adAssembly.datasetRows} rows
                      assembled from the first ≤500 rows per feature
                      column through the bounded column bridge
                      {adAssembly.truncated ? " (the bridge clipped the dataset's full height)" : ""}
                      {adAssembly.skipped > 0 ? ` · ${adAssembly.skipped} rows skipped for non-numeric values` : ""}
                    </span>
                  ) : null}
                </div>
                {adAssemblyError !== null ? <div className="mt-3"><ErrorBanner message={adAssemblyError} /></div> : null}

                <div className="mt-4 flex flex-wrap items-end gap-3">
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    k
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={adK}
                      onChange={(event) => setAdK(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    percentile
                    <input
                      type="number"
                      min={50}
                      max={99.9}
                      step={0.5}
                      value={adPercentile}
                      onChange={(event) => setAdPercentile(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    n_models
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={adNModels}
                      onChange={(event) => setAdNModels(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                    <input
                      type="checkbox"
                      checked={adUncertainty}
                      onChange={(event) => setAdUncertainty(event.target.checked)}
                      className="h-4 w-4"
                    />
                    bootstrap uncertainty
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                    <input
                      type="checkbox"
                      checked={adFigure}
                      onChange={(event) => setAdFigure(event.target.checked)}
                      className="h-4 w-4"
                    />
                    figure artifact
                  </label>
                  <Button
                    size="sm"
                    disabled={adXTest === null || adBusy}
                    onClick={() => void handleAnalyze()}
                  >
                    <Radar aria-hidden className="h-4 w-4" />
                    {adBusy ? "Submitting…" : "Run the AD analysis"}
                  </Button>
                </div>
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  The analyze lane runs as a managed job: the kNN
                  distance domain over standardized features, and — with
                  bootstrap uncertainty on — the n_models ensemble whose
                  per-member fits drive the live progress. The figure
                  toggle registers the real plot_applicability_domain
                  artifact. The engine&apos;s own feature cap is{" "}
                  {AD_MAX_FEATURES}; larger models are refused here
                  honestly instead of failing server-side.
                </p>
                {adError !== null ? <div className="mt-3"><ErrorBanner message={adError} /></div> : null}
                {adJobId !== null ? (
                  <div className="mt-3">
                    <JobRunCard jobId={adJobId} resultLabel="the applicability-domain analysis" onResult={handleAnalyzeResult} />
                  </div>
                ) : null}
                {adResult !== null ? (
                  <ADResultCard
                    result={adResult}
                    artifactStatus={adArtifactStatus}
                    onDownload={() => void handleAdArtifactDownload()}
                  />
                ) : null}

                {/* B-4 (part12 Phase 2): the leverage/Williams regression lane */}
                <div className="mt-4 rounded-lg border border-[var(--color-border)] p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--color-foreground)]">
                      Leverage / Williams lane
                    </span>
                    <span className="rounded-md bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
                      regression models only
                    </span>
                  </div>
                  {!isRegressionModel ? (
                    <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                      The backend refuses this lane honestly for a
                      classification model — a classifier&apos;s labels have
                      no residual scale to standardize (the route 422s).
                      Train or select a regression model to arm it.
                    </p>
                  ) : (
                    <>
                      <div className="mt-3 flex flex-wrap items-end gap-3">
                        <label className="text-xs text-[var(--color-muted-foreground)]">
                          residual_limit (± band)
                          <input
                            type="number"
                            min={0.5}
                            max={10}
                            step={0.5}
                            value={williamsResidualLimit}
                            onChange={(event) => setWilliamsResidualLimit(Number(event.target.value))}
                            className="mt-1 w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                          />
                        </label>
                        <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                          <input
                            type="checkbox"
                            checked={williamsFigure}
                            onChange={(event) => setWilliamsFigure(event.target.checked)}
                            className="h-4 w-4"
                          />
                          figure artifact
                        </label>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={williamsBusy}
                          onClick={() => void handleWilliams()}
                        >
                          {williamsBusy ? "Submitting…" : "Run the Williams analysis"}
                        </Button>
                      </div>
                      <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                        The hat-matrix leverage of every training row
                        against the warning cut-off h* = 3(p+1)/n, with the
                        standardized-residual ±{williamsResidualLimit} band —
                        over{" "}
                        {adXTest !== null
                          ? "the SAME assembled x_test (the query rows' leverage-only extrapolation verdicts)"
                          : "the training set only (assemble x_test above to add the query extrapolation view)"}
                        . The figure toggle registers the real plot_williams
                        artifact.
                      </p>
                      {williamsError !== null ? <div className="mt-3"><ErrorBanner message={williamsError} /></div> : null}
                      {williamsJobId !== null ? (
                        <div className="mt-3">
                          <JobRunCard jobId={williamsJobId} resultLabel="the leverage/Williams analysis" onResult={handleWilliamsResult} />
                        </div>
                      ) : null}
                      {williamsResult !== null ? (
                        <WilliamsResultCard
                          result={williamsResult}
                          artifactStatus={williamsArtifactStatus}
                          onDownload={() => void handleWilliamsArtifactDownload()}
                        />
                      ) : null}
                    </>
                  )}
                </div>
              </>
            )}

            {/* ML-2 (the roadmap's row 10): the distance-only kNN
                sub-lane — two raw matrices, no trained model needed
                (the unsupervised case: is the query set inside the
                training space at all?) */}
            <div className="mt-4 rounded-lg border border-[var(--color-border)] p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[var(--color-foreground)]">
                  Distance-only AD (kNN)
                </span>
                <span className="rounded-md bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
                  no trained model required
                </span>
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  x_train (≥10 rows, one per line)
                  <textarea
                    aria-label="the x_train matrix"
                    value={knnTrainText}
                    onChange={(event) => setKnnTrainText(event.target.value)}
                    rows={6}
                    spellCheck={false}
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  x_test (the query rows)
                  <textarea
                    aria-label="the x_test matrix"
                    value={knnTestText}
                    onChange={(event) => setKnnTestText(event.target.value)}
                    rows={6}
                    spellCheck={false}
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                  />
                </label>
              </div>
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  k
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={knnK}
                    onChange={(event) => setKnnK(Number(event.target.value))}
                    className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  percentile
                  <input
                    type="number"
                    min={50}
                    max={99.9}
                    step={0.5}
                    value={knnPercentile}
                    onChange={(event) => setKnnPercentile(Number(event.target.value))}
                    className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  metric
                  <select
                    aria-label="the kNN metric"
                    value={knnMetric}
                    onChange={(event) => setKnnMetric(event.target.value as KnnMetric)}
                    className="mt-1 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  >
                    <option value="euclidean">euclidean</option>
                    <option value="manhattan">manhattan</option>
                    <option value="cosine">cosine</option>
                  </select>
                </label>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={knnBusy}
                  onClick={() => void handleKnnDomain()}
                >
                  {knnBusy ? "Running…" : "Run the distance-only AD"}
                </Button>
              </div>
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                POST /api/v1/applicability-domain/knn — StandardScaler +
                the kNN mean neighbour distance (each training point&apos;s
                own self-match excluded), the threshold cut at the
                percentile of the training rows&apos; own distances; the
                same lane serves the analyze stage&apos;s distance half
                without a trained model.
              </p>
              {knnError !== null ? <div className="mt-3"><ErrorBanner message={knnError} /></div> : null}
              {knnResult !== null ? (
                <div className="mt-3">
                  <p className="text-xs text-[var(--color-foreground)]">
                    k {knnResult.k} · percentile {formatValue(knnResult.percentile)} ·
                    threshold {formatValue(knnResult.distance_threshold)} · train
                    mean {formatValue(knnResult.train_knn_mean)} · inside{" "}
                    {knnResult.n_inside}/{knnResult.n_test} of {knnResult.n_train}+{knnResult.n_test} rows
                  </p>
                  <div className="mt-2 max-h-48 overflow-auto rounded-md border border-[var(--color-border)]">
                    <table className="w-full border-collapse text-[11px]">
                      <thead className="sticky top-0 bg-[var(--color-muted)]">
                        <tr>
                          <th className="px-2 py-1 text-left font-medium">name</th>
                          <th className="px-2 py-1 text-right font-medium">knn_distance</th>
                          <th className="px-2 py-1 text-left font-medium">inside_ad</th>
                        </tr>
                      </thead>
                      <tbody>
                        {knnResult.frame.map((row, i) => (
                          <tr key={i} className="odd:bg-[var(--color-muted)]/40">
                            <td className="px-2 py-0.5">{row.name}</td>
                            <td className="px-2 py-0.5 text-right font-mono">{formatValue(row.knn_distance)}</td>
                            <td className="px-2 py-0.5">{row.inside_ad ? "inside" : "outside"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}
            </div>

            {/* ML-2: the domain-box check sub-lane — the persisted
                bundle's feature_ranges box vs pasted/bridged rows (the
                cheap per-feature range verdict the full kNN
                overkills) */}
            <div className="mt-4 rounded-lg border border-[var(--color-border)] p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[var(--color-foreground)]">
                  Domain-box check
                </span>
                <span className="rounded-md bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
                  the persisted feature ranges
                </span>
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  the persisted bundle&apos;s metadata JSON (the sidecar save_model writes)
                  <textarea
                    aria-label="the persisted bundle's metadata JSON"
                    value={boxMetadataText}
                    onChange={(event) => setBoxMetadataText(event.target.value)}
                    rows={8}
                    spellCheck={false}
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  the rows to check (one JSON object per line)
                  <textarea
                    aria-label="the rows to check"
                    value={boxRowsText}
                    onChange={(event) => setBoxRowsText(event.target.value)}
                    rows={8}
                    spellCheck={false}
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                  />
                </label>
              </div>
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  bridge the rows from a registered dataset
                  <select
                    aria-label="the box-bridge dataset"
                    value={boxBridgeDatasetId}
                    onChange={(event) => setBoxBridgeDatasetId(event.target.value)}
                    className="mt-1 block w-56 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  >
                    <option value="">no dataset (paste the rows)</option>
                    {datasets.map((entry) => (
                      <option key={entry.dataset_id} value={entry.dataset_id}>
                        {entry.name} · {entry.shape[0]} rows
                      </option>
                    ))}
                  </select>
                </label>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={boxBridgeBusy || boxBridgeDatasetId === ""}
                  onClick={() => void handleBoxBridgeRows()}
                >
                  {boxBridgeBusy ? "Assembling…" : "Assemble rows from dataset"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={boxBusy}
                  onClick={() => void handleBoxCheck()}
                >
                  {boxBusy ? "Checking…" : "Check the domain box"}
                </Button>
              </div>
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                POST /api/v1/applicability-domain/domain-box — the
                bundle&apos;s own per-feature min/max box (the metadata
                block every save_model writes, `feature_ranges` inside)
                checked against the rows: a row is out when any recorded
                feature falls below its training minimum or above its
                maximum. A metadata block without a box answers
                `checked: false` with its own reason — never an implied
                verdict.
              </p>
              {boxNote !== null ? (
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {boxNote}
                </p>
              ) : null}
              {boxError !== null ? <div className="mt-3"><ErrorBanner message={boxError} /></div> : null}
              {boxResult !== null ? (
                <div className="mt-3">
                  {!boxResult.checked ? (
                    <p className="text-xs text-[var(--color-foreground)]">
                      not checked — {boxResult.reason} ({boxResult.n_rows} rows
                      submitted)
                    </p>
                  ) : (
                    <div className="text-xs text-[var(--color-foreground)]">
                      <p>
                        {boxResult.n_out} of {boxResult.n_rows} rows outside the
                        box ({formatValue((boxResult.fraction_out ?? 0) * 100)}%)
                      </p>
                      {boxResult.below !== null &&
                      Object.keys(boxResult.below).length > 0 ? (
                        <p className="mt-1 text-[var(--color-muted-foreground)]">
                          below the training minimum:{" "}
                          {Object.entries(boxResult.below)
                            .map(([name, count]) => `${name} ×${count}`)
                            .join(" · ")}
                        </p>
                      ) : null}
                      {boxResult.above !== null &&
                      Object.keys(boxResult.above).length > 0 ? (
                        <p className="mt-1 text-[var(--color-muted-foreground)]">
                          above the training maximum:{" "}
                          {Object.entries(boxResult.above)
                            .map(([name, count]) => `${name} ×${count}`)
                            .join(" · ")}
                        </p>
                      ) : null}
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            {/* ML-5: the data-drift lane — the batch-level AD companion
                (score drift before you trust the metrics): the PSI +
                KS table with the credit-risk verdicts, the drifted
                rows highlighted, the engine's own thresholds riding the
                payload (never re-encoded here) */}
            <div className="mt-4 rounded-lg border border-[var(--color-border)] p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[var(--color-foreground)]">
                  Data-drift check (PSI + KS)
                </span>
                <span className="rounded-md bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
                  score drift before you trust the metrics
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  the reference
                  <select
                    aria-label="the drift reference kind"
                    value={driftRefKind}
                    onChange={(event) =>
                      setDriftRefKind(event.target.value as "model" | "dataset")
                    }
                    className="mt-1 block w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  >
                    <option value="model">a trained model&apos;s training dataset</option>
                    <option value="dataset">a registered dataset</option>
                  </select>
                </label>
                {driftRefKind === "model" ? (
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    the model
                    <select
                      aria-label="the drift reference model"
                      value={driftModelId}
                      onChange={(event) => setDriftModelId(event.target.value)}
                      className="mt-1 block w-56 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    >
                      <option value="">no model selected</option>
                      {trainedModels.map((model) => (
                        <option key={model.model_id} value={model.model_id}>
                          {model.name} · {model.n_train_rows} rows
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    the dataset
                    <select
                      aria-label="the drift reference dataset"
                      value={driftDatasetId}
                      onChange={(event) => setDriftDatasetId(event.target.value)}
                      className="mt-1 block w-56 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    >
                      <option value="">no dataset selected</option>
                      {datasets.map((entry) => (
                        <option key={entry.dataset_id} value={entry.dataset_id}>
                          {entry.name} · {entry.shape[0]} rows
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  the current batch (new dataset)
                  <select
                    aria-label="the drift current dataset"
                    value={driftCurrentDatasetId}
                    onChange={(event) => setDriftCurrentDatasetId(event.target.value)}
                    className="mt-1 block w-56 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  >
                    <option value="">no dataset selected</option>
                    {datasets.map((entry) => (
                      <option key={entry.dataset_id} value={entry.dataset_id}>
                        {entry.name} · {entry.shape[0]} rows
                      </option>
                    ))}
                  </select>
                </label>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={driftBusy}
                  onClick={() => void handleDrift()}
                >
                  {driftBusy ? "Scoring…" : "Score the drift"}
                </Button>
              </div>
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                POST /api/v1/ml/drift — the batch-level companion the
                applicability box cannot answer (a thousand rows can each
                sit inside the box while the distribution moves): per-feature
                PSI over the reference&apos;s own decile bins + the two-sample
                KS, the credit-risk verdicts (
                {driftResult === null ? "PSI < 0.1 stable · 0.1–0.2 moderate · ≥ 0.2 shifted" : `PSI < ${formatValue(driftResult.warn_psi)} stable · ${formatValue(driftResult.warn_psi)}–${formatValue(driftResult.shift_psi)} moderate · ≥ ${formatValue(driftResult.shift_psi)} shifted`}
                ), the drifted list worst-first.
              </p>
              {driftError !== null ? (
                <div className="mt-3"><ErrorBanner message={driftError} /></div>
              ) : null}
              {driftResult !== null ? (
                <div className="mt-3">
                  <p className="text-xs text-[var(--color-foreground)]">
                    {driftResult.n_drifted > 0 ? (
                      <>
                        <span className="font-semibold">
                          {driftResult.n_drifted} of {driftResult.n_features}{" "}
                          feature(s) shifted
                        </span>{" "}
                        (share {formatValue(driftResult.drift_share * 100)}%) —{" "}
                      </>
                    ) : driftResult.n_features === 0 ? (
                      "no shared numeric features — "
                    ) : (
                      "no feature shifted — "
                    )}
                    {driftResult.summary.split("\n")[0]}
                  </p>
                  {driftResult.features.length > 0 ? (
                    <>
                      <div className="mt-2">
                        <p className="mb-1 text-xs font-medium text-[var(--color-foreground)]">
                          PSI by feature (worst first) — the shape view;
                          the table below stays the precise one
                        </p>
                        <PlotlyFigure
                          ariaLabel={`the per-feature PSI horizontal bars over ${driftResult.features.length} shared numeric features`}
                          height={240}
                          data={buildDriftPsiTraces(driftResult.features)}
                        />
                      </div>
                      <div className="mt-2 max-h-64 overflow-y-auto rounded-md border border-[var(--color-border)]">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="bg-[var(--color-muted)] text-left text-[var(--color-muted-foreground)]">
                              <th className="px-2 py-1.5 font-medium">feature</th>
                              <th className="px-2 py-1.5 font-medium">psi</th>
                              <th className="px-2 py-1.5 font-medium">ks</th>
                              <th className="px-2 py-1.5 font-medium">ks p</th>
                              <th className="px-2 py-1.5 font-medium">ref mean</th>
                              <th className="px-2 py-1.5 font-medium">cur mean</th>
                              <th className="px-2 py-1.5 font-medium">direction</th>
                              <th className="px-2 py-1.5 font-medium">verdict</th>
                            </tr>
                          </thead>
                          <tbody>
                            {driftResult.features.map((row) => (
                              <tr
                                key={row.feature}
                                data-verdict={row.verdict}
                                className={`border-t border-[var(--color-border)] ${
                                  row.verdict === "shifted"
                                    ? "bg-[var(--color-destructive)]/15 font-medium text-[var(--color-foreground)]"
                                    : row.verdict === "moderate"
                                      ? "bg-[var(--color-muted)]/60"
                                      : ""
                                }`}
                              >
                                <td className="px-2 py-1.5">{row.feature}</td>
                                <td className="px-2 py-1.5">{formatValue(row.psi)}</td>
                                <td className="px-2 py-1.5">
                                  {row.ks_statistic === null
                                    ? "—"
                                    : formatValue(row.ks_statistic)}
                                </td>
                                <td className="px-2 py-1.5">
                                  {row.ks_pvalue === null
                                    ? "—"
                                    : formatValue(row.ks_pvalue)}
                                </td>
                                <td className="px-2 py-1.5">
                                  {formatValue(row.reference_mean)}
                                </td>
                                <td className="px-2 py-1.5">
                                  {formatValue(row.current_mean)}
                                </td>
                                <td className="px-2 py-1.5">{row.mean_direction}</td>
                                <td className="px-2 py-1.5">{row.verdict}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  ) : (
                    <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                      the current frame shares no numeric feature with the
                      reference — the honest empty answer, never a verdict
                    </p>
                  )}
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    reference:{" "}
                    {driftResult.reference.kind === "model"
                      ? `model ${driftResult.reference.name} (${driftResult.reference.n_reference_rows} training rows)`
                      : `dataset ${driftResult.reference.name} (${driftResult.reference.n_reference_rows} rows)`}{" "}
                    · current: {driftResult.current.name} (
                    {driftResult.current.n_rows} rows)
                  </p>
                </div>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </StageHeader>

      <StageHeader
        index={11}
        title="ADMET Profile"
        hint="the vendored admet_ai registry + the physchem panel — sync, per molecule"
        icon={<FlaskConical aria-hidden className="h-4 w-4" />}
      >
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              The part13 §11.1 lane over the REAL vendored backend
              (ml/admet.py — swansonk14/admet_ai&apos;s own registry): the
              11-property physicochemical panel with the three
              structural-alert counters, the five-axis radial summary on
              the DrugBank percentile grid, and the low-confidence
              warnings. Predicted values are model estimates, never
              experimental facts; the 41 learned ensembles are not
              shipped — the radial axes use the honest offline
              stand-ins.
              {admetRegistry !== null ? (
                <>
                  {" "}Registry: {admetRegistry.endpoints.length}{" "}
                  endpoints across {admetRegistry.categories.length}{" "}
                  categories ({admetRegistry.categories.join(" · ")});
                  {" "}
                  {admetRegistry.low_confidence_endpoints.length}{" "}
                  endpoints below the vendor&apos;s 0.6 quality
                  threshold.
                </>
              ) : null}
            </p>
            <div className="mt-4 grid gap-3 md:grid-cols-[1fr_auto]">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                SMILES (one per line, up to {ADMET_MAX_SMILES})
                <textarea
                  value={admetSmilesText}
                  onChange={(event) => setAdmetSmilesText(event.target.value)}
                  rows={3}
                  spellCheck={false}
                  aria-label="ADMET SMILES batch"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                />
              </label>
              <div className="flex items-end">
                <Button
                  size="sm"
                  onClick={() => void handleAdmetScore()}
                  disabled={admetBusy}
                >
                  {admetBusy ? "Scoring…" : "Score ADMET"}
                </Button>
              </div>
            </div>
            {admetError !== null ? (
              <div className="mt-3">
                <ErrorBanner message={admetError} />
              </div>
            ) : null}
            {admetResult !== null ? (
              <>
                <p className="mt-4 text-xs text-[var(--color-foreground)]">
                  {admetResult.n_valid} valid · {admetResult.n_invalid}{" "}
                  invalid (invalid rows report themselves) · provenance{" "}
                  {admetResult.provenance.backend} —{" "}
                  {admetResult.provenance.shipped_ensembles} shipped
                  ensembles (the honest absence, stated)
                </p>
                {admetResult.molecules.map((row) => (
                  <AdmetMoleculeCard key={row.smiles} row={row} />
                ))}
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {admetResult.provenance.disclaimer}
                </p>
              </>
            ) : null}
          </CardContent>
        </Card>
      </StageHeader>

      <StageHeader
        index={12}
        title="Drug–Target Interaction"
        hint="DeepDTA's alphabets + the paired ECFP/AAC featurization — sync, per pair"
        icon={<Dna aria-hidden className="h-4 w-4" />}
      >
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              The part13 Phase-5 lane over the REAL in-tree backend
              (ml/dta.py — DeepDTA&apos;s own alphabets and rm2 metric,
              the toolkit&apos;s 2048-bit ECFP pairing): the per-pair
              protein composition cards, the kept/dropped row accounting,
              and the ordinary feature matrix any in-tree regressor can
              train on. The DeepDTA CNN and the DeepPurpose/DGL-LifeSci/
              TorchDrug checkpoints are NOT shipped — this route never
              invents affinity predictions.
              {dtaRegistry !== null ? (
                <>
                  {" "}Alphabets: {dtaRegistry.alphabets.protein.n_symbols}{" "}
                  protein symbols ·{" "}
                  {dtaRegistry.alphabets.smiles_isomeric.n_symbols}{" "}
                  isomeric /{" "}
                  {dtaRegistry.alphabets.smiles_canonical.n_symbols}{" "}
                  canonical SMILES symbols; the{" "}
                  {dtaRegistry.ligand_features.n_bits}-bit ECFP +{" "}
                  {dtaRegistry.protein_features.n_base} AAC columns →{" "}
                  {dtaRegistry.paired_width.base} features (with the
                  dipeptide lane: {dtaRegistry.paired_width.with_dipeptides}).
                </>
              ) : null}
            </p>
            <div className="mt-4 grid gap-3 md:grid-cols-[1fr_auto]">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                Pairs — SMILES,PROTEIN[,AFFINITY] (one per line, up to{" "}
                {DTA_MAX_PAIRS})
                <textarea
                  value={dtaPairsText}
                  onChange={(event) => setDtaPairsText(event.target.value)}
                  rows={4}
                  spellCheck={false}
                  aria-label="DTA pairs batch"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                />
              </label>
              <div className="flex flex-col items-end gap-2">
                <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                  <input
                    type="checkbox"
                    checked={dtaDipeptides}
                    onChange={(event) => setDtaDipeptides(event.target.checked)}
                  />
                  dipeptide panel (+401 columns)
                </label>
                <Button
                  size="sm"
                  onClick={() => void handleDtaFeatures()}
                  disabled={dtaBusy}
                >
                  {dtaBusy ? "Featurizing…" : "Featurize pairs"}
                </Button>
              </div>
            </div>
            {dtaError !== null ? (
              <div className="mt-3">
                <ErrorBanner message={dtaError} />
              </div>
            ) : null}
            {dtaResult !== null ? (
              <>
                <p className="mt-4 text-xs text-[var(--color-foreground)]">
                  {dtaResult.n_pairs} pairs → {dtaResult.n_kept} kept ·{" "}
                  {dtaResult.n_dropped} dropped (invalid rows report
                  themselves) · the matrix: {dtaResult.n_features} features ={" "}
                  {dtaResult.n_ligand_features} ECFP +{" "}
                  {dtaResult.n_protein_features} protein columns
                  {dtaResult.affinity !== null
                    ? ` · affinity ${dtaResult.affinity.n} kept values, ${dtaResult.affinity.min}–${dtaResult.affinity.max} (mean ${dtaResult.affinity.mean.toFixed(2)})`
                    : " · no affinity column supplied"}
                </p>
                {dtaResult.rows.map((row) => (
                  <DtaPairCardView
                    key={`${row.index}-${row.smiles}`}
                    row={row}
                  />
                ))}
                {dtaResult.dropped.map((drop) => (
                  <p
                    key={`dropped-${drop.index}`}
                    className="mt-1 text-xs text-[var(--color-muted-foreground)]"
                  >
                    row {drop.index + 1} ({drop.smiles}): {drop.reason}
                  </p>
                ))}
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  provenance {dtaResult.provenance.backend} —{" "}
                  {dtaResult.provenance.shipped_checkpoints} shipped
                  checkpoints (the honest absence, stated) ·{" "}
                  {dtaResult.provenance.disclaimer}
                </p>
              </>
            ) : null}
          </CardContent>
        </Card>
      </StageHeader>

      <StageHeader
        index={13}
        title="Drug Repurposing"
        hint="the CaDRReS recommender over the seeded SYNTHETIC screen — ranked candidates, sync"
        icon={<Pill aria-hidden className="h-4 w-4" />}
      >
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              The part13 Phase-5 lane over the REAL in-tree backend
              (ml/response_model.py — CaDRReS&apos;s matrix-factorisation
              recommender with the paper&apos;s update order and
              stop-before-diverging guard, DeepResponse&apos;s metric contract
              and RepurposingInferenceEngine ranking): the seeded screen,
              the fit, the predicted IC50 matrix, and the ranked
              candidates per profile. The SELFormer/CNN/FiLM hybrid is NOT
              shipped; the screen is SYNTHETIC — never real pharmacology,
              never a clinical recommendation.
              {rpRegistry !== null ? (
                <>
                  {" "}Strategies:{" "}
                  {rpRegistry.split_strategies.within_table.join(" · ")};
                  the metric contract: {rpRegistry.metrics.keys.length} keys
                  at threshold {rpRegistry.metrics.threshold}; the candidate
                  schema {rpRegistry.repurposing.schema.join(" / ")} —{" "}
                  {rpRegistry.repurposing.ordering}.
                </>
              ) : null}
            </p>
            {/* part23 Stage D §6.3/§6.4 — the params table rides the
                shared SuggestedValueInput: every field carries its
                label, its one-line scientific explanation, the
                route's own pydantic bounds mirrored as the range hint,
                and a suggestion set anchored on the schema's own
                defaults (see RP_FIELDS above for the provenance). The
                input stays freely typeable — the suggestions never
                constrain. */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {RP_FIELDS.map((field) => (
                <SuggestedValueInput
                  key={field.key}
                  label={field.label}
                  explanation={field.explanation}
                  value={rpParams[field.key]}
                  onChange={(value) => updateRpParam(field.key, value)}
                  suggestions={field.suggestions}
                  min={field.min}
                  max={field.max}
                  step={field.step}
                  integer={field.integer}
                  defaultValue={field.defaultValue}
                />
              ))}
            </div>
            <div className="mt-3 flex justify-end">
              <Button
                size="sm"
                onClick={() => void handleRepurposingScreen()}
                disabled={rpBusy}
              >
                {rpBusy ? "Fitting…" : "Run the screen"}
              </Button>
            </div>
            {rpError !== null ? (
              <div className="mt-3">
                <ErrorBanner message={rpError} />
              </div>
            ) : null}
            {rpResult !== null ? (
              <>
                <p className="mt-4 text-xs text-[var(--color-foreground)]">
                  {rpResult.screen.n_cells}×{rpResult.screen.n_drugs} screen
                  (SYNTHETIC) · {rpResult.screen.n_observed}/
                  {rpResult.screen.n_entries} observed entries (
                  {(rpResult.screen.observed_fraction * 100).toFixed(0)}%) ·
                  the fit: {rpResult.training.epochs_run}/
                  {rpResult.training.max_epochs} epochs (observed RMSE{" "}
                  {rpResult.training.observed_rmse?.toFixed(3) ?? "n/a"}
                  {rpResult.training.stopped_early
                    ? ", stopped before diverging"
                    : ""}
                  ) · rmse {rpResult.metrics.rmse?.toFixed(3) ?? "null"} ·
                  accuracy {rpResult.metrics.accuracy?.toFixed(3) ?? "null"}
                </p>
                {Object.entries(rpResult.candidates.per_profile).map(
                  ([cellLine, rows]) => (
                    <div key={cellLine} className="mt-3">
                      <p className="text-xs font-medium text-[var(--color-foreground)]">
                        {cellLine} — top {rows.length} of{" "}
                        {rpResult.screen.n_drugs} (lowest predicted IC50 =
                        rank 1)
                      </p>
                      <table className="mt-1 w-full text-xs">
                        <thead>
                          <tr className="text-[var(--color-muted-foreground)]">
                            <th className="py-1 text-left font-normal">rank</th>
                            <th className="text-left font-normal">drug</th>
                            <th className="text-right font-normal">
                              predicted IC50 (model estimate)
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((row) => (
                            <tr
                              key={`${cellLine}-${row.drug}`}
                              className="border-t border-[var(--color-border)]"
                            >
                              <td className="py-1">{row.rank}</td>
                              <td>{row.drug}</td>
                              <td className="text-right font-mono">
                                {row.predicted_ic50.toFixed(2)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ),
                )}
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  provenance {rpResult.provenance.backend} —{" "}
                  {rpResult.provenance.shipped_checkpoints} shipped
                  checkpoints (the honest absence, stated) · the served
                  screen: {rpResult.provenance.screen} ·{" "}
                  {rpResult.provenance.disclaimer}
                </p>
              </>
            ) : null}
          </CardContent>
        </Card>
      </StageHeader>

      <StageHeader
        index={14}
        title="Cancer Cell-Line Drug Response"
        hint="the bilinear CaDRReS-style model over the seeded SYNTHETIC screen — sensitivity ranking + biomarkers, sync"
        icon={<Activity aria-hidden className="h-4 w-4" />}
      >
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              The part13 Phase-5 lane over the REAL in-tree backend
              (ml/drugresponse.py — the CaDRReS-style bilinear
              factorisation with its sigmoid link, the per-cell
              sensitivity ranking, the composed W w_d biomarker readout,
              and the cross-cell-line validation folds): the seeded
              screen, the fit, the predicted response-score matrix, the
              metric contract on the observed entries, and the ranked
              drugs per cell profile. No pretrained checkpoints ship;
              the screen is SYNTHETIC — one response scale only, never
              real pharmacology, never a clinical recommendation.
              {drRegistry !== null ? (
                <>
                  {" "}The metric contract: {drRegistry.metrics.keys.length}{" "}
                  keys; the ranking schema{" "}
                  {drRegistry.sensitivity_ranking.schema.join(" / ")} —{" "}
                  {drRegistry.sensitivity_ranking.ordering};{" "}
                  {drRegistry.cross_validation.rule}.
                </>
              ) : null}
            </p>
            {/* part23 Stage D §6.3/§6.4 — the same shared-input contract
                as the repurposing table (see DR_FIELDS above for the
                schema provenance of every mirrored bound). */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {DR_FIELDS.map((field) => (
                <SuggestedValueInput
                  key={field.key}
                  label={field.label}
                  explanation={field.explanation}
                  value={drParams[field.key]}
                  onChange={(value) => updateDrParam(field.key, value)}
                  suggestions={field.suggestions}
                  min={field.min}
                  max={field.max}
                  step={field.step}
                  integer={field.integer}
                  defaultValue={field.defaultValue}
                />
              ))}
            </div>
            <div className="mt-3 flex justify-end">
              <Button
                size="sm"
                onClick={() => void handleDrugResponseAnalyze()}
                disabled={drBusy}
              >
                {drBusy ? "Fitting…" : "Run the analysis"}
              </Button>
            </div>
            {drError !== null ? (
              <div className="mt-3">
                <ErrorBanner message={drError} />
              </div>
            ) : null}
            {drResult !== null ? (
              <>
                <p className="mt-4 text-xs text-[var(--color-foreground)]">
                  {drResult.screen.n_cells}×{drResult.screen.n_drugs} screen
                  (SYNTHETIC) · {drResult.screen.n_observed}/
                  {drResult.screen.n_entries} observed entries (
                  {(drResult.screen.observed_fraction * 100).toFixed(0)}%) ·
                  the fit: {drResult.training.epochs_run}/
                  {drResult.training.max_epochs} epochs (final loss{" "}
                  {drResult.training.final_loss?.toFixed(4) ?? "n/a"}, pearson
                  r {drResult.training.pearson_r?.toFixed(3) ?? "null"}) · rmse{" "}
                  {drResult.metrics.rmse?.toFixed(3) ?? "null"} ·
                  cross-cell-line CV: {drResult.cross_validation.n_folds}{" "}
                  folds, mean rmse{" "}
                  {drResult.cross_validation.summary.rmse?.toFixed(3) ??
                    "null"}
                </p>
                {Object.entries(drResult.ranking.per_cell).map(
                  ([cellLine, rows]) => (
                    <div key={cellLine} className="mt-3">
                      <p className="text-xs font-medium text-[var(--color-foreground)]">
                        {cellLine} — top {rows.length} of{" "}
                        {drResult.screen.n_drugs} (highest predicted score =
                        rank 1)
                      </p>
                      <table className="mt-1 w-full text-xs">
                        <thead>
                          <tr className="text-[var(--color-muted-foreground)]">
                            <th className="py-1 text-left font-normal">rank</th>
                            <th className="text-left font-normal">drug</th>
                            <th className="text-right font-normal">
                              predicted score (model estimate)
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((row) => (
                            <tr
                              key={`${cellLine}-${row.drug}`}
                              className="border-t border-[var(--color-border)]"
                            >
                              <td className="py-1">{row.rank}</td>
                              <td>{row.drug}</td>
                              <td className="text-right font-mono">
                                {row.predicted_score.toFixed(3)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ),
                )}
                {Object.entries(drResult.biomarkers.per_drug).map(
                  ([drug, rows]) => (
                    <div key={drug} className="mt-3">
                      <p className="text-xs font-medium text-[var(--color-foreground)]">
                        {drug} — top {rows.length} biomarker weights (the
                        composed W w_d readout)
                      </p>
                      <table className="mt-1 w-full text-xs">
                        <thead>
                          <tr className="text-[var(--color-muted-foreground)]">
                            <th className="py-1 text-left font-normal">
                              feature
                            </th>
                            <th className="text-right font-normal">
                              weight (logit contribution)
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((row) => (
                            <tr
                              key={`${drug}-${row.feature}`}
                              className="border-t border-[var(--color-border)]"
                            >
                              <td className="py-1">{row.feature}</td>
                              <td className="text-right font-mono">
                                {row.weight.toFixed(3)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ),
                )}
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  provenance {drResult.provenance.backend} —{" "}
                  {drResult.provenance.shipped_checkpoints} shipped
                  checkpoints (the honest absence, stated) · the served
                  screen: {drResult.provenance.screen} ·{" "}
                  {drResult.provenance.disclaimer}
                </p>
              </>
            ) : null}
          </CardContent>
        </Card>
      </StageHeader>

      <StageHeader
        index={15}
        title="Pharmacogenomics"
        hint="the classic GDSC ANOVA over the seeded SYNTHETIC screen — top associations + volcano + the guarded baseline, sync"
        icon={<Dna aria-hidden className="h-4 w-4" />}
      >
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              The part13 Phase-5 lane over the REAL in-tree backend
              (ml/pharmacogenomics.py — the classic GDSC ANOVA with
              its design matrix and feasibility gates, the
              Storey-Tibshirani q-values, the volcano verdicts, the
              guarded metric family and the additive mean-effects
              ruler): the seeded screen, the full association table,
              the top drug × feature rows, and the ruler&apos;s
              guarded + normalized scores. No real
              GDSC/CCLE/CTRP/DepMap table ships; the screen is
              SYNTHETIC — one response scale only (the natural-log µM
              scale), never real pharmacology, never a clinical
              recommendation.
              {pgRegistry !== null ? (
                <>
                  {" "}The feasibility gates: a drug needs ≥ 6 non-NA
                  IC50s, a feature ≥ 3 positives AND ≥ 3 negatives;{" "}
                  {pgRegistry.multiple_testing.percent_convention}.
                </>
              ) : null}
            </p>
            {/* part23 Stage D §6.3/§6.4 — the same shared-input contract
                (see PG_FIELDS above for the schema provenance). */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {PG_FIELDS.map((field) => (
                <SuggestedValueInput
                  key={field.key}
                  label={field.label}
                  explanation={field.explanation}
                  value={pgParams[field.key]}
                  onChange={(value) => updatePgParam(field.key, value)}
                  suggestions={field.suggestions}
                  min={field.min}
                  max={field.max}
                  step={field.step}
                  integer={field.integer}
                  defaultValue={field.defaultValue}
                />
              ))}
            </div>
            <div className="mt-3 flex justify-end">
              <Button
                size="sm"
                onClick={() => void handlePharmacogenomicsAnalyze()}
                disabled={pgBusy}
              >
                {pgBusy ? "Analyzing…" : "Run the ANOVA"}
              </Button>
            </div>
            {pgError !== null ? (
              <div className="mt-3">
                <ErrorBanner message={pgError} />
              </div>
            ) : null}
            {pgResult !== null ? (
              <>
                <p className="mt-4 text-xs text-[var(--color-foreground)]">
                  {pgResult.screen.n_cells}×{pgResult.screen.n_drugs} screen
                  (SYNTHETIC) · {pgResult.screen.n_observed}/
                  {pgResult.screen.n_entries} observed entries (
                  {(pgResult.screen.observed_fraction * 100).toFixed(0)}%) ·{" "}
                  {pgResult.associations.n_rows} associations over{" "}
                  {pgResult.associations.n_drugs_tested} drugs ×{" "}
                  {pgResult.associations.n_features_tested} features ·
                  volcano: {pgResult.volcano.n_sensitive} sensitive /{" "}
                  {pgResult.volcano.n_resistant} resistant /{" "}
                  {pgResult.volcano.n_not_significant} not significant
                </p>
                <div className="mt-3">
                  <p className="text-xs font-medium text-[var(--color-foreground)]">
                    Top {pgResult.associations.top.length} associations
                    (statistic over the synthetic screen, sorted by p)
                  </p>
                  <table className="mt-1 w-full text-xs">
                    <thead>
                      <tr className="text-[var(--color-muted-foreground)]">
                        <th className="py-1 text-left font-normal">drug</th>
                        <th className="text-left font-normal">feature</th>
                        <th className="text-right font-normal">n+ / n−</th>
                        <th className="text-right font-normal">
                          Δ mean (ln µM)
                        </th>
                        <th className="text-right font-normal">signed d</th>
                        <th className="text-right font-normal">p</th>
                        <th className="text-right font-normal">q</th>
                        <th className="text-right font-normal">FDR %</th>
                        <th className="text-right font-normal">verdict</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pgResult.associations.top.map((row) => (
                        <tr
                          key={`${row.drug}-${row.feature}`}
                          className="border-t border-[var(--color-border)]"
                        >
                          <td className="py-1">{row.drug}</td>
                          <td>{row.feature}</td>
                          <td className="text-right font-mono">
                            {row.n_pos} / {row.n_neg}
                          </td>
                          <td className="text-right font-mono">
                            {row.delta_mean?.toFixed(3) ?? "null"}
                          </td>
                          <td className="text-right font-mono">
                            {row.volcano_x?.toFixed(3) ?? "null"}
                          </td>
                          <td className="text-right font-mono">
                            {row.pvalue?.toFixed(5) ?? "null"}
                          </td>
                          <td className="text-right font-mono">
                            {row.qvalue?.toFixed(5) ?? "null"}
                          </td>
                          <td className="text-right font-mono">
                            {row.fdr_percent?.toFixed(2) ?? "null"}
                          </td>
                          <td className="text-right">{row.verdict ?? "n/a"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-3 text-xs text-[var(--color-foreground)]">
                  the mean-effects ruler (guarded pearson{" "}
                  {pgResult.evaluation.guarded.pearson?.toFixed(3) ?? "null"}{" "}
                  · spearman{" "}
                  {pgResult.evaluation.guarded.spearman?.toFixed(3) ?? "null"}{" "}
                  · kendall{" "}
                  {pgResult.evaluation.guarded.kendall?.toFixed(3) ?? "null"});
                  normalized beyond the naive drug-mean ruler (pearson{" "}
                  {
                    pgResult.evaluation.normalized_beyond_drug_mean.pearson?.toFixed(
                      3,
                    ) ?? "null"
                  }
                  )
                </p>
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  provenance {pgResult.provenance.backend} —{" "}
                  {pgResult.provenance.shipped_tables} shipped tables,{" "}
                  {pgResult.provenance.shipped_checkpoints} shipped
                  checkpoints (the honest absence, stated) · the served
                  screen: {pgResult.provenance.screen} ·{" "}
                  {pgResult.provenance.disclaimer}
                </p>
              </>
            ) : null}
          </CardContent>
        </Card>
      </StageHeader>

      <StageHeader
        index={16}
        title="Multi-objective Optimization"
        hint="the Pareto HPO study over the seeded SYNTHETIC frame — front + crowding + the 2-D indicator, sync"
        icon={<Scale aria-hidden className="h-4 w-4" />}
      >
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              The part13 §12 lane over the REAL in-tree backend
              (ml/multiobjective.py — the optuna minimize convention
              and the Pareto order, the exact 2-D hypervolume
              staircase, NSGA-II&apos;s crowding, the MOEA/D Tchebycheff
              decomposition driving both samplers): the seeded 80×6
              SYNTHETIC frame, the cross-validated study over the
              sklearn registry model, the non-dominated front with its
              aligned crowding, the per-objective trade-off corners
              and the crowding-pruned shortlist. No real dataset ships
              with this route; every objective value is a
              cross-validated statistic — front members are model
              estimates for triage, never experimental facts.
              {moRegistry !== null ? (
                <>
                  {" "}Every objective is minimized — &apos;score&apos; rides
                  the negated mean CV score; the tunable ledger:{" "}
                  {Object.keys(moRegistry.tunable_objectives.ledger).join(
                    " · ",
                  )}
                  .
                </>
              ) : null}
            </p>
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                model (any sklearn registry name)
                <input
                  type="text"
                  value={moParams.model}
                  onChange={(event) =>
                    setMoParams((prev) => ({
                      ...prev,
                      model: event.target.value,
                    }))
                  }
                  aria-label="multiobjective model"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                task
                <select
                  value={moParams.task}
                  onChange={(event) =>
                    setMoParams((prev) => ({
                      ...prev,
                      task: event.target.value as MultiobjectiveParams["task"],
                    }))
                  }
                  aria-label="multiobjective task"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  <option value="classification">classification</option>
                  <option value="regression">regression</option>
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                sampler
                <select
                  value={moParams.sampler}
                  onChange={(event) =>
                    setMoParams((prev) => ({
                      ...prev,
                      sampler: event.target.value as MultiobjectiveParams["sampler"],
                    }))
                  }
                  aria-label="multiobjective sampler"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  <option value="tpe">tpe</option>
                  <option value="random">random</option>
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                weights
                <select
                  value={moParams.weight_mode}
                  onChange={(event) =>
                    setMoParams((prev) => ({
                      ...prev,
                      weight_mode: event.target.value as MultiobjectiveParams["weight_mode"],
                    }))
                  }
                  aria-label="multiobjective weight_mode"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  <option value="spread">spread</option>
                  <option value="random">random</option>
                </select>
              </label>
            </div>
            <div className="mt-2 flex flex-wrap gap-3">
              {MO_OBJECTIVES.map((label) => (
                <label
                  key={label}
                  className="flex items-center gap-1 text-xs text-[var(--color-muted-foreground)]"
                >
                  <input
                    type="checkbox"
                    checked={moParams.objectives.includes(label)}
                    onChange={(event) =>
                      toggleMoObjective(label, event.target.checked)
                    }
                    aria-label={`multiobjective objective ${label}`}
                    className="h-4 w-4"
                  />
                  {label}
                </label>
              ))}
            </div>
            {/* part23 Stage D §6.3/§6.4 — the same shared-input contract
                (see MO_FIELDS above: the dimension-bound rows mirror no
                numeric min/max because the schema declares none — only
                the integral low < high rule, gated on submit). */}
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {MO_FIELDS.map((field) => (
                <SuggestedValueInput
                  key={field.key}
                  label={field.label}
                  explanation={field.explanation}
                  value={moParams[field.key]}
                  onChange={(value) => updateMoParam(field.key, value)}
                  suggestions={field.suggestions}
                  min={field.min}
                  max={field.max}
                  step={field.step}
                  integer={field.integer}
                  defaultValue={field.defaultValue}
                />
              ))}
            </div>
            <div className="mt-3 flex justify-end">
              <Button
                size="sm"
                onClick={() => void handleMultiobjectiveOptimize()}
                disabled={moBusy}
              >
                {moBusy ? "Optimizing…" : "Run the study"}
              </Button>
            </div>
            {moError !== null ? (
              <div className="mt-3">
                <ErrorBanner message={moError} />
              </div>
            ) : null}
            {moResult !== null ? (
              <>
                <p className="mt-4 text-xs text-[var(--color-foreground)]">
                  {moResult.study.n_trials} trials over{" "}
                  {moResult.dataset.n_samples}×
                  {moResult.dataset.n_features} (SYNTHETIC) · front{" "}
                  {moResult.study.n_front} ·{" "}
                  {moResult.study.objective_names.join(" vs ")} · sampler{" "}
                  {moResult.study.sampler} ({moResult.study.weight_mode}{" "}
                  weights) · hypervolume{" "}
                  {moResult.indicator.hypervolume?.toFixed(4) ?? "null"}
                  {moResult.indicator.ref !== null
                    ? ` under ref [${moResult.indicator.ref
                        .map((v) => v.toFixed(3))
                        .join(", ")}]`
                    : ""}{" "}
                  · curve {moResult.indicator.hypervolume_curve.length}{" "}
                  points
                </p>
                {moResult.front.length > 0 ? (
                  <div className="mt-3">
                    <p className="text-xs font-medium text-[var(--color-foreground)]">
                      The non-dominated front ({moResult.front.length}{" "}
                      members — every objective value a labelled
                      statistic over the synthetic frame)
                    </p>
                    <MoTrialTable
                      rows={moResult.front}
                      objectiveNames={moResult.study.objective_names}
                    />
                  </div>
                ) : null}
                <div className="mt-3">
                  <p className="text-xs font-medium text-[var(--color-foreground)]">
                    Trade-off corners (the front member minimizing each
                    objective)
                  </p>
                  {Object.entries(moResult.best_for).map(([name, row]) => (
                    <p
                      key={name}
                      className="mt-1 text-xs text-[var(--color-foreground)]"
                    >
                      best {name}: trial #{row.number} ({" "}
                      {Object.entries(row.params)
                        .map(([k, v]) => `${k}=${v}`)
                        .join(", ")}
                      ) —{" "}
                      {row.values.map((v) => v.toFixed(3)).join(" / ")}
                    </p>
                  ))}
                </div>
                {moResult.shortlist.trials.length > 0 ? (
                  <div className="mt-3">
                    <p className="text-xs font-medium text-[var(--color-foreground)]">
                      Shortlist — keep {moResult.shortlist.keep} by
                      full-front crowding ({" "}
                      {moResult.shortlist.trials.length} rows)
                    </p>
                    <MoTrialTable
                      rows={moResult.shortlist.trials}
                      objectiveNames={moResult.study.objective_names}
                    />
                  </div>
                ) : null}
                <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                  provenance {moResult.provenance.backend} —{" "}
                  {moResult.provenance.shipped_checkpoints} shipped
                  checkpoints (the honest absence, stated) · the
                  served dataset: {moResult.dataset.label} ·{" "}
                  {moResult.provenance.disclaimer}
                </p>
              </>
            ) : null}
          </CardContent>
        </Card>
      </StageHeader>

      <StageHeader
        index={17}
        title="Workflow Builder"
        hint="§8's construct/save/reproduce surface over the in-tree engine — templates, the editable spec, validation, sync + job runs, the ledger"
        icon={<Braces aria-hidden className="h-4 w-4" />}
      >
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              The part13 §8 lane over the REAL in-tree engine
              (pharmaml.workflow — the lightweight layer the §8
              assessment itself ordered: no external engine adopted,
              every step delegating to a REAL backend that already
              existed, zero new dependencies; job-mode runs ride the
              EXISTING JobManager for progress, cooperative
              cancellation between nodes, and the SQLite history).
              {wfSteps !== null ? (
                <>
                  {" "}The registry: {wfSteps.steps.length} steps ·{" "}
                  {wfSteps.engine.port_kinds.length} port kinds (
                  {wfSteps.engine.port_kinds.join(" · ")}) — two ports
                  compatible only when their kinds are EQUAL, never an
                  implicit conversion.
                </>
              ) : null}
              {" "}The default dataset is the route&apos;s own seeded
              SYNTHETIC stand-in — every metric a statistic over it,
              never an experimental fact.
            </p>
            {wfTemplate !== null ? (
              <div className="mt-3">
                <p className="text-xs font-medium text-[var(--color-foreground)]">
                  {wfTemplate.name} — {wfTemplate.node_count} nodes (
                  {wfTemplate.nodes.map((n) => n.node_id).join(" → ")})
                </p>
                <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                  {wfTemplate.nodes
                    .map(
                      (n) =>
                        `${n.node_id}: ${
                          wfStepTitles.get(n.step_id) ?? n.step_id
                        }`,
                    )
                    .join(" → ")}
                  {typeof wfTemplate.metadata["leakage_note"] === "string" ? (
                    <>
                      {" "}· the honest leakage reorder: the split runs
                      BEFORE feature selection (the toolkit&apos;s own
                      rule, stated in the template&apos;s metadata —
                      §8&apos;s illustrative order lists selection
                      first, the leakage contract wins)
                    </>
                  ) : null}
                </p>
              </div>
            ) : null}
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                template (the saved chains)
                <select
                  value={wfTemplateId}
                  onChange={(event) =>
                    handleWfTemplateChange(event.target.value)
                  }
                  aria-label="workflow template"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  {(wfTemplates?.templates ?? []).map((t) => (
                    <option key={t.template_id} value={t.template_id}>
                      {t.template_id} ({t.node_count} nodes)
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                mode
                <select
                  value={wfMode}
                  onChange={(event) =>
                    setWfMode(event.target.value as "sync" | "job")
                  }
                  aria-label="workflow run mode"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  <option value="sync">sync (bounded)</option>
                  <option value="job">job (the JobManager)</option>
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                seed (0–{WORKFLOW_MAX_SEED})
                <input
                  type="number"
                  value={wfSeed}
                  onChange={(event) => setWfSeed(Number(event.target.value))}
                  aria-label="workflow seed"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                records ({WORKFLOW_MIN_SYNTHETIC}–{WORKFLOW_MAX_SYNTHETIC},{" "}
                SYNTHETIC stand-in)
                <input
                  type="number"
                  value={wfNSynthetic}
                  onChange={(event) =>
                    setWfNSynthetic(Number(event.target.value))
                  }
                  aria-label="workflow synthetic records"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                />
              </label>
            </div>
            <label className="mt-3 block text-xs text-[var(--color-muted-foreground)]">
              the workflow spec (the construct canvas — edit the
              nodes, wiring, and per-node params as JSON; the run
              executes the spec as edited)
              <textarea
                value={wfSpecText}
                onChange={(event) => setWfSpecText(event.target.value)}
                aria-label="workflow spec"
                rows={8}
                spellCheck={false}
                className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
              />
            </label>
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              the run bounds (the route&apos;s own): sync ≤{" "}
              {WORKFLOW_SYNC_MAX_NODES} nodes · job ≤{" "}
              {WORKFLOW_JOB_MAX_NODES} nodes — the gates fire
              client-side before any request; the records ride the
              route&apos;s own seeded SYNTHETIC stand-in (never a
              server-side file read)
            </p>
            <div className="mt-3 flex flex-wrap justify-end gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleWorkflowValidate()}
                disabled={wfBusy}
              >
                {wfBusy ? "Working…" : "Validate the spec"}
              </Button>
              <Button
                size="sm"
                onClick={() => void handleWorkflowRun()}
                disabled={wfBusy}
              >
                {wfBusy ? "Running…" : "Run the workflow"}
              </Button>
            </div>
            {wfError !== null ? (
              <div className="mt-3">
                <ErrorBanner message={wfError} />
              </div>
            ) : null}
            {wfValidate !== null ? (
              <div className="mt-3">
                <p className="text-xs font-medium text-[var(--color-foreground)]">
                  {wfValidate.valid
                    ? `valid — ${wfValidate.node_count} nodes · digest ${wfValidate.spec_digest.slice(0, 16)}…`
                    : `invalid — ${wfValidate.errors.length} finding(s)`}
                </p>
                {wfValidate.topological_order !== null ? (
                  <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                    the executor&apos;s order:{" "}
                    {wfValidate.topological_order.join(" → ")} · the
                    canonical digest is the spec&apos;s identity — the
                    reproduce anchor that rides every run&apos;s
                    reproducibility block
                  </p>
                ) : null}
                {wfValidate.errors.length > 0 ? (
                  <ul className="mt-1 list-disc pl-4 text-xs text-[var(--color-destructive)]">
                    {wfValidate.errors.map((e) => (
                      <li key={e} className="font-mono">
                        {e}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
            {wfJobId !== null ? (
              <div className="mt-3">
                <JobRunCard
                  jobId={wfJobId}
                  resultLabel="the workflow run record"
                  onResult={handleWfRunResult}
                />
              </div>
            ) : null}
            {wfRun !== null ? (
              <>
                <p className="mt-4 text-xs text-[var(--color-foreground)]">
                  run {wfRun.run_id} · {wfRun.workflow_name} ·{" "}
                  {wfRun.state} · seed {wfRun.seed} ·{" "}
                  {wfRun.node_counts["COMPLETED"] ?? 0} completed /{" "}
                  {wfRun.node_counts["FAILED"] ?? 0} failed /{" "}
                  {wfRun.node_counts["SKIPPED"] ?? 0} skipped /{" "}
                  {wfRun.node_counts["CANCELLED"] ?? 0} cancelled
                </p>
                <div className="mt-2 max-h-72 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-[var(--color-muted-foreground)]">
                        <th className="py-1 text-left font-normal">node</th>
                        <th className="text-left font-normal">step</th>
                        <th className="text-left font-normal">state</th>
                        <th className="text-left font-normal">
                          error / reason
                        </th>
                        <th className="text-left font-normal">
                          artifacts (kind · digest_kind · lineage)
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {wfRun.nodes.map((n) => (
                        <tr
                          key={n.node_id}
                          className="border-t border-[var(--color-border)] align-top"
                        >
                          <td className="py-1 font-mono">{n.node_id}</td>
                          <td className="font-mono">
                            {wfStepTitles.get(n.step_id) ?? n.step_id}
                          </td>
                          <td className="font-mono">{n.state}</td>
                          <td
                            className="font-mono text-[var(--color-destructive)]"
                          >
                            {n.error ?? n.skipped_reason ?? "—"}
                          </td>
                          <td className="font-mono">
                            {n.artifacts
                              .map(
                                (a) =>
                                  `${a.port} (${a.kind}, ${a.digest_kind}, ${a.lineage.length} upstream)`,
                              )
                              .join("; ") || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                  reproducibility — toolkit{" "}
                  {wfRun.reproducibility.toolkit_version} · python{" "}
                  {wfRun.reproducibility.python} (
                  {wfRun.reproducibility.implementation}) ·{" "}
                  {wfRun.reproducibility.platform} · spec digest{" "}
                  {wfRun.reproducibility.spec_digest.slice(0, 16)}… ·{" "}
                  {wfRun.reproducibility.determinism_note}
                </p>
              </>
            ) : null}
            <div className="mt-3">
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleWorkflowRunsLedger()}
                disabled={wfLedgerBusy}
              >
                {wfLedgerBusy ? "Reading…" : "Refresh the runs ledger"}
              </Button>
            </div>
            {wfRuns !== null ? (
              <div className="mt-3">
                <p className="text-xs font-medium text-[var(--color-foreground)]">
                  The execution history ({wfRuns.runs.length} runs —{" "}
                  {wfRuns.note}) — select a row for the full record
                </p>
                {wfRuns.runs.length > 0 ? (
                  <table className="mt-1 w-full text-xs">
                    <thead>
                      <tr className="text-[var(--color-muted-foreground)]">
                        <th className="py-1 text-left font-normal">run</th>
                        <th className="text-left font-normal">workflow</th>
                        <th className="text-left font-normal">state</th>
                        <th className="text-left font-normal">seed</th>
                        <th className="text-left font-normal">nodes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {wfRuns.runs.map((row) => (
                        <Fragment key={row.run_id}>
                          <tr
                            className="cursor-pointer border-t border-[var(--color-border)] hover:bg-[var(--color-accent)]/50"
                            tabIndex={0}
                            aria-label={`workflow run ${row.run_id}`}
                            onClick={() => void toggleWorkflowRunDetail(row.run_id)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                void toggleWorkflowRunDetail(row.run_id);
                              }
                            }}
                          >
                            <td className="py-1 font-mono">{row.run_id}</td>
                            <td className="font-mono">
                              {row.workflow_name}
                            </td>
                            <td className="font-mono">{row.state}</td>
                            <td className="font-mono">{row.seed}</td>
                            <td className="font-mono">
                              {Object.entries(row.node_counts)
                                .map(([state, count]) => `${count} ${state.toLowerCase()}`)
                                .join(" / ") || "—"}
                            </td>
                          </tr>
                          {wfDetailRunId === row.run_id ? (
                            <tr className="border-t border-[var(--color-border)]">
                              <td colSpan={5} className="px-2 py-2">
                                {wfDetailCell(row.run_id)}
                              </td>
                            </tr>
                          ) : null}
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
      </StageHeader>

      <StageHeader
        index={18}
        title="Semi-supervised Learning"
        hint="the classification lane + the part26 R21 regression lane — each refuses the other's datasets by design"
        icon={<Network aria-hidden className="h-4 w-4" />}
      >
        <Card>
          <CardContent>
            {selected === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                Select a dataset first — the semi-supervised lane runs
                over the registered frame.
              </p>
            ) : !isClassification ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                The backend limits semi-supervised training to
                classification datasets and refuses others with its own
                422 (&quot;semi-supervised training is a classification
                surface&quot;); this dataset&apos;s task is{" "}
                {selected.task ?? "inferred"} — the card stays disabled
                rather than firing a request the backend will refuse.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-end gap-3">
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    method
                    <select
                      value={ssMethod}
                      onChange={(event) => setSsMethod(event.target.value as typeof ssMethod)}
                      className="mt-1 w-44 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    >
                      <option value="self_training">self-training</option>
                      <option value="label_spreading">label spreading</option>
                      <option value="label_propagation">label propagation</option>
                    </select>
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    base estimator
                    <select
                      value={ssBaseEstimator}
                      onChange={(event) => setSsBaseEstimator(event.target.value)}
                      className="mt-1 w-44 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    >
                      <option value="">backend default (LogisticRegression)</option>
                      {classificationCatalog.map((entry) => (
                        <option key={entry.name} value={entry.name}>{entry.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    mask_fraction
                    <input
                      type="number"
                      min={0.05}
                      max={0.9}
                      step={0.05}
                      value={ssMaskFractionText}
                      placeholder="marker-native"
                      onChange={(event) => setSsMaskFractionText(event.target.value)}
                      className="mt-1 w-28 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    threshold
                    <input
                      type="number"
                      min={0.01}
                      max={0.99}
                      step={0.05}
                      value={ssThreshold}
                      onChange={(event) => setSsThreshold(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    k_best
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={ssKBest}
                      onChange={(event) => setSsKBest(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    max_iter
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={ssMaxIter}
                      onChange={(event) => setSsMaxIter(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    kernel
                    <select
                      value={ssKernel}
                      onChange={(event) => setSsKernel(event.target.value as typeof ssKernel)}
                      className="mt-1 w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    >
                      <option value="knn">knn</option>
                      <option value="rbf">rbf</option>
                    </select>
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    n_neighbors
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={ssNNeighbors}
                      onChange={(event) => setSsNNeighbors(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    gamma
                    <input
                      type="number"
                      min={0.1}
                      step={1}
                      value={ssGamma}
                      onChange={(event) => setSsGamma(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    random state
                    <input
                      type="number"
                      value={ssRandomState}
                      onChange={(event) => setSsRandomState(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <Button size="sm" onClick={() => void handleSemiTrain()}>
                    <Network aria-hidden className="h-4 w-4" />
                    Train semi-supervised
                  </Button>
                </div>
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  The unlabeled pool arrives the way the backend
                  understands it: leave mask_fraction empty when the
                  target column already carries the unlabeled marker
                  (-1), or carve a seeded fraction of labels out. The
                  fitted model registers in the session&apos;s model
                  store (task classification), so its predictions run
                  through the single /api/v1/ml/predict path — select
                  it in Evaluate.
                </p>
                {ssError !== null ? <div className="mt-3"><ErrorBanner message={ssError} /></div> : null}
                {ssJobId !== null ? (
                  <div className="mt-3">
                    <JobRunCard jobId={ssJobId} resultLabel="the semi-supervised fit" onResult={handleSemiResult} />
                  </div>
                ) : null}
                {ssResult !== null ? (
                  <div className="mt-4">
                    <div className="flex flex-wrap gap-2">
                      <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                        method: {ssResult.method}
                      </span>
                      <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                        n_labeled: {ssResult.n_labeled}
                      </span>
                      <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                        n_unlabeled: {ssResult.n_unlabeled}
                      </span>
                      <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                        n_pseudo_labeled: {ssResult.n_pseudo_labeled}
                      </span>
                      <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                        fit_seconds: {ssResult.fit_seconds.toFixed(2)}
                      </span>
                      <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                        target: {ssResult.target}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {Object.entries(ssResult.params).map(([key, value]) => (
                        <span key={key} className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]">
                          {key}: {formatValue(value)}
                        </span>
                      ))}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {ssResult.classes.map((cls, i) => (
                        <span key={i} className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]">
                          class {formatValue(cls)}
                        </span>
                      ))}
                    </div>
                    {ssResult.confidence_summary !== null ? (
                      <div className="mt-2 flex flex-wrap gap-1">
                        <span className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]">
                          confidence min: {ssResult.confidence_summary.min.toFixed(4)}
                        </span>
                        <span className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]">
                          confidence mean: {ssResult.confidence_summary.mean.toFixed(4)}
                        </span>
                        <span className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]">
                          confidence max: {ssResult.confidence_summary.max.toFixed(4)}
                        </span>
                      </div>
                    ) : null}
                    <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                      labels preview (first {ssResult.labels_preview.length} of{" "}
                      {ssResult.n_labels}):{" "}
                      {ssResult.labels_preview.map((label) => formatValue(label)).join(", ")}
                      {ssResult.model_id !== null
                        ? ` — registered as ${ssResult.model_id}; predictions run through /api/v1/ml/predict`
                        : " — this method fits without a scikit-learn predict surface; no model registered"}
                    </p>
                  </div>
                ) : null}

                {/* stage 11b (r303): the held-out evaluation card — the
                    tested-but-non-GUI /evaluate route's first product
                    consumer */}
                <div className="mt-4 rounded-lg border border-[var(--color-border)] p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--color-foreground)]">
                      Held-out evaluation
                    </span>
                    <span className="rounded-md bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
                      the real evaluate_semi_supervised engine
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <span className="text-xs text-[var(--color-muted-foreground)]">
                      method {ssMethod} · 3 seeded repeats · test_size 0.25
                      · random_state 42
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={ssEvalBusy}
                      onClick={() => void handleSemiEvaluate()}
                    >
                      {ssEvalBusy ? "Submitting…" : "Evaluate vs the labelled-only baseline"}
                    </Button>
                  </div>
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    The semi-supervised method&apos;s held-out accuracy/F1
                    against the labelled-only baseline over seeded
                    repeats of a test split — the honest evidence the
                    unlabeled pool helped or did not.
                  </p>
                  {ssEvalError !== null ? <div className="mt-3"><ErrorBanner message={ssEvalError} /></div> : null}
                  {ssEvalJobId !== null ? (
                    <div className="mt-3">
                      <JobRunCard jobId={ssEvalJobId} resultLabel="the held-out semi-supervised evaluation" onResult={handleSemiEvaluateResult} />
                    </div>
                  ) : null}
                  {ssEvalResult !== null ? (
                    <div className="mt-3">
                      <div className="flex flex-wrap gap-2">
                        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                          held-out accuracy:{" "}
                          {ssEvalResult.heldout_accuracy === null ? "—" : ssEvalResult.heldout_accuracy.toFixed(4)}
                        </span>
                        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                          held-out F1 (macro):{" "}
                          {ssEvalResult.heldout_f1_macro === null ? "—" : ssEvalResult.heldout_f1_macro.toFixed(4)}
                        </span>
                        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                          baseline accuracy:{" "}
                          {ssEvalResult.baseline_accuracy === null ? "—" : ssEvalResult.baseline_accuracy.toFixed(4)}
                        </span>
                        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                          baseline F1 (macro):{" "}
                          {ssEvalResult.baseline_f1_macro === null ? "—" : ssEvalResult.baseline_f1_macro.toFixed(4)}
                        </span>
                        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                          delta vs baseline:{" "}
                          {ssEvalResult.delta_vs_baseline === null
                            ? "—"
                            : `${ssEvalResult.delta_vs_baseline >= 0 ? "+" : ""}${ssEvalResult.delta_vs_baseline.toFixed(4)}`}
                        </span>
                        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                          repeats: {ssEvalResult.n_repeats}
                        </span>
                      </div>
                      {ssEvalResult.delta_vs_baseline !== null && ssEvalResult.delta_vs_baseline < 0 ? (
                        <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                          A negative delta is a result, not a failure — the
                          unlabeled pool did not help this method on this
                          split; the seeded repeats make the number
                          reproducible, not a promise.
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </>
            )}
          </CardContent>
        </Card>
        {/* part26 R21 — the semi-supervised REGRESSION card: the
            classification card's twin, gated the mirror way (this one
            refuses classification datasets); ensemble-agreement
            self-training over CONTINUOUS targets with the per-iteration
            audit and the mandated supervised-baseline comparison */}
        <Card className="mt-4">
          <CardContent>
            {selected === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                Select a dataset first — the semi-supervised regression lane
                runs over the registered frame.
              </p>
            ) : !isRegression ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                The part26 R21 regression lane refuses classification datasets
                by design — its ensemble-agreement self-training fits
                CONTINUOUS targets only; this dataset&apos;s task is{" "}
                {selected.task ?? "inferred"} — the classification card above
                is the one for it (each surface refuses the other&apos;s
                datasets, never a request the backend will 422).
              </p>
            ) : (
              <>
                <p className="text-sm font-semibold text-[var(--color-foreground)]">
                  Semi-supervised regression (part26 R21)
                </p>
                <div className="mt-3 flex flex-wrap items-end gap-3">
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    base estimator
                    <select
                      aria-label="the semi-supervised regression base estimator"
                      value={ssrBaseEstimator}
                      onChange={(event) => setSsrBaseEstimator(event.target.value)}
                      className="mt-1 w-44 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    >
                      <option value="">backend default (ridge)</option>
                      {regressionCatalog.map((entry) => (
                        <option key={entry.name} value={entry.name}>{entry.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    mask_fraction
                    <input
                      aria-label="the semi-supervised regression mask fraction"
                      type="number"
                      min={0.05}
                      max={0.9}
                      step={0.05}
                      value={ssrMaskFractionText}
                      placeholder="marker-native"
                      onChange={(event) => setSsrMaskFractionText(event.target.value)}
                      className="mt-1 w-28 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    ensemble_size
                    <input
                      aria-label="the semi-supervised regression ensemble size"
                      type="number"
                      min={2}
                      max={20}
                      value={ssrEnsembleSize}
                      onChange={(event) => setSsrEnsembleSize(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    accept_quantile
                    <input
                      aria-label="the semi-supervised regression accept quantile"
                      type="number"
                      min={0.05}
                      max={0.95}
                      step={0.05}
                      value={ssrAcceptQuantile}
                      onChange={(event) => setSsrAcceptQuantile(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    max_iter
                    <input
                      aria-label="the semi-supervised regression max iterations"
                      type="number"
                      min={1}
                      max={50}
                      value={ssrMaxIter}
                      onChange={(event) => setSsrMaxIter(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    holdout_fraction
                    <input
                      aria-label="the semi-supervised regression holdout fraction"
                      type="number"
                      min={0.1}
                      max={0.5}
                      step={0.05}
                      value={ssrHoldoutFraction}
                      onChange={(event) => setSsrHoldoutFraction(Number(event.target.value))}
                      className="mt-1 w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    random state
                    <input
                      aria-label="the semi-supervised regression random state"
                      type="number"
                      value={ssrRandomState}
                      onChange={(event) => setSsrRandomState(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <Button
                    size="sm"
                    onClick={() => void handleSemiRegressionTrain()}
                    disabled={ssrBusy}
                  >
                    <Network aria-hidden className="h-4 w-4" />
                    {ssrBusy ? "training…" : "Train semi-supervised regression"}
                  </Button>
                </div>
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  Bootstrap clones vote per unlabeled row; a row joins the
                  labeled pool only when the ensemble&apos;s per-row standard
                  deviation falls under the quantile threshold (the
                  ensemble-mean becomes its pseudo-label). The holdout carves
                  from the LABELED pool BEFORE pseudo-labeling and the answer
                  reports MAE/RMSE/R2 for BOTH the supervised baseline and
                  the semi-supervised fit on the same rows — the comparison
                  is the deliverable, never a promise the unlabeled pool
                  helps.
                </p>
                {ssrError !== null ? (
                  <div className="mt-3">
                    <ErrorBanner message={ssrError} />
                  </div>
                ) : null}
                {ssrResult !== null ? (
                  <div className="mt-4">
                    <div className="flex flex-wrap gap-2">
                      <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                        labeled rows: {ssrResult.nLabeledStart} → {ssrResult.nLabeledEnd} (+{ssrResult.nPseudoLabeled} pseudo)
                      </span>
                      <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                        stopping: {ssrResult.stoppingReason}
                      </span>
                      <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                        fit: {ssrResult.fitSeconds.toFixed(2)}s
                      </span>
                      <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                        holdout: {ssrResult.baselineComparison.holdoutSize} rows
                      </span>
                    </div>
                    <table className="mt-3 w-full text-xs">
                      <caption className="sr-only">
                        the per-iteration pseudo-label audit
                      </caption>
                      <thead>
                        <tr className="border-b border-[var(--color-border)] text-left text-[var(--color-muted-foreground)]">
                          <th scope="col" className="px-2 py-1">iter</th>
                          <th scope="col" className="px-2 py-1">candidates</th>
                          <th scope="col" className="px-2 py-1">accepted</th>
                          <th scope="col" className="px-2 py-1">rejected</th>
                          <th scope="col" className="px-2 py-1">mean σ</th>
                          <th scope="col" className="px-2 py-1">threshold</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ssrResult.iterations.map((row) => (
                          <tr key={row.iteration} className="border-b border-[var(--color-border)]">
                            <td className="px-2 py-1">{row.iteration}</td>
                            <td className="px-2 py-1">{row.nCandidateUnlabeled}</td>
                            <td className="px-2 py-1">{row.nAccepted}</td>
                            <td className="px-2 py-1">{row.nRejected}</td>
                            <td className="px-2 py-1">{row.meanUncertainty.toFixed(3)}</td>
                            <td className="px-2 py-1">{row.acceptThreshold.toFixed(3)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <table className="mt-3 w-full text-xs">
                      <caption className="sr-only">
                        the supervised-baseline comparison on the same holdout
                      </caption>
                      <thead>
                        <tr className="border-b border-[var(--color-border)] text-left text-[var(--color-muted-foreground)]">
                          <th scope="col" className="px-2 py-1">model</th>
                          <th scope="col" className="px-2 py-1">MAE</th>
                          <th scope="col" className="px-2 py-1">RMSE</th>
                          <th scope="col" className="px-2 py-1">R²</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="border-b border-[var(--color-border)]">
                          <td className="px-2 py-1">supervised baseline</td>
                          <td className="px-2 py-1">{ssrResult.baselineComparison.supervised.mae.toFixed(4)}</td>
                          <td className="px-2 py-1">{ssrResult.baselineComparison.supervised.rmse.toFixed(4)}</td>
                          <td className="px-2 py-1">{ssrResult.baselineComparison.supervised.r2.toFixed(4)}</td>
                        </tr>
                        <tr className="border-b border-[var(--color-border)]">
                          <td className="px-2 py-1">semi-supervised</td>
                          <td className="px-2 py-1">{ssrResult.baselineComparison.semiSupervised.mae.toFixed(4)}</td>
                          <td className="px-2 py-1">{ssrResult.baselineComparison.semiSupervised.rmse.toFixed(4)}</td>
                          <td className="px-2 py-1">{ssrResult.baselineComparison.semiSupervised.r2.toFixed(4)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </>
            )}
          </CardContent>
        </Card>
      </StageHeader>

      <StageHeader
        index={19}
        title="Explainability & Uncertainty"
        hint="the real SHAP lane + the AD bootstrap's uncertainty surface"
        icon={<Info aria-hidden className="h-4 w-4" />}
      >
        <Card>
          <CardContent>
            {selectedTrained === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                Select a trained model in Evaluate or Compare — the SHAP
                explanation runs over that model&apos;s own training
                dataset&apos;s feature matrix (a bounded, explicitly
                reported sample).
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-end gap-3">
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    max rows
                    <input
                      type="number"
                      min={1}
                      max={EXPLAIN_MAX_ROWS}
                      value={exMaxRows}
                      onChange={(event) => setExMaxRows(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                    <input
                      type="checkbox"
                      checked={exFigure}
                      onChange={(event) => setExFigure(event.target.checked)}
                      className="h-4 w-4"
                    />
                    figure artifacts
                  </label>
                  <Button
                    size="sm"
                    disabled={exBusy}
                    onClick={() => void handleExplain()}
                  >
                    <Info aria-hidden className="h-4 w-4" />
                    {exBusy ? "Explaining…" : "Run the SHAP explanation"}
                  </Button>
                  <span className="text-xs text-[var(--color-muted-foreground)]">
                    model {selectedTrained.name} · dataset{" "}
                    {selectedTrained.dataset_id}
                  </span>
                </div>
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  The explain lane rides POST /api/v1/ml/explain — the
                  real pharmaml.ml.explain.shap_summary engine (the
                  tree-family SHAP lane) over the first max_rows rows of
                  the model&apos;s dataset: the per-feature mean |SHAP|
                  ranking, the bounded beeswarm preview, and the
                  optional importance + beeswarm figure artifacts
                  (digest-verified downloads below). Non-tree
                  estimators are refused honestly with the engine&apos;s
                  own message naming the permutation-importance
                  sibling. The uncertainty surface that also runs today
                  is the Applicability Domain stage&apos;s bootstrap
                  ensemble (stage 10): per-row prediction_sd, the
                  uncertainty_threshold cut and the reliable verdict.
                </p>
                {exError !== null ? <div className="mt-3"><ErrorBanner message={exError} /></div> : null}
                {exResult !== null ? (
                  <ExplainResultCard
                    result={exResult}
                    artifactStatuses={exArtifactStatuses}
                    onDownload={(artifactId) => void handleExplainArtifactDownload(artifactId)}
                  />
                ) : null}
              </>
            )}
          </CardContent>
        </Card>

        {/* ML-1 — the conformal calibration panel: the finished
            /model-evaluation family's frontend consumer. The
            calibration slice rides the bounded column bridge (the AD
            stage's own lane), the honest caveat renders beside it. */}
        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="text-base">Conformal calibration</CardTitle>
            <CardDescription>
              the distribution-free interval / label-set lane over the
              selected trained model — the model-evaluation family&apos;s
              conformal-regression and conformal-classification routes
            </CardDescription>
          </CardHeader>
          <CardContent>
            {selectedTrained === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                Select a trained model in Evaluate or Compare — the
                conformal lane calibrates that model&apos;s own intervals
                or label sets over a bounded slice of its dataset.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-end gap-3">
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    alpha
                    <input
                      type="number"
                      step={0.05}
                      min={0.05}
                      max={0.5}
                      value={cfAlpha}
                      aria-label="conformal alpha"
                      onChange={(event) =>
                        setCfAlpha(Number(event.target.value))
                      }
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    calibration rows
                    <input
                      type="number"
                      min={2}
                      max={500}
                      value={cfCalRows}
                      aria-label="conformal calibration rows"
                      onChange={(event) =>
                        setCfCalRows(Number(event.target.value))
                      }
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    test rows
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={cfTestRows}
                      aria-label="conformal test rows"
                      onChange={(event) =>
                        setCfTestRows(Number(event.target.value))
                      }
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  {selectedTrained.task === "regression" ? (
                    <label className="text-xs text-[var(--color-muted-foreground)]">
                      SMILES column (scaffold coverage)
                      <select
                        value={cfSmilesColumn}
                        aria-label="conformal smiles column"
                        onChange={(event) =>
                          setCfSmilesColumn(event.target.value)
                        }
                        className="mt-1 w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                      >
                        <option value="">(none — no coverage table)</option>
                        {(selected?.columns ?? []).map((name) => (
                          <option key={name} value={name}>{name}</option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <label className="text-xs text-[var(--color-muted-foreground)]">
                      conditional mode
                      <select
                        value={cfConditional}
                        aria-label="conformal conditional mode"
                        onChange={(event) =>
                          setCfConditional(
                            event.target.value as "split" | "label",
                          )
                        }
                        className="mt-1 w-32 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                      >
                        {(MODEL_EVALUATION_CONDITIONAL_LITERALS as readonly string[]).map(
                          (mode) => (
                            <option key={mode} value={mode}>
                              {mode === "split"
                                ? "split (marginal)"
                                : "label (label-conditional)"}
                            </option>
                          ),
                        )}
                      </select>
                    </label>
                  )}
                  <Button
                    size="sm"
                    disabled={cfBusy}
                    onClick={() => void handleConformalRun()}
                  >
                    {cfBusy ? "Calibrating…" : "Run the conformal calibration"}
                  </Button>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
                  The calibration and test slices ride the bounded column
                  bridge over the model&apos;s own dataset (the AD
                  stage&apos;s lane — the first N rows calibrate, the
                  next M score). Honest caveat: when the model trained
                  on the full frame these rows overlapped training — the
                  finite-sample guarantee needs exchangeable held-out
                  rows; train with a split carve (the Configure Split/CV
                  stage) and calibrate on rows the model never saw.
                  {cfCatalog !== null && cfCatalog.notes.length > 0
                    ? ` ${cfCatalog.notes.join(" ")}`
                    : ""}
                </p>
                {cfCatalogError !== null ? (
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    the family catalog could not be fetched:{" "}
                    {cfCatalogError}
                  </p>
                ) : null}
                {cfError !== null ? (
                  <div className="mt-3">
                    <ErrorBanner message={cfError} />
                  </div>
                ) : null}
                {cfSlice !== null ? (
                  <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                    slice assembled: {cfSlice.cal} calibration rows ·{" "}
                    {cfSlice.test} test rows · skipped{" "}
                    {cfSlice.skipped} non-numeric/label-less rows ·{" "}
                    dataset {cfSlice.datasetRows} rows
                    {cfSlice.truncated ? " (column fetches truncated)" : ""}
                    {cfSlice.smilesColumn !== null
                      ? ` · SMILES column "${cfSlice.smilesColumn}"`
                      : ""}
                  </p>
                ) : null}
                {cfRegResult !== null ? (
                  <div className="mt-4 space-y-3">
                    <p className="text-xs text-[var(--color-foreground)]">
                      split-conformal intervals — alpha {cfRegResult.alpha} ·
                      radius {formatValue(cfRegResult.radius)} · mean width{" "}
                      {formatValue(cfRegResult.mean_width)} ·{" "}
                      {cfRegResult.n_calibration} calibration rows ·
                      rank {cfRegResult.rank}
                    </p>
                    {cfRegResult.intervals !== null ? (
                      <div>
                        <p className="text-xs font-medium text-[var(--color-foreground)]">
                          interval plot — the prediction per test row with
                          the conformal lower/upper bounds
                        </p>
                        <PlotlyFigure
                          ariaLabel={`the split-conformal interval plot over ${cfRegResult.intervals.length} test rows`}
                          height={260}
                          data={buildConformalIntervalTraces(
                            cfRegResult.intervals,
                          )}
                          emptyHint="No interval rows to chart."
                          layout={{
                            xaxis: { title: { text: "test row" } },
                            yaxis: { title: { text: "prediction and bounds" } },
                          }}
                        />
                        <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                          the response carries per-row lower/prediction/upper
                          but no per-row actual labels — no actual points are
                          drawn; the empirical coverage line below stays the
                          aggregate answer, never a per-row verdict
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-[var(--color-muted-foreground)]">
                        the answer carries no per-row intervals — no interval
                        plot is possible; the aggregate blocks below stay the
                        honest summary
                      </p>
                    )}
                    {cfRegResult.intervals !== null ? (
                      <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
                        <div className="max-h-56 overflow-auto">
                          <table className="w-full border-collapse text-xs" aria-label="conformal interval rows">
                            <thead className="sticky top-0 bg-[var(--color-muted)]">
                              <tr>
                                {["row", "prediction", "lower", "upper"].map((header) => (
                                  <th key={header} scope="col" className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]">
                                    {header}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {cfRegResult.intervals.slice(0, 20).map((interval, i) => (
                                <tr key={i} className="border-t border-[var(--color-border)]">
                                  <td className="whitespace-nowrap px-3 py-1.5 font-medium text-[var(--color-foreground)]">test[{i}]</td>
                                  <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{formatValue(interval.prediction)}</td>
                                  <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{formatValue(interval.lower)}</td>
                                  <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{formatValue(interval.upper)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ) : null}
                    {cfRegResult.intervals !== null &&
                    cfRegResult.intervals.length > 20 ? (
                      <p className="text-xs text-[var(--color-muted-foreground)]">
                        first 20 of {cfRegResult.intervals.length} interval
                        rows rendered
                      </p>
                    ) : null}
                    {cfRegResult.empirical !== null ? (
                      <p className="text-xs text-[var(--color-foreground)]">
                        empirical coverage (never the guarantee):{" "}
                        {cfRegResult.empirical.n_covered !== null
                          ? `${cfRegResult.empirical.n_covered}/`
                          : ""}
                        {cfRegResult.empirical.n_test} covered
                        {cfRegResult.empirical.coverage !== null
                          ? ` · ${formatValue(cfRegResult.empirical.coverage * 100)}%`
                          : ""}
                      </p>
                    ) : null}
                    {cfRegResult.coverage_diagnostics !== null ? (
                      <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
                        <div className="max-h-56 overflow-auto">
                          <table className="w-full border-collapse text-xs" aria-label="conformal coverage table">
                            <thead className="sticky top-0 bg-[var(--color-muted)]">
                              <tr>
                                {["scaffold/group", "n_test", "n_covered", "coverage", "lower", "upper", "mean size"].map((header) => (
                                  <th key={header} scope="col" className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]">
                                    {header}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {[
                                cfRegResult.coverage_diagnostics.overall,
                                ...cfRegResult.coverage_diagnostics.groups,
                              ].map((row, i) => (
                                <tr key={i} className={`border-t border-[var(--color-border)] ${i === 0 ? "bg-[var(--color-accent)]/40" : ""}`}>
                                  <td className="whitespace-nowrap px-3 py-1.5 font-medium text-[var(--color-foreground)]">{String(row.group)}</td>
                                  <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{row.n_test}</td>
                                  <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{row.n_covered}</td>
                                  <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{row.coverage === null ? "—" : formatValue(row.coverage)}</td>
                                  <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{row.lower === null ? "—" : formatValue(row.lower)}</td>
                                  <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{row.upper === null ? "—" : formatValue(row.upper)}</td>
                                  <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{row.mean_size === null ? "—" : formatValue(row.mean_size)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {cfClsResult !== null ? (
                  <div className="mt-4 space-y-3">
                    <p className="text-xs text-[var(--color-foreground)]">
                      conformal label sets — alpha {cfClsResult.alpha} ·
                      conditional {cfClsResult.conditional} ·{" "}
                      {cfClsResult.n_calibration} calibration rows ·
                      classes{" "}
                      {cfClsResult.classes.map((c) => String(c)).join(" / ")}
                      {cfClsResult.threshold !== null
                        ? ` · threshold ${formatValue(cfClsResult.threshold)}`
                        : ""}
                    </p>
                    {cfClsResult.class_thresholds !== null ? (
                      <p className="text-xs text-[var(--color-muted-foreground)]">
                        label-conditional thresholds:{" "}
                        {Object.entries(cfClsResult.class_thresholds)
                          .map(
                            ([label, threshold]) =>
                              `${label} = ${formatValue(threshold)}`,
                          )
                          .join(" · ")}
                      </p>
                    ) : null}
                    {cfClsResult.sets !== null ? (
                      <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
                        <div className="max-h-56 overflow-auto">
                          <table className="w-full border-collapse text-xs" aria-label="conformal label-set rows">
                            <thead className="sticky top-0 bg-[var(--color-muted)]">
                              <tr>
                                {["row", "prediction_set", "set_size", "covered"].map((header) => (
                                  <th key={header} scope="col" className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]">
                                    {header}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {cfClsResult.sets.slice(0, 20).map((setRow, i) => (
                                <tr key={i} className="border-t border-[var(--color-border)]">
                                  <td className="whitespace-nowrap px-3 py-1.5 font-medium text-[var(--color-foreground)]">test[{i}]</td>
                                  <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                                    {setRow.prediction_set
                                      .map((label) => String(label))
                                      .join(" | ")}
                                  </td>
                                  <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{setRow.set_size}</td>
                                  <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                                    {setRow.covered === null
                                      ? "—"
                                      : setRow.covered
                                        ? "yes"
                                        : "no"}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ) : null}
                    {cfClsResult.sets !== null && cfClsResult.sets.length > 20 ? (
                      <p className="text-xs text-[var(--color-muted-foreground)]">
                        first 20 of {cfClsResult.sets.length} label-set rows
                        rendered
                      </p>
                    ) : null}
                    <p className="text-xs text-[var(--color-muted-foreground)]">
                      label sets are categorical — no numeric lower/upper per
                      row, so no interval plot exists for this lane; the
                      empirical coverage line and the per-class table stay
                      the honest summary
                    </p>
                    {cfClsResult.empirical !== null ? (
                      <p className="text-xs text-[var(--color-foreground)]">
                        empirical coverage (never the guarantee):{" "}
                        {cfClsResult.empirical.n_covered !== null
                          ? `${cfClsResult.empirical.n_covered}/`
                          : ""}
                        {cfClsResult.empirical.n_test} covered
                        {cfClsResult.empirical.coverage !== null
                          ? ` · ${formatValue(cfClsResult.empirical.coverage * 100)}%`
                          : ""}{" "}
                        · mean set size{" "}
                        {formatValue(cfClsResult.empirical.mean_set_size)}
                      </p>
                    ) : null}
                    {cfClsResult.per_class !== null ? (
                      <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
                        <div className="max-h-56 overflow-auto">
                          <table className="w-full border-collapse text-xs" aria-label="conformal per-class coverage table">
                            <thead className="sticky top-0 bg-[var(--color-muted)]">
                              <tr>
                                {["class", "n_test", "n_covered", "coverage", "lower", "upper", "mean size"].map((header) => (
                                  <th key={header} scope="col" className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]">
                                    {header}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {[
                                cfClsResult.per_class.overall,
                                ...cfClsResult.per_class.groups,
                              ].map((row, i) => (
                                <tr key={i} className={`border-t border-[var(--color-border)] ${i === 0 ? "bg-[var(--color-accent)]/40" : ""}`}>
                                  <td className="whitespace-nowrap px-3 py-1.5 font-medium text-[var(--color-foreground)]">{String(row.group)}</td>
                                  <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{row.n_test}</td>
                                  <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{row.n_covered}</td>
                                  <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{row.coverage === null ? "—" : formatValue(row.coverage)}</td>
                                  <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{row.lower === null ? "—" : formatValue(row.lower)}</td>
                                  <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{row.upper === null ? "—" : formatValue(row.upper)}</td>
                                  <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{row.mean_size === null ? "—" : formatValue(row.mean_size)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </>
            )}
          </CardContent>
        </Card>
      </StageHeader>

      <StageHeader
        index={20}
        title="Multi-Response Regression"
        hint="the generic multi-output ML lane (part17 §5) — per-target metrics, the masked multi-task missing lane, ordered predictions"
        icon={<Sparkles aria-hidden className="h-4 w-4" />}
      >
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              The part17 §5 (M1) lane over the REAL in-tree backend
              (ml/multiresponse.py): the generic multi-target supervised
              pipeline the domain lanes (drug-response, response models,
              multi-objective HPO) never were — the strategy registry
              with each mechanism STATED (native 2-D Y: PLS2 /
              MultiTaskElasticNet / Ridge / KNN / trees / MLP; wrapper:
              MultiOutputRegressor per-target clones — the only honest
              route for SVR/GBR; chain: RegressorChain&apos;s
              predicted-target feed), the split-first leakage-safe
              trainer (feature preprocessing and per-target scalars fit
              on the train partition only), the per-target evaluation
              surface (R2 / RMSE / MAE / MSE / explained variance per
              target — never hidden behind the uniform/weighted
              aggregates reported alongside), the bounded residual
              samples, the target correlation matrix, k-fold CV over the
              same full procedure, the §5.6 persistence contract
              riding every model, ordered multi-column predictions with
              per-target inverse scaling, and the joblib export through
              the REAL save_model lane. The per_target missing lane
              rides the wrapper mechanism only — the masked multi-task
              approach, implemented and tested; the seeded demo frame is
              SYNTHETIC and labelled so wherever it travels.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                strategy
                <select
                  value={mrStrategy}
                  onChange={(event) => setMrStrategy(event.target.value)}
                  aria-label="multiresponse strategy"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  {(mrRegistry?.strategies ?? []).map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
              {mrSelectedStrategy !== null &&
              (mrSelectedStrategy.mechanism === "wrapper" ||
                mrSelectedStrategy.mechanism === "chain") ? (
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  base estimator (per-target clone source)
                  <select
                    value={mrBase}
                    onChange={(event) => setMrBase(event.target.value)}
                    aria-label="multiresponse base estimator"
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                  >
                    {mrSelectedStrategy.base_keys.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <label className="text-xs text-[var(--color-muted-foreground)]">
                missing-value strategy
                <select
                  value={mrMissing}
                  onChange={(event) =>
                    setMrMissing(
                      event.target.value as
                        | "complete_case"
                        | "per_target",
                    )
                  }
                  aria-label="multiresponse missing strategy"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  <option value="complete_case">
                    complete_case (drop rows missing any target)
                  </option>
                  <option value="per_target">
                    per_target (masked multi-task, wrapper only)
                  </option>
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                dataset (empty = the seeded SYNTHETIC demo frame)
                <select
                  value={mrDatasetId ?? ""}
                  onChange={(event) => {
                    setMrDatasetId(event.target.value.length > 0 ? event.target.value : null);
                    setMrFeatureColumns([]);
                    setMrTargetColumns([]);
                    setMrGroupColumn("");
                  }}
                  aria-label="multiresponse dataset"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  <option value="">demo (synthetic, 240x5+3)</option>
                  {datasets.map((d) => (
                    <option key={d.dataset_id} value={d.dataset_id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                cv folds
                <input
                  type="number"
                  min={2}
                  max={10}
                  value={mrCvFolds}
                  onChange={(event) => setMrCvFolds(Number(event.target.value))}
                  aria-label="multiresponse cv folds"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                test size
                <input
                  type="number"
                  min={0.05}
                  max={0.9}
                  step={0.05}
                  value={mrTestSize}
                  onChange={(event) => setMrTestSize(Number(event.target.value))}
                  aria-label="multiresponse test size"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                random seed
                <input
                  type="number"
                  min={0}
                  max={2147483647}
                  value={mrRandomState}
                  onChange={(event) => setMrRandomState(Number(event.target.value))}
                  aria-label="multiresponse random seed"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                group column (optional — group-aware split)
                <input
                  type="text"
                  value={mrGroupColumn}
                  onChange={(event) => setMrGroupColumn(event.target.value)}
                  placeholder="e.g. batch"
                  aria-label="multiresponse group column"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                target weights (optional, comma-separated, one per target)
                <input
                  type="text"
                  value={mrWeightsText}
                  onChange={(event) => setMrWeightsText(event.target.value)}
                  placeholder="e.g. 3, 1, 1"
                  aria-label="multiresponse target weights"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                <input
                  type="checkbox"
                  checked={mrPreprocess}
                  onChange={(event) => setMrPreprocess(event.target.checked)}
                  className="h-4 w-4"
                  aria-label="multiresponse preprocess"
                />
                feature preprocessing (impute + scale)
              </label>
              <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                <input
                  type="checkbox"
                  checked={mrTargetScaling}
                  onChange={(event) => setMrTargetScaling(event.target.checked)}
                  className="h-4 w-4"
                  aria-label="multiresponse target scaling"
                />
                per-target scaling (train-fit, inverse on predict)
              </label>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div>
                <p className="text-xs font-medium text-[var(--color-muted-foreground)]">
                  feature columns (
                  {mrFeatureColumns.length} selected)
                </p>
                <div className="mt-2 max-h-40 overflow-y-auto rounded-md border border-[var(--color-border)] p-2">
                  {(mrDatasetId === null
                    ? mrRegistry?.demo_dataset.features ?? []
                    : datasets.find((d) => d.dataset_id === mrDatasetId)?.columns ?? []
                  ).map((col) => (
                    <label
                      key={col}
                      className="flex items-center gap-2 py-0.5 text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={mrFeatureColumns.includes(col)}
                        onChange={(event) => {
                          setMrFeatureColumns((prev) =>
                            event.target.checked
                              ? [...prev, col]
                              : prev.filter((c) => c !== col),
                          );
                        }}
                        aria-label={`feature column ${col}`}
                      />
                      {col}
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs font-medium text-[var(--color-muted-foreground)]">
                  target columns (
                  {mrTargetColumns.length} selected, ≥ 2 required — the
                  stable order is the selection order)
                </p>
                <div className="mt-2 max-h-40 overflow-y-auto rounded-md border border-[var(--color-border)] p-2">
                  {(mrDatasetId === null
                    ? mrRegistry?.demo_dataset.targets ?? []
                    : datasets.find((d) => d.dataset_id === mrDatasetId)?.columns ?? []
                  ).map((col) => (
                    <label
                      key={col}
                      className="flex items-center gap-2 py-0.5 text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={mrTargetColumns.includes(col)}
                        onChange={(event) => {
                          setMrTargetColumns((prev) =>
                            event.target.checked
                              ? [...prev, col]
                              : prev.filter((c) => c !== col),
                          );
                        }}
                        aria-label={`target column ${col}`}
                      />
                      {col}
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button
                size="sm"
                disabled={mrBusy || mrFeatureColumns.length < 1 || mrTargetColumns.length < 2}
                onClick={() => void handleMrTrain()}
              >
                <Sparkles aria-hidden className="h-4 w-4" />
                {mrBusy ? "Training…" : "Train the multi-response model"}
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {mrSelectedStrategy !== null
                  ? `mechanism ${mrSelectedStrategy.mechanism} · ${
                      mrSelectedStrategy.sample_weight_support
                        ? "sample weights supported"
                        : "no sample weights in its fit"
                    }`
                  : "the registry loads on mount"}
              </span>
            </div>
            {mrError !== null ? (
              <div className="mt-3">
                <ErrorBanner message={mrError} />
              </div>
            ) : null}
            {mrResult !== null ? (
              <div className="mt-4 space-y-4">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {mrResult.provenance.source === "demo"
                    ? "the seeded SYNTHETIC demo frame — every number is a model estimate over generated data, never an experimental fact"
                    : `dataset ${mrResult.provenance.dataset_name}`}{" "}
                  · split {mrResult.data.split.strategy} (
                  {mrResult.data.split.train_rows} train /{" "}
                  {mrResult.data.split.test_rows} test) · usable rows per
                  target{" "}
                  {Object.entries(mrResult.data.usable_rows_per_target)
                    .map(([t, n]) => `${t}: ${n}`)
                    .join(" · ")}{" "}
                  · fit {mrResult.fit_seconds.toFixed(2)}s · model{" "}
                  {mrResult.model.model_id} · run {mrResult.run_id}
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {Object.entries(mrResult.per_target_metrics).map(
                    ([target, m]) => (
                      <div
                        key={target}
                        className="rounded-md border border-[var(--color-border)] p-3"
                      >
                        <p className="font-mono text-xs font-semibold">
                          {target}
                        </p>
                        <p className="mt-1 text-xs">
                          <HelpTerm term="metric_r2" label="R2" />{" "}
                          <span className="font-mono">
                            {m.r2.toFixed(3)}
                          </span>{" "}
                          · <HelpTerm term="metric_rmse" label="RMSE" />{" "}
                          <span className="font-mono">
                            {m.rmse.toFixed(3)}
                          </span>{" "}
                          · <HelpTerm term="metric_mae" label="MAE" />{" "}
                          <span className="font-mono">
                            {m.mae.toFixed(3)}
                          </span>
                        </p>
                        <p className="text-xs">
                          MSE{" "}
                          <span className="font-mono">
                            {m.mse.toFixed(3)}
                          </span>{" "}
                          · explained var{" "}
                          <span className="font-mono">
                            {m.explained_variance.toFixed(3)}
                          </span>{" "}
                          · {m.n_test_rows} test rows
                        </p>
                      </div>
                    ),
                  )}
                </div>
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  aggregates — uniform: R2{" "}
                  <span className="font-mono">
                    {mrResult.aggregate_metrics.uniform.r2?.toFixed(3)}
                  </span>{" "}
                  RMSE{" "}
                  <span className="font-mono">
                    {mrResult.aggregate_metrics.uniform.rmse?.toFixed(3)}
                  </span>{" "}
                  · weighted: R2{" "}
                  <span className="font-mono">
                    {mrResult.aggregate_metrics.weighted.r2?.toFixed(3)}
                  </span>{" "}
                  RMSE{" "}
                  <span className="font-mono">
                    {mrResult.aggregate_metrics.weighted.rmse?.toFixed(3)}
                  </span>{" "}
                  · CV{" "}
                  {Object.entries(mrResult.cv.per_target)
                    .map(
                      ([t, c]) =>
                        `${t}: ${c.r2_mean.toFixed(3)}±${c.r2_std.toFixed(3)}`,
                    )
                    .join(" · ")}{" "}
                  (the aggregate rides alongside, never instead — a weak
                  target cannot hide)
                </p>
                <div>
                  <p className="text-xs font-medium text-[var(--color-muted-foreground)]">
                    target correlation matrix (complete-case Pearson)
                  </p>
                  <MrCorrelationHeatmap
                    matrix={mrResult.target_correlation_matrix}
                  />
                  <table className="mt-2 w-full text-xs">
                    <thead>
                      <tr>
                        <th className="text-left font-medium"> </th>
                        {Object.keys(mrResult.target_correlation_matrix).map(
                          (t) => (
                            <th key={t} className="text-left font-medium">
                              {t}
                            </th>
                          ),
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(mrResult.target_correlation_matrix).map(
                        ([row, cells]) => (
                          <tr key={row}>
                            <td className="font-mono">{row}</td>
                            {Object.entries(cells).map(([col, v]) => (
                              <td key={col} className="font-mono">
                                {v === null ? "null" : v.toFixed(2)}
                              </td>
                            ))}
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-medium text-[var(--color-muted-foreground)]">
                      predicted vs actual (residual analysis, per target)
                    </p>
                    <select
                      value={mrResidualTarget ?? ""}
                      onChange={(event) =>
                        setMrResidualTarget(event.target.value)
                      }
                      aria-label="multiresponse residual target"
                      className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                    >
                      {Object.keys(mrResult.residuals.per_target).map(
                        (t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ),
                      )}
                    </select>
                  </div>
                  {mrResidualTarget !== null &&
                  mrResult.residuals.per_target[mrResidualTarget] !==
                    undefined ? (
                    <PlotlyFigure
                      ariaLabel={`predicted versus actual scatter for ${mrResidualTarget}`}
                      height={260}
                      data={[
                        {
                          type: "scattergl",
                          mode: "markers",
                          name: mrResidualTarget,
                          x: mrResult.residuals.per_target[
                            mrResidualTarget
                          ].actual,
                          y: mrResult.residuals.per_target[
                            mrResidualTarget
                          ].predicted,
                          // §5.3 — the residual sample carries no row
                          // names, so the test-row index is the honest
                          // per-point identity; the residual block's own
                          // arrays ride the rest of the payload
                          customdata: buildMrResidualCustomdata(
                            mrResult.residuals.per_target[mrResidualTarget],
                          ),
                          hovertemplate:
                            "test row %{customdata[0]}" +
                            "<br>actual %{x:.4g}" +
                            "<br>predicted %{y:.4g}" +
                            "<br>residual %{customdata[3]:.4g}<extra></extra>",
                          marker: { size: 5, color: "var(--chart-1)" },
                        },
                        {
                          type: "scattergl",
                          mode: "lines",
                          name: "y = x",
                          x: mrResult.residuals.per_target[
                            mrResidualTarget
                          ].actual,
                          y: mrResult.residuals.per_target[
                            mrResidualTarget
                          ].actual,
                          // the §5.3 reference-trace contract: the y=x
                          // line is decoration, never a sample point
                          // (the neutral chart token, the parity-chart
                          // convention — never a plotly default blue)
                          interactive: false,
                          line: { color: "var(--chart-5)", width: 1, dash: "dot" },
                        },
                      ]}
                    />
                  ) : null}
                  <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                    {mrResidualTarget !== null &&
                    mrResult.residuals.per_target[mrResidualTarget] !==
                      undefined
                      ? `${mrResidualTarget}: ${mrResult.residuals.per_target[mrResidualTarget].n_sampled} of ${mrResult.residuals.per_target[mrResidualTarget].n_rows} test rows sampled (the bound is ${mrResult.residuals.max_rows}, reported — never silent)`
                      : null}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Button size="sm" variant="outline" onClick={() => void handleMrExport()}>
                    <ArrowDownToLine aria-hidden className="h-4 w-4" />
                    Export the model (joblib artifact)
                  </Button>
                  {mrExportArtifact !== null ? (
                    <span className="text-xs text-[var(--color-muted-foreground)]">
                      artifact {mrExportArtifact.artifact_id} ·{" "}
                      {mrExportArtifact.filename} ·{" "}
                      {mrExportArtifact.size_bytes.toLocaleString()} bytes
                      (digest-verified download below)
                    </span>
                  ) : null}
                </div>
                <div>
                  <p className="text-xs font-medium text-[var(--color-muted-foreground)]">
                    predictions (the STABLE contract target order, raw
                    units) — rows as a JSON array
                  </p>
                  <textarea
                    value={mrPredictRowsText}
                    onChange={(event) =>
                      setMrPredictRowsText(event.target.value)
                    }
                    aria-label="multiresponse predict rows"
                    placeholder={JSON.stringify(
                      [
                        {
                          x1: 0.5,
                          x2: -0.3,
                          x3: 1.0,
                          x4: 0.0,
                          x5: -1.2,
                        },
                      ],
                    )}
                    rows={3}
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                  />
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={mrPredictModelId}
                      onChange={(event) =>
                        setMrPredictModelId(event.target.value)
                      }
                      aria-label="multiresponse predict model id"
                      placeholder="model id (a train above fills it)"
                      className="w-56 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                    />
                    <Button
                      size="sm"
                      disabled={mrPredictBusy}
                      onClick={() => void handleMrPredict()}
                    >
                      {mrPredictBusy ? "Predicting…" : "Predict"}
                    </Button>
                  </div>
                  {mrPredictError !== null ? (
                    <div className="mt-2">
                      <ErrorBanner message={mrPredictError} />
                    </div>
                  ) : null}
                  {mrPredictResult !== null ? (
                    <div className="mt-2 max-h-48 overflow-y-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr>
                            <th className="text-left font-medium">#</th>
                            {mrPredictResult.target_names.map((t) => (
                              <th key={t} className="text-left font-medium">
                                {t}
                                {mrPredictResult.target_units[t] !==
                                undefined
                                  ? ` (${mrPredictResult.target_units[t]})`
                                  : ""}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {mrPredictResult.predictions.map((row, i) => (
                            <tr key={i}>
                              <td className="font-mono">{i}</td>
                              {mrPredictResult.target_names.map((t) => (
                                <td key={t} className="font-mono">
                                  {(row[t] ?? 0).toFixed(3)}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
            {mrModels.length > 0 ? (
              <div className="mt-4">
                <p className="text-xs font-medium text-[var(--color-muted-foreground)]">
                  the session&apos;s multi-response models — the
                  comparison surface (per-target R2 side by side)
                </p>
                <div className="mt-1 max-h-48 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr>
                        <th className="text-left font-medium">model</th>
                        <th className="text-left font-medium">strategy</th>
                        <th className="text-left font-medium">targets</th>
                        <th className="text-left font-medium">
                          per-target R2
                        </th>
                        <th className="text-left font-medium">uniform R2</th>
                      </tr>
                    </thead>
                    <tbody>
                      {mrModels.map((m) => (
                        <tr key={m.model_id}>
                          <td className="font-mono">{m.model_id}</td>
                          <td>
                            {m.multiresponse.mechanism} ·{" "}
                            {m.multiresponse.missing_strategy}
                          </td>
                          <td className="font-mono">
                            {m.multiresponse.target_names.join(" | ")}
                          </td>
                          <td className="font-mono">
                            {m.multiresponse.per_target_metrics !== null
                              ? Object.entries(
                                  m.multiresponse.per_target_metrics,
                                )
                                  .map(([t, v]) => `${t}: ${v.r2.toFixed(3)}`)
                                  .join(" · ")
                              : "null"}
                          </td>
                          <td className="font-mono">
                            {m.multiresponse.aggregate_metrics?.uniform.r2 !==
                            undefined
                              ? m.multiresponse.aggregate_metrics.uniform.r2.toFixed(
                                  3,
                                )
                              : "null"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </StageHeader>

      <StageHeader
        index={21}
        title="Experimental Design & Response Surface"
        hint="the RSM engine (part17 §6) — design generators, the second-order fit, contours, desirability optimisation"
        icon={<FlaskConical aria-hidden className="h-4 w-4" />}
      >
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              The part17 §6 (R1) lane over the REAL in-tree backend
              (ml/rsm.py): the design generators (the CCD with its
              rotatable alpha disclosed — the axial runs sit OUTSIDE the
              declared ranges, stated never hidden; Box-Behnken; the
              full 2^k factorial), the coded/actual run tables with
              blocks and seeded randomisation, the second-order fit with
              its ANOVA partition (pure error / lack-of-fit only where
              replicated design points exist — nulls elsewhere, never
              invented), the diagnostics (R2 / adj R2 / pred R2 / PRESS
              / leverage / studentised residuals / Cook&apos;s distance
              with STATED thresholds), hierarchy notes (flagged, never
              auto-removed), the aliasing disclosure, the contour and
              desirability grids, the Derringer-Suich multi-response
              optimiser (confined to the declared ranges — it cannot
              extrapolate by construction), and the joblib export
              through the REAL save_model lane. The seeded demo
              experiment is SYNTHETIC with KNOWN noise-free surfaces —
              labelled so wherever it travels.
            </p>
            {rsmRegistry !== null ? (
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                registry: {rsmRegistry.designs.map((d) => d.label).join(" · ")}
                {" — "}
                goals: {rsmRegistry.goals.join(" / ")} · the demo frame:{" "}
                {rsmRegistry.demo_dataset.name} (
                {rsmRegistry.demo_dataset.runs} runs,{" "}
                {rsmRegistry.demo_dataset.responses.join(" + ")}, synthetic)
              </p>
            ) : null}

            {/* the factor editor (§6.7's Select Factors / Define Factor
                Ranges — the declared ranges drive the coding) */}
            <div className="mt-4">
              <p className="text-xs font-medium text-[var(--color-muted-foreground)]">
                factors (the declared ranges drive the coded transform)
              </p>
              <div className="mt-2 overflow-hidden rounded-md border border-[var(--color-border)]">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[var(--color-muted)] text-left">
                      <th className="px-2 py-1 font-medium">name</th>
                      <th className="px-2 py-1 font-medium">low</th>
                      <th className="px-2 py-1 font-medium">high</th>
                      <th className="px-2 py-1 font-medium">unit</th>
                      <th className="px-2 py-1" />
                    </tr>
                  </thead>
                  <tbody>
                    {rsmFactorRows.map((row, i) => (
                      <tr key={i} className="border-t border-[var(--color-border)]">
                        <td className="px-2 py-1">
                          <input
                            type="text"
                            value={row.name}
                            onChange={(event) => {
                              setRsmFactorRows((prev) => {
                                const next = [...prev];
                                next[i] = { ...(next[i] ?? { name: "", low: "", high: "", unit: "" }), name: event.target.value };
                                return next;
                              });
                            }}
                            aria-label={`rsm factor ${i + 1} name`}
                            className="w-full rounded border border-[var(--color-border)] bg-[var(--color-background)] px-1 py-0.5 font-mono text-xs"
                          />
                        </td>
                        <td className="px-2 py-1">
                          <input
                            type="number"
                            value={row.low}
                            onChange={(event) => {
                              setRsmFactorRows((prev) => {
                                const next = [...prev];
                                next[i] = { ...(next[i] ?? { name: "", low: "", high: "", unit: "" }), low: event.target.value };
                                return next;
                              });
                            }}
                            aria-label={`rsm factor ${i + 1} low`}
                            className="w-24 rounded border border-[var(--color-border)] bg-[var(--color-background)] px-1 py-0.5 font-mono text-xs"
                          />
                        </td>
                        <td className="px-2 py-1">
                          <input
                            type="number"
                            value={row.high}
                            onChange={(event) => {
                              setRsmFactorRows((prev) => {
                                const next = [...prev];
                                next[i] = { ...(next[i] ?? { name: "", low: "", high: "", unit: "" }), high: event.target.value };
                                return next;
                              });
                            }}
                            aria-label={`rsm factor ${i + 1} high`}
                            className="w-24 rounded border border-[var(--color-border)] bg-[var(--color-background)] px-1 py-0.5 font-mono text-xs"
                          />
                        </td>
                        <td className="px-2 py-1">
                          <input
                            type="text"
                            value={row.unit}
                            onChange={(event) => {
                              setRsmFactorRows((prev) => {
                                const next = [...prev];
                                next[i] = { ...(next[i] ?? { name: "", low: "", high: "", unit: "" }), unit: event.target.value };
                                return next;
                              });
                            }}
                            aria-label={`rsm factor ${i + 1} unit`}
                            className="w-20 rounded border border-[var(--color-border)] bg-[var(--color-background)] px-1 py-0.5 font-mono text-xs"
                          />
                        </td>
                        <td className="px-2 py-1 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            aria-label={`rsm remove factor ${i + 1}`}
                            disabled={rsmFactorRows.length <= 2}
                            onClick={() => {
                              setRsmFactorRows((prev) => prev.filter((_, j) => j !== i));
                            }}
                          >
                            remove
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="mt-2"
                disabled={rsmFactorRows.length >= 10}
                onClick={() => {
                  setRsmFactorRows((prev) => [
                    ...prev,
                    { name: "", low: "0", high: "1", unit: "" },
                  ]);
                }}
              >
                add factor
              </Button>
            </div>

            {/* the design configuration (§6.7's Choose DOE Design /
                Generate Design) */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                design
                <select
                  value={rsmDesignKey}
                  onChange={(event) =>
                    setRsmDesignKey(
                      event.target.value as
                        | "ccd"
                        | "box_behnken"
                        | "full_factorial",
                    )
                  }
                  aria-label="rsm design"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  {(rsmRegistry?.designs ?? []).map((d) => (
                    <option key={d.key} value={d.key}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                alpha type (CCD)
                <select
                  value={rsmAlphaType}
                  onChange={(event) =>
                    setRsmAlphaType(
                      event.target.value as "rotatable" | "faced" | "custom",
                    )
                  }
                  aria-label="rsm alpha type"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  <option value="rotatable">rotatable — (2k)^(1/4)</option>
                  <option value="faced">faced — alpha = 1</option>
                  <option value="custom">custom</option>
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                center points
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={rsmCenterPoints}
                  onChange={(event) => setRsmCenterPoints(Number(event.target.value))}
                  aria-label="rsm center points"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                seed
                <input
                  type="number"
                  min={0}
                  max={2147483647}
                  value={rsmSeed}
                  onChange={(event) => setRsmSeed(Number(event.target.value))}
                  aria-label="rsm seed"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                <input
                  type="checkbox"
                  checked={rsmRandomize}
                  onChange={(event) => setRsmRandomize(event.target.checked)}
                  className="h-4 w-4"
                  aria-label="rsm randomize"
                />
                randomize within blocks
              </label>
              <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                <input
                  type="checkbox"
                  checked={rsmBlocks}
                  onChange={(event) => setRsmBlocks(event.target.checked)}
                  className="h-4 w-4"
                  aria-label="rsm blocks"
                />
                two-block CCD split
              </label>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button size="sm" disabled={rsmDesignBusy} onClick={() => void handleRsmDesign()}>
                {rsmDesignBusy ? "Generating…" : "Generate design"}
              </Button>
              {rsmDesignError !== null ? (
                <p className="text-xs text-[var(--color-destructive-foreground)]">
                  {rsmDesignError}
                </p>
              ) : null}
            </div>

            {rsmDesignResult !== null ? (
              <div className="mt-4">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {rsmDesignResult.design.type} ·{" "}
                  {rsmDesignResult.design.runs} runs · centers{" "}
                  {rsmDesignResult.design.center_points} · replicates{" "}
                  {rsmDesignResult.design.replicates} · blocks{" "}
                  {rsmDesignResult.design.blocks ? "yes (2)" : "no"}
                  {rsmDesignResult.design.alpha !== null
                    ? ` · alpha ${rsmDesignResult.design.alpha.toFixed(3)}`
                    : ""}{" "}
                  · census{" "}
                  {Object.entries(rsmDesignResult.run_type_counts)
                    .map(([k, v]) => `${k}: ${v}`)
                    .join(" · ")}
                </p>
                <div className="mt-2 max-h-56 overflow-y-auto rounded-md border border-[var(--color-border)]">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-[var(--color-muted)] text-left">
                      <tr>
                        <th className="px-2 py-1 font-medium">order</th>
                        <th className="px-2 py-1 font-medium">run</th>
                        <th className="px-2 py-1 font-medium">type</th>
                        <th className="px-2 py-1 font-medium">block</th>
                        {rsmDesignResult.factors.map((f) => (
                          <th key={f.name} className="px-2 py-1 font-medium">
                            {f.name}
                            {f.unit !== null ? ` (${f.unit})` : ""}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rsmDesignResult.runs.map((run) => (
                        <tr
                          key={run.run_id}
                          className="border-t border-[var(--color-border)]"
                        >
                          <td className="px-2 py-1 font-mono">{run.run_order}</td>
                          <td className="px-2 py-1 font-mono">{run.run_id}</td>
                          <td className="px-2 py-1">{run.run_type}</td>
                          <td className="px-2 py-1 font-mono">{run.block}</td>
                          {rsmDesignResult.factors.map((f) => (
                            <td key={f.name} className="px-2 py-1 font-mono">
                              {run.actual[f.name] !== undefined
                                ? run.actual[f.name]?.toFixed(2) ?? "—"
                                : "—"}
                              <span className="text-[var(--color-muted-foreground)]">
                                {" "}
                                ({run.coded[f.name] !== undefined ? run.coded[f.name]?.toFixed(2) ?? "—" : "—"})
                              </span>
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ul className="mt-2 list-disc pl-4 text-xs text-[var(--color-muted-foreground)]">
                  {rsmDesignResult.assumptions.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
                <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                  {rsmDesignResult.export_note}
                </p>
              </div>
            ) : null}

            {/* the fit configuration (§6.7's Select Dataset / Import
                Experimental Results / Fit Response Surface) */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                observed results (empty = the seeded SYNTHETIC demo experiment)
                <select
                  value={rsmDatasetId ?? ""}
                  onChange={(event) => {
                    setRsmDatasetId(
                      event.target.value.length > 0 ? event.target.value : null,
                    );
                    setRsmResponseColumns([]);
                  }}
                  aria-label="rsm dataset"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  <option value="">
                    demo (synthetic, 17 runs, KNOWN surfaces)
                  </option>
                  {datasets.map((d) => (
                    <option key={d.dataset_id} value={d.dataset_id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                confidence
                <input
                  type="number"
                  min={0.5}
                  max={0.999}
                  step={0.01}
                  value={rsmConfidence}
                  onChange={(event) => setRsmConfidence(Number(event.target.value))}
                  aria-label="rsm confidence"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                />
              </label>
            </div>
            {rsmDatasetId !== null ? (
              <div className="mt-2 max-h-32 overflow-y-auto rounded-md border border-[var(--color-border)] p-2">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  response columns ({rsmResponseColumns.length} selected —
                  the factor columns must ALSO be present in the dataset)
                </p>
                {(datasets.find((d) => d.dataset_id === rsmDatasetId)?.columns ?? [])
                  .filter((col) => !rsmFactorRows.some((f) => f.name === col))
                  .map((col) => (
                    <label
                      key={col}
                      className="flex items-center gap-2 py-0.5 text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={rsmResponseColumns.includes(col)}
                        onChange={(event) => {
                          setRsmResponseColumns((prev) =>
                            event.target.checked
                              ? [...prev, col]
                              : prev.filter((c) => c !== col),
                          );
                        }}
                        aria-label={`rsm response column ${col}`}
                        className="h-4 w-4"
                      />
                      {col}
                    </label>
                  ))}
              </div>
            ) : null}
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button size="sm" disabled={rsmFitBusy} onClick={() => void handleRsmFit()}>
                {rsmFitBusy ? "Fitting…" : "Fit response surface"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={rsmFitResult === null}
                onClick={() => void handleRsmExport()}
              >
                Export the bundle (joblib)
              </Button>
              {rsmFitError !== null ? (
                <p className="text-xs text-[var(--color-destructive-foreground)]">
                  {rsmFitError}
                </p>
              ) : null}
            </div>
            {rsmExportArtifact !== null ? (
              <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                artifact {rsmExportArtifact.filename} ·{" "}
                {rsmExportArtifact.size_bytes} B · digest{" "}
                {rsmExportArtifact.sha256.slice(0, 16)}…
              </p>
            ) : null}

            {rsmFitResult !== null ? (
              <div className="mt-4 space-y-4">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {rsmFitResult.model.rsm.factors.join(" · ")} →{" "}
                  {rsmFitResult.model.rsm.responses.join(" · ")} ·{" "}
                  {rsmFitResult.data.n_runs} runs
                  {rsmFitResult.data.dropped_rows > 0
                    ? ` · ${rsmFitResult.data.dropped_rows} dropped (complete-case, reported)`
                    : ""}{" "}
                  · {rsmFitResult.model.rsm.n_terms} terms · df{" "}
                  {rsmFitResult.model.rsm.df_residual} ·{" "}
                  {rsmFitResult.provenance.synthetic
                    ? "SYNTHETIC demo (labelled)"
                    : `dataset ${rsmFitResult.provenance.dataset_name}`}
                </p>
                {rsmFitResult.data.aliasing !== null ? (
                  <p className="rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] p-2 text-xs text-[var(--color-muted-foreground)]">
                    aliasing disclosure: {rsmFitResult.data.aliasing.note}
                  </p>
                ) : null}
                {rsmFitResult.data.hierarchy_notes.length > 0 ? (
                  <ul className="list-disc pl-4 text-xs text-[var(--color-muted-foreground)]">
                    {rsmFitResult.data.hierarchy_notes.map((note) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>
                ) : null}

                {/* the per-response statistics + coefficient tables */}
                {rsmFitResult.model.rsm.responses.map((response) => {
                  const stats = rsmFitResult.fit_statistics[response] ?? {
                    n_runs: 0,
                    df_residual: 0,
                    rank: 0,
                    r2: 0,
                    adj_r2: 0,
                    pred_r2: 0,
                    rmse: 0,
                    press: 0,
                    confidence: 0.95,
                    outliers_flagged: 0,
                    influential_flagged: 0,
                    cooks_threshold: 1,
                    machine_precision_fit: false,
                    diagnostics_note: null,
                    thresholds_note: "",
                  };
                  const coefficients =
                    rsmFitResult.coefficients[response] ?? [];
                  const anova = rsmFitResult.anova[response] ?? {};
                  const diagnostics =
                    rsmFitResult.diagnostics[response] ?? [];
                  return (
                    <div
                      key={response}
                      className="rounded-md border border-[var(--color-border)] p-3"
                    >
                      <p className="text-sm font-medium">
                        {response}{" "}
                        <span className="text-xs text-[var(--color-muted-foreground)]">
                          (R2 {stats.r2.toFixed(4)} · adj{" "}
                          {stats.adj_r2.toFixed(4)} · pred{" "}
                          {stats.pred_r2.toFixed(4)} · RMSE{" "}
                          {stats.rmse.toPrecision(3)} · outliers{" "}
                          {stats.outliers_flagged} · influential{" "}
                          {stats.influential_flagged})
                        </span>
                      </p>
                      {stats.diagnostics_note !== null ? (
                        <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                          {stats.diagnostics_note}
                        </p>
                      ) : null}
                      <div className="mt-2 max-h-48 overflow-y-auto rounded-md border border-[var(--color-border)]">
                        <table className="w-full text-xs">
                          <thead className="sticky top-0 bg-[var(--color-muted)] text-left">
                            <tr>
                              <th className="px-2 py-1 font-medium">term</th>
                              <th className="px-2 py-1 font-medium">estimate</th>
                              <th className="px-2 py-1 font-medium">std error</th>
                              <th className="px-2 py-1 font-medium">t</th>
                              <th className="px-2 py-1 font-medium">p</th>
                              <th className="px-2 py-1 font-medium">CI (95%)</th>
                            </tr>
                          </thead>
                          <tbody>
                            {coefficients.map((row) => (
                              <tr
                                key={row.term}
                                className="border-t border-[var(--color-border)]"
                              >
                                <td className="px-2 py-1">{row.label}</td>
                                <td className="px-2 py-1 font-mono">
                                  {row.estimate.toFixed(4)}
                                </td>
                                <td className="px-2 py-1 font-mono">
                                  {row.std_error !== null
                                    ? row.std_error.toFixed(4)
                                    : "—"}
                                </td>
                                <td className="px-2 py-1 font-mono">
                                  {row.t !== null ? row.t.toFixed(2) : "—"}
                                </td>
                                <td className="px-2 py-1 font-mono">
                                  {row.p !== null && row.p < 1e-4
                                    ? "<1e-4"
                                    : row.p !== null
                                      ? row.p.toFixed(4)
                                      : "—"}
                                </td>
                                <td className="px-2 py-1 font-mono">
                                  {row.ci_low !== null && row.ci_high !== null
                                    ? `[${row.ci_low.toFixed(3)}, ${row.ci_high.toFixed(3)}]`
                                    : "—"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                        ANOVA — regression F{" "}
                        {anova["regression"] !== undefined &&
                        (anova["regression"] as Record<string, unknown>)["f"] !==
                          null
                          ? String(
                              (anova["regression"] as Record<string, unknown>)["f"],
                            ).slice(0, 8)
                          : "—"}{" "}
                        · pure error{" "}
                        {anova["pure_error"] === null ? "null (no replicates)" : "present"}{" "}
                        · lack-of-fit{" "}
                        {anova["lack_of_fit"] === null
                          ? "null (no replicated design points)"
                          : "present"}{" "}
                        (nulls where the data cannot support the test —
                        never invented)
                      </p>
                      <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                        fitted-vs-observed: {diagnostics.length} rows — the
                        first residual{" "}
                        {diagnostics.length > 0
                          ? diagnostics[0]?.residual.toPrecision(3) ?? "—"
                          : "—"}{" "}
                        · leverage{" "}
                        {diagnostics.length > 0
                          ? diagnostics[0]?.leverage.toFixed(3) ?? "—"
                          : "—"}{" "}
                        · Cook&apos;s{" "}
                        {diagnostics.length > 0
                          ? diagnostics[0]?.cooks_distance.toPrecision(3) ?? "—"
                          : "—"}
                      </p>
                    </div>
                  );
                })}

                {/* the models comparison surface */}
                {rsmModels.length > 0 ? (
                  <div className="max-h-40 overflow-y-auto rounded-md border border-[var(--color-border)]">
                    <table className="w-full text-xs">
                      <thead className="sticky top-0 bg-[var(--color-muted)] text-left">
                        <tr>
                          <th className="px-2 py-1 font-medium">model</th>
                          <th className="px-2 py-1 font-medium">factors</th>
                          <th className="px-2 py-1 font-medium">responses</th>
                          <th className="px-2 py-1 font-medium">runs</th>
                          <th className="px-2 py-1 font-medium">rank</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rsmModels.map((m) => (
                          <tr
                            key={m.model_id}
                            className="border-t border-[var(--color-border)]"
                          >
                            <td className="px-2 py-1 font-mono">
                              {m.model_id}
                            </td>
                            <td className="px-2 py-1">
                              {m.rsm.factors.join(", ")}
                            </td>
                            <td className="px-2 py-1">
                              {m.rsm.responses.join(", ")}
                            </td>
                            <td className="px-2 py-1 font-mono">
                              {m.n_train_rows}
                            </td>
                            <td className="px-2 py-1 font-mono">
                              {m.rsm.rank}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* the prediction lane (§6.5 with the zone vocabulary) */}
            <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  model id (a fit above fills it)
                  <input
                    type="text"
                    value={rsmPredictModelId}
                    onChange={(event) => setRsmPredictModelId(event.target.value)}
                    aria-label="rsm predict model id"
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                  />
                </label>
                <label className="mt-2 block text-xs text-[var(--color-muted-foreground)]">
                  points (JSON array of factor rows, ACTUAL units)
                  <textarea
                    value={rsmPredictText}
                    onChange={(event) => setRsmPredictText(event.target.value)}
                    aria-label="rsm predict points"
                    rows={3}
                    placeholder='[{"temperature_c": 70, "ph": 7, "substrate_mM": 30}]'
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                  />
                </label>
                <Button
                  size="sm"
                  className="mt-2"
                  disabled={rsmPredictBusy}
                  onClick={() => void handleRsmPredict()}
                >
                  {rsmPredictBusy ? "Predicting the surface…" : "Predict the surface"}
                </Button>
                {rsmPredictError !== null ? (
                  <p className="mt-1 text-xs text-[var(--color-destructive-foreground)]">
                    {rsmPredictError}
                  </p>
                ) : null}
              </div>
              {rsmPredictResult !== null ? (
                <div className="max-h-64 overflow-y-auto rounded-md border border-[var(--color-border)]">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-[var(--color-muted)] text-left">
                      <tr>
                        <th className="px-2 py-1 font-medium">#</th>
                        <th className="px-2 py-1 font-medium">zone</th>
                        {rsmPredictResult.responses.map((r) => (
                          <th key={r} className="px-2 py-1 font-medium">
                            {r} (PI {Math.round(rsmPredictResult.confidence * 100)}%)
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rsmPredictResult.rows.map((row) => (
                        <tr
                          key={row.run}
                          className="border-t border-[var(--color-border)]"
                        >
                          <td className="px-2 py-1 font-mono">{row.run}</td>
                          <td
                            className={`px-2 py-1 ${
                              row.zone === "outside_design"
                                ? "text-[var(--color-destructive-foreground)]"
                                : "text-[var(--color-muted-foreground)]"
                            }`}
                          >
                            {row.zone}
                          </td>
                          {rsmPredictResult.responses.map((r) => {
                            const block = row[r];
                            return (
                              <td key={r} className="px-2 py-1 font-mono">
                                {typeof block === "object" && block !== null
                                  ? `${(block as { fitted: number }).fitted.toFixed(2)} [${(block as { pi_low: number }).pi_low.toFixed(2)}, ${(block as { pi_high: number }).pi_high.toFixed(2)}]`
                                  : "—"}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {rsmPredictResult.extrapolation.count > 0 ? (
                    <p className="border-t border-[var(--color-border)] px-2 py-1 text-xs text-[var(--color-destructive-foreground)]">
                      extrapolation flagged on{" "}
                      {rsmPredictResult.extrapolation.count} point(s) —{" "}
                      {rsmPredictResult.extrapolation.runs.join(", ")}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* the contour / surface lane (§6.7's Explore Contours and
                3D Surfaces — the Plotly lane) */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                factor x
                <select
                  value={rsmContourPairX ?? ""}
                  onChange={(event) => setRsmContourPairX(event.target.value)}
                  aria-label="rsm contour factor x"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  {(rsmFitResult?.configuration.factors ?? rsmRegistry?.demo_dataset.factors ?? []).map(
                    (f) => (
                      <option key={f.name} value={f.name}>
                        {f.name}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                factor y
                <select
                  value={rsmContourPairY ?? ""}
                  onChange={(event) => setRsmContourPairY(event.target.value)}
                  aria-label="rsm contour factor y"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  {(rsmFitResult?.configuration.factors ?? rsmRegistry?.demo_dataset.factors ?? []).map(
                    (f) => (
                      <option key={f.name} value={f.name}>
                        {f.name}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                mode
                <select
                  value={rsmContourMode}
                  onChange={(event) =>
                    setRsmContourMode(
                      event.target.value as "response" | "desirability",
                    )
                  }
                  aria-label="rsm contour mode"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  <option value="response">one response&apos;s surface</option>
                  <option value="desirability">
                    combined desirability overlay
                  </option>
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                grid points
                <input
                  type="number"
                  min={5}
                  max={60}
                  value={rsmContourGrid}
                  onChange={(event) =>
                    setRsmContourGrid(Number(event.target.value))
                  }
                  aria-label="rsm contour grid"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                />
              </label>
              {rsmContourMode === "response" ? (
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  response
                  <select
                    value={rsmContourResponse ?? ""}
                    onChange={(event) =>
                      setRsmContourResponse(event.target.value)
                    }
                    aria-label="rsm contour response"
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                  >
                    {(rsmFitResult?.model.rsm.responses ?? rsmRegistry?.demo_dataset.responses ?? []).map(
                      (r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ),
                    )}
                  </select>
                </label>
              ) : null}
            </div>
            <Button
              size="sm"
              className="mt-2"
              disabled={rsmContourBusy}
              onClick={() => void handleRsmContour()}
            >
              {rsmContourBusy ? "Gridding…" : "Explore the surface"}
            </Button>
            {rsmContourError !== null ? (
              <p className="mt-1 text-xs text-[var(--color-destructive-foreground)]">
                {rsmContourError}
              </p>
            ) : null}
            {rsmContourResult !== null ? (
              <div className="mt-3">
                <PlotlyFigure
                  ariaLabel={`the ${rsmContourResult.z_name} contour over ${rsmContourResult.factor_x.name} x ${rsmContourResult.factor_y.name}`}
                  height={320}
                  data={[
                    {
                      type: "contour",
                      x: rsmContourResult.factor_y.actual,
                      y: rsmContourResult.factor_x.actual,
                      z: rsmContourResult.z,
                      // §5.3 — the hover names the real grid cell: both
                      // factor values and the modelled response
                      hovertemplate:
                        `${rsmContourResult.factor_y.name} %{x:.4g}` +
                        `<br>${rsmContourResult.factor_x.name} %{y:.4g}` +
                        `<br>${rsmContourResult.z_name} %{z:.4g}<extra></extra>`,
                      colorscale: "Viridis",
                      colorbar: {
                        title: {
                          text: rsmContourResult.z_name,
                          side: "right",
                        },
                      },
                    },
                  ]}
                  layout={{
                    title: {
                      text: `${rsmContourResult.z_name} over ${rsmContourResult.factor_x.name} x ${rsmContourResult.factor_y.name}${Object.keys(rsmContourResult.fixed).length > 0 ? ` (fixed: ${Object.entries(rsmContourResult.fixed).map(([n, v]) => `${n}=${v.actual}`).join(", ")})` : ""}`,
                    },
                    xaxis: {
                      title: {
                        text: `${rsmContourResult.factor_y.name}${rsmContourResult.factor_y.unit !== null ? ` (${rsmContourResult.factor_y.unit})` : ""}`,
                      },
                    },
                    yaxis: {
                      title: {
                        text: `${rsmContourResult.factor_x.name}${rsmContourResult.factor_x.unit !== null ? ` (${rsmContourResult.factor_x.unit})` : ""}`,
                      },
                    },
                    margin: { t: 40, r: 0, b: 40, l: 40 },
                  }}
                />
                <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                  {rsmContourResult.note}
                </p>
                <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                  {rsmContourResult.units_note}
                </p>
                {Object.keys(rsmContourResult.fixed).length > 0 ? (
                  <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                    other factors held fixed:{" "}
                    {Object.entries(rsmContourResult.fixed)
                      .map(
                        ([name, v]) =>
                          `${name}=${v.actual} (coded ${v.coded})`,
                      )
                      .join(" · ")}
                  </p>
                ) : null}
              </div>
            ) : null}

            {/* the desirability optimisation (§6.7's Optimize Multiple
                Responses — the goal editor per response) */}
            {(rsmFitResult?.model.rsm.responses ?? rsmRegistry?.demo_dataset.responses ?? []).length >
            0 ? (
              <div className="mt-4">
                <p className="text-xs font-medium text-[var(--color-muted-foreground)]">
                  desirability goals (one per response — the bounds fall
                  back to the OBSERVED design min/max when left empty,
                  stated per goal)
                </p>
                <div className="mt-2 overflow-hidden rounded-md border border-[var(--color-border)]">
                  <table className="w-full text-xs">
                    <thead className="bg-[var(--color-muted)] text-left">
                      <tr>
                        <th className="px-2 py-1 font-medium">response</th>
                        <th className="px-2 py-1 font-medium">goal</th>
                        <th className="px-2 py-1 font-medium">low</th>
                        <th className="px-2 py-1 font-medium">high</th>
                        <th className="px-2 py-1 font-medium">target</th>
                        <th className="px-2 py-1 font-medium">weight</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(rsmFitResult?.model.rsm.responses ??
                        rsmRegistry?.demo_dataset.responses ??
                        []).map((r) => {
                        const choice = rsmGoalChoices[r] ?? {
                          goal: "maximize" as const,
                          low: "",
                          high: "",
                          target: "",
                          weight: "1",
                        };
                        return (
                          <tr
                            key={r}
                            className="border-t border-[var(--color-border)]"
                          >
                            <td className="px-2 py-1">{r}</td>
                            <td className="px-2 py-1">
                              <select
                                value={choice.goal}
                                onChange={(event) => {
                                  const goal = event.target.value as RsmGoalSpec["goal"];
                                  setRsmGoalChoices((prev) => ({
                                    ...prev,
                                    [r]: { ...choice, goal },
                                  }));
                                }}
                                aria-label={`rsm goal for ${r}`}
                                className="rounded border border-[var(--color-border)] bg-[var(--color-background)] px-1 py-0.5 text-xs"
                              >
                                <option value="maximize">maximize</option>
                                <option value="minimize">minimize</option>
                                <option value="target">target</option>
                                <option value="range">in range</option>
                              </select>
                            </td>
                            <td className="px-2 py-1">
                              <input
                                type="number"
                                value={choice.low}
                                onChange={(event) => {
                                  setRsmGoalChoices((prev) => ({
                                    ...prev,
                                    [r]: { ...choice, low: event.target.value },
                                  }));
                                }}
                                aria-label={`rsm low for ${r}`}
                                className="w-20 rounded border border-[var(--color-border)] bg-[var(--color-background)] px-1 py-0.5 font-mono text-xs"
                              />
                            </td>
                            <td className="px-2 py-1">
                              <input
                                type="number"
                                value={choice.high}
                                onChange={(event) => {
                                  setRsmGoalChoices((prev) => ({
                                    ...prev,
                                    [r]: { ...choice, high: event.target.value },
                                  }));
                                }}
                                aria-label={`rsm high for ${r}`}
                                className="w-20 rounded border border-[var(--color-border)] bg-[var(--color-background)] px-1 py-0.5 font-mono text-xs"
                              />
                            </td>
                            <td className="px-2 py-1">
                              <input
                                type="number"
                                value={choice.target}
                                disabled={choice.goal !== "target"}
                                onChange={(event) => {
                                  setRsmGoalChoices((prev) => ({
                                    ...prev,
                                    [r]: {
                                      ...choice,
                                      target: event.target.value,
                                    },
                                  }));
                                }}
                                aria-label={`rsm target for ${r}`}
                                className="w-20 rounded border border-[var(--color-border)] bg-[var(--color-background)] px-1 py-0.5 font-mono text-xs disabled:opacity-50"
                              />
                            </td>
                            <td className="px-2 py-1">
                              <input
                                type="number"
                                min={0.1}
                                step={0.5}
                                value={choice.weight}
                                onChange={(event) => {
                                  setRsmGoalChoices((prev) => ({
                                    ...prev,
                                    [r]: {
                                      ...choice,
                                      weight: event.target.value,
                                    },
                                  }));
                                }}
                                aria-label={`rsm weight for ${r}`}
                                className="w-16 rounded border border-[var(--color-border)] bg-[var(--color-background)] px-1 py-0.5 font-mono text-xs"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <Button
                  size="sm"
                  className="mt-2"
                  disabled={rsmOptimizeBusy}
                  onClick={() => void handleRsmOptimize()}
                >
                  {rsmOptimizeBusy ? "Optimising…" : "Optimise the responses"}
                </Button>
                {rsmOptimizeError !== null ? (
                  <p className="mt-1 text-xs text-[var(--color-destructive-foreground)]">
                    {rsmOptimizeError}
                  </p>
                ) : null}
                {rsmOptimizeResult !== null ? (
                  <div className="mt-3 space-y-3">
                    <div className="rounded-md border border-[var(--color-border)] p-3">
                      <p className="text-sm font-medium">
                        combined desirability{" "}
                        {rsmOptimizeResult.candidate.combined_desirability.toFixed(
                          6,
                        )}
                      </p>
                      <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                        {Object.entries(rsmOptimizeResult.candidate.x_actual)
                          .map(([n, v]) => `${n}=${v.toFixed(2)}`)
                          .join(" · ")}
                      </p>
                      <div className="mt-2 max-h-32 overflow-y-auto rounded-md border border-[var(--color-border)]">
                        <table className="w-full text-xs">
                          <thead className="sticky top-0 bg-[var(--color-muted)] text-left">
                            <tr>
                              <th className="px-2 py-1 font-medium">response</th>
                              <th className="px-2 py-1 font-medium">goal</th>
                              <th className="px-2 py-1 font-medium">prediction</th>
                              <th className="px-2 py-1 font-medium">d</th>
                              <th className="px-2 py-1 font-medium">bounds</th>
                            </tr>
                          </thead>
                          <tbody>
                            {Object.entries(
                              rsmOptimizeResult.candidate.responses,
                            ).map(([r, block]) => (
                              <tr
                                key={r}
                                className="border-t border-[var(--color-border)]"
                              >
                                <td className="px-2 py-1">{r}</td>
                                <td className="px-2 py-1">{block.goal}</td>
                                <td className="px-2 py-1 font-mono">
                                  {block.prediction.toFixed(3)}
                                </td>
                                <td className="px-2 py-1 font-mono">
                                  {block.individual_desirability.toFixed(4)}
                                </td>
                                <td className="px-2 py-1 text-xs text-[var(--color-muted-foreground)]">
                                  {Object.entries(block.bounds)
                                    .map(([k, v]) => `${k}=${v}`)
                                    .join(", ")}{" "}
                                  ({block.bounds_source})
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                        sensitivity:{" "}
                        {rsmOptimizeResult.sensitivity
                          .map(
                            (s) =>
                              `${s.factor}: ΔD ${s.low.delta.toFixed(4)} / ${s.high.delta.toFixed(4)}`,
                          )
                          .join(" · ")}
                      </p>
                    </div>
                    <div className="max-h-48 overflow-y-auto rounded-md border border-[var(--color-border)]">
                      <table className="w-full text-xs">
                        <thead className="sticky top-0 bg-[var(--color-muted)] text-left">
                          <tr>
                            <th className="px-2 py-1 font-medium">alternative</th>
                            <th className="px-2 py-1 font-medium">D</th>
                            <th className="px-2 py-1 font-medium">settings</th>
                            <th className="px-2 py-1 font-medium">predictions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rsmOptimizeResult.pareto_alternatives.map((a, i) => (
                            <tr
                              key={`${a.kind}-${a.response}-${i}`}
                              className="border-t border-[var(--color-border)]"
                            >
                              <td className="px-2 py-1">
                                {a.kind} · {a.response}
                              </td>
                              <td className="px-2 py-1 font-mono">
                                {a.combined_desirability !== null
                                  ? a.combined_desirability.toFixed(4)
                                  : "—"}
                              </td>
                              <td className="px-2 py-1 font-mono">
                                {Object.values(a.x_actual)
                                  .map((v) => v.toFixed(2))
                                  .join(" / ")}
                              </td>
                              <td className="px-2 py-1 font-mono">
                                {Object.entries(a.predictions)
                                  .map(([r, v]) => `${r}: ${v.toFixed(2)}`)
                                  .join(" · ")}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <ul className="list-disc pl-4 text-xs text-[var(--color-muted-foreground)]">
                      <li>{rsmOptimizeResult.pareto_note}</li>
                      <li>{rsmOptimizeResult.region_note}</li>
                      <li>{rsmOptimizeResult.bounds_source_note}</li>
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
      </StageHeader>

      <StageHeader
        index={22}
        title="Export"
        hint="a registered table artifact + a digest-verified download"
        icon={<ArrowDownToLine aria-hidden className="h-4 w-4" />}
      >
        <Card>
          <CardContent>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                format
                <select
                  value={exportFormat}
                  onChange={(event) => setExportFormat(event.target.value as typeof exportFormat)}
                  className="mt-1 w-28 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                >
                  <option value="csv">CSV</option>
                  <option value="tsv">TSV</option>
                  <option value="xlsx">XLSX</option>
                </select>
              </label>
              <Button size="sm" disabled={predictResult === null || exportBusy} onClick={() => void handleExport()}>
                {exportBusy ? "Exporting…" : "Export the predictions"}
              </Button>
              {exportArtifact !== null ? (
                <Button size="sm" variant="outline" onClick={() => void handleDownload()}>
                  <ArrowDownToLine aria-hidden className="h-4 w-4" />
                  Download {exportArtifact.filename}
                </Button>
              ) : null}
            </div>
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              Exports the LAST predictions block from Evaluate — the
              prediction column plus one probability column per class —
              as a real registered table artifact (POST
              /api/v1/visualization/table), then downloads it through
              the token-header lane with the served digest verified.
            </p>
            {exportError !== null ? <div className="mt-3"><ErrorBanner message={exportError} /></div> : null}
            {exportArtifact !== null ? (
              <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                artifact {exportArtifact.artifact_id} ·{" "}
                {exportArtifact.size_bytes} bytes · sha256{" "}
                {exportArtifact.sha256.slice(0, 16)}… — the download
                rides the token-header lane and verifies the served
                digest.
              </p>
            ) : null}
            {digestStatus !== null ? (
              <p className="mt-2 text-xs font-medium text-[var(--color-foreground)]">{digestStatus}</p>
            ) : null}
          </CardContent>
        </Card>
      </StageHeader>

      {/* part18 §4.3 + §4.5 — the Unsupervised Learning section (the
        clustering families + Isolation Forest) and part18 §6 — the
        EXPERIMENTAL reinforcement-learning section, both over the REAL
        backend through the generated-contract clients. */}
      <UnsupervisedLearningLane selected={selected} />
      <ReinforceLane />

      {/* part25 Phase 13 — the statistical distributions lane (the
        nine scipy-backed families over /api/v1/distributions): the
        density/mass + CDF evaluation, the PPF quantiles, the seeded
        sampling with its goodness-of-fit diagnostics. */}
      <DistributionsLane />

      {/* part25 Phase 14 — the auditable cleaning pipeline + the
        survey sampling designs over /api/v1/cleaning and
        /api/v1/sampling: the op chain with preview/apply/undo and
        per-row reasons, the fit-frame leakage discipline, the
        derived-dataset registry, and the probability vs
        non-probability draws with the honest statements. */}
      <CleaningSamplingLane />

      {/* part25 Phase 15 — the algorithm taxonomy over
        /api/v1/algorithms: the categorised model cards with the
        engine audit (native / external / reference). */}
      <AlgorithmCatalogLane />

      {/* part25 Phase 3 (the r426 connect-up) — the leakage-safe
        Top-K feature-selection lane over /api/v1/ml/feature-selection:
        supervised methods select INSIDE each CV fold; unsupervised
        methods never claim predictive relevance. */}
      <FeatureSelectionLane selected={selected} />

      {/* the r426 connect-up — the AD-method catalog lane over
        /api/v1/applicability-domain/catalog: the four analyze lanes'
        live registry answer (engines, defaults, result columns) the
        AD cards' hardcoded pickers are checked against. */}
      <AdCatalogLane />
    </div>
  );
}

/** Feature chips — the training matrix's own column list. */
function FeatureChips({
  title,
  columns,
}: {
  title: string;
  columns: readonly string[];
}) {
  return (
    <div className="mt-3">
      <p className="text-xs font-semibold text-[var(--color-foreground)]">
        {title} ({columns.length})
      </p>
      <div className="mt-2 flex flex-wrap gap-1">
        {columns.length === 0 ? (
          <span className="text-[11px] text-[var(--color-muted-foreground)]">none</span>
        ) : (
          columns.slice(0, 24).map((name) => (
            <span
              key={name}
              className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]"
            >
              {name}
            </span>
          ))
        )}
        {columns.length > 24 ? (
          <span className="text-[10px] text-[var(--color-muted-foreground)]">
            +{columns.length - 24} more
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** The trained model card — the train job's relayed result view. */
function TrainedModelCard({ model }: { model: TrainedModelView }) {
  return (
    <div className="mt-4 rounded-lg border border-[var(--color-border)] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-[var(--color-foreground)]">{model.name}</span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          {model.task}
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          {model.model_id}
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          {model.n_train_rows} train rows
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          fit {model.fit_seconds.toFixed(2)} s
        </span>
      </div>
      {model.cv_scores !== null && model.cv_scores.length > 0 ? (
        <div className="mt-3 overflow-hidden rounded-lg border border-[var(--color-border)]">
          <table className="w-full border-collapse text-[11px]">
            <thead className="bg-[var(--color-muted)]">
              <tr>
                <th scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold text-[var(--color-foreground)]">fold</th>
                {model.cv_scores?.map((_, i) => (
                  <th key={i} scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold text-[var(--color-foreground)]">{i}</th>
                ))}
                <th scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold text-[var(--color-foreground)]">mean ± std</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-[var(--color-border)] bg-[var(--color-card)]">
                <td className="whitespace-nowrap px-2 py-1 font-medium text-[var(--color-foreground)]">score</td>
                {model.cv_scores?.map((score, i) => (
                  <td key={i} className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{score.toFixed(4)}</td>
                ))}
                <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">
                  {model.cv_mean === null ? "—" : model.cv_mean.toFixed(4)} ±{" "}
                  {model.cv_std === null ? "—" : model.cv_std.toFixed(4)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
          No CV scores in this view — the registry entry carries no
          cross-validation summary (they show as — in Compare).
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-1">
        {Object.entries(model.best_params).map(([key, value]) => (
          <span key={key} className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]">
            {key}: {formatValue(value)}
          </span>
        ))}
      </div>
      <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
        The authoritative REST result of the train job, parsed at
        runtime — the fitted estimator itself stays server-side in the
        session model store.
      </p>
    </div>
  );
}

/**
 * part23 §5.3 — one customdata slot as a number-or-null (a missing
 * value stays missing, never a fabricated 0).
 */
function asNumberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : null;
}

/**
 * part23 §5.2/§5.3 — the residual sample's per-point inspection
 * payload: the test-row index (the block carries no row names, so the
 * index is the honest identity), the actual, the predicted and the
 * residual from the response's own aligned arrays.
 */
function buildMrResidualCustomdata(
  block: MultiresponseResidualBlock,
): readonly (readonly unknown[])[] {
  return block.actual.map((value, i) => [
    i,
    value,
    block.predicted[i] ?? null,
    block.residual[i] ?? null,
  ]);
}

/**
 * part23 §5.2 — the target-correlation matrix as a REAL heatmap (the
 * shape view; the table beside it stays the precise/accessible view —
 * the defect was the text table as the chart's SUBSTITUTE). Both axes
 * are target names, the diverging scale is pinned to the correlation
 * range [-1, 1] on the app's own chart tokens, and a cell click rides
 * the heatmap [row, col] pointNumber pair through the §5.3 contract:
 * the panel names the REAL target pair and its Pearson r, never a
 * plot coordinate. A new matrix clears the selection.
 */
function MrCorrelationHeatmap({
  matrix,
}: {
  matrix: MultiresponseTrainResponse["target_correlation_matrix"];
}) {
  const [cell, setCell] = useState<{
    readonly row: number;
    readonly col: number;
  } | null>(null);
  const { traces, targets } = useMemo(() => {
    const names = Object.keys(matrix);
    return {
      targets: names,
      traces: [
        {
          type: "heatmap",
          z: names.map((row) =>
            names.map((col) => matrix[row]?.[col] ?? null),
          ),
          x: names,
          y: names,
          hovertemplate: "target %{y} × %{x}: r = %{z}<extra></extra>",
          colorscale: [
            [0, "var(--chart-3)"],
            [0.5, "rgba(127, 127, 127, 0.10)"],
            [1, "var(--chart-1)"],
          ],
          zmin: -1,
          zmax: 1,
          colorbar: { title: { text: "r", side: "right" } },
        },
      ] as readonly PlotTrace[],
    };
  }, [matrix]);
  // §5.3 — no stale cell selection across a new matrix
  useEffect(() => {
    setCell(null);
  }, [matrix]);
  // a cell click maps the heatmap [row, col] pair through the target
  // names; an out-of-range pair is ignored
  const handlePointSelect = (point: PlotPoint): void => {
    const pair = point.pointNumber;
    if (!Array.isArray(pair) || pair.length !== 2) return;
    const [row, col] = pair;
    if (
      typeof row !== "number" ||
      typeof col !== "number" ||
      !Number.isInteger(row) ||
      !Number.isInteger(col) ||
      row < 0 ||
      col < 0 ||
      row >= targets.length ||
      col >= targets.length
    ) {
      return;
    }
    setCell({ row, col });
  };
  const detail = useMemo(() => {
    if (cell === null) return null;
    const rowName = targets[cell.row];
    const colName = targets[cell.col];
    // a stale cell against a shrunken target set renders no panel
    // rather than a wrong pair
    if (rowName === undefined || colName === undefined) return null;
    const value = matrix[rowName]?.[colName] ?? null;
    return {
      rowName,
      colName,
      text:
        value === null
          ? `target ${rowName} × target ${colName}: r = null`
          : `target ${rowName} × target ${colName}: r = ${value.toFixed(2)}`,
    };
  }, [cell, targets, matrix]);
  return (
    <div className="mt-2">
      <PlotlyFigure
        data={traces}
        height={280}
        ariaLabel={`the target correlation heatmap over ${targets.length} targets`}
        emptyHint="No targets to correlate yet — run the train to chart the real matrix."
        layout={{
          xaxis: { title: { text: "target" }, constrain: "domain" },
          yaxis: { autorange: "reversed" },
          margin: { l: 64, r: 12, t: 8, b: 48 },
        }}
        onPointSelect={handlePointSelect}
      />
      {detail !== null ? (
        <div
          className="mt-2 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] p-3"
          aria-live="polite"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--color-foreground)]">
              {detail.text}
            </p>
            <Button size="sm" variant="outline" onClick={() => setCell(null)}>
              Clear
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * part23 §5.2 — the drift verdicts as a REAL horizontal bar chart
 * (worst PSI at the top — plotly draws y categories bottom-up, so the
 * ascending sort lands the biggest bar first). The marker color rides
 * the verdict on the app's own chart tokens, and the whole row (KS
 * statistic, KS p-value, verdict) rides customdata so the §5.3 hover
 * names the engine's own numbers, never just the bar length. A null
 * KS statistic/p-value is shown as — (missing stays missing).
 */
function buildDriftPsiTraces(
  features: readonly DriftFeatureRow[],
): readonly PlotTrace[] {
  const ordered = [...features].sort((a, b) => a.psi - b.psi);
  return [
    {
      type: "bar",
      orientation: "h",
      name: "psi",
      x: ordered.map((row) => row.psi),
      y: ordered.map((row) => row.feature),
      customdata: ordered.map((row) => [
        row.feature,
        row.psi,
        row.ks_statistic ?? "—",
        row.ks_pvalue ?? "—",
        row.verdict,
      ]),
      hovertemplate:
        "%{customdata[0]}<br>psi %{x:.4g}" +
        "<br>ks %{customdata[2]} · ks p %{customdata[3]}" +
        "<br>verdict %{customdata[4]}<extra></extra>",
      marker: {
        color: ordered.map((row) =>
          row.verdict === "shifted"
            ? "var(--chart-3)"
            : row.verdict === "moderate"
              ? "var(--chart-2)"
              : "var(--chart-1)",
        ),
      },
    },
  ];
}

/**
 * part23 §5.2 — the split-conformal interval rows as a REAL interval
 * plot: the prediction as markers over the test-row index with the
 * lower/upper bounds as dashed reference lines (interactive: false —
 * a bound is decoration, never a sample point). The bounds and the
 * prediction ride customdata so the §5.3 hover names the whole row.
 */
function buildConformalIntervalTraces(
  intervals: readonly ConformalIntervalRow[],
): readonly PlotTrace[] {
  const xs = intervals.map((_, i) => i);
  const bounds = {
    type: "scatter",
    mode: "lines",
    x: xs,
    interactive: false,
    line: { color: "var(--chart-4)", width: 1.5, dash: "dot" },
  };
  return [
    {
      type: "scatter",
      mode: "markers",
      name: "prediction",
      x: xs,
      y: intervals.map((row) => row.prediction),
      customdata: intervals.map((row, i) => [
        i,
        row.lower,
        row.prediction,
        row.upper,
      ]),
      hovertemplate:
        "test[%{customdata[0]}]" +
        "<br>prediction %{customdata[2]:.4g}" +
        "<br>interval [%{customdata[1]:.4g}, %{customdata[3]:.4g}]<extra></extra>",
      marker: { color: "var(--chart-1)", size: 7 },
    },
    { ...bounds, name: "lower bound", y: intervals.map((row) => row.lower) },
    { ...bounds, name: "upper bound", y: intervals.map((row) => row.upper) },
  ];
}

/**
 * §24.2.B — the query-distance scatter: every query compound by its
 * kNN distance (x) against the predicted value (y), in-domain and
 * out-of-domain as distinct categories, with the analysis&apos;s own
 * distance threshold drawn as the reference line. §24.2.C rides the
 * same frame when the bootstrap uncertainty ran: the prediction_sd
 * values with their threshold.
 *
 * part23 §5.3 — interactive point inspection: the customdata carries
 * the compound&apos;s stable identity (name, verdicts, kNN distance,
 * predicted value, prediction sd), so a click on EITHER chart opens
 * the compound detail panel under the section — never a plot
 * coordinate. A new frame clears the selection.
 */
interface AdPointDetail {
  readonly name: string;
  readonly verdict: string;
  readonly knn: number | null;
  readonly predicted: number | null;
  readonly sd: number | null;
}

function ADQueryScatter({
  analysis,
}: {
  analysis: ADAnalyzeResult["analysis"];
}) {
  const frame = analysis.frame;
  const [detail, setDetail] = useState<AdPointDetail | null>(null);
  const hasUncertainty = frame.some(
    (row) => row.prediction_sd !== null && row.knn_distance !== null,
  );
  // §5.3 — no stale selection across a new analysis frame
  useEffect(() => {
    setDetail(null);
  }, [frame]);
  // §5.3 — a click maps the point's own customdata (the compound's
  // stable identity) into the compound detail panel
  const handlePointSelect = useCallback((point: PlotPoint): void => {
    const data = point.customdata;
    if (!Array.isArray(data) || data.length < 7) return;
    const [name, verdict, , , knn, predicted, sd] = data;
    if (typeof name !== "string") return;
    setDetail({
      name,
      verdict: String(verdict),
      knn: asNumberOrNull(knn),
      predicted: asNumberOrNull(predicted),
      sd: asNumberOrNull(sd),
    });
  }, []);
  const domainTraces = useMemo<readonly PlotTrace[]>(() => {
    const inside = frame.filter((row) => row.inside_ad === true);
    const outside = frame.filter((row) => row.inside_ad !== true);
    const point = (row: ADFrameRow): readonly unknown[] => [
      row.name,
      row.inside_ad === true ? "in-domain" : "out-of-domain",
      row.low_uncertainty === null
        ? "—"
        : row.low_uncertainty === true
          ? "low uncertainty"
          : "high uncertainty",
      row.reliable === null ? "—" : row.reliable === true ? "reliable" : "not reliable",
      row.knn_distance,
      row.predicted,
      row.prediction_sd,
    ];
    return [
      {
        type: "scatter",
        mode: "markers",
        name: "in-domain",
        x: inside.map((row) => row.knn_distance),
        y: inside.map((row) => row.predicted),
        customdata: inside.map(point),
        hovertemplate:
          "%{customdata[0]}<br>kNN distance %{x:.4g}" +
          "<br>predicted %{y:.4g}<br>%{customdata[1]} · %{customdata[2]}" +
          "<br>%{customdata[3]}<extra></extra>",
        marker: { color: "var(--chart-1)", size: 7, opacity: 0.85 },
      },
      {
        type: "scatter",
        mode: "markers",
        name: "out-of-domain",
        x: outside.map((row) => row.knn_distance),
        y: outside.map((row) => row.predicted),
        customdata: outside.map(point),
        hovertemplate:
          "%{customdata[0]}<br>kNN distance %{x:.4g}" +
          "<br>predicted %{y:.4g}<br>%{customdata[1]} · %{customdata[2]}" +
          "<br>%{customdata[3]}<extra></extra>",
        marker: { color: "var(--chart-3)", size: 7, opacity: 0.85 },
      },
    ];
  }, [frame]);
  const domainLayout = useMemo(
    () => ({
      xaxis: { title: { text: "kNN distance to the training domain" } },
      yaxis: { title: { text: "predicted value" } },
      shapes: [
        {
          type: "line",
          x0: analysis.distance_threshold,
          x1: analysis.distance_threshold,
          y0: 0,
          y1: 1,
          yref: "paper",
          line: { color: "var(--chart-3)", width: 1, dash: "dash" },
        },
      ],
      annotations: [
        {
          x: analysis.distance_threshold,
          y: 1,
          yref: "paper",
          text: "distance threshold",
          showarrow: false,
          yanchor: "bottom",
          font: { size: 10 },
        },
      ],
      margin: { l: 56, r: 12, t: 8, b: 40 },
    }),
    [analysis.distance_threshold],
  );

  const sdTraces = useMemo<readonly PlotTrace[]>(() => {
    const rows = frame.filter(
      (row) => row.prediction_sd !== null && row.knn_distance !== null,
    );
    const sdPoint = (row: ADFrameRow): readonly unknown[] => [
      row.name,
      row.inside_ad === true ? "in-domain" : "out-of-domain",
      row.low_uncertainty === null
        ? "—"
        : row.low_uncertainty === true
          ? "low uncertainty"
          : "high uncertainty",
      row.reliable === null ? "—" : row.reliable === true ? "reliable" : "not reliable",
      row.knn_distance,
      row.predicted,
      row.prediction_sd,
    ];
    return [
      {
        type: "scatter",
        mode: "markers",
        name: "prediction sd",
        x: rows.map((row) => row.knn_distance),
        y: rows.map((row) => row.prediction_sd),
        customdata: rows.map(sdPoint),
        hovertemplate:
          "%{customdata[0]}<br>kNN distance %{x:.4g}" +
          "<br>prediction sd %{y:.4g}<extra></extra>",
        marker: { color: "var(--chart-2)", size: 7, opacity: 0.85 },
      },
    ];
  }, [frame]);
  const sdLayout = useMemo(
    () => ({
      xaxis: { title: { text: "kNN distance to the training domain" } },
      yaxis: { title: { text: "prediction sd (bootstrap)" } },
      shapes:
        analysis.uncertainty_threshold === null
          ? []
          : [
              {
                type: "line",
                x0: 0,
                x1: 1,
                xref: "paper",
                y0: analysis.uncertainty_threshold,
                y1: analysis.uncertainty_threshold,
                line: { color: "var(--chart-3)", width: 1, dash: "dash" },
              },
            ],
      annotations:
        analysis.uncertainty_threshold === null
          ? []
          : [
              {
                x: 1,
                xref: "paper",
                y: analysis.uncertainty_threshold,
                text: "uncertainty threshold",
                showarrow: false,
                xanchor: "right",
                yanchor: "bottom",
                font: { size: 10 },
              },
            ],
      margin: { l: 56, r: 12, t: 8, b: 40 },
    }),
    [analysis.uncertainty_threshold],
  );

  if (frame.length === 0) {
    return null;
  }
  return (
    <div className="mt-3">
      <p className="mb-2 text-xs font-medium text-[var(--color-foreground)]">
        Query-distance view (Plotly) — the §24.2.B scatter
        {hasUncertainty ? " with the §24.2.C uncertainty panel" : ""}
      </p>
      <PlotlyFigure
        data={domainTraces}
        layout={domainLayout}
        height={260}
        ariaLabel="the query compounds by kNN distance versus predicted value, in-domain and out-of-domain with the distance threshold"
        onPointSelect={handlePointSelect}
      />
      {hasUncertainty ? (
        <div className="mt-3">
          <p className="mb-2 text-xs font-medium text-[var(--color-foreground)]">
            Prediction uncertainty (bootstrap sd) with the threshold
          </p>
          <PlotlyFigure
            data={sdTraces}
            layout={sdLayout}
            height={220}
            ariaLabel="the bootstrap prediction standard deviation by kNN distance with the uncertainty threshold"
            onPointSelect={handlePointSelect}
          />
        </div>
      ) : null}
      {detail !== null ? (
        <div
          className="mt-2 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] p-3"
          aria-live="polite"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--color-foreground)]">
              {`${detail.name} · ${detail.verdict} · kNN distance ${formatValue(detail.knn)} · predicted ${formatValue(detail.predicted)} · prediction sd ${formatValue(detail.sd)}`}
            </p>
            <Button size="sm" variant="outline" onClick={() => setDetail(null)}>
              Clear
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * §22.2's feature-importance form — the mean |SHAP| ranking as the
 * real horizontal Plotly bar chart over the top-ranked features (the
 * table below stays the full inventory; the chart is the visual over
 * the head of the same ranking, never a different number).
 */
function ShapRankingBar({
  ranking,
}: {
  ranking: readonly { readonly feature: string; readonly mean_abs_shap: number }[];
}) {
  const rows = ranking.slice(0, 12);
  const traces = useMemo<readonly PlotTrace[]>(
    () => [
      {
        type: "bar",
        orientation: "h",
        x: rows.map((row) => row.mean_abs_shap),
        y: rows.map((row) => row.feature),
        customdata: rows.map((row) => [row.feature]),
        hovertemplate:
          "%{customdata[0]}<br>mean |SHAP| %{x:.4g}<extra></extra>",
        marker: { color: "var(--chart-1)", opacity: 0.9 },
        showlegend: false,
      },
    ],
    [rows],
  );
  const layout = useMemo(
    () => ({
      xaxis: { title: { text: "mean |SHAP|" } },
      yaxis: { autorange: "reversed", tickfont: { size: 10 } },
      margin: { l: 120, r: 12, t: 8, b: 40 },
    }),
    [],
  );
  if (rows.length === 0) {
    return null;
  }
  const height = Math.max(180, rows.length * 22 + 60);
  return (
    <div className="mt-3">
      <p className="mb-2 text-xs font-medium text-[var(--color-foreground)]">
        Mean |SHAP| ranking (Plotly) — top {rows.length} of{" "}
        {ranking.length} features
      </p>
      <PlotlyFigure
        data={traces}
        layout={layout}
        height={height}
        ariaLabel={`the mean absolute SHAP value bar chart over the top ${rows.length} of ${ranking.length} ranked features`}
      />
    </div>
  );
}

/** The AD analysis result card — every key as it arrived. */
function ADResultCard({
  result,
  artifactStatus,
  onDownload,
}: {
  result: ADAnalyzeResult;
  artifactStatus: string | null;
  onDownload: () => void;
}) {
  const analysis = result.analysis;
  const ratio =
    analysis.n_test > 0 ? analysis.inside_ad / analysis.n_test : null;
  return (
    <div className="mt-4 rounded-lg border border-[var(--color-border)] p-4">
      <div className="flex flex-wrap gap-2">
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          inside_ad: {analysis.inside_ad}/{analysis.n_test}
          {ratio !== null ? ` (${(ratio * 100).toFixed(1)}%)` : ""}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          distance_threshold: {analysis.distance_threshold.toFixed(4)}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          k: {analysis.k} · percentile: {analysis.percentile}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          n_train: {analysis.n_train}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          n_models: {analysis.n_models ?? "skipped"}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          uncertainty_threshold:{" "}
          {analysis.uncertainty_threshold === null ? "—" : analysis.uncertainty_threshold.toFixed(4)}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          low_uncertainty: {analysis.low_uncertainty ?? "—"}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          reliable: {analysis.reliable ?? "—"}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          uncertainty_kind: {analysis.uncertainty_kind ?? "skipped"}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          fit_seconds: {analysis.fit_seconds.toFixed(2)}
        </span>
      </div>
      <ADQueryScatter analysis={analysis} />
      {analysis.frame.length > 0 ? (
        <div className="mt-3 overflow-hidden rounded-lg border border-[var(--color-border)]">
          <div className="max-h-64 overflow-auto">
            <table className="w-full border-collapse text-[11px]">
              <thead className="sticky top-0 bg-[var(--color-muted)]">
                <tr>
                  {["name", "predicted", "prediction_sd", "knn_distance", "inside_ad", "low_uncertainty", "reliable"].map((header) => (
                    <th key={header} scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold text-[var(--color-foreground)]">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {analysis.frame.slice(0, 20).map((row) => (
                  <tr key={row.name} className="border-t border-[var(--color-border)] bg-[var(--color-card)]">
                    <td className="whitespace-nowrap px-2 py-1 font-medium text-[var(--color-foreground)]">{row.name}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{formatValue(row.predicted)}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{formatValue(row.prediction_sd)}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{formatValue(row.knn_distance)}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{formatValue(row.inside_ad)}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{formatValue(row.low_uncertainty)}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{formatValue(row.reliable)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-[11px] text-[var(--color-muted-foreground)]">
            20 of {analysis.n_test} query rows shown — the analysis
            dict&apos;s counts above summarize the full query set.
          </p>
        </div>
      ) : null}
      {result.artifact !== null ? (
        <div className="mt-3">
          <p className="text-xs text-[var(--color-muted-foreground)]">
            figure artifact registered: {result.artifact.filename} (
            {result.artifact.size_bytes} bytes · sha256{" "}
            {result.artifact.sha256.slice(0, 16)}…) — the real
            plot_applicability_domain rendering.
          </p>
          <Button size="sm" variant="outline" className="mt-2" onClick={onDownload}>
            <ArrowDownToLine aria-hidden className="h-4 w-4" />
            Download the figure
          </Button>
        </div>
      ) : null}
      {artifactStatus !== null ? (
        <p className="mt-2 text-xs font-medium text-[var(--color-foreground)]">{artifactStatus}</p>
      ) : null}
    </div>
  );
}

/**
 * The Williams result card (B-4, part12 Phase 2): the analysis chips
 * (h*, residual band, rmse, the outlier counts), the live Plotly
 * Williams scatter + query extrapolation view, the per-row training
 * table and the query verdict table, and the digest-verified
 * plot_williams figure download.
 */
function WilliamsResultCard({
  result,
  artifactStatus,
  onDownload,
}: {
  result: WilliamsResultPayload;
  artifactStatus: string | null;
  onDownload: () => void;
}) {
  const analysis = result.analysis;
  return (
    <div className="mt-4 rounded-lg border border-[var(--color-border)] p-4">
      <div className="flex flex-wrap gap-2">
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          h* = {analysis.leverage_threshold.toFixed(4)}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          residual band ±{analysis.residual_limit}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          rmse: {analysis.rmse.toFixed(4)}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          n_train: {analysis.n_train} · p: {analysis.n_features}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          inside: {analysis.train_inside}/{analysis.n_train}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          leverage outliers: {analysis.n_train_outlier_leverage}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          residual outliers: {analysis.n_train_outlier_residual}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          queries:{" "}
          {analysis.n_test === null
            ? "none (training-only)"
            : `${analysis.test_inside ?? 0}/${analysis.n_test} inside`}
        </span>
      </div>
      <WilliamsScatter analysis={analysis} />
      {analysis.frame.length > 0 ? (
        <div className="mt-3 overflow-hidden rounded-lg border border-[var(--color-border)]">
          <div className="max-h-64 overflow-auto">
            <table className="w-full border-collapse text-[11px]">
              <thead className="sticky top-0 bg-[var(--color-muted)]">
                <tr>
                  {["name", "leverage", "std_residual", "inside"].map((header) => (
                    <th key={header} scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold text-[var(--color-foreground)]">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {analysis.frame.slice(0, 20).map((row) => (
                  <tr key={row.name} className="border-t border-[var(--color-border)] bg-[var(--color-card)]">
                    <td className="whitespace-nowrap px-2 py-1 font-medium text-[var(--color-foreground)]">{row.name}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{row.leverage.toFixed(4)}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{row.std_residual.toFixed(4)}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{formatValue(row.inside)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-[11px] text-[var(--color-muted-foreground)]">
            20 of {analysis.n_train} training rows shown — the table
            scrolls; the trace identity Σh = p+1 underlies the threshold.
          </p>
        </div>
      ) : null}
      {analysis.test_frame.length > 0 ? (
        <div className="mt-3 overflow-hidden rounded-lg border border-[var(--color-border)]">
          <div className="max-h-64 overflow-auto">
            <table className="w-full border-collapse text-[11px]">
              <thead className="sticky top-0 bg-[var(--color-muted)]">
                <tr>
                  {["query row", "leverage", "inside (leverage-only)", "predicted"].map((header) => (
                    <th key={header} scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold text-[var(--color-foreground)]">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {analysis.test_frame.slice(0, 20).map((row, i) => (
                  <tr key={`query-${i}`} className="border-t border-[var(--color-border)] bg-[var(--color-card)]">
                    <td className="whitespace-nowrap px-2 py-1 font-medium text-[var(--color-foreground)]">x_test[{i}]</td>
                    <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{row.leverage.toFixed(4)}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{formatValue(row.inside)}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{row.predicted.toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-[11px] text-[var(--color-muted-foreground)]">
            The query rows carry no ground truth — the verdict is
            leverage-only (no residual axis); the predicted column is the
            model&apos;s own extrapolation-axis value.
          </p>
        </div>
      ) : null}
      {result.artifact !== null ? (
        <div className="mt-3">
          <p className="text-xs text-[var(--color-muted-foreground)]">
            figure artifact registered: {result.artifact.filename} (
            {result.artifact.size_bytes} bytes · sha256{" "}
            {result.artifact.sha256.slice(0, 16)}…) — the real
            plot_williams rendering.
          </p>
          <Button size="sm" variant="outline" className="mt-2" onClick={onDownload}>
            <ArrowDownToLine aria-hidden className="h-4 w-4" />
            Download the figure
          </Button>
        </div>
      ) : null}
      {artifactStatus !== null ? (
        <p className="mt-2 text-xs font-medium text-[var(--color-foreground)]">{artifactStatus}</p>
      ) : null}
    </div>
  );
}

/**
 * The Williams result's two live Plotly lanes: (a) the Williams
 * scatter — training leverage h(i) against standardized residual r(i),
 * the h* vertical line and the ±band; (b) the query extrapolation —
 * the query rows' leverage against the model's own predictions
 * (omitted honestly when no query rows were passed).
 *
 * part23 §5.3 — interactive point inspection: every point carries its
 * stable identity in customdata (the training rows their name, the
 * anonymous query rows their row index, plus the verdict, leverage
 * and the plotted value), so a click on EITHER chart opens the
 * compound detail panel under the grid — never a plot coordinate. A
 * new analysis clears the selection.
 */
interface WilliamsPointDetail {
  readonly label: string;
  readonly verdict: string;
  readonly leverage: number | null;
  readonly value: number | null;
  readonly valueLabel: string;
}

function WilliamsScatter({
  analysis,
}: {
  analysis: WilliamsResultPayload["analysis"];
}) {
  const frame = analysis.frame;
  const band = analysis.residual_limit;
  const hStar = analysis.leverage_threshold;
  const [detail, setDetail] = useState<WilliamsPointDetail | null>(null);
  // §5.3 — no stale selection across a new analysis
  useEffect(() => {
    setDetail(null);
  }, [analysis]);
  // §5.3 — a click maps the point's own customdata into the compound
  // detail panel (both charts share one panel)
  const handlePointSelect = useCallback((point: PlotPoint): void => {
    const data = point.customdata;
    if (!Array.isArray(data) || data.length < 5) return;
    const [label, verdict, leverage, value, valueLabel] = data;
    if (typeof label !== "string") return;
    setDetail({
      label,
      verdict: String(verdict),
      leverage: asNumberOrNull(leverage),
      value: asNumberOrNull(value),
      valueLabel: String(valueLabel),
    });
  }, []);
  const scatterTraces = useMemo<readonly PlotTrace[]>(() => {
    const inside = frame.filter((row) => row.inside === true);
    const outside = frame.filter((row) => row.inside !== true);
    const point = (row: WilliamsFrameRow): readonly unknown[] => [
      row.name,
      row.inside === true ? "inside domain" : "outside domain",
      row.leverage,
      row.std_residual,
      "std residual",
    ];
    return [
      {
        type: "scatter",
        mode: "markers",
        name: "inside domain",
        x: inside.map((row) => row.leverage),
        y: inside.map((row) => row.std_residual),
        customdata: inside.map(point),
        hovertemplate:
          "%{customdata[0]}<br>leverage h(i) %{x:.4g}" +
          "<br>std residual %{y:.4g}<br>%{customdata[1]}<extra></extra>",
        marker: { color: "var(--chart-1)", size: 7, opacity: 0.85 },
      },
      {
        type: "scatter",
        mode: "markers",
        name: "outside domain",
        x: outside.map((row) => row.leverage),
        y: outside.map((row) => row.std_residual),
        customdata: outside.map(point),
        hovertemplate:
          "%{customdata[0]}<br>leverage h(i) %{x:.4g}" +
          "<br>std residual %{y:.4g}<br>%{customdata[1]}<extra></extra>",
        marker: { color: "var(--chart-3)", size: 8, opacity: 0.9, symbol: "diamond" },
      },
    ];
  }, [frame]);
  const scatterLayout = useMemo(
    () => ({
      xaxis: { title: { text: "leverage h(i)" } },
      yaxis: { title: { text: "standardized residual" } },
      shapes: [
        {
          type: "line",
          x0: hStar,
          x1: hStar,
          y0: 0,
          y1: 1,
          yref: "paper",
          line: { color: "var(--chart-3)", width: 1, dash: "dash" },
        },
        {
          type: "line",
          x0: 0,
          x1: 1,
          xref: "paper",
          y0: band,
          y1: band,
          line: { color: "var(--chart-4)", width: 1, dash: "dot" },
        },
        {
          type: "line",
          x0: 0,
          x1: 1,
          xref: "paper",
          y0: -band,
          y1: -band,
          line: { color: "var(--chart-4)", width: 1, dash: "dot" },
        },
      ],
      annotations: [
        {
          x: hStar,
          y: 1,
          yref: "paper",
          text: `h* = ${hStar.toFixed(3)}`,
          showarrow: false,
          yanchor: "bottom",
          font: { size: 10 },
        },
      ],
      margin: { l: 56, r: 12, t: 8, b: 40 },
    }),
    [hStar, band],
  );
  const queryTraces = useMemo<readonly PlotTrace[]>(() => {
    const rows = analysis.test_frame;
    if (rows.length === 0) {
      return [];
    }
    // the query rows carry no names of their own — the row index is
    // the honest identity, and the customdata carries it with the
    // verdict, leverage and the model's own prediction
    const point = (
      row: WilliamsTestRow,
      index: number,
    ): readonly unknown[] => [
      `query row ${index}`,
      row.inside === true ? "inside domain" : "outside domain",
      row.leverage,
      row.predicted,
      "predicted",
    ];
    const indexed = rows.map((row, index) => ({ row, index }));
    const insideIndexed = indexed.filter((entry) => entry.row.inside === true);
    const outsideIndexed = indexed.filter((entry) => entry.row.inside !== true);
    const hovertemplate =
      "%{customdata[0]}<br>leverage h(i) %{x:.4g}" +
      "<br>predicted %{y:.4g}<br>%{customdata[1]}<extra></extra>";
    return [
      {
        type: "scatter",
        mode: "markers",
        name: "inside domain",
        x: insideIndexed.map((entry) => entry.row.leverage),
        y: insideIndexed.map((entry) => entry.row.predicted),
        customdata: insideIndexed.map((entry) =>
          point(entry.row, entry.index),
        ),
        hovertemplate,
        marker: { color: "var(--chart-1)", size: 8, opacity: 0.85 },
      },
      {
        type: "scatter",
        mode: "markers",
        name: "outside domain",
        x: outsideIndexed.map((entry) => entry.row.leverage),
        y: outsideIndexed.map((entry) => entry.row.predicted),
        customdata: outsideIndexed.map((entry) =>
          point(entry.row, entry.index),
        ),
        hovertemplate,
        marker: { color: "var(--chart-3)", size: 10, opacity: 0.9, symbol: "diamond" },
      },
    ];
  }, [analysis.test_frame]);
  const queryLayout = useMemo(
    () => ({
      xaxis: { title: { text: "leverage h(i) — query compounds" } },
      yaxis: { title: { text: "predicted value" } },
      shapes: [
        {
          type: "line",
          x0: hStar,
          x1: hStar,
          y0: 0,
          y1: 1,
          yref: "paper",
          line: { color: "var(--chart-3)", width: 1, dash: "dash" },
        },
      ],
      annotations: [
        {
          x: hStar,
          y: 1,
          yref: "paper",
          text: `h* = ${hStar.toFixed(3)}`,
          showarrow: false,
          yanchor: "bottom",
          font: { size: 10 },
        },
      ],
      margin: { l: 56, r: 12, t: 8, b: 40 },
    }),
    [hStar],
  );
  return (
    <div>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <div>
          <p className="mb-1 text-xs font-medium text-[var(--color-foreground)]">
            (a) Williams plot — h(i) vs standardized residual
          </p>
          <PlotlyFigure
            data={scatterTraces}
            layout={scatterLayout}
            height={300}
            ariaLabel="the Williams plot: training leverage against standardized residual with the warning-leverage line and residual band"
            emptyHint="No training rows to chart."
            onPointSelect={handlePointSelect}
          />
        </div>
        <div>
          <p className="mb-1 text-xs font-medium text-[var(--color-foreground)]">
            {queryTraces.length > 0
              ? "(b) query extrapolation — leverage vs predicted"
              : "(b) no query rows — the training-only lane"}
          </p>
          {queryTraces.length > 0 ? (
            <PlotlyFigure
              data={queryTraces}
              layout={queryLayout}
              height={300}
              ariaLabel="the query extrapolation view: query compounds' leverage against the model's own predictions"
              emptyHint="No query rows to chart."
              onPointSelect={handlePointSelect}
            />
          ) : (
            <p className="rounded-md border border-dashed border-[var(--color-border)] p-3 text-xs text-[var(--color-muted-foreground)]">
              Assemble x_test in the kNN/bootstrap lane above and re-run —
              the query rows&apos; leverage-only verdicts land here.
            </p>
          )}
        </div>
      </div>
      {detail !== null ? (
        <div
          className="mt-2 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] p-3"
          aria-live="polite"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--color-foreground)]">
              {`${detail.label} · ${detail.verdict} · leverage h(i) ${formatValue(detail.leverage)} · ${detail.valueLabel} ${formatValue(detail.value)}`}
            </p>
            <Button size="sm" variant="outline" onClick={() => setDetail(null)}>
              Clear
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * The stage-12 result card: the SHAP summary's chips (model, task,
 * engine, the honest sample bound, base value), the full mean-|SHAP|
 * ranking table (bounded viewport with the full count stated), the
 * compact per-feature beeswarm preview, and the digest-verified
 * figure-artifact downloads.
 */
function ExplainResultCard({
  result,
  artifactStatuses,
  onDownload,
}: {
  result: ExplainResult;
  artifactStatuses: Record<string, string>;
  onDownload: (artifactId: string) => void;
}) {
  return (
    <div className="mt-4 rounded-lg border border-[var(--color-border)] p-4">
      <div className="flex flex-wrap gap-2">
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          engine: {result.engine}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          model: {result.model_name}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          task: {result.task}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          explained {result.n_samples} of {result.n_rows_available} rows
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          features: {result.n_features}
        </span>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          base value: {result.base_value === null ? "—" : result.base_value.toFixed(4)}
        </span>
      </div>

      <ShapRankingBar ranking={result.ranking} />

      <div className="mt-3 overflow-hidden rounded-lg border border-[var(--color-border)]">
        <div className="max-h-64 overflow-auto">
          <table className="w-full border-collapse text-[11px]">
            <thead className="sticky top-0 bg-[var(--color-muted)]">
              <tr>
                <th scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold text-[var(--color-foreground)]">
                  feature
                </th>
                <th scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold text-[var(--color-foreground)]">
                  mean |SHAP|
                </th>
              </tr>
            </thead>
            <tbody>
              {result.ranking.map((row) => (
                <tr
                  key={row.feature}
                  className="border-t border-[var(--color-border)] bg-[var(--color-card)]"
                >
                  <td className="whitespace-nowrap px-2 py-1 font-medium text-[var(--color-foreground)]">
                    {row.feature}
                  </td>
                  <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">
                    {row.mean_abs_shap.toFixed(4)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-[11px] text-[var(--color-muted-foreground)]">
          All {result.ranking.length} features ranked (descending mean
          |SHAP|) — the preview matrices below carry only the top{" "}
          {result.preview.features.length} column
          {result.preview.features.length === 1 ? "" : "s"} (the
          route&apos;s own {result.preview.max_features}-column bound).
        </p>
      </div>

      {result.preview.features.length > 0 ? (
        <ShapStrip result={result} />
      ) : null}

      {result.artifacts.length > 0 ? (
        <div className="mt-3 space-y-2">
          {result.artifacts.map((artifact) => (
            <div key={artifact.artifact_id} className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => onDownload(artifact.artifact_id)}
              >
                <ArrowDownToLine aria-hidden className="h-4 w-4" />
                Download {artifact.filename}
              </Button>
              <span className="text-[11px] text-[var(--color-muted-foreground)]">
                {artifact.size_bytes} bytes · sha256{" "}
                {artifact.sha256.slice(0, 16)}…
              </span>
              {artifactStatuses[artifact.artifact_id] !== undefined ? (
                <span className="text-[11px] font-medium text-[var(--color-foreground)]">
                  {artifactStatuses[artifact.artifact_id]}
                </span>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * The compact beeswarm preview: one strip per top feature (≤6), one
 * dot per explained sample — the x position is the sample&apos;s SHAP
 * value (normalized within the strip), the colour the feature&apos;s own
 * value on that sample (the house amber→teal ramp: teal = high,
 * amber = low). A preview only — the beeswarm artifact carries the
 * true figure.
 */
function ShapStrip({ result }: { result: ExplainResult }) {
  const rows = result.preview.features.slice(0, 6);
  const rowHeight = 26;
  const labelWidth = 96;
  const plotWidth = 100;
  return (
    <div className="mt-3">
      <svg
        role="img"
        aria-label="SHAP beeswarm preview: one dot per explained sample per top feature"
        viewBox={`0 0 100 ${rows.length * rowHeight}`}
        className="w-full"
        style={{ maxHeight: rows.length * rowHeight }}
      >
        {rows.map((feature, featureIndex) => {
          const columnIndex = result.preview.features.indexOf(feature);
          // noUncheckedIndexedAccess: every indexed read is guarded
          const column: number[] = [];
          for (const row of result.preview.values) {
            const value = row[columnIndex];
            if (value !== undefined) {
              column.push(value);
            }
          }
          const colorColumn: number[] = [];
          for (const row of result.preview.feature_values) {
            const value = row[columnIndex];
            if (value !== undefined) {
              colorColumn.push(value);
            }
          }
          let lo = Number.POSITIVE_INFINITY;
          let hi = Number.NEGATIVE_INFINITY;
          for (const value of column) {
            if (Number.isFinite(value)) {
              lo = Math.min(lo, value);
              hi = Math.max(hi, value);
            }
          }
          const span = hi - lo;
          const finiteColors = colorColumn.filter(Number.isFinite);
          const colorLo = finiteColors.length > 0
            ? Math.min(...finiteColors)
            : 0;
          const colorHi = finiteColors.length > 0
            ? Math.max(...finiteColors)
            : 0;
          const colorSpan = colorHi - colorLo;
          const y = featureIndex * rowHeight + rowHeight / 2;
          return (
            <g key={feature}>
              <text
                x={0}
                y={y + 3}
                fontSize={7}
                fill="var(--color-muted-foreground)"
              >
                {feature.length > 14 ? `${feature.slice(0, 13)}…` : feature}
              </text>
              <line
                x1={labelWidth}
                x2={96}
                y1={y}
                y2={y}
                stroke="var(--color-border)"
                strokeWidth={0.4}
              />
              {column.map((value, sampleIndex) => {
                if (!Number.isFinite(value)) {
                  return null;
                }
                const t = span > 0 ? (value - lo) / span : 0.5;
                const x = labelWidth + t * (plotWidth - 8) + 2;
                const colorValue = colorColumn[sampleIndex];
                const colorT =
                  colorSpan > 0 &&
                  colorValue !== undefined &&
                  Number.isFinite(colorValue)
                    ? (colorValue - colorLo) / colorSpan
                    : 0.5;
                // the house ramp: amber (chart-2) for low feature
                // values → teal (chart-1) for high ones
                const fill = `color-mix(in oklch, var(--color-chart-2) ${Math.round((1 - colorT) * 100)}%, var(--color-chart-1))`;
                return (
                  <circle
                    key={sampleIndex}
                    cx={x}
                    cy={y}
                    r={2.2}
                    fill={fill}
                    fillOpacity={0.85}
                  />
                );
              })}
            </g>
          );
        })}
      </svg>
      <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
        beeswarm preview: the top {rows.length} features, one dot per
        explained sample (x = the SHAP value normalized per strip;
        colour = the feature&apos;s own value, amber = low → teal =
        high). The beeswarm artifact carries the true figure.
      </p>
      {/* part25 Phase 8 — the workflow's own artifacts under the
          workflow (the ownership rule: this card, not the generic
          Visualization, owns the ml-tagged outputs) */}
      <WorkflowArtifactsCard workflow="ml" title="ML workflow artifacts" />
    </div>
  );
}

/** The r426 connect-up — the ledger drill-down's full run record:
 *  the reproducibility block, the per-node table (state, duration,
 *  artifacts, the honest error/skip carries) — the fields the ledger
 *  summary row never carries. */
function WorkflowRunDetailBlock({ run }: { run: WorkflowRunRecordView }) {
  return (
    <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/30 p-3">
      <p className="text-xs font-medium text-[var(--color-foreground)]">
        {run.workflow_name} · {run.state} · seed {run.seed} · spec digest{" "}
        <span className="font-mono">{run.spec_digest.slice(0, 16)}…</span>
      </p>
      <p className="mt-0.5 text-[11px] text-[var(--color-muted-foreground)]">
        toolkit {run.reproducibility.toolkit_version} · python{" "}
        {run.reproducibility.python} ({run.reproducibility.implementation}) ·{" "}
        {run.reproducibility.platform} · {run.started_at}
        {run.completed_at ? ` → ${run.completed_at}` : ""}
      </p>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-left text-[11px]" aria-label="The run's node records">
          <thead className="text-[var(--color-muted-foreground)]">
            <tr>
              <th scope="col" className="py-1 font-normal">node</th>
              <th scope="col" className="font-normal">step</th>
              <th scope="col" className="font-normal">state</th>
              <th scope="col" className="font-normal">duration</th>
              <th scope="col" className="font-normal">artifacts</th>
              <th scope="col" className="font-normal">error / skip</th>
            </tr>
          </thead>
          <tbody>
            {run.nodes.map((node) => (
              <tr key={node.node_id} className="border-t border-[var(--color-border)] align-top">
                <td className="py-1 font-mono">{node.node_id}</td>
                <td className="font-mono">{node.step_id}</td>
                <td className="font-mono">{node.state}</td>
                <td className="font-mono">
                  {node.duration_ms === null ? "—" : `${node.duration_ms} ms`}
                </td>
                <td className="font-mono">
                  {node.artifacts.length > 0
                    ? node.artifacts
                        .map((a) => `${a.kind}:${a.port}`)
                        .join(", ")
                    : "—"}
                </td>
                <td className="text-[var(--color-muted-foreground)]">
                  {node.error !== null ? (
                    <span className="text-red-600 dark:text-red-400">{node.error}</span>
                  ) : node.skipped_reason !== null ? (
                    node.skipped_reason
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
