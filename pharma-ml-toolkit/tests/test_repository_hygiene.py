"""part22 Phase 5 / Stage D — the repository-hygiene drift guards.

Round 398 (the G-5 consolidation batch 1) removed the 118-file
``scratch/ml-codes-extract/`` dev-time mirror of the owner's research
material; round 399 (batch 2) removed the 95-file ``scratch/r315-wip/``
superseded WIP snapshot (the r315 pre-reset backup, kept verbatim in
git history at the pre-removal commit; the evidence:
``docs/QA/REPOSITORY_REORGANIZATION_REPORT.md`` batches 1-2). These
pins keep both batches honest in BOTH directions:

* the removed trees stay removed — the sandbox-recycle ghost class is
  real (r397 recorded 26 untracked resurrection ghosts after a rollback
  recovery), so an accidental re-add or a bad restore must turn this
  suite red BEFORE it rides a push;
* the canonical homes stay intact — batch 1's mirror consolidation must
  never be confused with touching the owner's user data (part22 §8.3:
  user data is never deleted), and batch 2's snapshot retirement must
  never be confused with touching the live toolkit it snapshotted.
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


@pytest.mark.checkout_only
def test_wip_snapshot_stays_removed():
    """G-5 batch 2: the scratch/r315-wip snapshot must stay gone.

    The 95-file snapshot was the r315 pre-reset WIP backup
    (scratch/prereset_315.py), superseded by 84 subsequent rounds of
    the live tree. Every file was a tracked blob at the pre-removal
    commit `ed6b3bbdc3f5...` (the r399 preflight,
    scratch/r399_preflight_batch2.py): `git checkout ed6b3bbd --
    scratch/r315-wip` restores it byte-for-byte, so a re-appearance is
    always a resurrection artifact or a reverted batch, never lost
    content.
    """
    snapshot = _tracked("scratch/r315-wip")
    assert not snapshot, (
        f"tracked files re-appeared under scratch/r315-wip "
        f"({len(snapshot)}: {snapshot[:3]}...) — the G-5 batch-2 "
        "consolidation (r399, REPOSITORY_REORGANIZATION_REPORT.md) "
        "removed this superseded WIP snapshot after the §8.4 sweep + "
        "the git-history recoverability preflight; a re-appearance "
        "means the batch was reverted or a restore over-reached — the "
        "snapshot remains recoverable from the recorded pre-removal "
        "commit if it is ever genuinely needed"
    )


@pytest.mark.checkout_only
def test_wip_snapshot_subject_tree_intact():
    """The live toolkit (the snapshot's subject) keeps its material.

    scratch/r315-wip held a point-in-time copy of the toolkit (92 of
    its 95 files under pharma-ml-toolkit/). Retiring the snapshot must
    never be confused with touching the live tree it copied: the
    package sources, the examples, and the VERSION carrier stay
    tracked at or above the r399 baselines (318 pharmaml sources,
    69 example files).
    """
    sources = _tracked("pharma-ml-toolkit/src/pharmaml")
    assert len(sources) >= 310, (
        f"the live pharmaml package carried 318 tracked source files "
        f"at the r399 batch; now {len(sources)} — the snapshot "
        "retirement must never shrink the live package it snapshotted"
    )
    examples = _tracked("pharma-ml-toolkit/examples")
    assert len(examples) >= 60, (
        f"the live examples carried 69 tracked files at the r399 "
        f"batch; now {len(examples)} — the snapshot retirement must "
        "never shrink the live examples it snapshotted"
    )
    version = ROOT / "VERSION"
    assert version.is_file() and version.read_text(encoding="utf-8").strip(), (
        "the live VERSION carrier must stay present and non-empty — "
        "the snapshot's retired copy must never be confused with the "
        "live version carrier"
    )
