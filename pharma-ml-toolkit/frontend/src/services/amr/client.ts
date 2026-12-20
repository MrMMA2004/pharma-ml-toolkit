/**
 * The Bacteriology & AMR client — part24 (the tenth workspace's
 * workflow service over the REAL backend).
 *
 * The backend contract (mirrored field-for-field from the route source
 * `routes/amr.py` — the same one-DTO-source rule the Python drift
 * guards in `tests/api/test_amr.py` pin for this client):
 *
 * * `GET /api/v1/amr` — the honest module status board + the research
 *   boundary statement (never a clinical system).
 * * `GET /api/v1/amr/organisms` — the provenance-carrying taxonomy
 *   catalog (search by query/gram/group/BPPL tier).
 * * `GET /api/v1/amr/organisms/{tax_id}` — the single-organism detail
 *   lane (the drill-down's authoritative read, r426).
 * * `GET /api/v1/amr/antibiotics` — the antibiotic catalog with the
 *   WHO AWaRe classification + its verification note.
 * * `POST /api/v1/amr/isolates` — register an isolate (duplicate
 *   natural keys are FLAGGED, never silently merged).
 * * `GET /api/v1/amr/isolates` — the session registry.
 * * `POST /api/v1/amr/isolates/demo-cohort` — the clearly-labelled
 *   SYNTHETIC demo cohort + AST panel (deterministic).
 * * `GET /api/v1/amr/breakpoints/providers` — the versioned provider
 *   tables + the license note (synthetic demo rows only) — first
 *   consumed by the r426 AST-stage providers card.
 * * `POST /api/v1/amr/ast/interpret` — raw observations → versioned
 *   audit-trailed interpretations (EUCAST/CLSI/FDA; no fallback).
 * * `POST /api/v1/amr/resistance/classify` — the phenotype rules +
 *   MDR/XDR/PDR coverage arithmetic.
 * * `POST /api/v1/amr/genomics/import` — AMRFinderPlus TSV /
 *   ResFinder JSON adapters + the discordance report.
 * * `POST /api/v1/amr/antibiogram` — the cohort antibiogram with the
 *   first-isolate policy, Wilson 95% CI and small-cell rule.
 * * `POST /api/v1/amr/surveillance/import` — the documented GLASS /
 *   EARS-Net-shaped CSV import (aggregation level preserved) — first
 *   consumed by the r426 epidemiology-stage import card.
 * * `GET /api/v1/amr/taxonomy/imports` — the session's taxonomy-import
 *   history + the source licensing map (the r426 history card).
 * * `POST /api/v1/amr/export/report` — the manifest + sha256 export.
 * `POST /api/v1/amr/isolates/{id}/genomes/upload` — the part26
 *   Phase-12 REAL file-upload lane (multipart FASTA/FA/FNA +
 *   GenBank/GBK/GBFF; FASTQ honestly refused — no validated
 *   read-processing workflow; sha256 + immutable retention + the
 *   parsed normalized representation + isolate-linked provenance;
 *   duplicates flagged, never merged).
 * `GET /api/v1/amr/genomes/uploads` — the session's upload
 *   provenance records + the retained byte total.
 * `POST /api/v1/amr/figures/{family}` — the part26 R20 figure lane:
 *   the seven Bacteriology & AMR figure families (ast-heatmap /
 *   mic-distribution / antibiogram-stacked / resistance-prevalence /
 *   surveillance-trend / genome-qc / amr-ml-roc), each rendered
 *   through the REAL viz/amr_plots.py engine + the shared four-format
 *   export stack and registered as a digest-verified artifact with
 *   the stats companion riding the metadata (the DOCK-4 figure-lane
 *   pattern, workflow-owned).
 */

import { api } from "@/services/api/client";
import type { ArtifactView } from "@/services/artifacts/client";
import { parseArtifactView } from "@/services/artifacts/client";

// ---------------------------------------------------------------------------
// The response contracts (narrowed through the parse helpers below —
// every field the page renders is validated on arrival)
// ---------------------------------------------------------------------------

export interface ProvenanceView {
  provider: string;
  release: string;
  version: string;
  retrieved_at: string;
  license: string;
  attribution: string;
  source_url: string;
  schema_version: string;
  checksum: string;
  synthetic_demo: boolean;
}

export interface OrganismView {
  tax_id: number;
  scientific_name: string;
  genus: string;
  species: string;
  family: string;
  gram_stain: string;
  oxygen_requirement: string;
  morphology: string;
  synonyms: string[];
  organism_group: string;
  bppl_tier: string;
  bppl_context: string;
  taxonomy_source: string;
  provenance: ProvenanceView;
}

export interface AntimicrobialView {
  generic_name: string;
  drug_class: string;
  mechanism: string;
  aware_group: string;
  aliases: string[];
  rule_categories: string[];
  aware_provenance: string;
}

export interface SpecimenView {
  kind: string;
  source_site: string;
  collected_at: string | null;
  geography: string;
}

export interface IsolateView {
  isolate_id: string;
  tax_id: number;
  specimen: SpecimenView;
  subject_label: string;
  lab_id: string;
  accession: string;
  genome_assembly: string;
  registered_at: string;
}

export interface InterpretationView {
  observation: {
    isolate_id: string;
    antimicrobial: string;
    method: string;
    value: number;
    unit: string;
    operator: string;
  };
  category: string;
  category_system: string;
  category_label: string;
  table_version: string;
  breakpoint_row_id: string;
  footnote: string;
  explanation: string;
  audit: Record<string, unknown>;
}

export interface ResistanceCallView {
  phenotype: string;
  status: string;
  evidence: { origin: string; statement: string; source_ref: string }[];
  categories_tested: number;
  categories_total: number;
  ruleset_version: string;
  citations: string[];
  explanation: string;
}

