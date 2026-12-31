"""Part 37 — demo-asset follow-ups: real docking pair, real solubility,
MD files, ready ligands, extended AMR and PK/PD demos."""

from __future__ import annotations

import hashlib
import json
from collections import Counter
from pathlib import Path

import pandas as pd
import pytest
from fastapi.testclient import TestClient
from rdkit import Chem, RDLogger

from pharmaml.amr.isolates import EXTENDED_DEMO_AST_PANEL, IsolateRegistry
from pharmaml.api import create_app
from pharmaml.api.routes import samples as samples_module
from pharmaml.docking.contacts import (
    compute_contacts,
    read_pdb_atoms,
    read_pdbqt_atoms,
)
from pharmaml.md.xvg import parse_xvg

RDLogger.DisableLog("rdApp.*")

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "examples" / "data"
TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def _headers() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


class TestCatalogAndManifest:
    def test_new_entries_are_real_and_manifest_matches(self) -> None:
        catalog = samples_module._CATALOG
        assert len(catalog) == 42
        ids = [entry["id"] for entry in catalog]
        assert len(set(ids)) == len(ids)
        new_ids = {
            "lysozyme-receptor-pdbqt",
            "aspirin-docked-ligand-pdbqt",
            "docking-campaign-overview",
            "ibuprofen-docking-log",
            "nicotine-incomplete-log",
            "benzocaine-missing-readme",
            "delaney-solubility",
            "md-demo-topology",
            "md-demo-trajectory",
            "md-demo-colvar",
            "ibuprofen-ligand-pdbqt",
            "naproxen-ligand-pdbqt",
            "paracetamol-ligand-pdbqt",
            "caffeine-ligand-pdbqt",
            "amr-demo-cohort-extended",
            "amr-demo-amrfinder",
            "pk-profile-iv",
            "pk-population-covariates",
        }
        assert new_ids <= set(ids)
        for entry in catalog:
            path = DATA / str(entry["filename"])
            assert path.is_file(), entry["filename"]

        manifest = json.loads(
            (ROOT / "examples" / "samples_manifest.json").read_text(encoding="utf-8")
        )
        entries = {item["sample_id"]: item for item in manifest["entries"]}
        assert set(entries) == set(ids)
        for entry in catalog:
            digest = hashlib.sha256(
                (DATA / str(entry["filename"])).read_bytes()
            ).hexdigest()
            assert entries[entry["id"]]["sha256"] == digest, entry["id"]

    def test_catalog_serves_new_text_tabular_and_series_loads(self, client) -> None:
        catalog = client.get("/api/v1/samples", headers=_headers()).json()
        assert catalog["count"] == 42
        assert catalog["manifest"]["validated"] is True
        assert catalog["manifest"]["mismatches"] == []
        assert catalog["manifest"]["missing"] == []

        pose = client.post(
            "/api/v1/samples/aspirin-docked-ligand-pdbqt/load", headers=_headers()
        )
        assert pose.status_code == 200, pose.text
        assert pose.json()["kind"] == "text_file"
        assert "REMARK VINA RESULT:" in pose.json()["content"]
        assert "-5.204" in pose.json()["content"]

        md = client.post(
            "/api/v1/samples/md-demo-trajectory/load", headers=_headers()
        )
        assert md.status_code == 200, md.text
        assert md.json()["content"].count("MODEL") == 8

        delaney = client.post(
            "/api/v1/samples/delaney-solubility/load", headers=_headers()
        )
        assert delaney.status_code == 200, delaney.text
        dataset = delaney.json()["dataset"]
        assert dataset["target"] == "logS_measured"
        assert dataset["shape"] == [1144, 4]

        iv = client.post("/api/v1/samples/pk-profile-iv/load", headers=_headers())
        assert iv.status_code == 200, iv.text
        assert iv.json()["kind"] == "series"
        assert iv.json()["n_points"] == 49

        pk_pop = client.post(
            "/api/v1/samples/pk-population-covariates/load", headers=_headers()
        )
        assert pk_pop.status_code == 200, pk_pop.text
        assert pk_pop.json()["dataset"]["shape"] == [120, 8]


class TestRealDockingPair:
    def test_prepared_receptor_and_vina_pose_contact_profile(self) -> None:
        receptor_text = (DATA / "lysozyme_1aki.pdbqt").read_text(encoding="utf-8")
        assert receptor_text.count("ATOM") == 1262
        assert "HD" in receptor_text

        pose_text = (DATA / "aspirin_docked_1aki_vina.pdbqt").read_text(
            encoding="utf-8"
        )
        assert pose_text.count("MODEL") == 9
        assert "REMARK VINA RESULT:" in pose_text
        assert "-5.204" in pose_text.splitlines()[1]

        ligand = read_pdbqt_atoms(DATA / "aspirin_docked_1aki_vina.pdbqt")
        receptor = read_pdb_atoms(DATA / "lysozyme_1aki_clean.pdb")
        assert len(ligand) == 14
        contacts = compute_contacts(ligand, receptor)
        assert len(contacts) == 170
        assert Counter(c.interaction for c in contacts) == {
            "vdw": 155, "hbond": 7, "hydrophobic": 8,
        }
        assert min(c.distance for c in contacts) == pytest.approx(2.963, abs=0.002)

    @pytest.mark.parametrize(
        ("name", "atoms"),
        [
            ("ibuprofen", 16),
            ("naproxen", 18),
            ("paracetamol", 13),
            ("caffeine", 14),
        ],
    )
    def test_ready_ligand_pdbqts_are_bonded_and_parse(self, name: str, atoms: int) -> None:
        path = DATA / f"{name}_demo_ligand.pdbqt"
        text = path.read_text(encoding="utf-8")
        assert "REMARK SMILES" in text and "TORSDOF" in text
        assert len(read_pdbqt_atoms(path)) == atoms


