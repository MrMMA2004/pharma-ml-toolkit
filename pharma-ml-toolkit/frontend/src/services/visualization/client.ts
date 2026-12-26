/**
 * The Visualization workspace client — part11 §11.8's workflow
 * service (the cross-workspace output registry + the REAL plot
 * families) over the REAL backend.
 *
 * The backend contract (mirrored field-for-field from the route
 * source `routes/visualization.py`; the request bodies come from
 * the generated OpenAPI types — the same one-DTO-source rule the
 * Python drift guards in `tests/test_visualization_workspace.py`
 * pin for this client):
 *
 * * `GET /api/v1/visualization/catalog` — the plot families this
 *   route serves (statplots, pharma figures, MD series, tables,
 *   reports) + `PALETTE` + the export formats + the report themes.
 * * `POST /api/v1/visualization/stat` — `StatRequest` (the
 *   statplots family: box / histogram / ecdf / regression — the
 *   REAL stats dict plus the rendered figure artifact).
 * * `POST /api/v1/visualization/concentration-profile` —
 *   `ConcentrationProfileRequest` (the REAL
 *   `plot_concentration_profile` exposure figure).
 * * `POST /api/v1/visualization/dose-accumulation` —
 *   `DoseAccumulationRequest` (the REAL `plot_dose_accumulation`
 *   approach-to-steady-state figure; exactly one of `t_half` /
 *   `ke` is the route's own verdict).
 * * `POST /api/v1/visualization/md-series` — `MdSeriesRequest`
 *   (the REAL `plot_md_series` over parsed `.xvg` text — one series
 *   or several).
 * * `POST /api/v1/visualization/interactive` —
 *   `InteractiveFigureRequest` (the VIZ-5 figure-as-data lane: pasted
 *   traces + layout through the engine's own constructors, or the
 *   `express_figure` one-liner over a registered dataset — the figure
 *   JSON for the PlotlyFigure preview + the deterministic
 *   self-contained HTML artifact, no CDN, no JavaScript).
 * * `POST /api/v1/visualization/table` —
 *   `VisualizationTableRequest` (the REAL `export_table`:
 *   csv/tsv/xlsx/md/json/html).
 * * `POST /api/v1/visualization/report` — `ReportRequest` (the
 *   REAL `HTMLReport` as a managed job: metrics, tables and figure
 *   sections assembled into one self-contained HTML artifact, with
 *   honest `file.progress` events per section; the theme must be
 *   the catalog's own).
 *
 * §11.8's "must be able to access relevant outputs created in other
 * workspaces" rides the shared registry client
 * (`artifactsApi.list`) — this client never duplicates it.
 *
 * Pre-flight bounds (the route's own pydantic bounds, enforced
 * before the request fires): the stat series `4…5000` points
 * (regression: both vectors, equal lengths), the pharma figures'
 * series `2…5000` points, the md-series map `1…4` series, the
 * table rows `1…5000`, the report `tables` list `1…5`. The scalar
 * ranges (whis, dpi, dose, tau, …) stay the backend's own honest
 * 422s — they are scientific verdicts, not transport errors.
 */

import { api, ApiError, formatApiErrorDetail } from "@/services/api/client";
import { parseArtifactView, type ArtifactView } from "@/services/artifacts/client";
import { type JobView, parseJobView } from "@/services/jobs/types";
import type { components } from "@/types/api.d";

type StatRequest = components["schemas"]["StatRequest"];
type ConcentrationProfileRequest =
  components["schemas"]["ConcentrationProfileRequest"];
type DoseAccumulationRequest =
  components["schemas"]["DoseAccumulationRequest"];
type MdSeriesRequest = components["schemas"]["MdSeriesRequest"];
type VisualizationTableRequest =
  components["schemas"]["VisualizationTableRequest"];
type ReportRequest = components["schemas"]["ReportRequest"];
type InteractiveFigureRequest =
  components["schemas"]["InteractiveFigureRequest"];

// -- the response views (hand-written, runtime-narrowed) --------------

/** One `/catalog` family row — the route's own keys. */
export interface VizCatalogFamily {
  readonly family: string;
  /** The stat/figure families carry kinds; the table family carries formats. */
  readonly kinds: readonly string[];
  readonly formats: readonly string[];
  readonly backend: string;
  /** part33 Phase 3.3 — source workflow, prerequisite upstream result,
   * API/plot function owner, and computational cost. */
  readonly owner: string;
  readonly prerequisite: string;
  readonly endpoint: string;
  readonly cost: string;
}

/** The `GET /api/v1/visualization/catalog` answer. */
export interface VizCatalogResponse {
  readonly families: readonly VizCatalogFamily[];
  readonly palette: readonly string[];
  readonly export_formats: readonly string[];
  readonly report_themes: readonly string[];
}

/**
 * The stat lane's REAL stats dict — the statplots family's own
 * verdict (`box_stats` / `hist_stats` / `ecdf_stats` /
 * `regression_stats`), rendered type-aware and bounded by the page.
 */
export interface StatResponse {
  readonly kind:
    | "box"
    | "histogram"
    | "ecdf"
    | "regression"
    | "clustermap"
    | "pairgrid";
  readonly n_points: number;
  readonly stats: Readonly<Record<string, unknown>>;
  readonly artifact: ArtifactView | null;
  /** The VIZ-4 echo: the arrays the figure was built from. */
  readonly data: StatEchoData;
}

/** The stat lane's echoed plot inputs (the kind's own shape). */
export interface StatEchoData {
  readonly values: readonly number[] | null;
  readonly x: readonly number[] | null;
  readonly y: readonly number[] | null;
  readonly matrix: readonly (readonly number[])[] | null;
  readonly row_labels: readonly string[] | null;
  readonly col_labels: readonly string[] | null;
}

/** The `POST /concentration-profile` answer. */
export interface ConcentrationProfileResponse {
  readonly artifact: ArtifactView;
  readonly n_points: number;
  /** The VIZ-4 echo: the plot inputs, verbatim. */
  readonly data: { readonly times: readonly number[]; readonly conc: readonly number[] };
}

/** The `POST /dose-accumulation` answer. */
export interface DoseAccumulationResponse {
  readonly artifact: ArtifactView;
  readonly tau: number;
  readonly n_doses: number;
  /** The VIZ-4 echo: the curve the figure drew. */
  readonly data: { readonly times: readonly number[]; readonly conc: readonly number[] };
}

/** One named `.xvg` series' stats row — the route's own `series` block. */
export interface VizSeriesStatView {
  readonly n_points: number;
  readonly label: string;
  readonly stats: { readonly mean: number | null; readonly std: number | null; readonly cv: number | null };
}

