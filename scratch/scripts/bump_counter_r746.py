#!/usr/bin/env python3
"""r746 — bump scratch/data/100runs-counter.json 541 -> 542 and append the
r746 worklog entry (the part33 Phase 6 release window of the same directive)."""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path("/home/z/my-project")
COUNTER = ROOT / "scratch/data/100runs-counter.json"
ENTRY = ROOT / "scratch/r746_worklog_entry.md"
WORKLOG = ROOT / "worklog.md"

NOTE = (
    "round 746 = the 542nd recorded run (the part33 Phase 6 release window under "
    "the same owner directive, trace 1a2a2695d76d4cb1, continuing r744+r745): the "
    "v1.2.305 pump across every carrier atomically (VERSION, pyproject, "
    "pharmaml.__version__, the frontend package.json + lock, tauri.conf.json, "
    "Cargo.toml, version_info quadruples + strings, sbom.cdx.json, version.ts, "
    "toolkit-version.ts, FEATURES' inventory line, both READMEs' badges + "
    "release-record links; the packaging static gate 29/31 with the two FAILs the "
    "documented Linux-venv boundary); the 8 notebooks' version prints trued to "
    "1.2.305 (the freshness gate answering [], the full re-execution riding the "
    "next full-stack window -- this venv lost the pinned scientific stack to the "
    "janitor class, rdkit absent, the SHIPPED_TEST_COUNT census pin keeping its "
    "r739 provenance with that reason recorded); the web pins re-trued "
    "measurement-last on the merged tree (the full frontend battery 310 files / "
    "2,151 tests green in ONE run, +7/+42 vs r743; the staged census 2,620 files "
    "/ 774,153 lines per the census walk, +7/+3,759 vs r739; the three pins "
    "2114->2151, 2613->2620, 770394->774153); the ship whole (tools/build_zip.py: "
    "pharma-ml-toolkit-v1.2.305.zip 34,700,499 B, 2,182 entries / 1,968 files, "
    "scrub 0, leaks 0, nested zips NONE -- byte-identical across the four homes "
    "download/ + toolkit download/ + toolkit dist-archive/ + upload/ with the "
    "offsite vault re-seeded, digest parity one unique sha-256 across five; the "
    "source-archive variant 42,409,307 B testzip OK held for the release lane's "
    "own attachment; v1.2.298 + v1.2.299 retired per the three-window "
    "discipline); the gates at the pump commit (test_version_carriers + "
    "test_build_zip_safety + test_release_audit 53 green, test_checkpoint_tooling "
    "green after the token-free origin remote restored, the standalone "
    "portability profile failing only on the environmental rdkit-absence class); "
    "the Phase 6 ride (the Windows Release lane dispatched BOTH as "
    "workflow_dispatch on the pushed main AND via the v1.2.305 tag riding this "
    "close so the tag-built lane produces the new EXE/MSI + frozen sidecar "
    "against this exact commit, the Install Smoke lane dispatched on the "
    "published v1.2.305 release, the lanes' verdicts riding their own runs); "
    "counter 541 -> 542"
)

data = json.loads(COUNTER.read_text(encoding="utf-8"))
assert data["runs_completed"] == 541, f"counter moved underneath: {data['runs_completed']}"
data["runs_completed"] = 542
data["last_run"] = "2026-12-23"
data["last_run_note"] = NOTE
COUNTER.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n",
                   encoding="utf-8")

text = WORKLOG.read_text(encoding="utf-8")
entry = ENTRY.read_text(encoding="utf-8")
if "## r746 —" not in text:
    if not text.endswith("\n"):
        text += "\n"
    WORKLOG.write_text(text + entry, encoding="utf-8")

print("counter:", data["runs_completed"])
print("worklog r746 appended:", "## r746 —" in WORKLOG.read_text(encoding="utf-8"))
