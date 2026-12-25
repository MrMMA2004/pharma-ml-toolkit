"""part34 Phase 5 close-out — the roadmap capabilities that were still
missing after the r764/r765 lanes (docs/QA/PART34_PHASE5_WORKFLOWS.md §3).

Pins, against the real backends (no mocks):
* scaffold networks (``ml.scaffold_network``) — the two-tier Murcko /
  generic graph with honest invalid-row and acyclic accounting;
* exposure-response (``pharma.exposure_response``) — the Emax family
  fitted through the toolkit's own PD forward models;
* the ``docking.score`` and ``md.timeseries`` workflow steps and the
  ``docking-md`` template, end to end over the real docking scoring
  and MD study backends.
"""

from __future__ import annotations

import copy
import json

import numpy as np
import pandas as pd
import pytest

from pharmaml.exceptions import DataValidationError
from pharmaml.ml.scaffold_network import (
    ScaffoldNetwork,
    build_scaffold_network,
    scaffold_network_summary,
)
from pharmaml.pharma.exposure_response import (
    EXPOSURE_RESPONSE_MODELS,
    ExposureResponseFit,
    fit_exposure_response,
    predict_exposure_response,
)
from pharmaml.pharma.pd import (
    emax_effect,
    inhibitory_emax_effect,
    sigmoid_emax_effect,
)
from pharmaml.workflow.contracts import PORT_KINDS, STEP_REGISTRY
from pharmaml.workflow.engine import STEP_RUNNERS, execute, inspect_run
from pharmaml.workflow.templates import TEMPLATE_REGISTRY

# --------------------------------------------------------------- scaffold --


class TestScaffoldNetwork:
    def test_two_tiers_and_honest_accounting(self):
        net = build_scaffold_network(
            ["c1ccccc1O", "c1ccccc1N", "CCO", "not-a-smiles", "", 7]
        )
        assert isinstance(net, ScaffoldNetwork)
        assert net.n_input == 6
        assert net.n_valid == 3
        assert net.n_acyclic == 1
        assert net.n_invalid == 3
        nodes = {(n.node_id, n.tier): n.n_molecules for n in net.nodes}
        assert nodes == {
            ("C1CCCCC1", "generic"): 2,
            ("c1ccccc1", "murcko"): 2,
        }
        assert [
            (e.parent, e.child, e.n_molecules) for e in net.edges
        ] == [("C1CCCCC1", "c1ccccc1", 2)]
        assert [row["row"] for row in net.invalid_rows] == [3, 4, 5]
        assert [row["reason"] for row in net.invalid_rows] == [
            "unparsable SMILES",
            "empty SMILES",
            "not a string",
        ]

    def test_distinct_exact_scaffolds_share_the_generic_parent(self):
        net = build_scaffold_network(["c1ccccc1O", "c1ccncc1"])
        murcko = {
            n.node_id: n.n_molecules
            for n in net.nodes if n.tier == "murcko"
        }
        assert murcko == {"c1ccccc1": 1, "c1ccncc1": 1}
        generic = {
            n.node_id: n.n_molecules
            for n in net.nodes if n.tier == "generic"
        }
        assert generic == {"C1CCCCC1": 2}
        assert net.n_acyclic == 0
        assert len(net.edges) == 2
        assert len(net.nodes) == 3

    def test_summary_is_json_safe_and_input_is_validated(self):
        net = build_scaffold_network(["c1ccccc1O", "c1ccccc1N"])
        summary = scaffold_network_summary(net)
        assert summary["schema"] == "pharmaml-scaffold-network/1"
        assert summary["n_murcko_nodes"] == 1
        assert summary["n_generic_nodes"] == 1
        assert summary["top_scaffolds"][0]["node_id"] == "C1CCCCC1"
        json.dumps(summary)

        empty = build_scaffold_network([])
        assert empty.nodes == () and empty.edges == ()
        assert empty.n_input == 0 and empty.n_invalid == 0

        with pytest.raises(DataValidationError):
            build_scaffold_network("c1ccccc1")
        with pytest.raises(DataValidationError):
            scaffold_network_summary({"nodes": []})

    def test_lazy_package_exports(self):
        from pharmaml.ml import (
            ScaffoldEdge,
            ScaffoldNode,
        )
        from pharmaml.ml import (
            ScaffoldNetwork as ExportedNetwork,
        )
        from pharmaml.ml import (
            build_scaffold_network as exported_build,
        )
        from pharmaml.ml import (
            scaffold_network_summary as exported_summary,
        )

        assert ExportedNetwork is ScaffoldNetwork
        assert exported_build is build_scaffold_network
        assert exported_summary is scaffold_network_summary
        assert ScaffoldNode and ScaffoldEdge


