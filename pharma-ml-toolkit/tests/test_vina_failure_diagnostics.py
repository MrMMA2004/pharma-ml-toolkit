"""part26 R09 -- the Vina engine-failure evidence belt.

The legacy ``run_vina`` failure handler surfaced only ``str(exc)``
("Command ... returned non-zero exit status 1."), dropping the captured
stdout/stderr that ``CalledProcessError`` carries -- so the user's
reported ``01_cco`` exit-status-1 failures arrived without Vina's own
reason.  These tests pin the part26 contract: return code, decoded
stdout/stderr, safe command representation and a durable ``.failure.log``
next to the intended output, across the single-run, AutoDock4 and batch
lanes (the batch lane previously kept console output only on SUCCESS).
"""

from __future__ import annotations

import subprocess
from pathlib import Path

import pytest

from pharmaml.docking import workflow


@pytest.fixture
def fake_engine(monkeypatch):
    monkeypatch.setattr(workflow, "engine_argv", lambda *a, **kw: ["fake-vina"])


#: part33 Phase 2.2 — the genuine PDBQT pair the single-run tests ride
#: (the new pre-launch preflight refuses string-only paths: a fixture
#: that does not exist as a file now answers the preflight's typed
#: refusal instead of reaching the engine-failure lane under test).
_PDBQT_RECEPTOR = (
    "REMARK  4 active residues in the reference structure\n"
    "ATOM      1  N   ALA A   1       1.000   2.000   3.000"
    "  1.00  0.00    -0.300 N\n"
)
_PDBQT_LIGAND = (
    "ROOT\n"
    "ATOM      1  N   LIG Z   1       1.000   2.000   3.000"
    "  1.00  0.00    -0.300 N\n"
    "ENDROOT\n"
    "TORSDOF 2\n"
)


@pytest.fixture
def pdbqt_pair(tmp_path: Path) -> tuple[Path, Path]:
    """A genuine PDBQT receptor/ligand pair the engine lanes ride."""
    rec = tmp_path / "r.pdbqt"
    rec.write_text(_PDBQT_RECEPTOR, encoding="utf-8")
    lig = tmp_path / "lig.pdbqt"
    lig.write_text(_PDBQT_LIGAND, encoding="utf-8")
    return rec, lig


def _failing_run(rc: int = 1, stdout: bytes = b"", stderr: bytes = b""):
    def fail(cmd, **kwargs):
        raise subprocess.CalledProcessError(rc, cmd, output=stdout, stderr=stderr)

    return fail


