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
            # The catalog is the routing authority; clients must not
            # maintain a second stable-ID -> engine-family lookup.
            "engine_family": ENGINE_FAMILIES.get(self.id),
            "apply_route": catalog_apply_route(self.id, self.kind),
            "compute_kind": _QUICK_FINGERPRINT_KINDS.get(self.id),
        }


def _default_columns(entry: CatalogEntry, params: dict[str, Any]) -> int:
    # part26 Phase 6 (R433): the fixed-width feature-frame families
    # (torsion/pattern/layered/path-counts/estate/erg/shape_3d/rism)
    # override the n_bits default BEFORE the kind dispatch — the 3d/
    # solvation descriptors are FIXED-WIDTH columns, not 1-per-family
    if entry.id in _FIXED_WIDTHS:
        return _FIXED_WIDTHS[entry.id]
    if entry.id == "d3.mordred_3d":
        from pharmaml.chem.features import mordred_3d_descriptor_names

        return len(mordred_3d_descriptor_names())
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
    if entry.id in _COUNT_FLAVOUR_IDS:
        return 4  # the count-flavour families ARE counts (uint32)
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

# -- part26 Phase 6 (R433, the playground parity): the feature-frame -----
# -- families.  The retired Tk playground's Feature factory exposed the --
# -- 21 families of pharmaml.chem.features.FEATURE_FAMILIES (20 legacy   --
# -- defaults plus opt-in Mordred 3D); the part25 catalog below covered  --
# -- only the quick-compute lane's four kinds. These entries declare the --
# -- actual FeatureConfig controls: Morgan families carry radius/bits/   --
# -- chirality, hashed generator families have fixed widths, and Mordred --
# -- 3D width is package-discovered.                                    --

