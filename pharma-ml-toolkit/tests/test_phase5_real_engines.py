"""Part 35 follow-up item 2 — real engine steps closing the honest-scope
limits of the research pipeline.

Four steps over real engines: one Vina docking run (``docking.vina``),
one trajectory-file read (``md.trajectory``), one ODE simulation
(``pkpd.ode``) and one population NLME fit (``pkpd.nlme``).  Every
refusal is verbatim; no pose, trajectory or estimate is fabricated.
"""

from __future__ import annotations

import copy
import os
import stat

import pandas as pd
import pytest

from pharmaml.md.readers import mdanalysis_available
from pharmaml.workflow.contracts import PORT_KINDS, STEP_REGISTRY
from pharmaml.workflow.engine import NodeSpec, WorkflowSpec, execute, inspect_run
from pharmaml.workflow.runners import STEP_RUNNERS
from pharmaml.workflow.templates import TEMPLATE_REGISTRY


def _one_node_spec(step_id: str, params: dict) -> WorkflowSpec:
    return WorkflowSpec(
        name=f"test-{step_id}",
        nodes={
            "run": NodeSpec(node_id="run", step_id=step_id, params=params)
        },
    )


def _pdbqt_atom(name: str) -> str:
    return (
        "ATOM      1  C   "
        f"{name} A   1       0.000   0.000   0.000  1.00  0.00     0.000 C\n"
    )


def _fake_vina(tmp_path) -> str:
    """An executable that writes a two-pose Vina output PDBQT.

    POSIX keeps the /bin/sh stub. Windows gets a .bat twin: a POSIX
    script is not a valid Win32 application (WinError 193), so the
    stub-executable probe must speak the host's launcher dialect. Both
    variants consume ``--out <path>`` from argv and emit the same two
    poses; the docking resolver accepts either (a non-PE file passes
    ``_pe_argv`` through as a plain argv head).
    """
    if os.name == "nt":
        script = tmp_path / "fake-vina.bat"
        script.write_text(
            "@echo off\r\n"
            "setlocal enabledelayedexpansion\r\n"
            'set "out="\r\n'
            'set "prev="\r\n'
            "for %%a in (%*) do (\r\n"
            '  if "!prev!"=="--out" set "out=%%a"\r\n'
            '  set "prev=%%a"\r\n'
            ")\r\n"
            '> "!out!" echo REMARK VINA RESULT:    -7.5      0.000      0.000\r\n'
            '>> "!out!" echo REMARK VINA RESULT:    -6.2      1.234      2.345\r\n'
            '>> "!out!" echo END\r\n'
            "exit /b 0\r\n",
            encoding="utf-8",
        )
        return str(script)
    script = tmp_path / "fake-vina"
    script.write_text(
        "#!/bin/sh\n"
        'out=""\n'
        'prev=""\n'
        'for a in "$@"; do\n'
        '  if [ "$prev" = "--out" ]; then out="$a"; fi\n'
        '  prev="$a"\n'
        "done\n"
        'cat > "$out" <<\'EOT\'\n'
        "REMARK VINA RESULT:    -7.5      0.000      0.000\n"
        "REMARK VINA RESULT:    -6.2      1.234      2.345\n"
        "END\n"
        "EOT\n"
        "exit 0\n"
    )
    script.chmod(script.stat().st_mode | stat.S_IEXEC)
    return str(script)


def _mini_pdb(tmp_path) -> str:
    """A tiny multi-model PDB (3 atoms, 4 models) for the MDAnalysis read."""
    path = tmp_path / "mini.pdb"
    models = []
    for i in range(4):
        models.append(
            f"MODEL        {i + 1}\n"
            "ATOM      1  CA  ALA A   1       0.000   0.000   0.000"
            "  1.00  0.00           C\n"
            "ATOM      2  CA  ALA A   1       1.500   0.000   0.000"
            "  1.00  0.00           C\n"
            "ATOM      3  CA  ALA A   1       3.000   0.000   0.000"
            "  1.00  0.00           C\n"
            "ENDMDL\n"
        )
    path.write_text("".join(models))
    return str(path)


