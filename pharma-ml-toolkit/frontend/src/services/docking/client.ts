/**
 * The Docking client — part11 §11.5's workflow service (the
 * ligand/receptor preparation, engine, parse, scoring, contacts and
 * dock surface over the REAL backend).
 *
 * The backend contract (mirrored field-for-field from the route source
 * `routes/docking.py`; the request bodies come from the generated
 * OpenAPI types — the same one-DTO-source rule the Python drift guards
 * in `tests/test_docking_workspace.py` pin for this client):
 *
 * * `GET /api/v1/docking/engines` — the honest engine catalog: what
 *   `locate_engine_binary` finds on this host, whether `engine_argv`
 *   can actually launch it (the bundled `vina`/`autogrid4`/
 *   `autodock4` are Windows PE executables — on a non-Windows host
 *   without Wine the launch check fails honestly and the route's own
 *   `boundary_note` says so), plus the DOCKSTRING target/objective
 *   inventory.
 * * `GET /api/v1/docking/dockstring/targets` — the 58-target catalog
 *   (`target_frame`: `target` + the six center/size columns); the
 *   single-target view (`name`, `center`, `size`, `config`) at
 *   `/dockstring/targets/{name}`.
 * * `POST /api/v1/docking/dockstring/objective` — `ObjectiveRequest`
 *   (the F2 / promiscuous_PPAR / selective_JAK2 benchmark objectives
 *   over precomputed docking scores).
 * * `POST /api/v1/docking/receptor/prepare` — `ReceptorPrepareRequest`
 *   over pasted PDBQT text; the cleaned receptor registers as a
 *   downloadable artifact.
 * * `POST /api/v1/docking/ligand/pdbqt` — `LigandPdbqtRequest` (RDKit
 *   ETKDG embedding + Meeko typing); the ligand PDBQT registers as an
 *   artifact.
 * * `POST /api/v1/docking/parse/vina` / `POST /api/v1/docking/parse/dlg`
 *   — `ParseTextRequest` (the REAL `parse_vina_output` /
 *   `parse_dlg_summary` + `parse_dlg_cluster_table` parsers over pasted
 *   engine logs).
 * * `POST /api/v1/docking/scoring/consensus` /
 *   `POST /api/v1/docking/scoring/ligand-efficiency` —
 *   `ConsensusRequest` / `LigandEfficiencyRequest`.
 * * `POST /api/v1/docking/contacts` — `ContactsRequest` (the
 *   `ContactAtomSpec` rows + cutoff): contacts, interaction classes
 *   and the PLIF matrix.
 * * `POST /api/v1/docking/pose-rmsd` — `PoseRmsdRequest` (the
 *   symmetry-aware `best_pose_rmsd`).
 * * `POST /api/v1/docking/dock` — `DockRequest` →
 *   `{mode: "job", job: JobView}` (the default lane) /
 *   `{mode: "sync", n_ligands, n_ok, n_failed, rows}`; the COMPLETED
 *   job's REST result payload is the same `{n_ligands, n_ok,
 *   n_failed, rows}` body — the page relays the authoritative REST
 *   result through the jobs client (§13), never the WS event payload
 *   alone (the WS `job.progress` envelopes drive the progress bar per
 *   ligand, narrowed here by `parseJobProgressPayload`). The route
 *   pre-validates the engine launch up front: an unlaunchable engine
 *   is an environmental boundary — a 422 surfaced verbatim, never a
 *   faked docking result.
 *
 * The figure lane (the parsed Vina poses' REAL affinity profile as a
 * bar chart) rides `POST /api/v1/artifacts/figure`; the export rides
 * the rows-based `POST /api/v1/visualization/table` — both posted from
 * the generated types, parsed here with `parseArtifactView`.
 */

import { api } from "@/services/api/client";
import { parseArtifactView, type ArtifactView } from "@/services/artifacts/client";
import { type JobView, parseJobView } from "@/services/jobs/types";
import type { components } from "@/types/api.d";

type ReceptorPrepareRequest = components["schemas"]["ReceptorPrepareRequest"];
type LigandPdbqtRequest = components["schemas"]["LigandPdbqtRequest"];
type ParseTextRequest = components["schemas"]["ParseTextRequest"];
type ConsensusRequest = components["schemas"]["ConsensusRequest"];
type LigandEfficiencyRequest =
  components["schemas"]["LigandEfficiencyRequest"];
type ContactAtomSpec = components["schemas"]["ContactAtomSpec"];
type ContactsRequest = components["schemas"]["ContactsRequest"];
type PoseRmsdRequest = components["schemas"]["PoseRmsdRequest"];
type DockRequest = components["schemas"]["DockRequest"];
type GridSiteRequest = components["schemas"]["GridSiteRequest"];
type GridProvenanceRequest = components["schemas"]["GridProvenance"];
type ObjectiveRequest = components["schemas"]["ObjectiveRequest"];
type FigureRequest = components["schemas"]["FigureRequest"];
type DockFigureRequest = components["schemas"]["DockFigureRequest"];
type VisualizationTableRequest =
  components["schemas"]["VisualizationTableRequest"];

// -- the response views (hand-written, runtime-narrowed) --------------

/** One `_engine_catalog()` row — the route's own keys. */
export interface EngineCatalogEntry {
  readonly name: string;
  /** The bundled binary was found on this host. */
  readonly bundled: boolean;
  /** The located binary's filename (null when not bundled). */
  readonly binary: string | null;
  /** Whether `engine_argv` can actually launch it here. */
  readonly launchable: boolean;
  /** The route's own environmental boundary note, verbatim. */
  readonly boundary_note: string;
}

/** `GET /engines` — the honest catalog + the DOCKSTRING inventory. */
export interface EnginesResponse {
  readonly engines: readonly EngineCatalogEntry[];
  readonly platform: string;
  readonly dockstring: {
    readonly n_targets: number;
    readonly objectives: readonly string[];
  };
}

/** One `target_frame()` row — the catalog's own columns. */
export interface DockstringTargetRow {
  readonly target: string;
  readonly center_x: number;
  readonly center_y: number;
  readonly center_z: number;
  readonly size_x: number;
  readonly size_y: number;
  readonly size_z: number;
}

export interface DockstringTargetsResponse {
  readonly total: number;
  readonly targets: readonly DockstringTargetRow[];
}

/** `GET /dockstring/targets/{name}` — one target's box + config text. */
export interface DockstringTargetView {
  readonly name: string;
  readonly center: readonly number[];
  readonly size: readonly number[];
  readonly config: string;
}

/** part25 Phase 6 — the four valid auto sources (the route's own
 * Literal list; `protein_centroid` is not among them and never will
 * be). */
export type GridSiteMethod =
  | "reference_ligand"
  | "ligand_coordinates"
  | "selected_residues"
  | "pocket_scan";

/** One previewable auto-grid candidate — every field the master
 * prompt demands (center, size, margin, Å units, chain, source,
 * method, confidence, atom coverage). */
export interface GridSiteCandidate {
  readonly method: string;
  readonly source: string;
  readonly chain: string | null;
  readonly center: readonly number[];
  readonly size: readonly number[];
  readonly margin: number;
  readonly units: string;
  readonly confidence: number;
  readonly atomCoverage: {
    readonly receptorAtomsTotal: number;
    readonly receptorAtomsInBox: number;
    readonly liningResidues: number;
    readonly liningResidueIds: readonly string[];
  };
  readonly notes: readonly string[];
  readonly pocketId?: string;
  readonly buriedPoints?: number;
  readonly volumeA3?: number;
}

/** `POST /grid-site/preview` — the candidates + the honesty notes. */
export interface GridSitePreviewResponse {
  readonly units: string;
  readonly method: string;
  readonly receptorAtoms: number;
  readonly padding: number;
  readonly candidates: readonly GridSiteCandidate[];
  readonly ambiguity: boolean;
  readonly honestyNotes: readonly string[];
}

/** The auto-grid preview inputs (the method's own lane's payload). */
export interface GridSitePreviewOptions {
  readonly receptorPdbqt: string;
  readonly method: GridSiteMethod;
  readonly ligandText?: string | null;
  readonly ligandCoordinates?: readonly (readonly number[])[] | null;
  readonly residues?: readonly string[] | null;
  readonly padding: number;
  readonly scanStep: number;
  readonly maxPockets: number;
}

/** `POST /dockstring/objective` — the benchmark objective's own answer. */
export interface ObjectiveResponse {
  readonly objective: string;
  readonly scores: Readonly<Record<string, number>>;
  readonly qed: number;
  readonly value: number;
}

/** `ProteinReport.as_dict()` — the preparation audit, mirrored. */
export interface ReceptorReportView {
  readonly source: string;
  readonly output_pdbqt: string;
  readonly mode: string;
  readonly input_atoms: number;
  readonly input_hetatms: number;
  readonly waters_removed: number;
  readonly hetatm_removed: number;
  readonly altloc_removed: number;
  readonly hydrogens_removed: number;
  readonly bad_residues_removed: number;
  /** part25 Phase 5 -- the removed `chain:resseq` identifiers, in order. */
  readonly bad_residue_ids: readonly string[];
  /** part25 Phase 5 -- atom records removed per bad residue (id -> count). */
  readonly bad_residue_atoms: Readonly<Record<string, number>>;
  /** The removed residues whose centroid fell inside binding_site. */
  readonly bad_residues_near_site: readonly string[];
  readonly chains: readonly string[];
  readonly residues: number;
  readonly output_atoms: number;
  readonly atom_types: Readonly<Record<string, number>>;
  readonly charge_min: number;
  readonly charge_max: number;
  readonly charge_mean: number;
  readonly notes: readonly string[];
}

/** `POST /receptor/prepare` — the report + the registered artifact. */
export interface ReceptorPrepareResponse {
  readonly report: ReceptorReportView;
  readonly artifact: ArtifactView;
}

/** `POST /ligand/pdbqt` — the registered ligand artifact lane. */
export interface LigandPdbqtResponse {
  readonly smiles: string;
  readonly name: string;
  readonly size_bytes: number;
  readonly artifact: ArtifactView;
}

