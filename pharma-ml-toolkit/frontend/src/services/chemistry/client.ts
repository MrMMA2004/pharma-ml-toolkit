/**
 * The chemistry client — part11 §11.1's Descriptor/Fingerprint
 * Generation stage (the Chemistry Lab featurization surface), plus
 * DS-2's Clean-stage standardization verb (roadmap row 6), DS-3's
 * frames-register verb (roadmap row 7), and part35 Phase 4's SAR
 * analytics verbs (`/chemistry/sar/mmp`, `/chemistry/sar/rgroups`).
 *
 * The backend contract (mirrored field-for-field; the Python drift
 * guards in `tests/test_frontend_services.py`,
 * `tests/test_frontend_standardize_action.py` and
 * `tests/test_frontend_frames_register.py` pin the route list AND
 * the request-bodies-from-generated-types rule against
 * `routes/chemistry.py`):
 *
 * * `POST /api/v1/chemistry/descriptors` — `{smiles, descriptor_set,
 *   mode}` → `{mode: "job", job: JobView}` or `{mode: "sync",
 *   result: DescriptorFrame}`.
 * * `POST /api/v1/chemistry/fingerprints` — `{smiles, kind, radius,
 *   n_bits, as_counts, include_chirality, mode}` → job/sync answers;
 *   the sync result is the `FingerprintMatrix` payload
 *   (`include_chirality` is morgan-only — B-5, part12 Phase 2: the
 *   other kinds carry no such native parameter and 422).
 * * `POST /api/v1/chemistry/standardize` — `{dataset_id, column, ops,
 *   neutralize, mode}` (DS-2) → job/sync answers carrying the
 *   standardization report (counts, the honest rejected list, the
 *   derived dataset's view with its provenance block).
 * * `POST /api/v1/chemistry/frames/register` — `{dataset_id, column,
 *   featurization, …, mode}` (DS-3) → job/sync answers carrying the
 *   registration report (counts with `features_appended`, the honest
 *   rejected list, the derived dataset's view with its
 *   `derived-descriptors|fingerprints` provenance block).
 *
 * The smiles source for a registered dataset is the datasets
 * client's bounded `column()` bridge (`CHEMISTRY_MAX_SMILES` = the
 * engine's own request cap — §17.3: explicit, never silent).
 *
 * Request bodies come from the generated OpenAPI types
 * (`src/types/api.d.ts`, §12.2's one DTO source — no hand duplicates).
 */

import { api } from "@/services/api/client";
import { parseArtifactView, type ArtifactView } from "@/services/artifacts/client";
import type { components } from "@/types/api.d";
import { type JobView, parseJobView } from "@/services/jobs/types";

type DescriptorsRequest = components["schemas"]["DescriptorsRequest"];
type FingerprintsRequest = components["schemas"]["FingerprintsRequest"];
type StandardizeRequestDto = components["schemas"]["StandardizeRequest"];
type FramesRegisterRequestDto = components["schemas"]["FramesRegisterRequest"] & {
  catalog_selection?: readonly CatalogApplySelection[];
};
type FeatureFrameRegisterRequestDto =
  components["schemas"]["FeatureFrameRegisterRequest"] & {
    catalog_selection?: readonly CatalogApplySelection[];
  };
type FeatureFrameEstimateRequestDto =
  components["schemas"]["FeatureFrameEstimateRequest"];
type StructureSvgRequestDto = components["schemas"]["StructureSvgRequest"];
type StructureConvertRequestDto = components["schemas"]["StructureConvertRequest"];
type SAScoreRequestDto = components["schemas"]["SAScoreRequest"];
type SarMmpRequestDto = components["schemas"]["SarMmpRequest"];
type SarRgroupsRequestDto = components["schemas"]["SarRgroupsRequest"];
type ScaffoldNetworkRequestDto = components["schemas"]["ScaffoldNetworkRequest"];
type SimilarityScanRequestDto = components["schemas"]["SimilarityScanRequest"];
type SimilarityMatrixRequestDto = components["schemas"]["SimilarityMatrixRequest"];
type SimilarityBenchmarkRequestDto = components["schemas"]["SimilarityBenchmarkRequest"];

/** The descriptor engine's own request cap (chemistry.py's max_length). */
export const CHEMISTRY_MAX_SMILES = 500;

/**
 * DS-2's pass vocabulary — the engine's own real callables
 * (`chem/standardize.py`), one carrier end to the other (the drift
 * guard pins route Literal == contract enum == this list).
 */
export const STANDARDIZE_OP_LITERALS = [
  "canonical_tautomer",
  "reinvent",
] as const;
export type StandardizeOp = (typeof STANDARDIZE_OP_LITERALS)[number];

/** `_frame_to_payload` — the descriptor DataFrame's JSON-safe head. */
export interface DescriptorFrame {
  readonly shape: readonly [number, number];
  readonly columns: readonly string[];
  readonly rows: readonly (readonly unknown[])[];
  readonly index: readonly string[];
  /** part23 §2.1 — the per-row reject accounting (row/input/reason). */
  readonly rejected: readonly StandardizeRejectedRow[];
}

/** `_fp_to_payload` — the fingerprint bit/count matrix. */
export interface FingerprintMatrix {
  readonly shape: readonly [number, number];
  readonly dtype: string;
  /** The TRUE invalid positions (the engine's complement set). */
  readonly invalid_indices: readonly number[];
  /** part23 §2.1 — the per-row reject accounting (row/input/reason). */
  readonly rejected: readonly StandardizeRejectedRow[];
  readonly matrix: readonly (readonly number[])[];
}

/** The sync-mode descriptor answer. */
export interface DescriptorsSyncResponse {
  readonly mode: "sync";
  readonly result: DescriptorFrame;
}

/** One honestly-rejected row (the no-silent-drop accounting). */
export interface StandardizeRejectedRow {
  readonly row: number;
  readonly input: string;
  readonly reason: string;
}

/** The derived dataset's identity, as seen in the report. */
export interface StandardizeDerivedDataset {
  readonly dataset_id: string;
  readonly name: string;
  readonly shape: readonly [number, number];
  readonly columns: readonly string[];
}

/** `POST /api/v1/chemistry/standardize`'s report (DS-2). */
export interface StandardizeReport {
  readonly source_dataset_id: string;
  readonly column: string;
  readonly ops: readonly StandardizeOp[];
  readonly counts: {
    readonly n_rows: number;
    readonly changed: number;
    readonly unchanged: number;
    readonly rejected: number;
  };
  readonly rejected: readonly StandardizeRejectedRow[];
  readonly provenance: Readonly<Record<string, unknown>>;
  readonly dataset: StandardizeDerivedDataset;
}

/** The featurization branch of DS-3's register verb. */
export type FramesFeaturization = "descriptors" | "fingerprints";

/** `POST /api/v1/chemistry/frames/register`'s report (DS-3). */
export interface FramesRegisterReport {
  readonly source_dataset_id: string;
  readonly column: string;
  readonly featurization: FramesFeaturization;
  readonly counts: {
    readonly n_rows: number;
    readonly kept: number;
    readonly rejected: number;
    readonly features_appended: number;
  };
  readonly rejected: readonly StandardizeRejectedRow[];
  readonly provenance: Readonly<Record<string, unknown>>;
  readonly dataset: StandardizeDerivedDataset;
}

/**
 * The feature-frame lane's engine families (R433 plus Mordred 3D parity):
 * the backend's `FEATURE_FAMILIES` vocabulary verbatim. Twenty legacy
 * families remain the default; Mordred 3D is opt-in. The catalog's mapping
 * (descriptor_catalog.py) is the id -> family bridge.
 */
export const FEATURE_FRAME_FAMILIES = [
  "descriptors",
  "atompair_count",
  "ecfp",
  "ecfp3",
  "avalon_count",
  "rdkit_fingerprint",
  "morgan_full",
  "morgan_scaffold",
  "maccs",
  "fcfp",
  "fcfp_count",
  "topological",
  "topological_count",
  "rdkit_count",
  "pattern",
  "layered",
  "estate",
  "erg",
  "shape_3d",
  "mordred_3d",
  "rism",
] as const;

export type FeatureFrameFamily = (typeof FEATURE_FRAME_FAMILIES)[number];

/** `POST /api/v1/chemistry/feature-frames/register`'s report (R433). */
export interface FeatureFrameReport {
  readonly source_dataset_id: string;
  readonly column: string;
  readonly families: readonly string[];
  readonly familiesColumns: Readonly<Record<string, number>>;
  /** part27 Phase 9 — the per-family honest failure counts (kept rows
   *  whose block for that family is entirely NaN; the 3D convergence
   *  / failure counts). */
  readonly familiesFailures: Readonly<Record<string, number>>;
  readonly counts: {
    readonly n_rows: number;
    readonly n_kept: number;
    readonly n_rejected: number;
    readonly n_features: number;
  };
  readonly rejected: readonly StandardizeRejectedRow[];
  readonly dataset: StandardizeDerivedDataset;
}

/** One family's row in the estimate answer (part27 Phase 9). */
export interface FeatureFrameFamilyEstimate {
  readonly width: number;
  readonly columnsPrefix: string;
  /** The knobs this family's computer actually consumes (may be empty). */
  readonly controls: readonly string[];
  /** "linear" | "expensive_per_molecule" (shape_3d/mordred_3d/rism). */
  readonly cost: string;
}

/** `POST /api/v1/chemistry/feature-frames/estimate`'s answer. */
export interface FeatureFrameEstimate {
  readonly families: Readonly<Record<string, FeatureFrameFamilyEstimate>>;
  readonly columns: number;
  readonly nRows: number;
  readonly itemsizeBytes: number;
  readonly estimatedBytes: number;
  readonly note: string;
}

export interface StructureConvertOptions {
  readonly smiles: readonly string[];
  readonly names?: readonly string[];
  readonly output: "smiles" | "tautomer" | "sdf3d";
  readonly numConfs?: number;
  readonly canonicalize?: boolean;
  readonly seed?: number;
}

