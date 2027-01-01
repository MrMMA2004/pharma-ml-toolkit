#!/usr/bin/env python3
"""R442 terminal reconciliation: append the second session's verified
corrections to the R442 worklog entry (the r440 absorb-correction pattern:
never rewrite the concurrent session's text — append the deltas with the
on-disk evidence)."""
from pathlib import Path

WORKLOG = Path("/home/z/my-project/worklog.md")

APPEND = """

**THE TERMINAL RECONCILIATION (the second session's verified deltas, appended at the round's close — the r440 absorb-correction pattern: the concurrent entry above stands, these are the corrections the on-disk evidence adds):** (1) **the gate's true first-pass record** (the state file `/tmp/chunkgate_r442_state.txt`, the second session's own run): a-c rc=0 193s / **d-e rc=-9 at 33s (the kill class, not green)** / f-g rc=0 143s / **h-l rc=1 — a REAL catch: `test_leakage.py::test_shipped_tree_carries_no_absolute_home_paths` failed on `CHANGELOG.md` + `docs/RELEASE_READINESS.md` carrying the literal `/home/z/` prefix (the rollback-17 recovery prose named `/home/z/.depstore/` in the addenda — the leakage guard did exactly its job)** → scrubbed to the tilde-form (`~/.depstore/`) per the LEAKAGE_AUDIT convention and the guard re-proven **5/5 green** in isolation / m-o rc=0 183s (the known `fits` tail) / p rc=0 98s / q-s rc=0 120s / t-v rc=0 130s / w-z rc=1 (the janitor class) / **api rc=-9 at ~1074s (the kill class)**. **The isolation re-runs**: d-e **rc=0** (138 tests); w-z re-proven green in short chunks in-tree (SessionReport 33+1skip, Preview+Ligand 17, parity-classes 14+43) **plus** the five non-parity w-z files **77 green incl. the new `test_workflow_contract_r442.py` 10/10** — complementing the concurrent entry's escape-home run (100+1skip) — and **api rc=0 in 1074s** (`scratch/scripts/api_rerun_r442.py`, the log at `/tmp/api_r442_rerun.log`; the TestMLExplain first-pass "failures" were kill-induced mid-write state, zero real failures). (2) **the lines pin re-trued measurement-last: 702,354 → 702,403** — the concurrent entry's pin predated the ride-25 absorption edits (the register's Round 442 section + the readiness bullet + the CHANGELOG sentence = +49 walk lines); the census re-walked at the terminal tree: **2,289 files / 702,403 lines** (the file count stands); `src/lib/toolkit-stats.ts` carries the re-true + the provenance note; the docs INDEX re-run with the canonical `tools/build_docs_index.py` — **13 modules / 975 symbols, zero diff** (the first attempt with the stale `scratch/` copy produced a spurious 31-line diff and was reverted before commit). (3) **the terminal re-ship supersedes the concurrent build**: `scratch/shell/ship_r442.sh` re-run after the re-true — **32,019,117 B / 1,835 entries / sha256 `881df1f9b949146d062a1ef59eb789097e858e93c8764d43a4443cf3e6df6ab5`**, the six homes byte-identical + testzip ×6 FIRST-PASS (the declared size coincides with the concurrent build's; the sha differs — the terminal tree's +49 doc lines + the pin annotation are the delta); the ship script's closing echo now reads "SHIP R442 COMPLETE" (the sed-leftover label repaired forward; the run log itself still printed the old label — the artifact identity is proven by the sha256, never the label). (4) **the housekeeping standing-set verified this close**: the PAT disk-only (mode 600, never printed), origin/main == main at the reconciliation base `44d27560`, no arena refs, the venv pins standing (numpy 1.26.4 / torch 2.14.1+cpu / matplotlib 3.10.9 / pharmaml 1.2.296 editable), the dev daemon healthy (GET / 200 after the `nm_restore.sh --dev` respawn), CI at the R441 terminal green (47860985284 pen-ride 25 + 47812441292 CI + 47812441529 Push, all success). The counter stands at **238** (the concurrent session's bump); this reconciliation rides the same round.
"""

data = WORKLOG.read_text(encoding="utf-8")
if "THE TERMINAL RECONCILIATION" not in data:
    with open(WORKLOG, "a", encoding="utf-8") as fh:
        fh.write(APPEND)
    print("worklog: reconciliation appended")
else:
    print("worklog: already present")
d = WORKLOG.read_text(encoding="utf-8")
print("verified:", "881df1f9b949146d" in d, "| 702,403" , "702,403" in d)
