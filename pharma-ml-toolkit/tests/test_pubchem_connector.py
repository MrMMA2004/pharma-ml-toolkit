import pandas as pd
import pytest

from pharmaml.connectors import map_chembl_compounds, map_pubchem_compounds


def test_map_pubchem_compounds_keeps_smiles_and_ids() -> None:
    frame = pd.DataFrame(
        {
            "SMILES": ["CCO", None, "c1ccccc1"],
            "CID": [1, 2, 3],
            "IUPACName": ["ethanol", "x", "benzene"],
        }
    )
    mapped = map_pubchem_compounds(frame)
    assert list(mapped.columns) == ["smiles", "pubchem_cid", "name"]
    assert mapped["smiles"].tolist() == ["CCO", "c1ccccc1"]
    assert mapped["pubchem_cid"].tolist() == [1, 3]


def test_map_pubchem_compounds_requires_smiles() -> None:
    frame = pd.DataFrame({"CID": [1, 2]})
    try:
        map_pubchem_compounds(frame)
    except ValueError as exc:
        assert "SMILES" in str(exc)
    else:
        raise AssertionError("expected ValueError")



def test_map_chembl_compounds_keeps_chembl_identifiers_and_drops_blank_smiles() -> None:
    frame = pd.DataFrame(
        {
            "canonical_smiles": ["CCO", "", "c1ccccc1"],
            "molecule_chembl_id": ["CHEMBL545", "CHEMBL1", "CHEMBL1622"],
            "pref_name": ["ethanol", "missing", "benzene"],
        }
    )
    mapped = map_chembl_compounds(frame)
    assert list(mapped.columns) == ["smiles", "chembl_id", "name"]
    assert mapped["smiles"].tolist() == ["CCO", "c1ccccc1"]
    assert mapped["chembl_id"].tolist() == ["CHEMBL545", "CHEMBL1622"]


def test_map_chembl_compounds_requires_a_configured_smiles_column() -> None:
    frame = pd.DataFrame({"molecule_chembl_id": ["CHEMBL545"]})
    with pytest.raises(ValueError, match="ChEMBL frame has no SMILES column"):
        map_chembl_compounds(frame)
