"""Pin the CI job that runs the Studio drift guards.

The matrix guard and the backend/frontend connection audit only prevent
drift if a pipeline runs them. These pins keep the guard job and its
command lines in ``.github/workflows/ci.yml`` from being dropped.
"""

from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CI = ROOT / ".github" / "workflows" / "ci.yml"


def test_ci_has_a_studio_guards_job_running_both_guards() -> None:
    text = CI.read_text(encoding="utf-8")
    assert "  studio-guards:" in text
    assert "python tools/capability_matrix_guard.py" in text
    assert "python tools/connection_audit.py --check" in text


def test_ci_guards_job_runs_the_focused_guard_pins() -> None:
    text = CI.read_text(encoding="utf-8")
    for pin in (
        "tests/test_part35_capability_matrix.py",
        "tests/test_frontend_connectors.py",
        "tests/api/test_connectors_api.py",
        "tests/test_connection_audit.py",
    ):
        assert pin in text, pin