class TestSingleRunVina:
    def test_exit_status_1_surfaces_returncode_and_stderr(
        self, tmp_path: Path, monkeypatch, fake_engine, pdbqt_pair
    ) -> None:
        """The user's exact symptom: exit status 1 with no reason shown."""
        rec, lig = pdbqt_pair
        out = tmp_path / "poses" / "lig.pdbqt"
        monkeypatch.setattr(
            workflow.subprocess,
            "run",
            _failing_run(
                1,
                stdout=b"Computing Vina grid ... done\n",
                stderr=b'Parse error on line 5 in file "lig.pdbqt".\n',
            ),
        )
        result = workflow.run_vina(rec, lig, out, (0, 0, 0), (20, 20, 20))
        assert result.ok is False
        assert result.returncode == 1
        assert result.stderr is not None
        assert 'Parse error on line 5' in result.stderr
        assert result.stdout is not None
        assert "Computing Vina grid" in result.stdout
        # the error message itself carries Vina's own complaint
        assert result.error is not None
        assert "Parse error on line 5" in result.error
        assert "returncode=1" in result.error

    def test_durable_failure_log_written_next_to_output(
        self, tmp_path: Path, monkeypatch, fake_engine, pdbqt_pair
    ) -> None:
        rec, lig = pdbqt_pair
        out = tmp_path / "lig.pdbqt"
        monkeypatch.setattr(
            workflow.subprocess,
            "run",
            _failing_run(1, stderr=b"ligand has no rotatable bonds\n"),
        )
        result = workflow.run_vina(rec, lig, out, (0, 0, 0), (20, 20, 20))
        assert result.diagnostic_log is not None
        assert result.diagnostic_log.name == "lig.pdbqt.failure.log"
        assert result.diagnostic_log.is_file()
        log_text = result.diagnostic_log.read_text(encoding="utf-8")
        assert "returncode=1" in log_text
        assert "ligand has no rotatable bonds" in log_text
        assert "fake-vina" in log_text  # the engine identity
        assert "command=" in log_text  # the safely-quoted command line

    def test_previous_successful_pose_survives_failure_rerun(
        self, tmp_path: Path, monkeypatch, fake_engine, pdbqt_pair
    ) -> None:
        """A failed re-run must never overwrite a previous good pose."""
        rec, lig = pdbqt_pair
        out = tmp_path / "lig.pdbqt"
        out.write_bytes(b"REMARK VINA RESULT: -10.5 previous pose\n")

        def success_then_fail(cmd, **kwargs):
            raise subprocess.CalledProcessError(1, cmd, stderr=b"boom\n")

        monkeypatch.setattr(workflow.subprocess, "run", success_then_fail)
        result = workflow.run_vina(rec, lig, out, (0, 0, 0), (20, 20, 20))
        assert result.ok is False
        assert out.read_bytes() == b"REMARK VINA RESULT: -10.5 previous pose\n"

    def test_timeout_carries_timeout_semantics(
        self, tmp_path: Path, monkeypatch, fake_engine, pdbqt_pair
    ) -> None:
        rec, lig = pdbqt_pair
        out = tmp_path / "lig.pdbqt"

        def hang(cmd, **kwargs):
            raise subprocess.TimeoutExpired(cmd, 30.0, output=b"partial stdout", stderr=b"")

        monkeypatch.setattr(workflow.subprocess, "run", hang)
        result = workflow.run_vina(rec, lig, out, (0, 0, 0), (20, 20, 20), timeout_s=30.0)
        assert result.ok is False
        assert result.returncode is None  # a timeout has no engine exit code
        assert result.error is not None
        assert "TimeoutExpired" in result.error
        assert result.diagnostic_log is not None and result.diagnostic_log.is_file()

    def test_missing_binary_oserror_still_durable(
        self, tmp_path: Path, monkeypatch, fake_engine, pdbqt_pair
    ) -> None:
        rec, lig = pdbqt_pair
        out = tmp_path / "lig.pdbqt"

        def missing(cmd, **kwargs):
            raise FileNotFoundError(2, "No such file or directory", "fake-vina")

        monkeypatch.setattr(workflow.subprocess, "run", missing)
        result = workflow.run_vina(rec, lig, out, (0, 0, 0), (20, 20, 20))
        assert result.ok is False
        assert result.returncode is None
        assert "FileNotFoundError" in (result.error or "")
        assert result.command is not None and "fake-vina" in result.command

    def test_giant_stderr_truncated_with_honest_note(
        self, tmp_path: Path, monkeypatch, fake_engine, pdbqt_pair
    ) -> None:
        rec, lig = pdbqt_pair
        out = tmp_path / "lig.pdbqt"
        huge = ("x" * 120 + "\n") * 1_200  # ~145k chars, over the 64k cap
        monkeypatch.setattr(
            workflow.subprocess, "run", _failing_run(1, stderr=huge.encode())
        )
        result = workflow.run_vina(rec, lig, out, (0, 0, 0), (20, 20, 20))
        assert result.stderr is not None
        assert "...[truncated " in result.stderr


class TestBatchModeFailureLogs:
    def _batch_fixture(self, tmp_path: Path) -> tuple[Path, Path]:
        ligands = tmp_path / "ligs"
        ligands.mkdir()
        (ligands / "01_cco.pdbqt").write_text("REMARK ligand\n")
        conf = tmp_path / "batch.conf"
        conf.write_text("receptor = rec.pdbqt\n")
        (tmp_path / "rec.pdbqt").write_text("REMARK receptor\n")
        return conf, ligands

    def test_failed_ligand_keeps_console_evidence(
        self, tmp_path: Path, monkeypatch, fake_engine
    ) -> None:
        """Batch mode previously persisted console output only on success."""
        conf, ligands = self._batch_fixture(tmp_path)
        out = tmp_path / "out"

        def fail(cmd, **kwargs):
            raise subprocess.CalledProcessError(
                1, cmd, output=b"", stderr=b"ERROR: atom type X not recognized\n"
            )

        monkeypatch.setattr(workflow.subprocess, "run", fail)
        results = workflow.run_vina_batch(conf, ligands, out)
        assert len(results) == 1
        row = results[0]
        assert row.ok is False
        assert row.returncode == 1
        assert "atom type X not recognized" in (row.stderr or "")
        assert "atom type X not recognized" in (row.error or "")
        # the durable per-ligand failure log
        logs = list(out.glob("*_out.pdbqt.failure.log"))
        assert len(logs) == 1
        assert "atom type X not recognized" in logs[0].read_text(encoding="utf-8")

    def test_successful_ligand_writes_no_failure_log(
        self, tmp_path: Path, monkeypatch, fake_engine
    ) -> None:
        conf, ligands = self._batch_fixture(tmp_path)
        out = tmp_path / "out"

        def ok(cmd, **kwargs):
            staged = Path(next(a for a in cmd if a.endswith("_out.pdbqt")))
            staged.write_text("REMARK VINA RESULT: -9.2 0 0\n")
            return subprocess.CompletedProcess(cmd, 0, b"vina console\n", b"")

        monkeypatch.setattr(workflow.subprocess, "run", ok)
        results = workflow.run_vina_batch(conf, ligands, out)
        assert results[0].ok is True
        assert not list(out.glob("*.failure.log"))