/**
 * One rejected ligand row — part23 §2.1's reject accounting, mirrored
 * from the import route's own `{row, input, reason}` vocabulary.
 */
export interface LigandRejectRow {
  readonly row: number;
  readonly input: string;
  readonly reason: string;
}

/**
 * `POST /import`'s receptor answer (part23 §3.1) — the SAME
 * `prepare_protein` audit the paste lane serves, plus BOTH artifact
 * ids: the original upload (`kind="structure"`) and the cleaned
 * receptor (`kind="receptor-pdbqt"`).
 */
export interface ReceptorImportView {
  readonly report: ReceptorReportView;
  readonly original_artifact_id: string;
  readonly original_artifact: ArtifactView;
  readonly cleaned_artifact_id: string;
  readonly cleaned_artifact: ArtifactView;
}

/**
 * `POST /import`'s ligand answer — the canonical SMILES parsed
 * server-side by RDKit, the names, and the bounded reject rows (the
 * count rides alongside — never a silent drop).
 */
export interface LigandImportView {
  readonly smiles: readonly string[];
  readonly names: readonly string[];
  readonly rejected: readonly LigandRejectRow[];
  readonly n_molecules: number;
  readonly n_rejected: number;
  readonly original_artifact_id: string;
  readonly original_artifact: ArtifactView;
}

/** `POST /docking/import` — one side per uploaded file, null when absent. */
export interface StructureImportResponse {
  readonly receptor: ReceptorImportView | null;
  readonly ligand: LigandImportView | null;
}

/** One `VinaPose` row — the parser's own keys. */
export interface VinaPoseRow {
  readonly mode: number;
  readonly affinity: number | null;
  readonly rmsd_ub: number | null;
  readonly rmsd_lb: number | null;
}

/**
 * part27 Phase 11 (r667) — the structured engine-failure report the
 * failed dock/campaign rows carry.  Every field is the backend's own
 * report, narrowed honestly: an absent field stays ``null`` (the
 * panel renders its own "not available" mark, never a fabricated
 * value).  ``diagnostic_log_text`` rides only the swept job lane that
 * preserved the log's text before deleting the workspace.
 */
export interface DockingDiagnosticsView {
  readonly engine: string | null;
  readonly engine_version: string | null;
  readonly resolved_executable: string | null;
  readonly command: string | null;
  readonly returncode: number | null;
  readonly stdout: string | null;
  readonly stderr: string | null;
  readonly failed_stage: string | null;
  readonly receptor: string | null;
  readonly receptor_bytes: number | null;
  readonly ligand: string | null;
  readonly ligand_bytes: number | null;
  readonly expected_output: string | null;
  readonly expected_output_exists: boolean | null;
  readonly diagnostic_log: string | null;
  readonly diagnostic_log_text: string | null;
}

/**
 * part27 Phase 11 (r667) — the honest, data-derived pose-quality
 * warning codes the parsed Vina pose table renders (never a guessed
 * verdict): ``"positive"`` every affinity is zero-or-positive (no
 * favorable pose at all in the engine's own numbers);
 * ``"single-pose"`` exactly one pose reported (no ranking spread to
 * compare against).
 */
export type PoseQualityWarning = "positive" | "single-pose";

/** `POST /parse/vina` — the parsed pose table. */
export interface VinaParseResponse {
  readonly n_poses: number;
  readonly poses: readonly VinaPoseRow[];
}

/** `parse_dlg_summary`'s own dict — the DLG summary card. */
export interface DlgSummaryView {
  readonly n_clusters: number;
  readonly top_rank: number;
  readonly top_lowest_energy: number;
  readonly top_mean_energy: number;
  readonly top_num_in_cluster: number;
  readonly best_rank: number;
  readonly best_lowest_energy: number;
  readonly best_mean_energy: number;
  readonly best_num_in_cluster: number;
}

/** One `DockingCluster` row — the cluster table's own keys. */
export interface DlgClusterRow {
  readonly rank: number;
  readonly lowest_energy: number;
  readonly mean_energy: number;
  readonly num_in_cluster: number;
}

/** `POST /parse/dlg` — the summary + the cluster table. */
export interface DlgParseResponse {
  readonly summary: DlgSummaryView;
  readonly clusters: readonly DlgClusterRow[];
}

/** `POST /scoring/consensus` — the normalized breakdown rows. */
export interface ConsensusResponse {
  readonly columns: readonly string[];
  readonly n_rows: number;
  readonly rows: readonly Record<string, unknown>[];
}

/** `POST /scoring/ligand-efficiency` — the efficiency answer. */
export interface LigandEfficiencyResponse {
  readonly affinity_kcal_mol: number;
  readonly num_heavy_atoms: number;
  readonly ligand_efficiency: number;
}

/** One contact row — `compute_contacts`'s own emitted keys. */
export interface ContactRow {
  readonly ligand_serial: number;
  readonly ligand_atom: string;
  readonly receptor_residue: string;
  readonly receptor_atom: string;
  readonly distance: number;
  readonly interaction: string;
}

/** One PLIF row: the residue + the per-class counts + the total. */
export interface PlifRow {
  readonly residue: string;
  readonly total: number;
  readonly [interactionClass: string]: number | string;
}

/** `POST /contacts` — the contacts + classes + the PLIF matrix. */
export interface ContactsResponse {
  readonly cutoff: number;
  readonly n_contacts: number;
  readonly interaction_classes: readonly string[];
  /** r781: the route's own heuristic-disclaimer note (science honesty). */
  readonly classification_note: string;
  readonly contacts: readonly ContactRow[];
  readonly plif: readonly PlifRow[];
}

/** Full DiffDock-style diagnostics returned by `pose_evaluation_report`. */
export interface PoseEvaluationSummary {
  readonly rmsd_mean: number;
  readonly rmsd_median: number;
  readonly rmsd_below_2_fraction: number;
  readonly rmsd_below_5_fraction: number;
  readonly rmsd_p25: number;
  readonly rmsd_p75: number;
  readonly best_rmsd: number;
  readonly centroid_mean: number;
  readonly centroid_below_2_fraction: number;
  readonly min_intra_distance_min: number;
  readonly self_clash_fraction: number;
  /** Zero-based pose indices, as emitted by the scientific engine. */
  readonly clusters: readonly (readonly number[])[];
  readonly cluster_threshold: number;
  readonly summary: string;
}

/** `POST /pose-rmsd` — per-pose RMSD plus complete evaluation diagnostics. */
export interface PoseRmsdResponse {
  readonly smiles: string;
  readonly n_atoms: number;
  readonly n_poses: number;
  readonly rmsd: readonly number[];
  /** Null for single-atom ligands (the clash metric needs two atoms). */
  readonly evaluation: PoseEvaluationSummary | null;
}

/**
 * The `_dock_body` rows answer — the sync body AND the COMPLETED
 * job's authoritative REST result payload (`{n_ligands, n_ok,
 * n_failed, rows}`).
 */
export interface DockRowsView {
  readonly n_ligands: number;
  readonly n_ok: number;
  readonly n_failed: number;
  readonly rows: readonly Record<string, unknown>[];
}

export interface DockJobResponse {
  readonly mode: "job";
  readonly job: JobView;
}

export interface DockSyncResponse extends DockRowsView {
  readonly mode: "sync";
}

export type DockResponse = DockJobResponse | DockSyncResponse;

/** DOCK-2 — the pre-flight resume census (vina_batch_progress's own view). */
export interface CampaignCensusView {
  readonly total: number;
  readonly docked: number;
  readonly remaining: number;
  readonly collisions: number;
}

/** DOCK-2 — one campaign result row (the engine's own DockingRunResult;
 * part27 Phase 11 (r667) — a failed row carries its structured
 * engine-failure report, null on ok rows). */
export interface CampaignRowView {
  readonly log_file: string | null;
  readonly ok: boolean;
  readonly skipped: boolean;
  readonly seconds: number | null;
  readonly error: string | null;
  readonly diagnostics: DockingDiagnosticsView | null;
}

/** DOCK-2 — the campaign job's relayed result. */
export interface CampaignResultView {
  readonly campaign_id: string;
  readonly n_ligands: number;
  readonly n_ok: number;
  readonly n_failed: number;
  readonly n_skipped: number;
  readonly rows: readonly CampaignRowView[];
  readonly census: CampaignCensusView | null;
  readonly note: string;
}

/** DOCK-2 — the campaign submit answer (job mode only by design). */
export interface CampaignSubmitView {
  readonly mode: "job";
  readonly campaign_id: string;
  readonly census: CampaignCensusView | null;
  readonly job: JobView;
}

/** DOCK-2 — the campaign lane's submission options. */
export interface CampaignOptions {
  /** the resume lane: an existing campaign's id, or null to mint one */
  readonly campaignId: string | null;
  readonly ligands: readonly {
    readonly name: string;
    readonly text: string;
  }[];
  readonly receptorPdbqt: string;
  readonly center: readonly number[];
  readonly size: readonly number[];
  readonly spacing: number;
  readonly exhaustiveness: number;
  readonly numModes: number;
  readonly workers: number;
  readonly seed: number;
  readonly timeoutS: number;
  readonly skipExisting: boolean;
}

/**
 * One `job.progress` envelope payload — the dock lane's REAL
 * per-ligand telemetry (`JobManager.report_progress`'s own
 * `{progress, stage}` dict; progress-only, never the result).
 */
export interface JobProgressPayload {
  readonly progress: number;
  readonly stage: string;
}

// -- the option payloads ----------------------------------------------

