"""PubChem connector alias (offline CSV mapper).

The implementation lives in :mod:`pharmaml.connectors`; this module keeps
a chem-namespace import path stable for callers and tests.
"""

from pharmaml.connectors import (
    CANONICAL_COLUMNS,
    PubChemColumnMapping,
    map_columns,
    map_pubchem_compounds,
    map_pubchem_csv,
    pubchem_compound_mapper,
    pubchem_mapper,
)

__all__ = [
    "CANONICAL_COLUMNS",
    "PubChemColumnMapping",
    "map_columns",
    "map_pubchem_compounds",
    "map_pubchem_csv",
    "pubchem_compound_mapper",
    "pubchem_mapper",
]
