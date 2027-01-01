"""part25 Phase 6 -- the auto-grid preview route
(``POST /api/v1/docking/grid-site/preview``) + the grid-box
provenance riding the dock run (``POST /api/v1/docking/dock``).

The four valid sources are exercised end to end through the REAL
engine module (the typed 422s, the full preview fields, the
multi-pocket ambiguity flag, and the pinned centroid-refusal note
riding every answer verbatim).  The provenance lane is proven with
the established environmental-boundary pattern: the engine pre-flight
and the job body are monkeypatched (the Windows PE engines are not
launchable on this host), so what is under test is the ROUTE's own
behaviour -- the provenance echo into the sync answer and the job
record's configuration, never a fabricated docking result.
"""

from __future__ import annotations

import time
from pathlib import Path
from typing import ClassVar

import numpy as np
import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.api.routes import docking as route_module
from pharmaml.docking.grid_sites import CENTROID_REFUSAL_NOTE

TEST_TOKEN = "test-session-token-0123456789"
CRAMBIN = Path(__file__).resolve().parent.parent / "data" / "1crn.pdb"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _shell_receptor() -> str:
    """The watertight known-cavity fixture (260 atoms, radius 7 A)."""
    rng = np.random.default_rng(11)
    lines = []
    for i in range(260):
        v = rng.normal(size=3)
        v /= np.linalg.norm(v)
        x, y, z = v * 7.0
        element = "N" if i % 5 == 0 else "C"
        name = " N  " if element == "N" else " CA "
        lines.append(
            f"ATOM  {i + 1:5d} {name} GLU A {10 + i % 40:4d}    "
            f"{x:8.3f}{y:8.3f}{z:8.3f}  1.00  0.00          {element:>2s}"
        )
    return "\n".join(lines)


def _ligand_text() -> str:
    return (
        "HETATM    1  C1  LIG B 301       1.000   1.000   1.000  "
        "1.00  0.00           C\n"
        "HETATM    2  C2  LIG B 301       3.000   1.000   1.000  "
        "1.00  0.00           C\n"
    )


def preview(client: TestClient, **overrides):
    body = {"receptor_pdbqt": CRAMBIN.read_text(), "method": "pocket_scan"}
    body.update(overrides)
    return client.post(
        "/api/v1/docking/grid-site/preview", headers=auth_headers(), json=body
    )


class TestTheFourValidSources:
    def test_reference_ligand_answers_one_candidate(self, client):
        r = preview(
            client,
            method="reference_ligand",
            ligand_text=_ligand_text(),
            padding=4.0,
        )
        assert r.status_code == 200
        body = r.json()
        assert body["method"] == "reference_ligand"
        assert len(body["candidates"]) == 1
        assert body["ambiguity"] is False
        site = body["candidates"][0]
        assert site["method"] == "reference_ligand"
        assert site["chain"] == "B"
        assert site["center"] == [2.0, 1.0, 1.0]

    def test_ligand_coordinates_answers_one_candidate(self, client):
        r = preview(
            client,
            method="ligand_coordinates",
            ligand_coordinates=[[0.0, 0.0, 0.0], [10.0, 4.0, 2.0]],
            padding=4.0,
        )
        assert r.status_code == 200
        site = r.json()["candidates"][0]
        assert site["center"] == [5.0, 2.0, 1.0]
        assert site["size"] == [18.0, 12.0, 10.0]
        assert site["margin"] == 4.0

    def test_selected_residues_answers_one_candidate(self, client):
        r = preview(
            client,
            method="selected_residues",
            residues=["A:10", "A:12"],
            padding=4.0,
        )
        assert r.status_code == 200
        site = r.json()["candidates"][0]
        assert site["method"] == "selected_residues"
        assert site["chain"] == "A"
        assert "selected residue(s)" in site["source"]
        assert site["atom_coverage"]["receptor_atoms_total"] > 300

    def test_pocket_scan_answers_the_known_cavity(self, client):
        r = preview(client, receptor_pdbqt=_shell_receptor(), max_pockets=5)
        assert r.status_code == 200
        body = r.json()
        assert body["method"] == "pocket_scan"
        assert len(body["candidates"]) >= 1
        assert body["ambiguity"] == (len(body["candidates"]) > 1)
        top = body["candidates"][0]
        assert top["pocket_id"] == "pocket-1"
        assert all(abs(c) < 2.0 for c in top["center"])
        assert top["buried_points"] >= 100

    def test_the_multi_pocket_ambiguity_is_flagged(self, client):
        # the real crambin answers several cavities: the user must
        # pick one (the ambiguity the confirmation exists for)
        r = preview(client, max_pockets=5)
        body = r.json()
        assert len(body["candidates"]) > 1
        assert body["ambiguity"] is True
        ids = [c["pocket_id"] for c in body["candidates"]]
        assert ids == [f"pocket-{i + 1}" for i in range(len(ids))]

    def test_every_candidate_carries_the_full_preview(self, client):
        r = preview(client, method="ligand_coordinates",
                    ligand_coordinates=[[0.0, 0.0, 0.0]])
        site = r.json()["candidates"][0]
        for field in (
            "method", "source", "chain", "center", "size", "margin",
            "units", "confidence", "atom_coverage", "notes",
        ):
            assert field in site, f"the preview lost {field}"
        assert site["units"] == "angstrom"
        for field in (
            "receptor_atoms_total", "receptor_atoms_in_box",
            "lining_residues", "lining_residue_ids",
        ):
            assert field in site["atom_coverage"]
        assert 0.0 <= site["confidence"] <= 1.0