/** The `POST /md-series` answer. */
export interface VizMdSeriesResponse {
  readonly n_series: number;
  readonly series: Readonly<Record<string, VizSeriesStatView>>;
  readonly plot: Readonly<Record<string, unknown>> | null;
  readonly artifact: ArtifactView;
  /** The VIZ-4 echo: the parsed .xvg series, verbatim. */
  readonly data: Readonly<Record<string, { readonly x: readonly number[]; readonly y: readonly number[] }>>;
}

/** The `POST /table` answer. */
export interface VizTableResponse {
  readonly artifact: ArtifactView;
  readonly rows: number;
}

/** The report body — `_report_body`'s own return dict. */
export interface ReportBodyView {
  readonly title: string;
  readonly stages: readonly string[];
  readonly figures: number;
  readonly artifact: ArtifactView;
}

/** The sync-mode report answer. */
export interface ReportSyncResponse extends ReportBodyView {
  readonly mode: "sync";
}

/** The job-mode report answer. */
export interface ReportJobResponse {
  readonly mode: "job";
  readonly job: JobView;
}

export type ReportResponse = ReportSyncResponse | ReportJobResponse;

/**
 * One `file.progress` envelope payload — the report lane's REAL
 * per-section telemetry (`JobManager.report_progress`'s own
 * `{progress, stage}` dict; progress-only, never the result).
 */
export interface JobProgressPayload {
  readonly progress: number;
  readonly stage: string;
}

// -- the option payloads ----------------------------------------------

export interface StatOptions {
  readonly kind:
    | "box"
    | "histogram"
    | "ecdf"
    | "regression"
    | "clustermap"
    | "pairgrid";
  readonly values: readonly number[] | null;
  readonly x: readonly number[] | null;
  readonly y: readonly number[] | null;
  /** The VIZ-2 matrix kinds: the pasted column set (rows of numbers). */
  readonly matrix: readonly (readonly number[])[] | null;
  readonly rowLabels: readonly string[] | null;
  readonly colLabels: readonly string[] | null;
  readonly bins: string | number;
  readonly whis: number;
  readonly nBoot: number;
  readonly seed: number;
  readonly color: string | null;
  readonly withArtifact: boolean;
  readonly format: "PNG" | "SVG";
}

/** The VIZ-3 chem figure request payload (the route's own fields). */
export interface ChemFigureOptions {
  readonly kind:
    | "descriptor-distributions"
    | "similarity-heatmap"
    | "table-comparison"
    | "selfies-robustness";
  readonly datasetId: string;
  readonly columns: readonly string[] | null;
  readonly smilesColumn: string | null;
  readonly bins: number;
  readonly maxColumns: number;
  readonly annotate: boolean | null;
  readonly datasetBId: string | null;
  readonly idColumn: string | null;
  readonly format: "PNG" | "SVG" | "TIFF" | "JPEG";
  readonly dpi: number;
}

/** The `POST /chem` answer — the artifact + the honest meta. */
export interface ChemFigureResponse {
  readonly artifact: ArtifactView;
  readonly kind: string;
  readonly dataset_id: string;
  readonly n_valid_molecules: number | null;
  readonly molecule_cap: number | null;
  readonly dataset_a: string | null;
  readonly dataset_b: string | null;
  readonly id_column: string | null;
  readonly pool_size: number | null;
}

/** The chem kinds' per-kind pre-flight (the route's own 422s). */
export function assertChemFigureBounds(
  what: string,
  options: ChemFigureOptions,
): void {
  if (options.datasetId.trim() === "") {
    throw new Error(`${what}: pick a registered dataset first`);
  }
  if (options.kind === "similarity-heatmap" && options.smilesColumn === null) {
    throw new Error(`${what}: similarity-heatmap needs a smiles column`);
  }
  if (options.kind === "selfies-robustness" && options.smilesColumn === null) {
    throw new Error(`${what}: selfies-robustness needs a smiles column`);
  }
  if (options.kind === "table-comparison") {
    if (options.datasetBId === null || options.datasetBId.trim() === "") {
      throw new Error(`${what}: table-comparison needs a second dataset`);
    }
    if (options.idColumn === null || options.idColumn.trim() === "") {
      throw new Error(`${what}: table-comparison needs an id column`);
    }
  }
}

export interface ConcentrationProfileOptions {
  readonly times: readonly number[];
  readonly conc: readonly number[];
  readonly auc: number | null;
  readonly title: string;
  readonly format: "PNG" | "SVG" | "TIFF" | "JPEG";
  readonly dpi: number;
}

/** One engine trace as the route echoed it — the plotly-compatible
 * record (type/name/mode/x/y/z/hovertext: exactly what the engine's
 * constructors validated and what the house PlotlyFigure consumes). */
export interface InteractiveTraceView {
  readonly type?: string;
  readonly name?: string | null;
  readonly mode?: string;
  readonly x?: readonly unknown[];
  readonly y?: readonly unknown[];
  readonly z?: readonly (readonly unknown[])[];
  readonly hovertext?: readonly string[];
  readonly [key: string]: unknown;
}

/** The engine's own layout record (the six-field vocabulary). */
export interface InteractiveLayoutView {
  readonly title: string | null;
  readonly x_title: string | null;
  readonly y_title: string | null;
  readonly x_log: boolean;
  readonly y_log: boolean;
  readonly template: string | null;
}

/** The `POST /interactive` answer — the figure as data + the
 * deterministic self-contained HTML artifact (the sha256 fingerprint
 * identical across identical requests — the acceptance pin). */
export interface InteractiveFigureResponse {
  readonly source: "traces" | "express";
  readonly figure: {
    readonly data: readonly InteractiveTraceView[];
    readonly layout: InteractiveLayoutView;
    readonly json: string;
  };
  readonly n_traces: number;
  readonly trace_types: readonly string[];
  readonly html_sha256: string;
  readonly html_bytes: number;
  readonly row_cap_applied: boolean;
  readonly artifact: ArtifactView;
}

/** The VIZ-5 figure-as-data request payload (either source lane). */
export interface InteractiveFigureOptions {
  readonly traces: readonly Record<string, unknown>[] | null;
  readonly layout: Readonly<Record<string, unknown>> | null;
  readonly title: string;
  readonly datasetId: string | null;
  readonly expressKind: "scatter" | "line" | "bar" | "histogram" | null;
  readonly x: string | null;
  readonly y: string | null;
  readonly color: string | null;
  readonly template: "plotly" | "plotly_white" | "ggplot2" | "seaborn";
}

/** The route's own interactive caps (visualization.py's constants). */
export const INTERACTIVE_MAX_TRACES = 12;
export const INTERACTIVE_MAX_POINTS = 5000;
export const INTERACTIVE_MAX_HEATMAP_ROWS = 200;

