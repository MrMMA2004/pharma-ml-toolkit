"""part34 Phase 5 — typed cross-domain workflow contracts, the Result
Inspector, and the compatibility-gated workflow-run comparison.

Pins (fresh, no mocks — the real engine + real backends):
* the ADMET scorecard step + the admet-triage template execute over
  the real ``pharmaml.ml.admet.summarize_molecule`` backend;
* artifact records carry the edge provenance §5.2 asks for (step_id,
  run_id, schema_version, bounded JSON-safe summary);
* ``inspect_run`` returns producer / inputs / tables / limitations;
* ``compare_runs`` compares same-spec runs arithmetically and refuses
  heterogeneous specs/workflows with the dimension named.
"""

from __future__ import annotations

import json
import random

import pytest

from pharmaml.workflow.contracts import PORT_KINDS, STEP_REGISTRY
from pharmaml.workflow.engine import (
    ARTIFACT_SCHEMA,
    STEP_RUNNERS,
    WorkflowComparisonError,
    WorkflowSpec,
    compare_runs,
    execute,
    inspect_run,
)
from pharmaml.workflow.templates import TEMPLATE_REGISTRY

SYNTHETIC_SMILES = [
    "CC(=O)Oc1ccccc1C(=O)O", "CC(=O)Nc1ccc(O)cc1",
    "CN1C=NC2=C1C(=O)N(C)C(=O)N2C", "CC(C)NCC(O)COc1ccccc1CC",
    "OC(=O)CC(O)(CC(=O)O)C(O)(CC(=O)O)CC(=O)O",
    "C1=CC=C(C=C1)C(=O)NC2=CC=CC=C2",
    "CCN(CC)C(=O)C1CN(C)C2=C1C=CC=C2",
    "COc1ccc2nc(S(=O)(=O)N)[nH]c2c1", "CC1(C)SC(C(S1)C(=O)O)N",
    "OC(=O)C1=CC=CC=C1O", "CCO", "CCCCO", "CCCO", "CCCOCCO",
    "c1ccc(O)cc1", "CC(C)(C)O", "COC(C)(C)C", "CC(C)O",
    "CCOCCO", "OC(=O)CCO", "NC(=O)c1ccccc1", "OCCN",
    "CC(N)CO", "COC(=O)c1ccccc1", "CC(C)N", "OCc1ccccc1",
    "CCOC(=O)c1ccccc1", "NCc1ccccc1", "CC(O)CO", "CCOc1ccccc1",
]


def _records(seed: int = 42, n: int = 30) -> list[dict]:
    rng = random.Random(seed)
    return [
        {"smiles": SYNTHETIC_SMILES[i], "pIC50": round(rng.uniform(3, 9), 3)}
        for i in range(n)
    ]


class TestAdmetStepAndTemplate:
    def test_admet_step_is_registered_with_the_real_backend(self) -> None:
        step = STEP_REGISTRY["admet.scorecard"]
        assert step.backend == "pharmaml.ml.admet.summarize_molecule"
        assert "admet_report" in PORT_KINDS
        for port in (*step.inputs, *step.outputs):
            assert port.kind in PORT_KINDS
        assert set(STEP_RUNNERS) == set(STEP_REGISTRY)
        assert len(STEP_REGISTRY) == 24  # r768: +2 docking.score, md.timeseries; Phase 5: +1 pkpd.nca, +1 pkpd.scenario; Phase 4 follow-up: +5 chem/ml analytics steps; item 2: +4 real engine steps

    def test_admet_triage_template_validates_and_runs_over_real_backends(self) -> None:
        spec = TEMPLATE_REGISTRY["admet-triage"]
        assert spec.validate() == []
        assert len(spec.nodes) == 9
        assert "leakage_note" in spec.metadata
        assert "admet_note" in spec.metadata
        run = execute(spec, initial_inputs={"records": _records()}, seed=42)
        assert run.state == "COMPLETED", [n.error for n in run.nodes]
        assert run.counts()["COMPLETED"] == 9
        by_id = {n.node_id: n for n in run.nodes}
        admet = by_id["admet"].artifacts[0]
        assert admet.kind == "admet_report"
        assert admet.schema_version == ARTIFACT_SCHEMA
        assert admet.run_id == run.run_id
        assert admet.step_id == "admet.scorecard"
        summary = admet.summary
        assert summary["n_molecules"] == 30
        assert summary["n_valid"] == 30
        assert summary["n_invalid"] == 0
        assert summary["provenance"]["shipped_ensembles"] == 0
        report = by_id["report"].artifacts[0]
        assert set(report.summary) == {"sha256", "bytes"}
        # the report wires both the evaluation metrics and the scorecard
        lineage = set(report.lineage)
        assert ("evaluate", "metrics") in lineage
        assert ("admet", "admet_report") in lineage

    def test_admet_runner_counts_invalid_smiles_never_silently(self) -> None:
        import pandas as pd

        frame = pd.DataFrame({
            "smiles": ["CCO", "not-a-smile", "c1ccccc1"],
        })
        out = STEP_RUNNERS["admet.scorecard"]({"dataset": frame}, {})[
            "admet_report"
        ]
        assert out["n_molecules"] == 3
        assert out["n_valid"] == 2
        assert out["n_invalid"] == 1
        assert out["invalid_rows"][0]["row"] == 1

    def test_guided_qsar_still_completes_ten_nodes(self) -> None:
        run = execute(
            TEMPLATE_REGISTRY["guided-qsar"],
            initial_inputs={"records": _records(seed=7)},
            seed=7,
        )
        assert run.state == "COMPLETED", [n.error for n in run.nodes]
        assert run.counts()["COMPLETED"] == 10


