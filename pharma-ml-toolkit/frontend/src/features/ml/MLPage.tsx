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
  Brain,
  ClipboardCheck,
  GitCompare,
  Info,
  Network,
  Radar,
  Sparkles,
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
import { ResultExplainabilityLane } from "@/features/ml/ResultExplainabilityLane";
import { ExplainResultCard } from "@/components/explainability/ShapResultViews";
import { RunLineage } from "@/components/runs/RunLineage";
import { ModelRegistry } from "@/components/registry/ModelRegistry";
import {
  WorkflowShell,
  type WorkflowStageDef,
} from "@/components/workflow/WorkflowShell";
import type {
  StageFigureItem,
  StageResultPayload,
  StageResultRow,
} from "@/components/workflow/StageVisualizationDownload";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useJob } from "@/hooks/useJobTracking";
import { jobsApi } from "@/services/jobs/client";
import { fmt2, fmtN, useTranslation } from "@/services/i18n";
import type { Dictionary } from "@/services/i18n";
import { api, ApiError } from "@/services/api/client";
import { getSettingsStore } from "@/services/settings/store";
import { systemApi } from "@/services/system/client";
import { boostingComputeNote } from "@/services/system/compute";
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
import { saveArtifact, saveDownloadedBlob, type SavedArtifact } from "@/services/artifacts/download";
import { EvaluationCharts, formatValue, buildEvaluationExportRows, buildPredictionExportRows } from "@/components/evaluation/EvaluationCharts";
import {
  AD_MAX_FEATURES,
  ADMET_MAX_SMILES,
  DTA_MAX_PAIRS,
  EXPLAIN_MAX_ROWS,
  mlApi,
  modelEvaluationApi,
  type AssembleXTestResult,
  MODEL_EVALUATION_CONDITIONAL_LITERALS,
  parseADAnalyzeResult,
  parseSemiSupervisedResult,
  parseSemiSupervisedEvaluation,
  parseTrainResult,
  parseWilliamsResult,
  type ADAnalyzeResult,
  type ADFrameRow,
  type AdSpaceBlock,
  type AdSpaceRequestSpec,
  type DomainBoxReport,
  type DriftResult,
  type KnnDomainResult,
  type KnnMetric,
  type ConformalClassificationResult,
  type ConformalIntervalRow,
  type ConformalRegressionResult,
  type DriftFeatureRow,
  type ModelEvaluationCatalog,
  MPO_MAX_SMILES,
  type AdmetEndpointsResponse,
  type AdmetScoreResponse,
  type AdmetScoreRow,
  type MpoConstraintRequest,
  type MpoRegistryResponse,
  type MpoScoreResponse,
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
  type WorkflowBatchItemRequest,
  type WorkflowBatchRunResponse,
  type WorkflowCompareView,
  type WorkflowRunInspectView,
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
import { FigureFamilyLane } from "@/components/charts/FigureFamilyLane";
import { PlotlyFigure,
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

type MpoConstraintDraft = {
  property: string;
  goal: "maximize" | "minimize" | "target" | "range";
  low: string;
  high: string;
  target: string;
  weight: string;
  exponent: string;
  required: boolean;
};

const MPO_DEFAULT_CONSTRAINTS: readonly MpoConstraintDraft[] = [
  {
    property: "QED",
    goal: "maximize",
    low: "0",
    high: "1",
    target: "",
    weight: "1",
    exponent: "1",
    required: false,
  },
  {
    property: "molecular_weight",
    goal: "range",
    low: "100",
    high: "500",
    target: "",
    weight: "1",
    exponent: "1",
    required: false,
  },
];

const MPO_GOAL_OPTIONS = ["maximize", "minimize", "target", "range"] as const;
const MPO_FALLBACK_PROPERTIES = [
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
type ParamSpec<K extends string, B extends object> = {
  readonly key: K;
  // (part27 Phase 6, r512-r522) the label/explanation prose rides the
  // live locale through the lane's own dictionary branch (the
  // ``mlSplitCV`` precedent): each field names its two branch keys,
  // and the render site resolves them through the lane binding. The
  // machine contract below (bounds, suggestions, defaults) stays
  // page-local exactly as it shipped.
  readonly labelKey: keyof B;
  readonly explanationKey: keyof B;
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
const RP_FIELDS: readonly ParamSpec<
  keyof RepurposingParams,
  Dictionary["mlRepurposing"]
>[] = [
  {
    key: "n_cells",
    labelKey: "nCellsLabel",
    explanationKey: "nCellsExplanation",
    suggestions: [8, 12, 24, 40],
    step: 1,
    min: 4,
    max: 40,
    integer: true,
    defaultValue: 12,
  },
  {
    key: "n_drugs",
    labelKey: "nDrugsLabel",
    explanationKey: "nDrugsExplanation",
    suggestions: [4, 8, 16, 30],
    step: 1,
    min: 3,
    max: 30,
    integer: true,
    defaultValue: 8,
  },
  {
    key: "n_features",
    labelKey: "nFeaturesLabel",
    explanationKey: "nFeaturesExplanation",
    suggestions: [4, 6, 12, 20],
    step: 1,
    min: 2,
    max: 20,
    integer: true,
    defaultValue: 6,
  },
  {
    key: "n_factors",
    labelKey: "nFactorsLabel",
    explanationKey: "nFactorsExplanation",
    suggestions: [3, 5, 10],
    step: 1,
    min: 1,
    max: 10,
    integer: true,
    defaultValue: 3,
  },
  {
    key: "lr",
    labelKey: "learningRateLabel",
    explanationKey: "learningRateExplanation",
    suggestions: [0.001, 0.01, 0.05, 0.1],
    step: 0.001,
    min: 0.001,
    max: 0.5,
    defaultValue: 0.05,
  },
  {
    key: "max_epochs",
    labelKey: "maxEpochsLabel",
    explanationKey: "maxEpochsExplanation",
    suggestions: [50, 100, 200, 500, 1000],
    step: 10,
    min: 1,
    max: 1000,
    integer: true,
    defaultValue: 200,
  },
  {
    key: "noise",
    labelKey: "noiseScaleLabel",
    explanationKey: "noiseScaleExplanation",
    suggestions: [0, 0.1, 0.3, 0.5, 1],
    step: 0.05,
    min: 0,
    max: 2,
    defaultValue: 0.3,
  },
  {
    key: "observed",
    labelKey: "observedShareLabel",
    explanationKey: "observedShareExplanation",
    suggestions: [0.3, 0.5, 0.8, 1],
    step: 0.05,
    min: 0.3,
    max: 1,
    defaultValue: 0.8,
  },
  {
    key: "seed",
    labelKey: "seedLabel",
    explanationKey: "seedExplanation",
    suggestions: [0, 42, 123, 2024],
    step: 1,
    min: 0,
    max: 2147483647,
    integer: true,
    defaultValue: 42,
  },
  {
    key: "top_k",
    labelKey: "topKPerProfileLabel",
    explanationKey: "topKPerProfileExplanation",
    suggestions: [1, 5, 10],
    step: 1,
    min: 1,
    max: 10,
    integer: true,
    defaultValue: 5,
  },
  {
    key: "profiles",
    labelKey: "profilesLabel",
    explanationKey: "profilesExplanation",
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
const DR_FIELDS: readonly ParamSpec<
  keyof DrugResponseParams,
  Dictionary["mlDrugResponse"]
>[] = [
  {
    key: "n_cells",
    labelKey: "nCellsLabel",
    explanationKey: "nCellsExplanation",
    suggestions: [8, 12, 24, 40],
    step: 1,
    min: 4,
    max: 40,
    integer: true,
    defaultValue: 12,
  },
  {
    key: "n_drugs",
    labelKey: "nDrugsLabel",
    explanationKey: "nDrugsExplanation",
    suggestions: [2, 4, 12, 30],
    step: 1,
    min: 2,
    max: 30,
    integer: true,
    defaultValue: 4,
  },
  {
    key: "n_features",
    labelKey: "nFeaturesLabel",
    explanationKey: "nFeaturesExplanation",
    suggestions: [4, 8, 12, 20],
    step: 1,
    min: 2,
    max: 20,
    integer: true,
    defaultValue: 8,
  },
  {
    key: "n_factors",
    labelKey: "nFactorsLabel",
    explanationKey: "nFactorsExplanation",
    suggestions: [3, 5, 10],
    step: 1,
    min: 1,
    max: 10,
    integer: true,
    defaultValue: 3,
  },
  {
    key: "lr",
    labelKey: "learningRateLabel",
    explanationKey: "learningRateExplanation",
    suggestions: [0.001, 0.01, 0.05, 0.1],
    step: 0.001,
    min: 0.001,
    max: 0.5,
    defaultValue: 0.1,
  },
  {
    key: "epochs",
    labelKey: "epochsLabel",
    explanationKey: "epochsExplanation",
    suggestions: [50, 100, 200, 500, 1000],
    step: 10,
    min: 1,
    max: 1000,
    integer: true,
    defaultValue: 200,
  },
  {
    key: "l2",
    labelKey: "ridgePenaltyLabel",
    explanationKey: "ridgePenaltyExplanation",
    suggestions: [0, 0.0001, 0.001, 0.01, 0.1],
    step: 0.001,
    min: 0,
    max: 1,
    defaultValue: 0.001,
  },
  {
    key: "noise",
    labelKey: "noiseScaleLabel",
    explanationKey: "noiseScaleExplanation",
    suggestions: [0, 0.05, 0.1, 0.25, 0.5],
    step: 0.01,
    min: 0,
    max: 0.5,
    defaultValue: 0.05,
  },
  {
    key: "observed",
    labelKey: "observedShareLabel",
    explanationKey: "observedShareExplanation",
    suggestions: [0.5, 0.75, 0.85, 1],
    step: 0.05,
    min: 0.5,
    max: 1,
    defaultValue: 0.85,
  },
  {
    key: "seed",
    labelKey: "seedLabel",
    explanationKey: "seedExplanation",
    suggestions: [0, 42, 123, 2024],
    step: 1,
    min: 0,
    max: 2147483647,
    integer: true,
    defaultValue: 42,
  },
  {
    key: "top_k",
    labelKey: "topKPerProfileLabel",
    explanationKey: "topKPerProfileExplanation",
    suggestions: [1, 5, 10],
    step: 1,
    min: 1,
    max: 10,
    integer: true,
    defaultValue: 5,
  },
  {
    key: "profiles",
    labelKey: "profilesLabel",
    explanationKey: "profilesExplanation",
    suggestions: [1, 3, 8],
    step: 1,
    min: 1,
    max: 8,
    integer: true,
    defaultValue: 3,
  },
  {
    key: "n_folds",
    labelKey: "cvFoldsLabel",
    explanationKey: "cvFoldsExplanation",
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
const PG_FIELDS: readonly ParamSpec<
  keyof PharmacogenomicsParams,
  Dictionary["mlPharmacogenomics"]
>[] = [
  {
    key: "seed",
    labelKey: "seedLabel",
    explanationKey: "seedExplanation",
    suggestions: [0, 42, 123, 2024],
    step: 1,
    min: 0,
    max: 2147483647,
    integer: true,
    defaultValue: 42,
  },
  {
    key: "top_k",
    labelKey: "topAssociationsLabel",
    explanationKey: "topAssociationsExplanation",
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
const MO_FIELDS: readonly ParamSpec<
  MultiobjectiveNumberKey,
  Dictionary["mlMultiobjective"]
>[] = [
  {
    key: "n_trials",
    labelKey: "trialsLabel",
    explanationKey: "trialsExplanation",
    suggestions: [10, 20, 40, 60],
    step: 1,
    min: 1,
    max: 60,
    integer: true,
    defaultValue: 20,
  },
  {
    key: "cv",
    labelKey: "cvFoldsLabel",
    explanationKey: "cvFoldsExplanation",
    suggestions: [2, 3, 5],
    step: 1,
    min: 2,
    max: 5,
    integer: true,
    defaultValue: 3,
  },
  {
    key: "seed",
    labelKey: "seedLabel",
    explanationKey: "seedExplanation",
    suggestions: [0, 42, 123, 2024],
    step: 1,
    min: 0,
    max: 2147483647,
    integer: true,
    defaultValue: 42,
  },
  {
    key: "n_weight_vectors",
    labelKey: "weightVectorsLabel",
    explanationKey: "weightVectorsExplanation",
    suggestions: [4, 8, 16, 32],
    step: 1,
    min: 2,
    max: 32,
    integer: true,
    defaultValue: 8,
  },
  {
    key: "shortlist_keep",
    labelKey: "shortlistKeepLabel",
    explanationKey: "shortlistKeepExplanation",
    suggestions: [1, 3, 5, 10],
    step: 1,
    min: 1,
    max: 10,
    integer: true,
    defaultValue: 5,
  },
  {
    key: "n_estimators_low",
    labelKey: "nEstimatorsLowLabel",
    explanationKey: "nEstimatorsLowExplanation",
    suggestions: [10, 25, 50],
    step: 1,
    integer: true,
    defaultValue: 10,
  },
  {
    key: "n_estimators_high",
    labelKey: "nEstimatorsHighLabel",
    explanationKey: "nEstimatorsHighExplanation",
    suggestions: [50, 80, 200],
    step: 1,
    integer: true,
    defaultValue: 80,
  },
  {
    key: "max_depth_low",
    labelKey: "maxDepthLowLabel",
    explanationKey: "maxDepthLowExplanation",
    suggestions: [2, 3, 5],
    step: 1,
    integer: true,
    defaultValue: 2,
  },
  {
    key: "max_depth_high",
    labelKey: "maxDepthHighLabel",
    explanationKey: "maxDepthHighExplanation",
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
 * part30 Phase 4 — the AD-space request builder: `auto` rides null
 * (the fit-time resolver at the backend: the full space within the
 * method cap, else a leakage-safe PCA projection); `subset` parses
 * the comma-separated ordered selection (trimmed, empty and duplicate
 * selections refused up front — the honest pre-flight that mirrors
 * the engine's own guards); `pca` takes the explicit component count;
 * `full` rides the identity within the cap.
 */
function adSpaceRequest(
  kind: "auto" | "full" | "subset" | "pca",
  featuresText: string,
  nComponents: number,
): AdSpaceRequestSpec | null {
  if (kind === "auto") {
    return null;
  }
  if (kind === "subset") {
    const features = featuresText
      .split(",")
      .map((name) => name.trim())
      .filter((name) => name.length > 0);
    if (features.length === 0) {
      throw new Error(
        "the subset AD space needs a non-empty ordered feature selection",
      );
    }
    const seen = new Set<string>();
    for (const name of features) {
      if (seen.has(name)) {
        throw new Error(
          `the subset selection carries a duplicate feature name: ${name}`,
        );
      }
      seen.add(name);
    }
    return { kind, features, nComponents: null };
  }
  if (kind === "pca") {
    if (!Number.isFinite(nComponents) || nComponents < 1) {
      throw new Error("n_components must be a positive integer");
    }
    return { kind, features: null, nComponents: Math.floor(nComponents) };
  }
  return { kind, features: null, nComponents: null };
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
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      className="rounded-md border border-[var(--color-destructive)] bg-[var(--color-destructive)]/10 px-3 py-2 text-sm text-[var(--color-foreground)]"
    >
      <span className="font-medium">{t.mlSelectDataset.requestFailedPrefix}</span>{" "}
      <span className="text-[var(--color-muted-foreground)]">{message}</span>
    </div>
  );
}

/** The §13 live job card: WS-driven state, progress, cancel, result relay.
 *
 * part29 Phase B (r717): the card's chrome rides the SAME localized
 * job-card keys the Datasets lane's twin card uses (t.datasetsImport
 * — trackingJob / cancelJob / progressTemplate / queuedStage, present
 * in both dictionaries since the Datasets i18n flight), and a failed
 * cancel click surfaces through the card's existing error-banner lane
 * instead of dying as an unhandled rejection (the 409 race when the
 * job finishes between render and click was silent before). */
function JobRunCard({
  jobId,
  resultLabel,
  onResult,
}: {
  jobId: string;
  resultLabel: string;
  onResult: (result: unknown) => void;
}) {
  const { t } = useTranslation();
  const strings = t.datasetsImport;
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
    return <p className="text-sm text-[var(--color-muted-foreground)]">{strings.trackingJob}</p>;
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
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void cancel().catch((error) => setRelayError(describeError(error)))
            }
          >
            {strings.cancelJob}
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
        {fmt2(strings.progressTemplate, String(view.progress), view.stage || strings.queuedStage)}
      </p>
      {view.error !== null ? (
        <p className="mt-2 text-xs text-[var(--color-destructive)]">{view.error}</p>
      ) : null}
      {relayError !== null ? <ErrorBanner message={relayError} /> : null}
    </div>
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

/**
 * part27 Phase 5 (r446) — the shared-workflow-shell migration: the
 * 29 stage lanes (the 22 numbered workflow sections + the seven
 * annex lanes) ride the generic WorkflowShell. The stage
 * ids/labels/descriptions mirror the workflows/definitions.ts
 * registry verbatim (the parity pin in definitions.test.ts fails
 * the suite if either side drifts); every domain lane, input, API
 * call and result type stays in this page exactly as it shipped —
 * the shell owns only the chrome.
 */
/** The stage rows of one prediction answer (evaluation rows first). */
function mlPredictRows(result: PredictResponse): StageResultRow[] {
  const evaluation = buildEvaluationExportRows(result);
  if (evaluation.rows.length > 0) {
    return evaluation.rows;
  }
  return buildPredictionExportRows(result).rows;
}

/** The real evaluation figures: parity scatter or confusion heatmap. */
function mlEvaluationFigures(result: PredictResponse): StageFigureItem[] {
  const evaluation = result.evaluation;
  if (evaluation === null) {
    return [];
  }
  const figures: StageFigureItem[] = [];
  const confusion = evaluation.class_metrics?.confusion;
  if (confusion !== undefined && confusion.labels.length > 0) {
    figures.push({
      id: "ml-confusion",
      label: "Confusion matrix",
      description: "Actual against predicted class counts from the evaluation block.",
      plotly: {
        data: [
          {
            type: "heatmap",
            z: confusion.matrix.map((row) => [...row]),
            x: [...confusion.labels],
            y: [...confusion.labels],
            colorscale: "Viridis",
            hovertemplate:
              "actual %{y} · predicted %{x}: %{z}<extra></extra>",
          },
        ],
        layout: {
          xaxis: { title: { text: "predicted" } },
          yaxis: { title: { text: "actual" } },
        },
      },
    });
  }
  const points = evaluation.rows
    .map((row) => ({
      actual: typeof row.actual === "number" ? row.actual : null,
      predicted: typeof row.predicted === "number" ? row.predicted : null,
    }))
    .filter(
      (p): p is { actual: number; predicted: number } =>
        p.actual !== null &&
        p.predicted !== null &&
        Number.isFinite(p.actual) &&
        Number.isFinite(p.predicted),
    );
  if (points.length > 0) {
    const values = points.flatMap((p) => [p.actual, p.predicted]);
    const min = Math.min(...values);
    const max = Math.max(...values);
    figures.push({
      id: "ml-parity",
      label: "Actual vs predicted",
      description: "One point per evaluated sample, with the identity line.",
      plotly: {
        data: [
          {
            type: "scatter",
            mode: "markers",
            name: "samples",
            x: points.map((p) => p.actual),
            y: points.map((p) => p.predicted),
            hovertemplate:
              "actual %{x:.4g} · predicted %{y:.4g}<extra></extra>",
            marker: { color: "var(--chart-1)", size: 6 },
          },
          {
            type: "scatter",
            mode: "lines",
            name: "identity",
            x: [min, max],
            y: [min, max],
            line: { color: "var(--chart-3)", width: 1, dash: "dash" },
            interactive: false,
          },
        ],
        layout: {
          xaxis: { title: { text: "actual" } },
          yaxis: { title: { text: "predicted" } },
        },
      },
    });
  }
  return figures;
}

const ML_STAGES: readonly WorkflowStageDef[] = [
  {
    id: "select-dataset",
    label: "Select Dataset",
    description: "Pick the prepared dataset — the session registry, one dataset selected.",
  },
  {
    id: "target-features",
    label: "Target & Features",
    description:
      "The read-only target and feature columns, from " +
      "the registered dataset's own loader policy.",
  },
  {
    id: "preprocess",
    label: "Preprocess",
    description:
      "The training pipeline's own imputation and scaling " +
      "— fitted inside the split, never before it.",
  },
  {
    id: "configure-split-cv",
    label: "Configure Split / CV",
    description:
      "The CV folds, hyperparameter search, workers, and " +
      "seed — the guard against optimistic metrics.",
  },
  {
    id: "select-algorithm",
    label: "Select Algorithm",
    description:
      "Pick the estimator from the registry catalog, " +
      "task-synced to the dataset's own task.",
  },
  {
    id: "configure-hyperparameters",
    label: "Configure Hyperparameters",
    description:
      "The estimator's parameter overrides as JSON — " +
      "the route's own defaults unless overridden.",
  },
  {
    id: "train",
    label: "Train",
    description:
      "Fit the model as a real managed job — live progress, " +
      "cancellation, and a lineage run record.",
  },
  {
    id: "evaluate-predictions",
    label: "Evaluate — Inspect Predictions",
    description:
      "The model's predictions over the selected dataset — the parity scatter " +
      "with per-click sample metadata and the confusion heatmap.",
  },
  {
    id: "compare",
    label: "Compare",
    description: "The session's trained models side by side, ranked by CV mean.",
  },
  {
    id: "applicability-domain",
    label: "Applicability Domain",
    description:
      "The bounded column bridge + the bootstrap ensemble " +
      "— where the model may be trusted.",
  },
  {
    id: "admet-profile",
    label: "ADMET Profile",
    description: "The vendored admet_ai registry + the physchem panel — sync, per molecule.",
  },
  {
    id: "drug-target-interaction",
    label: "Drug–Target Interaction",
    description: "DeepDTA's alphabets + the paired ECFP/AAC featurization — sync, per pair.",
  },
  {
    id: "drug-repurposing",
    label: "Drug Repurposing",
    description:
      "The CaDRReS recommender over the seeded SYNTHETIC " +
      "screen — ranked candidates, sync.",
  },
  {
    id: "drug-response",
    label: "Cancer Cell-Line Drug Response",
    description:
      "The bilinear CaDRReS-style model over the seeded SYNTHETIC " +
      "screen — sensitivity ranking + biomarkers, sync.",
  },
  {
    id: "pharmacogenomics",
    label: "Pharmacogenomics",
    description:
      "The classic GDSC ANOVA over the seeded SYNTHETIC screen — " +
      "top associations + volcano + the guarded baseline, sync.",
  },
  {
    id: "multiobjective-optimization",
    label: "Multi-objective Optimization",
    description:
      "The Pareto HPO study over the seeded SYNTHETIC frame " +
      "— front + crowding + the 2-D indicator, sync.",
  },
  {
    id: "workflow-builder",
    label: "Workflow Builder",
    description:
      "The construct/save/reproduce surface over the in-tree engines — templates, " +
      "the editable spec, validation, sync + job runs, the ledger.",
  },
  {
    id: "semi-supervised-learning",
    label: "Semi-supervised Learning",
    description:
      "The classification lane + the semi-supervised regression " +
      "lane — each refuses the other's datasets by design.",
  },
  {
    id: "explainability",
    label: "Explainability & Uncertainty",
    description: "The real SHAP lane + the AD bootstrap's uncertainty surface.",
  },
  {
    id: "multiresponse-regression",
    label: "Multi-Response Regression",
    description:
      "The generic multi-output ML lane — per-target metrics, the " +
      "masked multi-task missing lane, ordered predictions.",
  },
  {
    id: "experimental-design",
    label: "Experimental Design & Response Surface",
    description:
      "The RSM engine — design generators, the second-order " +
      "fit, contours, desirability optimisation.",
  },
  {
    id: "export",
    label: "Export",
    description: "A registered table artifact + a digest-verified download.",
  },
  {
    id: "unsupervised-learning",
    label: "Unsupervised Learning",
    description:
      "Density, mode-seeking, graph clustering and anomaly detection over the REAL " +
      "backend — no target column, degenerate outcomes reported honestly.",
  },
  {
    id: "reinforcement-learning",
    label: "Reinforcement Learning",
    description: "The EXPERIMENTAL Q-learning / SARSA lane over the real engine.",
  },
  {
    id: "distributions",
    label: "Statistical Distributions",
    description:
      "The nine scipy-backed families — density/mass + CDF evaluation, PPF quantiles, " +
      "and the seeded sampling with goodness-of-fit diagnostics.",
  },
  {
    id: "cleaning-sampling",
    label: "Data Cleaning & Sampling",
    description:
      "The auditable cleaning pipeline with preview/apply/undo and per-row reasons, " +
      "plus the survey sampling designs with their honest statements.",
  },
  {
    id: "algorithm-catalog",
    label: "Algorithm Catalog",
    description:
      "The algorithm taxonomy over the live registry — categorised model " +
      "cards with the engine audit (native / external / reference).",
  },
  {
    id: "feature-selection",
    label: "Feature Selection",
    description:
      "The leakage-safe Top-K lane — supervised methods select INSIDE each " +
      "CV fold; unsupervised methods never claim predictive relevance.",
  },
  {
    id: "ad-method-catalog",
    label: "AD Method Catalog",
    description:
      "The applicability-domain method catalog — the registry's own answer " +
      "for the four AD entry points: engines, defaults, result columns.",
  },
];

type MLStageId = "overview" | (typeof ML_STAGES)[number]["id"];

/** The global search's exact-section request (part27 Phase 5,
 *  r443; extended to this workspace at r446): { stageId, nonce }
 *  or null — the App forwards the routing pair for the
 *  shell-migrated workflows and the page consumes it once. */
export interface MLStageRequest {
  readonly stageId: string | null;
  readonly nonce: number;
}

export interface MLPageProps {
  /** The pending search request (null when none is pending). */
  readonly stageRequest?: MLStageRequest | null;
  /** Called exactly once per consumed request, so App can clear it. */
  readonly onStageRequestConsumed?: () => void;
}

export function MLPage({
  stageRequest = null,
  onStageRequestConsumed,
}: MLPageProps) {
  // (part27 Phase 6, flight 15 — the second workspace of the
  // two-workspaces directive) the ML page-body's Select Dataset lane
  // + the §6.2 orientation prose ride the live locale: the page's
  // own prose through the ``mlSelectDataset`` branch, and the
  // registry table's chrome + the selected card's profile line
  // through the shared ``datasetsInspect`` branch (the r490
  // shared-branch precedent — the DATASET REGISTRY's own
  // vocabulary, the same literals the Datasets Inspect stage
  // renders). Every machine VALUE (the names, the shapes, the
  // feature counts, the timestamps, the target/task values, the —
  // fallbacks) stays machine.
  const { t } = useTranslation();
  const mlStrings = t.mlSelectDataset;
  const registryStrings = t.datasetsInspect;
  // (part27 Phase 6, flight 16 — the first workspace of the standing
  // two-workspaces directive continuing) the ML page-body's Target &
  // Features lane rides the live locale through the
  // ``mlTargetFeatures`` branch: the empty-state pointer, the three
  // read-only chip templates + their fallback values, the
  // feature-chips title, and the loader-policy note. The chips' VALUE
  // slots (the target/task vocabulary, the n_features count, the
  // feature column names) stay machine — only the chrome localizes.
  const targetStrings = t.mlTargetFeatures;
  // (part27 Phase 6, flight 19 — the second workspace of the standing
  // two-workspaces directive continuing) the ML page-body's Preprocess
  // lane rides the live locale through the ``mlPreprocess`` branch:
  // the preprocess toggle's label and the policy note. The machine
  // tokens (preprocess, train_model) stay Latin inside the Persian
  // prose; the toggle's VALUE stays machine.
  const preprocessStrings = t.mlPreprocess;
  // (part27 Phase 6, flight 21 — the Machine Learning workspace
  // continuing, the second round of the four-rounds firing) the ML
  // page-body's Split/CV configure lane rides the live locale through
  // the ``mlSplitCV`` branch: the SuggestedValueInput labels and their
  // one-line explanations (CV folds, Random seed, Held-out size), the
  // tune toggle's label, the n_jobs policy note, the split-strategy
  // label and its none-option display, the conditional SMILES/group
  // column labels with their placeholder options, the group-required
  // note, and the closing policy note. The strategy option NAMES and
  // the n_jobs field label are backend vocabulary and stay machine
  // (page-local); every VALUE — folds, seed, fraction, strategy id —
  // stays machine.
  const splitStrings = t.mlSplitCV;
  // (part27 Phase 6, flight 23 — the Machine Learning workspace
  // continuing, the fourth round of the four-rounds firing closing) the
  // ML page-body's Select Algorithm lane rides the live locale through
  // the ``mlAlgorithm`` branch: the empty-state pointer, the task-filter
  // line with its busy suffix, the catalog table's four column headers,
  // the availability cell's vocabulary with the requires template, the
  // empty-catalog row, and the one-source-of-truth table note. Every
  // VALUE stays machine — the entry names, the task vocabulary, the
  // availability, the requires dependency names, the notes, the MEASURED
  // compute note (the host's own report, rendered verbatim, never
  // localized).
  const algorithmStrings = t.mlAlgorithm;
  // (part27 Phase 6, flights 25/29/33/37/39 — the thirty-rounds firing
  //  continuing) the ML page-body's five lanes ride the live locale
  //  through their own branches
  //  (``mlHyperparameters``/``mlTrain``/``mlEvaluate``/``mlCompare``/
  //  ``mlApplicabilityDomain``): the Configure Hyperparameters lane's
  //  field label + placeholder + policy note; the Train lane's button
  //  + busy label, the selection line's display fragments (inferred /
  //  on / off / the split suffixes — the request-key lead stays
  //  machine), the split-carve readout templates, the leakage
  //  verdicts, the carve-sizes title, and the result-relay note; the
  //  Evaluate lane's model-selector label + placeholder, the predict
  //  button + its busy label, the result line, the two table headers,
  //  the probabilities chrome, the rows-shown notes, and the
  //  empty-state pointer; the Compare lane's refresh button, the
  //  session count, the chrome column headers, the empty row, and the
  //  sort note; and the Applicability Domain stage's five analyze
  //  cards (the ensemble analyze lane, the leverage/Williams lane,
  //  the distance-only kNN lane, the domain-box check, and the drift
  //  lane). Every VALUE stays machine — the request ids/tokens
  //  (model_params, k, percentile, n_models, predict_proba, x_test,
  //  model_id, the metric option names, the kNN frame's own column
  //  names, the drift table's payload headers), the backend's own
  //  reports rendered verbatim (the drift summary's first line, the
  //  box reason, the compose-at-runtime notes, the MEASURED compute
  //  note), the JobRunCard result labels, and the plot aria/hover
  //  chrome ride page-local, never dictionary chrome.
  const hyperparamStrings = t.mlHyperparameters;
  const mlTrainStrings = t.mlTrain;
  const mlEvalStrings = t.mlEvaluate;
  const compareStrings = t.mlCompare;
  const adStrings = t.mlApplicabilityDomain;
  // (part27 Phase 6, flights 27/31/35/41/43 — the thirty-rounds firing
  //  continuing) the ML page-body's six specialist lanes ride the live
  //  locale through their own branches
  //  (``mlAdmet``/``mlDta``/``mlRepurposing``/``mlDrugResponse``/
  //  ``mlPharmacogenomics``/``mlMultiobjective``): the ADMET
  //  scorecard's intro note, registry line, SMILES label with its
  //  {0} batch cap, the Score button + its busy label, and the verdict
  //  line; the DTA lane's intro note, registry line, pairs label with
  //  its {0} pair cap, the dipeptide toggle, the Featurize button +
  //  its busy label, the matrix line with its affinity/no-affinity
  //  suffixes, the dropped-row line, and the provenance line; the
  //  repurposing, drug-response, pharmacogenomics and multiobjective
  //  lanes' intro notes, registry lines, the eleven/twelve/two/nine
  //  SuggestedValueInput field labels with their one-line explanations,
  //  the run buttons + their busy labels, the result lines with the
  //  {0}-slot machine telemetry, the table headers, and the provenance
  //  lines. Every VALUE stays machine — the SMILES/protein payloads,
  //  the screen geometries and counts, the epochs/RMSE/loss/rmse/
  //  accuracy telemetry, the objective names and trial params, the
  //  dipeptide flag, the option tokens (classification/regression,
  //  tpe/random, spread/random, the objective ids), the task/sampler/
  //  weights bare request-key labels (the n_jobs precedent), the
  //  backends' own disclaimers and percent-convention reports rendered
  //  verbatim, and the aria-labels ride page-local, never dictionary
  //  chrome.
  const admetStrings = t.mlAdmet;
  const mpoStrings = t.mlMpo;
  const dtaStrings = t.mlDta;
  const repurposingStrings = t.mlRepurposing;
  const drugResponseStrings = t.mlDrugResponse;
  const pgxStrings = t.mlPharmacogenomics;
  const mooStrings = t.mlMultiobjective;
  // (part27 Phase 6, flights 45/47/49/51/53 — the thirty-rounds firing
  //  continuing) the ML page-body's last six lanes ride the live locale
  //  through their own branches
  //  (``mlWorkflowBuilder``/``mlSemiSupervised``/``mlExplainability``/
  //  ``mlMultiresponse``/``mlExperimentalDesign``/``mlExport``): the
  //  workflow-builder's intro/registry/synthetic notes, template line +
  //  leakage suffix, the field labels with their run bounds, the
  //  validate/run/ledger buttons with their busy labels, the
  //  valid/invalid/topological lines, the run line, both tables'
  //  headers, the reproducibility line, and the ledger title; the
  //  semi-supervised twin cards' select-first notes, task-refusal
  //  notes with their {0} task slot, the option display names, the
  //  train/evaluate buttons with their busy labels, the intro notes,
  //  the held-out evaluation chrome with its metric badge labels and
  //  the negative-delta note, the regression result lines, and both
  //  audit/baseline tables' headers + captions; the explainability
  //  card's select-first note, field labels, the explain button + busy
  //  label, the model/dataset line, the intro note, and the conformal
  //  card's header, description, labels, option display names, buttons,
  //  intro note, the catalog-error/slice/result-line templates, and
  //  the interval/label-set tables' headers; the multiresponse lane's
  //  intro note, field labels + placeholders, the option display
  //  names, the train/predict/export buttons with their busy labels,
  //  the mechanism line, the meta/aggregates/residual templates, the
  //  predictions + models-list titles, and the session table's
  //  headers; the experimental-design lane's intro note, registry line,
  //  factor table headers, the option display names, the
  //  generate/fit/predict/explore/optimise buttons with their busy
  //  labels, the design/fit/ANOVA/diagnostics templates, the
  //  coefficient/goal/candidate/alternative tables' headers, the
  //  extrapolation/sensitivity/fixed-factors templates, and the
  //  desirability goals title; and the export lane's button + busy
  //  label, download template, note, and artifact line. Every VALUE
  //  stays machine — the spec/template/run payloads, the digests, node
  //  counts and node_ids, the seeds/records/factors/runs, the task
  //  tokens and method ids, the option tokens (sync/job,
  //  complete_case/per_target, rotatable/faced/custom, the goal ids),
  //  the bare request-key labels (mode, method, strategy, design,
  //  format, mask_fraction, threshold, k_best, max_iter, kernel,
  //  n_neighbors, gamma, ensemble_size, accept_quantile,
  //  holdout_fraction, cv folds, test size), the measured metric
  //  numbers, the backends' own assumptions/notes/disclaimers
  //  rendered verbatim, the HelpTerm metric names, the plot
  //  aria/hover chrome, and the JobRunCard result labels ride
  //  page-local, never dictionary chrome.
  const builderStrings = t.mlWorkflowBuilder;
  const semiStrings = t.mlSemiSupervised;
  const xaiStrings = t.mlExplainability;
  const mrsStrings = t.mlMultiresponse;
  const doeStrings = t.mlExperimentalDesign;
  const exportStrings = t.mlExport;
  const [stage, setStage] = useState<MLStageId>("overview");

  // part27 Phase 5 (r446) — the global subsection search's
  // exact-section routing: consume the pending request once (the
  // nonce lets repeated requests to the same stage re-fire), and
  // only honor stage ids the shipped registry actually contains —
  // an unknown id degrades to the Overview, never a silent
  // wrong-section jump.
  useEffect(() => {
    if (stageRequest === null) {
      return;
    }
    const requested = stageRequest.stageId;
    const known =
      requested !== null && ML_STAGES.some((s) => s.id === requested);
    setStage(known ? (requested as MLStageId) : "overview");
    onStageRequestConsumed?.();
  }, [stageRequest]);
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

  // part26 R16 — the host's measured compute-device capability (the
  // /system/compute-devices lane, fetched once): the boosting rows'
  // read-only Compute note renders from THIS report — no GPU selector
  // is offered for boosting (the train route constructs the boosting
  // estimators CPU-first), and none is faked
  const [computeNote, setComputeNote] = useState<string | null>(null);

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
  // part30 Phase 3 §3.3 — prediction-only is the DEFAULT; the fitted
  // model's own capability block (the trained view's
  // ``capabilities.predict_proba``, derived from the estimator
  // itself) gates the control — an SVR or deep-MLP regressor never
  // provokes the backend's honest 422 from the GUI again
  const [predictProba, setPredictProba] = useState(false);
  const probaCapable = selectedTrained?.capabilities?.predict_proba === true;
  const [predictBusy, setPredictBusy] = useState(false);
  const [predictError, setPredictError] = useState<string | null>(null);
  const [predictResult, setPredictResult] = useState<PredictResponse | null>(null);
  const [gpYTrue, setGpYTrue] = useState("");
  const [gpYPred, setGpYPred] = useState("");
  const [gpYSigma, setGpYSigma] = useState("");
  const [gpYLower, setGpYLower] = useState("");
  const [gpYUpper, setGpYUpper] = useState("");

  // stage 10: applicability domain
  const [adXTest, setAdXTest] = useState<readonly (readonly number[])[] | null>(null);
  const [adAssembly, setAdAssembly] = useState<{
    rows: number;
    datasetRows: number;
    skipped: number;
    truncated: boolean;
  } | null>(null);
  const [adAssemblyError, setAdAssemblyError] = useState<string | null>(null);
  // part33 Phase 4.1 — the server-side assembly provenance; non-null
  // means analyze/Williams send use_dataset_x_test=true with no x_test
  // body (the full registered dataset stays on the backend).
  const [adDatasetXTest, setAdDatasetXTest] = useState<AssembleXTestResult | null>(null);
  const [adAssembleBusy, setAdAssembleBusy] = useState(false);
  const adAssembleAbort = useRef<AbortController | null>(null);
  const [adBusy, setAdBusy] = useState(false);
  const [adK, setAdK] = useState(5);
  const [adPercentile, setAdPercentile] = useState(95);
  const [adNModels, setAdNModels] = useState(30);
  const [adUncertainty, setAdUncertainty] = useState(true);
  const [adFigure, setAdFigure] = useState(false);
  // part30 Phase 4 — the AD feature-space request: auto (the default)
  // resolves at fit time (full within the method cap, else a
  // leakage-safe PCA projection); subset takes an ordered feature
  // selection; pca takes an explicit component count. Machine-token
  // labels per the k/percentile/n_jobs precedent.
  const [adSpaceKind, setAdSpaceKind] = useState<
    "auto" | "full" | "subset" | "pca"
  >("auto");
  const [adSpaceFeatures, setAdSpaceFeatures] = useState("");
  const [adSpaceComponents, setAdSpaceComponents] = useState(20);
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

  // stage 10c (part34 Phase 5): the molecule-level MPO card — ranks a
  // SMILES batch against property constraints through ml/mpo.py
  const [mpoSmilesText, setMpoSmilesText] = useState(
    "CC(=O)Oc1ccccc1C(=O)O\nCN1C=NC2=C1C(=O)N(C)C(=O)N2C\nnot-a-smiles",
  );
  const [mpoConstraints, setMpoConstraints] = useState<
    readonly MpoConstraintDraft[]
  >(() => MPO_DEFAULT_CONSTRAINTS.map((c) => ({ ...c })));
  const [mpoError, setMpoError] = useState<string | null>(null);
  const [mpoBusy, setMpoBusy] = useState(false);
  const [mpoResult, setMpoResult] = useState<MpoScoreResponse | null>(null);
  const [mpoRegistry, setMpoRegistry] = useState<MpoRegistryResponse | null>(null);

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
  const [wfBatchSeedsText, setWfBatchSeedsText] = useState("42,43");
  const [wfBatchItemsText, setWfBatchItemsText] = useState("");
  const [wfBatch, setWfBatch] = useState<WorkflowBatchRunResponse | null>(
    null,
  );
  const [wfBatchBusy, setWfBatchBusy] = useState(false);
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
  // part34 Phase 5 — the Result Inspector + the workflow-run comparison
  const [wfInspect, setWfInspect] = useState<WorkflowRunInspectView | null>(
    null,
  );
  const [wfInspectRunId, setWfInspectRunId] = useState<string | null>(null);
  const [wfInspectBusy, setWfInspectBusy] = useState(false);
  const [wfInspectError, setWfInspectError] = useState<string | null>(null);
  const [wfCompareIds, setWfCompareIds] = useState<readonly string[]>([]);
  const [wfCompare, setWfCompare] = useState<WorkflowCompareView | null>(null);
  const [wfCompareBusy, setWfCompareBusy] = useState(false);
  const [wfCompareError, setWfCompareError] = useState<string | null>(null);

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
  // the immediate-save OUTCOME object (not a baked string) — the saved
  // line renders from the LIVE template so the locale switch follows
  // the page's discipline (the digest status beneath it stays machine
  // telemetry, verbatim across the switch)
  const [exportSaveOutcome, setExportSaveOutcome] = useState<SavedArtifact | null>(null);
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

  // part26 R16 — the measured compute capability, once on mount: the
  // read-only Compute note under the algorithm catalog (a failed
  // fetch is an honest note, never a blocked page)
  useEffect(() => {
    let cancelled = false;
    systemApi
      .computeDevices()
      .then((report) => {
        if (!cancelled) {
          setComputeNote(boostingComputeNote(report));
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setComputeNote(
            `Compute: capability report unavailable (${describeError(error)}) ` +
              "— no GPU claim is made for boosting; the estimators train " +
              "CPU-first.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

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

  // the MPO registry loads when the ADMET stage is active (a lazy
  // vocabulary line — decorative context, not a gate: the MPO card
  // renders regardless and surfaces its own score errors)
  useEffect(() => {
    if (stage !== "admet-profile" || mpoRegistry !== null) {
      return;
    }
    let cancelled = false;
    mlApi
      .mpoRegistry()
      .then((response) => {
        if (!cancelled) {
          setMpoRegistry(response);
        }
      })
      .catch(() => {
        // the registry line stays absent — never a fabricated summary
      });
    return () => {
      cancelled = true;
    };
  }, [stage, mpoRegistry]);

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
    adAssembleAbort.current?.abort();
    adAssembleAbort.current = null;
    setAdAssembleBusy(false);
    setAdXTest(null);
    setAdAssembly(null);
    setAdAssemblyError(null);
    setAdDatasetXTest(null);
    setAdResult(null);
    setAdJobId(null);
    setAdArtifactStatus(null);
    setSsResult(null);
    setSsJobId(null);
    setExportArtifact(null);
    setExportSaveOutcome(null);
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
    adAssembleAbort.current?.abort();
    adAssembleAbort.current = null;
    setAdAssembleBusy(false);
    setAdXTest(null);
    setAdAssembly(null);
    setAdAssemblyError(null);
    setAdDatasetXTest(null);
    setAdResult(null);
    setAdJobId(null);
    setAdArtifactStatus(null);
    setExportArtifact(null);
    setExportSaveOutcome(null);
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

  // part30 Phase 3 §3.3 — switching to a model that does not expose
  // predict_proba CLEARS the toggle (never a checked-but-disabled
  // control carrying a state the request would then have to drop)
  useEffect(() => {
    if (!probaCapable && predictProba) {
      setPredictProba(false);
    }
  }, [probaCapable, predictProba]);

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
          predictProba: probaCapable ? predictProba : false,
        }),
      );
    } catch (error) {
      // a model without predict_proba answers the backend's own 422
      // detail — surfaced here verbatim, no invented probabilities
      setPredictError(describeError(error));
    } finally {
      setPredictBusy(false);
    }
  }, [selectedId, selectedTrainedId, predictProba, probaCapable]);

  // stage 10: assemble x_test through the bounded column bridge
  const handleAssembleXTest = useCallback(async () => {
    if (selectedTrained === null || adAssembleBusy) {
      return;
    }
    setAdAssemblyError(null);
    setAdResult(null);
    setAdJobId(null);
    setAdArtifactStatus(null);
    setAdAssembleBusy(true);
    const controller = new AbortController();
    adAssembleAbort.current = controller;
    try {
      const datasetId = selectedTrained.dataset_id;
      const features = selectedTrained.features;
      if (features.length === 0) {
        throw new Error("the trained model's view carries no feature list");
      }
      // part33 Phase 4.1 — ONE server-side assembly request replaces the
      // per-feature browser fan-out: the backend owns the registered
      // dataframe, validates the model's exact feature order before
      // allocating, processes ALL rows (no 500-row cap) and returns a
      // bounded preview + sha256 provenance. The 50-feature cap stays a
      // METHOD-level constraint on the raw-matrix paste lane only.
      const result = await mlApi.assembleXTest({
        modelId: selectedTrained.model_id,
        datasetId,
        features,
        previewRows: 5,
        signal: controller.signal,
      });
      if (controller.signal.aborted || adAssembleAbort.current !== controller) {
        return;
      }
      setAdXTest(null);
      setAdDatasetXTest(result);
      setAdAssembly({
        rows: result.assembled_rows,
        datasetRows: result.dataset_rows,
        skipped: result.skipped_rows,
        truncated: result.truncated,
      });
    } catch (error) {
      if (controller.signal.aborted) {
        return;
      }
      setAdXTest(null);
      setAdDatasetXTest(null);
      setAdAssembly(null);
      setAdAssemblyError(describeError(error));
    } finally {
      if (adAssembleAbort.current === controller) {
        adAssembleAbort.current = null;
        setAdAssembleBusy(false);
      }
    }
  }, [selectedTrained, adAssembleBusy]);

  const handleCancelAssembleXTest = useCallback(() => {
    adAssembleAbort.current?.abort();
    adAssembleAbort.current = null;
    setAdAssembleBusy(false);
    setAdAssemblyError(null);
  }, []);

  // stage 10: the AD analyze (job mode — the route's default lane)
  const handleAnalyze = useCallback(async () => {
    if (selectedTrained === null || (adXTest === null && adDatasetXTest === null)) {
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
        xTest: adDatasetXTest !== null ? null : adXTest,
        useDatasetXTest: adDatasetXTest !== null,
        k: adK,
        percentile: adPercentile,
        nModels: adNModels,
        uncertainty: adUncertainty,
        figure: adFigure,
        adSpace: adSpaceRequest(
          adSpaceKind,
          adSpaceFeatures,
          adSpaceComponents,
        ),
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
    adDatasetXTest,
    adK,
    adPercentile,
    adNModels,
    adUncertainty,
    adFigure,
    adSpaceKind,
    adSpaceFeatures,
    adSpaceComponents,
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
        xTest: adDatasetXTest !== null ? null : adXTest,
        useDatasetXTest: adDatasetXTest !== null,
        residualLimit: williamsResidualLimit,
        figure: williamsFigure,
        adSpace: adSpaceRequest(
          adSpaceKind,
          adSpaceFeatures,
          adSpaceComponents,
        ),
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
  }, [
    selectedTrained,
    adXTest,
    adDatasetXTest,
    williamsResidualLimit,
    williamsFigure,
    adSpaceKind,
    adSpaceFeatures,
    adSpaceComponents,
  ]);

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
      // part33 PERF-01: ONE bounded batch request replaces the
      // per-feature Promise.all fan-out — fewer round trips and one
      // aligned row order.
      const batch = await datasetsApi.columnsBatch(
        boxBridgeDatasetId,
        features,
        500,
      );
      const returned = batch.returned;
      const truncated = batch.truncated;
      const rows: Record<string, number>[] = [];
      let skipped = 0;
      for (let i = 0; i < returned; i++) {
        const row: Record<string, number> = {};
        let numeric = true;
        for (const feature of features) {
          const value = batch.values[feature]?.[i];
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
          `the column bridge is bounded at 500 rows — the rows textarea carries the first ${returned} of the dataset's ${batch.n_rows} rows`,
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

  // stage 10c (part34 Phase 5): the molecule MPO score submission —
  // client-side parsing first, then the real /api/v1/mpo/score route
  const handleMpoScore = useCallback(async () => {
    const smiles = mpoSmilesText
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    if (smiles.length === 0) {
      setMpoResult(null);
      setMpoError(mpoStrings.emptySmilesError);
      return;
    }
    if (smiles.length > MPO_MAX_SMILES) {
      setMpoResult(null);
      setMpoError(
        fmtN(mpoStrings.tooManySmilesErrorTemplate, [
          String(MPO_MAX_SMILES),
          String(smiles.length),
        ]),
      );
      return;
    }
    const constraints: MpoConstraintRequest[] = [];
    for (const [i, draft] of mpoConstraints.entries()) {
      const property = draft.property.trim();
      const low = draft.low.trim() === "" ? null : Number(draft.low);
      const high = draft.high.trim() === "" ? null : Number(draft.high);
      const target = draft.target.trim() === "" ? null : Number(draft.target);
      const weight = draft.weight.trim() === "" ? 1 : Number(draft.weight);
      const exponent = draft.exponent.trim() === "" ? 1 : Number(draft.exponent);
      const boundsOk =
        low !== null &&
        high !== null &&
        Number.isFinite(low) &&
        Number.isFinite(high) &&
        Number.isFinite(weight) &&
        Number.isFinite(exponent) &&
        (draft.goal !== "target" ||
          (target !== null && Number.isFinite(target)));
      if (!property || !boundsOk) {
        setMpoResult(null);
        setMpoError(
          fmtN(mpoStrings.invalidConstraintErrorTemplate, [String(i + 1)]),
        );
        return;
      }
      constraints.push({
        property,
        goal: draft.goal,
        low,
        high,
        target: draft.goal === "target" ? target : null,
        weight,
        exponent,
        required: draft.required,
      });
    }
    if (constraints.length === 0) {
      setMpoResult(null);
      setMpoError(
        fmtN(mpoStrings.invalidConstraintErrorTemplate, ["1"]),
      );
      return;
    }
    setMpoBusy(true);
    setMpoError(null);
    try {
      const response = await mlApi.mpoScore({ smiles, constraints });
      setMpoResult(response);
    } catch (error) {
      setMpoResult(null);
      setMpoError(describeError(error));
    } finally {
      setMpoBusy(false);
    }
  }, [mpoSmilesText, mpoConstraints, mpoStrings]);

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

  const handleWorkflowBatchRun = useCallback(async () => {
    let spec: Record<string, unknown>;
    try {
      spec = parseWfSpec();
    } catch (error) {
      setWfBatch(null);
      setWfError(error instanceof Error ? error.message : String(error));
      return;
    }
    const failBatch = (message: string) => {
      setWfBatch(null);
      setWfError(message);
    };
    if (
      !Number.isInteger(wfNSynthetic) ||
      wfNSynthetic < WORKFLOW_MIN_SYNTHETIC ||
      wfNSynthetic > WORKFLOW_MAX_SYNTHETIC
    ) {
      failBatch(
        `n_synthetic must be an integer in [${WORKFLOW_MIN_SYNTHETIC}, ${WORKFLOW_MAX_SYNTHETIC}] (the route's own dial)`,
      );
      return;
    }
    let batchItems: WorkflowBatchItemRequest[];
    const itemsText = wfBatchItemsText.trim();
    if (itemsText !== "") {
      let parsed: unknown;
      try {
        parsed = JSON.parse(itemsText);
      } catch (error) {
        failBatch(
          `invalid batch items JSON — ${error instanceof Error ? error.message : String(error)}`,
        );
        return;
      }
      if (!Array.isArray(parsed) || parsed.length < 1 || parsed.length > 20) {
        failBatch("the batch items must be a JSON array of 1..20 objects");
        return;
      }
      const normalized: WorkflowBatchItemRequest[] = [];
      for (let index = 0; index < parsed.length; index += 1) {
        const rawItem: unknown = parsed[index];
        if (
          typeof rawItem !== "object" ||
          rawItem === null ||
          Array.isArray(rawItem)
        ) {
          failBatch(`batch items[${index}] must be a JSON object`);
          return;
        }
        const item = rawItem as Record<string, unknown>;
        const label =
          typeof item.label === "string" && item.label.trim() !== ""
            ? item.label
            : `batch-${index + 1}`;
        const seed = item.seed === undefined ? wfSeed : item.seed;
        if (
          typeof seed !== "number" ||
          !Number.isInteger(seed) ||
          seed < 0 ||
          seed > WORKFLOW_MAX_SEED
        ) {
          failBatch(
            `batch items[${index}].seed must be an integer in 0..${WORKFLOW_MAX_SEED}`,
          );
          return;
        }
        const nSynthetic =
          item.n_synthetic === undefined ? wfNSynthetic : item.n_synthetic;
        if (
          typeof nSynthetic !== "number" ||
          !Number.isInteger(nSynthetic) ||
          nSynthetic < WORKFLOW_MIN_SYNTHETIC ||
          nSynthetic > WORKFLOW_MAX_SYNTHETIC
        ) {
          failBatch(
            `batch items[${index}].n_synthetic must be an integer in [${WORKFLOW_MIN_SYNTHETIC}, ${WORKFLOW_MAX_SYNTHETIC}]`,
          );
          return;
        }
        let records: readonly Record<string, unknown>[] | undefined;
        if (item.records !== undefined) {
          if (
            !Array.isArray(item.records) ||
            item.records.length === 0 ||
            item.records.some(
              (row) =>
                typeof row !== "object" ||
                row === null ||
                Array.isArray(row),
            )
          ) {
            failBatch(
              `batch items[${index}].records must be a non-empty array of objects`,
            );
            return;
          }
          records = item.records as readonly Record<string, unknown>[];
        }
        let paramOverrides:
          | Readonly<Record<string, Readonly<Record<string, unknown>>>>
          | undefined;
        if (item.param_overrides !== undefined) {
          if (
            typeof item.param_overrides !== "object" ||
            item.param_overrides === null ||
            Array.isArray(item.param_overrides)
          ) {
            failBatch(
              `batch items[${index}].param_overrides must map node ids to parameter objects`,
            );
            return;
          }
          const values = Object.values(
            item.param_overrides as Record<string, unknown>,
          );
          if (
            values.some(
              (value) =>
                typeof value !== "object" ||
                value === null ||
                Array.isArray(value),
            )
          ) {
            failBatch(
              `batch items[${index}].param_overrides must map node ids to parameter objects`,
            );
            return;
          }
          paramOverrides = item.param_overrides as Readonly<
            Record<string, Readonly<Record<string, unknown>>>
          >;
        }
        normalized.push({
          label,
          seed,
          n_synthetic: nSynthetic,
          ...(records === undefined ? {} : { records }),
          ...(paramOverrides === undefined
            ? {}
            : { param_overrides: paramOverrides }),
        });
      }
      batchItems = normalized;
    } else {
      const seeds = wfBatchSeedsText
        .split(",")
        .map((part) => part.trim())
        .filter((part) => part !== "")
        .map((part) => Number(part));
      if (
        seeds.length < 1 ||
        seeds.length > 20 ||
        seeds.some(
          (seed) =>
            !Number.isInteger(seed) || seed < 0 || seed > WORKFLOW_MAX_SEED,
        )
      ) {
        failBatch(
          `the batch seeds must be 1..20 integers in 0..${WORKFLOW_MAX_SEED}`,
        );
        return;
      }
      batchItems = seeds.map((seed, index) => ({
        label: `batch-${index + 1}`,
        seed,
        n_synthetic: wfNSynthetic,
      }));
    }
    const nodes = Array.isArray(spec["nodes"]) ? spec["nodes"].length : 0;
    const nodeCap =
      wfMode === "sync" ? WORKFLOW_SYNC_MAX_NODES : WORKFLOW_JOB_MAX_NODES;
    if (nodes > nodeCap) {
      setWfBatch(null);
      setWfError(
        `a ${wfMode}-mode run is bounded to ${nodeCap} nodes (the spec carries ${nodes} — the route's own bound)`,
      );
      return;
    }
    setWfBatchBusy(true);
    setWfError(null);
    setWfBatch(null);
    try {
      const response = await mlApi.workflowBatchRun({
        spec,
        mode: wfMode,
        batches: batchItems,
      });
      setWfBatch(response);
    } catch (error) {
      setWfError(describeError(error));
    } finally {
      setWfBatchBusy(false);
    }
  }, [
    parseWfSpec,
    wfMode,
    wfSeed,
    wfNSynthetic,
    wfBatchSeedsText,
    wfBatchItemsText,
  ]);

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
    const inspector = wfInspectRunId === runId ? wfInspect : null;
    const inspectBlock = (
      <div className="mt-2">
        <Button
          size="sm"
          variant="outline"
          onClick={() => void handleWorkflowInspect(runId)}
          disabled={wfInspectBusy}
        >
          {wfInspectBusy && wfInspectRunId === runId
            ? builderStrings.inspectBusyLabel
            : builderStrings.inspectButton}
        </Button>
        {wfInspectRunId === runId && wfInspectError !== null ? (
          <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
            {wfInspectError}
          </p>
        ) : null}
        {inspector !== null ? (
          <div className="mt-2" data-testid="wf-inspector">
            <p className="text-xs font-medium text-[var(--color-foreground)]">
              {fmtN(builderStrings.inspectorTitleTemplate, [
                inspector.producer.run_id,
                inspector.producer.workflow_name,
                inspector.producer.artifact_schema,
              ])}
            </p>
            <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
              {fmtN(builderStrings.inspectorTablesTitleTemplate, [
                String(
                  Object.values(inspector.tables).reduce(
                    (sum, ports) => sum + Object.keys(ports).length,
                    0,
                  ),
                ),
              ])}
            </p>
            <ul className="mt-1 space-y-0.5 font-mono text-xs">
              {Object.entries(inspector.tables).flatMap(([nodeId, ports]) =>
                Object.entries(ports).map(([port, summary]) => (
                  <li key={`${nodeId}:${port}`}>
                    {nodeId}.{port}: {wfTableSummaryText(summary)}
                  </li>
                )),
              )}
            </ul>
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              {fmtN(builderStrings.inspectorProvenanceTitleTemplate, [
                String(inspector.step_provenance.length),
              ])}
            </p>
            <ul className="mt-1 space-y-0.5 font-mono text-xs">
              {inspector.step_provenance.map((row) => (
                <li key={row.step_id}>
                  {row.step_id} → {row.backend}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              {fmtN(builderStrings.inspectorLimitationsTitleTemplate, [
                String(inspector.limitations.length),
              ])}
            </p>
            <ul className="mt-1 list-disc pl-4 text-xs">
              {inspector.limitations.map((line) => (
                <li key={line} className="font-mono">
                  {line}
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
              {inspector.notice}
            </p>
          </div>
        ) : null}
      </div>
    );
    if (wfDetailBusyRunId === runId && detail === undefined) {
      return (
        <>
          <p className="text-xs text-[var(--color-muted-foreground)]">
            loading the run record…
          </p>
          {inspectBlock}
        </>
      );
    }
    if (detail === undefined) {
      return (
        <>
          {wfDetailError !== null ? (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              {wfDetailError}
            </p>
          ) : null}
          {inspectBlock}
        </>
      );
    }
    return (
      <>
        <WorkflowRunDetailBlock run={detail} />
        {inspectBlock}
      </>
    );
  };

  const handleWorkflowInspect = useCallback(async (runId: string) => {
    setWfInspectRunId(runId);
    setWfInspectBusy(true);
    setWfInspectError(null);
    try {
      setWfInspect(await mlApi.workflowRunInspect(runId));
    } catch (error) {
      setWfInspect(null);
      setWfInspectError(describeError(error));
    } finally {
      setWfInspectBusy(false);
    }
  }, []);

  const toggleWorkflowCompareId = useCallback((runId: string) => {
    setWfCompareIds((prev) =>
      prev.includes(runId)
        ? prev.filter((id) => id !== runId)
        : prev.length >= 5
          ? prev
          : [...prev, runId],
    );
  }, []);

  const handleWorkflowCompare = useCallback(async () => {
    if (wfCompareIds.length < 2) {
      return;
    }
    setWfCompareBusy(true);
    setWfCompareError(null);
    try {
      setWfCompare(await mlApi.workflowCompare(wfCompareIds));
    } catch (error) {
      setWfCompare(null);
      setWfCompareError(describeError(error));
    } finally {
      setWfCompareBusy(false);
    }
  }, [wfCompareIds]);

  const wfTableSummaryText = (summary: Record<string, unknown>): string => {
    const num = (value: unknown): string =>
      typeof value === "number" ? value.toFixed(4) : String(value ?? "—");
    const values = summary["values"];
    if (typeof values === "object" && values !== null) {
      return Object.entries(values as Record<string, unknown>)
        .map(([k, v]) => `${k}=${num(v)}`)
        .join(" · ");
    }
    const counts = summary["status_counts"];
    if (typeof counts === "object" && counts !== null) {
      return Object.entries(counts as Record<string, unknown>)
        .map(([k, v]) => `${k}=${String(v)}`)
        .join(" · ");
    }
    if (typeof summary["n_molecules"] === "number") {
      return `valid ${String(summary["n_valid"])}/${String(summary["n_molecules"])} · invalid ${String(summary["n_invalid"])}`;
    }
    if (typeof summary["n_ligands"] === "number") {
      const scalars =
        typeof summary["scalars"] === "object" && summary["scalars"] !== null
          ? (summary["scalars"] as Record<string, unknown>)
          : {};
      const bestLe = scalars["best_ligand_efficiency"];
      return `ligands ${String(summary["n_ligands"])} · invalid ${String(summary["n_invalid"] ?? 0)} · duplicate repeats ${String(summary["n_duplicate_rows"] ?? 0)}${
        typeof bestLe === "number" ? ` · best LE ${num(bestLe)}` : ""
      }`;
    }
    if (typeof summary["n_groups_total"] === "number") {
      const groups = Array.isArray(summary["groups_analyzed"])
        ? (summary["groups_analyzed"] as unknown[]).map(String).join(", ")
        : "—";
      const metrics = Array.isArray(summary["metrics"])
        ? (summary["metrics"] as unknown[]).map(String).join(", ")
        : "—";
      return `groups ${String(summary["n_groups_total"])} (${groups}) · rows ${String(summary["n_rows"])} · metrics ${metrics} · with correlations ${String(summary["n_groups_with_correlations"] ?? 0)}`;
    }
    if (typeof summary["n_train"] === "number") {
      return `n_train ${String(summary["n_train"])} · features ${String(summary["n_features"])} · train inside ${String(summary["train_inside_count"])} · test inside ${String(summary["test_inside_count"] ?? "—")}`;
    }
    if (typeof summary["sha256"] === "string") {
      return `sha256 ${summary["sha256"].slice(0, 16)}… · ${String(summary["bytes"])} bytes`;
    }
    const top = summary["top_features"];
    if (Array.isArray(top)) {
      return top
        .slice(0, 5)
        .map((row) => {
          const entry = (row ?? {}) as Record<string, unknown>;
          return `${String(entry["feature"])} (${num(entry["mean_abs"])})`;
        })
        .join(" · ");
    }
    return JSON.stringify(summary);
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
      // part30 Phase 5 — the view-first trusted name + the format
      // signature verification ride saveDownloadedBlob itself
      await saveDownloadedBlob(download, download.filename, artifact);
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

  // stage 13: the export over the LAST predictions block — the part29
  // §4 PREFERRED UX contract: ONE click registers the table artifact
  // AND immediately saves it (the native save dialog inside the Tauri
  // host, a browser download otherwise) through the full verified
  // save lane — the registry view, the route's X-Artifact-SHA256
  // promise, the local re-computation, the digest-refusal rule — so a
  // cancelled dialog stays neutral (nothing written, the artifact
  // stays registered) and the separate Download button remains the
  // retry lane it always was.
  const handleExport = useCallback(async () => {
    if (predictResult === null) {
      return;
    }
    setExportBusy(true);
    setExportError(null);
    setExportArtifact(null);
    setExportSaveOutcome(null);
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
      const parsed =
        typeof artifact === "object" && artifact !== null
          ? parseArtifactView(artifact, "export artifact")
          : null;
      setExportArtifact(parsed);
      if (parsed !== null) {
        // the immediate save — the full view+download+verify+save
        // contract (a digest mismatch refuses the write; a
        // cancelled dialog resolves neutral)
        const outcome = await saveArtifact({
          artifact_id: parsed.artifact_id,
          filename: parsed.filename,
          sha256: parsed.sha256,
        });
        setExportSaveOutcome(outcome);
        setDigestStatus(
          outcome.digest_verified === true
            ? `digest verified: ${outcome.actual_sha256?.slice(0, 16)}…`
            : outcome.digest_verified === null
              ? "downloaded; local digest unavailable (insecure context) — the route's X-Artifact-SHA256 was received"
              : "DIGEST MISMATCH — the downloaded bytes differ from the route's promise",
        );
      }
    } catch (error) {
      setExportError(describeError(error));
    } finally {
      setExportBusy(false);
    }
  }, [predictResult, exportFormat, exportStrings]);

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

  const [unsupervisedResult, setUnsupervisedResult] =
    useState<StageResultPayload | null>(null);
  const [reinforceResult, setReinforceResult] =
    useState<StageResultPayload | null>(null);
  const [distributionsResult, setDistributionsResult] =
    useState<StageResultPayload | null>(null);
  const [cleaningResult, setCleaningResult] =
    useState<StageResultPayload | null>(null);
  const [algorithmCatalogResult, setAlgorithmCatalogResult] =
    useState<StageResultPayload | null>(null);
  const [featureSelectionResult, setFeatureSelectionResult] =
    useState<StageResultPayload | null>(null);
  const [adCatalogResult, setAdCatalogResult] =
    useState<StageResultPayload | null>(null);

  const mlStageResult = useMemo<StageResultPayload | null>(() => {
    const rows: StageResultRow[] = [];
    const figures: StageFigureItem[] = [];
    const artifacts: ArtifactView[] = [];
    let title: string | undefined;

    switch (stage) {
      case "select-dataset": {
        if (datasets.length === 0) return null;
        title = "Dataset registry";
        for (const ds of datasets) {
          rows.push({
            dataset_id: ds.dataset_id,
            name: ds.name,
            rows: ds.shape[0],
            columns: ds.shape[1],
            target: ds.target,
            task: ds.task,
            created_at: ds.created_at,
          });
        }
        break;
      }
      case "target-features": {
        if (selected === null) return null;
        title = "Target and features";
        rows.push({
          dataset_id: selected.dataset_id,
          name: selected.name,
          target: selected.target,
          task: selected.task,
          n_features: selected.n_features,
          feature_names: selected.feature_names.join(", "),
          dropped_columns: selected.dropped_columns.join(", "),
          categorical_columns: selected.categorical_columns.join(", "),
        });
        break;
      }
      case "preprocess": {
        if (selected === null) return null;
        title = "Preprocessing policy";
        rows.push({
          dataset: selected.name,
          target: selected.target,
          preprocess,
          n_features: selected.n_features,
          dropped_columns: selected.dropped_columns.join(", "),
          categorical_columns: selected.categorical_columns.join(", "),
        });
        break;
      }
      case "configure-split-cv": {
        title = "Split and cross-validation configuration";
        rows.push({
          cv,
          tune,
          split_strategy: splitStrategy,
          split_test_size: splitTestSize,
          split_smiles_column: splitSmilesColumn,
          split_group_column: splitGroupColumn,
          n_jobs: nJobs,
          random_state: randomState,
        });
        break;
      }
      case "select-algorithm": {
        if (catalog.length === 0 && selectedModel === "") return null;
        title = "Algorithm catalog";
        if (catalog.length > 0) {
          for (const entry of catalog) {
            rows.push({
              name: entry.name,
              task: entry.task,
              available: entry.available,
              requires: entry.requires,
              notes: entry.notes,
              selected: entry.name === selectedModel,
            });
          }
        } else {
          rows.push({ model: selectedModel });
        }
        break;
      }
      case "configure-hyperparameters": {
        title = "Hyperparameter configuration";
        rows.push({
          model: selectedModel === "" ? "—" : selectedModel,
          params: modelParamsText.trim() === "" ? "{}" : modelParamsText,
        });
        break;
      }
      case "train": {
        if (trainedModel === null && trainedSplit === null) return null;
        title = "Training result";
        if (trainedModel !== null) {
          rows.push({
            model_id: trainedModel.model_id,
            name: trainedModel.name,
            task: trainedModel.task,
            dataset_id: trainedModel.dataset_id,
            target: trainedModel.target,
            n_train_rows: trainedModel.n_train_rows,
            cv_mean: trainedModel.cv_mean,
            cv_std: trainedModel.cv_std,
            fit_seconds: trainedModel.fit_seconds,
            best_params: JSON.stringify(trainedModel.best_params),
            features: trainedModel.features.join(", "),
          });
          if (
            trainedModel.cv_scores !== null &&
            trainedModel.cv_scores.length > 0
          ) {
            figures.push({
              id: "ml-cv-scores",
              label: "CV fold scores",
              description: "The model's own cross-validation fold scores.",
              plotly: {
                data: [
                  {
                    type: "bar",
                    name: "cv score",
                    x: trainedModel.cv_scores.map((_, i) => i + 1),
                    y: [...trainedModel.cv_scores],
                    hovertemplate:
                      "fold %{x} · score %{y:.4g}<extra></extra>",
                    marker: { color: "var(--chart-1)" },
                  },
                ],
                layout: {
                  xaxis: { title: { text: "fold" } },
                  yaxis: { title: { text: "score" } },
                },
              },
            });
          }
        }
        if (trainedSplit !== null) {
          rows.push({
            model_id: "split",
            name: trainedSplit.strategy,
            task: "split carve",
            n_train_rows: trainedSplit.sides.train.rows,
            cv_mean: null,
            cv_std: null,
            fit_seconds: null,
            best_params: null,
            features: ``,
            heldout_rows: trainedSplit.sides.heldout.rows,
            test_size: trainedSplit.test_size,
            random_state: trainedSplit.random_state,
          });
          figures.push({
            id: "ml-split-sizes",
            label: "Split sizes",
            description: "Train and held-out row counts from the carve.",
            plotly: {
              data: [
                {
                  type: "bar",
                  name: "rows",
                  x: ["train", "held-out"],
                  y: [
                    trainedSplit.sides.train.rows,
                    trainedSplit.sides.heldout.rows,
                  ],
                  hovertemplate: "%{x}: %{y} rows<extra></extra>",
                  marker: {
                    color: ["var(--chart-1)", "var(--chart-4)"],
                  },
                },
              ],
              layout: {
                xaxis: { title: { text: "" } },
                yaxis: { title: { text: "rows" } },
              },
            },
          });
        }
        break;
      }
      case "evaluate-predictions": {
        if (predictResult === null) return null;
        title = "Evaluation and predictions";
        rows.push(...mlPredictRows(predictResult));
        figures.push(...mlEvaluationFigures(predictResult));
        break;
      }
      case "compare": {
        if (trainedModels.length === 0 && selectedTrained === null) return null;
        // data-descriptive payload title — the i18n-migrated selector
        // phrase stays off the payload title
        title = "Model comparison";
        const listed =
          trainedModels.length > 0
            ? trainedModels
            : selectedTrained !== null
              ? [selectedTrained]
              : [];
        for (const model of listed) {
          rows.push({
            model_id: model.model_id,
            name: model.name,
            task: model.task,
            dataset_id: model.dataset_id,
            target: model.target,
            n_train_rows: model.n_train_rows,
            cv_mean: model.cv_mean,
            cv_std: model.cv_std,
            fit_seconds: model.fit_seconds,
            created_at: model.created_at,
            selected: model.model_id === selectedTrainedId,
          });
        }
        break;
      }
      case "applicability-domain": {
        title = "Applicability domain result";
        if (adResult !== null) {
          const analysis = adResult.analysis;
          rows.push({
            kind: "ad_analysis",
            k: analysis.k,
            percentile: analysis.percentile,
            distance_threshold: analysis.distance_threshold,
            n_train: analysis.n_train,
            n_test: analysis.n_test,
            inside_ad: analysis.inside_ad,
            n_models: analysis.n_models,
            uncertainty_threshold: analysis.uncertainty_threshold,
            low_uncertainty: analysis.low_uncertainty,
            reliable: analysis.reliable,
            fit_seconds: analysis.fit_seconds,
          });
          for (const frameRow of analysis.frame) {
            rows.push({
              kind: "ad_frame",
              name: frameRow.name,
              predicted: frameRow.predicted,
              prediction_sd: frameRow.prediction_sd,
              knn_distance: frameRow.knn_distance,
              inside_ad: frameRow.inside_ad,
              low_uncertainty: frameRow.low_uncertainty,
              reliable: frameRow.reliable,
            });
          }
          if (adResult.artifact !== null) artifacts.push(adResult.artifact);
        }
        if (williamsResult !== null) {
          const analysis = williamsResult.analysis;
          rows.push({
            kind: "williams_analysis",
            n_train: analysis.n_train,
            n_features: analysis.n_features,
            leverage_threshold: analysis.leverage_threshold,
            residual_limit: analysis.residual_limit,
            rmse: analysis.rmse,
            train_inside: analysis.train_inside,
            n_train_outlier_leverage: analysis.n_train_outlier_leverage,
            n_train_outlier_residual: analysis.n_train_outlier_residual,
            n_test: analysis.n_test,
            test_inside: analysis.test_inside,
          });
          for (const frameRow of analysis.frame) {
            rows.push({
              kind: "williams_train",
              name: frameRow.name,
              leverage: frameRow.leverage,
              std_residual: frameRow.std_residual,
              inside: frameRow.inside,
            });
          }
          for (const testRow of analysis.test_frame) {
            rows.push({
              kind: "williams_test",
              leverage: testRow.leverage,
              inside: testRow.inside,
              predicted: testRow.predicted,
            });
          }
          if (analysis.frame.length > 0) {
            figures.push({
              id: "ml-williams",
              label: "Williams plot",
              description: "Training leverage against standardized residual.",
              plotly: {
                data: [
                  {
                    type: "scatter",
                    mode: "markers",
                    name: "training rows",
                    x: analysis.frame.map((r) => r.leverage),
                    y: analysis.frame.map((r) => r.std_residual),
                    hovertemplate:
                      "%{text} · leverage %{x:.4g} · std residual %{y:.4g}<extra></extra>",
                    text: analysis.frame.map((r) => r.name),
                    marker: { color: "var(--chart-1)", size: 5 },
                  },
                ],
                layout: {
                  xaxis: { title: { text: "leverage h(i)" } },
                  yaxis: { title: { text: "standardized residual" } },
                },
              },
            });
          }
          if (williamsResult.artifact !== null) {
            artifacts.push(williamsResult.artifact);
          }
        }
        if (knnResult !== null) {
          rows.push({
            kind: "knn_analysis",
            k: knnResult.k,
            percentile: knnResult.percentile,
            distance_threshold: knnResult.distance_threshold,
            train_knn_mean: knnResult.train_knn_mean,
            n_train: knnResult.n_train,
            n_test: knnResult.n_test,
            n_inside: knnResult.n_inside,
          });
          for (const frameRow of knnResult.frame) {
            rows.push({
              kind: "knn_frame",
              name: frameRow.name,
              knn_distance: frameRow.knn_distance,
              inside_ad: frameRow.inside_ad,
            });
          }
        }
        if (boxResult !== null) {
          rows.push({
            kind: "box_report",
            checked: boxResult.checked,
            reason: boxResult.reason,
            n_rows: boxResult.n_rows,
            n_out: boxResult.n_out,
            fraction_out: boxResult.fraction_out,
            below: boxResult.below === null ? null : JSON.stringify(boxResult.below),
            above: boxResult.above === null ? null : JSON.stringify(boxResult.above),
          });
        }
        if (driftResult !== null) {
          rows.push({
            kind: "drift_summary",
            reference: driftResult.reference.kind,
            n_features: driftResult.n_features,
            n_drifted: driftResult.n_drifted,
            drift_share: driftResult.drift_share,
            warn_psi: driftResult.warn_psi,
            shift_psi: driftResult.shift_psi,
            summary: driftResult.summary,
          });
          for (const feature of driftResult.features) {
            rows.push({
              kind: "drift_feature",
              feature: feature.feature,
              psi: feature.psi,
              ks_statistic: feature.ks_statistic,
              ks_pvalue: feature.ks_pvalue,
              reference_mean: feature.reference_mean,
              current_mean: feature.current_mean,
              mean_direction: feature.mean_direction,
              verdict: feature.verdict,
            });
          }
          if (driftResult.features.length > 0) {
            figures.push({
              id: "ml-drift-psi",
              label: "Feature drift (PSI)",
              description: "Per-feature population stability index.",
              plotly: {
                data: buildDriftPsiTraces(driftResult.features),
                layout: {
                  xaxis: { title: { text: "PSI" } },
                  yaxis: { title: { text: "feature" } },
                },
              },
            });
          }
        }
        if (rows.length === 0 && figures.length === 0 && artifacts.length === 0) {
          return null;
        }
        break;
      }
      case "admet-profile": {
        if (admetResult === null && mpoResult === null) return null;
        title = admetResult !== null ? "ADMET scorecard" : "Molecule MPO";
        if (admetResult !== null) {
          for (const molecule of admetResult.molecules) {
            if (molecule.valid) {
              rows.push({
                smiles: molecule.smiles,
                valid: true,
                ...molecule.physchem,
                ...molecule.radial,
                low_confidence_endpoints:
                  molecule.low_confidence_endpoints.join(", "),
              });
            } else {
              rows.push({
                smiles: molecule.smiles,
                valid: false,
                error: molecule.error,
              });
            }
          }
        }
        if (mpoResult !== null) {
          for (const [i, row] of mpoResult.rows.entries()) {
            rows.push({
              kind: "mpo_row",
              rank: i + 1,
              smiles: row.smiles,
              score: row.score,
              feasible: row.feasible,
              properties: JSON.stringify(row.properties),
              violations: row.violations.join("; "),
            });
          }
          for (const bad of mpoResult.invalid_rows) {
            rows.push({
              kind: "mpo_invalid",
              row: bad.row,
              smiles: bad.smiles,
              reason: bad.reason,
            });
          }
        }
        break;
      }
      case "drug-target-interaction": {
        if (dtaResult === null) return null;
        title = "Drug-target interaction features";
        rows.push({
          kind: "summary",
          n_pairs: dtaResult.n_pairs,
          n_kept: dtaResult.n_kept,
          n_dropped: dtaResult.n_dropped,
          n_ligand_features: dtaResult.n_ligand_features,
          n_protein_features: dtaResult.n_protein_features,
          n_features: dtaResult.n_features,
          dipeptides: dtaResult.dipeptides,
          affinity: dtaResult.affinity === null ? null : JSON.stringify(dtaResult.affinity),
        });
        for (const pair of dtaResult.rows) {
          rows.push({
            kind: "pair",
            index: pair.index,
            smiles: pair.smiles,
            protein: pair.protein,
            valid: pair.valid,
            affinity: pair.affinity,
          });
        }
        for (const dropped of dtaResult.dropped) {
          rows.push({
            kind: "dropped",
            index: dropped.index,
            smiles: dropped.smiles,
            reason: dropped.reason,
          });
        }
        break;
      }
      case "drug-repurposing": {
        if (rpResult === null) return null;
        title = "Drug repurposing screen";
        rows.push({
          kind: "summary",
          n_cells: rpResult.screen.n_cells,
          n_drugs: rpResult.screen.n_drugs,
          n_observed: rpResult.screen.n_observed,
          epochs_run: rpResult.training.epochs_run,
          observed_rmse: rpResult.training.observed_rmse,
          metrics: JSON.stringify(rpResult.metrics),
        });
        for (const [cellLine, candidates] of Object.entries(
          rpResult.candidates.per_profile,
        )) {
          for (const row of candidates) {
            rows.push({
              kind: "candidate",
              cell_line: cellLine,
              rank: row.rank,
              drug: row.drug,
              predicted_ic50: row.predicted_ic50,
            });
          }
        }
        break;
      }
      case "drug-response": {
        if (drResult === null) return null;
        title = "Drug response analysis";
        rows.push({
          kind: "summary",
          n_cells: drResult.screen.n_cells,
          n_drugs: drResult.screen.n_drugs,
          n_observed: drResult.screen.n_observed,
          epochs_run: drResult.training.epochs_run,
          pearson_r: drResult.training.pearson_r,
          metrics: JSON.stringify(drResult.metrics),
          cv_summary: JSON.stringify(drResult.cross_validation.summary),
        });
        for (const [cellLine, ranked] of Object.entries(
          drResult.ranking.per_cell,
        )) {
          for (const row of ranked) {
            rows.push({
              kind: "ranking",
              cell_line: cellLine,
              rank: row.rank,
              drug: row.drug,
              predicted_score: row.predicted_score,
            });
          }
        }
        for (const [drug, biomarkers] of Object.entries(
          drResult.biomarkers.per_drug,
        )) {
          for (const biomarker of biomarkers) {
            rows.push({
              kind: "biomarker",
              drug,
              feature: biomarker.feature,
              weight: biomarker.weight,
            });
          }
        }
        break;
      }
      case "pharmacogenomics": {
        if (pgResult === null) return null;
        title = "Pharmacogenomics associations";
        rows.push({
          kind: "summary",
          n_rows: pgResult.associations.n_rows,
          n_drugs_tested: pgResult.associations.n_drugs_tested,
          n_features_tested: pgResult.associations.n_features_tested,
          top_k: pgResult.associations.top_k,
          ordering: pgResult.associations.ordering,
        });
        for (const row of pgResult.associations.top) {
          rows.push({
            kind: "association",
            drug: row.drug,
            feature: row.feature,
            n_pos: row.n_pos,
            n_neg: row.n_neg,
            mean_pos: row.mean_pos,
            mean_neg: row.mean_neg,
            delta_mean: row.delta_mean,
            effect_size: row.effect_size,
            t_pvalue: row.t_pvalue,
            pvalue: row.pvalue,
            qvalue: row.qvalue,
            fdr_percent: row.fdr_percent,
            verdict: row.verdict,
          });
        }
        break;
      }
      case "multiobjective-optimization": {
        if (moResult === null) return null;
        title = "Multi-objective optimization";
        const objectiveNames = moResult.study.objective_names;
        const addTrials = (
          set: string,
          trials: readonly MultiobjectiveTrialRow[],
        ) => {
          for (const trial of trials) {
            rows.push({
              set,
              trial: trial.number,
              params: JSON.stringify(trial.params),
              values: trial.values.join(", "),
              objectives: objectiveNames.join(", "),
              scalar: trial.scalar,
              crowding: trial.crowding_is_boundary
                ? "boundary"
                : trial.crowding,
            });
          }
        };
        addTrials("front", moResult.front);
        addTrials("shortlist", moResult.shortlist.trials);
        break;
      }
      case "workflow-builder": {
        if (wfValidate === null && wfRun === null && wfRuns === null) {
          return null;
        }
        title = "Workflow builder result";
        if (wfValidate !== null) {
          rows.push({
            kind: "validation",
            valid: wfValidate.valid,
            node_count: wfValidate.node_count,
            spec_digest: wfValidate.spec_digest,
            topological_order: wfValidate.topological_order?.join(" → ") ?? null,
            errors: wfValidate.errors.join("; "),
          });
        }
        if (wfRun !== null) {
          rows.push({
            kind: "run",
            run_id: wfRun.run_id,
            workflow_name: wfRun.workflow_name,
            state: wfRun.state,
            seed: wfRun.seed,
            spec_digest: wfRun.spec_digest,
            started_at: wfRun.started_at,
            completed_at: wfRun.completed_at,
            node_counts: JSON.stringify(wfRun.node_counts),
          });
          for (const node of wfRun.nodes) {
            rows.push({
              kind: "node",
              run_id: wfRun.run_id,
              node_id: node.node_id,
              step_id: node.step_id,
              state: node.state,
              duration_ms: node.duration_ms,
              error: node.error,
              skipped_reason: node.skipped_reason,
              artifacts:
                node.artifacts
                  .map((a) => `${a.port} (${a.kind})`)
                  .join("; ") || null,
            });
          }
        }
        if (wfRuns !== null) {
          for (const run of wfRuns.runs) {
            rows.push({
              kind: "ledger_row",
              run_id: run.run_id,
              workflow_name: run.workflow_name,
              state: run.state,
              seed: run.seed,
              started_at: run.started_at,
              completed_at: run.completed_at,
              node_counts: JSON.stringify(run.node_counts),
            });
          }
        }
        break;
      }
      case "semi-supervised-learning": {
        if (
          ssResult === null &&
          ssEvalResult === null &&
          ssrResult === null
        ) {
          return null;
        }
        title = "Semi-supervised result";
        if (ssResult !== null) {
          rows.push({
            kind: "classification_train",
            method: ssResult.method,
            dataset_id: ssResult.dataset_id,
            target: ssResult.target,
            n_labeled: ssResult.n_labeled,
            n_unlabeled: ssResult.n_unlabeled,
            n_pseudo_labeled: ssResult.n_pseudo_labeled,
            n_labels: ssResult.n_labels,
            classes: ssResult.classes.join(", "),
            fit_seconds: ssResult.fit_seconds,
            model_id: ssResult.model_id,
            confidence_summary: JSON.stringify(ssResult.confidence_summary),
          });
          ssResult.labels_preview.forEach((label, index) => {
            rows.push({ kind: "label_preview", index, label });
          });
        }
        if (ssEvalResult !== null) {
          rows.push({
            kind: "classification_evaluation",
            method: ssEvalResult.method,
            dataset_id: ssEvalResult.dataset_id,
            n_repeats: ssEvalResult.n_repeats,
            heldout_accuracy: ssEvalResult.heldout_accuracy,
            heldout_f1_macro: ssEvalResult.heldout_f1_macro,
            baseline_accuracy: ssEvalResult.baseline_accuracy,
            baseline_f1_macro: ssEvalResult.baseline_f1_macro,
            train_accuracy_on_labeled: ssEvalResult.train_accuracy_on_labeled,
            delta_vs_baseline: ssEvalResult.delta_vs_baseline,
          });
        }
        if (ssrResult !== null) {
          rows.push({
            kind: "regression_train",
            method: ssrResult.method,
            dataset_id: ssrResult.datasetId,
            target: ssrResult.target,
            n_labeled_start: ssrResult.nLabeledStart,
            n_labeled_end: ssrResult.nLabeledEnd,
            n_pseudo_labeled: ssrResult.nPseudoLabeled,
            stopping_reason: ssrResult.stoppingReason,
            fit_seconds: ssrResult.fitSeconds,
            model_id: ssrResult.modelId,
            baseline_comparison: JSON.stringify(ssrResult.baselineComparison),
          });
          for (const iteration of ssrResult.iterations) {
            rows.push({
              kind: "iteration",
              iteration: iteration.iteration,
              n_candidate_unlabeled: iteration.nCandidateUnlabeled,
              n_accepted: iteration.nAccepted,
              n_rejected: iteration.nRejected,
              mean_uncertainty: iteration.meanUncertainty,
              accept_threshold: iteration.acceptThreshold,
            });
          }
        }
        break;
      }
      case "explainability": {
        if (
          exResult === null &&
          cfRegResult === null &&
          cfClsResult === null
        ) {
          return null;
        }
        title = "Explainability and uncertainty";
        if (exResult !== null) {
          rows.push({
            kind: "explain_summary",
            model_id: exResult.model_id,
            model_name: exResult.model_name,
            task: exResult.task,
            engine: exResult.engine,
            n_rows_available: exResult.n_rows_available,
            n_samples: exResult.n_samples,
            n_features: exResult.n_features,
            base_value: exResult.base_value,
          });
          for (const row of exResult.ranking) {
            rows.push({
              kind: "shap_ranking",
              feature: row.feature,
              mean_abs_shap: row.mean_abs_shap,
            });
          }
          for (const artifact of exResult.artifacts) {
            artifacts.push(artifact);
          }
          if (exResult.ranking.length > 0) {
            const top = [...exResult.ranking]
              .sort((a, b) => a.mean_abs_shap - b.mean_abs_shap)
              .slice(-25);
            figures.push({
              id: "ml-shap-ranking",
              label: "SHAP feature ranking",
              description: "Mean absolute SHAP value per feature.",
              plotly: {
                data: [
                  {
                    type: "bar",
                    orientation: "h",
                    name: "mean |SHAP|",
                    x: top.map((r) => r.mean_abs_shap),
                    y: top.map((r) => r.feature),
                    hovertemplate:
                      "%{y}: mean |SHAP| %{x:.4g}<extra></extra>",
                    marker: { color: "var(--chart-1)" },
                  },
                ],
                layout: {
                  xaxis: { title: { text: "mean |SHAP|" } },
                  yaxis: { title: { text: "feature" } },
                },
              },
            });
          }
        }
        if (cfRegResult !== null) {
          rows.push({
            kind: "conformal_regression",
            alpha: cfRegResult.alpha,
            radius: cfRegResult.radius,
            n_calibration: cfRegResult.n_calibration,
            rank: cfRegResult.rank,
            mean_width: cfRegResult.mean_width,
            empirical: JSON.stringify(cfRegResult.empirical),
          });
          if (cfRegResult.intervals !== null) {
            cfRegResult.intervals.forEach((interval, index) => {
              rows.push({
                kind: "conformal_interval",
                index,
                prediction: interval.prediction,
                lower: interval.lower,
                upper: interval.upper,
              });
            });
            if (cfRegResult.intervals.length > 0) {
              figures.push({
                id: "ml-conformal-intervals",
                label: "Conformal intervals",
                description:
                  "Predictions with their split-conformal lower and upper bounds.",
                plotly: {
                  data: buildConformalIntervalTraces(cfRegResult.intervals),
                  layout: {
                    xaxis: { title: { text: "test row" } },
                    yaxis: { title: { text: "prediction and bounds" } },
                  },
                },
              });
            }
          }
        }
        if (cfClsResult !== null) {
          rows.push({
            kind: "conformal_classification",
            alpha: cfClsResult.alpha,
            conditional: cfClsResult.conditional,
            classes: cfClsResult.classes.join(", "),
            n_calibration: cfClsResult.n_calibration,
            threshold: cfClsResult.threshold,
            empirical: JSON.stringify(cfClsResult.empirical),
          });
          if (cfClsResult.sets !== null) {
            cfClsResult.sets.forEach((set, index) => {
              rows.push({
                kind: "conformal_set",
                index,
                prediction_set: set.prediction_set.join(", "),
                set_size: set.set_size,
                covered: set.covered,
              });
            });
          }
        }
        break;
      }
      case "multiresponse-regression": {
        if (
          mrResult === null &&
          mrPredictResult === null &&
          mrExportArtifact === null
        ) {
          return null;
        }
        title = "Multi-response regression result";
        if (mrResult !== null) {
          rows.push({
            kind: "model_summary",
            model_id: mrResult.model.model_id,
            name: mrResult.model.name,
            strategy: mrResult.configuration.strategy,
            mechanism: mrResult.configuration.mechanism,
            dataset_name: mrResult.provenance.dataset_name,
            n_rows: mrResult.data.n_rows,
            train_rows: mrResult.data.split.train_rows,
            test_rows: mrResult.data.split.test_rows,
          });
          for (const [target, metrics] of Object.entries(
            mrResult.per_target_metrics,
          )) {
            rows.push({
              kind: "target_metrics",
              target,
              r2: metrics.r2,
              rmse: metrics.rmse,
              mae: metrics.mae,
              mse: metrics.mse,
              explained_variance: metrics.explained_variance,
              n_test_rows: metrics.n_test_rows,
            });
          }
          rows.push({
            kind: "aggregate_metrics",
            uniform: JSON.stringify(mrResult.aggregate_metrics.uniform),
            weighted: JSON.stringify(mrResult.aggregate_metrics.weighted),
          });
          for (const [target, cv] of Object.entries(
            mrResult.cv.per_target,
          )) {
            rows.push({
              kind: "cv_r2",
              target,
              r2_mean: cv.r2_mean,
              r2_std: cv.r2_std,
            });
          }
          for (const [target, block] of Object.entries(
            mrResult.residuals.per_target,
          )) {
            for (let i = 0; i < block.actual.length; i++) {
              rows.push({
                kind: "residual",
                target,
                actual: block.actual[i] ?? null,
                predicted: block.predicted[i] ?? null,
                residual: block.residual[i] ?? null,
              });
            }
          }
          const targetNames = Object.keys(mrResult.residuals.per_target);
          const chartTarget =
            mrResidualTarget !== null &&
            mrResult.residuals.per_target[mrResidualTarget] !== undefined
              ? mrResidualTarget
              : targetNames[0];
          const block =
            chartTarget === undefined
              ? undefined
              : mrResult.residuals.per_target[chartTarget];
          if (chartTarget !== undefined && block !== undefined && block.actual.length > 0) {
            const values = [...block.actual, ...block.predicted];
            const min = Math.min(...values);
            const max = Math.max(...values);
            figures.push({
              id: "ml-mr-residual",
              label: `Predicted vs actual — ${chartTarget}`,
              description:
                "Predicted against actual values for one target, with the identity line.",
              plotly: {
                data: [
                  {
                    type: "scatter",
                    mode: "markers",
                    name: chartTarget,
                    x: [...block.actual],
                    y: [...block.predicted],
                    customdata: buildMrResidualCustomdata(block),
                    hovertemplate:
                      "test row %{customdata[0]}" +
                      "<br>actual %{x:.4g}" +
                      "<br>predicted %{y:.4g}" +
                      "<br>residual %{customdata[3]:.4g}<extra></extra>",
                    marker: { size: 5, color: "var(--chart-1)" },
                  },
                  {
                    type: "scatter",
                    mode: "lines",
                    name: "identity",
                    x: [min, max],
                    y: [min, max],
                    line: { color: "var(--chart-3)", width: 1, dash: "dash" },
                    interactive: false,
                  },
                ],
                layout: {
                  xaxis: { title: { text: "actual" } },
                  yaxis: { title: { text: "predicted" } },
                },
              },
            });
          }
        }
        if (mrPredictResult !== null) {
          mrPredictResult.predictions.forEach((prediction, index) => {
            rows.push({
              kind: "prediction",
              model_id: mrPredictResult.model_id,
              index,
              ...prediction,
            });
          });
        }
        if (mrExportArtifact !== null) artifacts.push(mrExportArtifact);
        break;
      }
      case "experimental-design": {
        if (
          rsmDesignResult === null &&
          rsmFitResult === null &&
          rsmPredictResult === null &&
          rsmContourResult === null &&
          rsmOptimizeResult === null &&
          rsmExportArtifact === null
        ) {
          return null;
        }
        title = "Experimental design result";
        if (rsmDesignResult !== null) {
          rows.push({
            kind: "design",
            type: rsmDesignResult.design.type,
            alpha: rsmDesignResult.design.alpha,
            alpha_type: rsmDesignResult.design.alpha_type,
            n_factors: rsmDesignResult.design.n_factors,
            runs: rsmDesignResult.design.runs,
            center_points: rsmDesignResult.design.center_points,
            replicates: rsmDesignResult.design.replicates,
            randomized: rsmDesignResult.design.randomized,
            seed: rsmDesignResult.design.seed,
            blocks: rsmDesignResult.design.blocks,
          });
          for (const run of rsmDesignResult.runs) {
            rows.push({
              kind: "design_run",
              run_id: run.run_id,
              run_order: run.run_order,
              block: run.block,
              run_type: run.run_type,
              coded: JSON.stringify(run.coded),
              actual: JSON.stringify(run.actual),
            });
          }
        }
        if (rsmFitResult !== null) {
          rows.push({
            kind: "fit",
            model_id: rsmFitResult.model.model_id,
            name: rsmFitResult.model.name,
            target: rsmFitResult.model.target,
            n_train_rows: rsmFitResult.data.n_runs,
            dropped_rows: rsmFitResult.data.dropped_rows,
            fit_seconds: rsmFitResult.fit_seconds,
          });
          for (const [response, stats] of Object.entries(
            rsmFitResult.fit_statistics,
          )) {
            rows.push({
              kind: "fit_statistics",
              response,
              n_runs: stats.n_runs,
              df_residual: stats.df_residual,
              rank: stats.rank,
              r2: stats.r2,
              adj_r2: stats.adj_r2,
              pred_r2: stats.pred_r2,
              rmse: stats.rmse,
              press: stats.press,
              outliers_flagged: stats.outliers_flagged,
              influential_flagged: stats.influential_flagged,
            });
          }
          for (const [response, coefficients] of Object.entries(
            rsmFitResult.coefficients,
          )) {
            for (const coefficient of coefficients) {
              rows.push({
                kind: "coefficient",
                response,
                term: coefficient.term,
                label: coefficient.label,
                term_kind: coefficient.kind,
                estimate: coefficient.estimate,
                std_error: coefficient.std_error,
                t: coefficient.t,
                p: coefficient.p,
                ci_low: coefficient.ci_low,
                ci_high: coefficient.ci_high,
              });
            }
          }
        }
        if (rsmPredictResult !== null) {
          for (const row of rsmPredictResult.rows) {
            rows.push({
              kind: "prediction",
              model_id: rsmPredictResult.model_id,
              run: row.run,
              zone: row.zone,
              coded: JSON.stringify(row.coded),
              actual: JSON.stringify(row.actual),
            });
          }
        }
        if (rsmContourResult !== null) {
          rows.push({
            kind: "contour",
            model_id: rsmContourResult.model_id,
            z_name: rsmContourResult.z_name,
            factor_x: rsmContourResult.factor_x.name,
            factor_y: rsmContourResult.factor_y.name,
            grid_points: rsmContourResult.grid_points,
          });
          figures.push({
            id: "ml-rsm-contour",
            label: `Contour — ${rsmContourResult.z_name}`,
            description: "The modelled response over the two surface factors.",
            plotly: {
              data: [
                {
                  type: "contour",
                  x: [...rsmContourResult.factor_y.actual],
                  y: [...rsmContourResult.factor_x.actual],
                  z: rsmContourResult.z.map((row) => [...row]),
                  hovertemplate:
                    `${rsmContourResult.factor_y.name} %{x:.4g}` +
                    `<br>${rsmContourResult.factor_x.name} %{y:.4g}` +
                    `<br>${rsmContourResult.z_name} %{z:.4g}<extra></extra>`,
                  colorscale: "Viridis",
                  colorbar: {
                    title: { text: rsmContourResult.z_name, side: "right" },
                  },
                },
              ],
              layout: {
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
              },
            },
          });
        }
        if (rsmOptimizeResult !== null) {
          rows.push({
            kind: "optimum",
            model_id: rsmOptimizeResult.model_id,
            x_coded: JSON.stringify(rsmOptimizeResult.candidate.x_coded),
            x_actual: JSON.stringify(rsmOptimizeResult.candidate.x_actual),
            combined_desirability:
              rsmOptimizeResult.candidate.combined_desirability,
            weights: JSON.stringify(rsmOptimizeResult.weights),
            total_weight: rsmOptimizeResult.total_weight,
          });
          for (const [response, block] of Object.entries(
            rsmOptimizeResult.candidate.responses,
          )) {
            rows.push({
              kind: "optimum_response",
              response,
              goal: block.goal,
              prediction: block.prediction,
              individual_desirability: block.individual_desirability,
              weight: block.weight,
              exponent: block.exponent,
            });
          }
        }
        if (rsmExportArtifact !== null) artifacts.push(rsmExportArtifact);
        break;
      }
      case "export": {
        if (exportArtifact === null && predictResult === null) return null;
        title = "Export result";
        if (predictResult !== null) rows.push(...mlPredictRows(predictResult));
        if (exportArtifact !== null) {
          rows.push({
            kind: "artifact",
            filename: exportArtifact.filename,
            content_type: exportArtifact.content_type,
            size_bytes: exportArtifact.size_bytes,
            sha256: exportArtifact.sha256,
          });
          artifacts.push(exportArtifact);
        }
        break;
      }
      case "unsupervised-learning":
        return unsupervisedResult;
      case "reinforcement-learning":
        return reinforceResult;
      case "distributions":
        return distributionsResult;
      case "cleaning-sampling":
        return cleaningResult;
      case "algorithm-catalog":
        return algorithmCatalogResult;
      case "feature-selection":
        return featureSelectionResult;
      case "ad-method-catalog":
        return adCatalogResult;
      default:
        return null;
    }

    if (rows.length === 0 && figures.length === 0 && artifacts.length === 0) {
      return null;
    }
    return { title, rows, figures, artifacts };
  }, [
    stage,
    datasets,
    selected,
    preprocess,
    cv,
    tune,
    splitStrategy,
    splitSmilesColumn,
    splitGroupColumn,
    splitTestSize,
    nJobs,
    randomState,
    catalog,
    selectedModel,
    modelParamsText,
    trainedModel,
    trainedSplit,
    predictResult,
    trainedModels,
    selectedTrained,
    selectedTrainedId,
    adResult,
    williamsResult,
    knnResult,
    boxResult,
    driftResult,
    admetResult,
    mpoResult,
    dtaResult,
    rpResult,
    drResult,
    pgResult,
    moResult,
    wfValidate,
    wfRun,
    wfRuns,
    ssResult,
    ssEvalResult,
    ssrResult,
    exResult,
    cfRegResult,
    cfClsResult,
    mrResult,
    mrPredictResult,
    mrExportArtifact,
    mrResidualTarget,
    rsmDesignResult,
    rsmFitResult,
    rsmPredictResult,
    rsmContourResult,
    rsmOptimizeResult,
    rsmExportArtifact,
    exportArtifact,
    unsupervisedResult,
    reinforceResult,
    distributionsResult,
    cleaningResult,
    algorithmCatalogResult,
    featureSelectionResult,
    adCatalogResult,
  ]);

  const mpoPropertyOptions =
    mpoRegistry?.physchem_properties ?? MPO_FALLBACK_PROPERTIES;
  const mpoGoalOptions = mpoRegistry?.goals ?? MPO_GOAL_OPTIONS;

  return (
    <WorkflowShell
      workflowId="machine-learning"
      stageResult={mlStageResult ?? undefined}
      title="Machine Learning"
      purpose="Select Dataset → Target & Features → Preprocess → Configure Split/CV → Select Algorithm → Configure Hyperparameters → Train → Evaluate → Compare → Applicability Domain → Explainability & Uncertainty → Export — with the specialist modeling lanes (ADMET, DTI, repurposing, drug response, pharmacogenomics, multi-objective, workflow builder, semi-supervised, multi-response, experimental design) and the catalog annexes."
      boundaryNotice="Research modeling only — a fitted model is only as good as its split and its applicability domain: trust predictions inside the domain, treat extrapolation as a hypothesis rather than a result, and never use these outputs for clinical or regulatory decisions."
      stages={ML_STAGES}
      activeStage={stage}
      onStageChange={(id) => setStage(id as MLStageId)}
      overviewExtra={
        <div className="space-y-4">
          {/* part16 §8 (Phase 5): the workspace's demo-data entry point */}
          <DemoDataSection
            workflow="machine-learning"
            onDatasetLoaded={() => void refreshRegistry()}
          />
          {/* the §6.2 prose lane — the page's own orientation (the
              shell owns the h1 + purpose; this honesty statement
              stays caller-owned) riding the live locale through the
              ``mlSelectDataset`` branch (flight 15) */}
          <div className="max-w-3xl">
            <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted-foreground)]">
              {mlStrings.orientationWorkflow}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {mlStrings.orientationHonesty}
            </p>
          </div>
        </div>
      }
    >
      {stage === "select-dataset" && (
        <>
        {registryError !== null ? <ErrorBanner message={registryError} /> : null}
        <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
          <div className="max-h-48 overflow-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 bg-[var(--color-muted)]">
                <tr>
                  {[
                    registryStrings.headerName,
                    registryStrings.headerRows,
                    registryStrings.headerColumns,
                    registryStrings.headerTarget,
                    registryStrings.headerTask,
                    registryStrings.headerCreated,
                  ].map((header) => (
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
                      {mlStrings.emptyRegistry}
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
                {fmtN(registryStrings.selectedMetaTemplate, [
                  String(selected.shape[0]),
                  String(selected.shape[1]),
                  String(selected.n_features),
                  selected.target ?? registryStrings.noTarget,
                  selected.task ?? registryStrings.inferredTask,
                ])}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-[var(--color-muted-foreground)]">
                {mlStrings.controlPlaneNote}
              </p>
            </CardContent>
          </Card>
        ) : null}
        </>
      )}

      {stage === "target-features" && (
        <>
        <Card>
          <CardContent>
            {selected === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {targetStrings.emptyState}
              </p>
            ) : (
              <div>
                <div className="flex flex-wrap gap-2">
                  <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                    {fmtN(targetStrings.targetChipTemplate, [
                      selected.target ?? targetStrings.targetFallback,
                    ])}
                  </span>
                  <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                    {fmtN(targetStrings.taskChipTemplate, [
                      selected.task ?? targetStrings.taskFallback,
                    ])}
                  </span>
                  <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                    {fmtN(targetStrings.numericFeaturesTemplate, [
                      String(selected.n_features),
                    ])}
                  </span>
                </div>
                <FeatureChips title={targetStrings.featureChipsTitle} columns={selected.feature_names} />
                <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                  {targetStrings.loaderPolicyNote}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
        </>
      )}

      {stage === "preprocess" && (
        <>
        <Card>
          <CardContent>
            <label className="flex items-center gap-2 text-sm text-[var(--color-foreground)]">
              <input
                type="checkbox"
                checked={preprocess}
                onChange={(event) => setPreprocess(event.target.checked)}
                className="h-4 w-4"
              />
              {preprocessStrings.checkboxLabel}
            </label>
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              {preprocessStrings.policyNote}
            </p>
          </CardContent>
        </Card>
        </>
      )}

      {stage === "configure-split-cv" && (
        <>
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
                label={splitStrings.cvFoldsLabel}
                explanation={splitStrings.cvFoldsExplanation}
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
                {splitStrings.tuneLabel}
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
                {splitStrings.nJobsNote}
              </span>
              <SuggestedValueInput
                label={splitStrings.randomSeedLabel}
                explanation={splitStrings.randomSeedExplanation}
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
                {splitStrings.splitStrategyLabel}
                <select
                  value={splitStrategy}
                  onChange={(event) =>
                    setSplitStrategy(event.target.value as "none" | SplitStrategy)}
                  className="mt-1 w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                >
                  <option value="none">{splitStrings.strategyNone}</option>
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
                  {splitStrings.smilesColumnLabel}
                  <select
                    value={splitSmilesColumn}
                    onChange={(event) => setSplitSmilesColumn(event.target.value)}
                    className="mt-1 w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  >
                    <option value="">{splitStrings.smilesAutoDetect}</option>
                    {(selected?.columns ?? []).map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </label>
              ) : null}
              {splitStrategy === "group" ? (
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {splitStrings.groupColumnLabel}
                  <select
                    value={splitGroupColumn}
                    onChange={(event) => setSplitGroupColumn(event.target.value)}
                    className="mt-1 w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  >
                    <option value="">{splitStrings.groupColumnSelect}</option>
                    {(selected?.columns ?? []).map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </label>
              ) : null}
              {splitStrategy !== "none" ? (
                <SuggestedValueInput
                  label={splitStrings.heldOutSizeLabel}
                  explanation={splitStrings.heldOutSizeExplanation}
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
                {splitStrings.groupColumnRequiredNote}
              </p>
            ) : null}
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              {splitStrings.policyNote}
            </p>
          </CardContent>
        </Card>
        </>
      )}

      {stage === "select-algorithm" && (
        <>
        <Card>
          <CardContent>
            {selectedTask === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {algorithmStrings.emptyState}
              </p>
            ) : (
              <>
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(algorithmStrings.taskFilterTemplate, [selectedTask])}
                  {catalogBusy ? algorithmStrings.fetchingCatalog : ""}
                </p>
                {catalogError !== null ? <div className="mt-3"><ErrorBanner message={catalogError} /></div> : null}
                <div className="mt-3 overflow-hidden rounded-lg border border-[var(--color-border)]">
                  <div className="max-h-64 overflow-auto">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 bg-[var(--color-muted)]">
                        <tr>
                          {[
                            algorithmStrings.headerName,
                            algorithmStrings.headerTask,
                            algorithmStrings.headerAvailable,
                            algorithmStrings.headerNotes,
                          ].map((header) => (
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
                              {entry.available
                                ? algorithmStrings.availableYes
                                : algorithmStrings.availableUnavailable}
                              {entry.requires !== null
                                ? fmtN(algorithmStrings.requiresTemplate, [entry.requires])
                                : ""}
                            </td>
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.notes}</td>
                          </tr>
                        ))}
                        {catalog.length === 0 && catalogBusy === false ? (
                          <tr>
                            <td colSpan={4} className="px-3 py-4 text-center text-[var(--color-muted-foreground)]">
                              {algorithmStrings.catalogEmptyRow}
                            </td>
                          </tr>
                        ) : null}
                      </tbody>
                    </table>
                  </div>
                </div>
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {algorithmStrings.tableNote}
                </p>
                {/* part26 R16 — the read-only Compute note over the
                    MEASURED compute-device report: no GPU selector is
                    offered for boosting (the train route constructs
                    the boosting estimators CPU-first), and none is
                    faked — the note states exactly what the host
                    measured, per engine */}
                {computeNote !== null ? (
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    {computeNote}
                  </p>
                ) : null}
              </>
            )}
          </CardContent>
        </Card>
        </>
      )}

      {stage === "configure-hyperparameters" && (
        <>
        <Card>
          <CardContent>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-[var(--color-foreground)]">
                {hyperparamStrings.fieldLabel}
              </span>
              <textarea
                value={modelParamsText}
                onChange={(event) => setModelParamsText(event.target.value)}
                placeholder={hyperparamStrings.placeholderExample}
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
              {hyperparamStrings.policyNote}
            </p>
          </CardContent>
        </Card>
        </>
      )}

      {stage === "train" && (
        <>
        <Card>
          <CardContent>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs text-[var(--color-muted-foreground)]">
                dataset {selectedId ?? "—"} · model {selectedModel || "—"} ·
                task {selectedTask ?? mlTrainStrings.taskInferred} · cv {cv} · tune{" "}
                {tune ? mlTrainStrings.tuneOn : mlTrainStrings.tuneOff} · n_jobs {nJobs} · seed {randomState}
                {splitStrategy !== "none"
                  ? fmtN(mlTrainStrings.splitCarvedSuffixTemplate, [
                      splitStrategy,
                      String(splitTestSize),
                    ])
                  : mlTrainStrings.splitFullFrameSuffix}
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
                {trainBusy ? mlTrainStrings.submittingLabel : mlTrainStrings.trainButton}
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
                {mlTrainStrings.resultRelayNote}
              </p>
            )}
            {trainedSplit !== null ? (
              <div className="mt-3 rounded-lg border border-[var(--color-border)] p-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(mlTrainStrings.splitSummaryTemplate, [
                    trainedSplit.strategy,
                    String(trainedSplit.test_size),
                    String(trainedSplit.random_state),
                    String(trainedSplit.sides.train.rows),
                    String(trainedSplit.n_rows),
                    String(trainedSplit.sides.heldout.rows),
                  ])}
                  {trainedSplit.group_census !== null
                    ? fmtN(mlTrainStrings.groupCensusSuffixTemplate, [
                        String(trainedSplit.group_census.train.n_groups),
                        String(trainedSplit.group_census.heldout.n_groups),
                      ])
                    : ""}
                </p>
                {trainedSplit.group_census !== null ? (
                  trainedSplit.group_census.shared_groups.length === 0 ? (
                    <p className="mt-1 text-xs font-medium text-[var(--color-foreground)]">
                      {mlTrainStrings.carveZeroSharedLead}
                      {trainedSplit.strategy === "scaffold" &&
                      trainedSplit.smiles_column !== null
                        ? fmtN(mlTrainStrings.carveScaffoldSuffixTemplate, [
                            trainedSplit.smiles_column,
                          ])
                        : trainedSplit.strategy === "group" &&
                            trainedSplit.group_column !== null
                          ? fmtN(mlTrainStrings.carveGroupSuffixTemplate, [
                              trainedSplit.group_column,
                            ])
                          : ""}
                      {mlTrainStrings.carveCvNoteTail}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs font-medium text-destructive">
                      {fmtN(mlTrainStrings.sharedGroupsLeakageTemplate, [
                        String(
                          trainedSplit.group_census.shared_groups.length,
                        ),
                      ])}
                    </p>
                  )
                ) : null}
                {/* part23 §5.2 — the carve's own split sizes as a real
                    bar chart (the response's sides block; no val side
                    exists in this schema, so none is drawn) */}
                <div className="mt-2">
                  <p className="mb-1 text-xs font-medium text-[var(--color-foreground)]">
                    {mlTrainStrings.carveSizesTitle}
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
            {/* part26 R15 — the completed run's own explainability +
                chart-gallery lane: the SHAP explainer over the model
                this answer just registered, and the engine's chart
                families restricted to the data this run produced */}
            {trainedModel !== null ? (
              <ResultExplainabilityLane
                model={trainedModel}
                onDownloadArtifact={verifiedDownload}
              />
            ) : null}
          </CardContent>
        </Card>
        </>
      )}

      {stage === "evaluate-predictions" && (
        <>
        <Card>
          <CardContent>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-sm">
                <span className="mb-1 block font-medium text-[var(--color-foreground)]">{mlEvalStrings.modelSelectLabel}</span>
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
                  <option value="">{mlEvalStrings.modelSelectPlaceholder}</option>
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
                  checked={probaCapable ? predictProba : false}
                  disabled={!probaCapable}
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
                {predictBusy ? mlEvalStrings.predictingLabel : mlEvalStrings.predictButton}
              </Button>
            </div>
            {selectedTrained !== null && !probaCapable ? (
              <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                {mlEvalStrings.probabilityUnavailableNote}
              </p>
            ) : null}
            {predictError !== null ? <div className="mt-3"><ErrorBanner message={predictError} /></div> : null}
            {predictResult !== null ? (
              <div className="mt-4">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(mlEvalStrings.resultLineTemplate, [
                    predictResult.model_id,
                    selectedId ?? "—",
                    String(predictResult.n_rows),
                  ])}
                </p>
                <div className="mt-2 overflow-hidden rounded-lg border border-[var(--color-border)]">
                  <div className="max-h-72 overflow-auto">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 bg-[var(--color-muted)]">
                        <tr>
                          <th scope="col" className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]">{mlEvalStrings.headerRow}</th>
                          <th scope="col" className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]">{mlEvalStrings.headerPrediction}</th>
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
                  {fmtN(mlEvalStrings.rowsShownNoteTemplate, [
                    String(predictResult.n_rows),
                  ])}
                </p>
                <EvaluationCharts
                  result={predictResult}
                  modelId={selectedTrainedId ?? predictResult.model_id}
                  datasetId={selectedId}
                />
                <FigureFamilyLane
                  title={t.figureFamilyLane.lanes.mlExtendedEvaluation.title}
                  description={t.figureFamilyLane.lanes.mlExtendedEvaluation.description}
                  families={[
                    { id: "decision-curve", label: "Decision curve" },
                    { id: "subgroup-performance", label: "Subgroup performance" },
                    { id: "gp-uncertainty", label: "GP uncertainty" },
                    { id: "prediction-intervals", label: "Prediction intervals" },
                  ]}
                  extraControls={(family) => {
                    if (family !== "gp-uncertainty" && family !== "prediction-intervals") return null;
                    return (
                      <div className="mt-3 space-y-2 text-xs">
                        <label className="block">
                          <span className="text-[var(--color-muted-foreground)]">y_true (comma or space separated)</span>
                          <textarea className="mt-1 w-full rounded border border-[var(--color-border)] bg-transparent p-1" rows={2} value={gpYTrue} onChange={(event) => setGpYTrue(event.target.value)} />
                        </label>
                        <label className="block">
                          <span className="text-[var(--color-muted-foreground)]">y_pred</span>
                          <textarea className="mt-1 w-full rounded border border-[var(--color-border)] bg-transparent p-1" rows={2} value={gpYPred} onChange={(event) => setGpYPred(event.target.value)} />
                        </label>
                        {family === "gp-uncertainty" ? (
                          <label className="block">
                            <span className="text-[var(--color-muted-foreground)]">y_sigma</span>
                            <textarea className="mt-1 w-full rounded border border-[var(--color-border)] bg-transparent p-1" rows={2} value={gpYSigma} onChange={(event) => setGpYSigma(event.target.value)} />
                          </label>
                        ) : (
                          <>
                            <label className="block">
                              <span className="text-[var(--color-muted-foreground)]">y_lower</span>
                              <textarea className="mt-1 w-full rounded border border-[var(--color-border)] bg-transparent p-1" rows={2} value={gpYLower} onChange={(event) => setGpYLower(event.target.value)} />
                            </label>
                            <label className="block">
                              <span className="text-[var(--color-muted-foreground)]">y_upper</span>
                              <textarea className="mt-1 w-full rounded border border-[var(--color-border)] bg-transparent p-1" rows={2} value={gpYUpper} onChange={(event) => setGpYUpper(event.target.value)} />
                            </label>
                          </>
                        )}
                      </div>
                    );
                  }}
                  onRender={async (family) => {
                    const parse = (value: string) =>
                      value
                        .split(/[\s,;]+/)
                        .map((item) => item.trim())
                        .filter((item) => item.length > 0)
                        .map((item) => Number(item))
                        .filter((item) => Number.isFinite(item));
                    const payload: Record<string, unknown> = {
                      family,
                      model_id: selectedTrainedId ?? predictResult.model_id,
                      ...(selectedId === null ? {} : { dataset_id: selectedId }),
                    };
                    if (family === "gp-uncertainty") {
                      payload.y_true = parse(gpYTrue);
                      payload.y_pred = parse(gpYPred);
                      payload.y_sigma = parse(gpYSigma);
                    } else if (family === "prediction-intervals") {
                      payload.y_true = parse(gpYTrue);
                      payload.y_pred = parse(gpYPred);
                      payload.y_lower = parse(gpYLower);
                      payload.y_upper = parse(gpYUpper);
                    }
                    const response = await mlApi.figure(payload as any);
                    return response.artifact;
                  }}
                />
                {predictResult.probabilities ? (
                  <div className="mt-3">
                    <p className="text-xs font-medium text-[var(--color-foreground)]">
                      {mlEvalStrings.probabilitiesTitle}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {predictResult.probabilities.classes.map((cls, i) => (
                        <span key={i} className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]">
                          {fmtN(mlEvalStrings.classChipTemplate, [String(cls)])}
                        </span>
                      ))}
                    </div>
                    <div className="mt-2 overflow-hidden rounded-lg border border-[var(--color-border)]">
                      <div className="max-h-48 overflow-auto">
                        <table className="w-full border-collapse text-[11px]">
                          <thead className="sticky top-0 bg-[var(--color-muted)]">
                            <tr>
                              <th scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold">{mlEvalStrings.headerRow}</th>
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
                      {fmtN(mlEvalStrings.probabilitiesRowsNoteTemplate, [
                        String(predictResult.probabilities.rows.length),
                        String(
                          Math.min(
                            6,
                            predictResult.probabilities.classes.length,
                          ),
                        ),
                        String(predictResult.probabilities.classes.length),
                      ])}
                    </p>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    {mlEvalStrings.noProbabilitiesNote}
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                {mlEvalStrings.emptyState}
              </p>
            )}
          </CardContent>
        </Card>
        </>
      )}

      {stage === "compare" && (
        <>
        <Card>
          <CardContent>
            <div className="flex items-center gap-3">
              <Button size="sm" variant="outline" onClick={() => void refreshTrained()}>
                <GitCompare aria-hidden className="h-4 w-4" />
                {compareStrings.refreshButton}
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {fmtN(compareStrings.sessionCountTemplate, [
                  String(trainedModels.length),
                ])}
              </span>
            </div>
            {trainedListError !== null ? <div className="mt-3"><ErrorBanner message={trainedListError} /></div> : null}
            <div className="mt-3 overflow-hidden rounded-lg border border-[var(--color-border)]">
              <div className="max-h-64 overflow-auto">
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 bg-[var(--color-muted)]">
                    <tr>
                      {[compareStrings.headerName, "model_id", compareStrings.headerTask, "CV mean", "CV std", "CV scores", "fit s", "train rows", compareStrings.headerCreated].map((header) => (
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
                          {compareStrings.emptyRow}
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              {compareStrings.sortNote}
            </p>
          </CardContent>
        </Card>
        <RunLineage className="mt-4" />
        <ModelRegistry className="mt-4" />
        </>
      )}

      {stage === "applicability-domain" && (
        <>
        <Card>
          <CardContent>
            {selectedTrained === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {adStrings.emptyState}
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={adAssembleBusy}
                    onClick={() => void handleAssembleXTest()}
                  >
                    {adAssembleBusy
                      ? adStrings.assemblingButton
                      : adStrings.assembleButton}
                  </Button>
                  {adAssembleBusy ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={handleCancelAssembleXTest}
                    >
                      {adStrings.cancelAssemblyButton}
                    </Button>
                  ) : null}
                  <span className="text-xs text-[var(--color-muted-foreground)]">
                    {fmtN(adStrings.modelLineTemplate, [
                      selectedTrained.name,
                      String(selectedTrained.features.length),
                      selectedTrained.dataset_id,
                    ])}
                  </span>
                  {adAssembly !== null ? (
                    <span className="text-xs text-[var(--color-muted-foreground)]">
                      {fmtN(adStrings.assemblyLineTemplate, [
                        String(adAssembly.rows),
                        String(adAssembly.datasetRows),
                      ])}
                      {adAssembly.truncated ? adStrings.assemblyTruncatedNote : ""}
                      {adAssembly.skipped > 0
                        ? fmtN(adStrings.assemblySkippedSuffixTemplate, [
                            String(adAssembly.skipped),
                          ])
                        : ""}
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
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    ad_space
                    <select
                      value={adSpaceKind}
                      onChange={(event) =>
                        setAdSpaceKind(
                          event.target.value as
                            | "auto"
                            | "full"
                            | "subset"
                            | "pca",
                        )
                      }
                      className="mt-1 w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    >
                      <option value="auto">auto</option>
                      <option value="full">full</option>
                      <option value="subset">subset</option>
                      <option value="pca">pca</option>
                    </select>
                  </label>
                  {adSpaceKind === "subset" ? (
                    <label className="text-xs text-[var(--color-muted-foreground)]">
                      features
                      <input
                        type="text"
                        value={adSpaceFeatures}
                        onChange={(event) => setAdSpaceFeatures(event.target.value)}
                        placeholder="f0, f1, f2 (ordered)"
                        className="mt-1 w-48 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                      />
                    </label>
                  ) : null}
                  {adSpaceKind === "pca" ? (
                    <label className="text-xs text-[var(--color-muted-foreground)]">
                      n_components
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={adSpaceComponents}
                        onChange={(event) =>
                          setAdSpaceComponents(Number(event.target.value))
                        }
                        className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                      />
                    </label>
                  ) : null}
                  <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                    <input
                      type="checkbox"
                      checked={adUncertainty}
                      onChange={(event) => setAdUncertainty(event.target.checked)}
                      className="h-4 w-4"
                    />
                    {adStrings.uncertaintyToggleLabel}
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                    <input
                      type="checkbox"
                      checked={adFigure}
                      onChange={(event) => setAdFigure(event.target.checked)}
                      className="h-4 w-4"
                    />
                    {adStrings.figureToggleLabel}
                  </label>
                  <Button
                    size="sm"
                    disabled={
                      (adXTest === null && adDatasetXTest === null) || adBusy
                    }
                    onClick={() => void handleAnalyze()}
                  >
                    <Radar aria-hidden className="h-4 w-4" />
                    {adBusy ? adStrings.submittingLabel : adStrings.analyzeButton}
                  </Button>
                </div>
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(adStrings.analyzeNoteTemplate, [String(AD_MAX_FEATURES)])}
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
                      {adStrings.williamsHeader}
                    </span>
                    <span className="rounded-md bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
                      {adStrings.williamsBadge}
                    </span>
                  </div>
                  {!isRegressionModel ? (
                    <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                      {adStrings.williamsNotRegressionNote}
                    </p>
                  ) : (
                    <>
                      <div className="mt-3 flex flex-wrap items-end gap-3">
                        <label className="text-xs text-[var(--color-muted-foreground)]">
                          {adStrings.residualLimitLabel}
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
                          {adStrings.figureToggleLabel}
                        </label>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={williamsBusy}
                          onClick={() => void handleWilliams()}
                        >
                          {williamsBusy ? adStrings.submittingLabel : adStrings.williamsButton}
                        </Button>
                      </div>
                      <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                        {fmtN(adStrings.williamsNoteTemplate, [
                          String(williamsResidualLimit),
                          adXTest !== null || adDatasetXTest !== null
                            ? adStrings.williamsOverXTest
                            : adStrings.williamsOverTrainOnly,
                        ])}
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
                  {adStrings.knnHeader}
                </span>
                <span className="rounded-md bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
                  {adStrings.knnBadge}
                </span>
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {adStrings.knnTrainLabel}
                  <textarea
                    aria-label={adStrings.knnTrainMatrixAria}
                    value={knnTrainText}
                    onChange={(event) => setKnnTrainText(event.target.value)}
                    rows={6}
                    spellCheck={false}
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {adStrings.knnTestLabel}
                  <textarea
                    aria-label={adStrings.knnTestMatrixAria}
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
                    aria-label={adStrings.knnMetricAria}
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
                  {knnBusy ? adStrings.knnRunningLabel : adStrings.knnButton}
                </Button>
              </div>
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                {adStrings.knnNote}
              </p>
              {knnError !== null ? <div className="mt-3"><ErrorBanner message={knnError} /></div> : null}
              {knnResult !== null ? (
                <div className="mt-3">
                  <p className="text-xs text-[var(--color-foreground)]">
                    {fmtN(adStrings.knnResultLineTemplate, [
                      String(knnResult.k),
                      formatValue(knnResult.percentile),
                      formatValue(knnResult.distance_threshold),
                      formatValue(knnResult.train_knn_mean),
                      String(knnResult.n_inside),
                      String(knnResult.n_test),
                      String(knnResult.n_train),
                      String(knnResult.n_test),
                    ])}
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
                            <td className="px-2 py-0.5">{row.inside_ad ? adStrings.insideVerdict : adStrings.outsideVerdict}</td>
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
                  {adStrings.boxHeader}
                </span>
                <span className="rounded-md bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
                  {adStrings.boxBadge}
                </span>
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {adStrings.boxMetadataLabel}
                  <textarea
                    aria-label={adStrings.boxMetadataAria}
                    value={boxMetadataText}
                    onChange={(event) => setBoxMetadataText(event.target.value)}
                    rows={8}
                    spellCheck={false}
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                  />
                </label>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {adStrings.boxRowsLabel}
                  <textarea
                    aria-label={adStrings.boxRowsAria}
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
                  {adStrings.boxBridgeLabel}
                  <select
                    aria-label={adStrings.boxBridgeDatasetAria}
                    value={boxBridgeDatasetId}
                    onChange={(event) => setBoxBridgeDatasetId(event.target.value)}
                    className="mt-1 block w-56 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  >
                    <option value="">{adStrings.boxBridgeNoneOption}</option>
                    {datasets.map((entry) => (
                      <option key={entry.dataset_id} value={entry.dataset_id}>
                        {fmtN(adStrings.datasetOptionTemplate, [
                          entry.name,
                          String(entry.shape[0]),
                        ])}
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
                  {boxBridgeBusy ? adStrings.boxAssemblingLabel : adStrings.boxBridgeButton}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={boxBusy}
                  onClick={() => void handleBoxCheck()}
                >
                  {boxBusy ? adStrings.boxCheckingLabel : adStrings.boxButton}
                </Button>
              </div>
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                {adStrings.boxNote}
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
                      {fmtN(adStrings.boxNotCheckedTemplate, [
                        String(boxResult.reason ?? ""),
                        String(boxResult.n_rows),
                      ])}
                    </p>
                  ) : (
                    <div className="text-xs text-[var(--color-foreground)]">
                      <p>
                        {fmtN(adStrings.boxOutsideTemplate, [
                          String(boxResult.n_out),
                          String(boxResult.n_rows),
                          formatValue((boxResult.fraction_out ?? 0) * 100),
                        ])}
                      </p>
                      {boxResult.below !== null &&
                      Object.keys(boxResult.below).length > 0 ? (
                        <p className="mt-1 text-[var(--color-muted-foreground)]">
                          {adStrings.boxBelowLead}
                          {Object.entries(boxResult.below)
                            .map(([name, count]) => `${name} ×${count}`)
                            .join(" · ")}
                        </p>
                      ) : null}
                      {boxResult.above !== null &&
                      Object.keys(boxResult.above).length > 0 ? (
                        <p className="mt-1 text-[var(--color-muted-foreground)]">
                          {adStrings.boxAboveLead}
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
                  {adStrings.driftHeader}
                </span>
                <span className="rounded-md bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
                  {adStrings.driftBadge}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {adStrings.driftReferenceLabel}
                  <select
                    aria-label={adStrings.driftReferenceKindAria}
                    value={driftRefKind}
                    onChange={(event) =>
                      setDriftRefKind(event.target.value as "model" | "dataset")
                    }
                    className="mt-1 block w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  >
                    <option value="model">{adStrings.driftRefModelOption}</option>
                    <option value="dataset">{adStrings.driftRefDatasetOption}</option>
                  </select>
                </label>
                {driftRefKind === "model" ? (
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    {adStrings.driftModelLabel}
                    <select
                      aria-label={adStrings.driftReferenceModelAria}
                      value={driftModelId}
                      onChange={(event) => setDriftModelId(event.target.value)}
                      className="mt-1 block w-56 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    >
                      <option value="">{adStrings.driftNoModelOption}</option>
                      {trainedModels.map((model) => (
                        <option key={model.model_id} value={model.model_id}>
                          {fmtN(adStrings.datasetOptionTemplate, [
                            model.name,
                            String(model.n_train_rows),
                          ])}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    {adStrings.driftDatasetLabel}
                    <select
                      aria-label={adStrings.driftReferenceDatasetAria}
                      value={driftDatasetId}
                      onChange={(event) => setDriftDatasetId(event.target.value)}
                      className="mt-1 block w-56 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    >
                      <option value="">{adStrings.driftNoDatasetOption}</option>
                      {datasets.map((entry) => (
                        <option key={entry.dataset_id} value={entry.dataset_id}>
                          {fmtN(adStrings.datasetOptionTemplate, [
                            entry.name,
                            String(entry.shape[0]),
                          ])}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {adStrings.driftCurrentLabel}
                  <select
                    aria-label={adStrings.driftCurrentDatasetAria}
                    value={driftCurrentDatasetId}
                    onChange={(event) => setDriftCurrentDatasetId(event.target.value)}
                    className="mt-1 block w-56 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  >
                    <option value="">{adStrings.driftNoDatasetOption}</option>
                    {datasets.map((entry) => (
                      <option key={entry.dataset_id} value={entry.dataset_id}>
                        {fmtN(adStrings.datasetOptionTemplate, [
                          entry.name,
                          String(entry.shape[0]),
                        ])}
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
                  {driftBusy ? adStrings.driftScoringLabel : adStrings.driftButton}
                </Button>
              </div>
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                {fmtN(adStrings.driftNoteTemplate, [
                  driftResult === null
                    ? adStrings.driftThresholdsDefault
                    : fmtN(adStrings.driftThresholdsTemplate, [
                        formatValue(driftResult.warn_psi),
                        formatValue(driftResult.warn_psi),
                        formatValue(driftResult.shift_psi),
                        formatValue(driftResult.shift_psi),
                      ]),
                ])}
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
                          {fmtN(adStrings.driftShiftedTemplate, [
                            String(driftResult.n_drifted),
                            String(driftResult.n_features),
                          ])}
                        </span>
                        {fmtN(adStrings.driftShareSuffixTemplate, [
                          formatValue(driftResult.drift_share * 100),
                        ])}
                      </>
                    ) : driftResult.n_features === 0 ? (
                      adStrings.driftNoSharedLead
                    ) : (
                      adStrings.driftNoShiftLead
                    )}
                    {driftResult.summary.split("\n")[0]}
                  </p>
                  {driftResult.features.length > 0 ? (
                    <>
                      <div className="mt-2">
                        <p className="mb-1 text-xs font-medium text-[var(--color-foreground)]">
                          {adStrings.driftPsiChartTitle}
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
                      {adStrings.driftEmptyNote}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    {fmtN(adStrings.driftReferenceLineTemplate, [
                      driftResult.reference.kind === "model"
                        ? fmtN(adStrings.driftRefModelPhraseTemplate, [
                            String(driftResult.reference.name ?? ""),
                            String(driftResult.reference.n_reference_rows),
                          ])
                        : fmtN(adStrings.driftRefDatasetPhraseTemplate, [
                            String(driftResult.reference.name ?? ""),
                            String(driftResult.reference.n_reference_rows),
                          ]),
                      String(driftResult.current.name ?? ""),
                      String(driftResult.current.n_rows),
                    ])}
                  </p>
                </div>
              ) : null}
            </div>
          </CardContent>
        </Card>
        </>
      )}

      {stage === "admet-profile" && (
        <>
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {admetStrings.introNote}
              {admetRegistry !== null ? (
                <>
                  {" "}
                  {fmtN(admetStrings.registryLineTemplate, [
                    String(admetRegistry.endpoints.length),
                    String(admetRegistry.categories.length),
                    admetRegistry.categories.join(" · "),
                    String(admetRegistry.low_confidence_endpoints.length),
                  ])}
                </>
              ) : null}
            </p>
            <div className="mt-4 grid gap-3 md:grid-cols-[1fr_auto]">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {fmtN(admetStrings.smilesLabelTemplate, [
                  String(ADMET_MAX_SMILES),
                ])}
                <textarea
                  value={admetSmilesText}
                  onChange={(event) => setAdmetSmilesText(event.target.value)}
                  rows={3}
                  spellCheck={false}
                  aria-label={admetStrings.smilesBatchAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                />
              </label>
              <div className="flex items-end">
                <Button
                  size="sm"
                  onClick={() => void handleAdmetScore()}
                  disabled={admetBusy}
                >
                  {admetBusy
                    ? admetStrings.scoringLabel
                    : admetStrings.scoreButton}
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
                  {fmtN(admetStrings.resultLineTemplate, [
                    String(admetResult.n_valid),
                    String(admetResult.n_invalid),
                    admetResult.provenance.backend,
                    String(admetResult.provenance.shipped_ensembles),
                  ])}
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
        <Card>
          <CardContent>
            <h3 className="text-sm font-semibold">
              {mpoStrings.cardTitle}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {mpoStrings.introNote}
              {mpoRegistry !== null ? (
                <>
                  {" "}
                  {fmtN(mpoStrings.registryLineTemplate, [
                    String(mpoRegistry.goals.length),
                    String(mpoRegistry.physchem_properties.length),
                    mpoRegistry.schema,
                  ])}
                </>
              ) : null}
            </p>
            <div className="mt-4">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {fmtN(mpoStrings.smilesLabelTemplate, [
                  String(MPO_MAX_SMILES),
                ])}
                <textarea
                  value={mpoSmilesText}
                  onChange={(event) => setMpoSmilesText(event.target.value)}
                  rows={3}
                  spellCheck={false}
                  aria-label={mpoStrings.smilesAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                />
              </label>
            </div>
            <div className="mt-4">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-semibold">
                  {mpoStrings.constraintsTitle}
                </h4>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setMpoConstraints((current) => [
                      ...current,
                      {
                        property: "tpsa",
                        goal: "maximize",
                        low: "0",
                        high: "140",
                        target: "",
                        weight: "1",
                        exponent: "1",
                        required: false,
                      },
                    ])
                  }
                >
                  {mpoStrings.addConstraintButton}
                </Button>
              </div>
              <div
                className="mt-2 overflow-x-auto"
                role="group"
                aria-label={mpoStrings.constraintsAria}
              >
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr>
                      <th className="px-1 py-1">{mpoStrings.colProperty}</th>
                      <th className="px-1 py-1">{mpoStrings.colGoal}</th>
                      <th className="px-1 py-1">{mpoStrings.colLow}</th>
                      <th className="px-1 py-1">{mpoStrings.colHigh}</th>
                      <th className="px-1 py-1">{mpoStrings.colTarget}</th>
                      <th className="px-1 py-1">{mpoStrings.colWeight}</th>
                      <th className="px-1 py-1">{mpoStrings.colRequired}</th>
                      <th className="px-1 py-1">{mpoStrings.colActions}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mpoConstraints.map((draft, index) => (
                      <tr key={index}>
                        <td className="px-1 py-1">
                          <select
                            value={draft.property}
                            aria-label={fmtN(mpoStrings.propertyAriaTemplate, [
                              String(index + 1),
                            ])}
                            onChange={(event) =>
                              setMpoConstraints((current) =>
                                current.map((item, i) =>
                                  i === index
                                    ? { ...item, property: event.target.value }
                                    : item,
                                ),
                              )
                            }
                            className="rounded border border-[var(--color-border)] bg-[var(--color-background)] p-1"
                          >
                            {mpoPropertyOptions.map((prop) => (
                              <option key={prop} value={prop}>
                                {prop}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-1 py-1">
                          <select
                            value={draft.goal}
                            aria-label={fmtN(mpoStrings.goalAriaTemplate, [
                              String(index + 1),
                            ])}
                            onChange={(event) =>
                              setMpoConstraints((current) =>
                                current.map((item, i) =>
                                  i === index
                                    ? {
                                        ...item,
                                        goal: event.target.value as MpoConstraintDraft["goal"],
                                      }
                                    : item,
                                ),
                              )
                            }
                            className="rounded border border-[var(--color-border)] bg-[var(--color-background)] p-1"
                          >
                            {mpoGoalOptions.map((goal) => (
                              <option key={goal} value={goal}>
                                {goal}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="number"
                            step="any"
                            value={draft.low}
                            aria-label={fmtN(mpoStrings.lowAriaTemplate, [
                              String(index + 1),
                            ])}
                            onChange={(event) =>
                              setMpoConstraints((current) =>
                                current.map((item, i) =>
                                  i === index
                                    ? { ...item, low: event.target.value }
                                    : item,
                                ),
                              )
                            }
                            className="w-20 rounded border border-[var(--color-border)] bg-[var(--color-background)] p-1"
                          />
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="number"
                            step="any"
                            value={draft.high}
                            aria-label={fmtN(mpoStrings.highAriaTemplate, [
                              String(index + 1),
                            ])}
                            onChange={(event) =>
                              setMpoConstraints((current) =>
                                current.map((item, i) =>
                                  i === index
                                    ? { ...item, high: event.target.value }
                                    : item,
                                ),
                              )
                            }
                            className="w-20 rounded border border-[var(--color-border)] bg-[var(--color-background)] p-1"
                          />
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="number"
                            step="any"
                            value={draft.target}
                            aria-label={fmtN(mpoStrings.targetAriaTemplate, [
                              String(index + 1),
                            ])}
                            onChange={(event) =>
                              setMpoConstraints((current) =>
                                current.map((item, i) =>
                                  i === index
                                    ? { ...item, target: event.target.value }
                                    : item,
                                ),
                              )
                            }
                            className="w-20 rounded border border-[var(--color-border)] bg-[var(--color-background)] p-1"
                          />
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="number"
                            step="any"
                            value={draft.weight}
                            aria-label={fmtN(mpoStrings.weightAriaTemplate, [
                              String(index + 1),
                            ])}
                            onChange={(event) =>
                              setMpoConstraints((current) =>
                                current.map((item, i) =>
                                  i === index
                                    ? { ...item, weight: event.target.value }
                                    : item,
                                ),
                              )
                            }
                            className="w-16 rounded border border-[var(--color-border)] bg-[var(--color-background)] p-1"
                          />
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="checkbox"
                            checked={draft.required}
                            onChange={(event) =>
                              setMpoConstraints((current) =>
                                current.map((item, i) =>
                                  i === index
                                    ? { ...item, required: event.target.checked }
                                    : item,
                                ),
                              )
                            }
                          />
                        </td>
                        <td className="px-1 py-1">
                          <Button
                            size="sm"
                            variant="outline"
                            aria-label={fmtN(
                              mpoStrings.removeConstraintAriaTemplate,
                              [String(index + 1)],
                            )}
                            onClick={() =>
                              setMpoConstraints((current) =>
                                current.filter((_, i) => i !== index),
                              )
                            }
                          >
                            ×
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <Button
                size="sm"
                onClick={() => void handleMpoScore()}
                disabled={mpoBusy}
              >
                {mpoBusy ? mpoStrings.scoringLabel : mpoStrings.scoreButton}
              </Button>
            </div>
            {mpoError !== null ? (
              <div className="mt-3">
                <ErrorBanner message={mpoError} />
              </div>
            ) : null}
            {mpoResult !== null ? (
              <>
                <p className="mt-4 text-xs text-[var(--color-foreground)]">
                  {fmtN(mpoStrings.resultLineTemplate, [
                    String(mpoResult.n_rows),
                    String(mpoResult.n_valid),
                    String(mpoResult.n_invalid),
                    String(mpoResult.n_feasible),
                    mpoResult.provenance.backend,
                    String(mpoResult.provenance.shipped_models),
                  ])}
                </p>
                {mpoResult.best !== null ? (
                  <p className="mt-2 text-xs text-[var(--color-foreground)]">
                    {fmtN(mpoStrings.bestLineTemplate, [
                      mpoResult.best.smiles,
                      mpoResult.best.score.toFixed(3),
                    ])}
                  </p>
                ) : (
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    {mpoStrings.noFeasible}
                  </p>
                )}
                {mpoResult.invalid_rows.length > 0 ? (
                  <div className="mt-3">
                    <h5 className="text-xs font-semibold">
                      {mpoStrings.invalidTitle}
                    </h5>
                    <ul className="mt-1 space-y-1 text-xs text-[var(--color-muted-foreground)]">
                      {mpoResult.invalid_rows.map((bad) => (
                        <li key={`${bad.row}-${bad.smiles}`}>
                          {fmtN(mpoStrings.invalidRowTemplate, [
                            String(bad.row),
                            bad.smiles,
                            bad.reason,
                          ])}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {mpoResult.rows.length > 0 ? (
                  <div className="mt-3 overflow-x-auto">
                    <h5 className="text-xs font-semibold">
                      {fmtN(mpoStrings.rankingTitleTemplate, [
                        String(mpoResult.rows.length),
                        String(mpoResult.n_valid),
                        mpoResult.rows_truncated
                          ? mpoStrings.truncatedSuffix
                          : "",
                      ])}
                    </h5>
                    <table className="mt-1 w-full text-left text-xs">
                      <thead>
                        <tr>
                          <th className="px-1 py-1">{mpoStrings.colRank}</th>
                          <th className="px-1 py-1">{mpoStrings.colSmiles}</th>
                          <th className="px-1 py-1">{mpoStrings.colScore}</th>
                          <th className="px-1 py-1">{mpoStrings.colFeasible}</th>
                          <th className="px-1 py-1">{mpoStrings.colViolations}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {mpoResult.rows.map((row, index) => (
                          <tr key={`${row.row}-${row.smiles}`}>
                            <td className="px-1 py-1">{index + 1}</td>
                            <td className="px-1 py-1 font-mono">{row.smiles}</td>
                            <td className="px-1 py-1">{row.score.toFixed(3)}</td>
                            <td className="px-1 py-1">
                              {row.feasible ? "yes" : "no"}
                            </td>
                            <td className="px-1 py-1">
                              {row.violations.join("; ")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {mpoResult.provenance.disclaimer}
                </p>
              </>
            ) : null}
          </CardContent>
        </Card>
        </>
      )}

      {stage === "drug-target-interaction" && (
        <>
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {dtaStrings.introNote}
              {dtaRegistry !== null ? (
                <>
                  {" "}
                  {fmtN(dtaStrings.registryLineTemplate, [
                    String(dtaRegistry.alphabets.protein.n_symbols),
                    String(dtaRegistry.alphabets.smiles_isomeric.n_symbols),
                    String(dtaRegistry.alphabets.smiles_canonical.n_symbols),
                    String(dtaRegistry.ligand_features.n_bits),
                    String(dtaRegistry.protein_features.n_base),
                    String(dtaRegistry.paired_width.base),
                    String(dtaRegistry.paired_width.with_dipeptides),
                  ])}
                </>
              ) : null}
            </p>
            <div className="mt-4 grid gap-3 md:grid-cols-[1fr_auto]">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {fmtN(dtaStrings.pairsLabelTemplate, [
                  String(DTA_MAX_PAIRS),
                ])}
                <textarea
                  value={dtaPairsText}
                  onChange={(event) => setDtaPairsText(event.target.value)}
                  rows={4}
                  spellCheck={false}
                  aria-label={dtaStrings.pairsBatchAria}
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
                  {dtaStrings.dipeptideToggleLabel}
                </label>
                <Button
                  size="sm"
                  onClick={() => void handleDtaFeatures()}
                  disabled={dtaBusy}
                >
                  {dtaBusy
                    ? dtaStrings.featurizingLabel
                    : dtaStrings.featurizeButton}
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
                  {fmtN(dtaStrings.resultLineTemplate, [
                    String(dtaResult.n_pairs),
                    String(dtaResult.n_kept),
                    String(dtaResult.n_dropped),
                    String(dtaResult.n_features),
                    String(dtaResult.n_ligand_features),
                    String(dtaResult.n_protein_features),
                  ])}
                  {dtaResult.affinity !== null
                    ? fmtN(dtaStrings.affinitySuffixTemplate, [
                        String(dtaResult.affinity.n),
                        String(dtaResult.affinity.min),
                        String(dtaResult.affinity.max),
                        dtaResult.affinity.mean.toFixed(2),
                      ])
                    : dtaStrings.noAffinitySuffix}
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
                    {fmtN(dtaStrings.droppedRowTemplate, [
                      String(drop.index + 1),
                      drop.smiles,
                      drop.reason,
                    ])}
                  </p>
                ))}
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(dtaStrings.provenanceLineTemplate, [
                    dtaResult.provenance.backend,
                    String(dtaResult.provenance.shipped_checkpoints),
                    dtaResult.provenance.disclaimer,
                  ])}
                </p>
              </>
            ) : null}
          </CardContent>
        </Card>
        </>
      )}

      {stage === "drug-repurposing" && (
        <>
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {repurposingStrings.introNote}
              {rpRegistry !== null ? (
                <>
                  {" "}
                  {fmtN(repurposingStrings.registryLineTemplate, [
                    rpRegistry.split_strategies.within_table.join(" · "),
                    String(rpRegistry.metrics.keys.length),
                    String(rpRegistry.metrics.threshold),
                    rpRegistry.repurposing.schema.join(" / "),
                    rpRegistry.repurposing.ordering,
                  ])}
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
                  label={repurposingStrings[field.labelKey]}
                  explanation={repurposingStrings[field.explanationKey]}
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
                {rpBusy
                  ? repurposingStrings.fittingLabel
                  : repurposingStrings.runScreenButton}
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
                  {fmtN(repurposingStrings.resultLineTemplate, [
                    String(rpResult.screen.n_cells),
                    String(rpResult.screen.n_drugs),
                    String(rpResult.screen.n_observed),
                    String(rpResult.screen.n_entries),
                    (rpResult.screen.observed_fraction * 100).toFixed(0),
                    String(rpResult.training.epochs_run),
                    String(rpResult.training.max_epochs),
                    rpResult.training.observed_rmse?.toFixed(3) ?? "n/a",
                    rpResult.training.stopped_early
                      ? repurposingStrings.stoppedEarlySuffix
                      : "",
                    rpResult.metrics.rmse?.toFixed(3) ?? "null",
                    rpResult.metrics.accuracy?.toFixed(3) ?? "null",
                  ])}
                </p>
                {Object.entries(rpResult.candidates.per_profile).map(
                  ([cellLine, rows]) => (
                    <div key={cellLine} className="mt-3">
                      <p className="text-xs font-medium text-[var(--color-foreground)]">
                        {fmtN(repurposingStrings.profileHeaderTemplate, [
                          cellLine,
                          String(rows.length),
                          String(rpResult.screen.n_drugs),
                        ])}
                      </p>
                      <table className="mt-1 w-full text-xs">
                        <thead>
                          <tr className="text-[var(--color-muted-foreground)]">
                            <th className="py-1 text-left font-normal">
                              {repurposingStrings.headerRank}
                            </th>
                            <th className="text-left font-normal">
                              {repurposingStrings.headerDrug}
                            </th>
                            <th className="text-right font-normal">
                              {repurposingStrings.headerPredicted}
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
                  {fmtN(repurposingStrings.provenanceLineTemplate, [
                    rpResult.provenance.backend,
                    String(rpResult.provenance.shipped_checkpoints),
                    rpResult.provenance.screen,
                    rpResult.provenance.disclaimer,
                  ])}
                </p>
              </>
            ) : null}
          </CardContent>
        </Card>
        </>
      )}

      {stage === "drug-response" && (
        <>
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {drugResponseStrings.introNote}
              {drRegistry !== null ? (
                <>
                  {" "}
                  {fmtN(drugResponseStrings.registryLineTemplate, [
                    String(drRegistry.metrics.keys.length),
                    drRegistry.sensitivity_ranking.schema.join(" / "),
                    drRegistry.sensitivity_ranking.ordering,
                    drRegistry.cross_validation.rule,
                  ])}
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
                  label={drugResponseStrings[field.labelKey]}
                  explanation={drugResponseStrings[field.explanationKey]}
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
                {drBusy
                  ? drugResponseStrings.fittingLabel
                  : drugResponseStrings.runAnalysisButton}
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
                  {fmtN(drugResponseStrings.resultLineTemplate, [
                    String(drResult.screen.n_cells),
                    String(drResult.screen.n_drugs),
                    String(drResult.screen.n_observed),
                    String(drResult.screen.n_entries),
                    (drResult.screen.observed_fraction * 100).toFixed(0),
                    String(drResult.training.epochs_run),
                    String(drResult.training.max_epochs),
                    drResult.training.final_loss?.toFixed(4) ?? "n/a",
                    drResult.training.pearson_r?.toFixed(3) ?? "null",
                    drResult.metrics.rmse?.toFixed(3) ?? "null",
                    String(drResult.cross_validation.n_folds),
                    drResult.cross_validation.summary.rmse?.toFixed(3) ??
                      "null",
                  ])}
                </p>
                {Object.entries(drResult.ranking.per_cell).map(
                  ([cellLine, rows]) => (
                    <div key={cellLine} className="mt-3">
                      <p className="text-xs font-medium text-[var(--color-foreground)]">
                        {fmtN(drugResponseStrings.profileHeaderTemplate, [
                          cellLine,
                          String(rows.length),
                          String(drResult.screen.n_drugs),
                        ])}
                      </p>
                      <table className="mt-1 w-full text-xs">
                        <thead>
                          <tr className="text-[var(--color-muted-foreground)]">
                            <th className="py-1 text-left font-normal">
                              {drugResponseStrings.headerRank}
                            </th>
                            <th className="text-left font-normal">
                              {drugResponseStrings.headerDrug}
                            </th>
                            <th className="text-right font-normal">
                              {drugResponseStrings.headerPredicted}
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
                        {fmtN(drugResponseStrings.biomarkerHeaderTemplate, [
                          drug,
                          String(rows.length),
                        ])}
                      </p>
                      <table className="mt-1 w-full text-xs">
                        <thead>
                          <tr className="text-[var(--color-muted-foreground)]">
                            <th className="py-1 text-left font-normal">
                              {drugResponseStrings.headerFeature}
                            </th>
                            <th className="text-right font-normal">
                              {drugResponseStrings.headerWeight}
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
                  {fmtN(drugResponseStrings.provenanceLineTemplate, [
                    drResult.provenance.backend,
                    String(drResult.provenance.shipped_checkpoints),
                    drResult.provenance.screen,
                    drResult.provenance.disclaimer,
                  ])}
                </p>
              </>
            ) : null}
          </CardContent>
        </Card>
        </>
      )}

      {stage === "pharmacogenomics" && (
        <>
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {pgxStrings.introNote}
              {pgRegistry !== null ? (
                <>
                  {" "}
                  {fmtN(pgxStrings.registryLineTemplate, [
                    pgRegistry.multiple_testing.percent_convention,
                  ])}
                </>
              ) : null}
            </p>
            {/* part23 Stage D §6.3/§6.4 — the same shared-input contract
                (see PG_FIELDS above for the schema provenance). */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {PG_FIELDS.map((field) => (
                <SuggestedValueInput
                  key={field.key}
                  label={pgxStrings[field.labelKey]}
                  explanation={pgxStrings[field.explanationKey]}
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
                {pgBusy
                  ? pgxStrings.analyzingLabel
                  : pgxStrings.runAnovaButton}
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
                  {fmtN(pgxStrings.resultLineTemplate, [
                    String(pgResult.screen.n_cells),
                    String(pgResult.screen.n_drugs),
                    String(pgResult.screen.n_observed),
                    String(pgResult.screen.n_entries),
                    (pgResult.screen.observed_fraction * 100).toFixed(0),
                    String(pgResult.associations.n_rows),
                    String(pgResult.associations.n_drugs_tested),
                    String(pgResult.associations.n_features_tested),
                    String(pgResult.volcano.n_sensitive),
                    String(pgResult.volcano.n_resistant),
                    String(pgResult.volcano.n_not_significant),
                  ])}
                </p>
                <div className="mt-3">
                  <p className="text-xs font-medium text-[var(--color-foreground)]">
                    {fmtN(pgxStrings.topTitleTemplate, [
                      String(pgResult.associations.top.length),
                    ])}
                  </p>
                  <table className="mt-1 w-full text-xs">
                    <thead>
                      <tr className="text-[var(--color-muted-foreground)]">
                        <th className="py-1 text-left font-normal">
                          {pgxStrings.headerDrug}
                        </th>
                        <th className="text-left font-normal">
                          {pgxStrings.headerFeature}
                        </th>
                        <th className="text-right font-normal">
                          {pgxStrings.headerCounts}
                        </th>
                        <th className="text-right font-normal">
                          {pgxStrings.headerDelta}
                        </th>
                        <th className="text-right font-normal">
                          {pgxStrings.headerSignedD}
                        </th>
                        <th className="text-right font-normal">
                          {pgxStrings.headerP}
                        </th>
                        <th className="text-right font-normal">
                          {pgxStrings.headerQ}
                        </th>
                        <th className="text-right font-normal">
                          {pgxStrings.headerFdr}
                        </th>
                        <th className="text-right font-normal">
                          {pgxStrings.headerVerdict}
                        </th>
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
                  {fmtN(pgxStrings.rulerLineTemplate, [
                    pgResult.evaluation.guarded.pearson?.toFixed(3) ?? "null",
                    pgResult.evaluation.guarded.spearman?.toFixed(3) ?? "null",
                    pgResult.evaluation.guarded.kendall?.toFixed(3) ?? "null",
                    pgResult.evaluation.normalized_beyond_drug_mean.pearson?.toFixed(
                      3,
                    ) ?? "null",
                  ])}
                </p>
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(pgxStrings.provenanceLineTemplate, [
                    pgResult.provenance.backend,
                    String(pgResult.provenance.shipped_tables),
                    String(pgResult.provenance.shipped_checkpoints),
                    pgResult.provenance.screen,
                    pgResult.provenance.disclaimer,
                  ])}
                </p>
              </>
            ) : null}
          </CardContent>
        </Card>
        </>
      )}

      {stage === "multiobjective-optimization" && (
        <>
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {mooStrings.introNote}
              {moRegistry !== null ? (
                <>
                  {" "}
                  {fmtN(mooStrings.registryLineTemplate, [
                    Object.keys(moRegistry.tunable_objectives.ledger).join(
                      " · ",
                    ),
                  ])}
                </>
              ) : null}
            </p>
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {mooStrings.modelLabel}
                <input
                  type="text"
                  value={moParams.model}
                  onChange={(event) =>
                    setMoParams((prev) => ({
                      ...prev,
                      model: event.target.value,
                    }))
                  }
                  aria-label={mooStrings.modelAria}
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
                  aria-label={mooStrings.taskAria}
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
                  aria-label={mooStrings.samplerAria}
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
                  aria-label={mooStrings.weightModeAria}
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
                    aria-label={fmtN(mooStrings.objectiveAriaTemplate, [label])}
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
                  label={mooStrings[field.labelKey]}
                  explanation={mooStrings[field.explanationKey]}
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
                {moBusy
                  ? mooStrings.optimizingLabel
                  : mooStrings.runStudyButton}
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
                  {fmtN(mooStrings.resultLineTemplate, [
                    String(moResult.study.n_trials),
                    String(moResult.dataset.n_samples),
                    String(moResult.dataset.n_features),
                    String(moResult.study.n_front),
                    moResult.study.objective_names.join(" vs "),
                    moResult.study.sampler,
                    moResult.study.weight_mode,
                    moResult.indicator.hypervolume?.toFixed(4) ?? "null",
                    moResult.indicator.ref !== null
                      ? fmtN(mooStrings.refSuffixTemplate, [
                          moResult.indicator.ref
                            .map((v) => v.toFixed(3))
                            .join(", "),
                        ])
                      : "",
                    String(moResult.indicator.hypervolume_curve.length),
                  ])}
                </p>
                {moResult.front.length > 0 ? (
                  <div className="mt-3">
                    <p className="text-xs font-medium text-[var(--color-foreground)]">
                      {fmtN(mooStrings.frontTitleTemplate, [
                        String(moResult.front.length),
                      ])}
                    </p>
                    <MoTrialTable
                      rows={moResult.front}
                      objectiveNames={moResult.study.objective_names}
                    />
                  </div>
                ) : null}
                {moResult.front.length > 0 &&
                moResult.study.objective_names.length >= 2 ? (
                  <div className="mt-3">
                    <p className="mb-1 text-xs font-medium text-[var(--color-foreground)]">
                      {fmtN(mooStrings.paretoChartTitleTemplate, [
                        moResult.study.objective_names[0] ?? "",
                        moResult.study.objective_names[1] ?? "",
                        String(moResult.front.length),
                      ])}
                    </p>
                    <PlotlyFigure
                      height={260}
                      ariaLabel={fmtN(mooStrings.paretoChartTitleTemplate, [
                        moResult.study.objective_names[0] ?? "",
                        moResult.study.objective_names[1] ?? "",
                        String(moResult.front.length),
                      ])}
                      data={[
                        {
                          type: "scatter",
                          mode: "markers",
                          name: "front",
                          x: moResult.front.map(
                            (row) => row.values[0] ?? null,
                          ),
                          y: moResult.front.map(
                            (row) => row.values[1] ?? null,
                          ),
                          customdata: moResult.front.map((row) => [
                            row.number,
                            row.crowding ?? null,
                          ]),
                          hovertemplate:
                            "trial %{customdata[0]}<br>%{x:.4f} / %{y:.4f}<br>crowding %{customdata[1]}<extra></extra>",
                          marker: { size: 8 },
                        },
                      ]}
                      layout={{
                        xaxis: {
                          title: {
                            text: moResult.study.objective_names[0] ?? "",
                          },
                        },
                        yaxis: {
                          title: {
                            text: moResult.study.objective_names[1] ?? "",
                          },
                        },
                        margin: { l: 56, r: 12, t: 12, b: 44 },
                      }}
                    />
                    <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                      {mooStrings.paretoChartAxisNote}
                    </p>
                  </div>
                ) : null}
                <div className="mt-3">
                  <p className="text-xs font-medium text-[var(--color-foreground)]">
                    {mooStrings.cornersTitle}
                  </p>
                  {Object.entries(moResult.best_for).map(([name, row]) => (
                    <p
                      key={name}
                      className="mt-1 text-xs text-[var(--color-foreground)]"
                    >
                      {fmtN(mooStrings.bestForLineTemplate, [
                        name,
                        String(row.number),
                        Object.entries(row.params)
                          .map(([k, v]) => `${k}=${v}`)
                          .join(", "),
                        row.values.map((v) => v.toFixed(3)).join(" / "),
                      ])}
                    </p>
                  ))}
                </div>
                {moResult.shortlist.trials.length > 0 ? (
                  <div className="mt-3">
                    <p className="text-xs font-medium text-[var(--color-foreground)]">
                      {fmtN(mooStrings.shortlistTitleTemplate, [
                        String(moResult.shortlist.keep),
                        String(moResult.shortlist.trials.length),
                      ])}
                    </p>
                    <MoTrialTable
                      rows={moResult.shortlist.trials}
                      objectiveNames={moResult.study.objective_names}
                    />
                  </div>
                ) : null}
                <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(mooStrings.provenanceLineTemplate, [
                    moResult.provenance.backend,
                    String(moResult.provenance.shipped_checkpoints),
                    moResult.dataset.label,
                    moResult.provenance.disclaimer,
                  ])}
                </p>
              </>
            ) : null}
          </CardContent>
        </Card>
        </>
      )}

      {stage === "workflow-builder" && (
        <>
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {builderStrings.introNote}
              {wfSteps !== null ? (
                <>
                  {" "}
                  {fmtN(builderStrings.registryLineTemplate, [
                    String(wfSteps.steps.length),
                    String(wfSteps.engine.port_kinds.length),
                    wfSteps.engine.port_kinds.join(" · "),
                  ])}
                </>
              ) : null}
              {" "}
              {builderStrings.syntheticNote}
            </p>
            {wfTemplate !== null ? (
              <div className="mt-3">
                <p className="text-xs font-medium text-[var(--color-foreground)]">
                  {fmtN(builderStrings.templateLineTemplate, [
                    wfTemplate.name,
                    String(wfTemplate.node_count),
                    wfTemplate.nodes.map((n) => n.node_id).join(" → "),
                  ])}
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
                      {" "}
                      {builderStrings.leakageSuffix}
                    </>
                  ) : null}
                </p>
              </div>
            ) : null}
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {builderStrings.templateLabel}
                <select
                  value={wfTemplateId}
                  onChange={(event) =>
                    handleWfTemplateChange(event.target.value)
                  }
                  aria-label={builderStrings.templateAria}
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
                  aria-label={builderStrings.runModeAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  <option value="sync">{builderStrings.syncOptionLabel}</option>
                  <option value="job">{builderStrings.jobOptionLabel}</option>
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {fmtN(builderStrings.seedLabelTemplate, [
                  String(WORKFLOW_MAX_SEED),
                ])}
                <input
                  type="number"
                  value={wfSeed}
                  onChange={(event) => setWfSeed(Number(event.target.value))}
                  aria-label={builderStrings.seedAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {fmtN(builderStrings.recordsLabelTemplate, [
                  String(WORKFLOW_MIN_SYNTHETIC),
                  String(WORKFLOW_MAX_SYNTHETIC),
                ])}
                <input
                  type="number"
                  value={wfNSynthetic}
                  onChange={(event) =>
                    setWfNSynthetic(Number(event.target.value))
                  }
                  aria-label={builderStrings.syntheticRecordsAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                />
              </label>
            </div>
            <label className="mt-3 block text-xs text-[var(--color-muted-foreground)]">
              {builderStrings.specLabel}
              <textarea
                value={wfSpecText}
                onChange={(event) => setWfSpecText(event.target.value)}
                aria-label={builderStrings.specAria}
                rows={8}
                spellCheck={false}
                className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
              />
            </label>
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              {fmtN(builderStrings.runBoundsTemplate, [
                String(WORKFLOW_SYNC_MAX_NODES),
                String(WORKFLOW_JOB_MAX_NODES),
              ])}
            </p>
            <div className="mt-3 flex flex-wrap justify-end gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleWorkflowValidate()}
                disabled={wfBusy}
              >
                {wfBusy ? builderStrings.validatingLabel : builderStrings.validateButton}
              </Button>
              <Button
                size="sm"
                onClick={() => void handleWorkflowRun()}
                disabled={wfBusy}
              >
                {wfBusy ? builderStrings.runningLabel : builderStrings.runButton}
              </Button>
            </div>
            <div className="mt-3 flex flex-wrap items-end justify-end gap-2">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {builderStrings.batchSeedsLabel}
                <input
                  value={wfBatchSeedsText}
                  onChange={(event) =>
                    setWfBatchSeedsText(event.target.value)
                  }
                  aria-label={builderStrings.batchSeedsAria}
                  className="mt-1 w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {builderStrings.batchItemsLabel}
                <textarea
                  value={wfBatchItemsText}
                  onChange={(event) =>
                    setWfBatchItemsText(event.target.value)
                  }
                  aria-label={builderStrings.batchItemsAria}
                  rows={2}
                  className="mt-1 block w-96 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                />
              </label>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleWorkflowBatchRun()}
                disabled={wfBusy || wfBatchBusy}
              >
                {wfBatchBusy
                  ? builderStrings.batchRunningLabel
                  : builderStrings.batchRunButton}
              </Button>
            </div>
            {wfError !== null ? (
              <div className="mt-3">
                <ErrorBanner message={wfError} />
              </div>
            ) : null}
            {wfBatch !== null ? (
              <div className="mt-3">
                <p className="text-xs font-medium text-[var(--color-foreground)]">
                  {fmtN(builderStrings.batchResultTemplate, [
                    String(wfBatch.count),
                  ])}
                </p>
                <ul className="mt-1 space-y-1 font-mono text-xs">
                  {wfBatch.mode === "sync"
                    ? wfBatch.batches.map((batch) => (
                        <li key={batch.label}>
                          {fmtN(builderStrings.batchSyncRowTemplate, [
                            batch.label,
                            String(batch.seed),
                            batch.run.state,
                            String(batch.run.node_counts["COMPLETED"] ?? 0),
                          ])}
                        </li>
                      ))
                    : wfBatch.jobs.map((job) => (
                        <li key={job.label}>
                          {fmtN(builderStrings.batchJobRowTemplate, [
                            job.label,
                            String(job.seed),
                            job.job_id,
                            job.job_state,
                          ])}
                        </li>
                      ))}
                </ul>
              </div>
            ) : null}
            {wfValidate !== null ? (
              <div className="mt-3">
                <p className="text-xs font-medium text-[var(--color-foreground)]">
                  {wfValidate.valid
                    ? fmtN(builderStrings.validLineTemplate, [
                        String(wfValidate.node_count),
                        wfValidate.spec_digest.slice(0, 16),
                      ])
                    : fmtN(builderStrings.invalidLineTemplate, [
                        String(wfValidate.errors.length),
                      ])}
                </p>
                {wfValidate.topological_order !== null ? (
                  <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                    {fmtN(builderStrings.topologicalLineTemplate, [
                      wfValidate.topological_order.join(" → "),
                    ])}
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
                  {fmtN(builderStrings.runLineTemplate, [
                    wfRun.run_id,
                    wfRun.workflow_name,
                    wfRun.state,
                    String(wfRun.seed),
                    String(wfRun.node_counts["COMPLETED"] ?? 0),
                    String(wfRun.node_counts["FAILED"] ?? 0),
                    String(wfRun.node_counts["SKIPPED"] ?? 0),
                    String(wfRun.node_counts["CANCELLED"] ?? 0),
                  ])}
                </p>
                <div className="mt-2 max-h-72 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-[var(--color-muted-foreground)]">
                        <th className="py-1 text-left font-normal">{builderStrings.headerNode}</th>
                        <th className="text-left font-normal">{builderStrings.headerStep}</th>
                        <th className="text-left font-normal">{builderStrings.headerState}</th>
                        <th className="text-left font-normal">
                          {builderStrings.headerErrorReason}
                        </th>
                        <th className="text-left font-normal">
                          {builderStrings.headerArtifacts}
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
                  {fmtN(builderStrings.reproducibilityTemplate, [
                    wfRun.reproducibility.toolkit_version,
                    wfRun.reproducibility.python,
                    wfRun.reproducibility.implementation,
                    wfRun.reproducibility.platform,
                    wfRun.reproducibility.spec_digest.slice(0, 16),
                    wfRun.reproducibility.determinism_note,
                  ])}
                </p>
              </>
            ) : null}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleWorkflowRunsLedger()}
                disabled={wfLedgerBusy}
              >
                {wfLedgerBusy ? builderStrings.ledgerReadingLabel : builderStrings.ledgerButton}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleWorkflowCompare()}
                disabled={wfCompareBusy || wfCompareIds.length < 2}
              >
                {wfCompareBusy
                  ? builderStrings.compareBusyLabel
                  : fmtN(builderStrings.compareButtonTemplate, [
                      String(wfCompareIds.length),
                    ])}
              </Button>
            </div>
            {wfCompareError !== null ? (
              <div className="mt-2">
                <ErrorBanner message={wfCompareError} />
              </div>
            ) : null}
            {wfCompare !== null ? (
              <div className="mt-3" data-testid="wf-compare">
                <p className="text-xs font-medium text-[var(--color-foreground)]">
                  {fmtN(builderStrings.compareLineTemplate, [
                    wfCompare.workflow_name,
                    String(wfCompare.runs.length),
                    wfCompare.spec_digest.slice(0, 16),
                  ])}
                </p>
                <div className="mt-2 max-h-72 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-[var(--color-muted-foreground)]">
                        <th className="py-1 text-left font-normal">
                          {builderStrings.compareHeaderMetric}
                        </th>
                        <th className="text-left font-normal">
                          {builderStrings.compareHeaderDirection}
                        </th>
                        {wfCompare.runs.map((row) => (
                          <th key={row.run_id} className="text-left font-normal">
                            {fmtN(builderStrings.compareHeaderRunTemplate, [
                              String(row.seed),
                            ])}
                          </th>
                        ))}
                        <th className="text-left font-normal">
                          {builderStrings.compareHeaderBest}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {wfCompare.metrics.map((row) => (
                        <tr
                          key={row.metric}
                          className="border-t border-[var(--color-border)]"
                        >
                          <td className="py-1 font-mono">{row.metric}</td>
                          <td className="font-mono">
                            {row.direction ?? builderStrings.compareNoDirection}
                          </td>
                          {wfCompare.runs.map((runRow) => (
                            <td key={runRow.run_id} className="font-mono">
                              {row.values[runRow.run_id]?.toFixed(4) ?? "—"}
                            </td>
                          ))}
                          <td className="font-mono">
                            {row.best_run_id !== null
                              ? wfCompare.runs.find(
                                  (r) => r.run_id === row.best_run_id,
                                )?.seed !== undefined
                                ? `seed ${String(
                                    wfCompare.runs.find(
                                      (r) => r.run_id === row.best_run_id,
                                    )?.seed,
                                  )}`
                                : row.best_run_id
                              : builderStrings.compareNoDirection}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                  {wfCompare.notice}
                </p>
              </div>
            ) : null}
            {wfRuns !== null ? (
              <div className="mt-3">
                <p className="text-xs font-medium text-[var(--color-foreground)]">
                  {fmtN(builderStrings.ledgerTitleTemplate, [
                    String(wfRuns.runs.length),
                    wfRuns.note,
                  ])}
                </p>
                {wfRuns.runs.length > 0 ? (
                  <table className="mt-1 w-full text-xs">
                    <thead>
                      <tr className="text-[var(--color-muted-foreground)]">
                        <th className="py-1 text-left font-normal">{builderStrings.headerSelect}</th>
                        <th className="text-left font-normal">{builderStrings.headerRun}</th>
                        <th className="text-left font-normal">{builderStrings.headerWorkflow}</th>
                        <th className="text-left font-normal">{builderStrings.headerState}</th>
                        <th className="text-left font-normal">{builderStrings.headerSeed}</th>
                        <th className="text-left font-normal">{builderStrings.headerNodes}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {wfRuns.runs.map((row) => (
                        <Fragment key={row.run_id}>
                          <tr
                            className="cursor-pointer border-t border-[var(--color-border)] hover:bg-[var(--color-accent)]/50"
                            tabIndex={0}
                            aria-label={fmtN(builderStrings.runAriaTemplate, [row.run_id])}
                            onClick={() => void toggleWorkflowRunDetail(row.run_id)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                void toggleWorkflowRunDetail(row.run_id);
                              }
                            }}
                          >
                            <td className="py-1">
                              <input
                                type="checkbox"
                                checked={wfCompareIds.includes(row.run_id)}
                                aria-label={fmtN(builderStrings.selectRunAriaTemplate, [
                                  row.run_id,
                                ])}
                                onClick={(event) => event.stopPropagation()}
                                onChange={() => toggleWorkflowCompareId(row.run_id)}
                              />
                            </td>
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
                              <td colSpan={6} className="px-2 py-2">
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
        </>
      )}

      {stage === "semi-supervised-learning" && (
        <>
        <Card>
          <CardContent>
            {selected === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {semiStrings.selectFirstNote}
              </p>
            ) : !isClassification ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {fmtN(semiStrings.classificationOnlyNoteTemplate, [
                  selected.task ?? "inferred",
                ])}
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
                      <option value="self_training">{semiStrings.methodSelfTrainingOption}</option>
                      <option value="label_spreading">{semiStrings.methodLabelSpreadingOption}</option>
                      <option value="label_propagation">{semiStrings.methodLabelPropagationOption}</option>
                    </select>
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    {semiStrings.baseEstimatorLabel}
                    <select
                      value={ssBaseEstimator}
                      onChange={(event) => setSsBaseEstimator(event.target.value)}
                      className="mt-1 w-44 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    >
                      <option value="">{semiStrings.baseDefaultOption}</option>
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
                    {semiStrings.trainButton}
                  </Button>
                </div>
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {semiStrings.introNote}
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
                      {fmtN(semiStrings.labelsPreviewTemplate, [
                        String(ssResult.labels_preview.length),
                        String(ssResult.n_labels),
                        ssResult.labels_preview.map((label) => formatValue(label)).join(", "),
                      ])}
                      {ssResult.model_id !== null
                        ? fmtN(semiStrings.registeredSuffixTemplate, [
                            ssResult.model_id,
                          ])
                        : semiStrings.noModelSuffix}
                    </p>
                  </div>
                ) : null}

                {/* stage 11b (r303): the held-out evaluation card — the
                    tested-but-non-GUI /evaluate route's first product
                    consumer */}
                <div className="mt-4 rounded-lg border border-[var(--color-border)] p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--color-foreground)]">
                      {semiStrings.heldoutTitle}
                    </span>
                    <span className="rounded-md bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
                      {semiStrings.engineBadge}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <span className="text-xs text-[var(--color-muted-foreground)]">
                      {fmtN(semiStrings.evalSpecNoteTemplate, [ssMethod])}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={ssEvalBusy}
                      onClick={() => void handleSemiEvaluate()}
                    >
                      {ssEvalBusy ? semiStrings.evaluatingLabel : semiStrings.evaluateButton}
                    </Button>
                  </div>
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    {semiStrings.evalNote}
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
                          {semiStrings.heldoutAccuracyLabel}{" "}
                          {ssEvalResult.heldout_accuracy === null ? "—" : ssEvalResult.heldout_accuracy.toFixed(4)}
                        </span>
                        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                          {semiStrings.heldoutF1Label}{" "}
                          {ssEvalResult.heldout_f1_macro === null ? "—" : ssEvalResult.heldout_f1_macro.toFixed(4)}
                        </span>
                        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                          {semiStrings.baselineAccuracyLabel}{" "}
                          {ssEvalResult.baseline_accuracy === null ? "—" : ssEvalResult.baseline_accuracy.toFixed(4)}
                        </span>
                        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                          {semiStrings.baselineF1Label}{" "}
                          {ssEvalResult.baseline_f1_macro === null ? "—" : ssEvalResult.baseline_f1_macro.toFixed(4)}
                        </span>
                        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                          {semiStrings.deltaVsBaselineLabel}{" "}
                          {ssEvalResult.delta_vs_baseline === null
                            ? "—"
                            : `${ssEvalResult.delta_vs_baseline >= 0 ? "+" : ""}${ssEvalResult.delta_vs_baseline.toFixed(4)}`}
                        </span>
                        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                          {semiStrings.repeatsLabel}{" "}
                          {ssEvalResult.n_repeats}
                        </span>
                      </div>
                      {ssEvalResult.delta_vs_baseline !== null && ssEvalResult.delta_vs_baseline < 0 ? (
                        <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                          {semiStrings.negativeDeltaNote}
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
                {semiStrings.selectFirstRegressionNote}
              </p>
            ) : !isRegression ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {fmtN(semiStrings.regressionRefusalNoteTemplate, [
                  selected.task ?? "inferred",
                ])}
              </p>
            ) : (
              <>
                <p className="text-sm font-semibold text-[var(--color-foreground)]">
                  {semiStrings.regressionTitle}
                </p>
                <div className="mt-3 flex flex-wrap items-end gap-3">
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    {semiStrings.baseEstimatorLabel}
                    <select
                      aria-label={semiStrings.regressionBaseEstimatorAria}
                      value={ssrBaseEstimator}
                      onChange={(event) => setSsrBaseEstimator(event.target.value)}
                      className="mt-1 w-44 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    >
                      <option value="">{semiStrings.regressionBaseDefaultOption}</option>
                      {regressionCatalog.map((entry) => (
                        <option key={entry.name} value={entry.name}>{entry.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    mask_fraction
                    <input
                      aria-label={semiStrings.regressionMaskFractionAria}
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
                      aria-label={semiStrings.regressionEnsembleSizeAria}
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
                      aria-label={semiStrings.regressionAcceptQuantileAria}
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
                      aria-label={semiStrings.regressionMaxIterationsAria}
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
                      aria-label={semiStrings.regressionHoldoutFractionAria}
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
                      aria-label={semiStrings.regressionRandomStateAria}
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
                    {ssrBusy ? semiStrings.regressionTrainingLabel : semiStrings.regressionTrainButton}
                  </Button>
                </div>
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {semiStrings.regressionIntroNote}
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
                        {fmtN(semiStrings.labeledRowsTemplate, [
                          String(ssrResult.nLabeledStart),
                          String(ssrResult.nLabeledEnd),
                          String(ssrResult.nPseudoLabeled),
                        ])}
                      </span>
                      <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                        {fmtN(semiStrings.stoppingTemplate, [
                          ssrResult.stoppingReason,
                        ])}
                      </span>
                      <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                        {fmtN(semiStrings.fitSecondsTemplate, [
                          ssrResult.fitSeconds.toFixed(2),
                        ])}
                      </span>
                      <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                        {fmtN(semiStrings.holdoutRowsTemplate, [
                          String(ssrResult.baselineComparison.holdoutSize),
                        ])}
                      </span>
                    </div>
                    <table className="mt-3 w-full text-xs">
                      <caption className="sr-only">
                        {semiStrings.auditCaption}
                      </caption>
                      <thead>
                        <tr className="border-b border-[var(--color-border)] text-left text-[var(--color-muted-foreground)]">
                          <th scope="col" className="px-2 py-1">{semiStrings.headerIter}</th>
                          <th scope="col" className="px-2 py-1">{semiStrings.headerCandidates}</th>
                          <th scope="col" className="px-2 py-1">{semiStrings.headerAccepted}</th>
                          <th scope="col" className="px-2 py-1">{semiStrings.headerRejected}</th>
                          <th scope="col" className="px-2 py-1">{semiStrings.headerMeanSigma}</th>
                          <th scope="col" className="px-2 py-1">{semiStrings.headerThreshold}</th>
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
                        {semiStrings.baselineCaption}
                      </caption>
                      <thead>
                        <tr className="border-b border-[var(--color-border)] text-left text-[var(--color-muted-foreground)]">
                          <th scope="col" className="px-2 py-1">{semiStrings.headerModel}</th>
                          <th scope="col" className="px-2 py-1">{semiStrings.headerMae}</th>
                          <th scope="col" className="px-2 py-1">{semiStrings.headerRmse}</th>
                          <th scope="col" className="px-2 py-1">{semiStrings.headerR2}</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="border-b border-[var(--color-border)]">
                          <td className="px-2 py-1">{semiStrings.rowSupervisedBaseline}</td>
                          <td className="px-2 py-1">{ssrResult.baselineComparison.supervised.mae.toFixed(4)}</td>
                          <td className="px-2 py-1">{ssrResult.baselineComparison.supervised.rmse.toFixed(4)}</td>
                          <td className="px-2 py-1">{ssrResult.baselineComparison.supervised.r2.toFixed(4)}</td>
                        </tr>
                        <tr className="border-b border-[var(--color-border)]">
                          <td className="px-2 py-1">{semiStrings.rowSemiSupervisedRow}</td>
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
        </>
      )}

      {stage === "explainability" && (
        <>
        <Card>
          <CardContent>
            {selectedTrained === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {xaiStrings.selectFirstNote}
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-end gap-3">
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    {xaiStrings.maxRowsLabel}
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
                    {xaiStrings.figureArtifactsLabel}
                  </label>
                  <Button
                    size="sm"
                    disabled={exBusy}
                    onClick={() => void handleExplain()}
                  >
                    <Info aria-hidden className="h-4 w-4" />
                    {exBusy ? xaiStrings.explainingLabel : xaiStrings.explainButton}
                  </Button>
                  <span className="text-xs text-[var(--color-muted-foreground)]">
                    {fmtN(xaiStrings.modelDatasetLineTemplate, [
                      selectedTrained.name,
                      selectedTrained.dataset_id,
                    ])}
                  </span>
                </div>
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {xaiStrings.introNote}
                </p>
                {exError !== null ? <div className="mt-3"><ErrorBanner message={exError} /></div> : null}
                {exResult !== null ? (
                  <ExplainResultCard
                    result={exResult}
                    artifactStatuses={exArtifactStatuses}
                    onDownload={(artifactId) => void handleExplainArtifactDownload(artifactId)}
                    footer={
                      /* part25 Phase 8 — the workflow's own artifacts
                          under the workflow (the ownership rule: this
                          card, not the generic Visualization, owns the
                          ml-tagged outputs) */
                      <WorkflowArtifactsCard workflow="ml" title={xaiStrings.workflowArtifactsTitle} />
                    }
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
            <CardTitle className="text-base">{xaiStrings.conformalTitle}</CardTitle>
            <CardDescription>
              {xaiStrings.conformalDescription}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {selectedTrained === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {xaiStrings.conformalSelectFirstNote}
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-end gap-3">
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    {xaiStrings.alphaLabel}
                    <input
                      type="number"
                      step={0.05}
                      min={0.05}
                      max={0.5}
                      value={cfAlpha}
                      aria-label={xaiStrings.alphaAria}
                      onChange={(event) =>
                        setCfAlpha(Number(event.target.value))
                      }
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    {xaiStrings.calibrationRowsLabel}
                    <input
                      type="number"
                      min={2}
                      max={500}
                      value={cfCalRows}
                      aria-label={xaiStrings.calibrationRowsAria}
                      onChange={(event) =>
                        setCfCalRows(Number(event.target.value))
                      }
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    {xaiStrings.testRowsLabel}
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={cfTestRows}
                      aria-label={xaiStrings.testRowsAria}
                      onChange={(event) =>
                        setCfTestRows(Number(event.target.value))
                      }
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  {selectedTrained.task === "regression" ? (
                    <label className="text-xs text-[var(--color-muted-foreground)]">
                      {xaiStrings.smilesColumnLabel}
                      <select
                        value={cfSmilesColumn}
                        aria-label={xaiStrings.smilesColumnAria}
                        onChange={(event) =>
                          setCfSmilesColumn(event.target.value)
                        }
                        className="mt-1 w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                      >
                        <option value="">{xaiStrings.smilesNoneOption}</option>
                        {(selected?.columns ?? []).map((name) => (
                          <option key={name} value={name}>{name}</option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <label className="text-xs text-[var(--color-muted-foreground)]">
                      {xaiStrings.conditionalLabel}
                      <select
                        value={cfConditional}
                        aria-label={xaiStrings.conditionalModeAria}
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
                                ? xaiStrings.conditionalSplitOption
                                : xaiStrings.conditionalLabelOption}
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
                    {cfBusy ? xaiStrings.calibratingLabel : xaiStrings.conformalButton}
                  </Button>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
                  {xaiStrings.conformalIntroNote}
                  {cfCatalog !== null && cfCatalog.notes.length > 0
                    ? ` ${cfCatalog.notes.join(" ")}`
                    : ""}
                </p>
                {cfCatalogError !== null ? (
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    {fmtN(xaiStrings.catalogErrorTemplate, [cfCatalogError])}
                  </p>
                ) : null}
                {cfError !== null ? (
                  <div className="mt-3">
                    <ErrorBanner message={cfError} />
                  </div>
                ) : null}
                {cfSlice !== null ? (
                  <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                    {fmtN(xaiStrings.sliceLineTemplate, [
                      String(cfSlice.cal),
                      String(cfSlice.test),
                      String(cfSlice.skipped),
                      String(cfSlice.datasetRows),
                    ])}
                    {cfSlice.truncated ? xaiStrings.sliceTruncatedSuffix : ""}
                    {cfSlice.smilesColumn !== null
                      ? fmtN(xaiStrings.sliceSmilesSuffixTemplate, [
                          cfSlice.smilesColumn,
                        ])
                      : ""}
                  </p>
                ) : null}
                {cfRegResult !== null ? (
                  <div className="mt-4 space-y-3">
                    <p className="text-xs text-[var(--color-foreground)]">
                      {fmtN(xaiStrings.regLineTemplate, [
                        String(cfRegResult.alpha),
                        formatValue(cfRegResult.radius),
                        formatValue(cfRegResult.mean_width),
                        String(cfRegResult.n_calibration),
                        String(cfRegResult.rank),
                      ])}
                    </p>
                    {cfRegResult.intervals !== null ? (
                      <div>
                        <p className="text-xs font-medium text-[var(--color-foreground)]">
                          {xaiStrings.intervalPlotTitle}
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
                          {xaiStrings.perRowNote}
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-[var(--color-muted-foreground)]">
                        {xaiStrings.noIntervalsNote}
                      </p>
                    )}
                    {cfRegResult.intervals !== null ? (
                      <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
                        <div className="max-h-56 overflow-auto">
                          <table className="w-full border-collapse text-xs" aria-label={xaiStrings.intervalRowsAria}>
                            <thead className="sticky top-0 bg-[var(--color-muted)]">
                              <tr>
                                {[xaiStrings.headerRow, xaiStrings.headerPrediction, xaiStrings.headerLower, xaiStrings.headerUpper].map((header) => (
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
                        {fmtN(xaiStrings.first20IntervalsTemplate, [
                          String(cfRegResult.intervals.length),
                        ])}
                      </p>
                    ) : null}
                    {cfRegResult.empirical !== null ? (
                      <p className="text-xs text-[var(--color-foreground)]">
                        {fmtN(xaiStrings.empiricalCoverageTemplate, [
                          cfRegResult.empirical.n_covered !== null
                            ? `${cfRegResult.empirical.n_covered}/`
                            : "",
                          String(cfRegResult.empirical.n_test),
                          cfRegResult.empirical.coverage !== null
                            ? ` · ${formatValue(cfRegResult.empirical.coverage * 100)}%`
                            : "",
                        ])}
                      </p>
                    ) : null}
                    {cfRegResult.coverage_diagnostics !== null ? (
                      <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
                        <div className="max-h-56 overflow-auto">
                          <table className="w-full border-collapse text-xs" aria-label={xaiStrings.coverageTableAria}>
                            <thead className="sticky top-0 bg-[var(--color-muted)]">
                              <tr>
                                {[xaiStrings.headerScaffoldGroup, xaiStrings.headerNTest, xaiStrings.headerNCovered, xaiStrings.headerCoverage, xaiStrings.headerLower, xaiStrings.headerUpper, xaiStrings.headerMeanSize].map((header) => (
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
                      {fmtN(xaiStrings.clsLineTemplate, [
                        String(cfClsResult.alpha),
                        cfClsResult.conditional,
                        String(cfClsResult.n_calibration),
                        cfClsResult.classes.map((c) => String(c)).join(" / "),
                        cfClsResult.threshold !== null
                          ? fmtN(xaiStrings.thresholdSuffixTemplate, [
                              formatValue(cfClsResult.threshold),
                            ])
                          : "",
                      ])}
                    </p>
                    {cfClsResult.class_thresholds !== null ? (
                      <p className="text-xs text-[var(--color-muted-foreground)]">
                        {fmtN(xaiStrings.labelThresholdsTemplate, [
                          Object.entries(cfClsResult.class_thresholds)
                            .map(
                              ([label, threshold]) =>
                                `${label} = ${formatValue(threshold)}`,
                            )
                            .join(" · "),
                        ])}
                      </p>
                    ) : null}
                    {cfClsResult.sets !== null ? (
                      <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
                        <div className="max-h-56 overflow-auto">
                          <table className="w-full border-collapse text-xs" aria-label={xaiStrings.labelSetRowsAria}>
                            <thead className="sticky top-0 bg-[var(--color-muted)]">
                              <tr>
                                {[xaiStrings.headerRow, xaiStrings.headerPredictionSet, xaiStrings.headerSetSize, xaiStrings.headerCovered].map((header) => (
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
                        {fmtN(xaiStrings.first20LabelSetsTemplate, [
                          String(cfClsResult.sets.length),
                        ])}
                      </p>
                    ) : null}
                    <p className="text-xs text-[var(--color-muted-foreground)]">
                      {xaiStrings.clsNoPlotNote}
                    </p>
                    {cfClsResult.empirical !== null ? (
                      <p className="text-xs text-[var(--color-foreground)]">
                        {fmtN(xaiStrings.clsEmpiricalTemplate, [
                          cfClsResult.empirical.n_covered !== null
                            ? `${cfClsResult.empirical.n_covered}/`
                            : "",
                          String(cfClsResult.empirical.n_test),
                          cfClsResult.empirical.coverage !== null
                            ? ` · ${formatValue(cfClsResult.empirical.coverage * 100)}%`
                            : "",
                          formatValue(cfClsResult.empirical.mean_set_size),
                        ])}
                      </p>
                    ) : null}
                    {cfClsResult.per_class !== null ? (
                      <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
                        <div className="max-h-56 overflow-auto">
                          <table className="w-full border-collapse text-xs" aria-label={xaiStrings.perClassCoverageTableAria}>
                            <thead className="sticky top-0 bg-[var(--color-muted)]">
                              <tr>
                                {[xaiStrings.headerClass, xaiStrings.headerNTest, xaiStrings.headerNCovered, xaiStrings.headerCoverage, xaiStrings.headerLower, xaiStrings.headerUpper, xaiStrings.headerMeanSize].map((header) => (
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
        </>
      )}

      {stage === "multiresponse-regression" && (
        <>
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {mrsStrings.introNote}
            </p>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                strategy
                <select
                  value={mrStrategy}
                  onChange={(event) => setMrStrategy(event.target.value)}
                  aria-label={mrsStrings.strategyAria}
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
                  {mrsStrings.baseEstimatorLabel}
                  <select
                    value={mrBase}
                    onChange={(event) => setMrBase(event.target.value)}
                    aria-label={mrsStrings.baseEstimatorAria}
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
                {mrsStrings.missingStrategyLabel}
                <select
                  value={mrMissing}
                  onChange={(event) =>
                    setMrMissing(
                      event.target.value as
                        | "complete_case"
                        | "per_target",
                    )
                  }
                  aria-label={mrsStrings.missingStrategyAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  <option value="complete_case">
                    {mrsStrings.completeCaseOption}
                  </option>
                  <option value="per_target">
                    {mrsStrings.perTargetOption}
                  </option>
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {mrsStrings.datasetLabel}
                <select
                  value={mrDatasetId ?? ""}
                  onChange={(event) => {
                    setMrDatasetId(event.target.value.length > 0 ? event.target.value : null);
                    setMrFeatureColumns([]);
                    setMrTargetColumns([]);
                    setMrGroupColumn("");
                  }}
                  aria-label={mrsStrings.datasetAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  <option value="">{mrsStrings.demoOption}</option>
                  {datasets.map((d) => (
                    <option key={d.dataset_id} value={d.dataset_id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {mrsStrings.cvFoldsLabel}
                <input
                  type="number"
                  min={2}
                  max={10}
                  value={mrCvFolds}
                  onChange={(event) => setMrCvFolds(Number(event.target.value))}
                  aria-label={mrsStrings.cvFoldsAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {mrsStrings.testSizeLabel}
                <input
                  type="number"
                  min={0.05}
                  max={0.9}
                  step={0.05}
                  value={mrTestSize}
                  onChange={(event) => setMrTestSize(Number(event.target.value))}
                  aria-label={mrsStrings.testSizeAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {mrsStrings.randomSeedLabel}
                <input
                  type="number"
                  min={0}
                  max={2147483647}
                  value={mrRandomState}
                  onChange={(event) => setMrRandomState(Number(event.target.value))}
                  aria-label={mrsStrings.randomSeedAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {mrsStrings.groupColumnLabel}
                <input
                  type="text"
                  value={mrGroupColumn}
                  onChange={(event) => setMrGroupColumn(event.target.value)}
                  placeholder={mrsStrings.groupColumnPlaceholder}
                  aria-label={mrsStrings.groupColumnAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {mrsStrings.targetWeightsLabel}
                <input
                  type="text"
                  value={mrWeightsText}
                  onChange={(event) => setMrWeightsText(event.target.value)}
                  placeholder={mrsStrings.targetWeightsPlaceholder}
                  aria-label={mrsStrings.targetWeightsAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                <input
                  type="checkbox"
                  checked={mrPreprocess}
                  onChange={(event) => setMrPreprocess(event.target.checked)}
                  className="h-4 w-4"
                  aria-label={mrsStrings.preprocessAria}
                />
                {mrsStrings.featurePreprocessLabel}
              </label>
              <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                <input
                  type="checkbox"
                  checked={mrTargetScaling}
                  onChange={(event) => setMrTargetScaling(event.target.checked)}
                  className="h-4 w-4"
                  aria-label={mrsStrings.targetScalingAria}
                />
                {mrsStrings.targetScalingLabel}
              </label>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div>
                <p className="text-xs font-medium text-[var(--color-muted-foreground)]">
                  {fmtN(mrsStrings.featureColumnsTemplate, [
                    String(mrFeatureColumns.length),
                  ])}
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
                        aria-label={fmtN(mrsStrings.featureColumnAriaTemplate, [col])}
                      />
                      {col}
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs font-medium text-[var(--color-muted-foreground)]">
                  {fmtN(mrsStrings.targetColumnsTemplate, [
                    String(mrTargetColumns.length),
                  ])}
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
                        aria-label={fmtN(mrsStrings.targetColumnAriaTemplate, [col])}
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
                {mrBusy ? mrsStrings.trainingLabel : mrsStrings.trainButton}
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {mrSelectedStrategy !== null
                  ? fmtN(mrsStrings.mechanismLineTemplate, [
                      mrSelectedStrategy.mechanism,
                      mrSelectedStrategy.sample_weight_support
                        ? mrsStrings.sampleWeightsSupportedPhrase
                        : mrsStrings.noSampleWeightsPhrase,
                    ])
                  : mrsStrings.registryLoadingPhrase}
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
                    ? mrsStrings.demoProvenancePhrase
                    : fmtN(mrsStrings.datasetProvenanceTemplate, [
                        mrResult.provenance.dataset_name,
                      ])}{" "}
                  {fmtN(mrsStrings.metaLineTemplate, [
                    mrResult.data.split.strategy,
                    String(mrResult.data.split.train_rows),
                    String(mrResult.data.split.test_rows),
                    Object.entries(mrResult.data.usable_rows_per_target)
                      .map(([t, n]) => `${t}: ${n}`)
                      .join(" · "),
                    mrResult.fit_seconds.toFixed(2),
                    mrResult.model.model_id,
                    mrResult.run_id,
                  ])}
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
                          {mrsStrings.mseLabel}{" "}
                          <span className="font-mono">
                            {m.mse.toFixed(3)}
                          </span>{" "}
                          · {mrsStrings.explainedVarLabel}{" "}
                          <span className="font-mono">
                            {m.explained_variance.toFixed(3)}
                          </span>{" "}
                          · {fmtN(mrsStrings.testRowsSuffixTemplate, [
                            String(m.n_test_rows),
                          ])}
                        </p>
                      </div>
                    ),
                  )}
                </div>
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(mrsStrings.aggregatesLineTemplate, [
                    mrResult.aggregate_metrics.uniform.r2?.toFixed(3) ?? "",
                    mrResult.aggregate_metrics.uniform.rmse?.toFixed(3) ?? "",
                    mrResult.aggregate_metrics.weighted.r2?.toFixed(3) ?? "",
                    mrResult.aggregate_metrics.weighted.rmse?.toFixed(3) ?? "",
                    Object.entries(mrResult.cv.per_target)
                      .map(
                        ([t, c]) =>
                          `${t}: ${c.r2_mean.toFixed(3)}±${c.r2_std.toFixed(3)}`,
                      )
                      .join(" · "),
                  ])}
                  {mrsStrings.aggregatesSuffix}
                </p>
                <div>
                  <p className="text-xs font-medium text-[var(--color-muted-foreground)]">
                    {mrsStrings.correlationTitle}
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
                      {mrsStrings.residualsTitle}
                    </p>
                    <select
                      value={mrResidualTarget ?? ""}
                      onChange={(event) =>
                        setMrResidualTarget(event.target.value)
                      }
                      aria-label={mrsStrings.residualTargetAria}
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
                      ? fmtN(mrsStrings.residualSampleTemplate, [
                          mrResidualTarget,
                          String(
                            mrResult.residuals.per_target[mrResidualTarget]
                              .n_sampled,
                          ),
                          String(
                            mrResult.residuals.per_target[mrResidualTarget]
                              .n_rows,
                          ),
                          String(mrResult.residuals.max_rows),
                        ])
                      : null}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Button size="sm" variant="outline" onClick={() => void handleMrExport()}>
                    <ArrowDownToLine aria-hidden className="h-4 w-4" />
                    {mrsStrings.exportButton}
                  </Button>
                  {mrExportArtifact !== null ? (
                    <span className="text-xs text-[var(--color-muted-foreground)]">
                      {fmtN(mrsStrings.exportArtifactTemplate, [
                        mrExportArtifact.artifact_id,
                        mrExportArtifact.filename,
                        mrExportArtifact.size_bytes.toLocaleString(),
                      ])}
                    </span>
                  ) : null}
                </div>
                <div>
                  <p className="text-xs font-medium text-[var(--color-muted-foreground)]">
                    {mrsStrings.predictionsTitle}
                  </p>
                  <textarea
                    value={mrPredictRowsText}
                    onChange={(event) =>
                      setMrPredictRowsText(event.target.value)
                    }
                    aria-label={mrsStrings.predictRowsAria}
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
                      aria-label={mrsStrings.predictModelIdAria}
                      placeholder={mrsStrings.predictModelIdPlaceholder}
                      className="w-56 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                    />
                    <Button
                      size="sm"
                      disabled={mrPredictBusy}
                      onClick={() => void handleMrPredict()}
                    >
                      {mrPredictBusy ? mrsStrings.predictingLabel : mrsStrings.predictButton}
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
                  {mrsStrings.modelsListTitle}
                </p>
                <div className="mt-1 max-h-48 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr>
                        <th className="text-left font-medium">{mrsStrings.headerModel}</th>
                        <th className="text-left font-medium">{mrsStrings.headerStrategy}</th>
                        <th className="text-left font-medium">{mrsStrings.headerTargets}</th>
                        <th className="text-left font-medium">
                          {mrsStrings.headerPerTargetR2}
                        </th>
                        <th className="text-left font-medium">{mrsStrings.headerUniformR2}</th>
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
        </>
      )}

      {stage === "experimental-design" && (
        <>
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {doeStrings.introNote}
            </p>
            {rsmRegistry !== null ? (
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                {fmtN(doeStrings.registryLineTemplate, [
                  rsmRegistry.designs.map((d) => d.label).join(" · "),
                  rsmRegistry.goals.join(" / "),
                  rsmRegistry.demo_dataset.name,
                  String(rsmRegistry.demo_dataset.runs),
                  rsmRegistry.demo_dataset.responses.join(" + "),
                ])}
              </p>
            ) : null}

            {/* the factor editor (§6.7's Select Factors / Define Factor
                Ranges — the declared ranges drive the coding) */}
            <div className="mt-4">
              <p className="text-xs font-medium text-[var(--color-muted-foreground)]">
                {doeStrings.factorsTitle}
              </p>
              <div className="mt-2 overflow-hidden rounded-md border border-[var(--color-border)]">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[var(--color-muted)] text-left">
                      <th className="px-2 py-1 font-medium">{doeStrings.headerName}</th>
                      <th className="px-2 py-1 font-medium">{doeStrings.headerLow}</th>
                      <th className="px-2 py-1 font-medium">{doeStrings.headerHigh}</th>
                      <th className="px-2 py-1 font-medium">{doeStrings.headerUnit}</th>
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
                            aria-label={fmtN(doeStrings.factorNameAriaTemplate, [String(i + 1)])}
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
                            aria-label={fmtN(doeStrings.factorLowAriaTemplate, [String(i + 1)])}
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
                            aria-label={fmtN(doeStrings.factorHighAriaTemplate, [String(i + 1)])}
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
                            aria-label={fmtN(doeStrings.factorUnitAriaTemplate, [String(i + 1)])}
                            className="w-20 rounded border border-[var(--color-border)] bg-[var(--color-background)] px-1 py-0.5 font-mono text-xs"
                          />
                        </td>
                        <td className="px-2 py-1 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            aria-label={fmtN(doeStrings.removeFactorAriaTemplate, [String(i + 1)])}
                            disabled={rsmFactorRows.length <= 2}
                            onClick={() => {
                              setRsmFactorRows((prev) => prev.filter((_, j) => j !== i));
                            }}
                          >
                            {doeStrings.removeButton}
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
                {doeStrings.addFactorButton}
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
                  aria-label={doeStrings.designAria}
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
                {doeStrings.alphaTypeLabel}
                <select
                  value={rsmAlphaType}
                  onChange={(event) =>
                    setRsmAlphaType(
                      event.target.value as "rotatable" | "faced" | "custom",
                    )
                  }
                  aria-label={doeStrings.alphaTypeAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  <option value="rotatable">{doeStrings.alphaRotatableOption}</option>
                  <option value="faced">{doeStrings.alphaFacedOption}</option>
                  <option value="custom">{doeStrings.alphaCustomOption}</option>
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {doeStrings.centerPointsLabel}
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={rsmCenterPoints}
                  onChange={(event) => setRsmCenterPoints(Number(event.target.value))}
                  aria-label={doeStrings.centerPointsAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {doeStrings.seedLabel}
                <input
                  type="number"
                  min={0}
                  max={2147483647}
                  value={rsmSeed}
                  onChange={(event) => setRsmSeed(Number(event.target.value))}
                  aria-label={doeStrings.seedAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                <input
                  type="checkbox"
                  checked={rsmRandomize}
                  onChange={(event) => setRsmRandomize(event.target.checked)}
                  className="h-4 w-4"
                  aria-label={doeStrings.randomizeAria}
                />
                {doeStrings.randomizeLabel}
              </label>
              <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                <input
                  type="checkbox"
                  checked={rsmBlocks}
                  onChange={(event) => setRsmBlocks(event.target.checked)}
                  className="h-4 w-4"
                  aria-label={doeStrings.blocksAria}
                />
                {doeStrings.blocksLabel}
              </label>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button size="sm" disabled={rsmDesignBusy} onClick={() => void handleRsmDesign()}>
                {rsmDesignBusy ? doeStrings.generatingLabel : doeStrings.generateButton}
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
                  {fmtN(doeStrings.designLineTemplate, [
                    rsmDesignResult.design.type,
                    String(rsmDesignResult.design.runs),
                    String(rsmDesignResult.design.center_points),
                    String(rsmDesignResult.design.replicates),
                    rsmDesignResult.design.blocks
                      ? doeStrings.blocksYesPhrase
                      : doeStrings.blocksNoPhrase,
                  ])}
                  {rsmDesignResult.design.alpha !== null
                    ? fmtN(doeStrings.alphaSuffixTemplate, [
                        rsmDesignResult.design.alpha.toFixed(3),
                      ])
                    : ""}{" "}
                  {fmtN(doeStrings.censusSuffixTemplate, [
                    Object.entries(rsmDesignResult.run_type_counts)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(" · "),
                  ])}
                </p>
                <div className="mt-2 max-h-56 overflow-y-auto rounded-md border border-[var(--color-border)]">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-[var(--color-muted)] text-left">
                      <tr>
                        <th className="px-2 py-1 font-medium">{doeStrings.headerOrder}</th>
                        <th className="px-2 py-1 font-medium">{doeStrings.headerRun}</th>
                        <th className="px-2 py-1 font-medium">{doeStrings.headerType}</th>
                        <th className="px-2 py-1 font-medium">{doeStrings.headerBlock}</th>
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
                {doeStrings.observedLabel}
                <select
                  value={rsmDatasetId ?? ""}
                  onChange={(event) => {
                    setRsmDatasetId(
                      event.target.value.length > 0 ? event.target.value : null,
                    );
                    setRsmResponseColumns([]);
                  }}
                  aria-label={doeStrings.datasetAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  <option value="">
                    {doeStrings.demoExperimentOption}
                  </option>
                  {datasets.map((d) => (
                    <option key={d.dataset_id} value={d.dataset_id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {doeStrings.confidenceLabel}
                <input
                  type="number"
                  min={0.5}
                  max={0.999}
                  step={0.01}
                  value={rsmConfidence}
                  onChange={(event) => setRsmConfidence(Number(event.target.value))}
                  aria-label={doeStrings.confidenceAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                />
              </label>
            </div>
            {rsmDatasetId !== null ? (
              <div className="mt-2 max-h-32 overflow-y-auto rounded-md border border-[var(--color-border)] p-2">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(doeStrings.responseColumnsTemplate, [
                    String(rsmResponseColumns.length),
                  ])}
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
                        aria-label={fmtN(doeStrings.responseColumnAriaTemplate, [col])}
                        className="h-4 w-4"
                      />
                      {col}
                    </label>
                  ))}
              </div>
            ) : null}
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button size="sm" disabled={rsmFitBusy} onClick={() => void handleRsmFit()}>
                {rsmFitBusy ? doeStrings.fittingLabel : doeStrings.fitButton}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={rsmFitResult === null}
                onClick={() => void handleRsmExport()}
              >
                {doeStrings.exportBundleButton}
              </Button>
              {rsmFitError !== null ? (
                <p className="text-xs text-[var(--color-destructive-foreground)]">
                  {rsmFitError}
                </p>
              ) : null}
            </div>
            {rsmExportArtifact !== null ? (
              <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                {fmtN(doeStrings.artifactLineTemplate, [
                  rsmExportArtifact.filename,
                  String(rsmExportArtifact.size_bytes),
                  rsmExportArtifact.sha256.slice(0, 16),
                ])}
              </p>
            ) : null}

            {rsmFitResult !== null ? (
              <div className="mt-4 space-y-4">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(doeStrings.fitLineTemplate, [
                    rsmFitResult.model.rsm.factors.join(" · "),
                    rsmFitResult.model.rsm.responses.join(" · "),
                    String(rsmFitResult.data.n_runs),
                    rsmFitResult.data.dropped_rows > 0
                      ? fmtN(doeStrings.droppedSuffixTemplate, [
                          String(rsmFitResult.data.dropped_rows),
                        ])
                      : "",
                    String(rsmFitResult.model.rsm.n_terms),
                    String(rsmFitResult.model.rsm.df_residual),
                    rsmFitResult.provenance.synthetic
                      ? doeStrings.syntheticDemoPhrase
                      : fmtN(doeStrings.datasetPhraseTemplate, [
                          rsmFitResult.provenance.dataset_name,
                        ]),
                  ])}
                </p>
                {rsmFitResult.data.aliasing !== null ? (
                  <p className="rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] p-2 text-xs text-[var(--color-muted-foreground)]">
                    {fmtN(doeStrings.aliasingTemplate, [
                      rsmFitResult.data.aliasing.note,
                    ])}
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
                        {fmtN(doeStrings.responseStatsTemplate, [
                          response,
                          stats.r2.toFixed(4),
                          stats.adj_r2.toFixed(4),
                          stats.pred_r2.toFixed(4),
                          stats.rmse.toPrecision(3),
                          String(stats.outliers_flagged),
                          String(stats.influential_flagged),
                        ])}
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
                              <th className="px-2 py-1 font-medium">{doeStrings.headerTerm}</th>
                              <th className="px-2 py-1 font-medium">{doeStrings.headerEstimate}</th>
                              <th className="px-2 py-1 font-medium">{doeStrings.headerStdError}</th>
                              <th className="px-2 py-1 font-medium">{doeStrings.headerT}</th>
                              <th className="px-2 py-1 font-medium">{doeStrings.headerP}</th>
                              <th className="px-2 py-1 font-medium">{doeStrings.headerCi95}</th>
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
                        {fmtN(doeStrings.anovaLineTemplate, [
                          anova["regression"] !== undefined &&
                          (anova["regression"] as Record<string, unknown>)["f"] !==
                            null
                            ? String(
                                (anova["regression"] as Record<string, unknown>)["f"],
                              ).slice(0, 8)
                            : "—",
                          anova["pure_error"] === null
                            ? doeStrings.pureErrorNullPhrase
                            : doeStrings.presentPhrase,
                          anova["lack_of_fit"] === null
                            ? doeStrings.lackOfFitNullPhrase
                            : doeStrings.presentPhrase,
                        ])}
                      </p>
                      <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                        {fmtN(doeStrings.diagnosticsLineTemplate, [
                          String(diagnostics.length),
                          diagnostics.length > 0
                            ? diagnostics[0]?.residual.toPrecision(3) ?? "—"
                            : "—",
                          diagnostics.length > 0
                            ? diagnostics[0]?.leverage.toFixed(3) ?? "—"
                            : "—",
                          diagnostics.length > 0
                            ? diagnostics[0]?.cooks_distance.toPrecision(3) ?? "—"
                            : "—",
                        ])}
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
                          <th className="px-2 py-1 font-medium">{doeStrings.headerModel}</th>
                          <th className="px-2 py-1 font-medium">{doeStrings.headerFactors}</th>
                          <th className="px-2 py-1 font-medium">{doeStrings.headerResponses}</th>
                          <th className="px-2 py-1 font-medium">{doeStrings.headerRuns}</th>
                          <th className="px-2 py-1 font-medium">{doeStrings.headerRank}</th>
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
                  {doeStrings.predictModelIdLabel}
                  <input
                    type="text"
                    value={rsmPredictModelId}
                    onChange={(event) => setRsmPredictModelId(event.target.value)}
                    aria-label={doeStrings.predictModelIdAria}
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                  />
                </label>
                <label className="mt-2 block text-xs text-[var(--color-muted-foreground)]">
                  {doeStrings.pointsLabel}
                  <textarea
                    value={rsmPredictText}
                    onChange={(event) => setRsmPredictText(event.target.value)}
                    aria-label={doeStrings.predictPointsAria}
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
                  {rsmPredictBusy ? doeStrings.predictingSurfaceLabel : doeStrings.predictSurfaceButton}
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
                        <th className="px-2 py-1 font-medium">{doeStrings.headerZone}</th>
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
                      {fmtN(doeStrings.extrapolationTemplate, [
                        String(rsmPredictResult.extrapolation.count),
                        rsmPredictResult.extrapolation.runs.join(", "),
                      ])}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* the contour / surface lane (§6.7's Explore Contours and
                3D Surfaces — the Plotly lane) */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {doeStrings.factorXLabel}
                <select
                  value={rsmContourPairX ?? ""}
                  onChange={(event) => setRsmContourPairX(event.target.value)}
                  aria-label={doeStrings.contourFactorXAria}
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
                {doeStrings.factorYLabel}
                <select
                  value={rsmContourPairY ?? ""}
                  onChange={(event) => setRsmContourPairY(event.target.value)}
                  aria-label={doeStrings.contourFactorYAria}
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
                  aria-label={doeStrings.contourModeAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  <option value="response">{doeStrings.responseSurfaceOption}</option>
                  <option value="desirability">
                    {doeStrings.desirabilityOverlayOption}
                  </option>
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {doeStrings.gridPointsLabel}
                <input
                  type="number"
                  min={5}
                  max={60}
                  value={rsmContourGrid}
                  onChange={(event) =>
                    setRsmContourGrid(Number(event.target.value))
                  }
                  aria-label={doeStrings.contourGridAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                />
              </label>
              {rsmContourMode === "response" ? (
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {doeStrings.contourResponseLabel}
                  <select
                    value={rsmContourResponse ?? ""}
                    onChange={(event) =>
                      setRsmContourResponse(event.target.value)
                    }
                    aria-label={doeStrings.contourResponseAria}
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
              {rsmContourBusy ? doeStrings.griddingLabel : doeStrings.exploreButton}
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
                    {fmtN(doeStrings.fixedFactorsTemplate, [
                      Object.entries(rsmContourResult.fixed)
                        .map(
                          ([name, v]) =>
                            `${name}=${v.actual} (coded ${v.coded})`,
                        )
                        .join(" · "),
                    ])}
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
                  {doeStrings.goalsTitle}
                </p>
                <div className="mt-2 overflow-hidden rounded-md border border-[var(--color-border)]">
                  <table className="w-full text-xs">
                    <thead className="bg-[var(--color-muted)] text-left">
                      <tr>
                        <th className="px-2 py-1 font-medium">{doeStrings.headerResponse}</th>
                        <th className="px-2 py-1 font-medium">{doeStrings.headerGoal}</th>
                        <th className="px-2 py-1 font-medium">{doeStrings.headerLow}</th>
                        <th className="px-2 py-1 font-medium">{doeStrings.headerHigh}</th>
                        <th className="px-2 py-1 font-medium">{doeStrings.headerTarget}</th>
                        <th className="px-2 py-1 font-medium">{doeStrings.headerWeight}</th>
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
                                aria-label={fmtN(doeStrings.goalForAriaTemplate, [r])}
                                className="rounded border border-[var(--color-border)] bg-[var(--color-background)] px-1 py-0.5 text-xs"
                              >
                                <option value="maximize">{doeStrings.goalMaximizeOption}</option>
                                <option value="minimize">{doeStrings.goalMinimizeOption}</option>
                                <option value="target">{doeStrings.goalTargetOption}</option>
                                <option value="range">{doeStrings.goalRangeOption}</option>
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
                                aria-label={fmtN(doeStrings.lowForAriaTemplate, [r])}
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
                                aria-label={fmtN(doeStrings.highForAriaTemplate, [r])}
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
                                aria-label={fmtN(doeStrings.targetForAriaTemplate, [r])}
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
                                aria-label={fmtN(doeStrings.weightForAriaTemplate, [r])}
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
                  {rsmOptimizeBusy ? doeStrings.optimisingLabel : doeStrings.optimiseButton}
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
                        {fmtN(doeStrings.combinedDesirabilityTemplate, [
                          rsmOptimizeResult.candidate.combined_desirability.toFixed(
                            6,
                          ),
                        ])}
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
                              <th className="px-2 py-1 font-medium">{doeStrings.headerResponse}</th>
                              <th className="px-2 py-1 font-medium">{doeStrings.headerGoal}</th>
                              <th className="px-2 py-1 font-medium">{doeStrings.headerPrediction}</th>
                              <th className="px-2 py-1 font-medium">{doeStrings.headerD}</th>
                              <th className="px-2 py-1 font-medium">{doeStrings.headerBounds}</th>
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
                        {fmtN(doeStrings.sensitivityTemplate, [
                          rsmOptimizeResult.sensitivity
                            .map(
                              (s) =>
                                `${s.factor}: ΔD ${s.low.delta.toFixed(4)} / ${s.high.delta.toFixed(4)}`,
                            )
                            .join(" · "),
                        ])}
                      </p>
                    </div>
                    <div className="max-h-48 overflow-y-auto rounded-md border border-[var(--color-border)]">
                      <table className="w-full text-xs">
                        <thead className="sticky top-0 bg-[var(--color-muted)] text-left">
                          <tr>
                            <th className="px-2 py-1 font-medium">{doeStrings.headerAlternative}</th>
                            <th className="px-2 py-1 font-medium">{doeStrings.headerDAlternative}</th>
                            <th className="px-2 py-1 font-medium">{doeStrings.headerSettings}</th>
                            <th className="px-2 py-1 font-medium">{doeStrings.headerPredictions}</th>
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
        </>
      )}

      {stage === "export" && (
        <>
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
                {exportBusy ? exportStrings.exportingLabel : exportStrings.exportButton}
              </Button>
              {exportArtifact !== null ? (
                <Button size="sm" variant="outline" onClick={() => void handleDownload()}>
                  <ArrowDownToLine aria-hidden className="h-4 w-4" />
                  {fmtN(exportStrings.downloadButtonTemplate, [
                    exportArtifact.filename,
                  ])}
                </Button>
              ) : null}
            </div>
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              {exportStrings.exportNote}
            </p>
            {exportError !== null ? <div className="mt-3"><ErrorBanner message={exportError} /></div> : null}
            {exportArtifact !== null ? (
              <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                {fmtN(exportStrings.artifactLineTemplate, [
                  exportArtifact.artifact_id,
                  String(exportArtifact.size_bytes),
                  exportArtifact.sha256.slice(0, 16),
                ])}
              </p>
            ) : null}
            {exportSaveOutcome !== null ? (
              <p className="mt-2 text-xs font-medium text-[var(--color-foreground)]">
                {exportSaveOutcome.saved
                  ? fmtN(exportStrings.savedLineTemplate, [
                      exportSaveOutcome.filename,
                      String(exportSaveOutcome.size_bytes),
                      exportSaveOutcome.channel,
                    ])
                  : exportStrings.saveCancelledLine}
              </p>
            ) : null}
            {digestStatus !== null ? (
              <p className="mt-2 text-xs font-medium text-[var(--color-foreground)]">{digestStatus}</p>
            ) : null}
          </CardContent>
        </Card>
        </>
      )}

      {/* part18 §4.3 + §4.5 — the Unsupervised Learning section (the
        clustering families + Isolation Forest) and part18 §6 — the
        EXPERIMENTAL reinforcement-learning section, both over the REAL
        backend through the generated-contract clients. */}
      {stage === "unsupervised-learning" && (
        <UnsupervisedLearningLane
          selected={selected}
          onResult={setUnsupervisedResult}
        />
      )}
      {stage === "reinforcement-learning" && (
        <ReinforceLane onResult={setReinforceResult} />
      )}

      {/* part25 Phase 13 — the statistical distributions lane (the
        nine scipy-backed families over /api/v1/distributions): the
        density/mass + CDF evaluation, the PPF quantiles, the seeded
        sampling with its goodness-of-fit diagnostics. */}
      {stage === "distributions" && (
        <DistributionsLane onResult={setDistributionsResult} />
      )}

      {/* part25 Phase 14 — the auditable cleaning pipeline + the
        survey sampling designs over /api/v1/cleaning and
        /api/v1/sampling: the op chain with preview/apply/undo and
        per-row reasons, the fit-frame leakage discipline, the
        derived-dataset registry, and the probability vs
        non-probability draws with the honest statements. */}
      {stage === "cleaning-sampling" && (
        <CleaningSamplingLane onResult={setCleaningResult} />
      )}

      {/* part25 Phase 15 — the algorithm taxonomy over
        /api/v1/algorithms: the categorised model cards with the
        engine audit (native / external / reference). */}
      {stage === "algorithm-catalog" && (
        <AlgorithmCatalogLane onResult={setAlgorithmCatalogResult} />
      )}

      {/* part25 Phase 3 (the r426 connect-up) — the leakage-safe
        Top-K feature-selection lane over /api/v1/ml/feature-selection:
        supervised methods select INSIDE each CV fold; unsupervised
        methods never claim predictive relevance. */}
      {stage === "feature-selection" && (
        <FeatureSelectionLane
          selected={selected}
          onResult={setFeatureSelectionResult}
        />
      )}

      {/* the r426 connect-up — the AD-method catalog lane over
        /api/v1/applicability-domain/catalog: the four analyze lanes'
        live registry answer (engines, defaults, result columns) the
        AD cards' hardcoded pickers are checked against. */}
      {stage === "ad-method-catalog" && (
        <AdCatalogLane onResult={setAdCatalogResult} />
      )}
    </WorkflowShell>
  );
}

/** part27 Phase 6 (flight 16): the FeatureChips chrome rides the live
 * locale through the ``mlTargetFeatures`` branch (the BulkActionBar
 * precedent — the component itself binds the dictionary): the none
 * fallback and the +N-more overflow template localize; the column
 * names themselves stay machine verbatim, and the count rides the
 * title line's own slot. The caller passes the localized title. */
function FeatureChips({
  title,
  columns,
}: {
  title: string;
  columns: readonly string[];
}) {
  const { t } = useTranslation();
  const chipStrings = t.mlTargetFeatures;
  return (
    <div className="mt-3">
      <p className="text-xs font-semibold text-[var(--color-foreground)]">
        {title} ({columns.length})
      </p>
      <div className="mt-2 flex flex-wrap gap-1">
        {columns.length === 0 ? (
          <span className="text-[11px] text-[var(--color-muted-foreground)]">{chipStrings.chipsNone}</span>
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
            {fmtN(chipStrings.chipsMoreTemplate, [
              String(columns.length - 24),
            ])}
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
        Query-distance view (Plotly) — the query-distance scatter
        {hasUncertainty ? " with the uncertainty panel" : ""}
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
 * part30 Phase 4 — the AD-space explanation (§6): the original
 * feature count, the AD-space dimension, the representation kind and
 * the honest limitations, rendered verbatim from the fitted space's
 * own describe() block. The model's predictions never pass through
 * the projection — the chips say so plainly.
 */
function AdSpaceChips({ block }: { block: AdSpaceBlock }) {
  return (
    <div className="mt-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)] p-2">
      <div className="flex flex-wrap gap-2">
        <span className="rounded-md bg-[var(--color-card)] px-2 py-1 text-[11px] font-medium text-[var(--color-foreground)]">
          ad_space: {block.kind} · {block.ad_dimension} of{" "}
          {block.n_source_features} descriptors
        </span>
        <span className="rounded-md bg-[var(--color-card)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          fitted_on: {block.fitted_on}
        </span>
        {block.n_components !== null ? (
          <span className="rounded-md bg-[var(--color-card)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
            n_components: {block.n_components}
          </span>
        ) : null}
        {block.dataset_id !== null ? (
          <span className="rounded-md bg-[var(--color-card)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
            dataset: {block.dataset_id}
          </span>
        ) : null}
        <span className="rounded-md bg-[var(--color-card)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          training_digest: {block.training_digest?.slice(0, 16) ?? "—"}…
        </span>
      </div>
      {block.limitations.length > 0 ? (
        <ul className="mt-1.5 list-disc pl-5 text-[11px] leading-relaxed text-[var(--color-muted-foreground)]">
          {block.limitations.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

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
      {analysis.ad_space !== null ? (
        <AdSpaceChips block={analysis.ad_space} />
      ) : null}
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
      {analysis.ad_space !== null ? (
        <AdSpaceChips block={analysis.ad_space} />
      ) : null}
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


/** The r426 connect-up — the ledger drill-down's full run record:
 *  the reproducibility block, the per-node table (state, duration,
 *  artifacts, the honest error/skip carries) — the fields the ledger
 *  summary row never carries. */
function WorkflowRunDetailBlock({ run }: { run: WorkflowRunRecordView }) {
  const { t } = useTranslation();
  const builderStrings = t.mlWorkflowBuilder;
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
        <table className="w-full text-left text-[11px]" aria-label={builderStrings.runNodeRecordsAria}>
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
