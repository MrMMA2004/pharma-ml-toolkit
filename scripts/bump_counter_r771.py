#!/usr/bin/env python3
"""Bump the 100runs counter to round 771 / run 566 (the r771 close-out)."""
import json
from pathlib import Path

P = Path("/home/z/my-project/scratch/data/100runs-counter.json")
data = json.loads(P.read_text(encoding="utf-8"))

assert data["runs_completed"] == 565, f"unexpected counter state: {data['runs_completed']}"
data["runs_completed"] = 566
data["last_run"] = "2026-12-28"
data["last_run_note"] = (
    "round 771 = the 566th recorded run (the three-seat absorption round + the "
    "interrupted-session close-out, the 2026-12-28 00:30 cron firing, trace "
    "1a1e5c662b0b8219): the three concurrent seats absorbed as TRUE merges by the "
    "cut-off prior session (part35 Phase-5 d52ca53a the ScenarioSummary validated "
    "engine + the pkpd-scenario template; fix 064edc9d the per-iteration dose "
    "closure-capture fix + the typed composite-trapezoid AUC + the CI-matrix "
    "dose-scenario regression; audit fd61d200 the whole-package backend inventory + "
    "the asset checksums + the staged-sidecar CI leg) — 11 commits ahead, never "
    "pushed; this session finished the close-out whole: the PAT found standing in "
    "the 600-mode credential store (never printed), the fetch green 11/0, the venv "
    "on pins (rdkit 2026.09.3 / torch 2.14.1+cpu — no drift, no repair), the dev "
    "server up green via the double-fork recipe (/api/health 200), the ledger "
    "repaired (the d-e gate's honest catch: the R770 worklog header written "
    "off-format so the pinned regex kept matching R769 — the header re-broken to "
    "the pinned shape, the R771 entry written in the same shape, the counter bumped "
    "in the same edit), the docs trued (FEATURES.md pkpd rows 15 files / 7,201 -> "
    "7,375 L the +174 scenario_summary engine, compartments.py 378 -> 527; "
    "CHANGELOG.md the round-771 lead entry; the web pins carried r771 re-true TEST "
    "11,415 / LINES 800,259 / FILE 2,772 / COMPONENT 2,266), the cut-off ship "
    "completed (build_zip_r771.py re-run: all five homes + the offsite vault "
    "byte-identical, testzip clean, the 16-file proof set present, 0 composition "
    "violations, 0 token-shaped leaks), the d-e leg green on the repaired ledger, "
    "and the 11 absorbed commits + the close-out commit pushed with the three "
    "absorbed branch refs deleted on the remote — origin/main the only branch "
    "again. NO tag, NO release, NO Windows dispatch — the owner's no-new-exe/msi "
    "directive honored. Counter 565 -> 566."
)

P.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print("counter bumped:", data["runs_completed"], "/ round 771")
