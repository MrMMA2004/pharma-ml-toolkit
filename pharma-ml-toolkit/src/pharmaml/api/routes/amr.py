"""The Bacteriology & AMR API lanes — part24 Stages 4-8 + module 10.

One router, prefix ``/api/v1/amr``, projecting the ``pharmaml.amr``
engine over the session store (``app.state.amr_store``, attached fresh
per app by ``create_app`` — the same session contract every other
workspace store follows).

The boundary statement rides the status lane and every report: this is
a RESEARCH / LABORATORY DATA-ANALYSIS surface — not a clinical
diagnosis, treatment-selection or dosing system.

Scientific honesty pins the tests enforce:

* interpretations are produced ONLY by the breakpoint engine (versioned
  provider tables; ``NO_BREAKPOINT`` stays ``NO_BREAKPOINT`` — no
  cross-standard fallback, ever);
* raw observations are stored immutable alongside their
  interpretations (reproducibility);
* the export lane carries a manifest (row counts, exclusions, engine +
  table versions, seed, timestamp) and a sha256 digest.
"""

from __future__ import annotations

import hashlib
import json
import tempfile
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any, Literal

from fastapi import APIRouter, File, HTTPException, Request, UploadFile
from pydantic import BaseModel, Field

from pharmaml.amr import AMR_ENGINE_VERSION, MODULE_STATUS
from pharmaml.amr.antibiotics import search_antimicrobials
from pharmaml.amr.ast import ASTValidationError, parse_operator, validate_or_raise
from pharmaml.amr.breakpoints import default_registry
from pharmaml.amr.breakpoints import interpret as interpret_observation
from pharmaml.amr.epidemiology import (
    AntibiogramPolicy,
    EpidemiologyError,
    build_antibiogram,
    parse_surveillance_csv,
    surveillance_summary,
)
from pharmaml.amr.genome_upload import (
    GENOME_UPLOAD_PARSER_VERSION,
    MAX_SESSION_UPLOADS,
    GenomeUploadError,
    GenomeUploadRecord,
    new_upload_record,
    normalize_genome_upload,
)
from pharmaml.amr.genomics import (
    GenomicsImportError,
    assess_scope,
    discordance_report,
    parse_amrfinder_tsv,
    parse_resfinder_json,
)
from pharmaml.amr.i18n import DEFAULT_LOCALE, Locale, tr
from pharmaml.amr.isolates import DEMO_AST_PANEL, IsolateRegistry, IsolateRegistryError
from pharmaml.amr.ml import (
    AMRCohortRow,
    AMRMLError,
    generate_ml_cohort,
    supported_tasks,
    train_resistance_model,
)
from pharmaml.amr.models import (
    AMRModelRunSpec,
    ASTInterpretation,
    ASTMethod,
    ASTObservation,
    ASTValueUnit,
    Specimen,
    StandardProvider,
)
from pharmaml.amr.resistance import (
    PhenotypeEvidenceInput,
    classify_mdr,
    classify_phenotypes,
    organism_categories_for,
)
from pharmaml.amr.taxonomy import get_organism, search_organisms
from pharmaml.amr.taxonomy_sources import (
    IMPORT_LIMITS,
    SOURCE_LICENSES,
    BacdiveRecordError,
    NcbiTaxdumpError,
    import_bacdive_json,
    import_ncbi_taxdump,
    merge_imported_organisms,
)
from pharmaml.amr.workspace_audit import workspace_audit_report
from pharmaml.exceptions import DataValidationError, DependencyError
from pharmaml.viz.amr_plots import (
    amr_ml_roc_stats,
    antibiogram_stack_stats,
    ast_sir_matrix,
    gene_phenotype_concordance_stats,
    genome_qc_stats,
    mic_distribution_stats,
    parse_surveillance_rows,
    plot_amr_ml_roc,
    plot_antibiogram_stacked,
    plot_ast_sir_heatmap,
    plot_gene_phenotype_concordance,
    plot_genome_qc,
    plot_mic_distribution,
    plot_resistance_prevalence,
    plot_surveillance_trend,
    resistance_prevalence_stats,
    surveillance_trend_stats,
)
from pharmaml.viz.export import export_figure

router = APIRouter(prefix="/amr", tags=["amr"])

RESEARCH_BOUNDARY = (
    "Bacteriology & AMR is a research and laboratory data-analysis "
    "workspace. It is NOT a clinical diagnosis, treatment-selection or "
    "dosing system, and it does not replace an accredited laboratory or "
    "an infectious-diseases specialist (part24 §2.4)."
)


# ---------------------------------------------------------------------------
# The session store
# ---------------------------------------------------------------------------