/** The engine's layout vocabulary (the six-field record). */
export const INTERACTIVE_LAYOUT_KEYS: readonly string[] = [
  "title",
  "x_title",
  "y_title",
  "x_log",
  "y_log",
  "template",
];

/** The interactive lane's pre-flight (the route's own 422s, mirrored). */
export function assertInteractiveBounds(
  what: string,
  options: InteractiveFigureOptions,
): void {
  const hasTraces = options.traces !== null;
  const hasDataset = options.datasetId !== null;
  if (hasTraces === hasDataset) {
    throw new Error(
      `${what}: give exactly one source — pasted traces or a registered dataset (the express lane)`,
    );
  }
  if (hasDataset && options.expressKind === null) {
    throw new Error(`${what}: the express lane needs an express kind`);
  }
  if (hasDataset && options.x === null) {
    throw new Error(`${what}: the express lane needs an x column`);
  }
  if (
    hasDataset &&
    options.datasetId !== null &&
    options.datasetId.trim() === ""
  ) {
    throw new Error(`${what}: pick a registered dataset first`);
  }
  if (hasTraces) {
    const traces = options.traces as readonly Record<string, unknown>[];
    if (traces.length === 0) {
      throw new Error(`${what}: the figure needs at least one trace`);
    }
    if (traces.length > INTERACTIVE_MAX_TRACES) {
      throw new Error(
        `${what}: ${traces.length} traces; the interactive lane caps at ${INTERACTIVE_MAX_TRACES}`,
      );
    }
    traces.forEach((trace, i) => {
      for (const axis of ["x", "y"] as const) {
        const values = trace[axis];
        if (
          Array.isArray(values) &&
          values.length > INTERACTIVE_MAX_POINTS
        ) {
          throw new Error(
            `${what}: trace ${i} ${axis} carries ${values.length} points; the interactive lane caps at ${INTERACTIVE_MAX_POINTS}`,
          );
        }
      }
      const grid = trace["z"];
      if (Array.isArray(grid)) {
        if (grid.length > INTERACTIVE_MAX_HEATMAP_ROWS) {
          throw new Error(
            `${what}: trace ${i} z carries ${grid.length} rows; the interactive lane caps at ${INTERACTIVE_MAX_HEATMAP_ROWS}`,
          );
        }
        const cells = grid.reduce(
          (sum, row) => sum + (Array.isArray(row) ? row.length : 0),
          0,
        );
        if (cells > INTERACTIVE_MAX_POINTS) {
          throw new Error(
            `${what}: trace ${i} z carries ${cells} cells; the interactive lane caps at ${INTERACTIVE_MAX_POINTS}`,
          );
        }
      }
    });
  }
  const layout = options.layout;
  if (layout !== null) {
    const unknown = Object.keys(layout).filter(
      (key) => !INTERACTIVE_LAYOUT_KEYS.includes(key),
    );
    if (unknown.length > 0) {
      throw new Error(
        `${what}: layout carries unknown key(s) ${unknown.join(", ")} — the engine's layout record is ${INTERACTIVE_LAYOUT_KEYS.join(", ")}`,
      );
    }
  }
}

export interface DoseAccumulationOptions {
  readonly dose: number;
  readonly tau: number;
  readonly tHalf: number | null;
  readonly ke: number | null;
  readonly vd: number;
  readonly f: number;
  readonly nDoses: number;
  readonly title: string;
  readonly format: "PNG" | "SVG" | "TIFF" | "JPEG";
  readonly dpi: number;
}

export interface VizMdSeriesOptions {
  readonly series: Readonly<Record<string, string>>;
  readonly title: string | null;
  readonly xLabel: string | null;
  readonly yLabel: string | null;
  readonly format: "PNG" | "SVG" | "TIFF" | "JPEG";
}

export interface TableExportOptions {
  /** The rows the export carries (the backend's own 5000-row cap). */
  readonly rows: Readonly<Record<string, unknown>[]>;
  /** The backend's own export enum (visualization.py's own literals). */
  readonly format: "csv" | "tsv" | "xlsx" | "md" | "json" | "html";
  readonly filename: string;
  /** The workflow that owns the exported artifact (shown in its artifacts card). */
  readonly workflow?: string;
}

export interface ReportOptions {
  readonly title: string;
  readonly subtitle: string | null;
  readonly theme: string;
  readonly metrics: Readonly<Record<string, number | string>> | null;
  readonly tables: readonly Record<string, unknown>[] | null;
  readonly concentrationProfile: Readonly<Record<string, unknown>> | null;
  readonly doseAccumulation: Readonly<Record<string, unknown>> | null;
  readonly stat: Readonly<Record<string, unknown>> | null;
  readonly mode: "job" | "sync";
}

// -- the api object ----------------------------------------------------