export interface StructureConvertRow {
  readonly index: number;
  readonly name: string;
  readonly input: string;
  readonly output: string | null;
  readonly ok: boolean;
  readonly error: string | null;
  readonly conformers: number;
  readonly atoms: number;
}

export interface StructureConvertResult {
  readonly output: "smiles" | "tautomer" | "sdf3d";
  readonly rows: readonly StructureConvertRow[];
  readonly nInput: number;
  readonly nValid: number;
  readonly nModels: number;
  readonly notes: readonly string[];
  readonly rdkitVersion: string;
  readonly seed: number;
  readonly artifact: ArtifactView | null;
  readonly scientificNote: string;
}

/** `POST /api/v1/chemistry/structure/svg`'s answer (part27 Phase 10). */
export interface StructureSvgAnswer {
  /** The complete SVG document text (RDKit's own drawing). */
  readonly svg: string;
  readonly width: number;
  readonly height: number;
}

/** The feature-frame lane's knobs (the engine's FeatureConfig). */
export interface FeatureFrameRegisterOptions {
  /** The SMILES column; `null` = the backend's honest auto-detection. */
  readonly column: string | null;
  /** Exact engine families (validated server-side; unknown = 422). */
  readonly families: readonly FeatureFrameFamily[];
  readonly morganRadius: number;
  readonly morganBits: number;
  readonly asCounts: boolean;
  readonly includeChirality: boolean;
  readonly nConformers: number;
  readonly nJobs: number;
  /** Stable catalog IDs and validated control values (when applied from the catalog). */
  readonly catalogSelection?: readonly CatalogApplySelection[];
  /** The target column carried into the derived dataset; `null` inherits. */
  readonly target: string | null;
  readonly mode?: "job" | "sync";
}

/** The job-mode answer (the default for both routes). */
export interface ChemistryJobResponse {
  readonly mode: "job";
  readonly job: JobView;
}

export type DescriptorsResponse = DescriptorsSyncResponse | ChemistryJobResponse;

export interface DescriptorsOptions {
  readonly descriptorSet: "rdkit_all" | "morgan" | "mordred";
  /**
   * part25 Phase 3 item 18 — exact-column selection by catalog id
   * (rdkit.* descriptor ids only; the backend maps them to engine
   * names and 422s unknown/non-rdkit ids).
   */
  readonly columns?: readonly string[];
  readonly mode?: "job" | "sync";
}

export interface FingerprintOptions {
  readonly kind: "morgan" | "rdkit" | "atom_pair" | "avalon";
  readonly radius: number;
  readonly nBits: number;
  readonly asCounts: boolean;
  /**
   * Morgan only (B-5, part12 Phase 2): pass `includeChirality` through
   * so stereochemistry-annotated environments fold into distinct bits.
   * Default OFF keeps the historical vectors byte-identical — enabling
   * it CHANGES FEATURE SEMANTICS (a chirality-sensitive pair becomes
   * distinguishable); a data-compat decision the caller owns.
   */
  readonly includeChirality: boolean;
  readonly mode?: "job" | "sync";
}

export interface StandardizeOptions {
  /** The SMILES column; `null` = the backend's honest auto-detection. */
  readonly column: string | null;
  /** Ordered passes over the engine's real callables. */
  readonly ops: readonly StandardizeOp[];
  /** The REINVENT chain's own step-4 toggle (honoured when included). */
  readonly neutralize: boolean;
  readonly mode?: "job" | "sync";
}

export interface FramesRegisterOptions {
  /** The SMILES column; `null` = the backend's honest auto-detection. */
  readonly column: string | null;
  /** Which featurization engine registers the derived frame. */
  readonly featurization: FramesFeaturization;
  /** The descriptors branch's set (`rdkit_all` | `morgan` | `mordred`). */
  readonly descriptorSet: "rdkit_all" | "morgan" | "mordred";
  /** The fingerprints branch's own knobs (mirrors FingerprintOptions). */
  readonly kind: "morgan" | "rdkit" | "atom_pair" | "avalon";
  readonly radius: number;
  readonly nBits: number;
  readonly asCounts: boolean;
  /**
   * Morgan only (B-5): the same semantics as the display lane — the
   * backend honours it for morgan and 422s the other kinds.
   */
  readonly includeChirality: boolean;
  /** Stable catalog IDs and validated control values (when applied from the catalog). */
  readonly catalogSelection?: readonly CatalogApplySelection[];
  /**
   * The target column carried into the derived dataset; `null`
   * inherits the source record's own target.
   */
  readonly target: string | null;
  readonly mode?: "job" | "sync";
}