class AmrSessionStore:
    """Per-app session state: the isolate registry, the accumulated
    raw observations + interpretations, per-isolate genotype calls, and
    the ML lane's cohort + run history."""

    def __init__(self) -> None:
        self.isolates = IsolateRegistry()
        self.breakpoints = default_registry()
        self.interpretations: dict[str, list[ASTInterpretation]] = {}
        #: the taxonomy-import lane's history (phase 16, item 95) — one
        #: report dict per accepted import, newest last.
        self.taxonomy_imports: list[dict] = []
        self.gene_calls: dict[str, tuple] = {}
        #: the full imported call records (gene_symbol, class_of_resistance,
        #: coverage, ...) kept BESIDE the symbol-only ``gene_calls`` display
        #: lane — the R22 gene-phenotype-concordance figure matches on the
        #: resistance class and must never guess one from a symbol.
        self.gene_call_details: dict[str, tuple[dict, ...]] = {}
        self.ml_cohort: tuple[AMRCohortRow, ...] = ()
        self.ml_cohort_summary: dict = {}
        self.ml_runs: list[dict] = []
        #: the part26 Phase-12 genome-upload lane — the accepted upload
        #: records (provenance dicts) + the immutable originals, kept
        #: SEPARATE from the parsed normalized representation (which
        #: rides each record's summary).  Duplicates are flagged, never
        #: merged.
        self.genome_uploads: list[dict] = []
        self.genome_upload_raw: dict[str, bytes] = {}

    def reset(self) -> None:
        self.isolates.clear()
        self.breakpoints = default_registry()
        self.interpretations.clear()
        self.gene_calls.clear()
        self.gene_call_details.clear()
        self.ml_cohort = ()
        self.ml_cohort_summary = {}
        self.ml_runs = []
        self.genome_uploads = []
        self.genome_upload_raw = {}

    def add_genome_upload(self, record: GenomeUploadRecord, raw: bytes) -> dict:
        """Append one upload record + its immutable original (explicit
        duplicate detection: the same isolate + sha256 is FLAGGED with
        the earlier upload id — both records stay, never merged)."""
        duplicate_of = ""
        for existing in self.genome_uploads:
            if (
                existing["isolate_id"] == record.isolate_id
                and existing["sha256"] == record.sha256
                and not existing.get("duplicate_flagged")
            ):
                duplicate_of = existing["upload_id"]
                break
        if duplicate_of:
            record = GenomeUploadRecord(
                upload_id=record.upload_id,
                isolate_id=record.isolate_id,
                tax_id=record.tax_id,
                organism_name=record.organism_name,
                filename=record.filename,
                file_format=record.file_format,
                size_bytes=record.size_bytes,
                sha256=record.sha256,
                uploaded_at=record.uploaded_at,
                parser_version=record.parser_version,
                summary=record.summary,
                duplicate_of=duplicate_of,
            )
        self.genome_uploads.append(record.as_dict())
        self.genome_upload_raw[record.upload_id] = raw
        return record.as_dict()


def _store(request: Request) -> AmrSessionStore:
    return request.app.state.amr_store


# ---------------------------------------------------------------------------
# Request models
# ---------------------------------------------------------------------------


class SpecimenIn(BaseModel):
    kind: str = Field(min_length=1)
    source_site: str = ""
    collected_at: date | None = None
    geography: str = ""


class IsolateIn(BaseModel):
    tax_id: int
    specimen: SpecimenIn
    subject_label: str = ""
    lab_id: str = ""
    accession: str = ""
    genome_assembly: str = ""


class ObservationIn(BaseModel):
    isolate_id: str = Field(min_length=1)
    antimicrobial: str = Field(min_length=1)
    method: ASTMethod
    value: float = Field(gt=0)
    unit: ASTValueUnit
    operator: str = ""
    performed_at: date | None = None
    instrument: str = ""


class InterpretRequest(BaseModel):
    observations: list[ObservationIn] = Field(min_length=1)
    provider: StandardProvider = StandardProvider.EUCAST
    table_version: str | None = None


class ResistanceRequest(BaseModel):
    isolate_id: str
    include_mdr: bool = True


class GenomicsIn(BaseModel):
    format: str = Field(pattern="^(amrfinder_tsv|resfinder_json)$")
    text: str = Field(min_length=1)
    isolate_id: str = Field(min_length=1)


class AntibiogramRequest(BaseModel):
    window_start: date | None = None
    window_end: date | None = None
    min_denominator: int = Field(default=30, ge=1)
    suppress_small_cells: bool = True


class SurveillanceIn(BaseModel):
    csv_text: str = Field(min_length=1)


class MlCohortIn(BaseModel):
    tax_id: int
    antimicrobial: str = Field(min_length=1)
    n_subjects: int = Field(default=40, ge=8, le=400)
    seed: int = 20261202


class MlTrainIn(BaseModel):
    organism: str = Field(min_length=1)
    antimicrobial: str = Field(min_length=1)
    feature_set: str = "resistance gene presence (task vocabulary)"
    split_policy: str = "subject-grouped; site-B external, never trained"
    label_source: str = "deterministic synthetic rule (demo)"
    notes: str = ""
    holdout_fraction: float = Field(default=0.25, ge=0.1, le=0.5)


class TaxonomyImportIn(BaseModel):
    """The data-driven taxonomy import (part25 Phase 16, item 95).

    ``source`` selects the lane: ``ncbi_taxdump`` needs BOTH
    ``names_dmp`` and ``nodes_dmp``; ``bacdive_json`` needs ``content``.
    Payloads are owner-supplied offline extracts — the byte/record caps
    reject whole-database dumps with 422.
    """

    source: str = Field(pattern="^(ncbi_taxdump|bacdive_json)$")
    content: str = ""
    names_dmp: str = ""
    nodes_dmp: str = ""


# ---------------------------------------------------------------------------
# Status + catalogs (modules 1, 3)
# ---------------------------------------------------------------------------


