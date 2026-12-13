import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DemoDataSection } from "@/components/demo/DemoDataSection";
import {
  WorkflowShell,
  type WorkflowStageDef,
} from "@/components/workflow/WorkflowShell";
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
import { getEventStream } from "@/services/websocket/client";
import {
  PlotlyFigure,
  type PlotPoint,
  type PlotTrace,
} from "@/components/charts/PlotlyFigure";
import {
  assertCoordsBounds,
  assertEnmBounds,
  assertPcaBounds,
  assertSyntheticBounds,
  assertXvgBounds,
  HBOND_ANGLE_CUTOFF,
  HBOND_DISTANCE_CUTOFF,
  mdApi,
  parseJobProgressPayload,
  parseStudyBody,
  SALT_BRIDGE_CUTOFF,
  type CvResponse,
  type EnmResponse,
  type HbondDonorOptions,
  type HbondResponse,
  type JobProgressPayload,
  type MdCatalogResponse,
  type MdSeriesFigureResponse,
  type MetricBundleView,
  type PcaResponse,
  type CvSpecOptions,
  type PlifAtomOptions,
  type PlifResponse,
  type StudyBodyView,
  type TrajectoryLoadResponse,
  type XvgResponse,
} from "@/services/md/client";
import {
  Molecule3D,
  type Molecule3DAtom,
} from "@/components/molecular3d/Molecule3D";
import {
  inferDisplayBonds,
  UNIFORM_COORDINATE_ELEMENT,
} from "@/services/molecular3d/pdbqt";
import { SuggestedValueInput } from "@/components/inputs/SuggestedValueInput";

import { WorkflowArtifactsCard } from "@/components/artifacts/WorkflowArtifactsCard";
/**
 * part23 Stage D §6.3 — the numeric analysis options keep their string
 * state (the execute handlers parse with `Number()` exactly as before);
 * the shared SuggestedValueInput works in numbers, so these two mirrors
 * translate between the string state and the component's numeric value.
 * An empty or non-numeric draft maps to null — the component shows its
 * own honest alert and never calls onChange with a non-finite number.
 */
const numericFieldValue = (text: string): number | null => {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
};

const numericFieldChange =
  (setter: (next: string) => void) =>
  (value: number | null): void => {
    setter(value === null ? "" : String(value));
  };

/** The Phase Eighteen display-heuristic honesty note (required). */
const MD_3D_BOND_NOTE =
  "The inline stack carries positions only — element identities never arrive, so every atom renders honestly uniform; bonds are drawn by a distance heuristic (covalent radii × 1.25), display only and never scientific output; each frame renders only the coordinates that actually arrived.";

/**
 * The Molecular Dynamics Analysis workspace — part11 §11.7's complete
 * sequential workflow:
 *
 * Load Topology/Trajectory → Validate → Select Analysis → Execute →
 * Inspect Results → Visualize → Export
 *
 * Every control below executes the REAL backend through the typed
 * service layer (no fabricated data, no disabled pretend buttons).
 * This is trajectory ANALYSIS — RMSD/RMSF/Rg, native contacts, PCA
 * projections, `.xvg` series, ANM fluctuations — never simulation:
 * no MD engine is bundled or launched (the distinction the spec
 * demands stays visible in the page header). The Load lane builds
 * the seeded deterministic demo trajectory or parses inline
 * `frames x atoms x 3` coordinates and pasted GROMACS `.xvg` text
 * (the route's own `parse_xvg`/validators remain the authority — a
 * malformed stack or series is its honest 422, surfaced verbatim);
 * the Select Analysis stage is the backend's own `GET /md/catalog`
 * inventory (six groups, each row naming the backend functions it
 * wraps — never a client-side guess); Execute runs the selected
 * analysis — the full study lane defaults to job mode (the COMPLETED
 * job's REST result is authoritative; the WS `job.progress`
 * envelopes drive the per-stage progress bar only, and cancelling is
 * native — the job lands CANCELLED, never FAILED); Inspect renders
 * the metric bundle the backend actually computed; the Visualize
 * stage draws the inline curves ONLY from points that actually
 * arrived and registers a REAL figure artifact through the §17
 * four-format export stack; the Export stage rides the rows-based
 * table lane with the backend's own 5000-row cap mirrored
 * client-side.
 */

/** The backend's own table-export row cap (visualization.py's `_MAX_ROWS`). */
const TABLE_EXPORT_MAX_ROWS = 5000;

/** The per-frame preview's own bound (a preview, never the payload). */
const PREVIEW_ROWS = 200;

/** The RMSD summary rows, in the bundle's own key order. */
const METRIC_BUNDLE_KEYS: readonly (keyof Pick<
  MetricBundleView,
  | "n_frames"
  | "n_atoms"
  | "rmsd"
  | "rmsf"
  | "radius_of_gyration"
  | "native_contact_fraction"
>)[] = [
  "n_frames",
  "n_atoms",
  "rmsd",
  "rmsf",
  "radius_of_gyration",
  "native_contact_fraction",
];

type AnalysisKey =
  | "trajectory-metrics"
  | "xvg-stats"
  | "enm"
  | "pca"
  | "hbond"
  | "plif"
  | "cv"
  | "study";

type ExportFormat = "csv" | "tsv" | "xlsx" | "md" | "json" | "html";

/**
 * A small demo `.xvg` (the GROMACS plain-text contract the parser
 * honours: `#` comments, `@` directives, two numeric columns) — the
 * xvg lane's own editable sample.
 */
const SAMPLE_XVG = [
  "# GROMACS 2026 — Backbone RMSD after least-squares fit",
  "@ s0 legend \"RMSD (nm)\"",
  "@ xaxis label \"Time (ps)\"",
  "@ yaxis label \"RMSD (nm)\"",
  "0.0     0.0000",
  "100.0   0.0821",
  "200.0   0.1543",
  "300.0   0.2077",
  "400.0   0.2411",
  "500.0   0.2638",
  "600.0   0.2812",
  "700.0   0.2976",
  "800.0   0.3104",
  "900.0   0.3189",
  "1000.0  0.3250",
].join("\n");

/**
 * A small inline coordinate stack (three frames x four atoms, the
 * `x y z` per line, blank line between frames) — the inline lane's
 * own editable sample.
 */
// (r288 fix, caught live by the Phase Eighteen 3D lane's E2E): the
// previous sample put four atoms' 12 numbers on ONE line — malformed
// for the page's own one-triple-per-line parser, so the default
// sample could never validate; the exact grammar below is
// one `x y z` triple per line, blank lines between frames.
const SAMPLE_COORDS = [
  [
    "0.0   0.0   0.0",
    "3.1   0.0   0.0",
    "0.0   3.2   0.0",
    "1.0   1.0   1.0",
  ].join("\n"),
  [
    "0.05  0.02  0.01",
    "3.15  0.03  0.02",
    "0.04  3.18  0.03",
    "1.04  1.03  1.02",
  ].join("\n"),
  [
    "0.11  0.05  0.03",
    "3.22  0.07  0.05",
    "0.09  3.26  0.08",
    "1.09  1.07  1.05",
  ].join("\n"),
].join("\n\n");

/** The ENM lane's own editable sample (ten atoms). */
const SAMPLE_ENM_COORDS = [
  "12.045 1.209 1.542",
  "13.784 1.301 1.871",
  "14.512 2.870 2.109",
  "13.290 3.998 3.417",
  "11.876 4.201 3.088",
  "10.534 3.310 2.470",
  "10.992 2.008 1.922",
  "12.456 0.988 0.876",
  "13.911 1.890 0.655",
  "14.378 3.410 0.901",
].join("\n");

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
  const terminal =
    view.state === "COMPLETED" ||
    view.state === "CANCELLED" ||
    view.state === "FAILED";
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

/** One parsed coordinate triple. */
type Atom = readonly [number, number, number];

/**
 * Parse a pasted `frames x atoms x 3` coordinate stack — one `x y z`
 * triple per line, a blank line between frames. Every malformed row
 * is this parser's own labeled error, never a silent drop; the
 * backend's own shape validator remains the scientific authority.
 */
function parseCoordsStack(
  text: string,
  label: string,
): readonly (readonly Atom[])[] {
  const frames: (readonly Atom[])[] = [];
  let current: Atom[] = [];
  let frameIndex = 0;
  let atomIndex = 0;
  const flush = () => {
    if (current.length > 0) {
      frames.push(current);
      current = [];
      frameIndex += 1;
      atomIndex = 0;
    }
  };
  const lines = text.split("\n").map((line) => line.trim());
  lines.forEach((line, i) => {
    if (line === "") {
      flush();
      return;
    }
    const cells = line.split(/[\s,]+/).filter((cell) => cell !== "");
    if (cells[0]?.startsWith("#")) {
      return; // a comment row
    }
    if (cells.length !== 3) {
      throw new Error(
        `${label} line ${i + 1} (frame ${frameIndex} atom ${atomIndex}): expected exactly 3 cells (x y z), got ${cells.length}`,
      );
    }
    const x = Number(cells[0]);
    const y = Number(cells[1]);
    const z = Number(cells[2]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      throw new Error(
        `${label} line ${i + 1}: "${line}" is not a triple of finite numbers`,
      );
    }
    current.push([x, y, z]);
    atomIndex += 1;
  });
  flush();
  if (frames.length < 1) {
    throw new Error(`${label}: no frames parsed, at least 1 required`);
  }
  return frames;
}

/** Parse a pasted `atoms x 3` single-frame coordinate set. */
function parseAtomList(text: string, label: string): readonly Atom[] {
  const stack = parseCoordsStack(text, label);
  if (stack.length !== 1) {
    throw new Error(
      `${label}: ${stack.length} frames parsed, the ENM lane takes exactly one (no blank lines)`,
    );
  }
  return stack[0] ?? [];
}

/**
 * Parse the MD-1 donor paste lane — comma/space separated
 * `donor:hydrogen` index pairs ("0:1, 3:4"). Every malformed cell is
 * this parser's own labeled error, never a silent drop; the index
 * ranges and the donor≠hydrogen rule stay the engine's own honest
 * 422s (the parse here only refuses text that is not a pair of
 * integers — the paste lane's own grammar).
 */
function parseDonorPairs(
  text: string,
  label: string,
): HbondDonorOptions[] {
  const cells = text.split(/[\s,]+/).filter((cell) => cell !== "");
  if (cells.length === 0) {
    throw new Error(
      `${label}: no donor pairs parsed, at least one required ("0:1, 3:4")`,
    );
  }
  return cells.map((cell, i) => {
    const parts = cell.split(":");
    if (parts.length !== 2) {
      throw new Error(
        `${label} entry ${i + 1}: "${cell}" is not a donor:hydrogen index pair`,
      );
    }
    const donor = Number(parts[0]);
    const hydrogen = Number(parts[1]);
    if (!Number.isInteger(donor) || !Number.isInteger(hydrogen)) {
      throw new Error(
        `${label} entry ${i + 1}: "${cell}" is not a pair of integer indices`,
      );
    }
    return { donor, hydrogen };
  });
}

/**
 * Parse a comma/space separated integer index list (the acceptors and
 * the charged-atom lanes) — the same labeled pre-flight grammar the
 * paste lanes carry.
 */
function parseIndexList(text: string, label: string): number[] {
  const cells = text.split(/[\s,]+/).filter((cell) => cell !== "");
  if (cells.length === 0) {
    throw new Error(
      `${label}: no indices parsed, at least one required`,
    );
  }
  return cells.map((cell, i) => {
    const v = Number(cell);
    if (!Number.isInteger(v) || v < 0) {
      throw new Error(
        `${label} entry ${i + 1}: "${cell}" is not a non-negative integer index`,
      );
    }
    return v;
  });
}

/**
 * MD-2 — parse the `index:TYPE` typed-selection lanes over the
 * engine's own ProLIF vocabulary (the labeled pre-flight grammar).
 */
function parseTypedSelections(
  text: string,
  label: string,
): PlifAtomOptions[] {
  const cells = text.split(/[\s,]+/).filter((cell) => cell !== "");
  if (cells.length === 0) {
    throw new Error(
      `${label}: no typed selections parsed, at least one required ("0:HBD")`,
    );
  }
  const vocabulary = ["HBD", "HBA", "HYD", "POS", "NEG", "PI"] as const;
  return cells.map((cell, i) => {
    const parts = cell.split(":");
    if (parts.length !== 2) {
      throw new Error(
        `${label} entry ${i + 1}: "${cell}" is not an index:TYPE pair`,
      );
    }
    const index = Number(parts[0]);
    if (!Number.isInteger(index) || index < 0) {
      throw new Error(
        `${label} entry ${i + 1}: "${parts[0]}" is not a non-negative integer index`,
      );
    }
    const type = (parts[1] ?? "") as (typeof vocabulary)[number];
    if (!(vocabulary as readonly string[]).includes(parts[1] ?? "")) {
      throw new Error(
        `${label} entry ${i + 1}: type "${parts[1]}" is not in the ProLIF vocabulary ${vocabulary.join("/")}`,
      );
    }
    return { index, type };
  });
}

/**
 * The roadmap's own MD-2 fail-first fixture as the inline paste lane's
 * grammar (six frames of the eight-atom interaction stage, the same
 * blank-line-between-frames contract): the persistent H-bond is atom 0
 * (HBD ligand) to atom 2 (HBA protein) at 2 Å — under the engine's
 * 3.5 Å cutoff; the pi stack is atom 1 (PI ligand) to atom 3 (PI
 * protein) at 5.0 Å — under the 5.5 Å centroid criterion (no ring
 * normals: the honest distance-only test); the ionic pair is atoms 4
 * (POS) / 5 (NEG) at 3 Å in every frame; atoms 6/7 are the far
 * hydrophobic controls (10 Å — never interacting). The broken frames
 * move the acceptor to 9 Å and the ring to 8.5 Å. The expected
 * verdict — the same one `tests/api/test_md_plif.py` pins: the
 * fingerprint codes [0,1,0,1,1] then [0,0,0,1,0], the census rows at
 * 1.0 / 0.5 occupancy, the ionic pair full.
 */
function plifDemoFixtureText(): string {
  const frame = (hbond: boolean, stack: boolean): string =>
    [
      "0.0   0.0   0.0", // atom 0 — ligand HBD (the persistent donor)
      "1.0   0.0   0.0", // atom 1 — ligand PI (the stacker)
      `${hbond ? "2.0" : "9.0"}   0.0   0.0`, // atom 2 — protein HBA
      `${stack ? "6.0" : "8.5"}   0.0   0.0`, // atom 3 — protein PI
      "3.0   0.0   0.0", // atom 4 — ligand POS
      "6.0   0.0   0.0", // atom 5 — protein NEG (3 Å ionic pair)
      "0.0   10.0  0.0", // atom 6 — ligand HYD (the far control)
      "10.0  10.0  0.0", // atom 7 — protein HYD (never interacting)
    ].join("\n");
  return [
    frame(true, true),
    frame(true, true),
    frame(true, true),
    frame(false, false),
    frame(false, false),
    frame(false, false),
  ].join("\n\n");
}

/**
 * MD-3 — parse the structured-specs JSON lane (the CvSpec schema
 * verbatim; 0-based toolkit indices — the honest difference from the
 * PLUMED paste lane's 1-based numbering, stated up front).
 */
