import pandas as pd

from pharmaml.connectors import map_pubchem_compounds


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
