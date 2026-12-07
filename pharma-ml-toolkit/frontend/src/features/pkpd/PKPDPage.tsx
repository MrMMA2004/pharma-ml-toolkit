import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DemoDataSection } from "@/components/demo/DemoDataSection";
import { HelpTerm } from "@/components/help/HelpTerm";
import { SuggestedValueInput } from "@/components/inputs/SuggestedValueInput";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useJob } from "@/hooks/useJobTracking";
import { jobsApi } from "@/services/jobs/client";
import { datasetsApi, type DatasetView } from "@/services/datasets/client";
import { ApiError } from "@/services/api/client";
import {
  artifactsApi,
  type ArtifactView,
} from "@/services/artifacts/client";
import { getEventStream } from "@/services/websocket/client";
import { WorkflowArtifactsCard } from "@/components/artifacts/WorkflowArtifactsCard";
import {
  WorkflowShell,
  type WorkflowStageDef,
  type WorkflowStageStatus,
} from "@/components/workflow/WorkflowShell";
import {
  PlotlyFigure,
  type PlotTrace,
} from "@/components/charts/PlotlyFigure";
import {
  assertNcaSeriesBounds,
  assertPopulationBounds,
  assertTimesBounds,
  parseJobProgressPayload,
  parseNlmeFitBody,
  parsePopulationBody,
  pkpdApi,
  pkpdNlmeApi,
  type BatemanResponse,
  type DdiResponse,
  type IvBolusResponse,
  type JobProgressPayload,
  type NcaResponse,
  type NlmeFitBodyView,
  type NlmeRawRowView,
  type OdeEventOptions,
  type OdeResponse,
  type PbpkResponse,
  type PdResponse,
  type PkpdCatalogResponse,
  type PopulationBodyView,
  type PoppkDiagnosticsView,
  type SensitivityResponse,
  type SteadyStateResponse,
  type SuperpositionResponse,
} from "@/services/pkpd/client";

/**
 * The PK/PD workspace — part11 §11.6's complete sequential workflow:
 *
 * Import Data → Inspect → Select Model → Configure Parameters →
 * Fit/Simulate → Diagnostics → Exposure/Response Visualization →
 * Export
 *
 * Every control below executes the REAL backend through the typed
 * service layer (no fabricated data, no disabled pretend buttons).
 * The Import lane parses a pasted concentration-time series (the
 * route's own `validate_concentration_series` remains the authority —
 * a bad series is its honest 422, surfaced verbatim) or, since PK-1,
 * pulls a registered dataset's own time/concentration columns through
 * the bounded `column()` bridge every other workspace rides — the Inspect
 * stage runs the REAL non-compartmental analysis (`nca_summary` +
 * both trapezoid variants + the `fit_terminal_phase` regression) and,
 * over a 0…τ profile, the interval metrics; the Select Model stage is
 * the backend's own `GET /pkpd/catalog` inventory (four groups, each
 * row naming the backend functions it wraps — never a client-side
 * guess); the parameter stage edits the models' own parameters (the
 * bateman/superposition ka·ke pair, the MinimalPBPK physiology set,
 * the sigmoid Emax scalars, the population's theta/omega/seed) and,
 * since PK-4, the OSP-Suite parameter-sensitivity card (the tornado
 * ranking through the shared PlotlyFigure — one horizontal bar per
 * parameter over the engine's own elasticities, the cumulative-0.9
 * note, and the collapsible 31-entry standard-PK-parameter registry
 * the answer itself carries);
 * Fit/Simulate executes the selected model — the population lane
 * defaults to job mode (the COMPLETED job's REST result is
 * authoritative; the WS `job.progress` envelopes drive the per-batch
 * progress bar only, and cancelling is native — the job lands
 * CANCELLED, never FAILED); Diagnostics renders the terminal-phase
 * regression quality (r², the span verdict — `span_low` is the
 * backend's own warning, rendered verbatim), the steady-state
 * interval metrics and, since PK-3, the DDI risk-assessment verdict
 * card (the FDA-2020 basic-model AUC ratio over the engine's own
 * R = 1 + I/Ki — Ki direct or the Cheng-Prusoff triple, the either/or
 * conflict left to the route's own honest 422 — the color-coded FDA
 * classification, the Guest et al. window verdict against the
 * optional observed anchor, the GMFE qualification scorecard over the
 * pasted ratio pairs, and the real 34-record digoxin P-gp network
 * table when asked); the Exposure/Response Visualization stage draws
 * the inline curve ONLY from points that actually arrived and
 * registers a REAL figure artifact through the §17 four-format
 * export stack; the Export stage rides the rows-based table lane
 * with the backend's own 5000-row cap mirrored client-side.
 */

/** The backend's own table-export row cap (visualization.py's `_MAX_ROWS`). */
const TABLE_EXPORT_MAX_ROWS = 5000;

/** The six `nca_summary` metric rows, in the backend's own order. */
const NCA_SUMMARY_KEYS: readonly (keyof NcaResponse["summary"])[] = [
  "AUC",
  "AUMC",
  "MRT",
  "Cmax",
  "Tmax",
  "t_half_terminal",
];

/**
 * INT-3 — the jargon-dense labels that carry a glossary entry. The
 * slug is the ENGINE's key (never shown); the popover renders the
 * engine's own definition, fetched from `GET /api/v1/glossary`.
 */
const NCA_SUMMARY_HELP: Partial<Record<string, string>> = {
  AUC: "auc_pk",
  t_half_terminal: "half_life",
};

/** The steady-state interval metric rows, in the backend's own order. */
const STEADY_STATE_KEYS: readonly (keyof SteadyStateResponse["metrics"])[] = [
  "AUC_tau",
  "Cavg",
  "Cmax_ss",
  "Cmin_ss",
  "Ctrough",
  "fluctuation",
  "swing",
  "CL_ss",
  "R_accum",
];

type ModelKey =
  | "iv-bolus"
  | "bateman"
  | "superposition"
  | "pbpk"
  | "pd"
  | "population";

type ExportSource = "curve" | "pbpk-rows" | "pd-table" | "nca-metrics";

type ExportFormat = "csv" | "tsv" | "xlsx" | "md" | "json" | "html";

/**
 * The PK-2 sample — the engine's own RxODE-style grammar: a two
 * compartment oral model (depot -> centr) with a concentration output
 * and a b.i.d. regimen one row carries (ii/addl).
 */
const SAMPLE_ODE_MODEL = [
  "d/dt(depot) = -KA * depot",
  "d/dt(centr) = KA * depot - KE * centr",
  "C2 = centr / V",
  "KA = 1.0; KE = 0.3; V = 10.0",
].join("\n");

const SAMPLE_ODE_EVENTS = [
  "# one dosing record per line: time amt [rate= cmt= ii= addl=]",
  "0 100 cmt=depot ii=12 addl=2",
].join("\n");

/**
 * PK-2 — the event-list parser (the card's own honest pre-flight):
 * one dosing record per line — `time amt` then `key=value` tokens
 * from the route's own vocabulary (rate, cmt, ii, addl).  A malformed
 * row is a labeled error HERE; the request never fires.
 */
function parseOdeEvents(text: string): OdeEventOptions[] {
  const rows: {
    time: number;
    amt: number;
    rate?: number;
    cmt?: string | null;
    ii?: number;
    addl?: number;
  }[] = [];
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"));
  for (const line of lines) {
    const tokens = line.split(/\s+/);
    const time = Number(tokens[0]);
    const amt = Number(tokens[1]);
    if (tokens.length < 2 || !Number.isFinite(time) || !Number.isFinite(amt)) {
      throw new Error(
        `the event line ${JSON.stringify(line)}: time and amt must be ` +
          'two numbers ("time amt [key=value...]")',
      );
    }
    const row: {
      time: number;
      amt: number;
      rate?: number;
      cmt?: string | null;
      ii?: number;
      addl?: number;
    } = { time, amt };
    for (const token of tokens.slice(2)) {
      const eq = token.indexOf("=");
      if (eq <= 0) {
        throw new Error(
          `the event token ${JSON.stringify(token)} is not a key=value pair ` +
            "(rate=, cmt=, ii=, addl=)",
        );
      }
      const key = token.slice(0, eq);
      const value = token.slice(eq + 1);
      if (key === "cmt") {
        row.cmt = value;
        continue;
      }
      const num = Number(value);
      if (!Number.isFinite(num)) {
        throw new Error(
          `the event field ${key}=${value} is not a finite number`,
        );
      }
      if (key === "rate" || key === "ii" || key === "addl") {
        row[key] = num;
      } else {
        throw new Error(
          `the event field ${JSON.stringify(key)} is not in the route's ` +
            "own vocabulary (rate, cmt, ii, addl)",
        );
      }
    }
    rows.push(row);
  }
  if (rows.length === 0) {
    throw new Error(
      'the event list needs at least one row ("time amt [key=value...]")',
    );
  }
  return rows;
}

/**
 * PK-3 — the AUC-ratio list parser (the qualification lane's own
 * honest pre-flight): one strictly positive value per line, comma or
 * whitespace separated. A malformed or non-positive token is a
 * labeled error HERE; the request never fires (the equal-length
 * verdict stays the backend's own 422).
 */
function parseRatioList(text: string, label: string): number[] {
  const tokens = text
    .split(/[\s,]+/)
    .filter((token) => token !== "");
  const values: number[] = [];
  for (const token of tokens) {
    const value = Number(token);
    if (!Number.isFinite(value)) {
      throw new Error(
        `${label}: "${token}" is not a finite AUC ratio`,
      );
    }
    if (value <= 0) {
      throw new Error(
        `${label}: "${token}" — the engine's GMFE needs strictly positive ratios`,
      );
    }
    values.push(value);
  }
  if (values.length === 0) {
    throw new Error(`${label}: at least one AUC ratio is required`);
  }
  return values;
}

/**
 * PK-3 — the verdict badge's own color coding over the FDA 2020
 * vocabulary (the engine's own `ddi_classification` labels, never a
 * client-side re-classification): strong = destructive, moderate =
 * primary, weak = foreground, no DDI = muted.
 */
function ddiVerdictClass(classification: string): string {
  if (classification.startsWith("strong")) {
    return "rounded-full bg-[var(--color-muted)] px-2 py-0.5 font-semibold text-[var(--color-destructive)]";
  }
  if (classification.startsWith("moderate")) {
    return "rounded-full bg-[var(--color-muted)] px-2 py-0.5 font-semibold text-[var(--color-primary)]";
  }
  if (classification.startsWith("weak")) {
    return "rounded-full bg-[var(--color-muted)] px-2 py-0.5 font-medium text-[var(--color-foreground)]";
  }
  return "rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[var(--color-muted-foreground)]";
}

/**
 * PK-4 — the standard PK parameters each closed-form model's metric
 * lane serves (the route's own `_IV_METRICS` / `_BATEMAN_METRICS`
 * tuples; the full 31-entry registry rides the answer itself, not
 * this select).
 */
const SENSITIVITY_METRICS: Readonly<
  Record<"iv-bolus" | "bateman", readonly string[]>
> = {
  "iv-bolus": ["AUC_inf", "C_max", "Thalf", "MRT", "Vss", "Vd"],
  bateman: ["AUC_inf", "C_max", "t_max", "Thalf"],
};

/**
 * A realistic single-dose IV profile (eleven points, a distribution
 * phase into a log-linear terminal tail) — the paste lane's own
 * editable sample, in the `time conc` format the parser reads.
 */
const SAMPLE_PROFILE = [
  "time conc",
  "0 8.0",
  "0.25 6.9",
  "0.5 5.8",
  "1 4.4",
  "2 3.1",
  "4 1.9",
  "6 1.2",
  "8 0.75",
  "12 0.30",
  "16 0.12",
  "24 0.02",
].join("\n");

/**
 * A realistic steady-state 0…τ profile (one dosing interval at τ = 12:
 * the trough, the rise to Cmax, the decay back to trough) — the
 * interval-metrics lane's own editable sample.
 */
const SAMPLE_SS_PROFILE = [
  "time conc",
  "0 0.80",
  "1 2.90",
  "2 4.10",
  "3 4.60",
  "4 4.45",
  "6 3.40",
  "8 2.20",
  "10 1.30",
  "12 0.80",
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

/** One pasted series row (`time conc`). */
interface SeriesPoint {
  readonly time: number;
  readonly conc: number;
}

/**
 * Parse a pasted concentration-time series — one `time conc` pair per
 * line (whitespace or comma separated; a `time conc` header line is
 * skipped). Every malformed row is this parser's own labeled error,
 * never a silent drop; the backend's own validator remains the
 * scientific authority (negatives, ordering, duplicates).
 */
function parseSeries(text: string, label: string): SeriesPoint[] {
  const rows: SeriesPoint[] = [];
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
  lines.forEach((line, i) => {
    const cells = line.split(/[\s,]+/).filter((cell) => cell !== "");
    if (cells[0] === "time") {
      return; // the header row
    }
    if (cells.length !== 2) {
      throw new Error(
        `${label} row ${i + 1}: expected exactly 2 cells (time conc), got ${cells.length}`,
      );
    }
    const time = Number(cells[0]);
    const conc = Number(cells[1]);
    if (!Number.isFinite(time) || !Number.isFinite(conc)) {
      throw new Error(
        `${label} row ${i + 1}: "${cells[0]} ${cells[1]}" is not a pair of finite numbers`,
      );
    }
    rows.push({ time, conc });
  });
  if (rows.length < 2) {
    throw new Error(
      `${label}: ${rows.length} points parsed, at least 2 required`,
    );
  }
  return rows;
}

/**
 * One pulled column cell → a finite number (the PK-1 bridge lane's
 * own honest converter). A `null` cell (the backend's `json_safe`
 * maps NaN/Inf → null) is a row-labeled error, never
 * `Number(null) === 0` — the zero would fabricate a concentration
 * the frame never measured. A non-numeric string cell carries the
 * same labeled refusal; the backend's own 422 lanes (an unknown
 * dataset, an unknown column, a bad limit) surface verbatim
 * through `describeError` instead.
 */
function numericCell(
  value: string | number | null | undefined,
  row: number,
  column: string,
): number {
  if (value === null || value === undefined) {
    throw new Error(
      `row ${row + 1} of column "${column}": a null value (NaN/Inf in the frame) — never silently zero`,
    );
  }
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) {
    throw new Error(
      `row ${row + 1} of column "${column}": "${String(value)}" is not a finite number`,
    );
  }
  return numeric;
}

/**
 * part25 Phase 7 — the honest series zipper: exact (x, y) pairs
 * from two parallel RESPONSE arrays, keeping only the positions
 * where BOTH entries are finite numbers (a missing Y is never
 * fabricated as 0, a missing X is never an array index), sorted
 * ascending by X so the line never zigzags over an unsorted grid —
 * every point keeps its own measured Y, nothing is recomputed.
 */
function pairsFromSeries(
  xs: readonly number[],
  ys: readonly number[],
): { x: number; y: number }[] {
  const n = Math.min(xs.length, ys.length);
  const pairs: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i += 1) {
    const x = xs[i];
    const y = ys[i];
    if (
      x !== undefined && y !== undefined &&
      Number.isFinite(x) && Number.isFinite(y)
    ) {
      pairs.push({ x, y });
    }
  }
  pairs.sort((a, b) => a.x - b.x);
  return pairs;
}

/** One named line of a multi-series figure (the population envelope). */
interface FigureSeries {
  readonly name: string;
  readonly points: readonly { x: number; y: number }[];
  /** The percentile bands draw dashed (same real points). */
  readonly dashed?: boolean;
}

/**
 * The inline curve — a real Plotly line chart drawn ONLY from the
 * points that actually arrived (no interpolation the data does not
 * own, no fabricated axes: the domain/range labels state the real
 * min/max; §22.2's curve form, §22.4's per-point hover without any
 * mouse-following crosshair).
 *
 * part25 Phase 7 — the optional `series` lane renders the response's
 * OWN named series set (the population mean/p5/p95 envelope) with a
 * legend; the single `points` lane stays the default. Axis labels
 * carry units — the chart contract's own statement.
 */