def _nlme_records() -> list[dict]:
    rows = []
    for subject in ("S1", "S2", "S3"):
        offset = 0.1 if subject == "S2" else 0.0
        for time in (0.5, 1.0, 2.0, 4.0, 8.0):
            rows.append({
                "subject": subject,
                "time": time,
                "conc": round((1.0 + offset) * (0.9 ** time), 6),
            })
    return rows


class TestRealEngineContract:
    def test_four_new_steps_are_registered_with_real_backends(self):
        expected = {
            "docking.vina": (
                "pharmaml.docking.workflow.run_vina, "
                "pharmaml.docking.parsing.parse_vina_output"
            ),
            "md.trajectory": (
                "pharmaml.md.readers.load_trajectory, "
                "pharmaml.md.metrics.rmsd_trajectory, "
                "pharmaml.md.metrics.radius_of_gyration_trajectory"
            ),
            "pkpd.ode": "pharmaml.pkpd.ode.solve_ode",
            "pkpd.nlme": "pharmaml.pkpd.population.fit_nlme",
        }
        assert len(STEP_REGISTRY) == 24
        assert set(STEP_RUNNERS) == set(STEP_REGISTRY)
        for step_id, backend in expected.items():
            assert STEP_REGISTRY[step_id].backend == backend
            assert STEP_REGISTRY[step_id].notes.strip()

    def test_three_new_report_kinds_are_in_the_closed_vocabulary(self):
        assert len(PORT_KINDS) == 21
        assert {
            "vina_report", "ode_report", "nlme_report",
        } <= set(PORT_KINDS)
        for step in STEP_REGISTRY.values():
            for port in (*step.inputs, *step.outputs):
                assert port.kind in PORT_KINDS, (step.step_id, port.name)
        report = STEP_REGISTRY["report.generate"]
        optional = {p.name for p in report.inputs if not p.required}
        assert {"vina_report", "ode_report", "nlme_report"} <= optional

    def test_research_pipeline_now_carries_the_real_ode_and_nlme_nodes(self):
        spec = TEMPLATE_REGISTRY["research-pipeline"]
        assert spec.validate() == []
        assert len(spec.nodes) == 10
        assert spec.nodes["pkpd_ode"].step_id == "pkpd.ode"
        assert spec.nodes["pkpd_nlme"].step_id == "pkpd.nlme"
        assert "pkpd.ode" in spec.metadata["honest_scope"]
        assert "pkpd.nlme" in spec.metadata["honest_scope"]
        edges = spec.metadata["edge_contracts"]
        by_pair = {
            (e["from"], e["from_port"], e["to"], e["to_port"]): e["kind"]
            for e in edges
        }
        assert by_pair[
            ("pkpd_ode", "ode_report", "report", "ode_report")
        ] == "ode_report"
        assert by_pair[
            ("pkpd_nlme", "nlme_report", "report", "nlme_report")
        ] == "nlme_report"
        assert by_pair[
            ("standardize", "dataset", "pkpd_nlme", "dataset")
        ] == "dataframe"


