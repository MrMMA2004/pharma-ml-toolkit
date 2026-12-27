"""Part 35 Phase 4 -- the scaffold-network API.

``POST /api/v1/chemistry/scaffold-network`` is a thin contract over the
existing :mod:`pharmaml.ml.scaffold_network` engine (Bemis–Murcko
scaffolds plus their generic topologies). These tests drive the route:
the serialisation lane with a real ``ScaffoldNetwork`` returned by the
engine's own dataclasses, the typed RDKit refusal (422) when the wheel
is absent, and the column/dataset validation gates.
"""

from __future__ import annotations

import io

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.exceptions import DependencyError
from pharmaml.ml.scaffold_network import (
    ScaffoldEdge,
    ScaffoldNetwork,
    ScaffoldNode,
)

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


def _upload(client: TestClient) -> str:
    rows = [
        ("c1ccccc1O", "5.0"),
        ("c1ccccc1N", "6.5"),
        ("CCO", "1.0"),
        ("not-a-smiles", "2.0"),
    ]
    buf = io.StringIO()
    buf.write("smiles,y\n")
    for smiles, y in rows:
        buf.write(f"{smiles},{y}\n")
    r = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": ("scaffold.csv", buf.getvalue().encode(), "text/csv")},
        data={"target": "y", "mode": "sync"},
    )
    assert r.status_code == 200, r.text
    return r.json()["dataset"]["dataset_id"]


def _fake_network(_smiles) -> ScaffoldNetwork:
    """The real engine dataclasses with the docstring example's counts."""
    return ScaffoldNetwork(
        nodes=(
            ScaffoldNode(node_id="C1CCCCC1", tier="generic", n_molecules=2),
            ScaffoldNode(node_id="c1ccccc1", tier="murcko", n_molecules=2),
        ),
        edges=(
            ScaffoldEdge(
                parent="C1CCCCC1", child="c1ccccc1", n_molecules=2
            ),
        ),
        n_input=4,
        n_valid=3,
        n_invalid=1,
        n_acyclic=1,
        invalid_rows=(
            {
                "row": 3,
                "smiles": "not-a-smiles",
                "reason": "unparsable SMILES",
            },
        ),
    )


class TestScaffoldNetworkRoute:
    def test_serialises_the_engine_network_with_honest_accounting(
        self, client, monkeypatch
    ):
        dataset_id = _upload(client)
        monkeypatch.setattr(
            "pharmaml.ml.scaffold_network.build_scaffold_network",
            _fake_network,
        )
        r = client.post(
            "/api/v1/chemistry/scaffold-network",
            headers=auth_headers(),
            json={"dataset_id": dataset_id, "smiles_column": "smiles"},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["engine"] == "pharmaml.ml.scaffold_network"
        assert body["counts"] == {
            "n_input": 4,
            "n_valid": 3,
            "n_acyclic": 1,
            "n_invalid": 1,
            "n_murcko_nodes": 1,
            "n_generic_nodes": 1,
            "n_edges": 1,
        }
        assert body["nodes"] == [
            {"node_id": "C1CCCCC1", "tier": "generic", "n_molecules": 2},
            {"node_id": "c1ccccc1", "tier": "murcko", "n_molecules": 2},
        ]
        assert body["edges"] == [
            {"parent": "C1CCCCC1", "child": "c1ccccc1", "n_molecules": 2}
        ]
        assert body["invalid_rows"] == [
            {"row": 3, "smiles": "not-a-smiles", "reason": "unparsable SMILES"}
        ]
        # the summary is the engine's own bounded payload
        summary = body["summary"]
        assert summary["schema"] == "pharmaml-scaffold-network/1"
        assert summary["n_murcko_nodes"] == 1
        assert summary["top_scaffolds"][0]["node_id"] == "C1CCCCC1"

    def test_missing_column_is_a_typed_422_before_the_engine(self, client):
        dataset_id = _upload(client)
        r = client.post(
            "/api/v1/chemistry/scaffold-network",
            headers=auth_headers(),
            json={"dataset_id": dataset_id, "smiles_column": "missing"},
        )
        assert r.status_code == 422
        assert "missing" in r.json()["detail"]

    def test_unknown_dataset_is_404(self, client):
        r = client.post(
            "/api/v1/chemistry/scaffold-network",
            headers=auth_headers(),
            json={"dataset_id": "ds-does-not-exist", "smiles_column": "smiles"},
        )
        assert r.status_code == 404

    def test_rdkit_refusal_is_surfaced_as_the_typed_422(self, client, monkeypatch):
        dataset_id = _upload(client)

        def refuse(*_args, **_kwargs):
            raise DependencyError(
                "scaffold networks require RDKit — from the toolkit package "
                "root run python -m pip install -e '.[chem]'"
            )

        monkeypatch.setattr(
            "pharmaml.ml.scaffold_network.build_scaffold_network", refuse
        )
        r = client.post(
            "/api/v1/chemistry/scaffold-network",
            headers=auth_headers(),
            json={"dataset_id": dataset_id, "smiles_column": "smiles"},
        )
        assert r.status_code == 422
        detail = r.json()["detail"]
        assert "scaffold networks require RDKit" in detail
        assert "pip install" in detail

    def test_real_rdkit_refusal_when_rdkit_is_absent(self, client):
        try:
            import rdkit  # noqa: F401
        except ImportError:
            pass
        else:
            pytest.skip("RDKit is installed in this environment")
        dataset_id = _upload(client)
        r = client.post(
            "/api/v1/chemistry/scaffold-network",
            headers=auth_headers(),
            json={"dataset_id": dataset_id, "smiles_column": "smiles"},
        )
        assert r.status_code == 422
        assert "scaffold networks require RDKit" in r.json()["detail"]

    def test_real_network_when_rdkit_is_available(self, client):
        try:
            import rdkit  # noqa: F401
        except ImportError:
            pytest.skip("RDKit is not installed in this environment")
        dataset_id = _upload(client)
        r = client.post(
            "/api/v1/chemistry/scaffold-network",
            headers=auth_headers(),
            json={"dataset_id": dataset_id, "smiles_column": "smiles"},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["counts"]["n_input"] == 4
        assert body["counts"]["n_acyclic"] == 1
        assert body["counts"]["n_invalid"] == 1
        assert body["counts"]["n_murcko_nodes"] == 1
        assert body["counts"]["n_generic_nodes"] == 1
