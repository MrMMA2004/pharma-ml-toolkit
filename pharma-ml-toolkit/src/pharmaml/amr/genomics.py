"""AMR genomics adapters — part24 Stage 7 (module 7).

Adapters for the documented output formats of AMRFinderPlus (NCBI TSV)
and ResFinder (JSON) — parse, capture provenance, project typed calls:

* supported inputs are the tool OUTPUT TABLES (FASTA/GenBank assembly
  ingestion itself is the future pipeline lane — FASTQ only when a real
  validated pipeline exists, per part24 §2.5);
* every import records tool version, database release, parameters and
  the input reference — the reproducibility contract;
* CARD/RGI stay LICENSE-GATED and are never bundled (part24 §4 license
  gate); the adapter layer leaves that lane to the owner;
* ``NOT_ASSESSED`` is returned when the organism/database scope is not
  covered — absence of a detected gene is NEVER susceptibility, and no
  genotype call is ever shown as a laboratory AST result (part24 §2.4);
* ``discordance_report`` compares genotype calls against phenotype AST
  interpretations and reports BOTH sides with evidence — it never
  auto-resolves the conflict.
"""

from __future__ import annotations

import csv
import io
import json

from .models import (
    AMRGeneCall,
    AMRVariantCall,
    GenomicsImportResult,
    ProvenanceRecord,
)


class GenomicsImportError(ValueError):
    def __init__(self, reason: str):
        super().__init__(reason)
        self.reason = reason


# ---------------------------------------------------------------------------
# AMRFinderPlus TSV adapter
# ---------------------------------------------------------------------------

#: the documented AMRFinderPlus TSV columns this adapter REQUIRES
#: (optional columns — Sequence name/Start/Stop/Coverage/Identity/Allele —
#: are read explicitly below and tolerate absence).
_AMRFINDER_REQUIRED = ("Element symbol", "Element type", "Class")


def parse_amrfinder_tsv(text: str) -> GenomicsImportResult:
    """Parse an AMRFinderPlus result table (the tool's TSV output).

    The header line carries the tool/database versions when present
    (``## AMRFinderPlus version X.Y.Z, database Z``) and the adapter
    records them; a missing provenance header is an honest note, never
    a silent pass.
    """
    lines = [ln for ln in text.splitlines() if ln.strip()]
    notes: list[str] = []
    tool_version = ""
    db_version = ""
    header_idx = 0
    for i, ln in enumerate(lines):
        if ln.startswith("##"):
            header_idx = i + 1
            low = ln.lower()
            if "version" in low:
                # e.g. "## AMRFinderPlus version 4.0.3, database 2024-01-31.1"
                for part in ln.split(","):
                    p = part.strip()
                    if p.lower().startswith("## amrfinderplus"):
                        tool_version = p.split("version")[-1].strip()
                    elif "database" in p.lower():
                        db_version = p.split("database")[-1].strip()
        elif ln.startswith("#"):
            header_idx = i + 1
        else:
            break
    else:
        raise GenomicsImportError("empty AMRFinderPlus table")
    table_lines = lines[header_idx:]
    if not table_lines:
        raise GenomicsImportError("empty AMRFinderPlus table")
    if not tool_version or not db_version:
        notes.append(
            "provenance header incomplete — record the AMRFinderPlus and "
            "database versions with the run (provenance must be complete "
            "for reproducibility)"
        )
    reader = csv.DictReader(io.StringIO("\n".join(table_lines)), delimiter="\t")
    missing = [c for c in _AMRFINDER_REQUIRED if c not in (reader.fieldnames or [])]
    if missing:
        raise GenomicsImportError(
            f"AMRFinderPlus TSV missing required column(s): {missing}"
        )
    rows = list(reader)
    if not rows:
        raise GenomicsImportError("no data rows parsed from the AMRFinderPlus table")
    gene_calls: list[AMRGeneCall] = []
    variant_calls: list[AMRVariantCall] = []
    for r in rows:
        symbol = (r.get("Element symbol") or "").strip()
        etype = (r.get("Element type") or "").strip()
        if not symbol:
            continue

        def _opt(col: str, row: dict[str, str] = r) -> str:
            return (row.get(col) or "").strip()

        def _opt_float(col: str, row: dict[str, str] = r, sym: str = symbol) -> float | None:
            raw = _opt(col, row)
            if not raw:
                return None
            try:
                return float(raw)
            except ValueError:
                notes.append(
                    f"non-numeric {col!r} {raw!r} on element {sym!r} — field dropped"
                )
                return None

        def _opt_int(col: str, row: dict[str, str] = r) -> int | None:
            val = _opt_float(col, row)
            return int(val) if val is not None else None

        if etype in ("AMR", "STRESS", "VIRULENCE"):
            gene_calls.append(AMRGeneCall(
                gene_symbol=symbol,
                gene_family=etype,
                allele=_opt("Allele"),
                class_of_resistance=_opt("Class"),
                coverage_percent=_opt_float("Coverage"),
                identity_percent=_opt_float("Identity"),
                tool="AMRFinderPlus",
                database_version=db_version,
                contig=_opt("Sequence name"),
                start=_opt_int("Start"),
                end=_opt_int("Stop"),
            ))
        elif etype in ("POINTX", "POINT"):
            # point mutation: symbol like "rpoB S450L"
            parts = symbol.split()
            gene = parts[0] if parts else symbol
            change = " ".join(parts[1:]) if len(parts) > 1 else ""
            variant_calls.append(AMRVariantCall(
                gene=gene, position=symbol, change=change,
                tool="AMRFinderPlus", database_version=db_version,
            ))
    provenance = ProvenanceRecord(
        provider="NCBI AMRFinderPlus",
        release=db_version or "unrecorded",
        version=tool_version or "unrecorded",
        retrieved_at=__import__("datetime").date.today(),
        license="public domain tool output (NCBI); database redistributed only under its own terms — verify before bundling",
        attribution="NCBI Pathogen Detection — https://github.com/ncbi/amr",
        source_url="https://github.com/ncbi/amr",
        schema_version="amrfinder-tsv-1",
    )
    return GenomicsImportResult(
        gene_calls=tuple(gene_calls),
        variant_calls=tuple(variant_calls),
        tool=f"AMRFinderPlus {tool_version or '(unrecorded)'}".strip(),
        database_version=db_version or "(unrecorded)",
        provenance=provenance,
        notes=tuple(notes),
    )