export interface ReceptorPrepareOptions {
  readonly pdbqtText: string;
  /**
   * DOCK-3 — the receptor format toggle: `"pdb"` rides the engine's
   * Meeko branch (the pasted PDB text typed + charged through the
   * polymer pipeline; the report answers `mode: "meeko"`),
   * `"pdbqt"` the passthrough re-filter (the lane this stage always
   * served).  The backend derives the temp source's `.pdb` suffix
   * from the filename's own stem.
   */
  readonly format: "pdbqt" | "pdb";
  readonly filename: string;
  readonly removeWaters: boolean;
  readonly keepHetatm: boolean;
  readonly chain: string | null;
  readonly stripHydrogens: boolean;
  /**
   * part25 Phase 5 -- the opt-in bad-residue fallback, OFF by default:
   * the strict refusal (a typed 422 naming the residues) is the honest
   * default; the residues a strict run names are exactly the ones a
   * user must consciously decide to drop.  Only meaningful for the
   * `"pdb"` (Meeko) lane.
   */
  readonly allowBadRes: boolean;
  /**
   * The reference site (the docking grid-box center, angstrom) removed
   * residues are proximity-checked against.  When a removal falls
   * inside the radius the backend refuses with a typed
   * `confirmation_required` 422 until `confirmBadRes` is sent.
   */
  readonly bindingSite?: {
    readonly center: readonly [number, number, number];
    readonly radius: number;
  };
  /** The explicit acceptance of near-binding-site removals. */
  readonly confirmBadRes?: boolean;
}

export interface LigandPdbqtOptions {
  readonly smiles: string;
  readonly name: string | null;
  readonly charge: number | null;
  readonly seed: number;
}

/**
 * `POST /docking/import`'s two optional file parts (part23 §3.1 — at
 * least one required, the route's own 422 states it): the receptor
 * (`.pdb` / `.pdbqt` / `.cif` / `.mmcif`) and/or the ligand (`.sdf` /
 * `.mol` / `.smi` / `.smiles`).  The browser owns the multipart
 * boundary (the shared `api.postForm` lane sets no content-type).
 */
export interface StructureImportOptions {
  readonly receptor: File | null;
  readonly ligand: File | null;
}

export interface ObjectiveOptions {
  readonly name: string;
  readonly scores: Readonly<Record<string, number>>;
  readonly qed: number;
}

export interface ConsensusOptions {
  readonly rows: readonly Record<string, unknown>[];
  readonly columns: readonly string[];
  readonly weights: readonly number[] | null;
  readonly higherIsBetter: Readonly<Record<string, boolean>> | null;
}

/**
 * One editable atom row — the pasted/edited `ContactAtomSpec` fields
 * as raw strings (narrowed to the contract type by `parseContactAtom`
 * at request time, with labeled errors, never silent defaults).
 */
export interface ContactAtomFields {
  readonly serial: string;
  readonly name: string;
  readonly element: string;
  readonly resname: string;
  readonly chain: string;
  readonly resseq: string;
  readonly x: string;
  readonly y: string;
  readonly z: string;
  readonly autodock_type: string;
}

export interface ContactsOptions {
  readonly ligand: readonly ContactAtomFields[];
  readonly receptor: readonly ContactAtomFields[];
  readonly cutoff: number;
}

/**
 * DOCK-4 — the seven docking figure families the route serves (one per
 * `viz/docking_plots.py` engine; the family rides the path segment;
 * part26 R17 adds the two-panel poses-vs-control figure).
 */
export type DockFigureFamily =
  | "energy-distribution"
  | "top-ligands"
  | "consensus-ranking"
  | "contact-map"
  | "plif-heatmap"
  | "receptor-atom-types"
  | "poses-vs-control";

/** `POST /docking/figures/{family}` — the family-specific payload. */
export interface DockFigureOptions {
  /** The scan-vocabulary rows (folder + the energy column) the
   * summary-frame families take. */
  readonly rows?: readonly Record<string, unknown>[] | null;
  readonly energyColumn?: string | null;
  readonly bins?: number;
  readonly topN?: number | null;
  readonly identityColumn?: string | null;
  readonly consensusColumn?: string;
  /** The contacts route's own atom-spec rows (the contact families
   * recompute the contacts server-side through the REAL engine). */
  readonly ligand?: readonly ContactAtomFields[] | null;
  readonly receptor?: readonly ContactAtomFields[] | null;
  readonly cutoff?: number;
  readonly atomLevel?: boolean;
  readonly bits?: boolean;
  /** The `{type: count}` mapping the receptor/prepare report answers. */
  readonly atomTypes?: Readonly<Record<string, number>> | null;
  /** part26 R17 — the per-ligand pose rows (the parse_vina_output
   * vocabulary: ligand / mode / affinity / rmsd_lb / rmsd_ub). */
  readonly poseRows?: readonly Record<string, unknown>[] | null;
  /** The reference docking score in kcal/mol (strictly-lower wins). */
  readonly controlScore?: number | null;
  /** The control's provenance label (control ligand id / run id). */
  readonly controlSource?: string | null;
  /**
   * part27 Phase 15 (r687) — the caller's run context (the dock
   * job's id at hand) riding the figure's provenance; absent = the
   * sync lane (never a fabricated run reference).
   */
  readonly jobId?: string | null;
  readonly title?: string | null;
  readonly format: "PNG" | "SVG" | "TIFF" | "JPEG";
  readonly dpi?: number;
}

export interface PoseRmsdOptions {
  readonly smiles: string;
  readonly coordsRef: readonly (readonly number[])[];
  readonly poses: readonly (readonly (readonly number[])[])[];
  readonly clusterThreshold?: number;
}

export interface PocketExtractionOptions {
  readonly proteinPdbText: string;
  readonly ligandCoords: readonly (readonly number[])[];
  readonly residueCutoff: number;
  readonly keepWholeChains: boolean;
  readonly includeHetatm: boolean;
}

export interface PocketExtractionResponse {
  readonly residues: readonly (readonly [string, string, string])[];
  readonly chains: readonly string[];
  readonly n_atoms: number;
  readonly min_ligand_distance: number;
  readonly residue_cutoff: number;
  readonly pdb_text: string;
  readonly artifact: ArtifactView;
}

/**
 * part25 Phase 6 — the grid-box provenance the dock run records
 * (where the submitted center/size came from).  The camelCase input
 * the page tracks; `serializeGridProvenance` maps it onto the
 * contract's snake_case `GridProvenance`.
 */
export interface GridProvenanceFields {
  readonly method: string;
  readonly source: string;
  readonly chain?: string | null;
  readonly confidence?: number | null;
  readonly pocketId?: string | null;
  readonly margin?: number | null;
  readonly receptorAtomsInBox?: number | null;
  readonly note?: string | null;
}

function serializeGridProvenance(
  fields: GridProvenanceFields,
): GridProvenanceRequest {
  // explicit key-by-key (the r415 mirror lesson: never a spread that
  // could hide a field from the extractor)
  return {
    method: fields.method,
    source: fields.source,
    chain: fields.chain ?? null,
    confidence: fields.confidence ?? null,
    pocket_id: fields.pocketId ?? null,
    margin: fields.margin ?? null,
    receptor_atoms_in_box: fields.receptorAtomsInBox ?? null,
    note: fields.note ?? null,
  };
}

export interface DockOptions {
  readonly smiles: readonly string[];
  readonly receptorPdbqt: string;
  readonly engine: "vina" | "autodock4";
  readonly center: readonly number[];
  readonly size: readonly number[];
  /** DOCK-1 — the AutoDock4 grid quantization (vina ignores it). */
  readonly spacing: number;
  readonly exhaustiveness: number;
  readonly numModes: number;
  readonly workers: number;
  readonly seed: number;
  readonly timeoutS: number;
  readonly mode?: "job" | "sync";
  /** part25 Phase 6 — the grid-box provenance riding the run record
   * (absent = the honest `manual` default the page always tracks). */
  readonly gridProvenance?: GridProvenanceFields | null;
}

export interface TableExportOptions {
  /** The pose/dock rows the export carries. */
  readonly rows: Readonly<Record<string, unknown>[]>;
  /** The backend's own export enum (visualization.py's own literals). */
  readonly format: "csv" | "tsv" | "xlsx";
  readonly filename: string;
  /** The workflow that owns the exported artifact (shown in its artifacts card). */
  readonly workflow?: string;
}

