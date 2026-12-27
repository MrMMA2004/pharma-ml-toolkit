"""Part 35 Phase 4 follow-up — chemistry-analytics workflow steps + template.

Five new workflow steps over the already-wired engines (similarity scan,
scaffold network, SAR matched pairs, molecule MPO, active-learning
query) and the ``chem-analytics`` template that chains them over one
compound table, executed over the REAL backends and read back through
the Result Inspector.
"""

from __future__ import annotations

import copy
import json

from pharmaml.workflow.contracts import PORT_KINDS, STEP_REGISTRY
from pharmaml.workflow.engine import execute, inspect_run
from pharmaml.workflow.runners import STEP_RUNNERS
from pharmaml.workflow.templates import TEMPLATE_REGISTRY

EXPECTED_TEMPLATE = "chem-analytics"


def _records():
    """One compound table carrying every step's columns.

    Shared benzene context (SAR matched pairs), distinct SMILES (scaffold
    network + similarity target library), a numeric pIC50 (SAR + MPO
    constraint), a binary class label (active learning) and two numeric
    features (active learning).
    """
    rows = [
        ("L01", "c1ccccc1O", 5.0, 0, 0.10, 1.20),
        ("L02", "c1ccccc1N", 6.5, 1, 0.22, 0.80),
        ("L03", "c1ccccc1C", 5.1, 0, 0.35, 1.50),
        ("L04", "c1ccccc1F", 7.0, 1, 0.48, 0.60),
        ("L05", "c1ccccc1Cl", 6.0, 0, 0.60, 1.10),
        ("L06", "c1ccccc1Br", 7.4, 1, 0.72, 0.55),
        ("L07", "c1ccccc1I", 6.1, 0, 0.84, 1.35),
        ("L08", "c1ccccc1S", 5.8, 1, 0.96, 0.90),
        ("L09", "c1ccccc1OC", 6.8, 0, 1.08, 1.25),
        ("L10", "c1ccccc1N(C)C", 7.2, 1, 1.20, 0.70),
    ]
    return [
        {
            "ligand": ligand,
            "smiles": smiles,
            "pIC50": pIC50,
            "active_class": active_class,
            "feat_a": feat_a,
            "feat_b": feat_b,
        }
        for ligand, smiles, pIC50, active_class, feat_a, feat_b in rows
    ]


class TestChemAnalyticsContract:
    def test_the_five_new_steps_are_registered_with_real_backends(self):
        expected = {
            "chem.similarity": "pharmaml.chem.similarity.similarity_scan",
            "chem.scaffold_network": (
                "pharmaml.ml.scaffold_network.build_scaffold_network"
            ),
            "chem.sar": (
                "pharmaml.ml.sar.matched_pairs, activity_cliffs, mmp_deltas"
            ),
            "ml.mpo": "pharmaml.ml.mpo.score_mpo",
            "ml.active_learning": (
                "pharmaml.ml.active_learning.ActiveLearningLoop.query"
            ),
        }
        for step_id, backend in expected.items():
            assert step_id in STEP_REGISTRY
            assert STEP_REGISTRY[step_id].backend == backend
            assert step_id in STEP_RUNNERS
            assert STEP_REGISTRY[step_id].notes.strip()
        assert set(STEP_RUNNERS) == set(STEP_REGISTRY)

    def test_the_five_report_kinds_are_in_the_closed_vocabulary(self):
        assert {
            "similarity_report", "scaffold_report", "sar_report",
            "mpo_report", "active_learning_report",
        } <= set(PORT_KINDS)
        for step in STEP_REGISTRY.values():
            for port in (*step.inputs, *step.outputs):
                assert port.kind in PORT_KINDS, (step.step_id, port.name)

    def test_template_is_registered_and_validates_clean(self):
        assert EXPECTED_TEMPLATE in TEMPLATE_REGISTRY
        spec = TEMPLATE_REGISTRY[EXPECTED_TEMPLATE]
        assert spec.validate() == []
        assert len(spec.nodes) == 8
        assert spec.metadata["edge_contracts"]

    def test_edge_contracts_match_the_declared_typed_wiring(self):
        spec = TEMPLATE_REGISTRY[EXPECTED_TEMPLATE]
        edges = spec.metadata["edge_contracts"]
        by_pair = {
            (e["from"], e["from_port"], e["to"], e["to_port"]): e["kind"]
            for e in edges
        }
        for node in (
            "similarity", "scaffold_network", "sar", "mpo", "active_learning",
        ):
            assert by_pair[
                ("standardize", "dataset", node, "dataset")
            ] == "dataframe"
        assert by_pair[
            ("similarity", "similarity_report", "report", "similarity_report")
        ] == "similarity_report"
        assert by_pair[
            ("scaffold_network", "scaffold_report", "report", "scaffold_report")
        ] == "scaffold_report"
        assert by_pair[
            ("sar", "sar_report", "report", "sar_report")
        ] == "sar_report"
        assert by_pair[
            ("mpo", "mpo_report", "report", "mpo_report")
        ] == "mpo_report"
        assert by_pair[
            ("active_learning", "active_learning_report", "report",
             "active_learning_report")
        ] == "active_learning_report"
        for edge in edges:
            assert edge["kind"] in PORT_KINDS
            assert edge["from_step"] in STEP_REGISTRY
            assert edge["to_step"] in STEP_REGISTRY


