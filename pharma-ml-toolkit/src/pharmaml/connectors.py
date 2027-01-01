"""Offline connectors for public scientific dumps.

The app never calls a remote service at analysis time.  A user downloads
a public dump (CSV/TSV/TSDF) with their own tool and imports it through
the normal dataset loader; this module maps the source columns to the
PharmaML schema so the import is repeatable and documented.

The slices cover PubChem compound CSV exports and ChEMBL molecule CSV
exports, which are the simplest public dumps (one row per compound,
SMILES + identifiers).
"""

from __future__ import annotations

from dataclasses import dataclass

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


@dataclass(frozen=True)
class ChemblColumnMapping:
    """Column names in a ChEMBL molecule CSV export."""

    smiles: str = "canonical_smiles"
    chembl_id: str | None = "molecule_chembl_id"
    name: str | None = "pref_name"
    molecular_formula: str | None = "molecular_formula"
    molecular_weight: str | None = "molecular_weight"
    inchi: str | None = "inchi"
    inchi_key: str | None = "inchi_key"


# Canonical PharmaML columns produced by the PubChem mapper.
CANONICAL_COLUMNS: tuple[str, ...] = (
    "smiles",
    "pubchem_cid",
    "name",
    "molecular_formula",
    "molecular_weight",
    "inchi",
    "inchi_key",
)

# Canonical PharmaML columns produced by the ChEMBL mapper.
CHEMBL_CANONICAL_COLUMNS: tuple[str, ...] = (
    "smiles",
    "chembl_id",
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


def _map_compounds(
    frame: pd.DataFrame,
    pairs: tuple[tuple[str, str | None], ...],
    family: str,
) -> pd.DataFrame:
    """Keep the mapped canonical columns present in ``frame``; require SMILES."""
    source_to_canonical: dict[str, str] = {}
    for canonical, source in pairs:
        if source and source in frame.columns:
            source_to_canonical[canonical] = source
    if "smiles" not in source_to_canonical:
        raise ValueError(
            f"the {family} frame has no SMILES column; pass a mapping with "
            "a valid 'smiles' source column"
        )
    return map_columns(frame, source_to_canonical)


def _pubchem_pairs(mapping: PubChemColumnMapping) -> tuple[tuple[str, str | None], ...]:
    return (
        ("smiles", mapping.smiles),
        ("pubchem_cid", mapping.cid),
        ("name", mapping.name),
        ("molecular_formula", mapping.molecular_formula),
        ("molecular_weight", mapping.molecular_weight),
        ("inchi", mapping.inchi),
        ("inchi_key", mapping.inchi_key),
    )


def _chembl_pairs(mapping: ChemblColumnMapping) -> tuple[tuple[str, str | None], ...]:
    return (
        ("smiles", mapping.smiles),
        ("chembl_id", mapping.chembl_id),
        ("name", mapping.name),
        ("molecular_formula", mapping.molecular_formula),
        ("molecular_weight", mapping.molecular_weight),
        ("inchi", mapping.inchi),
        ("inchi_key", mapping.inchi_key),
    )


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
    return _map_compounds(frame, _pubchem_pairs(mapping), "PubChem")


def map_chembl_compounds(
    frame: pd.DataFrame,
    mapping: ChemblColumnMapping | None = None,
) -> pd.DataFrame:
    """Map a ChEMBL molecule CSV export to the PharmaML compound schema.

    Only the columns named by ``mapping`` are kept; missing optional
    columns are skipped.  Rows without a SMILES value are dropped.  The
    returned frame always contains a ``smiles`` column.
    """
    mapping = mapping or ChemblColumnMapping()
    return _map_compounds(frame, _chembl_pairs(mapping), "ChEMBL")


# Convenience aliases for callers that expect other names.
map_pubchem_csv = map_pubchem_compounds
pubchem_compound_mapper = map_pubchem_compounds
pubchem_mapper = map_pubchem_compounds
map_chembl_csv = map_chembl_compounds
chembl_compound_mapper = map_chembl_compounds