export const dockingApi = {
  /**
   * `GET /api/v1/docking/engines` — the honest engine catalog: what is
   * bundled, what actually launches on this host (the boundary note is
   * the route's own environmental verdict, rendered verbatim — never a
   * hardcoded client-side guess), plus the DOCKSTRING inventory.
   */
  async engines(): Promise<EnginesResponse> {
    const raw = await api.get<Record<string, unknown>>(
      "/api/v1/docking/engines",
    );
    return parseEnginesResponse(raw, "engines catalog");
  },

  /** `GET /api/v1/docking/dockstring/targets` — the 58-target catalog. */
  async dockstringTargets(): Promise<DockstringTargetsResponse> {
    const raw = await api.get<Record<string, unknown>>(
      "/api/v1/docking/dockstring/targets",
    );
    const r = expectObject(raw, "dockstring targets");
    const targets = r["targets"];
    if (!Array.isArray(targets)) {
      return { total: 0, targets: [] };
    }
    return {
      total: typeof r["total"] === "number" ? r["total"] : targets.length,
      targets: targets.map((row, i) =>
        parseDockstringTargetRow(row, `targets[${i}]`),
      ),
    };
  },

  /**
   * `GET /api/v1/docking/dockstring/targets/{name}` — one target's
   * center/size box + its six-key config text (the name is the
   * case-sensitive upstream key; an unknown name is the route's own
   * honest 422).
   */
  async dockstringTarget(name: string): Promise<DockstringTargetView> {
    const raw = await api.get<Record<string, unknown>>(
      `/api/v1/docking/dockstring/targets/${encodeURIComponent(name)}`,
    );
    return parseDockstringTargetView(raw, "dockstring target view");
  },

  /**
   * `POST /api/v1/docking/dockstring/objective` — one benchmark
   * objective over precomputed docking scores (the objective's own
   * required score keys are the route's honest 422 to state).
   */
  async dockstringObjective(
    options: ObjectiveOptions,
  ): Promise<ObjectiveResponse> {
    const request: ObjectiveRequest = {
      name: options.name,
      scores: { ...options.scores },
      qed: options.qed,
    };
    const raw = (await api.post(
      "/api/v1/docking/dockstring/objective",
      request,
    )) as Record<string, unknown>;
    return parseObjectiveResponse(raw, "dockstring objective");
  },

  /**
   * `POST /api/v1/docking/pocket/extract` — MOAD-style residue extraction
   * from the submitted receptor PDB/PDBQT and a ligand coordinate frame.
   * The PDB is registered as a workflow-owned, digest-verified artifact.
   */
  async extractPocket(
    options: PocketExtractionOptions,
  ): Promise<PocketExtractionResponse> {
    const request = {
      protein_pdb_text: options.proteinPdbText,
      ligand_coords: options.ligandCoords.map((row) => [...row]),
      residue_cutoff: options.residueCutoff,
      keep_whole_chains: options.keepWholeChains,
      include_hetatm: options.includeHetatm,
    };
    const raw = (await api.post(
      "/api/v1/docking/pocket/extract",
      request,
    )) as Record<string, unknown>;
    const r = expectObject(raw, "docking pocket extraction");
    const residuesRaw = r["residues"];
    const chainsRaw = r["chains"];
    if (!Array.isArray(residuesRaw)) {
      throw new Error("docking pocket extraction.residues is not an array");
    }
    const residues = residuesRaw.map((row, index): readonly [string, string, string] => {
      if (!Array.isArray(row) || row.length !== 3) {
        throw new Error(
          `docking pocket extraction.residues[${index}] is not a chain/residue/insertion-code triple`,
        );
      }
      const [chain, residue, insertion] = row;
      if (
        typeof chain !== "string" ||
        typeof residue !== "string" ||
        typeof insertion !== "string"
      ) {
        throw new Error(
          `docking pocket extraction.residues[${index}] is not a chain/residue/insertion-code triple`,
        );
      }
      return [chain, residue, insertion] as const;
    });
    if (
      !Array.isArray(chainsRaw) ||
      !chainsRaw.every((value) => typeof value === "string")
    ) {
      throw new Error("docking pocket extraction.chains is not a string array");
    }
    const artifact = r["artifact"];
    if (typeof artifact !== "object" || artifact === null) {
      throw new Error("docking pocket extraction returned no artifact");
    }
    const numberField = (key: string): number => {
      const value = r[key];
      if (typeof value !== "number" || !Number.isFinite(value)) {
        throw new Error(`docking pocket extraction.${key} is not finite`);
      }
      return value;
    };
    const pdbText = r["pdb_text"];
    if (typeof pdbText !== "string" || pdbText.length === 0) {
      throw new Error("docking pocket extraction returned no PDB text");
    }
    return {
      residues,
      chains: chainsRaw as string[],
      n_atoms: numberField("n_atoms"),
      min_ligand_distance: numberField("min_ligand_distance"),
      residue_cutoff: numberField("residue_cutoff"),
      pdb_text: pdbText,
      artifact: parseArtifactView(artifact, "docking pocket artifact"),
    };
  },

  /**
   * `POST /api/v1/docking/receptor/prepare` — the REAL
   * `prepare_protein` over pasted receptor text; `"pdb"` rides the
   * engine's Meeko branch, `"pdbqt"` the passthrough re-filter (the
   * report's own `mode` answers which one ran); the cleaned receptor
   * registers as a downloadable artifact (digest-verified at the
   * download lane).
   */
  async receptorPrepare(
    options: ReceptorPrepareOptions,
  ): Promise<ReceptorPrepareResponse> {
    const request: ReceptorPrepareRequest = {
      pdbqt_text: options.pdbqtText,
      format: options.format,
      filename: options.filename,
      remove_waters: options.removeWaters,
      keep_hetatm: options.keepHetatm,
      chain: options.chain,
      strip_hydrogens: options.stripHydrogens,
      allow_bad_res: options.allowBadRes,
      binding_site: options.bindingSite
        ? {
            center: [...options.bindingSite.center],
            radius: options.bindingSite.radius,
          }
        : null,
      confirm_bad_res: options.confirmBadRes === true,
    };
    const raw = (await api.post(
      "/api/v1/docking/receptor/prepare",
      request,
    )) as Record<string, unknown>;
    const r = expectObject(raw, "receptor prepare");
    const artifact = r["artifact"];
    if (typeof artifact !== "object" || artifact === null) {
      throw new Error("receptor prepare: the route answered without an artifact");
    }
    return {
      report: parseReceptorReport(r["report"], "receptor prepare report"),
      artifact: parseArtifactView(artifact, "receptor prepare artifact"),
    };
  },

  /**
   * `POST /api/v1/docking/ligand/pdbqt` — the REAL RDKit ETKDG
   * embedding + Meeko typing of one SMILES; the ligand PDBQT
   * registers as a downloadable artifact.
   */
  async ligandPdbqt(options: LigandPdbqtOptions): Promise<LigandPdbqtResponse> {
    const request: LigandPdbqtRequest = {
      smiles: options.smiles,
      name: options.name,
      charge: options.charge,
      seed: options.seed,
    };
    const raw = (await api.post(
      "/api/v1/docking/ligand/pdbqt",
      request,
    )) as Record<string, unknown>;
    const r = expectObject(raw, "ligand pdbqt");
    const artifact = r["artifact"];
    if (typeof artifact !== "object" || artifact === null) {
      throw new Error("ligand pdbqt: the route answered without an artifact");
    }
    return {
      smiles: typeof r["smiles"] === "string" ? r["smiles"] : "",
      name: typeof r["name"] === "string" ? r["name"] : "",
      size_bytes: typeof r["size_bytes"] === "number" ? r["size_bytes"] : 0,
      artifact: parseArtifactView(artifact, "ligand pdbqt artifact"),
    };
  },

  /**
   * `POST /api/v1/docking/import` — the real structure file import lane
   * (part23 §3.1): a receptor and/or ligand structure file uploaded as
   * multipart parts, decoded server-side (the receptor through the SAME
   * `prepare_protein` the paste lane rides; the ligand parsed by RDKit
   * into canonical SMILES + names with the reject rows served
   * alongside).  The transport rules (415 whitelist / 413 cap / 422
   * empty) are the route's own, surfaced verbatim; the parsing is
   * sync-only by design (sub-second, no job envelope).
   */
  async importStructures(
    options: StructureImportOptions,
  ): Promise<StructureImportResponse> {
    const form = new FormData();
    if (options.receptor !== null) {
      form.append("receptor", options.receptor, options.receptor.name);
    }
    if (options.ligand !== null) {
      form.append("ligand", options.ligand, options.ligand.name);
    }
    const raw = (await api.postForm(
      "/api/v1/docking/import",
      form,
    )) as Record<string, unknown>;
    return parseStructureImportResponse(raw, "docking import");
  },

  /**
   * `POST /api/v1/docking/parse/vina` — the REAL `parse_vina_output`
   * over a pasted Vina log/output PDBQT (mode/affinity/rmsd_ub/
   * rmsd_lb per pose; a log without a pose table is the route's own
   * honest 422).
   */
  async parseVina(text: string): Promise<VinaParseResponse> {
    const request: ParseTextRequest = {
      text: text,
    };
    const raw = (await api.post(
      "/api/v1/docking/parse/vina",
      request,
    )) as Record<string, unknown>;
    return parseVinaParseResponse(raw, "parse vina");
  },

  /**
   * `POST /api/v1/docking/parse/dlg` — the REAL `parse_dlg_summary` +
   * `parse_dlg_cluster_table` over a pasted AutoDock4 DLG (a log that
   * stopped before clustering 422s honestly, verbatim).
   */
  async parseDlg(text: string): Promise<DlgParseResponse> {
    const request: ParseTextRequest = {
      text: text,
    };
    const raw = (await api.post(
      "/api/v1/docking/parse/dlg",
      request,
    )) as Record<string, unknown>;
    return parseDlgParseResponse(raw, "parse dlg");
  },

  /**
   * `POST /api/v1/docking/scoring/consensus` — the REAL
   * `consensus_breakdown` normalization over the pose/dock rows (the
   * weights must align with the columns — the route's own 422).
   */
  async consensus(options: ConsensusOptions): Promise<ConsensusResponse> {
    const request: ConsensusRequest = {
      rows: [...options.rows],
      columns: [...options.columns],
      weights: options.weights === null ? null : [...options.weights],
      higher_is_better: options.higherIsBetter,
    };
    const raw = (await api.post(
      "/api/v1/docking/scoring/consensus",
      request,
    )) as Record<string, unknown>;
    const r = expectObject(raw, "consensus");
    const rows = r["rows"];
    return {
      columns: Array.isArray(r["columns"])
        ? r["columns"].map((column) => String(column))
        : [],
      n_rows: typeof r["n_rows"] === "number" ? r["n_rows"] : 0,
      rows: Array.isArray(rows)
        ? rows.map((row, i) => expectObject(row, `consensus rows[${i}]`))
        : [],
    };
  },

  /**
   * `POST /api/v1/docking/scoring/ligand-efficiency` — the REAL
   * `ligand_efficiency` (affinity ÷ heavy atoms).
   */
  async ligandEfficiency(
    affinityKcalMol: number,
    numHeavyAtoms: number,
  ): Promise<LigandEfficiencyResponse> {
    const request: LigandEfficiencyRequest = {
      affinity_kcal_mol: affinityKcalMol,
      num_heavy_atoms: numHeavyAtoms,
    };
    const raw = (await api.post(
      "/api/v1/docking/scoring/ligand-efficiency",
      request,
    )) as Record<string, unknown>;
    return parseLigandEfficiencyResponse(raw, "ligand efficiency");
  },

  /**
   * `POST /api/v1/docking/contacts` — the REAL `compute_contacts` +
   * `plif_matrix` over the two pasted atom lists (each row narrowed
   * to the route's `ContactAtomSpec`; a malformed row is this
   * parser's own labeled error, never a silent guess).
   */
  async contacts(options: ContactsOptions): Promise<ContactsResponse> {
    const request: ContactsRequest = {
      ligand: options.ligand.map((row, i) =>
        parseContactAtom(row, `ligand atom ${i + 1}`),
      ),
      receptor: options.receptor.map((row, i) =>
        parseContactAtom(row, `receptor atom ${i + 1}`),
      ),
      cutoff: options.cutoff,
    };
    const raw = (await api.post(
      "/api/v1/docking/contacts",
      request,
    )) as Record<string, unknown>;
    return parseContactsResponse(raw, "contacts");
  },

  /**
   * `POST /api/v1/docking/pose-rmsd` — the REAL symmetry-aware
   * `best_pose_rmsd` (every pose must match the reference's atom
   * count; the route's own 422 says so, surfaced verbatim).
   */
  async poseRmsd(options: PoseRmsdOptions): Promise<PoseRmsdResponse> {
    const request: PoseRmsdRequest = {
      smiles: options.smiles,
      coords_ref: options.coordsRef.map((row) => [...row]),
      poses: options.poses.map((pose) => pose.map((row) => [...row])),
      cluster_threshold: options.clusterThreshold ?? 2.0,
    };
    const raw = (await api.post(
      "/api/v1/docking/pose-rmsd",
      request,
    )) as Record<string, unknown>;
    return parsePoseRmsdResponse(raw, "pose rmsd");
  },

  /**
   * `POST /api/v1/docking/dock` — the REAL `dock_smiles_array` over
   * the pasted receptor text. Job mode (the default) answers
   * `{mode: "job", job: JobView}` — the COMPLETED job's REST result
   * is the authoritative rows relay (`parseDockRows`); the WS
   * `job.progress` envelopes drive the per-ligand progress bar only.
   * Sync mode answers the same rows directly. The route pre-validates
   * the engine launch up front: on a host where no engine launches,
   * the 422 detail is surfaced verbatim — a docking result is never
   * faked.
   */
  async dock(options: DockOptions): Promise<DockResponse> {
    const request: DockRequest = {
      smiles: [...options.smiles],
      receptor_pdbqt: options.receptorPdbqt,
      engine: options.engine,
      center: [...options.center],
      size: [...options.size],
      spacing: options.spacing,
      exhaustiveness: options.exhaustiveness,
      num_modes: options.numModes,
      workers: options.workers,
      seed: options.seed,
      timeout_s: options.timeoutS,
      mode: options.mode ?? "job",
      // part25 Phase 6 — the grid provenance rides the run record;
      // serialized explicitly (undefined when the page never tracked
      // one — never fabricated here)
      grid_provenance:
        options.gridProvenance === null || options.gridProvenance === undefined
          ? undefined
          : serializeGridProvenance(options.gridProvenance),
    };
    const raw = (await api.post(
      "/api/v1/docking/dock",
      request,
    )) as Record<string, unknown>;
    if (raw["mode"] === "sync") {
      return { mode: "sync", ...parseDockRows(raw, "dock(sync)") };
    }
    return { mode: "job", job: parseJobView(raw["job"], "dock(job)") };
  },

  /**
   * `POST /api/v1/docking/grid-site/preview` — part25 Phase 6's
   * auto-grid preview over the four valid sources (the co-crystal
   * ligand, known ligand coordinates, curated residues, or the
   * documented LIGSITE-style pocket scan).  The answer carries every
   * previewable field per candidate (center/size/margin/Å/chain/
   * source/method/confidence/atom coverage) plus the pinned honesty
   * notes; the multi-pocket ambiguity flag tells the UI to demand a
   * pick.  The whole-protein centroid is not and never becomes a
   * source (the refusal note rides every answer).
   */
  async gridSitePreview(
    options: GridSitePreviewOptions,
  ): Promise<GridSitePreviewResponse> {
    const request: GridSiteRequest = {
      receptor_pdbqt: options.receptorPdbqt,
      method: options.method,
      ligand_text: options.ligandText ?? null,
      ligand_coordinates:
        options.ligandCoordinates === null || options.ligandCoordinates === undefined
          ? null
          : options.ligandCoordinates.map((row) => [...row]),
      residues:
        options.residues === null || options.residues === undefined
          ? null
          : [...options.residues],
      padding: options.padding,
      scan_step: options.scanStep,
      max_pockets: options.maxPockets,
    };
    const raw = (await api.post(
      "/api/v1/docking/grid-site/preview",
      request,
    )) as Record<string, unknown>;
    return parseGridSitePreviewResponse(raw, "grid-site preview");
  },

  /**
   * `POST /api/v1/docking/campaign` — DOCK-2 (the roadmap's row 20):
   * the durable, resumable docking campaign over the REAL engine
   * (`run_vina_batch(skip_existing=...)`): every pose + log lands in
   * a durable per-campaign folder under the persistence data dir —
   * cancel at ligand N and every completed pose survives on disk;
   * re-submit with the same campaign_id to skip the completed
   * ligands (the engine's own file-presence heuristic). The
   * pre-flight resume census rides the submit answer.
   */
  async campaignSubmit(options: CampaignOptions): Promise<CampaignSubmitView> {
    const request: Record<string, unknown> = {
      campaign_id: options.campaignId ?? undefined,
      ligands: options.ligands.map((ligand) => ({
        name: ligand.name,
        text: ligand.text,
      })),
      receptor_pdbqt: options.receptorPdbqt,
      center: [...options.center],
      size: [...options.size],
      spacing: options.spacing,
      exhaustiveness: options.exhaustiveness,
      num_modes: options.numModes,
      workers: options.workers,
      seed: options.seed,
      timeout_s: options.timeoutS,
      skip_existing: options.skipExisting,
    };
    const raw = (await api.post(
      "/api/v1/docking/campaign",
      request,
    )) as Record<string, unknown>;
    const campaignId = raw["campaign_id"];
    if (typeof campaignId !== "string") {
      throw new Error("campaign submit: the campaign_id is missing");
    }
    return {
      mode: "job",
      campaign_id: campaignId,
      census: parseCampaignCensus(raw["census"], "campaign submit census"),
      job: parseJobView(raw["job"], "campaign submit job"),
    };
  },

  /**
   * `GET /api/v1/docking/campaign/{id}/census` — DOCK-2's resume read
   * lane: the pre-flight census over the durable campaign folder
   * (the same skip rule the engine applies, the same
   * collision-disambiguated names).
   */
  async campaignCensus(
    campaignId: string,
  ): Promise<{ campaign_id: string; census: CampaignCensusView | null }> {
    const raw = (await api.get(
      `/api/v1/docking/campaign/${encodeURIComponent(campaignId)}/census`,
    )) as Record<string, unknown>;
    const id = raw["campaign_id"];
    if (typeof id !== "string") {
      throw new Error("campaign census: the campaign_id is missing");
    }
    return {
      campaign_id: id,
      census: parseCampaignCensus(raw["census"], "campaign census"),
    };
  },

  /**
   * `POST /api/v1/artifacts/figure` — the parsed Vina poses' REAL
   * affinity profile as one bar chart (x = the mode rank, y = the
   * affinity the parser actually read out of the log — a bar per
   * pose). The lane needs at least one parsed pose with a finite
   * affinity — the honest minimum, stated before the request fires.
   */
  async poseAffinityFigure(
    poses: readonly VinaPoseRow[],
    format: "PNG" | "SVG" | "TIFF" | "JPEG",
  ): Promise<ArtifactView> {
    if (poses.length < 1) {
      throw new Error("a pose affinity figure needs at least one parsed pose");
    }
    const x: (number | string)[] = [];
    const y: number[] = [];
    const color: string[] = [];
    for (const pose of poses) {
      if (typeof pose.affinity === "number" && Number.isFinite(pose.affinity)) {
        x.push(pose.mode);
        y.push(pose.affinity);
        // the route's own validator: color must be the same length as x
        color.push("affinity");
      }
    }
    if (y.length < 1) {
      throw new Error(
        "a pose affinity figure needs at least one pose with a finite affinity",
      );
    }
    const request: FigureRequest = {
      kind: "bar",
      x,
      y,
      color,
      title: "Molecular Docking — Vina pose affinity per mode",
      format,
      dpi: 150,
      filename: "docking-pose-affinity",
      // R436 (part26 Phase 10 / R10) — the ownership tag: this figure
      // belongs to the docking workflow's own result card (the
      // `workflow="docking"` filter finds it), never the generic gallery
      provenance: { workflow: "docking" },
    };
    const raw = (await api.post(
      "/api/v1/artifacts/figure",
      request,
    )) as Record<string, unknown>;
    const artifact = raw["artifact"];
    if (typeof artifact !== "object" || artifact === null) {
      throw new Error("the figure lane answered without an artifact");
    }
    return parseArtifactView(artifact, "pose affinity figure");
  },

  /**
   * `POST /api/v1/docking/figures/{family}` — DOCK-4: the seven
   * `viz/docking_plots.py` figure engines (energy distribution, top
   * ligands, consensus ranking, contact map, PLIF heatmap, receptor
   * atom types, and the part26 R17 two-panel poses-vs-control figure)
   * rendered through the REAL engine + the shared four-format export
   * stack, registered as a downloadable artifact (the digest contract
   * rides the artifact-row download lane).
   */
  async dockingFigure(
    family: DockFigureFamily,
    options: DockFigureOptions,
  ): Promise<ArtifactView> {
    const request: DockFigureRequest = {
      rows: options.rows
        ? (options.rows as DockFigureRequest["rows"])
        : undefined,
      energy_column: options.energyColumn ?? undefined,
      bins: options.bins ?? 20,
      top_n: options.topN ?? undefined,
      identity_column: options.identityColumn ?? undefined,
      consensus_column: options.consensusColumn ?? "consensus",
      ligand: options.ligand
        ? options.ligand.map((row, i) =>
            parseContactAtom(row, `ligand atom ${i + 1}`),
          )
        : undefined,
      receptor: options.receptor
        ? options.receptor.map((row, i) =>
            parseContactAtom(row, `receptor atom ${i + 1}`),
          )
        : undefined,
      cutoff: options.cutoff ?? 5,
      atom_level: options.atomLevel ?? false,
      bits: options.bits ?? false,
      atom_types: options.atomTypes
        ? (options.atomTypes as DockFigureRequest["atom_types"])
        : undefined,
      pose_rows: options.poseRows
        ? (options.poseRows as DockFigureRequest["pose_rows"])
        : undefined,
      control_score: options.controlScore ?? undefined,
      control_source: options.controlSource ?? undefined,
      // part27 Phase 15 (r687) — the caller's run context rides the
      // request (absent = the sync lane)
      job_id: options.jobId ?? undefined,
      title: options.title ?? undefined,
      format: options.format,
      dpi: options.dpi ?? 150,
    };
    const raw = (await api.post(
      `/api/v1/docking/figures/${family}`,
      request,
    )) as Record<string, unknown>;
    const artifact = raw["artifact"];
    if (typeof artifact !== "object" || artifact === null) {
      throw new Error(`the ${family} figure lane answered without an artifact`);
    }
    return parseArtifactView(artifact, `${family} figure`);
  },

  /**
   * `POST /api/v1/visualization/table` — the parsed poses / the dock
   * rows as a REAL table artifact (the §17 export stack). The caller
   * carries the backend's own 5000-row cap — mirrored at the page,
   * enforced before the request fires (the error names both numbers,
   * never a silent truncation).
   */
  async exportTable(options: TableExportOptions): Promise<ArtifactView> {
    if (options.rows.length === 0) {
      throw new Error("the export carries no rows");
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
  return typeof raw === "number" ? raw : null;
}

function asString(raw: unknown): string {
  return typeof raw === "string" ? raw : "";
}

/** Narrow one grid-site candidate (part25 Phase 6's own answer shape). */
function parseGridSiteCandidate(
  raw: unknown,
  what: string,
): GridSiteCandidate {
  const r = expectObject(raw, what);
  const center = r["center"];
  const size = r["size"];
  const coverage = expectObject(
    r["atom_coverage"],
    `${what} atom_coverage`,
  );
  const notes = r["notes"];
  const candidate: GridSiteCandidate = {
    method: asString(r["method"]),
    source: asString(r["source"]),
    chain: typeof r["chain"] === "string" ? r["chain"] : null,
    center: Array.isArray(center) ? center.map((v) => asNumber(v) ?? 0) : [],
    size: Array.isArray(size) ? size.map((v) => asNumber(v) ?? 0) : [],
    margin: asNumber(r["margin"]) ?? 0,
    units: asString(r["units"]),
    confidence: asNumber(r["confidence"]) ?? 0,
    atomCoverage: {
      receptorAtomsTotal: asNumber(coverage["receptor_atoms_total"]) ?? 0,
      receptorAtomsInBox: asNumber(coverage["receptor_atoms_in_box"]) ?? 0,
      liningResidues: asNumber(coverage["lining_residues"]) ?? 0,
      liningResidueIds: Array.isArray(coverage["lining_residue_ids"])
        ? coverage["lining_residue_ids"].map((v) => String(v))
        : [],
    },
    notes: Array.isArray(notes) ? notes.map((v) => String(v)) : [],
  };
  if (typeof r["pocket_id"] === "string") {
    return {
      ...candidate,
      pocketId: r["pocket_id"],
      buriedPoints: asNumber(r["buried_points"]) ?? undefined,
      volumeA3: asNumber(r["volume_a3"]) ?? undefined,
    };
  }
  return candidate;
}

/** Narrow the grid-site preview answer (candidates + honesty notes). */
export function parseGridSitePreviewResponse(
  raw: unknown,
  what: string,
): GridSitePreviewResponse {
  const r = expectObject(raw, what);
  const candidates = r["candidates"];
  const notes = r["honesty_notes"];
  return {
    units: asString(r["units"]),
    method: asString(r["method"]),
    receptorAtoms: asNumber(r["receptor_atoms"]) ?? 0,
    padding: asNumber(r["padding"]) ?? 0,
    candidates: Array.isArray(candidates)
      ? candidates.map((row, i) =>
          parseGridSiteCandidate(row, `${what} candidate ${i + 1}`),
        )
      : [],
    ambiguity: r["ambiguity"] === true,
    honestyNotes: Array.isArray(notes) ? notes.map((v) => String(v)) : [],
  };
}

/** Narrow one `_engine_catalog()` row (the route's own keys). */
function parseEngineCatalogEntry(
  raw: unknown,
  what: string,
): EngineCatalogEntry {
  const r = expectObject(raw, what);
  const name = r["name"];
  if (typeof name !== "string") {
    throw new Error(`${what}: name is not a string`);
  }
  const binary = r["binary"];
  return {
    name,
    bundled: r["bundled"] === true,
    binary: typeof binary === "string" ? binary : null,
    launchable: r["launchable"] === true,
    boundary_note:
      typeof r["boundary_note"] === "string" ? r["boundary_note"] : "",
  };
}

/** Narrow the engines catalog answer (catalog + platform + dockstring). */
export function parseEnginesResponse(
  raw: unknown,
  what: string,
): EnginesResponse {
  const r = expectObject(raw, what);
  const engines = r["engines"];
  const dockstring = expectObject(r["dockstring"], `${what} dockstring`);
  const objectives = dockstring["objectives"];
  return {
    engines: Array.isArray(engines)
      ? engines.map((row, i) => parseEngineCatalogEntry(row, `${what}[${i}]`))
      : [],
    platform: asString(r["platform"]),
    dockstring: {
      n_targets:
        typeof dockstring["n_targets"] === "number"
          ? dockstring["n_targets"]
          : 0,
      objectives: Array.isArray(objectives)
        ? objectives.map((value) => String(value))
        : [],
    },
  };
}

/** Narrow one `target_frame()` row (the catalog's own columns). */
function parseDockstringTargetRow(
  raw: unknown,
  what: string,
): DockstringTargetRow {
  const r = expectObject(raw, what);
  const target = r["target"];
  if (typeof target !== "string") {
    throw new Error(`${what}: target is not a string`);
  }
  return {
    target,
    center_x: asNumber(r["center_x"]) ?? 0,
    center_y: asNumber(r["center_y"]) ?? 0,
    center_z: asNumber(r["center_z"]) ?? 0,
    size_x: asNumber(r["size_x"]) ?? 0,
    size_y: asNumber(r["size_y"]) ?? 0,
    size_z: asNumber(r["size_z"]) ?? 0,
  };
}

/** Narrow the single-target view (`name` + box + config text). */
export function parseDockstringTargetView(
  raw: unknown,
  what: string,
): DockstringTargetView {
  const r = expectObject(raw, what);
  const name = r["name"];
  if (typeof name !== "string") {
    throw new Error(`${what}: name is not a string`);
  }
  const center = r["center"];
  const size = r["size"];
  return {
    name,
    center: Array.isArray(center) ? center.map((v) => asNumber(v) ?? 0) : [],
    size: Array.isArray(size) ? size.map((v) => asNumber(v) ?? 0) : [],
    config: asString(r["config"]),
  };
}

/** Narrow the benchmark objective's own answer. */
export function parseObjectiveResponse(
  raw: unknown,
  what: string,
): ObjectiveResponse {
  const r = expectObject(raw, what);
  const objective = r["objective"];
  const value = r["value"];
  if (typeof objective !== "string" || typeof value !== "number") {
    throw new Error(`${what}: objective/value are not the route's shape`);
  }
  const scores = r["scores"];
  return {
    objective,
    scores:
      typeof scores === "object" && scores !== null
        ? (scores as Record<string, number>)
        : {},
    qed: asNumber(r["qed"]) ?? 0,
    value,
  };
}

/** Narrow the preparation audit dict (`ProteinReport.as_dict()`). */
export function parseReceptorReport(
  raw: unknown,
  what: string,
): ReceptorReportView {
  const r = expectObject(raw, what);
  const chains = r["chains"];
  const atomTypes = r["atom_types"];
  const notes = r["notes"];
  return {
    source: asString(r["source"]),
    output_pdbqt: asString(r["output_pdbqt"]),
    mode: asString(r["mode"]),
    input_atoms: asNumber(r["input_atoms"]) ?? 0,
    input_hetatms: asNumber(r["input_hetatms"]) ?? 0,
    waters_removed: asNumber(r["waters_removed"]) ?? 0,
    hetatm_removed: asNumber(r["hetatm_removed"]) ?? 0,
    altloc_removed: asNumber(r["altloc_removed"]) ?? 0,
    hydrogens_removed: asNumber(r["hydrogens_removed"]) ?? 0,
    bad_residues_removed: asNumber(r["bad_residues_removed"]) ?? 0,
    bad_residue_ids: Array.isArray(r["bad_residue_ids"])
      ? r["bad_residue_ids"].map((v) => String(v))
      : [],
    bad_residue_atoms:
      typeof r["bad_residue_atoms"] === "object" &&
      r["bad_residue_atoms"] !== null
        ? (r["bad_residue_atoms"] as Record<string, number>)
        : {},
    bad_residues_near_site: Array.isArray(r["bad_residues_near_site"])
      ? r["bad_residues_near_site"].map((v) => String(v))
      : [],
    chains: Array.isArray(chains) ? chains.map((v) => String(v)) : [],
    residues: asNumber(r["residues"]) ?? 0,
    output_atoms: asNumber(r["output_atoms"]) ?? 0,
    atom_types:
      typeof atomTypes === "object" && atomTypes !== null
        ? (atomTypes as Record<string, number>)
        : {},
    charge_min: asNumber(r["charge_min"]) ?? 0,
    charge_max: asNumber(r["charge_max"]) ?? 0,
    charge_mean: asNumber(r["charge_mean"]) ?? 0,
    notes: Array.isArray(notes) ? notes.map((v) => String(v)) : [],
  };
}

/** Narrow the vina parse answer (one row per parsed pose). */
export function parseVinaParseResponse(
  raw: unknown,
  what: string,
): VinaParseResponse {
  const r = expectObject(raw, what);
  const poses = r["poses"];
  if (!Array.isArray(poses)) {
    throw new Error(`${what}: poses is not an array`);
  }
  return {
    n_poses: typeof r["n_poses"] === "number" ? r["n_poses"] : poses.length,
    poses: poses.map((row, i) => parseVinaPoseRow(row, `${what} poses[${i}]`)),
  };
}

/**
 * part27 Phase 11 (r667) — narrow one failed row's structured
 * engine-failure report.  Non-object payloads answer ``null`` (an ok
 * row carries no report; a string or an array is never a report): the
 * panel renders nothing rather than a guessed shell.  Every field is
 * narrowed honestly — a non-finite returncode never rides the report,
 * an empty string stays the honest absence ``null``.
 */
export function parseDockingDiagnostics(
  raw: unknown,
): DockingDiagnosticsView | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null;
  }
  const r = raw as Record<string, unknown>;
  const finite = (value: unknown): number | null =>
    typeof value === "number" && Number.isFinite(value) ? value : null;
  const text = (value: unknown): string | null =>
    typeof value === "string" && value !== "" ? value : null;
  const verdict = (value: unknown): boolean | null =>
    typeof value === "boolean" ? value : null;
  return {
    engine: text(r["engine"]),
    engine_version: text(r["engine_version"]),
    resolved_executable: text(r["resolved_executable"]),
    command: text(r["command"]),
    returncode: finite(r["returncode"]),
    stdout: text(r["stdout"]),
    stderr: text(r["stderr"]),
    failed_stage: text(r["failed_stage"]),
    receptor: text(r["receptor"]),
    receptor_bytes: finite(r["receptor_bytes"]),
    ligand: text(r["ligand"]),
    ligand_bytes: finite(r["ligand_bytes"]),
    expected_output: text(r["expected_output"]),
    expected_output_exists: verdict(r["expected_output_exists"]),
    diagnostic_log: text(r["diagnostic_log"]),
    diagnostic_log_text: text(r["diagnostic_log_text"]),
  };
}