export const chemistryApi = {
  /** `POST /api/v1/chemistry/descriptors` — the REAL compute engine. */
  async descriptors(
    smiles: readonly string[],
    options: DescriptorsOptions,
  ): Promise<DescriptorsResponse> {
    const request: DescriptorsRequest = {
      smiles: [...smiles],
      descriptor_set: options.descriptorSet,
      ...(options.columns ? { columns: [...options.columns] } : {}),
      mode: options.mode ?? "job",
    };
    const raw = (await api.post("/api/v1/chemistry/descriptors", request)) as Record<
      string,
      unknown
    >;
    if (raw["mode"] === "sync") {
      return {
        mode: "sync",
        result: parseDescriptorFrame(raw["result"], "descriptors"),
      };
    }
    return { mode: "job", job: parseJobView(raw["job"], "descriptors(job)") };
  },

  /** `POST /api/v1/chemistry/fingerprints` — the REAL featurizer. */
  async fingerprints(
    smiles: readonly string[],
    options: FingerprintOptions,
  ): Promise<ChemistryJobResponse | { mode: "sync"; result: FingerprintMatrix }> {
    const request: FingerprintsRequest = {
      smiles: [...smiles],
      kind: options.kind,
      radius: options.radius,
      n_bits: options.nBits,
      as_counts: options.asCounts,
      include_chirality: options.includeChirality,
      mode: options.mode ?? "job",
    };
    const raw = (await api.post(
      "/api/v1/chemistry/fingerprints",
      request,
    )) as Record<string, unknown>;
    if (raw["mode"] === "sync") {
      return {
        mode: "sync",
        result: parseFingerprintMatrix(raw["result"], "fingerprints"),
      };
    }
    return { mode: "job", job: parseJobView(raw["job"], "fingerprints(job)") };
  },

  /**
   * `POST /api/v1/chemistry/standardize` — DS-2, the Clean stage's
   * verb: the REAL REINVENT-style engine over a dataset SMILES column,
   * registering the standardized frame as a NEW derived dataset (the
   * source record is never mutated; rejected rows ride the report).
   */
  async standardize(
    datasetId: string,
    options: StandardizeOptions,
  ): Promise<ChemistryJobResponse | { mode: "sync"; report: StandardizeReport }> {
    const request: StandardizeRequestDto = {
      dataset_id: datasetId,
      column: options.column,
      ops: [...options.ops],
      neutralize: options.neutralize,
      mode: options.mode ?? "job",
    };
    const raw = (await api.post(
      "/api/v1/chemistry/standardize",
      request,
    )) as Record<string, unknown>;
    if (raw["mode"] === "sync") {
      return {
        mode: "sync",
        report: parseStandardizeReport(raw, "standardize(sync)"),
      };
    }
    return { mode: "job", job: parseJobView(raw["job"], "standardize(job)") };
  },

  /**
   * `POST /api/v1/chemistry/frames/register` — DS-3, the
   * Descriptor/Fingerprint stage's missing verb: the REAL engines
   * over one dataset SMILES column (re-read server-side,
   * row-aligned), registering the featurized frame as a NEW derived
   * dataset (source columns + features + target; the source record
   * is never mutated; rejected rows ride the report).
   */
  async registerFrames(
    datasetId: string,
    options: FramesRegisterOptions,
  ): Promise<ChemistryJobResponse | { mode: "sync"; report: FramesRegisterReport }> {
    const request: FramesRegisterRequestDto = {
      dataset_id: datasetId,
      column: options.column,
      featurization: options.featurization,
      descriptor_set: options.descriptorSet,
      kind: options.kind,
      radius: options.radius,
      n_bits: options.nBits,
      as_counts: options.asCounts,
      include_chirality: options.includeChirality,
      ...(options.catalogSelection
        ? { catalog_selection: [...options.catalogSelection] }
        : {}),
      target: options.target,
      mode: options.mode ?? "job",
    };
    const raw = (await api.post(
      "/api/v1/chemistry/frames/register",
      request,
    )) as Record<string, unknown>;
    if (raw["mode"] === "sync") {
      return {
        mode: "sync",
        report: parseFramesRegisterReport(raw, "frames/register(sync)"),
      };
    }
    return { mode: "job", job: parseJobView(raw["job"], "frames/register(job)") };
  },

  /**
   * `POST /api/v1/chemistry/feature-frames/register` — R433 (part26
   * Phase 6, the playground parity): the REAL 20-family engine
   * (`compute_feature_frame`) over one dataset SMILES column,
   * registering the featurized frame as a NEW derived dataset with
   * the `derived-feature-frame` provenance (source columns + the
   * family-prefixed feature columns; the source record is never
   * mutated; dropped rows ride the report's honest reject list).
   */
  async registerFeatureFrames(
    datasetId: string,
    options: FeatureFrameRegisterOptions,
  ): Promise<
    ChemistryJobResponse | { mode: "sync"; report: FeatureFrameReport }
  > {
    const request: FeatureFrameRegisterRequestDto = {
      dataset_id: datasetId,
      column: options.column,
      families: [...options.families],
      morgan_radius: options.morganRadius,
      morgan_bits: options.morganBits,
      as_counts: options.asCounts,
      include_chirality: options.includeChirality,
      n_conformers: options.nConformers,
      n_jobs: options.nJobs,
      ...(options.catalogSelection
        ? { catalog_selection: [...options.catalogSelection] }
        : {}),
      target: options.target,
      mode: options.mode ?? "job",
    };
    const raw = (await api.post(
      "/api/v1/chemistry/feature-frames/register",
      request,
    )) as Record<string, unknown>;
    if (raw["mode"] === "sync") {
      return {
        mode: "sync",
        report: parseFeatureFrameReport(raw, "feature-frames/register(sync)"),
      };
    }
    return {
      mode: "job",
      job: parseJobView(raw["job"], "feature-frames/register(job)"),
    };
  },

  /**
   * `POST /api/v1/chemistry/feature-frames/estimate` — part27 Phase 9:
   * the pre-run plan estimate for the feature-frame lane. The engine's
   * own plan answers the per-family widths; the control map answers
   * which knobs each family actually consumes (a fixed-width family
   * consumes none); the memory arithmetic is columns x rows x 8 (the
   * output frame's own float64) with the honest transient-copies note.
   * Sync-only: the plan touches no molecule.
   */
  async featureFramesEstimate(
    families: readonly string[],
    nRows: number,
    options?: Partial<Pick<FeatureFrameRegisterOptions, "morganRadius" | "morganBits" | "asCounts" | "includeChirality" | "nConformers">>,
  ): Promise<FeatureFrameEstimate> {
    const request: FeatureFrameEstimateRequestDto = {
      families: [...families],
      morgan_radius: options?.morganRadius ?? 2,
      morgan_bits: options?.morganBits ?? 2048,
      as_counts: options?.asCounts ?? false,
      include_chirality: options?.includeChirality ?? false,
      n_conformers: options?.nConformers ?? 3,
      n_rows: nRows,
    };
    const raw = (await api.post(
      "/api/v1/chemistry/feature-frames/estimate",
      request,
    )) as Record<string, unknown>;
    return parseFeatureFrameEstimate(raw);
  },

  /**
   * `POST /api/v1/chemistry/structure/svg` — part27 Phase 10: the 2D
   * structure depiction (RDKit's own MolDraw2DSVG, deterministic per
   * SMILES on a fixed backend build). The inspector's structure lane:
   * a parseable SMILES answers the real SVG document; an unparseable
   * one 422s (the explicit unavailable state — never a blank drawing).
   */
  async structureSvg(
    smiles: string,
    options?: Partial<{ width: number; height: number }>,
  ): Promise<StructureSvgAnswer> {
    const request: StructureSvgRequestDto = {
      smiles,
      width: options?.width ?? 300,
      height: options?.height ?? 200,
    };
    const raw = (await api.post(
      "/api/v1/chemistry/structure/svg",
      request,
    )) as Record<string, unknown>;
    return parseStructureSvg(raw);
  },

  /**
   * `POST /api/v1/chemistry/structures/convert` — bounded canonical,
   * canonical-tautomer or deterministic ETKDGv3 multi-conformer output.
   */
  async convertStructures(
    options: StructureConvertOptions,
  ): Promise<StructureConvertResult> {
    const request: StructureConvertRequestDto = {
      smiles: [...options.smiles],
      ...(options.names ? { names: [...options.names] } : {}),
      output: options.output,
      num_confs: options.numConfs ?? 3,
      canonicalize: options.canonicalize ?? true,
      seed: options.seed ?? 0xF00D,
    };
    const raw = await api.post<unknown>(
      "/api/v1/chemistry/structures/convert",
      request,
    );
    return parseStructureConvertResult(raw);
  },

  /**
   * `POST /api/v1/chemistry/sar/mmp` — part35 Phase 4: the REAL
   * `pharmaml.ml.sar` matched-molecular-pair / activity-cliff /
   * transformation-delta lanes over one dataset's activity table.
   * Pure-Python fragmentation over the toolkit molecular graph: no
   * RDKit needed. Engine validation errors arrive as typed 422s.
   */
  async sarMmp(options: SarMmpOptions): Promise<SarMmpResult> {
    const request: SarMmpRequestDto = {
      dataset_id: options.datasetId,
      smiles_column: options.smilesColumn,
      activity_column: options.activityColumn,
      min_shared: options.minShared ?? 0,
      min_delta: options.minDelta ?? 1.0,
      min_pairs: options.minPairs ?? 1,
    };
    const raw = (await api.post(
      "/api/v1/chemistry/sar/mmp",
      request,
    )) as unknown;
    return parseSarMmpResult(raw);
  },

  /**
   * `POST /api/v1/chemistry/sar/rgroups` — part35 Phase 4: R-group
   * decomposition over one dataset column against a marked core
   * (`pharmaml.ml.sar.rgroup_table`). The engine needs RDKit; its
   * typed refusal arrives as a 422 whose detail carries the engine's
   * own message (never an empty table that looks like success).
   */
  async sarRgroups(options: SarRgroupsOptions): Promise<SarRgroupResult> {
    const request: SarRgroupsRequestDto = {
      dataset_id: options.datasetId,
      smiles_column: options.smilesColumn,
      core: options.core,
      ...(options.activityColumn !== undefined && options.activityColumn !== null
        ? { activity_column: options.activityColumn }
        : {}),
    };
    const raw = (await api.post(
      "/api/v1/chemistry/sar/rgroups",
      request,
    )) as unknown;
    return parseSarRgroupResult(raw);
  },

  /**
   * `POST /api/v1/chemistry/scaffold-network` — part35 Phase 4: the
   * Bemis–Murcko scaffold network over one dataset's SMILES column
   * (`pharmaml.ml.scaffold_network`). The engine needs RDKit; its
   * typed refusal arrives as a 422 whose detail carries the engine's
   * own message (never an empty network that looks like success).
   */
  async scaffoldNetwork(
    options: ScaffoldNetworkOptions,
  ): Promise<ScaffoldNetworkResult> {
    const request: ScaffoldNetworkRequestDto = {
      dataset_id: options.datasetId,
      smiles_column: options.smilesColumn,
    };
    const raw = (await api.post(
      "/api/v1/chemistry/scaffold-network",
      request,
    )) as unknown;
    return parseScaffoldNetworkResult(raw);
  },

  /**
   * Compute the real all-vs-all Tanimoto matrix for a registered dataset.
   * The backend enforces a 64-row cap and returns matrix values, invalid rows,
   * thresholded unordered pairs, and summary statistics.
   */
  async similarityMatrix(options: SimilarityMatrixOptions): Promise<SimilarityMatrixResult> {
    const request: SimilarityMatrixRequestDto = {
      dataset_id: options.datasetId,
      smiles_column: options.smilesColumn,
      threshold: options.threshold ?? 0.7,
      fingerprint: options.fingerprint ?? "morgan",
      n_bits: options.nBits ?? 2048,
      radius: options.radius ?? 2,
    };
    const raw = (await api.post("/api/v1/chemistry/similarity/matrix", request)) as unknown;
    return parseSimilarityMatrixResult(raw);
  },

  /**
   * `POST /api/v1/chemistry/similarity/scan` — part35 Phase 4: the
   * Tanimoto similarity scan / chunked campaign over
   * `pharmaml.chem.similarity`. Query SMILES are scanned against an
   * explicit target list or one dataset's SMILES column. The engine
   * needs RDKit; its typed refusal arrives as a 422 whose detail
   * carries the engine's own message (never an empty result).
   */
  async similarityScan(
    options: SimilarityScanOptions,
  ): Promise<SimilarityScanResult> {
    const targetDatasetId = options.targetDatasetId ?? null;
    const targetSmilesColumn = options.targetSmilesColumn ?? null;
    const common = {
      reference_smiles: [...options.referenceSmiles],
      threshold: options.threshold ?? 0.9,
      fingerprint: options.fingerprint ?? "rdkit",
      n_bits: options.nBits ?? 2048,
      radius: options.radius ?? 2,
      mode: options.mode ?? "scan",
    };
    const request: SimilarityScanRequestDto =
      targetDatasetId !== null && targetSmilesColumn !== null
        ? {
            ...common,
            target_dataset_id: targetDatasetId,
            target_smiles_column: targetSmilesColumn,
          }
        : { ...common, target_smiles: [...(options.targetSmiles ?? [])] };
    const raw = (await api.post(
      "/api/v1/chemistry/similarity/scan",
      request,
    )) as unknown;
    return parseSimilarityScanResult(raw);
  },

  /**
   * Queue the bounded legacy Image Lab Tanimoto throughput benchmark.
   * The backend reserves peak matrix memory through the ComputeScheduler;
   * the returned job result contains metrics only, never the matrix.
   */
  async similarityBenchmark(options: {
    readonly nMolecules: number;
    readonly seed?: number;
  }): Promise<SimilarityBenchmarkSubmission> {
    const request: SimilarityBenchmarkRequestDto = {
      n_molecules: options.nMolecules,
      seed: options.seed ?? 42,
    };
    const raw = (await api.post<Record<string, unknown>>(
      "/api/v1/chemistry/similarity/benchmark",
      request,
    )) as Record<string, unknown>;
    if (raw["mode"] !== "job") {
      throw new Error("similarity benchmark: expected a managed job response");
    }
    const memory = raw["estimated_peak_matrix_bytes"];
    if (typeof memory !== "number" || !Number.isFinite(memory) || memory < 0) {
      throw new Error("similarity benchmark: invalid peak-memory estimate");
    }
    return {
      job: parseJobView(raw["job"], "similarity benchmark submission"),
      estimatedPeakMatrixBytes: memory,
      cancellationNote:
        typeof raw["cancellation_note"] === "string"
          ? raw["cancellation_note"]
          : "Cancellation is cooperative at NumPy kernel boundaries.",
    };
  },
};

// -- validation helpers (§8.1) ------------------------------------------

function expectObject(raw: unknown, what: string): Record<string, unknown> {
  if (typeof raw !== "object" || raw === null) {
    throw new Error(`${what}: expected an object`);
  }
  return raw as Record<string, unknown>;
}

/** Narrow an untrusted reject list to the row/input/reason view. */
function parseRejectedRows(
  raw: unknown,
  what: string,
): StandardizeRejectedRow[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw
    .map((entry) => {
      const obj = expectObject(entry, `${what} rejected row`);
      const row = obj["row"];
      const input = obj["input"];
      const reason = obj["reason"];
      if (
        typeof row !== "number" ||
        typeof input !== "string" ||
        typeof reason !== "string"
      ) {
        return null;
      }
      return { row, input, reason } as StandardizeRejectedRow;
    })
    .filter((entry): entry is StandardizeRejectedRow => entry !== null);
}