# ---------------------------------------------------------------------------
# ResFinder JSON adapter
# ---------------------------------------------------------------------------

def parse_resfinder_json(text: str) -> GenomicsImportResult:
    """Parse a ResFinder result JSON (the documented output shape).

    Reads ``susceptibility`` (when present) ONLY as reported context —
    it is the TOOL's prediction, never a laboratory AST result. Gene
    hits come from ``seq_regions``/``genes`` style blocks with the
    documented key names; unknown-but-parseable shapes produce notes.
    """
    try:
        data = json.loads(text)
    except json.JSONDecodeError as exc:
        raise GenomicsImportError(f"not valid JSON: {exc}") from exc
    if not isinstance(data, dict):
        raise GenomicsImportError("ResFinder JSON root must be an object")
    notes: list[str] = []
    meta = data.get("software_version") or data.get("resfinder_version") or ""
    db = data.get("database_version") or ""
    if not meta:
        notes.append("ResFinder software version not recorded in the file")
    gene_calls: list[AMRGeneCall] = []
    # the documented seq_regions block: {name: {key: "value"...}}
    seq_regions = data.get("seq_regions")
    if isinstance(seq_regions, dict):
        for name, info in seq_regions.items():
            if not isinstance(info, dict):
                continue
            gene_calls.append(AMRGeneCall(
                gene_symbol=str(info.get("key", name) or name),
                gene_family="acquired (ResFinder seq_region)",
                allele=str(info.get("ref_id", "") or ""),
                class_of_resistance="; ".join(
                    info.get("class", [])
                    if isinstance(info.get("class"), list)
                    else [str(info.get("class", ""))]
                ),
                coverage_percent=info.get("coverage"),
                identity_percent=info.get("identity"),
                tool=f"ResFinder {meta}".strip(),
                database_version=str(db),
                contig=str(info.get("contig_name", "") or ""),
                start=info.get("ref_start_pos"),
                end=info.get("ref_end_pos"),
            ))
    elif isinstance(seq_regions, list):
        for info in seq_regions:
            if isinstance(info, dict):
                gene_calls.append(AMRGeneCall(
                    gene_symbol=str(info.get("gene", info.get("key", "unknown"))),
                    gene_family="acquired (ResFinder seq_region)",
                    coverage_percent=info.get("coverage"),
                    identity_percent=info.get("identity"),
                    tool=f"ResFinder {meta}".strip(),
                    database_version=str(db),
                ))
    else:
        notes.append("no seq_regions block found — zero gene calls parsed")
    if "susceptibility" in data:
        notes.append(
            "the file's susceptibility block is the TOOL's prediction and is "
            "imported as context only — genotype prediction is never a "
            "laboratory AST result (part24 §2.4)"
        )
    provenance = ProvenanceRecord(
        provider="ResFinder (genomicepidemiology)",
        release=str(db) or "unrecorded",
        version=str(meta) or "unrecorded",
        retrieved_at=__import__("datetime").date.today(),
        license="open-source tool output; database terms must be checked separately before redistribution",
        attribution="https://github.com/genomicepidemiology/resfinder",
        source_url="https://github.com/genomicepidemiology/resfinder",
        schema_version="resfinder-json-1",
    )
    return GenomicsImportResult(
        gene_calls=tuple(gene_calls),
        tool=f"ResFinder {meta}".strip(),
        database_version=str(db) or "(unrecorded)",
        provenance=provenance,
        notes=tuple(notes),
    )


