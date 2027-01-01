"""The VIZ-4 data-echo API contract suite (the roadmap's row 37).

The stat / pharma / md responses now carry the arrays the figure was
built from (field names pinned); the artifact download lane stays
unchanged (the regression clause).  The dose-accumulation curve rides
``pharmaml.viz.pharma_plots.dose_accumulation_points`` — the same pure
function the figure consumed — so the echoed ``times``/``conc`` ARE
the figure's plot inputs.
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.viz.pharma_plots import dose_accumulation_points

TEST_TOKEN = "test-session-token-0123456789"

XVG_TEXT = "\n".join(
    ["# GROMACS — backbone RMSD", "@ title \"RMSD\"", ]
    + [f"{0.1 * i:.2f} {0.5 + 0.01 * i:.4f}" for i in range(5)]
)


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


class TestStatEcho:
    def test_values_kinds_echo_values(self, client):
        values = [2.4, 2.9, 3.3, 3.7, 4.1]
        response = client.post(
            "/api/v1/visualization/stat",
            json={"kind": "box", "values": values},
            headers=auth_headers(),
        )
        assert response.status_code == 200
        body = response.json()
        # the field name pin: `data.values` is the request's list, verbatim
        assert body["data"]["values"] == values
        assert body["artifact"]["filename"] == "stat-box.png"

    def test_regression_echoes_x_and_y(self, client):
        x = [1.0, 2.0, 3.0, 4.0]
        y = [2.0, 4.0, 6.0, 8.0]
        response = client.post(
            "/api/v1/visualization/stat",
            json={"kind": "regression", "x": x, "y": y},
            headers=auth_headers(),
        )
        assert response.status_code == 200
        body = response.json()
        assert body["data"]["x"] == x
        assert body["data"]["y"] == y

    def test_matrix_kinds_echo_the_matrix(self, client):
        matrix = [[1.0, 2.0], [3.0, 4.0], [5.0, 6.0]]
        response = client.post(
            "/api/v1/visualization/stat",
            json={
                "kind": "pairgrid",
                "matrix": matrix,
                "col_labels": ["a", "b"],
            },
            headers=auth_headers(),
        )
        assert response.status_code == 200
        body = response.json()
        assert body["data"]["matrix"] == matrix
        assert body["data"]["col_labels"] == ["a", "b"]
        assert body["data"]["row_labels"] is None


class TestPharmaEcho:
    def test_concentration_profile_echoes_times_conc(self, client):
        times = [0.0, 1.0, 2.0, 4.0]
        conc = [0.0, 3.2, 4.1, 2.8]
        response = client.post(
            "/api/v1/visualization/concentration-profile",
            json={"times": times, "conc": conc},
            headers=auth_headers(),
        )
        assert response.status_code == 200
        body = response.json()
        assert body["data"]["times"] == times
        assert body["data"]["conc"] == conc
        # the artifact download lane unchanged (the regression clause)
        artifact = body["artifact"]
        assert artifact["filename"] == "concentration-profile.png"
        assert len(artifact["sha256"]) == 64

    def test_dose_accumulation_echoes_the_engine_curve(self, client):
        response = client.post(
            "/api/v1/visualization/dose-accumulation",
            json={
                "dose": 500.0,
                "tau": 12.0,
                "t_half": 6.0,
                "vd": 50.0,
                "n_doses": 6,
            },
            headers=auth_headers(),
        )
        assert response.status_code == 200
        body = response.json()
        # the echo IS the engine's own curve: the same pure function
        # over the same arguments
        curve = dose_accumulation_points(
            500.0, 12.0, t_half=6.0, vd=50.0, n_doses=6,
        )
        assert body["data"]["times"] == pytest.approx(
            curve["times"].tolist()
        )
        assert body["data"]["conc"] == pytest.approx(curve["conc"].tolist())
        assert body["tau"] == 12.0
        assert body["n_doses"] == 6
        assert body["artifact"]["filename"] == "dose-accumulation.png"


class TestMdSeriesEcho:
    def test_md_series_echoes_the_parsed_series(self, client):
        response = client.post(
            "/api/v1/visualization/md-series",
            json={"series": {"RMSD": XVG_TEXT}},
            headers=auth_headers(),
        )
        assert response.status_code == 200
        body = response.json()
        assert body["n_series"] == 1
        data = body["data"]["RMSD"]
        assert len(data["x"]) == 5
        assert len(data["y"]) == 5
        assert data["x"][0] == pytest.approx(0.0)
        assert data["y"][0] == pytest.approx(0.5)
        # the series stats block stays (the pre-existing contract)
        assert body["series"]["RMSD"]["n_points"] == 5
        assert body["artifact"]["filename"] == "md-series.png"


class TestArtifactLaneUnchanged:
    def test_stat_artifact_digest_contract(self, client):
        values = [1.0, 2.0, 3.0, 4.0, 5.0]
        first = client.post(
            "/api/v1/visualization/stat",
            json={"kind": "histogram", "values": values},
            headers=auth_headers(),
        )
        assert first.status_code == 200
        artifact = first.json()["artifact"]
        # the download lane: exact bytes, sha256-verified
        download = client.get(
            f"/api/v1/artifacts/{artifact['artifact_id']}/download",
            headers=auth_headers(),
        )
        assert download.status_code == 200
        import hashlib

        assert hashlib.sha256(download.content).hexdigest() == artifact["sha256"]
        head = client.head(
            f"/api/v1/artifacts/{artifact['artifact_id']}/download",
            headers=auth_headers(),
        )
        assert head.status_code == 200
