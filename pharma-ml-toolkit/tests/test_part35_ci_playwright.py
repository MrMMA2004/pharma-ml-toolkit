"""Part 35 Phase 1 — CI contract for the browser verification job.

The sandbox cannot launch Chromium (missing system libraries, no root),
so Phase 1 browser verification rides a dedicated GitHub Actions job that
installs Playwright's system libraries and runs both browser configs. These
checks pin that job and the ten-workspace browser spec so they cannot drift.
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
CI = REPO / ".github" / "workflows" / "ci.yml"
SPEC = (
    REPO
    / "pharma-ml-toolkit"
    / "frontend"
    / "e2e"
    / "fullstack-phase1-visualization.spec.ts"
)

_JOB_HEADER = re.compile(r"^  ([a-z0-9-]+):\s*$", re.MULTILINE)
WORKSPACE_LABELS = [
    "Introduction",
    "Datasets",
    "Machine Learning",
    "Deep Learning",
    "Generative AI",
    "Molecular Docking",
    "PK/PD",
    "Molecular Dynamics Analysis",
    "Bacteriology & AMR",
    "Visualization",
]


def _job_block(name: str) -> str:
    text = CI.read_text(encoding="utf-8")
    headers = list(_JOB_HEADER.finditer(text))
    for index, match in enumerate(headers):
        if match.group(1) != name:
            continue
        end = headers[index + 1].start() if index + 1 < len(headers) else len(text)
        return text[match.start():end]
    raise AssertionError(f"ci.yml has no job {name!r}")


def test_phase1_playwright_job_installs_system_libraries_and_runs_browsers() -> None:
    block = _job_block("studio-playwright-phase1")
    assert "npx playwright install --with-deps chromium" in block
    assert "npm --prefix frontend run build" in block
    assert "npx playwright test --config playwright.config.ts" in block
    assert "npx playwright test --config playwright.fullstack.config.ts" in block
    assert "npx playwright install" in block
    assert "if: failure()" in block
    assert "actions/upload-artifact" in block


def test_phase1_fullstack_spec_covers_all_ten_workspaces() -> None:
    assert SPEC.is_file(), f"missing Phase 1 browser spec: {SPEC}"
    text = SPEC.read_text(encoding="utf-8")
    assert SPEC.name.startswith("fullstack-")
    assert SPEC.name.endswith(".spec.ts")
    for label in WORKSPACE_LABELS:
        assert label in text, f"Phase 1 browser spec omits workspace {label!r}"
    assert "data-stage-visualization-download" in text
