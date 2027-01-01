import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  WorkflowShell,
  type WorkflowStageDef,
} from "@/components/workflow/WorkflowShell";
import { ArrowDownToLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DemoDataSection } from "@/components/demo/DemoDataSection";
import { SuggestedValueInput } from "@/components/inputs/SuggestedValueInput";
import { SuggestedTextValueInput } from "@/components/inputs/SuggestedTextValueInput"; // part25 Phase 11 item 66
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useJob } from "@/hooks/useJobTracking";
import { jobsApi } from "@/services/jobs/client";
import { ApiError } from "@/services/api/client";
import {
  datasetsApi,
  type DatasetView,
} from "@/services/datasets/client";
import {
  artifactsApi,
  type ArtifactView,
} from "@/services/artifacts/client";
import { saveDownloadedBlob } from "@/services/artifacts/download";
import {
  chemistryApi,
  parseDescriptorFrame,
  type DescriptorFrame,
} from "@/services/chemistry/client";
import { getEventStream } from "@/services/websocket/client";
import {
  assertChemFigureBounds,
  vizApi,
  type ChemFigureOptions,
  type ChemFigureResponse,
} from "@/services/visualization/client";
import {
  OBJECTIVE_KINDS,
  GA_CROSSOVER_LITERALS,
  GA_MUTATION_LITERALS,
  generativeApi,
  parseIterationUpdatePayload,
  parseMctsOptimizeView,
  parseOptimizeResult,
  parsePriorTrainResult,
  parseRlOptimizeView,
  parseTrainingMetricsPayload,
  type GenerationMetricsResult,
  type MctsOptimizeResult,
  type ObjectiveCatalogEntry,
  type OptimizationView,
  type PriorView,
  type PropertyShiftRow,
  type RlOptimizeResult,
  type SampleResponse,
  type TrainingMetricsPayload,
  type IterationUpdatePayload,

  parseFeaturePriorTrainResult,
  type FeaturePriorView,
  type FeatureSampleResponse,
} from "@/services/generative/client";
import {
  PlotlyFigure,
  type PlotPoint,
  type PlotTrace,
} from "@/components/charts/PlotlyFigure";
import { FigureFamilyLane } from "@/components/charts/FigureFamilyLane";
import { LossCurveChart } from "@/components/training/LossCurveChart";
import type { TrainingMetricsPoint } from "@/services/dl/client";
import { fmt, fmtN, useTranslation } from "@/services/i18n";

import { WorkflowArtifactsCard } from "@/components/artifacts/WorkflowArtifactsCard";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";
import { MoleculeSurgeryPanel } from "@/features/generative/MoleculeSurgeryPanel";
import { ReinventScoreTransformPanel } from "@/features/generative/ReinventScoreTransformPanel";
import { SelfiesCodecPanel } from "@/features/generative/SelfiesCodecPanel";
/**
 * The Generative AI workspace — part11 §11.4's complete sequential
 * workflow:
 *
 * Select Generation Method → Define Starting Molecules → Configure
 * Constraints/Objectives → Generate → Validate → Calculate Properties
 * → Filter → Rank → Visualize → Export
 *
 * Every control below executes the REAL backend through the typed
 * service layer (no fabricated data, no disabled pretend buttons).
 * The two REAL generation engines are the backend's own: the
 * `SmilesRnn` prior + sample lane (the prior's per-epoch loss curve
 * is REAL telemetry — one `training.metrics` envelope when training
 * ends — and the sample lane is sync by design: the route declares no
 * job mode, stated honestly, no pretend tracking) and the
 * `GeneticOptimizer` evolution over the nine-objective scoring
 * catalog (the optimizer's own progress callback drives one
 * `iteration.update` envelope per generation; the native cancel path
 * lands the job in CANCELLED, never FAILED). The Validate and
 * Calculate Properties stages ride the REAL descriptor engine
 * (`POST /api/v1/chemistry/descriptors`, `rdkit_all`): the frame's own
 * index IS the validity verdict — the backend drops every SMILES it
 * cannot parse, so the generated set minus the frame's index is the
 * invalid lane, never a client-side guess. The Filter stage selects
 * kept/filtered lanes over the REAL computed property values; the
 * Rank stage orders by the objective score (the optimize lane) or a
 * selected property (the sample lane); the Visualize stage registers
 * REAL figure artifacts (the prior's loss curve, the ranked score
 * profile) through the four-format export stack; the Export stage
 * rides the rows-based table lane with the backend's own 5000-row cap
 * mirrored client-side. The honest exceptions are stated where they
 * live: the similarity/substructure/novelty objectives need their
 * own params (a missing param is the route's own 422, surfaced
 * verbatim), and the multi objective nests the catalog's own kinds.
 */

/** The backend's own table-export row cap (visualization.py's `_MAX_ROWS`). */
const TABLE_EXPORT_MAX_ROWS = 5000;

/** The chemistry engine's own request cap (chemistry.py's max_length). */
const CHEMISTRY_MAX_SMILES = 500;

type GenerationMethod =
  | "prior-sample"
  | "optimize"
  | "rl-optimize"
  | "mcts-optimize";

/** One working-set molecule — the unified row both engines produce. */
interface WorkingRow {
  readonly smiles: string;
  /** The optimize lane's objective score (null on the sample lane). */
  readonly score: number | null;
  readonly breakdown: Readonly<Record<string, unknown>>;
}

function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    const detail = error.detail;
    if (
      typeof detail === "object" &&
      detail !== null &&
      "detail" in detail &&
      typeof (detail as Record<string, unknown>)["detail"] === "string"
    ) {
      return (detail as Record<string, string>)["detail"] ?? `HTTP ${error.status}`;
    }
    if (typeof detail === "string") {
      return detail;
    }
    return `HTTP ${error.status}`;
  }
  return error instanceof Error ? error.message : String(error);
}

