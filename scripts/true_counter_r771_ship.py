#!/usr/bin/env python3
"""True the counter's round-771 note with the final-truing ship facts."""
import json
import re
from pathlib import Path

P = Path("/home/z/my-project/scratch/data/100runs-counter.json")
data = json.loads(P.read_text(encoding="utf-8"))
note = data["last_run_note"]

old = (
    "the cut-off ship completed (build_zip_r771.py re-run: all five homes + the "
    "offsite vault byte-identical, testzip clean, the 16-file proof set present, "
    "0 composition violations, 0 token-shaped leaks)"
)
new = (
    "the cut-off ship completed and then trued FINAL (the interleaved close-out's "
    "4d675a19 ship predated the round's own docs truing -- the shipped CHANGELOG "
    "still led with round 770 -- so the r307 rule fired once more: the final "
    "rebuild 43,799,535 B / 2,634 files / sha-256 c1220983235916264311a39a712e5898b677bf22cf7b6d520b2e87f1c44a71b0, "
    "byte-identical across all five homes + the offsite vault, testzip clean, the "
    "16-file proof set present, 0 composition violations, 0 token-shaped leaks, "
    "the shipped zip re-verified to carry the trued CHANGELOG/FEATURES whole)"
)
assert old in note, "expected ship sentence not found in the counter note"
data["last_run_note"] = note.replace(old, new)
P.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print("counter note trued; round:", re.search(r"round (\d+)", data["last_run_note"]).group(1))
