/**
 * The PK/PD client — part11 §11.6's workflow service (the
 * non-compartmental analysis, compartment models, minimal PBPK,
 * sigmoid Emax pharmacodynamics and population simulation surface
 * over the REAL backend).
 *
 * The backend contract (mirrored field-for-field from the route source
 * `routes/pkpd.py`; the request bodies come from the generated OpenAPI
 * types — the same one-DTO-source rule the Python drift guards in
 * `tests/test_pkpd_workspace.py` pin for this client):
 *
 * * `GET /api/v1/pkpd/catalog` — the route inventory (four groups:
 *   nca / models / pd / population, each naming the backend functions
 *   the group wraps).
 * * `POST /api/v1/pkpd/nca` — `NcaRequest` (the REAL `nca_summary` +
 *   both `auc_trapezoid` variants + the `fit_terminal_phase`
 *   regression; an invalid series is the validator's own honest 422).
 * * `POST /api/v1/pkpd/steady-state` — `SteadyStateRequest` (the
 *   interval NCA `steady_state_metrics` over one 0…τ profile).
 * * `POST /api/v1/pkpd/iv-bolus` — `IvBolusRequest` (the analytical
 *   one-compartment IV curve).
 * * `POST /api/v1/pkpd/bateman` — `BatemanRequest` (the oral
 *   one-compartment absorption/elimination curve).
 * * `POST /api/v1/pkpd/superposition` — `SuperpositionRequest` (the
 *   REAL `superposition` accumulation over the causal bateman unit
 *   response).
 * * `POST /api/v1/pkpd/pbpk` — `PbpkRequest` (the `MinimalPBPK`
 *   five-compartment perfusion-limited model; the frame's own columns
 *   `time, venous, lung, liver, kidney, rest, C_plasma`).
 * * `POST /api/v1/pkpd/pd` — `PdRequest` (the sigmoid Emax
 *   `effect_table` over a concentration grid).
 * * `POST /api/v1/pkpd/ddi` — `DdiRequest` (PK-3, the DDI
 *   risk-assessment lane over the REAL DDI stack: the inhibition lane
 *   answers the FDA-2020 basic-model AUC ratio `1 / (fm/R + 1 - fm)`
 *   over the engine's own `R = 1 + I/Ki` — Ki direct or derived
 *   through the engine's Cheng-Prusoff triple — with the FDA
 *   classification and, against an optional `observed_ratio` anchor,
 *   the Guest et al. window verdict; the qualification lane answers
 *   the GMFE scorecard; `include_network` serves the real 34-record
 *   digoxin P-gp network).
 * * `POST /api/v1/pkpd/sensitivity` — `SensitivityRequest` (PK-4,
 *   the OSP-Suite sensitivity workflow over the closed-form models:
 *   the elasticity `d ln(PK) / d ln(p)` rows in the engine's own
 *   `sa.csv` schema, the cumulative-0.9 tornado ranking, and the
 *   31-entry standard-PK-parameter registry).
 * * `POST /api/v1/pkpd/population` — `PopulationRequest` →
 *   `{mode: "job", job: JobView}` (the default lane; the route batches
 *   the subjects 50 per batch, each batch a REAL seeded
 *   `simulate_population` call, and publishes honest `job.progress`
 *   envelopes per batch — narrowed here by `parseJobProgressPayload`;
 *   the COMPLETED job's REST result payload is the same body the sync
 *   lane returns, and the page relays the authoritative REST result
 *   through the jobs client (§13), never the WS event payload alone) /
 *   `{mode: "sync", …}` (the population summary curves — mean / p5 /
 *   p95 — plus the first subject profiles). A negative omega is the
 *   route's own honest 422.
 *
 * The figure lanes (the concentration-time exposure profile and the
 * sigmoid Emax response curve — §11.6 stage seven's Exposure/Response
 * Visualization, drawn only from points that actually arrived) ride
 * `POST /api/v1/artifacts/figure`; the export rides the rows-based
 * `POST /api/v1/visualization/table` — both posted from the
 * generated types, parsed here with `parseArtifactView`.
 *
 * Pre-flight bounds (the route's own pydantic list bounds, enforced
 * before the request fires so the page never meets a 422 it did not
 * anticipate): the series lengths (`>= 2` for NCA/steady-state and
 * the population grid, `>= 1` for the model lanes, all `<= 10000`;
 * the PD grid `<= 2000`; the population grid `<= 2000`) and the
 * population vectors' exact lengths (`theta` 3, `omega_diag` 1). The
 * scalar value ranges stay the backend's own honest 422s — they are
 * scientific verdicts, not transport errors.
 */

import { api } from "@/services/api/client";
import { parseArtifactView, type ArtifactView } from "@/services/artifacts/client";
import { type JobView, parseJobView } from "@/services/jobs/types";
import type { components } from "@/types/api.d";

type NcaRequest = components["schemas"]["NcaRequest"];
type SteadyStateRequest = components["schemas"]["SteadyStateRequest"];
type IvBolusRequest = components["schemas"]["IvBolusRequest"];
type BatemanRequest = components["schemas"]["BatemanRequest"];
type SuperpositionRequest = components["schemas"]["SuperpositionRequest"];
type OdeEvent = components["schemas"]["OdeEvent"];
type OdeRequest = components["schemas"]["OdeRequest"];
type PbpkRequest = components["schemas"]["PbpkRequest"];
type PdRequest = components["schemas"]["PdRequest"];
type PopulationRequest = components["schemas"]["PopulationRequest"];
type DdiRequest = components["schemas"]["DdiRequest"];
type SensitivityRequest = components["schemas"]["SensitivityRequest"];
type FigureRequest = components["schemas"]["FigureRequest"];
type VisualizationTableRequest =
  components["schemas"]["VisualizationTableRequest"];

// -- the response views (hand-written, runtime-narrowed) --------------

/** One `/catalog` group row — the route's own keys. */
export interface PkpdCatalogGroup {
  readonly group: string;
  readonly routes: readonly string[];
  readonly backend: string;
}

/** The `GET /api/v1/pkpd/catalog` answer. */
export interface PkpdCatalogResponse {
  readonly groups: readonly PkpdCatalogGroup[];
}

/** `nca_summary().as_dict()` — the six non-compartmental metrics. */
export interface NcaSummaryView {
  readonly AUC: number;
  readonly AUMC: number;
  readonly MRT: number;
  readonly Cmax: number;
  readonly Tmax: number;
  readonly t_half_terminal: number;
}

/** `fit_terminal_phase` — the terminal-phase log-linear regression. */
export interface TerminalPhaseView {
  readonly start_index: number;
  readonly end_index: number;
  readonly n_points: number;
  readonly lambda_z: number;
  readonly r2: number;
  readonly r2_adj: number;
  readonly half_life: number;
  readonly clast_pred: number;
  readonly span_half_lives: number;
  readonly span_low: boolean;
  readonly method: string;
}

/** The `POST /api/v1/pkpd/nca` answer. */
export interface NcaResponse {
  readonly summary: NcaSummaryView;
  readonly auc_trapezoid_linear: number;
  readonly auc_trapezoid_log: number | null;
  readonly terminal: TerminalPhaseView;
  readonly n_points: number;
}

/** `steady_state_metrics().as_dict()` — the interval metrics. */
export interface SteadyStateMetricsView {
  readonly AUC_tau: number;
  readonly Cavg: number;
  readonly Cmax_ss: number;
  readonly Cmin_ss: number;
  readonly Ctrough: number;
  readonly fluctuation: number;
  readonly swing: number;
  readonly CL_ss: number | null;
  readonly R_accum: number | null;
}

/** The `POST /api/v1/pkpd/steady-state` answer. */
export interface SteadyStateResponse {
  readonly tau: number;
  readonly metrics: SteadyStateMetricsView;
  readonly n_points: number;
}

/** The `POST /api/v1/pkpd/iv-bolus` answer. */
export interface IvBolusResponse {
  readonly c0: number;
  readonly ke: number;
  readonly n_points: number;
  /** part25 Phase 7 — the chart's OWN X: the exact time grid (h) the
   * backend evaluated `concentration` on (never the UI's mutable
   * request-side grid). */
  readonly times: readonly number[];
  readonly concentration: readonly number[];
}

/** The `POST /api/v1/pkpd/bateman` answer. */
export interface BatemanResponse {
  readonly dose_per_volume: number;
  readonly ka: number;
  readonly ke: number;
  readonly n_points: number;
  /** part25 Phase 7 — the chart's OWN X (time, h). */
  readonly times: readonly number[];
  readonly concentration: readonly number[];
}

/** The `POST /api/v1/pkpd/superposition` answer. */
export interface SuperpositionResponse {
  readonly tau: number;
  readonly n_doses: number;
  readonly n_points: number;
  /** part25 Phase 7 — the chart's OWN X (time, h). */
  readonly times: readonly number[];
  readonly concentration: readonly number[];
}

/** One dosing record — the engine's own `Event` vocabulary. */
export interface OdeEventOptions {
  readonly time: number;
  readonly amt: number;
  readonly rate?: number;
  /** The dosing compartment (the model's own state name; the model's
   * first declared state when omitted). */
  readonly cmt?: string | null;
  /** The inter-dose interval + the extra-dose count (the regimen
   * grammar: one row can carry a whole b.i.d. course). */
  readonly ii?: number;
  readonly addl?: number;
  readonly evid?: 1 | 3;
}

