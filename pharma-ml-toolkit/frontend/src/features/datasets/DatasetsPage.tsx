import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownToLine,
  Beaker,
  FileText,
  FlaskConical,
  Fingerprint,
  Layers,
  Trash2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  BulkActionBar,
  type BulkPreviewData,
  type BulkResults,
} from "@/components/datasets/BulkActionBar";
import { DescriptorCatalogPanel } from "./DescriptorCatalogPanel";
import { SarPanel } from "./SarPanel";
import { ScaffoldNetworkPanel } from "./ScaffoldNetworkPanel";
import { SimilarityPanel } from "./SimilarityPanel";
import { SimilarityMatrixPanel } from "./SimilarityMatrixPanel";
import { ActiveLearningPanel } from "./ActiveLearningPanel";
import { DatasetTableUtilitiesLane } from "./DatasetTableUtilitiesLane";
import { MultitaskPanel } from "./MultitaskPanel";
import { ConnectorsPanel } from "./ConnectorsPanel";
import { TransferPanel } from "./TransferPanel";
import { HeatmapMatrixExplorer } from "@/features/visualization/HeatmapMatrixExplorer";
import { DatasetTableToolsPanel } from "./DatasetTableToolsPanel";
import { LegacyDatasetUtilitiesPanel } from "./LegacyDatasetUtilitiesPanel";
import { TableToolsPanel } from "./TableToolsPanel";
import { StructureConverterPanel } from "./StructureConverterPanel";
import { DemoDataSection } from "@/components/demo/DemoDataSection";
import {
  WorkflowShell,
  type WorkflowStageDef,
} from "@/components/workflow/WorkflowShell";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";
import { SuggestedValueInput } from "@/components/inputs/SuggestedValueInput";
import { DataQualityCard } from "@/components/quality/DataQualityCard";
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
import { PlotlyFigure, type PlotTrace } from "@/components/charts/PlotlyFigure";
import { ImageLabMatrixPanel } from "@/features/visualization/ImageLabMatrixPanel";
import { SimilarityBenchmarkPanel } from "@/features/datasets/SimilarityBenchmarkPanel";
import {
  chemistryApi,
  CHEMISTRY_MAX_SMILES,
  type CatalogApplySelection,
  type DescriptorFrame,
  FEATURE_FRAME_FAMILIES,
  type FeatureFrameEstimate,
  type FeatureFrameFamily,
  type FeatureFrameReport,
  type FingerprintMatrix,
  type FramesFeaturization,
  type FramesRegisterReport,
  type SelectedCatalogEntry,
  type StandardizeOp,
  type StandardizeRejectedRow,
  type StandardizeReport,
  parseDescriptorFrame,
  parseFeatureFrameReport,
  parseFingerprintMatrix,
  parseFramesRegisterReport,
  parseStandardizeReport,
} from "@/services/chemistry/client";
import {
  datasetsApi,
  type ColumnValues,
  type DatasetSplitResponse,
  type DatasetView,
  type EndpointPrepareSyncResponse,
  type FramePreview,
  type SplitStrategy,
} from "@/services/datasets/client";
import {
  artifactsApi,
  type ArtifactView,
} from "@/services/artifacts/client";
import { saveDownloadedBlob } from "@/services/artifacts/download";
import {
  assertChemFigureBounds,
  vizApi,
  type ChemFigureOptions,
  type ChemFigureResponse,
} from "@/services/visualization/client";
import { api } from "@/services/api/client";
import {
  countedNoun,
  fmt,
  fmt2,
  fmt3,
  fmtN,
  useTranslation,
} from "@/services/i18n";
import type { WorkspaceId } from "@/app/workspaces";
import type { components } from "@/types/api.d";

/**
 * The Datasets workspace — part11 §11.1's complete sequential workflow:
 *
 * Import → Inspect → Validate → Clean/Standardize → Select Columns →
 * Descriptor/Fingerprint Generation → Feature Selection →
 * Split/Leakage Audit → Visualize → Export
 *
 * Every control below executes the REAL backend through the typed
 * service layer (no fabricated data, no disabled pretend buttons):
 * the upload rides the multipart lane through the real reader; the
 * preview/profile/split/chemistry lanes run the backend's own
 * engines; the export registers a real artifact and downloads it
 * through the token-header lane with digest verification.
 */

type StatRequest = components["schemas"]["StatRequest"];
type ArtifactTableRequest = components["schemas"]["ArtifactTableRequest"];
// part23 §2.1 — the rows-based table-export service's own request DTO
// (`POST /api/v1/visualization/table`; the generated types are the one
// DTO source — no hand duplicate)
type VisualizationTableRequest = components["schemas"]["VisualizationTableRequest"];

/** The register lane's featurization modes (DS-3's two + the R433
 * playground-parity feature-frame mode over the 20-family engine). */
type RegisterFeaturization = FramesFeaturization | "feature-frame";

/** `POST /api/v1/visualization/stat` — the stat + figure answer. */
interface StatResponse {
  readonly kind: string;
  readonly n_points: number;
  readonly stats: Readonly<Record<string, unknown>>;
  readonly artifact: ArtifactView | null;
}

/**
 * part23 §5.1 — pull a finite-number array out of the stat answer's
 * own stats dict (the histogram kind's `centers` / `counts` bins —
 * exactly the bars the backend figure drew), or null when the key is
 * absent or malformed (never a fabricated bar).
 */
function statsNumberArray(
  stats: Readonly<Record<string, unknown>>,
  key: string,
): readonly number[] | null {
  const raw = stats[key];
  if (!Array.isArray(raw) || raw.length === 0) {
    return null;
  }
  const values: number[] = [];
  for (const entry of raw) {
    if (typeof entry !== "number" || !Number.isFinite(entry)) {
      return null;
    }
    values.push(entry);
  }
  return values;
}

const ACCEPTED_SUFFIXES = ".csv,.tsv,.txt,.xlsx,.xls,.xlsm,.sdf,.mol,.smi,.gz";

/**
 * part23 §2.1 — the fingerprint nBits bounds the API itself enforces
 * (`chemistry.py`'s `gt=32, le=16384`), mirrored client-side so the
 * widened custom entry fails honestly BEFORE any request is sent.
 */
const NBITS_MIN = 33;
const NBITS_MAX = 16384;

/**
 * part23 §2.1 — the rows-based table-export route's own row cap
 * (`visualization.py`'s `_MAX_ROWS`), mirrored so an oversized frame
 * is refused with both numbers named, never silently truncated.
 */
const TABLE_EXPORT_MAX_ROWS = 5000;

/** part23 §2.1 — the fingerprint kinds' own display labels. */
const FP_KIND_LABELS: Readonly<
  Record<"morgan" | "rdkit" | "atom_pair" | "avalon", string>
> = {
  morgan: "Morgan",
  rdkit: "RDKit topological",
  atom_pair: "Atom pair",
  avalon: "Avalon",
};

/**
 * part23 §5.1 — the missing-value chart's bar cap: the worst 12
 * columns with missing cells (the bound is stated beside the chart
 * whenever it clips — the bounded view never masquerades as the
 * whole frame, §17.3).
 */
const MISSING_CHART_MAX_COLUMNS = 12;

/**
 * part23 §2.1 — the missing-value statistics over the previewed rows.
 * part23 §5.1 widens `missingColumns` to every column that carries at
 * least one missing cell (worst first) so the inline chart can draw
 * one bar per column; the chip strip keeps its own 8-column cap.
 */
interface DescriptorMissingStats {
  readonly totalNulls: number;
  readonly columnsWithMissing: number;
  readonly missingColumns: readonly { readonly name: string; readonly count: number }[];
}

/**
 * part23 §2.1 — the descriptor frame's missing-value statistics over
 * the previewed rows: total null cells, the columns-with-missing
 * count, and every column that carries missing values (name + count,
 * worst first). A null cell is the frame's NaN (the payload carries
 * it as null); both spellings count, never silently.
 */
function descriptorMissingStats(frame: DescriptorFrame): DescriptorMissingStats {
  const isNull = (cell: unknown): boolean =>
    cell === null ||
    cell === undefined ||
    (typeof cell === "number" && Number.isNaN(cell));
  const perColumn: number[] = frame.columns.map(() => 0);
  let totalNulls = 0;
  for (const row of frame.rows) {
    for (const [j] of frame.columns.entries()) {
      if (isNull(row[j])) {
        totalNulls += 1;
        perColumn[j] = (perColumn[j] ?? 0) + 1;
      }
    }
  }
  const missingColumns = frame.columns
    .map((name, j) => ({ name, count: perColumn[j] ?? 0 }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return {
    totalNulls,
    columnsWithMissing: perColumn.filter((count) => count > 0).length,
    missingColumns,
  };
}

/**
 * part23 §2.1 — the computed descriptor frame as table-export rows:
 * the payload's own column names as keys (the SMILES rides column 0);
 * NaN cells serialize as null, exactly what the backend sent.
 */
function descriptorExportRows(
  frame: DescriptorFrame,
): Record<string, unknown>[] {
  return frame.rows.map((row) => {
    const record: Record<string, unknown> = {};
    for (const [j, name] of frame.columns.entries()) {
      record[name] = row[j] ?? null;
    }
    return record;
  });
}

/**
 * part23 §2.1 — the computed fingerprint matrix as table-export rows:
 * each matrix row keyed back to its ORIGINAL input position (the
 * invalid set's complement, the same accounting the rejected table
 * shows) with the bits as `bit_0..bit_{n-1}` columns.
 */
function fingerprintExportRows(
  matrix: FingerprintMatrix,
): Record<string, unknown>[] {
  const invalid = new Set(matrix.invalid_indices);
  let nextOriginal = 0;
  const rows: Record<string, unknown>[] = [];
  for (const bits of matrix.matrix) {
    while (invalid.has(nextOriginal)) {
      nextOriginal += 1;
    }
    const record: Record<string, unknown> = { row: nextOriginal };
    nextOriginal += 1;
    for (const [j, value] of bits.entries()) {
      record[`bit_${j}`] = value;
    }
    rows.push(record);
  }
  return rows;
}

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
  // (part27 Phase 6, flight 13) the prefix rides the live locale; the
  // message itself stays the machine error string, verbatim
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      className="rounded-md border border-[var(--color-destructive)] bg-[var(--color-destructive)]/10 px-3 py-2 text-sm text-[var(--color-foreground)]"
    >
      <span className="font-medium">{t.datasetsImport.requestFailedPrefix}</span>{" "}
      <span className="text-[var(--color-muted-foreground)]">{message}</span>
    </div>
  );
}

/**
 * part23 §2.1 — the honest rejected-rows table (the register lane's
 * own row/input/reason contract, extracted as the one shared
 * implementation): bounded (max-h + overflow), sticky header, nothing
 * rendered for an empty list.
 */
