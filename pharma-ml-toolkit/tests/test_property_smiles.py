"""Property-based tests for SMILES parsing.

The module skips when ``hypothesis`` or RDKit is missing so the core suite
stays dependency-light.  A skip is better than a pass: the old helper
returned True from the validity check when RDKit was absent, which made the
assertion vacuous.
"""

from __future__ import annotations

import pytest

try:
    from hypothesis import given
    from hypothesis import strategies as st
except ImportError:  # pragma: no cover - environment dependent
    pytest.skip("hypothesis not installed", allow_module_level=True)


def _is_valid_smiles(s: str) -> bool:
    try:
        from rdkit import Chem  # type: ignore
    except ImportError:
        return True
    return Chem.MolFromSmiles(s) is not None


@given(st.text(alphabet="CNOPSFClBr[]()=#@+-123456789", min_size=1, max_size=20))
def test_smiles_parse_never_crashes(s: str) -> None:
    """Any SMILES-like text must parse to a molecule or to None, never raise."""
    try:
        from rdkit import Chem  # type: ignore
    except ImportError:  # pragma: no cover - environment dependent
        pytest.skip("rdkit not installed")
    mol = Chem.MolFromSmiles(s)
    assert mol is None or isinstance(mol, Chem.Mol)