_FEATURE_FRAME_ENTRIES: list[CatalogEntry] = [
    CatalogEntry(
        id="fp.morgan_scaffold",
        kind="fingerprint",
        family="fingerprint",
        label="Morgan scaffold-scoped",
        description=(
            "Circular fingerprint computed over the Murcko SCAFFOLD "
            "(the playground's morgan_scaffold family; radius and "
            "chirality ride the shared morgan_* knobs, fold length "
            "n_bits)."
        ),
        unit=None,
        cost="cheap",
        missing_behavior="row_dropped",
        controls={
            "radius": {"min": 0, "max": 6, "default": 2},
            "n_bits": {"min": 33, "max": 16384, "default": 2048},
            "chirality": {"default": False},
        },
    ),
    CatalogEntry(
        id="fp.fcfp",
        kind="fingerprint",
        family="fingerprint",
        label="FCFP bits (feature invariants)",
        description=(
            "Circular fingerprint with Gasteiger FEATURE invariants "
            "replacing the connectivity invariants (the playground's "
            "fcfp family). The feature-invariant generator drops the "
            "chiral tag by RDKit's own design — a chirality-sensitive "
            "pair stays identical (the engine's own verified note)."
        ),
        unit=None,
        cost="cheap",
        missing_behavior="row_dropped",
        controls={
            "radius": {"min": 0, "max": 6, "default": 2},
            "n_bits": {"min": 33, "max": 16384, "default": 2048},
            "chirality": {"default": False},
        },
    ),
    CatalogEntry(
        id="fp.fcfp_count",
        kind="fingerprint",
        family="fingerprint",
        label="FCFP counts",
        description=(
            "The count flavour of the feature-invariant circular "
            "fingerprint (the playground's fcfp_count family) — one "
            "uint32 per folded environment, fixed fold length 2048. "
            "Radius and chirality use the shared Morgan-style controls."
        ),
        unit=None,
        cost="cheap",
        missing_behavior="row_dropped",
        controls={
            "radius": {"min": 0, "max": 6, "default": 2},
            "chirality": {"default": False},
        },
    ),
    CatalogEntry(
        id="fp.topological_torsion",
        kind="fingerprint",
        family="fingerprint",
        label="Topological torsion bits",
        description=(
            "Topological torsion fingerprint (the playground's "
            "topological family) — fixed 2048-bit fold, no radius."
        ),
        unit=None,
        cost="cheap",
        missing_behavior="row_dropped",
        controls={},
    ),
    CatalogEntry(
        id="fp.topological_torsion_count",
        kind="fingerprint",
        family="fingerprint",
        label="Topological torsion counts",
        description=(
            "The count flavour of the topological torsion fingerprint "
            "(the playground's topological_count family) — fixed "
            "2048-wide uint32 fold."
        ),
        unit=None,
        cost="cheap",
        missing_behavior="row_dropped",
        controls={},
    ),
    CatalogEntry(
        id="fp.rdkit_path_counts",
        kind="fingerprint",
        family="fingerprint",
        label="RDKit path counts",
        description=(
            "RDKit path-based fingerprint as sparse COUNTS folded "
            "modulo 2048 (the playground's rdkit_count family — one "
            "count per path, not one bit)."
        ),
        unit=None,
        cost="cheap",
        missing_behavior="row_dropped",
        controls={},
    ),
    CatalogEntry(
        id="fp.atom_pair_counts",
        kind="fingerprint",
        family="fingerprint",
        label="Atom-pair counts",
        description=(
            "Atom-pair fingerprint as COUNTS folded modulo 2048 (the "
            "playground's atompair_count family — the quick-compute "
            "lane's fp.atom_pair is the binary fold)."
        ),
        unit=None,
        cost="cheap",
        missing_behavior="row_dropped",
        controls={},
    ),
    CatalogEntry(
        id="fp.pattern",
        kind="fingerprint",
        family="fingerprint",
        label="Pattern bits",
        description=(
            "RDKit pattern fingerprint (the playground's pattern "
            "family; substructure-screening semantics) — fixed "
            "2048-bit fold, no radius."
        ),
        unit=None,
        cost="cheap",
        missing_behavior="row_dropped",
        controls={},
    ),
    CatalogEntry(
        id="fp.layered",
        kind="fingerprint",
        family="fingerprint",
        label="Layered bits",
        description=(
            "RDKit layered fingerprint (the playground's layered "
            "family — paths, plus simple atom/bond environment "
            "layers) — fixed 2048-bit fold, no radius."
        ),
        unit=None,
        cost="cheap",
        missing_behavior="row_dropped",
        controls={},
    ),
    CatalogEntry(
        id="fp.estate",
        kind="fingerprint",
        family="fingerprint",
        label="E-State counts (79)",
        description=(
            "The 79 E-State atom-type counts (the playground's "
            "estate family) — fixed width, count semantics."
        ),
        unit=None,
        cost="cheap",
        missing_behavior="row_dropped",
        controls={},
    ),
    CatalogEntry(
        id="fp.erg",
        kind="fingerprint",
        family="fingerprint",
        label="ERG reduced graph (315)",
        description=(
            "The extended reduced graph fingerprint, 315 fixed "
            "dimensions (the playground's erg family)."
        ),
        unit=None,
        cost="moderate",
        missing_behavior="row_dropped",
        controls={},
    ),
    CatalogEntry(
        id="d3.shape_3d",
        kind="descriptor",
        family="3d",
        label="3D shape descriptors (9)",
        description=(
            "Nine per-molecule 3D shape descriptors over ETKDG-"
            "embedded, MMFF-optimized conformers (the playground's "
            "shape_3d family). EXPENSIVE: each molecule is embedded "
            "and optimized first; the n_conformers control bounds the "
            "embedding. Requires the full RDKit distribution (never "
            "silently absent — a missing capability surfaces as the "
            "engine's own typed error)."
        ),
        unit=None,
        cost="expensive",
        missing_behavior="row_dropped",
        controls={"n_conformers": {"min": 1, "max": 10, "default": 3}},
    ),
    CatalogEntry(
        id="d3.mordred_3d",
        kind="descriptor",
        family="3d",
        label="Mordred 3D descriptors (WHIM/RDF and related)",
        description=(
            "Mordred's installed 3D-only descriptor inventory (213 descriptors "
            "on the packaged Mordred 1.2.0 stack), including WHIM/RDF families. "
            "Each molecule is hydrogenated, embedded with the shared ETKDGv3 "
            "seed-42 pipeline, optimized with MMFF94s/UFF fallback, and "
            "evaluated on the actual lowest-energy conformer id. EXPENSIVE "
            "per molecule; n_conformers controls the geometry search. "
            "Missing/error descriptor values remain NaN."
        ),
        unit=None,
        cost="expensive",
        missing_behavior="nan",
        controls={"n_conformers": {"min": 1, "max": 10, "default": 3}},
    ),
    CatalogEntry(
        id="solv.rism_kh",
        kind="descriptor",
        family="solvation",
        label="3D-RISM-KH solvation (10)",
        description=(
            "Ten 3D-RISM-KH solvation descriptors (the playground's "
            "rism family) — the KH closure over the embedded "
            "conformer. EXPENSIVE per molecule; the capability and "
            "its dependency surface are the engine's own (rism "
            "module) — never silently dropped."
        ),
        unit=None,
        cost="expensive",
        missing_behavior="row_dropped",
        controls={},
    ),
]

