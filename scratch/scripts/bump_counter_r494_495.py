#!/usr/bin/env python3
"""R494+R495 counter bump: 289 -> 291 (the two-run one-window firing;
the round record rides last_run_note)."""
import json
from pathlib import Path

P = Path("/home/z/my-project/scratch/data/100runs-counter.json")
d = json.loads(P.read_text())
assert d["runs_completed"] == 289, d["runs_completed"]
d["runs_completed"] = 291
d["last_run"] = "2026-12-13"
note = open("/home/z/r494_r495_note.txt").read().strip()
d["last_run_note"] = note
P.write_text(json.dumps(d, indent=2, ensure_ascii=False) + "\n")
print("counter:", d["runs_completed"])