class TestVinaStep:
    def test_real_runner_invocation_with_a_stub_executable(self, tmp_path):
        receptor = tmp_path / "receptor.pdbqt"
        ligand = tmp_path / "ligand.pdbqt"
        receptor.write_text(_pdbqt_atom("REC"))
        ligand.write_text(_pdbqt_atom("LIG"))
        out_path = tmp_path / "pose.pdbqt"
        executable = _fake_vina(tmp_path)
        spec = _one_node_spec("docking.vina", {
            "receptor": str(receptor),
            "ligand": str(ligand),
            "out_path": str(out_path),
            "vina_bin": executable,
            "center_x": 1.0, "center_y": 2.0, "center_z": 3.0,
            "size_x": 10.0, "size_y": 10.0, "size_z": 10.0,
        })
        run = execute(spec, seed=7)
        assert run.state == "COMPLETED", [n.error for n in run.nodes]
        artifact = run.nodes[0].artifacts[0]
        assert artifact.kind == "vina_report"
        summary = artifact.summary
        assert summary["n_poses"] == 2
        assert summary["best_affinity"] == pytest.approx(-7.5)
        assert summary["poses"][0]["mode"] == 1
        assert out_path.is_file()
        assert "REMARK VINA RESULT" in out_path.read_text()
        inspection = inspect_run(run)
        assert inspection["tables"]["run"]["vina_report"]["n_poses"] == 2

    def test_missing_vina_executable_fails_the_node_verbatim(self, tmp_path):
        receptor = tmp_path / "receptor.pdbqt"
        ligand = tmp_path / "ligand.pdbqt"
        receptor.write_text(_pdbqt_atom("REC"))
        ligand.write_text(_pdbqt_atom("LIG"))
        spec = _one_node_spec("docking.vina", {
            "receptor": str(receptor),
            "ligand": str(ligand),
            "out_path": str(tmp_path / "pose.pdbqt"),
            "vina_bin": "definitely-no-such-vina-binary",
        })
        run = execute(spec, seed=7)
        assert run.state == "FAILED"
        assert "DockingError" in run.nodes[0].error
        assert "definitely-no-such-vina-binary" in run.nodes[0].error
        assert not (tmp_path / "pose.pdbqt").exists()

    def test_missing_receptor_file_is_refused_before_any_engine(self, tmp_path):
        ligand = tmp_path / "ligand.pdbqt"
        ligand.write_text(_pdbqt_atom("LIG"))
        spec = _one_node_spec("docking.vina", {
            "receptor": str(tmp_path / "absent.pdbqt"),
            "ligand": str(ligand),
            "out_path": str(tmp_path / "pose.pdbqt"),
            "vina_bin": _fake_vina(tmp_path),
        })
        run = execute(spec, seed=7)
        assert run.state == "FAILED"
        assert "receptor preflight" in run.nodes[0].error
        assert "does not exist" in run.nodes[0].error

    def test_empty_paths_and_bad_box_are_refused(self, tmp_path):
        with pytest.raises(ValueError, match="receptor and ligand"):
            STEP_RUNNERS["docking.vina"]({}, {"receptor": "", "ligand": ""})
        receptor = tmp_path / "receptor.pdbqt"
        ligand = tmp_path / "ligand.pdbqt"
        receptor.write_text(_pdbqt_atom("REC"))
        ligand.write_text(_pdbqt_atom("LIG"))
        with pytest.raises(ValueError, match="sizes must be positive"):
            STEP_RUNNERS["docking.vina"](
                {},
                {
                    "receptor": str(receptor), "ligand": str(ligand),
                    "vina_bin": _fake_vina(tmp_path), "size_x": 0.0,
                },
            )


class TestMdTrajectoryStep:
    def test_real_trajectory_file_read_over_mdanalysis(self, tmp_path):
        if not mdanalysis_available():
            pytest.skip("MDAnalysis wheel is not installed here")
        pdb = _mini_pdb(tmp_path)
        spec = _one_node_spec(
            "md.trajectory", {"topology_path": pdb}
        )
        raw = STEP_RUNNERS["md.trajectory"](
            {}, {"topology_path": pdb}
        )["md_report"]
        assert raw["n_atoms"] == 3
        assert raw["n_frames"] == 4
        assert raw["n_rows"] == 4
        assert raw["metrics"] == ["rmsd", "rg"]
        assert raw["n_groups_total"] == 1
        group = raw["groups"][0]
        rmsd_series = group["series"][0]
        assert rmsd_series["name"] == "rmsd"
        assert rmsd_series["min"] == pytest.approx(0.0)
        assert rmsd_series["n_finite"] == 4
        assert group["correlations"] is not None

        run = execute(spec, seed=7)
        assert run.state == "COMPLETED", [n.error for n in run.nodes]
        artifact = run.nodes[0].artifacts[0]
        assert artifact.kind == "md_report"
        summary = artifact.summary
        assert summary["n_rows"] == 4
        assert summary["metrics"] == ["rmsd", "rg"]
        assert summary["n_groups_total"] == 1
        assert summary["groups_analyzed"] == ["all"]
        assert summary["n_groups_with_correlations"] == 1

    def test_missing_topology_file_fails_the_node_verbatim(self, tmp_path):
        spec = _one_node_spec(
            "md.trajectory",
            {"topology_path": str(tmp_path / "absent.pdb")},
        )
        run = execute(spec, seed=7)
        assert run.state == "FAILED"
        assert "topology file not found" in run.nodes[0].error

    def test_empty_topology_path_is_refused(self):
        with pytest.raises(ValueError, match="topology_path is required"):
            STEP_RUNNERS["md.trajectory"]({}, {})