export interface AntibiogramRowView {
  organism: string;
  antimicrobial: string;
  n_tested: number;
  n_susceptible: number;
  proportion_susceptible: number;
  ci_low: number;
  ci_high: number;
  suppressed: boolean;
  first_isolate_policy: string;
  time_window: string;
}

export interface AmrStatusView {
  engine_version: string;
  modules: Record<string, { state: string; scope: string }>;
  boundary: string;
}

export interface ExportReportView {
  payload: {
    report_type: string;
    generated_at: string;
    manifest: {
      n_isolates: number;
      n_interpretations: number;
      n_gene_call_sets: number;
    };
    boundary: string;
  };
  sha256: string;
  note: string;
  /** part30 Phase 8 — the report locale the export answered with
   * ("en" | "fa-IR"); optional so older recorded responses and mocks
   * stay valid. The digest/manifest above is locale-independent. */
  locale?: "en" | "fa-IR";
  /** part24 module 10 — the registered PDF report artifact (optional
   * so older recorded responses and mocks stay valid). */
  artifact?: ArtifactView;
}

export interface MlTaskView {
  tax_id: number;
  organism: string;
  antimicrobial: string;
  feature_genes: string[];
  label_rule: string;
}

export interface MlCohortView {
  task: string;
  tax_id: number;
  antimicrobial: string;
  feature_genes: string[];
  n_rows: number;
  n_subjects: number;
  n_internal_subjects: number;
  n_external_subjects: number;
  n_discordant: number;
  seed: number;
  synthetic: boolean;
  note: string;
}

export interface MlSplitMetricsView {
  split: string;
  n_isolates: number;
  n_subjects: number;
  n_positive: number;
  accuracy: number;
  balanced_accuracy: number;
  sensitivity: number;
  specificity: number;
  ppv: number;
  npv: number;
  auroc: number | null;
}

export interface MlRunView {
  run_index: number;
  decision_threshold: number;
  metrics: MlSplitMetricsView[];
  leakage_report: {
    n_train_subjects: number;
    n_holdout_subjects: number;
    n_external_subjects: number;
    subject_overlap_empty: boolean;
    external_in_train: boolean;
    repeat_isolates_grouped: boolean;
    n_discordant_rows: number;
    split_policy: string;
    label_source: string;
    feature_set: string;
  };
  hyperparameters: Record<string, number>;
  caveat: string;
  boundary: string;
}

// ---------------------------------------------------------------------------
// Narrowing helpers (the page never renders an unvalidated field)
// ---------------------------------------------------------------------------

function asRecord(raw: unknown, what: string): Record<string, unknown> {
  if (typeof raw !== "object" || raw === null) {
    throw new Error(`AMR response: ${what} is not an object`);
  }
  return raw as Record<string, unknown>;
}

function asString(raw: unknown, what: string): string {
  if (typeof raw !== "string") {
    throw new Error(`AMR response: ${what} is not a string`);
  }
  return raw;
}

function asNumber(raw: unknown, what: string): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    throw new Error(`AMR response: ${what} is not a finite number`);
  }
  return raw;
}

function asBool(raw: unknown): boolean {
  return raw === true;
}

function asStringArray(raw: unknown, what: string): string[] {
  if (!Array.isArray(raw) || !raw.every((x) => typeof x === "string")) {
    throw new Error(`AMR response: ${what} is not a string array`);
  }
  return raw as string[];
}

export interface WorkspaceFindingView {
  item: string;
  title: string;
  verdict: string;
  evidence: string[];
  notes: string[];
  skipped: string[];
}

export interface WorkspaceAuditView {
  engine_version: string;
  phase: string;
  findings: WorkspaceFindingView[];
  summary: {
    items_total: number;
    verdicts: { pass: number; pass_with_notes: number; gap: number };
    skipped_checks: string[];
    honest_gaps: string[];
  };
  boundary: string;
}

export interface TaxonomyImportView {
  source: string;
  rows_imported: number;
  rows_rejected: number;
  rejects: { record: number; reason: string }[];
  conflicts: {
    tax_id: number;
    seed_name: string;
    imported_name: string;
    resolution: string;
  }[];
  merged_catalog_size: number;
  license: {
    license: string;
    redistribution: string;
    attribution: string;
    source_url: string;
  } | null;
  notes: string[];
  import_index: number;
  caps: { max_bytes: number; max_records: number; note: string };
  boundary: string;
}

/** One provider table summary row (GET /breakpoints/providers). */
export interface BreakpointProviderRow {
  provider: string;
  version: string;
  rows: number;
  synthetic_demo_rows: number;
  effective_from: string;
  effective_to: string | null;
  provenance: ProvenanceView;
}

/** The providers registry answer: the tables + the license note. */
export interface BreakpointProvidersView {
  tables: BreakpointProviderRow[];
  license_note: string;
}

/** One imported aggregate surveillance row (GLASS/EARS-Net shaped). */
export interface SurveillanceRecordView {
  source: string;
  region: string;
  period: string;
  organism: string;
  antimicrobial: string;
  n_isolates_tested: number;
  n_nonsusceptible: number | null;
  proportion_nonsusceptible: number | null;
  denominator_note: string;
  aggregation_level: string;
  reported_metric: string;
}

/** The surveillance-import answer: records + the honest summary. */
export interface SurveillanceImportView {
  records: SurveillanceRecordView[];
  summary: {
    records: number;
    sources: string[];
    regions: string[];
    periods: string[];
    aggregation_levels: string[];
    notes: string[];
  };
}

/** The taxonomy-import history answer (GET /taxonomy/imports). */
export interface TaxonomyImportsHistoryView {
  n_imports: number;
  imports: TaxonomyImportView[];
  sources: Record<
    string,
    { license: string; attribution: string; source_url: string }
  >;
}

/** `GenomeUploadRecordDetail` — one parsed assembly record (the
 *  normalized representation's per-record table). */