/**
 * part27 Phase 11 (r667) — the honest, data-derived pose-quality
 * warning codes over the engine's own parsed numbers (never a guessed
 * verdict): ``"positive"`` when every affinity is zero-or-positive (no
 * favorable pose at all — the engine's own numbers say so);
 * ``"single-pose"`` when exactly one pose is reported (no ranking
 * spread).  A null affinity row never contributes a verdict; an empty
 * pose table answers the empty list (the page renders no warnings).
 */
export function poseQualityWarnings(
  poses: readonly VinaPoseRow[],
): readonly PoseQualityWarning[] {
  const warnings: PoseQualityWarning[] = [];
  if (poses.length === 1) {
    warnings.push("single-pose");
  }
  const affinities = poses
    .map((pose) => pose.affinity)
    .filter((affinity): affinity is number => affinity !== null);
  if (affinities.length > 0 && affinities.every((a) => a >= 0)) {
    warnings.push("positive");
  }
  return warnings;
}

/**
 * Narrow the structure import answer (part23 §3.1) — one side per
 * uploaded file, null when the part was absent.
 */
export function parseStructureImportResponse(
  raw: unknown,
  what: string,
): StructureImportResponse {
  const r = expectObject(raw, what);
  return {
    receptor:
      typeof r["receptor"] === "object" && r["receptor"] !== null
        ? parseReceptorImportView(r["receptor"], `${what} receptor`)
        : null,
    ligand:
      typeof r["ligand"] === "object" && r["ligand"] !== null
        ? parseLigandImportView(r["ligand"], `${what} ligand`)
        : null,
  };
}