@router.get("")
def status() -> dict:
    """The honest module board + the research boundary statement."""
    return {
        "engine_version": AMR_ENGINE_VERSION,
        "modules": MODULE_STATUS,
        "boundary": RESEARCH_BOUNDARY,
    }


@router.get("/organisms")
def organisms(
    query: str = "",
    gram: str = "",
    group: str = "",
    bppl: str = "",
) -> dict:
    rows = search_organisms(query=query, gram=gram, group=group, bppl=bppl)
    return {
        "total": len(rows),
        "organisms": [o.as_dict() for o in rows],
        "bppl_note": (
            "the WHO BPPL tier is a PUBLIC-HEALTH priority label on the "
            "organism family — it is never an isolate susceptibility result"
        ),
    }


@router.get("/organisms/{tax_id}")
def organism(tax_id: int) -> dict:
    org = get_organism(tax_id)
    if org is None:
        raise HTTPException(404, f"tax_id {tax_id} is not in the catalog")
    return org.as_dict()


@router.get("/antibiotics")
def antibiotics(query: str = "", aware: str = "") -> dict:
    rows = search_antimicrobials(query=query, aware=aware)
    return {"total": len(rows), "antimicrobials": [a.as_dict() for a in rows]}


# ---------------------------------------------------------------------------
# Isolate registry (module 2)
# ---------------------------------------------------------------------------


@router.post("/isolates")
def register_isolate(body: IsolateIn, request: Request) -> dict:
    store = _store(request)
    try:
        iso, duplicate = store.isolates.register(
            tax_id=body.tax_id,
            specimen=Specimen(
                kind=body.specimen.kind,
                source_site=body.specimen.source_site,
                collected_at=body.specimen.collected_at,
                geography=body.specimen.geography,
            ),
            subject_label=body.subject_label,
            lab_id=body.lab_id,
            accession=body.accession,
            genome_assembly=body.genome_assembly,
        )
    except IsolateRegistryError as exc:
        raise HTTPException(422, exc.reason) from exc
    return {
        "isolate": iso.as_dict(),
        "duplicate_flagged": duplicate,
        "duplicate_note": (
            "an earlier registration shares the natural key (organism + "
            "specimen + subject + date) — records are NEVER silently merged"
        ) if duplicate else "",
    }


@router.get("/isolates")
def list_isolates(request: Request, tax_id: int | None = None) -> dict:
    store = _store(request)
    rows = store.isolates.list(tax_id=tax_id)
    return {"total": len(rows), "isolates": [i.as_dict() for i in rows]}


@router.post("/isolates/demo-cohort")
def load_demo_cohort(request: Request) -> dict:
    """Load the clearly-labelled SYNTHETIC demo cohort + AST panel."""
    store = _store(request)
    summary = store.isolates.load_demo_cohort()
    warnings: list[str] = []
    loaded = 0
    for isolate_id, antimicrobial, method, reported, unit in DEMO_AST_PANEL:
        value, operator = _parse_reported(reported)
        obs = ASTObservation(
            isolate_id=isolate_id,
            antimicrobial=antimicrobial,
            method=ASTMethod(method),
            value=value,
            unit=ASTValueUnit(unit),
            operator=operator,
        )
        try:
            validate_or_raise(obs)
        except ASTValidationError as exc:
            warnings.append(f"{isolate_id}/{antimicrobial}: {exc.reason}")
            continue
        demo_iso = store.isolates.get(isolate_id)
        if demo_iso is None:
            warnings.append(f"{isolate_id}: isolate vanished from the registry")
            continue
        organism = get_organism(demo_iso.tax_id)
        if organism is None:
            warnings.append(f"{isolate_id}: unknown tax_id {demo_iso.tax_id}")
            continue
        scope = ";".join(
            s for s in (organism.scientific_name, organism.organism_group) if s
        )
        interp = interpret_observation(
            obs, scope, store.breakpoints, provider=StandardProvider.EUCAST
        )
        store.interpretations.setdefault(isolate_id, []).append(interp)
        loaded += 1
    return {
        **summary,
        "ast_panel_loaded": loaded,
        "warnings": warnings,
        "provider_used": "EUCAST 16.1 (SYNTHETIC DEMO rows)",
    }


def _parse_reported(reported: str):
    from pharmaml.amr.ast import parse_reported_value

    try:
        return parse_reported_value(reported)
    except ASTValidationError:
        return float(reported.strip()), parse_operator("")


# ---------------------------------------------------------------------------
# Breakpoints (module 5)
# ---------------------------------------------------------------------------


@router.get("/breakpoints/providers")
def breakpoint_providers(request: Request) -> dict:
    store = _store(request)
    return {
        "tables": store.breakpoints.summary(),
        "license_note": (
            "the shipped tables are SYNTHETIC DEMO structure references — "
            "licensed verified EUCAST/CLSI/FDA data imports through the "
            "owner-managed load_table lane; no licensed content is "
            "redistributed by this toolkit"
        ),
    }


