"""DOCK-4 (the roadmap's row 27) — the docking figure families as
registered artifacts over ``POST /api/v1/docking/figures/{family}``.

``viz/docking_plots.py``'s figure engines (energy distribution,
top ligands, consensus ranking, contact map, PLIF heatmap, receptor
atom types, and the part26 R17 two-panel poses-vs-control figure)
were once Implemented and served by no route: a docked
campaign's result was a table in the UI, never the review artifact a
docking report actually carries.  The route renders each family
through the REAL engine and registers the artifact through the shared
``export_figure`` four-format stack (the same lane every
``visualization.py`` figure rides).

The roadmap's own acceptance clauses:

* an energy distribution over a 5-row frame registers a downloadable
  artifact with the digest contract (the sha256/size pair the view
  answers, verified against the downloaded bytes);
* a contact map over an empty contacts list answers the engine's own
  422 (``_check_contacts`` — never a blank figure);
* the unknown family and the family-missing-rows lanes are honest
  422s naming the served vocabulary.
"""

from __future__ import annotations

import hashlib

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


#: the 5-row scan vocabulary the energy/top families pin (folder +
#: best_lowest_energy — the columns ``scan_docking_directory`` answers)
FIVE_LIGAND_ROWS = [
    {"folder": "lig01", "best_lowest_energy": -11.2},
    {"folder": "lig02", "best_lowest_energy": -9.8},
    {"folder": "lig03", "best_lowest_energy": -8.9},
    {"folder": "lig04", "best_lowest_energy": -10.5},
    {"folder": "lig05", "best_lowest_energy": -7.4},
]

#: the same atom specs the ``/contacts`` route takes (ASP 30 within
#: 5 A of both ligand atoms; PHE 31 40 A away)
LIGAND_ATOMS = [
    {"serial": 1, "name": "C1", "element": "C", "resname": "LIG",
     "chain": "A", "resseq": 1, "x": 0.0, "y": 0.0, "z": 0.0,
     "autodock_type": "C"},
    {"serial": 2, "name": "O1", "element": "O", "resname": "LIG",
     "chain": "A", "resseq": 1, "x": 1.0, "y": 0.0, "z": 0.0,
     "autodock_type": "OA"},
]
RECEPTOR_ATOMS = [
    {"serial": 10, "name": "CA", "element": "C", "resname": "ASP",
     "chain": "A", "resseq": 30, "x": 2.0, "y": 0.0, "z": 0.0,
     "autodock_type": "C"},
    {"serial": 11, "name": "OD1", "element": "O", "resname": "ASP",
     "chain": "A", "resseq": 30, "x": 2.5, "y": 0.5, "z": 0.0,
     "autodock_type": "OA"},
    {"serial": 12, "name": "CB", "element": "C", "resname": "PHE",
     "chain": "A", "resseq": 31, "x": 40.0, "y": 0.0, "z": 0.0,
     "autodock_type": "C"},
]


def _figure(client, family: str, **body):
    r = client.post(
        f"/api/v1/docking/figures/{family}",
        headers=auth_headers(),
        json=body,
    )
    return r