class TestAutodock4StageFailureLogs:
    def test_stage_named_failure_log(
        self, tmp_path: Path, monkeypatch
    ) -> None:
        work = tmp_path / "lig1"
        work.mkdir()
        (work / "r.gpf").write_text(
            "ligand_types C\nreceptor r.pdbqt\n", encoding="utf-8"
        )
        (work / "r.pdbqt").write_text(
            _PDBQT_RECEPTOR, encoding="utf-8"
        )
        (work / "r.dpf").write_text("# stub dpf\n")
        monkeypatch.setattr(
            workflow, "engine_argv", lambda *a, **kw: ["fake-autogrid4"]
        )

        def fail(cmd, **kwargs):
            raise subprocess.CalledProcessError(2, cmd, stderr=b"gpf parse failure\n")

        monkeypatch.setattr(workflow.subprocess, "run", fail)
        result = workflow.run_autodock4(work, timeout_s=10.0)
        assert result.ok is False
        assert result.returncode == 2
        assert "gpf parse failure" in (result.stderr or "")
        assert (work / "autogrid4.failure.log").is_file()
        assert "gpf parse failure" in (work / "autogrid4.failure.log").read_text(
            encoding="utf-8"
        )


def test_result_fields_default_none_for_healthy_rows() -> None:
    """Healthy and skipped rows stay clean: no failure fields set."""
    healthy = workflow.DockingRunResult(Path("/tmp"), True, None, 1.0)
    assert healthy.returncode is None
    assert healthy.stdout is None
    assert healthy.stderr is None
    assert healthy.command is None
    assert healthy.diagnostic_log is None


