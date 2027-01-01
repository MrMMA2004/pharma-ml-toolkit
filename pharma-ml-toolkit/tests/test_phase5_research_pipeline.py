"""Part 35 Phase 4 — the cross-workspace research pipeline contract.

The canonical compound -> docking -> MD -> PK/PD -> report chain, with
explicit typed edge contracts, executed over the REAL backends and read
back through the Result Inspector.
"""

from __future__ import annotations

import copy
import json

from pharmaml.workflow.contracts import PORT_KINDS, STEP_REGISTRY
from pharmaml.workflow.engine import execute, inspect_run
from pharmaml.workflow.templates import TEMPLATE_REGISTRY

EXPECTED_TEMPLATE = "research-pipeline"


def _pipeline_records():
    """One handoff table carrying every stage's columns.

    Two ligands (L01/L02), four MD frames each, a concentration sample
    per frame, and a dosing scenario per ligand row.
    """
    rows = []
    docking = [("L01", -9.5, 25), ("L02", -8.0, 20)]
    for ligand, affinity, atoms in docking:
        for frame in range(4):
            rows.append({
                "ligand": ligand,
                "smiles": "CCO",
                "pIC50": 5.0,
                "best_lowest_energy": affinity,
                "num_heavy_atoms": atoms,
                "time": float(frame),
                "rmsd": round(0.1 * (frame + 1), 4),
                "rg": round(11.0 + 0.05 * frame, 4),
                "conc": round(1.0 / (frame + 1), 4),
                "scenario": f"{ligand}-regimen",
                "dose": 100.0,
                "tau": 12.0,
                "n_doses": 3,
            })
    return rows


