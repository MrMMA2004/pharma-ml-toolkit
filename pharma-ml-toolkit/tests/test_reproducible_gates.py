"""part34 Phase 1.3 — reproducible gate contracts.

These tests pin the three Phase 1.3 surfaces so they cannot drift silently:

* ``docs/REPRODUCIBLE_GATES.md`` is the single documented command set and
  covers every required lane (lint, types, unit, API, frontend, browser E2E,
  OpenAPI parity, architecture guards, Skills validation, demo data, wheel,
  Windows packaging).
* ``tools/setup_ci_env.sh`` restores the exact pins of the ``ci.yml`` ``api``
  job (its documented purpose) — stale pins made local passes lie.
* ``ci.yml`` collects sanitized failure diagnostics (environment manifest +
  JUnit XML) for the required Python, API, and Studio frontend jobs, and no
  workflow or pytest config hides warnings globally.
"""

from __future__ import annotations

import re
from pathlib import Path

import tomllib

ROOT = Path(__file__).resolve().parents[1]  # pharma-ml-toolkit/
REPO = ROOT.parent
CI = REPO / ".github" / "workflows" / "ci.yml"
GATES = REPO / "docs" / "REPRODUCIBLE_GATES.md"
SETUP = ROOT / "tools" / "setup_ci_env.sh"
DIAGNOSTICS = ROOT / "tools" / "ci_diagnostics.py"

_JOB_HEADER = re.compile(r"^  ([a-z0-9-]+):\s*$", re.MULTILINE)
_PIN = re.compile(r"(?<![\w.-])([A-Za-z][A-Za-z0-9_.-]*)==([0-9][0-9A-Za-z.]*)")


def _job_block(name: str) -> str:
    text = CI.read_text(encoding="utf-8")
    headers = list(_JOB_HEADER.finditer(text))
    for index, match in enumerate(headers):
        if match.group(1) != name:
            continue
        end = headers[index + 1].start() if index + 1 < len(headers) else len(text)
        return text[match.start():end]
    raise AssertionError(f"ci.yml has no job {name!r}")


def _pins(text: str) -> dict[str, str]:
    """Every ``name==version`` token on non-comment lines, normalised."""
    found: dict[str, str] = {}
    for line in text.splitlines():
        line = line.split("#", 1)[0]
        for name, version in _PIN.findall(line):
            found[name.lower().replace("_", "-")] = version
    return found


def test_setup_ci_env_mirrors_the_api_job_pins() -> None:
    ci_pins = _pins(_job_block("api"))
    assert ci_pins, "the api job names no exact pins"
    script_pins = _pins(SETUP.read_text(encoding="utf-8"))
    stale = {
        name: (version, script_pins.get(name))
        for name, version in ci_pins.items()
        if script_pins.get(name) != version
    }
    assert stale == {}, (
        "tools/setup_ci_env.sh does not mirror the ci.yml api job pins "
        f"(name: ci, script): {stale}"
    )


def test_the_gates_document_covers_every_required_lane() -> None:
    assert GATES.is_file(), f"missing {GATES}"
    text = GATES.read_text(encoding="utf-8")
    required = [
        "ruff check src/pharmaml",
        "mypy src/pharmaml",
        "tests/api",
        "npm --prefix frontend test",
        "npm --prefix frontend run e2e",
        "tools/export_openapi.py --check",
        "test_architecture_boundaries_r441.py",
        "validate-skills.py",
        "build_example_data.py --check",
        "wheel_smoke.py",
        "packaging_validation.py --static",
        "ci_local.py",
        "setup_ci_env.sh",
        "ci_diagnostics.py",
        "Windows",
    ]
    missing = [phrase for phrase in required if phrase not in text]
    assert not missing, f"docs/REPRODUCIBLE_GATES.md is missing lanes: {missing}"


def test_the_ci_required_checks_doc_points_to_the_gate_set() -> None:
    text = (REPO / "docs" / "CI_REQUIRED_CHECKS.md").read_text(encoding="utf-8")
    assert "REPRODUCIBLE_GATES.md" in text, (
        "docs/CI_REQUIRED_CHECKS.md must link the reproducible gate command set"
    )


def test_failure_diagnostics_are_wired_for_the_required_jobs() -> None:
    assert DIAGNOSTICS.is_file(), f"missing {DIAGNOSTICS}"
    for job in ("python", "api", "studio-frontend"):
        block = _job_block(job)
        assert "tools/ci_diagnostics.py" in block, f"{job} does not collect diagnostics"
        assert "if: failure()" in block, f"{job} diagnostics are not failure-gated"
        assert "actions/upload-artifact" in block, f"{job} does not upload the artifact"
        assert "ci-diagnostics" in block, f"{job} artifact name is not ci-diagnostics"


def test_the_python_and_api_jobs_write_junit_xml() -> None:
    for job in ("python", "api"):
        block = _job_block(job)
        assert "--junitxml=" in block, f"{job} does not write JUnit XML for diagnostics"


def test_no_workflow_or_pytest_config_hides_warnings_globally() -> None:
    for path in sorted((REPO / ".github" / "workflows").glob("*.yml")):
        text = path.read_text(encoding="utf-8")
        for needle in ("PYTHONWARNINGS: ignore", "PYTHONWARNINGS=ignore",
                       "-W ignore", "--disable-warnings"):
            assert needle not in text, f"{path.name} hides warnings with {needle!r}"
    config = tomllib.loads((ROOT / "pyproject.toml").read_text(encoding="utf-8"))
    options = config["tool"]["pytest"]["ini_options"]
    assert "filterwarnings" not in options, "pytest config must not hide warnings globally"
