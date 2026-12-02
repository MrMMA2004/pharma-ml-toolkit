"""The Bacteriology & AMR domain models — part24 Stage 3.

The typed contracts for the tenth workspace (``bacteriology-amr``).
Design rules fixed by the part24 prompt (§2.4, Stage 3, Stage 5):

* **Raw observations are immutable** (frozen dataclasses); interpretation
  lives in a separate, versioned, reproducible layer — never a mutation of
  the raw record.
* **Provenance rides every imported reference row** (provider, release,
  version, retrieved-at, checksum, license, attribution, source URL,
  schema version) — a catalog row without provenance is a bug.
* **EUCAST ``I`` means *Susceptible, increased exposure*** and is never
  mapped to CLSI "Intermediate"; category semantics belong to the
  provider that produced them (``category_system`` on every
  interpretation).
* Genotype evidence and phenotype AST stay **separate evidence classes**
  (`ResistanceEvidence.origin``); nothing auto-resolves discordance.

This module is deliberately framework-free (dataclasses + enums only) so
the FastAPI layer, the engine modules and the tests all share ONE type
source — the same one-DTO-source rule the rest of the toolkit follows.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime, timezone
from enum import Enum

# ---------------------------------------------------------------------------
# Provenance (part24 Stage 3: "provenance and versioning on all imported
# reference data")
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class ProvenanceRecord:
    """Where a reference table / catalog came from, pinned and checkable."""

    provider: str
    release: str
    version: str
    retrieved_at: date
    license: str
    attribution: str
    source_url: str
    schema_version: str = "1"
    #: sha256 hex of the canonical payload the record was built from
    #: ("" when the row is engine-seeded synthetic demo data).
    checksum: str = ""
    #: True when the row is a clearly-labelled synthetic demo row (never
    # redistributed as licensed reference data).
    synthetic_demo: bool = False

    def as_dict(self) -> dict:
        return {
            "provider": self.provider,
            "release": self.release,
            "version": self.version,
            "retrieved_at": self.retrieved_at.isoformat(),
            "license": self.license,
            "attribution": self.attribution,
            "source_url": self.source_url,
            "schema_version": self.schema_version,
            "checksum": self.checksum,
            "synthetic_demo": self.synthetic_demo,
        }


# ---------------------------------------------------------------------------
# Taxonomy / organisms (part24 §2.2)
# ---------------------------------------------------------------------------


class GramStain(str, Enum):
    POSITIVE = "positive"
    NEGATIVE = "negative"
    VARIABLE = "variable"
    NOT_APPLICABLE = "not_applicable"  # e.g. mycobacteria (acid-fast, not Gram)


class OxygenRequirement(str, Enum):
    AEROBIC = "aerobic"
    FACULTATIVE_ANAEROBE = "facultative_anaerobe"
    ANAEROBIC = "anaerobe"
    MICROAEROPHILIC = "microaerophilic"


#: WHO Bacterial Priority Pathogens List 2024 tiers — a PUBLIC-HEALTH
#: priority label for pathogen families, explicitly NOT an isolate
#: susceptibility result (part24 §2.3: "WHO BPPL priority ... is not the
#: AST result of an isolate").
class BPPLTier(str, Enum):
    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    NOT_LISTED = "not_listed"


@dataclass(frozen=True)
class Organism:
    """A catalog organism: NCBI TaxID-keyed, lineage-carrying.

    Gram stain and morphology are METADATA, never the primary taxonomy
    key (part24 Stage 3); species complexes / subspecies are modelled as
    their own rows when they matter clinically.
    """

    tax_id: int
    scientific_name: str
    genus: str
    species: str
    family: str
    gram_stain: GramStain
    oxygen_requirement: OxygenRequirement
    morphology: str
    synonyms: tuple[str, ...] = ()
    #: "complex" / "spp." group rows this organism belongs to, if any.
    organism_group: str = ""
    #: WHO BPPL 2024 family-tier summary (public-health priority only).
    bppl_tier: BPPLTier = BPPLTier.NOT_LISTED
    #: free-text note carrying the BPPL drug-class context where the
    #: listing is drug-class-scoped (e.g. "carbapenem-resistant").
    bppl_context: str = ""
    subspecies: str = ""
    taxonomy_source: str = "NCBI Taxonomy (seed summary; verify on sync)"
    provenance: ProvenanceRecord = field(
        default_factory=lambda: ProvenanceRecord(
            provider="pharmaml-seed",
            release="part24-seed",
            version="1",
            retrieved_at=date(2026, 12, 2),
            license="internal seed — verify against NCBI Taxonomy/BacDive on sync",
            attribution="PharmaML seed catalog (part24 §2.2 list)",
            source_url="https://www.ncbi.nlm.nih.gov/datasets/taxonomy/",
            synthetic_demo=True,
        )
    )

    def as_dict(self) -> dict:
        return {
            "tax_id": self.tax_id,
            "scientific_name": self.scientientific_name if False else self.scientific_name,
            "genus": self.genus,
            "species": self.species,
            "subspecies": self.subspecies,
            "family": self.family,
            "gram_stain": self.gram_stain.value,
            "oxygen_requirement": self.oxygen_requirement.value,
            "morphology": self.morphology,
            "synonyms": list(self.synonyms),
            "organism_group": self.organism_group,
            "bppl_tier": self.bppl_tier.value,
            "bppl_context": self.bppl_context,
            "taxonomy_source": self.taxonomy_source,
            "provenance": self.provenance.as_dict(),
        }


# ---------------------------------------------------------------------------
# Specimens / isolates (part24 module 2)
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class Specimen:
    kind: str  # e.g. "blood culture", "urine", "sputum"
    source_site: str = ""
    collected_at: date | None = None
    #: geography at an appropriate privacy level (country/region — never
    #: patient-identifying detail).
    geography: str = ""

    def as_dict(self) -> dict:
        return {
            "kind": self.kind,
            "source_site": self.source_site,
            "collected_at": self.collected_at.isoformat() if self.collected_at else None,
            "geography": self.geography,
        }


@dataclass(frozen=True)
class Isolate:
    """A registered isolate: stable ID, organism, specimen, provenance.

    Duplicate detection keys off the natural key (organism + specimen +
    subject + collection date) — the registry FLAGS duplicates, it never
    silently merges them (part24 Stage 4).
    """

    isolate_id: str
    tax_id: int
    specimen: Specimen
    subject_label: str = ""  # de-identified subject/patient cohort label
    lab_id: str = ""
    accession: str = ""
    genome_assembly: str = ""
    registered_at: datetime = field(
        default_factory=lambda: datetime.now(timezone.utc)
    )

    def duplicate_key(self) -> tuple:
        return (
            self.tax_id,
            self.specimen.kind,
            self.specimen.source_site,
            self.subject_label,
            self.specimen.collected_at,
        )

    def as_dict(self) -> dict:
        return {
            "isolate_id": self.isolate_id,
            "tax_id": self.tax_id,
            "specimen": self.specimen.as_dict(),
            "subject_label": self.subject_label,
            "lab_id": self.lab_id,
            "accession": self.accession,
            "genome_assembly": self.genome_assembly,
            "registered_at": self.registered_at.isoformat(),
        }


# ---------------------------------------------------------------------------
# Antimicrobials (part24 module 3)
# ---------------------------------------------------------------------------


class AWaReGroup(str, Enum):
    ACCESS = "Access"
    WATCH = "Watch"
    RESERVE = "Reserve"
    NOT_CLASSIFIED = "NotClassified"


@dataclass(frozen=True)
class Antimicrobial:
    generic_name: str
    drug_class: str  # e.g. "carbapenem beta-lactam"
    mechanism: str  # e.g. "cell-wall synthesis inhibition (PBP binding)"
    aware_group: AWaReGroup = AWaReGroup.NOT_CLASSIFIED
    aliases: tuple[str, ...] = ()
    #: which resistance-rule categories this agent represents (part24
    #: Stage 6 / Magiorakos-style category coverage) — e.g.
    #: ("carbapenems", "beta-lactam combination agents").
    rule_categories: tuple[str, ...] = ()
    aware_provenance: str = (
        "WHO AWaRe 2023 (seed summary; verify against the WHO publication on sync)"
    )

    def as_dict(self) -> dict:
        return {
            "generic_name": self.generic_name,
            "drug_class": self.drug_class,
            "mechanism": self.mechanism,
            "aware_group": self.aware_group.value,
            "aliases": list(self.aliases),
            "rule_categories": list(self.rule_categories),
            "aware_provenance": self.aware_provenance,
        }


# ---------------------------------------------------------------------------
# AST observations (part24 modules 4-5) — RAW, immutable
# ---------------------------------------------------------------------------


class ASTMethod(str, Enum):
    BROTH_MICRODILUTION = "broth_microdilution"
    DISK_DIFFUSION = "disk_diffusion"


class CensoringOperator(str, Enum):
    """MIC censoring semantics (part24 Stage 5: 'censoring operators')."""

    NONE = ""  # an exact measured dilution value
    LT = "<"  # below the lowest tested dilution
    LE = "≤"
    GT = ">"
    GE = "≥"


class ASTValueUnit(str, Enum):
    MG_L = "mg/L"  # MIC
    MM = "mm"  # zone diameter


@dataclass(frozen=True)
class ASTObservation:
    """One RAW susceptibility observation — immutable, un-interpreted.

    MIC values carry an optional censoring operator and are in mg/L;
    zone diameters are exact millimetre values. The pair (method, unit)
    must be consistent: broth microdilution ⇔ mg/L, disk diffusion ⇔ mm.
    """

    isolate_id: str
    antimicrobial: str
    method: ASTMethod
    value: float
    unit: ASTValueUnit
    operator: CensoringOperator = CensoringOperator.NONE
    performed_at: date | None = None
    instrument: str = ""
    replicate: int = 1
    qc_passed: bool | None = None

    def as_dict(self) -> dict:
        return {
            "isolate_id": self.isolate_id,
            "antimicrobial": self.antimicrobial,
            "method": self.method.value,
            "value": self.value,
            "unit": self.unit.value,
            "operator": self.operator.value,
            "performed_at": self.performed_at.isoformat() if self.performed_at else None,
            "instrument": self.instrument,
            "replicate": self.replicate,
            "qc_passed": self.qc_passed,
        }


# ---------------------------------------------------------------------------
# Breakpoint tables + interpretations (part24 module 5)
# ---------------------------------------------------------------------------


class StandardProvider(str, Enum):
    EUCAST = "EUCAST"
    CLSI = "CLSI"
    FDA = "FDA"


class ASTCategory(str, Enum):
    """Category values — provider-scoped, never cross-mapped.

    ``I`` is EUCAST "Susceptible, increased exposure" when
    ``category_system`` is EUCAST and CLSI "Intermediate" when CLSI; the
    engine stores the provider's OWN label and never converts by string
    similarity (part24 Stage 5).
    """

    S = "S"
    I = "I"
    R = "R"
    #: no applicable breakpoint row exists for the organism/drug/method
    #: combination in the selected table version.
    NO_BREAKPOINT = "NO_BREAKPOINT"
    #: the method/organism combination is outside the table's scope.
    NOT_APPLICABLE = "NOT_APPLICABLE"
    #: the observation was not tested / not reported.
    NOT_TESTED = "NOT_TESTED"
    #: the reported (censored) value cannot separate the categories for
    #: the matched breakpoint row — an explicit honest status.
    INSUFFICIENT_DATA = "INSUFFICIENT_DATA"


@dataclass(frozen=True)
class BreakpointRow:
    """One breakpoint table row, provider- and version-scoped.

    ``susceptible_max`` / ``resistant_min`` are in the row's native unit
    (mg/L for MIC rows, mm for zone rows — zone rows are INVERTED:
    S when zone >= susceptible_max, R when zone <= resistant_min).
    The I band is [i_min, i_max] (EUCAST: the increased-exposure band;
    CLSI: the intermediate band). Rows are either licensed imported data
    (checksum set, synthetic_demo False) or clearly-labelled synthetic
    demo rows for the offline demo lane.
    """

    row_id: str
    provider: StandardProvider
    table_version: str
    organism_scope: str  # species name, group ("Enterobacterales") ...
    antimicrobial: str
    method: ASTMethod
    unit: ASTValueUnit
    susceptible_max: float
    resistant_min: float
    #: the I band; for zone rows this is the increased-exposure band in
    #: mm (S at/above i_max's upper edge, R at/below resistant_min).
    i_min: float
    i_max: float
    effective_from: date
    effective_to: date | None
    footnote: str
    source_citation: str
    synthetic_demo: bool = True
    dosage_note: str = ""

    def as_dict(self) -> dict:
        return {
            "row_id": self.row_id,
            "provider": self.provider.value,
            "table_version": self.table_version,
            "organism_scope": self.organism_scope,
            "antimicrobial": self.antimicrobial,
            "method": self.method.value,
            "unit": self.unit.value,
            "susceptible_max": self.susceptible_max,
            "resistant_min": self.resistant_min,
            "i_min": self.i_min,
            "i_max": self.i_max,
            "effective_from": self.effective_from.isoformat(),
            "effective_to": self.effective_to.isoformat() if self.effective_to else None,
            "footnote": self.footnote,
            "source_citation": self.source_citation,
            "synthetic_demo": self.synthetic_demo,
            "dosage_note": self.dosage_note,
        }


@dataclass(frozen=True)
class ASTInterpretation:
    """A versioned, reproducible interpretation of one raw observation."""

    observation: ASTObservation
    category: ASTCategory
    #: the provider whose category semantics apply (EUCAST/CLSI/FDA).
    category_system: str
    category_label: str  # the provider's own human wording
    table_version: str
    breakpoint_row_id: str = ""
    footnote: str = ""
    explanation: str = ""
    #: the full audit trail: raw value + operator + unit, standard and
    # version, matched row, interpretation timestamp, software version.
    audit: dict = field(default_factory=dict)

    def as_dict(self) -> dict:
        return {
            "observation": self.observation.as_dict(),
            "category": self.category.value,
            "category_system": self.category_system,
            "category_label": self.category_label,
            "table_version": self.table_version,
            "breakpoint_row_id": self.breakpoint_row_id,
            "footnote": self.footnote,
            "explanation": self.explanation,
            "audit": self.audit,
        }


# ---------------------------------------------------------------------------
# Resistance phenotypes (part24 module 6)
# ---------------------------------------------------------------------------


class PhenotypeStatus(str, Enum):
    YES = "yes"
    NO = "no"
    INDETERMINATE = "indeterminate"
    INSUFFICIENT_COVERAGE = "insufficient_coverage"
    NOT_APPLICABLE = "not_applicable"  # organism out of the rule's scope


class EvidenceOrigin(str, Enum):
    PHENOTYPE_AST = "phenotype_ast"
    GENOTYPE_GENE = "genotype_gene"
    GENOTYPE_VARIANT = "genotype_variant"


@dataclass(frozen=True)
class ResistanceEvidence:
    origin: EvidenceOrigin
    statement: str  # e.g. "cefoxitin MIC 16 mg/L -> R (demo row demo-eu-16)"
    source_ref: str  # interpretation index / gene-call id

    def as_dict(self) -> dict:
        return {
            "origin": self.origin.value,
            "statement": self.statement,
            "source_ref": self.source_ref,
        }


@dataclass(frozen=True)
class ResistanceCall:
    """One resistance-phenotype ruling with its evidence and coverage."""

    phenotype: str  # "MRSA", "VRE", "ESBL", "CRE", "MDR", "XDR", "PDR" ...
    status: PhenotypeStatus
    evidence: tuple[ResistanceEvidence, ...] = ()
    #: how many rule categories were testable vs tested (MDR/XDR/PDR).
    categories_tested: int = 0
    categories_total: int = 0
    ruleset_version: str = ""
    citations: tuple[str, ...] = ()
    explanation: str = ""

    def as_dict(self) -> dict:
        return {
            "phenotype": self.phenotype,
            "status": self.status.value,
            "evidence": [e.as_dict() for e in self.evidence],
            "categories_tested": self.categories_tested,
            "categories_total": self.categories_total,
            "ruleset_version": self.ruleset_version,
            "citations": list(self.citations),
            "explanation": self.explanation,
        }


# ---------------------------------------------------------------------------
# AMR genomics (part24 module 7)
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class AMRGeneCall:
    """An acquired AMR gene detection from a tool adapter."""

    gene_symbol: str
    gene_family: str
    allele: str = ""
    class_of_resistance: str = ""
    coverage_percent: float | None = None
    identity_percent: float | None = None
    tool: str = ""
    database_version: str = ""
    contig: str = ""
    start: int | None = None
    end: int | None = None

    def as_dict(self) -> dict:
        return {
            "gene_symbol": self.gene_symbol,
            "gene_family": self.gene_family,
            "allele": self.allele,
            "class_of_resistance": self.class_of_resistance,
            "coverage_percent": self.coverage_percent,
            "identity_percent": self.identity_percent,
            "tool": self.tool,
            "database_version": self.database_version,
            "contig": self.contig,
            "start": self.start,
            "end": self.end,
        }


@dataclass(frozen=True)
class AMRVariantCall:
    """A chromosomal point mutation associated with resistance."""

    gene: str
    position: str  # e.g. "rpoB S450L" (the reference-position notation)
    change: str
    tool: str = ""
    database_version: str = ""

    def as_dict(self) -> dict:
        return {
            "gene": self.gene,
            "position": self.position,
            "change": self.change,
            "tool": self.tool,
            "database_version": self.database_version,
        }


@dataclass(frozen=True)
class GenomicsImportResult:
    """The honest result of one genomics adapter import.

    ``not_assessed_reason`` is set when the organism/database scope is
    not supported — absence of a detected gene is NEVER susceptibility.
    """

    gene_calls: tuple[AMRGeneCall, ...] = ()
    variant_calls: tuple[AMRVariantCall, ...] = ()
    tool: str = ""
    database_version: str = ""
    provenance: ProvenanceRecord | None = None
    notes: tuple[str, ...] = ()
    not_assessed_reason: str = ""

    def as_dict(self) -> dict:
        return {
            "gene_calls": [g.as_dict() for g in self.gene_calls],
            "variant_calls": [v.as_dict() for v in self.variant_calls],
            "tool": self.tool,
            "database_version": self.database_version,
            "provenance": self.provenance.as_dict() if self.provenance else None,
            "notes": list(self.notes),
            "not_assessed_reason": self.not_assessed_reason,
        }


# ---------------------------------------------------------------------------
# Epidemiology / antibiograms (part24 module 8)
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class AntibiogramRow:
    """One organism x antimicrobial antibiogram cell.

    Carries its denominator, a Wilson-score 95% CI on the susceptible
    proportion, and a suppression flag for cells below the policy's
    minimum denominator (part24 Stage 8: display denominator and
    uncertainty; suppress or flag small cells).
    """

    organism: str
    antimicrobial: str
    n_tested: int
    n_susceptible: int
    proportion_susceptible: float
    ci_low: float
    ci_high: float
    suppressed: bool
    first_isolate_policy: str
    time_window: str
    stratification: str = ""

    def as_dict(self) -> dict:
        return {
            "organism": self.organism,
            "antimicrobial": self.antimicrobial,
            "n_tested": self.n_tested,
            "n_susceptible": self.n_susceptible,
            "proportion_susceptible": round(self.proportion_susceptible, 4),
            "ci_low": round(self.ci_low, 4),
            "ci_high": round(self.ci_high, 4),
            "suppressed": self.suppressed,
            "first_isolate_policy": self.first_isolate_policy,
            "time_window": self.time_window,
            "stratification": self.stratification,
        }


@dataclass(frozen=True)
class SurveillanceRecord:
    """An imported aggregate surveillance row (GLASS / EARS-Net shaped).

    The ORIGINAL aggregation level is preserved — the engine never
    derives incidence from data lacking population/time denominators
    (part24 Stage 8).
    """

    source: str
    region: str
    period: str
    organism: str
    antimicrobial: str
    n_isolates_tested: int
    n_nonsusceptible: int | None = None
    proportion_nonsusceptible: float | None = None
    denominator_note: str = ""
    aggregation_level: str = "country-year"
    reported_metric: str = "proportion_nonsusceptible"

    def as_dict(self) -> dict:
        return {
            "source": self.source,
            "region": self.region,
            "period": self.period,
            "organism": self.organism,
            "antimicrobial": self.antimicrobial,
            "n_isolates_tested": self.n_isolates_tested,
            "n_nonsusceptible": self.n_nonsusceptible,
            "proportion_nonsusceptible": self.proportion_nonsusceptible,
            "denominator_note": self.denominator_note,
            "aggregation_level": self.aggregation_level,
            "reported_metric": self.reported_metric,
        }


# ---------------------------------------------------------------------------
# The AMR ML lane (part24 module 9) — the run-spec shape. The training
# lane itself ships in a later batch (honest status on /amr/status).
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class AMRModelRunSpec:
    """The prediction-task declaration for the AMR ML lane.

    The task must be organism-specific (never a universal mixed-organism
    classifier), split isolate/patient/clone/site/time-aware, with
    external validation kept separate from random holdout.
    """

    organism: str
    antimicrobial: str
    feature_set: str
    split_policy: str  # e.g. "isolate-level grouped by subject_label"
    label_source: str  # e.g. "EUCAST v16.1 interpretation of MIC"
    notes: str = ""

    def as_dict(self) -> dict:
        return {
            "organism": self.organism,
            "antimicrobial": self.antimicrobial,
            "feature_set": self.feature_set,
            "split_policy": self.split_policy,
            "label_source": self.label_source,
            "notes": self.notes,
        }


__all__ = [
    "AMRGeneCall",
    "AMRModelRunSpec",
    "AMRVariantCall",
    "ASTCategory",
    "ASTInterpretation",
    "ASTMethod",
    "ASTObservation",
    "ASTValueUnit",
    "AWaReGroup",
    "AntibiogramRow",
    "Antimicrobial",
    "BPPLTier",
    "BreakpointRow",
    "CensoringOperator",
    "EvidenceOrigin",
    "GenomicsImportResult",
    "GramStain",
    "Isolate",
    "Organism",
    "OxygenRequirement",
    "PhenotypeStatus",
    "ProvenanceRecord",
    "ResistanceCall",
    "ResistanceEvidence",
    "Specimen",
    "StandardProvider",
    "SurveillanceRecord",
]