class TestResearchPipelineContract:
    def test_template_is_registered_and_validates_clean(self):
        assert EXPECTED_TEMPLATE in TEMPLATE_REGISTRY
        spec = TEMPLATE_REGISTRY[EXPECTED_TEMPLATE]
        assert spec.validate() == []
        assert len(spec.nodes) == 10

    def test_edge_contracts_match_the_declared_typed_wiring(self):
        spec = TEMPLATE_REGISTRY[EXPECTED_TEMPLATE]
        edges = spec.metadata["edge_contracts"]
        by_pair = {
            (e["from"], e["from_port"], e["to"], e["to_port"]): e["kind"]
            for e in edges
        }
        # compound intake -> standardization
        assert by_pair[("import", "dataset", "standardize", "dataset")] == (
            "dataframe"
        )
        # every analysis stage consumes the standardized compound frame
        for node in ("docking_score", "md_timeseries", "pkpd_nca",
                     "pkpd_scenario", "pkpd_nlme", "admet"):
            assert by_pair[
                ("standardize", "dataset", node, "dataset")
            ] == "dataframe"
        # every report input keeps its own typed kind
        assert by_pair[
            ("docking_score", "docking_report", "report", "docking_report")
        ] == "docking_report"
        assert by_pair[
            ("md_timeseries", "md_report", "report", "md_report")
        ] == "md_report"
        assert by_pair[
            ("pkpd_nca", "pkpd_report", "report", "pkpd_report")
        ] == "pkpd_report"
        assert by_pair[
            ("pkpd_scenario", "scenario_report", "report", "scenario_report")
        ] == "scenario_report"
        assert by_pair[
            ("pkpd_ode", "ode_report", "report", "ode_report")
        ] == "ode_report"
        assert by_pair[
            ("pkpd_nlme", "nlme_report", "report", "nlme_report")
        ] == "nlme_report"
        assert by_pair[
            ("admet", "admet_report", "report", "admet_report")
        ] == "admet_report"
        # every declared kind is in the closed vocabulary
        for edge in edges:
            assert edge["kind"] in PORT_KINDS
            assert edge["from_step"] in STEP_REGISTRY
            assert edge["to_step"] in STEP_REGISTRY

    def test_pipeline_runs_end_to_end_with_pdf_and_inspector_tables(self):
        spec = TEMPLATE_REGISTRY[EXPECTED_TEMPLATE]
        run = execute(
            spec, initial_inputs={"records": _pipeline_records()}, seed=7
        )
        assert run.state == "COMPLETED", [n.error for n in run.nodes]
        assert len(run.nodes) == 10
        assert run.counts()["COMPLETED"] == 10
        by_id = {n.node_id: n for n in run.nodes}

        assert by_id["docking_score"].artifacts[0].kind == "docking_report"
        assert by_id["md_timeseries"].artifacts[0].kind == "md_report"
        assert by_id["pkpd_nca"].artifacts[0].kind == "pkpd_report"
        assert by_id["pkpd_scenario"].artifacts[0].kind == "scenario_report"
        assert by_id["pkpd_ode"].artifacts[0].kind == "ode_report"
        assert by_id["pkpd_nlme"].artifacts[0].kind == "nlme_report"
        assert by_id["admet"].artifacts[0].kind == "admet_report"

        pkpd = by_id["pkpd_nca"].artifacts[0].summary
        assert pkpd["groups_analyzed"] == ["L01", "L02"]

        scenario = by_id["pkpd_scenario"].artifacts[0].summary
        assert scenario["n_scenarios"] == len(_pipeline_records())

        ode = by_id["pkpd_ode"].artifacts[0].summary
        assert ode["model"] == "one_compartment_oral"
        assert ode["n_steps"] > 0
        assert ode["c_max"] > 0.0

        nlme = by_id["pkpd_nlme"].artifacts[0].summary
        assert nlme["n_subjects"] == 2
        assert nlme["n_obs"] == len(_pipeline_records())
        assert set(nlme["estimates"]) == {"cl"}

        report_artifact = by_id["report"].artifacts[0]
        assert report_artifact.kind == "report"
        assert len(report_artifact.summary["sha256"]) == 64
        assert report_artifact.summary["bytes"] > 1000
        lineage = set(report_artifact.lineage)
        for expected in (
            ("docking_score", "docking_report"),
            ("md_timeseries", "md_report"),
            ("pkpd_nca", "pkpd_report"),
            ("pkpd_scenario", "scenario_report"),
            ("pkpd_ode", "ode_report"),
            ("pkpd_nlme", "nlme_report"),
            ("admet", "admet_report"),
            ("import", "dataset"),
            ("standardize", "dataset"),
        ):
            assert expected in lineage

        inspection = inspect_run(run)
        assert inspection["schema"] == "pharmaml-workflow-inspect/1"
        assert inspection["producer"]["state"] == "COMPLETED"
        tables = inspection["tables"]
        assert tables["docking_score"]["docking_report"]["n_ligands"] == 2
        assert tables["md_timeseries"]["md_report"]["n_groups_total"] == 2
        assert tables["pkpd_nca"]["pkpd_report"]["n_groups_total"] == 2
        assert "n_scenarios" in tables["pkpd_scenario"]["scenario_report"]
        assert "c_max" in tables["pkpd_ode"]["ode_report"]
        assert "estimates" in tables["pkpd_nlme"]["nlme_report"]
        assert "n_molecules" in tables["admet"]["admet_report"]
        step_ids = {row["step_id"] for row in inspection["step_provenance"]}
        assert {
            "dataset.import", "chem.standardize", "docking.score",
            "md.timeseries", "pkpd.nca", "pkpd.scenario",
            "pkpd.ode", "pkpd.nlme", "admet.scorecard",
            "report.generate",
        } <= step_ids
        json.dumps(inspection)

    def test_pipeline_records_node_failure_verbatim(self):
        spec = copy.deepcopy(TEMPLATE_REGISTRY[EXPECTED_TEMPLATE])
        spec.nodes["pkpd_nca"].params["conc_column"] = "missing_conc"
        run = execute(
            spec, initial_inputs={"records": _pipeline_records()}, seed=7
        )
        assert run.state == "PARTIAL"
        by_id = {n.node_id: n for n in run.nodes}
        assert by_id["docking_score"].state == "COMPLETED"
        assert by_id["md_timeseries"].state == "COMPLETED"
        failed = by_id["pkpd_nca"]
        assert failed.state == "FAILED"
        assert "missing concentration column" in failed.error
        assert "missing_conc" in failed.error
        assert by_id["report"].state == "SKIPPED"

    def test_pipeline_requires_the_handoff_columns(self):
        spec = TEMPLATE_REGISTRY[EXPECTED_TEMPLATE]
        rows = [
            {"ligand": "L01", "smiles": "CCO", "pIC50": 5.0,
             "best_lowest_energy": -9.5, "num_heavy_atoms": 25}
        ]
        run = execute(spec, initial_inputs={"records": rows}, seed=7)
        assert run.state == "PARTIAL"
        by_id = {n.node_id: n for n in run.nodes}
        assert by_id["docking_score"].state == "COMPLETED"
        assert by_id["md_timeseries"].state == "FAILED"
        assert "missing time column" in by_id["md_timeseries"].error
        assert by_id["admet"].state == "COMPLETED"
