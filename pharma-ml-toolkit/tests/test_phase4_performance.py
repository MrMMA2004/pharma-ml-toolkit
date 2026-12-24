"""part34 Phase 4 start — performance tooling and compute admission pins.

Pins the concrete Phase 4 findings addressed in r762:
* P4-01 / R-08 — ``tools/performance_benchmark.py`` handles ``--help``
  (and bad arguments) before the battery, supports bounded ``--lanes``
  runs and a custom ``--report`` path, keeps the default battery/report
  behavior, and reports honest host RAM when psutil is absent;
* P4-02 — ``ComputeScheduler`` falls back to a stdlib host-memory probe
  when psutil is absent instead of setting a 0 B RAM budget that refuses
  every async job.
"""

from __future__ import annotations

import importlib.util
import subprocess
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

ROOT = Path(__file__).resolve().parents[1]
TOOLS = ROOT / "tools"


def _load_tool(name: str):
    path = TOOLS / f"{name}.py"
    spec = importlib.util.spec_from_file_location(f"part34_{name}", path)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


def _fake_battery(calls: list[str], fences: dict[str, float], values: dict[str, float] | None = None):
    values = values or {}

    def make(name: str):
        def run(_tmp: Path) -> tuple[float, str]:
            calls.append(name)
            return values.get(name, 0.25), f"{name} detail"

        return run

    return [(key, make(key), f"{key} label") for key in fences]


def test_help_is_handled_before_the_battery(monkeypatch, tmp_path, capsys):
    perf = _load_tool("performance_benchmark")

    def boom(*_args, **_kwargs):
        raise AssertionError("the battery must not run for --help")

    monkeypatch.setattr(perf, "BATTERY", [("csv_150k", boom, "boom")])
    report = tmp_path / "report.md"
    monkeypatch.setattr(perf, "REPORT", report)

    with pytest.raises(SystemExit) as exc:
        perf.main(["--help"])

    assert exc.value.code == 0
    out = capsys.readouterr().out
    assert "usage:" in out
    assert "--lanes" in out and "--report" in out and "--fences" in out
    assert not report.exists()


def test_cli_help_exits_zero_without_rewriting_report():
    report = ROOT / "docs" / "QA" / "PERFORMANCE_BASELINE_R424.md"
    before = report.read_bytes()

    proc = subprocess.run(
        [sys.executable, str(TOOLS / "performance_benchmark.py"), "--help"],
        cwd=ROOT,
        check=False,
        capture_output=True,
        text=True,
        timeout=30,
    )

    assert proc.returncode == 0, proc.stderr
    assert "usage:" in proc.stdout
    for lane in (
        "csv_150k",
        "wide_profile_5kx512",
        "fit_cv_rf",
        "parallel_fit_njobs2",
        "predict_150k",
        "scatter_150k",
        "heatmap_64",
    ):
        assert lane in proc.stdout
    assert report.read_bytes() == before


def test_unknown_option_and_unknown_lane_fail_fast(monkeypatch, tmp_path):
    perf = _load_tool("performance_benchmark")
    calls: list[str] = []
    monkeypatch.setattr(perf, "BATTERY", _fake_battery(calls, {"csv_150k": 1.0}))
    monkeypatch.setattr(perf, "FENCES", {"csv_150k": 1.0})
    report = tmp_path / "report.md"
    monkeypatch.setattr(perf, "REPORT", report)

    for argv in (["--not-an-option"], ["--lanes", "not_a_lane"]):
        with pytest.raises(SystemExit) as exc:
            perf.main(argv)
        assert exc.value.code == 2

    assert calls == []
    assert not report.exists()


def test_lane_subset_writes_report_with_skipped_lanes(monkeypatch, tmp_path):
    perf = _load_tool("performance_benchmark")
    calls: list[str] = []
    fences = {"csv_150k": 1.0, "wide_profile_5kx512": 1.0}
    monkeypatch.setattr(perf, "BATTERY", _fake_battery(calls, fences))
    monkeypatch.setattr(perf, "FENCES", fences)
    default_report = tmp_path / "default.md"
    monkeypatch.setattr(perf, "REPORT", default_report)

    out = tmp_path / "nested" / "subset.md"
    rc = perf.main(["--lanes", "csv_150k", "--report", str(out)])

    assert rc == 0
    assert calls == ["csv_150k"]
    assert not default_report.exists()
    text = out.read_text(encoding="utf-8")
    assert "`csv_150k`" in text
    assert "## Lanes not run" in text
    assert "`wide_profile_5kx512`" in text
    assert "not measured in this invocation" in text