class TestTheHonestyRules:
    @pytest.mark.parametrize(
        "method,extra",
        [
            ("reference_ligand", {"ligand_text": _ligand_text()}),
            ("ligand_coordinates", {"ligand_coordinates": [[0.0, 0.0, 0.0]]}),
            ("selected_residues", {"residues": ["A:10"]}),
            ("pocket_scan", {}),
        ],
    )
    def test_the_centroid_refusal_note_rides_every_answer(
        self, client, method, extra
    ):
        r = preview(client, method=method, **extra)
        assert r.status_code == 200
        assert CENTROID_REFUSAL_NOTE in r.json()["honesty_notes"]

    def test_an_empty_scan_is_honest_not_a_centroid(self, client):
        # a flat exposed sheet: no enclosed cavity, and the route must
        # say so instead of offering the centroid
        flat = "\n".join(
            f"ATOM  {i + 1:5d}  CA  GLY A {10 + i % 40:4d}    "
            f"{(i % 20) * 1.5:8.3f}{(i // 20) * 1.5:8.3f}{0.0:8.3f}  "
            f"1.00  0.00           C"
            for i in range(200)
        )
        r = preview(client, receptor_pdbqt=flat, method="pocket_scan")
        assert r.status_code == 200
        body = r.json()
        assert body["candidates"] == []
        assert body["ambiguity"] is False
        assert any("centroid is NOT offered" in n for n in body["honesty_notes"])

    def test_protein_centroid_is_not_a_method(self, client):
        r = preview(client, method="protein_centroid")
        assert r.status_code == 422
        assert "protein_centroid" in str(r.json()["detail"])

    def test_units_are_declared_angstrom(self, client):
        r = preview(client, method="selected_residues", residues=["A:10"])
        assert r.json()["units"] == "angstrom"


class TestTheTypedRefusals:
    def test_missing_ligand_text_is_a_typed_422(self, client):
        r = preview(client, method="reference_ligand")
        assert r.status_code == 422
        detail = r.json()["detail"]
        assert detail["method_requires"] is True
        assert "ligand_text" in detail["message"]

    def test_missing_coordinates_is_a_typed_422(self, client):
        r = preview(client, method="ligand_coordinates")
        assert r.status_code == 422
        assert r.json()["detail"]["method_requires"] is True

    def test_missing_residues_is_a_typed_422(self, client):
        r = preview(client, method="selected_residues")
        assert r.status_code == 422
        assert r.json()["detail"]["method_requires"] is True

    def test_unknown_residues_are_named(self, client):
        r = preview(
            client, method="selected_residues", residues=["A:9999"]
        )
        assert r.status_code == 422
        assert "A:9999" in str(r.json()["detail"])

    def test_malformed_coordinates_are_refused(self, client):
        r = preview(
            client, method="ligand_coordinates",
            ligand_coordinates=[[1.0, 2.0]],
        )
        assert r.status_code == 422
        assert "[x, y, z]" in str(r.json()["detail"])

    def test_a_receptor_without_atoms_is_refused(self, client):
        r = preview(client, receptor_pdbqt="REMARK nothing here\n")
        assert r.status_code == 422
        assert "no ATOM/HETATM records" in str(r.json()["detail"])

    def test_padding_bounds_are_enforced(self, client):
        assert preview(client, padding=-1.0).status_code == 422
        assert preview(client, padding=31.0).status_code == 422

    def test_scan_step_bounds_are_enforced(self, client):
        assert preview(client, scan_step=0.1).status_code == 422
        assert preview(client, scan_step=2.5).status_code == 422