@router.post("/ast/interpret")
def interpret_ast(body: InterpretRequest, request: Request) -> dict:
    """Interpret raw observations through the versioned engine.

    Every observation is validated first (honest 422s), matched to its
    isolate's organism scope chain, and interpreted against the ONE
    requested provider table — no cross-standard fallback.
    """
    store = _store(request)
    interpretations = []
    warnings: list[str] = []
    for i, obs_in in enumerate(body.observations):
        iso = store.isolates.get(obs_in.isolate_id)
        if iso is None:
            raise HTTPException(
                422,
                f"observation {i}: unknown isolate_id {obs_in.isolate_id!r} "
                "— register the isolate first",
            )
        organism = get_organism(iso.tax_id)
        if organism is None:
            raise HTTPException(422, f"isolate {iso.isolate_id}: unknown tax_id")
        try:
            operator = parse_operator(obs_in.operator)
        except ASTValidationError as exc:
            raise HTTPException(422, f"observation {i}: {exc.reason}") from exc
        obs = ASTObservation(
            isolate_id=obs_in.isolate_id,
            antimicrobial=obs_in.antimicrobial,
            method=obs_in.method,
            value=obs_in.value,
            unit=obs_in.unit,
            operator=operator,
            performed_at=obs_in.performed_at,
            instrument=obs_in.instrument,
        )
        try:
            validate_or_raise(obs)
        except ASTValidationError as exc:
            raise HTTPException(422, f"observation {i}: {exc.reason}") from exc
        if obs_in.method == ASTMethod.BROTH_MICRODILUTION and operator.value and obs.value != round(obs.value):
            # a censored bound off the dilution ladder is a report-reading
            # suspect — warn, never block, never silently round
            warnings.append(
                f"observation {i}: censored bound {operator.value}{obs.value:g} "
                "is off the two-fold dilution ladder — check the reported value"
            )
        scope = ";".join(
            s for s in (organism.scientific_name, organism.organism_group) if s
        )
        try:
            interp = interpret_observation(
                obs, scope, store.breakpoints,
                provider=body.provider, table_version=body.table_version,
            )
        except KeyError as exc:
            raise HTTPException(422, str(exc)) from exc
        store.interpretations.setdefault(obs_in.isolate_id, []).append(interp)
        interpretations.append(interp.as_dict())
    return {
        "total": len(interpretations),
        "interpretations": interpretations,
        "warnings": warnings,
        "boundary": RESEARCH_BOUNDARY,
    }


# ---------------------------------------------------------------------------
# Resistance classification (module 6)
# ---------------------------------------------------------------------------


@router.post("/resistance/classify")
def classify_resistance(body: ResistanceRequest, request: Request) -> dict:
    store = _store(request)
    iso = store.isolates.get(body.isolate_id)
    if iso is None:
        raise HTTPException(404, f"unknown isolate_id {body.isolate_id!r}")
    organism = get_organism(iso.tax_id)
    if organism is None:
        raise HTTPException(422, f"isolate {iso.isolate_id}: unknown tax_id {iso.tax_id}")
    interps = tuple(store.interpretations.get(body.isolate_id, ()))
    genes = store.gene_calls.get(body.isolate_id, ())
    evidence = PhenotypeEvidenceInput(
        interpretations=interps, genotype_genes=tuple(genes)
    )
    calls = classify_phenotypes(iso, organism.scientific_name, evidence)
    out = [c.as_dict() for c in calls]
    if body.include_mdr:
        cats = organism_categories_for(organism.scientific_name)
        mdr, xdr, pdr = classify_mdr(iso, evidence, cats)
        out.extend([mdr.as_dict(), xdr.as_dict(), pdr.as_dict()])
    return {
        "isolate_id": body.isolate_id,
        "organism": organism.scientific_name,
        "calls": out,
        "boundary": RESEARCH_BOUNDARY,
    }


# ---------------------------------------------------------------------------
# Genomics import (module 7)
# ---------------------------------------------------------------------------


@router.post("/genomics/import")
def import_genomics(body: GenomicsIn, request: Request) -> dict:
    store = _store(request)
    iso = store.isolates.get(body.isolate_id)
    if iso is None:
        raise HTTPException(404, f"unknown isolate_id {body.isolate_id!r}")
    organism = get_organism(iso.tax_id)
    if organism is None:
        raise HTTPException(422, f"isolate {iso.isolate_id}: unknown tax_id {iso.tax_id}")
    try:
        if body.format == "amrfinder_tsv":
            result = parse_amrfinder_tsv(body.text)
        else:
            result = parse_resfinder_json(body.text)
    except GenomicsImportError as exc:
        raise HTTPException(422, exc.reason) from exc
    result = assess_scope(result, organism.scientific_name)
    store.gene_calls[body.isolate_id] = tuple(
        g.gene_symbol for g in result.gene_calls
    )
    store.gene_call_details[body.isolate_id] = tuple(
        g.as_dict() for g in result.gene_calls
    )
    discordance = discordance_report(
        result.gene_calls,
        tuple(store.interpretations.get(body.isolate_id, ())),
    )
    return {
        "isolate_id": body.isolate_id,
        "organism": organism.scientific_name,
        "import": result.as_dict(),
        "discordance": discordance,
        "boundary": RESEARCH_BOUNDARY,
    }


# ---------------------------------------------------------------------------
# Genome-assembly upload (part26 Phase 12 — the real file-upload lane)
# ---------------------------------------------------------------------------