function ErrorBanner({ message }: { message: string }) {
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      className="rounded-md border border-[var(--color-destructive)] bg-[var(--color-destructive)]/10 px-3 py-2 text-sm text-[var(--color-foreground)]"
    >
      <span className="font-medium">{t.generativeGenerate.requestFailedPrefix}</span>{" "}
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

/** One table cell's honest rendering (§17.3: type-aware, bounded). */
function formatValue(value: unknown): string {
  if (value === null || value === undefined) {
    return "—";
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      return "—";
    }
    return Number.isInteger(value) ? String(value) : value.toFixed(4);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => formatValue(v)).join(", ")}]`;
  }
  return String(value);
}

/** The property sheet's numeric column picker payload. */
interface PropertyColumn {
  readonly name: string;
  readonly values: readonly (number | null)[];
}

/**
 * part23 §5.2 — the MOSES audit's own property-shift table as a REAL
 * grouped bar chart: one bar group per property (MW / MolLogP / TPSA /
 * QED), two traces — the generated mean against the reference mean —
 * every bar carrying `[property, shift]` in its `customdata` (§22.5).
 * A reference the caller never supplied leaves the reference trace
 * honestly empty (null means stay null, never a fabricated second
 * curve); an audit with no finite mean at all is the honest stated
 * note. The cells + table alongside stay (the phase retires the
 * chart-as-text-substitute, never the numbers themselves).
 */
function PropertyShiftFigure({
  rows,
}: {
  rows: readonly PropertyShiftRow[];
}) {
  const plottable = rows.some(
    (row) =>
      (typeof row.generated_mean === "number" &&
        Number.isFinite(row.generated_mean)) ||
      (typeof row.reference_mean === "number" &&
        Number.isFinite(row.reference_mean)),
  );
  const traces = useMemo<readonly PlotTrace[]>(
    () => [
      {
        type: "bar",
        name: "generated mean",
        x: rows.map((row) => row.property),
        y: rows.map((row) => row.generated_mean),
        customdata: rows.map((row) => [row.property, row.shift]),
        hovertemplate:
          "%{customdata[0]} · generated mean %{y:.4g}" +
          "<br>shift vs reference %{customdata[1]}<extra></extra>",
        marker: { color: "var(--chart-1)" },
      },
      {
        type: "bar",
        name: "reference mean",
        x: rows.map((row) => row.property),
        y: rows.map((row) => row.reference_mean),
        customdata: rows.map((row) => [row.property, row.shift]),
        hovertemplate:
          "%{customdata[0]} · reference mean %{y:.4g}" +
          "<br>shift vs reference %{customdata[1]}<extra></extra>",
        marker: { color: "var(--chart-2)" },
      },
    ],
    [rows],
  );
  if (!plottable) {
    return (
      <p className="text-xs text-[var(--color-muted-foreground)]">
        the audit answered no finite property mean — no bar is drawn
        (the table below carries every real value the engine measured)
      </p>
    );
  }
  return (
    <PlotlyFigure
      data={traces}
      layout={{
        barmode: "group",
        xaxis: { title: { text: "property" } },
        yaxis: { title: { text: "mean value" } },
        margin: { l: 56, r: 12, t: 8, b: 40 },
      }}
      height={240}
      ariaLabel="the MOSES property shifts as generated-versus-reference mean bars"
    />
  );
}

/** part27 Phase 5 (r448) — the Generative AI page's stage registry,
 *  mirroring the definitions.ts block verbatim: the twelve lanes (the
 *  ten §11.4 stages in the shipped order + the two annex lanes that
 *  lived unregistered since r441). */
const GEN_STAGES: readonly WorkflowStageDef[] = [
  {
    id: "select-method",
    label: "Select Generation Method",
    description:
      "Pick the generative method — the sampler, the evolutionary search, the MCTS planner, or the RL lane, each with its own contract.",
  },
  {
    id: "starting-molecules",
    label: "Define Starting Molecules",
    description: "Supply the seed structures the method starts from.",
  },
  {
    id: "constraints-objectives",
    label: "Configure Constraints/Objectives",
    description:
      "State the hard constraints and the scored objectives generation must respect.",
  },
  {
    id: "generate",
    label: "Generate",
    description:
      "Run the generator as a real job — live progress with cancellation.",
  },
  {
    id: "validate",
    label: "Validate",
    description:
      "Check every candidate: parseable, chemically valid, inside the stated constraints.",
  },
  {
    id: "properties",
    label: "Calculate Properties",
    description: "Compute each survivor's property profile.",
  },
  {
    id: "filter",
    label: "Filter",
    description:
      "Apply the filters — the hard cuts that decide what survives.",
  },
  {
    id: "rank",
    label: "Rank",
    description: "Order the survivors by the declared objectives.",
  },
  {
    id: "visualize",
    label: "Visualize",
    description:
      "The structures and their property landscape — the workflow-owned view.",
  },
  {
    id: "export",
    label: "Export",
    description:
      "Write the ranked structures and their profiles to portable formats.",
  },
  {
    id: "selfies-robustness",
    label: "SELFIES robustness — validity under corruption",
    description:
      "VIZ-3's chem lane (kind selfies-robustness) over a registered dataset's own SMILES column — how much survives corruption.",
  },
  {
    id: "feature-generative",
    label: "Feature-space GAN & diffusion — the generative model lanes",
    description:
      "FEATURE-space GAN and diffusion models over the selected dataset's feature matrix — synthetic feature-space rows, never molecular structures.",
  },
];

type GenStageId = "overview" | (typeof GEN_STAGES)[number]["id"];

/** The global search's exact-section request (part27 Phase 5,
 *  r443; extended to this workspace at r448): { stageId, nonce }
 *  or null — the App forwards the routing pair for the
 *  shell-migrated workflows and the page consumes it once. */
export interface GenStageRequest {
  readonly stageId: string | null;
  readonly nonce: number;
}

export interface GenerativePageProps {
  /** The pending search request (null when none is pending). */
  readonly stageRequest?: GenStageRequest | null;
  /** Called exactly once per consumed request, so App can clear it. */
  readonly onStageRequestConsumed?: () => void;
}

export function GenerativePage({
  stageRequest = null,
  onStageRequestConsumed,
}: GenerativePageProps) {
  // part27 Phase 6 (r550 — the thirty-rounds firing continuing) — the
  // Generate stage lane rides the live locale through the
  // ``generativeGenerate`` branch: the four method bodies below (the
  // prior-sample train/sample pair, the RL / MCTS / GA optimize lanes)
  // localize their chrome — buttons, busy labels, route notes, verdict
  // titles, knob labels + explanations, empty states, templates —
  // while every VALUE stays machine (the backend's own route paths,
  // the engine names, the measured report lines, the request
  // vocabulary; see the stage region's own comments).
  const { t } = useTranslation();
  const generateStrings = t.generativeGenerate;
  // part27 Phase 6 (r551 — the thirty-rounds firing continuing) — the
  // Configure Constraints/Objectives stage lane rides the live locale
  // through the ``generativeConstraints`` branch: the stage's two
  // method bodies (the prior-sample architecture/registry pair and
  // the optimize objective/evolution pair) localize their chrome —
  // card titles + descriptions, the shared representation label, the
  // two SELFIES hints, the prior-name explanation, the eighteen knob
  // labels with their schema-anchored explanations, the operator-mode
  // labels with their option glosses, the registry's empty option, and
  // the objective-param explanation template — while every VALUE stays
  // machine (the objective-kind names, the catalog's own description
  // strings, the param field names, the prior registry's own rows and
  // measured report, the representation tokens, the operator-mode
  // values, and the spec echo; see the stage region's own comments).
  const constraintStrings = t.generativeConstraints;
  // part27 Phase 6 (r552 — the thirty-rounds firing continuing) — the
  // Validate stage lane rides the live locale through the
  // ``generativeValidate`` branch: the stage's own body (the blank-SMILES
  // accounting note, the validate pair with its busy label and the
  // descriptor route note, the job relay's result label, the valid/
  // invalid verdict cards with their count templates and descriptions,
  // the verdict empty state, the MOSES metrics card with its description,
  // the reference-corpus label with its three options, the compute pair
  // with its busy label, the working-set count note, the novelty
  // not-measured note, the IntDiv truncation note, the property-shifts
  // title with the four table headers, the reference lead with its
  // none-supplied note, and the metrics empty state) localize their
  // chrome — while every VALUE stays machine (the MOSES validity/
  // uniqueness/novelty/IntDiv1/scaffold-diversity headline labels, the
  // QED/SA-class property rows, the SMILES tokens, the computed
  // percentages and counts, the select values, the aria labels, the
  // descriptor.progress telemetry, and the backend's own route paths;
  // see the stage region's own comments).
  const validateStrings = t.generativeValidate;
  const [stage, setStage] = useState<GenStageId>("overview");

  // part27 Phase 5 (r448) — the global subsection search's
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
      requested !== null && GEN_STAGES.some((s) => s.id === requested);
    setStage(known ? (requested as GenStageId) : "overview");
    onStageRequestConsumed?.();
  }, [stageRequest]);

  // stage 1 — the generation method + the live objective catalog
  const [method, setMethod] = useState<GenerationMethod>("prior-sample");
  const [objectives, setObjectives] = useState<readonly ObjectiveCatalogEntry[]>([]);
  const [objectivesError, setObjectivesError] = useState<string | null>(null);
  const [objectivesBusy, setObjectivesBusy] = useState(true);

  // stage 2 — the starting molecules
  const [datasets, setDatasets] = useState<readonly DatasetView[]>([]);
  const [registryError, setRegistryError] = useState<string | null>(null);
  const [selectedDatasetId, setSelectedDatasetId] = useState<string | null>(null);
  const [selectedDataset, setSelectedDataset] = useState<DatasetView | null>(null);
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const [selectedColumn, setSelectedColumn] = useState<string>("");
  const [inlineSmiles, setInlineSmiles] = useState<string>(
    "CCO\nCCN\nCC(=O)O\nc1ccccc1C\nCC(C)Cc1ccc(O)cc1",
  );

  // stage 3 — the configuration (prior lane / optimize lane)
  const [priorName, setPriorName] = useState("smiles-prior");
  const [embeddingDim, setEmbeddingDim] = useState(48);
  const [hiddenDim, setHiddenDim] = useState(96);
  const [nLayers, setNLayers] = useState(1);
  const [epochs, setEpochs] = useState(8);
  const [batchSize, setBatchSize] = useState(32);
  const [lr, setLr] = useState(0.005);
  const [gradClip, setGradClip] = useState(5);
  const [priorSeed, setPriorSeed] = useState(42);
  // GEN-5 (row 39): the representation switch — one state for both
  // lanes (the roadmap's "the prior-train/optimize requests").
  // "selfies" encodes the corpus through the codec before training
  // (token-level vocabulary) and the GA rides the symbol-level
  // operators; switching away resets structural operator modes to
  // the SELFIES lane's uniform/splice pair — a visible change, never
  // a silent server-side coercion.
  const [representation, setRepresentation] = useState<"smiles" | "selfies">(
    "smiles",
  );

  const [objectiveKind, setObjectiveKind] = useState("qed");
  const [objectiveParams, setObjectiveParams] = useState<Record<string, string>>({});
  const [populationSize, setPopulationSize] = useState(64);
  const [generations, setGenerations] = useState(20);
  const [mutationRate, setMutationRate] = useState(0.08);
  const [crossoverRate, setCrossoverRate] = useState(0.7);
  const [elitism, setElitism] = useState(4);
  const [tournamentK, setTournamentK] = useState(3);
  const [maxSmilesLength, setMaxSmilesLength] = useState(120);
  // GEN-1: the operator modes (the engine's own vocabulary) + the
  // scaffold-hop child gate
  const [gaMutationMode, setGaMutationMode] = useState<
    "uniform" | "scaffold" | "topology" | "bioisostere"
  >("uniform");
  const [gaCrossoverMode, setGaCrossoverMode] = useState<
    "splice" | "scaffold_hop"
  >("splice");
  const [gaMinHeavyAtoms, setGaMinHeavyAtoms] = useState(1);
  const [gaSeed, setGaSeed] = useState(42);
  const [topN, setTopN] = useState(10);

  // the feature-space GAN / Diffusion lanes (part18 §5.6 — generative
  // models over the SELECTED dataset's feature matrix; FEATURE-space,
  // not molecules — the cards say so and the notes ride every response)
  const [fsmLatentDim, setFsmLatentDim] = useState(8);
  const [fsmTimesteps, setFsmTimesteps] = useState(50);
  const [fsmEpochs, setFsmEpochs] = useState(40);
  const [fsmSampleN, setFsmSampleN] = useState(24);
  const [fsmSampleSeed, setFsmSampleSeed] = useState(0);
  const [ganJobId, setGanJobId] = useState<string | null>(null);
  const [ganError, setGanError] = useState<string | null>(null);
  const [ganBusy, setGanBusy] = useState(false);
  const [ganPrior, setGanPrior] = useState<FeaturePriorView | null>(null);
  const [ganSampleResult, setGanSampleResult] = useState<FeatureSampleResponse | null>(null);
  const [ganSampleBusy, setGanSampleBusy] = useState(false);
  const [diffusionJobId, setDiffusionJobId] = useState<string | null>(null);
  const [diffusionError, setDiffusionError] = useState<string | null>(null);
  const [diffusionBusy, setDiffusionBusy] = useState(false);
  const [diffusionPrior, setDiffusionPrior] = useState<FeaturePriorView | null>(null);
  const [diffusionSampleResult, setDiffusionSampleResult] = useState<FeatureSampleResponse | null>(null);
  const [diffusionSampleBusy, setDiffusionSampleBusy] = useState(false);

  // the prior registry (a trained prior can be selected directly)
  const [priors, setPriors] = useState<readonly PriorView[]>([]);
  const [selectedPriorId, setSelectedPriorId] = useState<string>("");
  const [selectedPrior, setSelectedPrior] = useState<PriorView | null>(null);

  // stage 4 — generate
  const [priorJobId, setPriorJobId] = useState<string | null>(null);
  const [trainedPrior, setTrainedPrior] = useState<PriorView | null>(null);
  const [trainError, setTrainError] = useState<string | null>(null);
  const [trainBusy, setTrainBusy] = useState(false);
  const [trainingMetrics, setTrainingMetrics] = useState<TrainingMetricsPayload | null>(null);
  const [sampleN, setSampleN] = useState(20);
  const [temperature, setTemperature] = useState(1);
  // part23 Stage D §6.3 — the two optional sample knobs (top_k, seed)
  // move from free-text to the shared SuggestedValueInput's honest
  // null: empty IS off / random, exactly the placeholder semantics
  // the raw fields carried
  const [topK, setTopK] = useState<number | null>(null);
  const [sampleSeed, setSampleSeed] = useState<number | null>(null);
  const [maxLength, setMaxLength] = useState(120);
  const [sampleResult, setSampleResult] = useState<SampleResponse | null>(null);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const [sampleBusy, setSampleBusy] = useState(false);

  const [optimizeJobId, setOptimizeJobId] = useState<string | null>(null);
  const [optimization, setOptimization] = useState<OptimizationView | null>(null);
  const [optimizeError, setOptimizeError] = useState<string | null>(null);
  const [optimizeBusy, setOptimizeBusy] = useState(false);
  const [iterations, setIterations] = useState<readonly IterationUpdatePayload[]>([]);

  // the RL lane (GEN-3 — the roadmap's row 17: the REINVENT-style
  // optimizer over a session prior or the engine's own on-the-fly one)
  const [rlPriorId, setRlPriorId] = useState<string>("");
  const [rlIterations, setRlIterations] = useState(30);
  const [rlBatchSize, setRlBatchSize] = useState(32);
  const [rlSeed, setRlSeed] = useState(42);
  const [rlTopN, setRlTopN] = useState(20);
  const [rlPriorEpochs, setRlPriorEpochs] = useState(2);
  const [rlTemperature, setRlTemperature] = useState(0.9);
  const [rlLearningRate, setRlLearningRate] = useState(0.003);
  const [rlAnchorWeight, setRlAnchorWeight] = useState(0.1);
  const [rlEntropyBonus, setRlEntropyBonus] = useState(0.02);
  const [rlReplaySize, setRlReplaySize] = useState(64);
  const [rlPatience, setRlPatience] = useState(5);
  const [rlMaxSmilesLength, setRlMaxSmilesLength] = useState(120);
  const [rlBusy, setRlBusy] = useState(false);
  const [rlJobId, setRlJobId] = useState<string | null>(null);
  const [rlError, setRlError] = useState<string | null>(null);
  const [rlResult, setRlResult] = useState<RlOptimizeResult | null>(null);

  // the MCTS lane (GEN-4 — the roadmap's row 18: the ChemTSv2-style
  // tree search over a session prior (the tree POLICY) or the engine's
  // own on-the-fly one; the extension mode roots the tree at a prefix)
  const [mctsPriorId, setMctsPriorId] = useState<string>("");
  const [mctsPrefix, setMctsPrefix] = useState<string>("");
  const [mctsIterations, setMctsIterations] = useState(16);
  const [mctsTreePolicy, setMctsTreePolicy] = useState<"uct" | "puct">("uct");
  const [mctsSeed, setMctsSeed] = useState(42);
  const [mctsTopN, setMctsTopN] = useState(20);
  const [mctsBusy, setMctsBusy] = useState(false);
  const [mctsJobId, setMctsJobId] = useState<string | null>(null);
  const [mctsError, setMctsError] = useState<string | null>(null);
  const [mctsResult, setMctsResult] = useState<MctsOptimizeResult | null>(
    null,
  );

  // part23 §5.3 — the step curves' clicked-point detail (the clicked
  // iteration/cycle's own record, read from the point's customdata;
  // a new run's result clears the stale detail)
  const [rlStepDetail, setRlStepDetail] = useState<number | null>(null);
  const [mctsStepDetail, setMctsStepDetail] = useState<number | null>(null);

  // part23 §5.1 — the SELFIES-robustness lane relocated from the
  // Visualization workspace (the representation's own validity
  // experiment belongs with the generative lanes that own the
  // representation switch): one registered dataset + its SMILES
  // column through vizApi.chem's selfies-robustness kind
  const [selfiesDatasetId, setSelfiesDatasetId] = useState("");
  const [selfiesSmilesColumn, setSelfiesSmilesColumn] = useState("");
  const [selfiesDpi, setSelfiesDpi] = useState(150);
  const [selfiesFormat, setSelfiesFormat] = useState<
    "PNG" | "SVG" | "TIFF" | "JPEG"
  >("PNG");
  const [selfiesResult, setSelfiesResult] =
    useState<ChemFigureResponse | null>(null);
  const [selfiesError, setSelfiesError] = useState<string | null>(null);
  const [selfiesBusy, setSelfiesBusy] = useState(false);
  const [selfiesDigest, setSelfiesDigest] = useState<string | null>(null);

  // the unified working set (both engines land here)
  const [workingSet, setWorkingSet] = useState<readonly WorkingRow[]>([]);
  const [moleculeSurgeryResult, setMoleculeSurgeryResult] = useState<StageResultPayload | null>(null);
  const [workingSetLabel, setWorkingSetLabel] = useState<string>("");
  // stage 5b: the GEN-2 MOSES metrics lane (the roadmap's row 5)
  const [metricsReference, setMetricsReference] = useState<
    "none" | "inline" | "dataset"
  >("none");
  const [metricsBusy, setMetricsBusy] = useState(false);
  const [metricsError, setMetricsError] = useState<string | null>(null);
  const [metricsResult, setMetricsResult] = useState<GenerationMetricsResult | null>(null);

  // stage 5/6 — validate + properties (the REAL descriptor engine)
  const [descriptorJobId, setDescriptorJobId] = useState<string | null>(null);
  const [descriptorFrame, setDescriptorFrame] = useState<DescriptorFrame | null>(null);
  const [descriptorError, setDescriptorError] = useState<string | null>(null);
  const [descriptorBusy, setDescriptorBusy] = useState(false);
  const [descriptorProgress, setDescriptorProgress] = useState<string | null>(null);

  // stage 7 — filter
  const [filterColumn, setFilterColumn] = useState<string>("");
  const [filterMin, setFilterMin] = useState<string>("");
  const [filterMax, setFilterMax] = useState<string>("");

  // stage 8 — rank
  const [rankKey, setRankKey] = useState<string>("");
  const [rankDesc, setRankDesc] = useState(true);

  // stage 9 — visualize
  const [figureFormat, setFigureFormat] = useState<"PNG" | "SVG" | "TIFF" | "JPEG">("PNG");
  const [lossFigure, setLossFigure] = useState<ArtifactView | null>(null);
  const [rankFigure, setRankFigure] = useState<ArtifactView | null>(null);
  const [figureError, setFigureError] = useState<string | null>(null);
  const [figureBusy, setFigureBusy] = useState(false);
  const [lossDigest, setLossDigest] = useState<string | null>(null);
  const [rankDigest, setRankDigest] = useState<string | null>(null);

  // stage 10 — export
  const [exportFormat, setExportFormat] = useState<"csv" | "tsv" | "xlsx" | "md" | "json" | "html">("csv");
  const [exportArtifact, setExportArtifact] = useState<ArtifactView | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportDigest, setExportDigest] = useState<string | null>(null);

  // stage 1: the live objective catalog (the backend's own vocabulary)
  useEffect(() => {
    let cancelled = false;
    setObjectivesBusy(true);
    generativeApi
      .objectives()
      .then((response) => {
        if (!cancelled) {
          setObjectives(response.objectives);
          setObjectivesError(null);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setObjectivesError(describeError(error));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setObjectivesBusy(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshRegistries = useCallback(async () => {
    try {
      const response = await datasetsApi.list();
      setDatasets(response.datasets);
      setRegistryError(null);
    } catch (error) {
      setRegistryError(describeError(error));
    }
    try {
      const response = await generativeApi.priors();
      setPriors(response.priors);
    } catch {
      // the prior registry is best-effort here: the lane's own
      // errors surface at selection/training time
    }
  }, []);

  useEffect(() => {
    void refreshRegistries();
  }, [refreshRegistries]);

  const selectDataset = useCallback(async (datasetId: string) => {
    setSelectedDatasetId(datasetId);
    setSelectionError(null);
    setSelectedColumn("");
    try {
      const view = await datasetsApi.view(datasetId);
      setSelectedDataset(view);
    } catch (error) {
      setSelectedDataset(null);
      setSelectionError(describeError(error));
    }
  }, []);

  const selectPrior = useCallback((priorId: string) => {
    setSelectedPriorId(priorId);
    if (priorId === "") {
      setSelectedPrior(null);
      setTrainedPrior(null);
      return;
    }
    const found = priors.find((p) => p.prior_id === priorId);
    setSelectedPrior(found ?? null);
    setTrainedPrior(found ?? null);
  }, [priors]);

  // stage 2: the inline corpus (the route's own ≥ 5 rule)
  const inlineCorpus = useMemo(
    () =>
      inlineSmiles
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0),
    [inlineSmiles],
  );

  const corpusSource = useMemo<"inline" | "dataset" | "none">(() => {
    if (inlineCorpus.length >= 5) {
      return "inline";
    }
    if (selectedDatasetId !== null && selectedColumn !== "") {
      return "dataset";
    }
    return "none";
  }, [inlineCorpus.length, selectedDatasetId, selectedColumn]);

  // stage 3: the objective spec the optimize lane submits (the
  // catalog's own params; a missing required param is the route's 422)
  const objectiveSpec = useMemo<Record<string, unknown>>(() => {
    const spec: Record<string, unknown> = { kind: objectiveKind };
    for (const [key, raw] of Object.entries(objectiveParams)) {
      const trimmed = raw.trim();
      if (trimmed === "") {
        continue;
      }
      const numeric = Number(trimmed);
      spec[key] = Number.isFinite(numeric) && trimmed !== "" ? numeric : trimmed;
    }
    return spec;
  }, [objectiveKind, objectiveParams]);

  const objectiveEntry = useMemo(
    () => objectives.find((o) => o.kind === objectiveKind) ?? null,
    [objectives, objectiveKind],
  );

  // stage 4: the prior train lane (job mode — the REAL per-epoch loss
  // curve rides the training.metrics envelope + the REST relay)
  const handleTrainPrior = useCallback(async () => {
    setTrainBusy(true);
    setTrainError(null);
    setTrainedPrior(null);
    setTrainingMetrics(null);
    setSelectedPriorId("");
    setSelectedPrior(null);
    setSampleResult(null);
    setWorkingSet([]);
    setDescriptorFrame(null);
    setDescriptorJobId(null);
    try {
      const response = await generativeApi.trainPrior({
        smiles: corpusSource === "inline" ? inlineCorpus : null,
        datasetId: corpusSource === "dataset" ? selectedDatasetId : null,
        column: corpusSource === "dataset" ? selectedColumn : null,
        name: priorName,
        embeddingDim,
        hiddenDim,
        nLayers,
        epochs,
        batchSize,
        lr,
        gradClip,
        seed: priorSeed,
        representation,
      });
      if (response.mode === "sync") {
        setTrainedPrior(response.prior);
        setPriorJobId(null);
      } else {
        setPriorJobId(response.job.job_id);
      }
    } catch (error) {
      setTrainError(describeError(error));
    } finally {
      setTrainBusy(false);
    }
  }, [
    corpusSource, inlineCorpus, selectedDatasetId, selectedColumn,
    priorName, embeddingDim, hiddenDim, nLayers, epochs, batchSize,
    lr, gradClip, priorSeed, representation,
  ]);

  const handlePriorTrainResult = useCallback((result: unknown) => {
    try {
      const prior = parsePriorTrainResult(result, "generative prior train result");
      setTrainedPrior(prior);
      setSelectedPriorId(prior.prior_id);
      setSelectedPrior(prior);
    } catch (error) {
      setTrainError(describeError(error));
    }
  }, []);

  // stage 4: the sample lane (sync by design — the route's own shape)
  const handleSample = useCallback(async () => {
    const prior = trainedPrior ?? selectedPrior;
    if (prior === null) {
      return;
    }
    setSampleBusy(true);
    setSampleError(null);
    setSampleResult(null);
    setWorkingSet([]);
    setDescriptorFrame(null);
    setDescriptorJobId(null);
    setDescriptorProgress(null);
    setFilterColumn("");
    setRankKey("");
    setLossFigure(null);
    setRankFigure(null);
    setExportArtifact(null);
    try {
      const response = await generativeApi.sample({
        priorId: prior.prior_id,
        n: sampleN,
        temperature,
        topK,
        seed: sampleSeed,
        maxLength,
      });
      setSampleResult(response);
      setWorkingSet(
        response.samples.map((smiles) => ({
          smiles,
          score: null,
          breakdown: {},
        })),
      );
      setWorkingSetLabel(
        `${response.n_sampled} sampled SMILES off ${prior.name} (sync lane)`,
      );
    } catch (error) {
      setSampleError(describeError(error));
    } finally {
      setSampleBusy(false);
    }
  }, [trainedPrior, selectedPrior, sampleN, temperature, topK, sampleSeed, maxLength]);

  // stage 4: the optimize lane (job mode — the evolution's own
  // iteration.update telemetry + the REST relay)
  // the feature-space GAN lane (part18 §5.6): train on the SELECTED
  // dataset's feature matrix, then sample with the parity report
  const handleGanTrain = useCallback(async () => {
    if (selectedDatasetId === null) {
      return;
    }
    setGanBusy(true);
    setGanError(null);
    setGanJobId(null);
    setGanPrior(null);
    setGanSampleResult(null);
    try {
      const response = await generativeApi.ganTrain({
        datasetId: selectedDatasetId,
        name: "feature-gan",
        latentDim: fsmLatentDim,
        hiddenLayers: [32],
        dSteps: 1,
        epochs: fsmEpochs,
        batchSize: 32,
        learningRate: 2e-4,
        weightDecay: 0,
        randomState: 42,
      });
      if (response.mode === "job") {
        setGanJobId(response.job.job_id);
      } else {
        setGanPrior(response.prior);
      }
    } catch (error) {
      setGanError(describeError(error));
    } finally {
      setGanBusy(false);
    }
  }, [selectedDatasetId, fsmLatentDim, fsmEpochs]);

  const handleGanTrainResult = useCallback((result: unknown) => {
    try {
      setGanPrior(parseFeaturePriorTrainResult(result, "gan train result"));
    } catch (error) {
      setGanError(describeError(error));
    }
  }, []);

  const handleGanSample = useCallback(async () => {
    if (ganPrior === null) {
      return;
    }
    setGanSampleBusy(true);
    try {
      setGanSampleResult(
        await generativeApi.ganSample({
          priorId: ganPrior.priorId,
          n: fsmSampleN,
          seed: fsmSampleSeed,
        }),
      );
    } catch (error) {
      setGanError(describeError(error));
    } finally {
      setGanSampleBusy(false);
    }
  }, [ganPrior, fsmSampleN, fsmSampleSeed]);

  // the feature-space Diffusion lane: the DDPM train + reverse-chain
  const handleDiffusionTrain = useCallback(async () => {
    if (selectedDatasetId === null) {
      return;
    }
    setDiffusionBusy(true);
    setDiffusionError(null);
    setDiffusionJobId(null);
    setDiffusionPrior(null);
    setDiffusionSampleResult(null);
    try {
      const response = await generativeApi.diffusionTrain({
        datasetId: selectedDatasetId,
        name: "feature-diffusion",
        timesteps: fsmTimesteps,
        hiddenLayers: [32],
        epochs: fsmEpochs,
        batchSize: 32,
        learningRate: 1e-3,
        weightDecay: 1e-4,
        randomState: 42,
      });
      if (response.mode === "job") {
        setDiffusionJobId(response.job.job_id);
      } else {
        setDiffusionPrior(response.prior);
      }
    } catch (error) {
      setDiffusionError(describeError(error));
    } finally {
      setDiffusionBusy(false);
    }
  }, [selectedDatasetId, fsmTimesteps, fsmEpochs]);

  const handleDiffusionTrainResult = useCallback((result: unknown) => {
    try {
      setDiffusionPrior(
        parseFeaturePriorTrainResult(result, "diffusion train result"),
      );
    } catch (error) {
      setDiffusionError(describeError(error));
    }
  }, []);

  const handleDiffusionSample = useCallback(async () => {
    if (diffusionPrior === null) {
      return;
    }
    setDiffusionSampleBusy(true);
    try {
      setDiffusionSampleResult(
        await generativeApi.diffusionSample({
          priorId: diffusionPrior.priorId,
          n: fsmSampleN,
          seed: fsmSampleSeed,
        }),
      );
    } catch (error) {
      setDiffusionError(describeError(error));
    } finally {
      setDiffusionSampleBusy(false);
    }
  }, [diffusionPrior, fsmSampleN, fsmSampleSeed]);

  const handleOptimize = useCallback(async () => {
    setOptimizeBusy(true);
    setOptimizeError(null);
    setOptimization(null);
    setIterations([]);
    setWorkingSet([]);
    setDescriptorFrame(null);
    setDescriptorJobId(null);
    setDescriptorProgress(null);
    setFilterColumn("");
    setRankKey("");
    setLossFigure(null);
    setRankFigure(null);
    setExportArtifact(null);
    try {
      const response = await generativeApi.optimize({
        objective: objectiveSpec,
        seedSmiles:
          corpusSource === "inline" && inlineCorpus.length > 0
            ? inlineCorpus.slice(0, 200)
            : null,
        datasetId: corpusSource === "dataset" ? selectedDatasetId : null,
        column: corpusSource === "dataset" ? selectedColumn : null,
        populationSize,
        generations,
        mutationRate,
        crossoverRate,
        elitism,
        tournamentK,
        maxSmilesLength,
        mutationMode: gaMutationMode,
        crossoverMode: gaCrossoverMode,
        minHeavyAtoms: gaMinHeavyAtoms,
        seed: gaSeed,
        topN,
        representation,
      });
      if (response.mode === "sync") {
        setOptimization(response.optimization);
        setOptimizeJobId(null);
        setWorkingSet(
          response.optimization.top.map((row) => ({
            smiles: row.smiles,
            score: row.score,
            breakdown: row.breakdown,
          })),
        );
        setWorkingSetLabel(
          `the evolution's top ${response.optimization.top.length} molecules`,
        );
      } else {
        setOptimizeJobId(response.job.job_id);
      }
    } catch (error) {
      setOptimizeError(describeError(error));
    } finally {
      setOptimizeBusy(false);
    }
  }, [
    objectiveSpec, corpusSource, inlineCorpus, selectedDatasetId,
    selectedColumn, populationSize, generations, mutationRate,
    crossoverRate, elitism, tournamentK, maxSmilesLength, gaMutationMode,
    gaCrossoverMode, gaMinHeavyAtoms, gaSeed, topN, representation,
  ]);

  const handleOptimizeResult = useCallback((result: unknown) => {
    try {
      const optimization = parseOptimizeResult(result, "generative optimize result");
      setOptimization(optimization);
      setWorkingSet(
        optimization.top.map((row) => ({
          smiles: row.smiles,
          score: row.score,
          breakdown: row.breakdown,
        })),
      );
      setWorkingSetLabel(
        `the evolution's top ${optimization.top.length} molecules`,
      );
    } catch (error) {
      setOptimizeError(describeError(error));
    }
  }, []);

  // GEN-3: the RL optimizer — the REINVENT-style lane over a session
  // prior or the engine's own on-the-fly prior (job mode with
  // per-step telemetry + cancellation BETWEEN iterations)
  const handleRlOptimize = useCallback(async () => {
    setRlBusy(true);
    setRlError(null);
    setRlJobId(null);
    setRlResult(null);
    setWorkingSet([]);
    try {
      const response = await generativeApi.rlOptimize({
        objective: objectiveSpec,
        priorId: rlPriorId === "" ? null : rlPriorId,
        smiles:
          rlPriorId === "" && corpusSource === "inline" ? inlineCorpus : null,
        iterations: rlIterations,
        batchSize: rlBatchSize,
        priorEpochs: rlPriorEpochs,
        temperature: rlTemperature,
        lr: rlLearningRate,
        anchorWeight: rlAnchorWeight,
        entropyBonus: rlEntropyBonus,
        replaySize: rlReplaySize,
        patience: rlPatience,
        maxSmilesLength: rlMaxSmilesLength,
        seed: rlSeed,
        topN: rlTopN,
        mode: "job",
      });
      if (response.mode === "job") {
        setRlJobId(response.job.job_id);
      }
    } catch (error) {
      setRlError(describeError(error));
    } finally {
      setRlBusy(false);
    }
  }, [
    objectiveSpec,
    rlPriorId,
    corpusSource,
    inlineCorpus,
    rlIterations,
    rlBatchSize,
    rlPriorEpochs,
    rlTemperature,
    rlLearningRate,
    rlAnchorWeight,
    rlEntropyBonus,
    rlReplaySize,
    rlPatience,
    rlMaxSmilesLength,
    rlSeed,
    rlTopN,
  ]);

  const handleRlOptimizeResult = useCallback((result: unknown) => {
    try {
      const rl = parseRlOptimizeView(result, "generative rl-optimize result");
      setRlResult(rl);
      setWorkingSet(
        rl.optimization.top.map((row) => ({
          smiles: row.smiles,
          score: row.score,
          breakdown: row.breakdown,
        })),
      );
      setWorkingSetLabel(
        `the RL run's top ${rl.optimization.top.length} molecules`,
      );
    } catch (error) {
      setRlError(describeError(error));
    }
  }, []);

  const handleMctsOptimize = useCallback(async () => {
    setMctsBusy(true);
    setMctsError(null);
    setMctsJobId(null);
    setMctsResult(null);
    setWorkingSet([]);
    try {
      // the client pre-flight mirrors the route's own contract (the
      // DL-1 rule): a prefix with no room to grow is refused HERE,
      // never fired
      if (mctsPrefix.length >= 80) {
        throw new Error(
          `prefix (${mctsPrefix.length} chars) must be shorter than the
           max length (80) — there is no room to grow`,
        );
      }
      const response = await generativeApi.mctsOptimize({
        objective: objectiveSpec,
        priorId: mctsPriorId === "" ? null : mctsPriorId,
        smiles: null,
        priorEpochs: 8,
        prefix: mctsPrefix,
        iterations: mctsIterations,
        cVal: 1.0,
        treePolicy: mctsTreePolicy,
        puctC: 2.5,
        expansionThreshold: 0.995,
        simulationNum: 3,
        maxLen: 80,
        seed: mctsSeed,
        topN: mctsTopN,
        mode: "job",
      });
      if (response.mode === "job") {
        setMctsJobId(response.job.job_id);
      }
    } catch (error) {
      setMctsError(describeError(error));
    } finally {
      setMctsBusy(false);
    }
  }, [objectiveSpec, mctsPriorId, mctsPrefix, mctsIterations, mctsTreePolicy, mctsSeed, mctsTopN]);

  const handleMctsOptimizeResult = useCallback((result: unknown) => {
    try {
      const mcts = parseMctsOptimizeView(
        result,
        "generative mcts-optimize result",
      );
      setMctsResult(mcts);
      setWorkingSet(
        mcts.optimization.top.map((row) => ({
          smiles: row.smiles,
          score: row.score,
          breakdown: row.breakdown,
        })),
      );
      setWorkingSetLabel(
        `the MCTS run's top ${mcts.optimization.top.length} molecules`,
      );
    } catch (error) {
      setMctsError(describeError(error));
    }
  }, []);

  // stage 4's live telemetry: the prior lane's training.metrics loss
  // curve + the optimize lane's iteration.update generations
  useEffect(() => {
    if (priorJobId === null && optimizeJobId === null) {
      return;
    }
    const stream = getEventStream();
    const unsubscribe = stream.subscribe((envelope) => {
      if (priorJobId !== null && envelope.job_id === priorJobId) {
        if (envelope.event_type === "training.metrics") {
          try {
            setTrainingMetrics(
              parseTrainingMetricsPayload(envelope.payload, "training.metrics"),
            );
          } catch (error) {
            setTrainError(describeError(error));
          }
        }
      }
      if (optimizeJobId !== null && envelope.job_id === optimizeJobId) {
        if (envelope.event_type === "iteration.update") {
          try {
            const payload = parseIterationUpdatePayload(
              envelope.payload,
              "iteration.update",
            );
            // r762 — capped to the last 200 envelopes: the lane's
            // render reads only the latest payload, so the uncapped
            // array was pure O(iterations) growth with a re-render per
            // envelope — the freeze class
            setIterations((prev) => [...prev, payload].slice(-200));
          } catch (error) {
            setOptimizeError(describeError(error));
          }
        }
      }
    });
    return unsubscribe;
  }, [priorJobId, optimizeJobId]);

  // stage 5 + 6: the REAL descriptor engine over the working set (the
  // frame's own index IS the validity verdict — the backend drops
  // every SMILES it cannot parse)
  // the descriptor request's own contract: every SMILES non-empty
  // (chemistry.py's validator) — the RNN can sample zero-length
  // sequences, so the request list drops the blanks (they stay in the
  // validity verdict's invalid lane, stated below, never hidden)
  const descriptorRequest = useMemo(() => {
    const request: { row: WorkingRow; position: number }[] = [];
    workingSet.forEach((row, position) => {
      if (row.smiles.trim() !== "") {
        request.push({ row, position });
      }
    });
    return request;
  }, [workingSet]);

  const blankCount = workingSet.length - descriptorRequest.length;

  // stage 5b: the GEN-2 MOSES metrics lane — the working set audited
  // through the REAL generation_metrics engine (validity confirmed
  // against the parse verdict, uniqueness, novelty vs the user's
  // reference corpus, the internal diversities, the property shifts)
  const handleMetrics = useCallback(async () => {
    if (workingSet.length === 0) {
      return;
    }
    setMetricsBusy(true);
    setMetricsError(null);
    setMetricsResult(null);
    try {
      const reference =
        metricsReference === "inline"
          ? inlineCorpus.slice(0, 200)
          : null;
      const datasetId =
        metricsReference === "dataset" ? selectedDatasetId : null;
      const column =
        metricsReference === "dataset" ? selectedColumn : null;
      if (metricsReference === "inline" && reference !== null && reference.length < 1) {
        throw new Error(
          "the inline reference corpus is empty — paste SMILES in the Define Starting Molecules stage",
        );
      }
      if (metricsReference === "dataset" && datasetId === null) {
        throw new Error(
          "no dataset selected — pick one in the Define Starting Molecules stage",
        );
      }
      const result = await generativeApi.metrics({
        generated: workingSet.map((row) => row.smiles),
        reference,
        datasetId,
        column,
      });
      setMetricsResult(result);
    } catch (error) {
      setMetricsError(describeError(error));
    } finally {
      setMetricsBusy(false);
    }
  }, [workingSet, metricsReference, inlineCorpus, selectedDatasetId, selectedColumn]);

  const handleValidate = useCallback(async () => {
    if (workingSet.length === 0) {
      return;
    }
    if (descriptorRequest.length === 0) {
      setDescriptorError(
        "every sampled SMILES is blank — the descriptor engine's request contract needs at least one non-empty string",
      );
      return;
    }
    if (descriptorRequest.length > CHEMISTRY_MAX_SMILES) {
      setDescriptorError(
        `the working set carries ${descriptorRequest.length} non-empty SMILES; the chemistry engine's own cap is ${CHEMISTRY_MAX_SMILES}`,
      );
      return;
    }
    setDescriptorBusy(true);
    setDescriptorError(null);
    setDescriptorFrame(null);
    setDescriptorJobId(null);
    setDescriptorProgress(null);
    setFilterColumn("");
    setRankKey("");
    try {
      const response = await chemistryApi.descriptors(
        descriptorRequest.map((entry) => entry.row.smiles),
        { descriptorSet: "rdkit_all" },
      );
      if (response.mode === "sync") {
        setDescriptorFrame(response.result);
      } else {
        setDescriptorJobId(response.job.job_id);
      }
    } catch (error) {
      setDescriptorError(describeError(error));
    } finally {
      setDescriptorBusy(false);
    }
  }, [workingSet, descriptorRequest]);

  const handleDescriptorResult = useCallback((result: unknown) => {
    try {
      const frame = parseDescriptorFrame(result, "descriptor job result");
      setDescriptorFrame(frame);
    } catch (error) {
      setDescriptorError(describeError(error));
    }
  }, []);

  // the descriptor lane's own progress telemetry (descriptor.progress)
  useEffect(() => {
    if (descriptorJobId === null) {
      return;
    }
    const stream = getEventStream();
    const unsubscribe = stream.subscribe((envelope) => {
      if (envelope.job_id !== descriptorJobId) {
        return;
      }
      if (envelope.event_type === "descriptor.progress") {
        const progress = envelope.payload["progress"];
        const stage = envelope.payload["stage"];
        setDescriptorProgress(
          `${typeof progress === "number" ? progress : "—"}% · ${
            typeof stage === "string" ? stage : ""
          }`,
        );
      }
    });
    return unsubscribe;
  }, [descriptorJobId]);

  // the validity verdict: the frame's index (the REQUEST-list
  // positions the backend kept) vs the working set — a blank SMILES
  // is invalid by definition (the backend's own compute_descriptors
  // counts blank/whitespace-only SMILES as invalid the same way)
  const validity = useMemo(() => {
    if (descriptorFrame === null || workingSet.length === 0) {
      return null;
    }
    const kept = new Set(
      descriptorFrame.index.map((v) => Number.parseInt(String(v), 10)),
    );
    const valid: string[] = [];
    const invalid: string[] = [];
    descriptorRequest.forEach((entry, requestPosition) => {
      if (kept.has(requestPosition)) {
        valid.push(entry.row.smiles);
      } else {
        invalid.push(entry.row.smiles);
      }
    });
    workingSet.forEach((row) => {
      if (row.smiles.trim() === "") {
        invalid.push(row.smiles);
      }
    });
    return { valid, invalid };
  }, [descriptorFrame, workingSet, descriptorRequest]);

  // the properties table: the frame's rows aligned to the working set
  // (through the request-list positions the frame's own index pins)
  const propertyRows = useMemo(() => {
    if (descriptorFrame === null || workingSet.length === 0) {
      return [];
    }
    const kept = new Map<number, readonly unknown[]>();
    descriptorFrame.index.forEach((rawIndex, rowNumber) => {
      const requestPosition = Number.parseInt(String(rawIndex), 10);
      const row = descriptorFrame.rows[rowNumber];
      if (Number.isFinite(requestPosition) && Array.isArray(row)) {
        kept.set(requestPosition, row);
      }
    });
    return workingSet.map((row) => {
      const requestPosition = descriptorRequest.findIndex(
        (entry) => entry.row === row,
      );
      return {
        smiles: row.smiles,
        values: requestPosition >= 0 ? (kept.get(requestPosition) ?? null) : null,
      };
    });
  }, [descriptorFrame, workingSet, descriptorRequest]);

  // the numeric property columns (for Filter + Rank)
  const propertyColumns = useMemo<readonly PropertyColumn[]>(() => {
    if (descriptorFrame === null) {
      return [];
    }
    const columns: PropertyColumn[] = [];
    descriptorFrame.columns.forEach((name, columnIndex) => {
      if (name === "SMILES") {
        return;
      }
      const values = propertyRows.map((row) => {
        const cell = row.values === null ? null : row.values[columnIndex];
        return typeof cell === "number" && Number.isFinite(cell) ? cell : null;
      });
      const numericCount = values.filter((v) => v !== null).length;
      if (numericCount >= 2) {
        columns.push({ name, values });
      }
    });
    return columns;
  }, [descriptorFrame, propertyRows]);

  useEffect(() => {
    if (propertyColumns.length > 0 && filterColumn === "") {
      setFilterColumn(propertyColumns[0]?.name ?? "");
    }
  }, [propertyColumns, filterColumn]);

  // stage 7: the filter (kept/filtered lanes over the REAL values)
  const filterMinValue = useMemo(() => {
    const raw = filterMin.trim();
    if (raw === "") {
      return null;
    }
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  }, [filterMin]);

  const filterMaxValue = useMemo(() => {
    const raw = filterMax.trim();
    if (raw === "") {
      return null;
    }
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  }, [filterMax]);

  const filterColumnIndex = useMemo(
    () => descriptorFrame?.columns.indexOf(filterColumn) ?? -1,
    [descriptorFrame, filterColumn],
  );

  const filteredRows = useMemo(() => {
    return propertyRows.map((row) => {
      const cell =
        filterColumnIndex >= 0 && row.values !== null
          ? row.values[filterColumnIndex]
          : null;
      const value = typeof cell === "number" && Number.isFinite(cell) ? cell : null;
      let kept = true;
      if (value !== null && filterMinValue !== null && value < filterMinValue) {
        kept = false;
      }
      if (value !== null && filterMaxValue !== null && value > filterMaxValue) {
        kept = false;
      }
      return { ...row, value, kept };
    });
  }, [propertyRows, filterColumnIndex, filterMinValue, filterMaxValue]);

  const keptCount = useMemo(
    () => filteredRows.filter((row) => row.kept).length,
    [filteredRows],
  );

  // stage 8: the rank (the objective score on the optimize lane, a
  // real property on the sample lane — the key names itself)
  const rankKeys = useMemo(() => {
    const keys = propertyColumns.map((c) => c.name);
    if (optimization !== null) {
      keys.unshift("objective score");
    }
    return keys;
  }, [propertyColumns, optimization]);

  useEffect(() => {
    if (rankKeys.length > 0 && (rankKey === "" || !rankKeys.includes(rankKey))) {
      setRankKey(rankKeys[0] ?? "");
    }
  }, [rankKeys, rankKey]);

  const rankedRows = useMemo(() => {
    const rows = filteredRows.map((row, i) => {
      const working = workingSet[i] ?? null;
      const scoreValue =
        rankKey === "objective score"
          ? working === null
            ? null
            : working.score
          : row.value;
      return {
        smiles: row.smiles,
        kept: row.kept,
        value: row.value,
        score: scoreValue,
      };
    });
    const withScore = rows.filter(
      (row) => typeof row.score === "number" && Number.isFinite(row.score),
    );
    const withoutScore = rows.filter(
      (row) => !(typeof row.score === "number" && Number.isFinite(row.score)),
    );
    withScore.sort((a, b) => {
      const av = a.score as number;
      const bv = b.score as number;
      return rankDesc ? bv - av : av - bv;
    });
    return [...withScore, ...withoutScore];
  }, [filteredRows, rankKey, rankDesc, workingSet, optimization]);

  // stage 9: the REAL figure artifacts
  const priorLosses = useMemo(
    () =>
      trainingMetrics !== null
        ? trainingMetrics.losses
        : (trainedPrior?.losses ?? selectedPrior?.losses ?? []),
    [trainingMetrics, trainedPrior, selectedPrior],
  );

  // part23 §5.2 — the prior's own loss curve as the shared
  // LossCurveChart's telemetry points: ONE train loss per epoch (the
  // route publishes a single series; no validation split exists on
  // this lane, so val_loss stays an honest null — the chart's
  // validation trace stays empty, never a fabricated second curve).
  // The epoch number is 1-based, the same convention the
  // priorLossFigure lane's own x axis rides.
  const priorLossPoints = useMemo<readonly TrainingMetricsPoint[]>(
    () =>
      priorLosses.map((loss, i) => ({
        epoch: i + 1,
        epochs: priorLosses.length,
        train_loss: loss,
        val_loss: null,
        best_val: null,
        stale: 0,
      })),
    [priorLosses],
  );

  // part23 §5.3 — a new run's result clears the stale step-curve detail
  useEffect(() => {
    setRlStepDetail(null);
  }, [rlResult]);
  useEffect(() => {
    setMctsStepDetail(null);
  }, [mctsResult]);

  // part23 §5.3 — the step curves' click lane: the clicked point's own
  // customdata iteration/cycle (never the plot position) is looked up
  // in the engine's own history rows for the detail line
  const handleRlPointSelect = useCallback((point: PlotPoint): void => {
    const data = point.customdata;
    if (!Array.isArray(data) || data.length < 1) return;
    const [iteration] = data as readonly unknown[];
    if (typeof iteration !== "number" || !Number.isInteger(iteration)) return;
    setRlStepDetail(iteration);
  }, []);
  const handleMctsPointSelect = useCallback((point: PlotPoint): void => {
    const data = point.customdata;
    if (!Array.isArray(data) || data.length < 1) return;
    const [cycle] = data as readonly unknown[];
    if (typeof cycle !== "number" || !Number.isInteger(cycle)) return;
    setMctsStepDetail(cycle);
  }, []);

  // part23 §5.1 — the relocated SELFIES-robustness lane: the SAME
  // ChemFigureOptions payload the Visualization workspace's chem
  // family sent (dataset_id + smiles_column + format + dpi; the other
  // kinds' fields stay null), pre-flighted through the client's own
  // assertChemFigureBounds
  const handleSelfiesRobustness = useCallback(async () => {
    setSelfiesBusy(true);
    setSelfiesError(null);
    setSelfiesResult(null);
    setSelfiesDigest(null);
    try {
      const dpi = selfiesDpi;
      if (!Number.isFinite(dpi)) {
        throw new Error("dpi is not a finite number");
      }
      const options: ChemFigureOptions = {
        kind: "selfies-robustness",
        datasetId: selfiesDatasetId,
        columns: null,
        smilesColumn:
          selfiesSmilesColumn.trim() === "" ? null : selfiesSmilesColumn.trim(),
        bins: 25,
        maxColumns: 9,
        annotate: null,
        datasetBId: null,
        idColumn: null,
        format: selfiesFormat,
        dpi,
      };
      assertChemFigureBounds("selfies-robustness", options);
      setSelfiesResult(await vizApi.chem(options));
    } catch (error) {
      setSelfiesError(describeError(error));
    } finally {
      setSelfiesBusy(false);
    }
  }, [
    selfiesDatasetId,
    selfiesSmilesColumn,
    selfiesDpi,
    selfiesFormat,
  ]);

  const handleVisualize = useCallback(async () => {
    setFigureBusy(true);
    setFigureError(null);
    setLossFigure(null);
    setRankFigure(null);
    setLossDigest(null);
    setRankDigest(null);
    try {
      if (priorLosses.length >= 2) {
        const figure = await generativeApi.priorLossFigure(
          priorLosses,
          figureFormat,
        );
        setLossFigure(figure);
      }
      const scoreRows = rankedRows.map((row) => ({
        score: row.score,
        kept: row.kept,
      }));
      if (scoreRows.length >= 2) {
        const figure = await generativeApi.rankFigure(
          scoreRows,
          figureFormat,
          rankKey,
        );
        setRankFigure(figure);
      }
      if (priorLosses.length < 2 && scoreRows.length < 2) {
        throw new Error(
          "neither figure lane has its minimum: a prior loss curve needs two epochs, a score profile needs two scored molecules",
        );
      }
    } catch (error) {
      setFigureError(describeError(error));
    } finally {
      setFigureBusy(false);
    }
  }, [priorLosses, rankedRows, figureFormat, rankKey]);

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

  // stage 10: the export (the ranked table through the rows lane)
  const exportRows = useMemo(() => {
    return rankedRows.map((row, position) => {
      const record: Record<string, unknown> = {
        rank: position + 1,
        smiles: row.smiles,
        kept: row.kept,
      };
      if (typeof row.score === "number" && Number.isFinite(row.score)) {
        record[rankKey === "objective score" ? "score" : rankKey] = row.score;
      }
      if (filterColumn !== "") {
        record[filterColumn] = row.value;
      }
      return record;
    });
  }, [rankedRows, rankKey, filterColumn]);

  const handleExport = useCallback(async () => {
    setExportBusy(true);
    setExportError(null);
    setExportArtifact(null);
    setExportDigest(null);
    try {
      if (exportRows.length === 0) {
        throw new Error("the ranked table carries no rows to export");
      }
      if (exportRows.length > TABLE_EXPORT_MAX_ROWS) {
        throw new Error(
          `the ranked table carries ${exportRows.length} rows; the table export route's own cap is ${TABLE_EXPORT_MAX_ROWS}`,
        );
      }
      const artifact = await generativeApi.exportTable({
        rows: exportRows,
        format: exportFormat,
        filename: "generative-ranked-molecules",
        workflow: "generative-ai",
      });
      setExportArtifact(artifact);
    } catch (error) {
      setExportError(describeError(error));
    } finally {
      setExportBusy(false);
    }
  }, [exportRows, exportFormat]);

  const handleExportDownload = useCallback(async () => {
    if (exportArtifact === null) {
      return;
    }
    setExportDigest(null);
    try {
      setExportDigest(await verifiedDownload(exportArtifact));
    } catch (error) {
      setExportError(describeError(error));
    }
  }, [exportArtifact, verifiedDownload]);

  const handleLossDownload = useCallback(async () => {
    if (lossFigure === null) {
      return;
    }
    setLossDigest(null);
    try {
      setLossDigest(await verifiedDownload(lossFigure));
    } catch (error) {
      setFigureError(describeError(error));
    }
  }, [lossFigure, verifiedDownload]);

  const handleRankDownload = useCallback(async () => {
    if (rankFigure === null) {
      return;
    }
    setRankDigest(null);
    try {
      setRankDigest(await verifiedDownload(rankFigure));
    } catch (error) {
      setFigureError(describeError(error));
    }
  }, [rankFigure, verifiedDownload]);

  // part23 §5.1 — the relocated SELFIES-robustness lane's own
  // digest-verified download
  const handleSelfiesDownload = useCallback(async () => {
    if (selfiesResult === null) {
      return;
    }
    setSelfiesDigest(null);
    try {
      setSelfiesDigest(await verifiedDownload(selfiesResult.artifact));
    } catch (error) {
      setSelfiesError(describeError(error));
    }
  }, [selfiesResult, verifiedDownload]);

  const inlineCount = inlineCorpus.length;
  const lastIteration =
    iterations.length > 0
      ? (iterations[iterations.length - 1] ?? null)
      : null;
  const lastIterationStage = lastIteration === null ? "" : lastIteration.stage;
  const lastIterationProgress =
    lastIteration === null ? 0 : lastIteration.progress;

  const generativeStageResult = useMemo<StageResultPayload | null>(() => {
    if (stage === "select-method") {
      return {
        title: "Selected generation method",
        rows: [{ field: "method", value: method }],
      };
    }
    if (stage === "starting-molecules") {
      const seeds = inlineSmiles
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line !== "");
      if (seeds.length === 0 && selectedDataset === null) {
        return null;
      }
      const rows = seeds.slice(0, 200).map((smiles, index) => ({
        index: index + 1,
        smile: smiles,
      }));
      if (selectedDataset !== null) {
        rows.unshift({
          index: 0,
          smile: `dataset: ${selectedDataset.name}`,
        });
      }
      return { title: "Starting molecules", rows };
    }
    if (stage === "constraints-objectives") {
      const prior = trainedPrior ?? selectedPrior;
      return {
        title: "Constraints and objectives",
        rows: [
          {
            field: "prior name",
            value: prior === null ? (selectedPriorId || "none selected") : prior.name,
          },
          {
            field: "objective",
            value: objectiveKind,
          },
          {
            field: "representation",
            value: representation,
          },
        ],
      };
    }
    if (stage === "generate") {
      const generated: StageResultPayload | null =
        workingSet.length > 0
          ? {
              title: "Generated candidates",
              rows: workingSet.map((row) => ({
                smiles: row.smiles,
                score: row.score,
              })),
            }
          : null;
      if (generated === null) return moleculeSurgeryResult;
      if (moleculeSurgeryResult === null) return generated;
      return {
        title: "Generated candidates and molecule surgery",
        rows: [
          ...(generated.rows ?? []),
          ...(moleculeSurgeryResult.rows ?? []),
        ],
        figures: [...(moleculeSurgeryResult.figures ?? [])],
        artifacts: [
          ...(generated.artifacts ?? []),
          ...(moleculeSurgeryResult.artifacts ?? []),
        ],
      };
    }
    if (stage === "validate" && validity !== null) {
      return {
        title: "Validation verdicts",
        rows: [
          ...validity.valid.map((smiles) => ({ smiles, verdict: "valid" })),
          ...validity.invalid.map((smiles) => ({ smiles, verdict: "invalid" })),
        ],
      };
    }
    if (stage === "properties" && descriptorFrame !== null) {
      return {
        title: "Computed properties",
        rows: propertyRows.map((row) => {
          const record: Record<string, unknown> = { SMILES: row.smiles };
          descriptorFrame.columns.forEach((column, index) => {
            if (column === "SMILES" || row.values === null) {
              return;
            }
            record[column] = row.values[index] ?? null;
          });
          return record;
        }),
      };
    }
    if (stage === "filter" && propertyRows.length > 0) {
      return {
        title: "Filtered candidates",
        rows: filteredRows.map((row) => ({
          smiles: row.smiles,
          value: row.value,
          kept: row.kept,
        })),
      };
    }
    if (stage === "rank" && rankedRows.length > 0) {
      return {
        title: "Ranked candidates",
        rows: rankedRows.map((row, index) => ({
          rank: index + 1,
          smiles: row.smiles,
          kept: row.kept,
          score: row.score,
        })),
      };
    }
    if (stage === "visualize") {
      const figures = [
        lossFigure === null ? null : { id: "loss", label: "Prior loss curve", artifact: lossFigure },
        rankFigure === null ? null : { id: "rank", label: "Ranked score profile", artifact: rankFigure },
      ].filter((item): item is NonNullable<typeof item> => item !== null);
      return figures.length > 0 || rankedRows.length > 0
        ? {
            title: "Generative result",
            figures,
            rows: rankedRows.map((row) => ({
              smiles: row.smiles,
              score: row.score,
            })),
          }
        : null;
    }
    if (stage === "export") {
      return exportRows.length > 0 || exportArtifact !== null
        ? {
            title: "Exported ranked molecules",
            rows: exportRows,
            artifacts: exportArtifact === null ? [] : [exportArtifact],
          }
        : null;
    }
    if (stage === "selfies-robustness" && selfiesResult !== null) {
      return {
        title: "SELFIES robustness",
        artifacts: [selfiesResult.artifact],
      };
    }
    return null;
  }, [
    stage,
    method,
    inlineSmiles,
    selectedDataset,
    trainedPrior,
    selectedPrior,
    selectedPriorId,
    objectiveKind,
    representation,
    workingSet,
    validity,
    descriptorFrame,
    propertyRows,
    filteredRows,
    rankedRows,
    lossFigure,
    rankFigure,
    exportRows,
    exportArtifact,
    selfiesResult,
    moleculeSurgeryResult,
  ]);

  return (
    <WorkflowShell
      stageResult={generativeStageResult ?? undefined}
      workflowId="generative-ai"
      title="Generative AI"
      purpose="Select Generation Method → Define Starting Molecules → Configure Constraints/Objectives → Generate → Validate → Calculate Properties → Filter → Rank → Visualize → Export — with the generative annexes (SELFIES robustness, the feature-space GAN & diffusion lanes)."
      boundaryNotice="Research hypothesis generation only — a generated molecule is a hypothesis with a synthesizability question mark: the workflow ranks candidates by the objectives you declared, it cannot promise that any of them can be made or will work, and never use these outputs for clinical or regulatory decisions."
      stages={GEN_STAGES}
      activeStage={stage}
      onStageChange={(id) => setStage(id as GenStageId)}
      overviewExtra={
        <div className="space-y-4">
          {/* part16 §8 (Phase 5): the workspace's demo-data entry point —
              a library load fills the stage-two corpus textarea verbatim */}
          <DemoDataSection
            workflow="generative-ai"
            onDatasetLoaded={() => void refreshRegistries()}
            onLibraryLoaded={(payload) => {
              setInlineSmiles(payload.smiles.join("\n"));
            }}
          />
          {/* the §11.4 orientation lane — the page's own honesty
              statement, verbatim from the pre-migration header (the
              shell owns the h1 + purpose; this statement stays
              caller-owned) */}
          <div className="max-w-3xl">
            <p className="mt-1 text-sm leading-relaxed text-[var(--color-muted-foreground)]">
              The workflow on the REAL backend: the RNN prior + sample
              lane and the genetic-optimizer evolution over the nine-objective
              scoring catalog, validated and profiled by the descriptor engine,
              ranked, visualized, and exported as artifacts.
            </p>
          </div>
        </div>
      }
    >
      {stage === "select-method" && (
        <>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {(
            [
              {
                id: "prior-sample" as GenerationMethod,
                title: "RNN prior + sample",
                description:
                  "SmilesRnn.train_prior over a SMILES corpus (a managed job with the REAL per-epoch loss curve), then sampled molecules at your temperature / top-k / seed / max length.",
              },
              {
                id: "optimize" as GenerationMethod,
                title: "Genetic optimization",
                description:
                  "GeneticOptimizer over the scoring catalog's own objective — the evolution's per-generation iteration.update telemetry, native cancellation, and its ranked top molecules.",
              },
              {
                id: "rl-optimize" as GenerationMethod,
                title: "RL optimization (REINVENT-style)",
                description:
                  "run_rl_optimization — the policy-gradient fine-tuning of a SMILES RNN prior against the scoring objective, with the prior-drift anchor and the experience-replay buffer; a session prior or the engine's own on-the-fly prior.",
              },
              {
                id: "mcts-optimize" as GenerationMethod,
                title: "MCTS designer (ChemTSv2-style)",
                description:
                  "run_mcts_optimization — the tree search over SMILES prefixes: UCB1 or PUCT exploration, the expansion threshold's adaptive branching, and the dedup cache scoring every distinct canonical molecule once; a session prior rides the lane as the tree POLICY, and the extension mode roots the tree at a chosen prefix.",
              },
            ] as const
          ).map((entry) => (
            <Card
              key={entry.id}
              className={`cursor-pointer transition-colors ${
                method === entry.id
                  ? "border-[var(--color-primary)]"
                  : "hover:border-[var(--color-primary)]/50"
              }`}
              onClick={() => setMethod(entry.id)}
            >
              <CardHeader>
                <CardTitle className="text-base">{entry.title}</CardTitle>
                <CardDescription>{entry.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-[11px] text-[var(--color-muted-foreground)]">
                  {method === entry.id ? "selected — configure below" : "click to select"}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
        {objectivesError !== null ? (
          <div className="mt-3">
            <ErrorBanner message={objectivesError} />
          </div>
        ) : null}
        <div className="mt-4 overflow-hidden rounded-lg border border-[var(--color-border)]">
          <div className="max-h-64 overflow-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 bg-[var(--color-muted)]">
                <tr>
                  {["Kind", "Class", "Params", "Description"].map((header) => (
                    <th
                      key={header}
                      scope="col"
                      className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]"
                    >
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {objectives.map((entry) => (
                  <tr
                    key={entry.kind}
                    className={`cursor-pointer border-t border-[var(--color-border)] bg-[var(--color-card)] hover:bg-[var(--color-accent)]/50 ${
                      method === "optimize" && entry.kind === objectiveKind
                        ? "bg-[var(--color-accent)]"
                        : ""
                    }`}
                    onClick={() => {
                      setMethod("optimize");
                      setObjectiveKind(entry.kind);
                      setObjectiveParams({});
                    }}
                  >
                    <td className="whitespace-nowrap px-3 py-1.5 font-medium text-[var(--color-foreground)]">
                      {entry.kind}
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                      {entry.class}
                    </td>
                    <td className="px-3 py-1.5 text-[10px] text-[var(--color-muted-foreground)]">
                      {Object.entries(entry.params)
                        .map(([k, v]) => `${k}=${formatValue(v)}`)
                        .join(" · ")}
                    </td>
                    <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                      {entry.description}
                    </td>
                  </tr>
                ))}
                {objectives.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-3 py-4 text-center text-[var(--color-muted-foreground)]"
                    >
                      {objectivesBusy
                        ? "loading the objective catalog…"
                        : "the objective catalog carried no entries"}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
        <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
          The nine scoring objectives from the backend&apos;s live catalog
          — selecting a row switches to the optimization lane and seeds
          the Configure stage&apos;s spec editor with that objective&apos;s own
          parameter schema.
        </p>
        </>
      )}

      {stage === "starting-molecules" && (
        <>
        {registryError !== null ? <ErrorBanner message={registryError} /> : null}
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Inline corpus</CardTitle>
              <CardDescription>
                One SMILES per line (or comma-separated). The prior lane
                needs at least 5 — the route&apos;s own rule, its 422 surfaces
                verbatim below if not met.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <textarea
                value={inlineSmiles}
                onChange={(event) => setInlineSmiles(event.target.value)}
                rows={6}
                spellCheck={false}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs"
              />
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                {inlineCount} parsed SMILES ·{" "}
                {corpusSource === "inline" ? "the active source" : "below the route's ≥ 5 rule"}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Dataset corpus</CardTitle>
              <CardDescription>
                A registered dataset&apos;s own SMILES column — resolved
                server-side (the authoritative frame never crosses the
                JSON boundary, the control-plane rule).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="max-h-40 overflow-auto">
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 bg-[var(--color-muted)]">
                    <tr>
                      {["Name", "Rows", "Target", "Task"].map((header) => (
                        <th
                          key={header}
                          scope="col"
                          className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]"
                        >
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
                          entry.dataset_id === selectedDatasetId
                            ? "bg-[var(--color-accent)]"
                            : "bg-[var(--color-card)] hover:bg-[var(--color-accent)]/50"
                        }`}
                      >
                        <td className="whitespace-nowrap px-3 py-1.5 font-medium text-[var(--color-foreground)]">
                          {entry.name}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                          {entry.shape[0]}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                          {entry.target ?? "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                          {entry.task ?? "—"}
                        </td>
                      </tr>
                    ))}
                    {datasets.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-3 py-4 text-center text-[var(--color-muted-foreground)]"
                        >
                          No datasets registered yet — import one in the Datasets workspace.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
              {selectedDataset !== null ? (
                <select
                  value={selectedColumn}
                  onChange={(event) => setSelectedColumn(event.target.value)}
                  className="mt-3 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                >
                  <option value="">select the corpus column…</option>
                  {selectedDataset.columns.map((column) => (
                    <option key={column} value={column}>
                      {column}
                    </option>
                  ))}
                </select>
              ) : null}
              {selectionError !== null ? (
                <div className="mt-2">
                  <ErrorBanner message={selectionError} />
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
        <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
          Active corpus source:{" "}
          {corpusSource === "inline"
            ? `inline (${inlineCount} SMILES)`
            : corpusSource === "dataset"
              ? `dataset ${selectedDataset?.name ?? ""} · column ${selectedColumn}`
              : "none — the Generate lane needs one"}
        </p>
        </>
      )}

      {stage === "constraints-objectives" && (
        <>
        {method === "prior-sample" ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {constraintStrings.priorArchCardTitle}
                </CardTitle>
                <CardDescription>
                  {constraintStrings.priorArchCardDescription}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-[var(--color-foreground)]">
                    {constraintStrings.representationLabel}
                  </span>
                  {(["smiles", "selfies"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={representation === mode}
                      onClick={() => {
                        setRepresentation(mode);
                        if (mode === "selfies") {
                          // the codec's symbol-level lane: uniform
                          // mutation + token splice only (the structural
                          // operators need the SMILES grammar — the
                          // reset is visible in the selects below)
                          setGaMutationMode("uniform");
                          setGaCrossoverMode("splice");
                        }
                      }}
                      className={
                        "rounded-full border px-3 py-1 text-xs transition-colors " +
                        (representation === mode
                          ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-primary-foreground)]"
                          : "border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]")
                      }
                    >
                      {mode === "smiles" ? "SMILES" : "SELFIES"}
                    </button>
                  ))}
                  {representation === "selfies" ? (
                    <span className="text-[11px] text-[var(--color-muted-foreground)]">
                      {constraintStrings.selfiesPriorHint}
                    </span>
                  ) : null}
                </div>
                {/* part23 Stage D §6.3 — the prior's eight numeric knobs
                    ride the shared SuggestedValueInput (suggestions =
                    the conventional starting points, bounds = the
                    route's own). part25 Phase 11 item 66 — the name
                    now rides the suggested-TEXT twin (freeform stays
                    first-class; the chevron offers the three
                    conventional prior labels). The backend enforces
                    NOTHING on the name (generative.py
                    PriorTrainRequest: `name: str = "smiles-prior"`,
                    no length/pattern constraint), so maxLength 64 is
                    a UI-only guard stated here — never an invented
                    backend rule, and no validate prop either. */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <SuggestedTextValueInput
                    label="name"
                    explanation={constraintStrings.priorNameExplanation}
                    value={priorName}
                    onChange={setPriorName}
                    suggestions={["smiles-prior", "selfies-prior", "qed-prior"]}
                    defaultValue="smiles-prior"
                    maxLength={64}
                  />
                  <SuggestedValueInput
                    label={constraintStrings.embeddingDimLabel}
                    explanation={constraintStrings.embeddingDimExplanation}
                    value={embeddingDim}
                    onChange={(value) => {
                      if (value !== null) {
                        setEmbeddingDim(value);
                      }
                    }}
                    suggestions={[16, 32, 48, 64, 128]}
                    min={8}
                    max={256}
                    integer
                    step={8}
                    defaultValue={48}
                  />
                  <SuggestedValueInput
                    label={constraintStrings.hiddenDimLabel}
                    explanation={constraintStrings.hiddenDimExplanation}
                    value={hiddenDim}
                    onChange={(value) => {
                      if (value !== null) {
                        setHiddenDim(value);
                      }
                    }}
                    suggestions={[32, 64, 96, 128, 256]}
                    min={8}
                    max={512}
                    integer
                    step={8}
                    defaultValue={96}
                  />
                  <SuggestedValueInput
                    label={constraintStrings.nLayersLabel}
                    explanation={constraintStrings.nLayersExplanation}
                    value={nLayers}
                    onChange={(value) => {
                      if (value !== null) {
                        setNLayers(value);
                      }
                    }}
                    suggestions={[1, 2, 3, 4]}
                    min={1}
                    max={8}
                    integer
                    defaultValue={1}
                  />
                  <SuggestedValueInput
                    label={constraintStrings.epochsLabel}
                    explanation={constraintStrings.epochsExplanation}
                    value={epochs}
                    onChange={(value) => {
                      if (value !== null) {
                        setEpochs(value);
                      }
                    }}
                    suggestions={[8, 20, 50, 100]}
                    min={1}
                    max={200}
                    integer
                    defaultValue={8}
                  />
                  <SuggestedValueInput
                    label={constraintStrings.batchSizeLabel}
                    explanation={constraintStrings.batchSizeExplanation}
                    value={batchSize}
                    onChange={(value) => {
                      if (value !== null) {
                        setBatchSize(value);
                      }
                    }}
                    suggestions={[16, 32, 64, 128]}
                    min={4}
                    max={512}
                    integer
                    step={8}
                    defaultValue={32}
                  />
                  <SuggestedValueInput
                    label={constraintStrings.lrLabel}
                    explanation={constraintStrings.lrExplanation}
                    value={lr}
                    onChange={(value) => {
                      if (value !== null) {
                        setLr(value);
                      }
                    }}
                    suggestions={[0.001, 0.003, 0.005, 0.01]}
                    max={1}
                    step={0.001}
                    defaultValue={0.005}
                  />
                  <SuggestedValueInput
                    label={constraintStrings.gradClipLabel}
                    explanation={constraintStrings.gradClipExplanation}
                    value={gradClip}
                    onChange={(value) => {
                      if (value !== null) {
                        setGradClip(value);
                      }
                    }}
                    suggestions={[1, 5, 10, 50]}
                    max={100}
                    step={0.5}
                    defaultValue={5}
                  />
                  <SuggestedValueInput
                    label={constraintStrings.priorSeedLabel}
                    explanation={constraintStrings.priorSeedExplanation}
                    value={priorSeed}
                    onChange={(value) => {
                      if (value !== null) {
                        setPriorSeed(value);
                      }
                    }}
                    suggestions={[0, 42, 123, 2024]}
                    min={0}
                    max={2147483647}
                    integer
                    defaultValue={42}
                  />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {constraintStrings.priorRegistryCardTitle}
                </CardTitle>
                <CardDescription>
                  {constraintStrings.priorRegistryCardDescription}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <select
                  value={selectedPriorId}
                  aria-label={constraintStrings.registryPriorAria}
                  onChange={(event) => selectPrior(event.target.value)}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                >
                  <option value="">{constraintStrings.registryEmptyOption}</option>
                  {priors.map((prior) => (
                    <option key={prior.prior_id} value={prior.prior_id}>
                      {prior.name} · {prior.n_train_smiles} SMILES ·{" "}
                      {prior.n_epochs} epochs · final loss{" "}
                      {formatValue(prior.final_loss)}
                    </option>
                  ))}
                </select>
                {selectedPrior !== null ? (
                  <div className="mt-3">
                    <p className="text-xs text-[var(--color-muted-foreground)]">
                      {selectedPrior.prior_id} · kind {selectedPrior.kind} ·{" "}
                      corpus {formatValue(selectedPrior.corpus_source["source"])} ·
                      created {selectedPrior.created_at}
                    </p>
                    <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                      losses: {selectedPrior.losses.map((v) => formatValue(v)).join(", ")}
                    </p>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {constraintStrings.objectiveCardTitle}
                </CardTitle>
                <CardDescription>
                  {constraintStrings.objectiveCardDescription}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <select
                  value={objectiveKind}
                  aria-label={constraintStrings.objectiveKindAria}
                  onChange={(event) => {
                    setObjectiveKind(event.target.value);
                    setObjectiveParams({});
                  }}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                >
                  {OBJECTIVE_KINDS.map((kind) => (
                    <option key={kind} value={kind}>
                      {kind}
                    </option>
                  ))}
                </select>
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {objectiveEntry?.description ?? ""}
                </p>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  {/* part25 Phase 11 item 66 — each objective-spec
                      param rides the suggested-TEXT twin: suggestions
                      = the registry's own example value (an honestly
                      null example offers nothing — never a fabricated
                      "null" string), placeholder identical to the
                      raw field's, and the old `(e.g. ...)` label
                      suffix folded into the explanation. No validate
                      prop: the backend's own 422 at Generate is the
                      honest validation (the card description says
                      so) — never invented frontend rules. */}
                  {Object.entries(objectiveEntry?.params ?? {}).map(
                    ([param, example]) => (
                      <SuggestedTextValueInput
                        key={param}
                        label={param}
                        explanation={fmtN(
                          constraintStrings.objectiveParamExplanationTemplate,
                          [formatValue(example)],
                        )}
                        value={objectiveParams[param] ?? ""}
                        onChange={(value) =>
                          setObjectiveParams((prev) => ({
                            ...prev,
                            [param]: value,
                          }))
                        }
                        suggestions={
                          example === null || example === undefined
                            ? []
                            : [String(example)]
                        }
                        placeholder={String(example ?? "")}
                      />
                    ),
                  )}
                </div>
                <p className="mt-3 font-mono text-[11px] text-[var(--color-muted-foreground)]">
                  spec: {JSON.stringify(objectiveSpec)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {constraintStrings.evolutionCardTitle}
                </CardTitle>
                <CardDescription>
                  {constraintStrings.evolutionCardDescription}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-[var(--color-foreground)]">
                    {constraintStrings.representationLabel}
                  </span>
                  {(["smiles", "selfies"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={representation === mode}
                      onClick={() => {
                        setRepresentation(mode);
                        if (mode === "selfies") {
                          setGaMutationMode("uniform");
                          setGaCrossoverMode("splice");
                        }
                      }}
                      className={
                        "rounded-full border px-3 py-1 text-xs transition-colors " +
                        (representation === mode
                          ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-primary-foreground)]"
                          : "border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]")
                      }
                    >
                      {mode === "smiles" ? "SMILES" : "SELFIES"}
                    </button>
                  ))}
                  {representation === "selfies" ? (
                    <span className="text-[11px] text-[var(--color-muted-foreground)]">
                      {constraintStrings.selfiesEvolutionHint}
                    </span>
                  ) : null}
                </div>
                {/* part23 Stage D §6.3 — the evolution's numeric knobs
                    ride the shared SuggestedValueInput (suggestions =
                    the conventional GA starting points incl. the
                    defaults; bounds = the route's own); the operator
                    modes stay the engine-vocabulary selects */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <SuggestedValueInput
                    label={constraintStrings.populationSizeLabel}
                    explanation={constraintStrings.populationSizeExplanation}
                    value={populationSize}
                    onChange={(value) => {
                      if (value !== null) {
                        setPopulationSize(value);
                      }
                    }}
                    suggestions={[32, 64, 128, 256]}
                    min={4}
                    max={512}
                    integer
                    step={8}
                    defaultValue={64}
                  />
                  <SuggestedValueInput
                    label={constraintStrings.generationsLabel}
                    explanation={constraintStrings.generationsExplanation}
                    value={generations}
                    onChange={(value) => {
                      if (value !== null) {
                        setGenerations(value);
                      }
                    }}
                    suggestions={[10, 20, 50, 100]}
                    min={1}
                    max={500}
                    integer
                    defaultValue={20}
                  />
                  <SuggestedValueInput
                    label={constraintStrings.mutationRateLabel}
                    explanation={constraintStrings.mutationRateExplanation}
                    value={mutationRate}
                    onChange={(value) => {
                      if (value !== null) {
                        setMutationRate(value);
                      }
                    }}
                    suggestions={[0.01, 0.05, 0.08, 0.2]}
                    min={0}
                    max={1}
                    step={0.01}
                    defaultValue={0.08}
                  />
                  <SuggestedValueInput
                    label={constraintStrings.crossoverRateLabel}
                    explanation={constraintStrings.crossoverRateExplanation}
                    value={crossoverRate}
                    onChange={(value) => {
                      if (value !== null) {
                        setCrossoverRate(value);
                      }
                    }}
                    suggestions={[0.5, 0.7, 0.9, 1]}
                    min={0}
                    max={1}
                    step={0.05}
                    defaultValue={0.7}
                  />
                  <SuggestedValueInput
                    label={constraintStrings.elitismLabel}
                    explanation={constraintStrings.elitismExplanation}
                    value={elitism}
                    onChange={(value) => {
                      if (value !== null) {
                        setElitism(value);
                      }
                    }}
                    suggestions={[0, 2, 4, 8]}
                    min={0}
                    max={64}
                    integer
                    defaultValue={4}
                  />
                  <label className="flex flex-col gap-1">
                    {constraintStrings.mutationModeLabel}
                    <select
                      value={gaMutationMode}
                      aria-label={constraintStrings.gaMutationModeAria}
                      onChange={(event) =>
                        setGaMutationMode(
                          event.target.value as
                            | "uniform"
                            | "scaffold"
                            | "topology"
                            | "bioisostere",
                        )
                      }
                      className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                    >
                      {(GA_MUTATION_LITERALS as readonly string[]).map((mode) => (
                        <option key={mode} value={mode}>
                          {mode === "uniform"
                            ? constraintStrings.mutationModeUniformOption
                            : mode === "scaffold"
                              ? constraintStrings.mutationModeScaffoldOption
                              : mode === "topology"
                                ? constraintStrings.mutationModeTopologyOption
                                : constraintStrings.mutationModeBioisostereOption}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    {constraintStrings.crossoverModeLabel}
                    <select
                      value={gaCrossoverMode}
                      aria-label={constraintStrings.gaCrossoverModeAria}
                      onChange={(event) =>
                        setGaCrossoverMode(
                          event.target.value as "splice" | "scaffold_hop",
                        )
                      }
                      className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                    >
                      {(GA_CROSSOVER_LITERALS as readonly string[]).map((mode) => (
                        <option key={mode} value={mode}>
                          {mode === "splice"
                            ? constraintStrings.crossoverModeSpliceOption
                            : constraintStrings.crossoverModeScaffoldHopOption}
                        </option>
                      ))}
                    </select>
                  </label>
                  {gaCrossoverMode === "scaffold_hop" ? (
                    <SuggestedValueInput
                      label={constraintStrings.minHeavyAtomsLabel}
                      explanation={constraintStrings.minHeavyAtomsExplanation}
                      value={gaMinHeavyAtoms}
                      onChange={(value) => {
                        if (value !== null) {
                          setGaMinHeavyAtoms(value);
                        }
                      }}
                      suggestions={[1, 5, 10, 20]}
                      min={1}
                      max={500}
                      integer
                      defaultValue={1}
                    />
                  ) : null}
                  <SuggestedValueInput
                    label={constraintStrings.tournamentKLabel}
                    explanation={constraintStrings.tournamentKExplanation}
                    value={tournamentK}
                    onChange={(value) => {
                      if (value !== null) {
                        setTournamentK(value);
                      }
                    }}
                    suggestions={[2, 3, 5, 7]}
                    min={2}
                    max={16}
                    integer
                    defaultValue={3}
                  />
                  <SuggestedValueInput
                    label={constraintStrings.maxSmilesLengthLabel}
                    explanation={constraintStrings.maxSmilesLengthExplanation}
                    value={maxSmilesLength}
                    onChange={(value) => {
                      if (value !== null) {
                        setMaxSmilesLength(value);
                      }
                    }}
                    suggestions={[60, 80, 120, 200]}
                    min={20}
                    max={256}
                    integer
                    step={10}
                    defaultValue={120}
                  />
                  <SuggestedValueInput
                    label={constraintStrings.evolutionSeedLabel}
                    explanation={constraintStrings.evolutionSeedExplanation}
                    value={gaSeed}
                    onChange={(value) => {
                      if (value !== null) {
                        setGaSeed(value);
                      }
                    }}
                    suggestions={[0, 42, 123, 2024]}
                    min={0}
                    max={2147483647}
                    integer
                    defaultValue={42}
                  />
                  <SuggestedValueInput
                    label={constraintStrings.topNLabel}
                    explanation={constraintStrings.topNExplanation}
                    value={topN}
                    onChange={(value) => {
                      if (value !== null) {
                        setTopN(value);
                      }
                    }}
                    suggestions={[5, 10, 20, 50]}
                    min={1}
                    max={50}
                    integer
                    defaultValue={10}
                  />
                </div>
              </CardContent>
            </Card>
          </div>
        )}
        <ReinventScoreTransformPanel />
        </>
      )}

      {stage === "generate" && (
        <>
        {method === "prior-sample" ? (
          <>
            {trainError !== null ? <ErrorBanner message={trainError} /> : null}
            <div className="flex flex-wrap items-center gap-3">
              <Button
                onClick={() => void handleTrainPrior()}
                disabled={
                  trainBusy ||
                  corpusSource === "none" ||
                  priorJobId !== null
                }
              >
                {trainBusy
                  ? generateStrings.trainingBusyLabel
                  : generateStrings.trainPriorButton}
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {generateStrings.trainRouteNote}
              </span>
            </div>
            {priorJobId !== null ? (
              <div className="mt-3">
                <JobRunCard
                  jobId={priorJobId}
                  resultLabel={generateStrings.priorResultLabel}
                  onResult={handlePriorTrainResult}
                />
                {trainingMetrics !== null ? (
                  <>
                    <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                      training.metrics: {trainingMetrics.stage} ·{" "}
                      {trainingMetrics.epochs} epochs · final loss{" "}
                      {formatValue(trainingMetrics.final_loss)} —{" "}
                      {trainingMetrics.losses
                        .map((v) => formatValue(v))
                        .join(", ")}
                    </p>
                    {/* part23 §5.2 — the envelope's own losses as a REAL
                        inline curve (the shared LossCurveChart over the
                        prior's single train-loss series; no validation
                        split exists on this lane, so the validation
                        trace stays honestly empty — never fabricated) */}
                    <div className="mt-2">
                      {priorLossPoints.length >= 2 ? (
                        <LossCurveChart points={priorLossPoints} />
                      ) : (
                        <p className="text-xs text-[var(--color-muted-foreground)]">
                          {generateStrings.curveTooFewPointsNote}
                        </p>
                      )}
                    </div>
                  </>
                ) : (
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    {generateStrings.trainingMetricsPendingNote}
                  </p>
                )}
              </div>
            ) : null}
            {trainedPrior !== null ? (
              <Card className="mt-3">
                <CardHeader>
                  <CardTitle className="text-base">{trainedPrior.name}</CardTitle>
                  <CardDescription>
                    {trainedPrior.prior_id} · {trainedPrior.n_train_smiles}{" "}
                    training SMILES · {trainedPrior.n_epochs} epochs ·
                    final loss {formatValue(trainedPrior.final_loss)} ·
                    corpus {formatValue(trainedPrior.corpus_source["source"])}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {/* part23 Stage D §6.3 — the sample lane's five knobs
                    ride the shared SuggestedValueInput. temperature is
                    a CONTINUOUS knob: the suggestion set is
                    log-spaced and includes the default (1), never a
                    forced discrete list; the route declares an open
                    lower bound (gt=0.05) so no closed minimum is
                    mirrored (generative.py SampleRequest: n ge=1
                    le=500, temperature gt=0.05 le=3.0, top_k ge=1
                    le=256 optional, seed optional, max_length ge=10
                    le=256). top_k and seed are optional: empty rides
                    null (off / random), the raw fields' own semantics. */}
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <SuggestedValueInput
                      label={generateStrings.sampleCountLabel}
                      explanation={generateStrings.sampleCountExplanation}
                      value={sampleN}
                      onChange={(value) => {
                        if (value !== null) {
                          setSampleN(value);
                        }
                      }}
                      suggestions={[10, 20, 50, 100, 250]}
                      min={1}
                      max={500}
                      integer
                      step={5}
                      defaultValue={20}
                    />
                    <SuggestedValueInput
                      label={generateStrings.temperatureLabel}
                      explanation={generateStrings.temperatureExplanation}
                      value={temperature}
                      onChange={(value) => {
                        if (value !== null) {
                          setTemperature(value);
                        }
                      }}
                      suggestions={[0.1, 0.3, 1, 3]}
                      max={3}
                      step={0.05}
                      defaultValue={1}
                    />
                    <SuggestedValueInput
                      label={generateStrings.topKLabel}
                      explanation={generateStrings.topKExplanation}
                      value={topK}
                      onChange={setTopK}
                      suggestions={[16, 50, 100, 256]}
                      min={1}
                      max={256}
                      integer
                    />
                    <SuggestedValueInput
                      label={generateStrings.sampleSeedLabel}
                      explanation={generateStrings.sampleSeedExplanation}
                      value={sampleSeed}
                      onChange={setSampleSeed}
                      suggestions={[0, 42, 123, 2024]}
                      min={0}
                      max={2147483647}
                      integer
                    />
                    <SuggestedValueInput
                      label={generateStrings.maxLengthLabel}
                      explanation={generateStrings.maxLengthExplanation}
                      value={maxLength}
                      onChange={(value) => {
                        if (value !== null) {
                          setMaxLength(value);
                        }
                      }}
                      suggestions={[60, 80, 120, 200]}
                      min={10}
                      max={256}
                      integer
                      step={10}
                      defaultValue={120}
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <Button onClick={() => void handleSample()} disabled={sampleBusy}>
                      {sampleBusy
                        ? generateStrings.samplingBusyLabel
                        : generateStrings.sampleMoleculesButton}
                    </Button>
                    <span className="text-xs text-[var(--color-muted-foreground)]">
                      {generateStrings.sampleRouteNote}
                    </span>
                  </div>
                  {sampleError !== null ? (
                    <div className="mt-2">
                      <ErrorBanner message={sampleError} />
                    </div>
                  ) : null}
                  {sampleResult !== null ? (
                    <div className="mt-3">
                      <p className="text-xs text-[var(--color-muted-foreground)]">
                        {sampleResult.n_sampled} sampled ·{" "}
                        {sampleResult.unique} unique · temperature{" "}
                        {sampleResult.params.temperature} · top_k{" "}
                        {formatValue(sampleResult.params.top_k)}
                        {sampleResult.representation === "selfies"
                          ? generateStrings.selfiesWorkingSetSuffix
                          : ""}
                      </p>
                      {sampleResult.roundtrip !== null ? (
                        <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                          {fmtN(generateStrings.roundtripTemplate, [
                            String(sampleResult.roundtrip.n_decoded),
                            String(sampleResult.roundtrip.n_raw),
                            String(sampleResult.roundtrip.n_rejected),
                          ])}
                        </p>
                      ) : null}
                      <div className="mt-2 max-h-40 overflow-auto rounded-md border border-[var(--color-border)]">
                        <ul className="divide-y divide-[var(--color-border)]">
                          {sampleResult.samples.map((smiles, i) => (
                            <li
                              key={`${i}-${smiles}`}
                              className="px-3 py-1 font-mono text-xs text-[var(--color-foreground)]"
                            >
                              {smiles}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ) : (
              <p className="mt-3 text-sm text-[var(--color-muted-foreground)]">
                {generateStrings.noPriorEmptyState}
              </p>
            )}
          </>
        ) : method === "rl-optimize" ? (
          <>
            {rlError !== null ? <ErrorBanner message={rlError} /> : null}
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {generateStrings.priorSelectLabel}
                <select
                  aria-label={generateStrings.rlPriorAria}
                  value={rlPriorId}
                  onChange={(event) => setRlPriorId(event.target.value)}
                  className="mt-1 block w-44 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                >
                  <option value="">
                    {generateStrings.engineOwnPriorOption}
                  </option>
                  {priors.map((prior) => (
                    <option key={prior.prior_id} value={prior.prior_id}>
                      {prior.name} · {prior.n_train_smiles} SMILES
                    </option>
                  ))}
                </select>
              </label>
              {/* part23 Stage D §6.3 — the RL lane's four knobs ride
                  the shared SuggestedValueInput (bounds =
                  RlOptimizeRequest's own: iterations ge=1 le=500,
                  batch_size ge=4 le=256, seed ge=0 le=2^31-1, top_n
                  ge=1 le=100) */}
              <SuggestedValueInput
                label={generateStrings.rlIterationsLabel}
                explanation={generateStrings.rlIterationsExplanation}
                value={rlIterations}
                onChange={(value) => {
                  if (value !== null) {
                    setRlIterations(value);
                  }
                }}
                suggestions={[10, 30, 50, 100]}
                min={1}
                max={500}
                integer
                defaultValue={30}
              />
              <SuggestedValueInput
                label={generateStrings.rlBatchSizeLabel}
                explanation={generateStrings.rlBatchSizeExplanation}
                value={rlBatchSize}
                onChange={(value) => {
                  if (value !== null) {
                    setRlBatchSize(value);
                  }
                }}
                suggestions={[16, 32, 64, 128]}
                min={4}
                max={256}
                integer
                step={8}
                defaultValue={32}
              />
              <SuggestedValueInput
                label={generateStrings.rlSeedLabel}
                explanation={generateStrings.rlSeedExplanation}
                value={rlSeed}
                onChange={(value) => {
                  if (value !== null) {
                    setRlSeed(value);
                  }
                }}
                suggestions={[0, 42, 123, 2024]}
                min={0}
                max={2147483647}
                integer
                defaultValue={42}
              />
              <SuggestedValueInput
                label={generateStrings.rlTopNLabel}
                explanation={generateStrings.rlTopNExplanation}
                value={rlTopN}
                onChange={(value) => {
                  if (value !== null) {
                    setRlTopN(value);
                  }
                }}
                suggestions={[10, 20, 50, 100]}
                min={1}
                max={100}
                integer
                defaultValue={20}
              />
              <Button
                onClick={() => void handleRlOptimize()}
                disabled={rlBusy || rlJobId !== null}
              >
                {rlBusy
                  ? generateStrings.submittingLabel
                  : generateStrings.runRlButton}
              </Button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {rlPriorId !== ""
                ? "Corpus source: selected session prior. The inline corpus is ignored while a prior is selected."
                : corpusSource === "inline"
                  ? `Corpus source: ${inlineCorpus.length} SMILES from Define Starting Molecules.`
                  : corpusSource === "dataset"
                    ? "A dataset is selected in Define Starting Molecules. Train a session prior from that dataset first; direct RL corpus input currently uses the inline SMILES list."
                    : "Corpus source: built-in default corpus. Enter at least five SMILES in Define Starting Molecules to use a custom RL corpus."}
            </p>
            <details className="mt-3 rounded-md border border-[var(--color-border)] p-3">
              <summary className="cursor-pointer text-sm font-medium text-[var(--color-foreground)]">
                Advanced RL parameters
              </summary>
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                These values are sent to the Python REINVENT-style optimizer. Defaults match the legacy Web GUI where applicable.
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <SuggestedValueInput
                  label="Prior training epochs"
                  explanation="Epochs used to train an on-the-fly prior when no session prior is selected."
                  value={rlPriorEpochs}
                  onChange={(value) => { if (value !== null) setRlPriorEpochs(value); }}
                  suggestions={[1, 2, 4, 8]}
                  min={1}
                  max={200}
                  integer
                  defaultValue={2}
                />
                <SuggestedValueInput
                  label="Sampling temperature"
                  explanation="Sampling temperature for the policy prior."
                  value={rlTemperature}
                  onChange={(value) => { if (value !== null) setRlTemperature(value); }}
                  suggestions={[0.7, 0.9, 1, 1.2]}
                  min={0.051}
                  max={3}
                  defaultValue={0.9}
                />
                <SuggestedValueInput
                  label="Policy learning rate"
                  explanation="Optimizer learning rate."
                  value={rlLearningRate}
                  onChange={(value) => { if (value !== null) setRlLearningRate(value); }}
                  suggestions={[0.001, 0.003, 0.005, 0.01]}
                  min={0.000001}
                  max={1}
                  defaultValue={0.003}
                />
                <SuggestedValueInput
                  label="Prior anchor weight"
                  explanation="Penalty weight for policy drift from the prior."
                  value={rlAnchorWeight}
                  onChange={(value) => { if (value !== null) setRlAnchorWeight(value); }}
                  suggestions={[0, 0.05, 0.1, 0.5]}
                  min={0}
                  max={10}
                  defaultValue={0.1}
                />
                <SuggestedValueInput
                  label="Entropy bonus"
                  explanation="Exploration regularization coefficient."
                  value={rlEntropyBonus}
                  onChange={(value) => { if (value !== null) setRlEntropyBonus(value); }}
                  suggestions={[0, 0.01, 0.02, 0.05]}
                  min={0}
                  max={1}
                  defaultValue={0.02}
                />
                <SuggestedValueInput
                  label="Replay buffer size"
                  explanation="Maximum number of experience-replay items."
                  value={rlReplaySize}
                  onChange={(value) => { if (value !== null) setRlReplaySize(value); }}
                  suggestions={[16, 32, 64, 128]}
                  min={1}
                  max={1024}
                  integer
                  defaultValue={64}
                />
                <SuggestedValueInput
                  label="Early-stopping patience"
                  explanation="Number of iterations without the configured improvement before stopping."
                  value={rlPatience}
                  onChange={(value) => { if (value !== null) setRlPatience(value); }}
                  suggestions={[3, 5, 8, 12]}
                  min={1}
                  max={100}
                  integer
                  defaultValue={5}
                />
                <SuggestedValueInput
                  label="Maximum SMILES length"
                  explanation="Maximum token sequence length accepted by the generator."
                  value={rlMaxSmilesLength}
                  onChange={(value) => { if (value !== null) setRlMaxSmilesLength(value); }}
                  suggestions={[80, 120, 160, 240]}
                  min={10}
                  max={256}
                  integer
                  defaultValue={120}
                />
              </div>
            </details>
            <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {generateStrings.rlRouteNote}
            </p>
            {rlJobId !== null ? (
              <div className="mt-3">
                <JobRunCard
                  jobId={rlJobId}
                  resultLabel={generateStrings.rlResultLabel}
                  onResult={handleRlOptimizeResult}
                />
              </div>
            ) : null}
            {rlResult !== null ? (
              <Card className="mt-3">
                <CardHeader>
                  <CardTitle className="text-base">
                    {generateStrings.rlVerdictTitle}
                  </CardTitle>
                  <CardDescription>
                    best {formatValue(rlResult.optimization.best)} · score{" "}
                    {formatValue(rlResult.optimization.best_score)} ·{" "}
                    {rlResult.optimization.iterations} iterations ·{" "}
                    {rlResult.optimization.top.length} ranked molecules
                    {rlResult.prior !== null
                      ? ` · session prior ${rlResult.prior.prior_id}`
                      : ""}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="max-h-48 overflow-auto">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 bg-[var(--color-muted)]">
                        <tr className="text-left font-semibold text-[var(--color-foreground)]">
                          <th scope="col" className="px-3 py-2">#</th>
                          <th scope="col" className="px-3 py-2">SMILES</th>
                          <th scope="col" className="px-3 py-2">score</th>
                          <th scope="col" className="px-3 py-2">breakdown</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rlResult.optimization.top.map((row, i) => (
                          <tr
                            key={`${row.smiles}-${i}`}
                            className="border-t border-[var(--color-border)]"
                          >
                            <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {i + 1}
                            </td>
                            <td className="whitespace-nowrap px-3 py-1.5 font-mono text-[var(--color-foreground)]">
                              {row.smiles}
                            </td>
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {formatValue(row.score)}
                            </td>
                            <td className="px-3 py-1.5 text-[10px] text-[var(--color-muted-foreground)]">
                              {Object.entries(row.breakdown)
                                .map(([k, v]) => `${k}=${formatValue(v)}`)
                                .join(" · ")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-3">
                    <p className="text-xs font-semibold text-[var(--color-foreground)]">
                      {generateStrings.rlStepCurveTitle}
                    </p>
                    {/* part23 §5.3 — every point carries its iteration's
                        own record in customdata (the 1-based iteration
                        the x axis rides, the row's mean/best scores);
                        a click renders the record as a detail line,
                        cleared on a new run. The RL history rows carry
                        no unique-molecule count (that introspection is
                        the MCTS row's own) — nothing is invented */}
                    <PlotlyFigure
                      data={[
                        {
                          type: "scatter",
                          name: "mean score",
                          x: rlResult.optimization.history.map(
                            (row) => row.iteration + 1,
                          ),
                          y: rlResult.optimization.history.map(
                            (row) => row.mean_score,
                          ),
                          customdata: rlResult.optimization.history.map(
                            (row) => [
                              row.iteration + 1,
                              row.mean_score,
                              row.best_score,
                            ],
                          ),
                          hovertemplate:
                            "iteration %{customdata[0]} · mean %{customdata[1]} · best %{customdata[2]}<extra>mean score</extra>",
                          mode: "lines+markers",
                          line: { color: "var(--chart-1)", width: 2 },
                          marker: { size: 4 },
                        },
                        {
                          type: "scatter",
                          name: "best score",
                          x: rlResult.optimization.history.map(
                            (row) => row.iteration + 1,
                          ),
                          y: rlResult.optimization.history.map(
                            (row) => row.best_score,
                          ),
                          customdata: rlResult.optimization.history.map(
                            (row) => [
                              row.iteration + 1,
                              row.mean_score,
                              row.best_score,
                            ],
                          ),
                          hovertemplate:
                            "iteration %{customdata[0]} · mean %{customdata[1]} · best %{customdata[2]}<extra>best score</extra>",
                          mode: "lines+markers",
                          line: { color: "var(--chart-3)", width: 2, dash: "dash" },
                          marker: { size: 4 },
                        },
                      ] as PlotTrace[]}
                      layout={{
                        xaxis: { title: "RL iteration" },
                        yaxis: { title: "objective score" },
                      }}
                      ariaLabel="the RL run's per-iteration step curve"
                      onPointSelect={handleRlPointSelect}
                    />
                    {rlStepDetail !== null
                      ? (() => {
                          const row =
                            rlResult.optimization.history.find(
                              (r) => r.iteration + 1 === rlStepDetail,
                            ) ?? null;
                          if (row === null) {
                            return null;
                          }
                          return (
                            <p
                              className="mt-1 text-[11px] text-[var(--color-foreground)]"
                              aria-live="polite"
                            >
                              {`iteration ${row.iteration + 1} · mean ${formatValue(row.mean_score)} · best ${formatValue(row.best_score)}`}
                            </p>
                          );
                        })()
                      : null}
                  </div>
                  <FigureFamilyLane
                    title={t.figureFamilyLane.lanes.generativeRl.title}
                    description={t.figureFamilyLane.lanes.generativeRl.description}
                    families={[
                      { id: "rl-introspection", label: "RL introspection (4 panels)" },
                    ]}
                    onRender={async (family) => {
                      const response = await generativeApi.figure({
                        family: family as "rl-introspection",
                        optimization: {
                          history: [...rlResult.optimization.history],
                          metadata: rlResult.optimization.metadata,
                          top: [...rlResult.optimization.top],
                        },
                        smiles: rlResult.optimization.top.map((row) => row.smiles),
                      });
                      return response.artifact;
                    }}
                  />
                </CardContent>
              </Card>
            ) : null}
          </>
        ) : method === "mcts-optimize" ? (
          <>
            {mctsError !== null ? <ErrorBanner message={mctsError} /> : null}
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {generateStrings.treePolicyLabel}
                <select
                  aria-label={generateStrings.mctsPriorAria}
                  value={mctsPriorId}
                  onChange={(event) => setMctsPriorId(event.target.value)}
                  className="mt-1 block w-44 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                >
                  <option value="">
                    {generateStrings.engineOwnPriorOption}
                  </option>
                  {priors.map((prior) => (
                    <option key={prior.prior_id} value={prior.prior_id}>
                      {prior.name} · {prior.n_train_smiles} SMILES
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {generateStrings.prefixLabel}
                <input
                  type="text"
                  value={mctsPrefix}
                  placeholder={generateStrings.prefixPlaceholder}
                  aria-label={generateStrings.mctsPrefixAria}
                  onChange={(event) => setMctsPrefix(event.target.value)}
                  className="mt-1 w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
                />
              </label>
              {/* part23 Stage D §6.3 — the MCTS lane's three knobs
                  ride the shared SuggestedValueInput (bounds =
                  MctsOptimizeRequest's own: iterations ge=1 le=500,
                  seed ge=0 le=2^31-1, top_n ge=1 le=100) */}
              <SuggestedValueInput
                label={generateStrings.mctsCyclesLabel}
                explanation={generateStrings.mctsCyclesExplanation}
                value={mctsIterations}
                onChange={(value) => {
                  if (value !== null) {
                    setMctsIterations(value);
                  }
                }}
                suggestions={[8, 16, 32, 64]}
                min={1}
                max={500}
                integer
                defaultValue={16}
              />
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {generateStrings.treePolicyRuleLabel}
                <select
                  aria-label={generateStrings.mctsTreePolicyRuleAria}
                  value={mctsTreePolicy}
                  onChange={(event) =>
                    setMctsTreePolicy(
                      event.target.value === "puct" ? "puct" : "uct",
                    )
                  }
                  className="mt-1 block w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                >
                  <option value="uct">UCT (v2)</option>
                  <option value="puct">PUCT (v1)</option>
                </select>
              </label>
              <SuggestedValueInput
                label={generateStrings.mctsSeedLabel}
                explanation={generateStrings.mctsSeedExplanation}
                value={mctsSeed}
                onChange={(value) => {
                  if (value !== null) {
                    setMctsSeed(value);
                  }
                }}
                suggestions={[0, 42, 123, 2024]}
                min={0}
                max={2147483647}
                integer
                defaultValue={42}
              />
              <SuggestedValueInput
                label={generateStrings.mctsTopNLabel}
                explanation={generateStrings.mctsTopNExplanation}
                value={mctsTopN}
                onChange={(value) => {
                  if (value !== null) {
                    setMctsTopN(value);
                  }
                }}
                suggestions={[10, 20, 50, 100]}
                min={1}
                max={100}
                integer
                defaultValue={20}
              />
              <Button
                onClick={() => void handleMctsOptimize()}
                disabled={mctsBusy || mctsJobId !== null}
              >
                {mctsBusy
                  ? generateStrings.submittingLabel
                  : generateStrings.runTreeSearchButton}
              </Button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {generateStrings.mctsRouteNote}
            </p>
            {mctsJobId !== null ? (
              <div className="mt-3">
                <JobRunCard
                  jobId={mctsJobId}
                  resultLabel={generateStrings.mctsResultLabel}
                  onResult={handleMctsOptimizeResult}
                />
              </div>
            ) : null}
            {mctsResult !== null ? (
              <Card className="mt-3">
                <CardHeader>
                  <CardTitle className="text-base">
                    {generateStrings.mctsVerdictTitle}
                  </CardTitle>
                  <CardDescription>
                    best {formatValue(mctsResult.optimization.best)} · score{" "}
                    {formatValue(mctsResult.optimization.best_score)} ·{" "}
                    {mctsResult.optimization.iterations} cycles ·{" "}
                    {mctsResult.optimization.top.length} ranked molecules ·{" "}
                    {mctsResult.optimization.metadata["n_nodes"] !== undefined
                      ? `${mctsResult.optimization.metadata["n_nodes"]} tree nodes`
                      : ""}
                    {mctsResult.prior !== null
                      ? ` · session prior ${mctsResult.prior.prior_id}`
                      : ""}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="max-h-48 overflow-auto">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 bg-[var(--color-muted)]">
                        <tr className="text-left font-semibold text-[var(--color-foreground)]">
                          <th scope="col" className="px-3 py-2">#</th>
                          <th scope="col" className="px-3 py-2">SMILES</th>
                          <th scope="col" className="px-3 py-2">score</th>
                          <th scope="col" className="px-3 py-2">breakdown</th>
                        </tr>
                      </thead>
                      <tbody>
                        {mctsResult.optimization.top.map((row, i) => (
                          <tr
                            key={`${row.smiles}-${i}`}
                            data-top={i === 0 ? "true" : undefined}
                            className={
                              i === 0
                                ? "border-t border-[var(--color-border)] bg-[var(--color-muted)] font-medium"
                                : "border-t border-[var(--color-border)]"
                            }
                          >
                            <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {i + 1}
                            </td>
                            <td className="whitespace-nowrap px-3 py-1.5 font-mono text-[var(--color-foreground)]">
                              {row.smiles}
                            </td>
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {formatValue(row.score)}
                            </td>
                            <td className="px-3 py-1.5 text-[10px] text-[var(--color-muted-foreground)]">
                              {Object.entries(row.breakdown)
                                .map(([k, v]) => `${k}=${formatValue(v)}`)
                                .join(" · ")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-3">
                    <p className="text-xs font-semibold text-[var(--color-foreground)]">
                      {generateStrings.mctsStepCurveTitle}
                    </p>
                    {/* part23 §5.3 — every point carries its cycle's own
                        record in customdata (the 1-based cycle the x
                        axis rides, the row's mean/best scores + unique
                        count); a click renders the record as a detail
                        line, cleared on a new run */}
                    <PlotlyFigure
                      data={[
                        {
                          type: "scatter",
                          name: "mean score",
                          x: mctsResult.optimization.history.map(
                            (row) => row.cycle + 1,
                          ),
                          y: mctsResult.optimization.history.map(
                            (row) => row.mean_score,
                          ),
                          customdata: mctsResult.optimization.history.map(
                            (row) => [
                              row.cycle + 1,
                              row.mean_score,
                              row.best_score,
                              row.n_unique,
                            ],
                          ),
                          hovertemplate:
                            "cycle %{customdata[0]} · mean %{customdata[1]} · best %{customdata[2]} · n_unique %{customdata[3]}<extra>mean score</extra>",
                          mode: "lines+markers",
                          line: { color: "var(--chart-1)", width: 2 },
                          marker: { size: 4 },
                        },
                        {
                          type: "scatter",
                          name: "best score",
                          x: mctsResult.optimization.history.map(
                            (row) => row.cycle + 1,
                          ),
                          y: mctsResult.optimization.history.map(
                            (row) => row.best_score,
                          ),
                          customdata: mctsResult.optimization.history.map(
                            (row) => [
                              row.cycle + 1,
                              row.mean_score,
                              row.best_score,
                              row.n_unique,
                            ],
                          ),
                          hovertemplate:
                            "cycle %{customdata[0]} · mean %{customdata[1]} · best %{customdata[2]} · n_unique %{customdata[3]}<extra>best score</extra>",
                          mode: "lines+markers",
                          line: { color: "var(--chart-3)", width: 2, dash: "dash" },
                          marker: { size: 4 },
                        },
                        {
                          type: "scatter",
                          name: "unique molecules",
                          x: mctsResult.optimization.history.map(
                            (row) => row.cycle + 1,
                          ),
                          y: mctsResult.optimization.history.map(
                            (row) => row.n_unique,
                          ),
                          customdata: mctsResult.optimization.history.map(
                            (row) => [
                              row.cycle + 1,
                              row.mean_score,
                              row.best_score,
                              row.n_unique,
                            ],
                          ),
                          hovertemplate:
                            "cycle %{customdata[0]} · mean %{customdata[1]} · best %{customdata[2]} · n_unique %{customdata[3]}<extra>unique molecules</extra>",
                          mode: "lines+markers",
                          line: { color: "var(--chart-2)", width: 2, dash: "dot" },
                          marker: { size: 4 },
                        },
                      ] as PlotTrace[]}
                      layout={{
                        xaxis: { title: "MCTS cycle" },
                        yaxis: { title: "objective score / unique count" },
                      }}
                      ariaLabel="the MCTS run's per-cycle step curve"
                      onPointSelect={handleMctsPointSelect}
                    />
                    {mctsStepDetail !== null
                      ? (() => {
                          const row =
                            mctsResult.optimization.history.find(
                              (r) => r.cycle + 1 === mctsStepDetail,
                            ) ?? null;
                          if (row === null) {
                            return null;
                          }
                          return (
                            <p
                              className="mt-1 text-[11px] text-[var(--color-foreground)]"
                              aria-live="polite"
                            >
                              {`cycle ${row.cycle + 1} · mean ${formatValue(row.mean_score)} · best ${formatValue(row.best_score)} · n_unique ${formatValue(row.n_unique)}`}
                            </p>
                          );
                        })()
                      : null}
                  </div>
                  <FigureFamilyLane
                    title={t.figureFamilyLane.lanes.generativeMcts.title}
                    description={t.figureFamilyLane.lanes.generativeMcts.description}
                    families={[
                      { id: "mcts-introspection", label: "MCTS introspection (3 panels)" },
                    ]}
                    onRender={async (family) => {
                      const response = await generativeApi.figure({
                        family: family as "mcts-introspection",
                        optimization: {
                          history: [...mctsResult.optimization.history],
                          metadata: mctsResult.optimization.metadata,
                          top: [...mctsResult.optimization.top],
                        },
                        smiles: mctsResult.optimization.top.map((row) => row.smiles),
                      });
                      return response.artifact;
                    }}
                  />
                </CardContent>
              </Card>
            ) : null}
          </>
        ) : (
          <>
            {optimizeError !== null ? <ErrorBanner message={optimizeError} /> : null}
            <div className="flex flex-wrap items-center gap-3">
              <Button
                onClick={() => void handleOptimize()}
                disabled={optimizeBusy || optimizeJobId !== null}
              >
                {optimizeBusy
                  ? generateStrings.submittingLabel
                  : generateStrings.runEvolutionButton}
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {generateStrings.gaRouteNote}
              </span>
            </div>
            {optimizeJobId !== null ? (
              <div className="mt-3">
                <JobRunCard
                  jobId={optimizeJobId}
                  resultLabel={generateStrings.gaResultLabel}
                  onResult={handleOptimizeResult}
                />
                {lastIteration !== null ? (
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    {iterations.length} iteration.update envelopes ·
                    last: {lastIterationProgress}% · {lastIterationStage}
                  </p>
                ) : (
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    {generateStrings.gaProgressPendingNote}
                  </p>
                )}
              </div>
            ) : null}
            {optimization !== null ? (
              <Card className="mt-3">
                <CardHeader>
                  <CardTitle className="text-base">{generateStrings.gaVerdictTitle}</CardTitle>
                  <CardDescription>
                    best {formatValue(optimization.best)} · score{" "}
                    {formatValue(optimization.best_score)} ·{" "}
                    {optimization.generations} generations ·{" "}
                    {optimization.top.length} ranked molecules
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="max-h-48 overflow-auto rounded-md border border-[var(--color-border)]">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 bg-[var(--color-muted)]">
                        <tr>
                          {["SMILES", "Score", "Breakdown"].map((header) => (
                            <th
                              key={header}
                              scope="col"
                              className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]"
                            >
                              {header}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {optimization.top.map((row) => (
                          <tr
                            key={row.smiles}
                            className="border-t border-[var(--color-border)] bg-[var(--color-card)]"
                          >
                            <td className="px-3 py-1.5 font-mono text-[11px] text-[var(--color-foreground)]">
                              {row.smiles}
                            </td>
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {formatValue(row.score)}
                            </td>
                            <td className="px-3 py-1.5 text-[10px] text-[var(--color-muted-foreground)]">
                              {Object.entries(row.breakdown)
                                .map(([k, v]) => `${k}=${formatValue(v)}`)
                                .join(" · ")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <FigureFamilyLane
                    title={t.figureFamilyLane.lanes.generativeExtra.title}
                    description={t.figureFamilyLane.lanes.generativeExtra.description}
                    families={[
                      { id: "operator-trajectory", label: "Adaptive operator trajectory" },
                      { id: "pareto-front", label: "Pareto front (first two objectives)" },
                      { id: "sa-distribution", label: "SA score distribution (top molecules)" },
                    ]}
                    onRender={async (family) => {
                      const top = optimization.top;
                      const firstBreakdown = top[0]?.breakdown ?? {};
                      const keys = Object.keys(firstBreakdown);
                      const x = keys[0];
                      const y = keys[1];
                      const response = await generativeApi.figure({
                        family: family as "operator-trajectory" | "pareto-front" | "sa-distribution",
                        optimization: {
                          history: [...optimization.history],
                          metadata: optimization.metadata,
                          top: top.map((row) => ({
                            smiles: row.smiles,
                            score: row.score,
                            breakdown: row.breakdown,
                          })),
                        },
                        ...(family === "pareto-front" && x !== undefined && y !== undefined
                          ? { x, y }
                          : {}),
                        ...(family === "sa-distribution"
                          ? { smiles: top.map((row) => row.smiles) }
                          : {}),
                      });
                      return response.artifact;
                    }}
                  />
                </CardContent>
              </Card>
            ) : null}
          </>
        )}
        {workingSet.length > 0 ? (
          <p className="mt-3 text-sm text-[var(--color-foreground)]">
            {fmt(generateStrings.workingSetTemplate, workingSetLabel)}
          </p>
        ) : null}
        <div className="mt-6 border-t border-[var(--color-border)] pt-6">
          <MoleculeSurgeryPanel onResult={setMoleculeSurgeryResult} />
        </div>
        </>
      )}

      {stage === "validate" && (
        <>
        {descriptorError !== null ? <ErrorBanner message={descriptorError} /> : null}
        {blankCount > 0 ? (
          <p className="mb-2 text-xs text-[var(--color-muted-foreground)]">
            {fmt(validateStrings.blankCountNoteTemplate, String(blankCount))}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => void handleValidate()} disabled={descriptorBusy || workingSet.length === 0}>
            {descriptorBusy ? validateStrings.validatingBusyLabel : validateStrings.validateButton}
          </Button>
          <span className="text-xs text-[var(--color-muted-foreground)]">
            {validateStrings.descriptorRouteNote}
          </span>
        </div>
        {descriptorJobId !== null ? (
          <div className="mt-3">
            <JobRunCard
              jobId={descriptorJobId}
              resultLabel={validateStrings.descriptorResultLabel}
              onResult={handleDescriptorResult}
            />
            {descriptorProgress !== null ? (
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                descriptor.progress: {descriptorProgress}
              </p>
            ) : null}
          </div>
        ) : null}
        {validity !== null ? (
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {fmt(validateStrings.validCardTitleTemplate, String(validity.valid.length))}
                </CardTitle>
                <CardDescription>
                  {validateStrings.validCardDescription}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="max-h-40 overflow-auto">
                  <ul className="font-mono text-xs text-[var(--color-foreground)]">
                    {validity.valid.map((smiles) => (
                      <li key={smiles}>{smiles}</li>
                    ))}
                  </ul>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {fmt(validateStrings.invalidCardTitleTemplate, String(validity.invalid.length))}
                </CardTitle>
                <CardDescription>
                  {validateStrings.invalidCardDescription}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="max-h-40 overflow-auto">
                  <ul className="font-mono text-xs text-[var(--color-foreground)]">
                    {validity.invalid.map((smiles) => (
                      <li key={smiles}>{smiles}</li>
                    ))}
                  </ul>
                </div>
              </CardContent>
            </Card>
          </div>
        ) : (
          <p className="mt-3 text-sm text-[var(--color-muted-foreground)]">
            {validateStrings.verdictEmptyState}
          </p>
        )}

        {/* GEN-2 — the MOSES metrics card: the working set audited
            through the REAL generation_metrics engine (validity
            confirmed against the parse verdict, uniqueness, novelty vs
            the user's reference corpus, the internal diversities, the
            property shifts). Without a reference the novelty and the
            reference means render as honest "not measured", never a
            fake 1.0. */}
        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="text-base">
              {validateStrings.metricsCardTitle}
            </CardTitle>
            <CardDescription>
              {validateStrings.metricsCardDescription}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-1 text-xs">
                {validateStrings.referenceCorpusLabel}
                <select
                  value={metricsReference}
                  aria-label={validateStrings.referenceSourceAria}
                  onChange={(event) =>
                    setMetricsReference(
                      event.target.value as "none" | "inline" | "dataset",
                    )
                  }
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                >
                  <option value="none">{validateStrings.referenceNoneOption}</option>
                  <option value="inline">
                    {fmt(
                      validateStrings.referenceInlineOptionTemplate,
                      String(inlineCorpus.length),
                    )}
                  </option>
                  <option value="dataset">
                    {validateStrings.referenceDatasetOption}
                  </option>
                </select>
              </label>
              <Button
                onClick={() => void handleMetrics()}
                disabled={metricsBusy || workingSet.length === 0}
              >
                {metricsBusy ? validateStrings.auditingBusyLabel : validateStrings.computeMetricsButton}
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {fmt(
                  validateStrings.workingSetCountNote,
                  String(workingSet.length),
                )}
                {workingSetLabel !== "" ? ` (${workingSetLabel})` : ""}
              </span>
            </div>
            {metricsError !== null ? (
              <div className="mt-3">
                <ErrorBanner message={metricsError} />
              </div>
            ) : null}
            {metricsResult !== null ? (
              <div className="mt-4 space-y-3">
                <div
                  className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-5"
                  aria-label={validateStrings.headlineMetricsAria}
                >
                  {[
                    {
                      label: "validity",
                      value: `${(metricsResult.valid_fraction * 100).toFixed(1)}% (${metricsResult.n_valid}/${metricsResult.n_generated})`,
                    },
                    {
                      label: "uniqueness",
                      value: `${(metricsResult.unique_fraction * 100).toFixed(1)}% (${metricsResult.n_unique}/${metricsResult.n_valid})`,
                    },
                    {
                      label: "novelty",
                      value:
                        metricsResult.reference.source === null
                          ? validateStrings.noveltyNotMeasuredNote
                          : `${(metricsResult.novel_fraction * 100).toFixed(1)}% (${metricsResult.n_novel}/${metricsResult.n_unique})`,
                    },
                    {
                      label: "IntDiv1",
                      value: metricsResult.internal_diversity_1.toFixed(3),
                    },
                    {
                      label: "scaffold diversity",
                      value: `${metricsResult.scaffold_diversity.toFixed(3)} (${metricsResult.n_scaffolds} scaffolds)`,
                    },
                  ].map((cell) => (
                    <div
                      key={cell.label}
                      className="rounded-md border border-[var(--color-border)] px-3 py-2"
                    >
                      <span className="block text-[10px] uppercase tracking-wide text-[var(--color-muted-foreground)]">
                        {cell.label}
                      </span>
                      <span className="block font-mono text-[var(--color-foreground)]">
                        {cell.value}
                      </span>
                    </div>
                  ))}
                </div>
                {metricsResult.pairwise_truncated ? (
                  <p className="text-xs text-[var(--color-muted-foreground)]">
                    {validateStrings.pairwiseTruncatedNote}
                  </p>
                ) : null}
                {/* part23 §5.2 — the property-shift table as a REAL
                    grouped bar chart (the cells + table stay alongside;
                    the chart is the visual representation, never again
                    a table-only substitute) */}
                <div>
                  <p className="text-xs font-semibold text-[var(--color-foreground)]">
                    {validateStrings.propertyShiftsTitle}
                  </p>
                  <PropertyShiftFigure
                    rows={metricsResult.property_shifts}
                  />
                </div>
                <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
                  <div className="max-h-48 overflow-auto">
                    <table className="w-full border-collapse text-xs" aria-label={validateStrings.propertyShiftsTableAria}>
                      <thead className="sticky top-0 bg-[var(--color-muted)]">
                        <tr>
                          {[validateStrings.propertyHeader, validateStrings.generatedMeanHeader, validateStrings.referenceMeanHeader, validateStrings.shiftHeader].map((header) => (
                            <th key={header} scope="col" className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]">
                              {header}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {metricsResult.property_shifts.map((row) => (
                          <tr key={row.property} className="border-t border-[var(--color-border)]">
                            <td className="whitespace-nowrap px-3 py-1.5 font-medium text-[var(--color-foreground)]">{row.property}</td>
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {row.generated_mean === null ? "—" : row.generated_mean.toFixed(3)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {row.reference_mean === null ? "—" : row.reference_mean.toFixed(3)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {row.shift === null ? "—" : row.shift.toFixed(3)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {validateStrings.referenceLead}{" "}
                  {metricsResult.reference.source === null
                    ? validateStrings.referenceNoneNote
                    : `${metricsResult.reference.source} (${metricsResult.reference.n} SMILES)`}
                </p>
              </div>
            ) : (
              <p className="mt-3 text-sm text-[var(--color-muted-foreground)]">
                {validateStrings.metricsEmptyState}
              </p>
            )}
          </CardContent>
        </Card>
        </>
      )}

      {stage === "properties" && (
        <>
        {descriptorFrame !== null ? (
          <>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {descriptorFrame.shape[0]} valid molecules ×{" "}
              {descriptorFrame.shape[1]} columns · the full rdkit_all set
              (MolWt, LogP, TPSA, …) — the values below are the backend&apos;s
              own computation, mirrored row-for-row
            </p>
            <div className="mt-2 max-h-72 overflow-auto rounded-lg border border-[var(--color-border)]">
              <table className="w-full border-collapse text-xs">
                <thead className="sticky top-0 bg-[var(--color-muted)]">
                  <tr>
                    {["SMILES", ...descriptorFrame.columns.filter((c) => c !== "SMILES")].map(
                      (header) => (
                        <th
                          key={header}
                          scope="col"
                          className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]"
                        >
                          {header}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {propertyRows.map((row) => (
                    <tr
                      key={row.smiles}
                      className="border-t border-[var(--color-border)] bg-[var(--color-card)]"
                    >
                      <td className="whitespace-nowrap px-3 py-1.5 font-mono text-[11px] text-[var(--color-foreground)]">
                        {row.smiles}
                      </td>
                      {(row.values ?? []).map((cell, i) => (
                        <td
                          key={i}
                          className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]"
                        >
                          {formatValue(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              The display shows every valid molecule (bounded by the
              chemistry engine&apos;s own 500-SMILES request cap, enforced
              before the request fires) — a display limit never silently
              truncates the working set the backend analyzed.
            </p>
          </>
        ) : (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            The properties arrive with the Validate lane&apos;s descriptor
            frame — this stage displays the same REAL frame, not a
            second computation.
          </p>
        )}
        </>
      )}

      {stage === "filter" && (
        <>
        {propertyColumns.length > 0 ? (
          <>
            <div className="flex flex-wrap items-end gap-3">
              <SearchableSelect
                label="property"
                value={filterColumn}
                onChange={setFilterColumn}
                options={propertyColumns.map((column) => ({
                  value: column.name,
                  label: column.name,
                }))}
              />
              <label className="flex flex-col gap-1 text-xs">
                min (blank = none)
                <input
                  value={filterMin}
                  onChange={(event) => setFilterMin(event.target.value)}
                  placeholder={validateStrings.lowerBoundPlaceholder}
                  className="w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs">
                max (blank = none)
                <input
                  value={filterMax}
                  onChange={(event) => setFilterMax(event.target.value)}
                  placeholder={validateStrings.upperBoundPlaceholder}
                  className="w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                />
              </label>
            </div>
            <p className="mt-3 text-sm text-[var(--color-foreground)]">
              {keptCount} kept · {filteredRows.length - keptCount} filtered ·
              on {filterColumn} between{" "}
              {filterMinValue === null ? "−∞" : filterMinValue} and{" "}
              {filterMaxValue === null ? "+∞" : filterMaxValue} — the
              thresholds apply to the backend&apos;s own computed values;
              molecules whose property is missing stay kept (stated,
              never silently dropped)
            </p>
          </>
        ) : (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            The Filter stage needs the descriptor frame&apos;s numeric
            columns — run Validate first.
          </p>
        )}
        </>
      )}

      {stage === "rank" && (
        <>
        {rankKeys.length > 0 ? (
          <>
            <div className="flex flex-wrap items-end gap-3">
              <SearchableSelect
                label="ranking key"
                value={rankKey}
                onChange={setRankKey}
                options={rankKeys.map((key) => ({ value: key, label: key }))}
              />
              <label className="flex flex-col gap-1 text-xs">
                direction
                <select
                  value={rankDesc ? "desc" : "asc"}
                  onChange={(event) =>
                    setRankDesc(event.target.value === "desc")
                  }
                  className="w-32 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                >
                  <option value="desc">descending</option>
                  <option value="asc">ascending</option>
                </select>
              </label>
            </div>
            <div className="mt-3 max-h-64 overflow-auto rounded-lg border border-[var(--color-border)]">
              <table className="w-full border-collapse text-xs">
                <thead className="sticky top-0 bg-[var(--color-muted)]">
                  <tr>
                    {["Rank", "SMILES", "Kept", rankKey].map((header) => (
                      <th
                        key={header}
                        scope="col"
                        className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]"
                      >
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rankedRows.map((row, position) => (
                    <tr
                      key={row.smiles}
                      className={`border-t border-[var(--color-border)] ${
                        row.kept
                          ? "bg-[var(--color-card)]"
                          : "bg-[var(--color-card)] opacity-60"
                      }`}
                    >
                      <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                        {position + 1}
                      </td>
                      <td className="px-3 py-1.5 font-mono text-[11px] text-[var(--color-foreground)]">
                        {row.smiles}
                      </td>
                      <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                        {row.kept ? "kept" : "filtered"}
                      </td>
                      <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                        {formatValue(row.score)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              The ranked table orders the REAL values — the objective
              score the evolution assigned (the optimize lane) or the
              property the descriptor engine computed (the sample lane);
              unscored rows sink to the bottom, stated, never invented.
            </p>
          </>
        ) : (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            The Rank stage needs the descriptor frame (or the
            optimization&apos;s own scores) — run Validate or Generate
            first.
          </p>
        )}
        </>
      )}

      {stage === "visualize" && (
        <>
        {figureError !== null ? <ErrorBanner message={figureError} /> : null}
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs">
            format
            <select
              value={figureFormat}
              onChange={(event) =>
                setFigureFormat(
                  event.target.value as "PNG" | "SVG" | "TIFF" | "JPEG",
                )
              }
              className="w-32 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
            >
              {(["PNG", "SVG", "TIFF", "JPEG"] as const).map((format) => (
                <option key={format} value={format}>
                  {format}
                </option>
              ))}
            </select>
          </label>
          <Button onClick={() => void handleVisualize()} disabled={figureBusy}>
            {figureBusy ? "rendering…" : "Register figures"}
          </Button>
          <span className="text-xs text-[var(--color-muted-foreground)]">
            POST /api/v1/artifacts/figure — the four-format export
            stack; the prior lane needs a trained prior&apos;s loss curve
            (≥ 2 epochs), the profile lane needs ≥ 2 scored molecules
          </span>
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {lossFigure !== null ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Prior loss curve</CardTitle>
                <CardDescription>
                  {lossFigure.filename} · {lossFigure.size_bytes} B ·{" "}
                  {lossFigure.sha256.slice(0, 16)}…
                </CardDescription>
              </CardHeader>
              <CardContent>
                {/* part23 §5.2 — the SAME losses the artifact drew, as a
                    REAL inline curve (the download stays alongside; the
                    chart is no longer artifact-only) */}
                {priorLossPoints.length >= 2 ? (
                  <div className="mb-3">
                    <LossCurveChart points={priorLossPoints} />
                    <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                      the prior publishes one train loss per epoch — no
                      validation split exists on this lane, so the
                      validation trace stays honestly empty
                    </p>
                  </div>
                ) : null}
                <div className="flex items-center gap-3">
                  <Button size="sm" variant="outline" onClick={() => void handleLossDownload()}>
                    <ArrowDownToLine aria-hidden className="mr-1 h-3 w-3" />
                    Download
                  </Button>
                  {lossDigest !== null ? (
                    <span className="text-[11px] text-[var(--color-muted-foreground)]">
                      {lossDigest}
                    </span>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ) : null}
          {rankFigure !== null ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Ranked score profile
                </CardTitle>
                <CardDescription>
                  {rankFigure.filename} · {rankFigure.size_bytes} B ·{" "}
                  {rankFigure.sha256.slice(0, 16)}…
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-3">
                  <Button size="sm" variant="outline" onClick={() => void handleRankDownload()}>
                    <ArrowDownToLine aria-hidden className="mr-1 h-3 w-3" />
                    Download
                  </Button>
                  {rankDigest !== null ? (
                    <span className="text-[11px] text-[var(--color-muted-foreground)]">
                      {rankDigest}
                    </span>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ) : null}
        </div>
        {lossFigure === null && rankFigure === null ? (
          <p className="mt-2 text-sm text-[var(--color-muted-foreground)]">
            The figure artifacts register through the export stack — the
            prior lane needs a trained prior (its loss curve), both lanes
            need the ranked table.
          </p>
        ) : null}
        </>
      )}

      {stage === "export" && (
        <>
        {exportError !== null ? <ErrorBanner message={exportError} /> : null}
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs">
            format
            <select
              value={exportFormat}
              onChange={(event) =>
                setExportFormat(
                  event.target.value as
                    | "csv"
                    | "tsv"
                    | "xlsx"
                    | "md"
                    | "json"
                    | "html",
                )
              }
              className="w-32 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
            >
              {(["csv", "tsv", "xlsx", "md", "json", "html"] as const).map(
                (format) => (
                  <option key={format} value={format}>
                    {format}
                  </option>
                ),
              )}
            </select>
          </label>
          <Button onClick={() => void handleExport()} disabled={exportBusy}>
            {exportBusy ? "exporting…" : "Export ranked table"}
          </Button>
          <span className="text-xs text-[var(--color-muted-foreground)]">
            POST /api/v1/visualization/table — {exportRows.length} rows ·
            the backend&apos;s own 5000-row cap mirrored client-side
          </span>
        </div>
        {exportArtifact !== null ? (
          <Card className="mt-3">
            <CardHeader>
              <CardTitle className="text-base">
                {exportArtifact.filename}
              </CardTitle>
              <CardDescription>
                {exportArtifact.size_bytes} B ·{" "}
                {exportArtifact.sha256.slice(0, 16)}… · artifact{" "}
                {exportArtifact.artifact_id}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-3">
                <Button size="sm" variant="outline" onClick={() => void handleExportDownload()}>
                  <ArrowDownToLine aria-hidden className="mr-1 h-3 w-3" />
                  Download
                </Button>
                {exportDigest !== null ? (
                  <span className="text-[11px] text-[var(--color-muted-foreground)]">
                    {exportDigest}
                  </span>
                ) : null}
              </div>
            </CardContent>
          </Card>
        ) : (
          <p className="mt-2 text-sm text-[var(--color-muted-foreground)]">
            The export rides the LAST ranked table — run Rank first; the
            artifact downloads through the token-header lane with digest
            verification.
          </p>
        )}
        </>
      )}
      {/*
       * part23 phase 5.1 — the SELFIES-robustness lane, relocated from
       * the Visualization workspace (de-scoped there with the other
       * workflow-specific figures).  The representation's own validity
       * experiment belongs HERE, beside the representation switch that
       * rides the prior/GA lanes: the engine corrupts SELFIES symbols
       * vs SMILES characters at increasing levels and measures how
       * often the string still parses — the empirical demonstration of
       * why the generative lanes over SELFIES need no validity filter.
       */}
      {stage === "selfies-robustness" && (
      <>
        <SelfiesCodecPanel />
        <section className="mt-12">
        <div className="flex flex-wrap items-baseline gap-2 border-t border-[var(--color-border)] pt-6">
          <span className="text-xs text-[var(--color-muted-foreground)]">
            VIZ-3&apos;s chem lane (kind selfies-robustness) over a
            registered dataset&apos;s own SMILES column · POST
            /api/v1/visualization/chem
          </span>
        </div>

        <Card className="mt-3">
          <CardHeader>
            <CardTitle className="text-base">
              The SELFIES vs SMILES robustness experiment
            </CardTitle>
            <CardDescription>
              The REAL selfies_robustness_experiment over the picked
              dataset&apos;s SMILES column (the route&apos;s own 256-row
              slice, the experiment&apos;s own seeded 64-molecule sample):
              for every corruption level k, k random SELFIES symbols vs k
              random SMILES characters are replaced and the fraction that
              still parses is measured — the SELFIES curve stays flat
              near 100% (the grammar clamps every mutation to a legal
              structure), the SMILES curve collapses.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                dataset
                <select
                  value={selfiesDatasetId}
                  onChange={(event) => {
                    setSelfiesDatasetId(event.target.value);
                    setSelfiesSmilesColumn("");
                  }}
                  aria-label={validateStrings.selfiesDatasetAria}
                  className="mt-1 block w-52 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
                >
                  <option value="">— pick a registered dataset —</option>
                  {datasets.map((entry) => (
                    <option key={entry.dataset_id} value={entry.dataset_id}>
                      {entry.name || entry.dataset_id}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                smiles column
                <select
                  value={selfiesSmilesColumn}
                  onChange={(event) =>
                    setSelfiesSmilesColumn(event.target.value)
                  }
                  aria-label={validateStrings.selfiesSmilesColumnAria}
                  className="mt-1 block w-44 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
                >
                  <option value="">— the dataset&apos;s SMILES column —</option>
                  {(datasets.find(
                    (entry) => entry.dataset_id === selfiesDatasetId,
                  )?.columns ?? []).map((column) => (
                    <option key={column} value={column}>
                      {column}
                    </option>
                  ))}
                </select>
              </label>
              {/* part23 Stage D §6.3 — the figure dpi rides the shared
                  SuggestedValueInput (the figure route's own
                  ChemFigureRequest bounds: dpi ge=72 le=300) */}
              <SuggestedValueInput
                label="Figure dpi"
                explanation="The rendered figure's raster resolution — 150 is the route's own default."
                value={selfiesDpi}
                onChange={(value) => {
                  if (value !== null) {
                    setSelfiesDpi(value);
                  }
                }}
                suggestions={[72, 150, 300]}
                min={72}
                max={300}
                integer
                step={10}
                defaultValue={150}
              />
              <div className="flex items-end gap-1">
                {(["PNG", "SVG", "TIFF", "JPEG"] as const).map((format) => (
                  <Button
                    key={format}
                    size="sm"
                    variant={selfiesFormat === format ? "default" : "outline"}
                    onClick={() => setSelfiesFormat(format)}
                  >
                    {format}
                  </Button>
                ))}
              </div>
              <Button
                onClick={() => void handleSelfiesRobustness()}
                disabled={selfiesBusy || selfiesDatasetId === ""}
              >
                {selfiesBusy ? "running…" : "Run the robustness experiment"}
              </Button>
            </div>
            {selfiesError !== null ? (
              <div className="mt-2">
                <ErrorBanner message={selfiesError} />
              </div>
            ) : null}
            {selfiesResult !== null ? (
              <div className="mt-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  {selfiesResult.kind} — dataset {selfiesResult.dataset_id}
                  {selfiesResult.pool_size !== null
                    ? ` · pool ${selfiesResult.pool_size} molecules`
                    : ""}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void handleSelfiesDownload()}
                  >
                    <ArrowDownToLine aria-hidden className="mr-1 h-3 w-3" />
                    Download
                  </Button>
                  <span className="text-[11px] text-[var(--color-muted-foreground)]">
                    {selfiesResult.artifact.filename} ·{" "}
                    {selfiesResult.artifact.size_bytes} B · sha256{" "}
                    {selfiesResult.artifact.sha256.slice(0, 16)}…
                  </span>
                  {selfiesDigest !== null ? (
                    <span className="text-[11px] text-[var(--color-muted-foreground)]">
                      {selfiesDigest}
                    </span>
                  ) : null}
                </div>
                <p className="mt-2 text-[11px] text-[var(--color-muted-foreground)]">
                  the response carries no plottable arrays (the engine
                  renders the two validity curves server-side) — the
                  digest-verified artifact is the figure; the pool is the
                  dataset&apos;s own SMILES column the route sliced, never
                  a client-side re-computation
                </p>
              </div>
            ) : null}
          </CardContent>
        </Card>
        </section>
      </>
      )}

      {/*
       * The feature-space generative lanes — part18 §5.6's GAN and
       * diffusion cards, integrated HERE in Generative AI per the spec
       * (never the supervised model registry).  FEATURE-space, not
       * molecules: the cards say so, the responses say so, and the
       * SMILES lanes above own molecular generation.
       */}
      {stage === "feature-generative" && (
      <section className="mt-12">
        <div className="flex flex-wrap items-baseline gap-2 border-t border-[var(--color-border)] pt-6">
          <span className="text-xs text-[var(--color-muted-foreground)]">
            FEATURE-space generative models over the SELECTED
            dataset&apos;s feature matrix — synthetic feature ROWS, never
            molecules (the SMILES lanes own those)
          </span>
        </div>

        <Card className="mt-3">
          <CardHeader>
            <CardTitle className="text-base">Feature-space GAN</CardTitle>
            <CardDescription>
              the adversarial pair (generator vs discriminator, alternating
              BCE updates) trained on the SELECTED dataset — then sample
              synthetic feature rows with the honest parity report
            </CardDescription>
          </CardHeader>
          <CardContent>
            {/* part23 Stage D §6.3 — the GAN's knobs ride the shared
                SuggestedValueInput (bounds = GanTrainRequest /
                GanSampleRequest's own: latent_dim ge=1 le=128, epochs
                ge=1 le=2000, n ge=1 le=500, seed ge=0 le=2^31-1).
                The epochs knob is SHARED with the diffusion card —
                one state, two views of the same budget. */}
            <div className="flex flex-wrap items-end gap-3">
              <SuggestedValueInput
                label="GAN latent dim"
                explanation="The generator's noise-vector width — the compression bottleneck the synthetic rows are decoded from."
                value={fsmLatentDim}
                onChange={(value) => {
                  if (value !== null) {
                    setFsmLatentDim(value);
                  }
                }}
                suggestions={[4, 8, 16, 32, 64]}
                min={1}
                max={128}
                integer
                defaultValue={8}
              />
              <SuggestedValueInput
                label="GAN epochs"
                explanation="Adversarial training rounds — the g_loss line reports when the pair has equilibrated."
                value={fsmEpochs}
                onChange={(value) => {
                  if (value !== null) {
                    setFsmEpochs(value);
                  }
                }}
                suggestions={[40, 100, 200, 500]}
                min={1}
                max={2000}
                integer
                step={10}
                defaultValue={40}
              />
              <SuggestedValueInput
                label="GAN sample n"
                explanation="Synthetic feature rows to draw from the trained generator."
                value={fsmSampleN}
                onChange={(value) => {
                  if (value !== null) {
                    setFsmSampleN(value);
                  }
                }}
                suggestions={[16, 24, 50, 100]}
                min={1}
                max={500}
                integer
                defaultValue={24}
              />
              <SuggestedValueInput
                label="GAN sample seed"
                explanation="The sampler's RNG seed — fixing it reproduces the exact synthetic rows."
                value={fsmSampleSeed}
                onChange={(value) => {
                  if (value !== null) {
                    setFsmSampleSeed(value);
                  }
                }}
                suggestions={[0, 42, 123, 2024]}
                min={0}
                max={2147483647}
                integer
                defaultValue={0}
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button
                size="sm"
                disabled={ganBusy || selectedDatasetId === null}
                onClick={() => void handleGanTrain()}
              >
                {ganBusy ? "Training…" : "Train the feature GAN"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={ganPrior === null || ganSampleBusy}
                onClick={() => void handleGanSample()}
              >
                {ganSampleBusy ? "Sampling…" : "Sample rows"}
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {selectedDatasetId !== null
                  ? `dataset ${selectedDatasetId}`
                  : "select a dataset in the prior lane above"}
              </span>
            </div>
            {ganError !== null ? (
              <div className="mt-3"><ErrorBanner message={ganError} /></div>
            ) : null}
            {ganJobId !== null ? (
              <div className="mt-3">
                <JobRunCard
                  jobId={ganJobId}
                  resultLabel="the trained feature GAN view"
                  onResult={handleGanTrainResult}
                />
              </div>
            ) : null}
            {ganPrior !== null ? (
              <div className="mt-3 rounded-lg border border-[var(--color-border)] p-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  prior {ganPrior.priorId} · {ganPrior.nEpochs} epochs · final
                  g_loss {ganPrior.finalLoss?.toFixed(4) ?? "—"} · trained on{" "}
                  {ganPrior.nTrainRows} rows · molecular:{" "}
                  {ganPrior.molecular ? "yes" : "no — feature-space"}
                </p>
              </div>
            ) : null}
            {ganSampleResult !== null ? <FeatureSampleCard result={ganSampleResult} /> : null}
          </CardContent>
        </Card>

        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="text-base">Feature-space diffusion (DDPM)</CardTitle>
            <CardDescription>
              the denoising diffusion: a linear beta schedule, the
              noise-prediction objective, and the full reverse chain from
              pure Gaussian noise to synthetic feature rows
            </CardDescription>
          </CardHeader>
          <CardContent>
            {/* part23 Stage D §6.3 — the diffusion knobs ride the shared
                SuggestedValueInput (bounds = DiffusionTrainRequest's
                own: timesteps ge=2 le=1000, epochs ge=1 le=2000); the
                epochs state is the SAME one the GAN card shows */}
            <div className="flex flex-wrap items-end gap-3">
              <SuggestedValueInput
                label="Diffusion timesteps"
                explanation="The linear beta schedule's length — more timesteps refine the reverse chain into finer denoising steps."
                value={fsmTimesteps}
                onChange={(value) => {
                  if (value !== null) {
                    setFsmTimesteps(value);
                  }
                }}
                suggestions={[50, 100, 200, 500, 1000]}
                min={2}
                max={1000}
                integer
                step={10}
                defaultValue={50}
              />
              <SuggestedValueInput
                label="Diffusion epochs"
                explanation="Noise-prediction training rounds — the final noise-MSE reports the fit."
                value={fsmEpochs}
                onChange={(value) => {
                  if (value !== null) {
                    setFsmEpochs(value);
                  }
                }}
                suggestions={[40, 100, 200, 500]}
                min={1}
                max={2000}
                integer
                step={10}
                defaultValue={40}
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button
                size="sm"
                disabled={diffusionBusy || selectedDatasetId === null}
                onClick={() => void handleDiffusionTrain()}
              >
                {diffusionBusy ? "Training…" : "Train the diffusion model"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={diffusionPrior === null || diffusionSampleBusy}
                onClick={() => void handleDiffusionSample()}
              >
                {diffusionSampleBusy ? "Sampling…" : "Run the reverse chain"}
              </Button>
            </div>
            {diffusionError !== null ? (
              <div className="mt-3"><ErrorBanner message={diffusionError} /></div>
            ) : null}
            {diffusionJobId !== null ? (
              <div className="mt-3">
                <JobRunCard
                  jobId={diffusionJobId}
                  resultLabel="the trained feature diffusion view"
                  onResult={handleDiffusionTrainResult}
                />
              </div>
            ) : null}
            {diffusionPrior !== null ? (
              <div className="mt-3 rounded-lg border border-[var(--color-border)] p-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  prior {diffusionPrior.priorId} · {diffusionPrior.nEpochs}{" "}
                  epochs · final noise-MSE{" "}
                  {diffusionPrior.finalLoss?.toFixed(4) ?? "—"} · trained on{" "}
                  {diffusionPrior.nTrainRows} rows · molecular:{" "}
                  {diffusionPrior.molecular ? "yes" : "no — feature-space"}
                </p>
              </div>
            ) : null}
            {diffusionSampleResult !== null ? (
              <FeatureSampleCard result={diffusionSampleResult} />
            ) : null}
            <p className="mt-3 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              Both lanes ride `POST /api/v1/generative/gan/*` and
              `POST /api/v1/generative/diffusion/*` — the priors register
              in the session prior store like the SMILES RNN prior.
              FEATURE-space, stated everywhere: these models generate
              synthetic feature ROWS with a distributional parity report
              — never molecules (the RNN prior / genetic optimiser / MCTS
              lanes above own molecular generation), and never
              experimentally validated data.
            </p>
          </CardContent>
        </Card>
      </section>
      )}
    </WorkflowShell>
  );
}



/** The feature-sample card: rows count + the honest parity report. */
function FeatureSampleCard({ result }: { result: FeatureSampleResponse }) {
  const { t } = useTranslation();
  const meanMax = result.quality.meanDelta.length
    ? Math.max(...result.quality.meanDelta.map((v) => Math.abs(v)))
    : Number.NaN;
  return (
    <div className="mt-3 rounded-lg border border-[var(--color-border)] p-3">
      <p className="text-xs text-[var(--color-muted-foreground)]">
        {result.nSampled} synthetic rows · {result.quality.nRef} reference
        rows · max |mean delta|{" "}
        {Number.isFinite(meanMax) ? meanMax.toFixed(3) : "—"} · corr L1{" "}
        {Number.isFinite(result.quality.corrL1)
          ? result.quality.corrL1.toFixed(3)
          : "—"}
      </p>
      <div className="mt-2 overflow-hidden rounded-lg border border-[var(--color-border)]">
        <div className="max-h-48 overflow-auto">
          <table className="w-full border-collapse text-[11px]">
            <thead className="sticky top-0 bg-[var(--color-muted)]">
              <tr>
                <th scope="col" className="whitespace-nowrap px-3 py-1.5 text-left font-semibold text-[var(--color-foreground)]">row</th>
                {(result.rows[0] ?? []).map((_, j) => (
                  <th key={j} scope="col" className="whitespace-nowrap px-3 py-1.5 text-left font-semibold text-[var(--color-foreground)]">
                    f{j + 1}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.rows.slice(0, 10).map((row, i) => (
                <tr key={i} className="border-t border-[var(--color-border)] bg-[var(--color-card)]">
                  <td className="whitespace-nowrap px-3 py-1 text-[var(--color-muted-foreground)]">{i}</td>
                  {row.map((v, j) => (
                    <td key={j} className="whitespace-nowrap px-3 py-1 text-[var(--color-muted-foreground)]">
                      {v.toFixed(3)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
        {result.note}
      </p>
      {/* part25 Phase 8 — the workflow's own artifacts under the
          workflow (the ownership rule: this card, not the generic
          Visualization, owns the generative-tagged outputs) */}
      <WorkflowArtifactsCard workflow="generative" title={t.generativeGenerate.artifactsCardTitle} />
    </div>
  );
}