export const vizApi = {
  /** `GET /api/v1/visualization/catalog` — the plot families. */
  async catalog(): Promise<VizCatalogResponse> {
    const raw = await api.get<Record<string, unknown>>(
      "/api/v1/visualization/catalog",
    );
    return parseVizCatalog(raw, "visualization catalog");
  },

  /**
   * `POST /api/v1/visualization/stat` — the statplots family's REAL
   * stats dict + the rendered figure artifact. Regression needs both
   * `x` and `y` (equal lengths); the others need `values` — the
   * pre-flight mirrors the route's own 4…5000 window.
   */
  async stat(options: StatOptions): Promise<StatResponse> {
    const request: StatRequest = {
      kind: options.kind,
      ...(options.values === null ? {} : { values: [...options.values] }),
      ...(options.x === null ? {} : { x: [...options.x] }),
      ...(options.y === null ? {} : { y: [...options.y] }),
      ...(options.matrix === null
        ? {}
        : { matrix: options.matrix.map((row) => [...row]) }),
      ...(options.rowLabels === null
        ? {}
        : { row_labels: [...options.rowLabels] }),
      ...(options.colLabels === null
        ? {}
        : { col_labels: [...options.colLabels] }),
      bins: options.bins,
      whis: options.whis,
      n_boot: options.nBoot,
      seed: options.seed,
      ...(options.color === null ? {} : { color: options.color }),
      with_artifact: options.withArtifact,
      format: options.format,
    };
    const raw = (await api.post(
      "/api/v1/visualization/stat",
      request,
    )) as Record<string, unknown>;
    return parseStatResponse(raw, "stat");
  },

  /**
   * `POST /api/v1/visualization/chem` — the VIZ-3 chem figure
   * families over a registered dataset (descriptor histograms, the
   * Tanimoto heatmap computed server-side, the ligand-set
   * reconciliation, the SELFIES robustness experiment).
   */
  async chem(options: ChemFigureOptions): Promise<ChemFigureResponse> {
    const request: Record<string, unknown> = {
      kind: options.kind,
      dataset_id: options.datasetId,
      ...(options.columns === null ? {} : { columns: [...options.columns] }),
      ...(options.smilesColumn === null
        ? {}
        : { smiles_column: options.smilesColumn }),
      bins: options.bins,
      max_columns: options.maxColumns,
      ...(options.annotate === null ? {} : { annotate: options.annotate }),
      ...(options.datasetBId === null
        ? {}
        : { dataset_b_id: options.datasetBId }),
      ...(options.idColumn === null ? {} : { id_column: options.idColumn }),
      format: options.format,
      dpi: options.dpi,
    };
    const raw = (await api.post(
      "/api/v1/visualization/chem",
      request,
    )) as Record<string, unknown>;
    return parseChemFigureResponse(raw, "chem");
  },

  /**
   * `POST /api/v1/visualization/concentration-profile` — the REAL
   * exposure figure (times + conc, equal lengths; the honest
   * minimum is two finite points).
   */
  async concentrationProfile(
    options: ConcentrationProfileOptions,
  ): Promise<ConcentrationProfileResponse> {
    const request: ConcentrationProfileRequest = {
      times: [...options.times],
      conc: [...options.conc],
      ...(options.auc === null ? {} : { auc: options.auc }),
      title: options.title,
      format: options.format,
      dpi: options.dpi,
    };
    const raw = (await api.post(
      "/api/v1/visualization/concentration-profile",
      request,
    )) as Record<string, unknown>;
    return parseConcentrationProfileResponse(raw, "concentration-profile");
  },

  /**
   * `POST /api/v1/visualization/dose-accumulation` — the REAL
   * approach-to-steady-state figure (exactly ONE of `t_half` / `ke`
   * — the route's own verdict, mirrored in the pre-flight).
   */
  async doseAccumulation(
    options: DoseAccumulationOptions,
  ): Promise<DoseAccumulationResponse> {
    const request: DoseAccumulationRequest = {
      dose: options.dose,
      tau: options.tau,
      ...(options.tHalf === null ? {} : { t_half: options.tHalf }),
      ...(options.ke === null ? {} : { ke: options.ke }),
      vd: options.vd,
      f: options.f,
      n_doses: options.nDoses,
      title: options.title,
      format: options.format,
      dpi: options.dpi,
    };
    const raw = (await api.post(
      "/api/v1/visualization/dose-accumulation",
      request,
    )) as Record<string, unknown>;
    return parseDoseAccumulationResponse(raw, "dose-accumulation");
  },

  /**
   * `POST /api/v1/visualization/md-series` — the REAL `plot_md_series`
   * figure over parsed `.xvg` text (one named series or up to four),
   * registered as a downloadable artifact through the §17 four-format
   * export stack.
   */
  async mdSeries(
    options: VizMdSeriesOptions,
  ): Promise<VizMdSeriesResponse> {
    if (Object.keys(options.series).length === 0) {
      throw new Error("the md-series figure needs at least one named series");
    }
    const request: MdSeriesRequest = {
      series: { ...options.series },
      ...(options.title === null ? {} : { title: options.title }),
      ...(options.xLabel === null ? {} : { x_label: options.xLabel }),
      ...(options.yLabel === null ? {} : { y_label: options.yLabel }),
      format: options.format,
    };
    const raw = (await api.post(
      "/api/v1/visualization/md-series",
      request,
    )) as Record<string, unknown>;
    return parseVizMdSeriesResponse(raw, "md-series");
  },

  /**
   * `POST /api/v1/visualization/interactive` — the VIZ-5 figure-as-data
   * lane: pasted traces + layout (validated through the engine's own
   * constructors) or the express one-liner over a registered dataset,
   * answered with the figure JSON (the PlotlyFigure preview contract)
   * and the deterministic self-contained HTML artifact (the sha256
   * fingerprint identical across identical requests).
   */
  async interactive(
    options: InteractiveFigureOptions,
  ): Promise<InteractiveFigureResponse> {
    assertInteractiveBounds("interactive", options);
    const request: InteractiveFigureRequest = {
      ...(options.traces === null
        ? {}
        : { traces: options.traces.map((trace) => ({ ...trace })) }),
      ...(options.layout === null ? {} : { layout: { ...options.layout } }),
      title: options.title,
      ...(options.datasetId === null
        ? {}
        : { dataset_id: options.datasetId }),
      ...(options.expressKind === null
        ? {}
        : { express_kind: options.expressKind }),
      ...(options.x === null ? {} : { x: options.x }),
      ...(options.y === null ? {} : { y: options.y }),
      ...(options.color === null ? {} : { color: options.color }),
      template: options.template,
    };
    const raw = (await api.post(
      "/api/v1/visualization/interactive",
      request,
    )) as Record<string, unknown>;
    return parseInteractiveResponse(raw, "interactive");
  },

  /**
   * `POST /api/v1/visualization/table` — the REAL `export_table`
   * (csv/tsv/xlsx/md/json/html). The backend's own 5000-row cap is
   * mirrored here — the error names both numbers, never a silent
   * truncation.
   */
  async exportTable(options: TableExportOptions): Promise<VizTableResponse> {
    if (options.rows.length === 0) {
      throw new Error("the export carries no rows");
    }
    if (options.rows.length > 5000) {
      throw new Error(
        `the export carries ${options.rows.length} rows; the backend's own cap is 5000`,
      );
    }
    const request: VisualizationTableRequest = {
      rows: [...options.rows],
      format: options.format,
      filename: options.filename,
      // explicit null = the unowned artifact lane (the model's optional
      // field is always present in the request — the keys stay mirrored)
      provenance:
        options.workflow !== undefined
          ? { workflow: options.workflow }
          : null,
    };
    const raw = (await api.post(
      "/api/v1/visualization/table",
      request,
    )) as Record<string, unknown>;
    return parseVizTableResponse(raw, "table");
  },

  /**
   * `POST /api/v1/visualization/report` — the REAL self-contained
   * HTML report as a managed job (metrics + tables + figure
   * sections, honest `file.progress` events per section). The
   * COMPLETED job's REST result payload carries the same body the
   * sync lane returns — the page relays it through the jobs client
   * (§13), never the WS event payload alone.
   */
  async report(options: ReportOptions): Promise<ReportResponse> {
    const request: ReportRequest = {
      title: options.title,
      ...(options.subtitle === null ? {} : { subtitle: options.subtitle }),
      theme: options.theme,
      ...(options.metrics === null
        ? {}
        : { metrics: { ...options.metrics } }),
      ...(options.tables === null ? {} : { tables: [...options.tables] }),
      ...(options.concentrationProfile === null
        ? {}
        : { concentration_profile: { ...options.concentrationProfile } }),
      ...(options.doseAccumulation === null
        ? {}
        : { dose_accumulation: { ...options.doseAccumulation } }),
      ...(options.stat === null ? {} : { stat: { ...options.stat } }),
      mode: options.mode,
    };
    const raw = (await api.post(
      "/api/v1/visualization/report",
      request,
    )) as Record<string, unknown>;
    if (raw["mode"] === "sync") {
      return { mode: "sync", ...parseReportBody(raw, "report(sync)") };
    }
    return { mode: "job", job: parseJobView(raw["job"], "report(job)") };
  },
};

