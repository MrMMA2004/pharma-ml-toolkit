"""Part 35 Phase 4 -- the SAR analytics API (MMP / cliffs / R-groups).

``POST /api/v1/chemistry/sar/mmp`` and
``POST /api/v1/chemistry/sar/rgroups`` are thin contracts over the
existing :mod:`pharmaml.ml.sar` engine. These tests drive the REAL
engine through the app: the MMP/cliff lanes need no RDKit, while the
R-group lane must surface the engine's typed RDKit refusal (422)
instead of an empty table when RDKit is absent.
"""

from __future__ import annotations

import io

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.exceptions import DependencyError

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


def _csv(rows: list[tuple[str, str]]) -> bytes:
    buf = io.StringIO()
    buf.write("smiles,y\n")
    for smiles, y in rows:
        buf.write(f"{smiles},{y}\n")
    return buf.getvalue().encode()


def _upload(client: TestClient, rows=None) -> str:
    data = _csv(
        rows
        or [
            ("c1ccccc1O", "5.0"),
            ("c1ccccc1N", "6.5"),
            ("c1ccccc1C", "5.1"),
            ("not-a-smiles", "1.0"),
        ]
    )
    r = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": ("sar.csv", data, "text/csv")},
        data={"target": "y", "mode": "sync"},
    )
    assert r.status_code == 200, r.text
    return r.json()["dataset"]["dataset_id"]


class TestSarMmpRoute:
    def test_matched_pairs_cliffs_and_deltas_over_the_real_engine(self, client):
        dataset_id = _upload(client)
        r = client.post(
            "/api/v1/chemistry/sar/mmp",
            headers=auth_headers(),
            json={
                "dataset_id": dataset_id,
                "smiles_column": "smiles",
                "activity_column": "y",
            },
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["engine"] == "pharmaml.ml.sar"
        assert body["counts"] == {
            "n_rows": 4,
            "n_pairs": 3,
            "n_cliffs": 2,
            "n_transformations": 3,
        }
        # the engine's lower-on-left rule: delta is non-negative everywhere
        assert all(row["delta"] >= 0 for row in body["pairs"])
        assert all(row["delta"] >= 1.0 for row in body["cliffs"])
        # the strongest cliff in the toy table: O -> N moves pIC50 by 1.5
        top = body["cliffs"][0]
        assert top["left_sub"] == "O" and top["right_sub"] == "N"
        assert top["delta"] == pytest.approx(1.5)
        assert body["summary"].startswith("2 activity cliff(s)")

    def test_threshold_and_transformation_filters_ride_the_request(self, client):
        dataset_id = _upload(client)
        r = client.post(
            "/api/v1/chemistry/sar/mmp",
            headers=auth_headers(),
            json={
                "dataset_id": dataset_id,
                "smiles_column": "smiles",
                "activity_column": "y",
                "min_delta": 10.0,
                "min_pairs": 2,
                "min_shared": 2,
            },
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["counts"]["n_cliffs"] == 0
        assert body["cliffs"] == []
        # every context has only two distinct molecules here, so the
        # min_pairs=2 transformation filter drops the single-pair swaps
        assert body["counts"]["n_transformations"] == 0
        assert body["deltas"] == []
        assert body["settings"] == {
            "min_shared": 2,
            "min_delta": 10.0,
            "min_pairs": 2,
        }

    def test_negative_threshold_is_a_request_validation_error(self, client):
        dataset_id = _upload(client)
        r = client.post(
            "/api/v1/chemistry/sar/mmp",
            headers=auth_headers(),
            json={
                "dataset_id": dataset_id,
                "smiles_column": "smiles",
                "activity_column": "y",
                "min_delta": -1.0,
            },
        )
        assert r.status_code == 422

    def test_unknown_dataset_is_404(self, client):
        r = client.post(
            "/api/v1/chemistry/sar/mmp",
            headers=auth_headers(),
            json={
                "dataset_id": "ds-does-not-exist",
                "smiles_column": "smiles",
                "activity_column": "y",
            },
        )
        assert r.status_code == 404

    def test_missing_column_is_a_typed_422(self, client):
        dataset_id = _upload(client)
        r = client.post(
            "/api/v1/chemistry/sar/mmp",
            headers=auth_headers(),
            json={
                "dataset_id": dataset_id,
                "smiles_column": "smiles",
                "activity_column": "no_such_column",
            },
        )
        assert r.status_code == 422
        assert "no_such_column" in r.json()["detail"]

    def test_non_numeric_activity_column_is_a_typed_422(self, client):
        dataset_id = _upload(
            client,
            rows=[("CCO", "alpha"), ("CCN", "beta"), ("CCC", "gamma")],
        )
        r = client.post(
            "/api/v1/chemistry/sar/mmp",
            headers=auth_headers(),
            json={
                "dataset_id": dataset_id,
                "smiles_column": "smiles",
                "activity_column": "y",
            },
        )
        assert r.status_code == 422


class TestSarRgroupRoute:
    def test_missing_columns_are_422_before_the_engine(self, client):
        dataset_id = _upload(client)
        r = client.post(
            "/api/v1/chemistry/sar/rgroups",
            headers=auth_headers(),
            json={
                "dataset_id": dataset_id,
                "smiles_column": "missing",
                "core": "c1ccccc1[*:1]",
            },
        )
        assert r.status_code == 422
        assert "missing" in r.json()["detail"]

    def test_unknown_dataset_is_404(self, client):
        r = client.post(
            "/api/v1/chemistry/sar/rgroups",
            headers=auth_headers(),
            json={
                "dataset_id": "ds-does-not-exist",
                "smiles_column": "smiles",
                "core": "c1ccccc1[*:1]",
            },
        )
        assert r.status_code == 404

    def test_rdkit_refusal_is_surfaced_as_the_typed_422(self, client, monkeypatch):
        dataset_id = _upload(client)

        def refuse(*_args, **_kwargs):
            raise DependencyError(
                "R-group decomposition requires RDKit — "
                "from the toolkit package root run python -m pip install -e '.[chem]'"
            )

        monkeypatch.setattr("pharmaml.ml.sar.rgroup_table", refuse)
        r = client.post(
            "/api/v1/chemistry/sar/rgroups",
            headers=auth_headers(),
            json={
                "dataset_id": dataset_id,
                "smiles_column": "smiles",
                "core": "c1ccccc1[*:1]",
            },
        )
        assert r.status_code == 422
        detail = r.json()["detail"]
        assert "R-group decomposition requires RDKit" in detail
        assert "pip install" in detail

    def test_real_decomposition_when_rdkit_is_available(self, client):
        try:
            import rdkit  # noqa: F401
        except ImportError:
            pytest.skip("RDKit is not installed in this environment")
        dataset_id = _upload(client)
        r = client.post(
            "/api/v1/chemistry/sar/rgroups",
            headers=auth_headers(),
            json={
                "dataset_id": dataset_id,
                "smiles_column": "smiles",
                "core": "c1ccccc1[*:1]",
                "activity_column": "y",
            },
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["counts"] == {"n_rows": 4, "n_valid": 3}
        assert body["columns"][:2] == ["smiles", "R1"]
        assert {row["R1"] for row in body["rows"] if row["valid"]} == {"O", "N", "C"}
