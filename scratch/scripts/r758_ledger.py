#!/usr/bin/env python
"""r758 close, part B: append the R758 worklog entry + bump the 100runs
counter 553 -> 554 with the measured archive digest."""
from __future__ import annotations

import json
from pathlib import Path

REPO = Path("/home/z/my-project")
WORKLOG = REPO / "worklog.md"
COUNTER = REPO / "scratch/data/100runs-counter.json"

ENTRY = (
    "\n**R758 — the 554th recorded run (the MASTER_PROMPT-2h-sync-100x cron firing, "
    "2026-12-26 00:30 +08:00, job 533878 — the landing the seventh recycle cut short + the "
    "five-branch absorb-then-delete completion + the true-up):** (1) **The state whole:** "
    "the post-recycle audit found the r757 close intact on disk but unpushed — local main 35 "
    "commits ahead / 0 behind origin/main (`41728127`), all five remote branch refs alive, the "
    "`v1.2.307` tag nonexistent (the r757 release bullet's \"dispatched\" was intent, not a "
    "landed fact — reconciled in the CHANGELOG r758 bullet), the offsite vault holding only the "
    "307 zip, the root `dist-archive/` fifth home empty, the r757-built archive still "
    "untracked in its four homes. The PAT lane verified (93-char fine-grained token in "
    "`scratch/.pat_credential`, mode 600, never printed — the askpass helper feeds git "
    "token-free; the `upload/` mount's 777 chmod limitation stands with the 600 credential "
    "store carrying the constraint). (2) **The landing:** the r757 remainder committed whole "
    "(`3bfdf670` — the v1.2.307 pump carriers, the ten-chunk gate + vitest + notebooks "
    "evidence, worklog R757 + counter 553, the askpass helper). (3) **The absorb-then-delete "
    "completion:** `freebuff/design-system-visual-followups` had advanced post-absorb — the "
    "one new commit (`ac1692fa`, the minimal-venv test-suite runnability lane) real-merged "
    "(`550286fe`); the ci-diagnostics fake-token edit-edit conflict resolved keeping the "
    "absorbed lineage's runtime-assembled `_FAKE_GH` constant with its secret-scan rationale "
    "(the branch's inline-construction intent preserved identically); all five remote branches "
    "verified `merge-base --is-ancestor` before any ref deletion. (4) **The delta gate + "
    "measurement-last true-up:** the four absorbed test files green (46 passed / 0 failed, "
    "47 s, on the surviving on-pin host venv — rdkit 2026.09.3 / torch 2.14.1+cpu / "
    "MDAnalysis 2.11.0 / pharmaml 1.2.307 probes whole, no venv repair needed); the collection "
    "census re-measured 671 modules / **11,221 collected / 0 errors** (the full-optional "
    "r754-class basis — the r757 10,247 basis honestly superseded); the vitest pin 2,187 "
    "stands (zero frontend drift since the r757 322-file battery); the live `buildTree` walk "
    "re-measured 2,698 files / 789,882 lines (the lane's +52 net); the four "
    "`toolkit-stats.ts` pins re-trued with the r758 basis note (no other carrier hardcodes "
    "the old values — swept). (5) **The same-version re-ship (the r307 rule):** the archive "
    "composition reconciled first — the r757 zip (2,553 files) = the r709 recipe minus the "
    "scratch exclusion (2,033 + the 520 tracked toolkit scratch files, solved exactly); the "
    "r758 builder reproduces that basis plus the absorbed lane; the v1.2.307 archive re-shipped "
    "**`1dd7239c` 43,491,196 B** (2,553 files, testzip None, composition violations 0, "
    "token-shaped leaks 0, proofs 0 missing) byte-identical across all FIVE homes "
    "(download/, toolkit dist-archive/, toolkit download/, upload/, the root dist-archive/ — "
    "the r757 five-home claim had shipped four) + the offsite vault re-seeded whole "
    "(301/302/304/305/306/307, the 302 seeded from its tracked download/ home). (6) **The "
    "release legs:** main pushed (origin/main the only branch again — all five refs deleted "
    "on the remote, prune swept), the `v1.2.307` tag landed at this close and the Windows "
    "Release lane dispatched on it for the new EXE/MSI + frozen sidecar against the true "
    "shipped tree, the Windows Install Smoke to follow on the published assets — the lanes' "
    "verdicts ride their own runs. Counter 553 -> 554."
)


def main() -> int:
    wl = WORKLOG.read_text(encoding="utf-8")
    assert "R758 — the 554th recorded run" not in wl, "R758 entry already present"
    if not wl.endswith("\n"):
        wl += "\n"
    wl += ENTRY + "\n"
    WORKLOG.write_text(wl, encoding="utf-8")
    print("worklog.md: R758 entry appended")

    c = json.loads(COUNTER.read_text(encoding="utf-8"))
    assert c["runs_completed"] == 553, f"counter at {c['runs_completed']}, expected 553"
    c["runs_completed"] = 554
    c["last_run"] = "2026-12-26"
    c["last_run_note"] = (
        "round 758 = the 554th recorded run (the 00:30 cron firing, job 533878): the "
        "r757-close landing whole (35-commit push), the post-absorb visual-followups "
        "follow-up (ac1692fa) absorbed by TRUE merge then all five remote refs deleted, "
        "the delta gate 46/0 green on the on-pin host venv, the pins re-trued "
        "measurement-last (11,221 collected / 2,187 vitest stands / 2,698 files / 789,882 "
        "lines), the v1.2.307 same-version re-ship 1dd7239c 43,491,196 B five-home + "
        "offsite parity (vault re-seeded 301-307), the v1.2.307 tag landed and the "
        "Windows Release lane dispatched for the new EXE/MSI. Counter 553 -> 554."
    )
    COUNTER.write_text(json.dumps(c, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print("counter: runs_completed 553 -> 554, last_run 2026-12-26")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