class TestPkpdOdeStep:
    def test_iv_bolus_matches_the_analytic_one_compartment_curve(self):
        out = STEP_RUNNERS["pkpd.ode"](
            {},
            {
                "route": "iv", "cl": 3.0, "volume": 20.0,
                "dose": 20.0, "tau": 12.0, "n_doses": 1,
                "t_end": 4.0, "dt": 1.0,
            },
        )["ode_report"]
        assert out["schema"] == "pharmaml-workflow-ode/1"
        assert out["model"] == "one_compartment_iv"
        assert out["n_points"] == 5
        assert out["n_steps"] > 0
        assert out["c_max"] == pytest.approx(1.0)  # dose / volume at t=0
        assert out["t_max"] == pytest.approx(0.0)
        ke = 3.0 / 20.0
        assert out["series"][1]["conc"] == pytest.approx(
            1.0 * __import__("math").exp(-ke * 1.0), rel=1e-3
        )
        assert out["auc"] > 0.0
        assert out["trough"] == pytest.approx(out["series"][-1]["conc"])

    def test_oral_route_runs_and_reports_exposure(self):
        out = STEP_RUNNERS["pkpd.ode"]({}, {"route": "oral"})["ode_report"]
        assert out["model"] == "one_compartment_oral"
        assert out["n_points"] == 97
        assert out["c_max"] > 0.0
        assert out["t_max"] > 0.0  # absorption delays the peak
        assert out["n_steps"] > 0
        assert "ka" in out["parameters"]

    def test_refusals_are_verbatim(self):
        with pytest.raises(ValueError, match="route must be"):
            STEP_RUNNERS["pkpd.ode"]({}, {"route": "subcutaneous"})
        with pytest.raises(ValueError, match="lies after t_end"):
            STEP_RUNNERS["pkpd.ode"](
                {}, {"tau": 12.0, "n_doses": 6, "t_end": 48.0}
            )
        with pytest.raises(ValueError, match="cap is 2000"):
            STEP_RUNNERS["pkpd.ode"]({}, {"t_end": 500.0, "dt": 0.1})
        with pytest.raises(ValueError, match="must be positive"):
            STEP_RUNNERS["pkpd.ode"]({}, {"cl": 0.0})