class TestSummaryFrameFamilies:

    def test_energy_distribution_registers_artifact(self, client):
        """The roadmap's own clause: the 5-row frame registers a
        downloadable artifact with the digest contract."""
        r = _figure(
            client, "energy-distribution",
            rows=FIVE_LIGAND_ROWS,
        )
        assert r.status_code == 200, r.text
        payload = r.json()
        assert payload["family"] == "energy-distribution"
        artifact = payload["artifact"]
        assert artifact["kind"] == "figure"
        assert artifact["filename"] == "docking-energy-distribution.png"
        assert artifact["meta"]["family"] == "energy-distribution"
        assert artifact["size_bytes"] > 0
        # the digest contract: the download's own bytes hash to the
        # view's sha256 (never a mismatched pair)
        dl = client.get(
            f"/api/v1/artifacts/{artifact['artifact_id']}/download",
            headers=auth_headers(),
        )
        assert dl.status_code == 200
        assert dl.content[:8].startswith(b"\x89PNG\r\n\x1a\n")
        assert hashlib.sha256(dl.content).hexdigest() == artifact["sha256"]
        assert len(dl.content) == artifact["size_bytes"]

    def test_energy_distribution_svg_lane(self, client):
        r = _figure(
            client, "energy-distribution",
            rows=FIVE_LIGAND_ROWS, format="SVG",
        )
        assert r.status_code == 200, r.text
        artifact = r.json()["artifact"]
        assert artifact["filename"].endswith(".svg")
        dl = client.get(
            f"/api/v1/artifacts/{artifact['artifact_id']}/download",
            headers=auth_headers(),
        )
        assert dl.status_code == 200
        assert b"<svg" in dl.content or b"xml" in dl.content

    def test_top_ligands_over_the_same_rows(self, client):
        r = _figure(client, "top-ligands", rows=FIVE_LIGAND_ROWS, top_n=3)
        assert r.status_code == 200, r.text
        artifact = r.json()["artifact"]
        assert artifact["meta"]["family"] == "top-ligands"
        assert artifact["size_bytes"] > 0

    def test_consensus_ranking_over_rescored_rows(self, client):
        rows = [
            {"ligand": "A", "consensus": 1.0},
            {"ligand": "B", "consensus": 0.55},
            {"ligand": "C", "consensus": 0.1},
        ]
        r = _figure(
            client, "consensus-ranking",
            rows=rows, identity_column="ligand",
        )
        assert r.status_code == 200, r.text
        assert r.json()["artifact"]["meta"]["family"] == "consensus-ranking"

    def test_energy_distribution_missing_rows_422(self, client):
        r = _figure(client, "energy-distribution")
        assert r.status_code == 422
        assert "summary rows" in r.json()["detail"]

    def test_energy_distribution_bad_energy_column_422(self, client):
        r = _figure(
            client, "energy-distribution",
            rows=FIVE_LIGAND_ROWS, energy_column="binding",
        )
        assert r.status_code == 422
        assert "binding" in r.json()["detail"]


class TestContactFamilies:

    def test_contact_map_registers_artifact(self, client):
        r = _figure(
            client, "contact-map",
            ligand=LIGAND_ATOMS, receptor=RECEPTOR_ATOMS, cutoff=5.0,
        )
        assert r.status_code == 200, r.text
        artifact = r.json()["artifact"]
        assert artifact["kind"] == "figure"
        assert artifact["filename"] == "docking-contact-map.png"
        assert artifact["meta"]["family"] == "contact-map"
        dl = client.get(
            f"/api/v1/artifacts/{artifact['artifact_id']}/download",
            headers=auth_headers(),
        )
        assert dl.status_code == 200
        assert dl.content[:8].startswith(b"\x89PNG\r\n\x1a\n")

    def test_contact_map_empty_contacts_422(self, client):
        """The roadmap's own clause: an empty contacts list answers
        the ENGINE's own 422 (``_check_contacts`` — never a blank
        figure); the far receptor atom never touches the ligand."""
        far_receptor = [
            {**RECEPTOR_ATOMS[0], "x": 100.0, "y": 100.0, "z": 100.0},
        ]
        r = _figure(
            client, "contact-map",
            ligand=LIGAND_ATOMS, receptor=far_receptor, cutoff=5.0,
        )
        assert r.status_code == 422
        assert "no data" in r.json()["detail"]

    def test_plif_heatmap_registers_artifact(self, client):
        r = _figure(
            client, "plif-heatmap",
            ligand=LIGAND_ATOMS, receptor=RECEPTOR_ATOMS, cutoff=5.0,
            bits=True,
        )
        assert r.status_code == 200, r.text
        artifact = r.json()["artifact"]
        assert artifact["meta"]["family"] == "plif-heatmap"
        assert artifact["size_bytes"] > 0

    def test_contact_family_missing_atoms_422(self, client):
        r = _figure(client, "contact-map", ligand=LIGAND_ATOMS)
        assert r.status_code == 422
        assert "ligand + receptor atom rows" in r.json()["detail"]


class TestReceptorAtomTypesFamily:

    def test_receptor_atom_types_over_the_report_mapping(self, client):
        r = _figure(
            client, "receptor-atom-types",
            atom_types={"A": 130, "C": 100, "HD": 67, "N": 40, "OA": 20},
        )
        assert r.status_code == 200, r.text
        artifact = r.json()["artifact"]
        assert artifact["meta"]["family"] == "receptor-atom-types"
        assert artifact["filename"] == "docking-receptor-atom-types.png"

    def test_receptor_atom_types_missing_mapping_422(self, client):
        r = _figure(client, "receptor-atom-types")
        assert r.status_code == 422
        assert "atom_types" in r.json()["detail"]