export interface GenomeUploadRecordDetail {
  record_id: string;
  description: string;
  accession: string;
  version: string;
  length_bp: number;
  gc_percent: number;
  ambiguous_bases: number;
}

/** `GenomeUploadView` — one accepted genome upload with its complete
 *  provenance (isolate + organism taxonomy, sha256, parser version,
 *  the parsed normalized summary, the duplicate flag). */
export interface GenomeUploadView {
  upload_id: string;
  isolate_id: string;
  tax_id: number;
  organism_name: string;
  filename: string;
  format: string;
  size_bytes: number;
  sha256: string;
  uploaded_at: string;
  parser_version: string;
  summary: {
    records: number;
    total_bp: number;
    n50_bp: number;
    gc_percent: number;
    ambiguous_fraction: number;
    record_details: GenomeUploadRecordDetail[];
    record_details_truncated: boolean;
  };
  duplicate_flagged: boolean;
  duplicate_of: string | null;
  raw_retained: boolean;
}

/** `GenomeUploadsView` — the session's upload registry listing. */
export interface GenomeUploadsView {
  uploads: GenomeUploadView[];
  total: number;
  retained_bytes: number;
  parser_version: string;
  max_session_uploads: number;
}

export function parseOrganism(raw: unknown): OrganismView {
  const r = asRecord(raw, "organism");
  return {
    tax_id: asNumber(r.tax_id, "tax_id"),
    scientific_name: asString(r.scientific_name, "scientific_name"),
    genus: asString(r.genus, "genus"),
    species: asString(r.species, "species"),
    family: asString(r.family, "family"),
    gram_stain: asString(r.gram_stain, "gram_stain"),
    oxygen_requirement: asString(r.oxygen_requirement, "oxygen_requirement"),
    morphology: asString(r.morphology, "morphology"),
    synonyms: asStringArray(r.synonyms ?? [], "synonyms"),
    organism_group: asString(r.organism_group ?? "", "organism_group"),
    bppl_tier: asString(r.bppl_tier, "bppl_tier"),
    bppl_context: asString(r.bppl_context ?? "", "bppl_context"),
    taxonomy_source: asString(r.taxonomy_source, "taxonomy_source"),
    provenance: parseProvenance(r.provenance),
  };
}

function parseProvenance(raw: unknown): ProvenanceView {
  const r = asRecord(raw, "provenance");
  return {
    provider: asString(r.provider, "provenance.provider"),
    release: asString(r.release, "provenance.release"),
    version: asString(r.version, "provenance.version"),
    retrieved_at: asString(r.retrieved_at, "provenance.retrieved_at"),
    license: asString(r.license, "provenance.license"),
    attribution: asString(r.attribution, "provenance.attribution"),
    source_url: asString(r.source_url, "provenance.source_url"),
    schema_version: asString(r.schema_version ?? "1", "provenance.schema_version"),
    checksum: asString(r.checksum ?? "", "provenance.checksum"),
    synthetic_demo: asBool(r.synthetic_demo),
  };
}

export function parseAntimicrobial(raw: unknown): AntimicrobialView {
  const r = asRecord(raw, "antimicrobial");
  return {
    generic_name: asString(r.generic_name, "generic_name"),
    drug_class: asString(r.drug_class, "drug_class"),
    mechanism: asString(r.mechanism, "mechanism"),
    aware_group: asString(r.aware_group, "aware_group"),
    aliases: asStringArray(r.aliases ?? [], "aliases"),
    rule_categories: asStringArray(r.rule_categories ?? [], "rule_categories"),
    aware_provenance: asString(r.aware_provenance, "aware_provenance"),
  };
}

export function parseInterpretation(raw: unknown): InterpretationView {
  const r = asRecord(raw, "interpretation");
  const obs = asRecord(r.observation, "observation");
  return {
    observation: {
      isolate_id: asString(obs.isolate_id, "observation.isolate_id"),
      antimicrobial: asString(obs.antimicrobial, "observation.antimicrobial"),
      method: asString(obs.method, "observation.method"),
      value: asNumber(obs.value, "observation.value"),
      unit: asString(obs.unit, "observation.unit"),
      operator: asString(obs.operator ?? "", "observation.operator"),
    },
    category: asString(r.category, "category"),
    category_system: asString(r.category_system, "category_system"),
    category_label: asString(r.category_label, "category_label"),
    table_version: asString(r.table_version, "table_version"),
    breakpoint_row_id: asString(r.breakpoint_row_id ?? "", "breakpoint_row_id"),
    footnote: asString(r.footnote ?? "", "footnote"),
    explanation: asString(r.explanation ?? "", "explanation"),
    audit: asRecord(r.audit ?? {}, "audit"),
  };
}

export function parseResistanceCall(raw: unknown): ResistanceCallView {
  const r = asRecord(raw, "resistance call");
  return {
    phenotype: asString(r.phenotype, "phenotype"),
    status: asString(r.status, "status"),
    evidence: Array.isArray(r.evidence)
      ? r.evidence.map((e) => {
          const er = asRecord(e, "evidence row");
          return {
            origin: asString(er.origin, "evidence.origin"),
            statement: asString(er.statement, "evidence.statement"),
            source_ref: asString(er.source_ref, "evidence.source_ref"),
          };
        })
      : [],
    categories_tested: asNumber(r.categories_tested ?? 0, "categories_tested"),
    categories_total: asNumber(r.categories_total ?? 0, "categories_total"),
    ruleset_version: asString(r.ruleset_version ?? "", "ruleset_version"),
    citations: asStringArray(r.citations ?? [], "citations"),
    explanation: asString(r.explanation ?? "", "explanation"),
  };
}