/** Narrow an untrusted payload to the descriptor frame view. */
export function parseDescriptorFrame(
  raw: unknown,
  what: string,
): DescriptorFrame {
  const r = expectObject(raw, what);
  const shape = r["shape"];
  const columns = r["columns"];
  const rows = r["rows"];
  return {
    shape: Array.isArray(shape)
      ? ([shape[0] ?? 0, shape[1] ?? 0] as [number, number])
      : [0, 0],
    columns: Array.isArray(columns) ? (columns as string[]) : [],
    rows: Array.isArray(rows)
      ? (rows as unknown[]).map((row) =>
          Array.isArray(row) ? (row as readonly unknown[]) : [],
        )
      : [],
    index: Array.isArray(r["index"]) ? (r["index"] as string[]) : [],
    rejected: parseRejectedRows(r["rejected"], what),
  };
}

/** Narrow an untrusted payload to the fingerprint matrix view. */
export function parseFingerprintMatrix(
  raw: unknown,
  what: string,
): FingerprintMatrix {
  const r = expectObject(raw, what);
  const shape = r["shape"];
  const matrix = r["matrix"];
  const invalid = r["invalid_indices"];
  return {
    shape: Array.isArray(shape)
      ? ([shape[0] ?? 0, shape[1] ?? 0] as [number, number])
      : [0, 0],
    dtype: typeof r["dtype"] === "string" ? r["dtype"] : "",
    invalid_indices: Array.isArray(invalid) ? (invalid as number[]) : [],
    rejected: parseRejectedRows(r["rejected"], what),
    matrix: Array.isArray(matrix)
      ? (matrix as unknown[]).map((row) =>
          Array.isArray(row) ? (row as readonly number[]) : [],
        )
      : [],
  };
}

/**
 * Narrow an untrusted standardize answer to the report view (the sync
 * payload carries the report at the top level; a job's fetched result
 * carries the same fields minus `mode`).
 */
export function parseStandardizeReport(
  raw: unknown,
  what: string,
): StandardizeReport {
  const r = expectObject(raw, what);
  const counts = expectObject(r["counts"], `${what}: counts`);
  const dataset = expectObject(r["dataset"], `${what}: dataset`);
  const shape = dataset["shape"];
  const ops = Array.isArray(r["ops"])
    ? (r["ops"] as unknown[]).filter(
        (op): op is StandardizeOp =>
          typeof op === "string" &&
          (STANDARDIZE_OP_LITERALS as readonly string[]).includes(op),
      )
    : [];
  const rejected = Array.isArray(r["rejected"])
    ? (r["rejected"] as unknown[]).map((entry) => {
        const row = expectObject(entry, `${what}: rejected row`);
        return {
          row: typeof row["row"] === "number" ? row["row"] : -1,
          input: typeof row["input"] === "string" ? row["input"] : "",
          reason: typeof row["reason"] === "string" ? row["reason"] : "",
        };
      })
    : [];
  return {
    source_dataset_id:
      typeof r["source_dataset_id"] === "string" ? r["source_dataset_id"] : "",
    column: typeof r["column"] === "string" ? r["column"] : "",
    ops,
    counts: {
      n_rows: typeof counts["n_rows"] === "number" ? counts["n_rows"] : 0,
      changed: typeof counts["changed"] === "number" ? counts["changed"] : 0,
      unchanged:
        typeof counts["unchanged"] === "number" ? counts["unchanged"] : 0,
      rejected:
        typeof counts["rejected"] === "number" ? counts["rejected"] : 0,
    },
    rejected,
    provenance:
      typeof r["provenance"] === "object" && r["provenance"] !== null
        ? (r["provenance"] as Readonly<Record<string, unknown>>)
        : {},
    dataset: {
      dataset_id:
        typeof dataset["dataset_id"] === "string"
          ? dataset["dataset_id"]
          : "",
      name: typeof dataset["name"] === "string" ? dataset["name"] : "",
      shape: Array.isArray(shape)
        ? ([shape[0] ?? 0, shape[1] ?? 0] as [number, number])
        : [0, 0],
      columns: Array.isArray(dataset["columns"])
        ? (dataset["columns"] as string[])
        : [],
    },
  };
}

/**
 * Narrow an untrusted frames-register answer to the report view (the
 * sync payload carries the report at the top level; a job's fetched
 * result carries the same fields minus `mode`).
 */
export function parseFramesRegisterReport(
  raw: unknown,
  what: string,
): FramesRegisterReport {
  const r = expectObject(raw, what);
  const counts = expectObject(r["counts"], `${what}: counts`);
  const dataset = expectObject(r["dataset"], `${what}: dataset`);
  const shape = dataset["shape"];
  const featurization = r["featurization"];
  const rejected = Array.isArray(r["rejected"])
    ? (r["rejected"] as unknown[]).map((entry) => {
        const row = expectObject(entry, `${what}: rejected row`);
        return {
          row: typeof row["row"] === "number" ? row["row"] : -1,
          input: typeof row["input"] === "string" ? row["input"] : "",
          reason: typeof row["reason"] === "string" ? row["reason"] : "",
        };
      })
    : [];
  return {
    source_dataset_id:
      typeof r["source_dataset_id"] === "string" ? r["source_dataset_id"] : "",
    column: typeof r["column"] === "string" ? r["column"] : "",
    featurization:
      featurization === "fingerprints" ? "fingerprints" : "descriptors",
    counts: {
      n_rows: typeof counts["n_rows"] === "number" ? counts["n_rows"] : 0,
      kept: typeof counts["kept"] === "number" ? counts["kept"] : 0,
      rejected:
        typeof counts["rejected"] === "number" ? counts["rejected"] : 0,
      features_appended:
        typeof counts["features_appended"] === "number"
          ? counts["features_appended"]
          : 0,
    },
    rejected,
    provenance:
      typeof r["provenance"] === "object" && r["provenance"] !== null
        ? (r["provenance"] as Readonly<Record<string, unknown>>)
        : {},
    dataset: {
      dataset_id:
        typeof dataset["dataset_id"] === "string"
          ? dataset["dataset_id"]
          : "",
      name: typeof dataset["name"] === "string" ? dataset["name"] : "",
      shape: Array.isArray(shape)
        ? ([shape[0] ?? 0, shape[1] ?? 0] as [number, number])
        : [0, 0],
      columns: Array.isArray(dataset["columns"])
        ? (dataset["columns"] as string[])
        : [],
    },
  };
}

/**
 * Narrow an untrusted feature-frames-register answer to the report
 * view (R433 — the playground-parity lane; the sync payload carries
 * the report at the top level, a job's fetched result the same
 * fields minus `mode`).
 */
export function parseFeatureFrameReport(
  raw: unknown,
  what: string,
): FeatureFrameReport {
  const r = expectObject(raw, what);
  const counts = expectObject(r["counts"], `${what}: counts`);
  const dataset = expectObject(r["dataset"], `${what}: dataset`);
  const shape = dataset["shape"];
  const familiesColumnsRaw = expectObject(
    r["families_columns"],
    `${what}: families_columns`,
  );
  const familiesColumns: Record<string, number> = {};
  for (const [family, columns] of Object.entries(familiesColumnsRaw)) {
    if (typeof columns === "number") {
      familiesColumns[family] = columns;
    }
  }
  const familiesFailuresRaw = r["families_failures"];
  const familiesFailures: Record<string, number> = {};
  if (typeof familiesFailuresRaw === "object" && familiesFailuresRaw !== null) {
    for (const [family, failures] of Object.entries(
      familiesFailuresRaw as Record<string, unknown>,
    )) {
      if (typeof failures === "number") {
        familiesFailures[family] = failures;
      }
    }
  }
  const rejected = parseRejectedRows(r["rejected"], `${what}: rejected`);
  return {
    source_dataset_id:
      typeof r["source_dataset_id"] === "string" ? r["source_dataset_id"] : "",
    column: typeof r["column"] === "string" ? r["column"] : "",
    families: Array.isArray(r["families"])
      ? (r["families"] as string[]).filter(
          (family): family is string => typeof family === "string",
        )
      : [],
    familiesColumns,
    familiesFailures,
    counts: {
      n_rows: typeof counts["n_rows"] === "number" ? counts["n_rows"] : 0,
      n_kept: typeof counts["n_kept"] === "number" ? counts["n_kept"] : 0,
      n_rejected:
        typeof counts["n_rejected"] === "number" ? counts["n_rejected"] : 0,
      n_features:
        typeof counts["n_features"] === "number" ? counts["n_features"] : 0,
    },
    rejected,
    dataset: {
      dataset_id:
        typeof dataset["dataset_id"] === "string"
          ? dataset["dataset_id"]
          : "",
      name: typeof dataset["name"] === "string" ? dataset["name"] : "",
      shape: Array.isArray(shape)
        ? ([shape[0] ?? 0, shape[1] ?? 0] as [number, number])
        : [0, 0],
      columns: Array.isArray(dataset["columns"])
        ? (dataset["columns"] as string[])
        : [],
    },
  };
}

// ---------------------------------------------------------------------------
// part25 Phase 3 items 18/20 — the descriptor catalog + pre-run estimate.
// ---------------------------------------------------------------------------

/** One catalog entry (the stable-ID selection contract). */
export type CatalogControlValue = number | boolean;

export interface CatalogApplySelection {
  /** Matches the generated OpenAPI additional-properties object schema. */
  readonly [key: string]: unknown;
  readonly id: string;
  readonly params: Readonly<Record<string, CatalogControlValue>>;
}

export interface CatalogEntryView {
  readonly id: string;
  readonly kind: "descriptor" | "fingerprint";
  readonly family: string;
  readonly label: string;
  readonly description: string;
  readonly unit: string | null;
  readonly cost: "cheap" | "moderate" | "expensive";
  readonly missing_behavior: string;
  readonly controls: Readonly<Record<string, unknown>>;
  /** Backend-owned mapping to pharmaml.chem.features.FEATURE_FAMILIES. */
  readonly engine_family: string | null;
  /** Existing registration route that can compute this stable ID. */
  readonly apply_route: "descriptors" | "frames" | "feature-frames" | null;
  /** Quick DS-3 fingerprint engine kind, when apply_route is "frames". */
  readonly compute_kind: "morgan" | "rdkit" | "atom_pair" | "avalon" | null;
}

