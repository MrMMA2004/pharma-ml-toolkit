import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownToLine,
  Crosshair,
  FileUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { VinaFolderScanPanel } from "@/components/docking/VinaFolderScanPanel";
import { LigandReconciliationPanel } from "@/components/docking/LigandReconciliationPanel";
import { CampaignFileToolsPanel } from "@/features/docking/CampaignFileToolsPanel";
import { DemoDataSection } from "@/components/demo/DemoDataSection";
import {
  WorkflowShell,
  type WorkflowStageDef,
} from "@/components/workflow/WorkflowShell";
import { SuggestedValueInput } from "@/components/inputs/SuggestedValueInput";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useJob } from "@/hooks/useJobTracking";
import { useActiveManagedRun } from "@/hooks/useActiveRun";
import { jobsApi } from "@/services/jobs/client";
import { ApiError } from "@/services/api/client";
import {
  artifactsApi,
  type ArtifactView,
} from "@/services/artifacts/client";
import { saveDownloadedBlob } from "@/services/artifacts/download";
import { getEventStream } from "@/services/websocket/client";
import {
  dockingApi,
  parseCampaignResultView,
  parseDockRows,
  parseJobProgressPayload,
  parseDockingDiagnostics,
  poseQualityWarnings,
  type CampaignCensusView,
  type CampaignResultView,
  type ConsensusResponse,
  type ContactAtomFields,
  type ContactsResponse,
  type DlgParseResponse,
  type DockRowsView,
  type DockstringTargetRow,
  type DockstringTargetView,
  type EnginesResponse,
  type GridProvenanceFields,
  type GridSiteCandidate,
  type GridSiteMethod,
  type GridSitePreviewResponse,
  type JobProgressPayload,
  type LigandEfficiencyResponse,
  type LigandPdbqtResponse,
  type LigandRejectRow,
  type ObjectiveResponse,
  type PlifRow,
  type PoseRmsdResponse,
  type PocketExtractionResponse,
  type ReceptorPrepareResponse,
  type VinaParseResponse,
  type VinaPoseRow,
} from "@/services/docking/client";
import {
  Molecule3D,
  type Molecule3DAtom,
} from "@/components/molecular3d/Molecule3D";
import { GridBoxViewer } from "@/components/docking/GridBoxViewer";
import { PocketExtractionLane } from "@/features/docking/PocketExtractionLane";
// part27 Phase 11 (r669) — the structured engine-failure report panel
import { EngineDiagnosticsPanel } from "@/components/docking/EngineDiagnosticsPanel";
import { WorkflowArtifactsCard } from "@/components/artifacts/WorkflowArtifactsCard";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";
import {
  SUGGESTED_SPACINGS,
  spacingIssue,
} from "@/services/docking/gridBox";
import { systemApi } from "@/services/system/client";
import { dockingComputeNote } from "@/services/system/compute";
import {
  GRID_SITE_METHODS,
  dockstringProvenance,
  manualEditDowngrade,
  manualProvenance,
  parseCoordinatesText,
  parseResiduesText,
  provenanceFromCandidate,
} from "@/services/docking/gridSite";
import {
  BOND_INFERENCE_ATOM_LIMIT,
  inferDisplayBonds,
  parsePdbqtAtoms,
  type InferredBond,
} from "@/services/molecular3d/pdbqt";
import {
  PlotlyFigure,
  type PlotPoint,
  type PlotTrace,
} from "@/components/charts/PlotlyFigure";
import { fmt, fmt2, countedNoun, useTranslation } from "@/services/i18n";

/**
 * The Molecular Docking workspace — part11 §11.5's complete sequential
 * workflow:
 *
 * Select Ligands → Prepare Ligands → Prepare Receptor → Define Binding
 * Site/Grid → Configure Engine → Run Docking → Inspect Poses → Analyze
 * Interactions → Visualize → Export
 *
 * Every control below executes the REAL backend through the typed
 * service layer (no fabricated data, no disabled pretend buttons).
 * The preparation lanes are the backend's own (`smiles_to_pdbqt`'s
 * RDKit ETKDG + Meeko typing for the ligand, `prepare_protein` for
 * the receptor — each registering a downloadable, digest-verified
 * artifact); the binding site is either the manual center/size box or
 * a REAL DOCKSTRING target box; the engine catalog is the route's
 * own honest verdict (`GET /docking/engines` — on a host where no
 * bundled engine launches, the boundary note is rendered verbatim,
 * the dock button still submits, and the route's own 422 surfaces
 * as the stage's error state; a docking result is never faked). The
 * dock lane defaults to job mode — the COMPLETED job's REST result
 * is authoritative (the WS `job.progress` envelopes drive the
 * per-ligand progress bar only); the route's sync mode answers the
 * same rows directly, no pretend job tracking. Cancelling is native:
 * the job lands CANCELLED, never FAILED, with partial results
 * preserved. The Inspect stage parses REAL pasted engine logs (the
 * Vina mode table + the AutoDock4 DLG cluster histogram — the
 * backend's own parsers, honest 422s when a log carries no table);
 * the Analyze stage computes REAL contacts + the PLIF matrix, the
 * symmetry-aware pose RMSD, ligand efficiency and the consensus
 * normalization; the Visualize stage registers a REAL figure
 * artifact (the parsed poses' affinity profile through the §17
 * four-format export stack); the Export stage rides the rows-based
 * table lane with the backend's own 5000-row cap mirrored
 * client-side.
 *
 * part23 §3.1 — the real file import lane: the Prepare Receptor stage
 * carries an "Import files" card (dashed drop zones + hidden file
 * inputs) for a receptor (.pdb/.pdbqt/.cif/.mmcif) and a ligand
 * (.sdf/.mol/.smi/.smiles).  `POST /api/v1/docking/import` validates
 * and parses server-side (the SAME prepare_protein + RDKit engines —
 * the backend stays the scientific authority), registers both
 * originals as digest-verified structure artifacts, fills the paste
 * lane's own state from the imported receptor text (the existing
 * prepare flow keeps working unchanged — an ADDITION, never a
 * replacement: the paste lanes and the demo-dataset loading all stay
 * fully working), and appends the parsed canonical SMILES to the
 * stage-one ligand list with the rejected rows served in a bounded
 * expandable list.
 */

/** The backend's own table-export row cap (visualization.py's `_MAX_ROWS`). */
const TABLE_EXPORT_MAX_ROWS = 5000;

/**
 * part23 §3.1 — the import lane's own suffix whitelists, mirrored from
 * the route's `_IMPORT_RECEPTOR_SUFFIXES` / `_IMPORT_LIGAND_SUFFIXES`
 * (the client-side check is UX honesty; the route's own 415 is the
 * authority). part27 Phase 11 (r664): the ligand whitelist gains the
 * SYBYL ``.mol2`` record route (RDKit's own MolFromMol2Block).
 */
const RECEPTOR_IMPORT_SUFFIXES: readonly string[] = [
  ".pdb",
  ".pdbqt",
  ".cif",
  ".mmcif",
];
const LIGAND_IMPORT_SUFFIXES: readonly string[] = [
  ".sdf",
  ".mol",
  ".mol2",
  ".smi",
  ".smiles",
];

/** One import zone's staged file (null until a file is chosen). */
interface StagedImport {
  readonly file: File;
  readonly name: string;
  readonly sizeBytes: number;
}

/** The lowercase suffix of a filename ("" when it has none). */
function fileSuffixOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot).toLowerCase();
}

/** The pasted-contact CSV's editable fields, in the route's own order. */
const CONTACT_ATOM_FIELDS: readonly (keyof ContactAtomFields)[] = [
  "serial",
  "name",
  "element",
  "resname",
  "chain",
  "resseq",
  "x",
  "y",
  "z",
  "autodock_type",
];

/** The pose table's own numeric keys (the consensus lane's columns). */
const POSE_COLUMNS: readonly string[] = [
  "mode",
  "affinity",
  "rmsd_ub",
  "rmsd_lb",
];

/** One blank editable atom row (the editor's own empty state). */
const EMPTY_ATOM: ContactAtomFields = {
  serial: "",
  name: "",
  element: "",
  resname: "",
  chain: "",
  resseq: "",
  x: "",
  y: "",
  z: "",
  autodock_type: "",
};

/**
 * A realistic minimal Vina output block — the mode table the REAL
 * parser (`parse_vina_output`) reads (the `Writing output` header +
 * the `mode | affinity | dist from best mode` table, real format
 * lines; rmsd l.b./u.b. per pose).
 */
const SAMPLE_VINA_LOG = [
  "Estimated Free Energy of Binding   = -10.3 kcal/mol",
  "Writing output ... ligand_out.pdbqt.",
  "mode | affinity | dist from best mode",
  "     |          | rmsd l.b. | rmsd u.b.",
  "-----+----------+----------+----------",
  "   1      -10.3          0          0",
  "   2       -9.6      1.842      2.301",
  "   3       -9.4      2.105      2.777",
].join("\n");

/**
 * A realistic minimal AutoDock4 DLG snippet — the `CLUSTERING`
 * histogram table the REAL parser (`parse_dlg_cluster_table`)
 * reads (rank | lowest energy | run | mean energy | # in cluster).
 */
const SAMPLE_DLG_LOG = [
  "AutoDock4 log file (sample)",
  "CLUSTERING HISTOGRAM",
  "______________________________________________________________________",
  "Cluster Rank | Lowest Energy | Run | Mean Energy | # in Cluster",
  "     1       |     -11.5     |  3  |    -11.2    |      7 |",
  "     2       |     -10.8     |  9  |    -10.5    |     34 |",
  "     3       |      -9.9     | 15  |     -9.6    |     12 |",
].join("\n");

/** Editable sample ligand atoms (the CSV lane's format, verbatim). */
const SAMPLE_LIGAND_ATOMS_CSV = [
  "serial name element resname chain resseq x y z type",
  "1 C1 C LIG A 1 0.0 0.0 0.0 C",
  "2 O1 O LIG A 1 1.0 0.0 0.0 OA",
].join("\n");

/** Editable sample receptor atoms (a far residue shows the cutoff). */
const SAMPLE_RECEPTOR_ATOMS_CSV = [
  "serial name element resname chain resseq x y z type",
  "10 CA C ASP A 30 2.0 0.0 0.0 C",
  "11 OD1 O ASP A 30 2.5 0.5 0.0 OA",
  "12 CB C PHE A 31 40.0 0.0 0.0 C",
].join("\n");

const PDB_ONLY_RECORD_PREFIXES = [
  "HEADER",
  "TITLE ",
  "CRYST1",
  "SEQRES",
  "COMPND",
  "SOURCE ",
] as const;

/** PDB-only header records found in receptor text (empty for PDBQT). */
function pdbOnlyRecordNames(text: string): string[] {
  const hits = new Set<string>();
  for (const line of text.split("\n")) {
    for (const prefix of PDB_ONLY_RECORD_PREFIXES) {
      if (line.startsWith(prefix)) {
        hits.add(prefix.trim());
      }
    }
  }
  return [...hits].sort();
}

type DockMode = "job" | "sync";

type ExportSource = "vina-poses" | "dock-rows";

/**
 * part25 Phase 5 -- read the backend's confirmation-required refusal
 * (the typed 422 `allow_bad_res` answers when a removal falls inside
 * binding_site): the near-site residue ids, every removed id and the
 * per-residue atom counts, or null when the error is something else.
 */
function badResConfirmation(error: unknown): {
  near: string[];
  removed: string[];
  counts: Record<string, number>;
  message: string;
} | null {
  if (!(error instanceof ApiError) || typeof error.detail !== "object" || error.detail === null) {
    return null;
  }
  const detail = error.detail as Record<string, unknown>;
  if (detail["confirmation_required"] !== true) {
    return null;
  }
  return {
    near: Array.isArray(detail["near_residues"]) ? detail["near_residues"].map(String) : [],
    removed: Array.isArray(detail["removed_residues"]) ? detail["removed_residues"].map(String) : [],
    counts:
      typeof detail["removed_atom_counts"] === "object" &&
      detail["removed_atom_counts"] !== null
        ? (detail["removed_atom_counts"] as Record<string, number>)
        : {},
    message: typeof detail["message"] === "string" ? detail["message"] : "confirmation required",
  };
}

function DockingExtraFigure({
  artifact,
  family,
  digest,
  busy,
  downloadLabel,
  onDownload,
}: {
  artifact: ArtifactView | null;
  family: string | null;
  digest: string | null;
  busy: boolean;
  downloadLabel: string;
  onDownload: () => void;
}) {
  if (artifact === null) {
    return null;
  }
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <p className="text-xs text-[var(--color-muted-foreground)]">
        {family ?? "figure"} · {artifact.filename} · {artifact.size_bytes} B ·
        sha256 {artifact.sha256.slice(0, 16)}… · artifact {artifact.artifact_id}
      </p>
      <Button
        size="sm"
        variant="outline"
        onClick={onDownload}
        disabled={busy}
      >
        <ArrowDownToLine aria-hidden className="mr-1 h-3 w-3" />
        {downloadLabel}
      </Button>
      {digest !== null ? (
        <span className="text-[11px] text-[var(--color-muted-foreground)]">
          {digest}
        </span>
      ) : null}
    </div>
  );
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

/**
 * The Phase Eighteen 3D scene builder — the PDBQT text that actually
 * arrived parsed client-side for display only (the backend's own
 * preparation stays the scientific authority); the bonds are the
 * documented distance heuristic, never scientific output.
 */
interface Scene3d {
  readonly atoms: readonly Molecule3DAtom[];
  readonly bonds: readonly InferredBond[];
  readonly diagnostics: string;
}

function pdbqtToScene(text: string, label: string): Scene3d {
  const parsed = parsePdbqtAtoms(text, label);
  const atoms: Molecule3DAtom[] = parsed.atoms.map((atom) => ({
    element: atom.element,
    x: atom.x,
    y: atom.y,
    z: atom.z,
    label:
      [atom.name, atom.residue]
        .filter((part) => part !== null && part.trim() !== "")
        .join(" ") || null,
  }));
  const bonds = inferDisplayBonds(parsed.atoms);
  const diagnostics: string[] = [];
  if (parsed.skipped > 0) {
    diagnostics.push(`${parsed.skipped} malformed records skipped (counted, never silent)`);
  }
  if (parsed.truncated > 0) {
    diagnostics.push(`${parsed.truncated} records beyond the 4,000-atom render limit not drawn`);
  }
  if (bonds.length === 0 && parsed.atoms.length > BOND_INFERENCE_ATOM_LIMIT) {
    diagnostics.push("bond inference skipped above the 2,000-atom display limit");
  }
  return { atoms, bonds, diagnostics: diagnostics.join("; ") };
}

/** The Phase Eighteen display-heuristic honesty note (required). */
const DOCKING_3D_BOND_NOTE =
  "Bonds are drawn by a distance heuristic (covalent radii × 1.25) — display only, never scientific output; the scene renders only the ATOM/HETATM records that actually arrived. Pose coordinates are not parsed from the engine logs, so only the prepared ligand and receptor structures render — never an imagined complex.";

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

/**
 * part23 §3.1 — one import drop zone: a dashed-border box that accepts
 * a dragged file (the browser default is prevented so the page never
 * navigates away) or opens the HIDDEN file input on click/Enter, with
 * the staged file's own name + size rendered when one is armed.  The
 * parent owns the suffix validation and the upload (never this zone).
 */