export function parseAntibiogramRow(raw: unknown): AntibiogramRowView {
  const r = asRecord(raw, "antibiogram row");
  return {
    organism: asString(r.organism, "organism"),
    antimicrobial: asString(r.antimicrobial, "antimicrobial"),
    n_tested: asNumber(r.n_tested, "n_tested"),
    n_susceptible: asNumber(r.n_susceptible, "n_susceptible"),
    proportion_susceptible: asNumber(r.proportion_susceptible, "proportion_susceptible"),
    ci_low: asNumber(r.ci_low, "ci_low"),
    ci_high: asNumber(r.ci_high, "ci_high"),
    suppressed: asBool(r.suppressed),
    first_isolate_policy: asString(r.first_isolate_policy, "first_isolate_policy"),
    time_window: asString(r.time_window, "time_window"),
  };
}

export function parseStatus(raw: unknown): AmrStatusView {
  const r = asRecord(raw, "status");
  return {
    engine_version: asString(r.engine_version, "engine_version"),
    modules: Object.fromEntries(
      Object.entries(asRecord(r.modules, "modules")).map(([k, v]) => {
        const vr = asRecord(v, `modules.${k}`);
        return [
          k,
          { state: asString(vr.state, "state"), scope: asString(vr.scope, "scope") },
        ];
      }),
    ),
    boundary: asString(r.boundary, "boundary"),
  };
}

export function parseExportReport(raw: unknown): ExportReportView {
  const r = asRecord(raw, "export report");
  const p = asRecord(r.payload, "export payload");
  const m = asRecord(p.manifest, "export manifest");
  const artifact =
    r.artifact && typeof r.artifact === "object"
      ? parseArtifactView(r.artifact, "export report PDF artifact")
      : undefined;
  return {
    payload: {
      report_type: asString(p.report_type, "report_type"),
      generated_at: asString(p.generated_at, "generated_at"),
      manifest: {
        n_isolates: asNumber(m.n_isolates, "manifest.n_isolates"),
        n_interpretations: asNumber(m.n_interpretations, "manifest.n_interpretations"),
        n_gene_call_sets: asNumber(m.n_gene_call_sets, "manifest.n_gene_call_sets"),
      },
      boundary: asString(p.boundary, "boundary"),
    },
    sha256: asString(r.sha256, "sha256"),
    note: asString(r.note, "note"),
    ...(r.locale === "en" || r.locale === "fa-IR"
      ? { locale: r.locale }
      : {}),
    ...(artifact ? { artifact } : {}),
  };
}

function parseMlTask(raw: unknown): MlTaskView {
  const r = asRecord(raw, "ml task");
  return {
    tax_id: asNumber(r.tax_id, "tax_id"),
    organism: asString(r.organism, "organism"),
    antimicrobial: asString(r.antimicrobial, "antimicrobial"),
    feature_genes: asStringArray(r.feature_genes, "feature_genes"),
    label_rule: asString(r.label_rule, "label_rule"),
  };
}

function parseMlCohort(raw: unknown): MlCohortView {
  const r = asRecord(raw, "ml cohort");
  return {
    task: asString(r.task, "task"),
    tax_id: asNumber(r.tax_id, "tax_id"),
    antimicrobial: asString(r.antimicrobial, "antimicrobial"),
    feature_genes: asStringArray(r.feature_genes, "feature_genes"),
    n_rows: asNumber(r.n_rows, "n_rows"),
    n_subjects: asNumber(r.n_subjects, "n_subjects"),
    n_internal_subjects: asNumber(r.n_internal_subjects, "n_internal_subjects"),
    n_external_subjects: asNumber(r.n_external_subjects, "n_external_subjects"),
    n_discordant: asNumber(r.n_discordant, "n_discordant"),
    seed: asNumber(r.seed, "seed"),
    synthetic: asBool(r.synthetic),
    note: asString(r.note, "note"),
  };
}

function parseMlRun(raw: unknown): MlRunView {
  const r = asRecord(raw, "ml run");
  const lr = asRecord(r.leakage_report, "leakage_report");
  const hp = asRecord(r.hyperparameters, "hyperparameters");
  const metrics = parseArray(r.metrics, "metrics").map((m) => {
    const mr = asRecord(m, "metrics row");
    return {
      split: asString(mr.split, "split"),
      n_isolates: asNumber(mr.n_isolates, "n_isolates"),
      n_subjects: asNumber(mr.n_subjects, "n_subjects"),
      n_positive: asNumber(mr.n_positive, "n_positive"),
      accuracy: asNumber(mr.accuracy, "accuracy"),
      balanced_accuracy: asNumber(mr.balanced_accuracy, "balanced_accuracy"),
      sensitivity: asNumber(mr.sensitivity, "sensitivity"),
      specificity: asNumber(mr.specificity, "specificity"),
      ppv: asNumber(mr.ppv, "ppv"),
      npv: asNumber(mr.npv, "npv"),
      auroc: typeof mr.auroc === "number" ? mr.auroc : null,
    };
  });
  return {
    run_index: asNumber(r.run_index, "run_index"),
    decision_threshold: asNumber(r.decision_threshold, "decision_threshold"),
    metrics,
    leakage_report: {
      n_train_subjects: asNumber(lr.n_train_subjects, "n_train_subjects"),
      n_holdout_subjects: asNumber(lr.n_holdout_subjects, "n_holdout_subjects"),
      n_external_subjects: asNumber(lr.n_external_subjects, "n_external_subjects"),
      subject_overlap_empty: asBool(lr.subject_overlap_empty),
      external_in_train: asBool(lr.external_in_train),
      repeat_isolates_grouped: asBool(lr.repeat_isolates_grouped),
      n_discordant_rows: asNumber(lr.n_discordant_rows, "n_discordant_rows"),
      split_policy: asString(lr.split_policy, "split_policy"),
      label_source: asString(lr.label_source, "label_source"),
      feature_set: asString(lr.feature_set, "feature_set"),
    },
    hyperparameters: Object.fromEntries(
      Object.entries(hp).map(([k, v]) => [k, asNumber(v, `hyperparameters.${k}`)]),
    ),
    caveat: asString(r.caveat, "caveat"),
    boundary: asString(r.boundary, "boundary"),
  };
}

