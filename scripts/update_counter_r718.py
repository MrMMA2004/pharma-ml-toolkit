#!/usr/bin/env python3
"""r718 — the owner's part29 absorb-all window (the 513th recorded run).

The interactive continuation directive ("Continue MASTER_PROMPT part29 —
not the housekeeping — all requests approved; use GitHub actions if
needed; absorb other branches into the main branch then delete other
branches; answer in English; push") on the eighteenth-rollback recovery
(a heavier shape: the venv, the depstore, the frontend node_modules and
the offsite all rebuilt). The ten-branch absorption executed whole, the
CI-red the r717 close-out left behind found and fixed, the pin true-ups
landed, the gates green, the same-version re-ship, the carrier truing.
The worklog R718 entry is already appended (appended directly this
round); this updater trues the counter 512 -> 513.
"""
import json
from pathlib import Path

ROOT = Path("/home/z/my-project")
COUNTER = ROOT / "scratch" / "data" / "100runs-counter.json"  # the freebuff reorg moved it
WORKLOG = ROOT / "worklog.md"

wl = WORKLOG.read_text(encoding="utf-8")
assert "r718 — the owner's absorb-all window" in wl, "worklog R718 entry missing"

data = json.loads(COUNTER.read_text(encoding="utf-8"))
assert data["runs_completed"] == 512, f"counter is {data['runs_completed']}, expected 512"

NOTE = (
    "round 718 = the 513th recorded run (the interactive part29 absorb-all seat "
    "at the owner's directive, 2026-12-18 — the eighteenth-rollback recovery, a "
    "heavier shape: the PAT + the root node_modules survived; the venv + the "
    "depstore + the frontend node_modules + the offsite ALL wiped and rebuilt; "
    "HEAD parked at the OLD absorbed ghost 2eb0ede, verified an ancestor of "
    "origin/main = 4d7bbdb8 the r717 close, reset --hard onto it, the 127 "
    "ghost-only files restored from the ghost blobs and secret-scanned CLEAN): "
    "THE DEFERRED CI VERIFICATION found r717's own ci.yml #807 CANCELLED "
    "(superseded) and #808 @ 4d7bbdb8 completed/FAILURE — main's CI was RED — "
    "root cause TS2348 in MLTrain.i18n.test.tsx (a bare vi.fn() is "
    "Mock<Procedure | Constructable>, not callable), reproduced under the exact "
    "CI lane and fixed, the build green end-to-end locally. THE TEN-BRANCH "
    "ABSORPTION (the owner's explicit order — absorb other branches into main "
    "then delete them): audit/project-health-20261215 (the Prisma v7 SQLite "
    "adapter migration, its smoke verified green — the R717-open Prisma "
    "decision closes ABSORBED) + freebuff/followups-r706 (the eight-commit "
    "followup set: the threading-backend fix, the shared save lane, the "
    "sklearn-1.10 logistic factories, the scratch reorganization) + all EIGHT "
    "dependabot branches — every non-main ref deleted, only origin/main "
    "remains. THE PIN TRUE-UPS the absorption owed (pin-sync red-first): "
    "scikit-learn 1.10.0 / rdkit 2026.9.3 / fastapi 0.168.0 / lightgbm 4.7.0 / "
    "xgboost 2.1.4 / catboost 1.2.10 across requirements + installer + CI "
    "literals; the scipy 1.18.1 bump REVERTED with pip ResolutionImpossible "
    "evidence (needs numpy>=2.0 against the stack's own numpy==1.26.4). THE "
    "COMPAT FIXES failing-first: the descriptors zero-heavy guard, the "
    "_IntegerLabelClassifier + tuner-fixture sklearn-1.10 tags MRO, the 24 "
    "reorganized TS probes' import depth, the save-lane test mocks, the "
    "lightgbm force_all_finite class. THE GATES: ten legs rc=0 x10 foreground "
    "(the api leg split three ways — api1a 125s + api1b 586s + api2 136s, all "
    "rc=0, the splits recorded honestly); the vitest battery 294 files / 2,044 "
    "tests green foreground + the registry 33 verified live + tsc rc=0. THE ZIP "
    "RITUAL: the same-version re-ship landed — 2,087 entries / 1,876 files / "
    "34,234,454 B, sha-256 a35aa6d383d452b, the five homes + the OFFSITE "
    "(rebuilt) byte-identical, zero leaks; the seven stray flags = the owner's "
    "upload-inbox + old download zips, dispositioned honestly, none deleted. "
    "THE CARRIERS re-trued measurement-last: SHIPPED_TEST_COUNT 10,789 -> "
    "10,795 (+6 over 626 files) / the component carrier 2,042 -> 2,044 (+2) / "
    "SHIPPED_FILE_COUNT 2,532 UNCHANGED / SHIPPED_SOURCE_LINES 746,091 -> "
    "746,558. NO-RELEASE stands — v1.2.296, no bump; Phase C (Export) stays "
    "the next part29 phase in the standing sequence; the push's own CI rides "
    "its own terminal per the never-predict rule"
)

data["runs_completed"] = 513
data["last_run"] = "2026-12-18"
data["last_run_note"] = NOTE
COUNTER.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print("counter 512 -> 513 (the note carries the whole window)")
print(json.loads(COUNTER.read_text())["runs_completed"])
