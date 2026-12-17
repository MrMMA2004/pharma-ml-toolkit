#!/usr/bin/env python3
"""r716 continuation — the double-seat reconciliation (the r289 precedent).

The 04:30-cron seat wrote the R716 ledger entry + counter 510 -> 511 at
21:30 UTC. The owner's part29 seat continued the SAME round afterwards with
the Phase A docs delta + the same-version re-ship + the carrier truing —
its "no re-ship owed (zero toolkit delta)" assessment was true at the first
write-time and is corrected by this continuation. The counter HOLDS at 511
(one round); the worklog gains the continuation paragraph; the counter note
gains the continuation clause. This file replaces the stomped first-draft
updater (its 510->511 assert could no longer run — the ledger already moved).
"""
import json
from pathlib import Path

ROOT = Path("/home/z/my-project")
COUNTER = ROOT / "scratch" / "100runs-counter.json"
WORKLOG = ROOT / "worklog.md"

CONT = """
**R716 CONTINUATION — the owner's part29 seat, the same round (the r289 double-seat precedent)**: the ledger above was written at the 04:30-cron seat's 21:30 close; the round continued at the owner's directive seat with part29 Phase A executed — the deliverable `pharma-ml-toolkit/docs/audits/BASELINE_AUDIT.md` (129 lines, the new audits directory: the live re-fetched baseline at 559f61a9 — branches/PRs/CI-links/zero-arena, the §1 file inventory verified live, the five-state roadmap statuses, the code-level confirmations, the explicit environment-limitation record) + the CHANGELOG r716 addendum + the RELEASE_READINESS R716 addendum. The toolkit docs delta OWED the same-version re-ship and it landed (`scripts/build_zip_r716.py`): fresh 1,874 files / 34,215,920 B, testzip OK, sha-256 496b142d, the six homes byte-identical (the five tracked + the offsite re-trued to the fresh bytes), proof files zero missing, composition violations zero, token-shape leaks zero — the two "stray" flags are the owner's upload-inbox zips (the inbox's own content, dispositioned honestly, not ship residue). The carriers re-trued measurement-last (the tracked census walk after the docs delta): SHIPPED_FILE_COUNT 2,529 -> 2,530 (+1 = the audit deliverable), SHIPPED_SOURCE_LINES 745,507 -> 745,667 (+160 = the audit's 129 + the two addenda), the test carrier 10,785 and the component carrier 2,041 unchanged; the web pins trued in `src/lib/toolkit-stats.ts` in the same close. The first ledger's "NO re-ship owed (zero toolkit delta)" assessment was true at ITS write-time and is corrected here — the delta landed later in the same round. NO-RELEASE stands — v1.2.296, no bump. The counter HOLDS at 511 (one round, two seats, one recorded run).

counter holds at 511.
"""

wl = WORKLOG.read_text(encoding="utf-8")
if "R716 CONTINUATION" not in wl:
    if not wl.endswith("\n"):
        wl += "\n"
    wl += "\n" + CONT
    WORKLOG.write_text(wl, encoding="utf-8")
    print("worklog continuation appended")
else:
    print("worklog continuation already present")

data = json.loads(COUNTER.read_text(encoding="utf-8"))
assert data["runs_completed"] == 511, f"unexpected counter state {data['runs_completed']}"
clause = (
    " ... THE R716 CONTINUATION at the owner's part29 seat (the r289 "
    "double-seat precedent): the Phase A deliverable "
    "docs/audits/BASELINE_AUDIT.md landed (the live baseline audit, the "
    "five-state roadmap statuses) + the CHANGELOG/RELEASE_READINESS r716 "
    "addenda, the toolkit docs delta owed and landed the same-version "
    "re-ship (fresh 1,874 files / 34,215,920 B testzip OK sha-256 "
    "496b142d, six homes byte-identical, zero leaks), the carriers "
    "re-trued measurement-last (files 2,529 -> 2,530 / lines 745,507 -> "
    "745,667; the test/component carriers unchanged), the web pins trued "
    "in the same close — the first write's zero-toolkit-delta assessment "
    "was true at its write-time, corrected by the continuation; the "
    "counter HOLDS at 511 (one round, two seats, one recorded run)"
)
if "R716 CONTINUATION" not in data["last_run_note"]:
    data["last_run_note"] = data["last_run_note"] + clause
    COUNTER.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n",
                       encoding="utf-8")
    print("counter note amended (holds at 511)")
else:
    print("counter note already amended")