/** `POST /api/v1/pkpd/ode` — PK-2, the custom compartmental model. */
export interface OdeOptions {
  /** The engine's own RxODE-style model source (``d/dt(...)`` lines,
   * parameter assignments, declared outputs). */
  readonly model: string;
  readonly params?: Readonly<Record<string, number>> | null;
  readonly events: readonly OdeEventOptions[];
  readonly times: readonly number[];
  /** The column (a state or a declared output) whose series feeds the
   * NCA-on-top. */
  readonly ncaColumn?: string | null;
  readonly method?: "rk4" | "euler";
  readonly h?: number;
}

/** The `POST /api/v1/pkpd/ode` answer — the profile arrays. */
export interface OdeResponse {
  readonly states: readonly string[];
  readonly n_points: number;
  readonly times: readonly number[];
  readonly profiles: Readonly<Record<string, readonly number[]>>;
  readonly outputs: Readonly<Record<string, readonly number[]>> | null;
  readonly nca: {
    readonly column: string;
    readonly summary: Readonly<Record<string, number>>;
  } | null;
}

/**
 * One PBPK frame row — `time` plus one column per compartment and
 * the derived plasma concentration (`MinimalPBPK.COMPARTMENTS` is the
 * route's own tuple; `C_plasma` is the frame's own inserted column,
 * always present).
 */
export interface PbpkRow {
  readonly time: number;
  readonly C_plasma: number;
  readonly [compartment: string]: number;
}

/** The `POST /api/v1/pkpd/pbpk` answer. */
export interface PbpkResponse {
  readonly route: "iv" | "oral";
  readonly dose_mg: number;
  readonly compartments: readonly string[];
  readonly n_points: number;
  readonly rows: readonly PbpkRow[];
}

/** The `POST /api/v1/pkpd/pd` answer (the sigmoid Emax table). */
export interface PdResponse {
  readonly e0: number;
  readonly emax: number;
  readonly ec50: number;
  readonly hill: number;
  readonly n_points: number;
  readonly concentration: readonly number[];
  readonly effect: readonly number[];
}

/** The population summary curves (mean / p5 / p95 per time point). */
export interface PopulationSummaryView {
  readonly mean: readonly number[];
  readonly p5: readonly number[];
  readonly p95: readonly number[];
}

/**
 * The population body — the shape BOTH lanes return (the sync answer
 * and the COMPLETED job's REST `result` payload; the page relays the
 * authoritative REST result through the jobs client, never the WS
 * event payload alone).
 */
export interface PopulationBodyView {
  readonly n_subjects: number;
  readonly n_times: number;
  readonly seed: number;
  /** part25 Phase 7 — the chart's OWN X: the exact time grid (h) the
   * summary series were computed on. The job lane completes long
   * after the UI's request-side grid may have been edited, so the
   * REST relay carries the grid the backend actually used. */
  readonly times: readonly number[];
  readonly summary: PopulationSummaryView;
  readonly subject_profiles: readonly (readonly number[])[];
}

/** The sync-mode population answer. */
export interface PopulationSyncResponse extends PopulationBodyView {
  readonly mode: "sync";
}

/** The job-mode population answer. */
export interface PopulationJobResponse {
  readonly mode: "job";
  readonly job: JobView;
}

export type PopulationResponse =
  | PopulationSyncResponse
  | PopulationJobResponse;

/**
 * One `job.progress` envelope payload — the population lane's REAL
 * per-batch telemetry (`JobManager.report_progress`'s own
 * `{progress, stage}` dict; progress-only, never the result).
 */
export interface JobProgressPayload {
  readonly progress: number;
  readonly stage: string;
}

// -- the DDI lane (PK-3): the response views ----------------------------

/**
 * The GMFE qualification scorecard — the engine's own
 * `qualification_metrics` block (the same shape the observed-anchor
 * verdict's one-pair qualification carries).
 */
export interface DdiQualificationView {
  readonly n: number;
  readonly gmfe: number;
  readonly fraction_within_twofold: number;
  readonly fraction_within_guest: number;
}

/**
 * The observed-anchor verdict (present only when the inhibition lane
 * was given `observed_ratio`): the Guest et al. acceptance cone over
 * the anchor's own ratio, both within-verdicts, and the anchor's own
 * FDA category.
 */
export interface DdiObservedView {
  readonly ratio: number;
  readonly guest_limits: { readonly lower: number; readonly upper: number };
  readonly within_guest: boolean;
  readonly within_twofold: boolean;
  readonly classification: string;
  readonly qualification: DdiQualificationView;
}

/**
 * One perpetrator group of the real 34-record digoxin P-gp network —
 * the engine's own `ddi_network_summary` aggregation. The median/min/
 * max AUC ratios are absent when the group recorded no AUC ratios;
 * `median_cmax_ratio` is absent per group when no Cmax ratio was
 * recorded.
 */
export interface DdiNetworkGroup {
  readonly perpetrator: string;
  readonly route: string;
  readonly n: number;
  readonly median_auc_ratio: number | null;
  readonly min_auc_ratio: number | null;
  readonly max_auc_ratio: number | null;
  readonly median_cmax_ratio: number | null;
}

/** The network block (`include_network=true` only). */
export interface DdiNetworkView {
  readonly victim: string;
  readonly n_records: number;
  readonly groups: readonly DdiNetworkGroup[];
}

/**
 * The inhibition-mode `POST /api/v1/pkpd/ddi` answer — the FDA-2020
 * basic-model verdict over the engine's own `R`.
 */
export interface DdiInhibitionResponse {
  readonly mode: "inhibition";
  readonly ki: number;
  /** `"direct"` (the caller's Ki) or `"chen_prusoff"` (the derived Ki). */
  readonly ki_source: "direct" | "chen_prusoff";
  readonly inhibitor_conc: number;
  readonly fm: number;
  /** The engine's own `R = 1 + I/Ki`. */
  readonly r_inhibition: number;
  /** The engine's own `competitive_inhibition_factor` (1/R). */
  readonly clint_multiplier: number;
  /** The FDA-2020 basic model `1 / (fm/R + 1 - fm)`. */
  readonly auc_ratio: number;
  /** The FDA 2020 vocabulary verdict the engine's own classifier answers. */
  readonly classification: string;
  readonly observed: DdiObservedView | null;
  readonly network: DdiNetworkView | null;
}

/**
 * The qualification-mode `POST /api/v1/pkpd/ddi` answer — the GMFE
 * scorecard over the observed/predicted ratio pairs.
 */
export interface DdiQualificationResponse {
  readonly mode: "qualification";
  readonly n_pairs: number;
  readonly metrics: DdiQualificationView;
  readonly network: DdiNetworkView | null;
}

/** The `POST /api/v1/pkpd/ddi` answer — either lane, by its `mode`. */
export type DdiResponse = DdiInhibitionResponse | DdiQualificationResponse;

// -- the sensitivity lane (PK-4): the response views --------------------

/**
 * One `sa.csv` row — the engine's own sensitivity schema, one row per
 * varied parameter (`Value` is the elasticity `d ln(PK) / d ln(p)`;
 * a legitimate 0.0 stays 0.0).
 */
export interface SensitivityRow {
  readonly QuantityPath: string;
  readonly Parameter: string;
  readonly PKParameter: string;
  readonly Value: number;
}

/**
 * One row of the engine's own 31-entry standard-PK-parameter registry
 * (`OSPSuite.PKParameters.xml`, served verbatim).
 */
export interface PkParameterRegistryRow {
  readonly name: string;
  readonly displayName: string;
  /** `Always` | `Single` | `Multi` — the registry's own modes. */
  readonly mode: string;
  readonly dimension: string;
}

/**
 * The `POST /api/v1/pkpd/sensitivity` answer — the elasticity rows,
 * the engine's own cumulative-0.9 ranking, and the registry frame.
 */
export interface SensitivityResponse {
  readonly model: "iv-bolus" | "bateman";
  readonly pk_parameter: string;
  readonly dose: number;
  readonly params: Readonly<Record<string, number>>;
  readonly number_of_steps: number;
  readonly variation_range: number;
  readonly output_path: string;
  readonly rows: readonly SensitivityRow[];
  readonly thresholded_rows: readonly SensitivityRow[];
  readonly registry: readonly PkParameterRegistryRow[];
}

// -- the option payloads ----------------------------------------------

export interface NcaOptions {
  readonly times: readonly number[];
  readonly conc: readonly number[];
}

export interface SteadyStateOptions extends NcaOptions {
  readonly tau: number;
  readonly dose: number | null;
  readonly lambdaZ: number | null;
}

export interface IvBolusOptions {
  readonly c0: number;
  readonly ke: number;
  readonly times: readonly number[];
}

export interface BatemanOptions {
  readonly dosePerVolume: number;
  readonly ka: number;
  readonly ke: number;
  readonly times: readonly number[];
}

export interface SuperpositionOptions extends BatemanOptions {
  readonly tau: number;
  readonly nDoses: number;
}

export interface PbpkOptions {
  readonly times: readonly number[];
  readonly doseMg: number;
  readonly route: "iv" | "oral";
  readonly ka: number;
  readonly f: number;
  readonly bw: number;
  readonly clint: number;
  readonly fu: number;
  readonly bp: number;
  readonly kpLung: number;
  readonly kpLiver: number;
  readonly kpKidney: number;
  readonly kpRest: number;
}

