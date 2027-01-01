"""pharmaml.amr — the Bacteriology & Antimicrobial Resistance workspace
engine (part24, the tenth workspace ``bacteriology-amr``).

A research/laboratory data-analysis engine — explicitly NOT a clinical
diagnosis, treatment-selection or dosing system (the boundary is stated
in the ADR, the SKILL and every report).

Module map (part24's ten workflow modules):

* module 1  Organism & Taxonomy      → ``taxonomy`` (seed) +
  ``taxonomy_sources`` (the part25 Phase-16 data-driven NCBI taxdump /
  BacDive-JSON import lane, offline + license-recorded)
* module 2  Isolate Registry         → ``isolates``
* module 3  Antibiotic Catalog       → ``antibiotics`` +
  ``aware_sync`` (the offline WHO AWaRe verification sync lane)
* module 4  AST & MIC                → ``ast`` (raw validation)
* module 5  Breakpoint Engine        → ``breakpoints`` (EUCAST/CLSI/FDA
  providers, versioned, audit-trailed)
* module 6  Resistance Phenotype     → ``resistance`` (incl. the
  Magiorakos-framework MDR/XDR/PDR coverage arithmetic)
* module 7  AMR Genomics             → ``genomics`` (AMRFinderPlus /
  ResFinder adapters, NOT_ASSESSED gate, discordance report)
* module 8  Epidemiology             → ``epidemiology`` (antibiograms,
  surveillance import)
* module 9  AMR ML                   → ``ml`` (the leakage-controlled
  genotype→phenotype training lane over clearly-labelled SYNTHETIC
  cohorts) + ``models.AMRModelRunSpec`` (the task declaration)
* module 10 Reports & Export         → the API layer's export lanes
  (JSON/CSV with manifest + sha256) + ``report`` (the artifact-registered
  PDF report over the same session payload)
* the bilingual registry            → ``i18n`` (part30 Phase 8: the
  ``Literal["en", "fa-IR"]`` locale tokens + the 77-key string
  registry + ``tr``/``amr_locale_strings`` the report/route lanes and
  the fa UI translate through; the engine's computational surfaces
  stay locale-free)

The part25 Phase-16 audit (``workspace_audit``) verifies items 93–102
against this engine live — it reads this board and never re-declares
it.
"""

from __future__ import annotations

from . import (
    antibiotics,
    ast,
    aware_sync,
    breakpoints,
    epidemiology,
    genome_upload,
    genomics,
    i18n,
    isolates,
    ml,
    report,
    resistance,
    taxonomy,
    taxonomy_sources,
    workspace_audit,
)
from .models import (
    AMRGeneCall,
    AMRModelRunSpec,
    AMRVariantCall,
    AntibiogramRow,
    Antimicrobial,
    ASTCategory,
    ASTInterpretation,
    ASTMethod,
    ASTObservation,
    ASTValueUnit,
    AWaReGroup,
    BPPLTier,
    BreakpointRow,
    CensoringOperator,
    EvidenceOrigin,
    GenomicsImportResult,
    GramStain,
    Isolate,
    Organism,
    PhenotypeStatus,
    ProvenanceRecord,
    ResistanceCall,
    ResistanceEvidence,
    Specimen,
    StandardProvider,
    SurveillanceRecord,
)

AMR_ENGINE_VERSION = "1.1.0-part25-phase16"

#: The honest per-module status board the /amr/status lane projects —
#: statuses are the part24 vocabulary (PASS/PARTIAL/... are for audit
#: rows; the module board uses implemented/queued/blocked honestly).
MODULE_STATUS: dict[str, dict] = {
    "organism_taxonomy": {
        "state": "implemented",
        "scope": (
            "seed catalog + search + the part25 Phase-16 data-driven "
            "import lane (NCBI taxdump names/nodes + BacDive-style JSON, "
            "offline, license-recorded, BPPL-free by construction)"
        ),
    },
    "isolate_registry": {
        "state": "implemented",
        "scope": "in-memory session registry + duplicate flagging + demo cohort; persistence lane queued",
    },
    "antibiotic_catalog": {
        "state": "implemented",
        "scope": (
            "seed catalog with AWaRe provenance + the offline WHO AWaRe "
            "verification sync lane (aware_sync: owner-supplied CSV/TSV "
            "extract, version recorded, conflicts reported, seed immutable)"
        ),
    },
    "ast_mic": {
        "state": "implemented",
        "scope": "raw observation validation incl. censoring operators",
    },
    "breakpoint_engine": {
        "state": "implemented (synthetic demo tables)",
        "scope": (
            "EUCAST/CLSI/FDA provider architecture with versioning and "
            "audit trails; tables ship SYNTHETIC DEMO rows only — licensed "
            "verified tables import via the owner-managed lane; known-answer "
            "suite against official tables is the acceptance gate before "
            "any clinical-validation claim"
        ),
    },
    "resistance_phenotype": {
        "state": "implemented",
        "scope": "MRSA/VRE/ESBL/AmpC/CRE/CRAB/CRPA/FQ + MDR/XDR/PDR coverage; seed ruleset — expert review gate",
    },
    "amr_genomics": {
        "state": "implemented",
        "scope": (
            "AMRFinderPlus TSV + ResFinder JSON output adapters, NOT_ASSESSED "
            "gate, discordance report; the part26 Phase-12 validated "
            "assembly-upload lane (FASTA/FA/FNA + GenBank/GBK/GBFF: magic/"
            "alphabet/length/record-count validation, sha256 + immutable "
            "retention + parsed normalized representation, isolate-linked "
            "provenance, explicit duplicate flagging); FASTQ honestly "
            "refused (no validated read-processing pipeline — no fabricated "
            "support)"
        ),
    },
    "epidemiology_antibiogram": {
        "state": "implemented",
        "scope": "first-isolate policy, Wilson CI, small-cell suppression, surveillance CSV import",
    },
    "amr_machine_learning": {
        "state": "implemented (synthetic cohorts)",
        "scope": (
            "the leakage-controlled genotype→phenotype training lane: "
            "organism-gated, subject-grouped splits (repeat isolates never "
            "span sides), the external site-B held out of training, "
            "deterministic L2 logistic regression with documented "
            "hyperparameters; cohorts are clearly-labelled SYNTHETIC "
            "demo data — no clinical claim; the licensed-table "
            "known-answer suite remains the clinical-validation gate"
        ),
    },
    "reports_export": {
        "state": "implemented (JSON/CSV + PDF)",
        "scope": (
            "manifest + sha256 exports + the artifact-registered PDF "
            "report (report.py: cohort, methods, standards, citations, "
            "limitations and software version)"
        ),
    },
}

__all__ = [
    "AMR_ENGINE_VERSION",
    "MODULE_STATUS",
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
    "PhenotypeStatus",
    "ProvenanceRecord",
    "ResistanceCall",
    "ResistanceEvidence",
    "Specimen",
    "StandardProvider",
    "SurveillanceRecord",
    "antibiotics",
    "ast",
    "aware_sync",
    "breakpoints",
    "epidemiology",
    "genome_upload",
    "genomics",
    "i18n",
    "isolates",
    "ml",
    "report",
    "resistance",
    "taxonomy",
    "taxonomy_sources",
    "workspace_audit",
]
