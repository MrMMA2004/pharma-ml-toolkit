"""Part 35 Phase 2 — shipped demo-asset audit and negative-fixture behavior.

These tests exercise the shipped assets through the real validators (RDKit
feature extraction, the biology response audit, the docking completion
scanner, and the AMR CSV provenance), and pin the diversity metrics that
the demo library does and does not cover.
"""

from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd
from rdkit import Chem, RDLogger
from rdkit.Chem.Scaffolds import MurckoScaffold

from pharmaml.biology import (
    audit_response_table,
    collapse_replicates,
    load_response_table,
)
from pharmaml.chem.features import compute_feature_frame
from pharmaml.docking.parsing import check_docking_completion, scan_docking_directory

RDLogger.DisableLog("rdApp.*")

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "examples" / "data"
EXAMPLES = ROOT / "examples"


def _read(name: str) -> pd.DataFrame:
    return pd.read_csv(DATA / name)


def _scaffolds(smiles: pd.Series) -> set[str]:
    out: set[str] = set()
    for value in smiles.astype(str):
        mol = Chem.MolFromSmiles(value)
        assert mol is not None, value
        out.add(MurckoScaffold.MurckoScaffoldSmiles(mol=mol))
    return out


class TestNegativeFixtureBehavior:
    def test_cellline_planted_fixture_trips_the_response_audit(self) -> None:
        path = DATA / "data_audit" / "cellline_screen_planted.csv"
        screen = load_response_table(path, tissue_column="tissue")
        audit = audit_response_table(screen)
        issues = set(audit["issue"])
        assert "missing metric values" in issues
        assert "duplicate pairs" in issues
        missing = audit[audit["issue"] == "missing metric values"]
        assert int(missing["count"].sum()) == 1
        dupe = audit[audit["issue"] == "duplicate pairs"]
        assert int(dupe["count"].sum()) == 2

        collapsed = collapse_replicates(screen)
        assert len(collapsed.frame) == 184
        assert not collapsed.frame.duplicated(["cell_line", "compound"]).any()
        assert int(collapsed.frame["LN_IC50"].isna().sum()) == 1

    def test_screening_library_reports_its_two_invalid_smiles(self) -> None:
        frame = _read("screening_library.csv")
        smiles = frame["SMILES"].astype(str).tolist()
        _, report = compute_feature_frame(smiles, families=("ecfp",))
        assert report.n_valid == 77
        assert report.dropped == [(77, "not_a_smiles"), (78, "C1CC")]

    def test_shipped_docking_campaign_marks_failed_runs_not_ok(self) -> None:
        campaign = DATA / "docking_campaign"
        completion = check_docking_completion(campaign)
        statuses = dict(zip(completion["folder"], completion["status"]))
        assert statuses.pop("08_benzocaine") == "MISSING_LOG"
        assert statuses.pop("10_nicotine") == "INCOMPLETE"
        assert set(statuses.values()) == {"OK"}
        assert len(statuses) == 12

        scanned = scan_docking_directory(campaign)
        by_folder = dict(zip(scanned["folder"], scanned["status"]))
        assert by_folder["08_benzocaine"] == "MISSING_LOG"
        assert not str(by_folder["10_nicotine"]).startswith("OK")
        assert sum(1 for value in by_folder.values() if value == "OK") == 12


class TestAmrAndProvenance:
    def test_amr_cohort_is_labelled_synthetic_and_interpreted(self) -> None:
        frame = _read("amr_demo_cohort.csv")
        assert len(frame) == 16
        assert frame["isolate_id"].nunique() == 8
        assert frame["antimicrobial"].nunique() == 8
        assert set(frame["data_status"]) == {"SYNTHETIC_DEMO"}
        assert set(frame["interpretation"]) == {"S", "R", "NO_BREAKPOINT"}
        assert frame["interpretation"].value_counts().to_dict() == {
            "S": 6,
            "R": 6,
            "NO_BREAKPOINT": 4,
        }
        for method, rows in frame.groupby("method"):
            units = set(rows["unit"])
            assert units == ({"mm"} if method == "disk_diffusion" else {"mg/L"}), method

    def test_cellline_generator_panel_is_distinct_and_documented(self) -> None:
        if str(EXAMPLES) not in sys.path:
            sys.path.insert(0, str(EXAMPLES))
        from make_synthetic_cellline_data import CELL_LINES

        generated_lines = {name for name, _ in CELL_LINES}
        shipped = _read("cellline_screen.csv")
        shipped_lines = set(shipped["cell_line"])
        assert len(generated_lines) == 24
        assert len({tissue for _, tissue in CELL_LINES}) == 10
        assert len(shipped_lines) == 23
        assert shipped["tissue"].nunique() == 11
        assert generated_lines != shipped_lines
        doc = (ROOT / "docs" / "QA" / "DEMO_DATA_SCIENTIFIC_QA.md").read_text(
            encoding="utf-8"
        )
        assert "make_synthetic_cellline_data.py" in doc
        assert "24-cell-line" in doc or "24 cell lines" in doc


class TestDemoDiversity:
    def test_molecular_scaffold_and_structure_diversity(self) -> None:
        qsar = _read("qsar_classification.csv")
        walk = _read("walkthrough_compounds.csv")
        library = _read("library_with_descriptors.csv")
        ligands = _read("docking_campaign/ligands.csv")
        assert len(_scaffolds(qsar["SMILES"])) >= 15
        assert len(_scaffolds(walk["SMILES"])) >= 15
        assert len(_scaffolds(library["SMILES"])) >= 20
        assert len(_scaffolds(ligands["SMILES"])) >= 6
        assert qsar["SMILES"].nunique() == 420
        assert walk["SMILES"].nunique() == 180
        assert library["SMILES"].nunique() == 77

    def test_drug_response_and_synthetic_ml_diversity(self) -> None:
        screen = _read("cellline_screen.csv")
        expression = _read("cellline_expression.csv")
        assert screen["cell_line"].nunique() == 23
        assert screen["tissue"].nunique() == 11
        assert screen["compound"].nunique() == 8
        assert expression.shape == (23, 301)
        assert set(screen["cell_line"]) == set(expression["cell_line"])
        assert screen.groupby("cell_line")["tissue"].nunique().max() == 1

        binary = _read("walkthrough_classification.csv")
        assert set(binary["Target"].unique()) == {0, 1}
        assert binary["Target"].value_counts().to_dict() == {0: 151, 1: 149}
        multi = _read("qsar_multiclass.csv")
        assert multi["Target"].value_counts().to_dict() == {
            "inactive": 125,
            "weak": 102,
            "moderate": 79,
            "strong": 54,
        }