class TestArtifactProvenance:
    def test_artifact_records_carry_schema_run_step_and_json_safe_summary(self) -> None:
        run = execute(
            TEMPLATE_REGISTRY["minimal-regression"],
            initial_inputs={"records": _records()},
            seed=42,
        )
        view = run.public()
        json.dumps(view)  # the whole record stays JSON-safe
        artifacts = [a for n in view["nodes"] for a in n["artifacts"]]
        assert artifacts
        for artifact in artifacts:
            assert artifact["schema_version"] == ARTIFACT_SCHEMA
            assert artifact["run_id"] == run.run_id
            assert artifact["step_id"]
            assert isinstance(artifact["summary"], dict)
        evaluate = next(n for n in view["nodes"] if n["node_id"] == "evaluate")
        metrics = evaluate["artifacts"][0]["summary"]["values"]
        assert "r2" in metrics and "rmse" in metrics
        # node params are recorded on the result
        assert evaluate["params"]["task"] == "regression"
        # the initial input summary never copies the raw rows
        assert view["inputs_summary"]["records"]["rows"] == 30
        assert view["inputs_summary"]["records"]["columns"] == ["pIC50", "smiles"]
        assert "CC(=O)Oc1ccccc1C(=O)O" not in json.dumps(view)


class TestResultInspector:
    def test_inspect_run_returns_producer_tables_and_limitations(self) -> None:
        run = execute(
            TEMPLATE_REGISTRY["admet-triage"],
            initial_inputs={"records": _records()},
            seed=42,
        )
        inspector = inspect_run(run)
        assert inspector["schema"] == "pharmaml-workflow-inspect/1"
        assert inspector["producer"]["run_id"] == run.run_id
        assert inspector["producer"]["workflow_name"] == "admet-triage"
        assert inspector["producer"]["state"] == "COMPLETED"
        assert inspector["inputs"]["records"]["rows"] == 30
        assert "admet" in inspector["tables"]
        assert "evaluate" in inspector["tables"]
        assert "report" in inspector["tables"]
        limit_text = "\n".join(inspector["limitations"])
        assert "chemprop ensembles are NOT shipped" in limit_text
        assert "determinism:" in limit_text
        backends = {row["step_id"]: row["backend"] for row in inspector["step_provenance"]}
        assert backends["admet.scorecard"] == "pharmaml.ml.admet.summarize_molecule"
        json.dumps(inspector)

    def test_inspect_run_names_failed_nodes_as_limitations(self) -> None:
        spec = WorkflowSpec.from_dict({
            "name": "broken",
            "nodes": [
                {"node_id": "import", "step_id": "dataset.import"},
                {"node_id": "train", "step_id": "ml.train"},
            ],
        })
        run = execute(spec, initial_inputs={"records": _records()}, seed=1)
        assert run.state != "COMPLETED"
        inspector = inspect_run(run)
        joined = "\n".join(inspector["limitations"])
        assert "failed" in joined or "skipped" in joined


class TestWorkflowComparison:
    def test_same_spec_runs_compare_with_arithmetic_facts_only(self) -> None:
        runs = [
            execute(
                TEMPLATE_REGISTRY["minimal-regression"],
                initial_inputs={"records": _records(seed=s)},
                seed=s,
            )
            for s in (1, 2)
        ]
        comparison = compare_runs(runs)
        assert comparison["schema"] == "pharmaml-workflow-compare/1"
        assert comparison["compatible"] is True
        assert comparison["workflow_name"] == "minimal-regression"
        assert len(comparison["runs"]) == 2
        assert [m["metric"] for m in comparison["metrics"]]
        by_metric = {m["metric"]: m for m in comparison["metrics"]}
        r2 = by_metric["r2"]
        assert r2["direction"] == "higher"
        assert r2["best_run_id"] in {r.run_id for r in runs}
        assert r2["deltas_vs_first"] is not None
        assert "no scientific conclusion" in comparison["notice"]
        json.dumps(comparison)

    def test_different_spec_digest_is_refused_with_the_dimension_named(self) -> None:
        base = TEMPLATE_REGISTRY["minimal-regression"]
        other = WorkflowSpec.from_dict(base.to_dict())
        other.nodes["train"].params["model"] = "ridge"
        runs = [
            execute(base, initial_inputs={"records": _records()}, seed=1),
            execute(other, initial_inputs={"records": _records()}, seed=1),
        ]
        with pytest.raises(WorkflowComparisonError) as caught:
            compare_runs(runs)
        assert "spec digest" in caught.value.reason

    def test_different_workflows_are_refused(self) -> None:
        runs = [
            execute(
                TEMPLATE_REGISTRY["minimal-regression"],
                initial_inputs={"records": _records()},
                seed=1,
            ),
            execute(
                TEMPLATE_REGISTRY["guided-qsar"],
                initial_inputs={"records": _records()},
                seed=1,
            ),
        ]
        with pytest.raises(WorkflowComparisonError) as caught:
            compare_runs(runs)
        assert "different workflows" in caught.value.reason
