"""Part 35 Phase 4 queue item 8 -- the offline PubChem connector API.

``POST /api/v1/connectors/pubchem/import`` is a thin contract over
:mod:`pharmaml.connectors`: a local PubChem CSV dump is mapped to the
canonical schema and cached as a downloadable CSV artifact; an
explicit target column also registers the mapped table as a dataset
through the normal loader. No network call happens on the server and
no target is ever fabricated.
"""

from __future__ import annotations

import io

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


def _pubchem_csv() -> bytes:
    frame = pd.DataFrame(
        {
            "SMILES": ["CCO", None, "c1ccccc1", "CCN"],
            "CID": [702, 1, 241, 8028],
            "IUPACName": ["ethanol", "missing", "benzene", "ethylamine"],
            "MolecularFormula": ["C2H6O", "CH4", "C6H6", "C2H7N"],
            "MolecularWeight": [46.07, 16.04, 78.11, 45.08],
            "InChI": [
                "InChI=1S/C2H6O/c1-2-3/h3H,2H2,1H3",
                "",
                "InChI=1S/C6H6/c1-2-4-6-5-3-1/h1-6H",
                "",
            ],
            "InChIKey": ["LFQSCWFLJHTTHZ-UHFFFAOYSA-N", "", "UHOVQNZJYSORNB-UHFFFAOYSA-N", ""],
        }
    )
    return frame.to_csv(index=False).encode("utf-8")


def _post(client: TestClient, data: dict | None = None, *, filename: str = "pubchem.csv", payload: bytes | None = None):
    return client.post(
        "/api/v1/connectors/pubchem/import",
        headers=auth_headers(),
        files={"file": (filename, payload if payload is not None else _pubchem_csv(), "text/csv")},
        data=data or {},
    )