class TestFamilyVocabulary:

    def test_unknown_family_422_names_the_served_families(self, client):
        r = _figure(client, "bogus", rows=FIVE_LIGAND_ROWS)
        assert r.status_code == 422
        detail = r.json()["detail"]
        for family in (
            "energy-distribution", "top-ligands", "consensus-ranking",
            "contact-map", "plif-heatmap", "receptor-atom-types",
            "poses-vs-control",
        ):
            assert family in detail


#: part26 R17 -- the per-ligand pose rows (the parse_vina_output
#: vocabulary) the poses-vs-control family takes: three ligands with
#: 1-3 poses each and the control at -9.0 (two ligands strictly
#: better; 03_ref's best equals the control and must NOT count).  The
#: no-valid-pose ligand state is engine-level (JSON cannot carry NaN;
#: the engine suite covers it).
POSE_ROWS = [
    {"ligand": "01_cco", "mode": 1, "affinity": -10.3, "rmsd_lb": 0.0, "rmsd_ub": 0.0},
    {"ligand": "01_cco", "mode": 2, "affinity": -9.6, "rmsd_lb": 1.8, "rmsd_ub": 2.3},
    {"ligand": "02_ket", "mode": 1, "affinity": -9.4, "rmsd_lb": 0.0, "rmsd_ub": 0.0},
    {"ligand": "02_ket", "mode": 2, "affinity": -8.8, "rmsd_lb": 2.1, "rmsd_ub": 2.7},
    {"ligand": "02_ket", "mode": 3, "affinity": -9.05, "rmsd_lb": 2.6, "rmsd_ub": 3.1},
    {"ligand": "03_ref", "mode": 1, "affinity": -9.0, "rmsd_lb": 0.0, "rmsd_ub": 0.0},
]


class TestPosesVsControlFamily:
    """part26 R17 -- the two-panel figure as a registered artifact."""

    def test_renders_and_registers_the_artifact(self, client):
        r = _figure(
            client, "poses-vs-control",
            pose_rows=POSE_ROWS, control_score=-9.0,
            control_source="03_ref (same receptor/grid/vina 1.2.5)",
        )
        assert r.status_code == 200, r.text
        payload = r.json()
        assert payload["family"] == "poses-vs-control"
        artifact = payload["artifact"]
        assert artifact["filename"] == "docking-poses-vs-control.png"
        assert artifact["meta"]["family"] == "poses-vs-control"
        assert artifact["meta"]["control_score"] == -9.0
        # the strict-better count rides the metadata (2/3 valid)
        assert artifact["meta"]["n_better"] == 2
        assert artifact["meta"]["n_valid"] == 3
        assert artifact["meta"]["n_no_pose"] == 0
        # digest contract (the artifact-row download lane verifies it)
        body = client.get(
            f"/api/v1/artifacts/{artifact['artifact_id']}/download",
            headers=auth_headers(),
        )
        assert body.status_code == 200
        assert hashlib.sha256(body.content).hexdigest() == artifact["sha256"]

    def test_missing_pose_rows_is_an_honest_422(self, client):
        r = _figure(client, "poses-vs-control", control_score=-9.0)
        assert r.status_code == 422
        assert "pose rows" in r.json()["detail"]

    def test_missing_control_score_is_an_honest_422(self, client):
        r = _figure(client, "poses-vs-control", pose_rows=POSE_ROWS)
        assert r.status_code == 422
        assert "control_score" in r.json()["detail"]

    def test_malformed_row_is_an_honest_422(self, client):
        r = _figure(
            client, "poses-vs-control",
            pose_rows=[{"ligand": "01_cco", "mode": "one", "affinity": -9.5}],
            control_score=-9.0,
        )
        assert r.status_code == 422
        assert "malformed" in r.json()["detail"]

    def test_empty_ligand_id_is_an_honest_422(self, client):
        r = _figure(
            client, "poses-vs-control",
            pose_rows=[{"ligand": "  ", "mode": 1, "affinity": -9.5}],
            control_score=-9.0,
        )
        assert r.status_code == 422
        assert "ligand" in r.json()["detail"]

    def test_null_affinity_row_is_an_honest_422(self, client):
        """JSON cannot carry NaN; a null affinity is malformed, not a
        silent zero (the engine-level no-pose lane lives in the
        engine suite)."""
        r = _figure(
            client, "poses-vs-control",
            pose_rows=[{"ligand": "01_cco", "mode": 1, "affinity": None}],
            control_score=-9.0,
        )
        assert r.status_code == 422
        assert "malformed" in r.json()["detail"]