// -- validation helpers (§8.1) ------------------------------------------

function expectObject(raw: unknown, what: string): Record<string, unknown> {
  if (typeof raw !== "object" || raw === null) {
    throw new Error(`${what}: expected an object`);
  }
  return raw as Record<string, unknown>;
}

function asNumber(raw: unknown): number | null {
  return typeof raw === "number" && Number.isFinite(raw) ? raw : null;
}

function asNumberOrNull(raw: unknown): number | null {
  return raw === null ? null : asNumber(raw);
}

function asString(raw: unknown): string {
  return typeof raw === "string" ? raw : "";
}

function asNumberArray(raw: unknown, what: string): readonly number[] {
  if (!Array.isArray(raw)) {
    throw new Error(`${what}: expected a numeric array`);
  }
  return raw.map((v) => {
    const n = asNumber(v);
    if (n === null) {
      throw new Error(`${what}: expected only finite numbers`);
    }
    return n;
  });
}

function asNumberMatrix(
  raw: unknown,
  what: string,
): readonly (readonly number[])[] {
  if (!Array.isArray(raw)) {
    throw new Error(`${what}: expected a numeric matrix`);
  }
  return raw.map((row, i) => asNumberArray(row, `${what} row ${i + 1}`));
}

// -- the response parsers ------------------------------------------------

/** Narrow the `/catalog` answer (families + palette + formats + themes). */
export function parseVizCatalog(
  raw: unknown,
  what: string,
): VizCatalogResponse {
  const r = expectObject(raw, what);
  const families = r["families"];
  if (!Array.isArray(families)) {
    throw new Error(`${what}: families is not an array`);
  }
  const parsedFamilies = families.map((row, i) => {
    const f = expectObject(row, `${what}[${i}]`);
    const family = f["family"];
    if (typeof family !== "string") {
      throw new Error(`${what}[${i}]: family is not a string`);
    }
    const kinds = f["kinds"];
    const formats = f["formats"];
    return {
      family,
      kinds: Array.isArray(kinds) ? kinds.map((k) => String(k)) : [],
      formats: Array.isArray(formats) ? formats.map((v) => String(v)) : [],
      backend: asString(f["backend"]),
      owner: asString(f["owner"]) ?? "",
      prerequisite: asString(f["prerequisite"]) ?? "",
      endpoint: asString(f["endpoint"]) ?? "",
      cost: asString(f["cost"]) ?? "",
    };
  });
  const palette = r["palette"];
  const exportFormats = r["export_formats"];
  const themes = r["report_themes"];
  return {
    families: parsedFamilies,
    palette: Array.isArray(palette) ? palette.map((v) => String(v)) : [],
    export_formats: Array.isArray(exportFormats)
      ? exportFormats.map((v) => String(v))
      : [],
    report_themes: Array.isArray(themes) ? themes.map((v) => String(v)) : [],
  };
}

/** Narrow the `POST /stat` answer (the stats dict stays type-aware). */
export function parseStatResponse(
  raw: unknown,
  what: string,
): StatResponse {
  const r = expectObject(raw, what);
  const kind = r["kind"];
  if (
    kind !== "box" && kind !== "histogram" &&
    kind !== "ecdf" && kind !== "regression" &&
    kind !== "clustermap" && kind !== "pairgrid"
  ) {
    throw new Error(`${what}: kind is not a statplots kind`);
  }
  const nPoints = asNumber(r["n_points"]);
  if (nPoints === null) {
    throw new Error(`${what}: n_points is not a finite number`);
  }
  const stats = expectObject(r["stats"], `${what} stats`);
  const artifact = r["artifact"];
  // the VIZ-4 echo: the arrays the figure was built from (the kind's
  // own shape, the request's lists verbatim)
  const dataRaw = expectObject(r["data"], `${what} data`);
  const data: StatEchoData = {
    values: dataRaw["values"] === null || dataRaw["values"] === undefined
      ? null
      : asNumberArray(dataRaw["values"], `${what} data.values`),
    x: dataRaw["x"] === null || dataRaw["x"] === undefined
      ? null
      : asNumberArray(dataRaw["x"], `${what} data.x`),
    y: dataRaw["y"] === null || dataRaw["y"] === undefined
      ? null
      : asNumberArray(dataRaw["y"], `${what} data.y`),
    matrix: dataRaw["matrix"] === null || dataRaw["matrix"] === undefined
      ? null
      : asNumberMatrix(dataRaw["matrix"], `${what} data.matrix`),
    row_labels: Array.isArray(dataRaw["row_labels"])
      ? (dataRaw["row_labels"] as readonly string[])
      : null,
    col_labels: Array.isArray(dataRaw["col_labels"])
      ? (dataRaw["col_labels"] as readonly string[])
      : null,
  };
  return {
    kind,
    n_points: nPoints,
    stats,
    artifact: artifact === null
      ? null
      : parseArtifactView(artifact, `${what} artifact`),
    data,
  };
}

/** Narrow the `POST /chem` answer (the meta stays honest-optional). */
export function parseChemFigureResponse(
  raw: unknown,
  what: string,
): ChemFigureResponse {
  const r = expectObject(raw, what);
  const artifact = parseArtifactView(r["artifact"], `${what} artifact`);
  const kind = asString(r["kind"]);
  if (kind === "") {
    throw new Error(`${what}: kind is missing`);
  }
  const datasetId = asString(r["dataset_id"]);
  if (datasetId === "") {
    throw new Error(`${what}: dataset_id is missing`);
  }
  return {
    artifact,
    kind,
    dataset_id: datasetId,
    n_valid_molecules: asNumber(r["n_valid_molecules"]),
    molecule_cap: asNumber(r["molecule_cap"]),
    dataset_a: asString(r["dataset_a"]),
    dataset_b: asString(r["dataset_b"]),
    id_column: asString(r["id_column"]),
    pool_size: asNumber(r["pool_size"]),
  };
}

/** Narrow the `POST /concentration-profile` answer. */
export function parseConcentrationProfileResponse(
  raw: unknown,
  what: string,
): ConcentrationProfileResponse {
  const r = expectObject(raw, what);
  const nPoints = asNumber(r["n_points"]);
  if (nPoints === null) {
    throw new Error(`${what}: n_points is not a finite number`);
  }
  const artifact = r["artifact"];
  if (typeof artifact !== "object" || artifact === null) {
    throw new Error(`${what}: the figure lane answered without an artifact`);
  }
  return {
    artifact: parseArtifactView(artifact, `${what} artifact`),
    n_points: nPoints,
    data: parseTimesConc(expectObject(r["data"], `${what} data`), what),
  };
}

