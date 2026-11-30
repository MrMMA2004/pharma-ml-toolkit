"""The VIZ-5 figure-as-data API suite (the roadmap's row 42).

``POST /api/v1/visualization/interactive`` over the REAL
``viz/interactive.py`` engine: the traces lane (each posted trace
validated through the engine's own constructors, the engine's errors
verbatim as 422s), the express lane over a registered dataset
(``express_figure``'s one-liner, server-side), the self-contained
HTML artifact registered through the digest contract, and the row's
own acceptance pins —

* **byte-determinism**: two identical requests export byte-identical
  HTML (the ``html_sha256`` the response carries is the same stable
  fingerprint both times, and the registered artifacts' bytes match);
* **the round-trip**: the figure JSON the response carries rebuilds
  through ``Figure.from_json`` to the exact same text.

The honest refusals: the unknown trace type, the mismatched x/y
lengths, the log-axis-over-non-positive-data (the SVG renderer's own
verdict), the no-source / both-sources verdicts, the unknown layout
key, the unknown template, the route's own point caps, the unknown
dataset 404, the unknown express column, and the histogram+y refusal.
"""

from __future__ import annotations

import hashlib

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.viz.interactive import Figure

TEST_TOKEN = "test-session-token-0123456789"

SMILES = [
    "CCO",
    "c1ccccc1",
    "CC(=O)Oc1ccccc1C(=O)O",
    "CCN",
    "CCCC",
    "c1ccncc1",
    "CCC(C)O",
    "c1ccc(cc1)Cl",
]

TRACES_PAYLOAD = {
    "traces": [
        {
            "type": "scatter",
            "name": "parabola",
            "mode": "markers",
            "x": [0.0, 1.0, 2.0, 3.0, 4.0],
            "y": [0.0, 1.0, 4.0, 9.0, 16.0],
        },
        {
            "type": "bar",
            "name": "delta",
            "x": ["a", "b", "c"],
            "y": [3.0, 5.0, 2.0],
        },
    ],
    "layout": {
        "title": "Study 42",
        "x_title": "dose",
        "y_title": "response",
    },
    "title": "The determinism pin figure",
}


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _upload(client: TestClient, name: str, rows: list[dict]) -> str:
    csv = pd.DataFrame(rows).to_csv(index=False)
    response = client.post(
        "/api/v1/datasets",
        files={"file": (f"{name}.csv", csv.encode(), "text/csv")},
        data={"target": "MW", "task": "regression", "mode": "sync"},
        headers=auth_headers(),
    )
    assert response.status_code == 200, response.text
    return response.json()["dataset"]["dataset_id"]


@pytest.fixture()
def dataset_id(client):
    rows = [
        {
            "mol_id": f"M{i:03d}",
            "smiles": smiles,
            "MW": 20.0 + i * 7.5,
            "logP": -1.0 + i * 0.6,
        }
        for i, smiles in enumerate(SMILES)
    ]
    return _upload(client, "mols", rows)