@router.post("/isolates/{isolate_id}/genomes/upload")
async def upload_genome(
    isolate_id: str, request: Request, file: UploadFile = File(...)
) -> dict:
    """Upload a validated genome-assembly file for one isolate.

    The validated formats: FASTA/FA/FNA and GenBank/GBK/GBFF
    (extension AND content must agree).  FASTQ is refused — no
    validated read-processing workflow ships, so raw reads are never
    accepted; archives are refused (extract offline first); nothing
    uploaded is ever executed or extracted.  The original is hashed
    (sha256) and retained immutably beside its parsed normalized
    representation, with provenance linked to the isolate + organism
    taxonomy.  Duplicates (same isolate + same sha256) are FLAGGED
    with the earlier upload id — never merged.
    """
    store = _store(request)
    iso = store.isolates.get(isolate_id)
    if iso is None:
        raise HTTPException(404, f"unknown isolate_id {isolate_id!r}")
    organism = get_organism(iso.tax_id)
    if organism is None:
        raise HTTPException(422, f"isolate {iso.isolate_id}: unknown tax_id {iso.tax_id}")
    if len(store.genome_uploads) >= MAX_SESSION_UPLOADS:
        raise HTTPException(
            422,
            f"the session upload cap ({MAX_SESSION_UPLOADS} files) is "
            "reached — restart the session or audit the retained "
            "uploads first",
        )
    data = await file.read()
    try:
        normalized = normalize_genome_upload(file.filename or "", data)
    except GenomeUploadError as exc:
        raise HTTPException(exc.status, exc.reason) from exc
    upload_id = f"GU-{len(store.genome_uploads) + 1:06d}"
    record = new_upload_record(
        upload_id=upload_id,
        isolate_id=isolate_id,
        tax_id=iso.tax_id,
        organism_name=organism.scientific_name,
        normalized=normalized,
    )
    stored = store.add_genome_upload(record, data)
    return {
        **stored,
        "raw_retained": True,
        "boundary": RESEARCH_BOUNDARY,
    }


@router.get("/genomes/uploads")
def list_genome_uploads(request: Request) -> dict:
    """The session's genome-upload provenance records (newest last).

    Every accepted upload is re-checkable after the fact: isolate +
    organism, filename, format, sha256, parser version, the parsed
    normalized summary, and the duplicate flags.  The retained
    original bytes are held in the session store beside these records
    (the raw lane reports the retained byte total).
    """
    store = _store(request)
    return {
        "uploads": store.genome_uploads,
        "total": len(store.genome_uploads),
        "retained_bytes": sum(len(v) for v in store.genome_upload_raw.values()),
        "parser_version": GENOME_UPLOAD_PARSER_VERSION,
        "max_session_uploads": MAX_SESSION_UPLOADS,
        "boundary": RESEARCH_BOUNDARY,
    }


# ---------------------------------------------------------------------------
# Antibiogram + surveillance (module 8)
# ---------------------------------------------------------------------------


@router.post("/antibiogram")
def antibiogram(body: AntibiogramRequest, request: Request) -> dict:
    store = _store(request)
    isolates = store.isolates.list()
    all_interps: list[ASTInterpretation] = []
    for rows in store.interpretations.values():
        all_interps.extend(rows)
    organism_names = {}
    for iso in isolates:
        org = get_organism(iso.tax_id)
        organism_names[iso.tax_id] = org.scientific_name if org else f"taxid:{iso.tax_id}"
    try:
        result = build_antibiogram(
            tuple(isolates), tuple(all_interps), organism_names,
            AntibiogramPolicy(
                window_start=body.window_start,
                window_end=body.window_end,
                min_denominator=body.min_denominator,
                suppress_small_cells=body.suppress_small_cells,
            ),
        )
    except EpidemiologyError as exc:
        raise HTTPException(422, exc.reason) from exc
    return result


@router.post("/surveillance/import")
def import_surveillance(body: SurveillanceIn) -> dict:
    try:
        records = parse_surveillance_csv(body.csv_text)
    except EpidemiologyError as exc:
        raise HTTPException(422, exc.reason) from exc
    return {
        "records": [r.as_dict() for r in records],
        "summary": surveillance_summary(records),
    }


# ---------------------------------------------------------------------------
# Machine learning (module 9 — the part24 Batch 5 training lane)
# ---------------------------------------------------------------------------


@router.get("/ml/tasks")
def ml_tasks() -> dict:
    """The supported organism × antimicrobial training tasks."""
    tasks = supported_tasks()
    return {
        "total": len(tasks),
        "tasks": tasks,
        "note": (
            "the feature gene sets come verbatim from the resistance "
            "engine's genotype marker vocabulary; cohorts are SYNTHETIC "
            "demo data (seeded, clearly labelled) — no clinical claim"
        ),
        "boundary": RESEARCH_BOUNDARY,
    }


@router.post("/ml/cohort")
def generate_cohort(body: MlCohortIn, request: Request) -> dict:
    """Generate + load the clearly-labelled SYNTHETIC ML cohort."""
    store = _store(request)
    try:
        cohort, summary = generate_ml_cohort(
            tax_id=body.tax_id,
            antimicrobial=body.antimicrobial,
            n_subjects=body.n_subjects,
            seed=body.seed,
        )
    except AMRMLError as exc:
        raise HTTPException(422, exc.reason) from exc
    store.ml_cohort = cohort
    store.ml_cohort_summary = summary
    return {
        **summary,
        "cohort_loaded": True,
        "n_ml_runs_so_far": len(store.ml_runs),
    }


