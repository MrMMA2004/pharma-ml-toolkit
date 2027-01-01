"""Golden scientific regression corpus.

Pinned numeric outputs of the real workflow engines (ODE, NLME, MD
read, Vina output parsing) over fixed synthetic inputs.  A refactor
that silently changes a scientific number fails here before it can
ride a release.  Refresh the JSON only with a reviewed engine change.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import pandas as pd
import pytest

from pharmaml.docking.parsing import parse_vina_output
from pharmaml.md.readers import mdanalysis_available
from pharmaml.workflow.runners import (
    _run_md_trajectory,
    _run_pkpd_nlme,
    _run_pkpd_ode,
)

GOLDEN = json.loads(
    (Path(__file__).parent / "fixtures" / "golden_science.json").read_text(
        encoding="utf-8"
    )
)


def _md_pdb(tmp_path) -> str:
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


def test_golden_ode_iv_numbers():
    expected = GOLDEN["ode_iv"]
    report = _run_pkpd_ode({}, dict(expected["params"]))["ode_report"]
    assert report["n_points"] == expected["n_points"]
    assert report["n_steps"] == expected["n_steps"]
    assert report["c_max"] == pytest.approx(expected["c_max"], abs=1e-9)
    assert report["t_max"] == pytest.approx(expected["t_max"], abs=1e-9)
    assert report["auc"] == pytest.approx(expected["auc"], abs=1e-6)
    assert report["trough"] == pytest.approx(expected["trough"], abs=1e-6)


def test_golden_nlme_numbers():
    expected = GOLDEN["nlme_iv"]
    rows = [
        {
            "subject": subject,
            "time": time,
            "conc": round(
                (1.0 + (0.1 if subject == "S2" else 0.0)) * (0.9**time), 6
            ),
        }
        for subject in ("S1", "S2", "S3")
        for time in (0.5, 1.0, 2.0, 4.0, 8.0)
    ]
    report = _run_pkpd_nlme(
        {"dataset": pd.DataFrame(rows)}, dict(expected["params"])
    )["nlme_report"]
    assert report["estimates"]["cl"] == pytest.approx(
        expected["cl"], rel=1e-4
    )
    assert report["objf"] == pytest.approx(expected["objf"], abs=1e-3)
    assert report["aic"] == pytest.approx(expected["aic"], abs=1e-3)
    assert report["bic"] == pytest.approx(expected["bic"], abs=1e-3)


@pytest.mark.skipif(not mdanalysis_available(), reason="MDAnalysis absent")
def test_golden_md_read_numbers(tmp_path):
    expected = GOLDEN["md_mini_pdb"]
    report = _run_md_trajectory(
        {}, {"topology_path": _md_pdb(tmp_path), "max_frames": 100}
    )["md_report"]
    assert report["n_frames"] == expected["n_frames"]
    series = {entry["name"]: entry for entry in report["groups"][0]["series"]}
    assert series["rg"]["final"] == pytest.approx(
        expected["rg_final"], rel=1e-9
    )
    assert series["rmsd"]["final"] == pytest.approx(
        expected["rmsd_final"], abs=1e-9
    )
    assert math.isfinite(series["rg"]["mean"])


def test_golden_vina_parse_numbers(tmp_path):
    expected = GOLDEN["vina_parse"]
    text = tmp_path / "poses.pdbqt"
    text.write_text(
        "REMARK VINA RESULT:    -7.5      0.000      0.000\n"
        "REMARK VINA RESULT:    -6.2      1.234      2.345\n"
        "END\n"
    )
    poses = parse_vina_output(text)
    assert [round(p.affinity, 3) for p in poses] == expected["affinities"]
    assert [round(p.rmsd_lb, 3) for p in poses] == expected["rmsd_lb"]
    assert [round(p.rmsd_ub, 3) for p in poses] == expected["rmsd_ub"]