export interface SelectedCatalogEntry extends CatalogEntryView {
  readonly params: Readonly<Record<string, CatalogControlValue>>;
}

/** `GET /api/v1/chemistry/descriptor-catalog`'s answer. */
export interface CatalogResponse {
  readonly total: number;
  readonly entries: readonly CatalogEntryView[];
}

function parseCatalogEntry(raw: unknown): CatalogEntryView {
  const record = raw as Record<string, unknown>;
  return {
    id: String(record["id"]),
    kind: record["kind"] === "fingerprint" ? "fingerprint" : "descriptor",
    family: String(record["family"]),
    label: String(record["label"]),
    description: String(record["description"]),
    unit: record["unit"] === null ? null : String(record["unit"]),
    cost:
      record["cost"] === "cheap" || record["cost"] === "expensive"
        ? record["cost"]
        : "moderate",
    missing_behavior: String(record["missing_behavior"]),
    controls: (record["controls"] as Record<string, unknown>) ?? {},
    engine_family:
      typeof record["engine_family"] === "string"
        ? record["engine_family"]
        : null,
    apply_route:
      record["apply_route"] === "descriptors" ||
      record["apply_route"] === "frames" ||
      record["apply_route"] === "feature-frames"
        ? record["apply_route"]
        : null,
    compute_kind:
      record["compute_kind"] === "morgan" ||
      record["compute_kind"] === "rdkit" ||
      record["compute_kind"] === "atom_pair" ||
      record["compute_kind"] === "avalon"
        ? record["compute_kind"]
        : null,
  };
}

function parseCatalog(raw: unknown): CatalogResponse {
  const record = raw as Record<string, unknown>;
  const entries = Array.isArray(record["entries"])
    ? record["entries"].map(parseCatalogEntry)
    : [];
  return { total: Number(record["total"] ?? entries.length), entries };
}

/** `POST /api/v1/chemistry/descriptor-estimate`'s answer. */
export interface EstimateResponse {
  readonly columns: number;
  readonly n_rows: number;
  readonly estimated_bytes: number;
  readonly note: string;
}

/** The catalog + estimate lane (part25 Phase 3). */
export const catalogApi = {
  async search(params: {
    family?: string;
    kind?: string;
    q?: string;
  }): Promise<CatalogResponse> {
    const query = new URLSearchParams();
    if (params.family) query.set("family", params.family);
    if (params.kind) query.set("kind", params.kind);
    if (params.q) query.set("q", params.q);
    const suffix = query.toString() ? `?${query.toString()}` : "";
    return parseCatalog(
      await api.get(`/api/v1/chemistry/descriptor-catalog${suffix}`),
    );
  },

  async estimate(
    selection: readonly (string | CatalogApplySelection)[],
    nRows: number,
  ): Promise<EstimateResponse> {
    const raw = (await api.post("/api/v1/chemistry/descriptor-estimate", {
      selection: [...selection],
      n_rows: nRows,
    })) as Record<string, unknown>;
    return {
      columns: Number(raw["columns"]),
      n_rows: Number(raw["n_rows"]),
      estimated_bytes: Number(raw["estimated_bytes"]),
      note: String(raw["note"] ?? ""),
    };
  },
};

/** One scored row of the SA batch (mirrors pharmaml.chem.sa_scoring.SAScoreResult). */
export interface SAScoreRow {
  smiles: string;
  score: number | null;
  valid: boolean;
  error: string | null;
  canonicalSmiles: string | null;
  method: string;
  direction: string;
}

/** The fragment database's live resolution (part25 Phase 4 provenance). */
export interface SAScoreDatabase {
  path: string;
  source: "rdkit-wheel" | "env-override" | string;
  size_bytes: number;
  sha256: string;
  verified: boolean;
  matched_pin: string | null;
}

export interface SAScoreResponse {
  results: SAScoreRow[];
  n_total: number;
  n_scored: number;
  n_invalid: number;
  filter: {
    min_sa: number | null;
    max_sa: number | null;
    active: boolean;
    kept_indices: number[];
    rejected_indices: number[];
  };
  statistics: Record<string, number> | null;
  method: string;
  direction: string;
  limitations: string;
  provenance: {
    file: string;
    path: string;
    upstream: string;
    license: string;
    known_sha256: string[];
    located: SAScoreDatabase | null;
  };
  elapsed_seconds: number;
}

/**
 * part25 Phase 4 -- Synthetic Accessibility scoring over the official
 * RDKit Contrib SA_Score database.  The backend refuses to score when the
 * database is missing or fails its SHA-256 pin (a typed 422, never a
 * degraded estimate), so a resolved response always carries
 * `provenance.located.verified === true`.
 */
export const saScoreApi = {
  async score(
    smiles: readonly string[],
    bounds?: { minSa?: number; maxSa?: number },
  ): Promise<SAScoreResponse> {
    const request: SAScoreRequestDto = {
      smiles: [...smiles],
      ...(bounds?.minSa !== undefined ? { min_sa: bounds.minSa } : {}),
      ...(bounds?.maxSa !== undefined ? { max_sa: bounds.maxSa } : {}),
    };
    const raw = (await api.post("/api/v1/chemistry/sa-score", request)) as Record<
      string,
      unknown
    >;
    return raw as unknown as SAScoreResponse;
  },
};

/** Parse the estimate answer (part27 Phase 9) — the same §8.1
 *  untrusted-answer discipline as every other chemistry payload: the
 *  server's own contract is trusted only through the typed narrow. */
export function parseFeatureFrameEstimate(
  raw: unknown,
): FeatureFrameEstimate {
  const what = "feature-frames/estimate";
  const r = expectObject(raw, what);
  const familiesRaw = expectObject(r["families"], `${what}: families`);
  const families: Record<string, FeatureFrameFamilyEstimate> = {};
  for (const [family, entry] of Object.entries(familiesRaw)) {
    const e = expectObject(entry, `${what}: family ${family}`);
    families[family] = {
      width: typeof e["width"] === "number" ? e["width"] : 0,
      columnsPrefix:
        typeof e["columns_prefix"] === "string" ? e["columns_prefix"] : "",
      controls: Array.isArray(e["controls"])
        ? (e["controls"] as unknown[]).filter(
            (control): control is string => typeof control === "string",
          )
        : [],
      cost: typeof e["cost"] === "string" ? e["cost"] : "linear",
    };
  }
  return {
    families,
    columns: typeof r["columns"] === "number" ? r["columns"] : 0,
    nRows: typeof r["n_rows"] === "number" ? r["n_rows"] : 0,
    itemsizeBytes:
      typeof r["itemsize_bytes"] === "number" ? r["itemsize_bytes"] : 0,
    estimatedBytes:
      typeof r["estimated_bytes"] === "number" ? r["estimated_bytes"] : 0,
    note: typeof r["note"] === "string" ? r["note"] : "",
  };
}

/** `POST /api/v1/chemistry/sar/mmp` options (part35 Phase 4). */
export interface SarMmpOptions {
  readonly datasetId: string;
  readonly smilesColumn: string;
  readonly activityColumn: string;
  readonly minShared?: number;
  readonly minDelta?: number;
  readonly minPairs?: number;
}

/** `POST /api/v1/chemistry/sar/rgroups` options (part35 Phase 4). */
export interface SarRgroupsOptions {
  readonly datasetId: string;
  readonly smilesColumn: string;
  readonly core: string;
  readonly activityColumn?: string | null;
}

/** One matched molecular pair (the engine's MatchedPair row). */
export interface SarMatchedPairRow {
  readonly context: string;
  readonly leftSub: string;
  readonly rightSub: string;
  readonly leftSmiles: string;
  readonly rightSmiles: string;
  readonly leftActivity: number;
  readonly rightActivity: number;
  readonly delta: number;
}

/** One aggregated substituent-swap transformation (mmp_deltas row). */
export interface SarDeltaRow {
  readonly context: string;
  readonly leftSub: string;
  readonly rightSub: string;
  readonly nPairs: number;
  readonly meanDelta: number;
  readonly stdDelta: number;
  readonly meanActivity: number;
}

/** `POST /api/v1/chemistry/sar/mmp` answer (part35 Phase 4). */
export interface SarMmpResult {
  readonly datasetId: string;
  readonly smilesColumn: string;
  readonly activityColumn: string;
  readonly settings: {
    readonly minShared: number;
    readonly minDelta: number;
    readonly minPairs: number;
  };
  readonly counts: {
    readonly nRows: number;
    readonly nPairs: number;
    readonly nCliffs: number;
    readonly nTransformations: number;
  };
  readonly pairs: readonly SarMatchedPairRow[];
  readonly cliffs: readonly SarMatchedPairRow[];
  readonly deltas: readonly SarDeltaRow[];
  readonly summary: string;
  readonly engine: string;
}

/** `POST /api/v1/chemistry/sar/rgroups` answer (part35 Phase 4). */
export interface SarRgroupResult {
  readonly datasetId: string;
  readonly smilesColumn: string;
  readonly activityColumn: string | null;
  readonly core: string;
  readonly columns: readonly string[];
  readonly counts: {
    readonly nRows: number;
    readonly nValid: number;
  };
  readonly rows: readonly Readonly<Record<string, unknown>>[];
  readonly engine: string;
}

function asFiniteNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function parseSarPairRow(raw: unknown, what: string): SarMatchedPairRow {
  const r = expectObject(raw, what);
  return {
    context: typeof r["context"] === "string" ? r["context"] : "",
    leftSub: typeof r["left_sub"] === "string" ? r["left_sub"] : "",
    rightSub: typeof r["right_sub"] === "string" ? r["right_sub"] : "",
    leftSmiles: typeof r["left_smiles"] === "string" ? r["left_smiles"] : "",
    rightSmiles:
      typeof r["right_smiles"] === "string" ? r["right_smiles"] : "",
    leftActivity: asFiniteNumber(r["left_activity"]),
    rightActivity: asFiniteNumber(r["right_activity"]),
    delta: asFiniteNumber(r["delta"]),
  };
}