@router.post("/ml/train")
def train_ml(body: MlTrainIn, request: Request) -> dict:
    """Train the leakage-controlled genotype→phenotype model per spec."""
    store = _store(request)
    if not store.ml_cohort:
        raise HTTPException(
            404,
            "no ML cohort in this session — generate one via "
            "/api/v1/amr/ml/cohort first",
        )
    spec = AMRModelRunSpec(
        organism=body.organism,
        antimicrobial=body.antimicrobial,
        feature_set=body.feature_set,
        split_policy=body.split_policy,
        label_source=body.label_source,
        notes=body.notes,
    )
    try:
        result = train_resistance_model(
            spec, store.ml_cohort,
            holdout_fraction=body.holdout_fraction,
        )
    except AMRMLError as exc:
        raise HTTPException(422, exc.reason) from exc
    payload = result.as_dict()
    payload["cohort"] = store.ml_cohort_summary
    payload["run_index"] = len(store.ml_runs) + 1
    payload["boundary"] = RESEARCH_BOUNDARY
    store.ml_runs.append(payload)
    return payload


# ---------------------------------------------------------------------------
# part26 R20 — the Bacteriology & AMR figure families (Phases 11 + 12)
# ---------------------------------------------------------------------------

#: The eight R20+R22 figure families ``viz/amr_plots.py`` ships, served
#: through the shared ``export_figure`` four-format stack + the
#: artifact store (the DOCK-4 / R17 figure-family pattern).  Every
#: interpretation-derived family draws the SESSION's accumulated
#: interpretations; the surveillance family takes the import lane's
#: records back (they are not session-stored); the ML family draws the
#: latest run's exposed per-row evaluation scores — never a fabricated
#: curve from the aggregate AUROC float; the concordance family joins
#: the session's imported gene-call sets (with their resistance
#: classes) against the called interpretations.
AMR_FIGURE_FAMILIES: tuple[str, ...] = (
    "ast-heatmap",
    "mic-distribution",
    "antibiogram-stacked",
    "resistance-prevalence",
    "surveillance-trend",
    "genome-qc",
    "amr-ml-roc",
    "gene-phenotype-concordance",
)
_AMR_FIGURE_EXTENSIONS = {
    "PNG": ".png", "SVG": ".svg", "TIFF": ".tiff", "JPEG": ".jpg",
}
_AMR_FIGURE_CONTENT_TYPES = {
    ".png": "image/png", ".svg": "image/svg+xml",
    ".tiff": "image/tiff", ".jpg": "image/jpeg",
}
_MAX_SURVEILLANCE_FIGURE_ROWS = 400


class AmrFigureRequest(BaseModel):
    """One AMR figure render across the eight R20+R22 families.

    The interpretation-derived families (ast-heatmap,
    mic-distribution, antibiogram-stacked, resistance-prevalence) and
    the session families (genome-qc over the validated uploads,
    amr-ml-roc over the latest training run's score rows,
    gene-phenotype-concordance over the imported gene-call sets joined
    to the called interpretations) read the session store; only
    surveillance-trend takes explicit rows — the surveillance import
    lane answers records without storing them, so the client passes
    them back here.  The request body stays empty for every family
    except surveillance-trend.
    """

    surveillance_rows: list[dict[str, Any]] | None = Field(
        default=None, min_length=1, max_length=_MAX_SURVEILLANCE_FIGURE_ROWS,
    )
    title: str | None = Field(default=None, max_length=120)
    format: Literal["PNG", "SVG", "TIFF", "JPEG"] = "PNG"
    dpi: int = Field(default=150, ge=72, le=300)


def _all_interpretations(store: AmrSessionStore) -> list:
    return [
        interp
        for rows in store.interpretations.values()
        for interp in rows
    ]


def _render_amr_figure(
    family: str, req: AmrFigureRequest, store: AmrSessionStore,
) -> Any:
    """Dispatch one family onto its REAL engine (matplotlib Figure)."""
    title_kwargs: dict[str, Any] = (
        {} if req.title is None else {"title": req.title}
    )
    if family in (
        "ast-heatmap", "antibiogram-stacked", "resistance-prevalence",
        "mic-distribution",
    ):
        interps = _all_interpretations(store)
        if family == "ast-heatmap":
            return plot_ast_sir_heatmap(interps, **title_kwargs)
        if family == "antibiogram-stacked":
            return plot_antibiogram_stacked(interps, **title_kwargs)
        if family == "resistance-prevalence":
            return plot_resistance_prevalence(interps, **title_kwargs)
        return plot_mic_distribution(
            [i.observation for i in interps], **title_kwargs
        )
    if family == "surveillance-trend":
        if req.surveillance_rows is None:
            raise DataValidationError(
                "the surveillance-trend family needs surveillance_rows — "
                "the records the /api/v1/amr/surveillance/import lane "
                "answered (they are not session-stored; pass them back)"
            )
        records = parse_surveillance_rows(req.surveillance_rows)
        return plot_surveillance_trend(records, **title_kwargs)
    if family == "genome-qc":
        return plot_genome_qc(store.genome_uploads, **title_kwargs)
    if family == "gene-phenotype-concordance":
        return plot_gene_phenotype_concordance(
            {k: v for k, v in store.gene_calls.items()},
            {k: v for k, v in store.gene_call_details.items()},
            {k: list(v) for k, v in store.interpretations.items()},
            **title_kwargs,
        )
    # amr-ml-roc — the latest run's exposed per-row evaluation scores
    if not store.ml_runs:
        raise DataValidationError(
            "no ML run in this session — generate a cohort and train via "
            "/api/v1/amr/ml/cohort + /api/v1/amr/ml/train first"
        )
    latest = store.ml_runs[-1]
    score_rows = latest.get("score_rows") or []
    return plot_amr_ml_roc(
        score_rows,
        decision_threshold=latest.get("decision_threshold"),
        **title_kwargs,
    )


