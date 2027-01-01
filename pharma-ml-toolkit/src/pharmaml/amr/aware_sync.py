"""Offline WHO AWaRe verification sync for the antibiotic catalog (part24 residue).

Part24 seeded the antibiotic catalog with a summary of the WHO AWaRe
2023 classification and recorded an explicit provenance note: verify
against the WHO publication on the documented sync.  This module is
that sync lane, implemented OFFLINE and honestly:

* **owner-supplied extracts only** — a CSV or TSV extract of the WHO
  AWaRe classification (columns: antimicrobial name, AWaRe group,
  optional class) is parsed, never fetched live;
* **verification is reported, never silent** — each seed catalog entry
  is matched by generic name or alias; matches, mismatches, entries
  missing from the extract and extract rows unknown to the catalog are
  all listed in the report.  Malformed rows carry per-row reasons;
* **secure validation** — byte/record caps, no eval of any kind;
* **the seed stays immutable** — :func:`verify_aware_sync` only
  reports; :func:`apply_aware_sync` returns a NEW catalog tuple when a
  caller wants the verified groups (with the source version recorded in
  each updated entry's provenance).

The extract format is deliberately simple: a header row naming the
antimicrobial column (``antimicrobial``, ``name``, ``antibiotic`` or
``generic_name``) and the group column (``aware_group``, ``aware`` or
``group``).  Group values are Access, Watch, Reserve, Not recommended
or Not classified (case-insensitive).

Examples
--------
>>> extract = "antimicrobial,aware_group\\nmeropenem,Watch\\nceftriaxone,Watch\\n"
>>> report = verify_aware_sync(extract, source_version="who-aware-2023")
>>> report.n_matched >= 2 and report.n_mismatched == 0
True
"""

from __future__ import annotations

import csv
import io
from dataclasses import dataclass, replace
from typing import Any

from .antibiotics import all_antimicrobials
from .models import Antimicrobial, AWaReGroup

__all__ = [
    "AWARE_SYNC_VERSION",
    "AwareExtractError",
    "AwareSyncLimits",
    "AwareSyncReport",
    "apply_aware_sync",
    "parse_aware_extract",
    "verify_aware_sync",
]

AWARE_SYNC_VERSION = "1.0.0-part24-aware-sync"


class AwareExtractError(ValueError):
    """A structural error in the owner-supplied AWaRe extract."""


@dataclass(frozen=True)
class AwareSyncLimits:
    max_bytes: int = 2_000_000
    max_records: int = 5_000


#: Module-level default (B008): a frozen dataclass instance is safe to
#: share as a default argument across every public entry point.
_DEFAULT_LIMITS = AwareSyncLimits()


@dataclass(frozen=True)
class _AwareRow:
    antimicrobial: str
    aware_group: AWaReGroup
    raw_group: str
    drug_class: str = ""
    line: int = 0


@dataclass(frozen=True)
class AwareSyncReport:
    source_version: str
    n_rows: int
    n_matched: int
    n_mismatched: int
    matched: tuple[dict[str, str], ...]
    mismatched: tuple[dict[str, str], ...]
    missing_in_extract: tuple[str, ...]
    unknown_in_extract: tuple[str, ...]
    rejected_rows: tuple[dict[str, Any], ...]
    rejected_rows_are_not_errors: bool = True
    catalog_untouched: bool = True
    boundary: str = (
        "Offline verification sync only: the WHO AWaRe classification is "
        "an antibiotic-stewardship priority annotation, never taxonomy and "
        "never a clinical treatment recommendation."
    )

    def as_dict(self) -> dict[str, Any]:
        return {
            "sync_version": AWARE_SYNC_VERSION,
            "source_version": self.source_version,
            "n_rows": self.n_rows,
            "n_matched": self.n_matched,
            "n_mismatched": self.n_mismatched,
            "matched": list(self.matched),
            "mismatched": list(self.mismatched),
            "missing_in_extract": list(self.missing_in_extract),
            "unknown_in_extract": list(self.unknown_in_extract),
            "rejected_rows": list(self.rejected_rows),
            "rejected_rows_are_not_errors": self.rejected_rows_are_not_errors,
            "catalog_untouched": self.catalog_untouched,
            "boundary": self.boundary,
        }