// ---------------------------------------------------------------------------
// The service (every lane parses through the helpers above)
// ---------------------------------------------------------------------------

function parseArray(raw: unknown, what: string): unknown[] {
  if (!Array.isArray(raw)) {
    throw new Error(`AMR response: ${what} is not an array`);
  }
  return raw;
}

function parseWorkspaceFinding(raw: unknown): WorkspaceFindingView {
  const r = asRecord(raw, "workspace finding");
  return {
    item: asString(r.item, "item"),
    title: asString(r.title, "title"),
    verdict: asString(r.verdict, "verdict"),
    evidence: asStringArray(r.evidence ?? [], "evidence"),
    notes: asStringArray(r.notes ?? [], "notes"),
    skipped: asStringArray(r.skipped ?? [], "skipped"),
  };
}

function parseWorkspaceAudit(raw: unknown): WorkspaceAuditView {
  const r = asRecord(raw, "workspace audit");
  const s = asRecord(r.summary, "summary");
  const v = asRecord(s.verdicts, "summary.verdicts");
  return {
    engine_version: asString(r.engine_version, "engine_version"),
    phase: asString(r.phase, "phase"),
    findings: parseArray(r.findings, "findings").map(parseWorkspaceFinding),
    summary: {
      items_total: asNumber(s.items_total, "items_total"),
      verdicts: {
        pass: asNumber(v.pass, "verdicts.pass"),
        pass_with_notes: asNumber(v.pass_with_notes, "verdicts.pass_with_notes"),
        gap: asNumber(v.gap, "verdicts.gap"),
      },
      skipped_checks: asStringArray(s.skipped_checks ?? [], "skipped_checks"),
      honest_gaps: asStringArray(s.honest_gaps ?? [], "honest_gaps"),
    },
    boundary: asString(r.boundary ?? "", "boundary"),
  };
}

function parseTaxonomyImport(raw: unknown): TaxonomyImportView {
  const r = asRecord(raw, "taxonomy import");
  const caps = asRecord(r.caps, "caps");
  const license = r.license == null ? null : (() => {
    const l = asRecord(r.license, "license");
    return {
      license: asString(l.license, "license.license"),
      redistribution: asString(l.redistribution, "license.redistribution"),
      attribution: asString(l.attribution, "license.attribution"),
      source_url: asString(l.source_url, "license.source_url"),
    };
  })();
  return {
    source: asString(r.source, "source"),
    rows_imported: asNumber(r.rows_imported, "rows_imported"),
    rows_rejected: asNumber(r.rows_rejected, "rows_rejected"),
    rejects: parseArray(r.rejects ?? [], "rejects").map((x) => {
      const d = asRecord(x, "reject");
      return {
        record: asNumber(d.record, "reject.record"),
        reason: asString(d.reason, "reject.reason"),
      };
    }),
    conflicts: parseArray(r.conflicts ?? [], "conflicts").map((x) => {
      const c = asRecord(x, "conflict");
      return {
        tax_id: asNumber(c.tax_id, "conflict.tax_id"),
        seed_name: asString(c.seed_name, "conflict.seed_name"),
        imported_name: asString(c.imported_name, "conflict.imported_name"),
        resolution: asString(c.resolution, "conflict.resolution"),
      };
    }),
    merged_catalog_size: asNumber(r.merged_catalog_size, "merged_catalog_size"),
    license,
    notes: asStringArray(r.notes ?? [], "notes"),
    import_index: asNumber(r.import_index, "import_index"),
    caps: {
      max_bytes: asNumber(caps.max_bytes, "caps.max_bytes"),
      max_records: asNumber(caps.max_records, "caps.max_records"),
      note: asString(caps.note, "caps.note"),
    },
    boundary: asString(r.boundary ?? "", "boundary"),
  };
}

export function parseBreakpointProviders(
  raw: unknown,
): BreakpointProvidersView {
  const r = asRecord(raw, "breakpoint providers");
  return {
    tables: parseArray(r.tables, "providers tables").map((t) => {
      const row = asRecord(t, "provider table");
      return {
        provider: asString(row.provider, "providers.provider"),
        version: asString(row.version, "providers.version"),
        rows: asNumber(row.rows, "providers.rows"),
        synthetic_demo_rows: asNumber(
          row.synthetic_demo_rows,
          "providers.synthetic_demo_rows",
        ),
        effective_from: asString(row.effective_from, "providers.effective_from"),
        effective_to:
          row.effective_to === null || row.effective_to === undefined
            ? null
            : asString(row.effective_to, "providers.effective_to"),
        provenance: parseProvenance(row.provenance),
      };
    }),
    license_note: asString(r.license_note, "providers.license_note"),
  };
}

function parseSurveillanceRecord(
  raw: unknown,
): SurveillanceRecordView {
  const r = asRecord(raw, "surveillance record");
  return {
    source: asString(r.source, "surveillance.source"),
    region: asString(r.region, "surveillance.region"),
    period: asString(r.period, "surveillance.period"),
    organism: asString(r.organism, "surveillance.organism"),
    antimicrobial: asString(r.antimicrobial, "surveillance.antimicrobial"),
    n_isolates_tested: asNumber(
      r.n_isolates_tested,
      "surveillance.n_isolates_tested",
    ),
    n_nonsusceptible:
      r.n_nonsusceptible === null || r.n_nonsusceptible === undefined
        ? null
        : asNumber(r.n_nonsusceptible, "surveillance.n_nonsusceptible"),
    proportion_nonsusceptible:
      r.proportion_nonsusceptible === null ||
      r.proportion_nonsusceptible === undefined
        ? null
        : asNumber(
            r.proportion_nonsusceptible,
            "surveillance.proportion_nonsusceptible",
          ),
    denominator_note: asString(
      r.denominator_note ?? "",
      "surveillance.denominator_note",
    ),
    aggregation_level: asString(
      r.aggregation_level,
      "surveillance.aggregation_level",
    ),
    reported_metric: asString(
      r.reported_metric,
      "surveillance.reported_metric",
    ),
  };
}