/** The VIZ-4 echo shape: equal-length times/conc arrays. */
function parseTimesConc(
  data: Readonly<Record<string, unknown>>,
  what: string,
): { readonly times: readonly number[]; readonly conc: readonly number[] } {
  const times = asNumberArray(data["times"], `${what} data.times`);
  const conc = asNumberArray(data["conc"], `${what} data.conc`);
  if (times.length !== conc.length) {
    throw new Error(
      `${what}: data.times carries ${times.length} points, data.conc carries ${conc.length}`,
    );
  }
  return { times, conc };
}

/** Narrow the `POST /dose-accumulation` answer. */
export function parseDoseAccumulationResponse(
  raw: unknown,
  what: string,
): DoseAccumulationResponse {
  const r = expectObject(raw, what);
  const tau = asNumber(r["tau"]);
  const nDoses = asNumber(r["n_doses"]);
  if (tau === null || nDoses === null) {
    throw new Error(`${what}: tau/n_doses is not a finite number`);
  }
  const artifact = r["artifact"];
  if (typeof artifact !== "object" || artifact === null) {
    throw new Error(`${what}: the figure lane answered without an artifact`);
  }
  return {
    artifact: parseArtifactView(artifact, `${what} artifact`),
    tau,
    n_doses: nDoses,
    data: parseTimesConc(expectObject(r["data"], `${what} data`), what),
  };
}

/** Narrow the `POST /md-series` answer. */
export function parseVizMdSeriesResponse(
  raw: unknown,
  what: string,
): VizMdSeriesResponse {
  const r = expectObject(raw, what);
  const nSeries = asNumber(r["n_series"]);
  if (nSeries === null) {
    throw new Error(`${what}: n_series is not a finite number`);
  }
  const seriesRaw = expectObject(r["series"], `${what} series`);
  const series: Record<string, VizSeriesStatView> = {};
  for (const [name, row] of Object.entries(seriesRaw)) {
    const s = expectObject(row, `${what} series[${name}]`);
    const nPoints = asNumber(s["n_points"]);
    if (nPoints === null) {
      throw new Error(`${what} series[${name}]: n_points is not a finite number`);
    }
    const stats = expectObject(s["stats"], `${what} series[${name}] stats`);
    series[name] = {
      n_points: nPoints,
      label: asString(s["label"]),
      stats: {
        mean: asNumberOrNull(stats["mean"]),
        std: asNumberOrNull(stats["std"]),
        cv: asNumberOrNull(stats["cv"]),
      },
    };
  }
  if (Object.keys(series).length !== nSeries) {
    throw new Error(
      `${what}: the series block carries ${Object.keys(series).length} rows, n_series is ${nSeries}`,
    );
  }
  const plot = r["plot"];
  const artifact = r["artifact"];
  if (typeof artifact !== "object" || artifact === null) {
    throw new Error(`${what}: the figure lane answered without an artifact`);
  }
  // the VIZ-4 echo: the parsed .xvg series, verbatim
  const dataRaw = expectObject(r["data"], `${what} data`);
  const data: Record<
    string,
    { readonly x: readonly number[]; readonly y: readonly number[] }
  > = {};
  for (const [name, pairRaw] of Object.entries(dataRaw)) {
    const pair = expectObject(pairRaw, `${what} data[${name}]`);
    const x = asNumberArray(pair["x"], `${what} data[${name}].x`);
    const y = asNumberArray(pair["y"], `${what} data[${name}].y`);
    if (x.length !== y.length) {
      throw new Error(
        `${what} data[${name}]: x carries ${x.length} points, y carries ${y.length}`,
      );
    }
    data[name] = { x, y };
  }
  return {
    n_series: nSeries,
    series,
    plot: typeof plot === "object" && plot !== null
      ? (plot as Readonly<Record<string, unknown>>)
      : null,
    artifact: parseArtifactView(artifact, `${what} artifact`),
    data,
  };
}

/** Narrow the `POST /interactive` answer (the figure-as-data payload,
 * the sha256 digest pinned to its 64-hex shape). */
export function parseInteractiveResponse(
  raw: unknown,
  what: string,
): InteractiveFigureResponse {
  const r = expectObject(raw, what);
  const source = r["source"];
  if (source !== "traces" && source !== "express") {
    throw new Error(`${what}: source is not a lane name`);
  }
  const figureRaw = expectObject(r["figure"], `${what} figure`);
  const dataRaw = figureRaw["data"];
  if (!Array.isArray(dataRaw)) {
    throw new Error(`${what} figure.data: expected an array of traces`);
  }
  const data = dataRaw.map((trace, i) => {
    if (typeof trace !== "object" || trace === null) {
      throw new Error(`${what} figure.data[${i}]: expected an object`);
    }
    return trace as InteractiveTraceView;
  });
  const layoutRaw = expectObject(
    figureRaw["layout"],
    `${what} figure.layout`,
  );
  const layout: InteractiveLayoutView = {
    title: typeof layoutRaw["title"] === "string" ? layoutRaw["title"] : null,
    x_title:
      typeof layoutRaw["x_title"] === "string" ? layoutRaw["x_title"] : null,
    y_title:
      typeof layoutRaw["y_title"] === "string" ? layoutRaw["y_title"] : null,
    x_log: layoutRaw["x_log"] === true,
    y_log: layoutRaw["y_log"] === true,
    template:
      typeof layoutRaw["template"] === "string"
        ? layoutRaw["template"]
        : null,
  };
  const json = asString(figureRaw["json"]);
  if (json === "") {
    throw new Error(`${what} figure.json: expected the round-trip JSON text`);
  }
  const nTraces = asNumber(r["n_traces"]);
  if (nTraces === null) {
    throw new Error(`${what}: n_traces is not a finite number`);
  }
  const typesRaw = r["trace_types"];
  if (!Array.isArray(typesRaw)) {
    throw new Error(`${what}: trace_types is not an array`);
  }
  const sha = asString(r["html_sha256"]);
  if (!/^[0-9a-f]{64}$/.test(sha)) {
    throw new Error(`${what}: html_sha256 is not a sha256 hex digest`);
  }
  const bytes = asNumber(r["html_bytes"]);
  if (bytes === null) {
    throw new Error(`${what}: html_bytes is not a finite number`);
  }
  return {
    source,
    figure: { data, layout, json },
    n_traces: nTraces,
    trace_types: typesRaw.map((t) => String(t)),
    html_sha256: sha,
    html_bytes: bytes,
    row_cap_applied: r["row_cap_applied"] === true,
    artifact: parseArtifactView(r["artifact"], `${what} artifact`),
  };
}

