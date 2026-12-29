"""Offline connectors for public scientific dumps.

The app never calls a remote service at analysis time.  A user downloads
a public dump (CSV/TSDF/TSV) with their own tool and imports it through
the normal dataset loader; this module maps the source columns to the
PharmaML schema so the import is repeatable and documented.

The first slice covers PubChem compound CSV exports, which is the
simplest public dump (one row per compound, SMILES + identifiers).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

import pandas as pd


@dataclass(frozen=True)
class PubChemColumnMapping:
    """Column names in a PubChem compound CSV export."""

    smiles: str = "SMILES"
    cid: str | None = "CID"
    name: str | None = "IUPACName"
    molecular_formula: str | None = "MolecularFormula"
    molecular_weight: str | None = "MolecularWeight"
    inchi: str | None = "InChI"
    inchi_key: str | None = "InChIKey"


# Canonical PharmaML columns produced by the mapper.
CANONICAL_COLUMNS: tuple[str, ...] = (
    "smiles",
    "pubchem_cid",
    "name",
    "molecular_formula",
    "molecular_weight",
    "inchi",
    "inchi_key",
)


def map_columns(frame: pd.DataFrame, mapping: dict[str, str]) -> pd.DataFrame:
    """Rename source columns to canonical columns using ``mapping``.

    ``mapping`` maps canonical column name -> source column name.  Unknown
    source columns are ignored; missing source columns raise
    :class:`ValueError`.  Rows whose SMILES value is missing are dropped.
    """
    if not isinstance(frame, pd.DataFrame):
        raise TypeError("frame must be a pandas DataFrame")
    result = pd.DataFrame()
    for canonical, source in mapping.items():
        if source not in frame.columns:
            raise ValueError(f"source column {source!r} is not in the frame")
        result[canonical] = frame[source]
    if "smiles" in result.columns:
        result = result[result["smiles"].notna()]
        result = result[result["smiles"].astype(str).str.strip() != ""]
    return result.reset_index(drop=True)


def map_pubchem_compounds(
    frame: pd.DataFrame,
    mapping: PubChemColumnMapping | None = None,
) -> pd.DataFrame:
    """Map a PubChem compound CSV export to the PharmaML compound schema.

    Only the columns named by ``mapping`` are kept; missing optional
    columns are skipped.  Rows without a SMILES value are dropped.  The
    returned frame always contains a ``smiles`` column.
    """
    mapping = mapping or PubChemColumnMapping()
    source_to_canonical: dict[str, str] = {}
    pairs = (
        ("smiles", mapping.smiles),
        ("pubchem_cid", mapping.cid),
        ("name", mapping.name),
        ("molecular_formula", mapping.molecular_formula),
        ("molecular_weight", mapping.molecular_weight),
        ("inchi", mapping.inchi),
        ("inchi_key", mapping.inchi_key),
    )
    for canonical, source in pairs:
        if source and source in frame.columns:
            source_to_canonical[canonical] = source
    if "smiles" not in source_to_canonical:
        raise ValueError(
            "the PubChem frame has no SMILES column; pass a mapping with "
            "a valid 'smiles' source column"
        )
    return map_columns(frame, source_to_canonical)


# Convenience aliases for callers that expect other names.
map_pubchem_csv = map_pubchem_compounds
pubchem_compound_mapper = map_pubchem_compounds
pubchem_mapper = map_pubchem_compounds