class TestTracesLane:
    def test_registers_the_html_artifact(self, client):
        response = client.post(
            "/api/v1/visualization/interactive",
            json=TRACES_PAYLOAD,
            headers=auth_headers(),
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["source"] == "traces"
        assert body["n_traces"] == 2
        assert body["trace_types"] == ["bar", "scatter"]
        artifact = body["artifact"]
        assert artifact["filename"] == "interactive-figure.html"
        assert artifact["kind"] == "figure"
        assert artifact["content_type"] == "text/html; charset=utf-8"
        assert len(artifact["sha256"]) == 64
        assert artifact["meta"]["family"] == "interactive"

    def test_byte_determinism_the_acceptance_pin(self, client):
        """The roadmap's own acceptance clause: identical requests
        export identical bytes — the sha256 is a stable fingerprint."""
        first = client.post(
            "/api/v1/visualization/interactive",
            json=TRACES_PAYLOAD,
            headers=auth_headers(),
        )
        second = client.post(
            "/api/v1/visualization/interactive",
            json=TRACES_PAYLOAD,
            headers=auth_headers(),
        )
        assert first.status_code == 200 and second.status_code == 200
        body_a, body_b = first.json(), second.json()
        assert body_a["html_sha256"] == body_b["html_sha256"]
        assert body_a["html_bytes"] == body_b["html_bytes"]
        assert body_a["html_bytes"] > 0
        # the registered artifacts carry the same bytes (the download
        # lane's exact-bytes contract)
        download_a = client.get(
            f"/api/v1/artifacts/{body_a['artifact']['artifact_id']}/download",
            headers=auth_headers(),
        )
        download_b = client.get(
            f"/api/v1/artifacts/{body_b['artifact']['artifact_id']}/download",
            headers=auth_headers(),
        )
        assert download_a.status_code == 200
        assert download_b.status_code == 200
        assert download_a.content == download_b.content
        assert (
            hashlib.sha256(download_a.content).hexdigest()
            == body_a["html_sha256"]
        )
        # the HTML is self-contained: no external scripts (no CDN), the
        # figure JSON rides a script block, and a static SVG renders
        text = download_a.content.decode("utf-8")
        assert "<script src=" not in text
        assert '<script type="application/json"' in text
        assert "<svg" in text

    def test_figure_json_round_trips_the_acceptance_pin(self, client):
        """The roadmap's own acceptance clause: the figure JSON
        rebuilds through ``Figure.from_json`` to the same text."""
        response = client.post(
            "/api/v1/visualization/interactive",
            json=TRACES_PAYLOAD,
            headers=auth_headers(),
        )
        assert response.status_code == 200
        figure_json = response.json()["figure"]["json"]
        assert Figure.from_json(figure_json).to_json() == figure_json

    def test_the_echoed_figure_carries_the_layout_record(self, client):
        response = client.post(
            "/api/v1/visualization/interactive",
            json=TRACES_PAYLOAD,
            headers=auth_headers(),
        )
        assert response.status_code == 200
        figure = response.json()["figure"]
        assert figure["layout"]["title"] == "Study 42"
        assert figure["layout"]["x_title"] == "dose"
        assert figure["layout"]["y_title"] == "response"
        assert figure["layout"]["x_log"] is False
        scatter = figure["data"][0]
        assert scatter["type"] == "scatter"
        assert scatter["x"] == [0.0, 1.0, 2.0, 3.0, 4.0]

    def test_heatmap_lane_registers(self, client):
        response = client.post(
            "/api/v1/visualization/interactive",
            json={
                "traces": [
                    {
                        "type": "heatmap",
                        "name": None,
                        "z": [[1.0, 2.0], [3.0, 4.0]],
                        "x": [0.0, 1.0],
                        "y": [0.0, 1.0],
                    }
                ],
            },
            headers=auth_headers(),
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["trace_types"] == ["heatmap"]
        assert body["n_traces"] == 1

    def test_hovertext_rides_the_echo(self, client):
        response = client.post(
            "/api/v1/visualization/interactive",
            json={
                "traces": [
                    {
                        "type": "bar",
                        "name": "yield",
                        "x": ["a", "b"],
                        "y": [1.0, 2.0],
                        "hovertext": ["first", "second"],
                    }
                ],
            },
            headers=auth_headers(),
        )
        assert response.status_code == 200
        trace = response.json()["figure"]["data"][0]
        assert trace["hovertext"] == ["first", "second"]


class TestExpressLane:
    def test_express_scatter_over_a_registered_dataset(self, client, dataset_id):
        response = client.post(
            "/api/v1/visualization/interactive",
            json={
                "dataset_id": dataset_id,
                "express_kind": "scatter",
                "x": "MW",
                "y": "logP",
            },
            headers=auth_headers(),
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["source"] == "express"
        assert body["n_traces"] == 1
        figure = body["figure"]
        assert figure["data"][0]["type"] == "scatter"
        assert figure["data"][0]["mode"] == "markers"
        assert figure["layout"]["x_title"] == "MW"
        assert figure["layout"]["y_title"] == "logP"

    def test_express_color_split(self, client, dataset_id):
        response = client.post(
            "/api/v1/visualization/interactive",
            json={
                "dataset_id": dataset_id,
                "express_kind": "bar",
                "x": "mol_id",
                "y": "MW",
                "color": "smiles",
            },
            headers=auth_headers(),
        )
        assert response.status_code == 200, response.text
        # one trace per colour level — the legend semantics
        assert response.json()["n_traces"] == len(SMILES)

    def test_express_histogram_bins_server_side(self, client, dataset_id):
        response = client.post(
            "/api/v1/visualization/interactive",
            json={
                "dataset_id": dataset_id,
                "express_kind": "histogram",
                "x": "MW",
            },
            headers=auth_headers(),
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["trace_types"] == ["bar"]
        # the round-trip pin holds for the express lane too
        assert (
            Figure.from_json(body["figure"]["json"]).to_json()
            == body["figure"]["json"]
        )

    def test_unknown_dataset_404(self, client):
        response = client.post(
            "/api/v1/visualization/interactive",
            json={
                "dataset_id": "ds-does-not-exist",
                "express_kind": "scatter",
                "x": "MW",
                "y": "logP",
            },
            headers=auth_headers(),
        )
        assert response.status_code == 404
        assert response.json()["detail"] == "Unknown dataset_id."

    def test_unknown_column_422(self, client, dataset_id):
        response = client.post(
            "/api/v1/visualization/interactive",
            json={
                "dataset_id": dataset_id,
                "express_kind": "scatter",
                "x": "nope",
                "y": "logP",
            },
            headers=auth_headers(),
        )
        assert response.status_code == 422
        assert "express: x column 'nope' not in the frame" in (
            response.json()["detail"]
        )

    def test_histogram_with_y_422(self, client, dataset_id):
        response = client.post(
            "/api/v1/visualization/interactive",
            json={
                "dataset_id": dataset_id,
                "express_kind": "histogram",
                "x": "MW",
                "y": "logP",
            },
            headers=auth_headers(),
        )
        assert response.status_code == 422
        assert "histogram takes only x" in response.json()["detail"]


class TestTheRefusals:
    def test_no_source_422(self, client):
        response = client.post(
            "/api/v1/visualization/interactive",
            json={"layout": {}},
            headers=auth_headers(),
        )
        assert response.status_code == 422
        assert "exactly one source" in response.json()["detail"]

    def test_both_sources_422(self, client, dataset_id):
        response = client.post(
            "/api/v1/visualization/interactive",
            json={
                "traces": [
                    {
                        "type": "bar",
                        "name": "b",
                        "x": ["a"],
                        "y": [1.0],
                    }
                ],
                "dataset_id": dataset_id,
                "express_kind": "scatter",
                "x": "MW",
                "y": "logP",
            },
            headers=auth_headers(),
        )
        assert response.status_code == 422
        assert "exactly one source" in response.json()["detail"]

    def test_unknown_trace_type_422(self, client):
        response = client.post(
            "/api/v1/visualization/interactive",
            json={"traces": [{"type": "pie"}]},
            headers=auth_headers(),
        )
        assert response.status_code == 422
        assert "unknown trace type 'pie'" in response.json()["detail"]

    def test_missing_trace_keys_422(self, client):
        response = client.post(
            "/api/v1/visualization/interactive",
            json={"traces": [{"type": "scatter", "name": "x"}]},
            headers=auth_headers(),
        )
        assert response.status_code == 422
        assert "missing key(s)" in response.json()["detail"]

    def test_mismatched_lengths_422(self, client):
        response = client.post(
            "/api/v1/visualization/interactive",
            json={
                "traces": [
                    {
                        "type": "scatter",
                        "name": "x",
                        "mode": "lines",
                        "x": [0.0, 1.0],
                        "y": [0.0, 1.0, 2.0],
                    }
                ]
            },
            headers=auth_headers(),
        )
        assert response.status_code == 422
        assert "must have the same length" in response.json()["detail"]

    def test_non_numeric_axis_422(self, client):
        response = client.post(
            "/api/v1/visualization/interactive",
            json={
                "traces": [
                    {
                        "type": "scatter",
                        "name": "x",
                        "mode": "lines",
                        "x": ["one", "two"],
                        "y": [0.0, 1.0],
                    }
                ]
            },
            headers=auth_headers(),
        )
        assert response.status_code == 422
        assert "must be numeric" in response.json()["detail"]

    def test_log_axis_over_non_positive_422(self, client):
        response = client.post(
            "/api/v1/visualization/interactive",
            json={
                "traces": [
                    {
                        "type": "scatter",
                        "name": "x",
                        "mode": "lines",
                        "x": [0.0, 1.0, 2.0],
                        "y": [0.0, 1.0, 4.0],
                    }
                ],
                "layout": {"y_log": True},
            },
            headers=auth_headers(),
        )
        assert response.status_code == 422
        assert "log axis" in response.json()["detail"]

    def test_unknown_layout_key_422(self, client):
        response = client.post(
            "/api/v1/visualization/interactive",
            json={
                "traces": [
                    {
                        "type": "bar",
                        "name": "b",
                        "x": ["a"],
                        "y": [1.0],
                    }
                ],
                "layout": {"nope": 1},
            },
            headers=auth_headers(),
        )
        assert response.status_code == 422
        assert "unknown key(s) nope" in response.json()["detail"]

    def test_unknown_template_422(self, client):
        response = client.post(
            "/api/v1/visualization/interactive",
            json={
                "traces": [
                    {
                        "type": "bar",
                        "name": "b",
                        "x": ["a"],
                        "y": [1.0],
                    }
                ],
                "layout": {"template": "dark26"},
            },
            headers=auth_headers(),
        )
        assert response.status_code == 422
        assert "layout.template must be one of" in response.json()["detail"]

    def test_point_cap_422(self, client):
        response = client.post(
            "/api/v1/visualization/interactive",
            json={
                "traces": [
                    {
                        "type": "scatter",
                        "name": "big",
                        "mode": "lines",
                        "x": [float(i) for i in range(5001)],
                        "y": [float(i) for i in range(5001)],
                    }
                ]
            },
            headers=auth_headers(),
        )
        assert response.status_code == 422
        assert "caps at 5000" in response.json()["detail"]

    def test_trace_count_cap_422(self, client):
        response = client.post(
            "/api/v1/visualization/interactive",
            json={
                "traces": [
                    {
                        "type": "bar",
                        "name": f"b{i}",
                        "x": ["a"],
                        "y": [1.0],
                    }
                    for i in range(13)
                ]
            },
            headers=auth_headers(),
        )
        assert response.status_code == 422
        # pydantic's own max_length verdict names the bound
        assert "traces" in response.text


class TestTheCatalogRow:
    def test_catalog_interactive_family_row(self, client):
        response = client.get(
            "/api/v1/visualization/catalog", headers=auth_headers()
        )
        assert response.status_code == 200
        families = {
            family["family"]: family
            for family in response.json()["families"]
        }
        assert "interactive" in families
        assert families["interactive"]["kinds"] == [
            "traces (scatter|bar|heatmap)",
            "express (scatter|line|bar|histogram)",
        ]
        assert (
            families["interactive"]["backend"]
            == "pharmaml.viz.interactive"
        )