/** Narrow the `POST /table` answer. */
export function parseVizTableResponse(
  raw: unknown,
  what: string,
): VizTableResponse {
  const r = expectObject(raw, what);
  const rows = asNumber(r["rows"]);
  if (rows === null) {
    throw new Error(`${what}: rows is not a finite number`);
  }
  const artifact = r["artifact"];
  if (typeof artifact !== "object" || artifact === null) {
    throw new Error(`${what}: the table lane answered without an artifact`);
  }
  return {
    artifact: parseArtifactView(artifact, `${what} artifact`),
    rows,
  };
}

/** Narrow the report body (the sync answer / the job REST result). */
export function parseReportBody(
  raw: unknown,
  what: string,
): ReportBodyView {
  const r = expectObject(raw, what);
  const title = r["title"];
  if (typeof title !== "string") {
    throw new Error(`${what}: title is not a string`);
  }
  const stages = r["stages"];
  if (!Array.isArray(stages)) {
    throw new Error(`${what}: stages is not an array`);
  }
  const figures = asNumber(r["figures"]);
  if (figures === null) {
    throw new Error(`${what}: figures is not a finite number`);
  }
  const artifact = r["artifact"];
  if (typeof artifact !== "object" || artifact === null) {
    throw new Error(`${what}: the report lane answered without an artifact`);
  }
  return {
    title,
    stages: stages.map((stage) => String(stage)),
    figures,
    artifact: parseArtifactView(artifact, `${what} artifact`),
  };
}

/**
 * Narrow one `file.progress` envelope payload — the report lane's
 * per-section telemetry (progress-only; the authoritative result
 * rides the REST jobs client, §13).
 */
export function parseJobProgressPayload(
  raw: unknown,
  what: string,
): JobProgressPayload {
  const r = expectObject(raw, what);
  const progress = r["progress"];
  if (typeof progress !== "number") {
    throw new Error(`${what}: progress is not a number`);
  }
  const stage = r["stage"];
  if (typeof stage !== "string") {
    throw new Error(`${what}: stage is not a string`);
  }
  return { progress, stage };
}

// -- the pre-flight bound helpers (the page calls these before the POST)

/** The route's own stat-series point window (`StatRequest`'s bounds). */
export const STAT_MIN_POINTS = 4;
export const STAT_MAX_POINTS = 5000;
/** The route's own md-series series cap (`_MAX_SERIES`). */
export const MD_SERIES_MAX = 4;
/** The route's own table row cap (`_MAX_ROWS`). */
export const TABLE_MAX_ROWS = 5000;
/** The route's own report tables cap (`ReportRequest`'s bound). */
export const REPORT_MAX_TABLES = 5;

/**
 * The stat lane's pre-flight (the route's own list bounds): box /
 * histogram / ecdf need `values` with `4…5000` points; regression
 * needs BOTH `x` and `y`, equal lengths, `4…5000` points each.
 */
export function assertStatBounds(
  what: string,
  kind: "box" | "histogram" | "ecdf" | "regression",
  values: readonly number[] | null,
  x: readonly number[] | null,
  y: readonly number[] | null,
): void {
  if (kind === "regression") {
    if (x === null || y === null) {
      throw new Error(`${what}: regression needs both x=[…] and y=[…]`);
    }
    if (x.length !== y.length) {
      throw new Error(
        `${what}: x carries ${x.length} points, y carries ${y.length} (equal lengths required)`,
      );
    }
    if (x.length < STAT_MIN_POINTS) {
      throw new Error(
        `${what}: ${x.length} points, at least ${STAT_MIN_POINTS} required`,
      );
    }
    if (x.length > STAT_MAX_POINTS) {
      throw new Error(
        `${what}: ${x.length} points, over the ${STAT_MAX_POINTS} cap`,
      );
    }
    return;
  }
  if (values === null) {
    throw new Error(`${what}: ${kind} needs values=[…]`);
  }
  if (values.length < STAT_MIN_POINTS) {
    throw new Error(
      `${what}: ${values.length} points, at least ${STAT_MIN_POINTS} required`,
    );
  }
  if (values.length > STAT_MAX_POINTS) {
    throw new Error(
      `${what}: ${values.length} points, over the ${STAT_MAX_POINTS} cap`,
    );
  }
}

/** The route's own VIZ-2 matrix cap (`StatRequest.matrix`'s bound). */
export const STAT_MATRIX_MAX_ROWS = 200;

/** The route's own VIZ-2 matrix column cap (bounded pairwise work). */
export const STAT_MATRIX_MAX_COLUMNS = 9;

/**
 * The VIZ-2 matrix kinds' pre-flight (the route's own bounds):
 * clustermap / pairgrid need `matrix` with `2…200` rows, every row
 * the same width in `2…9` columns, and — when given — the label lists
 * matching the shape exactly.
 */
export function assertStatMatrixBounds(
  what: string,
  kind: "clustermap" | "pairgrid",
  matrix: readonly (readonly number[])[] | null,
  rowLabels: readonly string[] | null,
  colLabels: readonly string[] | null,
): void {
  if (matrix === null) {
    throw new Error(
      `${what}: ${kind} needs matrix=[[...]] (at least 2 rows x 2 columns)`,
    );
  }
  if (matrix.length < 2) {
    throw new Error(
      `${what}: matrix carries ${matrix.length} row(s), at least 2 required`,
    );
  }
  if (matrix.length > STAT_MATRIX_MAX_ROWS) {
    throw new Error(
      `${what}: matrix carries ${matrix.length} rows, over the ${STAT_MATRIX_MAX_ROWS} cap`,
    );
  }
  const width = matrix[0]?.length ?? 0;
  if (width < 2) {
    throw new Error(
      `${what}: matrix needs at least 2 columns, got ${width}`,
    );
  }
  if (width > STAT_MATRIX_MAX_COLUMNS) {
    throw new Error(
      `${what}: ${kind} needs at most ${STAT_MATRIX_MAX_COLUMNS} columns, got ${width} — bounded pairwise work; select fewer columns`,
    );
  }
  for (let i = 0; i < matrix.length; i += 1) {
    const rowWidth = matrix[i]?.length ?? -1;
    if (rowWidth !== width) {
      throw new Error(
        `${what}: matrix row ${i + 1} carries ${rowWidth} value(s); the first row carries ${width}`,
      );
    }
  }
  if (rowLabels !== null && rowLabels.length !== matrix.length) {
    throw new Error(
      `${what}: row_labels carries ${rowLabels.length} name(s); the matrix has ${matrix.length} row(s)`,
    );
  }
  if (colLabels !== null && colLabels.length !== width) {
    throw new Error(
      `${what}: col_labels carries ${colLabels.length} name(s); the matrix has ${width} column(s)`,
    );
  }
}