#: The catalog id -> ``compute_feature_frame`` family mapping (the
#: feature-frame route's vocabulary — pharmaml.chem.features.
#: FEATURE_FAMILIES).  ``descriptors`` (the RDKit 2D block) maps to
#: the ``rdkit.*`` entries (many ids, one engine family) and is
#: deliberately absent: the rdkit_2d rows ARE that family.
ENGINE_FAMILIES: dict[str, str] = {
    "fp.morgan": "ecfp",
    "fp.rdkit": "rdkit_fingerprint",
    "fp.atom_pair": "atompair_count",  # via the feature-frame lane only
    "fp.avalon": "avalon_count",
    "maccs": "maccs",
    "fp.morgan_scaffold": "morgan_scaffold",
    "fp.fcfp": "fcfp",
    "fp.fcfp_count": "fcfp_count",
    "fp.topological_torsion": "topological",
    "fp.topological_torsion_count": "topological_count",
    "fp.rdkit_path_counts": "rdkit_count",
    "fp.atom_pair_counts": "atompair_count",
    "fp.pattern": "pattern",
    "fp.layered": "layered",
    "fp.estate": "estate",
    "fp.erg": "erg",
    "d3.shape_3d": "shape_3d",
    "d3.mordred_3d": "mordred_3d",
    "solv.rism_kh": "rism",
}

#: Engine families covered by another entry's CONTROLS rather than a
#: dedicated id (documented, never silent): ``fp.morgan`` with
#: ``radius=3`` IS ``ecfp3``; ``morgan_full`` is the engine's second
#: name for the radius-2 connectivity-invariant circular family
#: ``fp.morgan`` already expresses (the rar notebook's vocabulary kept
#: both spellings — the engine computes them through the same Morgan
#: computer).
_ENGINE_FAMILY_COVERED_BY: dict[str, str] = {
    "ecfp3": "fp.morgan (radius=3)",
    "morgan_full": "fp.morgan",
}

#: Fixed column counts (families with NO fold-length control — the
#: engine's own constants, mirrored for the estimate lane).
_FIXED_WIDTHS: dict[str, int] = {
    "fp.fcfp_count": 2048,
    "fp.topological_torsion": 2048,
    "fp.topological_torsion_count": 2048,
    "fp.rdkit_path_counts": 2048,
    "fp.atom_pair_counts": 2048,
    "fp.pattern": 2048,
    "fp.layered": 2048,
    "fp.estate": 79,
    "fp.erg": 315,
    "d3.shape_3d": 9,
    "solv.rism_kh": 10,
}

