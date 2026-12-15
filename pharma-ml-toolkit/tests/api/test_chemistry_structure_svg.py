"""part27 Phase 10 — the 2D structure depiction route.

``POST /api/v1/chemistry/structure/svg``: one SMILES in, one
RDKit-generated SVG out (the point-click inspector's structure lane).
The honest boundaries: a REAL parser verdict (an unparseable SMILES
answers the typed 422 -- the inspector's explicit unavailable state),
a real SVG document (well-formed, the caller's own canvas size), and
the bounded canvas (no unbounded sizes).
"""

from __future__ import annotations

import sys
import xml.etree.ElementTree as ET

from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"


class TestStructureSvg:
    def _client(self) -> TestClient:
        app = create_app(token=TEST_TOKEN)
        return TestClient(app, base_url="http://127.0.0.1")

    def _post(self, client: TestClient, payload: dict) -> dict:
        response = client.post(
            "/api/v1/chemistry/structure/svg",
            headers={"X-Session-Token": TEST_TOKEN},
            json=payload,
        )
        assert response.status_code == 200, response.text
        return response.json()

    def test_a_parseable_smiles_answers_a_real_svg(self):
        with self._client() as client:
            body = self._post(client, {"smiles": "CCO"})
        svg = body["svg"]
        # a complete, well-formed SVG document (parses as XML, both
        # the svg open and close tags present)
        assert "<svg" in svg and "</svg>" in svg
        ET.fromstring(svg)
        assert (body["width"], body["height"]) == (300, 200)

    def test_the_callers_own_canvas_size_rides_the_answer(self):
        with self._client() as client:
            body = self._post(
                client, {"smiles": "CC(=O)Oc1ccccc1C(=O)O", "width": 400, "height": 300}
            )
        assert (body["width"], body["height"]) == (400, 300)
        assert "400" in body["svg"] and "300" in body["svg"]

    def test_an_unparseable_smiles_is_the_honest_422(self):
        with self._client() as client:
            response = client.post(
                "/api/v1/chemistry/structure/svg",
                headers={"X-Session-Token": TEST_TOKEN},
                json={"smiles": "not_a_smiles"},
            )
        assert response.status_code == 422, response.text
        assert "unparseable SMILES" in response.json()["detail"]

    def test_missing_rdkit_is_an_actionable_422(self, monkeypatch):
        app = create_app(token=TEST_TOKEN)
        with TestClient(
            app,
            base_url="http://127.0.0.1",
            raise_server_exceptions=False,
        ) as client:
            monkeypatch.setitem(sys.modules, "rdkit", None)
            response = client.post(
                "/api/v1/chemistry/structure/svg",
                headers={"X-Session-Token": TEST_TOKEN},
                json={"smiles": "CCO"},
            )
        assert response.status_code == 422, response.text
        assert "pip install -e '.[chem]'" in response.json()["detail"]

    def test_a_blank_smiles_is_rejected_before_the_engine(self):
        with self._client() as client:
            response = client.post(
                "/api/v1/chemistry/structure/svg",
                headers={"X-Session-Token": TEST_TOKEN},
                json={"smiles": "   "},
            )
        assert response.status_code == 422, response.text

    def test_out_of_bounds_sizes_are_rejected(self):
        with self._client() as client:
            for bad in (
                {"smiles": "CCO", "width": 99},
                {"smiles": "CCO", "height": 801},
                {"smiles": "CCO", "width": True},
            ):
                response = client.post(
                    "/api/v1/chemistry/structure/svg",
                    headers={"X-Session-Token": TEST_TOKEN},
                    json=bad,
                )
                assert response.status_code == 422, response.text

    def test_deterministic_per_smiles_on_this_build(self):
        # the same SMILES + canvas answers the byte-identical SVG (the
        # fixed-seed 2D coordinate computation the lane pins)
        with self._client() as client:
            first = self._post(client, {"smiles": "c1ccccc1"})
            second = self._post(client, {"smiles": "c1ccccc1"})
        assert first["svg"] == second["svg"]

    def test_different_smiles_answer_different_drawings(self):
        with self._client() as client:
            ethanol = self._post(client, {"smiles": "CCO"})
            benzene = self._post(client, {"smiles": "c1ccccc1"})
        assert ethanol["svg"] != benzene["svg"]

    def test_an_absent_rdkit_answers_the_typed_422(self, monkeypatch):
        # the API surface lane installs no RDKit; a bare ImportError
        # answered 500 there until the depiction module raised the
        # typed DependencyError (which the app maps to 422 with a hint)
        monkeypatch.setitem(sys.modules, "rdkit", None)
        with self._client() as client:
            response = client.post(
                "/api/v1/chemistry/structure/svg",
                headers={"X-Session-Token": TEST_TOKEN},
                json={"smiles": "CCO"},
            )
        assert response.status_code == 422, response.text
        assert "pip install" in response.json()["detail"]