# ---------------------------------------------------------------------------
# Scope gate + discordance report
# ---------------------------------------------------------------------------


def assess_scope(
    result: GenomicsImportResult,
    organism_scientific_name: str,
) -> GenomicsImportResult:
    """The honest NOT_ASSESSED gate.

    The AMRFinderPlus/ResFinder databases carry organism scope (their
    curated targets); this seed engine knows the documented scope only
    for the catalog's organism groups and returns NOT_ASSESSED for the
    rest rather than implying a clean resistome.
    """
    in_scope_prefixes = (
        "Escherichia", "Klebsiella", "Enterobacter", "Salmonella", "Shigella",
        "Acinetobacter", "Pseudomonas", "Staphylococcus", "Enterococcus",
        "Streptococcus", "Campylobacter", "Neisseria", "Helicobacter",
    )
    if organism_scientific_name.startswith(in_scope_prefixes):
        return result
    return GenomicsImportResult(
        gene_calls=(),
        variant_calls=(),
        tool=result.tool,
        database_version=result.database_version,
        provenance=result.provenance,
        notes=result.notes,
        not_assessed_reason=(
            f"organism {organism_scientific_name!r} is outside the seed "
            "engine's documented database scope — NOT ASSESSED (never "
            "interpreted as susceptibility)"
        ),
    )


def discordance_report(
    gene_calls: tuple[AMRGeneCall, ...],
    phenotype_interpretations,
) -> list[dict]:
    """Genotype-vs-phenotype discordance with BOTH sides shown.

    ``phenotype_interpretations`` are the breakpoint engine's
    ``ASTInterpretation`` rows. Matching is on the resistance class the
    gene call carries vs the antimicrobial's drug class — coarse by
    design: the report surfaces candidates for expert review, it never
    auto-resolves (part24 Stage 7).
    """
    from .antibiotics import get_antimicrobial

    rows: list[dict] = []
    for interp in phenotype_interpretations:
        agent = get_antimicrobial(interp.observation.antimicrobial)
        drug_class = (agent.drug_class.lower() if agent
                      else interp.observation.antimicrobial.lower())
        class_tokens = [
            tok for tok in drug_class.replace("-", " ").split()
            if len(tok) > 3
        ]
        genotype_match = [
            g for g in gene_calls
            if any(tok in (g.class_of_resistance or "").lower() for tok in class_tokens)
        ]
        phenotype_r = interp.category.value in ("R", "I")
        genotype_present = bool(genotype_match)
        if phenotype_r != genotype_present:
            rows.append({
                "antimicrobial": interp.observation.antimicrobial,
                "phenotype": (
                    f"{interp.category.value} "
                    f"({interp.category_system} {interp.table_version})"
                ),
                "genotype": (
                    "; ".join(g.gene_symbol for g in genotype_match) or "none detected"
                ),
                "discordance": (
                    "phenotype-resistant without a matching acquired-gene call "
                    "(consider chromosomal mutations, efflux, or database scope)"
                    if phenotype_r
                    else "acquired-gene call present while phenotype is susceptible "
                         "(expression, borderline MIC, or class mismatch — expert review)"
                ),
                "resolution": "OPEN — no auto-resolution (part24 Stage 7)",
            })
    return rows