function RejectedRowsTable({
  rejected,
}: {
  rejected: readonly StandardizeRejectedRow[];
}) {
  if (rejected.length === 0) {
    return null;
  }
  return (
    <div className="mt-2 overflow-hidden rounded-md border border-[var(--color-border)]">
      <div className="max-h-48 overflow-auto">
        <table className="w-full border-collapse text-[11px]">
          <thead className="sticky top-0 bg-[var(--color-muted)]">
            <tr>
              <th scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold">row</th>
              <th scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold">input</th>
              <th scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold">reason</th>
            </tr>
          </thead>
          <tbody>
            {rejected.map((entry) => (
              <tr key={entry.row} className="border-t border-[var(--color-border)]">
                <td className="px-2 py-1 text-[var(--color-muted-foreground)]">{entry.row}</td>
                <td className="px-2 py-1 text-[var(--color-muted-foreground)]">{entry.input}</td>
                <td className="px-2 py-1 text-[var(--color-muted-foreground)]">{entry.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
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
  // (part27 Phase 6, flight 13) the card's chrome rides the live
  // locale — the tracking line, the cancel action, the progress
  // template and the queued fallback — while every VALUE stays
  // machine: the state, the operation, the progress number and the
  // backend stage word render verbatim
  const { t } = useTranslation();
  const strings = t.datasetsImport;
  const { snapshot, cancel } = useJob(jobId);
  const relayedJobId = useRef<string | null>(null);
  const [relayError, setRelayError] = useState<string | null>(null);
  const view = snapshot?.view ?? null;

  useEffect(() => {
    if (
      view !== null &&
      view.state === "COMPLETED" &&
      view.result_ready &&
      relayedJobId.current !== jobId
    ) {
      relayedJobId.current = jobId;
      setRelayError(null);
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
          <Button size="sm" variant="outline" onClick={() => void cancel()}>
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

/** The bounded preview table (§17.3: paginated, type-aware cells). */
function PreviewTable({ preview }: { preview: FramePreview }) {
  // (part27 Phase 6, flight 13) the footer note rides the live
  // locale with the machine row counts carried through the
  // positional template; the columns, dtypes and cells stay machine
  const { t } = useTranslation();
  return (
    <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
      <div className="max-h-96 overflow-auto">
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 bg-[var(--color-muted)]">
            <tr>
              {preview.columns.map((column) => (
                <th
                  key={column}
                  scope="col"
                  className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]"
                  title={preview.dtypes[column] ?? ""}
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {preview.rows.map((row, i) => (
              <tr
                key={i}
                className="border-t border-[var(--color-border)] bg-[var(--color-card)]"
              >
                {row.map((cell, j) => (
                  <td
                    key={j}
                    className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]"
                  >
                    {cell === null || cell === undefined
                      ? "—"
                      : typeof cell === "number"
                        ? Number.isInteger(cell)
                          ? String(cell)
                          : cell.toFixed(4)
                        : String(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-[11px] text-[var(--color-muted-foreground)]">
        {fmt2(t.datasetsImport.previewNoteTemplate, String(preview.returned), String(preview.n_rows))}
      </p>
    </div>
  );
}

/** part27 Phase 5 (r456) — the Datasets page's stage registry,
 *  mirroring the trued definitions.ts block: the eight §11.1 stages
 *  in the shipped order. The r442 draft registry carried NINE stages
 *  with a standalone Feature Selection stage the page folds into its
 *  Clean / Standardize / Select Columns stage (the r444 BACT
 *  precedent — the registry trues to the shipped rail); the labels
 *  are the page's own spellings (the registry's terse "Clean/
 *  Standardize" and "Descriptor/Fingerprint Generation" follow the
 *  page's task-naming at this truing). */
const DS_STAGES: readonly WorkflowStageDef[] = [
  {
    id: "import",
    label: "Import",
    description:
      "Bring a molecular table in from CSV/TSV/Excel or reference a registered dataset.",
  },
  {
    id: "inspect",
    label: "Inspect",
    description:
      "Profile the table before any science — types, missing values, duplicates.",
  },
  {
    id: "validate",
    label: "Validate",
    description:
      "Run the validation rules — structures that parse, properties in plausible ranges.",
  },
  {
    id: "clean",
    label: "Clean / Standardize / Select Columns",
    description:
      "Chemically-aware cleaning, standardization, and the column selection that trims to the informative few.",
  },
  {
    id: "descriptor-generation",
    label: "Descriptor / Fingerprint Generation",
    description:
      "The backend's own featurization engine — descriptors and fingerprints over the standardized structures.",
  },
  {
    id: "split-leakage-audit",
    label: "Split / Leakage Audit",
    description:
      "Carve train/validation/test splits and audit for the leakage that would flatter a model.",
  },
  {
    id: "visualize",
    label: "Visualize",
    description:
      "The dataset's own distribution and property plots — the workflow-owned view.",
  },
  {
    id: "export",
    label: "Export",
    description:
      "Write the dataset, its features, and its audit trail to portable formats.",
  },
];

type DsStageId = "overview" | (typeof DS_STAGES)[number]["id"];

/** The global search's exact-section request (part27 Phase 5,
 *  r443; extended to this workspace at r456): { stageId, nonce }
 *  or null — the App forwards the routing pair for the
 *  shell-migrated workflows and the page consumes it once. */
export interface DsStageRequest {
  readonly stageId: string | null;
  readonly nonce: number;
}

export interface DatasetsPageProps {
  /**
   * The DS-3 "continue in Machine Learning" lane: the shell's own
   * workspace switcher, passed down so the featurized dataset's
   * report card can hand the workflow over to the ML stage.
   */
  readonly onNavigate?: (id: WorkspaceId) => void;
  /** The pending search request (null when none is pending). */
  readonly stageRequest?: DsStageRequest | null;
  /** Called exactly once per consumed request, so App can clear it. */
  readonly onStageRequestConsumed?: () => void;
}

export function DatasetsPage({
  onNavigate,
  stageRequest = null,
  onStageRequestConsumed,
}: DatasetsPageProps) {
  // (part27 Phase 6, flight 13 — the Datasets page-body's first
  // lane) the Import stage + the shared upload-flow machinery ride
  // the live locale; every machine VALUE (the accept suffixes, the
  // job states, the operations, the progress numbers, the row
  // counts) stays machine. (flight 14) the Inspect/registry lane
  // rides its own ``datasetsInspect`` branch the same way. (r537 —
  // the thirty-rounds firing continuing) the Validate stage rides its
  // own ``datasetsValidate`` branch: the profile action, the pre-run
  // empty state, and the stage-local ProfileVariables table's
  // headers localize while the profile_frame vocabulary, the stats
  // numbers and the backend column names stay machine. (r538) the
  // Clean stage body rides ``datasetsClean``: the need-dataset
  // pointer, the Standardize and Prepare-endpoint workbenches' titles,
  // labels, checkboxes, buttons and notes localize while the report
  // lines, the unit/aggregate vocabulary and the column names stay
  // machine. (r539) the r444-folded feature-selection prose (the three
  // loader-policy chip titles + the load_dataset policy paragraph)
  // rides ``datasetsFeatureSelection`` — still mounted inside the
  // clean stage, its prose localized, the page not restructured.
  // (r591 — the thirty-rounds firing's closing lane) the
  // descriptor-generation stage's two surviving SuggestedValueInput
  // label residuals ride the SAME ``datasetsDescriptorGeneration``
  // branch the stage already owns: the fingerprint card's Morgan
  // radius pair and Fingerprint bits pair (the label with its
  // schema-anchored §6.4 explanation — the hillLabel/hillExplanation
  // house pattern), while every VALUE stays machine (the Morgan
  // engine token, the ECFP4 convention, the kind option tokens, the
  // suggestion numbers, and the route's own bounds).
  const { locale, t } = useTranslation();
  const strings = t.datasetsImport;
  const inspectStrings = t.datasetsInspect;
  const validateStrings = t.datasetsValidate;
  const cleanStrings = t.datasetsClean;
  const featureSelectionStrings = t.datasetsFeatureSelection;
  const descriptorStrings = t.datasetsDescriptorGeneration;
  const splitStrings = t.datasetsSplitLeakageAudit;
  const vizStrings = t.datasetsVisualize;
  const exportStrings = t.datasetsExport;
  // part27 Phase 5 (r456) — the shell stage state: "overview" is the
  // shell's own first stage; the eight §11.1 lanes follow in rail order.
  const [stage, setStage] = useState<DsStageId>("overview");

  // part27 Phase 5 (r456) — the global subsection search's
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
      requested !== null && DS_STAGES.some((s) => s.id === requested);
    setStage(known ? (requested as DsStageId) : "overview");
    onStageRequestConsumed?.();
  }, [stageRequest]);

  // stage 1-2: registry + selection
  const [datasets, setDatasets] = useState<readonly DatasetView[]>([]);
  const [registryError, setRegistryError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<DatasetView | null>(null);
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const [preview, setPreview] = useState<FramePreview | null>(null);
  const [previewLimit, setPreviewLimit] = useState(10);

  // stage 1: the upload lane
  const [file, setFile] = useState<File | null>(null);
  const [target, setTarget] = useState("");
  const [task, setTask] = useState("");
  const [uploadJobId, setUploadJobId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadBusy, setUploadBusy] = useState(false);

  // stage 3: the profile evidence
  const [profile, setProfile] = useState<Readonly<Record<string, unknown>> | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);

  // stage 4: the standardization action (DS-2 — the Clean stage's verb)
  const [stdColumn, setStdColumn] = useState("");
  const [stdTautomer, setStdTautomer] = useState(false);
  const [stdChain, setStdChain] = useState(true);
  const [stdNeutralize, setStdNeutralize] = useState(true);
  const [stdJobId, setStdJobId] = useState<string | null>(null);
  const [stdError, setStdError] = useState<string | null>(null);
  const [stdBusy, setStdBusy] = useState(false);
  const [stdReport, setStdReport] = useState<StandardizeReport | null>(null);
  const [similarityResult, setSimilarityResult] = useState<StageResultPayload | null>(null);

  // stage 4: the endpoint preparation lane (DS-5 — the potency-target
  // verb: IC50/Ki magnitudes -> the log-transformed regression target)
  const [epColumn, setEpColumn] = useState("");
  const [epUnit, setEpUnit] = useState<
    "M" | "mM" | "uM" | "µM" | "nM" | "pM"
  >("nM");
  const [epOutCol, setEpOutCol] = useState("pIC50");
  const [epAggregate, setEpAggregate] = useState<
    "median" | "mean" | "first" | "keep"
  >("median");
  const [epBusy, setEpBusy] = useState(false);
  const [epError, setEpError] = useState<string | null>(null);
  const [epReport, setEpReport] = useState<EndpointPrepareSyncResponse | null>(null);

  // stage 5: chemistry
  const [smilesColumn, setSmilesColumn] = useState("");
  const [column, setColumn] = useState<ColumnValues | null>(null);
  const [columnError, setColumnError] = useState<string | null>(null);
  const [descriptorSet, setDescriptorSet] = useState<"rdkit_all" | "morgan" | "mordred">("morgan");
  // part25 Phase 3 item 18 — the catalog's exact-column selection
  // (rdkit.* ids; applied to the compute lane only for rdkit_all)
  const [catalogColumns, setCatalogColumns] = useState<readonly string[] | null>(null);
  const [fpKind, setFpKind] = useState<"morgan" | "rdkit" | "atom_pair" | "avalon">("morgan");
  // part23 Stage D §6.3 — the fingerprint knobs ride the shared
  // SuggestedValueInput: the bit-width suggestions (512/1024/2048/
  // 4096) are starting points, the field accepts the API's full
  // 33..16384 range (chemistry.py `n_bits: StrictInt = Field(
  // default=2048, gt=32, le=16384)`), and an out-of-range entry
  // disables the actions below — it never rides a request. The
  // Morgan radius is the same story (`radius: StrictInt = Field(
  // default=2, ge=0, le=6)` — radius 2 is the ECFP4 convention).
  const [radius, setRadius] = useState(2);
  const [nBits, setNBits] = useState(2048);
  const [asCounts, setAsCounts] = useState(false);
  const [includeChirality, setIncludeChirality] = useState(false);
  const [chemJobId, setChemJobId] = useState<string | null>(null);
  const [chemError, setChemError] = useState<string | null>(null);
  const [descriptorFrame, setDescriptorFrame] = useState<DescriptorFrame | null>(null);
  const [fpMatrix, setFpMatrix] = useState<FingerprintMatrix | null>(null);

  // part23 §2.1 — the stage-5 source toggle: the pulled dataset column
  // (the historical bridge, unchanged) or direct SMILES input (one per
  // line, empty lines ignored, the engines' own 1-500 cap enforced
  // client-side with an honest error)
  const [smilesSource, setSmilesSource] = useState<"column" | "direct">("column");
  const [directSmiles, setDirectSmiles] = useState("");
  const [directSmilesError, setDirectSmilesError] = useState<string | null>(null);

  // part23 §2.1 — the computed-frame export lane: the last computed
  // descriptor frame / fingerprint matrix registers as a real table
  // artifact through the rows-based table-export service (stage 8's
  // own busy/digest/error pattern mirrored)
  const [computedExportFormat, setComputedExportFormat] = useState<"csv" | "tsv" | "xlsx">("csv");
  const [computedExportBusy, setComputedExportBusy] = useState(false);
  const [computedExportArtifact, setComputedExportArtifact] = useState<ArtifactView | null>(null);
  const [computedExportError, setComputedExportError] = useState<string | null>(null);
  const [computedDigestStatus, setComputedDigestStatus] = useState<string | null>(null);

  // stage 5: the DS-3 register lane (descriptors/fingerprints as a
  // NEW derived dataset — the SMILES→features→model loop closed) +
  // the R433 feature-frame mode (the playground's 20 families over
  // the same derived-registration lane)
  const [regFeaturization, setRegFeaturization] = useState<RegisterFeaturization>("descriptors");
  const [catalogFingerprintSelection, setCatalogFingerprintSelection] =
    useState<readonly CatalogApplySelection[] | null>(null);
  const [ffFamilies, setFfFamilies] = useState<readonly FeatureFrameFamily[]>(["ecfp"]);
  // The 3D shape family exposes the backend ETKDG conformer count (1–10).
  const [ffConformerText, setFfConformerText] = useState("3");
  const ffConformerCount = Number(ffConformerText);
  const ffConformerCountValid = Number.isInteger(ffConformerCount) && ffConformerCount >= 1 && ffConformerCount <= 10;
  const ffNeedsConformers = ffFamilies.includes("shape_3d") || ffFamilies.includes("mordred_3d");
  const [ffReport, setFfReport] = useState<FeatureFrameReport | null>(null);
  // part27 Phase 9 — the pre-run plan estimate for the feature-frame
  // lane: which knobs each family actually consumes, the planned
  // per-family widths, the total column count and the honest memory
  // arithmetic (columns x rows x 8 — the engine's own plan, never a
  // client-side re-derivation that could drift from the real output)
  const [ffEstimate, setFfEstimate] = useState<FeatureFrameEstimate | null>(null);
  const [ffEstimateError, setFfEstimateError] = useState<string | null>(null);
  const [regBusy, setRegBusy] = useState(false);
  const [regJobId, setRegJobId] = useState<string | null>(null);
  const [regError, setRegError] = useState<string | null>(null);
  const [regReport, setRegReport] = useState<FramesRegisterReport | null>(null);

  // stage 6: split
  const [testSize, setTestSize] = useState(0.2);
  const [valSize, setValSize] = useState<number | null>(null);
  const [stratify, setStratify] = useState(true);
  const [randomState, setRandomState] = useState(42);
  // DS-1: the strategy lane ("auto" = the legacy stratify-toggle lane)
  const [splitStrategy, setSplitStrategy] = useState<"auto" | SplitStrategy>("auto");
  const [splitSmilesColumn, setSplitSmilesColumn] = useState("");
  const [splitGroupColumn, setSplitGroupColumn] = useState("");
  const [splitReport, setSplitReport] = useState<DatasetSplitResponse | null>(null);
  const [splitError, setSplitError] = useState<string | null>(null);
  const [splitBusy, setSplitBusy] = useState(false);

  // stage 7: visualize
  const [vizColumn, setVizColumn] = useState("");
  const [statResult, setStatResult] = useState<StatResponse | null>(null);
  const [vizError, setVizError] = useState<string | null>(null);
  const [vizBusy, setVizBusy] = useState(false);
  // part23 §5.1 — the stat artifact's digest-verified download status
  const [vizDigestStatus, setVizDigestStatus] = useState<string | null>(null);

  // stage 7 (part23 §5.1) — the chemistry figures lane, relocated
  // from the Visualization workspace: the chem figure families over
  // a registered dataset (the figures belong to the dataset they
  // describe). The route answers the registered figure artifact plus
  // its honest meta — no inline arrays — so this lane renders the
  // meta + the digest-verified download, never a fabricated preview.
  const [chemKind, setChemKind] = useState<
    "descriptor-distributions" | "similarity-heatmap" | "table-comparison"
  >("descriptor-distributions");
  const [chemDatasetId, setChemDatasetId] = useState("");
  const [chemColumns, setChemColumns] = useState("");
  const [chemSmilesColumn, setChemSmilesColumn] = useState("");
  const [chemDatasetBId, setChemDatasetBId] = useState("");
  const [chemIdColumn, setChemIdColumn] = useState("");
  const [chemFigureBusy, setChemFigureBusy] = useState(false);
  const [chemFigureError, setChemFigureError] = useState<string | null>(null);
  const [chemFigureResult, setChemFigureResult] = useState<ChemFigureResponse | null>(null);
  const [chemFigureDigestStatus, setChemFigureDigestStatus] = useState<string | null>(null);
  // Registered-dataset Image Lab is owned by this workflow; its matrix and
  // assay results join the same stage-level visualization/download pipeline.
  const [imageLabResult, setImageLabResult] = useState<StageResultPayload | null>(null);
  const [freeformHeatmapResult, setFreeformHeatmapResult] = useState<StageResultPayload | null>(null);
  const [similarityBenchmarkResult, setSimilarityBenchmarkResult] = useState<StageResultPayload | null>(null);
  const [similarityMatrixResult, setSimilarityMatrixResult] = useState<StageResultPayload | null>(null);

  // stage 8: export
  const [exportFormat, setExportFormat] = useState<"csv" | "tsv" | "xlsx">("csv");
  const [exportArtifact, setExportArtifact] = useState<ArtifactView | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const [digestStatus, setDigestStatus] = useState<string | null>(null);

  // stage 2: the §3.1 deletion lane — the typed evict behind the
  // two-step confirmation gate (never a bare destructive click)
  const [deletePending, setDeletePending] = useState<DatasetView | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  // (flight 14 — the r488 lesson applied to the deletion notices)
  // the notice state carries the MACHINE payload (the dataset name
  // plus the 404-ness); the localized sentence composes at render
  // time from the LIVE dictionary — never a locale-frozen closure
  const [deleteNotice, setDeleteNotice] = useState<{
    name: string;
    alreadyGone: boolean;
  } | null>(null);

  // the part35 card-export lane: GET /datasets/{id}/dataset-card's first
  // SPA consumer — the backend registers the card as an artifact
  const [cardBusyId, setCardBusyId] = useState<string | null>(null);
  const [cardNotice, setCardNotice] = useState<{
    filename: string;
    sizeBytes: number;
  } | null>(null);
  const [cardError, setCardError] = useState<string | null>(null);
  const [cardFormat, setCardFormat] = useState<
    "md" | "html" | "json" | "pdf"
  >("md");

  // part25 Phase 9 — the managed bulk lifecycle: the checkbox
  // selection + the trash view (soft delete -> restorable undo ->
  // the second-confirmed purge). The §3.1 single-row evict lane
  // above stays the explicit permanent-remove-with-gate; the bulk
  // lane is the phase's trash-first flow.
  const [bulkSelected, setBulkSelected] = useState<readonly string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkResults, setBulkResults] = useState<BulkResults | null>(null);
  const [trash, setTrash] = useState<readonly DatasetView[]>([]);
  const [trashSelected, setTrashSelected] = useState<readonly string[]>([]);
  const [trashMode, setTrashMode] = useState<"restore" | "purge">("restore");

  const refreshRegistry = useCallback(async () => {
    try {
      const response = await datasetsApi.list();
      setDatasets(response.datasets);
      setRegistryError(null);
    } catch (error) {
      setRegistryError(describeError(error));
    }
    try {
      setTrash(await datasetsApi.trash());
    } catch {
      // the trash view is best-effort beside the live registry; its
      // failure never blocks the page (the live list already loaded)
      setTrash([]);
    }
  }, []);

  const selectDataset = useCallback(async (datasetId: string) => {
    setSelectedId(datasetId);
    setSelectionError(null);
    // stage-local state resets with the selection
    setProfile(null);
    setColumn(null);
    setChemJobId(null);
    setStdJobId(null);
    setStdReport(null);
    setSimilarityResult(null);
    setEpReport(null);
    setEpError(null);
    setDescriptorFrame(null);
    setFpMatrix(null);
    // part23 §2.1 — the computed-frame export tracks the current
    // frame; a selection change retires it with the frame itself
    setComputedExportArtifact(null);
    setComputedExportError(null);
    setComputedDigestStatus(null);
    setRegJobId(null);
    setRegReport(null);
    setSplitReport(null);
    setSplitSmilesColumn("");
    setSplitGroupColumn("");
    setStatResult(null);
    setImageLabResult(null);
    setVizDigestStatus(null);
    // part23 §5.1 — the chemistry figures lane follows the selection
    setChemDatasetId(datasetId);
    setChemSmilesColumn("");
    setChemColumns("");
    setChemDatasetBId("");
    setChemIdColumn("");
    setChemFigureResult(null);
    setChemFigureError(null);
    setChemFigureDigestStatus(null);
    setExportArtifact(null);
    setDigestStatus(null);
    try {
      const [view, frame] = await Promise.all([
        datasetsApi.view(datasetId),
        datasetsApi.preview(datasetId, 10),
      ]);
      setSelected(view);
      setPreview(frame);
      const guessed = view.columns.find((c) => /^smiles?$/i.test(c)) ?? "";
      setSmilesColumn(guessed);
      setStdColumn(guessed);
      setVizColumn(
        view.feature_names.find((name) => name !== view.target) ?? "",
      );
      // part23 §5.1 — the chem figures lane rides the same guess
      setChemSmilesColumn(guessed);
    } catch (error) {
      setSelected(null);
      setPreview(null);
      setSelectionError(describeError(error));
    }
  }, []);

  useEffect(() => {
    void refreshRegistry();
  }, [refreshRegistry]);

  // the §3.1 deletion handlers — the existing typed client only
  // (`datasetsApi.remove`, the API-tested DELETE lane; no duplicate
  // client, no inline fetch). The two-step gate: the row action arms
  // the confirmation; only the confirm button fires the request.
  const requestDelete = useCallback((entry: DatasetView) => {
    setDeletePending(entry);
    setDeleteError(null);
    setDeleteNotice(null);
  }, []);

  const cancelDelete = useCallback(() => {
    setDeletePending(null);
    setDeleteError(null);
  }, []);

  // part25 Phase 9 — the bulk lifecycle handlers (the typed client
  // only; the per-ID outcomes render in the bar's summary panel)
  const toggleBulkRow = useCallback((datasetId: string) => {
    setBulkSelected((prev) =>
      prev.includes(datasetId)
        ? prev.filter((id) => id !== datasetId)
        : [...prev, datasetId],
    );
  }, []);

  const selectAllBulk = useCallback(() => {
    setBulkSelected(datasets.map((entry) => entry.dataset_id));
  }, [datasets]);

  // part27 Phase 16 (r679) — the pre-execution preview loaders (REQ-37):
  // each maps the route's own preview answer into the bar's shared
  // projection; a failed load answers null (the bar renders its own
  // note — never a guessed shell).  Read-only by design: the
  // bulk-preview route never mutates anything.
  const liveBulkPreview = useCallback(
    async (): Promise<BulkPreviewData | null> => {
      if (bulkSelected.length === 0) {
        return null;
      }
      try {
        const response = await datasetsApi.bulkPreview(
          bulkSelected,
          "soft",
        );
        return {
          mode: "soft",
          rows: response.rows.map((row) => ({
            id: row.dataset_id,
            name: row.name,
            known: row.known,
            actionable: row.actionable,
            reason: row.reason,
            nDependencies:
              row.n_models + row.n_runs + row.n_artifacts,
          })),
          nActionable: response.n_actionable,
          reversibility: response.reversibility,
        };
      } catch {
        return null;
      }
    },
    [bulkSelected],
  );

  const trashBulkPreview = useCallback(
    async (): Promise<BulkPreviewData | null> => {
      if (trashSelected.length === 0) {
        return null;
      }
      try {
        const response = await datasetsApi.bulkPreview(
          trashSelected,
          "purge",
        );
        return {
          mode: "purge",
          rows: response.rows.map((row) => ({
            id: row.dataset_id,
            name: row.name,
            known: row.known,
            actionable: row.actionable,
            reason: row.reason,
            nDependencies:
              row.n_models + row.n_runs + row.n_artifacts,
          })),
          nActionable: response.n_actionable,
          reversibility: response.reversibility,
        };
      } catch {
        return null;
      }
    },
    [trashSelected],
  );

  const confirmBulk = useCallback(
    async (action: "delete" | "restore" | "purge") => {
      setBulkBusy(true);
      setBulkError(null);
      setBulkResults(null);
      try {
        if (action === "delete") {
          const ids = bulkSelected;
          const response = await datasetsApi.bulkDelete(ids, "soft");
          setBulkResults({
            action: "bulk-delete (trash)",
            mode: "soft",
            outcomes: response.outcomes.map((row) => ({
              id: row.dataset_id,
              outcome: row.outcome,
            })),
            duplicates: response.duplicates,
            summary: response.summary,
          });
          // a trashed dataset can no longer be the selection
          const trashed = new Set(
            response.outcomes
              .filter((row) => row.outcome === "deleted")
              .map((row) => row.dataset_id),
          );
          if (selectedId !== null && trashed.has(selectedId)) {
            setSelectedId(null);
            setSelected(null);
            setPreview(null);
          }
          setBulkSelected([]);
        } else {
          const ids = trashSelected;
          const response =
            action === "restore"
              ? await datasetsApi.bulkRestore(ids)
              : await datasetsApi.bulkDelete(ids, "purge", true);
          setBulkResults({
            action: `bulk-${action}`,
            mode: action,
            outcomes: response.outcomes.map((row) => ({
              id: row.dataset_id,
              outcome: row.outcome,
            })),
            duplicates: response.duplicates,
            summary: response.summary,
          });
          setTrashSelected([]);
        }
        await refreshRegistry();
      } catch (error) {
        setBulkError(describeError(error));
      } finally {
        setBulkBusy(false);
      }
    },
    [bulkSelected, trashSelected, selectedId, refreshRegistry],
  );

  const toggleTrashRow = useCallback((datasetId: string) => {
    setTrashSelected((prev) =>
      prev.includes(datasetId)
        ? prev.filter((id) => id !== datasetId)
        : [...prev, datasetId],
    );
  }, []);

  const confirmDelete = useCallback(
    async (entry: DatasetView) => {
      setDeleteBusy(true);
      setDeleteError(null);
      setDeleteNotice(null);
      try {
        await datasetsApi.remove(entry.dataset_id);
        setDeletePending(null);
        if (entry.dataset_id === selectedId) {
          // the deleted record was the selection — clear it and every
          // stage-local derivative with it (never a dangling selection
          // pointing at an evicted record)
          setSelectedId(null);
          setSelected(null);
          setPreview(null);
          setSelectionError(null);
          setProfile(null);
          setColumn(null);
          setChemJobId(null);
          setStdJobId(null);
          setStdReport(null);
          setDescriptorFrame(null);
          setFpMatrix(null);
          // part23 §2.1 — the export lane retires with the frame
          setComputedExportArtifact(null);
          setComputedExportError(null);
          setComputedDigestStatus(null);
          setRegJobId(null);
          setRegReport(null);
          setSplitReport(null);
          setSplitSmilesColumn("");
          setSplitGroupColumn("");
          setStatResult(null);
          setVizDigestStatus(null);
          // part23 §5.1 — the chemistry figures lane retires with the
          // selection it described
          setChemDatasetId("");
          setChemSmilesColumn("");
          setChemColumns("");
          setChemDatasetBId("");
          setChemIdColumn("");
          setChemFigureResult(null);
          setChemFigureError(null);
          setChemFigureDigestStatus(null);
          setExportArtifact(null);
          setDigestStatus(null);
        }
        await refreshRegistry();
        setDeleteNotice({ name: entry.name, alreadyGone: false });
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
          // the honest already-gone lane: reconcile the registry and
          // say so — a 404 on delete is not a failure to hide
          setDeletePending(null);
          await refreshRegistry();
          setDeleteNotice({ name: entry.name, alreadyGone: true });
          return;
        }
        // every other failure stays on the confirmation card — the
        // typed ApiError surfaces verbatim, the gate stays armed
        setDeleteError(describeError(error));
      } finally {
        setDeleteBusy(false);
      }
    },
    [refreshRegistry, selectedId],
  );

  const exportDatasetCard = useCallback(
    async (entry: DatasetView, fmt: "md" | "html" | "json" | "pdf") => {
    setCardError(null);
    setCardNotice(null);
    setCardBusyId(entry.dataset_id);
    try {
      const card = await datasetsApi.datasetCard(entry.dataset_id, fmt);
      const download = await artifactsApi.download(card.artifact.artifact_id);
      const outcome = await saveDownloadedBlob(
        download,
        download.filename,
        card.artifact,
      );
      setCardNotice({
        filename: outcome.filename,
        sizeBytes: card.artifact.size_bytes,
      });
    } catch (error) {
      setCardError(`${inspectStrings.cardErrorPrefix} ${describeError(error)}`);
    } finally {
      setCardBusyId(null);
    }
    // inspectStrings is a render-time lookup, not a state dependency
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },
    [],
  );

  // stage 1: upload (job mode — the backend's default lane)
  const handleUpload = useCallback(async () => {
    if (file === null) {
      return;
    }
    setUploadBusy(true);
    setUploadError(null);
    setUploadJobId(null);
    try {
      const response = await datasetsApi.upload(file, {
        target: target.trim() === "" ? null : target.trim(),
        task: task.trim() === "" ? null : task.trim(),
        mode: "job",
      });
      if (response.mode === "job") {
        setUploadJobId(response.job.job_id);
      }
    } catch (error) {
      setUploadError(describeError(error));
    } finally {
      setUploadBusy(false);
    }
  }, [file, target, task]);

  const handleUploadResult = useCallback(
    (result: unknown) => {
      // the job's result IS the registered dataset view
      const record = result as Record<string, unknown>;
      const id = typeof record["dataset_id"] === "string" ? record["dataset_id"] : null;
      void refreshRegistry();
      if (id !== null) {
        void selectDataset(id);
      }
    },
    [refreshRegistry, selectDataset],
  );

  // stage 3: the profile
  const handleProfile = useCallback(async () => {
    if (selectedId === null) {
      return;
    }
    setProfileBusy(true);
    setProfileError(null);
    try {
      const response = await datasetsApi.profile(selectedId, { mode: "sync" });
      setProfile(response.profile);
    } catch (error) {
      setProfileError(describeError(error));
    } finally {
      setProfileBusy(false);
    }
  }, [selectedId]);

  // stage 4: the standardization action (DS-2) — the REAL
  // REINVENT-style engine through the chemistry client; the derived
  // dataset registers server-side, the job result relays the report
  const handleStandardize = useCallback(async () => {
    if (selectedId === null || stdColumn === "" || stdBusy) {
      return;
    }
    const ops: StandardizeOp[] = [];
    if (stdTautomer) {
      ops.push("canonical_tautomer"); // applied first (ligprep order)
    }
    if (stdChain) {
      ops.push("reinvent");
    }
    if (ops.length === 0) {
      return;
    }
    setStdBusy(true);
    setStdError(null);
    setStdReport(null);
    try {
      const response = await chemistryApi.standardize(selectedId, {
        column: stdColumn,
        ops,
        neutralize: stdNeutralize,
        mode: "job",
      });
      if (response.mode === "job") {
        setStdJobId(response.job.job_id);
      }
    } catch (error) {
      setStdError(describeError(error));
    } finally {
      setStdBusy(false);
    }
  }, [selectedId, stdColumn, stdTautomer, stdChain, stdNeutralize, stdBusy]);

  const handleEndpoint = useCallback(async () => {
    if (selectedId === null || epBusy) {
      return;
    }
    const out = epOutCol.trim();
    if (out === "") {
      return;
    }
    setEpBusy(true);
    setEpError(null);
    setEpReport(null);
    try {
      const response = await datasetsApi.endpoint(selectedId, {
        value_column: epColumn === "" ? null : epColumn,
        unit: epUnit,
        out_col: out,
        aggregate: epAggregate,
        mode: "sync",
      });
      if (response.mode === "sync") {
        setEpReport(response);
        await refreshRegistry();
      }
    } catch (error) {
      setEpError(describeError(error));
    } finally {
      setEpBusy(false);
    }
  }, [selectedId, epColumn, epUnit, epOutCol, epAggregate, epBusy, refreshRegistry]);

  const handleStandardizeResult = useCallback(
    (result: unknown) => {
      try {
        setStdReport(parseStandardizeReport(result, "standardize"));
      } catch (error) {
        setStdError(describeError(error));
        return;
      }
      void refreshRegistry();
    },
    [refreshRegistry],
  );

  // stage 5: the chemistry bridge
  const [columnBusy, setColumnBusy] = useState(false);
  const handlePullColumn = useCallback(async () => {
    if (selectedId === null || smilesColumn === "" || columnBusy) {
      return;
    }
    setColumnBusy(true);
    setColumnError(null);
    try {
      setColumn(await datasetsApi.column(selectedId, smilesColumn));
    } catch (error) {
      setColumn(null);
      setColumnError(describeError(error));
    } finally {
      setColumnBusy(false);
    }
  }, [selectedId, smilesColumn, columnBusy]);

  const smiles = column === null
    ? []
    : column.values.filter((v): v is string => typeof v === "string");

  // part23 Stage D §6.3 — the honest out-of-range verdicts: the
  // SuggestedValueInput mirrors the API's own bounds and shows its
  // alert inside the field; the page-side flags keep the fingerprint
  // and register actions disabled while a knob is out of range, so an
  // invalid width or radius never rides a request.
  const nBitsInvalid =
    !Number.isInteger(nBits) || nBits < NBITS_MIN || nBits > NBITS_MAX;
  const radiusInvalid = !Number.isInteger(radius) || radius < 0 || radius > 6;

  // part23 §2.1 — the direct-input lane's parsed lines: one SMILES per
  // line, empty lines ignored, bounded by the engines' own request cap
  const directLines = useMemo(
    () =>
      directSmiles
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line !== ""),
    [directSmiles],
  );
  const directCount = directLines.length;
  const directOverCap = directCount > CHEMISTRY_MAX_SMILES;

  // part23 §2.1 — the missing-value summary for the CURRENT descriptor
  // frame (computed over the previewed rows; null = the frame's NaN);
  // the row/column counts ride along so the JSX reads one object
  const descriptorMissingSummary =
    descriptorFrame === null
      ? null
      : {
          ...descriptorMissingStats(descriptorFrame),
          rowCount: descriptorFrame.rows.length,
          columnCount: descriptorFrame.columns.length,
        };

  // part23 §5.1 — the missing-value chart's bars: every column with
  // missing cells, worst first, bounded at 12 bars (reversed so the
  // worst column renders at the top of the horizontal axis — plotly
  // draws bottom-up); the bound is stated beside the chart whenever
  // it clips
  const missingChartColumns =
    descriptorMissingSummary === null
      ? []
      : descriptorMissingSummary.missingColumns
          .slice(0, MISSING_CHART_MAX_COLUMNS)
          .reverse();

  /**
   * part23 §2.1 — the compute lanes' source resolver: the pulled
   * dataset column (the historical bridge) or the direct input lines
   * (1-500 enforced client-side; null means the honest error already
   * rendered and no request may fire).
   */
  const resolveComputeLines = useCallback((): readonly string[] | null => {
    if (smilesSource === "column") {
      return smiles;
    }
    if (directCount === 0) {
      setDirectSmilesError(
        "Enter at least one SMILES — one per line; empty lines are ignored.",
      );
      return null;
    }
    if (directOverCap) {
      setDirectSmilesError(
        `The chemistry engines accept at most ${CHEMISTRY_MAX_SMILES} SMILES per request — ${directCount} lines parsed; trim the list.`,
      );
      return null;
    }
    setDirectSmilesError(null);
    return directLines;
  }, [smilesSource, smiles, directCount, directOverCap, directLines]);

  const [descriptorBusy, setDescriptorBusy] = useState(false);
  const handleDescriptors = useCallback(async () => {
    if (descriptorBusy) {
      return;
    }
    // part23 §2.1 — the source toggle decides the lane: the pulled
    // dataset column or the direct input lines (both bounded 1-500)
    const lines = resolveComputeLines();
    if (lines === null || lines.length === 0) {
      return;
    }
    setDescriptorBusy(true);
    setChemError(null);
    setChemJobId(null);
    setFpMatrix(null);
    try {
      const response = await chemistryApi.descriptors(lines, {
        descriptorSet,
        ...(descriptorSet === "rdkit_all" && catalogColumns && catalogColumns.length > 0
          ? { columns: catalogColumns }
          : {}),
        mode: "job",
      });
      if (response.mode === "job") {
        setChemJobId(response.job.job_id);
      }
    } catch (error) {
      setChemError(describeError(error));
    } finally {
      setDescriptorBusy(false);
    }
  }, [resolveComputeLines, descriptorSet, descriptorBusy, catalogColumns]);

  const [fingerprintBusy, setFingerprintBusy] = useState(false);
  const handleFingerprints = useCallback(async () => {
    if (fingerprintBusy || nBitsInvalid || radiusInvalid) {
      return;
    }
    // part23 §2.1 — the same source resolver arms the fingerprint lane
    const lines = resolveComputeLines();
    if (lines === null || lines.length === 0) {
      return;
    }
    setFingerprintBusy(true);
    setChemError(null);
    setChemJobId(null);
    setDescriptorFrame(null);
    try {
      const response = await chemistryApi.fingerprints(lines, {
        kind: fpKind,
        radius,
        nBits,
        asCounts,
        includeChirality: fpKind === "morgan" ? includeChirality : false,
        mode: "job",
      });
      if (response.mode === "job") {
        setChemJobId(response.job.job_id);
      }
    } catch (error) {
      setChemError(describeError(error));
    } finally {
      setFingerprintBusy(false);
    }
  }, [resolveComputeLines, fpKind, radius, nBits, asCounts, includeChirality, nBitsInvalid, radiusInvalid, fingerprintBusy]);

  const handleChemResult = useCallback((result: unknown) => {
    // part23 §2.1 — the job's payload narrows through the SAME parsers
    // the sync lane uses (the per-row reject accounting rides along);
    // a malformed payload is a surfaced error, never a silent frame
    try {
      if (typeof result === "object" && result !== null && "matrix" in result) {
        setFpMatrix(parseFingerprintMatrix(result, "fingerprints(job)"));
      } else {
        setDescriptorFrame(parseDescriptorFrame(result, "descriptors(job)"));
      }
      // the export lane always tracks the CURRENT frame — a fresh
      // result retires any artifact the previous one registered
      setComputedExportArtifact(null);
      setComputedExportError(null);
      setComputedDigestStatus(null);
    } catch (error) {
      setChemError(describeError(error));
    }
  }, []);

  // part23 §2.1 — the computed-frame export: the last computed table
  // registers as a real artifact through the rows-based table-export
  // service (stage 8's own busy/error pattern; the download below is
  // stage 8's own digest-verified lane)
  const handleComputedExport = useCallback(async () => {
    let rows: Record<string, unknown>[] = [];
    let filename = "table";
    if (descriptorFrame !== null) {
      rows = descriptorExportRows(descriptorFrame);
      filename = "descriptors";
    } else if (fpMatrix !== null) {
      rows = fingerprintExportRows(fpMatrix);
      filename = "fingerprints";
    } else {
      return;
    }
    setComputedExportBusy(true);
    setComputedExportError(null);
    setComputedExportArtifact(null);
    setComputedDigestStatus(null);
    try {
      if (rows.length === 0) {
        throw new Error("the computed frame carries no rows to export");
      }
      if (rows.length > TABLE_EXPORT_MAX_ROWS) {
        throw new Error(
          `the computed frame carries ${rows.length} rows; the table-export route's own cap is ${TABLE_EXPORT_MAX_ROWS}`,
        );
      }
      const request: VisualizationTableRequest = {
        rows,
        format: computedExportFormat,
        filename,
      };
      const raw = await api.post<Record<string, unknown>>(
        "/api/v1/visualization/table",
        request,
      );
      const artifact = raw["artifact"];
      if (typeof artifact === "object" && artifact !== null) {
        setComputedExportArtifact(artifact as ArtifactView);
      } else {
        throw new Error("the table-export answer carried no artifact");
      }
    } catch (error) {
      setComputedExportArtifact(null);
      setComputedExportError(describeError(error));
    } finally {
      setComputedExportBusy(false);
    }
  }, [descriptorFrame, fpMatrix, computedExportFormat]);

  const handleComputedDownload = useCallback(async () => {
    if (computedExportArtifact === null) {
      return;
    }
    setComputedDigestStatus(null);
    try {
      const download = await artifactsApi.download(
        computedExportArtifact.artifact_id,
      );
      if (download.digest_verified === true) {
        setComputedDigestStatus(
          `digest verified: ${download.actual_sha256?.slice(0, 16)}…`,
        );
      } else if (download.digest_verified === null) {
        setComputedDigestStatus(
          "downloaded; local digest unavailable (insecure context) — the route's X-Artifact-SHA256 was received",
        );
      } else {
        setComputedDigestStatus("DIGEST MISMATCH — the downloaded bytes differ from the route's promise");
      }
      // part30 Phase 5 — the view-first trusted name + the format
      // signature verification ride saveDownloadedBlob itself
      await saveDownloadedBlob(download, download.filename, computedExportArtifact);
    } catch (error) {
      setComputedDigestStatus(describeError(error));
    }
  }, [computedExportArtifact]);

  // Apply a stable catalog selection to the existing DS-3 registration lane.
  // Route and engine family are supplied by the backend catalog, not
  // reconstructed from a duplicate frontend ID map.
  const applyCatalogFeatures = useCallback(
    (entries: readonly SelectedCatalogEntry[]) => {
      const firstEntry = entries[0];
      if (firstEntry === undefined) return;
      const route = firstEntry.apply_route;
      const params = entries.map((entry) => entry.params);
      // The backend merges shared FeatureConfig controls across selected
      // families. Mirror that merge here: the first selected family may
      // not declare a control that a later selected family does declare.
      const numberValue = (name: string, fallback: number) => {
        const value = params
          .map((entry) => entry[name])
          .find((item): item is number => typeof item === "number");
        return value ?? fallback;
      };
      const booleanValue = (name: string, fallback: boolean) => {
        const value = params
          .map((entry) => entry[name])
          .find((item): item is boolean => typeof item === "boolean");
        return value ?? fallback;
      };

      setCatalogColumns(null);
      setCatalogFingerprintSelection(
        entries.map(({ id, params: selectedParams }) => ({
          id,
          params: selectedParams,
        })),
      );
      setRegError(null);
      setRegReport(null);
      setFfReport(null);
      setRegJobId(null);

      if (route === "frames") {
        if (firstEntry.compute_kind === null) {
          setCatalogFingerprintSelection(null);
          setRegError("The catalog entry has no quick fingerprint engine mapping.");
          return;
        }
        setRegFeaturization("fingerprints");
        setFpKind(firstEntry.compute_kind);
        setRadius(numberValue("radius", 2));
        setNBits(numberValue("n_bits", 2048));
        setAsCounts(booleanValue("counts", false));
        setIncludeChirality(booleanValue("chirality", false));
        return;
      }

      if (route === "feature-frames") {
        const families = entries
          .map((entry) => entry.engine_family)
          .filter((family): family is FeatureFrameFamily =>
            family !== null && FEATURE_FRAME_FAMILIES.includes(family as FeatureFrameFamily),
          );
        if (families.length !== entries.length) {
          setCatalogFingerprintSelection(null);
          setRegError("One or more catalog entries have no feature-frame engine mapping.");
          return;
        }
        setRegFeaturization("feature-frame");
        setFfFamilies(families);
        setRadius(numberValue("radius", 2));
        setNBits(numberValue("n_bits", 2048));
        setAsCounts(booleanValue("counts", false));
        setIncludeChirality(booleanValue("chirality", false));
        setFfConformerText(String(numberValue("n_conformers", 3)));
        return;
      }

      setCatalogFingerprintSelection(null);
      setRegError("Only fingerprint catalog entries can be applied to the registration lane.");
    },
    [],
  );

  // stage 5 (DS-3): the register verb — the engine re-reads the
  // source column server-side (row-aligned), so the column pick (not
  // the pulled display lane) arms the button. R433: the feature-frame
  // mode rides the same lane over the 20-family engine.
  const handleRegisterFrames = useCallback(async () => {
    if (selectedId === null || smilesColumn === "" || regBusy) {
      return;
    }
    setRegBusy(true);
    setRegError(null);
    setRegReport(null);
    setFfReport(null);
    try {
      if (regFeaturization === "feature-frame") {
        if (ffFamilies.length === 0) {
          setRegError("pick at least one feature family first");
          return;
        }
        if (ffNeedsConformers && !ffConformerCountValid) {
          setRegError("3D conformers must be an integer from 1 to 10.");
          return;
        }
        const response = await chemistryApi.registerFeatureFrames(selectedId, {
          column: smilesColumn,
          families: ffFamilies,
          morganRadius: radius,
          morganBits: nBits,
          asCounts,
          includeChirality,
          nConformers: ffNeedsConformers ? ffConformerCount : 3,
          nJobs: 1,
          catalogSelection: catalogFingerprintSelection ?? undefined,
          target: null,
          mode: "job",
        });
        if (response.mode === "job") {
          setRegJobId(response.job.job_id);
        }
        return;
      }
      const response = await chemistryApi.registerFrames(selectedId, {
        column: smilesColumn,
        featurization: regFeaturization,
        descriptorSet,
        kind: fpKind,
        radius,
        nBits,
        asCounts,
        includeChirality: fpKind === "morgan" ? includeChirality : false,
        catalogSelection: catalogFingerprintSelection ?? undefined,
        target: null,
        mode: "job",
      });
      if (response.mode === "job") {
        setRegJobId(response.job.job_id);
      }
    } catch (error) {
      setRegError(describeError(error));
    } finally {
      setRegBusy(false);
    }
  }, [selectedId, smilesColumn, regFeaturization, ffFamilies, descriptorSet, fpKind, radius, nBits, asCounts, includeChirality, ffConformerText, ffConformerCount, ffConformerCountValid, ffNeedsConformers, regBusy, catalogFingerprintSelection]);

  // part27 Phase 9 — the pre-run estimate for the feature-frame card:
  // the engine's own plan answers the per-family widths, the control
  // schema answers which knobs each family actually consumes, and the
  // memory arithmetic rides the selected dataset's own row count.
  // Re-runs when the card is active and the families/knobs change; an
  // honest failure degrades the card to the note (never blocks it).
  useEffect(() => {
    if (regFeaturization !== "feature-frame" || ffFamilies.length === 0 || selected === null) {
      return;
    }
    if (ffNeedsConformers && !ffConformerCountValid) {
      setFfEstimate(null);
      setFfEstimateError("3D conformers must be an integer from 1 to 10.");
      return;
    }
    const nRows = selected.shape[0];
    const conformerCount = ffNeedsConformers ? ffConformerCount : 3;
    let cancelled = false;
    chemistryApi
      .featureFramesEstimate(ffFamilies, nRows, {
        morganRadius: radius,
        morganBits: nBits,
        asCounts,
        includeChirality,
        nConformers: conformerCount,
      })
      .then((estimate) => {
        if (!cancelled) {
          setFfEstimate(estimate);
          setFfEstimateError(null);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setFfEstimate(null);
          setFfEstimateError(describeError(error));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [regFeaturization, ffFamilies, selected, radius, nBits, asCounts, includeChirality, ffConformerCount, ffNeedsConformers, ffConformerCountValid]);

  const handleRegisterFramesResult = useCallback(
    (result: unknown) => {
      try {
        if (regFeaturization === "feature-frame") {
          setFfReport(parseFeatureFrameReport(result, "feature-frames/register"));
        } else {
          setRegReport(parseFramesRegisterReport(result, "frames/register"));
        }
      } catch (error) {
        setRegError(describeError(error));
        return;
      }
      void refreshRegistry();
    },
    [regFeaturization, refreshRegistry],
  );

  // stage 6: the leakage-safe split (DS-1: strategy-aware when set)
  const handleSplit = useCallback(async () => {
    if (selectedId === null) {
      return;
    }
    setSplitBusy(true);
    setSplitError(null);
    try {
      const request: components["schemas"]["SplitRequest"] = {
        target: null,
        test_size: testSize,
        val_size: valSize,
        stratify,
        random_state: randomState,
        mode: "sync",
      };
      if (splitStrategy !== "auto") {
        request.strategy = splitStrategy;
        if (splitStrategy === "scaffold" && splitSmilesColumn !== "") {
          request.smiles_column = splitSmilesColumn;
        }
        if (splitStrategy === "group") {
          request.group_column = splitGroupColumn;
        }
      }
      setSplitReport(await datasetsApi.split(selectedId, request));
    } catch (error) {
      setSplitReport(null);
      setSplitError(describeError(error));
    } finally {
      setSplitBusy(false);
    }
  }, [selectedId, testSize, valSize, stratify, randomState, splitStrategy, splitSmilesColumn, splitGroupColumn]);

  // part23 §5.1 — the split diagnostics chart: one bar per side (the
  // row counts), plus one grouped bar trace per target-balance label
  // the report actually carries (a side without the label leaves an
  // honest null gap, never a fabricated zero). Only what actually
  // arrived — the traces mirror the report verbatim.
  const splitChartTraces = useMemo<readonly PlotTrace[]>(() => {
    if (splitReport === null) {
      return [];
    }
    const names = Object.keys(splitReport.sides);
    const traces: PlotTrace[] = [
      {
        type: "bar",
        name: "rows",
        x: names,
        y: names.map((name) => splitReport.sides[name]?.rows ?? 0),
        hovertemplate: "%{x}: %{y} rows<extra></extra>",
      },
    ];
    const balanceLabels = new Set<string>();
    for (const name of names) {
      const balance = splitReport.sides[name]?.target_balance;
      if (balance !== undefined) {
        for (const label of Object.keys(balance)) {
          balanceLabels.add(label);
        }
      }
    }
    for (const label of [...balanceLabels].sort()) {
      traces.push({
        type: "bar",
        name: label,
        x: names,
        y: names.map(
          (name) => splitReport.sides[name]?.target_balance?.[label] ?? null,
        ),
        hovertemplate: `%{x}: %{y} × ${label}<extra></extra>`,
      });
    }
    return traces;
  }, [splitReport]);

  // part23 §5.1 — the side names for the chart's aria description
  const splitSideNames = useMemo(
    () => (splitReport === null ? [] : Object.keys(splitReport.sides)),
    [splitReport],
  );

  // stage 7: the backend's own statplots engine
  const handleStat = useCallback(async () => {
    if (selectedId === null || vizColumn === "") {
      return;
    }
    setVizBusy(true);
    setVizError(null);
    try {
      const values: number[] = [];
      const pulled = await datasetsApi.column(selectedId, vizColumn);
      for (const value of pulled.values) {
        if (typeof value === "number" && Number.isFinite(value)) {
          values.push(value);
        }
      }
      if (values.length < 4) {
        throw new Error(
          `the column has only ${values.length} finite values; the stat engine needs at least 4`,
        );
      }
      const request: StatRequest = {
        kind: "histogram",
        values,
        bins: "auto",
        whis: 1.5,
        n_boot: 200,
        seed: 0,
        format: "PNG",
        with_artifact: true,
      };
      const raw = await api.post<Record<string, unknown>>(
        "/api/v1/visualization/stat",
        request,
      );
      const artifact = raw["artifact"];
      setStatResult({
        kind: typeof raw["kind"] === "string" ? raw["kind"] : "",
        n_points: typeof raw["n_points"] === "number" ? raw["n_points"] : 0,
        stats: (raw["stats"] as Record<string, unknown>) ?? {},
        artifact:
          typeof artifact === "object" && artifact !== null
            ? (artifact as ArtifactView)
            : null,
      });
      setVizDigestStatus(null);
    } catch (error) {
      setStatResult(null);
      setVizError(describeError(error));
    } finally {
      setVizBusy(false);
    }
  }, [selectedId, vizColumn]);

  // part23 §5.1 — the stage-7 inline histogram: the stats dict's own
  // `centers` / `counts` bins as one bar trace (exactly the bars the
  // backend figure drew — no client-side re-binning); an answer
  // without plottable bins renders the honest empty hint instead
  const histogramTraces = useMemo<readonly PlotTrace[]>(() => {
    if (statResult === null) {
      return [];
    }
    const centers = statsNumberArray(statResult.stats, "centers");
    const counts = statsNumberArray(statResult.stats, "counts");
    if (centers === null || counts === null || centers.length !== counts.length) {
      return [];
    }
    return [
      {
        type: "bar",
        name: "count",
        x: centers,
        y: counts,
        hovertemplate: "bin center %{x}: %{y} values<extra></extra>",
      },
    ];
  }, [statResult]);

  // part23 §5.1 — the stat figure artifact's digest-verified download
  // (stage 8's own lane, mirrored): the registered figure is
  // downloadable right where it registered
  const handleStatDownload = useCallback(async () => {
    if (statResult?.artifact == null) {
      return;
    }
    setVizDigestStatus(null);
    try {
      const download = await artifactsApi.download(
        statResult.artifact.artifact_id,
      );
      if (download.digest_verified === true) {
        setVizDigestStatus(
          `digest verified: ${download.actual_sha256?.slice(0, 16)}…`,
        );
      } else if (download.digest_verified === null) {
        setVizDigestStatus(
          "downloaded; local digest unavailable (insecure context) — the route's X-Artifact-SHA256 was received",
        );
      } else {
        setVizDigestStatus(
          "DIGEST MISMATCH — the downloaded bytes differ from the route's promise",
        );
      }
      // part30 Phase 5 — the view-first trusted name + the format
      // signature verification ride saveDownloadedBlob itself
      await saveDownloadedBlob(download, download.filename, statResult.artifact);
    } catch (error) {
      setVizDigestStatus(describeError(error));
    }
  }, [statResult]);

  // part23 §5.1 — the chemistry figures lane (relocated from the
  // Visualization workspace): the same kinds, the same payload shape
  // the removed lane sent, over the Datasets workflow's own registry.
  // The pre-flight is the client's own route-mirrored bounds.
  const handleChemFigure = useCallback(async () => {
    if (chemFigureBusy) {
      return;
    }
    setChemFigureBusy(true);
    setChemFigureError(null);
    setChemFigureResult(null);
    setChemFigureDigestStatus(null);
    try {
      const options: ChemFigureOptions = {
        kind: chemKind,
        datasetId: chemDatasetId,
        columns:
          chemKind === "descriptor-distributions" && chemColumns.trim() !== ""
            ? chemColumns
                .split(",")
                .map((column) => column.trim())
                .filter((column) => column !== "")
            : null,
        // only the similarity kind reads a smiles column — the other
        // kinds' payloads omit it, exactly like the route's own handler
        smilesColumn:
          chemKind === "similarity-heatmap" && chemSmilesColumn.trim() !== ""
            ? chemSmilesColumn.trim()
            : null,
        bins: 25,
        maxColumns: 9,
        annotate: null,
        datasetBId: chemDatasetBId.trim() === "" ? null : chemDatasetBId.trim(),
        idColumn: chemIdColumn.trim() === "" ? null : chemIdColumn.trim(),
        format: "PNG",
        dpi: 150,
      };
      assertChemFigureBounds("chemistry figures", options);
      setChemFigureResult(await vizApi.chem(options));
    } catch (error) {
      setChemFigureError(describeError(error));
    } finally {
      setChemFigureBusy(false);
    }
  }, [
    chemFigureBusy,
    chemKind,
    chemDatasetId,
    chemColumns,
    chemSmilesColumn,
    chemDatasetBId,
    chemIdColumn,
  ]);

  // part23 §5.1 — the chem figure artifact's digest-verified download
  const handleChemDownload = useCallback(async () => {
    if (chemFigureResult === null) {
      return;
    }
    setChemFigureDigestStatus(null);
    try {
      const download = await artifactsApi.download(
        chemFigureResult.artifact.artifact_id,
      );
      if (download.digest_verified === true) {
        setChemFigureDigestStatus(
          `digest verified: ${download.actual_sha256?.slice(0, 16)}…`,
        );
      } else if (download.digest_verified === null) {
        setChemFigureDigestStatus(
          "downloaded; local digest unavailable (insecure context) — the route's X-Artifact-SHA256 was received",
        );
      } else {
        setChemFigureDigestStatus(
          "DIGEST MISMATCH — the downloaded bytes differ from the route's promise",
        );
      }
      // part30 Phase 5 — the view-first trusted name + the format
      // signature verification ride saveDownloadedBlob itself
      await saveDownloadedBlob(download, download.filename, chemFigureResult.artifact);
    } catch (error) {
      setChemFigureDigestStatus(describeError(error));
    }
  }, [chemFigureResult]);

  // stage 8: export + the verified download
  const handleExport = useCallback(async () => {
    if (selectedId === null) {
      return;
    }
    setExportBusy(true);
    setExportError(null);
    setDigestStatus(null);
    try {
      const request: ArtifactTableRequest = {
        dataset_id: selectedId,
        format: exportFormat,
      };
      const raw = await api.post<Record<string, unknown>>(
        "/api/v1/artifacts/table",
        request,
      );
      const artifact = raw["artifact"];
      if (typeof artifact === "object" && artifact !== null) {
        setExportArtifact(artifact as ArtifactView);
      }
    } catch (error) {
      setExportArtifact(null);
      setExportError(describeError(error));
    } finally {
      setExportBusy(false);
    }
  }, [selectedId, exportFormat]);

  const handleDownload = useCallback(async () => {
    if (exportArtifact === null) {
      return;
    }
    setDigestStatus(null);
    try {
      const download = await artifactsApi.download(exportArtifact.artifact_id);
      if (download.digest_verified === true) {
        setDigestStatus(
          `digest verified: ${download.actual_sha256?.slice(0, 16)}…`,
        );
      } else if (download.digest_verified === null) {
        setDigestStatus(
          "downloaded; local digest unavailable (insecure context) — the route's X-Artifact-SHA256 was received",
        );
      } else {
        setDigestStatus("DIGEST MISMATCH — the downloaded bytes differ from the route's promise");
      }
      // part30 Phase 5 — the view-first trusted name + the format
      // signature verification ride saveDownloadedBlob itself
      await saveDownloadedBlob(download, download.filename, exportArtifact);
    } catch (error) {
      setDigestStatus(describeError(error));
    }
  }, [exportArtifact]);


  const selectedColumns = selected?.columns ?? [];
  const numericCandidates = selected?.feature_names ?? [];

  const datasetsStageResult = useMemo<StageResultPayload | null>(() => {
    const metricRows = (
      value: unknown,
      section: string,
    ): Record<string, unknown>[] => {
      if (value === null || typeof value !== "object" || Array.isArray(value)) {
        return [];
      }
      return Object.entries(value as Record<string, unknown>)
        .filter(
          ([, entry]) =>
            entry === null ||
            typeof entry === "string" ||
            typeof entry === "number" ||
            typeof entry === "boolean",
        )
        .map(([metric, entry]) => ({ section, metric, value: entry }));
    };
    const previewRows = (): Record<string, unknown>[] => {
      if (preview === null) {
        return [];
      }
      return preview.rows.map((row) =>
        Object.fromEntries(
          preview.columns.map((column, index) => [column, row[index] ?? null]),
        ),
      );
    };
    if (stage === "import" || stage === "export") {
      const rows = previewRows();
      const artifacts = [exportArtifact, computedExportArtifact].filter(
        (artifact): artifact is ArtifactView => artifact !== null,
      );
      return rows.length > 0 || artifacts.length > 0
        ? {
            title: stage === "import" ? "Imported dataset" : "Dataset export",
            rows,
            artifacts,
          }
        : null;
    }
    if (stage === "inspect" || stage === "validate") {
      const rows = previewRows();
      return rows.length > 0
        ? { title: "Dataset preview", rows }
        : null;
    }
    if (stage === "clean") {
      const rows = [
        ...metricRows(stdReport, "standardization"),
        ...metricRows(epReport, "endpoint preparation"),
        ...(similarityResult?.rows ?? []),
      ];
      const figures = [...(similarityResult?.figures ?? [])];
      return rows.length > 0 || figures.length > 0
        ? { title: "Cleaning and similarity results", rows, figures }
        : null;
    }
    if (stage === "descriptor-generation" && descriptorFrame !== null) {
      const rows = descriptorFrame.rows.map((row) =>
        Object.fromEntries(
          descriptorFrame.columns.map((column, index) => [
            column,
            row[index] ?? null,
          ]),
        ),
      );
      const artifacts = [computedExportArtifact].filter(
        (artifact): artifact is ArtifactView => artifact !== null,
      );
      return rows.length > 0 || artifacts.length > 0
        ? { title: "Descriptor / fingerprint matrix", rows, artifacts }
        : null;
    }
    if (stage === "split-leakage-audit") {
      const rows = metricRows(splitReport, "split");
      return rows.length > 0
        ? { title: "Split / leakage audit", rows }
        : null;
    }
    if (stage === "visualize") {
      const rows = [
        ...(statResult === null ? [] : metricRows(statResult.stats, "stat")),
        ...(imageLabResult?.rows ?? []),
        ...(freeformHeatmapResult?.rows ?? []),
        ...(similarityBenchmarkResult?.rows ?? []),
        ...(similarityMatrixResult?.rows ?? []),
      ];
      const figures = [
        ...(imageLabResult?.figures ?? []),
        ...(freeformHeatmapResult?.figures ?? []),
        ...(similarityMatrixResult?.figures ?? []),
      ];
      const artifacts = [
        statResult === null ? null : statResult.artifact,
        chemFigureResult === null ? null : chemFigureResult.artifact,
        ...(imageLabResult?.artifacts ?? []),
        ...(freeformHeatmapResult?.artifacts ?? []),
      ].filter((artifact): artifact is ArtifactView => artifact !== null);
      return (
        rows.length > 0 ||
        figures.length > 0 ||
        artifacts.length > 0
      )
        ? {
            title: "Dataset visualization",
            rows,
            figures,
            artifacts,
          }
        : null;
    }
    return null;
  }, [
    stage,
    preview,
    exportArtifact,
    computedExportArtifact,
    stdReport,
    epReport,
    similarityResult,
    descriptorFrame,
    splitReport,
    statResult,
    chemFigureResult,
    imageLabResult,
    freeformHeatmapResult,
    similarityBenchmarkResult,
    similarityMatrixResult,
  ]);

  return (
    <WorkflowShell
      stageResult={datasetsStageResult ?? undefined}
      workflowId="datasets"
      title="Datasets"
      purpose="Import → Inspect → Validate → Clean/Standardize/Select Columns → Descriptor/Fingerprint Generation → Split/Leakage Audit → Visualize → Export."
      boundaryNotice="Standardization follows documented cheminformatics rules — stereochemistry and tautomer choices can change descriptor values, so record the standardization settings with every export: cleaned outputs are only comparable when their cleaning configuration is."
      stages={DS_STAGES}
      activeStage={stage}
      onStageChange={(id) => setStage(id as DsStageId)}
      overviewExtra={
        <div className="space-y-4">
          {/* part16 §8 (Phase 5): the workspace's demo-data entry point */}
          <DemoDataSection
            workflow="datasets"
            onDatasetLoaded={(payload) => {
              void refreshRegistry();
              /* part35 Phase 2 (r763, the CI Phase-1 lane catch): the
                 demo load follows the manual-upload path's own rule
                 (handleUploadResult) — the fresh tabular record is
                 SELECTED immediately, so the Inspect stage's preview
                 and the stage block's CSV/TSV/XLSX export rows ride a
                 real selection instead of a bare registry refresh. */
              const id = payload.dataset["dataset_id"];
              if (typeof id === "string") {
                void selectDataset(id);
              }
            }}
          />
          {/* the §11.1 orientation lane — the page's own orientation
              prose, verbatim from the pre-migration header (the shell
              owns the h1 + purpose; this statement stays
              caller-owned; part27 Phase 6 flight 13 rides it through
              the live-locale dictionary) */}
          <div className="max-w-3xl">
            <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted-foreground)]">
              {strings.orientation}
            </p>
          </div>
        </div>
      }
    >

      {stage === "import" && (
        <>
        <Card>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-[1fr_auto_auto] md:items-end">
              <label className="text-sm">
                <span className="mb-1 block font-medium text-[var(--color-foreground)]">
                  {strings.fileLabel}
                </span>
                <input
                  type="file"
                  accept={ACCEPTED_SUFFIXES}
                  onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-[var(--color-primary)] file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-[var(--color-primary-foreground)]"
                />
              </label>
              {file !== null ? (
                <p className="text-xs text-[var(--color-muted-foreground)] md:col-span-3">
                  Selected for upload: {file.name}
                </p>
              ) : null}
              <label className="text-sm">
                <span className="mb-1 block font-medium text-[var(--color-foreground)]">{strings.targetLabel}</span>
                <input
                  value={target}
                  onChange={(event) => setTarget(event.target.value)}
                  placeholder={strings.targetPlaceholder}
                  className="w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-[var(--color-foreground)]">{strings.taskLabel}</span>
                <input
                  value={task}
                  onChange={(event) => setTask(event.target.value)}
                  placeholder={strings.taskPlaceholder}
                  className="w-32 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                />
              </label>
              <Button disabled={file === null || uploadBusy} onClick={() => void handleUpload()}>
                <Upload aria-hidden className="h-4 w-4" />
                {uploadBusy ? strings.uploading : strings.uploadButton}
              </Button>
            </div>
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              {strings.parseNote}
            </p>
            {uploadError !== null ? <div className="mt-3"><ErrorBanner message={uploadError} /></div> : null}
            {uploadJobId !== null ? (
              <div className="mt-3">
                <JobRunCard jobId={uploadJobId} resultLabel={strings.resultLabelUpload} onResult={handleUploadResult} />
              </div>
            ) : null}
          </CardContent>
        </Card>
        <DatasetTableUtilitiesLane
          onSelectMergedFile={(mergedFile) => {
            setFile(mergedFile);
            setUploadError(null);
            setUploadJobId(null);
          }}
        />
        <div className="mt-4">
          <ConnectorsPanel
            onImported={(datasetId) => {
              void refreshRegistry();
              void selectDataset(datasetId);
            }}
          />
        </div>
        </>
      )}

      {stage === "inspect" && (
        <>
        {registryError !== null ? <ErrorBanner message={registryError} /> : null}
        {/* part25 Phase 9 — the bulk selection bar (the trash-first
            flow: soft delete -> the trash view below -> the
            second-confirmed purge) */}
        <div className="mb-3">
          <BulkActionBar
            rowKind="dataset"
            filteredCount={datasets.length}
            selectedIds={bulkSelected}
            onSelectAll={selectAllBulk}
            onClearSelection={() => setBulkSelected([])}
            action="delete"
            busy={bulkBusy}
            results={bulkResults}
            onConfirm={confirmBulk}
            onDismissResults={() => setBulkResults(null)}
            onPreview={liveBulkPreview}
          />
          {bulkError !== null ? (
            <div className="mt-2">
              <ErrorBanner message={bulkError} />
            </div>
          ) : null}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs text-[var(--color-muted-foreground)]">
              {inspectStrings.cardFormatLabel}
              <select
                value={cardFormat}
                onChange={(event) =>
                  setCardFormat(event.target.value as "md" | "html" | "json")
                }
                aria-label={inspectStrings.cardFormatLabel}
                className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 text-xs"
              >
                <option value="md">{inspectStrings.cardFormatMd}</option>
                <option value="html">{inspectStrings.cardFormatHtml}</option>
                <option value="json">{inspectStrings.cardFormatJson}</option>
                <option value="pdf">{inspectStrings.cardFormatPdf}</option>
              </select>
            </label>
          </div>
        </div>
        <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
          <div className="max-h-48 overflow-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 bg-[var(--color-muted)]">
                <tr>
                  <th scope="col" className="px-3 py-2 text-left font-semibold text-[var(--color-foreground)]">
                    <span className="sr-only">{inspectStrings.bulkHeaderSrOnly}</span>
                    <span aria-hidden="true">{inspectStrings.bulkHeaderChip}</span>
                  </th>
                  {[
                    inspectStrings.headerName,
                    inspectStrings.headerRows,
                    inspectStrings.headerColumns,
                    inspectStrings.headerTarget,
                    inspectStrings.headerTask,
                    inspectStrings.headerCreated,
                    inspectStrings.headerActions,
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
                    <td className="px-3 py-1.5" onClick={(event) => event.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={bulkSelected.includes(entry.dataset_id)}
                        onChange={() => toggleBulkRow(entry.dataset_id)}
                        aria-label={fmt(inspectStrings.rowSelectTemplate, entry.name)}
                      />
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5 font-medium text-[var(--color-foreground)]">{entry.name}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.shape[0]}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.shape[1]}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.target ?? "—"}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.task ?? "—"}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.created_at}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-right">
                      <span className="flex items-center justify-end gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={fmt(inspectStrings.rowCardTemplate, entry.name)}
                          title={fmt(inspectStrings.rowCardTemplate, entry.name)}
                          disabled={cardBusyId === entry.dataset_id}
                          onClick={(event) => {
                            event.stopPropagation();
                            void exportDatasetCard(entry, cardFormat);
                          }}
                        >
                          <FileText aria-hidden className="h-3.5 w-3.5" />
                          {inspectStrings.cardButton}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={fmt(inspectStrings.rowDeleteTemplate, entry.name)}
                          title={fmt(inspectStrings.rowDeleteTemplate, entry.name)}
                          disabled={deleteBusy && deletePending?.dataset_id === entry.dataset_id}
                          onClick={(event) => {
                            // the row click selects; the trash arms the
                            // deletion gate — the two must never collide
                            event.stopPropagation();
                            requestDelete(entry);
                          }}
                        >
                          <Trash2 aria-hidden className="h-3.5 w-3.5" />
                          {inspectStrings.deleteButton}
                        </Button>
                      </span>
                    </td>
                  </tr>
                ))}
                {datasets.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-4 text-center text-[var(--color-muted-foreground)]">
                      {inspectStrings.emptyRegistry}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
        {deleteNotice !== null ? (
          <p role="status" className="mt-3 text-sm text-[var(--color-muted-foreground)]">
            {deleteNotice.alreadyGone
              ? fmt(inspectStrings.alreadyGoneNoticeTemplate, deleteNotice.name)
              : fmt(inspectStrings.deletedNoticeTemplate, deleteNotice.name)}
          </p>
        ) : null}
        {cardNotice !== null ? (
          <p role="status" className="mt-3 text-sm text-[var(--color-muted-foreground)]">
            {fmtN(inspectStrings.cardNoticeTemplate, [
              cardNotice.filename,
              String(cardNotice.sizeBytes),
            ])}
          </p>
        ) : null}
        {cardError !== null ? (
          <p role="alert" className="mt-3 text-sm text-[var(--color-destructive)]">
            {cardError}
          </p>
        ) : null}
        {deletePending !== null ? (
          <Card className="mt-4 border-[var(--color-destructive)]/40">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Trash2 aria-hidden className="h-4 w-4" />
                {fmt(inspectStrings.deleteCardTitleTemplate, deletePending.name)}
              </CardTitle>
              <CardDescription>
                {fmtN(inspectStrings.deleteCardMetaTemplate, [
                  String(deletePending.shape[0]),
                  String(deletePending.shape[1]),
                  deletePending.target ?? inspectStrings.noTarget,
                  deletePending.task ?? inspectStrings.inferredTask,
                  deletePending.created_at,
                  deletePending.dataset_id,
                ])}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {fmt(inspectStrings.deleteCardBodyTemplate, deletePending.dataset_id)}
              </p>
              {deleteError !== null ? (
                <div className="mt-3">
                  <ErrorBanner message={deleteError} />
                </div>
              ) : null}
              <div className="mt-4 flex gap-2">
                <Button variant="outline" onClick={cancelDelete} disabled={deleteBusy}>
                  {inspectStrings.deleteCardCancel}
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => void confirmDelete(deletePending)}
                  disabled={deleteBusy}
                >
                  <Trash2 aria-hidden className="h-4 w-4" />
                  {deleteBusy ? inspectStrings.deleteCardBusy : inspectStrings.deleteCardConfirm}
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : null}
        {/* part25 Phase 9 — the trash view (the restorable undo lane +
            the second-confirmed permanent purge) */}
        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="text-base">
              {fmt2(
                inspectStrings.trashTitleTemplate,
                String(trash.length),
                countedNoun(locale, inspectStrings.trashCountNoun, trash.length),
              )}
            </CardTitle>
            <CardDescription>
              {inspectStrings.trashDescription}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {trash.length === 0 ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {inspectStrings.trashEmpty}
              </p>
            ) : (
              <>
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant={trashMode === "restore" ? "default" : "outline"}
                    onClick={() => setTrashMode("restore")}
                    aria-pressed={trashMode === "restore"}
                  >
                    {inspectStrings.restoreModeButton}
                  </Button>
                  <Button
                    size="sm"
                    variant={trashMode === "purge" ? "destructive" : "outline"}
                    onClick={() => setTrashMode("purge")}
                    aria-pressed={trashMode === "purge"}
                  >
                    {inspectStrings.purgeModeButton}
                  </Button>
                </div>
                <BulkActionBar
                  rowKind="trashedDataset"
                  filteredCount={trash.length}
                  selectedIds={trashSelected}
                  onSelectAll={() =>
                    setTrashSelected(trash.map((entry) => entry.dataset_id))
                  }
                  onClearSelection={() => setTrashSelected([])}
                  action={trashMode}
                  busy={bulkBusy}
                  results={bulkResults}
                  onConfirm={confirmBulk}
                  onDismissResults={() => setBulkResults(null)}
                  onPreview={trashMode === "purge" ? trashBulkPreview : undefined}
                />
                <div className="mt-3 overflow-hidden rounded-lg border border-[var(--color-border)]">
                  <div className="max-h-48 overflow-auto">
                    <table className="w-full border-collapse text-xs">
                      <caption className="sr-only">
                        {inspectStrings.trashCaptionSrOnly}
                      </caption>
                      <thead className="sticky top-0 bg-[var(--color-muted)]">
                        <tr>
                          <th scope="col" className="px-3 py-2 text-left font-semibold text-[var(--color-foreground)]">
                            <span className="sr-only">{inspectStrings.trashBulkHeaderSrOnly}</span>
                            <span aria-hidden="true">{inspectStrings.bulkHeaderChip}</span>
                          </th>
                          {[
                            inspectStrings.headerName,
                            inspectStrings.headerRows,
                            inspectStrings.headerColumns,
                            inspectStrings.trashHeaderDeleted,
                          ].map((header) => (
                            <th key={header} scope="col" className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]">
                              {header}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {trash.map((entry) => (
                          <tr key={entry.dataset_id} className="border-t border-[var(--color-border)] bg-[var(--color-card)]">
                            <td className="px-3 py-1.5">
                              <input
                                type="checkbox"
                                checked={trashSelected.includes(entry.dataset_id)}
                                onChange={() => toggleTrashRow(entry.dataset_id)}
                                aria-label={fmt(inspectStrings.trashRowSelectTemplate, entry.name)}
                              />
                            </td>
                            <td className="whitespace-nowrap px-3 py-1.5 font-medium text-[var(--color-foreground)]">{entry.name}</td>
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.shape[0]}</td>
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.shape[1]}</td>
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {(entry.deleted_at ?? "").slice(0, 19).replace("T", " ") || "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
        {selectionError !== null ? <div className="mt-3"><ErrorBanner message={selectionError} /></div> : null}
        {selected !== null ? (
          <Card className="mt-4">
            <CardHeader>
              <CardTitle className="text-base">{selected.name}</CardTitle>
              <CardDescription>
                {fmtN(inspectStrings.selectedMetaTemplate, [
                  String(selected.shape[0]),
                  String(selected.shape[1]),
                  String(selected.n_features),
                  selected.target ?? inspectStrings.noTarget,
                  selected.task ?? inspectStrings.inferredTask,
                ])}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="mb-3 flex items-center gap-2">
                {selected.dropped_columns.length > 0 ? (
                  <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
                    {fmt(inspectStrings.droppedBadgeTemplate, String(selected.dropped_columns.length))}
                  </span>
                ) : null}
                {selected.categorical_columns.length > 0 ? (
                  <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
                    {fmt(inspectStrings.categoricalBadgeTemplate, String(selected.categorical_columns.length))}
                  </span>
                ) : null}
                <label className="ml-auto text-xs text-[var(--color-muted-foreground)]">
                  {inspectStrings.rowsPerPageLabel}
                  <select
                    value={previewLimit}
                    onChange={(event) => {
                      const limit = Number(event.target.value);
                      setPreviewLimit(limit);
                      if (selectedId !== null) {
                        void datasetsApi
                          .preview(selectedId, limit)
                          .then(setPreview)
                          .catch((error) => setSelectionError(describeError(error)));
                      }
                    }}
                    className="ml-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 text-xs"
                  >
                    {[10, 25, 50, 100, 500].map((limit) => (
                      <option key={limit} value={limit}>{limit}</option>
                    ))}
                  </select>
                </label>
              </div>
              {preview !== null ? <PreviewTable preview={preview} /> : null}
            </CardContent>
          </Card>
        ) : null}
          <div className="mt-6">
            <DatasetTableToolsPanel
              datasets={datasets}
              selected={selected}
              onRegistered={async (datasetId) => {
                await refreshRegistry();
                await selectDataset(datasetId);
              }}
            />
          </div>
          <div className="mt-4">
            <LegacyDatasetUtilitiesPanel datasets={datasets} selected={selected} />
          </div>
        </>
      )}

      {stage === "validate" && (
        <>
        <Card>
          <CardContent>
            <Button
              size="sm"
              disabled={selectedId === null || profileBusy}
              onClick={() => void handleProfile()}
            >
              <Beaker aria-hidden className="h-4 w-4" />
              {profileBusy ? validateStrings.profilingLabel : validateStrings.profileButton}
            </Button>
            {profileError !== null ? <div className="mt-3"><ErrorBanner message={profileError} /></div> : null}
            {profile !== null ? (
              <div className="mt-4">
                <div className="flex flex-wrap gap-2">
                  {["n", "n_var", "n_cells", "n_cells_missing", "n_duplicates", "memory_bytes"].map((key) => {
                    const value = profile[key];
                    return value === undefined ? null : (
                      <span key={key} className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                        {key}: {String(value)}
                      </span>
                    );
                  })}
                </div>
                <ProfileVariables profile={profile} />
              </div>
            ) : (
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                {validateStrings.emptyState}
              </p>
            )}
          </CardContent>
        </Card>
        <div className="mt-4">
          <DataQualityCard
            datasetId={selectedId}
            target={selected?.target ?? null}
          />
        </div>
        </>
      )}

      {stage === "clean" && (
        <>
        <Card>
          <CardContent>
            {selected === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {cleanStrings.needDataset}
              </p>
            ) : (
              <div className="grid gap-4 md:grid-cols-3">
                <ColumnChips
                  title={featureSelectionStrings.chipsKeptTitle}
                  columns={selected.feature_names}
                />
                <ColumnChips
                  title={featureSelectionStrings.chipsCategoricalTitle}
                  columns={selected.categorical_columns}
                />
                <ColumnChips
                  title={featureSelectionStrings.chipsDroppedTitle}
                  columns={selected.dropped_columns}
                />
                <p className="col-span-full text-xs text-[var(--color-muted-foreground)]">
                  {featureSelectionStrings.loaderPolicyNote}
                </p>
              </div>
            )}

            {selected !== null ? (
              <div className="mt-4 rounded-lg border border-[var(--color-border)] p-4">
                <div className="flex items-center gap-2">
                  <FlaskConical aria-hidden className="h-4 w-4 text-[var(--color-primary)]" />
                  <span className="text-sm font-medium text-[var(--color-foreground)]">
                    {cleanStrings.standardizeTitle}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap items-end gap-3">
                  <label className="text-sm">
                    <span className="mb-1 block font-medium text-[var(--color-foreground)]">{cleanStrings.smilesColumnLabel}</span>
                    <select
                      value={stdColumn}
                      onChange={(event) => setStdColumn(event.target.value)}
                      className="w-44 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                    >
                      <option value="">select…</option>
                      {selectedColumns.map((name) => (
                        <option key={name} value={name}>{name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                    <input
                      type="checkbox"
                      checked={stdTautomer}
                      onChange={(event) => setStdTautomer(event.target.checked)}
                      className="h-4 w-4 rounded border-[var(--color-border)]"
                    />
                    {cleanStrings.tautomerCheck}
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                    <input
                      type="checkbox"
                      checked={stdChain}
                      onChange={(event) => setStdChain(event.target.checked)}
                      className="h-4 w-4 rounded border-[var(--color-border)]"
                    />
                    {cleanStrings.chainCheck}
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                    <input
                      type="checkbox"
                      checked={stdNeutralize}
                      onChange={(event) => setStdNeutralize(event.target.checked)}
                      className="h-4 w-4 rounded border-[var(--color-border)]"
                    />
                    {cleanStrings.unchargeCheck}
                  </label>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={selectedId === null || stdColumn === "" || (!stdChain && !stdTautomer) || stdBusy}
                    onClick={() => void handleStandardize()}
                  >
                    {stdBusy ? cleanStrings.submittingLabel : cleanStrings.standardizeButton}
                  </Button>
                </div>
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {cleanStrings.standardizeNote}
                </p>
                {stdError !== null ? <div className="mt-3"><ErrorBanner message={stdError} /></div> : null}
                {stdJobId !== null ? (
                  <div className="mt-3">
                    <JobRunCard jobId={stdJobId} resultLabel="the standardization report" onResult={handleStandardizeResult} />
                  </div>
                ) : null}

                {stdReport !== null ? (
                  <div className="mt-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)]/40 p-4">
                    <p className="text-xs text-[var(--color-muted-foreground)]">
                      {stdReport.counts.n_rows} rows → {stdReport.counts.changed} changed ·{" "}
                      {stdReport.counts.unchanged} unchanged · {stdReport.counts.rejected} rejected
                      {" "}(ops: {stdReport.ops.join(", ") || "—"})
                    </p>
                    {/* part23 §2.1 — the one shared rejected-rows table
                        (this lane's own markup, extracted unchanged) */}
                    <RejectedRowsTable rejected={stdReport.rejected} />
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <span className="text-xs text-[var(--color-muted-foreground)]">
                        derived dataset: {stdReport.dataset.name} ({stdReport.dataset.dataset_id}) ·{" "}
                        {stdReport.dataset.shape[0]} × {stdReport.dataset.shape[1]} · provenance
                        {" "}kind "standardized" from {stdReport.source_dataset_id} — the source is untouched
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void selectDataset(stdReport.dataset.dataset_id)}
                      >
                        {cleanStrings.selectDerivedButton}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {selected !== null ? (
              <div className="mt-4 rounded-lg border border-[var(--color-border)] p-4">
                <div className="flex items-center gap-2">
                  <Beaker aria-hidden className="h-4 w-4 text-[var(--color-primary)]" />
                  <span className="text-sm font-medium text-[var(--color-foreground)]">
                    {cleanStrings.endpointTitle}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap items-end gap-3">
                  <label className="text-sm">
                    <span className="mb-1 block font-medium text-[var(--color-foreground)]">{cleanStrings.endpointColumnLabel}</span>
                    <select
                      value={epColumn}
                      onChange={(event) => setEpColumn(event.target.value)}
                      className="w-52 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                    >
                      <option value="">{cleanStrings.endpointAutoOption}</option>
                      {selectedColumns.map((name) => (
                        <option key={name} value={name}>{name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-sm">
                    <span className="mb-1 block font-medium text-[var(--color-foreground)]">{cleanStrings.unitLabel}</span>
                    <select
                      value={epUnit}
                      onChange={(event) => {
                        const next = event.target.value as typeof epUnit;
                        setEpUnit(next);
                      }}
                      className="w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                    >
                      {(["nM", "uM", "µM", "mM", "M", "pM"] as const).map((unit) => (
                        <option key={unit} value={unit}>{unit}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-sm">
                    <span className="mb-1 block font-medium text-[var(--color-foreground)]">{cleanStrings.outputColumnLabel}</span>
                    <input
                      value={epOutCol}
                      onChange={(event) => setEpOutCol(event.target.value)}
                      aria-label={cleanStrings.outputColumnAria}
                      className="w-32 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="text-sm">
                    <span className="mb-1 block font-medium text-[var(--color-foreground)]">{cleanStrings.duplicateSmilesLabel}</span>
                    <select
                      value={epAggregate}
                      onChange={(event) => {
                        const next = event.target.value as typeof epAggregate;
                        setEpAggregate(next);
                      }}
                      className="w-28 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                    >
                      {(["median", "mean", "first", "keep"] as const).map((rule) => (
                        <option key={rule} value={rule}>{rule}</option>
                      ))}
                    </select>
                  </label>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={selectedId === null || epOutCol.trim() === "" || epBusy}
                    onClick={() => void handleEndpoint()}
                  >
                    {epBusy ? cleanStrings.preparingLabel : cleanStrings.prepareButton}
                  </Button>
                </div>
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {cleanStrings.endpointNote}
                </p>
                {epError !== null ? <div className="mt-3"><ErrorBanner message={epError} /></div> : null}
                {epReport !== null ? (
                  <div className="mt-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)]/40 p-4">
                    <p className="text-xs text-[var(--color-muted-foreground)]">
                      {epReport.report.rows_in} rows in → {epReport.report.rows_out} out · valid {epReport.report.rows_valid} · unparsable {epReport.report.rows_unparsable} · missing SMILES {epReport.report.rows_missing_smiles} · above {epReport.report.upper_limit} {epReport.report.unit}: {epReport.report.rows_out_of_range} · censored magnitudes used {epReport.report.rows_censored} · duplicates collapsed {epReport.report.duplicates_collapsed} ({epReport.report.aggregate})
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <span className="text-xs text-[var(--color-muted-foreground)]">
                        derived dataset: {epReport.dataset.name} ({epReport.dataset.dataset_id}) ·{" "}
                        {epReport.dataset.shape[0]} × {epReport.dataset.shape[1]} · target {epReport.dataset.target}{" "}
                        ({epReport.dataset.task}) · provenance kind &quot;endpoint-prepared&quot; from {epReport.source_dataset_id} — the source is untouched
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void selectDataset(epReport.dataset.dataset_id)}
                      >
                        {cleanStrings.selectDerivedButton}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
            {selected !== null && selectedId !== null ? (
              <div className="mt-4">
                <SarPanel datasetId={selectedId} columns={selectedColumns} />
                <div className="mt-4">
                  <ScaffoldNetworkPanel datasetId={selectedId} columns={selectedColumns} />
                </div>
                <div className="mt-4">
                  <SimilarityPanel datasetId={selectedId} columns={selectedColumns} onResult={setSimilarityResult} />
                </div>
                <div className="mt-4">
                  <ActiveLearningPanel datasets={datasets} selectedId={selectedId} />
                </div>
                <div className="mt-4">
                  <MultitaskPanel datasets={datasets} selectedId={selectedId} />
                </div>
                <div className="mt-4">
                  <TransferPanel datasets={datasets} selectedId={selectedId} />
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <TableToolsPanel />
            <StructureConverterPanel />
          </CardContent>
        </Card>
        </>
      )}

      {stage === "descriptor-generation" && (
        <>
        <Card>
          <CardContent>
            {/* part23 §2.1 — the source toggle: the pulled dataset
                column (the historical bridge, unchanged) or direct
                SMILES input (no dataset needed) */}
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-sm">
                <span className="mb-1 block font-medium text-[var(--color-foreground)]">{descriptorStrings.smilesSourceLabel}</span>
                <select
                  value={smilesSource}
                  onChange={(event) => setSmilesSource(event.target.value as "column" | "direct")}
                  className="w-44 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                >
                  <option value="column">{descriptorStrings.sourceOptionColumn}</option>
                  <option value="direct">{descriptorStrings.sourceOptionDirect}</option>
                </select>
              </label>
            </div>
            {smilesSource === "column" ? (
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <label className="text-sm">
                  <span className="mb-1 block font-medium text-[var(--color-foreground)]">{descriptorStrings.smilesColumnLabel}</span>
                  <select
                    value={smilesColumn}
                    onChange={(event) => setSmilesColumn(event.target.value)}
                    className="w-44 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                  >
                    <option value="">select…</option>
                    {selectedColumns.map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </label>
                <Button size="sm" variant="outline" disabled={selectedId === null || smilesColumn === "" || columnBusy} onClick={() => void handlePullColumn()}>
                  {columnBusy ? descriptorStrings.pullingLabel : descriptorStrings.pullButton}
                </Button>
                {column !== null ? (
                  <span className="text-xs text-[var(--color-muted-foreground)]">
                    {column.returned}/{column.n_rows} values ({column.dtype})
                    {column.truncated ? " — truncated at the chemistry engine's own 500-smiles cap" : ""}
                  </span>
                ) : null}
              </div>
            ) : (
              <div className="mt-3">
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-[var(--color-foreground)]">{descriptorStrings.directInputLabel}</span>
                  <textarea
                    value={directSmiles}
                    onChange={(event) => {
                      setDirectSmiles(event.target.value);
                      setDirectSmilesError(null);
                    }}
                    rows={5}
                    placeholder={"CCO\nCCC\nc1ccccc1"}
                    className="max-h-48 w-full overflow-y-auto rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-sm"
                  />
                </label>
                <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                  {descriptorStrings.directNote}
                </p>
                {directCount > 0 ? (
                  <p
                    role={directOverCap ? "alert" : undefined}
                    className={
                      directOverCap
                        ? "mt-1 text-xs text-[var(--color-destructive)]"
                        : "mt-1 text-xs text-[var(--color-muted-foreground)]"
                    }
                  >
                    {fmt(descriptorStrings.directCountTemplate, String(directCount))}
                    {directOverCap
                      ? fmt(descriptorStrings.overCapSuffixTemplate, String(CHEMISTRY_MAX_SMILES))
                      : descriptorStrings.withinCapSuffix}
                  </p>
                ) : null}
                {directSmilesError !== null ? (
                  <p role="alert" className="mt-1 text-xs text-[var(--color-destructive)]">
                    {directSmilesError}
                  </p>
                ) : null}
              </div>
            )}
            {columnError !== null ? <div className="mt-3"><ErrorBanner message={columnError} /></div> : null}

            {smilesSource === "direct" || smiles.length > 0 ? (
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <div className="rounded-lg border border-[var(--color-border)] p-4">
                  <div className="flex items-center gap-2">
                    <FlaskConical aria-hidden className="h-4 w-4 text-[var(--color-primary)]" />
                    <span className="text-sm font-medium text-[var(--color-foreground)]">{descriptorStrings.descriptorsTitle}</span>
                  </div>
                  {/* part23 Stage D §6.4 — the panel's one scientific
                      explanation: what/why/output. */}
                  <p className="mt-1 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
                    {descriptorStrings.descriptorsNote}
                  </p>
                  <label className="mt-3 block text-xs text-[var(--color-muted-foreground)]">
                    {descriptorStrings.descriptorSetLabel}
                    <select
                      value={descriptorSet}
                      onChange={(event) => setDescriptorSet(event.target.value as typeof descriptorSet)}
                      className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    >
                      <option value="morgan">Morgan (RDKit)</option>
                      <option value="rdkit_all">RDKit descriptors (all)</option>
                      <option value="mordred">Mordred</option>
                    </select>
                  </label>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <Button
                      size="sm"
                      disabled={
                        descriptorBusy ||
                        (smilesSource === "direct" && directOverCap) ||
                        (catalogColumns !== null &&
                          catalogColumns.length > 0 &&
                          descriptorSet !== "rdkit_all")
                      }
                      onClick={() => void handleDescriptors()}
                    >
                      {descriptorBusy ? descriptorStrings.submittingLabel : descriptorStrings.computeDescriptorsButton}
                    </Button>
                    {/* part23 §2.1 — the configuration preview: the exact
                        selection the button above will send */}
                    <span className="text-xs text-[var(--color-muted-foreground)]">
                      {fmt(descriptorStrings.descriptorSetPreviewTemplate, descriptorSet)}
                    </span>
                  </div>
                  {catalogColumns !== null && catalogColumns.length > 0 && descriptorSet !== "rdkit_all" ? (
                    <p className="mt-2 text-xs text-[var(--color-muted-foreground)]" role="status">
                      {descriptorStrings.exactColumnNote}
                    </p>
                  ) : null}
                  <div className="mt-3">
                    <DescriptorCatalogPanel
                      nRows={
                        smilesSource === "column" ? smiles.length : directCount
                      }
                      onApplyColumns={(ids) => {
                        setCatalogFingerprintSelection(null);
                        setDescriptorSet("rdkit_all");
                        setCatalogColumns([...ids]);
                      }}
                      onApplyCatalogFeatures={applyCatalogFeatures}
                      catalogApplyReady={selectedId !== null && smilesColumn !== ""}
                    />
                    {catalogColumns !== null ? (
                      <p className="mt-2 text-xs text-[var(--color-muted-foreground)]" role="status">
                        {fmt(descriptorStrings.catalogAppliedTemplate, String(catalogColumns.length))}
                        {" "}
                        <button
                          type="button"
                          className="underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
                          onClick={() => setCatalogColumns(null)}
                        >
                          {descriptorStrings.clearButton}
                        </button>
                      </p>
                    ) : null}
                  </div>
                  {descriptorFrame !== null ? (
                    <div className="mt-3">
                      <p className="text-xs text-[var(--color-muted-foreground)]">
                        {descriptorFrame.shape[0]} molecules ×{" "}
                        {descriptorFrame.shape[1]} descriptor columns
                        {" "}(first 20 rows shown)
                      </p>
                      <div className="mt-2 overflow-hidden rounded-md border border-[var(--color-border)]">
                        <div className="max-h-48 overflow-auto">
                          <table className="w-full border-collapse text-[11px]">
                            <thead className="sticky top-0 bg-[var(--color-muted)]">
                              <tr>
                                <th scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold">SMILES</th>
                                {descriptorFrame.columns.slice(0, 6).map((name) => (
                                  <th key={name} scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold">{name}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {descriptorFrame.rows.slice(0, 20).map((row, i) => (
                                <tr key={i} className="border-t border-[var(--color-border)]">
                                  {row.slice(0, 7).map((cell, j) => (
                                    <td key={j} className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">
                                      {cell === null || cell === undefined ? "—" : typeof cell === "number" && !Number.isInteger(cell) ? cell.toFixed(4) : String(cell)}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                      {/* part23 §2.1 — the per-row rejects (either source
                          mode): the register lane's own honest table */}
                      <RejectedRowsTable rejected={descriptorFrame.rejected} />
                      {/* part23 §2.1 — the missing-value statistics over
                          the previewed rows (null = the frame's NaN) */}
                      {descriptorMissingSummary !== null ? (
                        <div className="mt-2 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/40 p-3">
                          <p className="text-xs font-medium text-[var(--color-foreground)]">
                            Missing-value statistics — over the {descriptorMissingSummary.rowCount} previewed rows
                          </p>
                          <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                            {descriptorMissingSummary.totalNulls} null cells ·{" "}
                            {descriptorMissingSummary.columnsWithMissing} of{" "}
                            {descriptorMissingSummary.columnCount} columns carry missing values
                            {descriptorMissingSummary.missingColumns.length > 0 ? " · worst columns:" : ""}
                          </p>
                          {descriptorMissingSummary.missingColumns.length > 0 ? (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {descriptorMissingSummary.missingColumns.slice(0, 8).map((entry) => (
                                <span
                                  key={entry.name}
                                  className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]"
                                >
                                  {entry.name}: {entry.count}
                                </span>
                              ))}
                            </div>
                          ) : null}
                          {/* part23 §5.1 — the missing-value plot: one
                              horizontal bar per column that carries
                              missing cells (worst first), the honest
                              stated note when the frame carries none */}
                          {missingChartColumns.length > 0 ? (
                            <div className="mt-2">
                              <PlotlyFigure
                                data={[
                                  {
                                    type: "bar",
                                    orientation: "h",
                                    name: "missing cells",
                                    x: missingChartColumns.map((entry) => entry.count),
                                    y: missingChartColumns.map((entry) => entry.name),
                                    customdata: missingChartColumns.map(
                                      (entry) => [
                                        entry.name,
                                        entry.count,
                                        descriptorMissingSummary.rowCount,
                                      ],
                                    ),
                                    hovertemplate:
                                      "%{customdata[0]}: %{customdata[1]} / %{customdata[2]} rows missing<extra></extra>",
                                  },
                                ]}
                                layout={{
                                  hovermode: "closest",
                                  xaxis: { title: { text: "missing cells (count)" } },
                                  yaxis: { title: { text: "column" } },
                                  margin: { l: 140, r: 16, t: 24, b: 36 },
                                }}
                                height={Math.min(
                                  320,
                                  110 + missingChartColumns.length * 22,
                                )}
                                ariaLabel={
                                  descriptorMissingSummary.missingColumns.length >
                                  MISSING_CHART_MAX_COLUMNS
                                    ? `the ${MISSING_CHART_MAX_COLUMNS} worst columns by missing cells (of ${descriptorMissingSummary.missingColumns.length}), horizontal bars`
                                    : `the ${missingChartColumns.length} columns carrying missing cells, horizontal bars`
                                }
                                emptyHint="no columns carry missing values — nothing to plot"
                              />
                              {descriptorMissingSummary.missingColumns.length >
                              MISSING_CHART_MAX_COLUMNS ? (
                                <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                                  showing the worst {MISSING_CHART_MAX_COLUMNS} of{" "}
                                  {descriptorMissingSummary.missingColumns.length}{" "}
                                  columns with missing values — the computed-frame
                                  export below carries the full table
                                </p>
                              ) : null}
                            </div>
                          ) : (
                            <p className="mt-2 text-[11px] text-[var(--color-muted-foreground)]">
                              no missing values detected — nothing to plot
                            </p>
                          )}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
                <div className="rounded-lg border border-[var(--color-border)] p-4">
                  <div className="flex items-center gap-2">
                    <Fingerprint aria-hidden className="h-4 w-4 text-[var(--color-primary)]" />
                    <span className="text-sm font-medium text-[var(--color-foreground)]">{descriptorStrings.fingerprintsTitle}</span>
                  </div>
                  {/* part23 Stage D §6.4 — the panel's one scientific
                      explanation: what a fingerprint is, why it is
                      used, what the output is. */}
                  <p className="mt-1 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
                    {descriptorStrings.fingerprintsNote}
                  </p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <label className="text-xs text-[var(--color-muted-foreground)]">
                      kind
                      <select
                        value={fpKind}
                        onChange={(event) => {
                          setCatalogFingerprintSelection(null);
                          setFpKind(event.target.value as typeof fpKind);
                        }}
                        className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                      >
                        <option value="morgan">Morgan</option>
                        <option value="rdkit">RDKit topological</option>
                        <option value="atom_pair">Atom pair</option>
                        <option value="avalon">Avalon</option>
                      </select>
                    </label>
                    {/* part23 Stage D §6.3 — the two fingerprint knobs
                        ride the shared SuggestedValueInput: the
                        suggestions are the scientifically conventional
                        starting points, the typed range is the API's
                        own (chemistry.py FingerprintsRequest /
                        FramesRegisterRequest: radius ge=0 le=6,
                        n_bits gt=32 le=16384). */}
                    <SuggestedValueInput
                      label={descriptorStrings.morganRadiusLabel}
                      explanation={descriptorStrings.morganRadiusExplanation}
                      value={radius}
                      onChange={(value) => {
                        if (value !== null) {
                          setCatalogFingerprintSelection(null);
                          setRadius(value);
                        }
                      }}
                      suggestions={[0, 1, 2, 3]}
                      min={0}
                      max={6}
                      integer
                      defaultValue={2}
                    />
                    <SuggestedValueInput
                      label={descriptorStrings.fingerprintBitsLabel}
                      explanation={descriptorStrings.fingerprintBitsExplanation}
                      value={nBits}
                      onChange={(value) => {
                        if (value !== null) {
                          setCatalogFingerprintSelection(null);
                          setNBits(value);
                        }
                      }}
                      suggestions={[512, 1024, 2048, 4096]}
                      min={NBITS_MIN}
                      max={NBITS_MAX}
                      integer
                      defaultValue={2048}
                    />
                    <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                      <input
                        type="checkbox"
                        checked={asCounts}
                        onChange={(event) => {
                          setCatalogFingerprintSelection(null);
                          setAsCounts(event.target.checked);
                        }}
                        className="h-4 w-4 rounded border-[var(--color-border)]"
                      />
                      count representation
                    </label>
                    {fpKind === "morgan" ? (
                      <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                        <input
                          type="checkbox"
                          checked={includeChirality}
                          onChange={(event) => {
                            setCatalogFingerprintSelection(null);
                            setIncludeChirality(event.target.checked);
                          }}
                          className="h-4 w-4 rounded border-[var(--color-border)]"
                        />
                        include chirality
                      </label>
                    ) : null}
                  </div>
                  {fpKind === "morgan" ? (
                    <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                      Chirality (morgan only): off keeps the historical
                      vectors byte-identical; on folds stereochemistry-annotated
                      environments into distinct bits — an enantiomer pair
                      becomes distinguishable. Changing it mid-workflow changes
                      feature semantics, so computed matrices from the other
                      setting are not comparable.
                    </p>
                  ) : null}
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <Button
                      size="sm"
                      disabled={
                        fingerprintBusy ||
                        nBitsInvalid ||
                        radiusInvalid ||
                        (smilesSource === "direct" && directOverCap)
                      }
                      onClick={() => void handleFingerprints()}
                    >
                      {fingerprintBusy ? descriptorStrings.submittingLabel : descriptorStrings.generateFingerprintsButton}
                    </Button>
                    {/* part23 §2.1 — the configuration preview: the exact
                        knobs the button above will send */}
                    <span className="text-xs text-[var(--color-muted-foreground)]">
                      {FP_KIND_LABELS[fpKind]} ·{" "}
                      {radiusInvalid ? "radius (invalid)" : `radius ${radius}`} ·{" "}
                      {nBitsInvalid ? "bits (invalid)" : `${nBits} bits`}{" "}
                      · counts {asCounts ? "on" : "off"}
                      {fpKind === "morgan" && includeChirality
                        ? " · chirality on"
                        : ""}
                    </span>
                  </div>
                  {fpMatrix !== null ? (
                    <div className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                      <p>
                        {fpMatrix.shape[0]} × {fpMatrix.shape[1]} matrix ·{" "}
                        {fpMatrix.dtype} · {fpMatrix.invalid_indices.length} invalid SMILES
                        {" "}(first molecule, first 64 bits:)
                      </p>
                      <div className="mt-2 flex flex-wrap gap-0.5">
                        {(fpMatrix.matrix[0] ?? []).slice(0, 64).map((bit, i) => (
                          <span
                            key={i}
                            className={`inline-flex h-4 w-4 items-center justify-center rounded-[2px] text-[9px] ${
                              bit > 0
                                ? "bg-[var(--color-primary)] text-[var(--color-primary-foreground)]"
                                : "bg-[var(--color-muted)] text-[var(--color-muted-foreground)]"
                            }`}
                          >
                            {bit > 9 ? "+" : bit}
                          </span>
                        ))}
                      </div>
                      {/* part23 §2.1 — the per-row rejects (either source
                          mode): the register lane's own honest table */}
                      <RejectedRowsTable rejected={fpMatrix.rejected} />
                    </div>
                  ) : null}
                </div>
              </div>
            ) : (
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                {descriptorStrings.needSmiles}
              </p>
            )}
            {chemError !== null ? <div className="mt-3"><ErrorBanner message={chemError} /></div> : null}
            {chemJobId !== null ? (
              <div className="mt-3">
                <JobRunCard key={chemJobId} jobId={chemJobId} resultLabel="the featurization payload" onResult={handleChemResult} />
              </div>
            ) : null}

            {/* part23 §2.1 — the computed-frame export: the last
                computed table registers as a real artifact through the
                rows-based table-export service (stage 8's own
                busy/digest/error pattern mirrored) */}
            {descriptorFrame !== null || fpMatrix !== null ? (
              <div className="mt-4 rounded-lg border border-[var(--color-border)] p-4">
                <div className="flex items-center gap-2">
                  <ArrowDownToLine aria-hidden className="h-4 w-4 text-[var(--color-primary)]" />
                  <span className="text-sm font-medium text-[var(--color-foreground)]">Export the computed frame</span>
                </div>
                <div className="mt-3 flex flex-wrap items-end gap-3">
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    table format
                    <select
                      value={computedExportFormat}
                      onChange={(event) =>
                        setComputedExportFormat(event.target.value as typeof computedExportFormat)
                      }
                      className="mt-1 w-28 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    >
                      <option value="csv">CSV</option>
                      <option value="tsv">TSV</option>
                      <option value="xlsx">XLSX</option>
                    </select>
                  </label>
                  <Button
                    size="sm"
                    disabled={computedExportBusy}
                    onClick={() => void handleComputedExport()}
                  >
                    {computedExportBusy ? "Exporting…" : "Export computed frame"}
                  </Button>
                  {computedExportArtifact !== null ? (
                    <Button size="sm" variant="outline" onClick={() => void handleComputedDownload()}>
                      <ArrowDownToLine aria-hidden className="h-4 w-4" />
                      Download {computedExportArtifact.filename}
                    </Button>
                  ) : null}
                </div>
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {descriptorFrame !== null
                    ? `the descriptor frame — ${descriptorFrame.rows.length} rows × ${descriptorFrame.columns.length} columns`
                    : `the fingerprint matrix — ${fpMatrix?.matrix.length ?? 0} rows × ${fpMatrix?.shape[1] ?? 0} bits`}
                  {" "}registers as a real table artifact through the
                  rows-based table-export lane, then downloads through
                  the same digest-verified lane as the stage-8 export.
                </p>
                {computedExportError !== null ? (
                  <div className="mt-3"><ErrorBanner message={computedExportError} /></div>
                ) : null}
                {computedExportArtifact !== null ? (
                  <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                    artifact {computedExportArtifact.artifact_id} ·{" "}
                    {computedExportArtifact.size_bytes} bytes · sha256{" "}
                    {computedExportArtifact.sha256.slice(0, 16)}… — the download
                    rides the token-header lane and verifies the served
                    digest.
                  </p>
                ) : null}
                {computedDigestStatus !== null ? (
                  <p className="mt-2 text-xs font-medium text-[var(--color-foreground)]">{computedDigestStatus}</p>
                ) : null}
              </div>
            ) : null}

            {/* stage 5 (DS-3): the register lane — the featurized frame as a
                NEW derived dataset, closing the SMILES→features→model loop */}
            <div className="mt-4 rounded-lg border border-[var(--color-border)] p-4">
              <div className="flex items-center gap-2">
                <Layers aria-hidden className="h-4 w-4 text-[var(--color-primary)]" />
                <span className="text-sm font-medium text-[var(--color-foreground)]">Register as derived dataset</span>
              </div>
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  featurization
                  <select
                    value={regFeaturization}
                    onChange={(event) => {
                      setCatalogFingerprintSelection(null);
                      setRegFeaturization(event.target.value as RegisterFeaturization);
                    }}
                    className="mt-1 w-56 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  >
                    <option value="descriptors">descriptors (the set picked above)</option>
                    <option value="fingerprints">fingerprints (the knobs picked above)</option>
                    {/* R433 + Mordred 3D: the 21-family engine; the legacy
                        20-family subset remains the compute default. */}
                    <option value="feature-frame">feature-frame (the playground families)</option>
                  </select>
                </label>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={selectedId === null || smilesColumn === "" || regBusy || nBitsInvalid || radiusInvalid || (regFeaturization === "feature-frame" && (ffFamilies.length === 0 || (ffNeedsConformers && !ffConformerCountValid)))}
                  onClick={() => void handleRegisterFrames()}
                >
                  {regBusy ? "Registering…" : "Register as derived dataset"}
                </Button>
              </div>
              {regFeaturization === "feature-frame" ? (
                <div className="mt-3">
                  <p className="text-xs text-[var(--color-muted-foreground)]">
                    The retired playground&apos;s Feature factory: pick the exact
                    engine families (the radius/bits/chirality knobs picked above
                    ride the Morgan-style families; the fixed-width families
                    ignore them). shape_3d, mordred_3d and rism are EXPENSIVE per molecule.
                  </p>
                  <div className="mt-2 grid max-h-48 gap-1 overflow-y-auto rounded-md border border-[var(--color-border)] p-2 sm:grid-cols-2 lg:grid-cols-3">
                    {FEATURE_FRAME_FAMILIES.map((family) => {
                      const checked = ffFamilies.includes(family);
                      return (
                        <label key={family} className="flex items-center gap-2 text-xs text-[var(--color-foreground)]">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              setCatalogFingerprintSelection(null);
                              setFfFamilies((current) =>
                                current.includes(family)
                                  ? current.filter((f) => f !== family)
                                  : [...current, family],
                              );
                            }}
                            className="h-3.5 w-3.5"
                          />
                          {family === "mordred_3d" ? "mordred_3d (WHIM/RDF + 3D)" : family}
                        </label>
                      );
                    })}
                  </div>
                  {ffNeedsConformers ? (
                    <div className="mt-3 max-w-xs">
                      <label className="block text-xs text-[var(--color-muted-foreground)]">
                        3D conformers per molecule (1–10)
                        <input
                          aria-label="3D conformers per molecule (1–10)"
                          type="number"
                          min={1}
                          max={10}
                          step={1}
                          inputMode="numeric"
                          value={ffConformerText}
                          onChange={(event) => {
                            setCatalogFingerprintSelection(null);
                            setFfConformerText(event.target.value);
                          }}
                          className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                        />
                      </label>
                      {!ffConformerCountValid ? (
                        <p role="alert" className="mt-1 text-xs text-[var(--color-destructive)]">
                          3D conformers must be an integer from 1 to 10.
                        </p>
                      ) : (
                        <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                          Used by shape_3d and mordred_3d. Higher counts increase per-molecule embedding and optimization cost.
                        </p>
                      )}
                    </div>
                  ) : null}
                  {/* part27 Phase 9 — the pre-run plan estimate: the
                      engine's own widths, the family-aware control
                      schema, the honest memory arithmetic */}
                  {ffEstimate !== null ? (
                    <div
                      className="mt-2 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/40 p-2"
                      data-testid="ff-estimate"
                    >
                      <p className="text-xs text-[var(--color-muted-foreground)]">
                        plan for {ffEstimate.nRows} rows:{" "}
                        {ffEstimate.columns} feature columns ·{" "}
                        {(ffEstimate.estimatedBytes / (1024 * 1024)).toFixed(1)} MB
                        frame estimate ({ffEstimate.columns} × {ffEstimate.nRows} ×{" "}
                        {ffEstimate.itemsizeBytes} B — transient copies excluded)
                      </p>
                      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--color-muted-foreground)]">
                        {Object.entries(ffEstimate.families).map(([family, entry]) => (
                          <li key={family}>
                            {family}: {entry.width} columns
                            {entry.controls.length > 0
                              ? ` (knobs: ${entry.controls.join(", ")})`
                              : " (fixed width — no knob)"}
                            {entry.cost === "expensive_per_molecule"
                              ? " — EXPENSIVE per molecule (3D embedding / descriptor evaluation)"
                              : ""}
                          </li>
                        ))}
                      </ul>
                      <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                        {ffEstimate.note}
                      </p>
                    </div>
                  ) : null}
                  {ffEstimateError !== null ? (
                    <p className="mt-2 text-xs text-[var(--color-muted-foreground)]" data-testid="ff-estimate-error">
                      estimate unavailable: {ffEstimateError}
                    </p>
                  ) : null}
                </div>
              ) : null}
              {catalogFingerprintSelection !== null ? (
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]" role="status">
                  {descriptorStrings.catalogSelectionReadyNote}
                </p>
              ) : null}
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                The engine re-reads the source column server-side (row-aligned)
                and registers a NEW derived dataset: every source column (the
                target included) plus the appended feature columns — the
                source dataset is never modified. Rows the engine rejects are
                reported, never silently dropped. Continue in Machine Learning
                to train over the featurized frame.
              </p>
              {regError !== null ? <div className="mt-3"><ErrorBanner message={regError} /></div> : null}
              {regJobId !== null ? (
                <div className="mt-3">
                  <JobRunCard jobId={regJobId} resultLabel="the registration report" onResult={handleRegisterFramesResult} />
                </div>
              ) : null}

              {ffReport !== null ? (
                <div className="mt-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)]/40 p-4">
                  <p className="text-xs text-[var(--color-muted-foreground)]">
                    {ffReport.counts.n_rows} rows → {ffReport.counts.n_kept} kept ·{" "}
                    {ffReport.counts.n_rejected} rejected · {ffReport.counts.n_features}{" "}
                    feature columns appended (feature-frame)
                  </p>
                  <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--color-muted-foreground)]">
                    {Object.entries(ffReport.familiesColumns).map(([family, columns]) => (
                      <li key={family}>
                        {family}: {columns} columns
                        {/* part27 Phase 9 — the per-family honest
                            failure counts (the 3D convergence/failure
                            counts): visible only when non-zero, never
                            silently absorbed */}
                        {(ffReport.familiesFailures[family] ?? 0) > 0
                          ? ` — ${ffReport.familiesFailures[family]} rows failed this family's pipeline (kept as NaN)`
                          : ""}
                      </li>
                    ))}
                  </ul>
                  <RejectedRowsTable rejected={ffReport.rejected} />
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <span className="text-xs text-[var(--color-muted-foreground)]">
                      derived dataset: {ffReport.dataset.name} ({ffReport.dataset.dataset_id}) ·{" "}
                      {ffReport.dataset.shape[0]} × {ffReport.dataset.shape[1]} · provenance{" "}
                      kind "derived-feature-frame" from{" "}
                      {ffReport.source_dataset_id} — the source is untouched
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void selectDataset(ffReport.dataset.dataset_id)}
                    >
                      Select the derived dataset
                    </Button>
                    {onNavigate !== undefined ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onNavigate("machine-learning")}
                      >
                        Continue in Machine Learning
                      </Button>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {regReport !== null ? (
                <div className="mt-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)]/40 p-4">
                  <p className="text-xs text-[var(--color-muted-foreground)]">
                    {regReport.counts.n_rows} rows → {regReport.counts.kept} kept ·{" "}
                    {regReport.counts.rejected} rejected · {regReport.counts.features_appended}{" "}
                    feature columns appended ({regReport.featurization})
                  </p>
                  {/* part23 §2.1 — the one shared rejected-rows table
                      (this lane's own markup, extracted unchanged) */}
                  <RejectedRowsTable rejected={regReport.rejected} />
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <span className="text-xs text-[var(--color-muted-foreground)]">
                      derived dataset: {regReport.dataset.name} ({regReport.dataset.dataset_id}) ·{" "}
                      {regReport.dataset.shape[0]} × {regReport.dataset.shape[1]} · provenance
                      {" "}kind "{regReport.featurization === "descriptors" ? "derived-descriptors" : "derived-fingerprints"}" from{" "}
                      {regReport.source_dataset_id} — the source is untouched
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void selectDataset(regReport.dataset.dataset_id)}
                    >
                      Select the derived dataset
                    </Button>
                    {onNavigate !== undefined ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onNavigate("machine-learning")}
                      >
                        Continue in Machine Learning
                      </Button>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          </CardContent>
        </Card>
        </>
      )}

      {stage === "split-leakage-audit" && (
        <>
        <Card>
          <CardContent>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {splitStrings.strategyLabel}
                <select
                  value={splitStrategy}
                  onChange={(event) => setSplitStrategy(event.target.value as "auto" | SplitStrategy)}
                  className="mt-1 w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                >
                  <option value="auto">auto (stratify toggle)</option>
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
                    {selectedColumns.map((name) => (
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
                    <option value="">select…</option>
                    {selectedColumns.map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </label>
              ) : null}
              {/* part23 Stage D §6.3 — the split knobs ride the shared
                  SuggestedValueInput. test_size/val_size: datasets.py
                  SplitRequest declares an OPEN interval (gt=0.0,
                  lt=1.0) for both, so no closed min/max is mirrored
                  (never invented); 0.2 is the schema's own default.
                  val_size is optional — emptying it rides null (no
                  validation side), exactly the raw input's "none"
                  placeholder semantics. random_state: `int = 42` with
                  no declared bound — none mirrored. */}
              <SuggestedValueInput
                label={splitStrings.testSizeLabel}
                explanation={splitStrings.testSizeExplanation}
                value={testSize}
                onChange={(value) => {
                  if (value !== null) {
                    setTestSize(value);
                  }
                }}
                suggestions={[0.2, 0.25, 0.3]}
                step={0.05}
                defaultValue={0.2}
              />
              <SuggestedValueInput
                label={splitStrings.valSizeLabel}
                explanation={splitStrings.valSizeExplanation}
                value={valSize}
                onChange={setValSize}
                suggestions={[0.1, 0.2, 0.25]}
                step={0.05}
              />
              <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                <input
                  type="checkbox"
                  checked={stratify}
                  disabled={splitStrategy !== "auto"}
                  onChange={(event) => setStratify(event.target.checked)}
                  className="h-4 w-4"
                />
                {splitStrings.stratifyCheck}{splitStrategy !== "auto" ? splitStrings.stratifyLegacySuffix : ""}
              </label>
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
              <Button
                size="sm"
                disabled={
                  selectedId === null ||
                  splitBusy ||
                  (splitStrategy === "group" && splitGroupColumn === "")
                }
                onClick={() => void handleSplit()}
              >
                {splitBusy ? splitStrings.splittingLabel : splitStrings.splitButton}
              </Button>
            </div>
            {splitStrategy === "group" && splitGroupColumn === "" ? (
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                {splitStrings.groupColumnRequiredNote}
              </p>
            ) : null}
            {splitError !== null ? <div className="mt-3"><ErrorBanner message={splitError} /></div> : null}
            {splitReport !== null ? (
              <div className="mt-4 grid gap-4 md:grid-cols-3">
                {Object.entries(splitReport.sides).map(([name, side]) => (
                  <div key={name} className="rounded-lg border border-[var(--color-border)] p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-[var(--color-foreground)]">{name}</span>
                      <span className="text-xs text-[var(--color-muted-foreground)]">
                        {fmt(splitStrings.sideRowsTemplate, String(side.rows))}
                        {splitReport.group_census !== null &&
                        splitReport.group_census.sides[name] !== undefined
                          ? fmt(
                              splitStrings.sideGroupsSuffixTemplate,
                              String(splitReport.group_census.sides[name].n_groups),
                            )
                          : ""}
                      </span>
                    </div>
                    {side.target_balance !== undefined ? (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {Object.entries(side.target_balance).map(([label, count]) => (
                          <span key={label} className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]">
                            {label}: {count}
                          </span>
                        ))}
                      </div>
                    ) : null}
                    <p className="mt-2 text-[11px] text-[var(--color-muted-foreground)]">
                      {splitReport.strategy !== null
                        ? `strategy=${splitReport.strategy}`
                        : `stratified=${String(splitReport.stratified)}`}{" · "}
                      seed={splitReport.random_state}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                {splitStrings.emptyState}
              </p>
            )}
            {/* part23 §5.1 — the split diagnostics plot: the side sizes
                as bars, plus one grouped bar trace per target-balance
                label the report actually carries (a side without the
                label leaves an honest gap, never a zero) */}
            {splitReport !== null ? (
              <div className="mt-4">
                <p className="text-xs font-medium text-[var(--color-foreground)]">
                  {splitStrings.diagnosticsTitle}
                  {splitChartTraces.length > 1
                    ? splitStrings.diagnosticsBalanceSuffix
                    : ""}
                </p>
                <div className="mt-2">
                  <PlotlyFigure
                    data={splitChartTraces}
                    layout={{
                      hovermode: "closest",
                      barmode: "group",
                      xaxis: { title: { text: "split side" } },
                      yaxis: { title: { text: "rows (count)" } },
                    }}
                    height={240}
                    ariaLabel={
                      splitSideNames.length > 0
                        ? `the split's side sizes in rows: ${splitSideNames.join(", ")}`
                        : "the split's side sizes in rows"
                    }
                    emptyHint="the split answer carried no sides — nothing to plot"
                  />
                </div>
              </div>
            ) : null}
            {splitReport !== null && splitReport.group_census !== null ? (
              <div className="mt-2">
                {splitReport.group_census.shared_groups.length === 0 ? (
                  <p className="text-xs font-medium text-[var(--color-foreground)]">
                    {splitStrings.sharedGroupsZeroLead}
                    {splitReport.strategy === "scaffold" && splitReport.smiles_column !== null
                      ? fmt(splitStrings.scaffoldHoldoutSuffixTemplate, splitReport.smiles_column)
                      : splitReport.strategy === "group" && splitReport.group_column !== null
                        ? fmt(splitStrings.groupHoldoutSuffixTemplate, splitReport.group_column)
                      : ""}
                    .
                  </p>
                ) : (
                  <p className="text-xs font-medium text-destructive">
                    {fmt(
                      splitStrings.sharedGroupsLeakTemplate,
                      String(splitReport.group_census.shared_groups.length),
                    )}
                  </p>
                )}
              </div>
            ) : null}
          </CardContent>
        </Card>
        </>
      )}

      {stage === "visualize" && (
        <>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Dataset matrix tools</CardTitle>
            <CardDescription>
              Build an assay matrix from the selected dataset or paste/load a CSV, TSV or TXT numeric matrix. Inspect a selectable ROI, local statistics and histogram, or compute a bounded all-vs-all molecular Tanimoto matrix with thresholded pairs and invalid-row accounting. Download the combined stage results below.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <ImageLabMatrixPanel selected={selected} onResult={setImageLabResult} />
            <HeatmapMatrixExplorer onResult={setFreeformHeatmapResult} />
            <SimilarityMatrixPanel selected={selected} onResult={setSimilarityMatrixResult} />
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-sm">
                <span className="mb-1 block font-medium text-[var(--color-foreground)]">{vizStrings.numericColumnLabel}</span>
                <select
                  value={vizColumn}
                  onChange={(event) => setVizColumn(event.target.value)}
                  className="w-44 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                >
                  <option value="">select…</option>
                  {numericCandidates.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </label>
              <Button size="sm" disabled={selectedId === null || vizColumn === "" || vizBusy} onClick={() => void handleStat()}>
                {vizBusy ? vizStrings.computingLabel : vizStrings.computeButton}
              </Button>
            </div>
            {vizError !== null ? <div className="mt-3"><ErrorBanner message={vizError} /></div> : null}
            {statResult !== null ? (
              <div className="mt-4">
                <div className="flex flex-wrap gap-2">
                  {Object.entries(statResult.stats).map(([key, value]) => (
                    <span key={key} className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                      {key}: {typeof value === "number" ? Number(value.toFixed(4)) : String(value)}
                    </span>
                  ))}
                </div>
                {/* part23 §5.1 — the inline histogram: the stats dict's
                    own `centers`/`counts` bins as one bar trace (the
                    same bars the backend figure drew — no deferral, no
                    client-side re-binning) */}
                <div className="mt-3">
                  <PlotlyFigure
                    data={histogramTraces}
                    layout={{
                      hovermode: "closest",
                      xaxis: {
                        title: { text: `${vizColumn || "value"} (bin center)` },
                      },
                      yaxis: { title: { text: "count" } },
                    }}
                    height={260}
                    ariaLabel={`the ${vizColumn || "column"} histogram's backend-computed bins, inline`}
                    emptyHint="the stat answer carried no plottable bins — the registered figure artifact below is the rendering"
                  />
                </div>
                {statResult.artifact !== null ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <p className="text-xs text-[var(--color-muted-foreground)]">
                      {fmt2(
                        vizStrings.figureArtifactTemplate,
                        statResult.artifact.filename,
                        String(statResult.artifact.size_bytes),
                      )}
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleStatDownload()}
                    >
                      <ArrowDownToLine aria-hidden className="h-4 w-4" />
                      {fmt(vizStrings.downloadTemplate, statResult.artifact.filename)}
                    </Button>
                  </div>
                ) : null}
                {vizDigestStatus !== null ? (
                  <p className="mt-2 text-xs font-medium text-[var(--color-foreground)]">{vizDigestStatus}</p>
                ) : null}
              </div>
            ) : (
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                {vizStrings.emptyState}
              </p>
            )}
          </CardContent>
        </Card>
        {/* part23 §5.1 — the chemistry figures lane, relocated from the
            Visualization workspace: the chem figure families belong to
            the dataset they describe, so they render here */}
        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="text-base">{vizStrings.chemTitle}</CardTitle>
            <CardDescription>
              {vizStrings.chemDescription}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex flex-wrap items-end gap-1">
                {(
                  [
                    "descriptor-distributions",
                    "similarity-heatmap",
                    "table-comparison",
                  ] as const
                ).map((kind) => (
                  <Button
                    key={kind}
                    size="sm"
                    variant={chemKind === kind ? "default" : "outline"}
                    onClick={() => setChemKind(kind)}
                  >
                    {kind}
                  </Button>
                ))}
              </div>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {vizStrings.chemDatasetLabel}
                <select
                  value={chemDatasetId}
                  onChange={(event) => setChemDatasetId(event.target.value)}
                  className="mt-1 w-48 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                >
                  <option value="">{vizStrings.chemDatasetEmptyOption}</option>
                  {datasets.map((entry) => (
                    <option key={entry.dataset_id} value={entry.dataset_id}>
                      {entry.name} · {entry.shape[0]} rows
                    </option>
                  ))}
                </select>
              </label>
              {chemKind === "similarity-heatmap" ? (
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {vizStrings.chemSmilesLabel}
                  <input
                    value={chemSmilesColumn}
                    onChange={(event) => setChemSmilesColumn(event.target.value)}
                    placeholder="smiles"
                    className="mt-1 w-44 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
                  />
                </label>
              ) : null}
              {chemKind === "descriptor-distributions" ? (
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {vizStrings.chemColumnsLabel}
                  <input
                    value={chemColumns}
                    onChange={(event) => setChemColumns(event.target.value)}
                    placeholder="MolWt, LogP"
                    className="mt-1 w-44 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
                  />
                </label>
              ) : null}
              {chemKind === "table-comparison" ? (
                <>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    {vizStrings.chemSecondDatasetLabel}
                    <select
                      value={chemDatasetBId}
                      onChange={(event) => setChemDatasetBId(event.target.value)}
                      className="mt-1 w-48 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    >
                      <option value="">{vizStrings.chemSecondDatasetEmptyOption}</option>
                      {datasets.map((entry) => (
                        <option key={entry.dataset_id} value={entry.dataset_id}>
                          {entry.name} · {entry.shape[0]} rows
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    {vizStrings.chemIdColumnLabel}
                    <input
                      value={chemIdColumn}
                      onChange={(event) => setChemIdColumn(event.target.value)}
                      placeholder="mol_id"
                      className="mt-1 w-44 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
                    />
                  </label>
                </>
              ) : null}
              <Button
                size="sm"
                disabled={chemFigureBusy}
                onClick={() => void handleChemFigure()}
              >
                {chemFigureBusy ? vizStrings.chemRenderingLabel : vizStrings.chemRenderButton}
              </Button>
            </div>
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              {vizStrings.chemRouteNote}
            </p>
            {datasets.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                {vizStrings.chemNoDatasets}
              </p>
            ) : null}
            {chemFigureError !== null ? (
              <div className="mt-3"><ErrorBanner message={chemFigureError} /></div>
            ) : null}
            {chemFigureResult !== null ? (
              <div className="mt-3 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/40 p-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  {chemFigureResult.kind} — dataset {chemFigureResult.dataset_id}
                  {chemFigureResult.n_valid_molecules !== null
                    ? ` · ${chemFigureResult.n_valid_molecules} valid molecules`
                    : ""}
                  {chemFigureResult.molecule_cap !== null
                    ? ` · cap ${chemFigureResult.molecule_cap}`
                    : ""}
                  {chemFigureResult.pool_size !== null
                    ? ` · pool ${chemFigureResult.pool_size}`
                    : ""}
                  {chemFigureResult.dataset_b !== ""
                    ? ` · vs ${chemFigureResult.dataset_b} on ${chemFigureResult.id_column}`
                    : ""}
                </p>
                <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                  {chemFigureResult.kind === "descriptor-distributions"
                    ? "the descriptor-distributions answer registers the rendered figure — no distribution arrays ride the response, so there is nothing to plot inline; the histograms themselves are the downloadable artifact:"
                    : "the route answered with the registered figure artifact — no inline arrays ride the response, so the rendered figure is the downloadable artifact:"}{" "}
                  {chemFigureResult.artifact.filename} (
                  {chemFigureResult.artifact.size_bytes} bytes ·{" "}
                  {chemFigureResult.artifact.content_type} · sha256{" "}
                  {chemFigureResult.artifact.sha256.slice(0, 16)}…)
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void handleChemDownload()}
                  >
                    <ArrowDownToLine aria-hidden className="h-4 w-4" />
                    {fmt(vizStrings.downloadTemplate, chemFigureResult.artifact.filename)}
                  </Button>
                </div>
                {chemFigureDigestStatus !== null ? (
                  <p className="mt-2 text-xs font-medium text-[var(--color-foreground)]">{chemFigureDigestStatus}</p>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
        {/* The plate-assay benchmark panel reports beside the other
            figures; the numeric matrix tools live in their own card
            above. */}
        <SimilarityBenchmarkPanel onResult={setSimilarityBenchmarkResult} />
        </>
      )}

      {stage === "export" && (
        <>
        <Card>
          <CardContent>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {exportStrings.formatLabel}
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
              <Button size="sm" disabled={selectedId === null || exportBusy} onClick={() => void handleExport()}>
                {exportBusy ? exportStrings.exportingLabel : exportStrings.exportButton}
              </Button>
              {exportArtifact !== null ? (
                <Button size="sm" variant="outline" onClick={() => void handleDownload()}>
                  <ArrowDownToLine aria-hidden className="h-4 w-4" />
                  {fmt(exportStrings.downloadButtonTemplate, exportArtifact.filename)}
                </Button>
              ) : null}
            </div>
            {exportError !== null ? <div className="mt-3"><ErrorBanner message={exportError} /></div> : null}
            {exportArtifact !== null ? (
              <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                {fmt3(
                  exportStrings.artifactLineTemplate,
                  exportArtifact.artifact_id,
                  String(exportArtifact.size_bytes),
                  exportArtifact.sha256.slice(0, 16),
                )}
              </p>
            ) : null}
            {digestStatus !== null ? (
              <p className="mt-2 text-xs font-medium text-[var(--color-foreground)]">{digestStatus}</p>
            ) : null}
          </CardContent>
        </Card>
        </>
      )}
    </WorkflowShell>
  );
}

/** Column chips — one category of the loader's policy. */
function ColumnChips({
  title,
  columns,
}: {
  title: string;
  columns: readonly string[];
}) {
  return (
    <div>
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
      </div>
    </div>
  );
}

/** The per-variable profile table (the Validate evidence). */
function ProfileVariables({
  profile,
}: {
  profile: Readonly<Record<string, unknown>>;
}) {
  // (part27 Phase 6, r537 — the Datasets Validate stage lane) the
  // table's eight column headers ride the live locale through the
  // stage's own ``datasetsValidate`` branch while every VALUE stays
  // machine — the column names, the kinds, the counts and the stats
  // numbers render verbatim from the backend's own profile_frame
  // payload (the "—" fallback included)
  const { t } = useTranslation();
  const validateStrings = t.datasetsValidate;
  const variables = profile["variables"];
  if (typeof variables !== "object" || variables === null) {
    return null;
  }
  const entries = Object.entries(variables as Record<string, unknown>);
  return (
    <div className="mt-3 overflow-hidden rounded-lg border border-[var(--color-border)]">
      <div className="max-h-72 overflow-auto">
        <table className="w-full border-collapse text-[11px]">
          <thead className="sticky top-0 bg-[var(--color-muted)]">
            <tr>
              {(
                [
                  ["column", validateStrings.headerColumn],
                  ["kind", validateStrings.headerKind],
                  ["n", validateStrings.headerN],
                  ["missing", validateStrings.headerMissing],
                  ["distinct", validateStrings.headerDistinct],
                  ["mean", validateStrings.headerMean],
                  ["min", validateStrings.headerMin],
                  ["max", validateStrings.headerMax],
                ] as const
              ).map(([header, label]) => (
                <th key={header} scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold text-[var(--color-foreground)]">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {entries.map(([name, statsRaw]) => {
              const stats =
                typeof statsRaw === "object" && statsRaw !== null
                  ? (statsRaw as Record<string, unknown>)
                  : {};
              const cell = (key: string) => {
                const value = stats[key];
                if (value === undefined) {
                  return "—";
                }
                return typeof value === "number" && !Number.isInteger(value)
                  ? value.toFixed(4)
                  : String(value);
              };
              return (
                <tr key={name} className="border-t border-[var(--color-border)] bg-[var(--color-card)]">
                  <td className="whitespace-nowrap px-2 py-1 font-medium text-[var(--color-foreground)]">{name}</td>
                  <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{cell("kind")}</td>
                  <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{cell("n")}</td>
                  <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{cell("n_missing")}</td>
                  <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{cell("n_distinct")}</td>
                  <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{cell("mean")}</td>
                  <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{cell("min")}</td>
                  <td className="whitespace-nowrap px-2 py-1 text-[var(--color-muted-foreground)]">{cell("max")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
