"""A zero exit without a new Vina output must not be reported as docking."""
import subprocess
from pathlib import Path

import pytest

from pharmaml.docking import workflow
from pharmaml.exceptions import DataValidationError


@pytest.fixture
def fake_engine(monkeypatch):
    monkeypatch.setattr(workflow, "engine_argv", lambda *a, **kw: ["fake-vina"])


#: part33 Phase 2.2 — the genuine PDBQT pair (run_vina's new pre-launch
#: preflight refuses string-only input paths: a path that is not a real
#: file now answers the typed preflight refusal instead of reaching the
#: output-promotion lane under test).
_PDBQT_INPUT = (
    "ROOT\n"
    "ATOM      1  N   LIG Z   1       1.000   2.000   3.000"
    "  1.00  0.00    -0.300 N\n"
    "ENDROOT\n"
    "TORSDOF 2\n"
)


@pytest.fixture
def pdbqt_inputs(tmp_path):
    rec = tmp_path / "r.pdbqt"
    rec.write_text(_PDBQT_INPUT, encoding="utf-8")
    lig = tmp_path / "l.pdbqt"
    lig.write_text(_PDBQT_INPUT, encoding="utf-8")
    return rec, lig


@pytest.mark.parametrize(
    ("kwargs", "message"),
    [
        ({"center": (0.0, float("nan"), 0.0)}, "center"),
        ({"size": (1.0, 0.0, 1.0)}, "size"),
        ({"exhaustiveness": 0}, "exhaustiveness"),
        ({"num_modes": 0}, "num_modes"),
        ({"cpu": -1}, "cpu"),
        ({"seed": -1}, "seed"),
        ({"timeout_s": float("inf")}, "timeout_s"),
    ],
)
def test_single_run_rejects_invalid_numeric_options(
    tmp_path, monkeypatch, fake_engine, pdbqt_inputs, kwargs, message
):
    rec, lig = pdbqt_inputs
    monkeypatch.setattr(
        workflow, "engine_argv", lambda *a, **kw: pytest.fail("engine must not be resolved")
    )
    with pytest.raises(DataValidationError, match=message):
        options = dict(kwargs)
        center = options.pop("center", (0, 0, 0))
        size = options.pop("size", (1, 1, 1))
        workflow.run_vina(rec, lig, tmp_path / "pose.pdbqt", center, size, **options)


@pytest.mark.parametrize("content", [None, b""])
def test_single_run_rejects_missing_or_empty_output(tmp_path, monkeypatch, fake_engine, pdbqt_inputs, content):
    rec, lig = pdbqt_inputs
    output = tmp_path / "pose.pdbqt"
    output.write_bytes(b"previous pose")
    def fake_run(cmd, **kwargs):
        path = Path(cmd[cmd.index("--out") + 1])
        if content is not None:
            path.write_bytes(content)
        return subprocess.CompletedProcess(cmd, 0)
    monkeypatch.setattr(workflow.subprocess, "run", fake_run)
    result = workflow.run_vina(rec, lig, output, (0, 0, 0), (1, 1, 1))
    assert not result.ok and result.log_file is None
    assert output.read_bytes() == b"previous pose"


def test_single_run_preserves_existing_output_on_engine_failure(tmp_path, monkeypatch, fake_engine, pdbqt_inputs):
    rec, lig = pdbqt_inputs
    output = tmp_path / "pose.pdbqt"
    output.write_bytes(b"previous pose")
    def fail(cmd, **kwargs):
        Path(cmd[cmd.index("--out") + 1]).write_bytes(b"partial")
        raise subprocess.CalledProcessError(1, cmd)
    monkeypatch.setattr(workflow.subprocess, "run", fail)
    result = workflow.run_vina(rec, lig, output, (0, 0, 0), (1, 1, 1))
    assert not result.ok and output.read_bytes() == b"previous pose"


def test_single_run_promotes_only_new_nonempty_output(tmp_path, monkeypatch, fake_engine, pdbqt_inputs):
    rec, lig = pdbqt_inputs
    output = tmp_path / "pose.pdbqt"
    output.write_bytes(b"previous pose")
    def success(cmd, **kwargs):
        path = Path(cmd[cmd.index("--out") + 1])
        assert path != output
        path.write_bytes(b"new pose")
    monkeypatch.setattr(workflow.subprocess, "run", success)
    result = workflow.run_vina(rec, lig, output, (0, 0, 0), (1, 1, 1))
    assert result.ok and result.log_file == output and output.read_bytes() == b"new pose"


def test_promotion_failure_preserves_existing_output(tmp_path, monkeypatch, fake_engine, pdbqt_inputs):
    rec, lig = pdbqt_inputs
    output = tmp_path / "pose.pdbqt"
    output.write_bytes(b"previous pose")
    def success(cmd, **kwargs):
        Path(cmd[cmd.index("--out") + 1]).write_bytes(b"new pose")
    def fail_replace(src, dst):
        raise OSError("promotion denied")
    monkeypatch.setattr(workflow.subprocess, "run", success)
    monkeypatch.setattr(workflow.os, "replace", fail_replace)
    result = workflow.run_vina(rec, lig, output, (0, 0, 0), (1, 1, 1))
    assert not result.ok and "promotion denied" in result.error
    assert output.read_bytes() == b"previous pose"


def test_batch_supports_vina_12_logs_stdout_and_requires_new_pose(tmp_path, monkeypatch, fake_engine):
    config = tmp_path / "config.txt"
    config.write_text("receptor = receptor.pdbqt\n")
    (tmp_path / "receptor.pdbqt").write_text("receptor")
    ligands = tmp_path / "ligands"
    ligands.mkdir()
    (ligands / "l.pdbqt").write_text("ligand")
    out = tmp_path / "out"
    out.mkdir()
    pose, log = out / "l_out.pdbqt", out / "l.log"
    pose.write_bytes(b"old pose")
    log.write_bytes(b"old log")
    def fake_run(cmd, **kwargs):
        assert "--log" not in cmd
        Path(cmd[cmd.index("--out") + 1]).write_bytes(b"new pose")
        return subprocess.CompletedProcess(cmd, 0, b"vina output\n", b"warning\n")
    monkeypatch.setattr(workflow.subprocess, "run", fake_run)
    result = workflow.run_vina_batch(config, ligands, out_dir=out)[0]
    assert result.ok and pose.read_bytes() == b"new pose"
    assert log.read_bytes() == b"vina output\nwarning\n"


def test_batch_zero_exit_without_output_preserves_old_files(tmp_path, monkeypatch, fake_engine):
    config = tmp_path / "config.txt"
    config.write_text("receptor = receptor.pdbqt\n")
    (tmp_path / "receptor.pdbqt").write_text("receptor")
    ligands = tmp_path / "ligands"
    ligands.mkdir()
    (ligands / "l.pdbqt").write_text("ligand")
    out = tmp_path / "out"
    out.mkdir()
    (out / "l_out.pdbqt").write_bytes(b"old pose")
    (out / "l.log").write_bytes(b"old log")
    monkeypatch.setattr(workflow.subprocess, "run", lambda cmd, **kw: subprocess.CompletedProcess(cmd, 0, b"", b""))
    result = workflow.run_vina_batch(config, ligands, out_dir=out)[0]
    assert not result.ok
    assert (out / "l_out.pdbqt").read_bytes() == b"old pose"
    assert (out / "l.log").read_bytes() == b"old log"
