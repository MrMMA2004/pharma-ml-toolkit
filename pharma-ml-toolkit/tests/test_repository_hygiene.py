"""part22 Phase 5 / Stage D — the repository-hygiene drift guards.

Round 398 (the G-5 consolidation batch) removed the 118-file
``scratch/ml-codes-extract/`` dev-time mirror of the owner's research
material (the evidence: ``docs/QA/REPOSITORY_REORGANIZATION_REPORT.md``
batch 1). These pins keep that batch honest in BOTH directions:

* the mirror stays removed — the sandbox-recycle ghost class is real
  (r397 recorded 26 untracked resurrection ghosts after a rollback
  recovery), so an accidental re-add or a bad restore must turn this
  suite red BEFORE it rides a push;
* the owner's canonical homes stay intact — the mirror consolidation
  must never be confused with touching the user data itself (part22
  §8.3: user data is never deleted).
"""

from __future__ import annotations

import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
REPO = ROOT.parent  # the git root (the toolkit lives one level down)


def _tracked(prefix: str) -> list[str]:
    out = subprocess.run(
        ["git", "ls-files", "-z", "--", prefix],
        cwd=REPO, capture_output=True, check=True,
    ).stdout
    return [p.decode("utf-8", "surrogateescape") for p in out.split(b"\0") if p]


@pytest.mark.checkout_only
def test_owner_research_mirror_stays_removed():
    """G-5 batch 1: the scratch/ml-codes-extract mirror must stay gone.

    Every one of the 118 removed files was sha256-identical to a
    canonical copy under extracted/ or upload/ (the r398 preflight,
    scratch/g5_preflight_r398.py) — so a re-appearance is always a
    resurrection artifact or a reverted batch, never new content.
    """
    mirror = _tracked("scratch/ml-codes-extract")
    assert not mirror, (
        f"tracked files re-appeared under scratch/ml-codes-extract "
        f"({len(mirror)}: {mirror[:3]}...) — the G-5 consolidation "
        "batch (r398, REPOSITORY_REORGANIZATION_REPORT.md batch 1) "
        "removed this dev-time mirror after the §8.4 sweep + the "
        "content-safety preflight; a re-appearance means the batch "
        "was reverted or a restore over-reached — re-run the preflight "
        "before removing again"
    )


@pytest.mark.checkout_only
def test_owner_research_canonical_homes_intact():
    """The owner's canonical research homes keep their tracked material.

    extracted/ (118 tracked files) and the upload/extracted_* trees
    (27 tracked files) are the canonical user-data homes the mirror
    consolidation preserves (part22 §8.3: user data is never deleted).
    """
    extracted = _tracked("extracted")
    assert len(extracted) >= 100, (
        f"extracted/ carried 118 tracked owner files at the r398 "
        f"batch; now {len(extracted)} — the canonical owner-research "
        "home must never shrink below its batch-1 baseline without an "
        "explicit owner decision recorded in the reorganization report"
    )
    upload_extractions = _tracked("upload/extracted_ali_code") + _tracked(
        "upload/extracted_newfolder"
    )
    assert len(upload_extractions) >= 20, (
        f"the upload/extracted_* homes carried 27 tracked owner files "
        f"at the r398 batch; now {len(upload_extractions)} — the "
        "owner's uploaded originals are user data: never deleted"
    )