export function parseSurveillanceImport(
  raw: unknown,
): SurveillanceImportView {
  const r = asRecord(raw, "surveillance import");
  const summary = asRecord(r.summary, "surveillance summary");
  return {
    records: parseArray(r.records, "surveillance records").map(
      parseSurveillanceRecord,
    ),
    summary: {
      records: asNumber(summary.records, "summary.records"),
      sources: asStringArray(summary.sources ?? [], "summary.sources"),
      regions: asStringArray(summary.regions ?? [], "summary.regions"),
      periods: asStringArray(summary.periods ?? [], "summary.periods"),
      aggregation_levels: asStringArray(
        summary.aggregation_levels ?? [],
        "summary.aggregation_levels",
      ),
      notes: asStringArray(summary.notes ?? [], "summary.notes"),
    },
  };
}

export function parseTaxonomyImportsHistory(
  raw: unknown,
): TaxonomyImportsHistoryView {
  const r = asRecord(raw, "taxonomy imports history");
  const sourcesRaw = asRecord(r.sources, "taxonomy sources");
  const sources: TaxonomyImportsHistoryView["sources"] = {};
  for (const [key, value] of Object.entries(sourcesRaw)) {
    const src = asRecord(value, `taxonomy source ${key}`);
    sources[key] = {
      license: asString(src.license, `${key}.license`),
      attribution: asString(src.attribution, `${key}.attribution`),
      source_url: asString(src.source_url, `${key}.source_url`),
    };
  }
  return {
    n_imports: asNumber(r.n_imports, "n_imports"),
    imports: parseArray(r.imports, "imports").map(parseTaxonomyImport),
    sources,
  };
}

/** Parse one genome-upload record (the upload route's own answer). */
export function parseGenomeUpload(raw: unknown): GenomeUploadView {
  const r = asRecord(raw, "genome upload");
  const s = asRecord(r.summary, "genome upload summary");
  return {
    upload_id: asString(r.upload_id, "upload_id"),
    isolate_id: asString(r.isolate_id, "isolate_id"),
    tax_id: asNumber(r.tax_id, "tax_id"),
    organism_name: asString(r.organism_name, "organism_name"),
    filename: asString(r.filename, "filename"),
    format: asString(r.format, "format"),
    size_bytes: asNumber(r.size_bytes, "size_bytes"),
    sha256: asString(r.sha256, "sha256"),
    uploaded_at: asString(r.uploaded_at, "uploaded_at"),
    parser_version: asString(r.parser_version, "parser_version"),
    summary: {
      records: asNumber(s.records, "summary.records"),
      total_bp: asNumber(s.total_bp, "summary.total_bp"),
      n50_bp: asNumber(s.n50_bp, "summary.n50_bp"),
      gc_percent: asNumber(s.gc_percent, "summary.gc_percent"),
      ambiguous_fraction: asNumber(
        s.ambiguous_fraction,
        "summary.ambiguous_fraction",
      ),
      record_details: parseArray(
        s.record_details,
        "summary.record_details",
      ).map((d) => {
        const rec = asRecord(d, "record detail");
        return {
          record_id: asString(rec.record_id, "record_id"),
          description: asString(rec.description ?? "", "description"),
          accession: asString(rec.accession ?? "", "accession"),
          version: asString(rec.version ?? "", "version"),
          length_bp: asNumber(rec.length_bp, "length_bp"),
          gc_percent: asNumber(rec.gc_percent, "gc_percent"),
          ambiguous_bases: asNumber(rec.ambiguous_bases, "ambiguous_bases"),
        };
      }),
      record_details_truncated: s.record_details_truncated === true,
    },
    duplicate_flagged: r.duplicate_flagged === true,
    duplicate_of:
      r.duplicate_of === null || r.duplicate_of === undefined
        ? null
        : asString(r.duplicate_of, "duplicate_of"),
    raw_retained: r.raw_retained === true,
  };
}

/** Parse the uploads listing (GET /genomes/uploads). */
export function parseGenomeUploads(raw: unknown): GenomeUploadsView {
  const r = asRecord(raw, "genome uploads");
  return {
    uploads: parseArray(r.uploads, "uploads").map(parseGenomeUpload),
    total: asNumber(r.total, "total"),
    retained_bytes: asNumber(r.retained_bytes, "retained_bytes"),
    parser_version: asString(r.parser_version, "parser_version"),
    max_session_uploads: asNumber(
      r.max_session_uploads,
      "max_session_uploads",
    ),
  };
}

// ---------------------------------------------------------------------------
// The part26 R20 figure lane (POST /amr/figures/{family})
// ---------------------------------------------------------------------------

/** The eight Bacteriology & AMR figure families the figures route
 *  serves (the route's own `AMR_FIGURE_FAMILIES` vocabulary). */
export type AmrFigureFamily =
  | "ast-heatmap"
  | "mic-distribution"
  | "antibiogram-stacked"
  | "resistance-prevalence"
  | "surveillance-trend"
  | "genome-qc"
  | "amr-ml-roc"
  | "gene-phenotype-concordance";

/** One figure render request — the interpretation-derived families
 *  and genome-qc / amr-ml-roc read the session store; only
 *  surveillance-trend takes explicit rows (the surveillance import
 *  lane answers records without storing them). */
export interface AmrFigureOptions {
  /** optional title override (the route caps it at 120 chars). */
  readonly title?: string;
  readonly format: "PNG" | "SVG" | "TIFF" | "JPEG";
  readonly dpi?: number;
  /** the surveillance-trend family only — the records the
   *  surveillance import lane answered, passed back verbatim. */
  readonly surveillanceRows?: readonly Record<string, unknown>[];
}