class TestPubchemConnectorImport:
    def test_maps_local_csv_and_caches_the_mapped_artifact(self, client) -> None:
        r = _post(client)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["connector"] == "pubchem-csv"
        assert body["engine"] == "pharmaml.connectors"
        assert body["rows_in"] == 4
        assert body["rows_out"] == 3
        assert body["rows_dropped_missing_smiles"] == 1
        assert body["columns"] == [
            "smiles",
            "pubchem_cid",
            "name",
            "molecular_formula",
            "molecular_weight",
            "inchi",
            "inchi_key",
        ]
        assert body["mapping"]["smiles"] == "SMILES"
        assert body["dataset"] is None
        assert body["target"] is None
        assert "no dataset registered" in body["note"]
        assert [row["smiles"] for row in body["preview"]] == [
            "CCO",
            "c1ccccc1",
            "CCN",
        ]
        artifact = body["artifact"]
        assert artifact["kind"] == "connector-pubchem-csv"
        assert artifact["filename"].endswith("-pubchem-mapped.csv")
        # the cached artifact downloads through the real artifact route
        d = client.get(artifact["download_url"], headers=auth_headers())
        assert d.status_code == 200, d.text
        mapped = pd.read_csv(io.StringIO(d.text))
        assert list(mapped.columns) == body["columns"]
        assert mapped["smiles"].tolist() == ["CCO", "c1ccccc1", "CCN"]
        # no dataset was registered
        listed = client.get("/api/v1/datasets", headers=auth_headers()).json()
        assert listed["datasets"] == []

    def test_explicit_target_registers_a_dataset_with_provenance(self, client) -> None:
        r = _post(client, {"target": "molecular_weight"})
        assert r.status_code == 200, r.text
        body = r.json()
        dataset = body["dataset"]
        assert dataset is not None
        assert dataset["target"] == "molecular_weight"
        assert dataset["shape"][0] == 3
        assert dataset["derived"]["kind"] == "pubchem-csv"
        assert dataset["derived"]["workflow"] == "connectors"
        assert dataset["derived"]["rows_dropped_missing_smiles"] == 1
        assert dataset["derived"]["smiles_column"] == "SMILES"
        listed = client.get("/api/v1/datasets", headers=auth_headers()).json()
        assert [entry["dataset_id"] for entry in listed["datasets"]] == [
            dataset["dataset_id"]
        ]

    def test_custom_column_mapping_and_blank_optional_columns(self, client) -> None:
        frame = pd.DataFrame(
            {
                "canon_smiles": ["CCO", "c1ccccc1"],
                "PUBCHEM_ID": [702, 241],
                "MW": [46.07, 78.11],
            }
        )
        r = _post(
            client,
            {
                "smiles_column": "canon_smiles",
                "cid_column": "PUBCHEM_ID",
                "name_column": "",
                "molecular_formula_column": "",
                "molecular_weight_column": "MW",
                "inchi_column": "",
                "inchi_key_column": "",
            },
            payload=frame.to_csv(index=False).encode("utf-8"),
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["columns"] == ["smiles", "pubchem_cid", "molecular_weight"]
        assert body["mapping"] == {
            "smiles": "canon_smiles",
            "pubchem_cid": "PUBCHEM_ID",
            "molecular_weight": "MW",
        }

    def test_missing_smiles_column_is_a_typed_422(self, client) -> None:
        payload = pd.DataFrame({"CID": [1, 2], "Name": ["a", "b"]}).to_csv(index=False).encode("utf-8")
        r = _post(client, payload=payload)
        assert r.status_code == 422
        assert "no SMILES column" in r.json()["detail"]

    def test_unknown_target_column_is_a_typed_422_without_side_effects(self, client) -> None:
        r = _post(client, {"target": "activity"})
        assert r.status_code == 422
        assert "not in the mapped table" in r.json()["detail"]
        # A refused import leaves neither a cached artifact nor a dataset.
        artifacts = client.get(
            "/api/v1/artifacts",
            headers=auth_headers(),
            params={"workflow": "connectors"},
        ).json()
        assert artifacts["artifacts"] == []
        listed = client.get("/api/v1/datasets", headers=auth_headers()).json()
        assert listed["datasets"] == []

    def test_unsupported_suffix_and_empty_upload_are_refused(self, client) -> None:
        r = _post(client, filename="dump.xlsx", payload=b"x")
        assert r.status_code == 415
        empty = _post(client, payload=b"")
        assert empty.status_code == 422

    def test_tab_separated_dump_is_read(self, client) -> None:
        payload = b"SMILES\tCID\tIUPACName\nCCO\t702\tethanol\n"
        r = _post(client, filename="pubchem.tsv", payload=payload)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["rows_out"] == 1
        assert body["columns"] == ["smiles", "pubchem_cid", "name"]


class TestChemblConnectorImport:
    def _csv(self) -> bytes:
        frame = pd.DataFrame(
            {
                "canonical_smiles": ["CCO", None, "c1ccccc1"],
                "molecule_chembl_id": ["CHEMBL545", "CHEMBL1", "CHEMBL1622"],
                "pref_name": ["ethanol", "missing", "benzene"],
                "molecular_weight": [46.07, 16.04, 78.11],
            }
        )
        return frame.to_csv(index=False).encode("utf-8")

    def _post(self, client: TestClient, data: dict | None = None):
        return client.post(
            "/api/v1/connectors/chembl/import",
            headers=auth_headers(),
            files={"file": ("chembl.csv", self._csv(), "text/csv")},
            data=data or {},
        )

    def test_maps_chembl_csv_and_registers_with_an_explicit_target(self, client) -> None:
        r = self._post(client, {"target": "molecular_weight"})
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["connector"] == "chembl-csv"
        assert body["rows_in"] == 3
        assert body["rows_out"] == 2
        assert body["columns"] == ["smiles", "chembl_id", "name", "molecular_weight"]
        assert body["mapping"] == {
            "smiles": "canonical_smiles",
            "chembl_id": "molecule_chembl_id",
            "name": "pref_name",
            "molecular_weight": "molecular_weight",
        }
        assert body["artifact"]["kind"] == "connector-chembl-csv"
        assert body["artifact"]["filename"].endswith("-chembl-mapped.csv")
        assert body["dataset"]["name"] == "chembl (chembl)"
        assert body["dataset"]["target"] == "molecular_weight"

    def test_chembl_cache_only_without_a_target(self, client) -> None:
        r = self._post(client)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["dataset"] is None
        assert "no dataset registered" in body["note"]

    def test_chembl_unknown_target_is_a_typed_422(self, client) -> None:
        r = self._post(client, {"target": "activity"})
        assert r.status_code == 422
        assert "not in the mapped table" in r.json()["detail"]


class TestConnectorUploadCap:
    def test_upload_over_the_cap_names_the_limit_and_the_split_hint(
        self, client, monkeypatch
    ) -> None:
        from pharmaml.api.routes import connectors as connectors_route

        monkeypatch.setattr(connectors_route, "MAX_UPLOAD_BYTES", 32)
        r = _post(client, payload=b"SMILES,CID\n" + b"CCO,702\n" * 20)
        assert r.status_code == 413
        detail = r.json()["detail"]
        assert "32-byte session cap" in detail
        assert "Split the file" in detail
