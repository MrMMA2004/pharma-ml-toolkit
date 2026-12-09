"""The local CI mirror must run the same lanes as the workflow.

`tools/ci_local.py` exists so a developer runs the same commands CI runs.
A hand-maintained copy drifts. These tests pin the two together: the
focused test list must equal the one in `ci.yml`, and each lane must name
a real command.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

TK = Path(__file__).resolve().parents[1]
CI = TK.parent / ".github" / "workflows" / "ci.yml"
sys.path.insert(0, str(TK / "tools"))

import ci_local


def _focused_tests_in_workflow() -> list[str]:
    text = CI.read_text(encoding="utf-8")
    match = re.search(
        r"Run focused core tests.*?addopts=", text, re.DOTALL
    )
    assert match, "ci.yml has no 'Run focused core tests' step"
    return re.findall(r"(tests/[A-Za-z0-9_]+\.py)", match.group(0))


def test_focused_list_matches_the_workflow() -> None:
    workflow = _focused_tests_in_workflow()
    assert workflow, "the workflow step names no test files"
    assert workflow == ci_local.FOCUSED, (
        "tools/ci_local.py FOCUSED drifted from ci.yml: "
        f"only in ci.yml {sorted(set(workflow) - set(ci_local.FOCUSED))}, "
        f"only in ci_local {sorted(set(ci_local.FOCUSED) - set(workflow))}"
    )


def test_every_focused_file_exists() -> None:
    missing = [name for name in ci_local.FOCUSED if not (TK / name).is_file()]
    assert not missing, f"focused lane names missing files: {missing}"


def test_each_lane_runs_a_command() -> None:
    for name, lane in ci_local.LANES.items():
        runs = lane["runs"]
        assert runs, f"lane {name} has no command"
        for command in runs:
            assert isinstance(command, list) and command, f"lane {name} has an empty command"


def test_the_ci_lanes_are_present() -> None:
    # one lane per CI job family that a developer can run locally
    for required in ("lint", "types", "focused", "api", "probe", "frontend"):
        assert required in ci_local.LANES, f"ci_local.py lost the {required} lane"


def test_default_lanes_stay_fast() -> None:
    # the default run must not include the api suite or the probe (minutes)
    assert ci_local.DEFAULT_LANES == ["lint", "types", "focused"]
