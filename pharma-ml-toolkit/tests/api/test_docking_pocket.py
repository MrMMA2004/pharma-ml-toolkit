from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _atom(serial: int, name: str, residue: str, chain: str, number: int, x: float) -> str:
    return (
        f"ATOM  {serial:5d} {name:>4s} {residue} {chain}{number:4d}    "
        f"{x:8.3f}{0.0:8.3f}{0.0:8.3f}{1.0:6.2f}{0.0:6.2f}"
        f"           {name[0]:>2s}"
    )


def _protein() -> str:
    return "\n".join(
        [
            _atom(1, "N", "ALA", "A", 1, 0.0),
            _atom(2, "CA", "ALA", "A", 1, 1.5),
            _atom(3, "N", "GLY", "A", 2, 30.0),
            _atom(4, "N", "VAL", "B", 1, 50.0),
            "END",
        ]
    ) + "\n"


class TestPocketExtractionApi:
    def test_extracts_pocket_and_registers_digest_verifiable_pdb(self, client: TestClient):
        response = client.post(
            "/api/v1/docking/pocket/extract",
            headers=auth_headers(),
            json={
                "protein_pdb_text": _protein(),
                "ligand_coords": [[0.0, 0.0, 0.0]],
                "residue_cutoff": 5.0,
                "keep_whole_chains": False,
                "include_hetatm": False,
            },
        )
        assert response.status_code == 200, response.text
        payload = response.json()
        assert payload["residues"] == [["A", "1", ""]]
        assert payload["chains"] == ["A"]
        assert payload["n_atoms"] == 2
        assert payload["min_ligand_distance"] == pytest.approx(0.0)
        artifact = payload["artifact"]
        assert artifact["kind"] == "docking-pocket-pdb"
        assert artifact["filename"] == "pocket.pdb"
        assert artifact["sha256"]
        downloaded = client.get(
            f"/api/v1/artifacts/{artifact['artifact_id']}/download",
            headers=auth_headers(),
        )
        assert downloaded.status_code == 200
        assert downloaded.content == payload["pdb_text"].encode("utf-8")
        assert downloaded.headers["X-Artifact-SHA256"] == artifact["sha256"]

    def test_whole_chain_mode_keeps_distant_residues_of_a_qualifying_chain(self, client: TestClient):
        response = client.post(
            "/api/v1/docking/pocket/extract",
            headers=auth_headers(),
            json={
                "protein_pdb_text": _protein(),
                "ligand_coords": [[0.0, 0.0, 0.0]],
                "residue_cutoff": 5.0,
                "keep_whole_chains": True,
            },
        )
        assert response.status_code == 200, response.text
        assert response.json()["residues"] == [
            ["A", "1", ""],
            ["A", "2", ""],
        ]
        assert response.json()["n_atoms"] == 3

    def test_no_residues_within_cutoff_is_a_typed_422(self, client: TestClient):
        response = client.post(
            "/api/v1/docking/pocket/extract",
            headers=auth_headers(),
            json={
                "protein_pdb_text": _protein(),
                "ligand_coords": [[1000.0, 0.0, 0.0]],
                "residue_cutoff": 2.0,
            },
        )
        assert response.status_code == 422
        assert "No protein residues" in response.json()["detail"]

    @pytest.mark.parametrize(
        "coords",
        [
            [],
            [[0.0, 1.0]],
            [[0.0, 1.0, float("nan")]],
        ],
    )
    def test_invalid_ligand_coordinates_are_rejected(self, client: TestClient, coords):
        response = client.post(
            "/api/v1/docking/pocket/extract",
            headers=auth_headers(),
            json={
                "protein_pdb_text": _protein(),
                "ligand_coords": coords,
            },
        )
        assert response.status_code == 422

    def test_requires_atom_records(self, client: TestClient):
        response = client.post(
            "/api/v1/docking/pocket/extract",
            headers=auth_headers(),
            json={
                "protein_pdb_text": "HEADER empty structure\nEND\n",
                "ligand_coords": [[0.0, 0.0, 0.0]],
            },
        )
        assert response.status_code == 422
