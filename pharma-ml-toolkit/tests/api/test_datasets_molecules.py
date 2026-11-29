"""DS-4 (the roadmap's row 23) — the molecule-file ingestion lane.

``POST /api/v1/datasets`` now accepts the SDF / MOL / SMI (and gzipped
SDF) families through the REAL converters the tree has always shipped
(``chem/converters.py``'s ``sdf_to_table`` / ``smi_to_csv``) — then
registers through the SAME ``DatasetRecord`` path every table upload
takes: one ingest contract, however the compounds arrived.

The honest clauses the roadmap pins:

* a 3-record SDF round-trips into a queryable dataset: 3 rows, the
  expected canonical-SMILES column, the ``name`` title column, the SD
  property as a typed column — and the target auto-detection the
  tabular lane already provides;
* the ingestion accounting rides ``derived`` verbatim (records_total /
  records_dropped / smiles_column) — an unparseable record is COUNTED,
  never silently dropped;
* the 415 STAYS for unknown suffixes (the lane widens honestly, it
  does not dissolve the gate);
* the upload-size cap is unchanged (413 over the cap);
* a structure-only SMI table answers the SAME honest 422 every
  target-less CSV answers ("no target column found") — the molecule
  lane inherits the tabular contract, not a parallel one.
"""

from __future__ import annotations

import gzip

import pytest
from fastapi.testclient import TestClient
from rdkit import Chem

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"

#: three real, distinct molecules — the round-trip fixture
COMPOUNDS = [
    ("aspirin", "CC(=O)Oc1ccccc1C(=O)O", 5.9),
    ("paracetamol", "CC(=O)Nc1ccc(O)cc1", 4.8),
    ("caffeine", "Cn1cnc2c1c(=O)n(C)c(=O)n2C", 4.0),
]


def _sdf_bytes() -> bytes:
    chunks: list[str] = []
    for name, smiles, activity in COMPOUNDS:
        mol = Chem.MolFromSmiles(smiles)
        assert mol is not None, smiles
        mol.SetProp("_Name", name)
        mol.SetProp("activity", str(activity))
        chunks.append(Chem.MolToMolBlock(mol))
        chunks.append(f">  <activity>\n{activity}\n\n$$$$\n")
    return "".join(chunks).encode("ascii")


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _upload(client, filename: str, content: bytes, **form):
    data = {"mode": "sync"}
    data.update(form)
    return client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": (filename, content, "application/octet-stream")},
        data=data,
    )


def test_a_three_record_sdf_round_trips_into_a_queryable_dataset(client):
    response = _upload(client, "compounds.sdf", _sdf_bytes(), target="activity")
    assert response.status_code == 200, response.text
    dataset = response.json()["dataset"]
    assert dataset["shape"] == [3, 3]
    assert dataset["columns"] == ["SMILES", "name", "activity"]
    assert dataset["target"] == "activity"
    # the canonical SMILES column the rest of the toolkit consumes
    preview = dataset["preview"]
    smiles_index = preview["columns"].index("SMILES")
    smiles = {row[smiles_index] for row in preview["rows"]}
    expected = {Chem.MolToSmiles(Chem.MolFromSmiles(s)) for _, s, _ in COMPOUNDS}
    assert smiles == expected
    # the ingestion accounting rides derived, verbatim
    derived = dataset["derived"]
    assert derived["kind"] == "molecule-ingestion"
    assert derived["format"] == "sdf"
    assert derived["records_total"] == 3
    assert derived["records_dropped"] == 0
    assert derived["smiles_column"] == "SMILES"


def test_the_gzipped_sdf_lane_takes_the_same_path(client):
    payload = gzip.compress(_sdf_bytes())
    response = _upload(client, "compounds.sdf.gz", payload, target="activity")
    assert response.status_code == 200, response.text
    dataset = response.json()["dataset"]
    assert dataset["shape"] == [3, 3]
    assert dataset["derived"]["format"] == "sdf-gz"
    assert dataset["derived"]["records_dropped"] == 0


def test_a_single_record_mol_file_registers_the_same_way(client):
    name, smiles, _ = COMPOUNDS[0]
    mol = Chem.MolFromSmiles(smiles)
    mol.SetProp("_Name", name)
    mol.SetProp("activity", "5.9")
    mol_block = Chem.MolToMolBlock(mol) + ">  <activity>\n5.9\n\n$$$$\n"
    response = _upload(client, "single.mol", mol_block.encode("ascii"),
                       target="activity", task="regression")
    assert response.status_code == 200, response.text
    dataset = response.json()["dataset"]
    assert dataset["shape"][0] == 1
    assert dataset["derived"]["format"] == "mol"


def test_the_smi_lane_streams_and_inherits_the_tabular_contract(client):
    content = b"CC(=O)Oc1ccccc1C(=O)O aspirin\nCC(=O)Nc1ccc(O)cc1 paracetamol\n"
    # with no target column the answer is the SAME honest 422 every
    # target-less table upload answers — the molecule lane inherits the
    # tabular contract, not a parallel one.
    response = _upload(client, "ligands.smi", content)
    assert response.status_code == 422
    assert "target" in response.json()["detail"].lower()


def test_the_415_stays_for_unknown_suffixes(client):
    response = _upload(client, "compounds.mol2", b"@<TRIPOS>MOLECULE\n")
    assert response.status_code == 415
    assert "Unsupported upload type" in response.json()["detail"]
    # and the honest message names both families
    assert ".sdf" in response.json()["detail"]


def test_the_upload_size_cap_is_unchanged(client):
    from pharmaml.api.stores import MAX_UPLOAD_BYTES

    response = _upload(
        client, "big.sdf", b"M" * (MAX_UPLOAD_BYTES + 1), target="activity"
    )
    assert response.status_code == 413


def test_the_unparseable_records_are_counted_not_silent(client):
    payload = _sdf_bytes() + b"this is not a molecule record\n$$$$\n"
    response = _upload(client, "one-bad.sdf", payload, target="activity")
    assert response.status_code == 200, response.text
    derived = response.json()["dataset"]["derived"]
    assert derived["records_total"] == 4
    assert derived["records_dropped"] == 1
    # the good three rows still registered
    assert response.json()["dataset"]["shape"] == [3, 3]