function parseSarDeltaRow(raw: unknown, what: string): SarDeltaRow {
  const r = expectObject(raw, what);
  return {
    context: typeof r["context"] === "string" ? r["context"] : "",
    leftSub: typeof r["left_sub"] === "string" ? r["left_sub"] : "",
    rightSub: typeof r["right_sub"] === "string" ? r["right_sub"] : "",
    nPairs: asFiniteNumber(r["n_pairs"]),
    meanDelta: asFiniteNumber(r["mean_delta"]),
    stdDelta: asFiniteNumber(r["std_delta"]),
    meanActivity: asFiniteNumber(r["mean_activity"]),
  };
}

/** Narrow an untrusted SAR MMP answer (part35 Phase 4). */
export function parseSarMmpResult(raw: unknown): SarMmpResult {
  const what = "chemistry/sar/mmp";
  const r = expectObject(raw, what);
  const settings = expectObject(r["settings"], `${what}: settings`);
  const counts = expectObject(r["counts"], `${what}: counts`);
  const list = (key: string): unknown[] =>
    Array.isArray(r[key]) ? (r[key] as unknown[]) : [];
  return {
    datasetId: typeof r["dataset_id"] === "string" ? r["dataset_id"] : "",
    smilesColumn:
      typeof r["smiles_column"] === "string" ? r["smiles_column"] : "",
    activityColumn:
      typeof r["activity_column"] === "string" ? r["activity_column"] : "",
    settings: {
      minShared: asFiniteNumber(settings["min_shared"]),
      minDelta: asFiniteNumber(settings["min_delta"]),
      minPairs: asFiniteNumber(settings["min_pairs"]),
    },
    counts: {
      nRows: asFiniteNumber(counts["n_rows"]),
      nPairs: asFiniteNumber(counts["n_pairs"]),
      nCliffs: asFiniteNumber(counts["n_cliffs"]),
      nTransformations: asFiniteNumber(counts["n_transformations"]),
    },
    pairs: list("pairs").map((row, i) =>
      parseSarPairRow(row, `${what}: pair ${i}`),
    ),
    cliffs: list("cliffs").map((row, i) =>
      parseSarPairRow(row, `${what}: cliff ${i}`),
    ),
    deltas: list("deltas").map((row, i) =>
      parseSarDeltaRow(row, `${what}: delta ${i}`),
    ),
    summary: typeof r["summary"] === "string" ? r["summary"] : "",
    engine: typeof r["engine"] === "string" ? r["engine"] : "",
  };
}

/** Narrow an untrusted SAR R-group answer (part35 Phase 4). */
export function parseSarRgroupResult(raw: unknown): SarRgroupResult {
  const what = "chemistry/sar/rgroups";
  const r = expectObject(raw, what);
  const counts = expectObject(r["counts"], `${what}: counts`);
  const rows = Array.isArray(r["rows"])
    ? (r["rows"] as unknown[]).map((row, i) =>
        expectObject(row, `${what}: row ${i}`),
      )
    : [];
  return {
    datasetId: typeof r["dataset_id"] === "string" ? r["dataset_id"] : "",
    smilesColumn:
      typeof r["smiles_column"] === "string" ? r["smiles_column"] : "",
    activityColumn:
      typeof r["activity_column"] === "string" ? r["activity_column"] : null,
    core: typeof r["core"] === "string" ? r["core"] : "",
    columns: Array.isArray(r["columns"])
      ? (r["columns"] as unknown[]).filter(
          (c): c is string => typeof c === "string",
        )
      : [],
    counts: {
      nRows: asFiniteNumber(counts["n_rows"]),
      nValid: asFiniteNumber(counts["n_valid"]),
    },
    rows,
    engine: typeof r["engine"] === "string" ? r["engine"] : "",
  };
}

/** `POST /api/v1/chemistry/scaffold-network` options (part35 Phase 4). */
export interface ScaffoldNetworkOptions {
  readonly datasetId: string;
  readonly smilesColumn: string;
}

/** One scaffold node row (node_id, tier, molecule count). */
export interface ScaffoldNetworkNode {
  readonly nodeId: string;
  readonly tier: string;
  readonly nMolecules: number;
}

/** One generic -> exact scaffold edge row. */
export interface ScaffoldNetworkEdge {
  readonly parent: string;
  readonly child: string;
  readonly nMolecules: number;
}

/** One invalid input row, reported verbatim. */
export interface ScaffoldInvalidRow {
  readonly row: number;
  readonly smiles: string;
  readonly reason: string;
}

/** The engine's bounded JSON-safe summary (pharmaml-scaffold-network/1). */
export interface ScaffoldNetworkSummary {
  readonly schema: string;
  readonly nInput: number;
  readonly nValid: number;
  readonly nAcyclic: number;
  readonly nInvalid: number;
  readonly nMurckoNodes: number;
  readonly nGenericNodes: number;
  readonly nEdges: number;
  readonly topScaffolds: readonly ScaffoldNetworkNode[];
  readonly topEdges: readonly ScaffoldNetworkEdge[];
  readonly invalidRows: readonly ScaffoldInvalidRow[];
  readonly note: string;
}

/** `POST /api/v1/chemistry/scaffold-network` answer (part35 Phase 4). */
export interface ScaffoldNetworkResult {
  readonly datasetId: string;
  readonly smilesColumn: string;
  readonly counts: {
    readonly nInput: number;
    readonly nValid: number;
    readonly nAcyclic: number;
    readonly nInvalid: number;
    readonly nMurckoNodes: number;
    readonly nGenericNodes: number;
    readonly nEdges: number;
  };
  readonly nodes: readonly ScaffoldNetworkNode[];
  readonly edges: readonly ScaffoldNetworkEdge[];
  readonly invalidRows: readonly ScaffoldInvalidRow[];
  readonly summary: ScaffoldNetworkSummary;
  readonly engine: string;
}

function parseScaffoldNode(raw: unknown, what: string): ScaffoldNetworkNode {
  const r = expectObject(raw, what);
  return {
    nodeId: typeof r["node_id"] === "string" ? r["node_id"] : "",
    tier: typeof r["tier"] === "string" ? r["tier"] : "",
    nMolecules: asFiniteNumber(r["n_molecules"]),
  };
}

function parseScaffoldEdge(raw: unknown, what: string): ScaffoldNetworkEdge {
  const r = expectObject(raw, what);
  return {
    parent: typeof r["parent"] === "string" ? r["parent"] : "",
    child: typeof r["child"] === "string" ? r["child"] : "",
    nMolecules: asFiniteNumber(r["n_molecules"]),
  };
}

function parseScaffoldInvalidRow(raw: unknown, what: string): ScaffoldInvalidRow {
  const r = expectObject(raw, what);
  return {
    row: asFiniteNumber(r["row"]),
    smiles: typeof r["smiles"] === "string" ? r["smiles"] : "",
    reason: typeof r["reason"] === "string" ? r["reason"] : "",
  };
}

/** Narrow an untrusted scaffold-network answer (part35 Phase 4). */
export function parseScaffoldNetworkResult(
  raw: unknown,
): ScaffoldNetworkResult {
  const what = "chemistry/scaffold-network";
  const r = expectObject(raw, what);
  const counts = expectObject(r["counts"], `${what}: counts`);
  const summaryRaw = expectObject(r["summary"], `${what}: summary`);
  const list = (source: Record<string, unknown>, key: string): unknown[] =>
    Array.isArray(source[key]) ? (source[key] as unknown[]) : [];
  const parseNodes = (source: Record<string, unknown>, key: string, label: string) =>
    list(source, key).map((row, i) => parseScaffoldNode(row, `${what}: ${label} ${i}`));
  const parseEdges = (source: Record<string, unknown>, key: string, label: string) =>
    list(source, key).map((row, i) => parseScaffoldEdge(row, `${what}: ${label} ${i}`));
  const parseInvalid = (source: Record<string, unknown>, key: string, label: string) =>
    list(source, key).map((row, i) =>
      parseScaffoldInvalidRow(row, `${what}: ${label} ${i}`),
    );
  return {
    datasetId: typeof r["dataset_id"] === "string" ? r["dataset_id"] : "",
    smilesColumn:
      typeof r["smiles_column"] === "string" ? r["smiles_column"] : "",
    counts: {
      nInput: asFiniteNumber(counts["n_input"]),
      nValid: asFiniteNumber(counts["n_valid"]),
      nAcyclic: asFiniteNumber(counts["n_acyclic"]),
      nInvalid: asFiniteNumber(counts["n_invalid"]),
      nMurckoNodes: asFiniteNumber(counts["n_murcko_nodes"]),
      nGenericNodes: asFiniteNumber(counts["n_generic_nodes"]),
      nEdges: asFiniteNumber(counts["n_edges"]),
    },
    nodes: parseNodes(r, "nodes", "node"),
    edges: parseEdges(r, "edges", "edge"),
    invalidRows: parseInvalid(r, "invalid_rows", "invalid row"),
    summary: {
      schema: typeof summaryRaw["schema"] === "string" ? summaryRaw["schema"] : "",
      nInput: asFiniteNumber(summaryRaw["n_input"]),
      nValid: asFiniteNumber(summaryRaw["n_valid"]),
      nAcyclic: asFiniteNumber(summaryRaw["n_acyclic"]),
      nInvalid: asFiniteNumber(summaryRaw["n_invalid"]),
      nMurckoNodes: asFiniteNumber(summaryRaw["n_murcko_nodes"]),
      nGenericNodes: asFiniteNumber(summaryRaw["n_generic_nodes"]),
      nEdges: asFiniteNumber(summaryRaw["n_edges"]),
      topScaffolds: parseNodes(summaryRaw, "top_scaffolds", "top scaffold"),
      topEdges: parseEdges(summaryRaw, "top_edges", "top edge"),
      invalidRows: parseInvalid(summaryRaw, "invalid_rows", "summary invalid row"),
      note: typeof summaryRaw["note"] === "string" ? summaryRaw["note"] : "",
    },
    engine: typeof r["engine"] === "string" ? r["engine"] : "",
  };
}