function parseCvSpecs(text: string): CvSpecOptions[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    throw new Error(
      `the structured CV specs are not valid JSON: ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error(
      "the structured CV specs need a non-empty JSON array of spec rows",
    );
  }
  const actions = [
    "DISTANCE", "ANGLE", "DIHEDRAL", "COORDINATION", "RMSD", "GYRATION",
  ] as const;
  return parsed.map((rowRaw, i) => {
    const row = rowRaw as Record<string, unknown>;
    const name = row["name"];
    const action = row["action"];
    if (typeof name !== "string" || name.trim() === "") {
      throw new Error(`spec row ${i + 1}: "name" is not a non-empty string`);
    }
    if (
      typeof action !== "string" ||
      !(actions as readonly string[]).includes(action)
    ) {
      throw new Error(
        `spec row ${i + 1}: "action" is not one of ${actions.join("/")}`,
      );
    }
    const atomsRaw = row["atoms"];
    const atoms = Array.isArray(atomsRaw)
      ? atomsRaw.map((v, j) => {
          if (typeof v !== "number" || !Number.isInteger(v) || v < 0) {
            throw new Error(
              `spec row ${i + 1} atoms[${j}] is not a non-negative integer`,
            );
          }
          return v;
        })
      : [];
    const groupA = Array.isArray(row["group_a"]) ? [...row["group_a"]].map(Number) : null;
    const groupB = Array.isArray(row["group_b"]) ? [...row["group_b"]].map(Number) : null;
    const r0 = typeof row["r_0"] === "number" ? row["r_0"] : null;
    const mass = row["mass"] === true;
    return {
      name,
      action: action as CvSpecOptions["action"],
      atoms,
      groupA,
      groupB,
      r0,
      mass,
    };
  });
}

/**
 * MD-4 — parse the include-lane selections (the analyze/study
 * structure lanes): the g(r) group indices + r_max/bins and the
 * dihedral quadruples + bins, each with its own labeled pre-flight
 * grammar; both unchecked answers the null include (the
 * byte-identical pre-MD-4 bundle).
 */
function parseStructureSelections(opts: {
  rdfChecked: boolean;
  dihedralsChecked: boolean;
  rdfAText: string;
  rdfBText: string;
  rdfRMaxText: string;
  rdfBinsText: string;
  dihedralsText: string;
  dihedralBinsText: string;
}): {
  include: readonly ("rdf" | "dihedrals")[] | null;
  rdfA: readonly number[] | null;
  rdfB: readonly number[] | null;
  rdfRMax: number;
  rdfBins: number;
  dihedrals: readonly (readonly number[])[] | null;
  dihedralBins: number;
} {
  if (!opts.rdfChecked && !opts.dihedralsChecked) {
    return {
      include: null,
      rdfA: null,
      rdfB: null,
      rdfRMax: 10.0,
      rdfBins: 50,
      dihedrals: null,
      dihedralBins: 36,
    };
  }
  const include: ("rdf" | "dihedrals")[] = [];
  let rdfA: readonly number[] | null = null;
  let rdfB: readonly number[] | null = null;
  let rdfRMax = 10.0;
  let rdfBins = 50;
  let dihedrals: readonly (readonly number[])[] | null = null;
  let dihedralBins = 36;
  if (opts.rdfChecked) {
    include.push("rdf");
    rdfA = parseIndexList(opts.rdfAText, "the g(r) group A indices");
    rdfB = parseIndexList(opts.rdfBText, "the g(r) group B indices");
    const rMax = Number(opts.rdfRMaxText);
    if (!Number.isFinite(rMax) || rMax <= 0) {
      throw new Error(
        "the g(r) r_max must be a positive finite number (the groups may overlap — a self g(r) is the gmx rdf default)",
      );
    }
    rdfRMax = rMax;
    const bins = Number(opts.rdfBinsText);
    if (!Number.isInteger(bins) || bins < 5 || bins > 200) {
      throw new Error("the g(r) bins must be an integer in 5…200");
    }
    rdfBins = bins;
  }
  if (opts.dihedralsChecked) {
    include.push("dihedrals");
    const lines = opts.dihedralsText
      .split(/[\n;]+/)
      .map((line) => line.trim())
      .filter((line) => line !== "");
    if (lines.length === 0) {
      throw new Error(
        "the dihedral lane needs at least one quadruple — one per line (e.g. 0, 1, 2, 3)",
      );
    }
    dihedrals = lines.map((line, i) => {
      const idx = parseIndexList(line, `dihedral ${i + 1}`);
      if (idx.length !== 4) {
        throw new Error(
          `dihedral ${i + 1}: "${line}" is not four comma-separated indices`,
        );
      }
      return idx;
    });
    const bins = Number(opts.dihedralBinsText);
    if (!Number.isInteger(bins) || bins < 12 || bins > 180) {
      throw new Error("the dihedral bins must be an integer in 12…180");
    }
    dihedralBins = bins;
  }
  return {
    include,
    rdfA,
    rdfB,
    rdfRMax,
    rdfBins,
    dihedrals,
    dihedralBins,
  };
}

/**
 * The roadmap's own MD-1 fail-first fixture as the inline paste lane's
 * grammar (six frames of the eight-atom interaction stage, one x/y/z
 * triple per line, a blank line between frames): the persistent triple
 * is atoms 0/1/2 laid out on the x axis — donor 0 at the origin,
 * hydrogen 1 at 1 Å, acceptor 2 at 2 Å, so the H points straight at
 * the acceptor (a 180° angle at the hydrogen); the decaying triple is
 * atoms 3/4/5 (donor at 10 Å, hydrogen at 11 Å, acceptor at 12 Å for
 * the first three frames / 17 Å for the last three — the bond decays
 * to zero); the salt pair is atoms 6/7 at y = 10, 3 Å apart in every
 * frame (under the 4 Å cutoff). The expected verdict — the same one
 * `tests/api/test_md_hbond.py` pins: the H-bond timeline
 * [2, 2, 2, 1, 1, 1], the pair occupancy 1.0 / 0.5, the salt
 * timeline all 1.
 */
function hbondDemoFixtureText(): string {
  const frame = (decayingX: number): string =>
    [
      "0.0   0.0   0.0", // atom 0 — the persistent donor
      "1.0   0.0   0.0", // atom 1 — its hydrogen
      "2.0   0.0   0.0", // atom 2 — the persistent acceptor
      "10.0  0.0   0.0", // atom 3 — the decaying donor
      "11.0  0.0   0.0", // atom 4 — its hydrogen
      `${decayingX.toFixed(1)}  0.0   0.0`, // atom 5 — the acceptor (near/far)
      "0.0   10.0  0.0", // atom 6 — the positive charge
      "3.0   10.0  0.0", // atom 7 — the negative charge
    ].join("\n");
  return [
    frame(12.0),
    frame(12.0),
    frame(12.0),
    frame(17.0),
    frame(17.0),
    frame(17.0),
  ].join("\n\n");
}

/**
 * The inline curve — a real Plotly line chart drawn ONLY from the
 * points that actually arrived (no interpolation the data does not
 * own, no fabricated axes: the domain/range labels state the real
 * min/max; §22.2's curve form, §22.4's per-point hover without any
 * mouse-following crosshair).
 *
 * part23 §5.3 — point inspection: a click on the line reads the
 * point's own customdata pair (never the plot position) and renders
 * the inspected sample as a detail line under the chart —
 * `${pointNoun} N · ${yLabel} V ${yUnit}` (e.g. "frame 12 · rmsd
 * 0.4231 Å"); a new points set clears the detail. The noun/unit
 * props are optional — absent keeps the axis label as the identity.
 */
function CurveFigure({
  points,
  xLabel,
  yLabel,
  height = 220,
  pointNoun,
  yUnit,
}: {
  points: readonly { x: number; y: number }[];
  xLabel: string;
  yLabel: string;
  height?: number;
  /** the x identity word for the click detail (defaults to xLabel). */
  pointNoun?: string;
  /** an optional unit suffix for the click detail (e.g. "Å"). */
  yUnit?: string;
}) {
  // part23 §5.3 — the clicked point's own record (customdata pair)
  const [detail, setDetail] = useState<{ x: number; y: number } | null>(
    null,
  );
  // no stale detail across a new points set
  useEffect(() => {
    setDetail(null);
  }, [points]);
  const handlePointSelect = useCallback((point: PlotPoint): void => {
    const data = point.customdata;
    if (!Array.isArray(data) || data.length < 2) return;
    const [x, y] = data as readonly unknown[];
    if (typeof x !== "number" || typeof y !== "number") return;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    setDetail({ x, y });
  }, []);
  const traces = useMemo<readonly PlotTrace[]>(
    () => [
      {
        type: "scatter",
        mode: "lines+markers",
        name: yLabel,
        x: points.map((p) => p.x),
        y: points.map((p) => p.y),
        customdata: points.map((p) => [p.x, p.y]),
        hovertemplate: `${xLabel}: %{customdata[0]:.4g}<br>${yLabel}: %{customdata[1]:.4g}<extra></extra>`,
        line: { color: "var(--chart-1)", width: 2 },
        marker: { size: 4 },
        showlegend: false,
      },
    ],
    [points, xLabel, yLabel],
  );
  if (points.length < 2) {
    return (
      <p className="text-xs text-[var(--color-muted-foreground)]">
        the curve draws only from points that actually arrived — two
        finite points is the honest minimum
      </p>
    );
  }
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return (
    <figure>
      <PlotlyFigure
        data={traces}
        layout={{
          xaxis: { title: { text: xLabel } },
          yaxis: { title: { text: yLabel } },
          margin: { l: 56, r: 12, t: 8, b: 40 },
        }}
        height={height}
        ariaLabel={`${yLabel} versus ${xLabel}`}
        onPointSelect={handlePointSelect}
      />
      <figcaption className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
        {points.length} real points · {xLabel}: {formatValue(Math.min(...xs))}…{formatValue(Math.max(...xs))} ·{" "}
        {yLabel}: {formatValue(Math.min(...ys))}…{formatValue(Math.max(...ys))}
      </figcaption>
      {detail !== null ? (
        <p
          className="mt-1 text-[11px] text-[var(--color-foreground)]"
          aria-live="polite"
        >
          {`${pointNoun ?? xLabel} ${detail.x} · ${yLabel} ${formatValue(detail.y)}${yUnit === undefined ? "" : ` ${yUnit}`}`}
        </p>
      ) : null}
    </figure>
  );
}

/** Two overlaid Plotly lines (the raw series + its moving average). */
function OverlayCurveFigure({
  primary,
  secondary,
  xLabel,
  yLabel,
  height = 220,
}: {
  primary: readonly { x: number; y: number }[];
  secondary: readonly { x: number; y: number }[] | null;
  xLabel: string;
  yLabel: string;
  height?: number;
}) {
  const traces = useMemo<readonly PlotTrace[]>(
    () => [
      {
        type: "scatter",
        mode: "lines",
        name: "raw series",
        x: primary.map((p) => p.x),
        y: primary.map((p) => p.y),
        customdata: primary.map((p) => [p.x, p.y]),
        hovertemplate: `${xLabel}: %{customdata[0]:.4g}<br>${yLabel}: %{customdata[1]:.4g}<extra>raw</extra>`,
        line: { color: "var(--chart-1)", width: 2 },
        showlegend: secondary !== null,
      },
      ...(secondary !== null
        ? [
            {
              type: "scatter",
              mode: "lines",
              name: "moving average",
              x: secondary.map((p) => p.x),
              y: secondary.map((p) => p.y),
              customdata: secondary.map((p) => [p.x, p.y]),
              hovertemplate: `${xLabel}: %{customdata[0]:.4g}<br>${yLabel}: %{customdata[1]:.4g}<extra>moving average</extra>`,
              line: { color: "var(--chart-3)", width: 1.5, dash: "dash" },
            },
          ]
        : []),
    ],
    [primary, secondary, xLabel, yLabel],
  );
  if (primary.length < 2) {
    return (
      <p className="text-xs text-[var(--color-muted-foreground)]">
        the curve draws only from points that actually arrived — two
        finite points is the honest minimum
      </p>
    );
  }
  return (
    <figure>
      <PlotlyFigure
        data={traces}
        layout={{
          xaxis: { title: { text: xLabel } },
          yaxis: { title: { text: yLabel } },
          margin: { l: 56, r: 12, t: 8, b: 40 },
        }}
        height={height}
        ariaLabel={`${yLabel} versus ${xLabel} with the moving-average overlay`}
      />
      <figcaption className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
        solid = the raw series · dashed = the backend&apos;s moving average
        {secondary === null ? " (not requested)" : ""}
      </figcaption>
    </figure>
  );
}

/**
 * part23 §5.2 — the standalone-PCA lane's own projections as a REAL
 * scatter: one marker per frame on the first two projection columns
 * (PC1 × PC2, the essential-dynamics plane). Every point carries its
 * frame index in `customdata` (§22.5 — the identity is never the plot
 * position); a click reads it back and renders the frame's own PC1/PC2
 * record as a detail line, cleared on a new result. Fewer than two
 * components or an empty projections table is the honest stated note
 * — never a fabricated plane.
 */
function PcaProjectionFigure({ result }: { result: PcaResponse }) {
  // part23 §5.3 — the clicked frame's own projection record
  const [detail, setDetail] = useState<number | null>(null);
  // no stale detail across a new result
  useEffect(() => {
    setDetail(null);
  }, [result]);
  const plottable =
    result.n_components >= 2 && result.projections.length > 0;
  const traces = useMemo<readonly PlotTrace[]>(
    () => [
      {
        type: "scatter",
        mode: "markers",
        name: "trajectory frames",
        x: result.projections.map((row) => row[0] ?? null),
        y: result.projections.map((row) => row[1] ?? null),
        customdata: result.projections.map((_, i) => [i]),
        hovertemplate:
          "frame %{customdata[0]} · PC1 %{x:.4g} · PC2 %{y:.4g}<extra></extra>",
        marker: { color: "var(--chart-1)", size: 6 },
      },
    ],
    [result],
  );
  const handlePointSelect = useCallback((point: PlotPoint): void => {
    const data = point.customdata;
    if (!Array.isArray(data) || data.length < 1) return;
    const [frame] = data as readonly unknown[];
    if (typeof frame !== "number" || !Number.isInteger(frame)) return;
    setDetail(frame);
  }, []);
  if (!plottable) {
    return (
      <p className="text-xs text-[var(--color-muted-foreground)]">
        the PC1 × PC2 scatter needs at least two components and at
        least one projected frame — the route answered{" "}
        {result.n_components} component(s) over {result.projections.length}{" "}
        frame(s), so no plane is drawn (the projections table above
        carries every real value)
      </p>
    );
  }
  const detailRow =
    detail === null ? null : (result.projections[detail] ?? null);
  return (
    <div>
      <PlotlyFigure
        data={traces}
        layout={{
          xaxis: { title: { text: "PC1" } },
          yaxis: { title: { text: "PC2" } },
          margin: { l: 56, r: 12, t: 8, b: 40 },
        }}
        height={260}
        ariaLabel="the trajectory's PC1 versus PC2 projection scatter"
        onPointSelect={handlePointSelect}
      />
      {detailRow !== null && detail !== null ? (
        <p
          className="mt-1 text-[11px] text-[var(--color-foreground)]"
          aria-live="polite"
        >
          {`frame ${detail} · PC1 ${formatValue(detailRow[0] ?? null)} · PC2 ${formatValue(detailRow[1] ?? null)}`}
        </p>
      ) : null}
    </div>
  );
}

/**
 * part23 §5.2 — the PCA explained-variance ratio as a REAL bar chart
 * (one bar per component, the engine's own fraction of variance
 * explained; the hovertemplate states the percentage). An empty ratio
 * list is the honest stated note.
 */
function ExplainedVarianceFigure({
  ratios,
}: {
  ratios: readonly number[];
}) {
  const traces = useMemo<readonly PlotTrace[]>(
    () => [
      {
        type: "bar",
        name: "explained variance ratio",
        x: ratios.map((_, i) => `PC${i + 1}`),
        y: [...ratios],
        customdata: ratios.map((_, i) => [i + 1]),
        hovertemplate:
          "PC%{customdata[0]} · %{y:.1%} of the variance explained<extra></extra>",
        marker: { color: "var(--chart-1)" },
      },
    ],
    [ratios],
  );
  if (ratios.length === 0) {
    return (
      <p className="text-xs text-[var(--color-muted-foreground)]">
        the route answered no explained-variance ratios — nothing is
        bar-charted (never a fabricated share)
      </p>
    );
  }
  return (
    <PlotlyFigure
      data={traces}
      layout={{
        xaxis: { title: { text: "component" } },
        yaxis: { title: { text: "explained variance ratio" } },
        margin: { l: 56, r: 12, t: 8, b: 40 },
      }}
      height={200}
      ariaLabel="the PCA explained-variance ratio per component"
    />
  );
}

/**
 * The MD-1 timeline figure — the per-frame H-bond count (and the
 * salt-bridge count when the charged lists rode the request) over the
 * frame indices, drawn ONLY from the points the backend answered; the
 * flat zero line renders too (the engine's own honest verdict, never
 * an error).
 */
function HbondTimelineFigure({
  hbond,
  salt,
}: {
  hbond: readonly number[];
  salt: readonly number[] | null;
}) {
  const traces = useMemo<readonly PlotTrace[]>(() => {
    const frames = hbond.map((_, i) => i);
    return [
      {
        type: "scatter",
        mode: "lines+markers",
        name: "H-bonds per frame",
        x: frames,
        y: [...hbond],
        customdata: hbond.map((v, i) => [i, v]),
        hovertemplate:
          "frame: %{customdata[0]}<br>H-bonds: %{customdata[1]}<extra></extra>",
        line: { color: "var(--chart-1)", width: 2 },
        marker: { size: 4 },
      },
      ...(salt !== null
        ? [
            {
              type: "scatter",
              mode: "lines",
              name: "Salt bridges per frame",
              x: frames,
              y: [...salt],
              customdata: salt.map((v, i) => [i, v]),
              hovertemplate:
                "frame: %{customdata[0]}<br>salt bridges: %{customdata[1]}<extra></extra>",
              line: { color: "var(--chart-3)", width: 1.5, dash: "dash" },
            },
          ]
        : []),
    ];
  }, [hbond, salt]);
  return (
    <figure>
      <PlotlyFigure
        data={traces}
        layout={{
          xaxis: { title: { text: "frame" } },
          yaxis: { title: { text: "interactions per frame" } },
          margin: { l: 56, r: 12, t: 8, b: 40 },
        }}
        height={220}
        ariaLabel="the H-bond and salt-bridge per-frame timeline"
      />
      <figcaption className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
        {hbond.length} frames · solid = the H-bond timeline ·{" "}
        {salt !== null
          ? "dashed = the salt-bridge timeline"
          : "the salt-bridge timeline was not requested"}
      </figcaption>
    </figure>
  );
}

/**
 * MD-2's occupancy heatmap — the per-frame pair counts as a heatmap
 * over the frames (x) and the engine's own interaction families (y),
 * drawn ONLY from the matrix the backend answered; the all-zero map
 * renders too (the engine's own verdict, never an error).
 */
function PlifOccupancyFigure({
  counts,
  interactionOrder,
}: {
  counts: readonly (readonly number[])[];
  interactionOrder: readonly string[];
}) {
  const traces = useMemo<readonly PlotTrace[]>(() => {
    // z[y][x]: one row per interaction family, one column per frame
    const z = interactionOrder.map((_, fi) =>
      counts.map((row) => row[fi] ?? 0),
    );
    return [
      {
        type: "heatmap",
        z,
        x: counts.map((_, i) => i),
        y: [...interactionOrder],
        colorscale: "Viridis",
        hovertemplate:
          "frame %{x} · %{y}: %{z} pair(s)<extra></extra>",
        showscale: true,
        colorbar: { thickness: 10 },
      },
    ];
  }, [counts, interactionOrder]);
  return (
    <figure>
      <PlotlyFigure
        data={traces}
        layout={{
          xaxis: { title: { text: "frame" } },
          yaxis: { title: { text: "interaction family" } },
          margin: { l: 110, r: 12, t: 8, b: 40 },
        }}
        height={240}
        ariaLabel="the per-frame interaction-count heatmap"
      />
      <figcaption className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
        {counts.length} frames x {interactionOrder.length} families in the
        engine&apos;s own INTERACTION_ORDER · the cells are per-frame pair
        counts (a zero column is the honest no-interaction verdict)
      </figcaption>
    </figure>
  );
}

/**
 * MD-3's CV series figure — one trace per named CV over the engine's
 * own time axis, drawn ONLY from the series the backend answered.
 */
function CvSeriesFigure({
  time,
  names,
  series,
}: {
  time: readonly number[];
  names: readonly string[];
  series: readonly (readonly number[])[];
}) {
  const palette = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];
  const traces = useMemo<readonly PlotTrace[]>(
    () =>
      names.map((name, k) => ({
        type: "scatter",
        mode: "lines",
        name,
        x: [...time],
        y: series.map((row) => row[k] ?? 0),
        hovertemplate: `time: %{x:.4g}<br>${name}: %{y:.4g}<extra></extra>`,
        line: {
          color: palette[k % palette.length] ?? "var(--chart-1)",
          width: 2,
        },
      })),
    [time, names, series, palette],
  );
  if (names.length === 0 || time.length < 2) {
    return (
      <p className="text-xs text-[var(--color-muted-foreground)]">
        the CV series draw only from points that actually arrived — two
        time points is the honest minimum
      </p>
    );
  }
  return (
    <figure>
      <PlotlyFigure
        data={traces}
        layout={{
          xaxis: { title: { text: "time" } },
          yaxis: { title: { text: "collective variable" } },
          margin: { l: 56, r: 12, t: 8, b: 40 },
        }}
        height={240}
        ariaLabel="the collective-variable series over time"
      />
      <figcaption className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
        {names.length} CVs over {time.length} time points · the traces are
        the engine&apos;s own CVTable series
      </figcaption>
    </figure>
  );
}

/**
 * MD-4's dihedral histogram — the per-dihedral distribution over the
 * engine's own bin centers (bar traces, one per requested dihedral).
 */
function DihedralHistogramFigure({
  rows,
}: {
  rows: readonly {
    atoms: readonly number[];
    histogram: { bin_centers: readonly number[]; counts: readonly number[] };
  }[];
}) {
  const traces = useMemo<readonly PlotTrace[]>(
    () =>
      rows.map((row) => ({
        type: "bar",
        name: `dihedral ${row.atoms.join("-")}`,
        x: [...row.histogram.bin_centers],
        y: [...row.histogram.counts],
        customdata: row.histogram.counts.map((c) => [c]),
        hovertemplate: `deg: %{x:.1f}<br>frames: %{customdata[0]}<extra>${row.atoms.join("-")}</extra>`,
        opacity: 0.85,
        showlegend: rows.length > 1,
      })),
    [rows],
  );
  if (rows.length === 0) {
    return (
      <p className="text-xs text-[var(--color-muted-foreground)]">
        the histograms draw only from bins the backend actually counted
      </p>
    );
  }
  return (
    <figure>
      <PlotlyFigure
        data={traces}
        layout={{
          barmode: "overlay",
          xaxis: { title: { text: "dihedral angle (deg)" } },
          yaxis: { title: { text: "frames per bin" } },
          margin: { l: 56, r: 12, t: 8, b: 40 },
        }}
        height={220}
        ariaLabel="the dihedral-angle histograms"
      />
      <figcaption className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
        {rows.length} dihedral(s) · the bars are the engine&apos;s own
        [-180, 180] histograms over the frames
      </figcaption>
    </figure>
  );
}

/** One registered figure artifact's row + digest-verified download. */
function ArtifactRow({
  artifact,
  onDownload,
  digest,
}: {
  artifact: ArtifactView;
  onDownload: (artifact: ArtifactView) => void;
  digest: string | null;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--color-border)] p-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-[var(--color-foreground)]">
          {artifact.filename}
        </p>
        <p className="text-[11px] text-[var(--color-muted-foreground)]">
          {artifact.kind} · {artifact.content_type} ·{" "}
          {(artifact.size_bytes / 1024).toFixed(1)} KiB · sha256{" "}
          {artifact.sha256.slice(0, 16)}…
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => onDownload(artifact)}>
          Download
        </Button>
        {digest !== null ? (
          <span className="text-[11px] text-[var(--color-muted-foreground)]">
            {digest}
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** part27 Phase 5 (r455) — the Molecular Dynamics Analysis page's
 *  stage registry, mirroring the definitions.ts block verbatim: the
 *  seven §11.7 stages in the shipped order. The registry is the
 *  Phase-5 canonical the page trues INTO (the r442 note): the page's
 *  own "Execute"/"Inspect Results" headings follow the r443-renamed
 *  registry labels "Run Selected Analysis"/"Inspect" at this
 *  migration, the stage ids never renamed. */
const MD_STAGES: readonly WorkflowStageDef[] = [
  {
    id: "load-topology-trajectory",
    label: "Load Topology/Trajectory",
    description:
      "Bring the simulation's topology and trajectory pair in.",
  },
  {
    id: "validate",
    label: "Validate",
    description:
      "Check the topology/trajectory consistency before analysis.",
  },
  {
    id: "select-analysis",
    label: "Select Analysis",
    description:
      "Pick the documented trajectory analyses — RMSD/RMSF, geometry, the trajectory metrics.",
  },
  {
    id: "execute",
    label: "Run Selected Analysis",
    description:
      "Run the analysis as a real job with cancellation.",
  },
  {
    id: "inspect",
    label: "Inspect",
    description:
      "Read the analysis outputs — the numbers behind the trajectory's story.",
  },
  {
    id: "visualize",
    label: "Visualize",
    description:
      "The trajectory's own plots — the workflow-owned view of the analysis.",
  },
  {
    id: "export",
    label: "Export",
    description:
      "Write the analysis tables and figures to portable formats.",
  },
];

type MdStageId = "overview" | (typeof MD_STAGES)[number]["id"];

/** The global search's exact-section request (part27 Phase 5,
 *  r443; extended to this workspace at r455): { stageId, nonce }
 *  or null — the App forwards the routing pair for the
 *  shell-migrated workflows and the page consumes it once. */
export interface MdStageRequest {
  readonly stageId: string | null;
  readonly nonce: number;
}

export interface MDPageProps {
  /** The pending search request (null when none is pending). */
  readonly stageRequest?: MdStageRequest | null;
  /** Called exactly once per consumed request, so App can clear it. */
  readonly onStageRequestConsumed?: () => void;
}

export function MDPage({  stageRequest = null,
  onStageRequestConsumed,
}: MDPageProps) {
  // part27 Phase 5 (r455) — the shell stage state: "overview" is the
  // shell's own first stage; the seven §11.7 lanes follow in rail order.
  const [stage, setStage] = useState<MdStageId>("overview");

  // part27 Phase 5 (r455) — the global subsection search's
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
      requested !== null && MD_STAGES.some((s) => s.id === requested);
    setStage(known ? (requested as MdStageId) : "overview");
    onStageRequestConsumed?.();
  }, [stageRequest]);

  // stage 1: the trajectory source lanes (MD-5 adds the real-file lane:
  // the OPTIONAL MDAnalysis wheel decodes the upload server-side and
  // registers the parsed trajectory in the session store)
  const [sourceKey, setSourceKey] = useState<
    "synthetic" | "inline" | "file"
  >("synthetic");
  const [synFrames, setSynFrames] = useState("80");
  const [synSeed, setSynSeed] = useState("7");
  const [synResidues, setSynResidues] = useState("12");
  const [synNoise, setSynNoise] = useState("0.25");
  const [synDrift, setSynDrift] = useState("0.05");
  const [synFlexible, setSynFlexible] = useState("");
  const [coordsText, setCoordsText] = useState(SAMPLE_COORDS);
  const [coordsMasses, setCoordsMasses] = useState("");
  const [xvgText, setXvgText] = useState(SAMPLE_XVG);
  const [xvgWindow, setXvgWindow] = useState("3");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadedShape, setLoadedShape] = useState<string | null>(null);
  // MD-5: the real-trajectory upload lane (stage one's file chip) — the
  // multipart pair (a multi-model .pdb alone; an .xtc/.dcd/.trr needs
  // its topology file) and the session record the answer registers
  const [topologyFile, setTopologyFile] = useState<File | null>(null);
  const [trajectoryFile, setTrajectoryFile] = useState<File | null>(null);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [loadResult, setLoadResult] = useState<TrajectoryLoadResponse | null>(
    null,
  );
  // hoisted above the upload handler (the react-compiler's
  // access-before-declaration finding: the handler resets the metric
  // bundle too)
  const [bundle, setBundle] = useState<MetricBundleView | null>(null);

  const handleUploadTrajectory = useCallback(async () => {
    if (topologyFile === null && trajectoryFile === null) {
      setLoadError(
        "choose a trajectory file first (a multi-model .pdb, or a topology + trajectory pair)",
      );
      return;
    }
    setUploadBusy(true);
    setLoadError(null);
    setLoadResult(null);
    setBundle(null);
    try {
      const response = await mdApi.loadTrajectory({
        topology: topologyFile,
        trajectory: trajectoryFile,
      });
      setLoadResult(response);
      setLoadedShape(
        `${response.meta.n_frames} frame(s) x ${response.meta.n_atoms} atoms ` +
        `from ${response.meta.topology}` +
        (response.meta.trajectory ? ` + ${response.meta.trajectory}` : ""),
      );
    } catch (error) {
      setLoadError(describeError(error));
    } finally {
      setUploadBusy(false);
    }
  }, [topologyFile, trajectoryFile]);

  // stage 2: the validated stack (the page's working trajectory)
  const [coordsStack, setCoordsStack] = useState<
    readonly (readonly Atom[])[] | null
  >(null);
  const [coordsMassesValue, setCoordsMassesValue] = useState<
    readonly number[] | null
  >(null);

  // stage 2 — the Phase Eighteen 3D playback lane (Three.js): the
  // validated stack rendered frame by frame; the inline stack
  // carries positions only, so every atom renders honestly uniform
  // (never a guessed element) and the frames render only the
  // coordinates that actually arrived
  const trajectory3d = useMemo(() => {
    if (coordsStack === null || coordsStack.length === 0) {
      return null;
    }
    const firstFrame = coordsStack[0]!;
    const atoms: Molecule3DAtom[] = firstFrame.map((position) => ({
      element: UNIFORM_COORDINATE_ELEMENT,
      x: position[0],
      y: position[1],
      z: position[2],
      label: null,
    }));
    const displayAtoms = firstFrame.map((position, index) => ({
      index,
      atomType: UNIFORM_COORDINATE_ELEMENT,
      element: UNIFORM_COORDINATE_ELEMENT,
      x: position[0],
      y: position[1],
      z: position[2],
      serial: index + 1,
      name: null,
      residue: null,
    }));
    const bonds = inferDisplayBonds(displayAtoms);
    const frames: readonly (readonly [number, number, number])[][] =
      coordsStack.map((frame) =>
        frame.map((position) => [position[0], position[1], position[2]] as const),
      );
    return { atoms, bonds, frames };
  }, [coordsStack]);

  // stage 3: the backend's own catalog
  const [catalog, setCatalog] = useState<MdCatalogResponse | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [analysisKey, setAnalysisKey] = useState<AnalysisKey>(
    "trajectory-metrics",
  );

  // stage 4: the executed lanes (the bundle declaration hoisted above
  // the upload handler that resets it)
  const [busy, setBusy] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [xvgResult, setXvgResult] = useState<XvgResponse | null>(null);
  const [enmResult, setEnmResult] = useState<EnmResponse | null>(null);
  const [pcaResult, setPcaResult] = useState<PcaResponse | null>(null);

  // stage 3 — MD-1: the H-bond / salt-bridge timeline lane's
  // selections (the two timeline checkboxes, the donor-pair paste
  // lane, the acceptor / charged-atom index lists, and the engine's
  // own three cutoffs pre-filled at its defaults) + the answer
  const [hbondChecked, setHbondChecked] = useState(true);
  const [saltChecked, setSaltChecked] = useState(true);
  const [hbondDonorsText, setHbondDonorsText] = useState("0:1, 3:4");
  const [hbondAcceptorsText, setHbondAcceptorsText] = useState("2, 5");
  const [saltPositiveText, setSaltPositiveText] = useState("6");
  const [saltNegativeText, setSaltNegativeText] = useState("7");
  const [hbondDistanceText, setHbondDistanceText] = useState(
    String(HBOND_DISTANCE_CUTOFF),
  );
  const [hbondAngleText, setHbondAngleText] = useState(
    String(HBOND_ANGLE_CUTOFF),
  );
  const [saltCutoffText, setSaltCutoffText] = useState(
    String(SALT_BRIDGE_CUTOFF),
  );
  const [hbondResult, setHbondResult] = useState<HbondResponse | null>(null);

  // stage 3 — MD-2: the PLIF lane's typed selections (the
  // `index:TYPE` paste lanes over the engine's own ProLIF vocabulary)
  // + the answer
  const [plifLigandText, setPlifLigandText] = useState(
    "0:HBD, 1:PI, 2:POS, 3:HYD",
  );
  const [plifProteinText, setPlifProteinText] = useState(
    "0:HBA, 1:PI, 2:NEG, 3:HYD",
  );
  const [plifResult, setPlifResult] = useState<PlifResponse | null>(null);

  // stage 3 — MD-3: the CV lane's declaration source (the PLUMED
  // paste, 1-based, vs the structured JSON specs, 0-based) + the
  // answer
  const [cvMode, setCvMode] = useState<"plumed" | "structured">("plumed");
  const [cvDefinitionsText, setCvDefinitionsText] = useState(
    "d: DISTANCE ATOMS=1,2\nrg: GYRATION ATOMS=1-4",
  );
  const [cvSpecsText, setCvSpecsText] = useState(
    '[\n  {"name": "d", "action": "DISTANCE", "atoms": [0, 1]},\n  {"name": "rg", "action": "GYRATION", "atoms": [0, 1, 2, 3]}\n]',
  );
  const [cvResult, setCvResult] = useState<CvResponse | null>(null);

  // stage 3 — MD-4: the analyze/study include selections (the two
  // structure lanes ride the SAME trajectory the metrics lane reads)
  const [rdfChecked, setRdfChecked] = useState(false);
  const [dihedralsChecked, setDihedralsChecked] = useState(false);
  const [rdfAText, setRdfAText] = useState("0, 1, 2");
  const [rdfBText, setRdfBText] = useState("3, 4, 5");
  const [rdfRMaxText, setRdfRMaxText] = useState("10");
  const [rdfBinsText, setRdfBinsText] = useState("50");
  const [dihedralsText, setDihedralsText] = useState("0, 1, 2, 3");
  const [dihedralBinsText, setDihedralBinsText] = useState("36");

  const [enmCoordsText, setEnmCoordsText] = useState(SAMPLE_ENM_COORDS);
  const [enmCutoff, setEnmCutoff] = useState("13");
  const [enmGamma, setEnmGamma] = useState("1");
  const [pcaComponents, setPcaComponents] = useState("2");
  const [studyMode, setStudyMode] = useState<"job" | "sync">("job");
  const [studyTitle, setStudyTitle] = useState("MD study");
  const [studyJobId, setStudyJobId] = useState<string | null>(null);
  // R433 (part26 Phase 2 / R11): the managed run's liveness guard —
  // the Execute button stays disabled while the tracked job occupies
  // the lane (busy covers only the local submission fetch); a terminal
  // state re-enables a valid new run immediately
  const { runActive: studyRunActive } = useActiveManagedRun(
    studyMode === "job" ? studyJobId : null,
  );
  const [studyBody, setStudyBody] = useState<StudyBodyView | null>(null);
  const [studyProgress, setStudyProgress] = useState<
    readonly JobProgressPayload[]
  >([]);

  // stage 6: the md-series figure lane
  const [figureBusy, setFigureBusy] = useState(false);
  const [figureError, setFigureError] = useState<string | null>(null);
  const [mdSeries, setMdSeries] = useState<MdSeriesFigureResponse | null>(null);
  const [figureDigests, setFigureDigests] = useState<
    Record<string, string | null>
  >({});

  // stage 7: the export lane
  const [exportFormat, setExportFormat] = useState<ExportFormat>("csv");
  const [exportBusy, setExportBusy] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportArtifact, setExportArtifact] = useState<ArtifactView | null>(null);
  const [exportDigest, setExportDigest] = useState<string | null>(null);

  // stage 3: the catalog fetch (once, honestly)
  useEffect(() => {
    let cancelled = false;
    mdApi
      .catalog()
      .then((response) => {
        if (!cancelled) {
          setCatalog(response);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setCatalogError(describeError(error));
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // stage 1→2: the load + validate lane
  const handleLoad = useCallback(() => {
    setLoadError(null);
    setLoadedShape(null);
    setCoordsStack(null);
    setCoordsMassesValue(null);
    try {
      if (sourceKey === "inline") {
        const stack = parseCoordsStack(coordsText, "the inline stack");
        const masses = coordsMasses.trim() === ""
          ? null
          : coordsMasses
              .split(/[\s,]+/)
              .filter((cell) => cell !== "")
              .map((cell, i) => {
                const v = Number(cell);
                if (!Number.isFinite(v)) {
                  throw new Error(
                    `the masses row ${i + 1}: "${cell}" is not a finite number`,
                  );
                }
                return v;
              });
        assertCoordsBounds("the inline stack", stack, masses);
        setCoordsStack(stack);
        setCoordsMassesValue(masses);
        const nAtoms = stack[0]?.length ?? 0;
        setLoadedShape(
          `${stack.length} frames × ${nAtoms} atoms × 3 coordinates${
            masses === null ? "" : ` · ${masses.length} masses`
          }`,
        );
      } else {
        const nFrames = Number(synFrames);
        const seed = Number(synSeed);
        const nResidues = Number(synResidues);
        const noise = Number(synNoise);
        const drift = Number(synDrift);
        if (![nFrames, seed, nResidues, noise, drift].every((v) => Number.isFinite(v))) {
          throw new Error(
            "the synthetic parameters must all be finite numbers",
          );
        }
        const flexible = synFlexible.trim() === ""
          ? null
          : synFlexible
              .split(/[\s,]+/)
              .filter((cell) => cell !== "")
              .map((cell, i) => {
                const v = Number(cell);
                if (!Number.isFinite(v)) {
                  throw new Error(
                    `flexible_residues entry ${i + 1}: "${cell}" is not a finite number`,
                  );
                }
                return v;
              });
        assertSyntheticBounds(
          "the synthetic trajectory",
          nFrames,
          nResidues,
          flexible,
        );
        setLoadedShape(
          `the seeded demo trajectory — ${nFrames} frames over ${nResidues} residues (flexible: ${
            flexible === null ? "none" : flexible.join(", ")
          })`,
        );
      }
    } catch (error) {
      setLoadError(describeError(error));
    }
  }, [
    sourceKey,
    coordsText,
    coordsMasses,
    synFrames,
    synSeed,
    synResidues,
    synNoise,
    synDrift,
    synFlexible,
  ]);

  // a plain handler (the react-compiler's memoization-preservation
  // advisory: the setter-only body needs no hand memo)
  const clearRunResults = () => {
    setBundle(null);
    setXvgResult(null);
    setEnmResult(null);
    setPcaResult(null);
    setHbondResult(null);
    setPlifResult(null);
    setCvResult(null);
    setStudyJobId(null);
    setStudyBody(null);
    setStudyProgress([]);
    setRunError(null);
    setMdSeries(null);
    setFigureDigests({});
  };

  // stage 4: the executed lane's result relay for the study job
  const handleStudyResult = useCallback((result: unknown) => {
    try {
      setStudyBody(parseStudyBody(result, "study job result"));
    } catch (error) {
      setRunError(describeError(error));
    }
  }, []);

  // the study job's live telemetry: the per-stage job.progress
  // envelopes (progress-only — the body comes from the REST relay)
  useEffect(() => {
    if (studyJobId === null) {
      return;
    }
    const stream = getEventStream();
    const unsubscribe = stream.subscribe((envelope) => {
      if (envelope.job_id !== studyJobId) {
        return;
      }
      if (envelope.event_type === "job.progress") {
        try {
          const payload = parseJobProgressPayload(
            envelope.payload,
            "job.progress",
          );
          setStudyProgress((prev) => [...prev, payload]);
        } catch (error) {
          setRunError(describeError(error));
        }
      }
    });
    return unsubscribe;
  }, [studyJobId]);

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
      const url = URL.createObjectURL(download.blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = download.filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      return status;
    },
    [],
  );

  // stage 3 — MD-1: the demo fixture button fills the inline lane (the
  // page's own stage-one source) with the roadmap's fail-first
  // fixture and the lane's own selections in one click; any previously
  // validated stack is cleared so the run reads THIS fixture's text
  // (the execute lane parses the paste area itself, like the ENM lane)
  const loadHbondDemoFixture = useCallback(() => {
    setSourceKey("inline");
    setCoordsText(hbondDemoFixtureText());
    setCoordsStack(null);
    setCoordsMassesValue(null);
    setLoadedShape(null);
    setAnalysisKey("hbond");
    setHbondChecked(true);
    setSaltChecked(true);
    setHbondDonorsText("0:1, 3:4");
    setHbondAcceptorsText("2, 5");
    setSaltPositiveText("6");
    setSaltNegativeText("7");
    setHbondDistanceText(String(HBOND_DISTANCE_CUTOFF));
    setHbondAngleText(String(HBOND_ANGLE_CUTOFF));
    setSaltCutoffText(String(SALT_BRIDGE_CUTOFF));
  }, []);

  // stage 3 — MD-2: the demo fixture button fills the inline lane with
  // the roadmap's fail-first PLIF fixture (the persistent H-bond + the
  // aromatic stack + the ionic pair + the far control) and the lane's
  // own typed selections in one click
  const loadPlifDemoFixture = useCallback(() => {
    setSourceKey("inline");
    setCoordsText(plifDemoFixtureText());
    setCoordsStack(null);
    setCoordsMassesValue(null);
    setLoadedShape(null);
    setAnalysisKey("plif");
    setPlifLigandText("0:HBD, 1:PI, 4:POS, 6:HYD");
    setPlifProteinText("2:HBA, 3:PI, 5:NEG, 7:HYD");
  }, []);

  // stage 3 — MD-3: the demo fixture button fills the inline lane with
  // a small deterministic stack and the two-CV PLUMED demo (a distance
  // + a radius of gyration over the same atoms)
  const loadCvDemoFixture = useCallback(() => {
    setSourceKey("inline");
    setCoordsText(SAMPLE_COORDS);
    setCoordsStack(null);
    setCoordsMassesValue(null);
    setLoadedShape(null);
    setAnalysisKey("cv");
    setCvMode("plumed");
    setCvDefinitionsText("d: DISTANCE ATOMS=1,2\nrg: GYRATION ATOMS=1-3");
    setCvSpecsText(
      '[\n  {"name": "d", "action": "DISTANCE", "atoms": [0, 1]},\n  {"name": "rg", "action": "GYRATION", "atoms": [0, 1, 2]}\n]',
    );
  }, []);

  // stage 4: the execute lane
  const handleExecute = useCallback(async () => {
    clearRunResults();
    setBusy(true);
    // the shared source resolver for the MD-2/MD-3 lanes: the SAME
    // stage-one rule the hbond lane rides (the inline stack the stage
    // loaded — the validated stack if present, else the paste area —
    // or the seeded synthetic knobs)
    const resolvePlifSource = () => {
      if (sourceKey === "file") {
        // MD-5: the file lane re-analyzes the SESSION trajectory (the
        // server-side store) — no coords, no synthetic knobs
        if (loadResult === null) {
          throw new Error(
            "upload and load a trajectory file first (stage one)",
          );
        }
        return {
          coords: null,
          knobs: null,
          sessionId: loadResult.trajectory_id,
        } as {
          coords: readonly (readonly Atom[])[] | null;
          knobs: {
            nFrames: number;
            seed: number;
            nResidues: number;
            noise: number;
            driftRadians: number;
            flexibleResidues: readonly number[] | null;
          } | null;
          sessionId: string;
        };
      }
      if (sourceKey === "inline") {
        const coords = coordsStack ?? parseCoordsStack(coordsText, "the inline stack");
        assertCoordsBounds(analysisKey, coords, null);
        return {
          coords,
          knobs: null as {
            nFrames: number;
            seed: number;
            nResidues: number;
            noise: number;
            driftRadians: number;
            flexibleResidues: readonly number[] | null;
          } | null,
          sessionId: undefined as string | undefined,
        };
      }
      const nFrames = Number(synFrames);
      const seed = Number(synSeed);
      const nResidues = Number(synResidues);
      const noise = Number(synNoise);
      const drift = Number(synDrift);
      if (![nFrames, seed, nResidues, noise, drift].every(Number.isFinite)) {
        throw new Error("the synthetic parameters must all be finite numbers");
      }
      const flexible =
        synFlexible.trim() === ""
          ? null
          : synFlexible
              .split(/[\s,]+/)
              .filter((cell) => cell !== "")
              .map(Number);
      assertSyntheticBounds("synthetic", nFrames, nResidues, flexible);
      return {
        coords: null,
        knobs: {
          nFrames,
          seed,
          nResidues,
          noise,
          driftRadians: drift,
          flexibleResidues: flexible,
        },
        sessionId: undefined as string | undefined,
      };
    };
    try {
      if (analysisKey === "trajectory-metrics") {
        if (sourceKey === "file") {
          // MD-5: the file lane's metrics ride the load answer itself
          // (the upload in stage one already ran the REAL bundle) — the
          // run re-presents the stored response, never a re-upload
          if (loadResult === null) {
            throw new Error(
              "upload and load a trajectory file first (stage one)",
            );
          }
          setBundle({
            source: "file",
            n_frames: loadResult.n_frames,
            n_atoms: loadResult.n_atoms,
            rmsd: loadResult.rmsd,
            rmsf: loadResult.rmsf,
            radius_of_gyration: loadResult.radius_of_gyration,
            native_contact_fraction: loadResult.native_contact_fraction,
            contact_map: loadResult.contact_map,
            pca: loadResult.pca,
            rdf: null,
            dihedrals: null,
          });
        } else if (sourceKey === "inline") {
          if (coordsStack === null) {
            throw new Error(
              "load and validate the inline stack first (stage two)",
            );
          }
          assertCoordsBounds("analyze", coordsStack, coordsMassesValue);
          const structure = parseStructureSelections({
            rdfChecked,
            dihedralsChecked,
            rdfAText,
            rdfBText,
            rdfRMaxText,
            rdfBinsText,
            dihedralsText,
            dihedralBinsText,
          });
          setBundle(
            await mdApi.analyze({
              coords: coordsStack,
              masses: coordsMassesValue,
              ...structure,
            }),
          );
        } else {
          const nFrames = Number(synFrames);
          const seed = Number(synSeed);
          const nResidues = Number(synResidues);
          const noise = Number(synNoise);
          const drift = Number(synDrift);
          const flexible =
            synFlexible.trim() === ""
              ? null
              : synFlexible
                  .split(/[\s,]+/)
                  .filter((cell) => cell !== "")
                  .map(Number);
          assertSyntheticBounds("synthetic", nFrames, nResidues, flexible);
          setBundle(
            await mdApi.synthetic({
              nFrames,
              seed,
              nResidues,
              noise,
              driftRadians: drift,
              flexibleResidues: flexible,
            }),
          );
        }
      } else if (analysisKey === "xvg-stats") {
        assertXvgBounds("xvg", xvgText, Number(xvgWindow));
        setXvgResult(
          await mdApi.xvg({
            text: xvgText,
            movingAverageWindow: Number(xvgWindow),
          }),
        );
      } else if (analysisKey === "enm") {
        const coords = parseAtomList(enmCoordsText, "the ENM coordinate set");
        const cutoff = Number(enmCutoff);
        const gamma = Number(enmGamma);
        if (!Number.isFinite(cutoff) || !Number.isFinite(gamma)) {
          throw new Error("cutoff and gamma must be finite numbers");
        }
        assertEnmBounds("enm", coords);
        setEnmResult(await mdApi.enm({ coords, cutoff, gamma }));
      } else if (analysisKey === "pca") {
        if (coordsStack === null) {
          throw new Error(
            "load and validate the inline stack first (stage two — the PCA lane takes the inline stack)",
          );
        }
        const components = Number(pcaComponents);
        if (!Number.isInteger(components)) {
          throw new Error("n_components must be an integer");
        }
        assertPcaBounds("pca", coordsStack, components);
        setPcaResult(
          await mdApi.pca({
            coords: coordsStack,
            nComponents: components,
          }),
        );
      } else if (analysisKey === "hbond") {
        // the MD-1 interaction lane over the SAME source stage one
        // loaded (the seeded knobs or the inline stack)
        if (!hbondChecked && !saltChecked) {
          throw new Error(
            "the hbond lane needs at least one of the H-bond or salt-bridge timelines checked",
          );
        }
        const donors = hbondChecked
          ? parseDonorPairs(hbondDonorsText, "the donor pairs")
          : [];
        const acceptors = hbondChecked
          ? parseIndexList(hbondAcceptorsText, "the acceptor indices")
          : [];
        const positive = saltChecked
          ? parseIndexList(
              saltPositiveText,
              "the positive charged-atom indices",
            )
          : null;
        const negative = saltChecked
          ? parseIndexList(
              saltNegativeText,
              "the negative charged-atom indices",
            )
          : null;
        const distanceCutoff = Number(hbondDistanceText);
        const angleCutoff = Number(hbondAngleText);
        const saltCutoff = Number(saltCutoffText);
        if (
          ![distanceCutoff, angleCutoff, saltCutoff].every((v) =>
            Number.isFinite(v),
          )
        ) {
          throw new Error("the hbond cutoffs must all be finite numbers");
        }
        let coords: readonly (readonly Atom[])[] | null = null;
        let knobs: {
          nFrames: number;
          seed: number;
          nResidues: number;
          noise: number;
          driftRadians: number;
          flexibleResidues: readonly number[] | null;
        } | null = null;
        if (sourceKey === "file") {
          if (loadResult === null) {
            throw new Error(
              "upload and load a trajectory file first (stage one)",
            );
          }
        } else if (sourceKey === "inline") {
          coords = coordsStack ?? parseCoordsStack(coordsText, "the inline stack");
          assertCoordsBounds("hbond", coords, null);
        } else {
          const nFrames = Number(synFrames);
          const seed = Number(synSeed);
          const nResidues = Number(synResidues);
          const noise = Number(synNoise);
          const drift = Number(synDrift);
          if (
            ![nFrames, seed, nResidues, noise, drift].every((v) =>
              Number.isFinite(v),
            )
          ) {
            throw new Error("the synthetic parameters must all be finite numbers");
          }
          const flexible =
            synFlexible.trim() === ""
              ? null
              : synFlexible
                  .split(/[\s,]+/)
                  .filter((cell) => cell !== "")
                  .map(Number);
          assertSyntheticBounds("synthetic", nFrames, nResidues, flexible);
          knobs = {
            nFrames,
            seed,
            nResidues,
            noise,
            driftRadians: drift,
            flexibleResidues: flexible,
          };
        }
        setHbondResult(
          await mdApi.hbond({
            source: sourceKey === "file" ? "session" : sourceKey,
            trajectoryId:
              sourceKey === "file" ? loadResult?.trajectory_id : undefined,
            coords,
            donors,
            acceptors,
            positive,
            negative,
            distanceCutoff,
            angleCutoff,
            saltBridgeCutoff: saltCutoff,
            ...(knobs ?? {}),
          }),
        );
      } else if (analysisKey === "plif") {
        // the MD-2 lane — the same source stage one loaded, sliced by
        // the typed selections (the engine's own ProLIF geometry runs
        // per frame)
        const ligand = parseTypedSelections(
          plifLigandText,
          "the ligand typed selection",
        );
        const protein = parseTypedSelections(
          plifProteinText,
          "the protein typed selection",
        );
        const ligandIdx = ligand.map((row) => row.index);
        const proteinIdx = protein.map((row) => row.index);
        if (
          ligandIdx.some((i) => proteinIdx.includes(i))
        ) {
          throw new Error(
            "the ligand and protein selections must be disjoint — an atom is one or the other, never both",
          );
        }
        const source = resolvePlifSource();
        setPlifResult(
          await mdApi.plif({
            source: sourceKey === "file" ? "session" : sourceKey,
            trajectoryId: source.sessionId,
            coords: source.coords,
            ligand,
            protein,
            ...(source.knobs ?? {}),
          }),
        );
      } else if (analysisKey === "cv") {
        // the MD-3 lane — the same source stage one loaded, with the
        // CV declarations EITHER as the PLUMED paste (1-based) or the
        // structured specs (0-based)
        const definitions = cvMode === "plumed" ? cvDefinitionsText : null;
        const specs =
          cvMode === "structured" ? parseCvSpecs(cvSpecsText) : null;
        const source = resolvePlifSource();
        setCvResult(
          await mdApi.cv({
            source: sourceKey === "file" ? "session" : sourceKey,
            trajectoryId: source.sessionId,
            coords: source.coords,
            definitions,
            specs,
            ...(source.knobs ?? {}),
          }),
        );
      } else {
        // the study lane (job default / sync)
        const nFrames = Number(synFrames);
        const seed = Number(synSeed);
        const nResidues = Number(synResidues);
        const noise = Number(synNoise);
        const drift = Number(synDrift);
        if (
          ![nFrames, seed, nResidues, noise, drift].every((v) =>
            Number.isFinite(v),
          )
        ) {
          throw new Error("the study parameters must all be finite numbers");
        }
        if (!Number.isInteger(nFrames) || nFrames < 2) {
          throw new Error("the study lane needs n_frames >= 2");
        }
        if (!Number.isInteger(nResidues) || nResidues < 1 || nResidues > 60) {
          throw new Error(
            "the study lane's n_residues must be an integer in 1…60 (the route's own cap)",
          );
        }
        const structure = parseStructureSelections({
          rdfChecked,
          dihedralsChecked,
          rdfAText,
          rdfBText,
          rdfRMaxText,
          rdfBinsText,
          dihedralsText,
          dihedralBinsText,
        });
        const response = await mdApi.study({
          nFrames,
          seed,
          nResidues,
          noise,
          driftRadians: drift,
          title: studyTitle,
          mode: studyMode,
          ...structure,
        });
        if (response.mode === "sync") {
          setStudyBody(response);
        } else {
          setStudyJobId(response.job.job_id);
        }
      }
    } catch (error) {
      setRunError(describeError(error));
    } finally {
      setBusy(false);
    }
  }, [
    analysisKey,
    clearRunResults,
    coordsMassesValue,
    coordsStack,
    coordsText,
    enmCoordsText,
    enmCutoff,
    enmGamma,
    hbondAcceptorsText,
    hbondAngleText,
    hbondChecked,
    hbondDistanceText,
    hbondDonorsText,
    pcaComponents,
    cvDefinitionsText,
    cvMode,
    cvSpecsText,
    dihedralBinsText,
    dihedralsChecked,
    dihedralsText,
    plifLigandText,
    plifProteinText,
    rdfAText,
    rdfBText,
    rdfBinsText,
    rdfChecked,
    rdfRMaxText,
    saltCutoffText,
    saltChecked,
    saltNegativeText,
    saltPositiveText,
    sourceKey,
    studyMode,
    studyTitle,
    synDrift,
    synFlexible,
    synFrames,
    synNoise,
    synResidues,
    synSeed,
    xvgText,
    xvgWindow,
  ]);

  // stage 6: the md-series figure lane (the pasted .xvg text)
  const handleFigure = useCallback(async () => {
    setFigureBusy(true);
    setFigureError(null);
    setMdSeries(null);
    setFigureDigests({});
    try {
      assertXvgBounds("md-series", xvgText, 3);
      const response = await mdApi.mdSeries({
        series: { rmsd: xvgText },
        title: "MD series — RMSD",
        xLabel: "Time (ps)",
        yLabel: "RMSD (nm)",
        format: "PNG",
      });
      setMdSeries(response);
    } catch (error) {
      setFigureError(describeError(error));
    } finally {
      setFigureBusy(false);
    }
  }, [xvgText]);

  const handleFigureDownload = useCallback(
    async (artifact: ArtifactView) => {
      try {
        const digest = await verifiedDownload(artifact);
        setFigureDigests((prev) => ({
          ...prev,
          [artifact.artifact_id]: digest,
        }));
      } catch (error) {
        setFigureError(describeError(error));
      }
    },
    [verifiedDownload],
  );

  const handleStudyArtifactDownload = useCallback(
    async (artifact: ArtifactView) => {
      try {
        const digest = await verifiedDownload(artifact);
        setFigureDigests((prev) => ({
          ...prev,
          [artifact.artifact_id]: digest,
        }));
      } catch (error) {
        setRunError(describeError(error));
      }
    },
    [verifiedDownload],
  );

  // stage 7: the rows the export carries
  const exportRows = useMemo((): readonly Record<string, unknown>[] => {
    if (bundle !== null) {
      return bundle.rmsd.map((rmsd, i) => ({
        frame: i,
        rmsd,
        radius_of_gyration: bundle.radius_of_gyration[i] ?? null,
        native_contact_fraction: bundle.native_contact_fraction[i] ?? null,
      }));
    }
    if (xvgResult !== null) {
      return xvgResult.values.map((value, i) => ({
        point: i,
        time: xvgResult.time[i] ?? null,
        value,
        moving_average: xvgResult.moving_average?.[i] ?? null,
      }));
    }
    if (enmResult !== null) {
      return enmResult.fluctuations.map((value, i) => ({
        atom: i,
        fluctuation: value,
      }));
    }
    if (pcaResult !== null) {
      return pcaResult.projections.map((row, i) => {
        const record: Record<string, unknown> = { frame: i };
        row.forEach((v, c) => {
          record[`pc${c + 1}`] = v;
        });
        return record;
      });
    }
    if (hbondResult !== null) {
      return hbondResult.hbond.timeline.map((count, i) => ({
        frame: i,
        hbonds: count,
        salt_bridges: hbondResult.salt_bridges?.timeline[i] ?? null,
      }));
    }
    return [];
  }, [bundle, xvgResult, enmResult, pcaResult, hbondResult]);

  const handleExport = useCallback(async () => {
    setExportBusy(true);
    setExportError(null);
    setExportArtifact(null);
    setExportDigest(null);
    try {
      if (exportRows.length === 0) {
        throw new Error(
          "run an analysis first — the export carries the rows the backend actually computed",
        );
      }
      if (exportRows.length > TABLE_EXPORT_MAX_ROWS) {
        throw new Error(
          `the export carries ${exportRows.length} rows; the backend's own cap is ${TABLE_EXPORT_MAX_ROWS}`,
        );
      }
      const artifact = await mdApi.exportTable({
        rows: exportRows,
        format: exportFormat,
        filename: "md-analysis",
      });
      setExportArtifact(artifact);
      setExportDigest(await verifiedDownload(artifact));
    } catch (error) {
      setExportError(describeError(error));
    } finally {
      setExportBusy(false);
    }
  }, [exportRows, exportFormat, verifiedDownload]);

  // -- the render ------------------------------------------------------

  // the per-frame preview (bounded — a preview, never the payload)
  const previewRows = useMemo(
    () => exportRows.slice(0, PREVIEW_ROWS),
    [exportRows],
  );

  const rmsdCurve = useMemo(
    () =>
      bundle === null
        ? null
        : bundle.rmsd.map((v, i) => ({ x: i, y: v })),
    [bundle],
  );
  const rgCurve = useMemo(
    () =>
      bundle === null
        ? null
        : bundle.radius_of_gyration.map((v, i) => ({ x: i, y: v })),
    [bundle],
  );
  const qCurve = useMemo(
    () =>
      bundle === null
        ? null
        : bundle.native_contact_fraction.map((v, i) => ({ x: i, y: v })),
    [bundle],
  );
  // part23 §5.2 — the bundle's own rmsf series as a real curve (the
  // engine's rmsf is PER-ATOM — one entry per trajectory atom, the
  // synthetic lane's N/CA/C per residue — so the x identity is the
  // atom index, honestly labelled, never a residue guess)
  const rmsfCurve = useMemo(
    () =>
      bundle === null
        ? null
        : bundle.rmsf.map((v, i) => ({ x: i, y: v })),
    [bundle],
  );
  // part23 §5.2 — the ANM lane's own fluctuation series as a real
  // curve (per-atom, the engine's own anm_fluctuations verdict)
  const anmCurve = useMemo(
    () =>
      enmResult === null
        ? null
        : enmResult.fluctuations.map((v, i) => ({ x: i, y: v })),
    [enmResult],
  );
  const xvgCurve = useMemo(
    () =>
      xvgResult === null
        ? null
        : xvgResult.values.map((v, i) => ({
            x: xvgResult.time[i] ?? i,
            y: v,
          })),
    [xvgResult],
  );
  const xvgSmoothedCurve = useMemo(
    () =>
      xvgResult === null || xvgResult.moving_average === null
        ? null
        : xvgResult.moving_average.map((v, i) => ({
            x: xvgResult.time[i] ?? i,
            y: v,
          })),
    [xvgResult],
  );

  return (
    <WorkflowShell
      workflowId="molecular-dynamics"
      title="Molecular Dynamics Analysis"
      purpose="Load Topology/Trajectory → Validate → Select Analysis → Run Selected Analysis → Inspect → Visualize → Export. Trajectory analysis, distinct from simulation."
      boundaryNotice="Every analysis inherits the source simulation's force field and sampling — an analysis cannot rescue a trajectory that never sampled the state you care about: validate the topology/trajectory pair first, and never treat these outputs as clinical or regulatory evidence."
      stages={MD_STAGES}
      activeStage={stage}
      onStageChange={(id) => setStage(id as MdStageId)}
      overviewExtra={
        <div className="space-y-4">
          {/* part16 §8 (Phase 5): the workspace's demo-data entry point
              (the lysozyme receptor structure + the ligand files the
              analysis lanes inspect; content copies to the paste lanes) */}
          <DemoDataSection workflow="molecular-dynamics" />
          {/* the §11.7 orientation lane — the page's own honesty
              statement, its arrow chain trued to the registry labels at
              the r455 migration (the shell owns the h1 + purpose; this
              statement stays caller-owned) */}
          <div className="max-w-3xl">
            <p className="mt-1 text-sm leading-relaxed text-[var(--color-muted-foreground)]">
              Load Topology/Trajectory → Validate → Select Analysis → Run
              Selected Analysis → Inspect → Visualize → Export — trajectory
              ANALYSIS over the REAL MD backend: RMSD/RMSF/Rg, native
              contacts, PCA, `.xvg` series and ANM fluctuations. This
              workspace analyzes trajectories; it does not run simulations —
              no MD engine is bundled or launched.
            </p>
          </div>
        </div>
      }
    >

      {/* stage 1: Load Topology/Trajectory */}
      {stage === "load-topology-trajectory" && (
        <>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Trajectory source</CardTitle>
            <CardDescription>
              One trajectory source feeds every analysis lane below —
              pick the seeded demo to explore, an inline stack or
              `.xvg` paste for exact control, or a real trajectory
              file (MD-5). POST /api/v1/md/synthetic reads the seeded
              demo trajectory; POST /api/v1/md/analyze reads the inline
              `frames x atoms x 3` stack (one x/y/z triple per line, a
              blank line between frames); POST /api/v1/md/xvg reads
              the pasted `.xvg` text — the backend&apos;s own parsers
              stay the authority.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {(["synthetic", "inline", "file"] as const).map((key) => (
                <Button
                  key={key}
                  size="sm"
                  variant={sourceKey === key ? "default" : "outline"}
                  onClick={() => setSourceKey(key)}
                >
                  {key === "synthetic"
                    ? "Seeded demo trajectory"
                    : key === "inline"
                      ? "Inline coordinate stack"
                      : "Trajectory file (MD-5)"}
                </Button>
              ))}
            </div>
            {sourceKey === "synthetic" ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {/* part23 Stage D §6.3 — the numeric generator options ride
                    the shared suggested-value input: the bounds mirror the
                    route's own md.py fields (SyntheticRequest / study body),
                    the suggestions the engine's own defaults. The seed stays
                    a plain integer paste (any seed is equally reproducible —
                    no scientific starting point exists to suggest) and the
                    flexible-loop selection stays an index list. */}
                <SuggestedValueInput
                  label="Frames"
                  explanation="Conformers the seeded generator emits — an alpha-helix with a flexible loop, per-frame drift, thermal noise."
                  value={numericFieldValue(synFrames)}
                  onChange={numericFieldChange(setSynFrames)}
                  suggestions={[80, 200, 1000]}
                  min={1}
                  max={2000}
                  integer
                  defaultValue={80}
                />
                <label className="text-xs">
                  <span className="text-[var(--color-muted-foreground)]">
                    seed (0…2³¹−1)
                  </span>
                  <input
                    value={synSeed}
                    onChange={(event) => setSynSeed(event.target.value)}
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 font-mono text-xs"
                  />
                </label>
                <SuggestedValueInput
                  label="Residues"
                  explanation="Chain length of the synthetic helix + loop model (three backbone atoms per residue: N, CA, C)."
                  value={numericFieldValue(synResidues)}
                  onChange={numericFieldChange(setSynResidues)}
                  suggestions={[10, 12, 20]}
                  min={1}
                  max={100}
                  integer
                  defaultValue={12}
                />
                <SuggestedValueInput
                  label="Thermal noise"
                  explanation="Per-atom Gaussian positional noise (Å), amplified on the flexible-loop residues; 0 keeps the helix rigid."
                  value={numericFieldValue(synNoise)}
                  onChange={numericFieldChange(setSynNoise)}
                  suggestions={[0, 0.25, 1]}
                  min={0}
                  max={10}
                  unit="Å"
                  defaultValue={0.25}
                />
                <SuggestedValueInput
                  label="Rotational drift"
                  explanation="Rigid-body rotation about z accumulated per frame (radians); 0 keeps the helix stationary."
                  value={numericFieldValue(synDrift)}
                  onChange={numericFieldChange(setSynDrift)}
                  suggestions={[0, 0.05, 0.5]}
                  min={0}
                  max={3}
                  unit="rad"
                  defaultValue={0.05}
                />
                <label className="text-xs">
                  <span className="text-[var(--color-muted-foreground)]">
                    flexible residues (optional, comma/space separated)
                  </span>
                  <input
                    value={synFlexible}
                    onChange={(event) => setSynFlexible(event.target.value)}
                    placeholder="e.g. 4, 5, 6"
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 font-mono text-xs"
                  />
                </label>
              </div>
            ) : sourceKey === "file" ? (
              <div className="mt-3">
                <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
                  POST /api/v1/md/load (MD-5): a multi-model .pdb alone, or an
                  .xtc / .dcd / .trr WITH its topology file (.pdb / .gro /
                  .psf / .tpr) — decoded server-side by the OPTIONAL
                  MDAnalysis wheel (the datasets lane&apos;s own 64 MiB cap and
                  the 415 whitelist rule). Without the wheel the lane answers
                  the honest 422 with the pip hint — never a silent failure;
                  the probe rides /api/v1/system/diagnostics.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <label className="text-xs">
                    <span className="text-[var(--color-muted-foreground)]">
                      topology file
                    </span>
                    <input
                      type="file"
                      accept=".pdb,.gro,.psf,.tpr"
                      aria-label="the trajectory topology file"
                      onChange={(event) =>
                        setTopologyFile(event.target.files?.[0] ?? null)
                      }
                      className="mt-1 block w-56 text-xs"
                    />
                  </label>
                  <label className="text-xs">
                    <span className="text-[var(--color-muted-foreground)]">
                      trajectory file (optional for a multi-model .pdb)
                    </span>
                    <input
                      type="file"
                      accept=".xtc,.dcd,.trr,.pdb"
                      aria-label="the trajectory coordinate file"
                      onChange={(event) =>
                        setTrajectoryFile(event.target.files?.[0] ?? null)
                      }
                      className="mt-1 block w-56 text-xs"
                    />
                  </label>
                  <Button
                    onClick={() => void handleUploadTrajectory()}
                    disabled={uploadBusy}
                  >
                    {uploadBusy ? "loading…" : "Load and analyze"}
                  </Button>
                </div>
                {loadResult !== null ? (
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    session trajectory {loadResult.trajectory_id} ·{" "}
                    {loadResult.meta.n_frames} frame(s) ·{" "}
                    {loadResult.meta.n_atoms} atoms — the hbond / PLIF / CV
                    lanes re-analyze it via the file source (stage four)
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="mt-3">
                <textarea
                  value={coordsText}
                  onChange={(event) => setCoordsText(event.target.value)}
                  rows={7}
                  spellCheck={false}
                  placeholder={"x y z\nx y z\n\n(blank line = next frame)"}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                />
                <label className="mt-2 block text-xs">
                  <span className="text-[var(--color-muted-foreground)]">
                    masses (optional, one per atom, space/comma separated)
                  </span>
                  <input
                    value={coordsMasses}
                    onChange={(event) => setCoordsMasses(event.target.value)}
                    placeholder="12.0 12.0 14.0 14.0 …"
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 font-mono text-xs"
                  />
                </label>
              </div>
            )}
            <div className="mt-3">
              <p className="text-xs font-semibold text-[var(--color-foreground)]">
                The `.xvg` series lane (stages four and six both read it)
              </p>
              <textarea
                value={xvgText}
                onChange={(event) => setXvgText(event.target.value)}
                rows={7}
                spellCheck={false}
                placeholder={"# GROMACS\n@ s0 legend \"RMSD\"\n0.0 0.05\n…"}
                className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
              />
              <div className="mt-2 max-w-48">
                {/* part23 Stage D §6.3 — the route's own
                    moving_average_window field (default 3, ge=1, le=101);
                    the centered smoother is the engine's own. */}
                <SuggestedValueInput
                  label="Moving-average window"
                  explanation="Centered moving average over the pasted series (the engine's own smoother); window 1 keeps the raw values."
                  value={numericFieldValue(xvgWindow)}
                  onChange={numericFieldChange(setXvgWindow)}
                  suggestions={[1, 3, 5, 11, 21]}
                  min={1}
                  max={101}
                  integer
                  defaultValue={3}
                />
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button onClick={handleLoad}>Load &amp; validate</Button>
              <Button
                variant="outline"
                onClick={() => {
                  setCoordsText(SAMPLE_COORDS);
                  setXvgText(SAMPLE_XVG);
                  setEnmCoordsText(SAMPLE_ENM_COORDS);
                }}
              >
                Load samples
              </Button>
            </div>
            {loadError ? <div className="mt-3"><ErrorBanner message={loadError} /></div> : null}
            {loadedShape !== null ? (
              <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                loaded: {loadedShape}
              </p>
            ) : null}
          </CardContent>
        </Card>
        </>
      )}

      {/* stage 2: Validate */}
      {stage === "validate" && (
        <>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Shape &amp; bounds</CardTitle>
            <CardDescription>
              The client-side pre-flight mirrors the route&apos;s own list
              bounds (frames 1…2000, atoms ≤ 300, elements ≤ 240000, the
              `.xvg` text ≤ 2,000,000 chars); the scalar value ranges stay
              the backend&apos;s own honest 422s — they are scientific
              verdicts, not transport errors.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {coordsStack !== null ? (
              <p className="text-xs text-[var(--color-muted-foreground)]">
                the inline stack validates: {coordsStack.length} frames ×{" "}
                {coordsStack[0]?.length ?? 0} atoms × 3 — the analyze lane
                is ready
              </p>
            ) : (
              <p className="text-xs text-[var(--color-muted-foreground)]">
                {loadedShape === null
                  ? "load a trajectory source first (stage one)"
                  : `the ${loadedShape}`}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Phase Eighteen — the genuine 3D trajectory lane (Three.js):
            the validated stack played frame by frame; this is an
            ANALYSIS view over the coordinates that actually arrived
            (the workspace never runs simulations — no MD engine is
            bundled or launched). */}
        {trajectory3d !== null ? (
          <Molecule3D
            title="Trajectory playback (3D)"
            description="The validated inline stack rendered frame by frame — play or step through the frames that actually arrived; click an atom to inspect its position in the current frame."
            atoms={trajectory3d.atoms}
            bonds={trajectory3d.bonds}
            frames={trajectory3d.frames}
            bondNote={MD_3D_BOND_NOTE}
            height={320}
          />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Trajectory playback (3D)</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-[var(--color-muted-foreground)]">
              <p>
                The 3D playback renders the validated stack — load a
                trajectory source in stage one first (the seeded demo, an
                inline coordinate stack, or pasted `.xvg` text). The view
                draws only frames that actually arrived.
              </p>
            </CardContent>
          </Card>
        )}
        </>
      )}

      {/* stage 3: Select Analysis */}
      {stage === "select-analysis" && (
        <>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Analysis catalog</CardTitle>
            <CardDescription>
              GET /api/v1/md/catalog — six groups, each row naming the
              backend functions it wraps; the selection below only picks
              which of THOSE routes the Execute stage calls.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {catalogError ? <ErrorBanner message={catalogError} /> : null}
            {catalog !== null ? (
              <div className="overflow-auto rounded-md border border-[var(--color-border)]">
                <table className="w-full border-collapse text-[11px]">
                  <thead className="bg-[var(--color-muted)]">
                    <tr>
                      <th className="px-2 py-1 text-left font-medium">group</th>
                      <th className="px-2 py-1 text-left font-medium">routes</th>
                      <th className="px-2 py-1 text-left font-medium">backend</th>
                    </tr>
                  </thead>
                  <tbody>
                    {catalog.groups.map((group) => (
                      <tr key={group.group} className="odd:bg-[var(--color-muted)]/40">
                        <td className="px-2 py-0.5">{group.group}</td>
                        <td className="px-2 py-0.5">{group.routes.join(", ")}</td>
                        <td className="px-2 py-0.5 text-[var(--color-muted-foreground)]">
                          {group.backend}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-[var(--color-muted-foreground)]">
                loading the catalog…
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {(
                [
                  ["trajectory-metrics", "Trajectory metrics (RMSD/RMSF/Rg/Q/PCA)"],
                  ["xvg-stats", "`.xvg` series stats + moving average"],
                  ["enm", "Elastic-network ANM fluctuations"],
                  ["pca", "Standalone trajectory PCA"],
                  ["hbond", "H-bond / salt-bridge timeline (interactions)"],
                  ["plif", "Protein–ligand interaction fingerprint (PLIF)"],
                  ["cv", "Collective variables (PLUMED-style)"],
                  ["study", "Full study job (metrics + 2 figure artifacts)"],
                ] as const
              ).map(([key, label]) => (
                <Button
                  key={key}
                  size="sm"
                  variant={analysisKey === key ? "default" : "outline"}
                  onClick={() => setAnalysisKey(key)}
                >
                  {label}
                </Button>
              ))}
            </div>
            {analysisKey === "enm" ? (
              <div className="mt-3">
                <textarea
                  value={enmCoordsText}
                  onChange={(event) => setEnmCoordsText(event.target.value)}
                  rows={6}
                  spellCheck={false}
                  placeholder={"one x y z triple per line (a single frame)"}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                />
                <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {/* part23 Stage D §6.3 — the EnmRequest fields. The
                      cutoff's lower bound is exclusive in the route
                      (gt=0), so only the maximum is mirrored here; the
                      10 Å suggestion is the engine's own ProDy-default
                      constant, 13 Å the route default. */}
                  <SuggestedValueInput
                    label="Cutoff distance"
                    explanation="Cα pairs within this distance join the elastic network; 10 Å is the engine's ProDy-default constant, 13 Å the route default."
                    value={numericFieldValue(enmCutoff)}
                    onChange={numericFieldChange(setEnmCutoff)}
                    suggestions={[10, 13, 15]}
                    max={100}
                    unit="Å"
                    defaultValue={13}
                  />
                  <SuggestedValueInput
                    label="Spring constant (gamma)"
                    explanation="Uniform network spring constant; fluctuations are reported in kT/γ units, so γ rescales the amplitudes, not the mode shapes."
                    value={numericFieldValue(enmGamma)}
                    onChange={numericFieldChange(setEnmGamma)}
                    suggestions={[1]}
                    max={1000000}
                    defaultValue={1}
                  />
                </div>
              </div>
            ) : null}
            {analysisKey === "pca" ? (
              <div className="mt-3 max-w-48">
                {/* part23 Stage D §6.3 — the PcaRequest's n_components
                    field (default 2, ge=1, le=10); the scatter needs two. */}
                <SuggestedValueInput
                  label="Principal components"
                  explanation="Components projected from the coordinate covariance; the PC1 × PC2 scatter needs at least two."
                  value={numericFieldValue(pcaComponents)}
                  onChange={numericFieldChange(setPcaComponents)}
                  suggestions={[2, 3, 5]}
                  min={1}
                  max={10}
                  integer
                  defaultValue={2}
                />
              </div>
            ) : null}
            {analysisKey === "study" ? (
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <label className="text-xs">
                  <span className="text-[var(--color-muted-foreground)]">title</span>
                  <input
                    value={studyTitle}
                    onChange={(event) => setStudyTitle(event.target.value)}
                    className="mt-1 w-48 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 font-mono text-xs"
                  />
                </label>
                <div className="flex gap-2">
                  {(["job", "sync"] as const).map((mode) => (
                    <Button
                      key={mode}
                      size="sm"
                      variant={studyMode === mode ? "default" : "outline"}
                      onClick={() => setStudyMode(mode)}
                    >
                      {mode === "job"
                        ? "Managed job (default)"
                        : "Synchronous"}
                    </Button>
                  ))}
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>

        {/* MD-1 (the roadmap's row 31) — the H-bond / salt-bridge
            timeline lane's selections: the two timeline checkboxes,
            the interaction-selection inputs, and the engine's own
            cutoffs, riding the SAME trajectory source stage one loaded */}
        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="text-base">
              H-bond / salt-bridge timeline
            </CardTitle>
            <CardDescription>
              POST /api/v1/md/hbond — the REAL `gmx hbond` criterion
              (the donor–acceptor distance + the angle at the hydrogen)
              per frame over the SAME trajectory source stage one
              loaded: the donor pairs as `donor:hydrogen`, the acceptor
              indices, the charged-atom lists for the salt lane (both
              or neither), and the three cutoffs at the engine&apos;s own
              defaults. The index ranges and the donor≠hydrogen rule
              stay the engine&apos;s own honest 422s — surfaced verbatim.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={hbondChecked}
                  onChange={(event) => setHbondChecked(event.target.checked)}
                  aria-label="the H-bond timeline checkbox"
                />
                <span className="text-[var(--color-foreground)]">
                  H-bond timeline
                </span>
              </label>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={saltChecked}
                  onChange={(event) => setSaltChecked(event.target.checked)}
                  aria-label="the salt-bridge timeline checkbox"
                />
                <span className="text-[var(--color-foreground)]">
                  Salt-bridge timeline
                </span>
              </label>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-xs">
                <span className="text-[var(--color-muted-foreground)]">
                  donor pairs (donor:hydrogen, comma/space separated)
                </span>
                <input
                  value={hbondDonorsText}
                  onChange={(event) => setHbondDonorsText(event.target.value)}
                  disabled={!hbondChecked}
                  aria-label="the H-bond donor pairs"
                  placeholder="e.g. 0:1, 3:4"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 font-mono text-xs"
                />
              </label>
              <label className="text-xs">
                <span className="text-[var(--color-muted-foreground)]">
                  acceptors (indices, comma/space separated)
                </span>
                <input
                  value={hbondAcceptorsText}
                  onChange={(event) => setHbondAcceptorsText(event.target.value)}
                  disabled={!hbondChecked}
                  aria-label="the H-bond acceptor indices"
                  placeholder="e.g. 2, 5"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 font-mono text-xs"
                />
              </label>
              <label className="text-xs">
                <span className="text-[var(--color-muted-foreground)]">
                  positive charged atoms (the salt lane)
                </span>
                <input
                  value={saltPositiveText}
                  onChange={(event) => setSaltPositiveText(event.target.value)}
                  disabled={!saltChecked}
                  aria-label="the salt-bridge positive charged-atom indices"
                  placeholder="e.g. 6"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 font-mono text-xs"
                />
              </label>
              <label className="text-xs">
                <span className="text-[var(--color-muted-foreground)]">
                  negative charged atoms (the salt lane)
                </span>
                <input
                  value={saltNegativeText}
                  onChange={(event) => setSaltNegativeText(event.target.value)}
                  disabled={!saltChecked}
                  aria-label="the salt-bridge negative charged-atom indices"
                  placeholder="e.g. 7"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 font-mono text-xs"
                />
              </label>
              {/* part23 Stage D §6.3 — the HbondRequest's own cutoffs at
                  the engine's own defaults. The distance/salt lower bounds
                  are exclusive in the route (gt=0), so only the maximum
                  is mirrored for them; the angle bound is inclusive. */}
              <SuggestedValueInput
                label="H-bond distance cutoff"
                explanation="Maximum donor–acceptor distance (the gmx hbond criterion); a frame counts only when the distance and angle criteria both hold."
                value={numericFieldValue(hbondDistanceText)}
                onChange={numericFieldChange(setHbondDistanceText)}
                suggestions={[3, 3.5, 4]}
                max={20}
                unit="Å"
                defaultValue={3.5}
              />
              <SuggestedValueInput
                label="H-bond angle cutoff"
                explanation="Minimum donor–H···acceptor angle measured at the hydrogen; larger values demand more linear H-bonds."
                value={numericFieldValue(hbondAngleText)}
                onChange={numericFieldChange(setHbondAngleText)}
                suggestions={[130]}
                min={0}
                max={180}
                unit="°"
                defaultValue={130}
              />
              <SuggestedValueInput
                label="Salt-bridge distance cutoff"
                explanation="Maximum distance between oppositely charged atoms for the salt-bridge timeline; 4 Å is the classic criterion."
                value={numericFieldValue(saltCutoffText)}
                onChange={numericFieldChange(setSaltCutoffText)}
                suggestions={[4]}
                max={20}
                unit="Å"
                defaultValue={4}
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={loadHbondDemoFixture}
              >
                Load the MD-1 demo fixture
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                the roadmap&apos;s fail-first fixture rides the inline source:
                six frames of eight atoms — the persistent triple (0/1/2),
                the decaying triple (3/4/5), the salt pair (6/7);
                expected timeline [2, 2, 2, 1, 1, 1]
              </span>
            </div>
            <p className="mt-2 text-[11px] text-[var(--color-muted-foreground)]">
              an unchecked H-bond timeline sends an empty selection (the
              engine&apos;s own honest zero verdict); the salt lists ride the
              request only when the salt-bridge checkbox is on.
            </p>
          </CardContent>
        </Card>

        {/* MD-2 (the roadmap's row 33) — the PLIF lane's typed
            selections: the `index:TYPE` paste lanes over the engine's
            own ProLIF vocabulary, riding the SAME trajectory source
            stage one loaded */}
        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="text-base">
              Protein–ligand interaction fingerprint
            </CardTitle>
            <CardDescription>
              POST /api/v1/md/plif — the REAL ProLIF-style typed-geometry
              engine per frame over the SAME trajectory source stage one
              loaded: one selection row per interaction-capable atom (the
              index + its ProLIF type — HBD/HBA/HYD/POS/NEG/PI), the
              engine&apos;s own cutoffs (hydrophobic 4.5 Å, H-bond 3.5 Å,
              ionic 4.0 Å, π 5.5 Å). The selections must be non-empty,
              duplicate-free, in-range and disjoint — the route&apos;s own
              honest 422s, surfaced verbatim.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs">
                <span className="text-[var(--color-muted-foreground)]">
                  ligand selection (index:TYPE, comma/space separated)
                </span>
                <input
                  value={plifLigandText}
                  onChange={(event) => setPlifLigandText(event.target.value)}
                  aria-label="the PLIF ligand typed selection"
                  placeholder="e.g. 0:HBD, 1:PI, 2:POS"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 font-mono text-xs"
                />
              </label>
              <label className="text-xs">
                <span className="text-[var(--color-muted-foreground)]">
                  protein selection (index:TYPE, comma/space separated)
                </span>
                <input
                  value={plifProteinText}
                  onChange={(event) => setPlifProteinText(event.target.value)}
                  aria-label="the PLIF protein typed selection"
                  placeholder="e.g. 2:HBA, 3:PI, 5:NEG"
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 font-mono text-xs"
                />
              </label>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={loadPlifDemoFixture}
              >
                Load the MD-2 demo fixture
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                the roadmap&apos;s fail-first fixture rides the inline source:
                six frames of eight atoms — the persistent H-bond (0/2), the
                π stack (1/3), the ionic pair (4/5), the far control (6/7);
                expected codes [0,1,0,1,1] then [0,0,0,1,0]
              </span>
            </div>
            <p className="mt-2 text-[11px] text-[var(--color-muted-foreground)]">
              the answer carries the per-frame fingerprint matrix (bits +
              counts in the engine&apos;s own order), the per-residue census
              (which selection row interacted with which, how long) and the
              frames-with-any totals; a zero row is the engine&apos;s own
              verdict, never an error.
            </p>
          </CardContent>
        </Card>

        {/* MD-3 (the roadmap's row 34) — the CV lane's declarations:
            the PLUMED paste (1-based) or the structured specs (0-based),
            riding the SAME trajectory source stage one loaded */}
        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="text-base">
              Collective variables (PLUMED-style)
            </CardTitle>
            <CardDescription>
              POST /api/v1/md/cv — the REAL <code>md/cv</code> engine over
              the SAME trajectory source stage one loaded: the CVs come
              EITHER as a pasted <code>plumed.dat</code>-style definitions
              text (1-based PLUMED atom numbering — the engine&apos;s own
              parser, its malformed-definition errors surfaced verbatim) OR
              as structured JSON spec rows (the toolkit&apos;s 0-based
              indices — an honest, documented difference). Both at once and
              neither are the route&apos;s own honest 422s.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {(["plumed", "structured"] as const).map((mode) => (
                <Button
                  key={mode}
                  size="sm"
                  variant={cvMode === mode ? "default" : "outline"}
                  onClick={() => setCvMode(mode)}
                >
                  {mode === "plumed"
                    ? "PLUMED definitions paste (1-based)"
                    : "Structured specs JSON (0-based)"}
                </Button>
              ))}
            </div>
            {cvMode === "plumed" ? (
              <textarea
                value={cvDefinitionsText}
                onChange={(event) => setCvDefinitionsText(event.target.value)}
                rows={4}
                spellCheck={false}
                aria-label="the PLUMED CV definitions text"
                placeholder={"label: ACTION KEY=VALUE ... (one per line)"}
                className="mt-3 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
              />
            ) : (
              <textarea
                value={cvSpecsText}
                onChange={(event) => setCvSpecsText(event.target.value)}
                rows={6}
                spellCheck={false}
                aria-label="the structured CV spec rows as JSON"
                placeholder={'[{"name": "d", "action": "DISTANCE", "atoms": [0, 1]}]'}
                className="mt-3 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
              />
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" onClick={loadCvDemoFixture}>
                Load the MD-3 demo fixture
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                a distance + a radius-of-gyration CV over the seeded demo
                stack; the answer carries the engine&apos;s own CVTable (time
                + names + series), the per-CV stats, and the COLVAR text
                PLUMED&apos;s PRINT would have written
              </span>
            </div>
          </CardContent>
        </Card>

        {/* MD-4 (the roadmap's row 35) — the analyze/study include
            selections: the two structure lanes ride the SAME trajectory
            the trajectory-metrics/study lane reads; both unchecked keeps
            the answer byte-identical to the pre-MD-4 bundle */}
        {analysisKey === "trajectory-metrics" || analysisKey === "study" ? (
          <Card className="mt-4">
            <CardHeader>
              <CardTitle className="text-base">
                Structure selections (g(r) + dihedrals)
              </CardTitle>
              <CardDescription>
                MD-4 — the <code>include</code> selections on POST
                /api/v1/md/analyze (and the study job): <code>rdf</code> adds
                the time-averaged g(r) curve over two atom groups (the REAL
                <code>radial_distribution_function</code> engine; the groups
                may overlap — a self g(r) is the gmx rdf default, its
                zero-distance self pairs honestly included),
                <code>dihedrals</code> the per-dihedral series + histogram
                (the REAL praxeolitic dihedral engine). Both unchecked keeps
                the answer byte-identical to the pre-MD-4 bundle — the
                roadmap&apos;s own regression clause.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={rdfChecked}
                    onChange={(event) => setRdfChecked(event.target.checked)}
                    aria-label="the g(r) include checkbox"
                  />
                  <span className="text-[var(--color-foreground)]">
                    g(r) curve (rdf)
                  </span>
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={dihedralsChecked}
                    onChange={(event) =>
                      setDihedralsChecked(event.target.checked)
                    }
                    aria-label="the dihedral-distributions include checkbox"
                  />
                  <span className="text-[var(--color-foreground)]">
                    dihedral distributions
                  </span>
                </label>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <label className="text-xs">
                  <span className="text-[var(--color-muted-foreground)]">
                    g(r) group A (indices)
                  </span>
                  <input
                    value={rdfAText}
                    onChange={(event) => setRdfAText(event.target.value)}
                    disabled={!rdfChecked}
                    aria-label="the g(r) group A indices"
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 font-mono text-xs"
                  />
                </label>
                <label className="text-xs">
                  <span className="text-[var(--color-muted-foreground)]">
                    g(r) group B (indices)
                  </span>
                  <input
                    value={rdfBText}
                    onChange={(event) => setRdfBText(event.target.value)}
                    disabled={!rdfChecked}
                    aria-label="the g(r) group B indices"
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 font-mono text-xs"
                  />
                </label>
                {/* part23 Stage D §6.3 — the study body's own rdf_r_max /
                    rdf_bins / dihedral_bins fields (the route's bounds);
                    r_max's lower bound is exclusive (gt=0), so only the
                    maximum is mirrored for it. */}
                <SuggestedValueInput
                  label="g(r) r_max"
                  explanation="Outer radius of the g(r) shells; keep it inside the system's linear extent so the pair counts stay meaningful."
                  value={numericFieldValue(rdfRMaxText)}
                  onChange={numericFieldChange(setRdfRMaxText)}
                  suggestions={[5, 10, 20]}
                  max={50}
                  unit="Å"
                  disabled={!rdfChecked}
                  defaultValue={10}
                />
                <SuggestedValueInput
                  label="g(r) bins"
                  explanation="Histogram bins over 0…r_max; more bins sharpen the curve but thin each bin's pair count."
                  value={numericFieldValue(rdfBinsText)}
                  onChange={numericFieldChange(setRdfBinsText)}
                  suggestions={[25, 50, 100]}
                  min={5}
                  max={200}
                  integer
                  disabled={!rdfChecked}
                  defaultValue={50}
                />
                <SuggestedValueInput
                  label="Dihedral bins"
                  explanation="Histogram bins over the −180°…180° torsion range; 36 bins gives 10° per bin."
                  value={numericFieldValue(dihedralBinsText)}
                  onChange={numericFieldChange(setDihedralBinsText)}
                  suggestions={[12, 36, 72]}
                  min={12}
                  max={180}
                  integer
                  disabled={!dihedralsChecked}
                  defaultValue={36}
                />
              </div>
              {dihedralsChecked ? (
                <label className="mt-3 block text-xs">
                  <span className="text-[var(--color-muted-foreground)]">
                    dihedral quadruples — one per line (four indices each)
                  </span>
                  <textarea
                    value={dihedralsText}
                    onChange={(event) => setDihedralsText(event.target.value)}
                    rows={3}
                    spellCheck={false}
                    aria-label="the dihedral quadruples"
                    placeholder={"0, 1, 2, 3"}
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                  />
                </label>
              ) : null}
              <p className="mt-2 text-[11px] text-[var(--color-muted-foreground)]">
                the g(r) normalization is the engine&apos;s own finite-system
                convention (the r_max reference sphere, no periodic box) —
                a flat ideal-gas level rides V_sphere/V_box with the
                honest boundary decay at larger r.
              </p>
            </CardContent>
          </Card>
        ) : null}
        </>
      )}

      {/* stage 4: Execute */}
      {stage === "execute" && (
        <>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Run the analysis</CardTitle>
            <CardDescription>
              The study lane defaults to a managed job — the COMPLETED job&apos;s
              REST result is authoritative; the WS `job.progress` envelopes
              drive the progress bar only, and cancelling between stages
              lands the job CANCELLED, never FAILED.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={() => void handleExecute()} disabled={busy || studyRunActive}>
                {busy || studyRunActive ? "running…" : "Execute analysis"}
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {analysisKey === "trajectory-metrics"
                  ? sourceKey === "inline"
                    ? "POST /api/v1/md/analyze over the validated inline stack"
                    : "POST /api/v1/md/synthetic over the seeded demo trajectory"
                  : analysisKey === "xvg-stats"
                    ? "POST /api/v1/md/xvg over the pasted .xvg text"
                    : analysisKey === "enm"
                      ? "POST /api/v1/md/enm over the pasted coordinate set"
                      : analysisKey === "pca"
                        ? "POST /api/v1/md/pca over the validated inline stack"
                        : analysisKey === "hbond"
                          ? "POST /api/v1/md/hbond over the trajectory source + the interaction selections"
                          : analysisKey === "plif"
                            ? "POST /api/v1/md/plif over the trajectory source + the typed selections"
                            : analysisKey === "cv"
                              ? "POST /api/v1/md/cv over the trajectory source + the CV declarations"
                              : "POST /api/v1/md/study — the full managed bundle"}
              </span>
            </div>
            {runError ? <div className="mt-3"><ErrorBanner message={runError} /></div> : null}
            {studyJobId !== null ? (
              <div className="mt-3">
                <JobRunCard
                  jobId={studyJobId}
                  resultLabel="the full study bundle"
                  onResult={handleStudyResult}
                />
                {studyProgress.length > 0 ? (
                  <p className="mt-2 text-[11px] text-[var(--color-muted-foreground)]">
                    {studyProgress.length} `job.progress` envelopes · latest:{" "}
                    {studyProgress[studyProgress.length - 1]?.stage ?? ""} (
                    {studyProgress[studyProgress.length - 1]?.progress ?? 0}%)
                  </p>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
        </>
      )}

      {/* stage 5: Inspect Results */}
      {stage === "inspect" && (
        <>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Analysis results</CardTitle>
            <CardDescription>
              Every number below is the backend&apos;s own verdict — RMSD /
              RMSF / Rg / native-contact series, the contact-map occupancy
              summary, the PCA explained variance; the study lane adds its
              own summary block. Nothing is client-side imputed.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {bundle !== null ? (
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-md border border-[var(--color-border)] p-3">
                  <p className="text-xs font-semibold text-[var(--color-foreground)]">
                    metric bundle summary ({bundle.source} lane)
                  </p>
                  <table className="mt-2 w-full text-[11px]">
                    <tbody>
                      {METRIC_BUNDLE_KEYS.map((key) => {
                        const value = bundle[key];
                        const text =
                          typeof value === "number"
                            ? formatValue(value)
                            : `${(value as readonly number[]).length} entries · max ${formatValue(
                                Math.max(...(value as readonly number[])),
                              )}`;
                        return (
                          <tr key={key}>
                            <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">{key}</td>
                            <td className="py-0.5 text-right">{text}</td>
                          </tr>
                        );
                      })}
                      <tr>
                        <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                          rmsd first / last
                        </td>
                        <td className="py-0.5 text-right">
                          {formatValue(bundle.rmsd[0])} /{" "}
                          {formatValue(bundle.rmsd[bundle.rmsd.length - 1])}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                          radius_of_gyration first / last
                        </td>
                        <td className="py-0.5 text-right">
                          {formatValue(bundle.radius_of_gyration[0])} /{" "}
                          {formatValue(
                            bundle.radius_of_gyration[
                              bundle.radius_of_gyration.length - 1
                            ],
                          )}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                          native_contact_fraction last
                        </td>
                        <td className="py-0.5 text-right">
                          {formatValue(
                            bundle.native_contact_fraction[
                              bundle.native_contact_fraction.length - 1
                            ],
                          )}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div className="rounded-md border border-[var(--color-border)] p-3">
                  <p className="text-xs font-semibold text-[var(--color-foreground)]">
                    contact map &amp; PCA
                  </p>
                  <table className="mt-2 w-full text-[11px]">
                    <tbody>
                      <tr>
                        <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                          contact_map.n_pairs
                        </td>
                        <td className="py-0.5 text-right">
                          {formatValue(bundle.contact_map.n_pairs)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                          contact_map.strong_pairs
                        </td>
                        <td className="py-0.5 text-right">
                          {formatValue(bundle.contact_map.strong_pairs)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                          contact_map.strong_pair_fraction
                        </td>
                        <td className="py-0.5 text-right">
                          {formatValue(bundle.contact_map.strong_pair_fraction)}
                        </td>
                      </tr>
                      {bundle.pca.explained_variance_ratio !== null ? (
                        bundle.pca.explained_variance_ratio.map((v, i) => (
                          <tr key={`pc${i}`}>
                            <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                              pca.explained_variance_ratio[{i}]
                            </td>
                            <td className="py-0.5 text-right">{formatValue(v)}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                            pca
                          </td>
                          <td className="py-0.5 text-right text-[var(--color-muted-foreground)]">
                            {bundle.pca.note ??
                              "unavailable for this trajectory"}
                          </td>
                        </tr>
                      )}
                      <tr>
                        <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                          pca.method
                        </td>
                        <td className="py-0.5 text-right">
                          {bundle.pca.method ?? "—"}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
            {/* part23 §5.2 — the bundle's rmsf series as a real inline
                curve (the summary table's "N entries · max X" row stays
                alongside; the chart is the visual representation the
                phase demands, never a text substitute again) */}
            {bundle !== null && rmsfCurve !== null ? (
              <div className="mt-3 rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  RMSF per atom (Å) — {bundle.rmsf.length} atoms
                </p>
                <div className="mt-2">
                  <CurveFigure
                    points={rmsfCurve}
                    xLabel="atom"
                    yLabel="rmsf"
                    pointNoun="atom"
                    yUnit="Å"
                  />
                </div>
                <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                  the engine&apos;s rmsf is per-atom (the synthetic lane
                  carries N/CA/C per residue) — the x axis is the atom
                  index, the flexible-loop amplification the trajectory
                  was built with is the curve&apos;s own verdict
                </p>
              </div>
            ) : null}
            {bundle !== null && bundle.rdf !== null ? (
              <div className="mt-3 rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  g(r) — time-averaged over {bundle.rdf.n_frames_averaged} frames
                  · groups {bundle.rdf.n_a}/{bundle.rdf.n_b} atoms ·{" "}
                  {bundle.rdf.bins} bins · r_max{" "}
                  {formatValue(bundle.rdf.r_max)} Å
                </p>
                <div className="mt-2">
                  <CurveFigure
                    points={bundle.rdf.r.map((r, i) => ({
                      x: r,
                      y: bundle.rdf!.g[i] ?? 0,
                    }))}
                    xLabel="r (Å)"
                    yLabel="g(r)"
                  />
                </div>
                <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                  the engine&apos;s own finite-system normalization (the r_max
                  reference sphere, no periodic box); the groups may overlap —
                  a self g(r) honestly includes its zero-distance pairs.
                </p>
              </div>
            ) : null}
            {bundle !== null && bundle.dihedrals !== null ? (
              <div className="mt-3 rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  dihedral distributions — {bundle.dihedrals.length} selected
                  torsion(s), per-frame series + histograms
                </p>
                <div className="mt-2">
                  <DihedralHistogramFigure rows={bundle.dihedrals} />
                </div>
                <div className="mt-2 max-h-40 overflow-auto rounded-md border border-[var(--color-border)]">
                  <table className="w-full border-collapse text-[11px]">
                    <thead className="sticky top-0 bg-[var(--color-muted)]">
                      <tr>
                        <th className="px-2 py-1 text-left font-medium">atoms</th>
                        <th className="px-2 py-1 text-left font-medium">first / last (deg)</th>
                        <th className="px-2 py-1 text-left font-medium">min / max</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bundle.dihedrals.map((row, i) => (
                        <tr key={i} className="odd:bg-[var(--color-muted)]/40">
                          <td className="px-2 py-0.5">{row.atoms.join("-")}</td>
                          <td className="px-2 py-0.5">
                            {formatValue(row.series[0])} /{" "}
                            {formatValue(row.series[row.series.length - 1])}
                          </td>
                          <td className="px-2 py-0.5">
                            {formatValue(Math.min(...row.series))} /{" "}
                            {formatValue(Math.max(...row.series))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
            {xvgResult !== null ? (
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  `.xvg` series — {xvgResult.label || xvgResult.source} ·{" "}
                  {xvgResult.n_points} points
                </p>
                <table className="mt-2 w-full text-[11px]">
                  <tbody>
                    <tr>
                      <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">mean</td>
                      <td className="py-0.5 text-right">{formatValue(xvgResult.stats.mean)}</td>
                    </tr>
                    <tr>
                      <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">std</td>
                      <td className="py-0.5 text-right">{formatValue(xvgResult.stats.std)}</td>
                    </tr>
                    <tr>
                      <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">cv</td>
                      <td className="py-0.5 text-right">{formatValue(xvgResult.stats.cv)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            ) : null}
            {enmResult !== null ? (
              <div className="mt-3 rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  ANM fluctuations — {enmResult.n_atoms} atoms · cutoff{" "}
                  {formatValue(enmResult.cutoff)} Å · gamma{" "}
                  {formatValue(enmResult.gamma)}
                </p>
                {/* part23 §5.2 — the fluctuation profile as a real
                    inline curve (the table stays alongside; the chart
                    is the visual representation, never a text
                    substitute) */}
                {anmCurve !== null ? (
                  <div className="mt-2">
                    <CurveFigure
                      points={anmCurve}
                      xLabel="atom"
                      yLabel="fluctuation"
                      pointNoun="atom"
                    />
                  </div>
                ) : null}
                <div className="mt-2 max-h-48 overflow-auto rounded-md border border-[var(--color-border)]">
                  <table className="w-full border-collapse text-[11px]">
                    <thead className="sticky top-0 bg-[var(--color-muted)]">
                      <tr>
                        <th className="px-2 py-1 text-left font-medium">atom</th>
                        <th className="px-2 py-1 text-left font-medium">fluctuation</th>
                      </tr>
                    </thead>
                    <tbody>
                      {enmResult.fluctuations.map((v, i) => (
                        <tr key={i} className="odd:bg-[var(--color-muted)]/40">
                          <td className="px-2 py-0.5">{i}</td>
                          <td className="px-2 py-0.5">{formatValue(v)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
            {pcaResult !== null ? (
              <div className="mt-3 rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  trajectory PCA — {pcaResult.method} · {pcaResult.n_frames}{" "}
                  frames × {pcaResult.n_components} components
                </p>
                <div className="mt-2 max-h-48 overflow-auto rounded-md border border-[var(--color-border)]">
                  <table className="w-full border-collapse text-[11px]">
                    <thead className="sticky top-0 bg-[var(--color-muted)]">
                      <tr>
                        <th className="px-2 py-1 text-left font-medium">frame</th>
                        {pcaResult.explained_variance_ratio.map((_, c) => (
                          <th key={c} className="px-2 py-1 text-left font-medium">
                            pc{c + 1}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {pcaResult.projections.slice(0, PREVIEW_ROWS).map((row, i) => (
                        <tr key={i} className="odd:bg-[var(--color-muted)]/40">
                          <td className="px-2 py-0.5">{i}</td>
                          {row.map((v, c) => (
                            <td key={c} className="px-2 py-0.5">{formatValue(v)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                  {pcaResult.projections.length} rows total · the first{" "}
                  {PREVIEW_ROWS} shown (the export carries every row)
                </p>
                {/* part23 §5.2 — the projections and the variance
                    profile as REAL inline charts (the table stays
                    alongside): the PC1 × PC2 scatter (customdata the
                    frame index, click inspects the frame) + the
                    explained-variance bar chart */}
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  <div>
                    <p className="text-xs font-semibold text-[var(--color-foreground)]">
                      PC1 × PC2 projection — one marker per frame
                    </p>
                    <div className="mt-1">
                      <PcaProjectionFigure result={pcaResult} />
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[var(--color-foreground)]">
                      explained variance ratio per component
                    </p>
                    <div className="mt-1">
                      <ExplainedVarianceFigure
                        ratios={pcaResult.explained_variance_ratio}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
            {hbondResult !== null ? (
              <div className="mt-3 rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  H-bond / salt-bridge timeline — {hbondResult.source} lane ·{" "}
                  {hbondResult.n_frames} frames × {hbondResult.n_atoms}{" "}
                  atoms · cutoffs {formatValue(hbondResult.distance_cutoff)}{" "}
                  Å / {formatValue(hbondResult.angle_cutoff)} deg /{" "}
                  {formatValue(hbondResult.salt_bridge_cutoff)} Å
                </p>
                <table className="mt-2 w-full text-[11px]">
                  <tbody>
                    <tr>
                      <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                        hbond mean / min / max
                      </td>
                      <td className="py-0.5 text-right">
                        {formatValue(hbondResult.hbond.mean)} /{" "}
                        {formatValue(hbondResult.hbond.min)} /{" "}
                        {formatValue(hbondResult.hbond.max)}
                      </td>
                    </tr>
                    {hbondResult.salt_bridges !== null ? (
                      <tr>
                        <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                          salt-bridge mean
                        </td>
                        <td className="py-0.5 text-right">
                          {formatValue(hbondResult.salt_bridges.mean)}
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
                <div className="mt-2">
                  <HbondTimelineFigure
                    hbond={hbondResult.hbond.timeline}
                    salt={
                      hbondResult.salt_bridges === null
                        ? null
                        : hbondResult.salt_bridges.timeline
                    }
                  />
                </div>
                {hbondResult.hbond.max === 0 ? (
                  <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                    the engine honestly answers a zero timeline — no
                    donor-acceptor pair satisfies the{" "}
                    {formatValue(hbondResult.distance_cutoff)} Å /{" "}
                    {formatValue(hbondResult.angle_cutoff)} deg criterion in
                    any frame (the flat zero line is the verdict, never an
                    error)
                  </p>
                ) : null}
                {hbondResult.pairs.length > 0 ? (
                  <div className="mt-2 max-h-48 overflow-auto rounded-md border border-[var(--color-border)]">
                    <table className="w-full border-collapse text-[11px]">
                      <thead className="sticky top-0 bg-[var(--color-muted)]">
                        <tr>
                          <th className="px-2 py-1 text-left font-medium">donor</th>
                          <th className="px-2 py-1 text-left font-medium">acceptor</th>
                          <th className="px-2 py-1 text-left font-medium">frames</th>
                          <th className="px-2 py-1 text-left font-medium">occupancy</th>
                        </tr>
                      </thead>
                      <tbody>
                        {hbondResult.pairs.map((pair, i) => (
                          <tr key={i} className="odd:bg-[var(--color-muted)]/40">
                            <td className="px-2 py-0.5">{pair.donor}</td>
                            <td className="px-2 py-0.5">{pair.acceptor}</td>
                            <td className="px-2 py-0.5">{pair.frames}</td>
                            <td className="px-2 py-0.5">
                              {(pair.occupancy * 100).toFixed(1)}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="mt-2 text-[11px] text-[var(--color-muted-foreground)]">
                    no donor-acceptor pair held a bond under the cutoffs —
                    the engine&apos;s own verdict
                  </p>
                )}
              </div>
            ) : null}
            {plifResult !== null ? (
              <div className="mt-3 rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  interaction fingerprint — {plifResult.n_frames} frames ·{" "}
                  {plifResult.n_ligand} ligand rows ×{" "}
                  {plifResult.n_protein} protein rows ({plifResult.source}{" "}
                  lane, the engine&apos;s own order)
                </p>
                <div className="mt-2">
                  <PlifOccupancyFigure
                    counts={plifResult.counts}
                    interactionOrder={plifResult.interaction_order}
                  />
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {plifResult.interaction_order.map((family) => (
                    <span
                      key={family}
                      className="rounded-md border border-[var(--color-border)] px-2 py-0.5 text-[11px]"
                    >
                      {family}: {plifResult.totals[family]}/
                      {plifResult.n_frames} frames
                    </span>
                  ))}
                </div>
                {plifResult.census.length > 0 ? (
                  <div className="mt-2 max-h-48 overflow-auto rounded-md border border-[var(--color-border)]">
                    <table className="w-full border-collapse text-[11px]">
                      <thead className="sticky top-0 bg-[var(--color-muted)]">
                        <tr>
                          <th className="px-2 py-1 text-left font-medium">ligand row</th>
                          <th className="px-2 py-1 text-left font-medium">protein row</th>
                          <th className="px-2 py-1 text-left font-medium">interaction</th>
                          <th className="px-2 py-1 text-left font-medium">frames</th>
                          <th className="px-2 py-1 text-left font-medium">occupancy</th>
                        </tr>
                      </thead>
                      <tbody>
                        {plifResult.census.map((row, i) => (
                          <tr key={i} className="odd:bg-[var(--color-muted)]/40">
                            <td className="px-2 py-0.5">{row.ligand}</td>
                            <td className="px-2 py-0.5">{row.protein}</td>
                            <td className="px-2 py-0.5">{row.interaction}</td>
                            <td className="px-2 py-0.5">{row.frames}</td>
                            <td className="px-2 py-0.5">
                              {(row.occupancy * 100).toFixed(1)}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="mt-2 text-[11px] text-[var(--color-muted-foreground)]">
                    no interaction family registered in any frame — the
                    engine&apos;s own honest zero verdict
                  </p>
                )}
              </div>
            ) : null}
            {cvResult !== null ? (
              <div className="mt-3 rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  collective variables — {cvResult.n_cvs} CVs over{" "}
                  {cvResult.n_frames} frames ({cvResult.definitions_mode}{" "}
                  declarations, {cvResult.source} lane)
                </p>
                <div className="mt-2">
                  <CvSeriesFigure
                    time={cvResult.table.time}
                    names={cvResult.table.names}
                    series={cvResult.table.series}
                  />
                </div>
                <div className="mt-2 max-h-40 overflow-auto rounded-md border border-[var(--color-border)]">
                  <table className="w-full border-collapse text-[11px]">
                    <thead className="sticky top-0 bg-[var(--color-muted)]">
                      <tr>
                        <th className="px-2 py-1 text-left font-medium">CV</th>
                        <th className="px-2 py-1 text-left font-medium">mean</th>
                        <th className="px-2 py-1 text-left font-medium">std</th>
                        <th className="px-2 py-1 text-left font-medium">min</th>
                        <th className="px-2 py-1 text-left font-medium">max</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cvResult.table.names.map((name) => {
                        const s = cvResult.stats[name]!;
                        return (
                          <tr key={name} className="odd:bg-[var(--color-muted)]/40">
                            <td className="px-2 py-0.5">{name}</td>
                            <td className="px-2 py-0.5 text-right">{formatValue(s.mean)}</td>
                            <td className="px-2 py-0.5 text-right">{formatValue(s.std)}</td>
                            <td className="px-2 py-0.5 text-right">{formatValue(s.min)}</td>
                            <td className="px-2 py-0.5 text-right">{formatValue(s.max)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <details className="mt-2">
                  <summary className="cursor-pointer text-[11px] text-[var(--color-muted-foreground)]">
                    the COLVAR text (PLUMED&apos;s own PRINT output)
                  </summary>
                  <pre className="mt-1 max-h-40 overflow-auto rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/40 p-2 font-mono text-[10px]">
                    {cvResult.colvar}
                  </pre>
                </details>
              </div>
            ) : null}
            {studyBody !== null ? (
              <div className="mt-3 rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  study “{studyBody.title}” · seed {studyBody.seed}
                </p>
                <table className="mt-2 w-full text-[11px]">
                  <tbody>
                    <tr>
                      <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">n_frames</td>
                      <td className="py-0.5 text-right">{formatValue(studyBody.metrics.n_frames)}</td>
                    </tr>
                    <tr>
                      <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">n_atoms</td>
                      <td className="py-0.5 text-right">{formatValue(studyBody.metrics.n_atoms)}</td>
                    </tr>
                    <tr>
                      <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">rmsd first / last</td>
                      <td className="py-0.5 text-right">
                        {formatValue(studyBody.metrics.rmsd_first)} /{" "}
                        {formatValue(studyBody.metrics.rmsd_last)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">rmsf_max</td>
                      <td className="py-0.5 text-right">{formatValue(studyBody.metrics.rmsf_max)}</td>
                    </tr>
                    <tr>
                      <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">rg first / last</td>
                      <td className="py-0.5 text-right">
                        {formatValue(studyBody.metrics.rg_first)} /{" "}
                        {formatValue(studyBody.metrics.rg_last)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                        native_contact_fraction_last
                      </td>
                      <td className="py-0.5 text-right">
                        {formatValue(studyBody.metrics.native_contact_fraction_last)}
                      </td>
                    </tr>
                    {studyBody.metrics.pca_explained_variance_ratio.map((v, i) => (
                      <tr key={`spc${i}`}>
                        <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                          pca_explained_variance_ratio[{i}]
                        </td>
                        <td className="py-0.5 text-right">{formatValue(v)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {studyBody.rdf !== null ? (
                  <div className="mt-2">
                    <p className="text-[11px] font-semibold text-[var(--color-foreground)]">
                      the study&apos;s g(r) (MD-4 include, {" "}
                      {studyBody.rdf.n_frames_averaged} frames averaged)
                    </p>
                    <div className="mt-1">
                      <CurveFigure
                        points={studyBody.rdf.r.map((r, i) => ({
                          x: r,
                          y: studyBody.rdf!.g[i] ?? 0,
                        }))}
                        xLabel="r (Å)"
                        yLabel="g(r)"
                      />
                    </div>
                  </div>
                ) : null}
                {studyBody.dihedrals !== null ? (
                  <div className="mt-2">
                    <p className="text-[11px] font-semibold text-[var(--color-foreground)]">
                      the study&apos;s dihedral histograms (MD-4 include)
                    </p>
                    <div className="mt-1">
                      <DihedralHistogramFigure rows={studyBody.dihedrals} />
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
            {bundle === null && xvgResult === null && enmResult === null &&
            pcaResult === null && hbondResult === null &&
            plifResult === null && cvResult === null &&
            studyBody === null ? (
              <p className="text-xs text-[var(--color-muted-foreground)]">
                run an analysis first (stage four)
              </p>
            ) : null}
          </CardContent>
        </Card>
        </>
      )}

      {/* stage 6: Visualize */}
      {stage === "visualize" && (
        <>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Curves &amp; figures</CardTitle>
            <CardDescription>
              The inline curves draw ONLY from the points the backend
              returned; the md-series lane registers a REAL figure artifact
              through `POST /api/v1/visualization/md-series` (the §17
              four-format export stack), and the study lane&apos;s own
              artifacts arrive with the COMPLETED job — every download is
              digest-verified.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-2">
              {rmsdCurve !== null ? (
                <div className="rounded-md border border-[var(--color-border)] p-3">
                  <p className="text-xs font-semibold text-[var(--color-foreground)]">
                    RMSD per frame (Å)
                  </p>
                  {/* part23 §5.3 — a click reads the frame's own
                      customdata pair ("frame N · rmsd X Å") */}
                  <CurveFigure
                    points={rmsdCurve}
                    xLabel="frame"
                    yLabel="rmsd"
                    yUnit="Å"
                  />
                </div>
              ) : null}
              {rgCurve !== null ? (
                <div className="rounded-md border border-[var(--color-border)] p-3">
                  <p className="text-xs font-semibold text-[var(--color-foreground)]">
                    Radius of gyration per frame (Å)
                  </p>
                  <CurveFigure
                    points={rgCurve}
                    xLabel="frame"
                    yLabel="rg"
                    yUnit="Å"
                  />
                </div>
              ) : null}
              {qCurve !== null ? (
                <div className="rounded-md border border-[var(--color-border)] p-3">
                  <p className="text-xs font-semibold text-[var(--color-foreground)]">
                    Native contact fraction per frame
                  </p>
                  <CurveFigure points={qCurve} xLabel="frame" yLabel="q" />
                </div>
              ) : null}
              {xvgCurve !== null ? (
                <div className="rounded-md border border-[var(--color-border)] p-3">
                  <p className="text-xs font-semibold text-[var(--color-foreground)]">
                    `.xvg` series + moving average
                  </p>
                  <OverlayCurveFigure
                    primary={xvgCurve}
                    secondary={xvgSmoothedCurve}
                    xLabel="time"
                    yLabel="value"
                  />
                </div>
              ) : null}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button onClick={() => void handleFigure()} disabled={figureBusy}>
                {figureBusy ? "rendering…" : "Register md-series figure artifact"}
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                POST /api/v1/visualization/md-series over the pasted `.xvg`
                text (PNG, dpi 150)
              </span>
            </div>
            {figureError ? <div className="mt-3"><ErrorBanner message={figureError} /></div> : null}
            {mdSeries !== null ? (
              <div className="mt-3">
                <ArtifactRow
                  artifact={mdSeries.artifact}
                  onDownload={handleFigureDownload}
                  digest={figureDigests[mdSeries.artifact.artifact_id] ?? null}
                />
                <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                  {mdSeries.n_series} series ·{" "}
                  {Object.entries(mdSeries.series)
                    .map(
                      ([name, row]) =>
                        `${name}: ${row.n_points} pts (mean ${formatValue(row.stats.mean)})`,
                    )
                    .join(" · ")}
                </p>
              </div>
            ) : null}
            {studyBody !== null && studyBody.artifacts.length > 0 ? (
              <div className="mt-3 space-y-2">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  the study job&apos;s figure artifacts
                </p>
                {studyBody.artifacts.map((artifact) => (
                  <ArtifactRow
                    key={artifact.artifact_id}
                    artifact={artifact}
                    onDownload={handleStudyArtifactDownload}
                    digest={figureDigests[artifact.artifact_id] ?? null}
                  />
                ))}
              </div>
            ) : null}
          </CardContent>
        </Card>
        </>
      )}

      {/* stage 7: Export */}
      {stage === "export" && (
        <>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Table export</CardTitle>
            <CardDescription>
              POST /api/v1/visualization/table — the analysis rows (per-frame
              metrics, `.xvg` points, ENM fluctuations or PCA projections)
              as one downloadable, digest-verified artifact; the backend&apos;s
              own 5000-row cap is mirrored client-side.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={() => void handleExport()} disabled={exportBusy}>
                {exportBusy ? "exporting…" : "Export analysis rows"}
              </Button>
              <div className="flex gap-1">
                {(["csv", "tsv", "xlsx", "md", "json", "html"] as const).map(
                  (format) => (
                    <Button
                      key={format}
                      size="sm"
                      variant={exportFormat === format ? "default" : "outline"}
                      onClick={() => setExportFormat(format)}
                    >
                      {format}
                    </Button>
                  ),
                )}
              </div>
            </div>
            {exportError ? <div className="mt-3"><ErrorBanner message={exportError} /></div> : null}
            {exportArtifact !== null ? (
              <div className="mt-3">
                <ArtifactRow
                  artifact={exportArtifact}
                  onDownload={handleStudyArtifactDownload}
                  digest={exportDigest}
                />
              </div>
            ) : null}
            {previewRows.length > 0 ? (
              <div className="mt-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {exportRows.length} rows carry (the first {PREVIEW_ROWS}{" "}
                  shown; the export lane carries every row)
                </p>
                <div className="mt-2 max-h-64 overflow-auto rounded-md border border-[var(--color-border)]">
                  <table className="w-full border-collapse text-[11px]">
                    <thead className="sticky top-0 bg-[var(--color-muted)]">
                      <tr>
                        {unionRowKeys(previewRows).map((key) => (
                          <th key={key} className="px-2 py-1 text-left font-medium">
                            {key}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {previewRows.map((row, i) => (
                        <tr key={i} className="odd:bg-[var(--color-muted)]/40">
                          {unionRowKeys(previewRows).map((key) => (
                            <td key={key} className="px-2 py-0.5">
                              {formatValue(row[key])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                run an analysis first — the export carries the rows the
                backend actually computed
              </p>
            )}
          </CardContent>
        </Card>
      {/* part25 Phase 8 — the workflow's own artifacts under the
          workflow (the ownership rule: this card, not the generic
          Visualization, owns the md-tagged outputs) */}
      <WorkflowArtifactsCard workflow="md" title="Molecular-dynamics workflow artifacts" />
        </>
      )}
    </WorkflowShell>
  );
}
