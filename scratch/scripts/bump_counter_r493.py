#!/usr/bin/env python3
"""R493 counter bump: 288 -> 289 (the round record rides last_run_note)."""
import json
from pathlib import Path

P = Path("/home/z/my-project/scratch/data/100runs-counter.json")
d = json.loads(P.read_text())
assert d["runs_completed"] == 288, d["runs_completed"]
d["runs_completed"] = 289
d["last_run"] = "2026-12-13"
note = open("/tmp/r493_note.txt").read().strip()
d["last_run_note"] = note
P.write_text(json.dumps(d, indent=2, ensure_ascii=False) + "\n")
print("counter:", d["runs_completed"])
