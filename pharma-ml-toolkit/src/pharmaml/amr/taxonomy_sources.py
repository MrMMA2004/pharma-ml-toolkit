"""The data-driven taxonomy sources — part25 Phase 16 (item 95).

Part24 seeded the catalog with engine-curated summary rows flagged
``synthetic_demo`` and queued the NCBI/BacDive sync.  This module is
that lane, implemented OFFLINE and honestly: the two reference formats
are parsed from owner-supplied exports — never fetched live (the
toolkit is an offline system) — and merged into the catalog under
rules that make the priorities of part25 item 95 executable:

* **data-driven, not hand-copied** — an NCBI Taxonomy ``taxdump``
  ``names.dmp``/``nodes.dmp`` pair or a BacDive-style JSON export is
  the authority for names/lineage/rank; the seed stays as the fallback
  summary, and a merged row carries its real ``taxonomy_source``;
* **the WHO BPPL tier is a priority annotation, never taxonomy** —
  imported rows arrive BPPL-free (``not_listed``): the priority list
  classifies drug-resistant FAMILIES for public-health planning; it is
  not a taxonomic rank and is never derived from or imposed by an
  import (part24 §2.3 stays the rule);
* **the merge never silently overwrites** — a tax_id collision with a
  different scientific name is a CONFLICT row in the report, and the
  operator decides; nothing is dropped quietly;
* **secure validation** — byte/record/field caps, malformed-line
  rejection with per-row reasons, no eval of any kind, and the license
  provenance recorded per source (item 102's lane discipline).

License/redistribution records (item 100's spirit applied to taxonomy
sources): NCBI Taxonomy is U.S. public domain (no restriction on
redistribution); BacDive data is CC BY 4.0 and REQUIRES attribution —
the report carries the attribution string every BacDive-derived export
must keep.

Examples
--------
>>> from pharmaml.amr.taxonomy_sources import SOURCE_LICENSES
>>> sorted(SOURCE_LICENSES)
['bacdive_json', 'ncbi_taxdump']
>>> "CC BY 4.0" in SOURCE_LICENSES["bacdive_json"].attribution
True
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from typing import Any

from .models import BPPLTier, GramStain, Organism, OxygenRequirement
from .taxonomy import all_organisms

__all__ = [
    "REQUIRED_ORGANISM_COVERAGE",
    "SOURCE_LICENSES",
    "BacdiveRecordError",
    "NcbiTaxdumpError",
    "SourceLicenseRecord",
    "TaxonomyImportLimits",
    "TaxonomyImportReport",
    "coverage_report",
    "import_bacdive_json",
    "import_ncbi_taxdump",
    "merge_imported_organisms",
]

AMR_TAXONOMY_SOURCES_VERSION = "1.0.0-part25-phase16"


# ---------------------------------------------------------------------------
# License records (item 100/102 discipline applied to the taxonomy sources)
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class SourceLicenseRecord:
    """The per-source license/redistribution record the audit cites."""

    source: str
    license: str
    redistribution: str
    attribution: str
    source_url: str


#: The two supported data-driven sources, each with its license record.
SOURCE_LICENSES: dict[str, SourceLicenseRecord] = {
    "ncbi_taxdump": SourceLicenseRecord(
        source="ncbi_taxdump",
        license="U.S. Government work — public domain",
        redistribution="unrestricted; the taxdump files may be bundled",
        attribution="NCBI Taxonomy (https://www.ncbi.nlm.nih.gov/taxonomy)",
        source_url="https://ftp.ncbi.nlm.nih.gov/pub/taxonomy/taxdump/",
    ),
    "bacdive_json": SourceLicenseRecord(
        source="bacdive_json",
        license="CC BY 4.0",
        redistribution="permitted with attribution — the attribution "
        "string must ride every export",
        attribution=(
            "BacDive (https://bacdive.dsmz.de), the bacterial diversity "
            "metadatabase — data under CC BY 4.0; attribution required."
        ),
        source_url="https://bacdive.dsmz.de/api",
    ),
}


# ---------------------------------------------------------------------------
# Secure validation limits (item 102 lane discipline)
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class TaxonomyImportLimits:
    """Hard caps every import lane enforces before parsing a byte."""

    max_bytes: int = 2_000_000
    max_records: int = 5_000
    max_field_chars: int = 400
    max_synonyms: int = 12


#: The single enforced-limits instance (frozen — one policy, no knobs).
IMPORT_LIMITS = TaxonomyImportLimits()


def _check_size(text: str) -> None:
    if len(text.encode("utf-8")) > IMPORT_LIMITS.max_bytes:
        raise NcbiTaxdumpError(
            f"import payload exceeds the {IMPORT_LIMITS.max_bytes}-byte cap "
            "(the offline owner-supplied lane is for reference extracts, "
            "not whole-database dumps)"
        )


def _check_field(value: str, label: str) -> str:
    if len(value) > IMPORT_LIMITS.max_field_chars:
        raise NcbiTaxdumpError(
            f"{label} exceeds the {IMPORT_LIMITS.max_field_chars}-char field cap"
        )
    return value


# ---------------------------------------------------------------------------
# NCBI taxdump parsing (names.dmp + nodes.dmp)
# ---------------------------------------------------------------------------


class NcbiTaxdumpError(ValueError):
    """A malformed or oversized taxdump payload (never a silent skip)."""


def _split_dmp_line(line: str) -> list[str]:
    """Split one ``*.dmp`` line on ``|`` and strip the trailing field
    whitespace (the taxdump format pads every field)."""
    return [part.strip() for part in line.rstrip("\n").rstrip("\r").split("|")]


#: The name classes treated as the scientific name vs synonyms.
_SCIENTIFIC_CLASSES = {"scientific name", "reference class"}
_SYNONYM_CLASSES = {
    "synonym", "genbank synonym", "equivalent name", "misspelling",
    "common name", "genbank common name", "anamorph",
}


def parse_ncbi_names(names_dmp: str) -> dict[int, dict[str, Any]]:
    """Parse ``names.dmp`` into ``{tax_id: {name, synonyms}}``.

    Only the recognized name classes are kept; unknown classes are
    ignored as harmless (the dump carries many bookkeeping classes),
    but structurally malformed lines raise — the lane is validated
    input or a loud refusal, never a partial guess.

    Examples
    --------
    >>> names = parse_ncbi_names(
    ...     "632\\t|\\tEscherichia coli\\t|\\t\\t|\\tscientific name\\t|\\n"
    ...     "632\\t|\\tE. coli\\t|\\t\\t|\\tsynonym\\t|\\n"
    ... )
    >>> names[632]["name"]
    'Escherichia coli'
    >>> names[632]["synonyms"]
    ('E. coli',)
    """
    _check_size(names_dmp)
    out: dict[int, dict[str, Any]] = {}
    for lineno, line in enumerate(names_dmp.splitlines(), start=1):
        if not line.strip():
            continue
        parts = _split_dmp_line(line)
        if len(parts) < 4:
            raise NcbiTaxdumpError(
                f"names.dmp line {lineno}: expected 4+ fields, got {len(parts)}"
            )
        try:
            tax_id = int(parts[0])
        except ValueError as exc:
            raise NcbiTaxdumpError(
                f"names.dmp line {lineno}: tax_id {parts[0]!r} is not an integer"
            ) from exc
        if tax_id <= 0:
            raise NcbiTaxdumpError(
                f"names.dmp line {lineno}: tax_id must be positive"
            )
        name = _check_field(parts[1], "names.dmp name")
        name_class = parts[3]
        row = out.setdefault(tax_id, {"name": "", "synonyms": []})
        if name_class in _SCIENTIFIC_CLASSES:
            if row["name"] and row["name"] != name:
                raise NcbiTaxdumpError(
                    f"names.dmp line {lineno}: conflicting scientific names "
                    f"for tax_id {tax_id} ({row['name']!r} vs {name!r})"
                )
            row["name"] = name
        elif (
            name_class in _SYNONYM_CLASSES
            and name not in row["synonyms"]
        ):
            row["synonyms"].append(name)
        if len(row["synonyms"]) > IMPORT_LIMITS.max_synonyms:
            raise NcbiTaxdumpError(
                f"names.dmp line {lineno}: tax_id {tax_id} exceeds the "
                f"{IMPORT_LIMITS.max_synonyms}-synonym cap"
            )
    if len(out) > IMPORT_LIMITS.max_records:
        raise NcbiTaxdumpError(
            f"names.dmp carries {len(out)} taxa — over the "
            f"{IMPORT_LIMITS.max_records}-record cap"
        )
    for tax_id, row in out.items():
        if not row["name"]:
            raise NcbiTaxdumpError(
                f"names.dmp: tax_id {tax_id} has no scientific name"
            )
        row["synonyms"] = tuple(row["synonyms"])
    return out


def parse_ncbi_nodes(nodes_dmp: str) -> dict[int, dict[str, Any]]:
    """Parse ``nodes.dmp`` into ``{tax_id: {parent, rank}}``.

    Examples
    --------
    >>> nodes = parse_ncbi_nodes(
    ...     "562\\t|\\t543\\t|\\tspecies\\t|\\n"
    ... )
    >>> nodes[562]["rank"]
    'species'
    """
    _check_size(nodes_dmp)
    out: dict[int, dict[str, Any]] = {}
    for lineno, line in enumerate(nodes_dmp.splitlines(), start=1):
        if not line.strip():
            continue
        parts = _split_dmp_line(line)
        if len(parts) < 3:
            raise NcbiTaxdumpError(
                f"nodes.dmp line {lineno}: expected 3+ fields, got {len(parts)}"
            )
        try:
            tax_id, parent = int(parts[0]), int(parts[1])
        except ValueError as exc:
            raise NcbiTaxdumpError(
                f"nodes.dmp line {lineno}: non-integer tax_id/parent"
            ) from exc
        if tax_id <= 0 or parent < 0:
            raise NcbiTaxdumpError(
                f"nodes.dmp line {lineno}: tax_id/parent out of range"
            )
        rank = _check_field(parts[2], "nodes.dmp rank")
        if tax_id in out:
            raise NcbiTaxdumpError(
                f"nodes.dmp line {lineno}: duplicate tax_id {tax_id}"
            )
        out[tax_id] = {"parent": parent, "rank": rank}
    if len(out) > IMPORT_LIMITS.max_records:
        raise NcbiTaxdumpError(
            f"nodes.dmp carries {len(out)} taxa — over the "
            f"{IMPORT_LIMITS.max_records}-record cap"
        )
    return out


def _species_from_scientific_name(name: str) -> tuple[str, str]:
    """Split a binomial into (genus, species) — monomials keep the
    species empty (group rows are legitimate taxonomy too)."""
    parts = name.split()
    if len(parts) >= 2:
        return parts[0], " ".join(parts[1:])
    if len(parts) == 1:
        return parts[0], ""
    return "", ""


def import_ncbi_taxdump(names_dmp: str, nodes_dmp: str) -> list[Organism]:
    """The NCBI taxdump import lane: names + nodes → catalog rows.

    Rows import BPPL-free (``not_listed``) — the priority tier is a
    public-health annotation owned by the seed/curator layer, never a
    taxonomy fact an import could carry (item 95).  Gram/oxygen
    metadata is NOT invented from the dump (taxdump carries none): the
    honest placeholder metadata flags the row for curation.

    Examples
    --------
    >>> rows = import_ncbi_taxdump(
    ...     "562\\t|\\tEscherichia coli\\t|\\t\\t|\\tscientific name\\t|\\n",
    ...     "562\\t|\\t543\\t|\\tspecies\\t|\\n",
    ... )
    >>> len(rows)
    1
    >>> rows[0].scientific_name
    'Escherichia coli'
    >>> rows[0].bppl_tier.value
    'not_listed'
    """
    names = parse_ncbi_names(names_dmp)
    nodes = parse_ncbi_nodes(nodes_dmp)
    for tax_id in names:
        if tax_id not in nodes:
            raise NcbiTaxdumpError(
                f"names.dmp tax_id {tax_id} missing from nodes.dmp — "
                "the pair must describe the same taxa"
            )
    rows: list[Organism] = []
    for tax_id, row in sorted(names.items()):
        genus, species = _species_from_scientific_name(row["name"])
        node = nodes[tax_id]
        rows.append(
            Organism(
                tax_id=tax_id,
                scientific_name=row["name"],
                genus=genus,
                species=species,
                family="",
                gram_stain=GramStain.NOT_APPLICABLE,
                oxygen_requirement=OxygenRequirement.AEROBIC,
                morphology="",
                synonyms=tuple(row["synonyms"]),
                organism_group=f"ncbi rank: {node['rank']}",
                bppl_tier=BPPLTier.NOT_LISTED,
                taxonomy_source=(
                    "NCBI Taxonomy taxdump import (owner-supplied extract); "
                    "gram/oxygen metadata pending curation"
                ),
            )
        )
    return rows


# ---------------------------------------------------------------------------
# BacDive-style JSON export parsing
# ---------------------------------------------------------------------------


class BacdiveRecordError(ValueError):
    """A malformed or oversized BacDive export (never a silent skip)."""


#: The Gram-string → enum map the BacDive lane accepts (anything else is
#: a per-record reject with the reason stated — never a guess).
_GRAM_MAP = {
    "negative": GramStain.NEGATIVE,
    "positive": GramStain.POSITIVE,
    "variable": GramStain.VARIABLE,
    "not_applicable": GramStain.NOT_APPLICABLE,
    "": GramStain.NOT_APPLICABLE,
}

_OXYGEN_MAP = {
    "aerobic": OxygenRequirement.AEROBIC,
    "facultative_anaerobe": OxygenRequirement.FACULTATIVE_ANAEROBE,
    "facultative": OxygenRequirement.FACULTATIVE_ANAEROBE,
    "anaerobe": OxygenRequirement.ANAEROBIC,
    "anaerobic": OxygenRequirement.ANAEROBIC,
    "microaerophilic": OxygenRequirement.MICROAEROPHILIC,
    "": OxygenRequirement.AEROBIC,
}


def import_bacdive_json(payload: str) -> tuple[list[Organism], list[dict[str, Any]]]:
    """The BacDive-style JSON import lane.

    The accepted shape is a JSON array of record objects with at least
    ``tax_id`` and ``scientific_name`` (BacDive's DSMZ strain records
    keyed by TaxID), plus optional ``genus``/``species``/``family``,
    ``gram_stain``, ``oxygen_requirement``, ``morphology``,
    ``synonyms`` and ``subspecies``.  Records that fail validation are
    REJECTED with a stated reason and never become catalog rows; the
    caller gets ``(rows, rejects)`` so nothing disappears silently.

    Examples
    --------
    >>> rows, rejects = import_bacdive_json(
    ...     '[{"tax_id": 1280, "scientific_name": "Staphylococcus aureus",'
    ...     '  "gram_stain": "positive", "oxygen_requirement":'
    ...     '  "facultative_anaerobe", "morphology": "coccus"}]'
    ... )
    >>> len(rows), len(rejects)
    (1, 0)
    >>> rows[0].taxonomy_source.startswith("BacDive")
    True
    """
    _check_size(payload)
    try:
        data = json.loads(payload)
    except json.JSONDecodeError as exc:
        raise BacdiveRecordError(f"payload is not valid JSON: {exc}") from exc
    if not isinstance(data, list):
        raise BacdiveRecordError(
            "expected a JSON array of BacDive-style records"
        )
    if len(data) > IMPORT_LIMITS.max_records:
        raise BacdiveRecordError(
            f"export carries {len(data)} records — over the "
            f"{IMPORT_LIMITS.max_records}-record cap"
        )
    rows: list[Organism] = []
    rejects: list[dict[str, Any]] = []
    for index, record in enumerate(data):
        where = f"record {index}"
        if not isinstance(record, dict):
            rejects.append({"record": index, "reason": "not a JSON object"})
            continue
        tax_id = record.get("tax_id")
        if not isinstance(tax_id, int) or isinstance(tax_id, bool) or tax_id <= 0:
            rejects.append({"record": index, "reason": "tax_id missing/not a positive integer"})
            continue
        name = record.get("scientific_name")
        if not isinstance(name, str) or not name.strip():
            rejects.append({"record": index, "reason": "scientific_name missing/empty"})
            continue
        try:
            name = _check_field(name.strip(), f"{where} scientific_name")
        except NcbiTaxdumpError as exc:
            rejects.append({"record": index, "reason": str(exc)})
            continue
        gram_raw = str(record.get("gram_stain", "")).strip().lower()
        if gram_raw not in _GRAM_MAP:
            rejects.append({
                "record": index,
                "reason": f"gram_stain {gram_raw!r} not recognized "
                          "(accepted: negative/positive/variable/not_applicable)",
            })
            continue
        oxygen_raw = str(record.get("oxygen_requirement", "")).strip().lower()
        if oxygen_raw not in _OXYGEN_MAP:
            rejects.append({
                "record": index,
                "reason": f"oxygen_requirement {oxygen_raw!r} not recognized",
            })
            continue
        synonyms_raw = record.get("synonyms", [])
        if not isinstance(synonyms_raw, list) or len(synonyms_raw) > IMPORT_LIMITS.max_synonyms:
            rejects.append({"record": index, "reason": "synonyms must be a short list"})
            continue
        genus = str(record.get("genus", "")).strip() or _species_from_scientific_name(name)[0]
        species = str(record.get("species", "")).strip() or _species_from_scientific_name(name)[1]
        rows.append(
            Organism(
                tax_id=tax_id,
                scientific_name=name,
                genus=_check_field(genus, f"{where} genus"),
                species=_check_field(species, f"{where} species"),
                family=_check_field(str(record.get("family", "")).strip(), f"{where} family"),
                gram_stain=_GRAM_MAP[gram_raw],
                oxygen_requirement=_OXYGEN_MAP[oxygen_raw],
                morphology=_check_field(str(record.get("morphology", "")).strip(), f"{where} morphology"),
                synonyms=tuple(str(s).strip() for s in synonyms_raw if str(s).strip()),
                subspecies=_check_field(str(record.get("subspecies", "")).strip(), f"{where} subspecies"),
                bppl_tier=BPPLTier.NOT_LISTED,
                taxonomy_source=(
                    "BacDive-style JSON import (owner-supplied extract); "
                    "CC BY 4.0 — attribution required on every export"
                ),
            )
        )
    return rows, rejects


# ---------------------------------------------------------------------------
# The merge + report
# ---------------------------------------------------------------------------


@dataclass
class TaxonomyImportReport:
    """The honest import report every lane returns."""

    source: str
    rows_imported: int = 0
    rows_rejected: int = 0
    rejects: list[dict[str, Any]] = field(default_factory=list)
    conflicts: list[dict[str, Any]] = field(default_factory=list)
    merged_catalog_size: int = 0
    license: SourceLicenseRecord | None = None
    notes: list[str] = field(default_factory=list)

    def as_dict(self) -> dict[str, Any]:
        return {
            "source": self.source,
            "rows_imported": self.rows_imported,
            "rows_rejected": self.rows_rejected,
            "rejects": list(self.rejects),
            "conflicts": list(self.conflicts),
            "merged_catalog_size": self.merged_catalog_size,
            "license": (
                {
                    "license": self.license.license,
                    "redistribution": self.license.redistribution,
                    "attribution": self.license.attribution,
                    "source_url": self.license.source_url,
                }
                if self.license
                else None
            ),
            "notes": list(self.notes),
            "engine_version": AMR_TAXONOMY_SOURCES_VERSION,
        }


def merge_imported_organisms(
    imported: list[Organism],
    source: str,
    *,
    rejects: list[dict[str, Any]] | None = None,
) -> TaxonomyImportReport:
    """Merge imported rows against the seed catalog — no silent losses.

    A tax_id present in both with the SAME scientific name is a refresh
    (counted, reported); a DIFFERENT scientific name is a conflict
    recorded for the operator — the seed row is never overwritten and
    the imported row is never silently dropped from the report.  New
    tax_ids extend the merged view.

    Examples
    --------
    >>> from pharmaml.amr.models import GramStain, Organism, OxygenRequirement
    >>> row = Organism(
    ...     tax_id=562, scientific_name="Escherichia coli", genus="Escherichia",
    ...     species="coli", family="Enterobacteriaceae",
    ...     gram_stain=GramStain.NEGATIVE,
    ...     oxygen_requirement=OxygenRequirement.FACULTATIVE_ANAEROBE,
    ...     morphology="rod",
    ... )
    >>> report = merge_imported_organisms([row], "bacdive_json")
    >>> report.rows_imported
    1
    >>> report.conflicts
    []
    """
    seed = {o.tax_id: o for o in all_organisms()}
    report = TaxonomyImportReport(
        source=source,
        rejects=list(rejects or []),
        license=SOURCE_LICENSES.get(source),
    )
    merged = dict(seed)
    for row in imported:
        existing = seed.get(row.tax_id)
        if existing is None:
            merged[row.tax_id] = row
            report.rows_imported += 1
        elif existing.scientific_name == row.scientific_name:
            report.rows_imported += 1
            report.notes.append(
                f"tax_id {row.tax_id} ({row.scientific_name}): refresh from "
                f"{source} — seed row retained as the summary fallback"
            )
        else:
            report.conflicts.append({
                "tax_id": row.tax_id,
                "seed_name": existing.scientific_name,
                "imported_name": row.scientific_name,
                "resolution": "seed retained; the operator resolves the conflict",
            })
    report.rows_rejected = len(report.rejects)
    report.merged_catalog_size = len(merged)
    report.notes.append(
        "imported rows arrive WHO-BPPL-free (not_listed): the priority tier "
        "is a public-health annotation, never a taxonomy fact (part25 item 95)"
    )
    return report


# ---------------------------------------------------------------------------
# Item 96 — the named-organism coverage registry
# ---------------------------------------------------------------------------


#: The part25 item-96 organism groups the catalog must cover — every
#: name is matched against scientific names AND synonyms so the check
#: is data-driven, not string-luck.
REQUIRED_ORGANISM_COVERAGE: dict[str, tuple[str, ...]] = {
    "gram_negative": (
        "Enterobacterales",  # the order-level group row
        "Acinetobacter baumannii",
        "Pseudomonas aeruginosa",
        "Neisseria gonorrhoeae",
        "Haemophilus influenzae",
        "Campylobacter jejuni",
        "Campylobacter coli",
    ),
    "gram_positive": (
        "Staphylococcus aureus",
        "Enterococcus faecium",
        "Enterococcus faecalis",
        "Streptococcus pneumoniae",
        "Streptococcus pyogenes",
        "Streptococcus agalactiae",
    ),
    "other_clinically_important": (
        "Mycobacterium tuberculosis",  # TB complex
        "Helicobacter pylori",
        "Clostridioides difficile",
        "Listeria monocytogenes",
        "Clostridioides difficile",  # the anaerobes representative
        "Haemophilus influenzae",    # the fastidious representative
    ),
}


def coverage_report(
    catalog: list[Organism] | None = None,
) -> dict[str, Any]:
    """The live item-96 coverage check: every named organism resolved
    against the catalog by name or synonym.

    Examples
    --------
    >>> report = coverage_report()
    >>> report["missing"]
    []
    >>> report["covered"]
    17
    """
    organisms = list(catalog) if catalog is not None else list(all_organisms())
    haystack: dict[int, set[str]] = {
        o.tax_id: {
            o.scientific_name.lower(),
            *(s.lower() for s in o.synonyms),
            o.organism_group.lower(),
        }
        for o in organisms
    }
    covered: list[str] = []
    missing: list[str] = []
    for group, names in REQUIRED_ORGANISM_COVERAGE.items():
        for name in names:
            if any(name.lower() in names_set for names_set in haystack.values()):
                if name not in covered:
                    covered.append(name)
            elif name not in missing:
                missing.append(f"{group}: {name}")
    return {
        "required_groups": sorted(REQUIRED_ORGANISM_COVERAGE),
        "covered": len(covered),
        "missing": missing,
        "all_covered": not missing,
    }
