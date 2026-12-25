#!/usr/bin/env python
"""r758 addendum: record the post-landing close (the concurrent fix-up
absorption, the final re-ship digest, the disk weathering) in the worklog
and true the counter's live note to the final digest."""
from __future__ import annotations

import json
from pathlib import Path

REPO = Path("/home/z/my-project")
WORKLOG = REPO / "worklog.md"
COUNTER = REPO / "scratch/data/100runs-counter.json"

ADDENDUM = (
    "\n**R758 addendum (the post-landing close, same firing):** (7) **The concurrent "
    "r757-agent landing absorbed:** the r757 turn's agent was still mid-flight during this "
    "firing (its reflog-visible ship commit `2e43658b` — the four 96860c5f zip homes — landed "
    "at 16:49:39 between this firing's merge and close) — it pushed `2e43658b` to "
    "origin/main, deleted all five remote branch refs on the remote (this firing's "
    "`merge-base --is-ancestor` sweep had already verified every tip absorbed before any "
    "deletion), pushed and then FORCE-MOVED the `v1.2.307` tag, and dispatched the Windows "
    "Release lane — whose strict TS gate then caught the one defect its own merge left: the "
    "DiagnosticsCard `{blob, filename}` literal vs the five-field `ArtifactDownload` "
    "contract (run 51817374535, step 8 tsc failure). Its fix-up landed on this firing's "
    "pushed close as `b45a8e34` (r757 fix-up 1: the full-contract call shape with the honest "
    "digest trio; locally tsc-verified in this firing's escape-home frontend install before "
    "the CI verdict confirmed it), the tag re-pointed to `b45a8e34`, and the release lane "
    "re-triggered (run 51818369687) with the CI lane riding alongside (51818363311) — the "
    "lanes' verdicts ride their own runs. This firing's close commit `5ea641dc` stands as "
    "the fix-up's direct parent (verified `merge-base --is-ancestor`). (8) **The final "
    "same-version re-ship from the fix-up tree:** the +11-line fix-up changed the tracked "
    "set, so the v1.2.307 archive re-shipped again per the standing tree-changed policy — "
    "**`54209c15` 43,491,330 B** (2,553 files, digest byte-reproducible across two builds, "
    "testzip None, proofs 0 missing, composition violations 0, token-shaped leaks 0) "
    "byte-identical across all five homes + the offsite vault, superseding the interim "
    "`1dd7239c` re-ship (that interim's r757-composition reconciliation — the 520 tracked "
    "scratch files solved exactly — carried into the final basis). (9) **The disk weathering "
    "whole:** the 9.9 GB rootfs hit 100% four times this firing (the janitor's stale "
    "/tmp/my-project mirror fossil — last touch 2026-12-24 22:44, deleted; the gc tmp-pack "
    "garbage 562 MB swept; the npm cacache corruption + the pip/puppeteer/playwright/prisma "
    "caches purged; the git loose-object prune dropped 541 unreachable objects) — the "
    "escape-home node_modules pattern (deps at `/home/z/node_modules`, the parent-dir "
    "resolution, outside the janitor's reap scope; symlinks are forbidden on this mount — "
    "the hardlink-farm variant stands) carried the dev server leg: `scratch/dev_daemon.py` "
    "double-fork boot green, the front page **HTTP 200** (14.6 s first compile), then the "
    "server intentionally stopped and its chunks reaped to hand the disk back to the ship "
    "legs — the daemon relaunches with one command on the next firing. Counter 553 -> 554 "
    "stands; the live note carries the final digest."
)


def main() -> int:
    wl = WORKLOG.read_text(encoding="utf-8")
    if "R758 addendum" not in wl:
        if not wl.endswith("\n"):
            wl += "\n"
        wl += ADDENDUM + "\n"
        WORKLOG.write_text(wl, encoding="utf-8")
        print("worklog.md: R758 addendum appended")

    c = json.loads(COUNTER.read_text(encoding="utf-8"))
    assert c["runs_completed"] == 554
    note = c.get("last_run_note", "")
    note = note.replace(
        "the v1.2.307 same-version re-ship 1dd7239c 43,491,196 B five-home + "
        "offsite parity (vault re-seeded 301-307)",
        "the v1.2.307 same-version re-ship finalized 54209c15 43,491,330 B "
        "(2,553 files, byte-reproducible) five-home + offsite parity (vault "
        "re-seeded 301-307; the interim 1dd7239c superseded by the fix-up-tree "
        "re-ship)",
    )
    note = note.replace(
        "the Windows Release lane dispatched for the new EXE/MSI.",
        "the Windows Release lane riding the force-moved v1.2.307 tag at the "
        "concurrent agent's fix-up b45a8e34 for the new EXE/MSI (its first "
        "dispatch failed the strict TS gate at the DiagnosticsCard literal; "
        "the fix-up landed on this firing's pushed close and the lane "
        "re-triggered).",
    )
    c["last_run_note"] = note
    COUNTER.write_text(json.dumps(c, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print("counter: live note trued to the final digest 54209c15")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