/** Options for the bounded dataset-wide Tanimoto matrix route. */
export interface SimilarityMatrixOptions {
  readonly datasetId: string;
  readonly smilesColumn: string;
  readonly threshold?: number;
  readonly fingerprint?: "rdkit" | "morgan";
  readonly nBits?: number;
  readonly radius?: number;
}
export interface SimilarityMatrixPairRow {
  readonly rowAIndex: number;
  readonly rowBIndex: number;
  readonly smilesA: string;
  readonly smilesB: string;
  readonly similarity: number;
}
export interface SimilarityMatrixInvalidRow {
  readonly rowIndex: number;
  readonly input: string;
  readonly reason: string;
}
export interface SimilarityMatrixResult {
  readonly datasetId: string;
  readonly smilesColumn: string;
  readonly settings: { readonly threshold: number; readonly fingerprint: "rdkit" | "morgan"; readonly nBits: number; readonly radius: number };
  readonly counts: { readonly nInputRows: number; readonly nValidMolecules: number; readonly nInvalidRows: number; readonly nPairs: number };
  readonly sourceRowIndices: readonly number[];
  readonly smiles: readonly string[];
  readonly matrix: readonly (readonly number[])[];
  readonly pairs: readonly SimilarityMatrixPairRow[];
  readonly invalidRows: readonly SimilarityMatrixInvalidRow[];
  readonly stats: { readonly min: number; readonly mean: number; readonly max: number };
  readonly engine: string;
}

/** `POST /api/v1/chemistry/similarity/scan` options (part35 Phase 4). */
export interface SimilarityScanOptions {
  readonly referenceSmiles: readonly string[];
  readonly targetSmiles?: readonly string[];
  readonly targetDatasetId?: string | null;
  readonly targetSmilesColumn?: string | null;
  readonly threshold?: number;
  readonly fingerprint?: "rdkit" | "morgan";
  readonly nBits?: number;
  readonly radius?: number;
  readonly mode?: "scan" | "campaign";
}

/** One similar pair row (reference, target, positional indices, score). */
export interface SimilarityPairRow {
  readonly reference: string;
  readonly target: string;
  readonly referenceIndex: number;
  readonly targetIndex: number;
  readonly similarity: number;
}

/** `POST /api/v1/chemistry/similarity/scan` answer (part35 Phase 4). */
export interface SimilarityScanResult {
  readonly mode: string;
  readonly targetKind: string;
  readonly datasetId: string | null;
  readonly smilesColumn: string | null;
  readonly settings: {
    readonly threshold: number;
    readonly fingerprint: string;
    readonly nBits: number;
    readonly radius: number;
  };
  readonly counts: {
    readonly nReference: number;
    readonly nTarget: number;
    readonly nPairs: number;
  };
  readonly pairs: readonly SimilarityPairRow[];
  readonly engine: string;
}

export interface SimilarityBenchmarkSubmission {
  readonly job: JobView;
  readonly estimatedPeakMatrixBytes: number;
  readonly cancellationNote: string;
}

/** The compact metrics returned by the managed legacy Image Lab benchmark. */
export interface SimilarityBenchmarkResult {
  readonly nMolecules: number;
  readonly nBits: number;
  readonly density: number;
  readonly seed: number;
  readonly nPairs: number;
  readonly elapsedSeconds: number;
  readonly pairsPerSecond: number | null;
  readonly millionPairsPerSecond: number | null;
  readonly matrixShape: readonly [number, number];
  readonly matrixDtype: string;
  readonly diagonalAllOnes: boolean;
  readonly diagonalMinimum: number;
  readonly diagonalMaximum: number;
  readonly offDiagonalMean: number;
  readonly engine: string;
  readonly timingNote: string;
}

/** Narrow an untrusted similarity-scan answer (part35 Phase 4). */
export function parseSimilarityMatrixResult(raw: unknown): SimilarityMatrixResult {
  const what = "chemistry/similarity/matrix";
  const r = expectObject(raw, what);
  const number = (value: unknown, field: string): number => {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new Error(what + ": invalid numeric field " + field);
    }
    return value;
  };
  const settings = expectObject(r["settings"], what + ": settings");
  const counts = expectObject(r["counts"], what + ": counts");
  const nInputRows = number(counts["n_input_rows"], "counts.n_input_rows");
  const nValidMolecules = number(counts["n_valid_molecules"], "counts.n_valid_molecules");
  const nInvalidRows = number(counts["n_invalid_rows"], "counts.n_invalid_rows");
  const nPairs = number(counts["n_pairs"], "counts.n_pairs");
  if (!Number.isInteger(nInputRows) || nInputRows < 2 || nInputRows > 64 ||
      !Number.isInteger(nValidMolecules) || nValidMolecules < 2 || nValidMolecules > nInputRows ||
      !Number.isInteger(nInvalidRows) || nInvalidRows !== nInputRows - nValidMolecules ||
      !Number.isInteger(nPairs) || nPairs < 0 || nPairs > (nValidMolecules * (nValidMolecules - 1)) / 2) {
    throw new Error(what + ": invalid matrix workload counts");
  }

  const sourceRaw = r["source_row_indices"];
  const smilesRaw = r["smiles"];
  const matrixRaw = r["matrix"];
  if (!Array.isArray(sourceRaw) || sourceRaw.length !== nValidMolecules ||
      !Array.isArray(smilesRaw) || smilesRaw.length !== nValidMolecules ||
      !Array.isArray(matrixRaw) || matrixRaw.length !== nValidMolecules) {
    throw new Error(what + ": matrix labels or dimensions do not match the valid molecule count");
  }
  const sourceRowIndices = sourceRaw.map((value, index) => {
    const rowIndex = number(value, "source_row_indices[" + index + "]");
    if (!Number.isInteger(rowIndex) || rowIndex < 0 || rowIndex >= nInputRows) {
      throw new Error(what + ": invalid source row index at " + index);
    }
    return rowIndex;
  });
  if (new Set(sourceRowIndices).size !== sourceRowIndices.length) {
    throw new Error(what + ": source row indices must be unique");
  }
  const smiles = smilesRaw.map((value, index) => {
    if (typeof value !== "string") throw new Error(what + ": invalid SMILES label at " + index);
    return value;
  });
  const matrix = matrixRaw.map((rawRow, rowIndex) => {
    if (!Array.isArray(rawRow) || rawRow.length !== nValidMolecules) {
      throw new Error(what + ": matrix row " + rowIndex + " is not square");
    }
    return rawRow.map((value, columnIndex) => {
      const similarity = number(value, "matrix[" + rowIndex + "][" + columnIndex + "]");
      if (similarity < 0 || similarity > 1) {
        throw new Error(what + ": similarity outside [0, 1] at [" + rowIndex + ", " + columnIndex + "]");
      }
      if (rowIndex === columnIndex && Math.abs(similarity - 1) > 1e-8) {
        throw new Error(what + ": matrix diagonal must equal 1");
      }
      return similarity;
    });
  });
  for (let row = 0; row < nValidMolecules; row += 1) {
    for (let column = row + 1; column < nValidMolecules; column += 1) {
      const upper = matrix[row]?.[column];
      const lower = matrix[column]?.[row];
      if (upper === undefined || lower === undefined || Math.abs(upper - lower) > 1e-8) {
        throw new Error(what + ": matrix must be symmetric");
      }
    }
  }

  const fingerprint = settings["fingerprint"];
  const threshold = number(settings["threshold"], "settings.threshold");
  const nBits = number(settings["n_bits"], "settings.n_bits");
  const radius = number(settings["radius"], "settings.radius");
  if ((fingerprint !== "rdkit" && fingerprint !== "morgan") || threshold < 0 || threshold > 1 ||
      !Number.isInteger(nBits) || nBits <= 32 || nBits > 16384 ||
      !Number.isInteger(radius) || radius < 0 || radius > 6 ||
      typeof r["dataset_id"] !== "string" || typeof r["smiles_column"] !== "string" ||
      typeof r["engine"] !== "string") {
    throw new Error(what + ": invalid request settings or result identity");
  }

  const pairsRaw = r["pairs"];
  if (!Array.isArray(pairsRaw) || pairsRaw.length !== nPairs) {
    throw new Error(what + ": pair count does not match the reported count");
  }
  const indexToMatrix = new Map<number, number>(sourceRowIndices.map((sourceIndex, matrixIndex) => [sourceIndex, matrixIndex] as const));
  const pairKeys = new Set<string>();
  const pairs = pairsRaw.map((rawPair, index) => {
    const pair = expectObject(rawPair, what + ": pair " + index);
    const rowAIndex = number(pair["row_a_index"], "pairs[" + index + "].row_a_index");
    const rowBIndex = number(pair["row_b_index"], "pairs[" + index + "].row_b_index");
    const similarity = number(pair["similarity"], "pairs[" + index + "].similarity");
    const matrixA = indexToMatrix.get(rowAIndex);
    const matrixB = indexToMatrix.get(rowBIndex);
    if (!Number.isInteger(rowAIndex) || !Number.isInteger(rowBIndex) ||
        matrixA === undefined || matrixB === undefined || rowAIndex >= rowBIndex ||
        similarity < threshold || similarity > 1 ||
        matrix[matrixA]?.[matrixB] === undefined ||
        Math.abs((matrix[matrixA]?.[matrixB] ?? -1) - similarity) > 1e-8 ||
        pair["smiles_a"] !== smiles[matrixA] || pair["smiles_b"] !== smiles[matrixB]) {
      throw new Error(what + ": invalid pair at " + index);
    }
    const key = rowAIndex + ":" + rowBIndex;
    if (pairKeys.has(key)) throw new Error(what + ": duplicate unordered pair at " + index);
    pairKeys.add(key);
    return { rowAIndex, rowBIndex, smilesA: pair["smiles_a"] as string, smilesB: pair["smiles_b"] as string, similarity };
  });

  const invalidRaw = r["invalid_rows"];
  if (!Array.isArray(invalidRaw) || invalidRaw.length !== nInvalidRows) {
    throw new Error(what + ": invalid-row count does not match the reported count");
  }
  const invalidIndices = new Set<number>();
  const invalidRows = invalidRaw.map((rawRow, index) => {
    const row = expectObject(rawRow, what + ": invalid row " + index);
    const rowIndex = number(row["row_index"], "invalid_rows[" + index + "].row_index");
    if (!Number.isInteger(rowIndex) || rowIndex < 0 || rowIndex >= nInputRows ||
        sourceRowIndices.includes(rowIndex) || invalidIndices.has(rowIndex) ||
        typeof row["reason"] !== "string") {
      throw new Error(what + ": malformed invalid row at " + index);
    }
    invalidIndices.add(rowIndex);
    return { rowIndex, input: typeof row["input"] === "string" ? row["input"] : String(row["input"] ?? ""), reason: row["reason"] as string };
  });
  if (sourceRowIndices.length + invalidIndices.size !== nInputRows) {
    throw new Error(what + ": valid and invalid rows do not cover the source dataset");
  }

  const stats = expectObject(r["stats"], what + ": stats");
  const min = number(stats["min"], "stats.min");
  const mean = number(stats["mean"], "stats.mean");
  const max = number(stats["max"], "stats.max");
  if (min < 0 || min > mean || mean > max || max > 1) {
    throw new Error(what + ": invalid off-diagonal summary statistics");
  }
  return {
    datasetId: r["dataset_id"], smilesColumn: r["smiles_column"],
    settings: { threshold, fingerprint, nBits, radius },
    counts: { nInputRows, nValidMolecules, nInvalidRows, nPairs },
    sourceRowIndices, smiles, matrix, pairs, invalidRows, stats: { min, mean, max }, engine: r["engine"],
  };
}