_GROUP_BY_LABEL = {
    "access": AWaReGroup.ACCESS,
    "watch": AWaReGroup.WATCH,
    "reserve": AWaReGroup.RESERVE,
    "not recommended": AWaReGroup.NOT_CLASSIFIED,
    "notrecommended": AWaReGroup.NOT_CLASSIFIED,
    "not classified": AWaReGroup.NOT_CLASSIFIED,
    "notclassified": AWaReGroup.NOT_CLASSIFIED,
    "not_classified": AWaReGroup.NOT_CLASSIFIED,
}

_NAME_COLUMNS = {"antimicrobial", "name", "antibiotic", "generic_name"}
_GROUP_COLUMNS = {"aware_group", "aware", "group", "awaregroup"}
_CLASS_COLUMNS = {"class", "drug_class", "antibiotic_class"}


def _normalize_label(value: str) -> str:
    return " ".join(value.strip().lower().replace("-", " ").split())


def _detect_dialect(text: str) -> type[csv.Dialect]:
    header = text.lstrip("\ufeff").splitlines()[0] if text.strip() else ""
    if "\t" in header:
        return csv.excel_tab
    if ";" in header and "," not in header:
        class _Semicolon(csv.excel):
            delimiter = ";"
        return _Semicolon
    return csv.excel


def parse_aware_extract(
    csv_text: str,
    limits: AwareSyncLimits = _DEFAULT_LIMITS,
) -> tuple[list[_AwareRow], list[dict[str, Any]]]:
    """Parse an owner-supplied AWaRe CSV/TSV extract.

    Returns ``(rows, rejected_rows)``.  Malformed data rows are rejected
    with per-row reasons; a missing required header raises
    :class:`AwareExtractError` (the lane cannot verify without the two
    required columns).  Duplicate names with a conflicting group are
    rejected, never silently resolved.
    """
    if not isinstance(csv_text, str):
        raise AwareExtractError("the extract must be text")
    raw = csv_text.encode("utf-8")
    if len(raw) > limits.max_bytes:
        raise AwareExtractError(
            f"the extract is {len(raw)} bytes, above the "
            f"{limits.max_bytes}-byte cap"
        )
    text = csv_text.lstrip("\ufeff")
    if not text.strip():
        raise AwareExtractError("the extract is empty")
    reader = csv.reader(io.StringIO(text), _detect_dialect(text))
    try:
        header = next(reader)
    except StopIteration as exc:  # pragma: no cover - empty guarded above
        raise AwareExtractError("the extract is empty") from exc
    names = [_normalize_label(h).replace(" ", "_") for h in header]
    name_idx = next((i for i, n in enumerate(names) if n in _NAME_COLUMNS), None)
    group_idx = next((i for i, n in enumerate(names) if n in _GROUP_COLUMNS), None)
    class_idx = next((i for i, n in enumerate(names) if n in _CLASS_COLUMNS), None)
    if name_idx is None or group_idx is None:
        raise AwareExtractError(
            "the extract needs an antimicrobial column and an aware_group "
            "column; found columns: " + ", ".join(header)
        )
    rows: list[_AwareRow] = []
    rejected: list[dict[str, Any]] = []
    seen: dict[str, AWaReGroup] = {}
    for line_no, cells in enumerate(reader, start=2):
        if not cells or not any(c.strip() for c in cells):
            continue
        if len(rows) + len(rejected) >= limits.max_records:
            raise AwareExtractError(
                f"the extract exceeds the {limits.max_records}-record cap"
            )

        def cell(index: int | None, cells: list[str] = cells) -> str:
            # (B023) `cells` is bound as a default argument so the
            # closure never captures the loop variable late.
            if index is None or index >= len(cells):
                return ""
            return cells[index].strip()

        name = cell(name_idx)
        raw_group = cell(group_idx)
        if not name:
            rejected.append({"line": line_no, "reason": "missing antimicrobial name"})
            continue
        if not raw_group:
            rejected.append({
                "line": line_no,
                "antimicrobial": name,
                "reason": "missing AWaRe group",
            })
            continue
        aware = _GROUP_BY_LABEL.get(_normalize_label(raw_group))
        if aware is None:
            rejected.append({
                "line": line_no,
                "antimicrobial": name,
                "reason": (
                    f"unrecognized AWaRe group {raw_group!r}; expected Access, "
                    "Watch, Reserve, Not recommended or Not classified"
                ),
            })
            continue
        key = name.lower()
        if key in seen and seen[key] != aware:
            rejected.append({
                "line": line_no,
                "antimicrobial": name,
                "reason": (
                    f"conflicting duplicate: earlier row assigns "
                    f"{seen[key].value}, this row assigns {aware.value}"
                ),
            })
            continue
        seen[key] = aware
        rows.append(_AwareRow(
            antimicrobial=name,
            aware_group=aware,
            raw_group=raw_group,
            drug_class=cell(class_idx),
            line=line_no,
        ))
    return rows, rejected