/** Narrow the import lane's receptor answer (audit + both artifacts). */
function parseReceptorImportView(
  raw: unknown,
  what: string,
): ReceptorImportView {
  const r = expectObject(raw, what);
  return {
    report: parseReceptorReport(r["report"], `${what} report`),
    original_artifact_id: asString(r["original_artifact_id"]),
    original_artifact: parseArtifactView(
      r["original_artifact"],
      `${what} original artifact`,
    ),
    cleaned_artifact_id: asString(r["cleaned_artifact_id"]),
    cleaned_artifact: parseArtifactView(
      r["cleaned_artifact"],
      `${what} cleaned artifact`,
    ),
  };
}

/** Narrow the import lane's ligand answer (SMILES + reject rows). */
function parseLigandImportView(
  raw: unknown,
  what: string,
): LigandImportView {
  const r = expectObject(raw, what);
  const smiles = r["smiles"];
  const names = r["names"];
  const rejected = r["rejected"];
  if (!Array.isArray(smiles) || !Array.isArray(names)) {
    throw new Error(`${what}: smiles/names are not the route's shape`);
  }
  return {
    smiles: smiles.map((v) => String(v)),
    names: names.map((v) => String(v)),
    rejected: Array.isArray(rejected)
      ? rejected.map((row, i) => parseLigandRejectRow(row, `${what} rejected[${i}]`))
      : [],
    n_molecules: asNumber(r["n_molecules"]) ?? smiles.length,
    n_rejected: asNumber(r["n_rejected"]) ?? 0,
    original_artifact_id: asString(r["original_artifact_id"]),
    original_artifact: parseArtifactView(
      r["original_artifact"],
      `${what} original artifact`,
    ),
  };
}