class TestChemAnalyticsExecution:
    def test_template_runs_end_to_end_with_pdf_and_inspector_tables(self):
        spec = TEMPLATE_REGISTRY[EXPECTED_TEMPLATE]
        run = execute(
            spec, initial_inputs={"records": _records()}, seed=7
        )
        assert run.state == "COMPLETED", [n.error for n in run.nodes]
        assert len(run.nodes) == 8
        assert run.counts()["COMPLETED"] == 8
        by_id = {n.node_id: n for n in run.nodes}

        assert by_id["similarity"].artifacts[0].kind == "similarity_report"
        assert by_id["scaffold_network"].artifacts[0].kind == "scaffold_report"
        assert by_id["sar"].artifacts[0].kind == "sar_report"
        assert by_id["mpo"].artifacts[0].kind == "mpo_report"
        assert (
            by_id["active_learning"].artifacts[0].kind
            == "active_learning_report"
        )

        similarity = by_id["similarity"].artifacts[0].summary
        assert similarity["counts"]["n_target"] == 10
        assert similarity["counts"]["n_pairs"] >= 1

        scaffold = by_id["scaffold_network"].artifacts[0].summary
        assert scaffold["n_valid"] == 10
        assert scaffold["n_murcko_nodes"] >= 1

        sar = by_id["sar"].artifacts[0].summary
        assert sar["n_pairs"] >= 1
        assert sar["n_cliffs"] >= 1

        mpo = by_id["mpo"].artifacts[0].summary
        assert mpo["n_rows"] == 10
        assert mpo["n_feasible"] >= 1

        al = by_id["active_learning"].artifacts[0].summary
        assert al["n_candidates"] >= 1
        assert al["strategy"] == "uncertainty"

        report_artifact = by_id["report"].artifacts[0]
        assert report_artifact.kind == "report"
        assert len(report_artifact.summary["sha256"]) == 64
        assert report_artifact.summary["bytes"] > 1000
        lineage = set(report_artifact.lineage)
        for expected in (
            ("similarity", "similarity_report"),
            ("scaffold_network", "scaffold_report"),
            ("sar", "sar_report"),
            ("mpo", "mpo_report"),
            ("active_learning", "active_learning_report"),
            ("standardize", "dataset"),
        ):
            assert expected in lineage

        inspection = inspect_run(run)
        tables = inspection["tables"]
        assert "similarity_report" in tables["similarity"]
        assert "scaffold_report" in tables["scaffold_network"]
        assert "sar_report" in tables["sar"]
        assert "mpo_report" in tables["mpo"]
        assert "active_learning_report" in tables["active_learning"]
        step_ids = {row["step_id"] for row in inspection["step_provenance"]}
        assert {
            "chem.similarity", "chem.scaffold_network", "chem.sar",
            "ml.mpo", "ml.active_learning", "report.generate",
        } <= step_ids
        json.dumps(inspection)

    def test_template_records_node_failure_verbatim(self):
        spec = copy.deepcopy(TEMPLATE_REGISTRY[EXPECTED_TEMPLATE])
        spec.nodes["sar"].params["activity_column"] = "missing_activity"
        run = execute(
            spec, initial_inputs={"records": _records()}, seed=7
        )
        assert run.state == "PARTIAL"
        by_id = {n.node_id: n for n in run.nodes}
        assert by_id["similarity"].state == "COMPLETED"
        failed = by_id["sar"]
        assert failed.state == "FAILED"
        assert "missing_activity" in failed.error
        assert by_id["report"].state == "SKIPPED"

    def test_template_requires_the_handoff_columns(self):
        spec = TEMPLATE_REGISTRY[EXPECTED_TEMPLATE]
        rows = [
            {"ligand": "L01", "smiles": "c1ccccc1O", "pIC50": 5.0,
             "active_class": 0, "feat_a": 0.1, "feat_b": 1.2}
        ]
        run = execute(spec, initial_inputs={"records": rows}, seed=7)
        assert run.state == "PARTIAL"
        by_id = {n.node_id: n for n in run.nodes}
        # the single labeled row cannot supply a two-class classifier
        assert by_id["active_learning"].state == "FAILED"
        assert by_id["similarity"].state == "COMPLETED"
        assert by_id["report"].state == "SKIPPED"

    def test_mpo_rejects_a_malformed_constraint_payload(self):
        spec = copy.deepcopy(TEMPLATE_REGISTRY[EXPECTED_TEMPLATE])
        spec.nodes["mpo"].params["constraints"] = "not-json"
        run = execute(spec, initial_inputs={"records": _records()}, seed=7)
        by_id = {n.node_id: n for n in run.nodes}
        assert by_id["mpo"].state == "FAILED"
        assert "constraints" in by_id["mpo"].error