# ------------------------------------------------------ exposure-response --


class TestExposureResponse:
    def test_emax_fit_recovers_parameters_from_exact_data(self):
        conc = np.array([0.0, 0.5, 1.0, 3.0, 10.0, 30.0, 100.0])
        effect = np.array(emax_effect(conc, 10.0, 20.0, 5.0))
        fit = fit_exposure_response(conc, effect, model="emax")
        assert isinstance(fit, ExposureResponseFit)
        assert fit.converged and fit.model == "emax"
        assert fit.n == 7 and fit.hill is None
        assert fit.e0 == pytest.approx(10.0, abs=1e-3)
        assert fit.emax == pytest.approx(20.0, abs=1e-3)
        assert fit.ec50 == pytest.approx(5.0, abs=1e-3)
        assert fit.r2 == pytest.approx(1.0, abs=1e-6)
        assert fit.rmse < 1e-3
        assert predict_exposure_response(fit, conc) == pytest.approx(
            effect, abs=1e-2
        )

    def test_inhibitory_and_sigmoid_fits(self):
        conc = np.array([0.0, 0.5, 1.0, 3.0, 10.0, 30.0, 100.0])
        inhib = np.array(
            inhibitory_emax_effect(conc, 100.0, 40.0, 5.0, 1.0)
        )
        fit = fit_exposure_response(conc, inhib, model="inhibitory_emax")
        assert fit.converged and fit.hill is None
        assert fit.e0 == pytest.approx(100.0, abs=1e-2)
        assert fit.emax == pytest.approx(40.0, abs=1e-2)
        assert fit.ec50 == pytest.approx(5.0, abs=1e-2)
        assert fit.r2 == pytest.approx(1.0, abs=1e-6)

        sig = np.array(sigmoid_emax_effect(conc, 10.0, 20.0, 5.0, 2.0))
        free = fit_exposure_response(conc, sig, model="sigmoid_emax")
        assert free.converged and free.hill is not None
        assert free.hill == pytest.approx(2.0, abs=1e-2)
        assert free.ec50 == pytest.approx(5.0, abs=1e-2)
        assert free.r2 == pytest.approx(1.0, abs=1e-6)

        fixed = fit_exposure_response(
            conc, sig, model="sigmoid_emax", hill=2.0
        )
        assert fixed.hill == 2.0
        assert fixed.ec50 == pytest.approx(5.0, abs=1e-4)
        assert fixed.r2 == pytest.approx(1.0, abs=1e-6)

    def test_flat_effect_reports_undefined_r2_and_dict_is_json_safe(self):
        conc = np.array([0.0, 1.0, 3.0, 10.0])
        flat = np.array([5.0, 5.0, 5.0, 5.0])
        fit = fit_exposure_response(conc, flat, model="emax")
        assert fit.r2 is None
        payload = fit.to_dict()
        assert payload["schema"] == "pharmaml-exposure-response/1"
        assert payload["r2"] is None
        assert payload["model"] in EXPOSURE_RESPONSE_MODELS
        json.dumps(payload)

    def test_validation_errors_are_verbatim(self):
        good_x = [0.0, 1.0, 2.0, 3.0]
        good_y = [1.0, 2.0, 3.0, 4.0]
        with pytest.raises(
            DataValidationError, match="at least 4 observations"
        ):
            fit_exposure_response([0.0, 1.0], [1.0, 2.0])
        with pytest.raises(DataValidationError, match="lengths differ"):
            fit_exposure_response(good_x, [1.0, 2.0])
        with pytest.raises(DataValidationError, match="non-negative"):
            fit_exposure_response([-1.0, 1.0, 2.0, 3.0], good_y)
        with pytest.raises(DataValidationError, match="finite"):
            fit_exposure_response(
                [0.0, 1.0, 2.0, float("nan")], good_y
            )
        with pytest.raises(
            DataValidationError, match="unknown exposure-response model"
        ):
            fit_exposure_response(good_x, good_y, model="logistic")
        with pytest.raises(
            DataValidationError, match="two distinct positive values"
        ):
            fit_exposure_response([0.0, 0.0, 5.0, 5.0], good_y)
        with pytest.raises(DataValidationError, match="hill only applies"):
            fit_exposure_response(good_x, good_y, model="emax", hill=2.0)
        fit = fit_exposure_response(
            np.array([0.0, 1.0, 3.0, 10.0]),
            np.array([1.0, 2.0, 2.5, 2.9]),
        )
        with pytest.raises(DataValidationError, match="ExposureResponseFit"):
            predict_exposure_response({"model": "emax"}, 1.0)
        assert predict_exposure_response(fit, [0.0, 10.0]).shape == (2,)

    def test_package_exports(self):
        from pharmaml.pharma import (
            ExposureResponseFit as ExportedFit,
        )
        from pharmaml.pharma import (
            fit_exposure_response as exported_fit,
        )
        from pharmaml.pharma import (
            predict_exposure_response as exported_predict,
        )

        assert ExportedFit is ExposureResponseFit
        assert exported_fit is fit_exposure_response
        assert exported_predict is predict_exposure_response