function ImportDropZone({
  label,
  accept,
  staged,
  dragOver,
  disabled,
  onSelect,
  onDragStateChange,
}: {
  label: string;
  accept: string;
  staged: StagedImport | null;
  dragOver: boolean;
  disabled: boolean;
  onSelect: (file: File | null) => void;
  onDragStateChange: (over: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${label} drop zone (browse or drop a file)`}
      onClick={(event) => {
        // the hidden input's own (programmatic) click bubbles here —
        // never re-trigger it, or the zone recurses on itself
        if (event.target === inputRef.current) {
          return;
        }
        if (!disabled) {
          inputRef.current?.click();
        }
      }}
      onKeyDown={(event) => {
        if (!disabled && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          inputRef.current?.click();
        }
      }}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) {
          onDragStateChange(true);
        }
      }}
      onDragLeave={() => onDragStateChange(false)}
      onDrop={(event) => {
        event.preventDefault();
        onDragStateChange(false);
        if (!disabled) {
          onSelect(event.dataTransfer.files?.[0] ?? null);
        }
      }}
      className={
        "flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed px-3 py-4 text-center text-xs transition-colors " +
        (dragOver
          ? "border-[var(--color-primary)] bg-[var(--color-muted)]"
          : "border-[var(--color-border)] bg-[var(--color-background)] hover:border-[var(--color-primary)]") +
        (disabled ? " pointer-events-none opacity-60" : "")
      }
    >
      <FileUp aria-hidden className="h-4 w-4 text-[var(--color-muted-foreground)]" />
      <span className="font-medium text-[var(--color-foreground)]">{label}</span>
      {staged === null ? (
        <span className="text-[var(--color-muted-foreground)]">
          drop a file here or click to browse ({accept})
        </span>
      ) : (
        <span className="text-[var(--color-muted-foreground)]">
          {staged.name} ({staged.sizeBytes.toLocaleString()} B) staged
        </span>
      )}
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        aria-label={`${label} file`}
        className="hidden"
        onChange={(event) => {
          onSelect(event.target.files?.[0] ?? null);
          // allow re-selecting the same file after a staged import
          event.target.value = "";
        }}
      />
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
  if (typeof value === "object") {
    return JSON.stringify(value);
  }
  return String(value);
}

/** The union of key names across a rows list (column discovery). */
function unionRowKeys(rows: readonly Record<string, unknown>[]): string[] {
  const keys: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        keys.push(key);
      }
    }
  }
  return keys;
}

/**
 * Parse one pasted atom CSV into editable rows — columnar text in the
 * route's `ContactAtomSpec` order (a `serial …` header line is
 * skipped; every other malformed row is this parser's own labeled
 * error, never a silent drop).
 */
function parseAtomRows(text: string, label: string): ContactAtomFields[] {
  const rows: ContactAtomFields[] = [];
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
  lines.forEach((line, i) => {
    const cells = line.split(/[\s,]+/).filter((cell) => cell !== "");
    if (cells[0] === "serial") {
      return; // the header row
    }
    if (cells.length < 9) {
      throw new Error(
        `${label} row ${i + 1}: expected ≥ 9 cells ` +
          "(serial name element resname chain resseq x y z [type])",
      );
    }
    rows.push({
      serial: cells[0] ?? "",
      name: cells[1] ?? "",
      element: cells[2] ?? "",
      resname: cells[3] ?? "",
      chain: cells[4] ?? "",
      resseq: cells[5] ?? "",
      x: cells[6] ?? "",
      y: cells[7] ?? "",
      z: cells[8] ?? "",
      autodock_type: cells[9] ?? "",
    });
  });
  return rows;
}

/** Parse pasted `x y z` triples (exactly three finite numbers per row). */
function parseTriples(text: string, label: string): number[][] {
  const rows: number[][] = [];
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
  lines.forEach((line, i) => {
    const cells = line.split(/[\s,]+/).filter((cell) => cell !== "");
    const values = cells.map((cell) => Number(cell));
    if (cells.length !== 3 || values.some((v) => !Number.isFinite(v))) {
      throw new Error(
        `${label} row ${i + 1}: expected exactly 3 finite numbers (x y z)`,
      );
    }
    rows.push(values);
  });
  return rows;
}

/** Parse pasted poses — blank-line-separated blocks of `x y z` rows. */
function parsePoseBlocks(text: string): number[][][] {
  return text
    .split(/\n[ \t]*\n+/)
    .map((block) => block.trim())
    .filter((block) => block !== "")
    .map((block, i) => parseTriples(block, `pose ${i + 1}`));
}

/**
 * Parse the objective lane's pasted scores — one `KEY value` pair
 * per line (the objective's own required keys are the route's 422
 * to state, never guessed here).
 */
function parseScoresInput(
  text: string,
  label: string,
): Record<string, number> {
  const scores: Record<string, number> = {};
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
  lines.forEach((line, i) => {
    const match = /^(\S+)[\s=]+(\S+)$/.exec(line);
    if (match === null) {
      throw new Error(
        `${label} line ${i + 1}: expected "KEY value" (e.g. F2 -9.5)`,
      );
    }
    const value = Number(match[2]);
    if (!Number.isFinite(value)) {
      throw new Error(
        `${label} line ${i + 1}: ${match[2] ?? ""} is not a finite score`,
      );
    }
    scores[match[1] ?? ""] = value;
  });
  return scores;
}

/** One editable atom-rows table (the `ContactAtomSpec` editor). */
function AtomRowsEditor({
  label,
  rows,
  onChange,
}: {
  label: string;
  rows: readonly ContactAtomFields[];
  onChange: (next: readonly ContactAtomFields[]) => void;
}) {
  const updateRow = (
    index: number,
    field: keyof ContactAtomFields,
    value: string,
  ) => {
    onChange(
      rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    );
  };
  return (
    <div className="mt-2">
      {rows.length === 0 ? (
        <p className="text-xs text-[var(--color-muted-foreground)]">
          no {label} rows yet — paste the CSV lane above or add a blank row
        </p>
      ) : (
        <div className="max-h-48 overflow-auto rounded-md border border-[var(--color-border)]">
          <table className="w-full border-collapse text-[11px]">
            <thead className="sticky top-0 bg-[var(--color-muted)]">
              <tr>
                {CONTACT_ATOM_FIELDS.map((field) => (
                  <th
                    key={field}
                    scope="col"
                    className="whitespace-nowrap px-2 py-1 text-left font-semibold text-[var(--color-foreground)]"
                  >
                    {field === "autodock_type" ? "type" : field}
                  </th>
                ))}
                <th scope="col" className="px-2 py-1" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr
                  key={index}
                  className="border-t border-[var(--color-border)] bg-[var(--color-card)]"
                >
                  {CONTACT_ATOM_FIELDS.map((field) => (
                    <td key={field} className="px-1 py-0.5">
                      <input
                        value={row[field]}
                        onChange={(event) =>
                          updateRow(index, field, event.target.value)
                        }
                        className="w-16 rounded border border-[var(--color-border)] bg-[var(--color-background)] px-1 py-0.5 font-mono text-[11px]"
                      />
                    </td>
                  ))}
                  <td className="px-1 py-0.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        onChange(rows.filter((_, i) => i !== index))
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
      )}
      <div className="mt-2">
        <Button
          size="sm"
          variant="outline"
          onClick={() => onChange([...rows, EMPTY_ATOM])}
        >
          Add blank row
        </Button>
      </div>
    </div>
  );
}

/**
 * part23 §5.2 — the parsed Vina poses' own affinity profile as a REAL
 * inline bar chart: one bar per mode (x = the mode, y = the affinity
 * in kcal/mol), every bar carrying its full parsed record in
 * `customdata` (mode, affinity, rmsd_ub, rmsd_lb — §22.5's identity
 * contract) and a click rendering the pose's own record as a detail
 * line under the chart, cleared on a new parse. The favorable
 * negative affinities draw in the palette's red token (the app's
 * --chart-3), the rare non-negative ones in the orange token — never
 * indigo/blue. Poses whose affinity the parser could not read stay
 * honestly absent from the bars (the table alongside carries them as
 * "—").
 */
function PoseScoresFigure({ poses }: { poses: readonly VinaPoseRow[] }) {
  // part23 §5.3 — the clicked pose's own parsed record
  const [detail, setDetail] = useState<number | null>(null);
  // no stale detail across a new parse
  useEffect(() => {
    setDetail(null);
  }, [poses]);
  const scored = useMemo(
    () =>
      poses.filter(
        (pose) =>
          typeof pose.affinity === "number" && Number.isFinite(pose.affinity),
      ),
    [poses],
  );
  const traces = useMemo<readonly PlotTrace[]>(
    () => [
      {
        type: "bar",
        name: "affinity (kcal/mol)",
        x: scored.map((pose) => pose.mode),
        y: scored.map((pose) => pose.affinity),
        customdata: scored.map((pose) => [
          pose.mode,
          pose.affinity,
          pose.rmsd_ub,
          pose.rmsd_lb,
        ]),
        hovertemplate:
          "mode %{customdata[0]} · affinity %{customdata[1]:.2f} kcal/mol" +
          "<br>rmsd l.b. %{customdata[3]} · rmsd u.b. %{customdata[2]}<extra></extra>",
        // the red token marks the favorable negative affinities; the
        // orange token the rare non-negative ones (no indigo/blue)
        marker: {
          color: scored.map((pose) =>
            (pose.affinity ?? 0) < 0 ? "var(--chart-3)" : "var(--chart-2)",
          ),
        },
      },
    ],
    [scored],
  );
  const handlePointSelect = useCallback((point: PlotPoint): void => {
    const data = point.customdata;
    if (!Array.isArray(data) || data.length < 1) return;
    const [mode] = data as readonly unknown[];
    if (typeof mode !== "number" || !Number.isInteger(mode)) return;
    setDetail(mode);
  }, []);
  if (scored.length === 0) {
    return (
      <p className="text-xs text-[var(--color-muted-foreground)]">
        no pose carries a finite affinity — the bar chart draws only
        from the values the parser actually read (the table above keeps
        every parsed row)
      </p>
    );
  }
  const detailPose =
    detail === null ? null : (scored.find((p) => p.mode === detail) ?? null);
  return (
    <div>
      <PlotlyFigure
        data={traces}
        layout={{
          xaxis: { title: { text: "mode" } },
          yaxis: { title: { text: "affinity (kcal/mol)" } },
          margin: { l: 56, r: 12, t: 8, b: 40 },
        }}
        height={220}
        ariaLabel="the parsed poses' affinity per mode"
        onPointSelect={handlePointSelect}
      />
      {detailPose !== null && detailPose.affinity !== null ? (
        <p
          className="mt-1 text-[11px] text-[var(--color-foreground)]"
          aria-live="polite"
        >
          {`mode ${detailPose.mode} · affinity ${formatValue(detailPose.affinity)} kcal/mol · rmsd l.b. ${formatValue(detailPose.rmsd_lb)} · rmsd u.b. ${formatValue(detailPose.rmsd_ub)}`}
        </p>
      ) : null}
    </div>
  );
}

/**
 * part23 §5.2 — the contacts answer's own PLIF matrix as a REAL
 * inline heatmap: rows the receptor residues, columns the backend's
 * own interaction classes, z the per-residue per-class counts the
 * route computed (never re-derived client-side). Every cell carries
 * `[residue, class, count]` in its `customdata`; a cell click reads
 * the clicked cell's `pointNumber` `[row, col]` pair (part23 §5.3's
 * heatmap lane) and renders the interaction pair + count as a detail
 * line, cleared on a new contacts answer. An empty PLIF table is the
 * honest stated note — the pair table alongside stays the census.
 */
function PlifHeatmapFigure({
  plif,
  interactionClasses,
}: {
  plif: readonly PlifRow[];
  interactionClasses: readonly string[];
}) {
  // part23 §5.3 — the clicked cell's own interaction pair + count
  const [detail, setDetail] = useState<{ residue: string; interactionClass: string; count: number } | null>(
    null,
  );
  // no stale detail across a new contacts answer
  useEffect(() => {
    setDetail(null);
  }, [plif, interactionClasses]);
  const residues = useMemo(() => plif.map((row) => row.residue), [plif]);
  const z = useMemo(
    () =>
      plif.map((row) =>
        interactionClasses.map(
          (interactionClass) => Number(row[interactionClass] ?? 0),
        ),
      ),
    [plif, interactionClasses],
  );
  const customdata = useMemo(
    () =>
      plif.map((row) =>
        interactionClasses.map((interactionClass) => [
          row.residue,
          interactionClass,
          Number(row[interactionClass] ?? 0),
        ]),
      ),
    [plif, interactionClasses],
  );
  const traces = useMemo<readonly PlotTrace[]>(
    () => [
      {
        type: "heatmap",
        name: "PLIF counts",
        x: [...interactionClasses],
        y: residues,
        z,
        customdata,
        hovertemplate: "%{y} × %{x}: %{z} contacts<extra></extra>",
        colorscale: "Reds",
        showscale: true,
      },
    ],
    [interactionClasses, residues, z, customdata],
  );
  const handlePointSelect = useCallback(
    (point: PlotPoint): void => {
      // part23 §5.3 — the heatmap cell's own [row, col] pointNumber
      // (row indexes the residues, col the interaction classes)
      const cell = point.pointNumber;
      if (!Array.isArray(cell) || cell.length < 2) return;
      const [row, col] = cell;
      if (typeof row !== "number" || typeof col !== "number") return;
      const record = customdata[row]?.[col];
      if (
        !Array.isArray(record) ||
        record.length < 3 ||
        typeof record[0] !== "string" ||
        typeof record[1] !== "string" ||
        typeof record[2] !== "number"
      ) {
        return;
      }
      setDetail({
        residue: record[0],
        interactionClass: record[1],
        count: record[2],
      });
    },
    [customdata],
  );
  if (plif.length === 0 || interactionClasses.length === 0) {
    return (
      <p className="text-xs text-[var(--color-muted-foreground)]">
        the route answered no PLIF rows — no heatmap is drawn (the
        contacts table above stays the census of every real pair)
      </p>
    );
  }
  return (
    <div>
      <PlotlyFigure
        data={traces}
        layout={{
          xaxis: { title: { text: "interaction class" }, tickangle: -30 },
          yaxis: { title: { text: "receptor residue" } },
          margin: { l: 64, r: 12, t: 8, b: 56 },
        }}
        height={260}
        ariaLabel="the per-residue PLIF interaction-count heatmap"
        onPointSelect={handlePointSelect}
      />
      {detail !== null ? (
        <p
          className="mt-1 text-[11px] text-[var(--color-foreground)]"
          aria-live="polite"
        >
          {`${detail.residue} × ${detail.interactionClass}: ${detail.count} contacts`}
        </p>
      ) : null}
    </div>
  );
}

/** part27 Phase 5 (r450) — the Docking page's stage registry,
 *  mirroring the definitions.ts block verbatim: the ten §11.5 stages
 *  in the shipped order (the r442 draft registry forked from the page
 *  on seven labels and missed the Visualize stage entirely — nine
 *  stages against the ten the page ships; the registry now carries
 *  the page's own rail). */
const DOCKING_STAGES: readonly WorkflowStageDef[] = [
  {
    id: "ligands",
    label: "Select Ligands",
    description:
      "Paste one SMILES per row — parsed to the deduplicated list the dock lane docks.",
  },
  {
    id: "prepare",
    label: "Prepare Ligands",
    description:
      "The REAL RDKit ETKDG embedding + Meeko typing — a registered, digest-verified artifact.",
  },
  {
    id: "receptor",
    label: "Prepare Receptor",
    description:
      "The REAL prepare_protein audit + the cleaned receptor artifact.",
  },
  {
    id: "binding-site-grid",
    label: "Define Binding Site/Grid",
    description: "A manual center/size box or a REAL DOCKSTRING target box.",
  },
  {
    id: "engine",
    label: "Configure Engine",
    description:
      "The route's own honest catalog + the DOCKSTRING benchmark objectives.",
  },
  {
    id: "dock",
    label: "Run Docking",
    description:
      "The REAL dock_smiles_array — job mode by default, REST-authoritative.",
  },
  {
    id: "poses",
    label: "Inspect Poses",
    description:
      "The REAL parsers over pasted engine logs — vina table + AutoDock4 DLG.",
  },
  {
    id: "interactions",
    label: "Analyze Interactions",
    description:
      "Contacts + PLIF, symmetry-aware pose RMSD, ligand efficiency, consensus.",
  },
  {
    id: "visualize",
    label: "Visualize",
    description:
      "The parsed poses' REAL affinity profile — a bar chart per mode.",
  },
  {
    id: "export",
    label: "Export",
    description:
      "The pose/dock rows through the rows-based table lane, digest-verified.",
  },
];

type DockStageId = "overview" | (typeof DOCKING_STAGES)[number]["id"];

/** The global search's exact-section request (part27 Phase 5,
 *  r443; extended to this workspace at r450): { stageId, nonce }
 *  or null — the App forwards the routing pair for the
 *  shell-migrated workflows and the page consumes it once. */
export interface DockStageRequest {
  readonly stageId: string | null;
  readonly nonce: number;
}

/** Route a loaded demo text-file sample to the lane it can actually fill. */
export function demoTextTarget(payload: {
  readonly sample_id: string;
  readonly file_type: string;
}): "dlg" | "ligand3d" | "receptor" | "copy" {
  if (payload.file_type === "dlg") {
    return "dlg";
  }
  if (payload.sample_id.endsWith("ligand-pdbqt")) {
    return "ligand3d";
  }
  if (payload.file_type === "pdb" || payload.file_type === "pdbqt") {
    return "receptor";
  }
  // README/overview or other text samples: copy-only, never a receptor
  return "copy";
}

export interface DockingPageProps {
  /** The pending search request (null when none is pending). */
  readonly stageRequest?: DockStageRequest | null;
  /** Called exactly once per consumed request, so App can clear it. */
  readonly onStageRequestConsumed?: () => void;
}

export function DockingPage({  stageRequest = null,
  onStageRequestConsumed,
}: DockingPageProps) {
  // part27 Phase 6 (r544 — the thirty-rounds firing continuing) — the
  // Docking page-body's Define Binding Site/Grid stage lane rides the
  // live locale through the ``dockingBindingSiteGrid`` branch (the
  // bindingSiteStrings lane var): the manual grid box card's title +
  // description, its six axis fields' labels and scientific
  // explanations (the axis letter the machine {0} slot), the grid
  // provenance readout's lead, the DOCKSTRING target box card (title,
  // description, the search placeholder, the three table headers, the
  // catalog's loading/failed/no-match empty states, the fetching note,
  // the filled-grid template), the auto-grid card (title +
  // description, the three source-input labels + the ligand
  // placeholder, the margin/scan-step/max-pockets fields, the preview
  // pair with its busy label, the needs-receptor note, the ambiguity
  // and no-candidates templates, the apply pair with its aria
  // template, the candidate dl terms, and the notes summary) — while
  // every VALUE stays machine: the GRID_SITE_METHODS engine/grid
  // vocabulary, the six numbers + suggestions + units, the target
  // rows and the six-key config text, the provenance state, the
  // coverage/confidence numbers, and the honesty notes. The two
  // sr-only aria-labels ("grid provenance", "auto grid source") stay
  // page-local machine literals — the part25 drift guard pins them
  // in the page source.
  //
  // part27 Phase 6 (r544/r545/r546/r547 — the Docking workspace
  // opening's remaining four lanes): the Select Ligands + Prepare
  // Ligands stages ride ``dockingLigands`` (ligandStrings), the
  // Prepare Receptor stage rides ``dockingReceptor``
  // (receptorStrings — its rejected-rows toggle composes through
  // countedNoun so the English row/rows morphology stays locale-aware),
  // the Configure Engine + Run Docking stages ride ``dockingEngineDock``
  // (engineDockStrings), and the four closing stages ride
  // ``dockingResultsExport`` (resultsExportStrings). Every VALUE stays
  // machine in all four lanes — the SMILES lines and their counts, the
  // artifact identity lines and digest spans, the report/census/result
  // lines, the engine names + boundary notes, the engine-log examples,
  // the backend's own table headers, the SMILES label, the sample logs,
  // and the request payloads — only the chrome localizes.
  const { locale, t } = useTranslation();
  const ligandStrings = t.dockingLigands;
  const receptorStrings = t.dockingReceptor;
  const bindingSiteStrings = t.dockingBindingSiteGrid;
  const engineDockStrings = t.dockingEngineDock;
  const resultsExportStrings = t.dockingResultsExport;

  // part27 Phase 5 (r450) — the shell stage state: "overview" is the
  // shell's own first stage; the ten §11.5 lanes follow in rail order.
  const [stage, setStage] = useState<DockStageId>("overview");

  // part27 Phase 5 (r450) — the global subsection search's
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
      requested !== null && DOCKING_STAGES.some((s) => s.id === requested);
    setStage(known ? (requested as DockStageId) : "overview");
    onStageRequestConsumed?.();
  }, [stageRequest]);

  // stage 1 — the ligand list
  const [ligandText, setLigandText] = useState<string>(
    "CCO\nCCN\nCC(=O)O\nc1ccccc1C\nCCO",
  );

  // stage 2 — the ligand PDBQT lane
  const [selectedLigand, setSelectedLigand] = useState<string>("");
  const [ligName, setLigName] = useState<string>("");
  const [ligCharge, setLigCharge] = useState<string>("");
  const [ligSeed, setLigSeed] = useState<number>(0);
  const [ligandResult, setLigandResult] = useState<LigandPdbqtResponse | null>(null);
  const [ligandError, setLigandError] = useState<string | null>(null);
  const [ligandBusy, setLigandBusy] = useState(false);
  const [ligandDigest, setLigandDigest] = useState<string | null>(null);

  // stage 9 — the Phase Eighteen 3D structure lane (Three.js): the
  // prepared ligand's PDBQT text fetched through the digest-verified
  // raw lane and the pasted receptor rendered as ball-and-stick
  const [ligand3dText, setLigand3dText] = useState<string | null>(null);
  const [ligand3dBusy, setLigand3dBusy] = useState(false);
  const [ligand3dError, setLigand3dError] = useState<string | null>(null);

  // stage 3 — the receptor preparation lane
  const [receptorText, setReceptorText] = useState<string>("");
  const [receptorFilename, setReceptorFilename] = useState<string>("receptor.pdbqt");
  // DOCK-3 — the format toggle: "pdb" rides the engine's Meeko branch
  // (the pasted PDB text is written as <stem>.pdb server-side, so the
  // polymer pipeline runs — AD4 typing, Gasteiger charges, polar
  // hydrogens; the report answers mode "meeko"), "pdbqt" the
  // passthrough re-filter this stage has always served
  const [receptorFormat, setReceptorFormat] = useState<"pdbqt" | "pdb">("pdbqt");
  const [removeWaters, setRemoveWaters] = useState(true);
  const [keepHetatm, setKeepHetatm] = useState(false);
  const [receptorChain, setReceptorChain] = useState<string>("");
  const [stripHydrogens, setStripHydrogens] = useState(true);
  // part25 Phase 5 — the opt-in bad-residue fallback: OFF by default;
  // the strict refusal (the 422 naming the residues) is the honest
  // default.  Only the Meeko (pdb) lane can hit broken templates.
  const [allowBadRes, setAllowBadRes] = useState(false);
  const [badResConfirm, setBadResConfirm] = useState<{
    readonly near: readonly string[];
    readonly removed: readonly string[];
    readonly counts: Readonly<Record<string, number>>;
  } | null>(null);
  const [receptorResult, setReceptorResult] = useState<ReceptorPrepareResponse | null>(null);
  const [pocketResult, setPocketResult] = useState<PocketExtractionResponse | null>(null);
  const [receptorError, setReceptorError] = useState<string | null>(null);
  const [receptorBusy, setReceptorBusy] = useState(false);
  const [receptorDigest, setReceptorDigest] = useState<string | null>(null);

  // part23 §3.1 — the real structure file import lane (an ADDITION to
  // the paste lanes, never a replacement: the paste lane stays the
  // authority for docking; the import validates + previews + registers
  // the originals as artifacts)
  const [receptorImport, setReceptorImport] = useState<StagedImport | null>(null);
  const [ligandImport, setLigandImport] = useState<StagedImport | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [receptorImportNote, setReceptorImportNote] = useState<string | null>(null);
  const [ligandImportNote, setLigandImportNote] = useState<string | null>(null);
  const [ligandImportRejected, setLigandImportRejected] = useState<
    readonly LigandRejectRow[] | null
  >(null);
  const [rejectedExpanded, setRejectedExpanded] = useState(false);
  const [receptorDragOver, setReceptorDragOver] = useState(false);
  const [ligandDragOver, setLigandDragOver] = useState(false);

  // stage 4 — the binding site / grid box
  const [centerX, setCenterX] = useState(0);
  const [centerY, setCenterY] = useState(0);
  const [centerZ, setCenterZ] = useState(0);
  const [sizeX, setSizeX] = useState(22.5);
  const [sizeY, setSizeY] = useState(22.5);
  const [sizeZ, setSizeZ] = useState(22.5);
  // part25 Phase 6 — the auto-grid lane: where the submitted box came
  // from (the provenance the dock run records) + the preview state.
  // The provenance starts honest ("manual" — the stage-4 defaults);
  // an auto apply or a DOCKSTRING pick replaces it; every manual edit
  // afterwards downgrades it back (the numbers are then the manual
  // ones and the run record must not claim otherwise).
  const [gridProvenance, setGridProvenance] = useState<GridProvenanceFields>(() =>
    manualProvenance(),
  );
  const markManual = useCallback(() => {
    setGridProvenance((prior) => manualEditDowngrade(prior));
  }, []);
  const [autoMethod, setAutoMethod] = useState<GridSiteMethod>("pocket_scan");
  const [autoLigandText, setAutoLigandText] = useState("");
  const [autoCoordsText, setAutoCoordsText] = useState("");
  const [autoResiduesText, setAutoResiduesText] = useState("");
  const [autoPadding, setAutoPadding] = useState(4);
  const [autoScanStep, setAutoScanStep] = useState(1);
  const [autoMaxPockets, setAutoMaxPockets] = useState(5);
  const [autoPreview, setAutoPreview] = useState<GridSitePreviewResponse | null>(null);
  const [autoBusy, setAutoBusy] = useState(false);
  const [autoError, setAutoError] = useState<string | null>(null);
  const [appliedCandidateKey, setAppliedCandidateKey] = useState<string | null>(null);
  const [targets, setTargets] = useState<readonly DockstringTargetRow[]>([]);
  const [targetsError, setTargetsError] = useState<string | null>(null);
  const [targetsBusy, setTargetsBusy] = useState(true);
  const [targetQuery, setTargetQuery] = useState<string>("");
  const [targetView, setTargetView] = useState<DockstringTargetView | null>(null);
  const [targetViewError, setTargetViewError] = useState<string | null>(null);
  const [targetBusy, setTargetBusy] = useState(false);

  // stage 5 — the engine catalog + the benchmark objective lane
  const [enginesCatalog, setEnginesCatalog] = useState<EnginesResponse | null>(null);
  const [enginesError, setEnginesError] = useState<string | null>(null);
  const [enginesBusy, setEnginesBusy] = useState(true);
  const [objectiveName, setObjectiveName] = useState<string>("");
  const [objectiveScoresText, setObjectiveScoresText] = useState<string>("F2 -9.5");
  const [objectiveQed, setObjectiveQed] = useState<number>(0.8);
  const [objectiveResult, setObjectiveResult] = useState<ObjectiveResponse | null>(null);
  const [objectiveError, setObjectiveError] = useState<string | null>(null);
  const [objectiveBusy, setObjectiveBusy] = useState(false);

  // part26 R16 — the host's measured compute-device capability (the
  // /system/compute-devices lane, fetched once): the docking form's
  // read-only Compute note renders from THIS report — no GPU option
  // exists for docking (no integrated engine has a GPU execution
  // mode), so none is offered and none is faked
  const [computeNote, setComputeNote] = useState<string | null>(null);

  // stage 6 — the dock lane (job by default, sync as the route declares)
  const [dockEngine, setDockEngine] = useState<"vina" | "autodock4">("vina");
  const [exhaustiveness, setExhaustiveness] = useState(8);
  const [numModes, setNumModes] = useState(9);
  // DOCK-1 — the AutoDock4 grid quantization riding the dock request
  // (vina ignores it — stated, never silent)
  const [gridSpacing, setGridSpacing] = useState(0.375);
  // part23 §4.2 — the honest spacing validation: an invalid value
  // blocks the request visibly, never silently discarded or defaulted
  const spacingCheck = spacingIssue(gridSpacing);
  const spacingProblem = spacingCheck.kind === "ok" ? null : spacingCheck;
  const [workers, setWorkers] = useState(1);
  const [dockSeed, setDockSeed] = useState(0);
  const [timeoutS, setTimeoutS] = useState(3600);
  const [dockMode, setDockMode] = useState<DockMode>("job");
  const [dockJobId, setDockJobId] = useState<string | null>(null);
  // R434 (part26 Phase 2 / R11, the DockingPage migration): the
  // managed run's liveness guard replaces the old dockJobId !== null
  // gate — that gate never released after a terminal state (one job
  // run left the button disabled forever); runActive occupies the
  // lane while QUEUED/RUNNING/CANCELLATION_REQUESTED and releases
  // the moment the tracked view proves terminal, re-enabling a valid
  // new run while still preventing duplicate active submission
  const { runActive: dockRunActive } = useActiveManagedRun(
    dockMode === "job" ? dockJobId : null,
  );
  const [dockRowsView, setDockRowsView] = useState<DockRowsView | null>(null);
  const [dockError, setDockError] = useState<string | null>(null);
  const [dockBusy, setDockBusy] = useState(false);
  const [dockProgress, setDockProgress] = useState<readonly JobProgressPayload[]>([]);

  // stage 7 — the pasted engine logs
  const [vinaText, setVinaText] = useState<string>("");
  const [vinaResult, setVinaResult] = useState<VinaParseResponse | null>(null);
  const [vinaError, setVinaError] = useState<string | null>(null);
  const [vinaBusy, setVinaBusy] = useState(false);
  const [dlgText, setDlgText] = useState<string>("");
  const [dlgResult, setDlgResult] = useState<DlgParseResponse | null>(null);
  const [dlgError, setDlgError] = useState<string | null>(null);
  const [dlgBusy, setDlgBusy] = useState(false);

  // stage 8a — the contacts + PLIF lane
  const [ligandCsvText, setLigandCsvText] = useState<string>(SAMPLE_LIGAND_ATOMS_CSV);
  const [receptorCsvText, setReceptorCsvText] = useState<string>(SAMPLE_RECEPTOR_ATOMS_CSV);
  const [ligandAtoms, setLigandAtoms] = useState<readonly ContactAtomFields[]>([]);
  const [receptorAtoms, setReceptorAtoms] = useState<readonly ContactAtomFields[]>([]);
  const [contactsCutoff, setContactsCutoff] = useState(5);
  const [contactsResult, setContactsResult] = useState<ContactsResponse | null>(null);
  const [contactsError, setContactsError] = useState<string | null>(null);
  const [contactsBusy, setContactsBusy] = useState(false);

  // stage 7/8a — DOCK-4: the six docking figure families
  // (viz/docking_plots.py's own engines, served through one route); the
  // export format is ONE page-level choice shared by both figure lanes
  const [dockingFigureFormat, setDockingFigureFormat] = useState<
    "PNG" | "SVG" | "TIFF" | "JPEG"
  >("PNG");
  const [posesFigure, setPosesFigure] = useState<ArtifactView | null>(null);
  const [posesFigureError, setPosesFigureError] = useState<string | null>(null);
  const [posesFigureBusy, setPosesFigureBusy] = useState(false);
  const [posesFigureDigest, setPosesFigureDigest] = useState<string | null>(null);
  // part26 R17 — the two-panel all-poses / best-pose vs control figure's
  // own inputs (the control score is ALWAYS an explicit user-supplied
  // kcal/mol reference — never invented; the source label carries its
  // provenance)
  const [posesControlScoreText, setPosesControlScoreText] = useState("");
  const [posesControlSource, setPosesControlSource] = useState("");
  const [posesLigandLabel, setPosesLigandLabel] = useState("ligand");
  const [posesControlFigure, setPosesControlFigure] = useState<ArtifactView | null>(null);
  const [posesControlFigureError, setPosesControlFigureError] = useState<string | null>(null);
  const [posesControlFigureBusy, setPosesControlFigureBusy] = useState(false);
  const [posesControlFigureDigest, setPosesControlFigureDigest] = useState<string | null>(null);
  const [contactsFigure, setContactsFigure] = useState<ArtifactView | null>(null);
  const [contactsFigureError, setContactsFigureError] = useState<
    string | null
  >(null);
  const [contactsFigureBusy, setContactsFigureBusy] = useState(false);
  const [contactsFigureDigest, setContactsFigureDigest] = useState<
    string | null
  >(null);
  // part33 — the remaining docking figure families (top-ligands,
  // consensus-ranking, receptor-atom-types), one shared artifact lane
  const [extraFigure, setExtraFigure] = useState<ArtifactView | null>(null);
  const [extraFigureFamily, setExtraFigureFamily] = useState<string | null>(null);
  const [extraFigureError, setExtraFigureError] = useState<string | null>(null);
  const [extraFigureBusy, setExtraFigureBusy] = useState(false);
  const [extraFigureDigest, setExtraFigureDigest] = useState<string | null>(null);

  // stage 8b — the pose RMSD lane
  const [rmsdSmiles, setRmsdSmiles] = useState<string>("CCO");
  const [rmsdRefText, setRmsdRefText] = useState<string>(
    "0.0 0.0 0.0\n1.5 0.0 0.0\n0.0 1.5 0.0",
  );
  const [rmsdPosesText, setRmsdPosesText] = useState<string>(
    "0.0 0.0 0.0\n1.5 0.0 0.0\n0.0 1.5 0.0\n\n2.0 0.0 0.0\n3.5 0.0 0.0\n2.0 1.5 0.0",
  );
  const [rmsdClusterThresholdText, setRmsdClusterThresholdText] = useState<string>("2.0");
  const [rmsdResult, setRmsdResult] = useState<PoseRmsdResponse | null>(null);
  const [rmsdError, setRmsdError] = useState<string | null>(null);
  const [rmsdBusy, setRmsdBusy] = useState(false);

  // stage 8c — the scoring lane
  const [leAffinity, setLeAffinity] = useState<string>("-8.5");
  const [leHeavyAtoms, setLeHeavyAtoms] = useState<string>("17");
  const [leResult, setLeResult] = useState<LigandEfficiencyResponse | null>(null);
  const [leError, setLeError] = useState<string | null>(null);
  const [leBusy, setLeBusy] = useState(false);
  const [consensusSelected, setConsensusSelected] = useState<
    Record<string, boolean>
  >({ mode: false, affinity: true, rmsd_ub: false, rmsd_lb: false });
  const [consensusDirections, setConsensusDirections] = useState<
    Record<string, boolean>
  >({ mode: true, affinity: false, rmsd_ub: false, rmsd_lb: false });
  const [consensusWeightsText, setConsensusWeightsText] = useState<string>("");
  const [consensusResult, setConsensusResult] = useState<ConsensusResponse | null>(null);
  const [consensusError, setConsensusError] = useState<string | null>(null);
  const [consensusBusy, setConsensusBusy] = useState(false);

  // stage 9 — the figure lane
  const [figureFormat, setFigureFormat] = useState<"PNG" | "SVG" | "TIFF" | "JPEG">("PNG");
  const [poseFigure, setPoseFigure] = useState<ArtifactView | null>(null);
  const [figureError, setFigureError] = useState<string | null>(null);
  const [figureBusy, setFigureBusy] = useState(false);
  const [figureDigest, setFigureDigest] = useState<string | null>(null);

  // stage 10 — the export lane
  const [exportFormat, setExportFormat] = useState<"csv" | "tsv" | "xlsx">("csv");
  const [exportSource, setExportSource] = useState<ExportSource>("vina-poses");
  const [exportArtifact, setExportArtifact] = useState<ArtifactView | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportDigest, setExportDigest] = useState<string | null>(null);

  // stage 5: the live engine catalog (the route's own honest verdict)
  useEffect(() => {
    let cancelled = false;
    setEnginesBusy(true);
    dockingApi
      .engines()
      .then((response) => {
        if (cancelled) {
          return;
        }
        setEnginesCatalog(response);
        setEnginesError(null);
        setObjectiveName((current) =>
          current === "" ? (response.dockstring.objectives[0] ?? "") : current,
        );
      })
      .catch((error) => {
        if (!cancelled) {
          setEnginesError(describeError(error));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setEnginesBusy(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // part26 R16 — the measured compute capability, once on mount: the
  // read-only Compute note beside the engine catalog (a failed fetch
  // is an honest note, never a blocked page)
  useEffect(() => {
    let cancelled = false;
    systemApi
      .computeDevices()
      .then((report) => {
        if (!cancelled) {
          setComputeNote(dockingComputeNote(report));
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setComputeNote(
            `Compute: capability report unavailable (${describeError(error)}) ` +
              "— no GPU claim is made for docking; every integrated engine " +
              "is CPU-only.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // stage 4: the DOCKSTRING target catalog (best-effort at mount)
  useEffect(() => {
    let cancelled = false;
    setTargetsBusy(true);
    dockingApi
      .dockstringTargets()
      .then((response) => {
        if (!cancelled) {
          setTargets(response.targets);
          setTargetsError(null);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setTargetsError(describeError(error));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setTargetsBusy(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // stage 1: the deduplicated ligand list (one SMILES per row)
  const ligands = useMemo(() => {
    const seen = new Set<string>();
    const unique: string[] = [];
    for (const line of ligandText.split("\n")) {
      const trimmed = line.trim();
      if (trimmed !== "" && !seen.has(trimmed)) {
        seen.add(trimmed);
        unique.push(trimmed);
      }
    }
    return unique;
  }, [ligandText]);

  const parsedSmilesCount = useMemo(
    () =>
      ligandText
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line !== "").length,
    [ligandText],
  );

  const selectedSmiles = useMemo(
    () =>
      ligands.includes(selectedLigand)
        ? selectedLigand
        : (ligands[0] ?? ""),
    [ligands, selectedLigand],
  );

  // stage 2: the ligand PDBQT lane
  const handleLigandPdbqt = useCallback(async () => {
    if (selectedSmiles === "") {
      return;
    }
    const chargeValue =
      ligCharge.trim() === "" ? null : Number(ligCharge.trim());
    if (chargeValue !== null && !Number.isFinite(chargeValue)) {
      setLigandError("charge must be a number (−10…10, the route's own bound)");
      return;
    }
    setLigandBusy(true);
    setLigandError(null);
    setLigandResult(null);
    setLigandDigest(null);
    try {
      const response = await dockingApi.ligandPdbqt({
        smiles: selectedSmiles,
        name: ligName.trim() === "" ? null : ligName.trim(),
        charge: chargeValue,
        seed: ligSeed,
      });
      setLigandResult(response);
    } catch (error) {
      setLigandError(describeError(error));
    } finally {
      setLigandBusy(false);
    }
  }, [selectedSmiles, ligName, ligCharge, ligSeed]);

  // stage 3: the receptor preparation lane
  const receptorPrepareOptions = useCallback(
    (confirmBadRes: boolean) => ({
      pdbqtText: receptorText,
      format: receptorFormat,
      filename: receptorFilename.trim() === "" ? "receptor.pdbqt" : receptorFilename.trim(),
      removeWaters,
      keepHetatm,
      chain: receptorChain.trim() === "" ? null : receptorChain.trim(),
      stripHydrogens,
      // part25 Phase 5: the opt-in fallback + the grid-box center of
      // stage 4 as the proximity reference (radius = half the box's
      // largest dimension).
      allowBadRes: receptorFormat === "pdb" && allowBadRes,
      bindingSite: {
        center: [centerX, centerY, centerZ] as [number, number, number],
        radius: Math.max(sizeX, sizeY, sizeZ) / 2,
      },
      confirmBadRes,
    }),
    [
      receptorText, receptorFormat, receptorFilename, removeWaters, keepHetatm,
      receptorChain, stripHydrogens, allowBadRes, centerX, centerY, centerZ,
      sizeX, sizeY, sizeZ,
    ],
  );

  const runReceptorPrepare = useCallback(
    async (confirmBadRes: boolean) => {
      setReceptorBusy(true);
      setReceptorError(null);
      setBadResConfirm(null);
      try {
        const response = await dockingApi.receptorPrepare({
          ...receptorPrepareOptions(confirmBadRes),
        });
        setReceptorResult(response);
        setReceptorDigest(null);
      } catch (error) {
        const confirmation = badResConfirmation(error);
        if (confirmation !== null) {
          // the near-site gate: show exactly what would be lost and let
          // the user consciously accept or cancel -- never silently
          // proceed (part25 Phase 5's confirmation requirement).
          setBadResConfirm({
            near: confirmation.near,
            removed: confirmation.removed,
            counts: confirmation.counts,
          });
        } else {
          setReceptorError(describeError(error));
        }
      } finally {
        setReceptorBusy(false);
      }
    },
    [receptorPrepareOptions],
  );

  const handleReceptorPrepare = useCallback(() => {
    if (receptorText.trim() === "") {
      return;
    }
    setReceptorResult(null);
    void runReceptorPrepare(false);
  }, [receptorText, runReceptorPrepare]);

  // part23 §3.1 — stage the import lane's own suffix validation (the
  // honest client-side mirror of the route's 415 whitelist; the route
  // stays the authority)
  const selectImportFile = useCallback(
    (
      file: File | null,
      suffixes: readonly string[],
      label: string,
      stage: (staged: StagedImport | null) => void,
    ) => {
      if (file === null) {
        stage(null);
        return;
      }
      const suffix = fileSuffixOf(file.name);
      if (!suffixes.includes(suffix)) {
        stage(null);
        setImportError(
          `${label}: unsupported file type ${suffix || "(no suffix)"} — allowed: ${suffixes.join(", ")}`,
        );
        return;
      }
      setImportError(null);
      stage({ file, name: file.name, sizeBytes: file.size });
    },
    [],
  );

  const handleReceptorImportSelect = useCallback(
    (file: File | null) =>
      selectImportFile(file, RECEPTOR_IMPORT_SUFFIXES, "receptor import", setReceptorImport),
    [selectImportFile],
  );

  const handleLigandImportSelect = useCallback(
    (file: File | null) =>
      selectImportFile(file, LIGAND_IMPORT_SUFFIXES, "ligand import", setLigandImport),
    [selectImportFile],
  );

  // part23 §3.1 — the real file import: the receptor rides the SAME
  // prepare_protein the paste lane serves (its audit fills the preview
  // note; the original text fills the paste lane's own state so the
  // existing prepare flow keeps working unchanged), the ligand appends
  // the RDKit-canonical SMILES to the stage-one list.  Both originals
  // register as digest-verified structure artifacts server-side.
  const handleImportStructures = useCallback(async () => {
    if (receptorImport === null && ligandImport === null) {
      return;
    }
    setImportBusy(true);
    setImportError(null);
    setReceptorImportNote(null);
    setLigandImportNote(null);
    setLigandImportRejected(null);
    setRejectedExpanded(false);
    try {
      const response = await dockingApi.importStructures({
        receptor: receptorImport !== null ? receptorImport.file : null,
        ligand: ligandImport !== null ? ligandImport.file : null,
      });
      if (response.receptor !== null && receptorImport !== null) {
        const report = response.receptor.report;
        // the original text fills the paste lane (the preview path is
        // the same derived-from-text scene the paste lane renders)
        setReceptorText(await receptorImport.file.text());
        setReceptorFilename(receptorImport.name);
        setReceptorResult({
          report: response.receptor.report,
          artifact: response.receptor.cleaned_artifact,
        });
        setReceptorDigest(null);
        const suffix = fileSuffixOf(receptorImport.name);
        if (suffix === ".pdb") {
          setReceptorFormat("pdb");
        } else if (suffix === ".pdbqt") {
          setReceptorFormat("pdbqt");
        }
        const cifNote =
          suffix === ".cif" || suffix === ".mmcif"
            ? " — the mmCIF lane the paste toggle does not carry; the import already registered the cleaned receptor"
            : "";
        setReceptorImportNote(
          `imported from file: ${receptorImport.name} (${report.input_atoms} input atoms, ` +
            `${report.output_atoms} output atoms, mode ${report.mode}) — the text fills the paste lane below; ` +
            `cleaned receptor artifact ${response.receptor.cleaned_artifact_id}` +
            cifNote,
        );
      }
      if (response.ligand !== null && ligandImport !== null) {
        const ligand = response.ligand;
        // append the canonical SMILES the backend parsed (the names
        // ride the note, never the SMILES-per-row textarea)
        setLigandText((current) => {
          const rows = current.split("\n").filter((row) => row.trim() !== "");
          return [...rows, ...ligand.smiles].join("\n");
        });
        const named = ligand.names.filter((name) => name !== "");
        const nameNote =
          named.length > 0 ? ` — names: ${named.join(", ")}` : "";
        setLigandImportNote(
          `imported ${ligand.n_molecules} molecule${ligand.n_molecules === 1 ? "" : "s"} from ` +
            `${ligandImport.name} (${ligand.n_rejected} rejected)` +
            nameNote,
        );
        setLigandImportRejected(
          ligand.rejected.length > 0 ? ligand.rejected : null,
        );
      }
    } catch (error) {
      setImportError(describeError(error));
    } finally {
      setImportBusy(false);
    }
  }, [receptorImport, ligandImport]);

  // stage 4: the DOCKSTRING target picker (searchable, live)
  const filteredTargets = useMemo(() => {
    const query = targetQuery.trim().toLowerCase();
    if (query === "") {
      return targets;
    }
    return targets.filter((row) =>
      row.target.toLowerCase().includes(query),
    );
  }, [targets, targetQuery]);

  const selectTarget = useCallback(async (name: string) => {
    setTargetBusy(true);
    setTargetViewError(null);
    try {
      const view = await dockingApi.dockstringTarget(name);
      setTargetView(view);
      setCenterX(view.center[0] ?? 0);
      setCenterY(view.center[1] ?? 0);
      setCenterZ(view.center[2] ?? 0);
      setSizeX(view.size[0] ?? 22.5);
      setSizeY(view.size[1] ?? 22.5);
      setSizeZ(view.size[2] ?? 22.5);
      // part25 Phase 6 — the catalog pick is a provenance of its own
      setGridProvenance(dockstringProvenance(view.name));
      setAppliedCandidateKey(null);
    } catch (error) {
      setTargetView(null);
      setTargetViewError(describeError(error));
    } finally {
      setTargetBusy(false);
    }
  }, []);

  // part25 Phase 6 — the auto-grid preview: the four valid sources
  // (never a centroid), the client-side input narrowing with labeled
  // errors, and the honest empty answer when the scan finds nothing.
  const handleAutoPreview = useCallback(async () => {
    if (receptorText.trim() === "") {
      setAutoError("the auto grid needs the receptor (stage 3) — the scan, the coverage census and the residue lane all read its atoms");
      return;
    }
    let ligandText: string | null = null;
    let ligandCoordinates: readonly (readonly number[])[] | null = null;
    let residues: readonly string[] | null = null;
    if (autoMethod === "reference_ligand") {
      if (autoLigandText.trim() === "") {
        setAutoError("paste the co-crystal ligand's own PDB/PDBQT records — its experimental position is the evidence");
        return;
      }
      ligandText = autoLigandText;
    } else if (autoMethod === "ligand_coordinates") {
      const parsed = parseCoordinatesText(autoCoordsText);
      if (parsed.kind === "error") {
        setAutoError(parsed.message);
        return;
      }
      ligandCoordinates = parsed.rows;
    } else if (autoMethod === "selected_residues") {
      const parsed = parseResiduesText(autoResiduesText);
      if (parsed.kind === "error") {
        setAutoError(parsed.message);
        return;
      }
      residues = parsed.ids;
    }
    setAutoBusy(true);
    setAutoError(null);
    try {
      const response = await dockingApi.gridSitePreview({
        receptorPdbqt: receptorText,
        method: autoMethod,
        ligandText,
        ligandCoordinates,
        residues,
        padding: autoPadding,
        scanStep: autoScanStep,
        maxPockets: autoMaxPockets,
      });
      setAutoPreview(response);
      setAppliedCandidateKey(null);
    } catch (error) {
      setAutoPreview(null);
      setAutoError(describeError(error));
    } finally {
      setAutoBusy(false);
    }
  }, [
    receptorText, autoMethod, autoLigandText, autoCoordsText,
    autoResiduesText, autoPadding, autoScanStep, autoMaxPockets,
  ]);

  // applying a candidate only fills the six manual numbers (the
  // viewer consumes the same state, so the 3D view syncs itself) and
  // records the provenance; the manual inputs stay editable — the
  // override is preserved, and any later edit downgrades the
  // provenance honestly.
  const applyAutoCandidate = useCallback((candidate: GridSiteCandidate) => {
    const [cx, cy, cz] = candidate.center;
    const [sx, sy, sz] = candidate.size;
    if (
      cx === undefined ||
      cy === undefined ||
      cz === undefined ||
      sx === undefined ||
      sy === undefined ||
      sz === undefined
    ) {
      return;
    }
    setCenterX(cx);
    setCenterY(cy);
    setCenterZ(cz);
    setSizeX(sx);
    setSizeY(sy);
    setSizeZ(sz);
    setGridProvenance(provenanceFromCandidate(candidate));
    setAppliedCandidateKey(
      `${candidate.method}:${candidate.pocketId ?? candidate.source}`,
    );
  }, []);

  // stage 5: the benchmark objective lane
  const handleObjective = useCallback(async () => {
    setObjectiveBusy(true);
    setObjectiveError(null);
    setObjectiveResult(null);
    try {
      if (objectiveName === "") {
        throw new Error("pick one of the catalog's own objective names");
      }
      const scores = parseScoresInput(
        objectiveScoresText,
        "the objective scores",
      );
      const response = await dockingApi.dockstringObjective({
        name: objectiveName,
        scores,
        qed: objectiveQed,
      });
      setObjectiveResult(response);
    } catch (error) {
      setObjectiveError(describeError(error));
    } finally {
      setObjectiveBusy(false);
    }
  }, [objectiveName, objectiveScoresText, objectiveQed]);

  // part36 follow-up — Run Docking and the campaign lane must hand the
  // engine a genuine PDBQT receptor. An imported or prepared receptor's
  // cleaned artifact is read back as text; a PDB receptor is prepared
  // through the Meeko lane first; raw PDB in the PDBQT passthrough lane
  // is refused before any job starts, with the corrective action named.
  const resolveDockReceptor = useCallback(async (): Promise<string> => {
    const pdbRecords = pdbOnlyRecordNames(receptorText);
    if (receptorFormat === "pdbqt" && pdbRecords.length > 0) {
      throw new Error(
        `the receptor text is a PDB file, not a PDBQT structure — detected ` +
          `PDB-only records (${pdbRecords.join(", ")}); select the pdb (Meeko) ` +
          "preparation lane and prepare the receptor before docking",
      );
    }
    if (receptorResult !== null) {
      const download = await artifactsApi.download(
        receptorResult.artifact.artifact_id,
      );
      const cleaned = await download.blob.text();
      if (cleaned.trim() === "") {
        throw new Error(
          "the prepared receptor artifact is empty; prepare the receptor again",
        );
      }
      return cleaned;
    }
    if (receptorFormat === "pdb") {
      const prepared = await dockingApi.receptorPrepare(
        receptorPrepareOptions(false),
      );
      setReceptorResult(prepared);
      setReceptorDigest(null);
      const download = await artifactsApi.download(
        prepared.artifact.artifact_id,
      );
      const cleaned = await download.blob.text();
      if (cleaned.trim() === "") {
        throw new Error(
          "receptor preparation returned an empty PDBQT artifact",
        );
      }
      return cleaned;
    }
    return receptorText;
  }, [receptorText, receptorFormat, receptorResult, receptorPrepareOptions]);

  // stage 6: the dock lane (job by default; sync answers directly)
  const handleDock = useCallback(async () => {
    if (spacingProblem !== null) {
      setDockError(spacingProblem.message);
      return;
    }
    if (ligands.length === 0 || receptorText.trim() === "") {
      return;
    }
    setDockBusy(true);
    setDockError(null);
    setDockRowsView(null);
    setDockJobId(null);
    setDockProgress([]);
    try {
      const receptorPdbqt = await resolveDockReceptor();
      const response = await dockingApi.dock({
        smiles: ligands,
        receptorPdbqt,
        engine: dockEngine,
        center: [centerX, centerY, centerZ],
        size: [sizeX, sizeY, sizeZ],
        spacing: gridSpacing,
        exhaustiveness,
        numModes,
        workers,
        seed: dockSeed,
        timeoutS,
        mode: dockMode,
        // part25 Phase 6 — the grid provenance rides the run record
        gridProvenance,
      });
      if (response.mode === "sync") {
        setDockRowsView(response);
      } else {
        setDockJobId(response.job.job_id);
      }
    } catch (error) {
      setDockError(describeError(error));
    } finally {
      setDockBusy(false);
    }
  }, [
    spacingProblem,
    ligands, receptorText, resolveDockReceptor, dockEngine, centerX, centerY,
    centerZ, sizeX, sizeY, sizeZ, gridSpacing, exhaustiveness, numModes, workers,
    dockSeed, timeoutS, dockMode, gridProvenance,
  ]);

  const handleDockResult = useCallback((result: unknown) => {
    try {
      setDockRowsView(parseDockRows(result, "dock job result"));
    } catch (error) {
      setDockError(describeError(error));
    }
  }, []);

  // DOCK-2 — the durable, resumable campaign lane (the roadmap's
  // row 20): named ligand PDBQT entries pasted as
  // "=== name ==="-marked blocks, the same box the dock lane rides,
  // the resume census read lane
  const [campaignIdInput, setCampaignIdInput] = useState("");
  const [campaignLigandsText, setCampaignLigandsText] = useState("");
  const [campaignBusy, setCampaignBusy] = useState(false);
  const [campaignJobId, setCampaignJobId] = useState<string | null>(null);
  // R434 (part26 R11): the campaign lane's liveness guard — same
  // migration as the dock lane (the old campaignJobId !== null gate
  // never released after a terminal state)
  const { runActive: campaignRunActive } = useActiveManagedRun(
    campaignJobId,
  );
  const [campaignError, setCampaignError] = useState<string | null>(null);
  const [campaignResult, setCampaignResult] = useState<
    CampaignResultView | null
  >(null);
  const [campaignCensus, setCampaignCensus] = useState<
    CampaignCensusView | null
  >(null);
  const [campaignLastId, setCampaignLastId] = useState<string | null>(null);
  const [campaignSkipExisting, setCampaignSkipExisting] = useState(true);

  const parseCampaignEntries = useCallback((): {
    name: string;
    text: string;
  }[] | string => {
    // the "=== name ==="-marked blocks: the client pre-flight parses
    // the paste lane BEFORE any request fires (the DL-1 rule)
    const entries: { name: string; text: string }[] = [];
    const blocks = campaignLigandsText.split(/^=== (.+?) ===$/m);
    // split yields [pre, name1, text1, name2, text2, ...]
    for (let i = 1; i + 1 < blocks.length + 1; i += 2) {
      const name = (blocks[i] ?? "").trim();
      const text = (blocks[i + 1] ?? "").trim();
      if (name === "" || text === "") {
        return "every campaign ligand needs a non-empty name and PDBQT text";
      }
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(name)) {
        return (
          `the ligand name ${JSON.stringify(name)} must be filename-safe ` +
          "[A-Za-z0-9][A-Za-z0-9._-]{0,63}"
        );
      }
      entries.push({ name, text });
    }
    if (entries.length === 0) {
      return "the campaign lane needs at least one " +
        '\"=== name ===\"-marked ligand PDBQT block';
    }
    const names = entries.map((entry) => entry.name);
    if (new Set(names).size !== names.length) {
      return "ligand names must be unique within the campaign";
    }
    return entries;
  }, [campaignLigandsText]);

  const handleCampaignSubmit = useCallback(async () => {
    if (spacingProblem !== null) {
      setCampaignError(spacingProblem.message);
      return;
    }
    setCampaignBusy(true);
    setCampaignError(null);
    setCampaignJobId(null);
    setCampaignResult(null);
    setCampaignCensus(null);
    try {
      const entries = parseCampaignEntries();
      if (typeof entries === "string") {
        throw new Error(entries);
      }
      const receptorPdbqt = await resolveDockReceptor();
      const response = await dockingApi.campaignSubmit({
        campaignId: campaignIdInput.trim() === "" ? null : campaignIdInput.trim(),
        ligands: entries,
        receptorPdbqt,
        center: [centerX, centerY, centerZ],
        size: [sizeX, sizeY, sizeZ],
        spacing: gridSpacing,
        exhaustiveness,
        numModes,
        workers,
        seed: dockSeed,
        timeoutS,
        skipExisting: campaignSkipExisting,
      });
      setCampaignLastId(response.campaign_id);
      setCampaignCensus(response.census);
      setCampaignJobId(response.job.job_id);
    } catch (error) {
      const message = describeError(error);
      setCampaignError(
        message.includes("docking engine unavailable")
          ? `${message} — install the AutoDock Vina engine for this platform and restart the sidecar`
          : message,
      );
    } finally {
      setCampaignBusy(false);
    }
  }, [
    parseCampaignEntries,
    campaignIdInput,
    resolveDockReceptor,
    centerX,
    centerY,
    centerZ,
    sizeX,
    sizeY,
    sizeZ,
    gridSpacing,
    exhaustiveness,
    numModes,
    workers,
    dockSeed,
    timeoutS,
    campaignSkipExisting,
    spacingProblem,
  ]);

  const handleCampaignResult = useCallback((result: unknown) => {
    try {
      const view = parseCampaignResultView(
        result,
        "campaign job result",
      );
      setCampaignResult(view);
      setCampaignCensus(view.census);
    } catch (error) {
      setCampaignError(describeError(error));
    }
  }, []);

  const handleCampaignCensus = useCallback(async () => {
    const id = campaignLastId ?? campaignIdInput.trim();
    if (id === "") {
      setCampaignError(
        "the census read lane needs a campaign id (submit first or paste one)",
      );
      return;
    }
    setCampaignBusy(true);
    setCampaignError(null);
    try {
      const view = await dockingApi.campaignCensus(id);
      setCampaignCensus(view.census);
      setCampaignLastId(view.campaign_id);
    } catch (error) {
      const message = describeError(error);
      setCampaignError(
        message.includes("Unknown campaign_id")
          ? `${message} — submit a campaign first or paste a valid id`
          : message,
      );
    } finally {
      setCampaignBusy(false);
    }
  }, [campaignLastId, campaignIdInput]);

  // stage 6's live telemetry: the dock job's per-ligand job.progress
  // envelopes (progress-only — the rows come from the REST relay)
  useEffect(() => {
    if (dockJobId === null) {
      return;
    }
    const stream = getEventStream();
    const unsubscribe = stream.subscribe((envelope) => {
      if (envelope.job_id !== dockJobId) {
        return;
      }
      if (envelope.event_type === "job.progress") {
        try {
          const payload = parseJobProgressPayload(
            envelope.payload,
            "job.progress",
          );
          // r767 (the ظظظ.txt freeze lane): the per-ligand envelope
          // append is capped to the last 200 — the r762
          // GenerativePage/DL-Monitor class (the uncapped append's
          // O(run) growth + O(n) spread-copy starved clicks on long
          // dock runs); the count line + the last payload keep the
          // live tail, never the head.
          setDockProgress((prev) => [...prev, payload].slice(-200));
        } catch (error) {
          setDockError(describeError(error));
        }
      }
    });
    return unsubscribe;
  }, [dockJobId]);

  // stage 7: the pasted-log parse lanes
  const handleParseVina = useCallback(async () => {
    setVinaBusy(true);
    setVinaError(null);
    setVinaResult(null);
    try {
      const response = await dockingApi.parseVina(vinaText);
      setVinaResult(response);
    } catch (error) {
      setVinaError(describeError(error));
    } finally {
      setVinaBusy(false);
    }
  }, [vinaText]);

  const handleParseDlg = useCallback(async () => {
    setDlgBusy(true);
    setDlgError(null);
    setDlgResult(null);
    try {
      const response = await dockingApi.parseDlg(dlgText);
      setDlgResult(response);
    } catch (error) {
      setDlgError(describeError(error));
    } finally {
      setDlgBusy(false);
    }
  }, [dlgText]);

  // stage 8a: the contacts + PLIF lane
  const handleParseLigandCsv = useCallback(() => {
    setContactsError(null);
    try {
      setLigandAtoms(parseAtomRows(ligandCsvText, "the ligand CSV"));
    } catch (error) {
      setContactsError(describeError(error));
    }
  }, [ligandCsvText]);

  const handleParseReceptorCsv = useCallback(() => {
    setContactsError(null);
    try {
      setReceptorAtoms(parseAtomRows(receptorCsvText, "the receptor CSV"));
    } catch (error) {
      setContactsError(describeError(error));
    }
  }, [receptorCsvText]);

  const handleContacts = useCallback(async () => {
    setContactsBusy(true);
    setContactsError(null);
    setContactsResult(null);
    try {
      const response = await dockingApi.contacts({
        ligand: ligandAtoms,
        receptor: receptorAtoms,
        cutoff: contactsCutoff,
      });
      setContactsResult(response);
    } catch (error) {
      setContactsError(describeError(error));
    } finally {
      setContactsBusy(false);
    }
  }, [ligandAtoms, receptorAtoms, contactsCutoff]);

  // stage 7 — DOCK-4: the energy-distribution figure over the parsed
  // poses (the scan-vocabulary adapter: one row per pose, folder =
  // "mode N", the affinity the parser actually read out of the log)
  const handlePosesEnergyFigure = useCallback(async () => {
    if (vinaResult === null) {
      return;
    }
    const rows: Record<string, unknown>[] = [];
    for (const pose of vinaResult.poses) {
      if (typeof pose.affinity === "number" && Number.isFinite(pose.affinity)) {
        rows.push({
          folder: `mode ${pose.mode}`,
          best_lowest_energy: pose.affinity,
        });
      }
    }
    if (rows.length === 0) {
      setPosesFigure(null);
      setPosesFigureError(
        "the energy distribution needs at least one pose with a finite affinity",
      );
      return;
    }
    setPosesFigureBusy(true);
    setPosesFigureError(null);
    setPosesFigure(null);
    setPosesFigureDigest(null);
    try {
      setPosesFigure(
        await dockingApi.dockingFigure("energy-distribution", {
          rows,
          format: dockingFigureFormat,
        }),
      );
    } catch (error) {
      setPosesFigureError(describeError(error));
    } finally {
      setPosesFigureBusy(false);
    }
  }, [vinaResult, dockingFigureFormat]);

  // part26 R17 — the two-panel all-poses / best-pose vs control figure
  // over the SAME parsed poses (one row per pose, the parse_vina_output
  // vocabulary the engine takes: ligand / mode / affinity / rmsd_lb /
  // rmsd_ub); the control score is an explicit user-supplied kcal/mol
  // reference — strictly lower wins, never a silently invented one
  const handlePosesControlFigure = useCallback(async () => {
    if (vinaResult === null) {
      return;
    }
    const trimmedScore = posesControlScoreText.trim();
    const controlScore = Number(trimmedScore);
    if (trimmedScore === "" || !Number.isFinite(controlScore)) {
      setPosesControlFigure(null);
      setPosesControlFigureError(
        "the control score is required — an explicit reference docking score in kcal/mol (strictly lower wins)",
      );
      return;
    }
    const ligand =
      posesLigandLabel.trim() === "" ? "ligand" : posesLigandLabel.trim();
    const poseRows: Record<string, unknown>[] = [];
    for (const pose of vinaResult.poses) {
      if (typeof pose.affinity === "number" && Number.isFinite(pose.affinity)) {
        poseRows.push({
          ligand,
          mode: pose.mode,
          affinity: pose.affinity,
          rmsd_lb: pose.rmsd_lb,
          rmsd_ub: pose.rmsd_ub,
        });
      }
    }
    if (poseRows.length === 0) {
      setPosesControlFigure(null);
      setPosesControlFigureError(
        "the figure needs at least one pose with a finite affinity",
      );
      return;
    }
    setPosesControlFigureBusy(true);
    setPosesControlFigureError(null);
    setPosesControlFigure(null);
    setPosesControlFigureDigest(null);
    try {
      setPosesControlFigure(
        await dockingApi.dockingFigure("poses-vs-control", {
          poseRows,
          controlScore,
          controlSource:
            posesControlSource.trim() === ""
              ? null
              : posesControlSource.trim(),
          format: dockingFigureFormat,
        }),
      );
    } catch (error) {
      setPosesControlFigureError(describeError(error));
    } finally {
      setPosesControlFigureBusy(false);
    }
  }, [
    vinaResult,
    posesControlScoreText,
    posesLigandLabel,
    posesControlSource,
    dockingFigureFormat,
  ]);

  // stage 8a — DOCK-4: the contact-map / PLIF-heatmap figures over the
  // SAME parsed atom rows the contacts lane rides (contacts recomputed
  // server-side through the REAL compute_contacts — an empty contact
  // set is the engine's own honest 422, never a blank figure)
  const handleContactsFigure = useCallback(
    async (family: "contact-map" | "plif-heatmap") => {
      if (ligandAtoms.length === 0 || receptorAtoms.length === 0) {
        setContactsFigure(null);
        setContactsFigureError("the figure needs both parsed atom lists");
        return;
      }
      setContactsFigureBusy(true);
      setContactsFigureError(null);
      setContactsFigure(null);
      setContactsFigureDigest(null);
      try {
        setContactsFigure(
          await dockingApi.dockingFigure(family, {
            ligand: ligandAtoms,
            receptor: receptorAtoms,
            cutoff: contactsCutoff,
            format: dockingFigureFormat,
          }),
        );
      } catch (error) {
        setContactsFigureError(describeError(error));
      } finally {
        setContactsFigureBusy(false);
      }
    },
    [ligandAtoms, receptorAtoms, contactsCutoff, dockingFigureFormat],
  );

  // stage 7 — the top-ligands family over the same parsed poses (the
  // scan-vocabulary adapter: one row per finite-affinity pose)
  const handleTopLigandsFigure = useCallback(async () => {
    setExtraFigureFamily("top-ligands");
    if (vinaResult === null) {
      return;
    }
    const rows: Record<string, unknown>[] = [];
    for (const pose of vinaResult.poses) {
      if (typeof pose.affinity === "number" && Number.isFinite(pose.affinity)) {
        rows.push({
          folder: `mode ${pose.mode}`,
          best_lowest_energy: pose.affinity,
        });
      }
    }
    if (rows.length === 0) {
      setExtraFigure(null);
      setExtraFigureDigest(null);
      setExtraFigureError(
        "the top-ligands figure needs at least one pose with a finite affinity",
      );
      return;
    }
    setExtraFigureBusy(true);
    setExtraFigureError(null);
    setExtraFigure(null);
    setExtraFigureDigest(null);
    try {
      setExtraFigure(
        await dockingApi.dockingFigure("top-ligands", {
          rows,
          format: dockingFigureFormat,
        }),
      );
    } catch (error) {
      setExtraFigureError(describeError(error));
    } finally {
      setExtraFigureBusy(false);
    }
  }, [vinaResult, dockingFigureFormat]);

  // stage 8c — the consensus-ranking family over the consensus rows
  const handleConsensusRankingFigure = useCallback(async () => {
    setExtraFigureFamily("consensus-ranking");
    if (consensusResult === null || consensusResult.rows.length === 0) {
      setExtraFigure(null);
      setExtraFigureDigest(null);
      setExtraFigureError(
        "score consensus first — the ranking figure draws only from the consensus rows",
      );
      return;
    }
    setExtraFigureBusy(true);
    setExtraFigureError(null);
    setExtraFigure(null);
    setExtraFigureDigest(null);
    try {
      setExtraFigure(
        await dockingApi.dockingFigure("consensus-ranking", {
          rows: consensusResult.rows,
          identityColumn: consensusResult.columns[0] ?? null,
          consensusColumn: "consensus",
          format: dockingFigureFormat,
        }),
      );
    } catch (error) {
      setExtraFigureError(describeError(error));
    } finally {
      setExtraFigureBusy(false);
    }
  }, [consensusResult, dockingFigureFormat]);

  // stage 3 — the receptor-atom-types family over the receptor report's
  // own {type: count} mapping (never re-typed or invented)
  const handleReceptorAtomTypesFigure = useCallback(async () => {
    setExtraFigureFamily("receptor-atom-types");
    if (
      receptorResult === null ||
      Object.keys(receptorResult.report.atom_types).length === 0
    ) {
      setExtraFigure(null);
      setExtraFigureDigest(null);
      setExtraFigureError(
        "prepare the receptor first — the atom-type figure draws from its report.atom_types",
      );
      return;
    }
    setExtraFigureBusy(true);
    setExtraFigureError(null);
    setExtraFigure(null);
    setExtraFigureDigest(null);
    try {
      setExtraFigure(
        await dockingApi.dockingFigure("receptor-atom-types", {
          atomTypes: receptorResult.report.atom_types,
          format: dockingFigureFormat,
        }),
      );
    } catch (error) {
      setExtraFigureError(describeError(error));
    } finally {
      setExtraFigureBusy(false);
    }
  }, [receptorResult, dockingFigureFormat]);

  // stage 8b: the pose RMSD lane
  const handlePoseRmsd = useCallback(async () => {
    setRmsdBusy(true);
    setRmsdError(null);
    setRmsdResult(null);
    try {
      const coordsRef = parseTriples(rmsdRefText, "the reference coords");
      const poses = parsePoseBlocks(rmsdPosesText);
      if (coordsRef.length === 0 || poses.length === 0) {
        throw new Error("the RMSD lane needs reference coords and at least one pose");
      }
      const clusterThreshold = Number(rmsdClusterThresholdText.trim());
      if (!Number.isFinite(clusterThreshold) || clusterThreshold <= 0 || clusterThreshold > 15) {
        throw new Error("the pose-clustering RMSD threshold must be greater than 0 and at most 15 Å");
      }
      const response = await dockingApi.poseRmsd({
        smiles: rmsdSmiles.trim(),
        coordsRef,
        poses,
        clusterThreshold,
      });
      setRmsdResult(response);
    } catch (error) {
      setRmsdError(describeError(error));
    } finally {
      setRmsdBusy(false);
    }
  }, [rmsdSmiles, rmsdRefText, rmsdPosesText, rmsdClusterThresholdText]);

  // stage 8c: the scoring lane
  const bestAffinity = useMemo(() => {
    if (vinaResult === null || vinaResult.poses.length === 0) {
      return null;
    }
    let best: number | null = null;
    for (const pose of vinaResult.poses) {
      if (
        typeof pose.affinity === "number" &&
        Number.isFinite(pose.affinity) &&
        (best === null || pose.affinity < best)
      ) {
        best = pose.affinity;
      }
    }
    return best;
  }, [vinaResult]);

  const handleLigandEfficiency = useCallback(async () => {
    setLeBusy(true);
    setLeError(null);
    setLeResult(null);
    try {
      const affinity = Number(leAffinity.trim());
      const heavyAtoms = Number(leHeavyAtoms.trim());
      if (!Number.isFinite(affinity)) {
        throw new Error("affinity must be a finite number (kcal/mol)");
      }
      if (!Number.isFinite(heavyAtoms) || !Number.isInteger(heavyAtoms) || heavyAtoms < 1) {
        throw new Error("heavy atoms must be an integer ≥ 1");
      }
      const response = await dockingApi.ligandEfficiency(affinity, heavyAtoms);
      setLeResult(response);
    } catch (error) {
      setLeError(describeError(error));
    } finally {
      setLeBusy(false);
    }
  }, [leAffinity, leHeavyAtoms]);

  const handleConsensus = useCallback(async () => {
    setConsensusBusy(true);
    setConsensusError(null);
    setConsensusResult(null);
    try {
      if (vinaResult === null || vinaResult.poses.length === 0) {
        throw new Error("the consensus lane needs parsed Vina poses first");
      }
      const columns = POSE_COLUMNS.filter(
        (column) => consensusSelected[column] === true,
      );
      if (columns.length === 0) {
        throw new Error("the consensus needs at least one selected column");
      }
      const rows = vinaResult.poses.map((pose) => ({
        mode: pose.mode,
        affinity: pose.affinity,
        rmsd_ub: pose.rmsd_ub,
        rmsd_lb: pose.rmsd_lb,
      }));
      const higherIsBetter: Record<string, boolean> = {};
      for (const column of columns) {
        higherIsBetter[column] = consensusDirections[column] === true;
      }
      const weightsText = consensusWeightsText.trim();
      let weights: number[] | null = null;
      if (weightsText !== "") {
        const parsed = weightsText
          .split(/[\s,]+/)
          .filter((cell) => cell !== "")
          .map((cell) => Number(cell));
        if (parsed.some((value) => !Number.isFinite(value))) {
          throw new Error("the weights must be numbers, comma- or space-separated");
        }
        weights = parsed;
      }
      const response = await dockingApi.consensus({
        rows,
        columns,
        weights,
        higherIsBetter,
      });
      setConsensusResult(response);
    } catch (error) {
      setConsensusError(describeError(error));
    } finally {
      setConsensusBusy(false);
    }
  }, [vinaResult, consensusSelected, consensusDirections, consensusWeightsText]);

  // the digest-verified download lane (§15: the token-header raw lane)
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

  // DOCK-4 — the two figure-download lanes (after verifiedDownload's
  // own definition, the dependency order the block scoping demands)
  const handlePosesControlFigureDownload = useCallback(async () => {
    if (posesControlFigure === null) {
      return;
    }
    setPosesControlFigureDigest(await verifiedDownload(posesControlFigure));
  }, [posesControlFigure, verifiedDownload]);

  const handlePosesFigureDownload = useCallback(async () => {
    if (posesFigure === null) {
      return;
    }
    setPosesFigureDigest(await verifiedDownload(posesFigure));
  }, [posesFigure, verifiedDownload]);

  const handleContactsFigureDownload = useCallback(async () => {
    if (contactsFigure === null) {
      return;
    }
    setContactsFigureDigest(await verifiedDownload(contactsFigure));
  }, [contactsFigure, verifiedDownload]);

  const handleExtraFigureDownload = useCallback(async () => {
    if (extraFigure === null) {
      return;
    }
    setExtraFigureError(null);
    try {
      setExtraFigureDigest(await verifiedDownload(extraFigure));
    } catch (error) {
      setExtraFigureError(describeError(error));
    }
  }, [extraFigure, verifiedDownload]);

  const handleLigandDownload = useCallback(async () => {
    if (ligandResult === null) {
      return;
    }
    setLigandDigest(null);
    try {
      setLigandDigest(await verifiedDownload(ligandResult.artifact));
    } catch (error) {
      setLigandError(describeError(error));
    }
  }, [ligandResult, verifiedDownload]);

  // stage 9: load the prepared ligand's PDBQT text for the 3D view —
  // the same token-header raw lane the download rides, the text kept
  // for display (the backend's own preparation stays the authority)
  const handleLigand3dLoad = useCallback(async () => {
    if (ligandResult === null) {
      return;
    }
    setLigand3dBusy(true);
    setLigand3dError(null);
    try {
      const download = await artifactsApi.download(
        ligandResult.artifact.artifact_id,
      );
      setLigand3dText(await download.blob.text());
    } catch (error) {
      setLigand3dError(describeError(error));
    } finally {
      setLigand3dBusy(false);
    }
  }, [ligandResult]);

  // the parsed 3D scenes — rebuilt from the texts that actually
  // arrived; a parse failure renders the honest error, never a guess
  const ligand3dScene = useMemo(() => {
    if (ligand3dText === null) {
      return null;
    }
    try {
      return pdbqtToScene(ligand3dText, "the ligand PDBQT");
    } catch (error) {
      return { error: describeError(error) } as const;
    }
  }, [ligand3dText]);

  const receptor3dScene = useMemo(() => {
    if (receptorText.trim() === "") {
      return null;
    }
    try {
      return pdbqtToScene(receptorText, "the receptor PDBQT");
    } catch (error) {
      return { error: describeError(error) } as const;
    }
  }, [receptorText]);

  const handleReceptorDownload = useCallback(async () => {
    if (receptorResult === null) {
      return;
    }
    setReceptorDigest(null);
    try {
      setReceptorDigest(await verifiedDownload(receptorResult.artifact));
    } catch (error) {
      setReceptorError(describeError(error));
    }
  }, [receptorResult, verifiedDownload]);

  // stage 9: the figure lane
  const handleVisualize = useCallback(async () => {
    setFigureBusy(true);
    setFigureError(null);
    setPoseFigure(null);
    setFigureDigest(null);
    try {
      if (vinaResult === null || vinaResult.poses.length < 1) {
        throw new Error("the figure lane needs at least one parsed Vina pose");
      }
      const artifact = await dockingApi.poseAffinityFigure(
        vinaResult.poses,
        figureFormat,
      );
      setPoseFigure(artifact);
    } catch (error) {
      setFigureError(describeError(error));
    } finally {
      setFigureBusy(false);
    }
  }, [vinaResult, figureFormat]);

  const handleFigureDownload = useCallback(async () => {
    if (poseFigure === null) {
      return;
    }
    setFigureDigest(null);
    try {
      setFigureDigest(await verifiedDownload(poseFigure));
    } catch (error) {
      setFigureError(describeError(error));
    }
  }, [poseFigure, verifiedDownload]);

  // stage 10: the export lane (the parsed poses / the dock rows)
  const exportRows = useMemo(() => {
    if (exportSource === "dock-rows") {
      return dockRowsView === null ? [] : [...dockRowsView.rows];
    }
    if (vinaResult === null) {
      return [];
    }
    return vinaResult.poses.map((pose) => ({
      mode: pose.mode,
      affinity: pose.affinity,
      rmsd_ub: pose.rmsd_ub,
      rmsd_lb: pose.rmsd_lb,
    }));
  }, [exportSource, vinaResult, dockRowsView]);

  const handleExport = useCallback(async () => {
    setExportBusy(true);
    setExportError(null);
    setExportArtifact(null);
    setExportDigest(null);
    try {
      if (exportRows.length === 0) {
        throw new Error("the export carries no rows");
      }
      if (exportRows.length > TABLE_EXPORT_MAX_ROWS) {
        throw new Error(
          `the export carries ${exportRows.length} rows; the table export route's own cap is ${TABLE_EXPORT_MAX_ROWS}`,
        );
      }
      const artifact = await dockingApi.exportTable({
        rows: exportRows,
        format: exportFormat,
        filename:
          exportSource === "dock-rows" ? "docking-dock-rows" : "docking-poses",
        workflow: "molecular-docking",
      });
      setExportArtifact(artifact);
    } catch (error) {
      setExportError(describeError(error));
    } finally {
      setExportBusy(false);
    }
  }, [exportRows, exportFormat, exportSource]);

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

  const noEngineLaunchable = useMemo(
    () =>
      enginesCatalog !== null &&
      enginesCatalog.engines.length > 0 &&
      enginesCatalog.engines.every((entry) => !entry.launchable),
    [enginesCatalog],
  );

  const dockRowColumns = useMemo(
    () =>
      dockRowsView === null
        ? []
        : // part27 Phase 11 (r669) — the diagnostics column renders
          // through its own panel below the table (never the raw
          // object-dump the union keys would render)
          unionRowKeys(dockRowsView.rows).filter(
            (key) => key !== "diagnostics",
          ),
    [dockRowsView],
  );

  const consensusRowColumns = useMemo(
    () =>
      consensusResult === null ? [] : unionRowKeys(consensusResult.rows),
    [consensusResult],
  );

  const lastProgress =
    dockProgress.length > 0
      ? (dockProgress[dockProgress.length - 1] ?? null)
      : null;

  const dockingStageResult = useMemo<StageResultPayload | null>(() => {
    if (stage === "ligands") {
      const rows = ligandText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line !== "")
        .map((smiles) => ({ smiles }));
      // the stage-result title rides the live locale (the
      // dockingLigands branch — never a frozen literal)
      return rows.length > 0
        ? { title: ligandStrings.ligandListTitle, rows }
        : null;
    }
    if (stage === "prepare" && ligandResult !== null) {
      return {
        title: "Prepared ligands",
        artifacts: [ligandResult.artifact],
      };
    }
    if (stage === "receptor") {
      const rows: Record<string, unknown>[] = [];
      const artifacts: ArtifactView[] = [];
      if (receptorResult !== null) {
        rows.push(
          ...Object.entries(receptorResult.report).map(([key, value]) => ({
            section: "receptor preparation",
            metric: key,
            value,
          })),
        );
        artifacts.push(receptorResult.artifact);
      }
      if (pocketResult !== null) {
        rows.push(
          {
            section: "MOAD pocket extraction",
            metric: "residues",
            value: pocketResult.residues.length,
          },
          {
            section: "MOAD pocket extraction",
            metric: "chains",
            value: pocketResult.chains.join(", "),
          },
          {
            section: "MOAD pocket extraction",
            metric: "atoms",
            value: pocketResult.n_atoms,
          },
          {
            section: "MOAD pocket extraction",
            metric: "minimum ligand distance (Å)",
            value: pocketResult.min_ligand_distance,
          },
          {
            section: "MOAD pocket extraction",
            metric: "residue cutoff (Å)",
            value: pocketResult.residue_cutoff,
          },
        );
        artifacts.push(pocketResult.artifact);
      }
      return rows.length > 0 || artifacts.length > 0
        ? {
            title:
              receptorResult !== null && pocketResult !== null
                ? "Receptor preparation and pocket extraction"
                : pocketResult !== null
                  ? "MOAD pocket extraction"
                  : "Prepared receptor",
            rows,
            artifacts,
          }
        : null;
    }
    if (stage === "engine" && enginesCatalog !== null) {
      return {
        title: "Engine catalog",
        rows: enginesCatalog.engines.map((engine) => ({
          name: engine.name,
          bundled: engine.bundled,
          binary: engine.binary,
          launchable: engine.launchable,
          boundary_note: engine.boundary_note,
        })),
      };
    }
    if (stage === "dock") {
      const rows =
        dockRowsView !== null
          ? [...dockRowsView.rows]
          : vinaResult === null
            ? []
            : vinaResult.poses.map((pose) => ({ ...pose }));
      return rows.length > 0
        ? { title: "Docking results", rows }
        : null;
    }
    if (stage === "poses") {
      const rows =
        vinaResult === null
          ? []
          : vinaResult.poses.map((pose) => ({ ...pose }));
      const artifacts = poseFigure === null ? [] : [poseFigure];
      return rows.length > 0 || artifacts.length > 0
        ? { title: "Parsed poses", rows, artifacts }
        : null;
    }
    if (stage === "interactions") {
      let rows: Record<string, unknown>[] = [];
      if (consensusResult !== null) {
        rows = [...consensusResult.rows];
      } else if (contactsResult !== null) {
        rows = contactsResult.contacts.map((contact) => ({ ...contact }));
      } else if (rmsdResult !== null) {
        rows = [
          ...rmsdResult.rmsd.map((value, index) => ({
            section: "per-pose RMSD",
            pose: index + 1,
            rmsd_angstrom: value,
          })),
          ...(rmsdResult.evaluation === null ? [] : [
            ...Object.entries(rmsdResult.evaluation)
              .filter(([key]) => key !== "clusters" && key !== "summary")
              .map(([metric, value]) => ({
                section: "pose evaluation summary",
                metric,
                value,
              })),
            ...rmsdResult.evaluation.clusters.map((members, index) => ({
              section: "pose RMSD cluster",
              cluster: index + 1,
              pose_indices_1_based: members.map((poseIndex) => poseIndex + 1).join(", "),
              size: members.length,
              cluster_threshold_angstrom: rmsdResult.evaluation?.cluster_threshold ?? null,
            })),
            { section: "pose evaluation summary", metric: "summary", value: rmsdResult.evaluation.summary },
          ]),
        ];
      } else if (leResult !== null) {
        rows = [
          {
            affinity_kcal_mol: leResult.affinity_kcal_mol,
            num_heavy_atoms: leResult.num_heavy_atoms,
            ligand_efficiency: leResult.ligand_efficiency,
          },
        ];
      }
      const artifacts = [contactsFigure, posesControlFigure].filter(
        (artifact): artifact is ArtifactView => artifact !== null,
      );
      return rows.length > 0 || artifacts.length > 0
        ? { title: "Interaction analysis", rows, artifacts }
        : null;
    }
    if (stage === "visualize") {
      const artifacts = [poseFigure, contactsFigure, posesControlFigure].filter(
        (artifact): artifact is ArtifactView => artifact !== null,
      );
      return exportRows.length > 0 || artifacts.length > 0
        ? {
            title: "Docking figures and poses",
            rows: exportRows,
            artifacts,
          }
        : null;
    }
    if (stage === "export") {
      return exportRows.length > 0 || exportArtifact !== null
        ? {
            title: "Docking export",
            rows: exportRows,
            artifacts: exportArtifact === null ? [] : [exportArtifact],
          }
        : null;
    }
    return null;
  }, [
    stage,
    ligandText,
    ligandResult,
    receptorResult,
    pocketResult,
    enginesCatalog,
    dockRowsView,
    vinaResult,
    poseFigure,
    contactsFigure,
    posesControlFigure,
    contactsResult,
    rmsdResult,
    leResult,
    consensusResult,
    exportRows,
    exportArtifact,
  ]);

  return (
    <WorkflowShell
      stageResult={dockingStageResult ?? undefined}
      workflowId="molecular-docking"
      title="Molecular Docking"
      purpose="Select Ligands → Prepare Ligands → Prepare Receptor → Define Binding Site/Grid → Configure Engine → Run Docking → Inspect Poses → Analyze Interactions → Visualize → Export."
      boundaryNotice="Research hypothesis ranking only — docking scores are engine-specific rankings, not binding free energies: compare poses within one engine's run, validate top hypotheses experimentally, and never use these outputs for clinical or regulatory decisions."
      stages={DOCKING_STAGES}
      activeStage={stage}
      onStageChange={(id) => setStage(id as DockStageId)}
      overviewExtra={
        <div className="space-y-4">
          {/* part16 §8 (Phase 5): the workspace's demo-data entry point —
              a library load fills stage one's ligand list; a DLG load
              fills the pasted-log parse textarea verbatim */}
          <DemoDataSection
            workflow="molecular-docking"
            onLibraryLoaded={(payload) => {
              setLigandText(payload.smiles.join("\n"));
            }}
            onTextLoaded={(payload) => {
              const target = demoTextTarget(payload);
              if (target === "dlg") {
                setDlgText(payload.content);
              } else if (target === "ligand3d") {
                // a ligand PDBQT feeds the 3D ligand viewer, never the
                // receptor lane
                setLigand3dText(payload.content);
              } else if (target === "receptor") {
                // a receptor PDB/PDBQT fills the receptor lane; set the
                // lane's format + filename so the Meeko prepare and the
                // dock preflight see the same structure the user loaded
                setReceptorText(payload.content);
                setReceptorFilename(payload.filename);
                setReceptorFormat(payload.file_type === "pdb" ? "pdb" : "pdbqt");
                setReceptorResult(null);
                setReceptorDigest(null);
              }
              // target === "copy": README/overview text — the dialog's own
              // copy button handles it; do not misroute it into the receptor lane
            }}
          />
          {/* the §11.5 orientation lane — the page's own honesty
              statement, verbatim from the pre-migration header (the
              shell owns the h1 + purpose; this statement stays
              caller-owned) */}
          <div className="max-w-3xl">
            <p className="mt-1 text-sm leading-relaxed text-[var(--color-muted-foreground)]">
              The §11.5 workflow on the REAL backend: ligand and receptor
              preparation with registered artifacts, a DOCKSTRING-or-manual
              binding box, the honest engine catalog, docking as a managed
              job, pasted-log pose inspection, contacts + PLIF + RMSD +
              scoring analysis, and digest-verified figure/table exports.
            </p>
          </div>
        </div>
      }
    >

      {stage === "ligands" && (
        <>
        <LigandReconciliationPanel />
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {ligandStrings.ligandListTitle}
            </CardTitle>
            <CardDescription>
              {ligandStrings.ligandListDescription}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <textarea
              value={ligandText}
              onChange={(event) => setLigandText(event.target.value)}
              rows={6}
              spellCheck={false}
              aria-label={ligandStrings.ligandListAria}
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs"
            />
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 font-semibold text-[var(--color-foreground)]">
                {fmt(ligandStrings.rowsBadgeTemplate, String(parsedSmilesCount))}
              </span>{" "}
              <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 font-semibold text-[var(--color-foreground)]">
                {fmt(ligandStrings.uniqueBadgeTemplate, String(ligands.length))}
              </span>{" "}
              <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 font-semibold text-[var(--color-foreground)]">
                {fmt(
                  ligandStrings.duplicatesBadgeTemplate,
                  String(parsedSmilesCount - ligands.length),
                )}
              </span>{" "}
              {ligandStrings.capNote}
            </p>
          </CardContent>
        </Card>
        </>
      )}

      {stage === "prepare" && (
        <>
        {ligandError !== null ? <ErrorBanner message={ligandError} /> : null}
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {ligandStrings.ligandPdbqtTitle}
              </CardTitle>
              <CardDescription>
                {ligandStrings.ligandPdbqtDescription}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <label className="flex flex-col gap-1 text-xs">
                {ligandStrings.ligandToPrepareLabel}
                <select
                  value={selectedSmiles}
                  onChange={(event) => setSelectedLigand(event.target.value)}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                >
                  {ligands.length === 0 ? (
                    <option value="">{ligandStrings.pasteFirstOption}</option>
                  ) : null}
                  {ligands.map((smiles) => (
                    <option key={smiles} value={smiles}>
                      {smiles}
                    </option>
                  ))}
                </select>
              </label>
              <div className="mt-3 grid grid-cols-3 gap-3 text-xs">
                <label className="flex flex-col gap-1">
                  {ligandStrings.nameLabel}
                  <input
                    value={ligName}
                    onChange={(event) => setLigName(event.target.value)}
                    placeholder="ethanol"
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  {ligandStrings.chargeLabel}
                  <input
                    value={ligCharge}
                    onChange={(event) => setLigCharge(event.target.value)}
                    placeholder="0"
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  {ligandStrings.seedLabel}
                  <input
                    type="number"
                    min={0}
                    value={ligSeed}
                    onChange={(event) => setLigSeed(Number(event.target.value))}
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                  />
                </label>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button
                  onClick={() => void handleLigandPdbqt()}
                  disabled={ligandBusy || selectedSmiles === ""}
                >
                  {ligandBusy
                    ? ligandStrings.embeddingLabel
                    : ligandStrings.prepareLigandButton}
                </Button>
                <span className="text-xs text-[var(--color-muted-foreground)]">
                  {ligandStrings.ligandRouteNote}
                </span>
              </div>
            </CardContent>
          </Card>
          {ligandResult !== null ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {ligandResult.artifact.filename}
                </CardTitle>
                <CardDescription>
                  {ligandResult.smiles} · {ligandResult.size_bytes} B ·{" "}
                  {ligandResult.artifact.sha256.slice(0, 16)}… · artifact{" "}
                  {ligandResult.artifact.artifact_id}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-3">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void handleLigandDownload()}
                  >
                    <ArrowDownToLine aria-hidden className="mr-1 h-3 w-3" />
                    {ligandStrings.downloadButton}
                  </Button>
                  {ligandDigest !== null ? (
                    <span className="text-[11px] text-[var(--color-muted-foreground)]">
                      {ligandDigest}
                    </span>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {ligandStrings.ligandArtifactTitle}
                </CardTitle>
                <CardDescription>
                  {ligandStrings.ligandArtifactDescription}
                </CardDescription>
              </CardHeader>
            </Card>
          )}
        </div>
        </>
      )}

      {stage === "receptor" && (
        <>
        {receptorError !== null ? <ErrorBanner message={receptorError} /> : null}
        {/* part23 §3.1 — the real file import lane: an ADDITION to the
            paste lanes below (manual file import AND the demo dataset
            loading both stay fully working), never a replacement */}
        <Card className="mb-4">
          <CardHeader>
            <CardTitle className="text-base">
              {receptorStrings.importFilesTitle}
            </CardTitle>
            <CardDescription>
              {receptorStrings.importFilesDescription}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {importError !== null ? <ErrorBanner message={importError} /> : null}
            <div className="mt-1 grid gap-4 lg:grid-cols-2">
              <ImportDropZone
                label={receptorStrings.receptorStructureLabel}
                accept=".pdb,.pdbqt,.cif,.mmcif"
                staged={receptorImport}
                dragOver={receptorDragOver}
                disabled={importBusy}
                onSelect={handleReceptorImportSelect}
                onDragStateChange={setReceptorDragOver}
              />
              <ImportDropZone
                label={receptorStrings.ligandStructuresLabel}
                accept=".sdf,.mol,.mol2,.smi,.smiles"
                staged={ligandImport}
                dragOver={ligandDragOver}
                disabled={importBusy}
                onSelect={handleLigandImportSelect}
                onDragStateChange={setLigandDragOver}
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button
                onClick={() => void handleImportStructures()}
                disabled={
                  importBusy ||
                  (receptorImport === null && ligandImport === null)
                }
              >
                {importBusy
                  ? receptorStrings.importingLabel
                  : receptorStrings.importStructuresButton}
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {receptorStrings.importRouteNote}
              </span>
            </div>
            {receptorImportNote !== null ? (
              <p
                className="mt-2 text-xs text-[var(--color-muted-foreground)]"
                aria-label={receptorStrings.receptorImportNoteAria}
              >
                {receptorImportNote}
              </p>
            ) : null}
            {ligandImportNote !== null ? (
              <p
                className="mt-2 text-xs text-[var(--color-muted-foreground)]"
                aria-label={receptorStrings.ligandImportNoteAria}
              >
                {ligandImportNote}
              </p>
            ) : null}
            {ligandImportRejected !== null ? (
              <div className="mt-2">
                <Button
                  size="sm"
                  variant="outline"
                  aria-expanded={rejectedExpanded}
                  onClick={() => setRejectedExpanded((open) => !open)}
                >
                  {rejectedExpanded
                    ? receptorStrings.rejectedHideLead
                    : receptorStrings.rejectedShowLead}{" "}
                  {fmt2(
                    receptorStrings.rejectedRowsTemplate,
                    String(ligandImportRejected.length),
                    countedNoun(
                      locale,
                      receptorStrings.rejectedRowNoun,
                      ligandImportRejected.length,
                    ),
                  )}
                </Button>
                {rejectedExpanded ? (
                  <ul className="mt-2 max-h-48 overflow-y-auto rounded-md border border-[var(--color-border)] p-2 text-xs text-[var(--color-muted-foreground)]">
                    {ligandImportRejected.map((row) => (
                      <li key={row.row} className="py-0.5">
                        <span className="font-medium text-[var(--color-foreground)]">
                          row {row.row}
                        </span>{" "}
                        — {row.input}: {row.reason}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {receptorStrings.receptorPdbqtTitle}
              </CardTitle>
              <CardDescription>
                {receptorStrings.receptorPdbqtDescription}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <textarea
                value={receptorText}
                onChange={(event) => {
                  setReceptorText(event.target.value);
                  setReceptorResult(null);
                  setReceptorDigest(null);
                }}
                rows={8}
                spellCheck={false}
                aria-label={receptorStrings.receptorTextAria}
                placeholder="REMARK  Name = receptor&#10;ATOM      1  CA  ALA A   1 ..."
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs"
              />
              <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                <label className="flex flex-col gap-1">
                  {receptorStrings.filenameLabel}
                  <input
                    value={receptorFilename}
                    onChange={(event) => {
                      setReceptorFilename(event.target.value);
                      setReceptorResult(null);
                      setReceptorDigest(null);
                    }}
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  {receptorStrings.formatLabel}
                  <select
                    aria-label={receptorStrings.receptorFormatAria}
                    value={receptorFormat}
                    onChange={(event) => {
                      setReceptorFormat(event.target.value as "pdbqt" | "pdb");
                      setReceptorResult(null);
                      setReceptorDigest(null);
                    }}
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                  >
                    <option value="pdbqt">
                      {receptorStrings.formatOptionPdbqt}
                    </option>
                    <option value="pdb">{receptorStrings.formatOptionPdb}</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  {receptorStrings.chainLabel}
                  <input
                    value={receptorChain}
                    onChange={(event) => {
                      setReceptorChain(event.target.value);
                      setReceptorResult(null);
                      setReceptorDigest(null);
                    }}
                    placeholder="A"
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                  />
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={removeWaters}
                    onChange={(event) => {
                      setRemoveWaters(event.target.checked);
                      setReceptorResult(null);
                      setReceptorDigest(null);
                    }}
                  />
                  {receptorStrings.removeWatersCheck}
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={keepHetatm}
                    onChange={(event) => {
                      setKeepHetatm(event.target.checked);
                      setReceptorResult(null);
                      setReceptorDigest(null);
                    }}
                  />
                  {receptorStrings.keepHetatmCheck}
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={stripHydrogens}
                    onChange={(event) => {
                      setStripHydrogens(event.target.checked);
                      setReceptorResult(null);
                      setReceptorDigest(null);
                    }}
                  />
                  {receptorStrings.stripHydrogensCheck}
                </label>
                <label
                  className="flex items-center gap-2"
                  title={
                    receptorFormat === "pdb"
                      ? receptorStrings.badResiduesTooltipPdb
                      : receptorStrings.badResiduesTooltipOther
                  }
                >
                  <input
                    type="checkbox"
                    checked={allowBadRes}
                    disabled={receptorFormat !== "pdb"}
                    onChange={(event) => {
                      setAllowBadRes(event.target.checked);
                      setReceptorResult(null);
                      setReceptorDigest(null);
                    }}
                  />
                  {receptorStrings.badResiduesCheck}
                </label>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button
                  onClick={() => void handleReceptorPrepare()}
                  disabled={receptorBusy || receptorText.trim() === ""}
                >
                  {receptorBusy
                    ? receptorStrings.preparingLabel
                    : receptorStrings.prepareReceptorButton}
                </Button>
                <span className="text-xs text-[var(--color-muted-foreground)]">
                  {receptorStrings.receptorRouteNote}
                </span>
              </div>
              {badResConfirm !== null ? (
                <div
                  role="alert"
                  className="mt-3 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] p-3 text-xs"
                >
                  <p className="font-medium">
                    {receptorStrings.badResConfirmTitle}
                  </p>
                  <p className="mt-1 text-[var(--color-muted-foreground)]">
                    {fmt(
                      receptorStrings.badResConfirmBodyTemplate,
                      badResConfirm.near
                        .map(
                          (rid) =>
                            `${rid} (${badResConfirm.counts[rid] ?? "?"} atoms)`,
                        )
                        .join(", "),
                    )}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      onClick={() => void runReceptorPrepare(true)}
                      disabled={receptorBusy}
                    >
                      {receptorStrings.badResConfirmButton}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setBadResConfirm(null)}
                      disabled={receptorBusy}
                    >
                      {receptorStrings.cancelButton}
                    </Button>
                  </div>
                </div>
              ) : null}
            </CardContent>
          </Card>
          {receptorResult !== null ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {receptorResult.artifact.filename}
                </CardTitle>
                <CardDescription>
                  mode {receptorResult.report.mode} ·{" "}
                  {receptorResult.report.input_atoms} input atoms ·{" "}
                  {receptorResult.report.output_atoms} output atoms ·
                  source {receptorResult.report.source}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {receptorResult.report.waters_removed} waters removed ·{" "}
                  {receptorResult.report.hydrogens_removed} hydrogens
                  stripped · chains{" "}
                  {receptorResult.report.chains.join(", ") || "—"} ·{" "}
                  {receptorResult.report.residues} residues ·{" "}
                  {receptorResult.artifact.size_bytes} B
                </p>
                {receptorResult.report.bad_residues_removed > 0 ? (
                  <div className="mt-2 text-xs">
                    <p className="font-medium">
                      {receptorResult.report.bad_residues_removed} bad
                      residue(s) removed (audited)
                    </p>
                    <ul className="mt-1 list-disc pl-4 text-[var(--color-muted-foreground)]">
                      {receptorResult.report.bad_residue_ids.map((rid) => (
                        <li key={rid}>
                          {rid} —{" "}
                          {receptorResult.report.bad_residue_atoms[rid] ?? "?"}{" "}
                          atom records
                          {receptorResult.report.bad_residues_near_site.includes(rid)
                            ? " — NEAR the binding site"
                            : ""}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <div className="mt-2 flex items-center gap-3">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void handleReceptorDownload()}
                  >
                    <ArrowDownToLine aria-hidden className="mr-1 h-3 w-3" />
                    {receptorStrings.downloadButton}
                  </Button>
                  {receptorDigest !== null ? (
                    <span className="text-[11px] text-[var(--color-muted-foreground)]">
                      {receptorDigest}
                    </span>
                  ) : null}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[var(--color-border)] pt-3">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void handleReceptorAtomTypesFigure()}
                    disabled={extraFigureBusy}
                  >
                    {extraFigureBusy &&
                    extraFigureFamily === "receptor-atom-types"
                      ? resultsExportStrings.renderingLabel
                      : resultsExportStrings.receptorAtomTypesButton}
                  </Button>
                  <span className="text-xs text-[var(--color-muted-foreground)]">
                    {resultsExportStrings.extraFigureRouteNote}
                  </span>
                </div>
                {extraFigureError !== null &&
                extraFigureFamily === "receptor-atom-types" ? (
                  <div className="mt-2">
                    <ErrorBanner message={extraFigureError} />
                  </div>
                ) : null}
                {extraFigureFamily === "receptor-atom-types" ? (
                  <DockingExtraFigure
                    artifact={extraFigure}
                    family={extraFigureFamily}
                    digest={extraFigureDigest}
                    busy={extraFigureBusy}
                    downloadLabel={resultsExportStrings.downloadButton}
                    onDownload={() => void handleExtraFigureDownload()}
                  />
                ) : null}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {receptorStrings.receptorArtifactTitle}
                </CardTitle>
                <CardDescription>
                  {receptorStrings.receptorArtifactDescription}
                </CardDescription>
              </CardHeader>
            </Card>
          )}
        </div>
        <PocketExtractionLane
          proteinPdbText={receptorText}
          onResult={setPocketResult}
        />
        </>
      )}

      {stage === "binding-site-grid" && (
        <>
        {targetViewError !== null ? <ErrorBanner message={targetViewError} /> : null}
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {bindingSiteStrings.manualBoxTitle}
              </CardTitle>
              <CardDescription>
                {bindingSiteStrings.manualBoxDescription}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {/* part23 Stage D §6.3/§6.4 — the six box fields ride the
                  shared SuggestedValueInput. The route's own
                  `DockRequest`/`CampaignRequest` declare NO numeric
                  bounds on center/size (list[float], length 3), so no
                  min/max is mirrored here — inventing a range would be
                  a client-side rule the backend never made. The
                  suggestions are the honest science: a center carries
                  only the route's own default origin (the pocket
                  location is target-specific — a DOCKSTRING row fills
                  all three), a size carries 18 Å (a focused small
                  pocket), 22.5 Å (the route's own default edge) and
                  30 Å (the edge 57 of the 58 DOCKSTRING targets
                  ship). A null (the field emptied) keeps the previous
                  number — the dock and campaign payloads always carry
                  three finite floats per array. */}
              <div className="grid gap-3 text-xs sm:grid-cols-2 xl:grid-cols-3">
                <SuggestedValueInput
                  label={fmt(bindingSiteStrings.centerAxisLabelTemplate, "x")}
                  explanation={fmt(
                    bindingSiteStrings.centerAxisExplanationTemplate,
                    "x",
                  )}
                  value={centerX}
                  onChange={(next) => {
                    if (next !== null) {
                      setCenterX(next);
                      markManual();
                    }
                  }}
                  suggestions={[0]}
                  step={0.1}
                  unit="Å"
                  defaultValue={0}
                />
                <SuggestedValueInput
                  label={fmt(bindingSiteStrings.centerAxisLabelTemplate, "y")}
                  explanation={fmt(
                    bindingSiteStrings.centerAxisExplanationTemplate,
                    "y",
                  )}
                  value={centerY}
                  onChange={(next) => {
                    if (next !== null) {
                      setCenterY(next);
                      markManual();
                    }
                  }}
                  suggestions={[0]}
                  step={0.1}
                  unit="Å"
                  defaultValue={0}
                />
                <SuggestedValueInput
                  label={fmt(bindingSiteStrings.centerAxisLabelTemplate, "z")}
                  explanation={fmt(
                    bindingSiteStrings.centerAxisExplanationTemplate,
                    "z",
                  )}
                  value={centerZ}
                  onChange={(next) => {
                    if (next !== null) {
                      setCenterZ(next);
                      markManual();
                    }
                  }}
                  suggestions={[0]}
                  step={0.1}
                  unit="Å"
                  defaultValue={0}
                />
                <SuggestedValueInput
                  label={fmt(bindingSiteStrings.sizeAxisLabelTemplate, "x")}
                  explanation={fmt(
                    bindingSiteStrings.sizeAxisExplanationTemplate,
                    "x",
                  )}
                  value={sizeX}
                  onChange={(next) => {
                    if (next !== null) {
                      setSizeX(next);
                      markManual();
                    }
                  }}
                  suggestions={[18, 22.5, 30]}
                  step={0.5}
                  unit="Å"
                  defaultValue={22.5}
                />
                <SuggestedValueInput
                  label={fmt(bindingSiteStrings.sizeAxisLabelTemplate, "y")}
                  explanation={fmt(
                    bindingSiteStrings.sizeAxisExplanationTemplate,
                    "y",
                  )}
                  value={sizeY}
                  onChange={(next) => {
                    if (next !== null) {
                      setSizeY(next);
                      markManual();
                    }
                  }}
                  suggestions={[18, 22.5, 30]}
                  step={0.5}
                  unit="Å"
                  defaultValue={22.5}
                />
                <SuggestedValueInput
                  label={fmt(bindingSiteStrings.sizeAxisLabelTemplate, "z")}
                  explanation={fmt(
                    bindingSiteStrings.sizeAxisExplanationTemplate,
                    "z",
                  )}
                  value={sizeZ}
                  onChange={(next) => {
                    if (next !== null) {
                      setSizeZ(next);
                      markManual();
                    }
                  }}
                  suggestions={[18, 22.5, 30]}
                  step={0.5}
                  unit="Å"
                  defaultValue={22.5}
                />
              </div>
              {/* part25 Phase 6 — the live provenance readout: what the
                  stage-6 dock request will record as the box's origin.
                  An auto apply or a DOCKSTRING pick names its source;
                  any manual edit downgrades it to the honest "manual"
                  label (the numbers are then the hand-set ones). */}
              <p
                className="mt-3 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] px-3 py-2 text-[11px] text-[var(--color-muted-foreground)]"
                aria-label={bindingSiteStrings.gridProvenanceAria}
              >
                <span className="font-semibold text-[var(--color-foreground)]">
                  {bindingSiteStrings.provenanceLead}
                </span>{" "}
                {gridProvenance.method}
                {gridProvenance.pocketId !== null &&
                gridProvenance.pocketId !== undefined
                  ? ` (${gridProvenance.pocketId})`
                  : ""}{" "}
                — {gridProvenance.source}
                {gridProvenance.note !== null &&
                gridProvenance.note !== undefined
                  ? `; ${gridProvenance.note}`
                  : ""}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {bindingSiteStrings.dockstringTitle}
              </CardTitle>
              <CardDescription>
                {bindingSiteStrings.dockstringDescription}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <input
                value={targetQuery}
                onChange={(event) => setTargetQuery(event.target.value)}
                placeholder={bindingSiteStrings.targetSearchPlaceholder}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
              />
              <div className="mt-2 max-h-56 overflow-auto rounded-lg border border-[var(--color-border)]">
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 bg-[var(--color-muted)]">
                    <tr>
                      {[
                        bindingSiteStrings.targetHeader,
                        bindingSiteStrings.targetCenterHeader,
                        bindingSiteStrings.targetSizeHeader,
                      ].map((header) => (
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
                    {filteredTargets.map((row) => (
                      <tr
                        key={row.target}
                        onClick={() => void selectTarget(row.target)}
                        className={`cursor-pointer border-t border-[var(--color-border)] ${
                          targetView?.name === row.target
                            ? "bg-[var(--color-accent)]"
                            : "bg-[var(--color-card)] hover:bg-[var(--color-accent)]/50"
                        }`}
                      >
                        <td className="whitespace-nowrap px-3 py-1.5 font-medium text-[var(--color-foreground)]">
                          {row.target}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                          {formatValue(row.center_x)}, {formatValue(row.center_y)},{" "}
                          {formatValue(row.center_z)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                          {formatValue(row.size_x)}, {formatValue(row.size_y)},{" "}
                          {formatValue(row.size_z)}
                        </td>
                      </tr>
                    ))}
                    {filteredTargets.length === 0 ? (
                      <tr>
                        <td
                          colSpan={3}
                          className="px-3 py-4 text-center text-[var(--color-muted-foreground)]"
                        >
                          {targetsBusy
                            ? bindingSiteStrings.targetCatalogLoading
                            : targetsError !== null
                              ? bindingSiteStrings.targetCatalogFailed
                              : bindingSiteStrings.targetNoMatch}
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
              {targetBusy ? (
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {bindingSiteStrings.targetFetchingBox}
                </p>
              ) : null}
              {targetView !== null ? (
                <div className="mt-3">
                  <p className="text-xs text-[var(--color-muted-foreground)]">
                    {fmt(
                      bindingSiteStrings.targetFilledTemplate,
                      targetView.name,
                    )}
                  </p>
                  <pre className="mt-2 overflow-auto rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-[11px] text-[var(--color-foreground)]">
                    {targetView.config}
                  </pre>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
        {/* part25 Phase 6 — the auto-grid lane: the four VALID sources
            (a co-crystal ligand, known ligand coordinates, curated
            residues, or the documented LIGSITE-style pocket scan).  The
            whole-protein centroid is not among them and never becomes
            one (the refusal note rides every preview answer verbatim)
            — the card description's own refusal wording rides the
            dictionary now: the protein centroid of an apo structure is
            never offered — it is a geometric average, not a pocket.
            Applying a candidate only fills the six manual inputs above
            — the GridBoxViewer below consumes the same state, so the
            3D view syncs itself, and the manual override stays
            preserved (any later edit downgrades the provenance to the
            honest "manual" label). */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {bindingSiteStrings.autoGridTitle}
            </CardTitle>
            <CardDescription>
              {bindingSiteStrings.autoGridDescription}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {autoError !== null ? (
              <ErrorBanner message={autoError} />
            ) : null}
            <div
              className="mt-1 grid gap-2 sm:grid-cols-2 xl:grid-cols-4"
              role="radiogroup"
              aria-label={bindingSiteStrings.autoGridSourceAria}
            >
              {GRID_SITE_METHODS.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  role="radio"
                  aria-checked={autoMethod === entry.id}
                  onClick={() => setAutoMethod(entry.id)}
                  className={`rounded-lg border p-3 text-left text-xs transition-colors ${
                    autoMethod === entry.id
                      ? "border-[var(--color-primary)] bg-[var(--color-accent)]"
                      : "border-[var(--color-border)] bg-[var(--color-card)] hover:bg-[var(--color-accent)]/50"
                  }`}
                >
                  <span className="block font-semibold text-[var(--color-foreground)]">
                    {entry.label}
                  </span>
                  <span className="mt-1 block text-[11px] leading-snug text-[var(--color-muted-foreground)]">
                    {entry.description}
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              {autoMethod === "reference_ligand" ? (
                <label className="block text-xs lg:col-span-2">
                  <span className="mb-1 block font-medium text-[var(--color-foreground)]">
                    {bindingSiteStrings.referenceLigandLabel}
                  </span>
                  <textarea
                    value={autoLigandText}
                    onChange={(event) => setAutoLigandText(event.target.value)}
                    rows={4}
                    placeholder={bindingSiteStrings.referenceLigandPlaceholder}
                    className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs"
                  />
                </label>
              ) : null}
              {autoMethod === "ligand_coordinates" ? (
                <label className="block text-xs lg:col-span-2">
                  <span className="mb-1 block font-medium text-[var(--color-foreground)]">
                    {bindingSiteStrings.ligandCoordinatesLabel}
                  </span>
                  <textarea
                    value={autoCoordsText}
                    onChange={(event) => setAutoCoordsText(event.target.value)}
                    rows={4}
                    placeholder={"1.5 2.0 3.5\n2.5 2.0 4.0"}
                    className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs"
                  />
                </label>
              ) : null}
              {autoMethod === "selected_residues" ? (
                <label className="block text-xs lg:col-span-2">
                  <span className="mb-1 block font-medium text-[var(--color-foreground)]">
                    {bindingSiteStrings.siteResiduesLabel}
                  </span>
                  <input
                    value={autoResiduesText}
                    onChange={(event) => setAutoResiduesText(event.target.value)}
                    placeholder="A:972, A:976, A:992"
                    className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                  />
                </label>
              ) : null}
              <SuggestedValueInput
                label={bindingSiteStrings.marginLabel}
                explanation={bindingSiteStrings.marginExplanation}
                value={autoPadding}
                onChange={(next) => {
                  if (next !== null) {
                    setAutoPadding(next);
                  }
                }}
                suggestions={[4, 6, 8]}
                step={0.5}
                unit="Å"
                defaultValue={4}
              />
              {autoMethod === "pocket_scan" ? (
                <>
                  <SuggestedValueInput
                    label={bindingSiteStrings.scanStepLabel}
                    explanation={bindingSiteStrings.scanStepExplanation}
                    value={autoScanStep}
                    onChange={(next) => {
                      if (next !== null) {
                        setAutoScanStep(next);
                      }
                    }}
                    suggestions={[0.375, 0.5, 1]}
                    step={0.125}
                    unit="Å"
                    defaultValue={1}
                  />
                  <SuggestedValueInput
                    label={bindingSiteStrings.maxPocketsLabel}
                    explanation={bindingSiteStrings.maxPocketsExplanation}
                    value={autoMaxPockets}
                    onChange={(next) => {
                      if (next !== null) {
                        setAutoMaxPockets(next);
                      }
                    }}
                    suggestions={[3, 5, 8]}
                    step={1}
                    unit=""
                    defaultValue={5}
                  />
                </>
              ) : null}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button
                size="sm"
                onClick={() => void handleAutoPreview()}
                disabled={autoBusy}
              >
                <Crosshair aria-hidden className="mr-1 h-3 w-3" />
                {autoBusy
                  ? bindingSiteStrings.detectingLabel
                  : bindingSiteStrings.previewButton}
              </Button>
              {receptorText.trim() === "" ? (
                <span className="text-[11px] text-[var(--color-muted-foreground)]">
                  {bindingSiteStrings.needsReceptorNote}
                </span>
              ) : null}
            </div>
            {autoPreview !== null ? (
              <div className="mt-3 space-y-3">
                {autoPreview.ambiguity ? (
                  <p className="rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] px-3 py-2 text-xs text-[var(--color-foreground)]">
                    {fmt(
                      bindingSiteStrings.ambiguityNoteTemplate,
                      String(autoPreview.candidates.length),
                    )}
                  </p>
                ) : null}
                {autoPreview.candidates.length === 0 ? (
                  <p className="rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] px-3 py-2 text-xs text-[var(--color-muted-foreground)]">
                    {fmt(
                      bindingSiteStrings.noCandidatesTemplate,
                      autoPreview.honestyNotes[
                        autoPreview.honestyNotes.length - 1
                      ] ?? "",
                    )}
                  </p>
                ) : null}
                <div className="grid gap-3 xl:grid-cols-2">
                  {autoPreview.candidates.map((candidate) => {
                    const candidateKey = `${candidate.method}:${candidate.pocketId ?? candidate.source}`;
                    return (
                      <div
                        key={candidateKey}
                        className={`rounded-lg border p-3 text-xs ${
                          appliedCandidateKey === candidateKey
                            ? "border-[var(--color-primary)] bg-[var(--color-accent)]"
                            : "border-[var(--color-border)] bg-[var(--color-card)]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold text-[var(--color-foreground)]">
                              {candidate.pocketId !== undefined
                                ? candidate.pocketId
                                : candidate.method}{" "}
                              <span className="font-normal text-[var(--color-muted-foreground)]">
                                ({candidate.method})
                              </span>
                            </p>
                            <p className="mt-0.5 text-[11px] text-[var(--color-muted-foreground)]">
                              {candidate.source}
                            </p>
                          </div>
                          <Button
                            size="sm"
                            variant={
                              appliedCandidateKey === candidateKey
                                ? "default"
                                : "outline"
                            }
                            onClick={() => applyAutoCandidate(candidate)}
                            aria-label={fmt(
                              bindingSiteStrings.applyAriaTemplate,
                              candidate.pocketId ?? candidate.method,
                            )}
                          >
                            {appliedCandidateKey === candidateKey
                              ? bindingSiteStrings.appliedButton
                              : bindingSiteStrings.applyButton}
                          </Button>
                        </div>
                        <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] sm:grid-cols-3">
                          <div>
                            <dt className="text-[var(--color-muted-foreground)]">
                              {bindingSiteStrings.candidateCenterTerm}
                            </dt>
                            <dd className="font-mono text-[var(--color-foreground)]">
                              {candidate.center
                                .map((v) => formatValue(v))
                                .join(", ")}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[var(--color-muted-foreground)]">
                              {bindingSiteStrings.candidateSizeTerm}
                            </dt>
                            <dd className="font-mono text-[var(--color-foreground)]">
                              {candidate.size
                                .map((v) => formatValue(v))
                                .join(", ")}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[var(--color-muted-foreground)]">
                              {bindingSiteStrings.candidateMarginTerm}
                            </dt>
                            <dd className="font-mono text-[var(--color-foreground)]">
                              {formatValue(candidate.margin)} Å
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[var(--color-muted-foreground)]">
                              {bindingSiteStrings.candidateChainTerm}
                            </dt>
                            <dd className="text-[var(--color-foreground)]">
                              {candidate.chain ?? "—"}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[var(--color-muted-foreground)]">
                              {bindingSiteStrings.candidateConfidenceTerm}
                            </dt>
                            <dd className="text-[var(--color-foreground)]">
                              {candidate.confidence.toFixed(2)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[var(--color-muted-foreground)]">
                              {bindingSiteStrings.candidateAtomsInBoxTerm}
                            </dt>
                            <dd className="font-mono text-[var(--color-foreground)]">
                              {candidate.atomCoverage.receptorAtomsInBox}/
                              {candidate.atomCoverage.receptorAtomsTotal}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[var(--color-muted-foreground)]">
                              {bindingSiteStrings.candidateLiningResiduesTerm}
                            </dt>
                            <dd className="text-[var(--color-foreground)]">
                              {candidate.atomCoverage.liningResidues}
                            </dd>
                          </div>
                          {candidate.buriedPoints !== undefined ? (
                            <div>
                              <dt className="text-[var(--color-muted-foreground)]">
                                {bindingSiteStrings.candidateBuriedCellsTerm}
                              </dt>
                              <dd className="font-mono text-[var(--color-foreground)]">
                                {candidate.buriedPoints}
                              </dd>
                            </div>
                          ) : null}
                          {candidate.volumeA3 !== undefined ? (
                            <div>
                              <dt className="text-[var(--color-muted-foreground)]">
                                {bindingSiteStrings.candidateCavityVolumeTerm}
                              </dt>
                              <dd className="font-mono text-[var(--color-foreground)]">
                                {candidate.volumeA3.toFixed(0)}
                              </dd>
                            </div>
                          ) : null}
                        </dl>
                        <details className="mt-2">
                          <summary className="cursor-pointer text-[11px] text-[var(--color-muted-foreground)]">
                            {bindingSiteStrings.candidateNotesSummary}
                          </summary>
                          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-[var(--color-muted-foreground)]">
                            {candidate.notes.map((note, noteIndex) => (
                              <li key={noteIndex}>{note}</li>
                            ))}
                          </ul>
                        </details>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] text-[var(--color-muted-foreground)]">
                  {autoPreview.honestyNotes[0]}
                </p>
              </div>
            ) : null}
          </CardContent>
        </Card>
        {/* part16 §12 (Phase 9): the synchronized protein + box + ligand
            3D view. The config prop carries the SAME six state variables
            the stage-6 dock request serializes (center [centerX, centerY,
            centerZ] / size [sizeX, sizeY, sizeZ]), so editing the manual
            inputs above updates the view and the submitted request can
            never drift from what the viewer drew (the §12 coordinate-
            consistency rule). The scenes are the page's own PDBQT parses
            — the viewer renders only records that actually arrived. */}
        <GridBoxViewer
          receptorAtoms={
            receptor3dScene !== null && !("error" in receptor3dScene)
              ? receptor3dScene.atoms
              : []
          }
          receptorDiagnostics={
            receptor3dScene !== null && !("error" in receptor3dScene)
              ? receptor3dScene.diagnostics
              : null
          }
          ligand={
            ligand3dScene !== null && !("error" in ligand3dScene)
              ? {
                  atoms: ligand3dScene.atoms,
                  bonds: ligand3dScene.bonds,
                  diagnostics:
                    ligand3dScene.diagnostics.trim() === ""
                      ? null
                      : ligand3dScene.diagnostics,
                }
              : null
          }
          config={{
            centerX,
            centerY,
            centerZ,
            sizeX,
            sizeY,
            sizeZ,
          }}
          spacing={gridSpacing}
        />
        </>
      )}

      {stage === "engine" && (
        <>
        {enginesError !== null ? <ErrorBanner message={enginesError} /> : null}
        <div className="mt-1 overflow-hidden rounded-lg border border-[var(--color-border)]">
          <div className="max-h-64 overflow-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 bg-[var(--color-muted)]">
                <tr>
                  {
                    [
                      engineDockStrings.headerEngine,
                      engineDockStrings.headerBundled,
                      engineDockStrings.headerBinary,
                      engineDockStrings.headerLaunchable,
                      engineDockStrings.headerBoundaryNote,
                    ].map(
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
                {(enginesCatalog?.engines ?? []).map((entry) => (
                  <tr
                    key={entry.name}
                    className={`border-t border-[var(--color-border)] ${
                      entry.launchable
                        ? "bg-[var(--color-card)]"
                        : "bg-[var(--color-card)] opacity-80"
                    }`}
                  >
                    <td className="whitespace-nowrap px-3 py-1.5 font-medium text-[var(--color-foreground)]">
                      {entry.name}
                    </td>
                    <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                      {entry.bundled ? "yes" : "no"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                      {entry.binary ?? "—"}
                    </td>
                    <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                      {entry.launchable ? "yes" : "no"}
                    </td>
                    <td className="px-3 py-1.5 text-[10px] text-[var(--color-muted-foreground)]">
                      {entry.boundary_note}
                    </td>
                  </tr>
                ))}
                {(enginesCatalog?.engines ?? []).length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-3 py-4 text-center text-[var(--color-muted-foreground)]"
                    >
                      {enginesBusy
                        ? engineDockStrings.enginesCatalogLoading
                        : engineDockStrings.enginesCatalogEmpty}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
        {enginesCatalog !== null ? (
          <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
            platform {enginesCatalog.platform} · DOCKSTRING{" "}
            {enginesCatalog.dockstring.n_targets} targets · objectives{" "}
            {enginesCatalog.dockstring.objectives.join(", ")} — only the
            engines that are actually available and correctly configured
            are launchable, and the catalog says which (the boundary note
            is the route&apos;s own verdict, rendered verbatim).
          </p>
        ) : null}
        {/* part26 R16 — the read-only Compute note over the MEASURED
            compute-device report: no GPU option exists for docking
            (none of the integrated engines has a GPU execution mode,
            and AutoDock-GPU is not integrated), so none is offered
            and none is faked */}
        {computeNote !== null ? (
          <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
            {computeNote}
          </p>
        ) : null}
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {engineDockStrings.objectiveTitle}
              </CardTitle>
              <CardDescription>
                {engineDockStrings.objectiveDescription}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <label className="flex flex-col gap-1 text-xs">
                {engineDockStrings.objectiveLabel}
                <select
                  value={objectiveName}
                  onChange={(event) => setObjectiveName(event.target.value)}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                >
                  {(enginesCatalog?.dockstring.objectives ?? []).map(
                    (name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <label className="mt-3 flex flex-col gap-1 text-xs">
                {engineDockStrings.objectiveScoresLabel}
                <textarea
                  value={objectiveScoresText}
                  onChange={(event) =>
                    setObjectiveScoresText(event.target.value)
                  }
                  rows={4}
                  spellCheck={false}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs"
                />
              </label>
              <label className="mt-3 flex w-40 flex-col gap-1 text-xs">
                {engineDockStrings.objectiveQedLabel}
                <input
                  type="number"
                  min={0}
                  max={1}
                  step={0.05}
                  value={objectiveQed}
                  onChange={(event) =>
                    setObjectiveQed(Number(event.target.value))
                  }
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                />
              </label>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button
                  onClick={() => void handleObjective()}
                  disabled={objectiveBusy || objectiveName === ""}
                >
                  {objectiveBusy
                    ? engineDockStrings.evaluatingLabel
                    : engineDockStrings.objectiveButton}
                </Button>
                <span className="text-xs text-[var(--color-muted-foreground)]">
                  {engineDockStrings.objectiveRouteNote}
                </span>
              </div>
              {objectiveResult !== null ? (
                <p className="mt-3 text-sm text-[var(--color-foreground)]">
                  {objectiveResult.objective} ={" "}
                  {formatValue(objectiveResult.value)} (QED{" "}
                  {formatValue(objectiveResult.qed)} ·{" "}
                  {Object.entries(objectiveResult.scores)
                    .map(([key, value]) => `${key}=${formatValue(value)}`)
                    .join(" ·")}
                  )
                </p>
              ) : null}
              {objectiveError !== null ? (
                <div className="mt-2">
                  <ErrorBanner message={objectiveError} />
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
        </>
      )}

      {stage === "dock" && (
        <>
        {dockError !== null ? <ErrorBanner message={dockError} /> : null}
        {noEngineLaunchable ? (
          <div
            role="note"
            className="mb-3 rounded-md border border-[var(--color-destructive)] bg-[var(--color-destructive)]/10 px-3 py-2 text-sm text-[var(--color-foreground)]"
          >
            <span className="font-medium">
              {engineDockStrings.noEngineLead}
            </span>{" "}
            <span className="text-[var(--color-muted-foreground)]">
              {engineDockStrings.noEngineBody}
            </span>
            <ul className="mt-2 list-disc pl-5 text-xs text-[var(--color-muted-foreground)]">
              {(enginesCatalog?.engines ?? [])
                .filter((entry) => !entry.launchable)
                .map((entry) => (
                  <li key={entry.name}>
                    {entry.name}: {entry.boundary_note}
                  </li>
                ))}
            </ul>
          </div>
        ) : null}
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {engineDockStrings.dockParamsTitle}
              </CardTitle>
              <CardDescription>
                {engineDockStrings.dockParamsDescription}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="flex flex-col gap-1">
                  {engineDockStrings.engineLabel}
                  <select
                    value={dockEngine}
                    onChange={(event) =>
                      setDockEngine(
                        event.target.value === "autodock4"
                          ? "autodock4"
                          : "vina",
                      )
                    }
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                  >
                    <option value="vina">vina</option>
                    <option value="autodock4">autodock4</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  {engineDockStrings.modeLabel}
                  <select
                    value={dockMode}
                    onChange={(event) =>
                      setDockMode(event.target.value === "sync" ? "sync" : "job")
                    }
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                  >
                    <option value="job">{engineDockStrings.modeOptionJob}</option>
                    <option value="sync">{engineDockStrings.modeOptionSync}</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  {engineDockStrings.spacingLabel}
                  <input
                    type="number"
                    min={0.1}
                    max={2}
                    step={0.125}
                    value={Number.isFinite(gridSpacing) ? gridSpacing : ""}
                    aria-label={engineDockStrings.spacingAria}
                    aria-invalid={spacingProblem !== null}
                    onChange={(event) =>
                      setGridSpacing(
                        event.target.value === "" ? Number.NaN : Number(event.target.value),
                      )
                    }
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                  />
                  <span className="flex flex-wrap items-center gap-1 text-[10px] text-[var(--color-muted-foreground)]">
                    {engineDockStrings.suggestedLead}
                    {SUGGESTED_SPACINGS.map((value) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setGridSpacing(value)}
                        title={
                          value === 0.375
                            ? engineDockStrings.spacingClassicTitle
                            : fmt(engineDockStrings.spacingSetTitleTemplate, String(value))
                        }
                        className="rounded border border-[var(--color-border)] px-1.5 py-0.5 hover:bg-[var(--color-muted)]"
                      >
                        {value}
                      </button>
                    ))}
                  </span>
                  <span className="text-[10px] text-[var(--color-muted-foreground)]">
                    {engineDockStrings.nptsNote}
                  </span>
                  {spacingProblem !== null ? (
                    <span
                      role="alert"
                      className="text-[10px] font-medium text-[var(--color-destructive)]"
                      data-testid="spacing-validation"
                    >
                      {spacingProblem.message}
                    </span>
                  ) : null}
                </label>
                {/* part23 Stage D §6.3/§6.4 — the dock lane's search-depth
                    knob rides the shared SuggestedValueInput; the range is
                    the route's own declaration (routes/docking.py:
                    `exhaustiveness: int = Field(default=8, ge=1, le=64)`),
                    mirrored verbatim. The form always sends a number, so a
                    null (the field emptied) keeps the previous value — the
                    dock and campaign payloads are unchanged. */}
                <SuggestedValueInput
                  label={engineDockStrings.exhaustivenessLabel}
                  explanation={engineDockStrings.exhaustivenessExplanation}
                  value={exhaustiveness}
                  onChange={(value) => {
                    if (value !== null) {
                      setExhaustiveness(value);
                    }
                  }}
                  suggestions={[8, 16, 32, 64]}
                  min={1}
                  max={64}
                  integer
                  defaultValue={8}
                />
                {/* part23 Stage D §6.3 — the remaining dock-form numerics
                    ride the shared SuggestedValueInput; every range is the
                    route's own declaration (routes/docking.py), mirrored
                    verbatim; a null (emptied) keeps the previous value —
                    the payloads are unchanged. */}
                <SuggestedValueInput
                  label={engineDockStrings.numModesLabel}
                  explanation={engineDockStrings.numModesExplanation}
                  value={numModes}
                  onChange={(value) => {
                    if (value !== null) setNumModes(value);
                  }}
                  suggestions={[1, 9, 20]}
                  min={1}
                  max={36}
                  integer
                  defaultValue={9}
                />
                <SuggestedValueInput
                  label={engineDockStrings.workersLabel}
                  explanation={engineDockStrings.workersExplanation}
                  value={workers}
                  onChange={(value) => {
                    if (value !== null) setWorkers(value);
                  }}
                  suggestions={[1, 2, 4]}
                  min={1}
                  max={16}
                  integer
                  defaultValue={1}
                />
                <SuggestedValueInput
                  label={engineDockStrings.seedLabel}
                  explanation={engineDockStrings.seedExplanation}
                  value={dockSeed}
                  onChange={(value) => {
                    if (value !== null) setDockSeed(value);
                  }}
                  suggestions={[0, 42, 123]}
                  min={0}
                  integer
                  defaultValue={0}
                />
                <SuggestedValueInput
                  label={engineDockStrings.timeoutLabel}
                  explanation={engineDockStrings.timeoutExplanation}
                  value={timeoutS}
                  onChange={(value) => {
                    if (value !== null) setTimeoutS(value);
                  }}
                  suggestions={[600, 1800, 3600]}
                  min={1}
                  max={7200}
                  step={60}
                  unit="s"
                  integer
                  defaultValue={3600}
                />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button
                  onClick={() => void handleDock()}
                  disabled={
                    dockBusy ||
                    dockRunActive ||
                    ligands.length === 0 ||
                    receptorText.trim() === "" ||
                    spacingProblem !== null
                  }
                >
                  {dockBusy || dockRunActive
                    ? engineDockStrings.runningLabel
                    : engineDockStrings.dockButton}
                </Button>
                {spacingProblem !== null ? (
                  <span
                    role="alert"
                    className="text-xs text-[var(--color-destructive)]"
                  >
                    {engineDockStrings.spacingBlockedNote}
                  </span>
                ) : null}
                <span className="text-xs text-[var(--color-muted-foreground)]">
                  POST /api/v1/docking/dock — {ligands.length} ligands ·
                  box {formatValue(centerX)}/{formatValue(centerY)}/
                  {formatValue(centerZ)} ± {formatValue(sizeX)}/
                  {formatValue(sizeY)}/{formatValue(sizeZ)}
                </span>
              </div>
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                {engineDockStrings.jobModeNote}
              </p>
            </CardContent>
          </Card>
          {dockJobId !== null ? (
            <div>
              <JobRunCard
                jobId={dockJobId}
                resultLabel={engineDockStrings.dockRelayLabel}
                onResult={handleDockResult}
              />
              {lastProgress !== null ? (
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {dockProgress.length} job.progress envelopes · last:{" "}
                  {lastProgress.progress}% · {lastProgress.stage}
                </p>
              ) : (
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {engineDockStrings.progressEmptyNote}
                </p>
              )}
            </div>
          ) : null}
        </div>
        {dockRowsView !== null ? (
          <div className="mt-3">
            <p className="text-sm text-[var(--color-foreground)]">
              {dockRowsView.n_ligands} ligands · {dockRowsView.n_ok} ok ·{" "}
              {dockRowsView.n_failed} failed — the backend&apos;s own
              rows, verbatim (never faked, never re-typed)
            </p>
            <div className="mt-2 max-h-72 overflow-auto rounded-lg border border-[var(--color-border)]">
              <table className="w-full border-collapse text-xs">
                <thead className="sticky top-0 bg-[var(--color-muted)]">
                  <tr>
                    {dockRowColumns.map((header) => (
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
                  {dockRowsView.rows.map((row, i) => (
                    <tr
                      key={i}
                      className="border-t border-[var(--color-border)] bg-[var(--color-card)]"
                    >
                      {dockRowColumns.map((column) => (
                        <td
                          key={column}
                          className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]"
                        >
                          {formatValue(row[column])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* part27 Phase 11 (r669) — the failed rows' own structured
                engine-failure reports, each rendered through the panel
                (a null report renders nothing — never an empty shell) */}
            <div
              data-testid="dock-diagnostics-section"
              className="mt-2"
            >
              {dockRowsView.rows.map((row, i) => {
                const diag = parseDockingDiagnostics(row["diagnostics"]);
                if (diag === null) {
                  return null;
                }
                const label =
                  typeof row["name"] === "string" && row["name"] !== ""
                    ? (row["name"] as string)
                    : typeof row["smiles"] === "string" && row["smiles"] !== ""
                      ? (row["smiles"] as string)
                      : `row ${i}`;
                return (
                  <EngineDiagnosticsPanel
                    key={i}
                    diagnostics={diag}
                    rowLabel={label}
                  />
                );
              })}
            </div>
          </div>
        ) : (
          <p className="mt-3 text-sm text-[var(--color-muted-foreground)]">
            {engineDockStrings.dockNeedsNote}
          </p>
        )}

        <Card className="mt-4" data-testid="campaign-card">
          <CardHeader>
            <CardTitle className="text-base">
              {engineDockStrings.campaignTitle}
            </CardTitle>
            <CardDescription>
              {engineDockStrings.campaignDescription}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {campaignError !== null ? (
              <ErrorBanner message={campaignError} />
            ) : null}
            <label className="flex flex-col gap-1 text-xs">
              {engineDockStrings.campaignIdLabel}
              <input
                value={campaignIdInput}
                onChange={(event) => setCampaignIdInput(event.target.value)}
                placeholder={campaignLastId ?? "campaign-…"}
                aria-label={engineDockStrings.campaignIdAria}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
              />
            </label>
            <label className="mt-3 flex flex-col gap-1 text-xs">
              {engineDockStrings.campaignLigandsLead}{" "}
              <span className="font-mono">=== name ===</span>
              {engineDockStrings.campaignLigandsTail}
              <textarea
                value={campaignLigandsText}
                onChange={(event) =>
                  setCampaignLigandsText(event.target.value)
                }
                aria-label={engineDockStrings.campaignLigandsAria}
                rows={6}
                placeholder={"=== lig1 ===\nROOT\nENDROOT\nTER\nEND\n=== lig2 ===\nROOT\nENDROOT\nTER\nEND"}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
              />
            </label>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                <input
                  type="checkbox"
                  checked={campaignSkipExisting}
                  onChange={(event) =>
                    setCampaignSkipExisting(event.target.checked)
                  }
                />
                {engineDockStrings.campaignSkipExistingCheck}
              </label>
              <Button
                onClick={() => void handleCampaignSubmit()}
                disabled={campaignBusy || campaignRunActive}
                data-testid="campaign-submit"
              >
                {campaignBusy || campaignRunActive
                  ? engineDockStrings.runningLabel
                  : engineDockStrings.campaignButton}
              </Button>
              <Button
                variant="outline"
                onClick={() => void handleCampaignCensus()}
                disabled={campaignBusy}
                data-testid="campaign-census-read"
              >
                {engineDockStrings.campaignCensusButton}
              </Button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {engineDockStrings.campaignNote}
            </p>
            {campaignCensus !== null ? (
              <p
                className="mt-2 text-xs text-[var(--color-foreground)]"
                data-testid="campaign-census-view"
              >
                the census: {campaignCensus.total} ligands ·{" "}
                {campaignCensus.docked} already docked ·{" "}
                {campaignCensus.remaining} to go ·{" "}
                {campaignCensus.collisions} name collisions
              </p>
            ) : null}
            {campaignJobId !== null ? (
              <div className="mt-3">
                <JobRunCard
                  jobId={campaignJobId}
                  resultLabel={engineDockStrings.campaignRelayLabel}
                  onResult={handleCampaignResult}
                />
              </div>
            ) : null}
            {campaignResult !== null ? (
              <div className="mt-3" data-testid="campaign-result-view">
                <p className="text-sm text-[var(--color-foreground)]">
                  {campaignResult.n_ligands} ligands ·{" "}
                  {campaignResult.n_ok} ok ·{" "}
                  {campaignResult.n_failed} failed ·{" "}
                  {campaignResult.n_skipped} skipped (the resume lane) —
                  campaign {campaignResult.campaign_id}
                </p>
                <div className="mt-2 max-h-48 overflow-auto rounded-lg border border-[var(--color-border)]">
                  <table className="w-full border-collapse text-xs">
                    <thead className="sticky top-0 bg-[var(--color-muted)]">
                      <tr>
                        {["log", "ok", "skipped", "seconds", "error"].map(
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
                      {campaignResult.rows.map((row, i) => (
                        <tr
                          key={i}
                          className={
                            row.skipped
                              ? "border-t border-[var(--color-border)] bg-[var(--color-muted)]"
                              : "border-t border-[var(--color-border)]"
                          }
                        >
                          <td className="whitespace-nowrap px-3 py-1.5 font-mono text-[10px] text-[var(--color-muted-foreground)]">
                            {row.log_file ?? "—"}
                          </td>
                          <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                            {String(row.ok)}
                          </td>
                          <td
                            className="px-3 py-1.5 text-[var(--color-muted-foreground)]"
                            data-skipped={row.skipped ? "true" : undefined}
                          >
                            {String(row.skipped)}
                          </td>
                          <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                            {formatValue(row.seconds)}
                          </td>
                          <td className="px-3 py-1.5 text-[10px] text-[var(--color-muted-foreground)]">
                            {row.error ?? ""}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {/* part27 Phase 11 (r669) — the campaign's failed rows'
                    own structured engine-failure reports (the typed row
                    already carries the parsed view; a null report
                    renders nothing) */}
                <div
                  data-testid="campaign-diagnostics-section"
                  className="mt-2"
                >
                  {campaignResult.rows.map((row, i) =>
                    row.diagnostics === null ? null : (
                      <EngineDiagnosticsPanel
                        key={i}
                        diagnostics={row.diagnostics}
                        rowLabel={row.log_file ?? `row ${i}`}
                      />
                    ),
                  )}
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
        <CampaignFileToolsPanel />
        </>
      )}

      {stage === "poses" && (
        <>
        <VinaFolderScanPanel onSelectLog={(content) => {
          setVinaText(content);
          setVinaResult(null);
          setVinaError(null);
        }} />
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {resultsExportStrings.vinaLogTitle}
              </CardTitle>
              <CardDescription>
                {resultsExportStrings.vinaLogDescription}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <textarea
                value={vinaText}
                onChange={(event) => setVinaText(event.target.value)}
                rows={8}
                spellCheck={false}
                placeholder="mode | affinity | dist from best mode"
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs"
              />
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <Button
                  onClick={() => void handleParseVina()}
                  disabled={vinaBusy || vinaText.trim() === ""}
                >
                  {vinaBusy
                    ? resultsExportStrings.parsingLabel
                    : resultsExportStrings.parseVinaButton}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setVinaText(SAMPLE_VINA_LOG)}
                >
                  {resultsExportStrings.loadSampleButton}
                </Button>
              </div>
              {vinaError !== null ? (
                <div className="mt-2">
                  <ErrorBanner message={vinaError} />
                </div>
              ) : null}
              {vinaResult !== null ? (
                <div className="mt-3">
                  <p className="text-xs text-[var(--color-muted-foreground)]">
                    {vinaResult.n_poses} poses parsed — the table below
                    feeds Visualize, Analyze and Export verbatim
                  </p>
                  {/* part27 Phase 11 (r669) — the honest, data-derived
                      pose-quality warnings over the engine's own parsed
                      numbers (a null-affinity row never contributes a
                      verdict; no warnings render nothing) */}
                  {poseQualityWarnings(vinaResult.poses).map((code) => (
                    <p
                      key={code}
                      data-testid={`pose-quality-${code}`}
                      className="mt-2 text-xs text-[var(--color-destructive)]"
                    >
                      {code === "positive"
                        ? engineDockStrings.qualityPositiveWarning
                        : engineDockStrings.qualitySinglePoseWarning}
                    </p>
                  ))}
                  <div className="mt-2 max-h-56 overflow-auto rounded-md border border-[var(--color-border)]">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 bg-[var(--color-muted)]">
                        <tr>
                          {["mode", "affinity", "rmsd_ub", "rmsd_lb"].map(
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
                        {vinaResult.poses.map((pose) => (
                          <tr
                            key={pose.mode}
                            className="border-t border-[var(--color-border)] bg-[var(--color-card)]"
                          >
                            <td className="px-3 py-1.5 text-[var(--color-foreground)]">
                              {pose.mode}
                            </td>
                            <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {formatValue(pose.affinity)}
                            </td>
                            <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {formatValue(pose.rmsd_ub)}
                            </td>
                            <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {formatValue(pose.rmsd_lb)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {/* part23 §5.2 — the poses' own affinity profile as a
                      REAL inline bar chart right beside the table (the
                      table stays; the chart is the visual
                      representation the phase demands, no longer a
                      downloadable-artifact-only figure) */}
                  <div className="mt-3">
                    <p className="text-xs font-semibold text-[var(--color-foreground)]">
                      {resultsExportStrings.poseScoresCaption}
                    </p>
                    <PoseScoresFigure poses={vinaResult.poses} />
                  </div>
                </div>
              ) : null}
              <div className="mt-3 flex flex-wrap items-end gap-3 border-t border-[var(--color-border)] pt-3">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handlePosesEnergyFigure()}
                  disabled={posesFigureBusy || vinaResult === null}
                >
                  {posesFigureBusy
                    ? resultsExportStrings.renderingLabel
                    : resultsExportStrings.energyButton}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleTopLigandsFigure()}
                  disabled={extraFigureBusy || vinaResult === null}
                >
                  {extraFigureBusy && extraFigureFamily === "top-ligands"
                    ? resultsExportStrings.renderingLabel
                    : resultsExportStrings.topLigandsButton}
                </Button>
                <label className="flex flex-col gap-1 text-xs">
                  {resultsExportStrings.figureFormatLabel}
                  <select
                    aria-label={resultsExportStrings.figuresFormatAria}
                    value={dockingFigureFormat}
                    onChange={(event) =>
                      setDockingFigureFormat(
                        event.target.value as "PNG" | "SVG" | "TIFF" | "JPEG",
                      )
                    }
                    className="w-28 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                  >
                    {(["PNG", "SVG", "TIFF", "JPEG"] as const).map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </label>
                <span className="text-xs text-[var(--color-muted-foreground)]">
                  {resultsExportStrings.energyRouteNote}
                </span>
              </div>
              {posesFigureError !== null ? (
                <div className="mt-2">
                  <ErrorBanner message={posesFigureError} />
                </div>
              ) : null}
              {posesFigure !== null ? (
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <p className="text-xs text-[var(--color-muted-foreground)]">
                    {posesFigure.filename} · {posesFigure.size_bytes} B ·
                    sha256 {posesFigure.sha256.slice(0, 16)}… · artifact{" "}
                    {posesFigure.artifact_id}
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void handlePosesFigureDownload()}
                  >
                    <ArrowDownToLine aria-hidden className="mr-1 h-3 w-3" />
                    {resultsExportStrings.downloadButton}
                  </Button>
                  {posesFigureDigest !== null ? (
                    <span className="text-[11px] text-[var(--color-muted-foreground)]">
                      {posesFigureDigest}
                    </span>
                  ) : null}
                </div>
              ) : null}
              {/* part26 R17 — the two-panel all-poses / best-pose vs
                  control figure: panel A every pose (best-pose diamond,
                  the dashed control line), panel B the best-pose
                  distribution with the n_better/n_valid headline; the
                  scores are PREDICTED Vina docking scores (kcal/mol),
                  never measured affinities */}
              <div className="mt-3 flex flex-wrap items-end gap-3 border-t border-[var(--color-border)] pt-3">
                <label className="flex flex-col gap-1 text-xs">
                  {resultsExportStrings.posesLigandLabel}
                  <input
                    aria-label={resultsExportStrings.posesLigandAria}
                    value={posesLigandLabel}
                    onChange={(event) => setPosesLigandLabel(event.target.value)}
                    className="w-32 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs">
                  {resultsExportStrings.controlScoreLabel}
                  <input
                    aria-label={resultsExportStrings.controlScoreAria}
                    type="number"
                    step="0.1"
                    value={posesControlScoreText}
                    placeholder={resultsExportStrings.controlScorePlaceholder}
                    onChange={(event) =>
                      setPosesControlScoreText(event.target.value)
                    }
                    className="w-36 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs">
                  {resultsExportStrings.controlSourceLabel}
                  <input
                    aria-label={resultsExportStrings.controlSourceAria}
                    value={posesControlSource}
                    placeholder={resultsExportStrings.controlSourcePlaceholder}
                    onChange={(event) =>
                      setPosesControlSource(event.target.value)
                    }
                    className="w-44 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                  />
                </label>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handlePosesControlFigure()}
                  disabled={posesControlFigureBusy || vinaResult === null}
                >
                  {posesControlFigureBusy
                    ? resultsExportStrings.renderingLabel
                    : resultsExportStrings.posesControlButton}
                </Button>
                <span className="text-xs text-[var(--color-muted-foreground)]">
                  {resultsExportStrings.posesControlRouteNote}
                </span>
              </div>
              {posesControlFigureError !== null ? (
                <div className="mt-2">
                  <ErrorBanner message={posesControlFigureError} />
                </div>
              ) : null}
              {posesControlFigure !== null ? (
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <p className="text-xs text-[var(--color-muted-foreground)]">
                    {posesControlFigure.filename} ·{" "}
                    {posesControlFigure.size_bytes} B · sha256{" "}
                    {posesControlFigure.sha256.slice(0, 16)}… · artifact{" "}
                    {posesControlFigure.artifact_id}
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void handlePosesControlFigureDownload()}
                  >
                    <ArrowDownToLine aria-hidden className="mr-1 h-3 w-3" />
                    {resultsExportStrings.downloadButton}
                  </Button>
                  {posesControlFigureDigest !== null ? (
                    <span className="text-[11px] text-[var(--color-muted-foreground)]">
                      {posesControlFigureDigest}
                    </span>
                  ) : null}
                </div>
              ) : null}
              {extraFigureError !== null &&
              extraFigureFamily === "top-ligands" ? (
                <div className="mt-2">
                  <ErrorBanner message={extraFigureError} />
                </div>
              ) : null}
              {extraFigureFamily === "top-ligands" ? (
                <DockingExtraFigure
                  artifact={extraFigure}
                  family={extraFigureFamily}
                  digest={extraFigureDigest}
                  busy={extraFigureBusy}
                  downloadLabel={resultsExportStrings.downloadButton}
                  onDownload={() => void handleExtraFigureDownload()}
                />
              ) : null}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {resultsExportStrings.dlgLogTitle}
              </CardTitle>
              <CardDescription>
                {resultsExportStrings.dlgLogDescription}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <textarea
                value={dlgText}
                onChange={(event) => setDlgText(event.target.value)}
                rows={8}
                spellCheck={false}
                placeholder="CLUSTERING HISTOGRAM"
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs"
              />
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <Button
                  onClick={() => void handleParseDlg()}
                  disabled={dlgBusy || dlgText.trim() === ""}
                >
                  {dlgBusy
                    ? resultsExportStrings.parsingLabel
                    : resultsExportStrings.parseDlgButton}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setDlgText(SAMPLE_DLG_LOG)}
                >
                  {resultsExportStrings.loadSampleButton}
                </Button>
              </div>
              {dlgError !== null ? (
                <div className="mt-2">
                  <ErrorBanner message={dlgError} />
                </div>
              ) : null}
              {dlgResult !== null ? (
                <div className="mt-3">
                  <p className="text-xs text-[var(--color-muted-foreground)]">
                    {dlgResult.summary.n_clusters} clusters · top{" "}
                    {formatValue(dlgResult.summary.top_lowest_energy)}
                    kcal/mol · most populated cluster{" "}
                    {dlgResult.summary.best_rank} with{" "}
                    {dlgResult.summary.best_num_in_cluster} poses
                  </p>
                  <div className="mt-2 max-h-56 overflow-auto rounded-md border border-[var(--color-border)]">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 bg-[var(--color-muted)]">
                        <tr>
                          {[
                            "rank",
                            "lowest_energy",
                            "mean_energy",
                            "num_in_cluster",
                          ].map((header) => (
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
                        {dlgResult.clusters.map((cluster) => (
                          <tr
                            key={cluster.rank}
                            className="border-t border-[var(--color-border)] bg-[var(--color-card)]"
                          >
                            <td className="px-3 py-1.5 text-[var(--color-foreground)]">
                              {cluster.rank}
                            </td>
                            <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {formatValue(cluster.lowest_energy)}
                            </td>
                            <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {formatValue(cluster.mean_energy)}
                            </td>
                            <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {cluster.num_in_cluster}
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
        </div>
        </>
      )}

      {stage === "interactions" && (
        <>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {resultsExportStrings.contactsTitle}
              </CardTitle>
              <CardDescription>
                {resultsExportStrings.contactsDescription}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <label className="flex flex-col gap-1 text-xs">
                {resultsExportStrings.ligandAtomsLabel}
                <textarea
                  value={ligandCsvText}
                  onChange={(event) => setLigandCsvText(event.target.value)}
                  rows={4}
                  spellCheck={false}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs"
                />
              </label>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <Button size="sm" variant="outline" onClick={handleParseLigandCsv}>
                  {resultsExportStrings.parseLigandRowsButton}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setLigandCsvText(SAMPLE_LIGAND_ATOMS_CSV)}
                >
                  {resultsExportStrings.loadSampleButton}
                </Button>
              </div>
              <AtomRowsEditor
                label={resultsExportStrings.ligandEditorLabel}
                rows={ligandAtoms}
                onChange={setLigandAtoms}
              />
              <label className="mt-4 flex flex-col gap-1 text-xs">
                {resultsExportStrings.receptorAtomsLabel}
                <textarea
                  value={receptorCsvText}
                  onChange={(event) => setReceptorCsvText(event.target.value)}
                  rows={4}
                  spellCheck={false}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs"
                />
              </label>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleParseReceptorCsv}
                >
                  {resultsExportStrings.parseReceptorRowsButton}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setReceptorCsvText(SAMPLE_RECEPTOR_ATOMS_CSV)}
                >
                  {resultsExportStrings.loadSampleButton}
                </Button>
              </div>
              <AtomRowsEditor
                label={resultsExportStrings.receptorEditorLabel}
                rows={receptorAtoms}
                onChange={setReceptorAtoms}
              />
              <label className="mt-3 flex w-40 flex-col gap-1 text-xs">
                {resultsExportStrings.cutoffLabel}
                <input
                  type="number"
                  min={0.5}
                  max={20}
                  step={0.5}
                  value={contactsCutoff}
                  onChange={(event) =>
                    setContactsCutoff(Number(event.target.value))
                  }
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                />
              </label>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button
                  onClick={() => void handleContacts()}
                  disabled={
                    contactsBusy ||
                    ligandAtoms.length === 0 ||
                    receptorAtoms.length === 0
                  }
                >
                  {contactsBusy
                    ? resultsExportStrings.computingLabel
                    : resultsExportStrings.contactsButton}
                </Button>
                <span className="text-xs text-[var(--color-muted-foreground)]">
                  {resultsExportStrings.contactsRouteNote}
                </span>
              </div>
              {contactsError !== null ? (
                <div className="mt-2">
                  <ErrorBanner message={contactsError} />
                </div>
              ) : null}
              {contactsResult !== null ? (
                <div className="mt-3">
                  <p className="text-xs text-[var(--color-muted-foreground)]">
                    {contactsResult.n_contacts} contacts within{" "}
                    {formatValue(contactsResult.cutoff)} Å · classes:{" "}
                    {contactsResult.interaction_classes.join(" · ")}
                  </p>
                  <div className="mt-2 max-h-48 overflow-auto rounded-md border border-[var(--color-border)]">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 bg-[var(--color-muted)]">
                        <tr>
                          {[
                            "ligand_serial",
                            "ligand_atom",
                            "receptor_residue",
                            "receptor_atom",
                            "distance",
                            "interaction",
                          ].map((header) => (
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
                        {contactsResult.contacts.map((contact, i) => (
                          <tr
                            key={i}
                            className="border-t border-[var(--color-border)] bg-[var(--color-card)]"
                          >
                            <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {contact.ligand_serial}
                            </td>
                            <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {contact.ligand_atom}
                            </td>
                            <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {contact.receptor_residue}
                            </td>
                            <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {contact.receptor_atom}
                            </td>
                            <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {formatValue(contact.distance)}
                            </td>
                            <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {contact.interaction}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {/* part23 §5.2 — the PLIF matrix as a REAL inline
                      heatmap (cell click inspects the interaction
                      pair, part23 §5.3's [row, col] lane); an empty
                      PLIF table renders the figure's own honest note,
                      the counts table only when rows exist — the
                      plif-heatmap figure button below keeps its
                      server-side artifact lane */}
                  <div className="mt-3">
                    <p className="text-xs text-[var(--color-muted-foreground)]">
                      {resultsExportStrings.plifCaption}
                    </p>
                    <div className="mt-2">
                      <PlifHeatmapFigure
                        plif={contactsResult.plif}
                        interactionClasses={contactsResult.interaction_classes}
                      />
                    </div>
                    {contactsResult.plif.length > 0 ? (
                      <div className="mt-2 max-h-40 overflow-auto rounded-md border border-[var(--color-border)]">
                        <table className="w-full border-collapse text-xs">
                          <thead className="sticky top-0 bg-[var(--color-muted)]">
                            <tr>
                              {[
                                "residue",
                                ...contactsResult.interaction_classes,
                                "total",
                              ].map((header) => (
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
                            {contactsResult.plif.map((row) => (
                              <tr
                                key={row.residue}
                                className="border-t border-[var(--color-border)] bg-[var(--color-card)]"
                              >
                                <td className="px-3 py-1.5 font-medium text-[var(--color-foreground)]">
                                  {row.residue}
                                </td>
                                {contactsResult.interaction_classes.map(
                                  (interactionClass) => (
                                    <td
                                      key={interactionClass}
                                      className="px-3 py-1.5 text-[var(--color-muted-foreground)]"
                                    >
                                      {formatValue(row[interactionClass])}
                                    </td>
                                  ),
                                )}
                                <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                                  {row.total}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}
              <div className="mt-3 flex flex-wrap items-end gap-3 border-t border-[var(--color-border)] pt-3">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleContactsFigure("contact-map")}
                  disabled={contactsFigureBusy || ligandAtoms.length === 0 || receptorAtoms.length === 0}
                >
                  {contactsFigureBusy
                    ? resultsExportStrings.renderingLabel
                    : resultsExportStrings.contactMapButton}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleContactsFigure("plif-heatmap")}
                  disabled={contactsFigureBusy || ligandAtoms.length === 0 || receptorAtoms.length === 0}
                >
                  {contactsFigureBusy
                    ? resultsExportStrings.renderingLabel
                    : resultsExportStrings.plifHeatmapButton}
                </Button>
                <span className="text-xs text-[var(--color-muted-foreground)]">
                  {resultsExportStrings.contactsFigureRouteNote}
                </span>
              </div>
              {contactsFigureError !== null ? (
                <div className="mt-2">
                  <ErrorBanner message={contactsFigureError} />
                </div>
              ) : null}
              {contactsFigure !== null ? (
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <p className="text-xs text-[var(--color-muted-foreground)]">
                    {contactsFigure.filename} · {contactsFigure.size_bytes} B ·
                    sha256 {contactsFigure.sha256.slice(0, 16)}… · artifact{" "}
                    {contactsFigure.artifact_id}
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void handleContactsFigureDownload()}
                  >
                    <ArrowDownToLine aria-hidden className="mr-1 h-3 w-3" />
                    {resultsExportStrings.downloadButton}
                  </Button>
                  {contactsFigureDigest !== null ? (
                    <span className="text-[11px] text-[var(--color-muted-foreground)]">
                      {contactsFigureDigest}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {resultsExportStrings.rmsdTitle}
              </CardTitle>
              <CardDescription>
                {resultsExportStrings.rmsdDescription}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <label className="flex flex-col gap-1 text-xs">
                SMILES
                <input
                  value={rmsdSmiles}
                  onChange={(event) => setRmsdSmiles(event.target.value)}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs"
                />
              </label>
              <label className="mt-2 flex flex-col gap-1 text-xs">
                {resultsExportStrings.rmsdRefLabel}
                <textarea
                  value={rmsdRefText}
                  onChange={(event) => setRmsdRefText(event.target.value)}
                  rows={4}
                  spellCheck={false}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs"
                />
              </label>
              <label className="mt-2 flex flex-col gap-1 text-xs">
                Pose-clustering RMSD threshold (Å)
                <input
                  aria-label="Pose-clustering RMSD threshold (Å)"
                  type="number"
                  min="0.01"
                  max="15"
                  step="0.1"
                  value={rmsdClusterThresholdText}
                  onChange={(event) => setRmsdClusterThresholdText(event.target.value)}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-xs"
                />
                <span className="text-[11px] text-[var(--color-muted-foreground)]">
                  Used by the greedy pairwise pose-clustering analysis; allowed range is greater than 0 and at most 15 Å.
                </span>
              </label>
              <label className="mt-2 flex flex-col gap-1 text-xs">
                {resultsExportStrings.rmsdPosesLabel}
                <textarea
                  value={rmsdPosesText}
                  onChange={(event) => setRmsdPosesText(event.target.value)}
                  rows={6}
                  spellCheck={false}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs"
                />
              </label>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button onClick={() => void handlePoseRmsd()} disabled={rmsdBusy}>
                  {rmsdBusy
                    ? resultsExportStrings.computingLabel
                    : resultsExportStrings.rmsdButton}
                </Button>
                <span className="text-xs text-[var(--color-muted-foreground)]">
                  POST /api/v1/docking/pose-rmsd
                </span>
              </div>
              {rmsdError !== null ? (
                <div className="mt-2">
                  <ErrorBanner message={rmsdError} />
                </div>
              ) : null}
              {rmsdResult !== null ? (
                <div className="mt-3 space-y-3">
                  <p className="text-xs text-[var(--color-muted-foreground)]">
                    {rmsdResult.smiles} · {rmsdResult.n_atoms} atoms · {rmsdResult.n_poses} poses
                  </p>
                  <div className="overflow-x-auto rounded-md border border-[var(--color-border)]">
                    <table className="w-full border-collapse text-xs">
                      <thead className="bg-[var(--color-muted)]">
                        <tr>
                          <th scope="col" className="px-3 py-2 text-left">Pose</th>
                          <th scope="col" className="px-3 py-2 text-right">RMSD (Å)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rmsdResult.rmsd.map((value, index) => (
                          <tr key={index} className="border-t border-[var(--color-border)]">
                            <td className="px-3 py-1.5">{index + 1}</td>
                            <td className="px-3 py-1.5 text-right tabular-nums">{formatValue(value)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {rmsdResult.evaluation === null ? (
                    <p className="text-xs text-[var(--color-muted-foreground)]">
                      Detailed pose evaluation is unavailable for single-atom ligands because the self-clash metric requires at least two atoms. The per-pose RMSD values remain available.
                    </p>
                  ) : (
                    <>
                      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                        {([
                          ["Mean RMSD", rmsdResult.evaluation.rmsd_mean],
                          ["Median RMSD", rmsdResult.evaluation.rmsd_median],
                          ["Best RMSD", rmsdResult.evaluation.best_rmsd],
                          ["P25–P75 RMSD", formatValue(rmsdResult.evaluation.rmsd_p25) + "–" + formatValue(rmsdResult.evaluation.rmsd_p75)],
                          ["RMSD < 2 Å", (rmsdResult.evaluation.rmsd_below_2_fraction * 100).toFixed(1) + "%"],
                          ["RMSD < 5 Å", (rmsdResult.evaluation.rmsd_below_5_fraction * 100).toFixed(1) + "%"],
                          ["Centroid mean", rmsdResult.evaluation.centroid_mean],
                          ["Centroid < 2 Å", (rmsdResult.evaluation.centroid_below_2_fraction * 100).toFixed(1) + "%"],
                          ["Minimum intra-ligand distance", rmsdResult.evaluation.min_intra_distance_min],
                          ["Self-clash fraction", (rmsdResult.evaluation.self_clash_fraction * 100).toFixed(1) + "%"],
                          ["Pose clusters", rmsdResult.evaluation.clusters.length],
                          ["Cluster threshold", rmsdResult.evaluation.cluster_threshold],
                        ] as const).map(([label, value]) => (
                          <div key={label} className="rounded-md border border-[var(--color-border)] p-2">
                            <p className="text-[11px] text-[var(--color-muted-foreground)]">{label}</p>
                            <p className="mt-1 text-sm font-semibold tabular-nums">
                              {typeof value === "number" ? formatValue(value) : value}
                              {["Mean RMSD", "Median RMSD", "Best RMSD", "P25–P75 RMSD", "Centroid mean", "Minimum intra-ligand distance", "Cluster threshold"].includes(label) ? (label === "P25–P75 RMSD" ? "" : " Å") : ""}
                            </p>
                          </div>
                        ))}
                      </div>
                      <div className="rounded-md border border-[var(--color-border)] p-3">
                        <p className="text-xs font-semibold text-[var(--color-foreground)]">Pose clusters</p>
                        <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                          Greedy clustering over the pairwise in-place RMSD matrix. Pose indices below are 1-based for display.
                        </p>
                        <div className="mt-2 space-y-1">
                          {rmsdResult.evaluation.clusters.map((cluster, index) => (
                            <p key={index} className="text-xs">
                              <span className="font-medium">Cluster {index + 1}</span>
                              {" · "}{cluster.length} pose(s)
                              {" · Pose(s): "}{cluster.map((poseIndex) => poseIndex + 1).join(", ")}
                            </p>
                          ))}
                        </div>
                      </div>
                      <details className="rounded-md border border-[var(--color-border)] p-3">
                        <summary className="cursor-pointer text-xs font-medium">Full evaluation summary</summary>
                        <pre className="mt-2 whitespace-pre-wrap text-[11px] text-[var(--color-muted-foreground)]">{rmsdResult.evaluation.summary}</pre>
                      </details>
                    </>
                  )}
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {resultsExportStrings.leTitle}
              </CardTitle>
              <CardDescription>
                {resultsExportStrings.leDescription}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="flex flex-col gap-1">
                  {resultsExportStrings.leAffinityLabel}
                  <input
                    value={leAffinity}
                    onChange={(event) => setLeAffinity(event.target.value)}
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  {resultsExportStrings.leHeavyAtomsLabel}
                  <input
                    value={leHeavyAtoms}
                    onChange={(event) => setLeHeavyAtoms(event.target.value)}
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                  />
                </label>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={bestAffinity === null}
                  onClick={() =>
                    setLeAffinity(bestAffinity === null ? "" : String(bestAffinity))
                  }
                >
                  {resultsExportStrings.useBestButton}
                </Button>
                <Button onClick={() => void handleLigandEfficiency()} disabled={leBusy}>
                  {leBusy
                    ? resultsExportStrings.computingLabel
                    : resultsExportStrings.leButton}
                </Button>
                <span className="text-xs text-[var(--color-muted-foreground)]">
                  POST /api/v1/docking/scoring/ligand-efficiency
                </span>
              </div>
              {leError !== null ? (
                <div className="mt-2">
                  <ErrorBanner message={leError} />
                </div>
              ) : null}
              {leResult !== null ? (
                <p className="mt-3 text-sm text-[var(--color-foreground)]">
                  {formatValue(leResult.affinity_kcal_mol)} kcal/mol ÷{" "}
                  {leResult.num_heavy_atoms} heavy atoms ={" "}
                  <span className="font-semibold">
                    {formatValue(leResult.ligand_efficiency)}
                  </span>{" "}
                  kcal/mol per heavy atom
                </p>
              ) : null}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {resultsExportStrings.consensusTitle}
              </CardTitle>
              <CardDescription>
                {resultsExportStrings.consensusDescription}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-hidden rounded-md border border-[var(--color-border)]">
                <table className="w-full border-collapse text-xs">
                  <thead className="bg-[var(--color-muted)]">
                    <tr>
                      {[
                        resultsExportStrings.consensusHeaderColumn,
                        resultsExportStrings.consensusHeaderInclude,
                        resultsExportStrings.consensusHeaderDirection,
                      ].map((header) => (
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
                    {POSE_COLUMNS.map((column) => (
                      <tr
                        key={column}
                        className="border-t border-[var(--color-border)] bg-[var(--color-card)]"
                      >
                        <td className="px-3 py-1.5 font-medium text-[var(--color-foreground)]">
                          {column}
                        </td>
                        <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                          <input
                            type="checkbox"
                            checked={consensusSelected[column] === true}
                            onChange={(event) =>
                              setConsensusSelected((prev) => ({
                                ...prev,
                                [column]: event.target.checked,
                              }))
                            }
                          />
                        </td>
                        <td className="px-3 py-1.5 text-[var(--color-muted-foreground)]">
                          <select
                            value={
                              consensusDirections[column] === true
                                ? "higher"
                                : "lower"
                            }
                            onChange={(event) =>
                              setConsensusDirections((prev) => ({
                                ...prev,
                                [column]: event.target.value === "higher",
                              }))
                            }
                            className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 text-xs"
                          >
                            <option value="lower">
                              {resultsExportStrings.consensusLowerOption}
                            </option>
                            <option value="higher">
                              {resultsExportStrings.consensusHigherOption}
                            </option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <label className="mt-3 flex flex-col gap-1 text-xs">
                {resultsExportStrings.consensusWeightsLabel}
                <input
                  value={consensusWeightsText}
                  onChange={(event) =>
                    setConsensusWeightsText(event.target.value)
                  }
                  placeholder={resultsExportStrings.consensusWeightsPlaceholder}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                />
              </label>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button
                  onClick={() => void handleConsensus()}
                  disabled={consensusBusy || vinaResult === null}
                >
                  {consensusBusy
                    ? resultsExportStrings.scoringLabel
                    : resultsExportStrings.consensusButton}
                </Button>
                <span className="text-xs text-[var(--color-muted-foreground)]">
                  {resultsExportStrings.consensusRouteNote}
                </span>
              </div>
              {consensusError !== null ? (
                <div className="mt-2">
                  <ErrorBanner message={consensusError} />
                </div>
              ) : null}
              {consensusResult !== null ? (
                <div className="mt-3">
                  <p className="text-xs text-[var(--color-muted-foreground)]">
                    {consensusResult.n_rows} rows · columns{" "}
                    {consensusResult.columns.join(", ")} · the
                    `{consensusResult.columns.join("_")}_norm` + consensus
                    values are the backend&apos;s own normalization
                  </p>
                  <div className="mt-2 max-h-48 overflow-auto rounded-md border border-[var(--color-border)]">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 bg-[var(--color-muted)]">
                        <tr>
                          {consensusRowColumns.map((header) => (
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
                        {consensusResult.rows.map((row, i) => (
                          <tr
                            key={i}
                            className="border-t border-[var(--color-border)] bg-[var(--color-card)]"
                          >
                            {consensusRowColumns.map((column) => (
                              <td
                                key={column}
                                className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]"
                              >
                                {formatValue(row[column])}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}
              <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[var(--color-border)] pt-3">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleConsensusRankingFigure()}
                  disabled={extraFigureBusy || consensusResult === null}
                >
                  {extraFigureBusy && extraFigureFamily === "consensus-ranking"
                    ? resultsExportStrings.renderingLabel
                    : resultsExportStrings.consensusRankingButton}
                </Button>
                <span className="text-xs text-[var(--color-muted-foreground)]">
                  {resultsExportStrings.extraFigureRouteNote}
                </span>
              </div>
              {extraFigureError !== null &&
              extraFigureFamily === "consensus-ranking" ? (
                <div className="mt-2">
                  <ErrorBanner message={extraFigureError} />
                </div>
              ) : null}
              {extraFigureFamily === "consensus-ranking" ? (
                <DockingExtraFigure
                  artifact={extraFigure}
                  family={extraFigureFamily}
                  digest={extraFigureDigest}
                  busy={extraFigureBusy}
                  downloadLabel={resultsExportStrings.downloadButton}
                  onDownload={() => void handleExtraFigureDownload()}
                />
              ) : null}
            </CardContent>
          </Card>
        </div>
        </>
      )}

      {stage === "visualize" && (
        <>
        {figureError !== null ? <ErrorBanner message={figureError} /> : null}
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs">
            {resultsExportStrings.visualizeFormatLabel}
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
          <Button
            onClick={() => void handleVisualize()}
            disabled={figureBusy || vinaResult === null}
          >
            {figureBusy
              ? resultsExportStrings.renderingLabel
              : resultsExportStrings.poseFigureButton}
          </Button>
          <span className="text-xs text-[var(--color-muted-foreground)]">
            {resultsExportStrings.figureRouteNote}
          </span>
        </div>
        {poseFigure !== null ? (
          <Card className="mt-3">
            <CardHeader>
              <CardTitle className="text-base">{poseFigure.filename}</CardTitle>
              <CardDescription>
                {poseFigure.size_bytes} B · {poseFigure.sha256.slice(0, 16)}… ·
                artifact {poseFigure.artifact_id}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-3">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleFigureDownload()}
                >
                  <ArrowDownToLine aria-hidden className="mr-1 h-3 w-3" />
                  {resultsExportStrings.downloadButton}
                </Button>
                {figureDigest !== null ? (
                  <span className="text-[11px] text-[var(--color-muted-foreground)]">
                    {figureDigest}
                  </span>
                ) : null}
              </div>
            </CardContent>
          </Card>
        ) : (
          <p className="mt-2 text-sm text-[var(--color-muted-foreground)]">
            {resultsExportStrings.poseFigureEmptyNote}
          </p>
        )}

        {/* Phase Eighteen — the genuine 3D structure lane (Three.js):
            the prepared ligand (its PDBQT artifact fetched through the
            digest-verified raw lane) and the pasted receptor rendered
            as ball-and-stick; the pose coordinates are NOT parsed
            from the engine logs, so only the structures that
            actually arrived render — never an imagined complex. */}
        <div className="mt-4 grid gap-4 xl:grid-cols-2">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <Button
                size="sm"
                variant="outline"
                disabled={ligandResult === null || ligand3dBusy}
                onClick={() => void handleLigand3dLoad()}
              >
                {ligand3dBusy
                  ? resultsExportStrings.loadingLabel
                  : resultsExportStrings.ligand3dLoadButton}
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {resultsExportStrings.ligand3dNote}
              </span>
            </div>
            {ligand3dError !== null ? (
              <ErrorBanner message={ligand3dError} />
            ) : null}
            {ligand3dScene === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {resultsExportStrings.ligand3dEmptyNote}
              </p>
            ) : "error" in ligand3dScene ? (
              <ErrorBanner message={ligand3dScene.error} />
            ) : (
              <Molecule3D
                title={resultsExportStrings.ligand3dTitle}
                atoms={ligand3dScene.atoms}
                bonds={ligand3dScene.bonds}
                bondNote={`${DOCKING_3D_BOND_NOTE}${ligand3dScene.diagnostics !== "" ? ` — ${ligand3dScene.diagnostics}` : ""}`}
                height={300}
              />
            )}
          </div>
          <div className="flex flex-col gap-2">
            {receptor3dScene === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {resultsExportStrings.receptor3dEmptyNote}
              </p>
            ) : "error" in receptor3dScene ? (
              <ErrorBanner message={receptor3dScene.error} />
            ) : (
              <Molecule3D
                title={resultsExportStrings.receptor3dTitle}
                atoms={receptor3dScene.atoms}
                bonds={receptor3dScene.bonds}
                bondNote={`${DOCKING_3D_BOND_NOTE}${receptor3dScene.diagnostics !== "" ? ` — ${receptor3dScene.diagnostics}` : ""}`}
                height={300}
              />
            )}
          </div>
        </div>
        </>
      )}

      {stage === "export" && (
        <>
        {exportError !== null ? <ErrorBanner message={exportError} /> : null}
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs">
            {resultsExportStrings.exportRowsLabel}
            <select
              value={exportSource}
              onChange={(event) =>
                setExportSource(
                  event.target.value === "dock-rows"
                    ? "dock-rows"
                    : "vina-poses",
                )
              }
              className="w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
            >
              <option value="vina-poses">
                {resultsExportStrings.exportOptionPoses}
              </option>
              <option value="dock-rows" disabled={dockRowsView === null}>
                {resultsExportStrings.exportOptionDockRows}
              </option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs">
            {resultsExportStrings.exportFormatLabel}
            <select
              value={exportFormat}
              onChange={(event) =>
                setExportFormat(
                  event.target.value as "csv" | "tsv" | "xlsx",
                )
              }
              className="w-32 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
            >
              {(["csv", "tsv", "xlsx"] as const).map((format) => (
                <option key={format} value={format}>
                  {format}
                </option>
              ))}
            </select>
          </label>
          <Button onClick={() => void handleExport()} disabled={exportBusy}>
            {exportBusy
              ? resultsExportStrings.exportingLabel
              : resultsExportStrings.exportButton}
          </Button>
          <span className="text-xs text-[var(--color-muted-foreground)]">
            {fmt(resultsExportStrings.exportRouteTemplate, String(exportRows.length))}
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
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleExportDownload()}
                >
                  <ArrowDownToLine aria-hidden className="mr-1 h-3 w-3" />
                  {resultsExportStrings.downloadButton}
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
            {resultsExportStrings.exportEmptyNote}
          </p>
        )}
      {/* part25 Phase 8 — the workflow's own artifacts under the
          workflow (the ownership rule: this card, not the generic
          Visualization, owns the docking-tagged outputs) */}
      <WorkflowArtifactsCard
        workflow="docking"
        title={resultsExportStrings.artifactsCardTitle}
      />
        </>
      )}
    </WorkflowShell>
  );
}