class TestGridProvenanceRidesTheDockRun:
    """The provenance echo -- proven with the environmental-boundary
    pattern (engine pre-flight + job body monkeypatched; the ROUTE's
    own behaviour is what is under test)."""

    PROVENANCE: ClassVar[dict[str, object]] = {
        "method": "pocket_scan",
        "source": "LIGSITE-style burial scan",
        "chain": "A",
        "confidence": 0.8,
        "pocket_id": "pocket-1",
        "margin": 4.0,
        "receptor_atoms_in_box": 42,
        "note": "applied from the stage-4 auto-grid preview",
    }

    @staticmethod
    def _dock_body(client, monkeypatch, payload) -> None:
        monkeypatch.setattr(
            route_module, "engine_argv", lambda name, where: ["echo", name]
        )
        monkeypatch.setattr(
            route_module,
            "_dock_body",
            lambda *a, **k: {
                "n_ligands": 1, "n_ok": 1, "n_failed": 0, "rows": [],
            },
        )

    def _submit(self, client, provenance, mode="job"):
        body = {
            "smiles": ["CCO"],
            "receptor_pdbqt": "ATOM      1  CA  ALA A   1       "
                              "0.000   0.000   0.000  1.00  0.00           C",
            "center": [1.0, 2.0, 3.0],
            "size": [20.0, 20.0, 20.0],
            "mode": mode,
        }
        if provenance is not None:
            body["grid_provenance"] = provenance
        return client.post(
            "/api/v1/docking/dock", headers=auth_headers(), json=body
        )

    def test_the_sync_answer_echoes_the_provenance(self, client, monkeypatch):
        self._dock_body(client, monkeypatch, None)
        r = self._submit(client, self.PROVENANCE, mode="sync")
        assert r.status_code == 200
        body = r.json()
        assert body["mode"] == "sync"
        assert body["grid_provenance"] == self.PROVENANCE

    def test_the_job_configuration_records_the_provenance(
        self, client, monkeypatch
    ):
        self._dock_body(client, monkeypatch, None)
        r = self._submit(client, self.PROVENANCE)
        assert r.status_code == 200
        job = r.json()["job"]
        # the submit answer's own view already carries the run record
        assert job["configuration"]["grid_provenance"] == self.PROVENANCE
        assert job["configuration"]["center"] == [1.0, 2.0, 3.0]
        # and the job itself runs to completion under the faked body
        view = None
        for _ in range(50):
            view = client.get(
                f"/api/v1/jobs/{job['job_id']}", headers=auth_headers()
            ).json()
            if view.get("state") in ("COMPLETED", "FAILED", "CANCELLED"):
                break
            time.sleep(0.1)
        assert view["state"] == "COMPLETED", view
        assert view["configuration"]["grid_provenance"] == self.PROVENANCE

    def test_an_absent_provenance_is_null_never_fabricated(
        self, client, monkeypatch
    ):
        self._dock_body(client, monkeypatch, None)
        r = self._submit(client, None)
        body = r.json()
        assert body["mode"] == "job"
        assert body["job"]["configuration"]["grid_provenance"] is None

    def test_a_malformed_provenance_is_a_schema_422(self, client, monkeypatch):
        self._dock_body(client, monkeypatch, None)
        r = self._submit(client, {"method": "pocket_scan"})  # no source
        assert r.status_code == 422
        r = self._submit(client, {"method": "x" * 81, "source": "s"})
        assert r.status_code == 422
