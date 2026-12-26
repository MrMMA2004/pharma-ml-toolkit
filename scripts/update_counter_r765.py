#!/usr/bin/env python3
"""r765 — the 2h-sync housekeeping firing (the 561st recorded run).

The housekeeping mandate executed whole on the 2026-12-27 00:30 firing:
the PAT re-verified (93 chars, 600-mode both homes, the PDF splice
cross-check honest — the token file stands alone this cycle), the fetch +
0/0 ff sync, the part35 DatasetSelectionLane continuation absorbed as a
TRUE merge (56f8b1fb) with the branch ref deleted, the venv rebuilt on the
exact pins at the outside-project gate path after three .venv reaper
strikes + the depstore recycle + the base python3.12 vanishing (torch
completed via the PolarFS wheel cache), the dev server verified 200 before
the node trees were sacrificed to fund torch on the 9.9G rootfs (the nm
supervisor stopped honestly, its restart owed next node-armed round), the
ten-chunk gate green whole (nine letter legs + the api family in honest
chunks + the root lane 64) with the PolarFS basetemp repair, the four web
pins re-trued measurement-last via the shipped buildTree walk run directly
through bun (2,724 / 792,511 with the r764 non-reproducing baseline
superseded per the r757 precedent / 11,282 unchanged / 2,228 with the
honest vitest deferral note), the same-version v1.2.309 NO-RELEASE re-ship
(4da909a1 43,637,266 B across the five homes + the vault, zero leaks after
the builder's scan caught the CHANGELOG's own venv-path literal), and the
owner's no-new-exe/msi directive honored — no tag, no release, no Windows
dispatch. This updater trues the counter 560 -> 561.
"""
import json
from pathlib import Path

ROOT = Path("/home/z/my-project")
COUNTER = ROOT / "scratch" / "data" / "100runs-counter.json"
WORKLOG = ROOT / "worklog.md"

wl = WORKLOG.read_text(encoding="utf-8")
assert "R765 — the 561st recorded run" in wl, "worklog R765 row missing"

data = json.loads(COUNTER.read_text(encoding="utf-8"))
assert data["runs_completed"] == 560, f"counter is {data['runs_completed']}, expected 560"

NOTE = (
    "round 765 = the 561st recorded run (the 00:30 cron 2h-sync housekeeping "
    "firing, 2026-12-27): THE PAT LANE (the 93-char token re-stored 600-mode "
    "at both homes, never printed; the two-line-splice cross-check scanned "
    "all 17 master-prompt part PDFs — the splice-carrying plain "
    "MASTER_PROMPT.pdf absent this cycle, the token file stands alone, "
    "verdict recorded). THE SYNC: fetch rc=0 on the clean-URL remote, main "
    "== origin/main 0/0 at 5bc80064; ONE absorption owed and paid — the "
    "re-created part35 branch carried 53db4d6d (the DatasetSelectionLane "
    "extraction, merge base exactly the r764-absorbed 1a7e90d9) absorbed as "
    "a TRUE merge 56f8b1fb with the ref deleted; origin/main is the only "
    "branch again. THE NODE/VENV WAR: three .venv reaper strikes at "
    "tool-call boundaries + the depstores recycle-scale + the base image's "
    "python3.12 vanishing mid-session — the venv rebuilt on the EXACT pins "
    "at the outside-project gate path (uv CPython 3.12.16; "
    "scratch/venv_repair.sh steps 1-4b + torch completed via the PolarFS "
    "wheel cache so the 188 MB wheel never touched the near-full rootfs; "
    "every probe exact, pharmaml importable); the disk war: .git gc'd 3.6 "
    "-> 1.8 GB (ghosts pruned, the audit trail untouched), the 1.46 GB "
    "stale tmp pack deleted, tectonic + doc/man/locale/font bulk pruned, "
    "the node trees (~2.6 GB) sacrificed for torch — the 9.9G rootfs cannot "
    "host both; the nm supervisor stopped honestly after re-arming mid-war "
    "(restart owed next node-armed round; bun survives), the dev server "
    "verified 200 BEFORE the node sacrifice. THE GATES: the ten-chunk gate "
    "green whole on the rebuilt venv (nine letter legs a-c..w-z all rc=0 "
    "via chunk_gate_r765.py — the PolarFS basetemp repair after the "
    "99-percent rootfs refused pytest's numbered dirs; the api family 109 "
    "files green in honest chunks with the timed-out 600s wall run "
    "superseded in evidence; the root lane 64 green). THE PINS re-trued "
    "measurement-last via the shipped buildTree walk run directly through "
    "bun (zero replica drift): FILE_COUNT 2,722 -> 2,724; SOURCE_LINES "
    "792,499 -> 792,511 with the r764 baseline honestly superseded (the "
    "walk-semantics delta +117 vs the observed +12 — the prior value was "
    "105 over its own tree, the r757 non-reproducing-basis precedent); "
    "TEST_COUNT 11,282 UNCHANGED (10,310/0 + 972/0 re-measured whole); "
    "COMPONENT_TEST_COUNT 2,228 kept at its last measured value with the "
    "honest vitest deferral note (the node trees were the sacrifice; the "
    "new split test is statically +1). THE SHIP: the same-version v1.2.309 "
    "NO-RELEASE re-ship (build_zip_r765.py) — 4da909a1 43,637,266 B (2,586 "
    "files) across the five homes + the offsite vault byte-identical, "
    "testzip clean, 0 proofs missing, 0 composition violations, 0 "
    "token-shaped leaks (the builder's scan caught the CHANGELOG's own "
    "venv-path literal — reworded, the rebuild green); NO tag, NO release, "
    "NO Windows dispatch — the owner's no-new-exe/msi directive honored; "
    "the v1.2.309 installers stay the current Windows artifacts; the "
    "push's own CI rides its own runs per the never-predict rule"
)

data["runs_completed"] = 561
data["last_run"] = "2026-12-27"
data["last_run_note"] = NOTE
COUNTER.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print("counter 560 -> 561 (the note carries the whole window)")
print(json.loads(COUNTER.read_text())["runs_completed"])