/** Narrow one `{row, input, reason}` reject row (part23 §2.1). */
function parseLigandRejectRow(
  raw: unknown,
  what: string,
): LigandRejectRow {
  const r = expectObject(raw, what);
  const row = r["row"];
  if (typeof row !== "number") {
    throw new Error(`${what}: row is not a number`);
  }
  return {
    row,
    input: asString(r["input"]),
    reason: asString(r["reason"]),
  };
}

/** Narrow one parsed pose (mode/affinity/rmsd_ub/rmsd_lb). */
function parseVinaPoseRow(raw: unknown, what: string): VinaPoseRow {
  const r = expectObject(raw, what);
  const mode = r["mode"];
  if (typeof mode !== "number") {
    throw new Error(`${what}: mode is not a number`);
  }
  return {
    mode,
    affinity: asNumber(r["affinity"]),
    rmsd_ub: asNumber(r["rmsd_ub"]),
    rmsd_lb: asNumber(r["rmsd_lb"]),
  };
}

/** Narrow the DLG parse answer (summary + the cluster table). */
export function parseDlgParseResponse(
  raw: unknown,
  what: string,
): DlgParseResponse {
  const r = expectObject(raw, what);
  const summary = expectObject(r["summary"], `${what} summary`);
  const clusters = r["clusters"];
  return {
    summary: {
      n_clusters: asNumber(summary["n_clusters"]) ?? 0,
      top_rank: asNumber(summary["top_rank"]) ?? 0,
      top_lowest_energy: asNumber(summary["top_lowest_energy"]) ?? 0,
      top_mean_energy: asNumber(summary["top_mean_energy"]) ?? 0,
      top_num_in_cluster: asNumber(summary["top_num_in_cluster"]) ?? 0,
      best_rank: asNumber(summary["best_rank"]) ?? 0,
      best_lowest_energy: asNumber(summary["best_lowest_energy"]) ?? 0,
      best_mean_energy: asNumber(summary["best_mean_energy"]) ?? 0,
      best_num_in_cluster: asNumber(summary["best_num_in_cluster"]) ?? 0,
    },
    clusters: Array.isArray(clusters)
      ? clusters.map((row, i) =>
          parseDlgClusterRow(row, `${what} clusters[${i}]`),
        )
      : [],
  };
}

/** Narrow one cluster row (rank/lowest/mean/count). */
function parseDlgClusterRow(raw: unknown, what: string): DlgClusterRow {
  const r = expectObject(raw, what);
  const rank = r["rank"];
  if (typeof rank !== "number") {
    throw new Error(`${what}: rank is not a number`);
  }
  return {
    rank,
    lowest_energy: asNumber(r["lowest_energy"]) ?? 0,
    mean_energy: asNumber(r["mean_energy"]) ?? 0,
    num_in_cluster: asNumber(r["num_in_cluster"]) ?? 0,
  };
}

/** Narrow the ligand-efficiency answer. */
export function parseLigandEfficiencyResponse(
  raw: unknown,
  what: string,
): LigandEfficiencyResponse {
  const r = expectObject(raw, what);
  const ligandEfficiency = r["ligand_efficiency"];
  if (typeof ligandEfficiency !== "number") {
    throw new Error(`${what}: ligand_efficiency is not a number`);
  }
  return {
    affinity_kcal_mol: asNumber(r["affinity_kcal_mol"]) ?? 0,
    num_heavy_atoms: asNumber(r["num_heavy_atoms"]) ?? 0,
    ligand_efficiency: ligandEfficiency,
  };
}

/** Narrow the contacts answer (contacts + classes + PLIF rows). */
export function parseContactsResponse(
  raw: unknown,
  what: string,
): ContactsResponse {
  const r = expectObject(raw, what);
  const interactionClasses = r["interaction_classes"];
  const contacts = r["contacts"];
  const plif = r["plif"];
  return {
    cutoff: asNumber(r["cutoff"]) ?? 0,
    n_contacts: asNumber(r["n_contacts"]) ?? 0,
    interaction_classes: Array.isArray(interactionClasses)
      ? interactionClasses.map((v) => String(v))
      : [],
    classification_note: typeof r["classification_note"] === "string"
      ? r["classification_note"]
      : "",
    contacts: Array.isArray(contacts)
      ? contacts.map((row, i) => parseContactRow(row, `${what} contacts[${i}]`))
      : [],
    plif: Array.isArray(plif)
      ? plif.map((row, i) => parsePlifRow(row, `${what} plif[${i}]`))
      : [],
  };
}

/** Narrow one contact row (the route's own emitted keys). */
function parseContactRow(raw: unknown, what: string): ContactRow {
  const r = expectObject(raw, what);
  const ligandSerial = r["ligand_serial"];
  if (typeof ligandSerial !== "number") {
    throw new Error(`${what}: ligand_serial is not a number`);
  }
  return {
    ligand_serial: ligandSerial,
    ligand_atom: asString(r["ligand_atom"]),
    receptor_residue: asString(r["receptor_residue"]),
    receptor_atom: asString(r["receptor_atom"]),
    distance: asNumber(r["distance"]) ?? 0,
    interaction: asString(r["interaction"]),
  };
}

/** Narrow one PLIF row (the residue + per-class counts + total). */
function parsePlifRow(raw: unknown, what: string): PlifRow {
  const r = expectObject(raw, what);
  const residue = r["residue"];
  if (typeof residue !== "string") {
    throw new Error(`${what}: residue is not a string`);
  }
  const counts: Record<string, number | string> = {};
  for (const [key, value] of Object.entries(r)) {
    counts[key] = typeof value === "number" ? value : String(value);
  }
  return {
    residue,
    total: asNumber(r["total"]) ?? 0,
    ...counts,
  } as PlifRow;
}

