"""part25 §6 Phase 3 — the descriptor catalog (items 18/19/20/22/23).

The single source of truth every descriptor/fingerprint feature is
selected from.  Each entry carries a **stable ID** (the selection
contract — never a display label), its kind (descriptor vs
fingerprint), family, description, unit (**only where chemically
documented** — an undocumented descriptor carries ``None``, rendered
"undocumented" downstream; a guessed unit is a scientific defect), a
coarse cost class, its missing-value behavior, and for fingerprints
the family-specific controls it actually supports (radius is declared
ONLY for the families where it has meaning — item 19's rule).

The estimate lane answers "how many columns and how much memory"
BEFORE a run (item 20); the exact-column mapping turns selected IDs
into engine names for the compute lane (item 18's select-exact-columns
contract).  Feature IDs, parameters and selected columns persist
through the compute lane's provenance (item 23).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from pharmaml.exceptions import DataValidationError

#: RDKit 2D descriptors with a chemically DOCUMENTED unit.  Everything
#: absent here is honestly unit-less in the catalog (None).  Sources:
#: RDKit's own descriptor docs (MolWt family = g/mol; TPSA = Å²;
#: MolLogP = the octanol/water partition log-ratio, dimensionless;
#: fragment counts = plain counts).
_DOCUMENTED_UNITS: dict[str, str] = {
    "MolWt": "g/mol",
    "HeavyAtomMolWt": "g/mol",
    "ExactMolWt": "g/mol",
    "TPSA": "A^2",
    "MolLogP": "dimensionless (octanol/water partition log-ratio)",
    "MolMR": "cm^3/mol",
}


@dataclass(frozen=True)
class CatalogEntry:
    """One selectable feature family/column in the catalog."""

    id: str
    kind: str  # "descriptor" | "fingerprint"
    family: str
    label: str
    description: str
    unit: str | None
    cost: str  # "cheap" | "moderate" | "expensive"
    missing_behavior: str  # "nan" | "row_dropped" | "not_applicable"
    controls: dict[str, Any] = field(default_factory=dict)

    def public(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "kind": self.kind,
            "family": self.family,
            "label": self.label,
            "description": self.description,
            "unit": self.unit,
            "cost": self.cost,
            "missing_behavior": self.missing_behavior,
            "controls": dict(self.controls),
        }


def _default_columns(entry: CatalogEntry, params: dict[str, Any]) -> int:
    if entry.kind == "descriptor":
        return 1
    if entry.id == "maccs":
        return 166  # the fixed MACCS key count
    return int(params.get("n_bits", entry.controls.get("n_bits", {}).get("default", 2048)))


def _itemsize(entry: CatalogEntry, params: dict[str, Any]) -> int:
    if entry.kind == "descriptor":
        return 8  # float64
    if entry.id == "maccs":
        return 1  # binary keys
    counts = entry.controls.get("counts")
    if counts and params.get("counts", counts.get("default", False)):
        return 4  # uint32 count fingerprints
    return 1  # uint8 bit fingerprints


_FINGERPRINT_ENTRIES: list[CatalogEntry] = [
    CatalogEntry(
        id="fp.morgan",
        kind="fingerprint",
        family="fingerprint",
        label="Morgan (ECFP-style)",
        description=(
            "Circular-environment fingerprint (ECFP-style). Radius is "
            "meaningful for this family; supports count vectors and "
            "chirality-annotated environments."
        ),
        unit=None,
        cost="cheap",
        missing_behavior="row_dropped",
        controls={
            "radius": {"min": 0, "max": 6, "default": 2},
            "n_bits": {"min": 33, "max": 16384, "default": 2048},
            "counts": {"default": False},
            "chirality": {"default": False},
        },
    ),
    CatalogEntry(
        id="fp.rdkit",
        kind="fingerprint",
        family="fingerprint",
        label="RDKit path-based",
        description=(
            "Path-based fingerprint. Radius is NOT a parameter of this "
            "family (declared controls only); binary bits."
        ),
        unit=None,
        cost="cheap",
        missing_behavior="row_dropped",
        controls={"n_bits": {"min": 33, "max": 16384, "default": 2048}},
    ),
    CatalogEntry(
        id="fp.atom_pair",
        kind="fingerprint",
        family="fingerprint",
        label="Atom-pair",
        description=(
            "Atom-pair fingerprint. Radius is NOT a parameter of this "
            "family; binary bits (no count flavour)."
        ),
        unit=None,
        cost="cheap",
        missing_behavior="row_dropped",
        controls={"n_bits": {"min": 33, "max": 16384, "default": 2048}},
    ),
    CatalogEntry(
        id="fp.avalon",
        kind="fingerprint",
        family="fingerprint",
        label="Avalon",
        description=(
            "Avalon fingerprint. Radius is NOT a parameter of this "
            "family; supports count vectors."
        ),
        unit=None,
        cost="cheap",
        missing_behavior="row_dropped",
        controls={
            "n_bits": {"min": 33, "max": 16384, "default": 2048},
            "counts": {"default": False},
        },
    ),
    CatalogEntry(
        id="maccs",
        kind="fingerprint",
        family="fingerprint",
        label="MACCS (166 keys)",
        description=(
            "The fixed 166-key MACCS structural key set — no fold "
            "length, no radius, no counts."
        ),
        unit=None,
        cost="cheap",
        missing_behavior="row_dropped",
        controls={},
    ),
]

_MORDRED_ENTRY = CatalogEntry(
    id="mordred.all",
    kind="descriptor",
    family="mordred",
    label="Mordred suite",
    description=(
        "The Mordred 2D descriptor suite (the .[chem] extra). Column "
        "names are mordred's own; failed cells (Error/Missing) arrive "
        "as NaN with an aggregate warning — an all-NaN column is a "
        "real mordred verdict, not a bug."
    ),
    unit=None,
    cost="expensive",
    missing_behavior="nan",
    controls={},
)

_CATALOG_CACHE: list[CatalogEntry] | None = None


def _build_catalog() -> list[CatalogEntry]:
    entries: list[CatalogEntry] = list(_FINGERPRINT_ENTRIES)
    try:
        from rdkit.Chem import Descriptors

        for name, func in Descriptors.descList:
            doc = (func.__doc__ or "").strip().splitlines()
            description = (
                doc[0].strip()
                if doc
                else f"RDKit 2D descriptor '{name}' (no upstream description)."
            )
            cost = "cheap" if name.startswith(("fr_", "Num", "n")) else "moderate"
            unit = _DOCUMENTED_UNITS.get(name)
            if unit is None and name.startswith(("fr_", "Num")):
                # fragment counts and atom/electron counts are plain
                # counts by definition (documented semantics)
                unit = "count"
            entries.append(
                CatalogEntry(
                    id=f"rdkit.{name}",
                    kind="descriptor",
                    family="rdkit_2d",
                    label=name,
                    description=description,
                    unit=unit,
                    cost=cost,
                    missing_behavior="row_dropped",
                )
            )
    except ImportError:  # pragma: no cover -- rdkit is a pinned dep
        pass
    entries.append(_MORDRED_ENTRY)
    return entries


def _catalog() -> list[CatalogEntry]:
    global _CATALOG_CACHE
    if _CATALOG_CACHE is None:
        _CATALOG_CACHE = _build_catalog()
    return _CATALOG_CACHE


_VALID_FAMILIES = {"rdkit_2d", "fingerprint", "mordred"}
_VALID_KINDS = {"descriptor", "fingerprint"}


def search_catalog(
    *,
    family: str | None = None,
    kind: str | None = None,
    query: str | None = None,
) -> list[CatalogEntry]:
    """The catalog with family/kind filters and a case-insensitive
    free-text search over id, label and description."""
    if family is not None and family not in _VALID_FAMILIES:
        raise DataValidationError(
            f"unknown family {family!r} -- valid families: "
            f"{', '.join(sorted(_VALID_FAMILIES))}"
        )
    if kind is not None and kind not in _VALID_KINDS:
        raise DataValidationError(
            f"unknown kind {kind!r} -- valid kinds: "
            f"{', '.join(sorted(_VALID_KINDS))}"
        )
    entries = _catalog()
    if family is not None:
        entries = [e for e in entries if e.family == family]
    if kind is not None:
        entries = [e for e in entries if e.kind == kind]
    if query:
        needle = query.strip().lower()
        entries = [
            e
            for e in entries
            if needle in e.id.lower()
            or needle in e.label.lower()
            or needle in e.description.lower()
        ]
    return entries


def get_entry(entry_id: str) -> CatalogEntry:
    for entry in _catalog():
        if entry.id == entry_id:
            return entry
    raise DataValidationError(
        f"unknown catalog id {entry_id!r} -- search the catalog for valid ids"
    )


def _normalize_selection(
    selection: list[Any],
) -> list[tuple[CatalogEntry, dict[str, Any]]]:
    """Accept plain id strings or ``{"id": ..., "params": {...}}``"""
    normalized: list[tuple[CatalogEntry, dict[str, Any]]] = []
    for item in selection:
        if isinstance(item, str):
            normalized.append((get_entry(item), {}))
        elif isinstance(item, dict) and "id" in item:
            entry = get_entry(str(item["id"]))
            params = dict(item.get("params") or {})
            unknown = sorted(set(params) - set(entry.controls))
            if unknown:
                raise DataValidationError(
                    f"control(s) {', '.join(unknown)} are not declared for "
                    f"{entry.id!r} ({entry.family} family) -- declared "
                    f"controls: {', '.join(sorted(entry.controls)) or 'none'}"
                )
            normalized.append((entry, params))
        else:
            raise DataValidationError(
                f"selection entries must be catalog id strings or "
                f"{{'id': ..., 'params': ...}} objects, got {item!r}"
            )
    return normalized


def estimate_selection(
    selection: list[Any], n_rows: int
) -> dict[str, Any]:
    """Item 20 — the pre-run column/memory estimate for a selection.

    Honest arithmetic: columns x rows x itemsize, no fabricated
    wall-clock numbers (a coarse per-entry cost class rides instead).
    """
    if not isinstance(n_rows, int) or isinstance(n_rows, bool):
        raise DataValidationError(f"n_rows must be an integer, got {n_rows!r}")
    if n_rows <= 0:
        raise DataValidationError(f"n_rows must be >= 1, got {n_rows}")
    if not selection:
        raise DataValidationError(
            "selection is empty -- pick at least one catalog entry"
        )
    normalized = _normalize_selection(selection)
    per_entry: list[dict[str, Any]] = []
    total_columns = 0
    total_bytes = 0
    for entry, params in normalized:
        columns = _default_columns(entry, params)
        itemsize = _itemsize(entry, params)
        row_bytes = columns * itemsize
        per_entry.append(
            {
                "id": entry.id,
                "family": entry.family,
                "kind": entry.kind,
                "columns": columns,
                "itemsize_bytes": itemsize,
                "cost": entry.cost,
                "params": params,
            }
        )
        total_columns += columns
        total_bytes += row_bytes * n_rows
    return {
        "columns": total_columns,
        "n_rows": n_rows,
        "estimated_bytes": total_bytes,
        "entries": per_entry,
        "note": (
            "arithmetic estimate: columns x rows x itemsize; actual "
            "peak memory includes transient copies during computation"
        ),
    }


def rdkit_descriptor_names(selection: list[str]) -> list[str]:
    """Map selected catalog IDs to RDKit descriptor names for the
    exact-column compute lane (rdkit-family descriptor IDs only)."""
    names: list[str] = []
    for entry_id in selection:
        entry = get_entry(entry_id)
        if entry.family != "rdkit_2d" or entry.kind != "descriptor":
            raise DataValidationError(
                f"{entry_id!r} is not an rdkit 2D descriptor -- the "
                "exact-columns compute lane accepts rdkit.* descriptor "
                "ids only"
            )
        names.append(entry.label)
    return names


__all__ = [
    "CatalogEntry",
    "estimate_selection",
    "get_entry",
    "rdkit_descriptor_names",
    "search_catalog",
]