def _amr_figure_meta(
    family: str, store: AmrSessionStore, req: AmrFigureRequest,
) -> dict[str, Any]:
    """The stats companion riding the artifact metadata (the R17
    precedent — the headline numbers survive the download lane)."""
    if family in (
        "ast-heatmap", "antibiogram-stacked", "resistance-prevalence",
        "mic-distribution",
    ):
        interps = _all_interpretations(store)
        if family == "ast-heatmap":
            return ast_sir_matrix(interps).as_dict()
        if family == "antibiogram-stacked":
            return antibiogram_stack_stats(interps).as_dict()
        if family == "resistance-prevalence":
            return resistance_prevalence_stats(interps).as_dict()
        return mic_distribution_stats(
            [i.observation for i in interps]
        ).as_dict()
    if family == "genome-qc":
        return genome_qc_stats(store.genome_uploads).as_dict()
    if family == "gene-phenotype-concordance":
        return gene_phenotype_concordance_stats(
            {k: v for k, v in store.gene_calls.items()},
            {k: v for k, v in store.gene_call_details.items()},
            {k: list(v) for k, v in store.interpretations.items()},
        ).as_dict()
    if family == "amr-ml-roc":
        latest = store.ml_runs[-1] if store.ml_runs else {}
        return amr_ml_roc_stats(latest.get("score_rows") or []).as_dict()
    if family == "surveillance-trend":
        if req.surveillance_rows:
            return surveillance_trend_stats(
                parse_surveillance_rows(req.surveillance_rows)
            ).as_dict()
        return {}
    return {}