/** Narrow the pose-rmsd answer (one RMSD per pose, verbatim). */
export function parsePoseRmsdResponse(
  raw: unknown,
  what: string,
): PoseRmsdResponse {
  const r = expectObject(raw, what);
  const smiles = r["smiles"];
  const rmsdRaw = r["rmsd"];
  const finite = (value: unknown, field: string): number => {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new Error(`${what}: ${field} must be a finite number`);
    }
    return value;
  };
  if (typeof smiles !== "string" || !Array.isArray(rmsdRaw)) {
    throw new Error(`${what}: smiles/rmsd are not the route's shape`);
  }
  const nAtoms = finite(r["n_atoms"], "n_atoms");
  const nPoses = finite(r["n_poses"], "n_poses");
  if (!Number.isInteger(nAtoms) || nAtoms < 1 ||
      !Number.isInteger(nPoses) || nPoses < 1 || rmsdRaw.length !== nPoses) {
    throw new Error(`${what}: atom/pose counts do not match the RMSD vector`);
  }
  const rmsd = rmsdRaw.map((value, index) => {
    const result = finite(value, `rmsd[${index}]`);
    if (result < 0) throw new Error(`${what}: rmsd[${index}] cannot be negative`);
    return result;
  });
  const evaluationRaw = r["evaluation"];
  let evaluation: PoseEvaluationSummary | null = null;
  if (evaluationRaw !== null) {
    const e = expectObject(evaluationRaw, `${what}: evaluation`);
    const fraction = (key: string): number => {
      const value = finite(e[key], `evaluation.${key}`);
      if (value < 0 || value > 1) {
        throw new Error(`${what}: evaluation.${key} must be in [0, 1]`);
      }
      return value;
    };
    const nonNegative = (key: string): number => {
      const value = finite(e[key], `evaluation.${key}`);
      if (value < 0) throw new Error(`${what}: evaluation.${key} cannot be negative`);
      return value;
    };
    const mean = nonNegative("rmsd_mean");
    const median = nonNegative("rmsd_median");
    const p25 = nonNegative("rmsd_p25");
    const p75 = nonNegative("rmsd_p75");
    const best = nonNegative("best_rmsd");
    const clustersRaw = e["clusters"];
    const threshold = finite(e["cluster_threshold"], "evaluation.cluster_threshold");
    if (threshold <= 0 || threshold > 15 || typeof e["summary"] !== "string" ||
        !Array.isArray(clustersRaw)) {
      throw new Error(`${what}: malformed evaluation threshold, summary or clusters`);
    }
    const clusters = clustersRaw.map((rawCluster, clusterIndex) => {
      if (!Array.isArray(rawCluster) || rawCluster.length === 0) {
        throw new Error(`${what}: evaluation.clusters[${clusterIndex}] must be non-empty`);
      }
      const members = rawCluster.map((member, memberIndex) => {
        const index = finite(member, `evaluation.clusters[${clusterIndex}][${memberIndex}]`);
        if (!Number.isInteger(index) || index < 0 || index >= nPoses) {
          throw new Error(`${what}: evaluation cluster contains an invalid pose index`);
        }
        return index;
      });
      if (new Set(members).size !== members.length) {
        throw new Error(`${what}: an evaluation cluster contains duplicate pose indices`);
      }
      return members;
    });
    const flattened = clusters.flat();
    if (flattened.length !== nPoses || new Set(flattened).size !== nPoses) {
      throw new Error(`${what}: clusters must partition all pose indices exactly once`);
    }
    // A mean can legitimately fall outside the interquartile range
    // for skewed pose ensembles; only enforce the distribution invariants.
    if (best > mean + 1e-8 || median < best - 1e-8 || p25 > p75 + 1e-8) {
      throw new Error(`${what}: inconsistent RMSD summary statistics`);
    }
    evaluation = {
      rmsd_mean: mean,
      rmsd_median: median,
      rmsd_below_2_fraction: fraction("rmsd_below_2_fraction"),
      rmsd_below_5_fraction: fraction("rmsd_below_5_fraction"),
      rmsd_p25: p25,
      rmsd_p75: p75,
      best_rmsd: best,
      centroid_mean: nonNegative("centroid_mean"),
      centroid_below_2_fraction: fraction("centroid_below_2_fraction"),
      min_intra_distance_min: nonNegative("min_intra_distance_min"),
      self_clash_fraction: fraction("self_clash_fraction"),
      clusters,
      cluster_threshold: threshold,
      summary: e["summary"],
    };
  }
  if (nAtoms === 1 && evaluation !== null) {
    throw new Error(`${what}: single-atom RMSD must not include a clash-based evaluation report`);
  }
  if (nAtoms >= 2 && evaluation === null) {
    throw new Error(`${what}: multi-atom RMSD must include its evaluation report`);
  }
  return { smiles, n_atoms: nAtoms, n_poses: nPoses, rmsd, evaluation };
}

/**
 * Narrow the dock rows body — the sync answer's own payload AND the
 * COMPLETED job's authoritative REST result (`{n_ligands, n_ok,
 * n_failed, rows}`; every row is the backend's own row dict,
 * verbatim — never re-typed, never faked).
 */
export function parseDockRows(raw: unknown, what: string): DockRowsView {
  const r = expectObject(raw, what);
  const rows = r["rows"];
  if (!Array.isArray(rows)) {
    throw new Error(`${what}: rows is not an array`);
  }
  return {
    n_ligands: asNumber(r["n_ligands"]) ?? rows.length,
    n_ok: asNumber(r["n_ok"]) ?? 0,
    n_failed: asNumber(r["n_failed"]) ?? 0,
    rows: rows.map((row, i) => expectObject(row, `${what} rows[${i}]`)),
  };
}

/**
 * DOCK-2 — narrow the pre-flight resume census: the four counts the
 * engine's own `vina_batch_progress` computes (the same skip rule
 * the run applies — "N docked, M to go" is a promise the run keeps).
 */
export function parseCampaignCensus(
  raw: unknown,
  what: string,
): CampaignCensusView | null {
  if (raw === null || raw === undefined) {
    return null;
  }
  const r = expectObject(raw, what);
  return {
    total: asNumber(r["total"]) ?? 0,
    docked: asNumber(r["docked"]) ?? 0,
    remaining: asNumber(r["remaining"]) ?? 0,
    collisions: asNumber(r["collisions"]) ?? 0,
  };
}

/**
 * DOCK-2 — narrow the campaign job's relayed result: the engine's
 * own rows (one DockingRunResult per ligand — the skipped rows carry
 * `skipped: true` with ok true), the post-run census, and the note.
 */
export function parseCampaignResultView(
  raw: unknown,
  what: string,
): CampaignResultView {
  const r = expectObject(raw, what);
  const campaignId = r["campaign_id"];
  const rowsRaw = r["rows"];
  const note = r["note"];
  if (typeof campaignId !== "string" || typeof note !== "string") {
    throw new Error(`${what}: the campaign result lost its id/note`);
  }
  const rows: CampaignRowView[] = [];
  if (Array.isArray(rowsRaw)) {
    for (const rowRaw of rowsRaw as unknown[]) {
      const row = expectObject(rowRaw, `${what} rows[]`);
      rows.push({
        log_file:
          typeof row["log_file"] === "string" ? row["log_file"] : null,
        ok: row["ok"] === true,
        skipped: row["skipped"] === true,
        seconds: asNumber(row["seconds"]),
        error: typeof row["error"] === "string" ? row["error"] : null,
        diagnostics: parseDockingDiagnostics(row["diagnostics"]),
      });
    }
  }
  return {
    campaign_id: campaignId,
    n_ligands: asNumber(r["n_ligands"]) ?? rows.length,
    n_ok: asNumber(r["n_ok"]) ?? 0,
    n_failed: asNumber(r["n_failed"]) ?? 0,
    n_skipped: asNumber(r["n_skipped"]) ?? 0,
    rows,
    census: parseCampaignCensus(r["census"], `${what} census`),
    note,
  };
}

/**
 * Narrow one `job.progress` envelope payload — the dock lane's REAL
 * per-ligand telemetry (progress %, stage). Progress-only: the rows
 * come from the authoritative REST result relay, never the envelope.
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
  return {
    progress,
    stage: typeof r["stage"] === "string" ? r["stage"] : "",
  };
}

// -- the ContactAtomSpec builder ---------------------------------------

function parseIntField(raw: string, label: string, minimum: number): number {
  const value = Number(raw.trim());
  if (!Number.isFinite(value) || !Number.isInteger(value) || value < minimum) {
    throw new Error(
      `${label}: ${JSON.stringify(raw)} is not an integer ≥ ${minimum}`,
    );
  }
  return value;
}

function parseCoordinate(raw: string, label: string): number {
  const value = Number(raw.trim());
  if (!Number.isFinite(value)) {
    throw new Error(`${label}: ${JSON.stringify(raw)} is not a finite number`);
  }
  return value;
}

/**
 * Narrow one pasted atom row to the route's `ContactAtomSpec` (the
 * generated contract type — every field, verbatim; a malformed cell
 * is this parser's own labeled error, never a silent default).
 */
export function parseContactAtom(
  fields: ContactAtomFields,
  label: string,
): ContactAtomSpec {
  const spec: ContactAtomSpec = {
    serial: parseIntField(fields.serial, `${label} serial`, 1),
    name: fields.name.trim(),
    element: fields.element.trim(),
    resname: fields.resname.trim(),
    chain: fields.chain.trim(),
    resseq: parseIntField(fields.resseq, `${label} resseq`, 0),
    x: parseCoordinate(fields.x, `${label} x`),
    y: parseCoordinate(fields.y, `${label} y`),
    z: parseCoordinate(fields.z, `${label} z`),
    autodock_type:
      fields.autodock_type.trim() === "" ? null : fields.autodock_type.trim(),
  };
  return spec;
}