export const amrApi = {
  status: async (): Promise<AmrStatusView> =>
    parseStatus(await api.get<unknown>("/api/v1/amr")),

  organisms: async (query: string): Promise<OrganismView[]> => {
    const raw = await api.get<unknown>(
      `/api/v1/amr/organisms${query ? `?query=${encodeURIComponent(query)}` : ""}`,
    );
    const r = asRecord(raw, "organisms response");
    return parseArray(r.organisms, "organisms").map(parseOrganism);
  },

  /** `GET /api/v1/amr/organisms/{tax_id}` — the single-organism
   *  detail lane (the drill-down's authoritative read; a 404 for an
   *  unknown tax_id surfaces as the route's own honest error). */
  organismDetail: async (taxId: number): Promise<OrganismView> =>
    parseOrganism(
      await api.get<unknown>(`/api/v1/amr/organisms/${encodeURIComponent(taxId)}`),
    ),

  antibiotics: async (aware: string): Promise<AntimicrobialView[]> => {
    const raw = await api.get<unknown>(
      `/api/v1/amr/antibiotics${aware ? `?aware=${encodeURIComponent(aware)}` : ""}`,
    );
    const r = asRecord(raw, "antibiotics response");
    return parseArray(r.antimicrobials, "antimicrobials").map(parseAntimicrobial);
  },

  isolates: async (): Promise<IsolateView[]> => {
    const raw = await api.get<unknown>("/api/v1/amr/isolates");
    const r = asRecord(raw, "isolates response");
    return parseArray(r.isolates, "isolates") as IsolateView[];
  },

  /** `GET /api/v1/amr/breakpoints/providers` — the versioned provider
   *  registry + the license note (synthetic demo rows clearly
   *  labelled; licensed tables arrive only through the owner-managed
   *  load_table lane). */
  breakpointProviders: async (): Promise<BreakpointProvidersView> =>
    parseBreakpointProviders(
      await api.get<unknown>("/api/v1/amr/breakpoints/providers"),
    ),

  registerIsolate: async (body: {
    tax_id: number;
    specimen: { kind: string; source_site?: string; collected_at?: string; geography?: string };
    subject_label?: string;
  }): Promise<{ isolate: IsolateView; duplicate_flagged: boolean }> => {
    const raw = await api.post<unknown>("/api/v1/amr/isolates", body);
    const r = asRecord(raw, "register response");
    return {
      isolate: r.isolate as IsolateView,
      duplicate_flagged: r.duplicate_flagged === true,
    };
  },

  loadDemoCohort: async (): Promise<{
    loaded: number;
    ast_panel_loaded: number;
    synthetic: boolean;
  }> => {
    const raw = await api.post<unknown>("/api/v1/amr/isolates/demo-cohort");
    const r = asRecord(raw, "demo cohort response");
    return {
      loaded: asNumber(r.loaded, "loaded"),
      ast_panel_loaded: asNumber(r.ast_panel_loaded, "ast_panel_loaded"),
      synthetic: asBool(r.synthetic),
    };
  },

  interpret: async (body: {
    observations: {
      isolate_id: string;
      antimicrobial: string;
      method: string;
      value: number;
      unit: string;
      operator?: string;
    }[];
    provider?: string;
  }): Promise<InterpretationView[]> => {
    const raw = await api.post<unknown>("/api/v1/amr/ast/interpret", body);
    const r = asRecord(raw, "interpret response");
    return parseArray(r.interpretations, "interpretations").map(parseInterpretation);
  },

  classify: async (isolateId: string): Promise<ResistanceCallView[]> => {
    const raw = await api.post<unknown>("/api/v1/amr/resistance/classify", {
      isolate_id: isolateId,
    });
    const r = asRecord(raw, "classify response");
    return parseArray(r.calls, "calls").map(parseResistanceCall);
  },

  genomicsImport: async (body: {
    format: string;
    text: string;
    isolate_id: string;
  }): Promise<{
    gene_calls: { gene_symbol: string; class_of_resistance: string }[];
    not_assessed_reason: string;
    tool: string;
    discordance: {
      antimicrobial: string;
      phenotype: string;
      genotype: string;
      discordance: string;
    }[];
  }> => {
    const raw = await api.post<unknown>("/api/v1/amr/genomics/import", body);
    const r = asRecord(raw, "genomics response");
    const imp = asRecord(r.import, "genomics import");
    return {
      gene_calls: parseArray(imp.gene_calls, "gene_calls").map((g) => {
        const gr = asRecord(g, "gene call");
        return {
          gene_symbol: asString(gr.gene_symbol, "gene_symbol"),
          class_of_resistance: asString(gr.class_of_resistance ?? "", "class_of_resistance"),
        };
      }),
      not_assessed_reason: asString(imp.not_assessed_reason ?? "", "not_assessed_reason"),
      tool: asString(imp.tool ?? "", "tool"),
      discordance: parseArray(r.discordance ?? [], "discordance") as {
        antimicrobial: string;
        phenotype: string;
        genotype: string;
        discordance: string;
      }[],
    };
  },

  antibiogram: async (body: {
    min_denominator?: number;
  }): Promise<{
    rows: AntibiogramRowView[];
    methodology: Record<string, string>;
    n_isolates_total: number;
    n_isolates_first_policy: number;
  }> => {
    const raw = await api.post<unknown>("/api/v1/amr/antibiogram", body);
    const r = asRecord(raw, "antibiogram response");
    return {
      rows: parseArray(r.rows, "rows").map(parseAntibiogramRow),
      methodology: asRecord(r.methodology, "methodology") as Record<string, string>,
      n_isolates_total: asNumber(r.n_isolates_total, "n_isolates_total"),
      n_isolates_first_policy: asNumber(r.n_isolates_first_policy, "n_isolates_first_policy"),
    };
  },

  /** part30 Phase 8 — the locale-bearing export: the optional body
   *  names the report locale ("en" | "fa-IR"); no body stays the
   *  default English lane. The digest/manifest payload is
   *  locale-independent (only the note + PDF + artifact meta answer
   *  the locale). */
  exportReport: async (
    locale?: "en" | "fa-IR",
  ): Promise<ExportReportView> =>
    parseExportReport(
      await api.post<unknown>(
        "/api/v1/amr/export/report",
        locale ? { locale } : undefined,
      ),
    ),

  /** `POST /api/v1/amr/surveillance/import` — the documented
   *  GLASS/EARS-Net-shaped aggregate CSV import: the ORIGINAL
   *  aggregation level is preserved, no incidence is derived, and
   *  the honest summary carries the sources/regions/periods it saw. */
  importSurveillance: async (
    csvText: string,
  ): Promise<SurveillanceImportView> =>
    parseSurveillanceImport(
      await api.post<unknown>("/api/v1/amr/surveillance/import", {
        csv_text: csvText,
      }),
    ),

  mlTasks: async (): Promise<MlTaskView[]> => {
    const raw = await api.get<unknown>("/api/v1/amr/ml/tasks");
    const r = asRecord(raw, "ml tasks response");
    return parseArray(r.tasks, "tasks").map(parseMlTask);
  },

  generateMlCohort: async (body: {
    tax_id: number;
    antimicrobial: string;
    n_subjects?: number;
    seed?: number;
  }): Promise<MlCohortView> =>
    parseMlCohort(
      await api.post<unknown>("/api/v1/amr/ml/cohort", body),
    ),

  trainMl: async (body: {
    organism: string;
    antimicrobial: string;
    feature_set?: string;
    split_policy?: string;
    label_source?: string;
    notes?: string;
    holdout_fraction?: number;
  }): Promise<MlRunView> =>
    parseMlRun(await api.post<unknown>("/api/v1/amr/ml/train", body)),
  workspaceAudit: async (): Promise<WorkspaceAuditView> =>
    parseWorkspaceAudit(await api.get<unknown>("/api/v1/amr/workspace-audit")),

  importTaxonomy: async (body: {
    source: "ncbi_taxdump" | "bacdive_json";
    content?: string;
    names_dmp?: string;
    nodes_dmp?: string;
  }): Promise<TaxonomyImportView> =>
    parseTaxonomyImport(
      await api.post<unknown>("/api/v1/amr/taxonomy/import", body),
    ),

  /** `GET /api/v1/amr/taxonomy/imports` — the session's import
   *  history (newest last) + the source licensing map, so every
   *  imported row's provenance is re-checkable after the fact. */
  taxonomyImports: async (): Promise<TaxonomyImportsHistoryView> =>
    parseTaxonomyImportsHistory(
      await api.get<unknown>("/api/v1/amr/taxonomy/imports"),
    ),

  /** `POST /api/v1/amr/isolates/{id}/genomes/upload` — the part26
   *  Phase-12 REAL file-upload lane (multipart): the validated
   *  assembly formats only (FASTA/FA/FNA + GenBank/GBK/GBFF, content
   *  AND extension must agree); FASTQ honestly refused (no validated
   *  read-processing workflow); the answer carries the sha256, the
   *  parsed normalized summary and the isolate-linked provenance.
   *  Unsupported kinds arrive as honest 415s, validation failures as
   *  422s — the message surfaces verbatim. */
  uploadGenome: async (
    isolateId: string,
    file: File,
  ): Promise<GenomeUploadView> => {
    const form = new FormData();
    form.append("file", file, file.name);
    return parseGenomeUpload(
      await api.postForm<unknown>(
        `/api/v1/amr/isolates/${encodeURIComponent(isolateId)}/genomes/upload`,
        form,
      ),
    );
  },

  /** `GET /api/v1/amr/genomes/uploads` — the session's upload
   *  registry (every accepted upload's provenance + the retained
   *  byte total; duplicates flagged with their earlier id). */
  genomeUploads: async (): Promise<GenomeUploadsView> =>
    parseGenomeUploads(await api.get<unknown>("/api/v1/amr/genomes/uploads")),

  /** `POST /api/v1/amr/figures/{family}` — part26 R20+R22: one of the
   *  eight Bacteriology & AMR figure families rendered through the
   *  REAL engine + the shared export stack, registered as a
   *  digest-verified artifact.  The interpretation-derived families
   *  (ast-heatmap / mic-distribution / antibiogram-stacked /
   *  resistance-prevalence) read the session's interpretations;
   *  genome-qc reads the validated uploads; amr-ml-roc reads the
   *  latest training run's exposed per-row evaluation scores;
   *  gene-phenotype-concordance joins the imported gene-call sets
   *  (with their resistance classes) to the called interpretations;
   *  only surveillance-trend takes explicit rows — the surveillance
   *  import lane answers records without storing them, so the client
   *  passes them back. */
  async amrFigure(
    family: AmrFigureFamily,
    options: AmrFigureOptions,
  ): Promise<ArtifactView> {
    const request: Record<string, unknown> = {
      title: options.title ?? null,
      format: options.format,
      dpi: options.dpi ?? 150,
    };
    if (options.surveillanceRows !== undefined) {
      request["surveillance_rows"] = [...options.surveillanceRows];
    }
    const raw = (await api.post(
      `/api/v1/amr/figures/${family}`,
      request,
    )) as Record<string, unknown>;
    const artifact = raw["artifact"];
    if (typeof artifact !== "object" || artifact === null) {
      throw new Error(
        `the ${family} figure lane answered without an artifact`,
      );
    }
    return parseArtifactView(artifact, `${family} figure`);
  },
};