#: Entries whose values are COUNTS by family definition (uint32 in the
#: estimate arithmetic).
_COUNT_FLAVOUR_IDS: frozenset[str] = frozenset(
    {
        "fp.fcfp_count",
        "fp.topological_torsion_count",
        "fp.rdkit_path_counts",
        "fp.atom_pair_counts",
        "fp.estate",
        "fp.erg",
    }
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
    # part26 Phase 6 (R433): the playground's feature-frame families
    # join the catalog AFTER the rdkit 2D block, BEFORE mordred (the
    # fixed order: quick-lane fingerprints, rdkit 2D, feature-frame
    # families, mordred)
    entries.extend(_FEATURE_FRAME_ENTRIES)
    entries.append(_MORDRED_ENTRY)
    return entries


def _catalog() -> list[CatalogEntry]:
    global _CATALOG_CACHE
    if _CATALOG_CACHE is None:
        _CATALOG_CACHE = _build_catalog()
    return _CATALOG_CACHE


_VALID_FAMILIES = {"rdkit_2d", "fingerprint", "mordred", "3d", "solvation"}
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
    """Accept plain ID strings or {"id": ..., "params": {...}} objects."""
    normalized: list[tuple[CatalogEntry, dict[str, Any]]] = []
    for item in selection:
        if isinstance(item, str):
            entry, params = get_entry(item), {}
        elif isinstance(item, dict) and "id" in item:
            entry = get_entry(str(item["id"]))
            raw_params = item.get("params") or {}
            if not isinstance(raw_params, dict):
                raise DataValidationError(
                    f"params for {entry.id!r} must be an object"
                )
            params = dict(raw_params)
        else:
            raise DataValidationError(
                f"selection entries must be catalog ID strings or "
                f"{{'id': ..., 'params': ...}} objects, got {item!r}"
            )

        unknown = sorted(set(params) - set(entry.controls))
        if unknown:
            raise DataValidationError(
                f"control(s) {', '.join(unknown)} are not declared for "
                f"{entry.id!r} ({entry.family} family) -- declared "
                f"controls: {', '.join(sorted(entry.controls)) or 'none'}"
            )
        for control, value in params.items():
            schema = entry.controls[control]
            default = schema.get("default")
            if isinstance(default, bool):
                if not isinstance(value, bool):
                    raise DataValidationError(
                        f"{control} for {entry.id!r} must be a boolean"
                    )
            elif "min" in schema or "max" in schema:
                if isinstance(value, bool) or not isinstance(value, int):
                    raise DataValidationError(
                        f"{control} for {entry.id!r} must be an integer"
                    )
                if "min" in schema and value < schema["min"]:
                    raise DataValidationError(
                        f"{control} for {entry.id!r} must be >= {schema['min']}"
                    )
                if "max" in schema and value > schema["max"]:
                    raise DataValidationError(
                        f"{control} for {entry.id!r} must be <= {schema['max']}"
                    )
        normalized.append((entry, params))
    return normalized


#: The quick DS-3 endpoint computes one of these four fingerprint kinds.
_QUICK_FINGERPRINT_KINDS: dict[str, str] = {
    "fp.morgan": "morgan",
    "fp.rdkit": "rdkit",
    "fp.atom_pair": "atom_pair",
    "fp.avalon": "avalon",
}


def catalog_apply_route(entry_id: str, kind: str) -> str | None:
    """Return the existing registration route for one stable catalog ID."""
    if kind == "descriptor" and entry_id.startswith("rdkit."):
        return "descriptors"
    if kind == "fingerprint" and entry_id in _QUICK_FINGERPRINT_KINDS:
        return "frames"
    if entry_id in ENGINE_FAMILIES:
        return "feature-frames"
    return None


def resolve_catalog_apply_selection(
    selection: list[Any], *, route: str
) -> dict[str, Any]:
    """Resolve catalog IDs and declared controls to an existing engine.

    Shared FeatureConfig knobs must agree across all selected families.
    The quick DS-3 route accepts one catalog item because it computes one
    fingerprint kind per derived dataset. Unsupported or mixed-route
    selections fail before the source dataset is touched.
    """
    if route not in {"frames", "feature-frames"}:
        raise DataValidationError(f"unsupported catalog apply route {route!r}")
    if not selection:
        raise DataValidationError("catalog selection is empty")
    normalized = _normalize_selection(selection)
    ids = [entry.id for entry, _ in normalized]
    if len(ids) != len(set(ids)):
        raise DataValidationError("catalog selection must not repeat an entry")
    routes = [catalog_apply_route(entry.id, entry.kind) for entry, _ in normalized]
    if any(item_route != route for item_route in routes):
        raise DataValidationError(
            f"catalog selection does not belong to the {route!r} registration route"
        )

    selection_record = [
        {
            "id": entry.id,
            "engine_family": ENGINE_FAMILIES.get(entry.id),
            "params": {
                name: params.get(name, schema.get("default"))
                for name, schema in entry.controls.items()
            },
        }
        for entry, params in normalized
    ]

    if route == "frames":
        if len(normalized) != 1:
            raise DataValidationError(
                "the quick fingerprint registration route accepts one catalog entry at a time"
            )
        entry, params = normalized[0]
        effective = {
            name: params.get(name, schema.get("default"))
            for name, schema in entry.controls.items()
        }
        return {
            "kind": _QUICK_FINGERPRINT_KINDS[entry.id],
            "radius": effective.get("radius", 2),
            "n_bits": effective.get("n_bits", 2048),
            "as_counts": effective.get("counts", False),
            "include_chirality": effective.get("chirality", False),
            "families": [],
            "catalog_selection": selection_record,
        }

    families: list[str] = []
    merged: dict[str, Any] = {}
    control_names = {
        "radius": "morgan_radius",
        "n_bits": "morgan_bits",
        "counts": "as_counts",
        "chirality": "include_chirality",
        "n_conformers": "n_conformers",
    }
    defaults = {
        "morgan_radius": 2,
        "morgan_bits": 2048,
        "as_counts": False,
        "include_chirality": False,
        "n_conformers": 3,
    }
    for entry, params in normalized:
        engine_family = ENGINE_FAMILIES.get(entry.id)
        if engine_family is None:
            raise DataValidationError(
                f"catalog entry {entry.id!r} has no feature-frame engine mapping"
            )
        if engine_family in families:
            raise DataValidationError(
                f"catalog selection maps more than once to engine family {engine_family!r}"
            )
        families.append(engine_family)
        for control, schema in entry.controls.items():
            engine_control = control_names[control]
            value = params.get(control, schema.get("default"))
            if engine_control in merged and merged[engine_control] != value:
                raise DataValidationError(
                    f"selected catalog entries request conflicting {control} values"
                )
            merged[engine_control] = value
    defaults.update(merged)
    return {
        "kind": None,
        "radius": defaults["morgan_radius"],
        "n_bits": defaults["morgan_bits"],
        "as_counts": defaults["as_counts"],
        "include_chirality": defaults["include_chirality"],
        "n_conformers": defaults["n_conformers"],
        "families": families,
        "catalog_selection": selection_record,
    }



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
    "ENGINE_FAMILIES",
    "CatalogEntry",
    "estimate_selection",
    "get_entry",
    "rdkit_descriptor_names",
    "search_catalog",
]
