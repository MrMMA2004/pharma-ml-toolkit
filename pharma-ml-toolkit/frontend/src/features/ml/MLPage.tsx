import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import { DemoDataSection } from "@/components/demo/DemoDataSection";
import {
  ReinforceLane,
  UnsupervisedLearningLane,
} from "@/features/ml/UnsupervisedLearningLane";
import { DistributionsLane } from "@/features/ml/DistributionsLane";
import { InferentialTestsPanel } from "@/features/ml/InferentialTestsPanel";
import { CleaningSamplingLane } from "@/features/ml/CleaningSamplingLane";
import { AlgorithmCatalogLane } from "@/features/ml/AlgorithmCatalogLane";
import { BestOfMLPanel } from "@/features/ml/BestOfMLPanel";
import { ExperimentProvenancePanel } from "@/features/ml/ExperimentProvenancePanel";
import { AdvancedValidationPanel } from "@/features/ml/AdvancedValidationPanel";
import { FeatureSelectionLane } from "@/features/ml/FeatureSelectionLane";
import { MLCrossValidationLane } from "@/features/modelEvaluation/MLCrossValidationLane";
import { MLNestedValidationLane } from "@/features/modelEvaluation/MLNestedValidationLane";
import { AdCatalogLane } from "@/features/ml/AdCatalogLane";
import { AdmetProfileLane } from "@/features/ml/AdmetProfileLane";
import { DtaLane } from "@/features/ml/DtaLane";
import { RepurposingLane } from "@/features/ml/RepurposingLane";
import { DrugResponseLane } from "@/features/ml/DrugResponseLane";
import { CellLineAnalysisLane } from "@/features/ml/CellLineAnalysisLane";
import { PharmacogenomicsLane } from "@/features/ml/PharmacogenomicsLane";
import { MultiobjectiveLane } from "@/features/ml/MultiobjectiveLane";
import {
  DatasetSelectionStage,
  TargetFeaturesStage,
} from "@/features/ml/DatasetSelectionLane";
import {
  PreprocessStage,
  SplitCvStage,
} from "@/features/ml/PreprocessSplitLane";
import {
  SelectAlgorithmStage,
  ConfigureHyperparametersStage,
} from "@/features/ml/AlgorithmHyperparametersLane";
import {
  TrainStage,
  EvaluateStage,
} from "@/features/ml/TrainEvaluateLane";
import {
  CompareStage,
  ApplicabilityDomainStage,
} from "@/features/ml/CompareApplicabilityLane";
import {
  WorkflowBuilderStage,
  SemiSupervisedLearningStage,
} from "@/features/ml/WorkflowSemiSupervisedLane";
import {
  ExplainabilityStage,
  MultiresponseRegressionStage,
} from "@/features/ml/ExplainabilityMultiresponseLane";
import {
  ExperimentalDesignStage,
  ExportStage,
} from "@/features/ml/ExperimentalDesignExportLane";
import {
  JobRunCard,
  WorkflowRunDetailBlock,
} from "@/features/ml/MLPageHelperViews";
import { buildMlStageResult } from "@/features/ml/mlPageStageResult";
import {
  BOX_METADATA_SAMPLE,
  BOX_ROWS_SAMPLE,
  KNN_TEST_SAMPLE,
  KNN_TRAIN_SAMPLE,
  adSpaceRequest,
  describeError,
  parseJsonObject,
  parseJsonRowLines,
  parseMatrixLines,
  validateModelParams,
} from "@/features/ml/mlPageParsers";
import { WorkflowShell } from "@/components/workflow/WorkflowShell";
import { ML_STAGES, type MLStageId } from "@/features/ml/mlStages";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";
import { fmtN, useTranslation } from "@/services/i18n";
import { api } from "@/services/api/client";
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
import { downloadJson } from "@/services/downloadJson";
import { buildPredictionExportRows } from "@/components/evaluation/EvaluationCharts";
import {
  AD_MAX_FEATURES,
  EXPLAIN_MAX_ROWS,
  mlApi,
  type AssembleXTestResult,
  parseADAnalyzeResult,
  parseSemiSupervisedResult,
  parseSemiSupervisedEvaluation,
  parseTrainResult,
  parseWilliamsResult,
  type ADAnalyzeResult,
  type DomainBoxReport,
  type DriftResult,
  type KnnDomainResult,
  type KnnMetric,
  type ExplainResult,
  type ModelCatalogEntry,
  type MultiresponseModelView,
  type MultiresponsePredictResponse,
  type MultiresponseRegistryResponse,
  type MultiresponseTrainResponse,
  type RsmContourResponse,
  type RsmDesignResponse,
  type RsmFitResponse,
  type RsmGoalSpec,
  type RsmModelView,
  type RsmOptimizeResponse,
  type RsmPredictResponse,
  type RsmRegistryResponse,
  type AdmetEndpointsResponse,
  type MpoRegistryResponse,
  type DtaRegistryResponse,
  type RepurposingRegistryResponse,
  type DrugResponseRegistryResponse,
  type PharmacogenomicsRegistryResponse,
  type MultiobjectiveRegistryResponse,
  type PredictResponse,
  type SemiSupervisedEvaluation,
  type SemiSupervisedRegressionView,
  type SemiSupervisedView,
  type TrainSplitBlock,
  type TrainedModelView,
  type WilliamsResultPayload,
  type WorkflowBatchItemRequest,
  type WorkflowBatchRunResponse,
  type WorkflowCompareView,
  type WorkflowReplayResponse,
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
  // (part27 Phase 6, flight 16 — the first workspace of the standing
  // two-workspaces directive continuing) the ML page-body's Target &
  // Features lane rides the live locale through the
  // ``mlTargetFeatures`` branch: the empty-state pointer, the three
  // read-only chip templates + their fallback values, the
  // feature-chips title, and the loader-policy note. The chips' VALUE
  // slots (the target/task vocabulary, the n_features count, the
  // feature column names) stay machine — only the chrome localizes.
  // (part27 Phase 6, flight 19 — the second workspace of the standing
  // two-workspaces directive continuing) the ML page-body's Preprocess
  // lane rides the live locale through the ``mlPreprocess`` branch:
  // the preprocess toggle's label and the policy note. The machine
  // tokens (preprocess, train_model) stay Latin inside the Persian
  // prose; the toggle's VALUE stays machine.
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
  // Updated alongside every selectedId setter so async restoration cannot
  // overwrite a dataset picked by the user while the model view loads.
  const selectedIdRef = useRef<string | null>(null);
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

  // r762 — the suggested-values lane state (restored by the r765
  // addendum-2 union: the branch lineage dropped the hooks when it
  // extracted the stage bodies from its pre-r762 base). The rows and
  // the JSON share one source of truth.
  const selectedSuggestedParams = useMemo(() => {
    const entry = catalog.find((item) => item.name === selectedModel);
    return entry?.params ?? {};
  }, [catalog, selectedModel]);
  // the current override object parsed back out of the textarea's own
  // text — the rows and the JSON share this one source of truth. A
  // parse failure here is NOT surfaced (the memo is a view): the
  // submit-time validation owns that error, and a row edit over
  // unmergeable text writes the fresh valid object instead.
  const parsedModelParams = useMemo(() => {
    const trimmed = modelParamsText.trim();
    if (trimmed === "") {
      return {};
    }
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (
        typeof parsed === "object" &&
        parsed !== null &&
        !Array.isArray(parsed)
      ) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // unparseable mid-typing text: the rows show nothing pinned and
      // the next row edit replaces it (never silently dropped — the
      // submit-time validation would have refused it anyway)
    }
    return {};
  }, [modelParamsText]);
  const writeSuggestedParam = useCallback(
    (name: string, value: number | string | null) => {
      const next: Record<string, number | string> = {};
      for (const [key, existing] of Object.entries(parsedModelParams)) {
        if (typeof existing === "number" || typeof existing === "string") {
          next[key] = existing;
        }
      }
      if (value === null) {
        delete next[name];
      } else {
        next[name] = value;
      }
      // empty object = the registry defaults = the empty textarea (the
      // placeholder's own contract), never a "{}" that reads as pinned
      setModelParamsText(
        Object.keys(next).length === 0 ? "" : JSON.stringify(next),
      );
    },
    [parsedModelParams],
);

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
  // One resolved ID drives the Evaluate button, prediction request and figures.
  // Explicit user selection wins; a refreshed model view is the safe fallback.
  const predictDatasetId = selectedId ?? selectedTrained?.dataset_id ?? null;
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

  // the dataset-free specialist lanes' registry vocabulary lines load
  // once on workspace mount (MPO loads when the ADMET stage is active)
  const [admetRegistry, setAdmetRegistry] = useState<AdmetEndpointsResponse | null>(null);
  const [mpoRegistry, setMpoRegistry] = useState<MpoRegistryResponse | null>(null);
  const [dtaRegistry, setDtaRegistry] = useState<DtaRegistryResponse | null>(null);
  const [rpRegistry, setRpRegistry] = useState<RepurposingRegistryResponse | null>(null);
  const [drRegistry, setDrRegistry] = useState<DrugResponseRegistryResponse | null>(null);
  const [pgRegistry, setPgRegistry] = useState<PharmacogenomicsRegistryResponse | null>(null);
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
  // the r776 replay lane — the stored-spec re-execution action
  // (POST /api/v1/workflow/runs/{run_id}/replay, the part35
  // follow-up that closed the last backend-first product lane):
  // per-run busy/error + the replayed answer + the optional
  // seed/synthetic overrides (empty = the run's own recorded seed
  // and the route's synthetic stand-in)
  const [wfReplayBusyRunId, setWfReplayBusyRunId] = useState<string | null>(null);
  const [wfReplayRunId, setWfReplayRunId] = useState<string | null>(null);
  const [wfReplay, setWfReplay] = useState<WorkflowReplayResponse | null>(null);
  const [wfReplayJobId, setWfReplayJobId] = useState<string | null>(null);
  const [wfReplayError, setWfReplayError] = useState<string | null>(null);
  const [wfReplaySeedText, setWfReplaySeedText] = useState("");
  const [wfReplaySyntheticText, setWfReplaySyntheticText] = useState("");
  // part35 follow-ups — preflight, asset upload and saved custom specs
  const [wfPreflight, setWfPreflight] = useState<Record<string, unknown> | null>(
    null,
  );
  const [wfPreflightBusy, setWfPreflightBusy] = useState(false);
  const [wfAsset, setWfAsset] = useState<Record<string, unknown> | null>(null);
  const [wfAssetBusy, setWfAssetBusy] = useState(false);
  const [wfSpecs, setWfSpecs] = useState<readonly Record<string, unknown>[]>([]);
  const [wfSpecName, setWfSpecName] = useState("my-workflow");
  const [wfSpecBusy, setWfSpecBusy] = useState(false);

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

  const [conformalStageResult, setConformalStageResult] =
    useState<StageResultPayload | null>(null);
  const [sensitivityStageResult, setSensitivityStageResult] =
    useState<StageResultPayload | null>(null);
  const [integratedGradientsStageResult, setIntegratedGradientsStageResult] =
    useState<StageResultPayload | null>(null);
  const [mlCrossValidationStageResult, setMLCrossValidationStageResult] =
    useState<StageResultPayload | null>(null);
  const [advancedValidationResult, setAdvancedValidationResult] =
    useState<StageResultPayload | null>(null);
  const [nestedValidationStageResult, setNestedValidationStageResult] =
    useState<StageResultPayload | null>(null);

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
    selectedIdRef.current = datasetId;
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
    setConformalStageResult(null);
    setSensitivityStageResult(null);
    setMLCrossValidationStageResult(null);
    setSelectedModel("");
    setSplitSmilesColumn("");
    setSplitGroupColumn("");
    try {
      const view = await datasetsApi.view(datasetId);
      setSelected(view);
    } catch (error) {
      setSelected(null);
      setSelectionError(describeError(error));
    }
  }, []);

  const handleDerivedFeatureDataset = useCallback(
    (dataset: DatasetView) => {
      setDatasets((current) => [
        dataset,
        ...current.filter((item) => item.dataset_id !== dataset.dataset_id),
      ]);
      void selectDataset(dataset.dataset_id);
    },
    [selectDataset],
  );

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
    setMLCrossValidationStageResult(null);
    try {
      const view = await mlApi.trainedView(modelId);
      setSelectedTrained(view);

      // A refresh clears the page's in-memory dataset choice. Recover the
      // model's own dataset pairing when no explicit dataset is selected.
      // If the registry entry has since been evicted, the Evaluate lane still
      // falls back to the dataset_id carried by this trained-model view.
      if (selectedIdRef.current === null && view.dataset_id !== null) {
        try {
          const dataset = await datasetsApi.view(view.dataset_id);
          // Do not replace a dataset the user selected while this lookup ran.
          if (selectedIdRef.current === null) {
            selectedIdRef.current = view.dataset_id;
            setSelectedId(view.dataset_id);
            setSelected(dataset);
            setSelectionError(null);
          }
        } catch {
          // The trained view remains authoritative for the fallback request
          // ID; the prediction route will return its real error if unavailable.
        }
      }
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
    if (predictDatasetId === null || selectedTrainedId === null) {
      return;
    }
    setPredictBusy(true);
    setPredictError(null);
    setPredictResult(null);
    try {
      setPredictResult(
        await mlApi.predict({
          modelId: selectedTrainedId,
          datasetId: predictDatasetId,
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
  }, [predictDatasetId, selectedTrainedId, predictProba, probaCapable]);

  // stage 10: assemble x_test through the bounded column bridge
  const handleAssembleXTest = useCallback(async () => {
    if (
      selectedTrained === null ||
      selectedTrained.dataset_id === null ||
      adAssembleBusy
    ) {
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
      // AD uses the model's original training frame as its reference
      // distribution. A newly selected prediction batch is not a valid
      // substitute for the model's missing training baseline.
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
    if (
      selectedTrained === null ||
      selectedTrained.dataset_id === null ||
      (adXTest === null && adDatasetXTest === null)
    ) {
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
    if (selectedTrained === null || selectedTrained.dataset_id === null) {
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

  const handleWorkflowPreflight = useCallback(async () => {
    let spec: Record<string, unknown>;
    try {
      spec = parseWfSpec();
    } catch (error) {
      setWfPreflight(null);
      setWfError(error instanceof Error ? error.message : String(error));
      return;
    }
    setWfPreflightBusy(true);
    setWfError(null);
    try {
      setWfPreflight(await mlApi.workflowPreflight({ spec }));
    } catch (error) {
      setWfPreflight(null);
      setWfError(describeError(error));
    } finally {
      setWfPreflightBusy(false);
    }
  }, [parseWfSpec]);

  const handleWorkflowAssetUpload = useCallback(async (file: File) => {
    setWfAssetBusy(true);
    setWfError(null);
    try {
      setWfAsset(await mlApi.workflowUploadAsset(file));
    } catch (error) {
      setWfAsset(null);
      setWfError(describeError(error));
    } finally {
      setWfAssetBusy(false);
    }
  }, []);

  const refreshWorkflowSpecs = useCallback(async () => {
    setWfSpecBusy(true);
    try {
      const raw = await mlApi.workflowListSpecs();
      setWfSpecs(
        Array.isArray(raw["specs"])
          ? (raw["specs"] as readonly Record<string, unknown>[])
          : [],
      );
    } catch (error) {
      setWfSpecs([]);
      setWfError(describeError(error));
    } finally {
      setWfSpecBusy(false);
    }
  }, []);

  const handleWorkflowSpecs = useCallback(async () => {
    await refreshWorkflowSpecs();
  }, [refreshWorkflowSpecs]);

  const handleWorkflowSpecSave = useCallback(async () => {
    const name = wfSpecName.trim();
    if (name === "") {
      setWfError("a name is required to save the workflow spec");
      return;
    }
    let spec: Record<string, unknown>;
    try {
      spec = parseWfSpec();
    } catch (error) {
      setWfError(error instanceof Error ? error.message : String(error));
      return;
    }
    setWfSpecBusy(true);
    setWfError(null);
    try {
      await mlApi.workflowSaveSpec({ name, spec });
      await refreshWorkflowSpecs();
    } catch (error) {
      setWfError(describeError(error));
    } finally {
      setWfSpecBusy(false);
    }
  }, [wfSpecName, parseWfSpec, refreshWorkflowSpecs]);

  const handleWorkflowSpecLoad = useCallback(async (specId: string) => {
    setWfSpecBusy(true);
    setWfError(null);
    try {
      const raw = await mlApi.workflowGetSpec(specId);
      const saved = raw["spec"];
      if (typeof saved === "object" && saved !== null) {
        setWfSpecText(JSON.stringify(saved, null, 2));
      }
    } catch (error) {
      setWfError(describeError(error));
    } finally {
      setWfSpecBusy(false);
    }
  }, []);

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
          <p role="alert" className="mt-1 text-xs text-[var(--color-status-error)]">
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
            <div className="mt-2 flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => downloadJson("workflow-run-inspect.json", inspector)}
              >
                Download JSON
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    );
    const replayBlock = (
      <div className="mt-2" data-testid="wf-replay">
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-[var(--color-muted-foreground)]">
            {builderStrings.replaySeedLabel}
            <input
              type="number"
              min={0}
              value={wfReplaySeedText}
              onChange={(event) => setWfReplaySeedText(event.target.value)}
              placeholder={fmtN(builderStrings.replaySeedPlaceholder, [
                String(detail?.seed ?? 0),
              ])}
              className="mt-1 block w-28 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
            />
          </label>
          <label className="text-xs text-[var(--color-muted-foreground)]">
            {builderStrings.replaySyntheticLabel}
            <input
              type="number"
              min={WORKFLOW_MIN_SYNTHETIC}
              max={WORKFLOW_MAX_SYNTHETIC}
              value={wfReplaySyntheticText}
              onChange={(event) =>
                setWfReplaySyntheticText(event.target.value)
              }
              placeholder={builderStrings.replaySyntheticPlaceholder}
              className="mt-1 block w-28 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
            />
          </label>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void handleWorkflowReplay(runId)}
            disabled={wfReplayBusyRunId !== null}
          >
            {wfReplayBusyRunId === runId
              ? builderStrings.replayBusyLabel
              : builderStrings.replayButton}
          </Button>
        </div>
        <p className="mt-1 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
          {fmtN(builderStrings.replayNote, [runId])}
        </p>
        {wfReplayRunId === runId && wfReplayError !== null ? (
          <p role="alert" className="mt-1 text-xs text-[var(--color-status-error)]">
            {wfReplayError}
          </p>
        ) : null}
        {wfReplayRunId === runId && wfReplay !== null && wfReplay.mode === "sync" ? (
          <p className="mt-1 text-xs text-[var(--color-foreground)]">
            {fmtN(builderStrings.replayResultTemplate, [
              wfReplay.run.run_id,
              wfReplay.run.workflow_name,
              wfReplay.run.state,
              String(wfReplay.run.seed),
              String(wfReplay.run.node_counts["COMPLETED"] ?? 0),
              String(wfReplay.run.node_counts["FAILED"] ?? 0),
            ])}
          </p>
        ) : null}
        {wfReplayJobId !== null ? (
          <div className="mt-2">
            <JobRunCard
              jobId={wfReplayJobId}
              resultLabel={builderStrings.replayJobResultLabel}
              onResult={handleWfReplayResult}
            />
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
          {replayBlock}
        </>
      );
    }
    if (detail === undefined) {
      return (
        <>
          {wfDetailError !== null ? (
            <p role="alert" className="text-xs text-[var(--color-status-error)]">
              {wfDetailError}
            </p>
          ) : null}
          {inspectBlock}
          {replayBlock}
        </>
      );
    }
    return (
      <>
        <WorkflowRunDetailBlock run={detail} />
        {inspectBlock}
        {replayBlock}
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

  // the r776 replay lane — POST /api/v1/workflow/runs/{run_id}/replay:
  // the run's STORED spec is re-executed (optional seed / synthetic
  // overrides — empty keeps the run's own seed and the route's
  // stand-in); sync answers land inline (the new run record is ALSO
  // seeded into the detail cache so the ledger drill-down opens
  // without a refetch), job mode rides the JobRunCard relay.
  const handleWorkflowReplay = useCallback(async (runId: string) => {
    setWfReplayBusyRunId(runId);
    setWfReplayRunId(runId);
    setWfReplayError(null);
    setWfReplay(null);
    setWfReplayJobId(null);
    const parsedSeed = Number(wfReplaySeedText.trim());
    const parsedSynthetic = Number(wfReplaySyntheticText.trim());
    try {
      const replayed = await mlApi.workflowReplayRun(runId, {
        mode: wfMode,
        seed:
          wfReplaySeedText.trim() !== "" && Number.isFinite(parsedSeed)
            ? Math.trunc(parsedSeed)
            : null,
        nSynthetic:
          wfReplaySyntheticText.trim() !== "" && Number.isFinite(parsedSynthetic)
            ? Math.trunc(parsedSynthetic)
            : null,
      });
      setWfReplay(replayed);
      if (replayed.mode === "sync") {
        setWfDetails((prev) => ({
          ...prev,
          [replayed.run.run_id]: replayed.run,
        }));
        setWfRun(replayed.run);
      } else {
        setWfReplayJobId(replayed.job_id);
      }
    } catch (error) {
      setWfReplay(null);
      setWfReplayError(describeError(error));
    } finally {
      setWfReplayBusyRunId(null);
    }
  }, [wfMode, wfReplaySeedText, wfReplaySyntheticText]);

  // the job-mode replay's relay: the JobManager result carries the
  // new run record — same cache-seeding + ledger refresh as sync
  const handleWfReplayResult = useCallback((result: unknown) => {
    try {
      const record = parseWorkflowRunRecord(result, "workflow replay job result");
      setWfDetails((prev) => ({ ...prev, [record.run_id]: record }));
      setWfRun(record);
    } catch (error) {
      setWfReplayError(describeError(error));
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
      const firstGroup = Array.isArray(summary["groups"])
        ? (summary["groups"] as unknown[])[0]
        : null;
      const hasAuc =
        typeof firstGroup === "object" &&
        firstGroup !== null &&
        "auc" in (firstGroup as Record<string, unknown>);
      if (hasAuc) {
        const groupCount = Array.isArray(summary["groups"])
          ? (summary["groups"] as unknown[]).length
          : 0;
        return `groups ${String(summary["n_groups_total"])} (${groups}) · rows ${String(summary["n_rows"])} · NCA profiles ${groupCount}`;
      }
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
    if (typeof summary["n_scenarios"] === "number") {
      const scenarios = Array.isArray(summary["scenarios"])
        ? (summary["scenarios"] as unknown[]).length
        : 0;
      return `scenarios ${String(summary["n_scenarios"])} · ka ${num(summary["ka"])} · ke ${num(summary["ke"])} · profiles ${scenarios}`;
    }
    const scanCounts = summary["counts"];
    if (
      typeof scanCounts === "object" &&
      scanCounts !== null &&
      "n_target" in (scanCounts as Record<string, unknown>)
    ) {
      const counts = scanCounts as Record<string, unknown>;
      return `reference ${String(counts["n_reference"] ?? "—")} · targets ${String(counts["n_target"] ?? "—")} · pairs ${String(counts["n_pairs"] ?? "—")}`;
    }
    if (typeof summary["n_murcko_nodes"] === "number") {
      return `valid ${String(summary["n_valid"])}/${String(summary["n_input"])} · invalid ${String(summary["n_invalid"] ?? 0)} · murcko nodes ${String(summary["n_murcko_nodes"])} · generic nodes ${String(summary["n_generic_nodes"] ?? 0)} · edges ${String(summary["n_edges"] ?? 0)}`;
    }
    if (
      typeof summary["n_cliffs"] === "number" &&
      typeof summary["n_pairs"] === "number"
    ) {
      return `rows ${String(summary["n_rows"])} · invalid ${String(summary["n_invalid_rows"] ?? 0)} · pairs ${String(summary["n_pairs"])} · cliffs ${String(summary["n_cliffs"])} · transformations ${String(summary["n_transformations"] ?? 0)}`;
    }
    if (typeof summary["n_feasible"] === "number") {
      return `rows ${String(summary["n_rows"])} · valid ${String(summary["n_valid"])} · invalid ${String(summary["n_invalid"] ?? 0)} · feasible ${String(summary["n_feasible"])}`;
    }
    if (
      typeof summary["n_candidates"] === "number" &&
      typeof summary["strategy"] === "string"
    ) {
      const counts =
        typeof summary["counts"] === "object" && summary["counts"] !== null
          ? (summary["counts"] as Record<string, unknown>)
          : {};
      return `strategy ${summary["strategy"]} · candidates ${String(summary["n_candidates"])} · labeled ${String(counts["n_labeled"] ?? "—")} · pool ${String(counts["n_pool"] ?? "—")}`;
    }
    if (
      typeof summary["n_poses"] === "number" &&
      typeof summary["best_affinity"] === "number"
    ) {
      return `poses ${String(summary["n_poses"])} · best affinity ${num(summary["best_affinity"])} kcal/mol`;
    }
    if (
      typeof summary["n_points"] === "number" &&
      typeof summary["c_max"] === "number" &&
      typeof summary["route"] === "string"
    ) {
      return `route ${summary["route"]} · Cmax ${num(summary["c_max"])} · Tmax ${num(summary["t_max"])} · AUC ${num(summary["auc"])} · steps ${String(summary["n_steps"] ?? "—")}`;
    }
    if (
      typeof summary["n_subjects"] === "number" &&
      typeof summary["objf"] === "number"
    ) {
      const estimates =
        typeof summary["estimates"] === "object" && summary["estimates"] !== null
          ? Object.entries(summary["estimates"] as Record<string, unknown>)
              .map(([k, v]) => `${k}=${num(v)}`)
              .join(", ")
          : "—";
      return `subjects ${String(summary["n_subjects"])} · obs ${String(summary["n_obs"] ?? "—")} · ${estimates} · objf ${num(summary["objf"])}`;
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
  const [inferentialResult, setInferentialResult] =
    useState<StageResultPayload | null>(null);
  const [cleaningResult, setCleaningResult] =
    useState<StageResultPayload | null>(null);
  const [algorithmCatalogResult, setAlgorithmCatalogResult] =
    useState<StageResultPayload | null>(null);
  const [bestOfMlResult, setBestOfMlResult] =
    useState<StageResultPayload | null>(null);
  const [featureSelectionResult, setFeatureSelectionResult] =
    useState<StageResultPayload | null>(null);
  const [adCatalogResult, setAdCatalogResult] =
    useState<StageResultPayload | null>(null);
  const [admetLaneResult, setAdmetLaneResult] =
    useState<StageResultPayload | null>(null);
  const [dtaLaneResult, setDtaLaneResult] =
    useState<StageResultPayload | null>(null);
  const [repurposingLaneResult, setRepurposingLaneResult] =
    useState<StageResultPayload | null>(null);
  const [drugResponseLaneResult, setDrugResponseLaneResult] =
    useState<StageResultPayload | null>(null);
  const [cellLineAnalysisResult, setCellLineAnalysisResult] =
    useState<StageResultPayload | null>(null);
  const combinedDrugResponseLaneResult = useMemo<StageResultPayload | null>(() => {
    if (drugResponseLaneResult === null) return cellLineAnalysisResult;
    if (cellLineAnalysisResult === null) return drugResponseLaneResult;
    return {
      title: "Drug response and cell-line biology",
      rows: [...(drugResponseLaneResult.rows ?? []), ...(cellLineAnalysisResult.rows ?? [])],
      figures: [...(drugResponseLaneResult.figures ?? []), ...(cellLineAnalysisResult.figures ?? [])],
      artifacts: [...(drugResponseLaneResult.artifacts ?? []), ...(cellLineAnalysisResult.artifacts ?? [])],
    };
  }, [drugResponseLaneResult, cellLineAnalysisResult]);
  const [pharmacogenomicsLaneResult, setPharmacogenomicsLaneResult] =
    useState<StageResultPayload | null>(null);
  const [multiobjectiveLaneResult, setMultiobjectiveLaneResult] =
    useState<StageResultPayload | null>(null);

  const combinedDistributionsResult = useMemo<StageResultPayload | null>(() => {
    if (distributionsResult === null) return inferentialResult;
    if (inferentialResult === null) return distributionsResult;
    return {
      title: "Statistical distributions and inferential analysis",
      rows: [
        ...(distributionsResult.rows ?? []),
        ...(inferentialResult.rows ?? []),
      ],
      figures: [
        ...(distributionsResult.figures ?? []),
        ...(inferentialResult.figures ?? []),
      ],
      artifacts: [
        ...(distributionsResult.artifacts ?? []),
        ...(inferentialResult.artifacts ?? []),
      ],
    };
  }, [distributionsResult, inferentialResult]);

  const mlStageResult = useMemo<StageResultPayload | null>(
    () =>
      buildMlStageResult({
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
        admetLaneResult,
        dtaLaneResult,
        repurposingLaneResult,
        drugResponseLaneResult: combinedDrugResponseLaneResult,
        pharmacogenomicsLaneResult,
        multiobjectiveLaneResult,
        wfValidate,
        wfRun,
        wfRuns,
        ssResult,
        ssEvalResult,
        ssrResult,
        exResult,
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
        distributionsResult: combinedDistributionsResult,
        cleaningResult,
        algorithmCatalogResult,
        bestOfMlResult,
        featureSelectionResult,
        conformalStageResult,
        sensitivityStageResult,
        integratedGradientsStageResult,
        mlCrossValidationStageResult,
        advancedValidationResult,
    nestedValidationStageResult,
        adCatalogResult,
      }),
    [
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
    admetLaneResult,
    dtaLaneResult,
    repurposingLaneResult,
    combinedDrugResponseLaneResult,
    pharmacogenomicsLaneResult,
    multiobjectiveLaneResult,
    wfValidate,
    wfRun,
    wfRuns,
    ssResult,
    ssEvalResult,
    ssrResult,
    exResult,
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
    combinedDistributionsResult,
    cleaningResult,
    algorithmCatalogResult,
    bestOfMlResult,
    featureSelectionResult,
    conformalStageResult,
    sensitivityStageResult,
    integratedGradientsStageResult,
    mlCrossValidationStageResult,
    advancedValidationResult,
    nestedValidationStageResult,
    adCatalogResult,
    ],
  );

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
        <DatasetSelectionStage
          registryError={registryError}
          datasets={datasets}
          selectedId={selectedId}
          selectDataset={selectDataset}
          selected={selected}
          selectionError={selectionError}
        />
      )}

      {stage === "target-features" && (
        <TargetFeaturesStage selected={selected} />
      )}


      {stage === "preprocess" && (
        <PreprocessStage
          preprocess={preprocess}
          setPreprocess={setPreprocess}
        />
      )}

      {stage === "configure-split-cv" && (
        <>
        <SplitCvStage
          cv={cv}
          setCv={setCv}
          tune={tune}
          setTune={setTune}
          nJobs={nJobs}
          setNJobs={setNJobs}
          randomState={randomState}
          setRandomState={setRandomState}
          splitStrategy={splitStrategy}
          setSplitStrategy={setSplitStrategy}
          splitSmilesColumn={splitSmilesColumn}
          setSplitSmilesColumn={setSplitSmilesColumn}
          splitGroupColumn={splitGroupColumn}
          setSplitGroupColumn={setSplitGroupColumn}
          splitTestSize={splitTestSize}
          setSplitTestSize={setSplitTestSize}
          selected={selected}
        />
        <MLNestedValidationLane
          dataset={selected}
          onResult={setNestedValidationStageResult}
        />
        </>
      )}

      {stage === "select-algorithm" && (
        <SelectAlgorithmStage
          selectedTask={selectedTask}
          catalog={catalog}
          catalogBusy={catalogBusy}
          catalogError={catalogError}
          selectedModel={selectedModel}
          setSelectedModel={setSelectedModel}
          computeNote={computeNote}
        />
      )}

      {stage === "configure-hyperparameters" && (
        <ConfigureHyperparametersStage
          modelParamsText={modelParamsText}
          setModelParamsText={setModelParamsText}
          modelParamsError={modelParamsError}
          suggestedParams={selectedSuggestedParams}
          parsedParams={parsedModelParams}
          writeSuggestedParam={writeSuggestedParam}
        />
      )}

            {stage === "train" && (
        <TrainStage
          selectedId={selectedId}
          selectedModel={selectedModel}
          selectedTask={selectedTask}
          cv={cv}
          tune={tune}
          nJobs={nJobs}
          randomState={randomState}
          splitStrategy={splitStrategy}
          splitGroupColumn={splitGroupColumn}
          splitTestSize={splitTestSize}
          trainBusy={trainBusy}
          trainError={trainError}
          trainJobId={trainJobId}
          trainedModel={trainedModel}
          trainedSplit={trainedSplit}
          handleTrain={handleTrain}
          handleTrainResult={handleTrainResult}
          verifiedDownload={verifiedDownload}
        />
      )}

      {stage === "evaluate-predictions" && (
        <>
          <EvaluateStage
            predictDatasetId={predictDatasetId}
            selectedTrainedId={selectedTrainedId}
            selectedTrained={selectedTrained}
            trainedModels={trainedModels}
            predictProba={predictProba}
            probaCapable={probaCapable}
            setPredictProba={setPredictProba}
            predictBusy={predictBusy}
            predictError={predictError}
            predictResult={predictResult}
            selectTrainedModel={selectTrainedModel}
            handlePredict={handlePredict}
            gpYTrue={gpYTrue}
            setGpYTrue={setGpYTrue}
            gpYPred={gpYPred}
            setGpYPred={setGpYPred}
            gpYSigma={gpYSigma}
            setGpYSigma={setGpYSigma}
            gpYLower={gpYLower}
            setGpYLower={setGpYLower}
            gpYUpper={gpYUpper}
            setGpYUpper={setGpYUpper}
          />
          <MLCrossValidationLane
            model={selectedTrained}
            datasets={datasets}
            onResult={setMLCrossValidationStageResult}
          />
          <AdvancedValidationPanel
            datasets={datasets}
            selected={selected}
            onResult={setAdvancedValidationResult}
          />
        </>
      )}

{stage === "compare" && (
        <CompareStage
          compareModels={compareModels}
          compareStrings={compareStrings}
          refreshTrained={refreshTrained}
          selectTrainedModel={selectTrainedModel}
          selectedTrainedId={selectedTrainedId}
          trainedListError={trainedListError}
          trainedModels={trainedModels}
        />
      )}{stage === "applicability-domain" && (
        <ApplicabilityDomainStage
          datasets={datasets}
          adArtifactStatus={adArtifactStatus}
          adAssembleBusy={adAssembleBusy}
          adAssembly={adAssembly}
          adAssemblyError={adAssemblyError}
          adBusy={adBusy}
          adDatasetXTest={adDatasetXTest}
          adError={adError}
          adFigure={adFigure}
          adJobId={adJobId}
          adK={adK}
          adNModels={adNModels}
          adPercentile={adPercentile}
          adResult={adResult}
          adSpaceComponents={adSpaceComponents}
          adSpaceFeatures={adSpaceFeatures}
          adSpaceKind={adSpaceKind}
          adStrings={adStrings}
          adUncertainty={adUncertainty}
          adXTest={adXTest}
          boxBridgeBusy={boxBridgeBusy}
          boxBridgeDatasetId={boxBridgeDatasetId}
          boxBusy={boxBusy}
          boxError={boxError}
          boxMetadataText={boxMetadataText}
          boxNote={boxNote}
          boxResult={boxResult}
          boxRowsText={boxRowsText}
          driftBusy={driftBusy}
          driftCurrentDatasetId={driftCurrentDatasetId}
          driftDatasetId={driftDatasetId}
          driftError={driftError}
          driftModelId={driftModelId}
          driftRefKind={driftRefKind}
          driftResult={driftResult}
          handleAdArtifactDownload={handleAdArtifactDownload}
          handleAnalyze={handleAnalyze}
          handleAnalyzeResult={handleAnalyzeResult}
          handleAssembleXTest={handleAssembleXTest}
          handleBoxBridgeRows={handleBoxBridgeRows}
          handleBoxCheck={handleBoxCheck}
          handleCancelAssembleXTest={handleCancelAssembleXTest}
          handleDrift={handleDrift}
          handleKnnDomain={handleKnnDomain}
          handleWilliams={handleWilliams}
          handleWilliamsArtifactDownload={handleWilliamsArtifactDownload}
          handleWilliamsResult={handleWilliamsResult}
          isRegressionModel={isRegressionModel}
          knnBusy={knnBusy}
          knnError={knnError}
          knnK={knnK}
          knnMetric={knnMetric}
          knnPercentile={knnPercentile}
          knnResult={knnResult}
          knnTestText={knnTestText}
          knnTrainText={knnTrainText}
          selectedTrained={selectedTrained}
          trainedModels={trainedModels}
          williamsArtifactStatus={williamsArtifactStatus}
          williamsBusy={williamsBusy}
          williamsError={williamsError}
          williamsFigure={williamsFigure}
          williamsJobId={williamsJobId}
          williamsResidualLimit={williamsResidualLimit}
          williamsResult={williamsResult}
          setAdFigure={setAdFigure}
          setAdK={setAdK}
          setAdNModels={setAdNModels}
          setAdPercentile={setAdPercentile}
          setAdSpaceComponents={setAdSpaceComponents}
          setAdSpaceFeatures={setAdSpaceFeatures}
          setAdSpaceKind={setAdSpaceKind}
          setAdUncertainty={setAdUncertainty}
          setBoxBridgeDatasetId={setBoxBridgeDatasetId}
          setBoxMetadataText={setBoxMetadataText}
          setBoxRowsText={setBoxRowsText}
          setDriftCurrentDatasetId={setDriftCurrentDatasetId}
          setDriftDatasetId={setDriftDatasetId}
          setDriftModelId={setDriftModelId}
          setDriftRefKind={setDriftRefKind}
          setKnnK={setKnnK}
          setKnnMetric={setKnnMetric}
          setKnnPercentile={setKnnPercentile}
          setKnnTestText={setKnnTestText}
          setKnnTrainText={setKnnTrainText}
          setWilliamsFigure={setWilliamsFigure}
          setWilliamsResidualLimit={setWilliamsResidualLimit}
        />
      )}      {stage === "admet-profile" && (
        <AdmetProfileLane
          admetRegistry={admetRegistry}
          mpoRegistry={mpoRegistry}
          onResult={setAdmetLaneResult}
        />
      )}

      {stage === "drug-target-interaction" && (
        <DtaLane dtaRegistry={dtaRegistry} onResult={setDtaLaneResult} />
      )}

      {stage === "drug-repurposing" && (
        <RepurposingLane rpRegistry={rpRegistry} onResult={setRepurposingLaneResult} />
      )}

      {stage === "drug-response" && (
        <div className="space-y-4">
          <DrugResponseLane drRegistry={drRegistry} onResult={setDrugResponseLaneResult} />
          <CellLineAnalysisLane datasets={datasets} onResult={setCellLineAnalysisResult} />
        </div>
      )}

      {stage === "pharmacogenomics" && (
        <PharmacogenomicsLane pgRegistry={pgRegistry} onResult={setPharmacogenomicsLaneResult} />
      )}

      {stage === "multiobjective-optimization" && (
        <MultiobjectiveLane moRegistry={moRegistry} onResult={setMultiobjectiveLaneResult} />
      )}

      {stage === "workflow-builder" && (
        <WorkflowBuilderStage
          builderStrings={builderStrings}
          handleWfRunResult={handleWfRunResult}
          handleWfTemplateChange={handleWfTemplateChange}
          handleWorkflowBatchRun={handleWorkflowBatchRun}
          handleWorkflowCompare={handleWorkflowCompare}
          handleWorkflowRun={handleWorkflowRun}
          handleWorkflowRunsLedger={handleWorkflowRunsLedger}
          handleWorkflowValidate={handleWorkflowValidate}
          handleWorkflowPreflight={handleWorkflowPreflight}
          handleWorkflowAssetUpload={handleWorkflowAssetUpload}
          handleWorkflowSpecSave={handleWorkflowSpecSave}
          handleWorkflowSpecs={handleWorkflowSpecs}
          handleWorkflowSpecLoad={handleWorkflowSpecLoad}
          setWfSpecName={setWfSpecName}
          wfPreflight={wfPreflight}
          wfPreflightBusy={wfPreflightBusy}
          wfAsset={wfAsset}
          wfAssetBusy={wfAssetBusy}
          wfSpecs={wfSpecs}
          wfSpecName={wfSpecName}
          wfSpecBusy={wfSpecBusy}
          setWfBatchItemsText={setWfBatchItemsText}
          setWfBatchSeedsText={setWfBatchSeedsText}
          setWfMode={setWfMode}
          setWfNSynthetic={setWfNSynthetic}
          setWfSeed={setWfSeed}
          setWfSpecText={setWfSpecText}
          toggleWorkflowCompareId={toggleWorkflowCompareId}
          toggleWorkflowRunDetail={toggleWorkflowRunDetail}
          wfBatch={wfBatch}
          wfBatchBusy={wfBatchBusy}
          wfBatchItemsText={wfBatchItemsText}
          wfBatchSeedsText={wfBatchSeedsText}
          wfBusy={wfBusy}
          wfCompare={wfCompare}
          wfCompareBusy={wfCompareBusy}
          wfCompareError={wfCompareError}
          wfCompareIds={wfCompareIds}
          wfDetailCell={wfDetailCell}
          wfDetailRunId={wfDetailRunId}
          wfError={wfError}
          wfJobId={wfJobId}
          wfLedgerBusy={wfLedgerBusy}
          wfMode={wfMode}
          wfNSynthetic={wfNSynthetic}
          wfRun={wfRun}
          wfRuns={wfRuns}
          wfSeed={wfSeed}
          wfSpecText={wfSpecText}
          wfStepTitles={wfStepTitles}
          wfSteps={wfSteps}
          wfTemplate={wfTemplate}
          wfTemplateId={wfTemplateId}
          wfTemplates={wfTemplates}
          wfValidate={wfValidate}
        />
      )}

      {stage === "semi-supervised-learning" && (
        <SemiSupervisedLearningStage
          classificationCatalog={classificationCatalog}
          handleSemiEvaluate={handleSemiEvaluate}
          handleSemiEvaluateResult={handleSemiEvaluateResult}
          handleSemiRegressionTrain={handleSemiRegressionTrain}
          handleSemiResult={handleSemiResult}
          handleSemiTrain={handleSemiTrain}
          isClassification={isClassification}
          isRegression={isRegression}
          regressionCatalog={regressionCatalog}
          selected={selected}
          semiStrings={semiStrings}
          setSsBaseEstimator={setSsBaseEstimator}
          setSsGamma={setSsGamma}
          setSsKBest={setSsKBest}
          setSsKernel={setSsKernel}
          setSsMaskFractionText={setSsMaskFractionText}
          setSsMaxIter={setSsMaxIter}
          setSsMethod={setSsMethod}
          setSsNNeighbors={setSsNNeighbors}
          setSsRandomState={setSsRandomState}
          setSsThreshold={setSsThreshold}
          setSsrAcceptQuantile={setSsrAcceptQuantile}
          setSsrBaseEstimator={setSsrBaseEstimator}
          setSsrEnsembleSize={setSsrEnsembleSize}
          setSsrHoldoutFraction={setSsrHoldoutFraction}
          setSsrMaskFractionText={setSsrMaskFractionText}
          setSsrMaxIter={setSsrMaxIter}
          setSsrRandomState={setSsrRandomState}
          ssBaseEstimator={ssBaseEstimator}
          ssError={ssError}
          ssEvalBusy={ssEvalBusy}
          ssEvalError={ssEvalError}
          ssEvalJobId={ssEvalJobId}
          ssEvalResult={ssEvalResult}
          ssGamma={ssGamma}
          ssJobId={ssJobId}
          ssKBest={ssKBest}
          ssKernel={ssKernel}
          ssMaskFractionText={ssMaskFractionText}
          ssMaxIter={ssMaxIter}
          ssMethod={ssMethod}
          ssNNeighbors={ssNNeighbors}
          ssRandomState={ssRandomState}
          ssResult={ssResult}
          ssThreshold={ssThreshold}
          ssrAcceptQuantile={ssrAcceptQuantile}
          ssrBaseEstimator={ssrBaseEstimator}
          ssrBusy={ssrBusy}
          ssrEnsembleSize={ssrEnsembleSize}
          ssrError={ssrError}
          ssrHoldoutFraction={ssrHoldoutFraction}
          ssrMaskFractionText={ssrMaskFractionText}
          ssrMaxIter={ssrMaxIter}
          ssrRandomState={ssrRandomState}
          ssrResult={ssrResult}
        />
      )}

      {stage === "explainability" && (
        <ExplainabilityStage
          datasets={datasets}
          onConformalResult={setConformalStageResult}
          onSensitivityResult={setSensitivityStageResult}
          onIntegratedGradientsResult={setIntegratedGradientsStageResult}
          exArtifactStatuses={exArtifactStatuses}
          exBusy={exBusy}
          exError={exError}
          exFigure={exFigure}
          exMaxRows={exMaxRows}
          exResult={exResult}
          handleExplain={handleExplain}
          handleExplainArtifactDownload={handleExplainArtifactDownload}
          selectedTrained={selectedTrained}
          setExFigure={setExFigure}
          setExMaxRows={setExMaxRows}
          xaiStrings={xaiStrings}
        />
      )}

      {stage === "multiresponse-regression" && (
        <MultiresponseRegressionStage
          datasets={datasets}
          handleMrExport={handleMrExport}
          handleMrPredict={handleMrPredict}
          handleMrTrain={handleMrTrain}
          mrBase={mrBase}
          mrBusy={mrBusy}
          mrCvFolds={mrCvFolds}
          mrDatasetId={mrDatasetId}
          mrError={mrError}
          mrExportArtifact={mrExportArtifact}
          mrFeatureColumns={mrFeatureColumns}
          mrGroupColumn={mrGroupColumn}
          mrMissing={mrMissing}
          mrModels={mrModels}
          mrPredictBusy={mrPredictBusy}
          mrPredictError={mrPredictError}
          mrPredictModelId={mrPredictModelId}
          mrPredictResult={mrPredictResult}
          mrPredictRowsText={mrPredictRowsText}
          mrPreprocess={mrPreprocess}
          mrRandomState={mrRandomState}
          mrRegistry={mrRegistry}
          mrResidualTarget={mrResidualTarget}
          mrResult={mrResult}
          mrSelectedStrategy={mrSelectedStrategy}
          mrStrategy={mrStrategy}
          mrTargetColumns={mrTargetColumns}
          mrTargetScaling={mrTargetScaling}
          mrTestSize={mrTestSize}
          mrWeightsText={mrWeightsText}
          mrsStrings={mrsStrings}
          setMrBase={setMrBase}
          setMrCvFolds={setMrCvFolds}
          setMrDatasetId={setMrDatasetId}
          setMrFeatureColumns={setMrFeatureColumns}
          setMrGroupColumn={setMrGroupColumn}
          setMrMissing={setMrMissing}
          setMrPredictModelId={setMrPredictModelId}
          setMrPredictRowsText={setMrPredictRowsText}
          setMrPreprocess={setMrPreprocess}
          setMrRandomState={setMrRandomState}
          setMrResidualTarget={setMrResidualTarget}
          setMrStrategy={setMrStrategy}
          setMrTargetColumns={setMrTargetColumns}
          setMrTargetScaling={setMrTargetScaling}
          setMrTestSize={setMrTestSize}
          setMrWeightsText={setMrWeightsText}
        />
      )}

      {stage === "experimental-design" && (
        <ExperimentalDesignStage
          datasets={datasets}
          doeStrings={doeStrings}
          handleRsmContour={handleRsmContour}
          handleRsmDesign={handleRsmDesign}
          handleRsmExport={handleRsmExport}
          handleRsmFit={handleRsmFit}
          handleRsmOptimize={handleRsmOptimize}
          handleRsmPredict={handleRsmPredict}
          rsmAlphaType={rsmAlphaType}
          rsmBlocks={rsmBlocks}
          rsmCenterPoints={rsmCenterPoints}
          rsmConfidence={rsmConfidence}
          rsmContourBusy={rsmContourBusy}
          rsmContourError={rsmContourError}
          rsmContourGrid={rsmContourGrid}
          rsmContourMode={rsmContourMode}
          rsmContourPairX={rsmContourPairX}
          rsmContourPairY={rsmContourPairY}
          rsmContourResponse={rsmContourResponse}
          rsmContourResult={rsmContourResult}
          rsmDatasetId={rsmDatasetId}
          rsmDesignBusy={rsmDesignBusy}
          rsmDesignError={rsmDesignError}
          rsmDesignKey={rsmDesignKey}
          rsmDesignResult={rsmDesignResult}
          rsmExportArtifact={rsmExportArtifact}
          rsmFactorRows={rsmFactorRows}
          rsmFitBusy={rsmFitBusy}
          rsmFitError={rsmFitError}
          rsmFitResult={rsmFitResult}
          rsmGoalChoices={rsmGoalChoices}
          rsmModels={rsmModels}
          rsmOptimizeBusy={rsmOptimizeBusy}
          rsmOptimizeError={rsmOptimizeError}
          rsmOptimizeResult={rsmOptimizeResult}
          rsmPredictBusy={rsmPredictBusy}
          rsmPredictError={rsmPredictError}
          rsmPredictModelId={rsmPredictModelId}
          rsmPredictResult={rsmPredictResult}
          rsmPredictText={rsmPredictText}
          rsmRandomize={rsmRandomize}
          rsmRegistry={rsmRegistry}
          rsmResponseColumns={rsmResponseColumns}
          rsmSeed={rsmSeed}
          setRsmAlphaType={setRsmAlphaType}
          setRsmBlocks={setRsmBlocks}
          setRsmCenterPoints={setRsmCenterPoints}
          setRsmConfidence={setRsmConfidence}
          setRsmContourGrid={setRsmContourGrid}
          setRsmContourMode={setRsmContourMode}
          setRsmContourPairX={setRsmContourPairX}
          setRsmContourPairY={setRsmContourPairY}
          setRsmContourResponse={setRsmContourResponse}
          setRsmDatasetId={setRsmDatasetId}
          setRsmDesignKey={setRsmDesignKey}
          setRsmFactorRows={setRsmFactorRows}
          setRsmGoalChoices={setRsmGoalChoices}
          setRsmPredictModelId={setRsmPredictModelId}
          setRsmPredictText={setRsmPredictText}
          setRsmRandomize={setRsmRandomize}
          setRsmResponseColumns={setRsmResponseColumns}
          setRsmSeed={setRsmSeed}
        />
      )}

      {stage === "export" && (
        <>
          <ExportStage
            digestStatus={digestStatus}
            exportArtifact={exportArtifact}
            exportBusy={exportBusy}
            exportError={exportError}
            exportFormat={exportFormat}
            exportSaveOutcome={exportSaveOutcome}
            exportStrings={exportStrings}
            handleDownload={handleDownload}
            handleExport={handleExport}
            predictResult={predictResult}
            setExportFormat={setExportFormat}
          />
          <ExperimentProvenancePanel datasets={datasets} />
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
        <>
          <DistributionsLane onResult={setDistributionsResult} />
          <InferentialTestsPanel onResult={setInferentialResult} />
        </>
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
        <>
          <AlgorithmCatalogLane onResult={setAlgorithmCatalogResult} />
          <BestOfMLPanel selected={selected} onResult={setBestOfMlResult} />
        </>
      )}

      {/* part25 Phase 3 (the r426 connect-up) — the leakage-safe
        Top-K feature-selection lane over /api/v1/ml/feature-selection:
        supervised methods select INSIDE each CV fold; unsupervised
        methods never claim predictive relevance. */}
      {stage === "feature-selection" && (
        <FeatureSelectionLane
          selected={selected}
          onResult={setFeatureSelectionResult}
          onDerivedDataset={handleDerivedFeatureDataset}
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
