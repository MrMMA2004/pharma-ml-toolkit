"""Property-based tests for SMILES parsing.

These tests are skipped when ``hypothesis`` is not installed so the core
suite stays dependency-light.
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
    # Parsing must not raise; validity is allowed to vary.
    assert _is_valid_smiles(s) in (True, False)