export interface PdOptions {
  readonly concentrations: readonly number[];
  readonly e0: number;
  readonly emax: number;
  readonly ec50: number;
  readonly hill: number;
}

export interface PopulationOptions {
  readonly theta: readonly number[];
  readonly omegaDiag: readonly number[];
  readonly times: readonly number[];
  readonly nSubjects: number;
  readonly seed: number;
  readonly sigmaAdd: number;
  readonly sigmaProp: number;
  readonly nProfiles: number;
  readonly mode: "job" | "sync";
}

/** The concentration-time exposure figure's curve + format. */
export interface ExposureFigureOptions {
  readonly times: readonly number[];
  readonly conc: readonly number[];
  readonly title: string;
  readonly filename: string;
  readonly format: "PNG" | "SVG" | "TIFF" | "JPEG";
}

/** The sigmoid Emax response figure's table + format. */
export interface ResponseFigureOptions {
  readonly concentrations: readonly number[];
  readonly effect: readonly number[];
  readonly title: string;
  readonly filename: string;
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

/**
 * The `POST /api/v1/pkpd/ddi` request — either lane. The inhibition
 * lane takes Ki directly OR the Cheng-Prusoff triple (the either/or
 * conflict is the route's own honest 422, never a client-side guess);
 * the qualification lane takes the observed/predicted ratio arrays.
 */
export interface DdiOptions {
  /** The lane: the inhibition verdict or the qualification scorecard. */
  readonly mode: "inhibition" | "qualification";
  /** The direct inhibition constant (mutually exclusive with the triple). */
  readonly ki?: number | null;
  /** The Cheng-Prusoff triple — used only when `ki` is absent. */
  readonly ic50?: number | null;
  readonly substrateConc?: number | null;
  readonly km?: number | null;
  /** The inhibitor concentration `[I]`. */
  readonly inhibitorConc?: number | null;
  /** The fraction metabolized (the engine defaults to 1.0). */
  readonly fm?: number | null;
  /** The observed AUC-ratio anchor (the Guest window verdict). */
  readonly observedRatio?: number | null;
  /** The qualification lane's observed ratio array. */
  readonly observed?: readonly number[] | null;
  /** The qualification lane's predicted ratio array. */
  readonly predicted?: readonly number[] | null;
  /** Whether the digoxin P-gp network block rides the answer. */
  readonly includeNetwork: boolean;
}

/**
 * The `POST /api/v1/pkpd/sensitivity` request — the OSP defaults for
 * the variation knobs (`variation_range` 0.1, `number_of_steps` 2).
 */
export interface SensitivityOptions {
  readonly model: "iv-bolus" | "bateman";
  /** The model's own reference values (its own parameter vocabulary). */
  readonly params: Readonly<Record<string, number>>;
  /** The standard PK parameter whose sensitivity is measured. */
  readonly pkParameter: string;
  readonly dose: number;
  readonly variationRange: number;
  readonly numberOfSteps: number;
}

// -- the api object ----------------------------------------------------

export const pkpdApi = {
  /** `GET /api/v1/pkpd/catalog` — the route inventory. */
  async catalog(): Promise<PkpdCatalogResponse> {
    const raw = await api.get<Record<string, unknown>>(
      "/api/v1/pkpd/catalog",
    );
    return parsePkpdCatalog(raw, "pkpd catalog");
  },

  /**
   * `POST /api/v1/pkpd/nca` — the REAL non-compartmental analysis:
   * `nca_summary` + both `auc_trapezoid` variants + the terminal-phase
   * fit. An invalid series (negative concentrations, non-finite
   * values, mismatched lengths) is the validator's own honest 422,
   * surfaced verbatim.
   */
  async nca(options: NcaOptions): Promise<NcaResponse> {
    const request: NcaRequest = {
      times: [...options.times],
      conc: [...options.conc],
    };
    const raw = (await api.post(
      "/api/v1/pkpd/nca",
      request,
    )) as Record<string, unknown>;
    return parseNcaResponse(raw, "nca");
  },

  /**
   * `POST /api/v1/pkpd/steady-state` — the interval NCA over one
   * steady-state 0…τ profile (legitimate zeros — troughs and
   * not-yet-absorbed segments — are data here; only the backend's own
   * DataValidationError 422 states the rest).
   */
  async steadyState(
    options: SteadyStateOptions,
  ): Promise<SteadyStateResponse> {
    const request: SteadyStateRequest = {
      times: [...options.times],
      conc: [...options.conc],
      tau: options.tau,
      dose: options.dose,
      lambda_z: options.lambdaZ,
    };
    const raw = (await api.post(
      "/api/v1/pkpd/steady-state",
      request,
    )) as Record<string, unknown>;
    return parseSteadyStateResponse(raw, "steady-state");
  },

  /** `POST /api/v1/pkpd/iv-bolus` — the analytical IV curve. */
  async ivBolus(options: IvBolusOptions): Promise<IvBolusResponse> {
    const request: IvBolusRequest = {
      c0: options.c0,
      ke: options.ke,
      times: [...options.times],
    };
    const raw = (await api.post(
      "/api/v1/pkpd/iv-bolus",
      request,
    )) as Record<string, unknown>;
    return parseIvBolusResponse(raw, "iv-bolus");
  },

  /** `POST /api/v1/pkpd/bateman` — the oral one-compartment curve. */
  async bateman(options: BatemanOptions): Promise<BatemanResponse> {
    const request: BatemanRequest = {
      dose_per_volume: options.dosePerVolume,
      ka: options.ka,
      ke: options.ke,
      times: [...options.times],
    };
    const raw = (await api.post(
      "/api/v1/pkpd/bateman",
      request,
    )) as Record<string, unknown>;
    return parseBatemanResponse(raw, "bateman");
  },

  /**
   * `POST /api/v1/pkpd/superposition` — the REAL dose accumulation
   * over the causal bateman unit response (the clamped time-since-dose
   * is the route's own honest causal continuation).
   */
  async superposition(
    options: SuperpositionOptions,
  ): Promise<SuperpositionResponse> {
    const request: SuperpositionRequest = {
      dose_per_volume: options.dosePerVolume,
      ka: options.ka,
      ke: options.ke,
      times: [...options.times],
      tau: options.tau,
      n_doses: options.nDoses,
    };
    const raw = (await api.post(
      "/api/v1/pkpd/superposition",
      request,
    )) as Record<string, unknown>;
    return parseSuperpositionResponse(raw, "superposition");
  },

  /**
   * `POST /api/v1/pkpd/ode` — PK-2: the generic compartmental ODE
   * lane over the REAL `ODEModel` + `solve_ode` engines (the
   * event-table grammar: bolus, infusion, `ii`/`addl` regimens,
   * missed doses as zero-`amt` events), with the NCA-on-top over
   * the requested column.
   */
  async ode(options: OdeOptions): Promise<OdeResponse> {
    const events: OdeEvent[] = options.events.map((row) => ({
      time: row.time,
      amt: row.amt,
      rate: row.rate ?? 0,
      cmt: row.cmt ?? null,
      ii: row.ii ?? 0,
      addl: row.addl ?? 0,
      evid: row.evid ?? 1,
    }));
    const request: OdeRequest = {
      model: options.model,
      params: options.params
        ? (options.params as OdeRequest["params"])
        : null,
      events: events as OdeRequest["events"],
      times: [...options.times],
      nca_column: options.ncaColumn ?? null,
      method: options.method ?? "rk4",
      h: options.h ?? 0.02,
    };
    const raw = (await api.post(
      "/api/v1/pkpd/ode",
      request,
    )) as Record<string, unknown>;
    return parseOdeResponse(raw, "ode");
  },

  /**
   * `POST /api/v1/pkpd/pbpk` — the `MinimalPBPK` five-compartment
   * perfusion-limited model (the frame's own columns, verbatim).
   */
  async pbpk(options: PbpkOptions): Promise<PbpkResponse> {
    const request: PbpkRequest = {
      times: [...options.times],
      dose_mg: options.doseMg,
      route: options.route,
      ka: options.ka,
      f: options.f,
      bw: options.bw,
      clint: options.clint,
      fu: options.fu,
      bp: options.bp,
      kp_lung: options.kpLung,
      kp_liver: options.kpLiver,
      kp_kidney: options.kpKidney,
      kp_rest: options.kpRest,
    };
    const raw = (await api.post(
      "/api/v1/pkpd/pbpk",
      request,
    )) as Record<string, unknown>;
    return parsePbpkResponse(raw, "pbpk");
  },

  /**
   * `POST /api/v1/pkpd/pd` — the sigmoid Emax `effect_table` over the
   * concentration grid (the response curve is the engine's own
   * verdict, never a client-side guess).
   */
  async pd(options: PdOptions): Promise<PdResponse> {
    const request: PdRequest = {
      concentrations: [...options.concentrations],
      e0: options.e0,
      emax: options.emax,
      ec50: options.ec50,
      hill: options.hill,
    };
    const raw = (await api.post(
      "/api/v1/pkpd/pd",
      request,
    )) as Record<string, unknown>;
    return parsePdResponse(raw, "pd");
  },

  /**
   * `POST /api/v1/pkpd/population` — the REAL seeded population
   * simulation with IIV on `ka`. The default job lane batches the
   * subjects (50 per batch, each batch its own seeded call) and
   * publishes honest `job.progress` envelopes the tracker renders;
   * the COMPLETED job's REST result payload carries the same body the
   * sync lane returns — the page relays it through the jobs client
   * (§13), never the WS event payload alone. A negative omega is the route's
   * own honest 422, surfaced verbatim.
   */
  async population(
    options: PopulationOptions,
  ): Promise<PopulationResponse> {
    const request: PopulationRequest = {
      theta: [...options.theta],
      omega_diag: [...options.omegaDiag],
      times: [...options.times],
      n_subjects: options.nSubjects,
      seed: options.seed,
      sigma_add: options.sigmaAdd,
      sigma_prop: options.sigmaProp,
      n_profiles: options.nProfiles,
      mode: options.mode,
    };
    const raw = (await api.post(
      "/api/v1/pkpd/population",
      request,
    )) as Record<string, unknown>;
    if (raw["mode"] === "sync") {
      return { mode: "sync", ...parsePopulationBody(raw, "population(sync)") };
    }
    return { mode: "job", job: parseJobView(raw["job"], "population(job)") };
  },

  /**
   * `POST /api/v1/pkpd/ddi` — PK-3: the DDI risk assessment over the
   * REAL engine. The inhibition lane answers the FDA-2020 basic-model
   * AUC ratio `1 / (fm/R + 1 - fm)` over the engine's own
   * `R = 1 + I/Ki` (Ki direct, or derived through the engine's own
   * Cheng-Prusoff triple), with the FDA classification and — against
   * the optional `observedRatio` anchor — the Guest et al. window
   * verdict; the qualification lane answers the GMFE scorecard. The
   * either/or Ki conflict, the missing scalars and the mismatched
   * arrays are the route's own honest 422s, surfaced verbatim.
   */
  async ddi(options: DdiOptions): Promise<DdiResponse> {
    const request: DdiRequest = {
      mode: options.mode,
      ki: options.ki ?? null,
      ic50: options.ic50 ?? null,
      substrate_conc: options.substrateConc ?? null,
      km: options.km ?? null,
      inhibitor_conc: options.inhibitorConc ?? null,
      fm: options.fm ?? null,
      observed_ratio: options.observedRatio ?? null,
      observed: options.observed ? [...options.observed] : null,
      predicted: options.predicted ? [...options.predicted] : null,
      include_network: options.includeNetwork,
    };
    const raw = (await api.post(
      "/api/v1/pkpd/ddi",
      request,
    )) as Record<string, unknown>;
    return parseDdiResponse(raw, "ddi");
  },

  /**
   * `POST /api/v1/pkpd/sensitivity` — PK-4: the OSP-Suite parameter
   * sensitivity workflow over the closed-form models — every parameter
   * varied symmetrically at `ref * (1 ± variation_range · k/steps)`
   * with the elasticity `d ln(PK) / d ln(p)` answered in the engine's
   * own `sa.csv` schema, plus the cumulative-0.9 tornado ranking and
   * the 31-entry standard-PK-parameter registry. An unknown or
   * unsupported `pk_parameter` is the route's own honest 422 naming
   * its own vocabulary.
   */
  async sensitivity(options: SensitivityOptions): Promise<SensitivityResponse> {
    const request: SensitivityRequest = {
      model: options.model,
      params: { ...options.params },
      pk_parameter: options.pkParameter,
      dose: options.dose,
      variation_range: options.variationRange,
      number_of_steps: options.numberOfSteps,
    };
    const raw = (await api.post(
      "/api/v1/pkpd/sensitivity",
      request,
    )) as Record<string, unknown>;
    return parseSensitivityResponse(raw, "sensitivity");
  },

  /**
   * `POST /api/v1/artifacts/figure` — the concentration-time exposure
   * profile as one REAL scatter figure (x = the time grid, y = the
   * concentrations the backend actually computed — drawn only from
   * points that arrived; the honest minimum is two finite points).
   */
  async exposureFigure(
    options: ExposureFigureOptions,
  ): Promise<ArtifactView> {
    const x: number[] = [];
    const y: number[] = [];
    const n = Math.min(options.times.length, options.conc.length);
    for (let i = 0; i < n; i += 1) {
      const t = options.times[i] as number | undefined;
      const c = options.conc[i] as number | undefined;
      if (t !== undefined && c !== undefined && Number.isFinite(t) && Number.isFinite(c)) {
        x.push(t);
        y.push(c);
      }
    }
    if (x.length < 2) {
      throw new Error(
        "an exposure figure needs at least two finite time/concentration points",
      );
    }
    const request: FigureRequest = {
      kind: "scatter",
      x,
      y,
      title: options.title,
      format: options.format,
      dpi: 150,
      filename: options.filename,
      // R436 (part26 Phase 10 / R10) — the ownership tag: this figure
      // belongs to the PK/PD workflow's own result card (the
      // `workflow="pkpd"` filter finds it), never the generic gallery
      provenance: { workflow: "pkpd" },
    };
    const raw = (await api.post(
      "/api/v1/artifacts/figure",
      request,
    )) as Record<string, unknown>;
    const artifact = raw["artifact"];
    if (typeof artifact !== "object" || artifact === null) {
      throw new Error("the figure lane answered without an artifact");
    }
    return parseArtifactView(artifact, "exposure figure");
  },

  /**
   * `POST /api/v1/artifacts/figure` — the sigmoid Emax response curve
   * as one REAL scatter figure (x = the concentration grid, y = the
   * effect the engine computed — the EC50 midpoint visible as the
   * curve's own bend, never an annotation the client invented).
   */
  async responseFigure(
    options: ResponseFigureOptions,
  ): Promise<ArtifactView> {
    const x: number[] = [];
    const y: number[] = [];
    const n = Math.min(options.concentrations.length, options.effect.length);
    for (let i = 0; i < n; i += 1) {
      const c = options.concentrations[i] as number | undefined;
      const e = options.effect[i] as number | undefined;
      if (c !== undefined && e !== undefined && Number.isFinite(c) && Number.isFinite(e)) {
        x.push(c);
        y.push(e);
      }
    }
    if (x.length < 2) {
      throw new Error(
        "a response figure needs at least two finite concentration/effect points",
      );
    }
    const request: FigureRequest = {
      kind: "scatter",
      x,
      y,
      title: options.title,
      format: options.format,
      dpi: 150,
      filename: options.filename,
      // R436 (part26 Phase 10 / R10) — the ownership tag: this figure
      // belongs to the PK/PD workflow's own result card (the
      // `workflow="pkpd"` filter finds it), never the generic gallery
      provenance: { workflow: "pkpd" },
    };
    const raw = (await api.post(
      "/api/v1/artifacts/figure",
      request,
    )) as Record<string, unknown>;
    const artifact = raw["artifact"];
    if (typeof artifact !== "object" || artifact === null) {
      throw new Error("the figure lane answered without an artifact");
    }
    return parseArtifactView(artifact, "response figure");
  },

  /**
   * `POST /api/v1/visualization/table` — the workspace's rows as a
   * REAL table artifact (the §17 export stack). The backend's own
   * 5000-row cap is mirrored here — the error names both numbers,
   * never a silent truncation.
   */
  async exportTable(options: TableExportOptions): Promise<ArtifactView> {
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
    const artifact = raw["artifact"];
    if (typeof artifact !== "object" || artifact === null) {
      throw new Error("the table lane answered without an artifact");
    }
    return parseArtifactView(artifact, "table export");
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

/** A required finite-number array with a length window (labeled errors). */
function numberArray(
  raw: unknown,
  what: string,
  minLength: number,
  maxLength: number,
): readonly number[] {
  if (!Array.isArray(raw)) {
    throw new Error(`${what}: expected an array`);
  }
  if (raw.length < minLength) {
    throw new Error(`${what}: ${raw.length} points, at least ${minLength} required`);
  }
  if (raw.length > maxLength) {
    throw new Error(`${what}: ${raw.length} points, over the ${maxLength} cap`);
  }
  const out: number[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const v = asNumber(raw[i]);
    if (v === null) {
      throw new Error(`${what}[${i}]: not a finite number`);
    }
    out.push(v);
  }
  return out;
}

/** The series pre-flight (equal lengths, `>= 2` points, `<= 10000`). */
function assertSeriesBounds(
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
  if (times.length > 10000) {
    throw new Error(
      `${what}: ${times.length} points, over the 10000 cap`,
    );
  }
}

// -- the response parsers ------------------------------------------------

/** Narrow the `/catalog` answer. */
export function parsePkpdCatalog(
  raw: unknown,
  what: string,
): PkpdCatalogResponse {
  const r = expectObject(raw, what);
  const groups = r["groups"];
  if (!Array.isArray(groups)) {
    throw new Error(`${what}: groups is not an array`);
  }
  return {
    groups: groups.map((row, i) => {
      const g = expectObject(row, `${what}[${i}]`);
      const group = g["group"];
      if (typeof group !== "string") {
        throw new Error(`${what}[${i}]: group is not a string`);
      }
      const routes = g["routes"];
      if (!Array.isArray(routes)) {
        throw new Error(`${what}[${i}]: routes is not an array`);
      }
      return {
        group,
        routes: routes.map((route) => String(route)),
        backend: asString(g["backend"]),
      };
    }),
  };
}

/** Narrow the `nca_summary().as_dict()` block. */
function parseNcaSummary(raw: unknown, what: string): NcaSummaryView {
  const r = expectObject(raw, what);
  const AUC = asNumber(r["AUC"]);
  const AUMC = asNumber(r["AUMC"]);
  const MRT = asNumber(r["MRT"]);
  const Cmax = asNumber(r["Cmax"]);
  const Tmax = asNumber(r["Tmax"]);
  const halfTerminal = asNumber(r["t_half_terminal"]);
  if (
    AUC === null || AUMC === null || MRT === null ||
    Cmax === null || Tmax === null || halfTerminal === null
  ) {
    throw new Error(`${what}: a summary metric is not a finite number`);
  }
  return {
    AUC,
    AUMC,
    MRT,
    Cmax,
    Tmax,
    t_half_terminal: halfTerminal,
  };
}

/** Narrow the `fit_terminal_phase` block. */
function parseTerminalPhase(raw: unknown, what: string): TerminalPhaseView {
  const r = expectObject(raw, what);
  const spanLow = r["span_low"];
  if (typeof spanLow !== "boolean") {
    throw new Error(`${what}: span_low is not a boolean`);
  }
  const start = asNumber(r["start_index"]);
  const end = asNumber(r["end_index"]);
  const points = asNumber(r["n_points"]);
  const lambdaZ = asNumber(r["lambda_z"]);
  const r2 = asNumber(r["r2"]);
  const r2Adj = asNumber(r["r2_adj"]);
  const halfLife = asNumber(r["half_life"]);
  const clastPred = asNumber(r["clast_pred"]);
  const span = asNumber(r["span_half_lives"]);
  if (
    start === null || end === null || points === null || lambdaZ === null ||
    r2 === null || r2Adj === null || halfLife === null ||
    clastPred === null || span === null
  ) {
    throw new Error(`${what}: a terminal-phase field is not a finite number`);
  }
  return {
    start_index: start,
    end_index: end,
    n_points: points,
    lambda_z: lambdaZ,
    r2,
    r2_adj: r2Adj,
    half_life: halfLife,
    clast_pred: clastPred,
    span_half_lives: span,
    span_low: spanLow,
    method: asString(r["method"]),
  };
}

/** Narrow the `POST /nca` answer. */
export function parseNcaResponse(
  raw: unknown,
  what: string,
): NcaResponse {
  const r = expectObject(raw, what);
  const linear = asNumber(r["auc_trapezoid_linear"]);
  if (linear === null) {
    throw new Error(`${what}: auc_trapezoid_linear is not a finite number`);
  }
  const n = asNumber(r["n_points"]);
  if (n === null) {
    throw new Error(`${what}: n_points is not a finite number`);
  }
  return {
    summary: parseNcaSummary(r["summary"], `${what} summary`),
    auc_trapezoid_linear: linear,
    auc_trapezoid_log: asNumberOrNull(r["auc_trapezoid_log"]),
    terminal: parseTerminalPhase(r["terminal"], `${what} terminal`),
    n_points: n,
  };
}

/** Narrow the `steady_state_metrics().as_dict()` block. */
function parseSteadyStateMetrics(
  raw: unknown,
  what: string,
): SteadyStateMetricsView {
  const r = expectObject(raw, what);
  const AUC_tau = asNumber(r["AUC_tau"]);
  const Cavg = asNumber(r["Cavg"]);
  const Cmax = asNumber(r["Cmax_ss"]);
  const Cmin = asNumber(r["Cmin_ss"]);
  const Ctrough = asNumber(r["Ctrough"]);
  const fluctuation = asNumber(r["fluctuation"]);
  const swing = asNumber(r["swing"]);
  if (
    AUC_tau === null || Cavg === null || Cmax === null || Cmin === null ||
    Ctrough === null || fluctuation === null || swing === null
  ) {
    throw new Error(`${what}: an interval metric is not a finite number`);
  }
  return {
    AUC_tau,
    Cavg,
    Cmax_ss: Cmax,
    Cmin_ss: Cmin,
    Ctrough,
    fluctuation,
    swing,
    CL_ss: asNumberOrNull(r["CL_ss"]),
    R_accum: asNumberOrNull(r["R_accum"]),
  };
}

/** Narrow the `POST /steady-state` answer. */
export function parseSteadyStateResponse(
  raw: unknown,
  what: string,
): SteadyStateResponse {
  const r = expectObject(raw, what);
  const tau = asNumber(r["tau"]);
  const n = asNumber(r["n_points"]);
  if (tau === null || n === null) {
    throw new Error(`${what}: tau/n_points is not a finite number`);
  }
  return {
    tau,
    metrics: parseSteadyStateMetrics(r["metrics"], `${what} metrics`),
    n_points: n,
  };
}

/** Narrow the `POST /iv-bolus` answer. */
export function parseIvBolusResponse(
  raw: unknown,
  what: string,
): IvBolusResponse {
  const r = expectObject(raw, what);
  const c0 = asNumber(r["c0"]);
  const ke = asNumber(r["ke"]);
  const n = asNumber(r["n_points"]);
  if (c0 === null || ke === null || n === null) {
    throw new Error(`${what}: c0/ke/n_points is not a finite number`);
  }
  const times = numberArray(r["times"], `${what} times`, 1, 10000);
  const concentration = numberArray(
    r["concentration"], `${what} concentration`, 1, 10000,
  );
  if (times.length !== concentration.length) {
    throw new Error(
      `${what}: times carries ${times.length} points but concentration ` +
        `carries ${concentration.length} — the chart draws exact pairs only`,
    );
  }
  return { c0, ke, n_points: n, times, concentration };
}

/** Narrow a named number-array record (the ODE profiles/outputs). */
function numberArrayRecord(
  raw: unknown,
  what: string,
): Readonly<Record<string, readonly number[]>> {
  const r = expectObject(raw, what);
  const out: Record<string, readonly number[]> = {};
  for (const [key, value] of Object.entries(r)) {
    out[key] = numberArray(
      value,
      `${what}[${key}]`,
      1,
      10000,
    );
  }
  return out;
}

/** Narrow the `POST /ode` answer (PK-2 — the profile arrays + NCA). */
export function parseOdeResponse(
  raw: unknown,
  what: string,
): OdeResponse {
  const r = expectObject(raw, what);
  const states: string[] = [];
  if (Array.isArray(r["states"])) {
    for (const s of r["states"]) {
      states.push(asString(s));
    }
  } else {
    throw new Error(`${what}: states is not an array`);
  }
  const n = asNumber(r["n_points"]);
  if (n === null) {
    throw new Error(`${what}: n_points is not a finite number`);
  }
  const times = numberArray(r["times"], `${what} times`, 1, 10000);
  let outputs: Readonly<Record<string, readonly number[]>> | null = null;
  if (r["outputs"] !== null && r["outputs"] !== undefined) {
    outputs = numberArrayRecord(r["outputs"], `${what} outputs`);
  }
  let nca: OdeResponse["nca"] = null;
  if (r["nca"] !== null && r["nca"] !== undefined) {
    const nr = expectObject(r["nca"], `${what} nca`);
    const summary = expectObject(nr["summary"], `${what} nca summary`);
    const numbers: Record<string, number> = {};
    for (const [key, value] of Object.entries(summary)) {
      const v = asNumberOrNull(value);
      if (v !== null) {
        numbers[key] = v;
      }
    }
    nca = { column: asString(nr["column"]), summary: numbers };
  }
  return {
    states,
    n_points: n,
    times,
    profiles: numberArrayRecord(r["profiles"], `${what} profiles`),
    outputs,
    nca,
  };
}

/** Narrow the `POST /bateman` answer. */
export function parseBatemanResponse(
  raw: unknown,
  what: string,
): BatemanResponse {
  const r = expectObject(raw, what);
  const dpv = asNumber(r["dose_per_volume"]);
  const ka = asNumber(r["ka"]);
  const ke = asNumber(r["ke"]);
  const n = asNumber(r["n_points"]);
  if (dpv === null || ka === null || ke === null || n === null) {
    throw new Error(`${what}: dose_per_volume/ka/ke/n_points is not finite`);
  }
  const times = numberArray(r["times"], `${what} times`, 1, 10000);
  const concentration = numberArray(
    r["concentration"], `${what} concentration`, 1, 10000,
  );
  if (times.length !== concentration.length) {
    throw new Error(
      `${what}: times carries ${times.length} points but concentration ` +
        `carries ${concentration.length} — the chart draws exact pairs only`,
    );
  }
  return { dose_per_volume: dpv, ka, ke, n_points: n, times, concentration };
}

/** Narrow the `POST /superposition` answer. */
export function parseSuperpositionResponse(
  raw: unknown,
  what: string,
): SuperpositionResponse {
  const r = expectObject(raw, what);
  const tau = asNumber(r["tau"]);
  const nd = asNumber(r["n_doses"]);
  const n = asNumber(r["n_points"]);
  if (tau === null || nd === null || n === null) {
    throw new Error(`${what}: tau/n_doses/n_points is not a finite number`);
  }
  const times = numberArray(r["times"], `${what} times`, 1, 10000);
  const concentration = numberArray(
    r["concentration"], `${what} concentration`, 1, 10000,
  );
  if (times.length !== concentration.length) {
    throw new Error(
      `${what}: times carries ${times.length} points but concentration ` +
        `carries ${concentration.length} — the chart draws exact pairs only`,
    );
  }
  return { tau, n_doses: nd, n_points: n, times, concentration };
}

/** Narrow the `POST /pbpk` answer. */
export function parsePbpkResponse(
  raw: unknown,
  what: string,
): PbpkResponse {
  const r = expectObject(raw, what);
  const route = r["route"];
  if (route !== "iv" && route !== "oral") {
    throw new Error(`${what}: route is not "iv" or "oral"`);
  }
  const dose = asNumber(r["dose_mg"]);
  const n = asNumber(r["n_points"]);
  if (dose === null || n === null) {
    throw new Error(`${what}: dose_mg/n_points is not a finite number`);
  }
  const compartmentsRaw = r["compartments"];
  if (!Array.isArray(compartmentsRaw) || compartmentsRaw.length < 1) {
    throw new Error(`${what}: compartments is not a non-empty array`);
  }
  const compartments = compartmentsRaw.map((c) => String(c));
  const rowsRaw = r["rows"];
  if (!Array.isArray(rowsRaw)) {
    throw new Error(`${what}: rows is not an array`);
  }
  const rows: PbpkRow[] = rowsRaw.map((row, i) => {
    const rr = expectObject(row, `${what} rows[${i}]`);
    const time = asNumber(rr["time"]);
    if (time === null) {
      throw new Error(`${what} rows[${i}]: time is not a finite number`);
    }
    const out: Record<string, number> = { time };
    for (const compartment of compartments) {
      const v = asNumber(rr[compartment]);
      if (v === null) {
        throw new Error(
          `${what} rows[${i}]: compartment ${compartment} is not a finite number`,
        );
      }
      out[compartment] = v;
    }
    const plasma = asNumber(rr["C_plasma"]);
    if (plasma === null) {
      throw new Error(
        `${what} rows[${i}]: C_plasma is not a finite number (the frame's own derived column)`,
      );
    }
    out["C_plasma"] = plasma;
    return out as PbpkRow;
  });
  return { route, dose_mg: dose, compartments, n_points: n, rows };
}

/** Narrow the `POST /pd` answer. */
export function parsePdResponse(raw: unknown, what: string): PdResponse {
  const r = expectObject(raw, what);
  const e0 = asNumber(r["e0"]);
  const emax = asNumber(r["emax"]);
  const ec50 = asNumber(r["ec50"]);
  const hill = asNumber(r["hill"]);
  const n = asNumber(r["n_points"]);
  if (e0 === null || emax === null || ec50 === null || hill === null || n === null) {
    throw new Error(`${what}: a model scalar is not a finite number`);
  }
  const concentration = numberArray(
    r["concentration"], `${what} concentration`, 1, 2000,
  );
  const effect = numberArray(r["effect"], `${what} effect`, 1, 2000);
  if (concentration.length !== effect.length) {
    throw new Error(
      `${what}: concentration (${concentration.length}) and effect (${effect.length}) lengths differ`,
    );
  }
  return { e0, emax, ec50, hill, n_points: n, concentration, effect };
}

/** Narrow the population body (the sync answer / the job REST result). */
export function parsePopulationBody(
  raw: unknown,
  what: string,
): PopulationBodyView {
  const r = expectObject(raw, what);
  const nSubjects = asNumber(r["n_subjects"]);
  const nTimes = asNumber(r["n_times"]);
  const seed = asNumber(r["seed"]);
  if (nSubjects === null || nTimes === null || seed === null) {
    throw new Error(`${what}: n_subjects/n_times/seed is not a finite number`);
  }
  const summaryRaw = expectObject(r["summary"], `${what} summary`);
  const mean = numberArray(summaryRaw["mean"], `${what} summary.mean`, 1, 2000);
  const p5 = numberArray(summaryRaw["p5"], `${what} summary.p5`, 1, 2000);
  const p95 = numberArray(summaryRaw["p95"], `${what} summary.p95`, 1, 2000);
  if (mean.length !== p5.length || mean.length !== p95.length) {
    throw new Error(`${what}: the summary curve lengths differ`);
  }
  if (mean.length !== nTimes) {
    throw new Error(
      `${what}: summary carries ${mean.length} points, the grid is ${nTimes}`,
    );
  }
  const times = numberArray(r["times"], `${what} times`, 1, 2000);
  if (times.length !== nTimes) {
    throw new Error(
      `${what}: times carries ${times.length} points, the grid is ` +
        `${nTimes} — the chart draws exact pairs only`,
    );
  }
  const profilesRaw = r["subject_profiles"];
  if (!Array.isArray(profilesRaw)) {
    throw new Error(`${what}: subject_profiles is not an array`);
  }
  const subjectProfiles = profilesRaw.map((profile, i) =>
    numberArray(profile, `${what} subject_profiles[${i}]`, 1, 2000),
  );
  return {
    n_subjects: nSubjects,
    n_times: nTimes,
    seed,
    times,
    summary: { mean, p5, p95 },
    subject_profiles: subjectProfiles,
  };
}

/**
 * Narrow one `job.progress` envelope payload — the population lane's
 * per-batch telemetry (progress-only; the authoritative result rides
 * the REST jobs client, §13).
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

// -- the DDI lane (PK-3) parsers ----------------------------------------

/** The FDA 2020 vocabulary the engine's own classifier answers. */
const DDI_CLASSIFICATIONS: readonly string[] = [
  "no DDI",
  "weak inhibitor",
  "moderate inhibitor",
  "strong inhibitor",
  "weak inducer",
  "moderate inducer",
  "strong inducer",
];

/** A required string field (empty answers are refused, not coerced). */
function requiredString(raw: unknown, what: string): string {
  if (typeof raw !== "string" || raw === "") {
    throw new Error(`${what} is not a non-empty string`);
  }
  return raw;
}

/** A required FDA-2020 classification label. */
function ddiClassification(raw: unknown, what: string): string {
  const label = requiredString(raw, what);
  if (!DDI_CLASSIFICATIONS.includes(label)) {
    throw new Error(
      `${what}: "${label}" is not in the engine's FDA 2020 vocabulary`,
    );
  }
  return label;
}

/** Narrow the `qualification_metrics` block (either lane's shape). */
function parseDdiQualification(
  raw: unknown,
  what: string,
): DdiQualificationView {
  const r = expectObject(raw, what);
  const n = asNumber(r["n"]);
  const gmfe = asNumber(r["gmfe"]);
  const twoFold = asNumber(r["fraction_within_twofold"]);
  const guest = asNumber(r["fraction_within_guest"]);
  if (n === null || gmfe === null || twoFold === null || guest === null) {
    throw new Error(`${what}: a qualification metric is not a finite number`);
  }
  return {
    n,
    gmfe,
    fraction_within_twofold: twoFold,
    fraction_within_guest: guest,
  };
}

/** Narrow one network group (median_cmax_ratio may be absent per group). */
function parseDdiNetworkGroup(
  raw: unknown,
  what: string,
): DdiNetworkGroup {
  const r = expectObject(raw, what);
  const n = asNumber(r["n"]);
  if (n === null) {
    throw new Error(`${what}: n is not a finite number`);
  }
  return {
    perpetrator: requiredString(r["perpetrator"], `${what} perpetrator`),
    route: requiredString(r["route"], `${what} route`),
    n,
    median_auc_ratio: asNumberOrNull(r["median_auc_ratio"]),
    min_auc_ratio: asNumberOrNull(r["min_auc_ratio"]),
    max_auc_ratio: asNumberOrNull(r["max_auc_ratio"]),
    median_cmax_ratio: asNumberOrNull(r["median_cmax_ratio"]),
  };
}

/** Narrow the network block (the real digoxin P-gp groups). */
function parseDdiNetwork(raw: unknown, what: string): DdiNetworkView {
  const r = expectObject(raw, what);
  const records = asNumber(r["n_records"]);
  if (records === null) {
    throw new Error(`${what}: n_records is not a finite number`);
  }
  const groupsRaw = r["groups"];
  if (!Array.isArray(groupsRaw)) {
    throw new Error(`${what}: groups is not an array`);
  }
  return {
    victim: requiredString(r["victim"], `${what} victim`),
    n_records: records,
    groups: groupsRaw.map((group, i) =>
      parseDdiNetworkGroup(group, `${what} groups[${i}]`),
    ),
  };
}

/** Narrow the observed-anchor verdict block. */
function parseDdiObserved(raw: unknown, what: string): DdiObservedView {
  const r = expectObject(raw, what);
  const ratio = asNumber(r["ratio"]);
  if (ratio === null) {
    throw new Error(`${what}: ratio is not a finite number`);
  }
  const limits = expectObject(r["guest_limits"], `${what} guest_limits`);
  const lower = asNumber(limits["lower"]);
  const upper = asNumber(limits["upper"]);
  if (lower === null || upper === null) {
    throw new Error(
      `${what}: a Guest limit is not a finite number`,
    );
  }
  const withinGuest = r["within_guest"];
  if (typeof withinGuest !== "boolean") {
    throw new Error(`${what}: within_guest is not a boolean`);
  }
  const withinTwofold = r["within_twofold"];
  if (typeof withinTwofold !== "boolean") {
    throw new Error(`${what}: within_twofold is not a boolean`);
  }
  return {
    ratio,
    guest_limits: { lower, upper },
    within_guest: withinGuest,
    within_twofold: withinTwofold,
    classification: ddiClassification(r["classification"], `${what} classification`),
    qualification: parseDdiQualification(
      r["qualification"],
      `${what} qualification`,
    ),
  };
}

/**
 * Narrow the `POST /ddi` answer (either lane, by its own `mode`).
 */
export function parseDdiResponse(
  raw: unknown,
  what: string,
): DdiResponse {
  const r = expectObject(raw, what);
  const mode = r["mode"];
  if (mode !== "inhibition" && mode !== "qualification") {
    throw new Error(`${what}: mode is not "inhibition" or "qualification"`);
  }
  const network =
    r["network"] === null || r["network"] === undefined
      ? null
      : parseDdiNetwork(r["network"], `${what} network`);
  if (mode === "qualification") {
    const nPairs = asNumber(r["n_pairs"]);
    if (nPairs === null) {
      throw new Error(`${what}: n_pairs is not a finite number`);
    }
    return {
      mode: "qualification",
      n_pairs: nPairs,
      metrics: parseDdiQualification(r["metrics"], `${what} metrics`),
      network,
    };
  }
  const ki = asNumber(r["ki"]);
  const inhibitorConc = asNumber(r["inhibitor_conc"]);
  const fm = asNumber(r["fm"]);
  const rInhibition = asNumber(r["r_inhibition"]);
  const clintMultiplier = asNumber(r["clint_multiplier"]);
  const aucRatio = asNumber(r["auc_ratio"]);
  if (
    ki === null || inhibitorConc === null || fm === null ||
    rInhibition === null || clintMultiplier === null || aucRatio === null
  ) {
    throw new Error(`${what}: an inhibition scalar is not a finite number`);
  }
  const kiSource = r["ki_source"];
  if (kiSource !== "direct" && kiSource !== "chen_prusoff") {
    throw new Error(
      `${what}: ki_source is not "direct" or "chen_prusoff"`,
    );
  }
  return {
    mode: "inhibition",
    ki,
    ki_source: kiSource,
    inhibitor_conc: inhibitorConc,
    fm,
    r_inhibition: rInhibition,
    clint_multiplier: clintMultiplier,
    auc_ratio: aucRatio,
    classification: ddiClassification(
      r["classification"],
      `${what} classification`,
    ),
    observed:
      r["observed"] === null || r["observed"] === undefined
        ? null
        : parseDdiObserved(r["observed"], `${what} observed`),
    network,
  };
}

// -- the sensitivity lane (PK-4) parsers ---------------------------------

/** Narrow one `sa.csv` row (the engine's own schema). */
function parseSensitivityRow(
  raw: unknown,
  what: string,
): SensitivityRow {
  const r = expectObject(raw, what);
  const value = asNumber(r["Value"]);
  if (value === null) {
    throw new Error(`${what}: Value is not a finite number`);
  }
  return {
    QuantityPath: requiredString(r["QuantityPath"], `${what} QuantityPath`),
    Parameter: requiredString(r["Parameter"], `${what} Parameter`),
    PKParameter: requiredString(r["PKParameter"], `${what} PKParameter`),
    Value: value,
  };
}

/** Narrow the `rows` / `thresholded_rows` arrays (min rows per call). */
function parseSensitivityRows(
  raw: unknown,
  what: string,
  minLength: number,
): readonly SensitivityRow[] {
  if (!Array.isArray(raw)) {
    throw new Error(`${what}: expected an array`);
  }
  if (raw.length < minLength) {
    throw new Error(`${what}: ${raw.length} rows, at least ${minLength} required`);
  }
  return raw.map((row, i) => parseSensitivityRow(row, `${what}[${i}]`));
}

/** Narrow one 31-entry registry row. */
function parseRegistryRow(
  raw: unknown,
  what: string,
): PkParameterRegistryRow {
  const r = expectObject(raw, what);
  return {
    name: requiredString(r["name"], `${what} name`),
    displayName: requiredString(r["displayName"], `${what} displayName`),
    mode: requiredString(r["mode"], `${what} mode`),
    dimension: requiredString(r["dimension"], `${what} dimension`),
  };
}

/** Narrow the `POST /sensitivity` answer. */
export function parseSensitivityResponse(
  raw: unknown,
  what: string,
): SensitivityResponse {
  const r = expectObject(raw, what);
  const model = r["model"];
  if (model !== "iv-bolus" && model !== "bateman") {
    throw new Error(`${what}: model is not "iv-bolus" or "bateman"`);
  }
  const dose = asNumber(r["dose"]);
  const steps = asNumber(r["number_of_steps"]);
  const variation = asNumber(r["variation_range"]);
  if (dose === null || steps === null || variation === null) {
    throw new Error(
      `${what}: dose/number_of_steps/variation_range is not a finite number`,
    );
  }
  const paramsRaw = expectObject(r["params"], `${what} params`);
  const params: Record<string, number> = {};
  for (const [key, value] of Object.entries(paramsRaw)) {
    const v = asNumber(value);
    if (v === null) {
      throw new Error(`${what} params[${key}]: not a finite number`);
    }
    params[key] = v;
  }
  if (Object.keys(params).length === 0) {
    throw new Error(`${what}: params carries no reference values`);
  }
  const registryRaw = r["registry"];
  if (!Array.isArray(registryRaw) || registryRaw.length < 1) {
    throw new Error(`${what}: registry is not a non-empty array`);
  }
  return {
    model,
    pk_parameter: requiredString(r["pk_parameter"], `${what} pk_parameter`),
    dose,
    params,
    number_of_steps: steps,
    variation_range: variation,
    output_path: requiredString(r["output_path"], `${what} output_path`),
    rows: parseSensitivityRows(r["rows"], `${what} rows`, 1),
    thresholded_rows: parseSensitivityRows(
      r["thresholded_rows"],
      `${what} thresholded_rows`,
      0,
    ),
    registry: registryRaw.map((row, i) =>
      parseRegistryRow(row, `${what} registry[${i}]`),
    ),
  };
}

// -- the pre-flight bound helpers (the page calls these before the POST)

/**
 * The NCA/steady-state pre-flight (the route's own list bounds):
 * equal lengths, `>= 2` points, `<= 10000`.
 */
export function assertNcaSeriesBounds(
  what: string,
  times: readonly number[],
  conc: readonly number[],
): void {
  assertSeriesBounds(what, times, conc);
}

/**
 * The model lanes' pre-flight (the route's own list bounds): `>= 1`
 * time point, `<= 10000`.
 */
export function assertTimesBounds(
  what: string,
  times: readonly number[],
): void {
  if (times.length < 1) {
    throw new Error(`${what}: the time grid carries no points`);
  }
  if (times.length > 10000) {
    throw new Error(`${what}: ${times.length} points, over the 10000 cap`);
  }
}

/**
 * The population pre-flight (the route's own exact vector shapes):
 * `theta` exactly 3, `omega_diag` exactly 1, the grid `>= 2` and
 * `<= 2000` points.
 */
export function assertPopulationBounds(
  what: string,
  theta: readonly number[],
  omegaDiag: readonly number[],
  times: readonly number[],
): void {
  if (theta.length !== 3) {
    throw new Error(
      `${what}: theta carries ${theta.length} values, exactly 3 required`,
    );
  }
  if (omegaDiag.length !== 1) {
    throw new Error(
      `${what}: omega_diag carries ${omegaDiag.length} values, exactly 1 required`,
    );
  }
  if (times.length < 2) {
    throw new Error(`${what}: ${times.length} grid points, at least 2 required`);
  }
  if (times.length > 2000) {
    throw new Error(`${what}: ${times.length} grid points, over the 2000 cap`);
  }
}

// ---------------------------------------------------------------------------
// PK-5 (the roadmap's row 40): the NLME estimation lane + the poppk
// diagnostics over user-supplied tables
// ---------------------------------------------------------------------------

/** The `NlmeFitRequest` mirror (source: demo ground truth or raw rows). */
export interface NlmeFitOptions {
  readonly source: "demo" | "records";
  readonly seed: number;
  readonly nSubjects: number;
  /** The raw observation rows (the records lane): ID/TIME_H/CONC_MG_L/
   * DOSE_MG/WEIGHT_KG per row. */
  readonly records: ReadonlyArray<Record<string, number>> | null;
  readonly iterations: number;
  readonly lr: number;
  readonly mode: "job" | "sync";
}

/** One raw records row parsed off the paste lane. */
export interface NlmeRawRowView extends Record<string, number> {
  readonly ID: number;
  readonly TIME_H: number;
  readonly CONC_MG_L: number;
  readonly DOSE_MG: number;
  readonly WEIGHT_KG: number;
}

/** The fit block: theta/omega/sigma + the objective surfaces. */
export interface NlmeFitBlock {
  readonly theta: Readonly<Record<string, number>>;
  readonly omega: Readonly<Record<string, number>>;
  readonly sigma: Readonly<Record<string, number>>;
  readonly ofv: number;
  readonly n_iterations: number;
  readonly history: readonly number[];
  readonly n_subjects: number;
  readonly n_observations: number;
  readonly n_parameters: number;
  readonly aic: number;
  readonly bic: number;
}

/** The diagnostics block: shrinkage + conditioning + gof (the row's
 * own acceptance clause — these ride EVERY fit). */
export interface NlmeDiagnosticsBlock {
  readonly eta_shrinkage_pct: Readonly<Record<string, number>>;
  readonly omega_condition_number: number;
  readonly gof: Readonly<Record<string, number>>;
}

/** One prediction row (PRED/IPRED/CWRES per observation). */
export interface NlmePredictionRow {
  readonly ID: number;
  readonly TIME: number;
  readonly DV: number;
  readonly PRED: number;
  readonly IPRED: number;
  readonly CWRES: number;
}

/** The `/pkpd/nlme/fit` body (sync answer + job result payload). */
export interface NlmeFitBodyView {
  readonly fit: NlmeFitBlock;
  readonly diagnostics: NlmeDiagnosticsBlock;
  readonly truth: Readonly<Record<string, number>> | null;
  readonly recovery: Readonly<Record<string, number>> | null;
  readonly etas: ReadonlyArray<Readonly<Record<string, number>>>;
  readonly predictions: readonly NlmePredictionRow[];
}

export interface NlmeFitJobResponse {
  readonly mode: "job";
  readonly job: JobView;
}

export interface NlmeFitSyncResponse extends NlmeFitBodyView {
  readonly mode: "sync";
}

export type NlmeFitResponse = NlmeFitJobResponse | NlmeFitSyncResponse;

/** The `/pkpd/nlme/diagnostics` answer (each block null when not
 * computed — the honest absent lane, never implied zeros). */
export interface PoppkDiagnosticsView {
  readonly computed: readonly string[];
  readonly eta_shrinkage_pct: Readonly<Record<string, number>> | null;
  readonly condition_number: number | null;
  readonly gof: Readonly<Record<string, number>> | null;
  readonly epsilon_shrinkage_pct: number | null;
}

function _numberRecord(
  raw: unknown,
  what: string,
): Record<string, number> {
  const obj = expectObject(raw, what);
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(obj)) {
    const num = asNumber(value);
    out[key] = num ?? 0;
  }
  return out;
}

export function parseNlmeFitBody(raw: unknown, what: string): NlmeFitBodyView {
  const r = expectObject(raw, what);
  const fitRaw = expectObject(r["fit"], `${what} fit`);
  const ofv = asNumber(fitRaw["ofv"]);
  const aic = asNumber(fitRaw["aic"]);
  const bic = asNumber(fitRaw["bic"]);
  const nSub = asNumber(fitRaw["n_subjects"]);
  const nObs = asNumber(fitRaw["n_observations"]);
  const nPar = asNumber(fitRaw["n_parameters"]);
  const nIter = asNumber(fitRaw["n_iterations"]);
  if (
    ofv === null || aic === null || bic === null || nSub === null ||
    nObs === null || nPar === null || nIter === null
  ) {
    throw new Error(`${what}: the fit block is missing its numeric surfaces`);
  }
  const historyRaw = fitRaw["history"];
  const diagnosticsRaw = expectObject(r["diagnostics"], `${what} diagnostics`);
  const cond = asNumber(diagnosticsRaw["omega_condition_number"]);
  if (cond === null) {
    throw new Error(
      `${what}: omega_condition_number is not a finite number`,
    );
  }
  const predictionsRaw = r["predictions"];
  if (!Array.isArray(predictionsRaw)) {
    throw new Error(`${what}: predictions is not an array`);
  }
  const predictions: NlmePredictionRow[] = predictionsRaw.map((row, i) => {
    const p = expectObject(row, `${what} predictions[${i}]`);
    const id = asNumber(p["ID"]);
    const time = asNumber(p["TIME"]);
    const dv = asNumber(p["DV"]);
    const pred = asNumber(p["PRED"]);
    const ipred = asNumber(p["IPRED"]);
    const cwres = asNumber(p["CWRES"]);
    if (
      id === null || time === null || dv === null || pred === null ||
      ipred === null || cwres === null
    ) {
      throw new Error(`${what}: predictions[${i}] is missing a column`);
    }
    return {
      ID: id, TIME: time, DV: dv, PRED: pred, IPRED: ipred, CWRES: cwres,
    };
  });
  const etasRaw = r["etas"];
  if (!Array.isArray(etasRaw)) {
    throw new Error(`${what}: etas is not an array`);
  }
  const truthRaw = r["truth"];
  const recoveryRaw = r["recovery"];
  return {
    fit: {
      theta: _numberRecord(fitRaw["theta"], `${what} fit.theta`),
      omega: _numberRecord(fitRaw["omega"], `${what} fit.omega`),
      sigma: _numberRecord(fitRaw["sigma"], `${what} fit.sigma`),
      ofv,
      n_iterations: nIter,
      history: Array.isArray(historyRaw)
        ? historyRaw.map((v) => asNumber(v) ?? 0)
        : [],
      n_subjects: nSub,
      n_observations: nObs,
      n_parameters: nPar,
      aic,
      bic,
    },
    diagnostics: {
      eta_shrinkage_pct: _numberRecord(
        diagnosticsRaw["eta_shrinkage_pct"],
        `${what} diagnostics.eta_shrinkage_pct`,
      ),
      omega_condition_number: cond,
      gof: _numberRecord(diagnosticsRaw["gof"], `${what} diagnostics.gof`),
    },
    truth:
      typeof truthRaw === "object" && truthRaw !== null
        ? _numberRecord(truthRaw, `${what} truth`)
        : null,
    recovery:
      typeof recoveryRaw === "object" && recoveryRaw !== null
        ? _numberRecord(recoveryRaw, `${what} recovery`)
        : null,
    etas: etasRaw.map((row) =>
      _numberRecord(row, `${what} etas row`),
    ),
    predictions,
  };
}

export function parsePoppkDiagnostics(
  raw: unknown,
  what: string,
): PoppkDiagnosticsView {
  const r = expectObject(raw, what);
  const computedRaw = r["computed"];
  if (!Array.isArray(computedRaw)) {
    throw new Error(`${what}: computed is not an array`);
  }
  const shrinkRaw = r["eta_shrinkage_pct"];
  const gofRaw = r["gof"];
  const cond = asNumber(r["condition_number"]);
  const eps = asNumber(r["epsilon_shrinkage_pct"]);
  return {
    computed: computedRaw.map((v) => String(v)),
    eta_shrinkage_pct:
      typeof shrinkRaw === "object" && shrinkRaw !== null
        ? _numberRecord(shrinkRaw, `${what} eta_shrinkage_pct`)
        : null,
    condition_number: cond,
    gof:
      typeof gofRaw === "object" && gofRaw !== null
        ? _numberRecord(gofRaw, `${what} gof`)
        : null,
    epsilon_shrinkage_pct: eps,
  };
}

export const pkpdNlmeApi = {
  /**
   * `POST /api/v1/pkpd/nlme/fit` — PK-5 stage 2: the bounded
   * joint-likelihood estimator over the REAL engine (every
   * per-subject eta a free parameter on the autograd tape) as a
   * managed job with cancellation between Adam steps, or sync. The
   * demo lane answers the ground truth + the measured recovery; the
   * records lane fits the user's own rows with no fabricated truth.
   */
  async nlmeFit(options: NlmeFitOptions): Promise<NlmeFitResponse> {
    const request: Record<string, unknown> = {
      source: options.source,
      seed: options.seed,
      n_subjects: options.nSubjects,
      iterations: options.iterations,
      lr: options.lr,
      mode: options.mode,
    };
    if (options.records !== null) {
      request["records"] = options.records.map((row) => ({ ...row }));
    }
    const raw = (await api.post(
      "/api/v1/pkpd/nlme/fit",
      request,
    )) as Record<string, unknown>;
    if (raw["mode"] === "sync") {
      const body = parseNlmeFitBody(raw, "nlme/fit(sync)");
      return { mode: "sync", ...body };
    }
    return { mode: "job", job: parseJobView(raw["job"], "nlme/fit(job)") };
  },

  /**
   * `POST /api/v1/pkpd/nlme/diagnostics` — PK-5 stage 1: the poppk
   * diagnostics over user-supplied parameter tables (eta shrinkage,
   * the covariance condition number, the gof block, epsilon
   * shrinkage — each block optional, each pair honest about its 422).
   */
  async nlmeDiagnostics(payload: {
    etas: readonly (readonly number[])[] | null;
    omegaVariances: readonly number[] | null;
    covariance: readonly (readonly number[])[] | null;
    observed: readonly number[] | null;
    predicted: readonly number[] | null;
    iwres: readonly number[] | null;
  }): Promise<PoppkDiagnosticsView> {
    const request: Record<string, unknown> = {};
    if (payload.etas !== null) {
      request["etas"] = payload.etas.map((row) => [...row]);
    }
    if (payload.omegaVariances !== null) {
      request["omega_variances"] = [...payload.omegaVariances];
    }
    if (payload.covariance !== null) {
      request["covariance"] = payload.covariance.map((row) => [...row]);
    }
    if (payload.observed !== null) {
      request["observed"] = [...payload.observed];
    }
    if (payload.predicted !== null) {
      request["predicted"] = [...payload.predicted];
    }
    if (payload.iwres !== null) {
      request["iwres"] = [...payload.iwres];
    }
    const raw = (await api.post(
      "/api/v1/pkpd/nlme/diagnostics",
      request,
    )) as Record<string, unknown>;
    return parsePoppkDiagnostics(raw, "nlme/diagnostics");
  },
};
