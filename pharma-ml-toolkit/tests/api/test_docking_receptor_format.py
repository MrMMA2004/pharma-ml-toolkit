"""DOCK-3 (the roadmap's row 26) — the receptor format lane of
``POST /api/v1/docking/receptor/prepare``.

The engine's ``prepare_protein`` has ALWAYS carried two branches: a raw
PDB file runs the Meeko polymer pipeline (AutoDock4 typing, Gasteiger
partial charges, template polar hydrogens — ``mode: "meeko"``) while a
``.pdbqt`` input is the passthrough re-filter (``mode: "pdbqt"``).  The
route only ever served the passthrough: a user with a banked PDB had to
convert externally before the toolkit could touch it, and the Meeko
branch was dead code from the API's perspective.

The ``format`` toggle opens the lane:

* ``format: "pdb"`` — the pasted text is written as ``<stem>.pdb`` in
  the temp workspace (the engine's own mode branch keys on the
  suffix), the REAL Meeko pipeline runs, and the report answers
  ``mode: "meeko"`` with the crambin-pinned audit numbers;
* ``format: "pdbqt"`` (the default, the only lane before this row) —
  byte-identical to today's passthrough: the explicit toggle and the
  omitted field answer the same report and the same artifact bytes
  (the regression pin);
* the stem rewrite is basename-only — a traversal-shaped filename
  never leaves the temp workspace, and no sandbox path rides the
  payload;
* the empty-text guard stays the engine's own honest 422 (no
  ATOM/HETATM records), and a bogus literal is a schema refusal.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"

#: the real 1CRN fixture the engine tests themselves ride (46 residues,
#: 327 ATOM records; the meeko branch answers 394 output atoms with 67
#: template polar hydrogens — the engine test's own pins)
CRAMBIN_PDB = Path(__file__).resolve().parent.parent / "data" / "1crn.pdb"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _pdbqt_atom(serial: int, name: str, resname: str, x: float, y: float,
                z: float, atom_type: str) -> str:
    return (
        f"ATOM  {serial:5d} {name:>4s} {resname:>3s} A   1    "
        f"{x:8.3f}{y:8.3f}{z:8.3f}{1.0:6.2f}{0.0:6.2f}    0.000 {atom_type:>2s}"
    )


#: the tiny passthrough fixture the existing suite pins (5 records, the
#: HOH water stripped by the re-filter -> 4 output atoms)
SAMPLE_RECEPTOR_PDBQT = "\n".join([
    "REMARK  Name = tiny_receptor",
    _pdbqt_atom(1, "CA", "ALA", 0.0, 0.0, 0.0, "C"),
    _pdbqt_atom(2, "N", "ALA", 1.2, 0.0, 0.0, "N"),
    _pdbqt_atom(3, "O", "ALA", 2.4, 0.0, 0.0, "OA"),
    _pdbqt_atom(4, "HD", "ALA", 0.6, 1.0, 0.0, "HD"),
    _pdbqt_atom(5, "O", "HOH", 9.0, 9.0, 9.0, "OA"),
]) + "\n"


class TestReceptorFormatLane:

    def test_pdb_lane_runs_the_real_meeko_branch(self, client):
        pytest.importorskip(
            "meeko", reason="the pdb lane needs the pinned meeko extra"
        )
        r = client.post(
            "/api/v1/docking/receptor/prepare",
            headers=auth_headers(),
            json={
                "pdbqt_text": CRAMBIN_PDB.read_text(
                    encoding="utf-8", errors="ignore"
                ),
                "format": "pdb",
                "filename": "1crn.pdb",
            },
        )
        assert r.status_code == 200, r.text
        payload = r.json()
        report = payload["report"]
        # the engine's own Meeko branch answered (the UI's own signal)
        assert report["mode"] == "meeko"
        # the crambin audit numbers the engine test itself pins
        assert report["input_atoms"] == 327
        assert report["residues"] == 46
        assert report["output_atoms"] == 394
        assert report["atom_types"].get("HD", 0) == 67
        assert set(report["atom_types"]) >= {"A", "C", "HD", "N", "OA", "SA"}
        assert report["charge_min"] < 0 < report["charge_max"]
        # the effective source name rides the payload (never a path)
        assert report["source"] == "1crn.pdb"
        assert "/tmp" not in report["source"]
        assert "/home/" not in report["source"]
        # the artifact carries the lane's own meta
        artifact = payload["artifact"]
        assert artifact["kind"] == "receptor-pdbqt"
        assert artifact["meta"]["format"] == "pdb"
        assert artifact["meta"]["mode"] == "meeko"
        dl = client.get(
            f"/api/v1/artifacts/{artifact['artifact_id']}/download",
            headers=auth_headers(),
        )
        assert dl.status_code == 200
        assert b"ATOM" in dl.content

    def test_pdb_lane_derives_the_pdb_suffix_from_the_stem(self, client):
        """A .pdbqt-stemmed filename + format=pdb rewrites the suffix
        (the engine keys on it); a traversal-shaped filename stays
        basename-only — never a path, never a directory component."""
        pytest.importorskip("meeko", reason="the pdb lane needs meeko")
        body = {
            "pdbqt_text": CRAMBIN_PDB.read_text(
                encoding="utf-8", errors="ignore"
            ),
            "format": "pdb",
        }
        r = client.post(
            "/api/v1/docking/receptor/prepare",
            headers=auth_headers(),
            json={**body, "filename": "receptor.pdbqt"},
        )
        assert r.status_code == 200, r.text
        assert r.json()["report"]["source"] == "receptor.pdb"
        assert r.json()["report"]["mode"] == "meeko"

        r = client.post(
            "/api/v1/docking/receptor/prepare",
            headers=auth_headers(),
            json={**body, "filename": "../escape/1crn.pdbqt"},
        )
        assert r.status_code == 200, r.text
        report = r.json()["report"]
        assert report["source"] == "1crn.pdb"
        assert "../" not in report["source"]
        assert "/" not in report["source"]
        assert report["mode"] == "meeko"

    def test_pdbqt_lane_stays_byte_identical(self, client):
        """The regression pin: the explicit pdbqt toggle and the omitted
        field (the legacy default) answer the same report and the same
        artifact bytes — the passthrough is unchanged by this row."""
        answers = []
        for body in (
            {"pdbqt_text": SAMPLE_RECEPTOR_PDBQT},
            {"pdbqt_text": SAMPLE_RECEPTOR_PDBQT, "format": "pdbqt"},
        ):
            r = client.post(
                "/api/v1/docking/receptor/prepare",
                headers=auth_headers(),
                json=body,
            )
            assert r.status_code == 200, r.text
            answers.append(r.json())
        legacy, explicit = answers
        for key in (
            "mode", "input_atoms", "waters_removed", "hydrogens_removed",
            "output_atoms", "chains", "residues", "atom_types",
        ):
            assert legacy["report"][key] == explicit["report"][key], key
        assert legacy["report"]["mode"] == "pdbqt"
        assert legacy["report"]["output_atoms"] == 4
        assert legacy["report"]["source"] == explicit["report"]["source"]
        assert legacy["report"]["source"] == "receptor.pdbqt"
        # the passthrough artifact bytes identical across both calls
        assert (
            legacy["artifact"]["sha256"] == explicit["artifact"]["sha256"]
        )
        # the meta now carries the lane (both rode the pdbqt lane)
        assert explicit["artifact"]["meta"]["format"] == "pdbqt"
        assert explicit["artifact"]["meta"]["mode"] == "pdbqt"

    def test_pdb_lane_no_atom_records_422(self, client):
        pytest.importorskip("meeko", reason="the pdb lane needs meeko")
        r = client.post(
            "/api/v1/docking/receptor/prepare",
            headers=auth_headers(),
            json={
                "pdbqt_text": "REMARK  nothing but a remark\n",
                "format": "pdb",
            },
        )
        assert r.status_code == 422
        assert "ATOM" in r.json()["detail"] or "HETATM" in r.json()["detail"]

    def test_bogus_format_literal_is_a_schema_refusal(self, client):
        r = client.post(
            "/api/v1/docking/receptor/prepare",
            headers=auth_headers(),
            json={
                "pdbqt_text": SAMPLE_RECEPTOR_PDBQT,
                "format": "cif",
            },
        )
        assert r.status_code == 422


class TestReceptorContentFormatMismatch:
    """part33 DOCK-01 -- the extension/content cross-check.

    The user-reported failure: a receptor named ``receptor.pdbqt`` whose
    bytes begin ``HEADER HYDROLASE ...`` -- raw PDB content supplied to
    Vina as PDBQT.  The engine keyed its branch on the FILE SUFFIX alone,
    so the passthrough lane re-filtered the PDB ATOM records and handed
    the raw bytes to Vina, whose parser rejects the PDB ``HEADER`` tag
    with "Unknown or inappropriate tag".

    The preflight rule (part33 Phase 2.1): when the pdbqt passthrough
    lane receives content carrying PDB-only records (``HEADER``/``TITLE``/
    ``CRYST1``/``SEQRES``/``COMPND`` -- none of which a genuine PDBQT
    receptor ever carries), REFUSE before any artifact is created, naming
    the detected content, the selected lane and the corrective action
    (the same text rides ``format="pdb"`` through the real Meeko
    preparation).  Never strip the HEADER lines; never forward raw PDB
    to Vina.
    """

    CRAMBIN_TEXT = CRAMBIN_PDB.read_text(encoding="utf-8", errors="ignore")

    def test_pdb_content_in_pdbqt_lane_is_refused_before_vina(self, client):
        r = client.post(
            "/api/v1/docking/receptor/prepare",
            headers=auth_headers(),
            json={
                "pdbqt_text": self.CRAMBIN_TEXT,
                "format": "pdbqt",
                "filename": "receptor.pdbqt",
            },
        )
        assert r.status_code == 422, r.text
        detail = r.json()["detail"]
        text = detail if isinstance(detail, str) else json.dumps(detail)
        low = text.lower()
        # the detected content is named (a PDB, with its records)
        assert "pdb" in low and "header" in low
        # the selected lane is named (the pdbqt passthrough)
        assert "pdbqt" in low
        # the corrective action is named (the format pdb lane)
        assert '"pdb"' in low or "format=pdb" in low or 'format="pdb"' in low

    def test_the_same_content_rides_the_pdb_lane_green(self, client):
        """The refusal's corrective action is real: the SAME PDB text
        through ``format="pdb"`` answers the genuine Meeko branch."""
        pytest.importorskip("meeko", reason="the pdb lane needs meeko")
        r = client.post(
            "/api/v1/docking/receptor/prepare",
            headers=auth_headers(),
            json={
                "pdbqt_text": self.CRAMBIN_TEXT,
                "format": "pdb",
                "filename": "receptor.pdbqt",
            },
        )
        assert r.status_code == 200, r.text
        report = r.json()["report"]
        assert report["mode"] == "meeko"
        assert report["output_atoms"] == 394  # the crambin pin

    def test_genuine_pdbqt_with_remarks_still_passthroughs(self, client):
        """No false refusal: the genuine PDBQT fixture (REMARK is legal
        in BOTH formats) keeps the byte-identical passthrough lane."""
        r = client.post(
            "/api/v1/docking/receptor/prepare",
            headers=auth_headers(),
            json={"pdbqt_text": SAMPLE_RECEPTOR_PDBQT, "format": "pdbqt"},
        )
        assert r.status_code == 200, r.text
        assert r.json()["report"]["mode"] == "pdbqt"

    def test_the_refusal_never_creates_an_artifact(self, client):
        """A refused mismatch must not register a half-prepared receptor
        the dock lane could later consume."""
        before = _artifact_count(client)
        r = client.post(
            "/api/v1/docking/receptor/prepare",
            headers=auth_headers(),
            json={
                "pdbqt_text": self.CRAMBIN_TEXT,
                "format": "pdbqt",
                "filename": "receptor.pdbqt",
            },
        )
        assert r.status_code == 422
        assert _artifact_count(client) == before


def _artifact_count(client: TestClient) -> int:
    r = client.get("/api/v1/artifacts", headers=auth_headers())
    assert r.status_code == 200, r.text
    listing = r.json()
    return len(listing) if isinstance(listing, list) else len(
        listing.get("artifacts", [])
    )