@router.post("/figures/{family}")
def amr_figure(family: str, req: AmrFigureRequest, request: Request) -> dict:
    """Render one Bacteriology & AMR figure family as a registered
    artifact (part26 R20 — the workflow-owned chart lane).

    Each family renders through the REAL engine then rides the shared
    ``export_figure`` four-format stack + the artifact store (the
    digest-verified download lane every figure family follows).  The
    stats companion rides the artifact metadata so the headline
    numbers (category counts, denominators, CIs, AUROCs) survive the
    download.
    """
    if family not in AMR_FIGURE_FAMILIES:
        raise DataValidationError(
            f"unknown AMR figure family {family!r}; the served families "
            f"are: {', '.join(AMR_FIGURE_FAMILIES)}"
        )
    store = _store(request)
    try:
        figure = _render_amr_figure(family, req, store)
        extension = _AMR_FIGURE_EXTENSIONS[req.format]
        with tempfile.TemporaryDirectory(prefix="pharmaml-amr-fig-") as tmp:
            target = Path(tmp) / f"figure{extension}"
            result = export_figure(figure, target, dpi=float(req.dpi))
            data = target.read_bytes()
    except (DependencyError, DataValidationError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    meta: dict[str, Any] = {
        "family": family,
        "format": result.format,
        "width": result.width,
        "height": result.height,
        "dpi": req.dpi,
        "export_warnings": list(result.warnings or []),
    }
    meta.update(_amr_figure_meta(family, store, req))
    artifact_store = request.app.state.artifact_store
    record = artifact_store.register(
        kind="figure",
        filename=f"amr-{family}{extension}",
        content_type=_AMR_FIGURE_CONTENT_TYPES[extension],
        data=data,
        meta=meta,
        provenance={"workflow": "bacteriology-amr"},
    )
    return {"family": family, "artifact": record.view()}


# ---------------------------------------------------------------------------
# Export (module 10)
# ---------------------------------------------------------------------------


class AmrExportIn(BaseModel):
    """The optional report-export body — the locale knob (part30 Phase 8).

    The body is OPTIONAL end-to-end: a POST without a body (every
    pre-phase-8 caller) defaults to ``"en"`` and behaves exactly as
    before; an unknown locale token fails pydantic validation with a
    422 instead of silently falling back.
    """

    locale: Locale = DEFAULT_LOCALE


@router.post("/export/report")
def export_report(request: Request, body: AmrExportIn | None = None) -> dict:
    """The analysis export: full manifest + sha256 digest (module 10).

    The JSON payload carries the session's isolates, raw observations +
    interpretations (both sides — reproducibility), resistance calls,
    genomics imports and the antibiogram, each section stating its
    engine/table versions. The sha256 is over the canonical JSON bytes.

    (part30 Phase 8) ``body.locale`` renders the companion PDF report
    in that locale (``"en"`` — the classic English document; ``"fa-IR"``
    — Persian through the bundled Vazirmatn lane).  DIGEST CONTRACT:
    the locale is a RENDERING knob only — it never enters ``payload``,
    so the canonical JSON and its sha256 digest are IDENTICAL for the
    same session whether the caller exports en or fa-IR (the i18n
    tests pin this by freezing the timestamp and comparing both
    lanes' digests).  Only the response ``note``, the PDF's rendered
    strings and the artifact ``meta.locale`` change with the body.
    """
    locale = body.locale if body is not None else DEFAULT_LOCALE
    store = _store(request)
    now = datetime.now(timezone.utc).isoformat()
    isolates = store.isolates.list()
    sections: dict[str, Any] = {
        "isolates": [i.as_dict() for i in isolates],
        "interpretations": {
            k: [x.as_dict() for x in v] for k, v in store.interpretations.items()
        },
        "gene_calls": {k: list(v) for k, v in store.gene_calls.items()},
    }
    payload = {
        "report_type": "bacteriology-amr-session-export",
        "schema_version": "1",
        "generated_at": now,
        "engine_version": AMR_ENGINE_VERSION,
        "boundary": RESEARCH_BOUNDARY,
        "manifest": {
            "n_isolates": len(isolates),
            "n_interpretations": sum(
                len(v) for v in store.interpretations.values()
            ),
            "n_gene_call_sets": len(store.gene_calls),
            "software_version": AMR_ENGINE_VERSION,
            "config_hash": hashlib.sha256(
                json.dumps(MODULE_STATUS, sort_keys=True).encode()
            ).hexdigest(),
            "exclusions": (
                "no isolates excluded from this export; the antibiogram "
                "policy's first-isolate exclusions are stated in its own "
                "methodology block"
            ),
        },
        "sections": sections,
    }
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    digest = hashlib.sha256(canonical.encode()).hexdigest()
    from pharmaml.amr.report import build_amr_pdf_report

    try:
        pdf_artifact = build_amr_pdf_report(
            payload,
            request.app.state.artifact_store,
            payload_sha256=digest,
            locale=locale,
        )
    except DependencyError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {
        "payload": payload,
        "sha256": digest,
        "locale": locale,
        "note": tr("route.note", locale),
        "artifact": pdf_artifact,
    }


# ---------------------------------------------------------------------------
# The part25 Phase-16 lanes: the workspace audit + the data-driven
# taxonomy import (items 93–102 / 95)
# ---------------------------------------------------------------------------


@router.get("/workspace-audit")
def get_workspace_audit() -> dict:
    """The executable part25 Phase-16 audit — items 93–102, live.

    One finding per item with its verdict, live evidence and honest
    gaps; the summary counts the verdicts and surfaces the limitations
    (CARD/RGI license gate, unsupported FASTQ, synthetic demo tables)
    so nothing is laundered into a silent pass.
    """
    report = workspace_audit_report()
    report["boundary"] = RESEARCH_BOUNDARY
    return report


@router.post("/taxonomy/import")
def taxonomy_import(body: TaxonomyImportIn, request: Request) -> dict:
    """Import an owner-supplied taxonomy extract (item 95, offline).

    Two lanes: NCBI taxdump (``names_dmp`` + ``nodes_dmp`` — the
    public-domain reference format) or BacDive-style JSON (``content``
    — CC BY 4.0, attribution required).  Both enforce the byte/record
    caps; malformed payloads are refused with 422 and the stated
    reason; name conflicts against the seed catalog are REPORTED for
    the operator, never silently overwritten.  Imported rows arrive
    WHO-BPPL-free: the priority tier never rides a taxonomy import.
    """
    store = _store(request)
    rejects: list[dict] = []
    try:
        if body.source == "ncbi_taxdump":
            if not body.names_dmp or not body.nodes_dmp:
                raise HTTPException(
                    422,
                    "the ncbi_taxdump lane needs both names_dmp and "
                    "nodes_dmp (the pair describes the same taxa)",
                )
            rows = import_ncbi_taxdump(body.names_dmp, body.nodes_dmp)
        else:
            if not body.content:
                raise HTTPException(422, "the bacdive_json lane needs content")
            rows, rejects = import_bacdive_json(body.content)
    except (NcbiTaxdumpError, BacdiveRecordError) as exc:
        raise HTTPException(422, str(exc)) from exc
    report = merge_imported_organisms(rows, body.source, rejects=rejects)
    payload = report.as_dict()
    payload["import_index"] = len(store.taxonomy_imports) + 1
    payload["boundary"] = RESEARCH_BOUNDARY
    payload["caps"] = {
        "max_bytes": IMPORT_LIMITS.max_bytes,
        "max_records": IMPORT_LIMITS.max_records,
        "note": "offline owner-supplied extracts only — never a live fetch",
    }
    store.taxonomy_imports.append(payload)
    return payload


@router.get("/taxonomy/imports")
def taxonomy_imports(request: Request) -> dict:
    """The session's taxonomy-import history (newest last)."""
    store = _store(request)
    return {
        "n_imports": len(store.taxonomy_imports),
        "imports": store.taxonomy_imports,
        "sources": {
            key: {
                "license": rec.license,
                "attribution": rec.attribution,
                "source_url": rec.source_url,
            }
            for key, rec in sorted(SOURCE_LICENSES.items())
        },
    }