/**
 * The pharma figures' pre-flight (the route's own list bounds):
 * `times` and `conc` equal lengths, `2…5000` points.
 */
export function assertSeriesPairBounds(
  what: string,
  times: readonly number[],
  conc: readonly number[],
): void {
  if (times.length !== conc.length) {
    throw new Error(
      `${what}: the times (${times.length}) and conc (${conc.length}) series must be the same length`,
    );
  }
  if (times.length < 2) {
    throw new Error(`${what}: ${times.length} points, at least 2 required`);
  }
  if (times.length > STAT_MAX_POINTS) {
    throw new Error(
      `${what}: ${times.length} points, over the ${STAT_MAX_POINTS} cap`,
    );
  }
}

/**
 * The md-series lane's pre-flight (the route's own bounds): a
 * non-empty series map with at most four entries.
 */
export function assertMdSeriesBounds(
  what: string,
  series: Readonly<Record<string, string>>,
): void {
  const names = Object.keys(series);
  if (names.length === 0) {
    throw new Error(`${what}: the series map is empty`);
  }
  if (names.length > MD_SERIES_MAX) {
    throw new Error(
      `${what}: ${names.length} series, over the ${MD_SERIES_MAX} cap`,
    );
  }
  for (const [name, text] of Object.entries(series)) {
    if (text.length === 0) {
      throw new Error(`${what}: series "${name}" is empty`);
    }
  }
}

/**
 * The dose-accumulation lane's pre-flight (the route's own verdict):
 * exactly ONE of `t_half` / `ke`.
 */
export function assertDoseAccumulationPair(
  what: string,
  tHalf: number | null,
  ke: number | null,
): void {
  if ((tHalf === null) === (ke === null)) {
    throw new Error(`${what}: give exactly one of t_half / ke`);
  }
}

/**
 * The report lane's pre-flight (the route's own bounds): the theme
 * must be the catalog's own, the tables list (when given) `1…5`.
 */
export function assertReportBounds(
  what: string,
  theme: string,
  reportThemes: readonly string[],
  tables: readonly Record<string, unknown>[] | null,
): void {
  if (!reportThemes.includes(theme)) {
    throw new Error(
      `${what}: unknown theme ${theme}; see GET /api/v1/visualization/catalog`,
    );
  }
  if (tables !== null) {
    if (tables.length < 1) {
      throw new Error(`${what}: the tables list must be non-empty when given`);
    }
    if (tables.length > REPORT_MAX_TABLES) {
      throw new Error(
        `${what}: ${tables.length} tables, over the ${REPORT_MAX_TABLES} cap`,
      );
    }
  }
}

// -- part33 Phase 3.2: the field-specific validation message lane ----------------
//
// The six StatPlots kinds' refusals (the page's own paste-lane parsers,
// the pre-flight asserts, and the route's/engine's own 422s) each
// indict ONE input lane. The classifier maps the message onto that
// lane so the page can anchor it at the exact selector instead of one
// generic banner — presentation routing only: the backend's own
// validation stays the authority, and the raw detail is always
// preserved for the expandable diagnostics.

/** The paste-lane input a stat refusal indicts (or `general` — the banner). */
export type StatLane =
  | "values"
  | "x"
  | "y"
  | "matrix"
  | "rowLabels"
  | "colLabels"
  | "general";

/**
 * Map one stat-lane message onto the input it indicts. The vocabulary
 * is the stable surface the route (`routes/visualization.py`'s own 422
 * literals) and the engines (`viz/statplots.py`'s own
 * DataValidationError raises) actually emit, plus the page's own
 * paste-lane labels. A pair message (`x … y`) anchors at the first
 * lane; a kind-scalar refusal (`bins`, `whis`) and anything unknown
 * stays `general` — never a guessed field.
 */
export function classifyStatLane(message: string): StatLane {
  const text = message.toLowerCase();
  if (
    text.includes("the row labels lane") ||
    text.includes("row_labels")
  ) {
    return "rowLabels";
  }
  if (
    text.includes("the column labels lane") ||
    text.includes("col_labels")
  ) {
    return "colLabels";
  }
  if (
    text.includes("the matrix lane") ||
    text.includes("matrix") ||
    text.includes("2x2") ||
    text.includes("constant column") ||
    text.includes("pairgrid") ||
    text.includes("clustermap") ||
    text.includes("data is empty") ||
    text.includes("data contains nan") ||
    text.includes("data must be")
  ) {
    return "matrix";
  }
  if (
    text.includes("the x lane") ||
    text.includes("x has") ||
    text.includes("x carries") ||
    text.includes("x (") ||
    text.includes("both x")
  ) {
    return "x";
  }
  if (
    text.includes("the y lane") ||
    text.includes("y has") ||
    text.includes("y carries") ||
    text.includes("y (")
  ) {
    return "y";
  }
  if (
    text.includes("the values lane") ||
    text.includes("values") ||
    text.includes("needs at least") ||
    text.includes("value(s)")
  ) {
    return "values";
  }
  return "general";
}

/** One stat-lane refusal, field-anchored, with the raw detail preserved. */
export interface StatErrorView {
  /** The lane the message indicts (`general` rides the banner). */
  lane: StatLane;
  /** The actionable message (the route's/engine's own words verbatim). */
  message: string;
  /** The HTTP status (`null` — a pre-flight refusal, no request left). */
  status: number | null;
  /** The raw structured detail (the 422 body verbatim; `null` pre-flight). */
  rawDetail: unknown;
}

/** Narrow one ApiError detail to its message form (the page's own rule). */
function describeApiDetail(error: ApiError): string {
  const detail = error.detail;
  if (
    typeof detail === "object" &&
    detail !== null &&
    "detail" in detail &&
    typeof (detail as Record<string, unknown>)["detail"] === "string"
  ) {
    return (detail as Record<string, string>)["detail"] as string;
  }
  if (typeof detail === "string") {
    return detail;
  }
  return `HTTP ${error.status}`;
}

/**
 * Describe one stat-lane failure for the field-anchored message: the
 * classifier picks the lane, the message rides verbatim, and the raw
 * structured detail + HTTP status are preserved for the expandable
 * diagnostics. Non-Api errors (the pre-flight's own labeled refusals)
 * carry no status and no raw body.
 */
export function describeStatError(error: unknown): StatErrorView {
  if (error instanceof ApiError) {
    const message = describeApiDetail(error);
    return {
      lane: classifyStatLane(message),
      message,
      status: error.status,
      rawDetail: error.detail,
    };
  }
  const message = error instanceof Error ? error.message : String(error);
  return {
    lane: classifyStatLane(message),
    message,
    status: null,
    rawDetail: null,
  };
}