class TestPkpdNlmeStep:
    def test_real_population_fit_over_the_supplied_table(self):
        frame = pd.DataFrame(_nlme_records())
        out = STEP_RUNNERS["pkpd.nlme"](
            {"dataset": frame},
            {
                "subject_column": "subject",
                "route": "iv",
                "dose": 20.0,
                "volume": 20.0,
                "error_model": "additive",
                "outer_maxiter": 120,
            },
        )["nlme_report"]
        assert out["schema"] == "pharmaml-workflow-nlme/1"
        assert out["n_subjects"] == 3
        assert out["n_obs"] == 15
        assert out["n_subjects_skipped"] == 0
        assert out["n_invalid_rows"] == 0
        assert set(out["estimates"]) == {"cl"}
        assert out["estimates"]["cl"] > 0.0
        assert out["objf"] == pytest.approx(out["objf"])  # finite
        assert out["aic"] == pytest.approx(out["aic"])
        assert out["bic"] >= out["aic"]
        assert len(out["omega_diag"]) == 1
        assert len(out["sigma"]) == 1

    def test_invalid_rows_are_counted_and_short_subjects_are_skipped(self):
        frame = pd.DataFrame(_nlme_records())
        frame.loc[0, "conc"] = None
        extra = pd.DataFrame([{"subject": "S9", "time": 1.0, "conc": 0.5}])
        frame = pd.concat([frame, extra], ignore_index=True)
        out = STEP_RUNNERS["pkpd.nlme"](
            {"dataset": frame},
            {
                "subject_column": "subject",
                "outer_maxiter": 40,
            },
        )["nlme_report"]
        assert out["n_invalid_rows"] == 1
        assert out["n_subjects_skipped"] == 1
        assert out["n_subjects"] == 3

    def test_missing_column_and_bad_options_are_refused(self):
        frame = pd.DataFrame([{"subject": "S1", "time": 1.0}])
        with pytest.raises(ValueError, match="missing concentration column"):
            STEP_RUNNERS["pkpd.nlme"](
                {"dataset": frame}, {"subject_column": "subject"}
            )
        good = pd.DataFrame(_nlme_records())
        with pytest.raises(ValueError, match="error_model must be"):
            STEP_RUNNERS["pkpd.nlme"](
                {"dataset": good},
                {"subject_column": "subject", "error_model": "weird"},
            )
        with pytest.raises(ValueError, match="theta0 value"):
            STEP_RUNNERS["pkpd.nlme"](
                {"dataset": good},
                {"subject_column": "subject", "theta0": "1.0,2.0"},
            )
        short = pd.DataFrame([{"subject": "S1", "time": 1.0, "conc": 1.0}])
        with pytest.raises(ValueError, match="at least two finite samples"):
            STEP_RUNNERS["pkpd.nlme"](
                {"dataset": short}, {"subject_column": "subject"}
            )


class TestResearchPipelineWithRealEngines:
    def test_pipeline_runs_real_ode_and_nlme_nodes_into_the_report(self):
        spec = copy.deepcopy(TEMPLATE_REGISTRY["research-pipeline"])
        rows = []
        for ligand, affinity, atoms in (("L01", -9.5, 25), ("L02", -8.0, 20)):
            for frame in range(4):
                rows.append({
                    "ligand": ligand, "smiles": "CCO", "pIC50": 5.0,
                    "best_lowest_energy": affinity,
                    "num_heavy_atoms": atoms,
                    "time": float(frame),
                    "rmsd": round(0.1 * (frame + 1), 4),
                    "rg": round(11.0 + 0.05 * frame, 4),
                    "conc": round(1.0 / (frame + 1), 4),
                    "scenario": f"{ligand}-regimen",
                    "dose": 100.0, "tau": 12.0, "n_doses": 3,
                })
        run = execute(spec, initial_inputs={"records": rows}, seed=7)
        assert run.state == "COMPLETED", [n.error for n in run.nodes]
        assert len(run.nodes) == 10
        by_id = {n.node_id: n for n in run.nodes}
        ode = by_id["pkpd_ode"].artifacts[0]
        assert ode.kind == "ode_report"
        assert ode.summary["n_steps"] > 0
        assert ode.summary["c_max"] > 0.0
        nlme = by_id["pkpd_nlme"].artifacts[0]
        assert nlme.kind == "nlme_report"
        assert nlme.summary["n_subjects"] == 2
        assert nlme.summary["objf"] == pytest.approx(nlme.summary["objf"])
        lineage = set(by_id["report"].artifacts[0].lineage)
        assert ("pkpd_ode", "ode_report") in lineage
        assert ("pkpd_nlme", "nlme_report") in lineage
        inspection = inspect_run(run)
        assert "ode_report" in inspection["tables"]["pkpd_ode"]
        assert "nlme_report" in inspection["tables"]["pkpd_nlme"]
        step_ids = {row["step_id"] for row in inspection["step_provenance"]}
        assert {"pkpd.ode", "pkpd.nlme"} <= step_ids