function CurveFigure({
  points,
  xLabel,
  yLabel,
  height = 220,
  series,
}: {
  points: readonly { x: number; y: number }[];
  xLabel: string;
  yLabel: string;
  height?: number;
  series?: readonly FigureSeries[];
}) {
  const lanes: readonly FigureSeries[] =
    series ?? [{ name: yLabel, points }];
  const palette = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)"];
  const traces = useMemo<readonly PlotTrace[]>(
    () =>
      lanes.map((lane, index) => ({
        type: "scatter",
        mode: "lines+markers",
        name: lane.name,
        x: lane.points.map((p) => p.x),
        y: lane.points.map((p) => p.y),
        customdata: lane.points.map((p) => [p.x, p.y]),
        hovertemplate: `${xLabel}: %{customdata[0]:.4g}<br>${lane.name}: %{customdata[1]:.4g}<extra></extra>`,
        line: {
          color: palette[index % palette.length],
          width: 2,
          shape: "linear",
          ...(lane.dashed === true ? { dash: "dash" } : {}),
        },
        marker: { size: 4 },
        showlegend: series !== undefined,
      })),
    [lanes, xLabel, series, points, yLabel],
  );
  if (lanes.every((lane) => lane.points.length < 2)) {
    return (
      <p className="text-xs text-[var(--color-muted-foreground)]">
        the curve draws only from points that actually arrived — two
        finite points is the honest minimum
      </p>
    );
  }
  const primary = lanes.reduce((best, lane) =>
    lane.points.length > best.points.length ? lane : best,
  );
  const xs = primary.points.map((p) => p.x);
  const ys = primary.points.map((p) => p.y);
  const captionCounts =
    lanes.length === 1
      ? `${primary.points.length} real points`
      : lanes
          .map((lane) => `${lane.name} ${lane.points.length}`)
          .join(" · ") + " real points each";
  return (
    <figure className="mt-2">
      <PlotlyFigure
        data={traces}
        layout={{
          xaxis: { title: { text: xLabel } },
          yaxis: { title: { text: yLabel } },
          margin: { l: 56, r: 12, t: 8, b: 40 },
        }}
        height={height}
        ariaLabel={`${lanes
          .map((lane) => lane.name)
          .join("/")} versus ${xLabel} curve over ${primary.points.length} real points`}
      />
      <figcaption className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
        {captionCounts} · {xLabel} {formatValue(Math.min(...xs))}–{formatValue(Math.max(...xs))} ·{" "}
        {yLabel} {formatValue(Math.min(...ys))}–{formatValue(Math.max(...ys))}
      </figcaption>
    </figure>
  );
}

/** A small labeled scalar input row (the parameter editors' own cell). */
function ParamInput({
  label,
  value,
  onChange,
  step = "any",
  min,
  max,
  hint,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  step?: string;
  min?: number;
  max?: number;
  hint?: string;
}) {
  return (
    <label className="flex flex-col gap-1">
      {label}
      <input
        type="number"
        step={step}
        {...(min === undefined ? {} : { min })}
        {...(max === undefined ? {} : { max })}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
      />
      {hint ? (
        <span className="text-[10px] text-[var(--color-muted-foreground)]">{hint}</span>
      ) : null}
    </label>
  );
}

/**
 * The PK/PD workspace page — one component per established pattern,
 * the eight §11.6 stages in order.
 */
/**
 * part26 §4 R02/R04 — the shared-workflow-shell pilot migration: the
 * eight §11.6 stages ride the generic WorkflowShell (Overview + the
 * number-prefixed navigation rail with honest per-stage status); every
 * domain lane, input, API call and result type stays in this page
 * exactly as the sequential workflow built it (no mega-component —
 * the shell owns only the chrome).
 */
const PKPD_STAGES: readonly WorkflowStageDef[] = [
  {
    id: "import",
    label: "Import Data",
    description:
      "The pasted concentration-time series (time conc per line), or a registered dataset's own time/conc columns.",
  },
  {
    id: "inspect",
    label: "Non-Compartmental Analysis",
    description:
      "The REAL non-compartmental analysis: NCA, the terminal-phase regression, and the steady-state interval metrics.",
  },
  {
    id: "select-model",
    label: "Select Model",
    description:
      "The backend's own /pkpd/catalog model inventory — never a client-side guess.",
  },
  {
    id: "configure",
    label: "Configure Parameters",
    description:
      "The selected model's own parameters (the route's own defaults) and the parameter-sensitivity lane.",
  },
  {
    id: "fit",
    label: "Fit/Simulate",
    description:
      "The selected model executed on the REAL backend — the analytic lanes, the ODE engine, and the custom compartmental card.",
  },
  {
    id: "diagnostics",
    label: "Diagnostics",
    description:
      "The DDI risk assessment, the NLME estimation, and the popPK diagnostics over the fit.",
  },
  {
    id: "visualize",
    label: "Exposure/Response Visualization",
    description:
      "REAL figure artifacts through the §17 four-format export stack.",
  },
  {
    id: "export",
    label: "Export",
    description:
      "The rows-based table lane (the backend's own 5000-row cap mirrored) and the workflow's own artifacts.",
  },
];

type PkpdStageId = "overview" | (typeof PKPD_STAGES)[number]["id"];

/** The global search's exact-section request (part27 Phase 5, r443):
 *  { stageId, nonce } or null — the App forwards the routing pair for
 *  the shell-migrated workflows and the page consumes it once. */
export interface PKPDStageRequest {
  readonly stageId: string | null;
  readonly nonce: number;
}

export interface PKPDPageProps {
  /** The pending search request (null when none is pending). */
  readonly stageRequest?: PKPDStageRequest | null;
  /** Called exactly once per consumed request, so App can clear it. */
  readonly onStageRequestConsumed?: () => void;
}