# ------------------------------------------------------------- workflow --


def _handoff_records():
    """Per-frame MD rows joined with each ligand's docking columns (the
    docking-md handoff contract): L01/L02 four frames each, plus the
    generic import columns (smiles, numeric pIC50)."""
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
            })
    return rows


class TestDockingMdWorkflow:
    def test_registries_carry_the_two_new_steps_and_template(self):
        assert len(STEP_REGISTRY) == 13
        assert len(PORT_KINDS) == 11
        assert {"docking_report", "md_report"} <= set(PORT_KINDS)
        assert set(STEP_RUNNERS) == set(STEP_REGISTRY)
        assert STEP_REGISTRY["docking.score"].backend.startswith(
            "pharmaml.docking.scoring"
        )
        assert STEP_REGISTRY["md.timeseries"].backend == (
            "pharmaml.md.study.metric_correlations"
        )
        assert set(TEMPLATE_REGISTRY) == {
            "guided-qsar", "minimal-regression", "admet-triage",
            "docking-md",
        }
        report = STEP_REGISTRY["report.generate"]
        optional = {p.name for p in report.inputs if not p.required}
        assert optional == {
            "metrics", "ad_report", "shap_summary", "admet_report",
            "docking_report", "md_report",
        }
        for spec in TEMPLATE_REGISTRY.values():
            assert spec.validate() == []

    def test_template_runs_end_to_end_with_pdf_and_inspector_tables(self):
        spec = TEMPLATE_REGISTRY["docking-md"]
        assert len(spec.nodes) == 4
        run = execute(
            spec, initial_inputs={"records": _handoff_records()}, seed=7
        )
        assert run.state == "COMPLETED", [n.error for n in run.nodes]
        assert len(run.nodes) == 4
        assert run.counts()["COMPLETED"] == 4
        by_id = {n.node_id: n for n in run.nodes}

        docking_artifact = by_id["docking_score"].artifacts[0]
        assert docking_artifact.port == "docking_report"
        assert docking_artifact.kind == "docking_report"
        docking = docking_artifact.summary
        assert docking["n_rows"] == 8
        assert docking["n_ligands"] == 2
        assert docking["n_invalid"] == 0
        assert docking["n_duplicate_rows"] == 6
        assert docking["scalars"]["best_ligand_efficiency"] == (
            pytest.approx(0.4)
        )
        assert docking["top_ligands"][0]["ligand"] == "L02"
        assert docking["top_ligands"][0]["affinity_kcal_mol"] == -8.0

        md_artifact = by_id["md_timeseries"].artifacts[0]
        assert md_artifact.port == "md_report"
        md = md_artifact.summary
        assert md["n_groups_total"] == 2
        assert md["groups_analyzed"] == ["L01", "L02"]
        assert md["metrics"] == ["rmsd", "rg"]
        assert md["n_groups_with_correlations"] == 2
        assert md["backend"] == "pharmaml.md.study.metric_correlations"

        report_artifact = by_id["report"].artifacts[0]
        assert report_artifact.kind == "report"
        assert len(report_artifact.summary["sha256"]) == 64
        assert report_artifact.summary["bytes"] > 1000
        lineage = set(report_artifact.lineage)
        assert ("docking_score", "docking_report") in lineage
        assert ("md_timeseries", "md_report") in lineage

        inspection = inspect_run(run)
        assert inspection["schema"] == "pharmaml-workflow-inspect/1"
        assert inspection["producer"]["state"] == "COMPLETED"
        tables = inspection["tables"]
        assert tables["docking_score"]["docking_report"]["n_ligands"] == 2
        assert tables["md_timeseries"]["md_report"]["n_groups_total"] == 2
        assert "sha256" in tables["report"]["report"]
        step_ids = {row["step_id"] for row in inspection["step_provenance"]}
        assert {"docking.score", "md.timeseries", "report.generate"} <= step_ids
        json.dumps(inspection)

    def test_docking_md_template_records_node_failure_verbatim(self):
        spec = copy.deepcopy(TEMPLATE_REGISTRY["docking-md"])
        spec.nodes["md_timeseries"].params["time_column"] = "frame"
        run = execute(
            spec, initial_inputs={"records": _handoff_records()}, seed=7
        )
        assert run.state == "PARTIAL"
        by_id = {n.node_id: n for n in run.nodes}
        assert by_id["docking_score"].state == "COMPLETED"
        failed = by_id["md_timeseries"]
        assert failed.state == "FAILED"
        assert "missing time column" in failed.error
        assert "frame" in failed.error
        skipped = by_id["report"]
        assert skipped.state == "SKIPPED"
        assert skipped.skipped_reason
        inspection = inspect_run(run)
        limit_text = "\n".join(inspection["limitations"])
        assert "node md_timeseries failed" in limit_text
        assert "missing time column" in limit_text

    def test_docking_runner_counts_invalid_conflicting_and_duplicate_rows(self):
        frame = pd.DataFrame({
            "ligand": ["L1", "L2", "L3", "L4", "L1", "L1"],
            "best_lowest_energy": [-10.0, "bad", -8.0, -7.5, -10.0, -9.0],
            "num_heavy_atoms": [20, 20, 0, 15.5, 20, 20],
            "cluster_size": [10, 30, 20, 5, 12, 9],
        })
        out = STEP_RUNNERS["docking.score"](
            {"dataset": frame}, {}
        )["docking_report"]
        assert out["n_rows"] == 6
        assert out["n_ligands"] == 1
        assert out["n_duplicate_rows"] == 1
        assert out["n_invalid"] == 4
        reasons = [row["reason"] for row in out["invalid_rows"]]
        assert any("affinity is not a number" in r for r in reasons)
        assert any("positive whole number" in r for r in reasons)
        assert any("conflicting repeat" in r for r in reasons)
        top = out["top_ligands"][0]
        assert top["ligand"] == "L1"
        assert top["ligand_efficiency"] == pytest.approx(0.5)
        assert "consensus" not in top
        json.dumps(out)

        with pytest.raises(ValueError, match="no valid ligand rows"):
            STEP_RUNNERS["docking.score"](
                {"dataset": pd.DataFrame({
                    "ligand": ["L1"],
                    "best_lowest_energy": [float("nan")],
                    "num_heavy_atoms": [10],
                })},
                {},
            )
        with pytest.raises(ValueError, match="missing columns"):
            STEP_RUNNERS["docking.score"](
                {"dataset": frame[["ligand"]]}, {}
            )
        with pytest.raises(ValueError, match="cannot be an evidence column"):
            STEP_RUNNERS["docking.score"](
                {"dataset": frame}, {"evidence_columns": "ligand"}
            )

    def test_docking_runner_consensus_matches_the_scoring_contract(self):
        frame = pd.DataFrame({
            "ligand": ["L1", "L2", "L3"],
            "best_lowest_energy": [-10.0, -8.0, -6.0],
            "num_heavy_atoms": [20, 20, 20],
            "cluster_size": [10, 30, 20],
        })
        out = STEP_RUNNERS["docking.score"](
            {"dataset": frame},
            {"evidence_columns": "best_lowest_energy, cluster_size"},
        )["docking_report"]
        assert out["evidence_columns"] == [
            "best_lowest_energy", "cluster_size",
        ]
        consensus = {
            row["ligand"]: row["consensus"]
            for row in out["top_ligands"]
        }
        # the scoring backend's documented example: [0.5, 0.75, 0.25]
        assert consensus == {
            "L1": pytest.approx(0.5),
            "L2": pytest.approx(0.75),
            "L3": pytest.approx(0.25),
        }
        assert out["scalars"]["max_consensus"] == pytest.approx(0.75)
        assert out["scalars"]["mean_consensus"] == pytest.approx(0.5)

    def test_md_runner_constant_series_yield_null_correlation(self):
        frame = pd.DataFrame({
            "time": [0.0, 1.0, 2.0, 3.0],
            "rmsd": [0.1, 0.2, 0.3, 0.4],
            "rg": [11.0, 11.0, 11.0, 11.0],
        })
        out = STEP_RUNNERS["md.timeseries"](
            {"dataset": frame}, {}
        )["md_report"]
        assert out["n_groups_total"] == 1
        assert out["groups_analyzed"] == ["all"]
        assert out["group_column"] is None
        group = out["groups"][0]
        assert group["n_frames"] == 4
        corr = group["correlations"]
        assert corr["labels"] == ["rmsd", "rg"]
        assert corr["matrix"][0][0] == pytest.approx(1.0)
        assert corr["matrix"][0][1] is None
        assert corr["matrix"][1][1] is None
        rg_entry = next(s for s in group["series"] if s["name"] == "rg")
        assert rg_entry["std"] == 0.0
        assert rg_entry["final"] == 11.0
        json.dumps(out)

    def test_md_runner_validates_time_and_metric_columns(self):
        frame = pd.DataFrame({
            "time": [0.0, 1.0, 2.0],
            "rmsd": [0.1, 0.2, 0.3],
            "ligand": ["A", "A", "B"],
        })
        out = STEP_RUNNERS["md.timeseries"](
            {"dataset": frame}, {}
        )["md_report"]
        assert out["groups_analyzed"] == ["A", "B"]
        assert out["n_groups_total"] == 2
        assert out["groups_truncated"] is False
        single = next(g for g in out["groups"] if g["group"] == "B")
        assert single["correlations"] is None
        assert "fewer than two metrics" in single["correlation_note"]

        with pytest.raises(ValueError, match="missing time column"):
            STEP_RUNNERS["md.timeseries"](
                {"dataset": frame}, {"time_column": "frame"}
            )
        with pytest.raises(ValueError, match="no numeric metric column"):
            STEP_RUNNERS["md.timeseries"](
                {"dataset": pd.DataFrame({
                    "time": [0.0, 1.0], "label": ["a", "b"],
                })},
                {},
            )
        with pytest.raises(ValueError, match="at least two frame rows"):
            STEP_RUNNERS["md.timeseries"](
                {"dataset": pd.DataFrame({"time": [0.0], "rmsd": [0.1]})},
                {},
            )