class TestVinaPreflight:
    """part33 Phase 2.2 — the pre-launch PDBQT verification.

    The prompt's exact contract: immediately before launching Vina,
    verify the prepared receptor path exists, is non-empty, is PDBQT,
    and carries ATOM/HETATM records; verify the ligand too.  On a
    parse/format failure the answer must name the receptor-preparation
    stage and its remediation — never a generic engine-invocation
    failure, and NEVER a fabricated pose.  The engine itself must not
    be invoked at all when the preflight refuses (the subprocess spy
    proves the launch order).
    """

    RECEPTOR_PDBQT = (
        "REMARK  4 active residues in the reference structure\n"
        "ATOM      1  N   ALA A   1       1.000   2.000   3.000"
        "  1.00  0.00    -0.300 N\n"
        "ATOM      2  CA  ALA A   1       2.000   2.000   3.000"
        "  1.00  0.00     0.100 A\n"
    )
    LIGAND_PDBQT = (
        "ROOT\n"
        "ATOM      1  N   LIG Z   1       1.000   2.000   3.000"
        "  1.00  0.00    -0.300 N\n"
        "ENDROOT\n"
        "TORSDOF 2\n"
    )

    def _spy_engine(self, monkeypatch, calls: list) -> None:
        # the fake_engine pattern of this file: the argv prefix is
        # stubbed so the bundled Windows-PE locator never fires on
        # this Linux host; the spy records the launch order itself
        monkeypatch.setattr(
            workflow, "engine_argv", lambda *a, **kw: ["fake-vina"]
        )

        def record(cmd, **kwargs):
            calls.append(cmd)
            raise subprocess.CalledProcessError(1, cmd, output=b"", stderr=b"")

        monkeypatch.setattr(workflow.subprocess, "run", record)

    def _run(self, tmp_path: Path, receptor, ligand) -> workflow.DockingRunResult:
        out = tmp_path / "poses" / "lig.pdbqt"
        return workflow.run_vina(
            receptor, ligand, out, (0, 0, 0), (20, 20, 20),
            vina_bin="fake-vina", timeout_s=30.0,
        )

    def test_a_missing_receptor_fails_the_preflight_before_engine(
        self, tmp_path: Path, monkeypatch
    ) -> None:
        calls: list = []
        self._spy_engine(monkeypatch, calls)
        lig = tmp_path / "lig.pdbqt"
        lig.write_text(self.LIGAND_PDBQT, encoding="utf-8")
        result = self._run(tmp_path, tmp_path / "absent.pdbqt", lig)
        assert result.ok is False
        assert result.error is not None
        assert "receptor" in result.error
        assert "does not exist" in result.error
        assert calls == [], "the engine must not be invoked when the preflight refuses"

    def test_an_empty_receptor_fails_the_preflight(
        self, tmp_path: Path, monkeypatch
    ) -> None:
        calls: list = []
        self._spy_engine(monkeypatch, calls)
        rec = tmp_path / "receptor.pdbqt"
        rec.write_text("", encoding="utf-8")
        lig = tmp_path / "lig.pdbqt"
        lig.write_text(self.LIGAND_PDBQT, encoding="utf-8")
        result = self._run(tmp_path, rec, lig)
        assert result.ok is False
        assert result.error is not None
        assert "receptor" in result.error
        assert "empty" in result.error
        assert calls == []

    def test_pdb_content_under_a_pdbqt_name_fails_the_preflight(
        self, tmp_path: Path, monkeypatch
    ) -> None:
        calls: list = []
        self._spy_engine(monkeypatch, calls)
        rec = tmp_path / "receptor.pdbqt"
        rec.write_text(
            "HEADER HYDROLASE                           23-Dec-98   1CRN\n"
            "ATOM      1  N   ALA A   1       1.000   2.000   3.000"
            "  1.00  0.00    -0.300 N\n",
            encoding="utf-8",
        )
        lig = tmp_path / "lig.pdbqt"
        lig.write_text(self.LIGAND_PDBQT, encoding="utf-8")
        result = self._run(tmp_path, rec, lig)
        assert result.ok is False
        assert result.error is not None
        # the message names the detected PDB content, the stage and
        # the corrective action (prepare through format="pdb"), never
        # a generic engine complaint
        assert "receptor" in result.error
        assert "HEADER" in result.error
        assert "PDB" in result.error
        assert "prepare" in result.error.lower()
        assert calls == []

    def test_a_record_free_receptor_fails_the_preflight(
        self, tmp_path: Path, monkeypatch
    ) -> None:
        calls: list = []
        self._spy_engine(monkeypatch, calls)
        rec = tmp_path / "receptor.pdbqt"
        rec.write_text("this is not a structure at all\n", encoding="utf-8")
        lig = tmp_path / "lig.pdbqt"
        lig.write_text(self.LIGAND_PDBQT, encoding="utf-8")
        result = self._run(tmp_path, rec, lig)
        assert result.ok is False
        assert result.error is not None
        assert "ATOM" in result.error or "records" in result.error
        assert calls == []

    def test_a_missing_ligand_fails_the_preflight_naming_the_ligand(
        self, tmp_path: Path, monkeypatch
    ) -> None:
        calls: list = []
        self._spy_engine(monkeypatch, calls)
        rec = tmp_path / "receptor.pdbqt"
        rec.write_text(self.RECEPTOR_PDBQT, encoding="utf-8")
        result = self._run(tmp_path, rec, tmp_path / "absent-lig.pdbqt")
        assert result.ok is False
        assert result.error is not None
        assert "ligand" in result.error
        assert "does not exist" in result.error
        assert calls == []

    def test_a_valid_pdbqt_pair_reaches_the_engine(
        self, tmp_path: Path, monkeypatch
    ) -> None:
        calls: list = []
        self._spy_engine(monkeypatch, calls)
        rec = tmp_path / "receptor.pdbqt"
        rec.write_text(self.RECEPTOR_PDBQT, encoding="utf-8")
        lig = tmp_path / "lig.pdbqt"
        lig.write_text(self.LIGAND_PDBQT, encoding="utf-8")
        result = self._run(tmp_path, rec, lig)
        # the engine WAS invoked (the spy's failure is the engine
        # failure class, not a preflight refusal)
        assert calls, "a genuine PDBQT pair must reach the engine"
        assert calls[0][0] == "fake-vina"
        assert result.ok is False  # the spy's exit-1 lane
        assert result.returncode == 1

    def test_the_preflight_failure_is_not_an_engine_failure(
        self, tmp_path: Path, monkeypatch
    ) -> None:
        calls: list = []
        self._spy_engine(monkeypatch, calls)
        lig = tmp_path / "lig.pdbqt"
        lig.write_text(self.LIGAND_PDBQT, encoding="utf-8")
        result = self._run(tmp_path, tmp_path / "absent.pdbqt", lig)
        # no returncode/stdout/stderr/command: the engine never ran
        assert result.returncode is None
        assert result.stdout is None
        assert result.stderr is None
        assert result.command is None