export function PKPDPage({
  stageRequest = null,
  onStageRequestConsumed,
}: PKPDPageProps) {
  // part26 R02 — the shell's active stage (Overview is the default)
  const [stage, setStage] = useState<PkpdStageId>("overview");

  // part27 Phase 5 (r443) — the global subsection search's exact-section
  // routing: consume the pending request once (the nonce lets repeated
  // requests to the same stage re-fire), and only honor stage ids the
  // shipped registry actually contains — an unknown id degrades to the
  // Overview, never a silent wrong-section jump.
  useEffect(() => {
    if (stageRequest === null) {
      return;
    }
    const requested = stageRequest.stageId;
    const known =
      requested !== null && PKPD_STAGES.some((s) => s.id === requested);
    setStage(known ? (requested as PkpdStageId) : "overview");
    onStageRequestConsumed?.();
  }, [stageRequest]);

  // stage 1: the imported series
  const [seriesText, setSeriesText] = useState("");
  const [series, setSeries] = useState<SeriesPoint[] | null>(null);
  const [seriesError, setSeriesError] = useState<string | null>(null);

  // stage 1 (PK-1): the registered-dataset bridge — the same
  // column() lane every other workspace rides, no retype
  const [datasets, setDatasets] = useState<readonly DatasetView[]>([]);
  const [registryError, setRegistryError] = useState<string | null>(null);
  const [bridgeDataset, setBridgeDataset] = useState<DatasetView | null>(null);
  const [bridgeTimeColumn, setBridgeTimeColumn] = useState("");
  const [bridgeConcColumn, setBridgeConcColumn] = useState("");
  const [bridgeBusy, setBridgeBusy] = useState(false);
  const [bridgeError, setBridgeError] = useState<string | null>(null);
  const [bridgeNote, setBridgeNote] = useState<string | null>(null);

  // stage 2: NCA + steady state. part23 Stage D §6.3 — the dosing
  // interval rides the shared SuggestedValueInput: the suggestions
  // are the standard regimens (q8h / q12h / once daily), the bounds
  // are the route's own (pkpd.py SteadyStateRequest `tau: float =
  // Field(gt=0.0, le=10000.0)` — an OPEN lower bound, so no closed
  // minimum is mirrored), and the handler's own positive-tau verdict
  // still guards the request.
  const [ncaBusy, setNcaBusy] = useState(false);
  const [ncaError, setNcaError] = useState<string | null>(null);
  const [ncaResult, setNcaResult] = useState<NcaResponse | null>(null);
  const [ssTau, setSsTau] = useState(12);
  const [ssDose, setSsDose] = useState("");
  const [ssLambdaZ, setSsLambdaZ] = useState("");
  const [ssBusy, setSsBusy] = useState(false);
  const [ssError, setSsError] = useState<string | null>(null);
  const [ssResult, setSsResult] = useState<SteadyStateResponse | null>(null);

  // stage 3: the backend's own model catalog
  const [catalog, setCatalog] = useState<PkpdCatalogResponse | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [modelKey, setModelKey] = useState<ModelKey>("bateman");

  // stage 4: the model parameters (the route's own defaults)
  const [ivC0, setIvC0] = useState("10");
  const [ivKe, setIvKe] = useState("0.35");
  const [gridStart, setGridStart] = useState("0");
  const [gridStop, setGridStop] = useState("24");
  const [gridStep, setGridStep] = useState("0.5");
  // stage 5 — PK-2: the custom compartmental model card (the ODEModel
  // source + the event-list paste lane + the NCA-on-top column)
  const [odeModelText, setOdeModelText] = useState(SAMPLE_ODE_MODEL);
  const [odeEventsText, setOdeEventsText] = useState(SAMPLE_ODE_EVENTS);
  const [odeNcaColumn, setOdeNcaColumn] = useState("C2");
  const [odeResult, setOdeResult] = useState<OdeResponse | null>(null);
  const [odeError, setOdeError] = useState<string | null>(null);
  const [odeBusy, setOdeBusy] = useState(false);
  const [batDose, setBatDose] = useState("5");
  const [batKa, setBatKa] = useState("1.5");
  const [batKe, setBatKe] = useState("0.25");
  const [supTau, setSupTau] = useState("6");
  const [supDoses, setSupDoses] = useState("8");
  const [pbRoute, setPbRoute] = useState<"iv" | "oral">("iv");
  const [pbDose, setPbDose] = useState("100");
  const [pbKa, setPbKa] = useState("1");
  const [pbF, setPbF] = useState("0.85");
  const [pbBw, setPbBw] = useState("70");
  const [pbClink, setPbClink] = useState("50");
  const [pbFu, setPbFu] = useState("0.10");
  const [pbBp, setPbBp] = useState("1.20");
  const [pbKpLung, setPbKpLung] = useState("2");
  const [pbKpLiver, setPbKpLiver] = useState("5");
  const [pbKpKidney, setPbKpKidney] = useState("3");
  const [pbKpRest, setPbKpRest] = useState("1.5");
  const [pdGrid, setPdGrid] = useState("0.01 0.1 0.3 1 3 10 30 100");
  const [pdE0, setPdE0] = useState("0");
  const [pdEmax, setPdEmax] = useState("100");
  const [pdEc50, setPdEc50] = useState("10");
  // part23 Stage D §6.3 — the Hill exponent rides the shared
  // SuggestedValueInput (pkpd.py PdRequest `hill: float = Field(
  // default=1.0, gt=0.0, le=20.0)` — OPEN lower bound, so only the
  // closed maximum is mirrored; 1 is the plain Emax model)
  const [pdHill, setPdHill] = useState(1);
  const [popThetaDose, setPopThetaDose] = useState("5");
  const [popThetaKa, setPopThetaKa] = useState("1.5");
  const [popThetaKe, setPopThetaKe] = useState("0.25");
  const [popOmega, setPopOmega] = useState("0.09");
  const [popSubjects, setPopSubjects] = useState("120");
  const [popSeed, setPopSeed] = useState("42");
  const [popSigmaAdd, setPopSigmaAdd] = useState("0");
  const [popSigmaProp, setPopSigmaProp] = useState("0");
  const [popProfiles, setPopProfiles] = useState("3");
  const [popMode, setPopMode] = useState<"job" | "sync">("job");

  // stage 5: the model results (one lane at a time, honestly typed)
  const [simBusy, setSimBusy] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);
  const [ivResult, setIvResult] = useState<IvBolusResponse | null>(null);
  const [batResult, setBatResult] = useState<BatemanResponse | null>(null);
  const [supResult, setSupResult] = useState<SuperpositionResponse | null>(null);
  const [pbResult, setPbResult] = useState<PbpkResponse | null>(null);
  const [pdResult, setPdResult] = useState<PdResponse | null>(null);
  const [popJobId, setPopJobId] = useState<string | null>(null);
  const [popBody, setPopBody] = useState<PopulationBodyView | null>(null);
  const [popProgress, setPopProgress] = useState<readonly JobProgressPayload[]>([]);
  const [popError, setPopError] = useState<string | null>(null);

  // stage 4 — PK-4: the parameter-sensitivity card (the tornado lane)
  const [sensModel, setSensModel] = useState<"iv-bolus" | "bateman">("iv-bolus");
  const [sensPkParameter, setSensPkParameter] = useState("AUC_inf");
  const [sensCl, setSensCl] = useState("5");
  const [sensV, setSensV] = useState("20");
  const [sensKa, setSensKa] = useState("1.5");
  const [sensF, setSensF] = useState("");
  const [sensDose, setSensDose] = useState("100");
  const [sensResult, setSensResult] = useState<SensitivityResponse | null>(null);
  const [sensError, setSensError] = useState<string | null>(null);
  const [sensBusy, setSensBusy] = useState(false);
  const [sensRegistryOpen, setSensRegistryOpen] = useState(false);

  // stage 6 — PK-3: the DDI risk-assessment card (either lane)
  const [ddiMode, setDdiMode] = useState<"inhibition" | "qualification">("inhibition");
  const [ddiKi, setDdiKi] = useState("");
  const [ddiInhibitorConc, setDdiInhibitorConc] = useState("");
  const [ddiFm, setDdiFm] = useState("1");
  const [ddiIc50, setDdiIc50] = useState("");
  const [ddiSubstrateConc, setDdiSubstrateConc] = useState("");
  const [ddiKm, setDdiKm] = useState("");
  const [ddiObservedRatio, setDdiObservedRatio] = useState("");
  const [ddiObservedText, setDdiObservedText] = useState("");
  const [ddiPredictedText, setDdiPredictedText] = useState("");
  const [ddiIncludeNetwork, setDdiIncludeNetwork] = useState(false);
  const [ddiResult, setDdiResult] = useState<DdiResponse | null>(null);
  const [ddiError, setDdiError] = useState<string | null>(null);
  const [ddiBusy, setDdiBusy] = useState(false);

  // stage 6 — PK-5 (the roadmap's row 40): the NLME estimation card
  // part23 Stage D §6.3 — the demo lane's three knobs ride the shared
  // SuggestedValueInput (the form always sends a number, so a null —
  // the field emptied — keeps the previous value: the payload
  // contract is unchanged)
  const [nlmeSource, setNlmeSource] = useState<"demo" | "records">("demo");
  const [nlmeSeed, setNlmeSeed] = useState(42);
  const [nlmeSubjects, setNlmeSubjects] = useState(8);
  const [nlmeIterations, setNlmeIterations] = useState(300);
  const [nlmeRecordsText, setNlmeRecordsText] = useState("");
  const [nlmeMode, setNlmeMode] = useState<"job" | "sync">("job");
  const [nlmeBody, setNlmeBody] = useState<NlmeFitBodyView | null>(null);
  const [nlmeJobId, setNlmeJobId] = useState<string | null>(null);
  const [nlmeError, setNlmeError] = useState<string | null>(null);
  const [nlmeBusy, setNlmeBusy] = useState(false);

  // PK-5 stage 1: the poppk diagnostics paste lane
  const [diagEtasText, setDiagEtasText] = useState("");
  const [diagOmegaText, setDiagOmegaText] = useState("");
  const [diagObservedText, setDiagObservedText] = useState("");
  const [diagPredictedText, setDiagPredictedText] = useState("");
  const [diagIwresText, setDiagIwresText] = useState("");
  const [diagResult, setDiagResult] = useState<PoppkDiagnosticsView | null>(null);
  const [diagError, setDiagError] = useState<string | null>(null);
  const [diagBusy, setDiagBusy] = useState(false);

  // stage 7: the figure artifacts
  const [figureError, setFigureError] = useState<string | null>(null);
  const [exposureArtifact, setExposureArtifact] = useState<ArtifactView | null>(null);
  const [responseArtifact, setResponseArtifact] = useState<ArtifactView | null>(null);
  const [exposureDigest, setExposureDigest] = useState<string | null>(null);
  const [responseDigest, setResponseDigest] = useState<string | null>(null);

  // stage 8: the export lane
  const [exportSource, setExportSource] = useState<ExportSource>("curve");
  const [exportFormat, setExportFormat] = useState<ExportFormat>("csv");
  const [exportArtifact, setExportArtifact] = useState<ArtifactView | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportDigest, setExportDigest] = useState<string | null>(null);

  // stage 1: the paste lane
  const handleImport = useCallback(() => {
    setSeriesError(null);
    setNcaResult(null);
    setSsResult(null);
    try {
      const parsed = parseSeries(seriesText, "the imported series");
      setSeries(parsed);
    } catch (error) {
      setSeries(null);
      setSeriesError(describeError(error));
    }
  }, [seriesText]);

  const loadSample = useCallback(() => {
    setSeriesText(SAMPLE_PROFILE);
    setSeries(null);
    setSeriesError(null);
    setNcaResult(null);
    setSsResult(null);
  }, []);

  const loadSsSample = useCallback(() => {
    setSeriesText(SAMPLE_SS_PROFILE);
    setSeries(null);
    setSeriesError(null);
    setNcaResult(null);
    setSsResult(null);
  }, []);

  // stage 1 (PK-1): the dataset registry, fetched once on mount — the
  // bridge lists what the Datasets workspace actually registered
  useEffect(() => {
    let cancelled = false;
    datasetsApi
      .list()
      .then((response) => {
        if (!cancelled) {
          setDatasets(response.datasets);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setRegistryError(describeError(error));
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectBridgeDataset = useCallback(async (datasetId: string) => {
    setBridgeNote(null);
    setBridgeError(null);
    setBridgeTimeColumn("");
    setBridgeConcColumn("");
    if (datasetId === "") {
      setBridgeDataset(null);
      return;
    }
    try {
      const view = await datasetsApi.view(datasetId);
      setBridgeDataset(view);
    } catch (error) {
      setBridgeDataset(null);
      setBridgeError(describeError(error));
    }
  }, []);

  // stage 1 (PK-1): the bridge import — both columns pulled through
  // the same bounded column() lane the other workspaces ride, parsed
  // to the SAME series view the paste lane fills (the textarea stays
  // the free-form lane; the bridge's paired lines fill it so the one
  // source of truth stays visible and editable). A truncated pull is
  // named in the note, never masquerading as the whole column
  // (§17.3); a length disagreement between the two columns is this
  // lane's own honest error; every backend 422/404 surfaces verbatim.
  const handleBridgeImport = useCallback(async () => {
    if (
      bridgeDataset === null ||
      bridgeTimeColumn === "" ||
      bridgeConcColumn === ""
    ) {
      return;
    }
    setBridgeBusy(true);
    setBridgeError(null);
    setBridgeNote(null);
    try {
      const [timesColumn, concColumn] = await Promise.all([
        datasetsApi.column(bridgeDataset.dataset_id, bridgeTimeColumn),
        datasetsApi.column(bridgeDataset.dataset_id, bridgeConcColumn),
      ]);
      if (timesColumn.returned !== concColumn.returned) {
        throw new Error(
          `the columns disagree in length (${bridgeTimeColumn}: ${timesColumn.returned} rows vs ${bridgeConcColumn}: ${concColumn.returned} rows) — the paired series needs row-aligned columns`,
        );
      }
      const points: SeriesPoint[] = [];
      for (let i = 0; i < timesColumn.returned; i++) {
        points.push({
          time: numericCell(timesColumn.values[i], i, bridgeTimeColumn),
          conc: numericCell(concColumn.values[i], i, bridgeConcColumn),
        });
      }
      if (points.length < 2) {
        throw new Error(
          `the bridge parsed ${points.length} points, at least 2 required`,
        );
      }
      setSeries(points);
      setSeriesText(points.map((p) => `${p.time} ${p.conc}`).join("\n"));
      setSeriesError(null);
      setNcaResult(null);
      setSsResult(null);
      if (timesColumn.truncated || concColumn.truncated) {
        const nRows = Math.max(timesColumn.n_rows, concColumn.n_rows);
        setBridgeNote(
          `the column bridge is bounded at 500 rows (the chemistry engine's own request cap) — the series carries the first ${timesColumn.returned} of the dataset's ${nRows} rows`,
        );
      }
    } catch (error) {
      setBridgeError(describeError(error));
    } finally {
      setBridgeBusy(false);
    }
  }, [bridgeDataset, bridgeTimeColumn, bridgeConcColumn]);

  // stage 2: NCA over the imported series
  const handleNca = useCallback(async () => {
    if (series === null) {
      setNcaError("import a series first (stage one)");
      return;
    }
    setNcaBusy(true);
    setNcaError(null);
    setNcaResult(null);
    try {
      const times = series.map((p) => p.time);
      const conc = series.map((p) => p.conc);
      assertNcaSeriesBounds("nca", times, conc);
      const result = await pkpdApi.nca({ times, conc });
      setNcaResult(result);
    } catch (error) {
      setNcaError(describeError(error));
    } finally {
      setNcaBusy(false);
    }
  }, [series]);

  const handleSteadyState = useCallback(async () => {
    if (series === null) {
      setSsError("import a steady-state 0…τ profile first (stage one)");
      return;
    }
    setSsBusy(true);
    setSsError(null);
    setSsResult(null);
    try {
      const times = series.map((p) => p.time);
      const conc = series.map((p) => p.conc);
      assertNcaSeriesBounds("steady-state", times, conc);
      const tau = ssTau;
      if (!Number.isFinite(tau) || tau <= 0) {
        throw new Error("tau must be a finite positive dosing interval");
      }
      const dose = ssDose.trim() === "" ? null : Number(ssDose);
      if (dose !== null && !Number.isFinite(dose)) {
        throw new Error("dose is not a finite number");
      }
      const lambdaZ = ssLambdaZ.trim() === "" ? null : Number(ssLambdaZ);
      if (lambdaZ !== null && !Number.isFinite(lambdaZ)) {
        throw new Error("lambda_z is not a finite number");
      }
      const result = await pkpdApi.steadyState({
        times,
        conc,
        tau,
        dose,
        lambdaZ: lambdaZ,
      });
      setSsResult(result);
    } catch (error) {
      setSsError(describeError(error));
    } finally {
      setSsBusy(false);
    }
  }, [series, ssTau, ssDose, ssLambdaZ]);

  // stage 3: the backend's own catalog (fetched once, honestly)
  useEffect(() => {
    let cancelled = false;
    pkpdApi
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

  // the time grid the simulation lanes share (honest linear grid)
  const grid = useMemo(() => {
    const start = Number(gridStart);
    const stop = Number(gridStop);
    const step = Number(gridStep);
    if (![start, stop, step].every((v) => Number.isFinite(v))) {
      return null;
    }
    if (stop <= start || step <= 0) {
      return null;
    }
    const points: number[] = [];
    for (let t = start; t <= stop + 1e-9; t += step) {
      points.push(Number(t.toFixed(6)));
      if (points.length > 10000) {
        break; // the route's own cap — the pre-flight names it below
      }
    }
    return points;
  }, [gridStart, gridStop, gridStep]);

  // stage 5: the selected model's own lane
  const clearSimResults = useCallback(() => {
    setIvResult(null);
    setBatResult(null);
    setSupResult(null);
    setPbResult(null);
    setPdResult(null);
    setPopJobId(null);
    setPopBody(null);
    setPopProgress([]);
    setPopError(null);
    setSimError(null);
    setExposureArtifact(null);
    setResponseArtifact(null);
    setExposureDigest(null);
    setResponseDigest(null);
  }, []);

  // stage 5 — PK-2: the custom compartmental model simulation
  const handleOdeSimulate = useCallback(async () => {
    setOdeBusy(true);
    setOdeError(null);
    setOdeResult(null);
    try {
      if (odeModelText.trim() === "") {
        throw new Error(
          "the model source needs d/dt(...) lines (the engine's own grammar)",
        );
      }
      const events = parseOdeEvents(odeEventsText);
      if (grid === null) {
        throw new Error(
          "the ODE lane needs the configured time grid — start < stop and step > 0",
        );
      }
      const response = await pkpdApi.ode({
        model: odeModelText,
        events,
        times: grid,
        ncaColumn: odeNcaColumn.trim() === "" ? null : odeNcaColumn.trim(),
      });
      setOdeResult(response);
    } catch (error) {
      setOdeError(describeError(error));
    } finally {
      setOdeBusy(false);
    }
  }, [odeModelText, odeEventsText, odeNcaColumn, grid]);

  // stage 4 — PK-4: the parameter-sensitivity run (the tornado lane).
  // The value bounds stay the backend's own honest 422s; only the
  // finite-number pre-flights run HERE (a NaN input is a transport
  // error, never a scientific verdict).
  const handleSensitivity = useCallback(async () => {
    setSensBusy(true);
    setSensError(null);
    setSensResult(null);
    try {
      const cl = Number(sensCl);
      const v = Number(sensV);
      if (!Number.isFinite(cl) || !Number.isFinite(v)) {
        throw new Error("CL and V must be finite numbers");
      }
      const params: Record<string, number> = { CL: cl, V: v };
      if (sensModel === "bateman") {
        const ka = Number(sensKa);
        if (!Number.isFinite(ka)) {
          throw new Error("ka must be a finite number");
        }
        params["ka"] = ka;
        if (sensF.trim() !== "") {
          const f = Number(sensF);
          if (!Number.isFinite(f)) {
            throw new Error("F is not a finite number");
          }
          params["F"] = f;
        }
      }
      const dose = Number(sensDose);
      if (!Number.isFinite(dose)) {
        throw new Error("dose must be a finite number");
      }
      const result = await pkpdApi.sensitivity({
        model: sensModel,
        params,
        pkParameter: sensPkParameter,
        dose,
        variationRange: 0.1,
        numberOfSteps: 2,
      });
      setSensResult(result);
    } catch (error) {
      setSensError(describeError(error));
    } finally {
      setSensBusy(false);
    }
  }, [sensModel, sensCl, sensV, sensKa, sensF, sensDose, sensPkParameter]);

  // PK-4: the ranking — the backend's own rows, sorted by |Value|
  // descending client-side for the tornado + the elasticity table
  const sensRankedRows = useMemo(() => {
    if (sensResult === null) {
      return [];
    }
    return [...sensResult.rows].sort(
      (a, b) => Math.abs(b.Value) - Math.abs(a.Value),
    );
  }, [sensResult]);

  // PK-4: the tornado traces — one horizontal bar per parameter over
  // the elasticities the backend actually computed (biggest at the
  // top of the chart; the zero-elasticity bar stays a real zero)
  const sensTornadoTraces = useMemo<readonly PlotTrace[]>(() => {
    return sensRankedRows
      .slice()
      .reverse()
      .map((row) => ({
        type: "bar",
        orientation: "h",
        name: row.Parameter,
        x: [row.Value],
        y: [row.Parameter],
        marker: {
          color: row.Value >= 0 ? "var(--chart-1)" : "var(--chart-3)",
        },
        hovertemplate: `${row.Parameter}: %{x:.4g}<extra></extra>`,
      }));
  }, [sensRankedRows]);

  // stage 6 — PK-3: the strong-inhibition sample (ki = 1, [I] = 10,
  // the observed anchor 11 — R = 1 + I/Ki = 11, the FDA-2020 basic
  // model answering a strong inhibitor inside the Guest cone)
  const loadDdiSample = useCallback(() => {
    setDdiMode("inhibition");
    setDdiKi("1");
    setDdiInhibitorConc("10");
    setDdiFm("1");
    setDdiIc50("");
    setDdiSubstrateConc("");
    setDdiKm("");
    setDdiObservedRatio("11");
    setDdiResult(null);
    setDdiError(null);
  }, []);

  // stage 6 — PK-3: the DDI risk assessment (either lane). The
  // inhibition lane's missing scalars and the Ki/Cheng-Prusoff
  // conflict are the route's own honest 422s (never guessed HERE);
  // the qualification lane's malformed ratio lists are refused
  // client-side before the request fires.
  const handleDdi = useCallback(async () => {
    setDdiBusy(true);
    setDdiError(null);
    setDdiResult(null);
    try {
      if (ddiMode === "qualification") {
        const observed = parseRatioList(
          ddiObservedText,
          "the observed ratio list",
        );
        const predicted = parseRatioList(
          ddiPredictedText,
          "the predicted ratio list",
        );
        const result = await pkpdApi.ddi({
          mode: "qualification",
          observed,
          predicted,
          includeNetwork: ddiIncludeNetwork,
        });
        setDdiResult(result);
      } else {
        const scalar = (text: string, label: string): number | null => {
          const trimmed = text.trim();
          if (trimmed === "") {
            return null;
          }
          const value = Number(trimmed);
          if (!Number.isFinite(value)) {
            throw new Error(`${label} is not a finite number`);
          }
          return value;
        };
        const result = await pkpdApi.ddi({
          mode: "inhibition",
          ki: scalar(ddiKi, "Ki"),
          ic50: scalar(ddiIc50, "IC50"),
          substrateConc: scalar(ddiSubstrateConc, "substrate conc"),
          km: scalar(ddiKm, "Km"),
          inhibitorConc: scalar(ddiInhibitorConc, "the inhibitor conc [I]"),
          fm: scalar(ddiFm, "fm"),
          observedRatio: scalar(ddiObservedRatio, "the observed AUC ratio"),
          includeNetwork: ddiIncludeNetwork,
        });
        setDdiResult(result);
      }
    } catch (error) {
      setDdiError(describeError(error));
    } finally {
      setDdiBusy(false);
    }
  }, [
    ddiMode,
    ddiKi,
    ddiIc50,
    ddiSubstrateConc,
    ddiKm,
    ddiInhibitorConc,
    ddiFm,
    ddiObservedRatio,
    ddiObservedText,
    ddiPredictedText,
    ddiIncludeNetwork,
  ]);

  // PK-5 (the roadmap's row 40): the NLME estimation card's own
  // submit + result relay + the poppk diagnostics paste lane
  const parseNlmeRecords = useCallback((): NlmeRawRowView[] => {
    const rows: NlmeRawRowView[] = [];
    for (const line of nlmeRecordsText.split(/\n+/)) {
      const trimmed = line.trim();
      if (trimmed === "") {
        continue;
      }
      const cells = trimmed.split(/[\t,;]+/).map((c) => c.trim());
      if (cells.length !== 5) {
        throw new Error(
          `a records row needs 5 cells (ID, TIME_H, CONC_MG_L, DOSE_MG, ` +
            `WEIGHT_KG) -- got ${cells.length}: "${trimmed.slice(0, 40)}"`,
        );
      }
      const cells5 = cells.map(Number);
      // the 5-cell length is checked above; the finiteness check below
      // rejects NaN (a non-numeric cell) — the non-null assertions are
      // the length check's own guarantee
      const id = cells5[0]!;
      const time = cells5[1]!;
      const conc = cells5[2]!;
      const dose = cells5[3]!;
      const weight = cells5[4]!;
      if (
        !Number.isFinite(id) || !Number.isFinite(time) ||
        !Number.isFinite(conc) || !Number.isFinite(dose) ||
        !Number.isFinite(weight)
      ) {
        throw new Error(
          `a records row carries a non-numeric cell: "${trimmed.slice(0, 40)}"`,
        );
      }
      rows.push({
        ID: id, TIME_H: time, CONC_MG_L: conc, DOSE_MG: dose, WEIGHT_KG: weight,
      });
    }
    if (rows.length < 6) {
      throw new Error(
        `the records lane needs at least 6 rows (3 subjects x 2 ` +
          `observations) -- parsed ${rows.length}`,
      );
    }
    return rows;
  }, [nlmeRecordsText]);

  const handleNlmeFit = useCallback(async () => {
    setNlmeBusy(true);
    setNlmeError(null);
    setNlmeBody(null);
    setNlmeJobId(null);
    try {
      const response = await pkpdNlmeApi.nlmeFit({
        source: nlmeSource,
        seed: nlmeSeed,
        nSubjects: nlmeSubjects,
        records: nlmeSource === "records" ? parseNlmeRecords() : null,
        iterations: nlmeIterations,
        lr: 0.08,
        mode: nlmeMode,
      });
      if (response.mode === "sync") {
        setNlmeBody(response);
      } else {
        setNlmeJobId(response.job.job_id);
      }
    } catch (error) {
      setNlmeError(describeError(error));
    } finally {
      setNlmeBusy(false);
    }
  }, [nlmeSource, nlmeSeed, nlmeSubjects, nlmeIterations, nlmeMode, parseNlmeRecords]);

  const handleNlmeResult = useCallback((result: unknown) => {
    try {
      setNlmeBody(parseNlmeFitBody(result, "nlme fit job result"));
    } catch (error) {
      setNlmeError(describeError(error));
    }
  }, []);

  const handleNlmeDiagnostics = useCallback(async () => {
    setDiagBusy(true);
    setDiagError(null);
    setDiagResult(null);
    try {
      const numberList = (text: string, label: string): number[] => {
        const values: number[] = [];
        for (const token of text.split(/[\s,;]+/)) {
          if (token === "") {
            continue;
          }
          const value = Number(token);
          if (!Number.isFinite(value)) {
            throw new Error(`${label}: "${token}" is not a finite number`);
          }
          values.push(value);
        }
        return values;
      };
      const matrixRows = (text: string, label: string): number[][] => {
        const rows: number[][] = [];
        for (const line of text.split(/\n+/)) {
          const trimmed = line.trim();
          if (trimmed === "") {
            continue;
          }
          rows.push(numberList(trimmed, label));
        }
        return rows;
      };
      const etas =
        diagEtasText.trim() === "" ? null : matrixRows(diagEtasText, "the etas matrix");
      const omega =
        diagOmegaText.trim() === "" ? null : numberList(diagOmegaText, "the omega variances");
      const observed =
        diagObservedText.trim() === "" ? null : numberList(diagObservedText, "the observed list");
      const predicted =
        diagPredictedText.trim() === ""
          ? null
          : numberList(diagPredictedText, "the predicted list");
      const iwres =
        diagIwresText.trim() === "" ? null : numberList(diagIwresText, "the IWRES list");
      if (
        etas === null && omega === null && observed === null &&
        predicted === null && iwres === null
      ) {
        throw new Error(
          "give at least one diagnostics block (etas + omega variances, " +
            "observed + predicted, or IWRES)",
        );
      }
      const result = await pkpdNlmeApi.nlmeDiagnostics({
        etas,
        omegaVariances: omega,
        covariance: null,
        observed,
        predicted,
        iwres,
      });
      setDiagResult(result);
    } catch (error) {
      setDiagError(describeError(error));
    } finally {
      setDiagBusy(false);
    }
  }, [diagEtasText, diagOmegaText, diagObservedText, diagPredictedText, diagIwresText]);

  const handleSimulate = useCallback(async () => {
    clearSimResults();
    if (grid === null) {
      setSimError(
        "the time grid is not usable — start < stop and step > 0, all finite",
      );
      return;
    }
    if (modelKey === "population") {
      // the population lane's own submit (job or sync)
      setSimBusy(true);
      try {
        const theta = [
          Number(popThetaDose),
          Number(popThetaKa),
          Number(popThetaKe),
        ];
        if (theta.some((v) => !Number.isFinite(v))) {
          throw new Error("theta (dose, ka, ke) must be three finite numbers");
        }
        const omega = Number(popOmega);
        if (!Number.isFinite(omega)) {
          throw new Error("omega_diag must be a finite number");
        }
        const subjects = Number(popSubjects);
        const seed = Number(popSeed);
        const profiles = Number(popProfiles);
        if (
          !Number.isFinite(subjects) || !Number.isFinite(seed) ||
          !Number.isFinite(profiles)
        ) {
          throw new Error("n_subjects/seed/n_profiles must be finite");
        }
        assertPopulationBounds("population", theta, [omega], grid);
        const response = await pkpdApi.population({
          theta,
          omegaDiag: [omega],
          times: grid,
          nSubjects: subjects,
          seed,
          sigmaAdd: Number(popSigmaAdd),
          sigmaProp: Number(popSigmaProp),
          nProfiles: profiles,
          mode: popMode,
        });
        if (response.mode === "sync") {
          setPopBody(response);
        } else {
          setPopJobId(response.job.job_id);
        }
      } catch (error) {
        setPopError(describeError(error));
      } finally {
        setSimBusy(false);
      }
      return;
    }
    setSimBusy(true);
    try {
      assertTimesBounds(modelKey, grid);
      if (modelKey === "iv-bolus") {
        const c0 = Number(ivC0);
        const ke = Number(ivKe);
        if (!Number.isFinite(c0) || !Number.isFinite(ke)) {
          throw new Error("c0 and ke must be finite numbers");
        }
        setIvResult(await pkpdApi.ivBolus({ c0, ke, times: grid }));
      } else if (modelKey === "bateman") {
        const dose = Number(batDose);
        const ka = Number(batKa);
        const ke = Number(batKe);
        if (!Number.isFinite(dose) || !Number.isFinite(ka) || !Number.isFinite(ke)) {
          throw new Error("dose_per_volume, ka and ke must be finite numbers");
        }
        setBatResult(
          await pkpdApi.bateman({ dosePerVolume: dose, ka, ke, times: grid }),
        );
      } else if (modelKey === "superposition") {
        const dose = Number(batDose);
        const ka = Number(batKa);
        const ke = Number(batKe);
        const tau = Number(supTau);
        const doses = Number(supDoses);
        if (
          !Number.isFinite(dose) || !Number.isFinite(ka) || !Number.isFinite(ke) ||
          !Number.isFinite(tau) || !Number.isFinite(doses)
        ) {
          throw new Error("the superposition scalars must be finite numbers");
        }
        setSupResult(
          await pkpdApi.superposition({
            dosePerVolume: dose,
            ka,
            ke,
            times: grid,
            tau,
            nDoses: doses,
          }),
        );
      } else if (modelKey === "pbpk") {
        const dose = Number(pbDose);
        if (!Number.isFinite(dose)) {
          throw new Error("dose_mg must be a finite number");
        }
        setPbResult(
          await pkpdApi.pbpk({
            times: grid,
            doseMg: dose,
            route: pbRoute,
            ka: Number(pbKa),
            f: Number(pbF),
            bw: Number(pbBw),
            clint: Number(pbClink),
            fu: Number(pbFu),
            bp: Number(pbBp),
            kpLung: Number(pbKpLung),
            kpLiver: Number(pbKpLiver),
            kpKidney: Number(pbKpKidney),
            kpRest: Number(pbKpRest),
          }),
        );
      } else if (modelKey === "pd") {
        const concentrations = pdGrid
          .split(/[\s,]+/)
          .filter((cell) => cell !== "")
          .map(Number);
        if (concentrations.some((v) => !Number.isFinite(v))) {
          throw new Error("the PD concentration grid must be finite numbers");
        }
        if (concentrations.length < 1 || concentrations.length > 2000) {
          throw new Error(
            `the PD grid carries ${concentrations.length} points; the route's bounds are 1…2000`,
          );
        }
        setPdResult(
          await pkpdApi.pd({
            concentrations,
            e0: Number(pdE0),
            emax: Number(pdEmax),
            ec50: Number(pdEc50),
            hill: pdHill,
          }),
        );
      }
    } catch (error) {
      setSimError(describeError(error));
    } finally {
      setSimBusy(false);
    }
  }, [
    clearSimResults,
    grid,
    modelKey,
    ivC0,
    ivKe,
    batDose,
    batKa,
    batKe,
    supTau,
    supDoses,
    pbRoute,
    pbDose,
    pbKa,
    pbF,
    pbBw,
    pbClink,
    pbFu,
    pbBp,
    pbKpLung,
    pbKpLiver,
    pbKpKidney,
    pbKpRest,
    pdGrid,
    pdE0,
    pdEmax,
    pdEc50,
    pdHill,
    popThetaDose,
    popThetaKa,
    popThetaKe,
    popOmega,
    popSubjects,
    popSeed,
    popSigmaAdd,
    popSigmaProp,
    popProfiles,
    popMode,
  ]);

  // the population job's authoritative REST relay (§13)
  const handlePopulationResult = useCallback((result: unknown) => {
    try {
      setPopBody(parsePopulationBody(result, "population job result"));
    } catch (error) {
      setPopError(describeError(error));
    }
  }, []);

  // stage 5's live telemetry: the population job's per-batch
  // job.progress envelopes (progress-only — the body comes from the
  // REST relay)
  useEffect(() => {
    if (popJobId === null) {
      return;
    }
    const stream = getEventStream();
    const unsubscribe = stream.subscribe((envelope) => {
      if (envelope.job_id !== popJobId) {
        return;
      }
      if (envelope.event_type === "job.progress") {
        try {
          const payload = parseJobProgressPayload(
            envelope.payload,
            "job.progress",
          );
          setPopProgress((prev) => [...prev, payload]);
        } catch (error) {
          setPopError(describeError(error));
        }
      }
    });
    return unsubscribe;
  }, [popJobId]);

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

  // stage 7: the exposure figure — the curve the backend computed.
  // part25 Phase 7 — every lane charts the RESPONSE's own X (the
  // times the backend actually evaluated), never the UI's mutable
  // request-side grid and never an array index; the PD lane's Y is
  // never fabricated as 0.
  const activeCurve = useMemo((): { x: number; y: number }[] | null => {
    if (ivResult !== null) {
      return pairsFromSeries(ivResult.times, ivResult.concentration);
    }
    if (batResult !== null) {
      return pairsFromSeries(batResult.times, batResult.concentration);
    }
    if (supResult !== null) {
      return pairsFromSeries(supResult.times, supResult.concentration);
    }
    if (pbResult !== null) {
      return pairsFromSeries(
        pbResult.rows.map((row) => row.time),
        pbResult.rows.map((row) => row["C_plasma"]),
      );
    }
    if (popBody !== null) {
      return pairsFromSeries(popBody.times, popBody.summary.mean);
    }
    return null;
  }, [ivResult, batResult, supResult, pbResult, popBody]);

  const handleExposureFigure = useCallback(async () => {
    setFigureError(null);
    setExposureArtifact(null);
    setExposureDigest(null);
    try {
      if (activeCurve === null || activeCurve.length < 2) {
        throw new Error("run a simulation first — the figure draws only from real points");
      }
      const artifact = await pkpdApi.exposureFigure({
        times: activeCurve.map((p) => p.x),
        conc: activeCurve.map((p) => p.y),
        title: "PK/PD — concentration-time exposure profile",
        filename: "pkpd-exposure-profile",
        format: "PNG",
      });
      setExposureArtifact(artifact);
      setExposureDigest(await verifiedDownload(artifact));
    } catch (error) {
      setFigureError(describeError(error));
    }
  }, [activeCurve, verifiedDownload]);

  const handleResponseFigure = useCallback(async () => {
    setFigureError(null);
    setResponseArtifact(null);
    setResponseDigest(null);
    try {
      if (pdResult === null) {
        throw new Error("run the sigmoid Emax model first — the response curve is its own verdict");
      }
      const artifact = await pkpdApi.responseFigure({
        concentrations: pdResult.concentration,
        effect: pdResult.effect,
        title: "PK/PD — sigmoid Emax response curve",
        filename: "pkpd-response-curve",
        format: "PNG",
      });
      setResponseArtifact(artifact);
      setResponseDigest(await verifiedDownload(artifact));
    } catch (error) {
      setFigureError(describeError(error));
    }
  }, [pdResult, verifiedDownload]);

  // stage 8: the rows the export carries (per source, honestly)
  const exportRows = useMemo((): Record<string, unknown>[] => {
    if (exportSource === "curve") {
      if (activeCurve === null) {
        return [];
      }
      return activeCurve.map((p) => ({ time: p.x, concentration: p.y }));
    }
    if (exportSource === "pbpk-rows") {
      return pbResult === null
        ? []
        : pbResult.rows.map((row) => ({ ...row }));
    }
    if (exportSource === "pd-table") {
      return pdResult === null
        ? []
        : pdResult.concentration.map((c, i) => ({
            concentration: c,
            effect: pdResult.effect[i] ?? null,
          }));
    }
    // the NCA metrics + the terminal-phase diagnostics, flattened
    if (ncaResult === null) {
      return [];
    }
    const rows: Record<string, unknown>[] = NCA_SUMMARY_KEYS.map((key) => ({
      metric: key,
      value: ncaResult.summary[key],
    }));
    rows.push(
      { metric: "auc_trapezoid_linear", value: ncaResult.auc_trapezoid_linear },
      { metric: "auc_trapezoid_log", value: ncaResult.auc_trapezoid_log },
    );
    for (const [key, value] of Object.entries(ncaResult.terminal)) {
      rows.push({ metric: `terminal_${key}`, value });
    }
    return rows;
  }, [exportSource, activeCurve, pbResult, pdResult, ncaResult]);

  const handleExport = useCallback(async () => {
    setExportError(null);
    setExportArtifact(null);
    setExportDigest(null);
    try {
      if (exportRows.length === 0) {
        throw new Error("the export carries no rows — run the lane first");
      }
      if (exportRows.length > TABLE_EXPORT_MAX_ROWS) {
        throw new Error(
          `the export carries ${exportRows.length} rows; the backend's own cap is ${TABLE_EXPORT_MAX_ROWS} (narrow the time grid)`,
        );
      }
      const artifact = await pkpdApi.exportTable({
        rows: exportRows,
        format: exportFormat,
        filename: `pkpd-${exportSource}`,
      });
      setExportArtifact(artifact);
      setExportDigest(await verifiedDownload(artifact));
    } catch (error) {
      setExportError(describeError(error));
    }
  }, [exportRows, exportFormat, exportSource, verifiedDownload]);

  // part26 R02 — the honest per-stage status for the nav rail + the
  // Overview: "done" only when the stage produced a real result,
  // "in-progress" only while one of its lanes is busy — never a
  // fabricated progress marker
  const stageStatus = useMemo<Record<string, WorkflowStageStatus>>(
    () => ({
      import: bridgeBusy
        ? "in-progress"
        : series !== null
          ? "done"
          : "todo",
      inspect:
        ncaBusy || ssBusy
          ? "in-progress"
          : ncaResult !== null || ssResult !== null
            ? "done"
            : "todo",
      "select-model": catalog !== null ? "done" : "todo",
      configure: sensBusy
        ? "in-progress"
        : sensResult !== null
          ? "done"
          : "todo",
      fit:
        odeBusy || simBusy
          ? "in-progress"
          : odeResult !== null ||
              ivResult !== null ||
              batResult !== null ||
              supResult !== null ||
              pbResult !== null ||
              pdResult !== null
            ? "done"
            : "todo",
      diagnostics:
        ddiBusy || nlmeBusy || diagBusy
          ? "in-progress"
          : ddiResult !== null || nlmeBody !== null || diagResult !== null
            ? "done"
            : "todo",
      visualize:
        exposureArtifact !== null || responseArtifact !== null
          ? "done"
          : "todo",
      export: exportArtifact !== null ? "done" : "todo",
    }),
    [
      bridgeBusy,
      series,
      ncaBusy,
      ssBusy,
      ncaResult,
      ssResult,
      catalog,
      sensBusy,
      sensResult,
      odeBusy,
      simBusy,
      odeResult,
      ivResult,
      batResult,
      supResult,
      pbResult,
      pdResult,
      ddiBusy,
      nlmeBusy,
      diagBusy,
      ddiResult,
      nlmeBody,
      diagResult,
      exposureArtifact,
      responseArtifact,
      exportArtifact,
    ],
  );

  // -- the render ------------------------------------------------------

  const seriesView = useMemo(
    () =>
      series === null
        ? null
        : series.map((p) => ({ time: p.time, conc: p.conc })),
    [series],
  );

  return (
    <WorkflowShell
      workflowId="pkpd"
      title="PK/PD"
      purpose="Import Data → Inspect → Select Model → Configure Parameters → Fit/Simulate → Diagnostics → Exposure/Response Visualization → Export — every lane the REAL pharmacometrics backend."
      boundaryNotice="Research pharmacometrics — the computed exposures, fits and interaction estimates are research outputs, never clinical dosing or therapeutic guidance."
      stages={PKPD_STAGES}
      stageStatus={stageStatus}
      activeStage={stage}
      onStageChange={(id) => setStage(id as PkpdStageId)}
    >
      {/* stage 1: Import Data */}
      {stage === "import" && (
        <>
      <div className="mb-6">
        {/* part16 §8 (Phase 5): the workspace's demo-data entry point —
            a series load fills stage one's series textarea verbatim */}
        <DemoDataSection
          workflow="pkpd"
          onSeriesLoaded={(payload) => {
            setSeriesText(
              payload.times
                .map((time, index) => `${time} ${payload.conc[index]}`)
                .join("\n"),
            );
            setSeries(null);
            setSeriesError(null);
            setNcaResult(null);
          }}
        />
      </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Concentration-time series</CardTitle>
            <CardDescription>
              The observed plasma concentrations against time — one
              "time conc" pair per line, the input every
              non-compartmental lane below reads. The backend&apos;s own
              validator stays the authority — a bad series is its
              honest 422, surfaced verbatim.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <textarea
              value={seriesText}
              onChange={(event) => setSeriesText(event.target.value)}
              rows={7}
              spellCheck={false}
              placeholder={"time conc\n0 8.0\n0.25 6.9\n…"}
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
            />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button onClick={handleImport}>Import series</Button>
              <Button variant="outline" onClick={loadSample}>
                Load single-dose sample
              </Button>
              <Button variant="outline" onClick={loadSsSample}>
                Load steady-state 0…τ sample
              </Button>
            </div>
            {seriesError ? <div className="mt-3"><ErrorBanner message={seriesError} /></div> : null}
            {seriesView !== null ? (
              <div className="mt-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {seriesView.length} points imported · t {formatValue(seriesView[0]?.time)}–
                  {formatValue(seriesView[seriesView.length - 1]?.time)} · C{" "}
                  {formatValue(Math.min(...seriesView.map((p) => p.conc)))}–
                  {formatValue(Math.max(...seriesView.map((p) => p.conc)))}
                </p>
                <div className="mt-2 max-h-48 overflow-auto rounded-md border border-[var(--color-border)]">
                  <table className="w-full border-collapse text-[11px]">
                    <thead className="sticky top-0 bg-[var(--color-muted)]">
                      <tr>
                        <th className="px-2 py-1 text-left font-medium">time</th>
                        <th className="px-2 py-1 text-left font-medium">conc</th>
                      </tr>
                    </thead>
                    <tbody>
                      {seriesView.map((p, i) => (
                        <tr key={i} className="odd:bg-[var(--color-muted)]/40">
                          <td className="px-2 py-0.5">{formatValue(p.time)}</td>
                          <td className="px-2 py-0.5">{formatValue(p.conc)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="text-base">Registered dataset bridge</CardTitle>
            <CardDescription>
              A registered dataset&apos;s own time/concentration columns —
              the same bounded column() bridge every other workspace
              rides (PK-1); the paste lane above stays the free-form
              lane. A non-numeric column is the backend&apos;s own 422,
              surfaced verbatim; a null cell is a row-labeled error,
              never a silent zero.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <select
              aria-label="the registered dataset"
              value={bridgeDataset?.dataset_id ?? ""}
              onChange={(event) => void selectBridgeDataset(event.target.value)}
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
            >
              <option value="">select a registered dataset…</option>
              {datasets.map((entry) => (
                <option key={entry.dataset_id} value={entry.dataset_id}>
                  {entry.name} · {entry.shape[0]} rows · {entry.columns.length} columns
                </option>
              ))}
            </select>
            {datasets.length === 0 && registryError === null ? (
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                No datasets registered yet — import one in the Datasets workspace.
              </p>
            ) : null}
            {registryError !== null ? (
              <div className="mt-2">
                <ErrorBanner message={registryError} />
              </div>
            ) : null}
            {bridgeDataset !== null ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-xs text-[var(--color-muted-foreground)]">
                  times column
                  <select
                    aria-label="the times column"
                    value={bridgeTimeColumn}
                    onChange={(event) => setBridgeTimeColumn(event.target.value)}
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm text-[var(--color-foreground)]"
                  >
                    <option value="">select the times column…</option>
                    {bridgeDataset.columns.map((column) => (
                      <option key={column} value={column}>
                        {column}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-xs text-[var(--color-muted-foreground)]">
                  concentration column
                  <select
                    aria-label="the concentration column"
                    value={bridgeConcColumn}
                    onChange={(event) => setBridgeConcColumn(event.target.value)}
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm text-[var(--color-foreground)]"
                  >
                    <option value="">select the concentration column…</option>
                    {bridgeDataset.columns.map((column) => (
                      <option key={column} value={column}>
                        {column}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ) : null}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button
                disabled={
                  bridgeBusy ||
                  bridgeDataset === null ||
                  bridgeTimeColumn === "" ||
                  bridgeConcColumn === ""
                }
                onClick={() => void handleBridgeImport()}
              >
                {bridgeBusy ? "Pulling columns…" : "Import from dataset"}
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                both columns ride the bounded column bridge (the 500-row
                cap); the paired lines also fill the textarea above
              </span>
            </div>
            {bridgeNote !== null ? (
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                {bridgeNote}
              </p>
            ) : null}
            {bridgeError !== null ? (
              <div className="mt-2">
                <ErrorBanner message={bridgeError} />
              </div>
            ) : null}
          </CardContent>
        </Card>
      </>
      )}

      {/* stage 2: Inspect */}
      {stage === "inspect" && (
        <>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Non-compartmental analysis</CardTitle>
            <CardDescription>
              Model-independent exposure metrics straight off the observed
              curve — peak concentration and its time, trapezoidal AUC
              (linear and log variants), and the terminal-phase λz
              regression with its honest r² and span verdict. The
              engine&apos;s own terminal-phase selection decides, never a
              client-side guess.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={() => void handleNca()} disabled={ncaBusy || series === null}>
                {ncaBusy ? "running…" : "Run NCA"}
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {series === null
                  ? "import a series in stage one first"
                  : `${series.length} points · the series the backend sees`}
              </span>
            </div>
            {ncaError ? <div className="mt-3"><ErrorBanner message={ncaError} /></div> : null}
            {ncaResult !== null ? (
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <div className="rounded-md border border-[var(--color-border)] p-3">
                  <p className="text-xs font-semibold text-[var(--color-foreground)]">
                    nca_summary
                  </p>
                  <table className="mt-2 w-full text-[11px]">
                    <tbody>
                      {NCA_SUMMARY_KEYS.map((key) => (
                        <tr key={key}>
                          <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                            {NCA_SUMMARY_HELP[key] !== undefined ? (
                              <HelpTerm term={NCA_SUMMARY_HELP[key]} label={key} />
                            ) : (
                              key
                            )}
                          </td>
                          <td className="py-0.5 text-right">{formatValue(ncaResult.summary[key])}</td>
                        </tr>
                      ))}
                      <tr>
                        <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                          <HelpTerm term="auc_pk" label="auc_trapezoid_linear" />
                        </td>
                        <td className="py-0.5 text-right">
                          {formatValue(ncaResult.auc_trapezoid_linear)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                          <HelpTerm term="auc_pk" label="auc_trapezoid_log" />
                        </td>
                        <td className="py-0.5 text-right">
                          {ncaResult.auc_trapezoid_log === null
                            ? "null (a non-positive conc point)"
                            : formatValue(ncaResult.auc_trapezoid_log)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div className="rounded-md border border-[var(--color-border)] p-3">
                  <p className="text-xs font-semibold text-[var(--color-foreground)]">
                    terminal phase ({ncaResult.terminal.method})
                  </p>
                  <table className="mt-2 w-full text-[11px]">
                    <tbody>
                      <tr>
                        <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">points</td>
                        <td className="py-0.5 text-right">
                          [{ncaResult.terminal.start_index}…{ncaResult.terminal.end_index}] ·{" "}
                          {ncaResult.terminal.n_points}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">lambda_z</td>
                        <td className="py-0.5 text-right">{formatValue(ncaResult.terminal.lambda_z)}</td>
                      </tr>
                      <tr>
                        <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">
                          <HelpTerm term="half_life" label="half_life" />
                        </td>
                        <td className="py-0.5 text-right">{formatValue(ncaResult.terminal.half_life)}</td>
                      </tr>
                      <tr>
                        <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">r2 / r2_adj</td>
                        <td className="py-0.5 text-right">
                          {formatValue(ncaResult.terminal.r2)} / {formatValue(ncaResult.terminal.r2_adj)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">span_half_lives</td>
                        <td className="py-0.5 text-right">
                          {formatValue(ncaResult.terminal.span_half_lives)}
                          {ncaResult.terminal.span_low ? " — span_low (the backend's own warning)" : ""}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">clast_pred</td>
                        <td className="py-0.5 text-right">{formatValue(ncaResult.terminal.clast_pred)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="text-base">Steady-state interval metrics</CardTitle>
            <CardDescription>
              POST /api/v1/pkpd/steady-state — one 0…τ interval&apos;s NCA
              (legitimate zeros are data here: troughs and not-yet-absorbed
              segments).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-end gap-3">
              {/* part23 Stage D §6.3 — the dosing interval: standard
                  regimen suggestions, the route's own open-lower/
                  closed-upper bounds. */}
              <SuggestedValueInput
                label="Dosing interval (tau)"
                explanation="The fixed dosing interval the steady-state interval extrapolates — q8h, q12h, and once-daily are the standard regimens."
                value={ssTau}
                onChange={(value) => {
                  if (value !== null) {
                    setSsTau(value);
                  }
                }}
                suggestions={[8, 12, 24]}
                max={10000}
                step={1}
                unit="h"
                defaultValue={12}
              />
              <ParamInput label="dose (optional)" value={ssDose} onChange={setSsDose} hint="null when blank" />
              <ParamInput label="lambda_z (optional)" value={ssLambdaZ} onChange={setSsLambdaZ} hint="null when blank" />
              <Button onClick={() => void handleSteadyState()} disabled={ssBusy || series === null}>
                {ssBusy ? "running…" : "Run steady-state"}
              </Button>
            </div>
            {ssError ? <div className="mt-3"><ErrorBanner message={ssError} /></div> : null}
            {ssResult !== null ? (
              <div className="mt-3 rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  interval metrics (τ = {formatValue(ssResult.tau)})
                </p>
                <table className="mt-2 w-full text-[11px]">
                  <tbody>
                    {STEADY_STATE_KEYS.map((key) => (
                      <tr key={key}>
                        <td className="py-0.5 pr-2 text-[var(--color-muted-foreground)]">{key}</td>
                        <td className="py-0.5 text-right">{formatValue(ssResult.metrics[key])}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </>
      )}

      {/* stage 3: Select Model */}
      {stage === "select-model" && (
        <>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Model catalog</CardTitle>
            <CardDescription>
              GET /api/v1/pkpd/catalog — four groups, each row naming the
              backend functions it wraps. The PK/PD models this toolkit
              actually supports, stated by the backend itself.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {catalogError ? <ErrorBanner message={catalogError} /> : null}
            {catalog === null && catalogError === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                fetching the catalog…
              </p>
            ) : null}
            {catalog !== null ? (
              <div className="grid gap-2">
                {catalog.groups.map((group) => (
                  <div
                    key={group.group}
                    className="rounded-md border border-[var(--color-border)] p-3"
                  >
                    <p className="text-xs font-semibold text-[var(--color-foreground)]">
                      {group.group} — {group.backend}
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                      routes: {group.routes.join(" ")}
                    </p>
                  </div>
                ))}
              </div>
            ) : null}
            <div className="mt-4 flex flex-wrap gap-2">
              {(
                [
                  ["iv-bolus", "IV bolus (1-compartment)"],
                  ["bateman", "Oral 1-compartment (Bateman)"],
                  ["superposition", "Repeat-dose superposition"],
                  ["pbpk", "Minimal PBPK (5-compartment)"],
                  ["pd", "Pharmacodynamic (sigmoid Emax)"],
                  ["population", "Population simulation (IIV on ka)"],
                ] as readonly [ModelKey, string][]
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex cursor-pointer items-center gap-2 rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs"
                >
                  <input
                    type="radio"
                    name="pkpd-model"
                    checked={modelKey === key}
                    onChange={() => {
                      setModelKey(key);
                      clearSimResults();
                    }}
                  />
                  {label}
                </label>
              ))}
            </div>
          </CardContent>
        </Card>
      </>
      )}

      {/* stage 4: Configure Parameters */}
      {stage === "configure" && (
        <>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {modelKey === "iv-bolus"
                ? "IV bolus parameters"
                : modelKey === "bateman"
                  ? "Bateman parameters"
                  : modelKey === "superposition"
                    ? "Superposition parameters"
                    : modelKey === "pbpk"
                      ? "Minimal PBPK parameters"
                      : modelKey === "pd"
                        ? "Sigmoid Emax parameters"
                        : "Population simulation parameters"}
            </CardTitle>
            <CardDescription>
              The value bounds are the backend&apos;s own honest 422s — a
              scientific verdict, surfaced verbatim, never a client-side
              guess.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-3">
              <ParamInput label="grid start (h)" value={gridStart} onChange={setGridStart} />
              <ParamInput label="grid stop (h)" value={gridStop} onChange={setGridStop} />
              <ParamInput label="grid step (h)" value={gridStep} onChange={setGridStep} />
            </div>
            {grid === null ? (
              <p className="mt-2 text-xs text-[var(--color-destructive)]">
                the time grid is not usable — start &lt; stop and step &gt; 0
              </p>
            ) : (
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                {grid.length} grid points (the shared simulation grid)
              </p>
            )}
            {modelKey === "iv-bolus" ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <ParamInput label="c0 (initial conc)" value={ivC0} onChange={setIvC0} min={0} />
                <ParamInput label="ke (1/h)" value={ivKe} onChange={setIvKe} min={0.001} max={10} />
              </div>
            ) : null}
            {modelKey === "bateman" || modelKey === "superposition" || modelKey === "population" ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {modelKey === "population" ? (
                  <ParamInput label="theta[0] dose_per_volume" value={popThetaDose} onChange={setPopThetaDose} min={0} />
                ) : (
                  <ParamInput label="dose per volume" value={batDose} onChange={setBatDose} min={0} />
                )}
                {modelKey === "population" ? (
                  <ParamInput label="theta[1] ka (1/h)" value={popThetaKa} onChange={setPopThetaKa} min={0.001} max={100} />
                ) : (
                  <ParamInput label="ka (1/h)" value={batKa} onChange={setBatKa} min={0.001} max={100} />
                )}
                {modelKey === "population" ? (
                  <ParamInput label="theta[2] ke (1/h)" value={popThetaKe} onChange={setPopThetaKe} min={0.001} max={100} />
                ) : (
                  <ParamInput label="ke (1/h)" value={batKe} onChange={setBatKe} min={0.001} max={100} />
                )}
              </div>
            ) : null}
            {modelKey === "superposition" ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <ParamInput label="tau (dosing interval)" value={supTau} onChange={setSupTau} min={0.01} />
                <ParamInput label="n_doses" value={supDoses} onChange={setSupDoses} min={1} max={1000} step="1" />
              </div>
            ) : null}
            {modelKey === "pbpk" ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <ParamInput label="dose_mg" value={pbDose} onChange={setPbDose} min={0.01} />
                <label className="flex flex-col gap-1">
                  route
                  <select
                    value={pbRoute}
                    onChange={(event) =>
                      setPbRoute(event.target.value === "oral" ? "oral" : "iv")
                    }
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                  >
                    <option value="iv">iv</option>
                    <option value="oral">oral</option>
                  </select>
                </label>
                <ParamInput label="ka (oral, 1/h)" value={pbKa} onChange={setPbKa} min={0.001} />
                <ParamInput label="f (bioavailability)" value={pbF} onChange={setPbF} min={0.01} max={1} />
                <ParamInput label="bw (kg)" value={pbBw} onChange={setPbBw} min={0.1} />
                <ParamInput label="CLint (L/h)" value={pbClink} onChange={setPbClink} min={0.01} />
                <ParamInput label="fu (unbound fraction)" value={pbFu} onChange={setPbFu} min={0.01} max={1} />
                <ParamInput label="bp (blood:plasma)" value={pbBp} onChange={setPbBp} min={0.01} />
                <ParamInput label="Kp lung" value={pbKpLung} onChange={setPbKpLung} min={0.01} />
                <ParamInput label="Kp liver" value={pbKpLiver} onChange={setPbKpLiver} min={0.01} />
                <ParamInput label="Kp kidney" value={pbKpKidney} onChange={setPbKpKidney} min={0.01} />
                <ParamInput label="Kp rest" value={pbKpRest} onChange={setPbKpRest} min={0.01} />
              </div>
            ) : null}
            {modelKey === "pd" ? (
              <div className="mt-3">
                <label className="flex flex-col gap-1">
                  concentration grid (whitespace separated)
                  <input
                    value={pdGrid}
                    onChange={(event) => setPdGrid(event.target.value)}
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
                  />
                </label>
                <div className="mt-3 grid gap-3 sm:grid-cols-4">
                  <ParamInput label="e0 (baseline)" value={pdE0} onChange={setPdE0} />
                  <ParamInput label="emax" value={pdEmax} onChange={setPdEmax} />
                  <ParamInput label="ec50" value={pdEc50} onChange={setPdEc50} min={0.01} />
                  {/* part23 Stage D §6.3 — the sigmoidicity exponent:
                      the route's own bounds (open lower, closed 20). */}
                  <SuggestedValueInput
                    label="Hill coefficient"
                    explanation="The sigmoidicity exponent of the Emax curve — 1 is the plain hyperbola, higher values steepen the switch (the route accepts up to 20)."
                    value={pdHill}
                    onChange={(value) => {
                      if (value !== null) {
                        setPdHill(value);
                      }
                    }}
                    suggestions={[0.5, 1, 2, 3]}
                    max={20}
                    step={0.1}
                    defaultValue={1}
                  />
                </div>
              </div>
            ) : null}
            {modelKey === "population" ? (
              <div className="mt-3">
                <div className="grid gap-3 sm:grid-cols-4">
                  <ParamInput label="omega_diag[0] (IIV var)" value={popOmega} onChange={setPopOmega} hint=">= 0 — the route's own 422 otherwise" />
                  <ParamInput label="n_subjects" value={popSubjects} onChange={setPopSubjects} min={10} max={20000} step="1" />
                  <ParamInput label="seed" value={popSeed} onChange={setPopSeed} min={0} step="1" />
                  <ParamInput label="n_profiles" value={popProfiles} onChange={setPopProfiles} min={0} max={10} step="1" />
                  <ParamInput label="sigma_add" value={popSigmaAdd} onChange={setPopSigmaAdd} min={0} />
                  <ParamInput label="sigma_prop" value={popSigmaProp} onChange={setPopSigmaProp} min={0} />
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <span className="text-xs text-[var(--color-muted-foreground)]">mode:</span>
                  {(["job", "sync"] as const).map((mode) => (
                    <label key={mode} className="flex cursor-pointer items-center gap-1 text-xs">
                      <input
                        type="radio"
                        name="pop-mode"
                        checked={popMode === mode}
                        onChange={() => setPopMode(mode)}
                      />
                      {mode}
                    </label>
                  ))}
                  <span className="text-xs text-[var(--color-muted-foreground)]">
                    job is the default — the COMPLETED job&apos;s REST result
                    is authoritative
                  </span>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>

        {/* PK-4 — the parameter-sensitivity card (the roadmap's row
            30): the OSP-Suite tornado lane over the closed-form models'
            own parameters — which covariate drives exposure is the
            question this card answers with the engine's own
            elasticities. */}
        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="text-base">Parameter sensitivity</CardTitle>
            <CardDescription>
              POST /api/v1/pkpd/sensitivity — the REAL OSP-Suite
              sensitivity workflow: every parameter varies symmetrically
              at ±10% (2 steps, the OSP defaults) and the engine answers
              the elasticity d ln(PK)/d ln(p) per parameter in its own
              sa.csv schema, the cumulative-0.9 tornado ranking, and
              the 31-entry standard-PK-parameter registry. The value
              bounds stay the backend&apos;s own honest 422s.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="flex flex-col gap-1">
                model
                <select
                  value={sensModel}
                  aria-label="the sensitivity model"
                  onChange={(event) => {
                    const next =
                      event.target.value === "bateman" ? "bateman" : "iv-bolus";
                    setSensModel(next);
                    if (!SENSITIVITY_METRICS[next].includes(sensPkParameter)) {
                      setSensPkParameter("AUC_inf");
                    }
                    setSensResult(null);
                    setSensError(null);
                  }}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                >
                  <option value="iv-bolus">iv-bolus</option>
                  <option value="bateman">bateman</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                pk_parameter
                <select
                  value={sensPkParameter}
                  aria-label="the sensitivity PK parameter"
                  onChange={(event) => {
                    setSensPkParameter(event.target.value);
                    setSensResult(null);
                    setSensError(null);
                  }}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                >
                  {SENSITIVITY_METRICS[sensModel].map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </label>
              <ParamInput label="dose" value={sensDose} onChange={setSensDose} min={0.01} />
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-4">
              <ParamInput label="CL (L/h)" value={sensCl} onChange={setSensCl} min={0.001} />
              <ParamInput label="V (L)" value={sensV} onChange={setSensV} min={0.001} />
              {sensModel === "bateman" ? (
                <>
                  <ParamInput label="ka (1/h, bateman)" value={sensKa} onChange={setSensKa} min={0.001} />
                  <ParamInput
                    label="F (optional)"
                    value={sensF}
                    onChange={setSensF}
                    min={0.01}
                    max={1}
                    hint="blank = the route's own 1.0 default"
                  />
                </>
              ) : null}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button onClick={() => void handleSensitivity()} disabled={sensBusy}>
                {sensBusy ? "running…" : "Run sensitivity"}
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {SENSITIVITY_METRICS[sensModel].length} supported PK parameters
                for {sensModel} · the registry rides the answer
              </span>
            </div>
            {sensError !== null ? (
              <div className="mt-3"><ErrorBanner message={sensError} /></div>
            ) : null}
            {sensResult !== null ? (
              <div className="mt-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {sensResult.model} · {sensResult.rows.length} parameters ·
                  output {sensResult.output_path} · POST /api/v1/pkpd/sensitivity
                </p>
                <PlotlyFigure
                  data={sensTornadoTraces}
                  layout={{
                    xaxis: {
                      title: {
                        text: `elasticity d ln(${sensResult.pk_parameter}) / d ln(p) — dimensionless`,
                      },
                      // part25 Phase 7 — the signed-effect contract's
                      // zero baseline: elasticity 0 is the no-effect
                      // line every bar is read against
                      zeroline: true,
                      zerolinewidth: 1,
                    },
                    yaxis: { title: { text: "parameter" } },
                    margin: { l: 56, r: 12, t: 8, b: 40 },
                    // part25 Phase 7 — the explicit zero baseline the
                    // tornado schema requires (a full-height line at
                    // elasticity 0, drawn under the bars)
                    shapes: [
                      {
                        type: "line",
                        xref: "x",
                        yref: "paper",
                        x0: 0,
                        x1: 0,
                        y0: 0,
                        y1: 1,
                        line: { color: "var(--chart-5)", width: 1 },
                      },
                    ],
                  }}
                  height={240}
                  ariaLabel={`the ${sensResult.pk_parameter} sensitivity tornado over ${sensResult.rows.length} parameters (signed elasticity on X, zero baseline at 0)`}
                />
                <div className="mt-2 max-h-64 overflow-auto rounded-md border border-[var(--color-border)]">
                  <table className="w-full border-collapse text-[11px]">
                    <thead className="sticky top-0 bg-[var(--color-muted)]">
                      <tr>
                        <th className="px-2 py-1 text-left font-medium">Parameter</th>
                        <th className="px-2 py-1 text-left font-medium">PKParameter</th>
                        <th className="px-2 py-1 text-right font-medium">Value (elasticity)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sensRankedRows.map((row) => (
                        <tr key={row.Parameter} className="odd:bg-[var(--color-muted)]/40">
                          <td className="px-2 py-0.5">{row.Parameter}</td>
                          <td className="px-2 py-0.5">{row.PKParameter}</td>
                          <td className="px-2 py-0.5 text-right">{formatValue(row.Value)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  the cumulative-0.9 filter keeps{" "}
                  {sensResult.thresholded_rows.length} of{" "}
                  {sensResult.rows.length} rows:{" "}
                  {sensResult.thresholded_rows
                    .map((row) => row.Parameter)
                    .join(" · ")}
                </p>
                <div className="mt-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSensRegistryOpen(!sensRegistryOpen)}
                  >
                    {sensRegistryOpen
                      ? "Hide the PK-parameter registry"
                      : `Show the PK-parameter registry (${sensResult.registry.length} entries)`}
                  </Button>
                  {sensRegistryOpen ? (
                    <div className="mt-2 max-h-96 overflow-y-auto rounded-md border border-[var(--color-border)]">
                      <table className="w-full border-collapse text-[11px]">
                        <thead className="sticky top-0 bg-[var(--color-muted)]">
                          <tr>
                            <th className="px-2 py-1 text-left font-medium">name</th>
                            <th className="px-2 py-1 text-left font-medium">displayName</th>
                            <th className="px-2 py-1 text-left font-medium">mode</th>
                            <th className="px-2 py-1 text-left font-medium">dimension</th>
                          </tr>
                        </thead>
                        <tbody>
                          {sensResult.registry.map((row) => (
                            <tr key={row.name} className="odd:bg-[var(--color-muted)]/40">
                              <td className="px-2 py-0.5">{row.name}</td>
                              <td className="px-2 py-0.5">{row.displayName}</td>
                              <td className="px-2 py-0.5">{row.mode}</td>
                              <td className="px-2 py-0.5">{row.dimension}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </>
      )}

      {/* stage 5: Fit/Simulate */}
      {stage === "fit" && (
        <>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Run the model</CardTitle>
            <CardDescription>
              {modelKey === "population"
                ? "POST /api/v1/pkpd/population — the seeded simulate_population with IIV on ka; job mode batches 50 subjects per progress envelope, cancelling is native (CANCELLED, never FAILED)."
                : modelKey === "pd"
                  ? "POST /api/v1/pkpd/pd — the sigmoid Emax effect_table (the response curve is the engine's own verdict)."
                  : `POST /api/v1/pkpd/${modelKey} — the analytical model curve over the configured grid.`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={() => void handleSimulate()} disabled={simBusy}>
                {simBusy ? "running…" : "Simulate"}
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {modelKey === "population"
                  ? `${popSubjects} subjects · ${popMode} mode`
                  : `${grid?.length ?? 0} grid points`}
              </span>
            </div>
            {simError ? <div className="mt-3"><ErrorBanner message={simError} /></div> : null}
            {popError ? <div className="mt-3"><ErrorBanner message={popError} /></div> : null}

            {popJobId !== null ? (
              <div className="mt-3">
                <JobRunCard
                  jobId={popJobId}
                  resultLabel="the population body relay"
                  onResult={handlePopulationResult}
                />
                {popProgress.length > 0 ? (
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    {popProgress.length} job.progress envelopes · last:{" "}
                    {popProgress[popProgress.length - 1]?.progress}% ·{" "}
                    {popProgress[popProgress.length - 1]?.stage}
                  </p>
                ) : (
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    the backend&apos;s own progress callback drives one
                    job.progress envelope per 50-subject batch
                  </p>
                )}
              </div>
            ) : null}

            {ivResult !== null ? (
              <div className="mt-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  one-compartment IV bolus · c0 {formatValue(ivResult.c0)} mg/L · ke{" "}
                  {formatValue(ivResult.ke)} 1/h · {ivResult.n_points} points · time (h)
                  → concentration (mg/L) · POST /api/v1/pkpd/iv-bolus
                </p>
                <CurveFigure
                  points={pairsFromSeries(ivResult.times, ivResult.concentration)}
                  xLabel="time (h)"
                  yLabel="concentration (mg/L)"
                />
              </div>
            ) : null}
            {batResult !== null ? (
              <div className="mt-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  one-compartment oral (bateman) · dose/V {formatValue(batResult.dose_per_volume)} mg/L ·
                  ka {formatValue(batResult.ka)} 1/h · ke {formatValue(batResult.ke)} 1/h ·{" "}
                  {batResult.n_points} points · time (h) → concentration (mg/L) ·
                  POST /api/v1/pkpd/bateman
                </p>
                <CurveFigure
                  points={pairsFromSeries(batResult.times, batResult.concentration)}
                  xLabel="time (h)"
                  yLabel="concentration (mg/L)"
                />
              </div>
            ) : null}
            {supResult !== null ? (
              <div className="mt-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  oral superposition · τ {formatValue(supResult.tau)} h · {supResult.n_doses} doses ·{" "}
                  {supResult.n_points} points · time (h) → concentration (mg/L) ·
                  POST /api/v1/pkpd/superposition
                </p>
                <CurveFigure
                  points={pairsFromSeries(supResult.times, supResult.concentration)}
                  xLabel="time (h)"
                  yLabel="concentration (mg/L)"
                />
              </div>
            ) : null}
            {pbResult !== null ? (
              <div className="mt-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  minimal PBPK ({pbResult.route}) · {formatValue(pbResult.dose_mg)} mg ·{" "}
                  {pbResult.compartments.join(" ")} + C_plasma ·{" "}
                  {pbResult.n_points} rows · time (h) → C_plasma (mg/L) ·
                  POST /api/v1/pkpd/pbpk
                </p>
                <CurveFigure
                  points={pairsFromSeries(
                    pbResult.rows.map((row) => row.time),
                    pbResult.rows.map((row) => row["C_plasma"]),
                  )}
                  xLabel="time (h)"
                  yLabel="C_plasma (mg/L)"
                />
                <div className="mt-2 max-h-64 overflow-auto rounded-md border border-[var(--color-border)]">
                  <table className="w-full border-collapse text-[11px]">
                    <thead className="sticky top-0 bg-[var(--color-muted)]">
                      <tr>
                        <th className="px-2 py-1 text-left font-medium">time</th>
                        {pbResult.compartments.map((c) => (
                          <th key={c} className="px-2 py-1 text-left font-medium">{c}</th>
                        ))}
                        <th className="px-2 py-1 text-left font-medium">C_plasma</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pbResult.rows.map((row, i) => (
                        <tr key={i} className="odd:bg-[var(--color-muted)]/40">
                          <td className="px-2 py-0.5">{formatValue(row.time)}</td>
                          {pbResult.compartments.map((c) => (
                            <td key={c} className="px-2 py-0.5">{formatValue(row[c])}</td>
                          ))}
                          <td className="px-2 py-0.5">{formatValue(row["C_plasma"])}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
            {pdResult !== null ? (
              <div className="mt-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  sigmoid Emax · e0 {formatValue(pdResult.e0)} · emax {formatValue(pdResult.emax)} ·
                  ec50 {formatValue(pdResult.ec50)} · hill {formatValue(pdResult.hill)} ·{" "}
                  {pdResult.n_points} points · concentration (mg/L) → effect (model units) ·
                  POST /api/v1/pkpd/pd
                </p>
                <CurveFigure
                  points={pairsFromSeries(pdResult.concentration, pdResult.effect)}
                  xLabel="concentration (mg/L)"
                  yLabel="effect (model units)"
                />
              </div>
            ) : null}
            {popBody !== null ? (
              <div className="mt-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  population simulation · {popBody.n_subjects} subjects · {popBody.n_times} grid points ·
                  seed {popBody.seed} · mean/p5/p95 +{" "}
                  {popBody.subject_profiles.length} subject profiles · time (h) →
                  concentration (mg/L)
                </p>
                {/* part25 Phase 7 — the response's OWN three series over
                    the response's OWN grid (mean solid, the percentile
                    bands dashed); never the mutable request-side grid */}
                <CurveFigure
                  points={pairsFromSeries(popBody.times, popBody.summary.mean)}
                  series={[
                    {
                      name: "mean",
                      points: pairsFromSeries(popBody.times, popBody.summary.mean),
                    },
                    {
                      name: "p5",
                      dashed: true,
                      points: pairsFromSeries(popBody.times, popBody.summary.p5),
                    },
                    {
                      name: "p95",
                      dashed: true,
                      points: pairsFromSeries(popBody.times, popBody.summary.p95),
                    },
                  ]}
                  xLabel="time (h)"
                  yLabel="concentration (mg/L)"
                />
                <div className="mt-2 grid gap-2 md:grid-cols-2">
                  <div className="rounded-md border border-[var(--color-border)] p-3">
                    <p className="text-xs font-semibold text-[var(--color-foreground)]">
                      the p5/p95 envelope (the first/last third of the grid)
                    </p>
                    <table className="mt-2 w-full text-[11px]">
                      <thead>
                        <tr>
                          <th className="text-left">time</th>
                          <th className="text-right">p5</th>
                          <th className="text-right">mean</th>
                          <th className="text-right">p95</th>
                        </tr>
                      </thead>
                      <tbody>
                        {popBody.summary.mean.map((mean, i) =>
                          i % Math.max(1, Math.floor(popBody.n_times / 12)) === 0 ? (
                            <tr key={i}>
                              <td>{formatValue(popBody.times[i] ?? Number.NaN)}</td>
                              <td className="text-right">
                                {formatValue(popBody.summary.p5[i])}
                              </td>
                              <td className="text-right">{formatValue(mean)}</td>
                              <td className="text-right">
                                {formatValue(popBody.summary.p95[i])}
                              </td>
                            </tr>
                          ) : null,
                        )}
                      </tbody>
                    </table>
                  </div>
                  <div className="rounded-md border border-[var(--color-border)] p-3">
                    <p className="text-xs font-semibold text-[var(--color-foreground)]">
                      subject profiles ({popBody.subject_profiles.length} shown)
                    </p>
                    <CurveFigure
                      points={
                        popBody.subject_profiles[0] !== undefined
                          ? pairsFromSeries(
                              popBody.times,
                              popBody.subject_profiles[0],
                            )
                          : []
                      }
                      xLabel="time (h)"
                      yLabel="subject 1 concentration (mg/L)"
                      height={160}
                    />
                  </div>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>

        {/* PK-2 — the custom compartmental model card (the roadmap's
            row 28): the closed-form family above cannot express
            multi-compartment models with arbitrary dosing events;
            this card is the ODEModel + solve_ode event-table lane. */}
        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="text-base">
              Custom compartmental model
            </CardTitle>
            <CardDescription>
              POST /api/v1/pkpd/ode — the REAL `ODEModel` +
              `solve_ode` engines over the engine&apos;s own model
              grammar (`d/dt(...)` lines, parameter assignments,
              declared outputs) and its event table (bolus, infusion,
              `ii`/`addl` regimens, missed doses as zero-`amt` rows);
              the NCA-on-top rides the column you name.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <label className="flex flex-col gap-1 text-xs">
              the model source (the engine&apos;s own grammar)
              <textarea
                value={odeModelText}
                onChange={(event) => setOdeModelText(event.target.value)}
                rows={5}
                spellCheck={false}
                aria-label="the ODE model source"
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs"
              />
            </label>
            <label className="mt-2 flex flex-col gap-1 text-xs">
              the dosing event list (one record per line: time amt
              [rate= cmt= ii= addl=])
              <textarea
                value={odeEventsText}
                onChange={(event) => setOdeEventsText(event.target.value)}
                rows={4}
                spellCheck={false}
                aria-label="the ODE dosing event list"
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs"
              />
            </label>
            <div className="mt-2 flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-1 text-xs">
                NCA column (blank = none)
                <input
                  value={odeNcaColumn}
                  onChange={(event) => setOdeNcaColumn(event.target.value)}
                  placeholder="C2"
                  aria-label="the ODE NCA column"
                  className="w-32 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                />
              </label>
              <Button
                onClick={() => void handleOdeSimulate()}
                disabled={odeBusy}
              >
                {odeBusy ? "simulating…" : "Simulate ODE"}
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                the grid rides the stage-4 time grid ({grid?.length ?? 0}{" "}
                points) · RK4
              </span>
            </div>
            {odeError !== null ? (
              <div className="mt-2">
                <ErrorBanner message={odeError} />
              </div>
            ) : null}
            {odeResult !== null ? (
              <div className="mt-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  states {odeResult.states.join(" · ")}
                  {odeResult.outputs
                    ? ` · outputs ${Object.keys(odeResult.outputs).join(" · ")}`
                    : ""}{" "}
                  · {odeResult.n_points} points · POST /api/v1/pkpd/ode
                </p>
                <CurveFigure
                  points={pairsFromSeries(
                    odeResult.times,
                    (odeResult.outputs?.[odeResult.nca?.column ?? ""] ??
                      odeResult.profiles[odeResult.states[0] ?? ""] ??
                      []).map((v) => (Number.isFinite(v) ? v : Number.NaN)),
                  )}
                  xLabel="time (h)"
                  yLabel={
                    odeResult.nca !== null
                      ? `${odeResult.nca.column} (model units)`
                      : `${odeResult.states[0] ?? "state"} (model units)`
                  }
                />
                {odeResult.nca !== null ? (
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    NCA over {odeResult.nca.column} —{" "}
                    {Object.entries(odeResult.nca.summary)
                      .filter(([, v]) => Number.isFinite(v))
                      .map(
                        ([k, v]) =>
                          `${k} ${typeof v === "number" ? formatValue(v) : v}`,
                      )
                      .join(" · ")}
                  </p>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
      </>
      )}

      {/* stage 6: Diagnostics */}
      {stage === "diagnostics" && (
        <>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Model diagnostics</CardTitle>
            <CardDescription>
              The backend&apos;s own verdicts rendered verbatim: the
              terminal-phase r² and the span_half_lives warning
              (span_low means the terminal slope covers under one
              half-life — a sampling-design limitation, not an error we
              hide), the steady-state fluctuation/swing, and the
              population envelope width.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {ncaResult === null && ssResult === null && popBody === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                run the NCA (stage two), the steady-state lane or the
                population simulation — the diagnostics are their own
                honest outputs, nothing is invented here.
              </p>
            ) : null}
            {ncaResult !== null ? (
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  terminal-phase regression (nca lane)
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[var(--color-muted-foreground)]">
                  <li>
                    r² {formatValue(ncaResult.terminal.r2)} (adjusted{" "}
                    {formatValue(ncaResult.terminal.r2_adj)}) over{" "}
                    {ncaResult.terminal.n_points} tail points — the
                    backend&apos;s own fit, method {ncaResult.terminal.method}
                  </li>
                  <li>
                    span {formatValue(ncaResult.terminal.span_half_lives)}{" "}
                    half-lives{" "}
                    {ncaResult.terminal.span_low
                      ? "— SPAN_LOW: the tail covers under one half-life (the backend's own warning, rendered verbatim)"
                      : "(span adequate)"}
                  </li>
                  <li>
                    clast_pred {formatValue(ncaResult.terminal.clast_pred)} ·
                    lambda_z {formatValue(ncaResult.terminal.lambda_z)} ·
                    half_life {formatValue(ncaResult.terminal.half_life)}
                  </li>
                </ul>
              </div>
            ) : null}
            {ssResult !== null ? (
              <div className="mt-3 rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  steady-state interval (τ = {formatValue(ssResult.tau)})
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[var(--color-muted-foreground)]">
                  <li>
                    fluctuation {formatValue(ssResult.metrics.fluctuation)} ·
                    swing {formatValue(ssResult.metrics.swing)} — the
                    backend&apos;s own interval verdicts
                  </li>
                  <li>
                    Cmax_ss {formatValue(ssResult.metrics.Cmax_ss)} · Cmin_ss{" "}
                    {formatValue(ssResult.metrics.Cmin_ss)} · Ctrough{" "}
                    {formatValue(ssResult.metrics.Ctrough)}
                  </li>
                  <li>
                    CL_ss {formatValue(ssResult.metrics.CL_ss)} · R_accum{" "}
                    {formatValue(ssResult.metrics.R_accum)} (null — not
                    computable without dose/lambda_z — when the inputs
                    were not supplied)
                  </li>
                </ul>
              </div>
            ) : null}
            {popBody !== null ? (
              <div className="mt-3 rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs font-semibold text-[var(--color-foreground)]">
                  population envelope ({popBody.n_subjects} subjects)
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[var(--color-muted-foreground)]">
                  {popBody.summary.mean.map((mean, i) =>
                    i === Math.floor(popBody.n_times / 2) ? (
                      <li key={i}>
                        the grid midpoint (t = {formatValue(popBody.times[i] ?? Number.NaN)}):
                        p5 {formatValue(popBody.summary.p5[i])} · mean{" "}
                        {formatValue(mean)} · p95{" "}
                        {formatValue(popBody.summary.p95[i])} — the real
                        simulated spread at one point, stated
                      </li>
                    ) : null,
                  )}
                  <li>
                    seed {popBody.seed} — the same seed reproduces the
                    same population (the backend&apos;s own seeded
                    simulation, never re-randomized client-side)
                  </li>
                </ul>
              </div>
            ) : null}
          </CardContent>
        </Card>

        {/* PK-3 — the DDI risk-assessment card (the roadmap's row 29):
            the verdict card the Diagnostics stage renders — the
            AUC-ratio + Guest-window verdict is the standard first-pass
            DDI risk call a pharmacist makes. */}
        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="text-base">DDI risk assessment</CardTitle>
            <CardDescription>
              POST /api/v1/pkpd/ddi — the REAL DDI stack: the inhibition
              lane answers the FDA-2020 basic-model AUC ratio
              1/(fm/R + 1 - fm) over the engine&apos;s own R = 1 + I/Ki
              (Ki direct, or derived through the Cheng-Prusoff triple)
              with the FDA classification and — against an optional
              observed ratio — the Guest et al. window verdict; the
              qualification lane answers the GMFE scorecard over the
              pasted ratio pairs; include-network serves the real
              34-record digoxin P-gp group table. The either/or Ki
              conflict and the missing scalars are the route&apos;s own
              honest 422s.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex flex-col gap-1">
                mode
                <select
                  value={ddiMode}
                  aria-label="the DDI mode"
                  onChange={(event) => {
                    setDdiMode(
                      event.target.value === "qualification"
                        ? "qualification"
                        : "inhibition",
                    );
                    setDdiResult(null);
                    setDdiError(null);
                  }}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                >
                  <option value="inhibition">inhibition</option>
                  <option value="qualification">qualification</option>
                </select>
              </label>
              <Button variant="outline" onClick={loadDdiSample}>
                Load the strong-inhibition sample
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                the sample: ki 1 · [I] 10 · the observed anchor 11 — a
                strong inhibitor inside the Guest cone
              </span>
            </div>
            {ddiMode === "inhibition" ? (
              <div className="mt-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <ParamInput
                    label="Ki (direct)"
                    value={ddiKi}
                    onChange={setDdiKi}
                    min={0.001}
                    hint="either Ki or the Cheng-Prusoff triple below, never both"
                  />
                  <ParamInput
                    label="[I] inhibitor conc"
                    value={ddiInhibitorConc}
                    onChange={setDdiInhibitorConc}
                    min={0.001}
                  />
                  <ParamInput
                    label="fm (fraction metabolized)"
                    value={ddiFm}
                    onChange={setDdiFm}
                    min={0.01}
                    max={1}
                    hint="blank = the engine's own 1.0 default"
                  />
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <ParamInput
                    label="IC50 (Cheng-Prusoff)"
                    value={ddiIc50}
                    onChange={setDdiIc50}
                    min={0.001}
                    hint="the engine derives Ki when Ki is blank"
                  />
                  <ParamInput
                    label="substrate conc [S]"
                    value={ddiSubstrateConc}
                    onChange={setDdiSubstrateConc}
                    min={0.001}
                  />
                  <ParamInput label="Km" value={ddiKm} onChange={setDdiKm} min={0.001} />
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <ParamInput
                    label="observed AUC ratio (optional)"
                    value={ddiObservedRatio}
                    onChange={setDdiObservedRatio}
                    min={0.01}
                    hint="the Guest et al. window anchor"
                  />
                  <label className="mt-1 flex cursor-pointer items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={ddiIncludeNetwork}
                      onChange={(event) =>
                        setDdiIncludeNetwork(event.target.checked)
                      }
                      aria-label="the DDI include-network toggle"
                    />
                    include the digoxin P-gp network block
                  </label>
                </div>
              </div>
            ) : (
              <div className="mt-3">
                <label className="flex flex-col gap-1 text-xs">
                  the observed AUC-ratio list (one value per line)
                  <textarea
                    value={ddiObservedText}
                    onChange={(event) => setDdiObservedText(event.target.value)}
                    rows={4}
                    spellCheck={false}
                    aria-label="the DDI observed ratio list"
                    placeholder={"1.34\n1.12\n1.05"}
                    className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs"
                  />
                </label>
                <label className="mt-2 flex flex-col gap-1 text-xs">
                  the predicted AUC-ratio list (one value per line)
                  <textarea
                    value={ddiPredictedText}
                    onChange={(event) => setDdiPredictedText(event.target.value)}
                    rows={4}
                    spellCheck={false}
                    aria-label="the DDI predicted ratio list"
                    placeholder={"1.29\n1.40\n0.98"}
                    className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs"
                  />
                </label>
                <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={ddiIncludeNetwork}
                    onChange={(event) =>
                      setDdiIncludeNetwork(event.target.checked)
                    }
                    aria-label="the DDI include-network toggle"
                  />
                  include the digoxin P-gp network block
                </label>
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button onClick={() => void handleDdi()} disabled={ddiBusy}>
                {ddiBusy ? "assessing…" : "Assess DDI"}
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {ddiMode === "inhibition"
                  ? "the FDA-2020 basic model over the engine's own R"
                  : "the GMFE scorecard over the pasted ratio pairs"}
              </span>
            </div>
            {ddiError !== null ? (
              <div className="mt-3"><ErrorBanner message={ddiError} /></div>
            ) : null}
            {ddiResult !== null ? (
              ddiResult.mode === "inhibition" ? (
                <div className="mt-3 rounded-md border border-[var(--color-border)] p-3">
                  <p className="text-xs font-semibold text-[var(--color-foreground)]">
                    the predicted AUC ratio {formatValue(ddiResult.auc_ratio)} —{" "}
                    <span className={ddiVerdictClass(ddiResult.classification)}>
                      {ddiResult.classification}
                    </span>
                  </p>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[var(--color-muted-foreground)]">
                    <li>
                      R = 1 + I/Ki {formatValue(ddiResult.r_inhibition)} · CLint
                      multiplier {formatValue(ddiResult.clint_multiplier)} · Ki{" "}
                      {formatValue(ddiResult.ki)} (
                      {ddiResult.ki_source === "chen_prusoff"
                        ? "derived through the engine's Cheng-Prusoff lane"
                        : "direct"}
                      ) · [I] {formatValue(ddiResult.inhibitor_conc)} · fm{" "}
                      {formatValue(ddiResult.fm)}
                    </li>
                    {ddiResult.observed !== null ? (
                      <>
                        <li>
                          the Guest et al. window for the observed{" "}
                          {formatValue(ddiResult.observed.ratio)}:{" "}
                          {formatValue(ddiResult.observed.guest_limits.lower)}–
                          {formatValue(ddiResult.observed.guest_limits.upper)} —{" "}
                          {ddiResult.observed.within_guest
                            ? "the prediction lands INSIDE the Guest window"
                            : "the prediction lands OUTSIDE the Guest window"}{" "}
                          ·{" "}
                          {ddiResult.observed.within_twofold
                            ? "within the 2-fold band"
                            : "outside the 2-fold band"}
                        </li>
                        <li>
                          the observed anchor&apos;s own category:{" "}
                          <span
                            className={ddiVerdictClass(
                              ddiResult.observed.classification,
                            )}
                          >
                            {ddiResult.observed.classification}
                          </span>
                        </li>
                      </>
                    ) : (
                      <li>
                        no observed ratio given — no Guest-window verdict
                        (the observed input is optional)
                      </li>
                    )}
                  </ul>
                </div>
              ) : (
                <div className="mt-3 rounded-md border border-[var(--color-border)] p-3">
                  <p className="text-xs font-semibold text-[var(--color-foreground)]">
                    the qualification scorecard ({ddiResult.n_pairs} pairs)
                  </p>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[var(--color-muted-foreground)]">
                    <li>
                      GMFE {formatValue(ddiResult.metrics.gmfe)} ·{" "}
                      {formatValue(ddiResult.metrics.fraction_within_twofold)}{" "}
                      within the 2-fold band ·{" "}
                      {formatValue(ddiResult.metrics.fraction_within_guest)}{" "}
                      within the Guest window — the engine&apos;s own
                      `qualification_metrics` scorecard
                    </li>
                  </ul>
                </div>
              )
            ) : null}
            {ddiResult !== null && ddiResult.network !== null ? (
              <div className="mt-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  the real {ddiResult.network.n_records}-record digoxin P-gp
                  network (victim {ddiResult.network.victim},{" "}
                  {ddiResult.network.groups.length} perpetrator groups —
                  the engine&apos;s own `ddi_network_summary` aggregation)
                </p>
                <div className="mt-2 max-h-64 overflow-auto rounded-md border border-[var(--color-border)]">
                  <table className="w-full border-collapse text-[11px]">
                    <thead className="sticky top-0 bg-[var(--color-muted)]">
                      <tr>
                        <th className="px-2 py-1 text-left font-medium">perpetrator</th>
                        <th className="px-2 py-1 text-left font-medium">route</th>
                        <th className="px-2 py-1 text-right font-medium">n</th>
                        <th className="px-2 py-1 text-right font-medium">median AUC ratio</th>
                        <th className="px-2 py-1 text-right font-medium">min</th>
                        <th className="px-2 py-1 text-right font-medium">max</th>
                        <th className="px-2 py-1 text-right font-medium">median Cmax ratio</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ddiResult.network.groups.map((group) => (
                        <tr
                          key={`${group.perpetrator}-${group.route}`}
                          className="odd:bg-[var(--color-muted)]/40"
                        >
                          <td className="px-2 py-0.5">{group.perpetrator}</td>
                          <td className="px-2 py-0.5">{group.route}</td>
                          <td className="px-2 py-0.5 text-right">{group.n}</td>
                          <td className="px-2 py-0.5 text-right">
                            {formatValue(group.median_auc_ratio)}
                          </td>
                          <td className="px-2 py-0.5 text-right">
                            {formatValue(group.min_auc_ratio)}
                          </td>
                          <td className="px-2 py-0.5 text-right">
                            {formatValue(group.max_auc_ratio)}
                          </td>
                          <td className="px-2 py-0.5 text-right">
                            {formatValue(group.median_cmax_ratio)}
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

        {/* PK-5 — the NLME estimation card (the roadmap's row 40): the
            staged plan's terminal -- the bounded joint-likelihood
            estimator over the REAL engine (every per-subject eta a
            free parameter on the autograd tape), the diagnostics that
            ride every fit, and the poppk parameter-table lane. */}
        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="text-base">NLME population estimation</CardTitle>
            <CardDescription>
              POST /api/v1/pkpd/nlme/fit — the joint-likelihood fit over
              the demo ground-truth population (the recovery verdict
              measured, never asserted) or your own observation rows;
              eta-shrinkage + the Omega condition number ride every fit.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 lg:grid-cols-2">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="nlme data source"
                    value={nlmeSource}
                    onChange={(event) =>
                      setNlmeSource(event.target.value as "demo" | "records")
                    }
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                  >
                    <option value="demo">demo ground truth</option>
                    <option value="records">records paste</option>
                  </select>
                  <select
                    aria-label="nlme mode"
                    value={nlmeMode}
                    onChange={(event) =>
                      setNlmeMode(event.target.value as "job" | "sync")
                    }
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                  >
                    <option value="job">job mode</option>
                    <option value="sync">sync</option>
                  </select>
                </div>
                {nlmeSource === "demo" ? (
                  <div className="grid grid-cols-3 gap-2">
                    {/* part23 Stage D §6.3 — the demo lane's three knobs:
                        the route's own bounds (nlme.py NlmeFitRequest:
                        seed ge=0 le=2^31-1, n_subjects ge=3 le=40,
                        iterations ge=20 le=2000) + the schema's own
                        defaults. */}
                    <SuggestedValueInput
                      label="Seed"
                      explanation="The RNG seed behind the simulated population — fixing it makes the recovery experiment reproducible."
                      value={nlmeSeed}
                      onChange={(value) => {
                        if (value !== null) {
                          setNlmeSeed(value);
                        }
                      }}
                      suggestions={[0, 42, 123, 2024]}
                      min={0}
                      max={2147483647}
                      integer
                      defaultValue={42}
                    />
                    <SuggestedValueInput
                      label="Subjects"
                      explanation="Simulated subjects in the demo population — more subjects pin the random effects tighter."
                      value={nlmeSubjects}
                      onChange={(value) => {
                        if (value !== null) {
                          setNlmeSubjects(value);
                        }
                      }}
                      suggestions={[8, 12, 16, 24, 40]}
                      min={3}
                      max={40}
                      integer
                      defaultValue={8}
                    />
                    <SuggestedValueInput
                      label="Iterations"
                      explanation="Adam steps over the joint likelihood — more iterations refine the theta/eta estimates at a linear cost."
                      value={nlmeIterations}
                      onChange={(value) => {
                        if (value !== null) {
                          setNlmeIterations(value);
                        }
                      }}
                      suggestions={[100, 300, 500, 1000, 2000]}
                      min={20}
                      max={2000}
                      integer
                      step={50}
                      defaultValue={300}
                    />
                  </div>
                ) : (
                  <label className="flex flex-col gap-1 text-xs">
                    records — one row per observation (ID, TIME_H, CONC_MG_L,
                    DOSE_MG, WEIGHT_KG; ≥ 6 rows)
                    <textarea
                      aria-label="nlme records paste"
                      rows={6}
                      value={nlmeRecordsText}
                      onChange={(event) => setNlmeRecordsText(event.target.value)}
                      placeholder={"1\t0.5\t2.9\t320\t70\n1\t2.0\t2.1\t320\t70"}
                      className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
                    />
                  </label>
                )}
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    onClick={() => void handleNlmeFit()}
                    disabled={nlmeBusy}
                  >
                    {nlmeBusy ? "estimating…" : "Run estimation"}
                  </Button>
                  <span className="text-xs text-[var(--color-muted-foreground)]">
                    cancellation lands between Adam steps (CANCELLED, never
                    FAILED)
                  </span>
                </div>
                {nlmeError !== null ? (
                  <div className="mt-2">
                    <ErrorBanner message={nlmeError} />
                  </div>
                ) : null}
                {nlmeJobId !== null ? (
                  <div className="mt-3">
                    <JobRunCard
                      jobId={nlmeJobId}
                      resultLabel="the fit body relay"
                      onResult={handleNlmeResult}
                    />
                  </div>
                ) : null}
              </div>
              <div>
                {nlmeBody !== null ? (
                  <div className="rounded-md border border-[var(--color-border)] p-3">
                    <p className="text-xs font-semibold text-[var(--color-foreground)]">
                      the fit (ofv {formatValue(nlmeBody.fit.ofv)} · AIC{" "}
                      {formatValue(nlmeBody.fit.aic)} · BIC{" "}
                      {formatValue(nlmeBody.fit.bic)} ·{" "}
                      {nlmeBody.fit.n_iterations} iterations)
                    </p>
                    <table className="mt-2 w-full border-collapse text-[11px]">
                      <thead>
                        <tr>
                          <th className="px-2 py-1 text-left font-medium">theta</th>
                          <th className="px-2 py-1 text-right font-medium">fit</th>
                          <th className="px-2 py-1 text-right font-medium">truth</th>
                          <th className="px-2 py-1 text-right font-medium">|Δ|</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.keys(nlmeBody.fit.theta).map((key) => (
                          <tr key={key} className="odd:bg-[var(--color-muted)]/40">
                            <td className="px-2 py-0.5">{key}</td>
                            <td className="px-2 py-0.5 text-right">
                              {formatValue(nlmeBody.fit.theta[key])}
                            </td>
                            <td className="px-2 py-0.5 text-right">
                              {nlmeBody.truth !== null
                                ? formatValue(nlmeBody.truth[key])
                                : "—"}
                            </td>
                            <td className="px-2 py-0.5 text-right">
                              {nlmeBody.recovery !== null
                                ? formatValue(nlmeBody.recovery[key])
                                : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <p className="mt-2 text-[11px] text-[var(--color-muted-foreground)]">
                      η-shrinkage: eta_ka{" "}
                      {formatValue(nlmeBody.diagnostics.eta_shrinkage_pct["eta_ka"])}%
                      · eta_cl{" "}
                      {formatValue(nlmeBody.diagnostics.eta_shrinkage_pct["eta_cl"])}%
                      · eta_v{" "}
                      {formatValue(nlmeBody.diagnostics.eta_shrinkage_pct["eta_v"])}%
                      · Ω condition number{" "}
                      {formatValue(nlmeBody.diagnostics.omega_condition_number)}
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                      {nlmeBody.fit.n_subjects} subjects ·{" "}
                      {nlmeBody.fit.n_observations} observations · the first{" "}
                      {nlmeBody.predictions.length} PRED/IPRED/CWRES rows in
                      the answer
                    </p>
                  </div>
                ) : (
                  <p className="text-sm text-[var(--color-muted-foreground)]">
                    run the estimation — the demo lane answers the ground
                    truth + the measured recovery (the pre-registered
                    acceptance), the paste lane fits your rows with no
                    fabricated truth.
                  </p>
                )}
              </div>
            </div>

            <div className="mt-4 border-t border-[var(--color-border)] pt-3">
              <p className="text-xs font-semibold text-[var(--color-foreground)]">
                poppk diagnostics over your parameter tables
              </p>
              <div className="mt-2 grid gap-2 lg:grid-cols-3">
                <label className="flex flex-col gap-1 text-xs">
                  etas (one row per subject)
                  <textarea
                    aria-label="poppk etas"
                    rows={3}
                    value={diagEtasText}
                    onChange={(event) => setDiagEtasText(event.target.value)}
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs">
                  omega variances (one per eta column)
                  <textarea
                    aria-label="poppk omega"
                    rows={3}
                    value={diagOmegaText}
                    onChange={(event) => setDiagOmegaText(event.target.value)}
                    className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs">
                  observed / predicted / IWRES (one list each)
                  <div className="grid grid-cols-3 gap-1">
                    <textarea
                      aria-label="poppk observed"
                      rows={3}
                      value={diagObservedText}
                      onChange={(event) => setDiagObservedText(event.target.value)}
                      className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-1 py-1.5 font-mono text-xs"
                    />
                    <textarea
                      aria-label="poppk predicted"
                      rows={3}
                      value={diagPredictedText}
                      onChange={(event) => setDiagPredictedText(event.target.value)}
                      className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-1 py-1.5 font-mono text-xs"
                    />
                    <textarea
                      aria-label="poppk iwres"
                      rows={3}
                      value={diagIwresText}
                      onChange={(event) => setDiagIwresText(event.target.value)}
                      className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-1 py-1.5 font-mono text-xs"
                    />
                  </div>
                </label>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <Button
                  onClick={() => void handleNlmeDiagnostics()}
                  disabled={diagBusy}
                >
                  {diagBusy ? "computing…" : "Compute diagnostics"}
                </Button>
                {diagResult !== null ? (
                  <span className="text-xs text-[var(--color-muted-foreground)]">
                    computed: {diagResult.computed.join(", ")}
                    {diagResult.eta_shrinkage_pct !== null
                      ? ` · η-shrinkage ${Object.entries(
                          diagResult.eta_shrinkage_pct,
                        )
                          .map(([k, v]) => `${k} ${formatValue(v)}%`)
                          .join(" · ")}`
                      : ""}
                    {diagResult.epsilon_shrinkage_pct !== null
                      ? ` · ε-shrinkage ${formatValue(diagResult.epsilon_shrinkage_pct)}%`
                      : ""}
                  </span>
                ) : null}
              </div>
              {diagError !== null ? (
                <div className="mt-2">
                  <ErrorBanner message={diagError} />
                </div>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </>
      )}

      {/* stage 7: Exposure/Response Visualization */}
      {stage === "visualize" && (
        <>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Figure artifacts</CardTitle>
            <CardDescription>
              POST /api/v1/artifacts/figure — the exposure profile (the
              curve the backend computed, only from points that arrived)
              and the sigmoid Emax response curve; each registers a
              downloadable, digest-verified artifact.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {figureError ? <ErrorBanner message={figureError} /> : null}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                onClick={() => void handleExposureFigure()}
                disabled={activeCurve === null}
              >
                Register exposure figure
              </Button>
              <Button
                variant="outline"
                onClick={() => void handleResponseFigure()}
                disabled={pdResult === null}
              >
                Register response figure
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {activeCurve === null
                  ? "run a simulation first — the figure needs real points"
                  : `${activeCurve.length} real curve points`}
                {pdResult === null ? " · run the PD model for the response curve" : ""}
              </span>
            </div>
            {exposureArtifact !== null ? (
              <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                exposure figure · {exposureArtifact.filename} ·{" "}
                {exposureArtifact.size_bytes} B · sha256{" "}
                {exposureArtifact.sha256.slice(0, 16)}… ·{" "}
                {exposureDigest ?? "downloading…"}
              </p>
            ) : null}
            {responseArtifact !== null ? (
              <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                response figure · {responseArtifact.filename} ·{" "}
                {responseArtifact.size_bytes} B · sha256{" "}
                {responseArtifact.sha256.slice(0, 16)}… ·{" "}
                {responseDigest ?? "downloading…"}
              </p>
            ) : null}
            {activeCurve !== null ? (
              <div className="mt-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  the live inline curve (the figure&apos;s own data):
                </p>
                <CurveFigure
                  points={activeCurve}
                  xLabel="time (h)"
                  yLabel="concentration (mg/L)"
                />
              </div>
            ) : null}
          </CardContent>
        </Card>
      </>
      )}

      {/* stage 8: Export */}
      {stage === "export" && (
        <>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Table export</CardTitle>
            <CardDescription>
              POST /api/v1/visualization/table — the curve rows, the PBPK
              frame, the PD table or the NCA metrics as a REAL table
              artifact; the download is digest-verified.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ["curve", "curve rows (time, concentration)"],
                  ["pbpk-rows", "PBPK frame rows"],
                  ["pd-table", "PD table (concentration, effect)"],
                  ["nca-metrics", "NCA metrics + terminal phase"],
                ] as readonly [ExportSource, string][]
              ).map(([source, label]) => (
                <label
                  key={source}
                  className="flex cursor-pointer items-center gap-2 rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs"
                >
                  <input
                    type="radio"
                    name="pkpd-export-source"
                    checked={exportSource === source}
                    onChange={() => {
                      setExportSource(source);
                      setExportArtifact(null);
                      setExportDigest(null);
                      setExportError(null);
                    }}
                  />
                  {label}
                </label>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label className="flex flex-col gap-1">
                format
                <select
                  value={exportFormat}
                  onChange={(event) => setExportFormat(event.target.value as ExportFormat)}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
                >
                  {(["csv", "tsv", "xlsx", "md", "json", "html"] as const).map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </label>
              <Button onClick={() => void handleExport()}>
                Export table
              </Button>
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {exportRows.length} rows ready · cap {TABLE_EXPORT_MAX_ROWS}
              </span>
            </div>
            {exportError ? <div className="mt-3"><ErrorBanner message={exportError} /></div> : null}
            {exportArtifact !== null ? (
              <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                {exportArtifact.filename} · {exportArtifact.size_bytes} B · sha256{" "}
                {exportArtifact.sha256.slice(0, 16)}… ·{" "}
                {exportDigest ?? "downloading…"}
              </p>
            ) : null}
            {exportRows.length > 0 ? (
              <div className="mt-3 max-h-64 overflow-auto rounded-md border border-[var(--color-border)]">
                <table className="w-full border-collapse text-[11px]">
                  <thead className="sticky top-0 bg-[var(--color-muted)]">
                    <tr>
                      {unionRowKeys(exportRows).map((key) => (
                        <th key={key} className="px-2 py-1 text-left font-medium">
                          {key}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {exportRows.slice(0, 50).map((row, i) => (
                      <tr key={i} className="odd:bg-[var(--color-muted)]/40">
                        {unionRowKeys(exportRows).map((key) => (
                          <td key={key} className="px-2 py-0.5">
                            {formatValue(row[key])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {exportRows.length > 50 ? (
                  <p className="px-2 py-1 text-[10px] text-[var(--color-muted-foreground)]">
                    first 50 of {exportRows.length} rows shown (the export
                    carries them all)
                  </p>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
        {/* part25 Phase 8 — the workflow's own artifacts under the
            workflow (the ownership rule: this card, not the generic
            Visualization, owns the pkpd-tagged outputs) */}
        <WorkflowArtifactsCard workflow="pkpd" title="PK/PD workflow artifacts" />
      </>
      )}
    </WorkflowShell>
  );
}