def _seed_lookup() -> dict[str, Antimicrobial]:
    lookup: dict[str, Antimicrobial] = {}
    for am in all_antimicrobials():
        lookup[am.generic_name.lower()] = am
        for alias in am.aliases:
            lookup.setdefault(alias.lower(), am)
    return lookup


def verify_aware_sync(
    csv_text: str,
    source_version: str = "unspecified",
    limits: AwareSyncLimits = _DEFAULT_LIMITS,
) -> AwareSyncReport:
    """Verify the seed catalog against an owner-supplied AWaRe extract."""
    rows, rejected = parse_aware_extract(csv_text, limits=limits)
    lookup = _seed_lookup()
    matched: list[dict[str, str]] = []
    mismatched: list[dict[str, str]] = []
    known_canonical: set[str] = set()
    unknown: list[str] = []
    for row in rows:
        seed = lookup.get(row.antimicrobial.lower())
        if seed is None:
            unknown.append(row.antimicrobial)
            continue
        known_canonical.add(seed.generic_name)
        entry = {
            "antimicrobial": seed.generic_name,
            "extract_name": row.antimicrobial,
            "catalog_group": seed.aware_group.value,
            "extract_group": row.aware_group.value,
        }
        if seed.aware_group == row.aware_group:
            matched.append(entry)
        else:
            mismatched.append(entry)
    missing = tuple(
        am.generic_name
        for am in all_antimicrobials()
        if am.generic_name not in known_canonical
    )
    return AwareSyncReport(
        source_version=source_version,
        n_rows=len(rows),
        n_matched=len(matched),
        n_mismatched=len(mismatched),
        matched=tuple(matched),
        mismatched=tuple(mismatched),
        missing_in_extract=missing,
        unknown_in_extract=tuple(unknown),
        rejected_rows=tuple(rejected),
    )


def apply_aware_sync(
    csv_text: str,
    source_version: str = "unspecified",
    limits: AwareSyncLimits = _DEFAULT_LIMITS,
) -> tuple[Antimicrobial, ...]:
    """Return a NEW catalog with verified extract groups applied.

    The module's seed catalog is never mutated.  Entries whose group the
    extract confirms keep their seed group and gain the recorded source
    version in their provenance; mismatched entries take the verified
    group.  Entries absent from the extract keep their seed group and
    provenance, and unknown extract rows never enter the catalog.
    """
    rows, _ = parse_aware_extract(csv_text, limits=limits)
    lookup = _seed_lookup()
    proposed: dict[str, _AwareRow] = {}
    for row in rows:
        seed = lookup.get(row.antimicrobial.lower())
        if seed is not None and seed.generic_name not in proposed:
            proposed[seed.generic_name] = row
    updated: list[Antimicrobial] = []
    for seed in all_antimicrobials():
        proposed_row = proposed.get(seed.generic_name)
        if proposed_row is None:
            updated.append(seed)
            continue
        updated.append(
            replace(
                seed,
                aware_group=proposed_row.aware_group,
                aware_provenance=(
                    f"WHO AWaRe verified sync ({source_version}; "
                    "owner-supplied extract)"
                ),
            )
        )
    return tuple(updated)