export function parseSimilarityBenchmarkResult(
  raw: unknown,
): SimilarityBenchmarkResult {
  const what = "chemistry/similarity/benchmark";
  const r = expectObject(raw, what);
  const nMolecules = asFiniteNumber(r["n_molecules"]);
  const nBits = asFiniteNumber(r["n_bits"]);
  const nPairs = asFiniteNumber(r["n_pairs"]);
  const matrixShape = r["matrix_shape"];
  if (
    !Number.isInteger(nMolecules) ||
    nMolecules < 64 ||
    nMolecules > 4096 ||
    !Number.isInteger(nBits) ||
    nBits !== 2048 ||
    !Number.isInteger(nPairs) ||
    !Array.isArray(matrixShape) ||
    matrixShape.length !== 2 ||
    matrixShape[0] !== nMolecules ||
    matrixShape[1] !== nMolecules
  ) {
    throw new Error(`${what}: invalid matrix shape or workload counts`);
  }
  const nullableRate = (key: string): number | null => {
    const value = r[key];
    if (value === null) return null;
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
      throw new Error(`${what}: invalid ${key}`);
    }
    return value;
  };
  const elapsedSeconds = r["elapsed_seconds"];
  if (typeof elapsedSeconds !== "number" || !Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) {
    throw new Error(`${what}: invalid elapsed_seconds`);
  }
  const density = r["density"];
  if (typeof density !== "number" || !Number.isFinite(density) || density <= 0 || density >= 1) {
    throw new Error(`${what}: invalid density`);
  }
  const diagonalAllOnes = r["diagonal_all_ones"];
  if (typeof diagonalAllOnes !== "boolean") {
    throw new Error(`${what}: invalid diagonal_all_ones`);
  }
  if (typeof r["matrix_dtype"] !== "string" || typeof r["engine"] !== "string") {
    throw new Error(`${what}: invalid matrix identity`);
  }
  return {
    nMolecules,
    nBits,
    density,
    seed: asFiniteNumber(r["seed"]),
    nPairs,
    elapsedSeconds,
    pairsPerSecond: nullableRate("pairs_per_second"),
    millionPairsPerSecond: nullableRate("million_pairs_per_second"),
    matrixShape: [nMolecules, nMolecules],
    matrixDtype: r["matrix_dtype"],
    diagonalAllOnes,
    diagonalMinimum: asFiniteNumber(r["diagonal_min"]),
    diagonalMaximum: asFiniteNumber(r["diagonal_max"]),
    offDiagonalMean: asFiniteNumber(r["off_diagonal_mean"]),
    engine: r["engine"],
    timingNote: typeof r["timing_note"] === "string" ? r["timing_note"] : "",
  };
}

export function parseSimilarityScanResult(
  raw: unknown,
): SimilarityScanResult {
  const what = "chemistry/similarity/scan";
  const r = expectObject(raw, what);
  const settings = expectObject(r["settings"], `${what}: settings`);
  const counts = expectObject(r["counts"], `${what}: counts`);
  const pairs = Array.isArray(r["pairs"])
    ? (r["pairs"] as unknown[]).map((row, i) => {
        const p = expectObject(row, `${what}: pair ${i}`);
        return {
          reference: typeof p["reference"] === "string" ? p["reference"] : "",
          target: typeof p["target"] === "string" ? p["target"] : "",
          referenceIndex: asFiniteNumber(p["reference_index"]),
          targetIndex: asFiniteNumber(p["target_index"]),
          similarity: asFiniteNumber(p["similarity"]),
        };
      })
    : [];
  return {
    mode: typeof r["mode"] === "string" ? r["mode"] : "",
    targetKind: typeof r["target_kind"] === "string" ? r["target_kind"] : "",
    datasetId: typeof r["dataset_id"] === "string" ? r["dataset_id"] : null,
    smilesColumn:
      typeof r["smiles_column"] === "string" ? r["smiles_column"] : null,
    settings: {
      threshold: asFiniteNumber(settings["threshold"]),
      fingerprint:
        typeof settings["fingerprint"] === "string"
          ? settings["fingerprint"]
          : "",
      nBits: asFiniteNumber(settings["n_bits"]),
      radius: asFiniteNumber(settings["radius"]),
    },
    counts: {
      nReference: asFiniteNumber(counts["n_reference"]),
      nTarget: asFiniteNumber(counts["n_target"]),
      nPairs: asFiniteNumber(counts["n_pairs"]),
    },
    pairs,
    engine: typeof r["engine"] === "string" ? r["engine"] : "",
  };
}

/** Parse the structure-svg answer (part27 Phase 10) — the §8.1
 *  untrusted-answer discipline: the SVG must be a string and the
 *  canvas a pair of numbers, anything else is the typed refusal. */
export function parseStructureConvertResult(
  raw: unknown,
): StructureConvertResult {
  const what = "chemistry/structures/convert";
  const r = expectObject(raw, what);
  const output = r["output"];
  if (output !== "smiles" && output !== "tautomer" && output !== "sdf3d") {
    throw new Error(`${what}: unsupported output format`);
  }
  const rowsRaw = r["rows"];
  if (!Array.isArray(rowsRaw) || rowsRaw.length < 1 || rowsRaw.length > 30) {
    throw new Error(`${what}: rows must contain 1…30 molecules`);
  }
  const rows = rowsRaw.map((entry, index): StructureConvertRow => {
    const row = expectObject(entry, `${what}: row ${index + 1}`);
    const rowIndex = row["index"];
    const name = row["name"];
    const input = row["input"];
    const converted = row["output"];
    const ok = row["ok"];
    const error = row["error"];
    const conformers = row["conformers"];
    const atoms = row["atoms"];
    if (
      typeof rowIndex !== "number" ||
      !Number.isInteger(rowIndex) ||
      typeof name !== "string" ||
      typeof input !== "string" ||
      (converted !== null && typeof converted !== "string") ||
      typeof ok !== "boolean" ||
      (error !== null && typeof error !== "string") ||
      typeof conformers !== "number" ||
      !Number.isInteger(conformers) ||
      conformers < 0 ||
      typeof atoms !== "number" ||
      !Number.isInteger(atoms) ||
      atoms < 0 ||
      (ok && error !== null)
    ) {
      throw new Error(`${what}: row ${index + 1} is malformed`);
    }
    return {
      index: rowIndex,
      name,
      input,
      output: converted,
      ok,
      error,
      conformers,
      atoms,
    };
  });
  const nInput = r["nInput"];
  const nValid = r["nValid"];
  const nModels = r["nModels"];
  const seed = r["seed"];
  const rdkitVersion = r["rdkitVersion"];
  const notes = r["notes"];
  const scientificNote = r["scientific_note"];
  if (
    nInput !== rows.length ||
    typeof nValid !== "number" ||
    !Number.isInteger(nValid) ||
    nValid < 0 ||
    nValid > nInput ||
    typeof nModels !== "number" ||
    !Number.isInteger(nModels) ||
    nModels < 0 ||
    nModels > 30 ||
    typeof seed !== "number" ||
    !Number.isInteger(seed) ||
    typeof rdkitVersion !== "string" ||
    !Array.isArray(notes) ||
    !notes.every((note) => typeof note === "string") ||
    typeof scientificNote !== "string"
  ) {
    throw new Error(`${what}: invalid conversion summary`);
  }
  return {
    output,
    rows,
    nInput,
    nValid,
    nModels,
    seed,
    rdkitVersion,
    notes,
    artifact:
      r["artifact"] === null
        ? null
        : parseArtifactView(r["artifact"], `${what} artifact`),
    scientificNote,
  };
}

export function parseStructureSvg(raw: unknown): StructureSvgAnswer {
  const what = "structure/svg";
  const r = expectObject(raw, what);
  const svg = r["svg"];
  if (typeof svg !== "string" || svg.length === 0) {
    throw new Error(`${what}: expected a non-empty svg string`);
  }
  const width = r["width"];
  const height = r["height"];
  if (typeof width !== "number" || typeof height !== "number") {
    throw new Error(`${what}: expected numeric canvas dimensions`);
  }
  return { svg, width, height };
}
