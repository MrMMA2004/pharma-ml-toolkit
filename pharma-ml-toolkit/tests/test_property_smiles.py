"""Property-based tests for SMILES parsing.

The module skips when ``hypothesis`` or RDKit is missing so the core suite
stays dependency-light.  A skip is better than a pass: the old helper
returned True from the validity check when RDKit was absent, which made the
assertion vacuous.
"""

from __future__ import annotations

import pytest

hypothesis = pytest.importorskip("hypothesis", reason="hypothesis not installed")
Chem = pytest.importorskip("rdkit.Chem", reason="rdkit not installed")

SMILES_LIKE = hypothesis.strategies.text(
    alphabet="CNOPSFClBr[]()=#@+-123456789", min_size=1, max_size=20
)


@hypothesis.given(SMILES_LIKE)
def test_smiles_parse_never_crashes(s: str) -> None:
    """Any SMILES-like text must parse to a molecule or to None, never raise."""
    mol = Chem.MolFromSmiles(s)
    assert mol is None or isinstance(mol, Chem.Mol)