class TestRealSolubilityData:
    def test_delaney_rows_are_complete_and_rdkit_valid(self) -> None:
        frame = pd.read_csv(DATA / "delaney_solubility.csv")
        assert frame.shape == (1144, 4)
        assert list(frame.columns) == [
            "compound_id", "SMILES", "logS_measured", "logS_esol_predicted",
        ]
        assert not frame.isna().any().any()
        assert frame["SMILES"].duplicated().sum() == 21
        assert frame["compound_id"].duplicated().sum() == 1
        assert all(Chem.MolFromSmiles(s) is not None for s in frame["SMILES"])
        assert frame["logS_measured"].between(-12.0, 2.0).all()
        # real measurements, not the synthetic fallback range
        assert frame["logS_measured"].nunique() > 200


class TestMdDemoFiles:
    def test_topology_trajectory_and_colvar_parse(self) -> None:
        top = (DATA / "md_demo_topology.pdb").read_text(encoding="utf-8")
        traj = (DATA / "md_demo_trajectory.pdb").read_text(encoding="utf-8")
        assert top.count("\nATOM") == 60
        assert traj.count("\nATOM") == 480
        assert traj.count("MODEL") == 8
        assert traj.count("ENDMDL") == 8
        series = parse_xvg(DATA / "md_demo_colvar.xvg")
        assert len(series.time) == 41
        assert len(series.values) == 41
        assert series.time[0] == 0.0
        assert series.time[-1] == pytest.approx(10.0)
        assert min(series.values) > 0.0

    def test_colvar_header_is_honest_about_synthetic_origin(self) -> None:
        header = (DATA / "md_demo_colvar.xvg").read_text(encoding="utf-8").splitlines()[:4]
        assert any("synthetic_demo true" in line for line in header)


class TestExtendedAmrAndPkPd:
    def test_extended_amr_panel_is_superset_and_labelled(self) -> None:
        core = pd.read_csv(DATA / "amr_demo_cohort.csv")
        ext = pd.read_csv(DATA / "amr_demo_cohort_extended.csv")
        assert len(core) == 16
        assert len(ext) == 26 == len(EXTENDED_DEMO_AST_PANEL)
        assert ext["isolate_id"].nunique() == 12
        assert set(ext["data_status"]) == {"SYNTHETIC_DEMO"}
        assert ext["interpretation"].value_counts().to_dict() == {
            "S": 13, "R": 8, "NO_BREAKPOINT": 5,
        }
        # the core panel rows stay a subset of the extended cohort
        keys = ["isolate_id", "antimicrobial", "reported_value"]
        assert not ext[keys].duplicated().any()
        registry = IsolateRegistry()
        registry.load_demo_cohort()
        assert registry.get("ISO-000001")

        finder = (DATA / "amr_demo_amrfinder.txt").read_text(encoding="utf-8")
        assert finder.splitlines()[0].startswith("## AMRFinderPlus")
        assert "SYNTHETIC DEMO" in finder.splitlines()[0]
        assert finder.count("\nWP_") == 3

    def test_pk_iv_and_covariate_tables_are_valid(self) -> None:
        iv = pd.read_csv(DATA / "pk_profile_iv.csv")
        assert list(iv.columns) == ["time_h", "conc_ng_ml"]
        assert len(iv) == 49
        assert iv["time_h"].iloc[0] == 0.0
        assert iv["conc_ng_ml"].iloc[0] > 0.0
        assert iv["conc_ng_ml"].iloc[-1] < iv["conc_ng_ml"].iloc[0] * 0.05

        pop = pd.read_csv(DATA / "pk_population_covariates.csv")
        assert pop.shape == (120, 8)
        assert pop["subject"].nunique() == 12
        assert set(pop["sex"]) == {"female", "male"}
        assert {"dose_mg", "weight_kg", "age_years",
                "creatinine_clearance_ml_min"} <= set(pop.columns)
        assert not pop.isna().any().any()
        # the existing tables stay untouched in shape
        assert pd.read_csv(DATA / "pk_profile.csv").shape == (49, 2)
        assert pd.read_csv(DATA / "pk_population.csv").shape == (80, 5)