def test_fences_flag_returns_one_only_when_measured_lane_is_over(monkeypatch, tmp_path):
    perf = _load_tool("performance_benchmark")
    calls: list[str] = []
    fences = {"csv_150k": 1.0, "wide_profile_5kx512": 1.0}
    monkeypatch.setattr(
        perf,
        "BATTERY",
        _fake_battery(calls, fences, {"csv_150k": 1.5, "wide_profile_5kx512": 0.25}),
    )
    monkeypatch.setattr(perf, "FENCES", fences)
    report = tmp_path / "report.md"
    monkeypatch.setattr(perf, "REPORT", report)

    assert perf.main(["--lanes", "wide_profile_5kx512", "--report", str(report)]) == 0
    assert calls == ["wide_profile_5kx512"]
    assert perf.main(["--lanes", "csv_150k", "--fences", "--report", str(report)]) == 1


def test_default_runs_every_lane_and_writes_default_report(monkeypatch, tmp_path):
    perf = _load_tool("performance_benchmark")
    calls: list[str] = []
    fences = {"csv_150k": 1.0, "wide_profile_5kx512": 1.0}
    monkeypatch.setattr(perf, "BATTERY", _fake_battery(calls, fences))
    monkeypatch.setattr(perf, "FENCES", fences)
    report = tmp_path / "PERF.md"
    monkeypatch.setattr(perf, "REPORT", report)

    assert perf.main([]) == 0
    assert calls == ["csv_150k", "wide_profile_5kx512"]
    text = report.read_text(encoding="utf-8")
    assert "`csv_150k`" in text and "`wide_profile_5kx512`" in text
    assert "## Lanes not run" not in text


@pytest.mark.skipif(not Path("/proc/meminfo").exists(), reason="Linux /proc/meminfo probe")
def test_context_reports_ram_from_proc_meminfo_when_psutil_is_absent(monkeypatch):
    perf = _load_tool("performance_benchmark")
    monkeypatch.setitem(sys.modules, "psutil", None)

    context = perf._context()

    assert context["ram_total"].endswith("GiB")
    assert context["ram_available_at_start"].endswith("GiB")
    assert not context["ram_available_at_start"].startswith("-")


def test_scheduler_uses_stdlib_memory_fallback_when_psutil_is_absent(monkeypatch):
    import pharmaml.runtime.compute_scheduler as cs

    monkeypatch.setitem(sys.modules, "psutil", None)
    monkeypatch.setattr(
        cs,
        "_filesystem_available_memory",
        lambda: 4_000_000_000,
        raising=False,
    )

    scheduler = cs.ComputeScheduler()
    assert scheduler.ram_budget_bytes == int(4_000_000_000 * cs.RAM_HEADROOM)
    budget = scheduler.admit("job-fallback", 2, matrix_bytes=10_000)
    assert budget.workers == 2
    scheduler.release("job-fallback")


@pytest.mark.skipif(not Path("/proc/meminfo").exists(), reason="Linux /proc/meminfo probe")
def test_scheduler_has_positive_budget_without_psutil_on_this_host(monkeypatch):
    import pharmaml.runtime.compute_scheduler as cs

    monkeypatch.setitem(sys.modules, "psutil", None)

    assert cs._available_memory() > 0
    assert cs.ComputeScheduler().ram_budget_bytes > 0


def test_parallelism_policy_uses_stdlib_memory_fallback_without_psutil(monkeypatch):
    from pharmaml.ml import parallelism as par
    from pharmaml.utils import resources

    monkeypatch.setitem(sys.modules, "psutil", None)
    monkeypatch.setattr(resources, "available_memory_bytes", lambda: 20 * 1024 * 1024)
    X = pd.DataFrame(np.zeros((2_000, 40)))

    effective, advisory = par.resolve_training_parallelism(8, X, cv=5)

    assert advisory["available_bytes"] == 20 * 1024 * 1024
    assert effective < 8
    assert advisory["executed"] == effective
    assert "memory-aware clamp" in (advisory["reason"] or "")

    monkeypatch.setattr(resources, "available_memory_bytes", lambda: None)
    assert par._virtual_memory_available() is None
