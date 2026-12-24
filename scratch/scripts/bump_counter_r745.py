#!/usr/bin/env python3
"""r745 — bump scratch/data/100runs-counter.json 540 -> 541 and append the
r745 worklog entry (the dependabot absorption sweep of the same directive)."""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path("/home/z/my-project")
COUNTER = ROOT / "scratch/data/100runs-counter.json"
ENTRY = ROOT / "scratch/r745_worklog_entry.md"
WORKLOG = ROOT / "worklog.md"

NOTE = (
    "round 745 = the 541st recorded run (the dependabot sweep under the same "
    "owner directive 'Absorb other branches into the main branch then delete "
    "other branches / Then finish all the remaining parts of MASTER_PROMPT "
    "part33 (all requests are approved)(commit and push to the main branch) / "
    "Use GitHub actions if needed / Answer in English / Push', trace "
    "1a2a2695d76d4cb1, continuing r744): all FIVE standing dependabot "
    "branches absorbed into main by true merges and deleted from the remote — "
    "github_actions/minor-and-patch-96004df8d7 (the rust-toolchain proposal "
    "absorbed with 1.120.0 REJECTED in the resolution per the r705/r725 "
    "documented nonexistent-version evidence, the workflows keeping the "
    "r394 @1.92.0 tauri-2.13 MSRV pin, YAML re-validated), pip/pharma-ml-"
    "toolkit/packaging/windows/minor-and-patch-03a9050b81 (tqdm 4.70.2 + "
    "meeko 0.9.0 + fastapi 0.168.3 + uvicorn 0.58.0 + python-multipart 0.0.37 "
    "kept; scipy 1.18.1 REJECTED per the r718/r719 pip ResolutionImpossible "
    "evidence against numpy 1.26.4 — the third re-proposal), pip/pharma-ml-"
    "toolkit/minor-and-patch-777c912663 (tqdm 4.70.2 kept; ruff 0.17.8 "
    "REJECTED per the ci.yml 0.17.1 pin the pyproject contract exists to "
    "match — the part30 phase-9 drift class), npm_and_yarn/minor-and-patch-"
    "f7fc1808c5 (the root web-wrapper group, 33 bumps, absorbed as-is, the "
    "root bun install resolved 372 packages), npm_and_yarn/pharma-ml-toolkit/"
    "frontend/minor-and-patch-b348c1ab67 (the frontend group — radix-tabs "
    "1.2.6 + playwright-test 1.66.1 — absorbed as-is); the bun locks for both "
    "trees trued in a follow-up commit; the gates on the final state: frontend "
    "tsc --noEmit exit 0, the merged feature battery 4 files / 47 tests "
    "green, test_requirements + test_frontend_services green 26 — the "
    "pin-rejection resolutions carried no drift; the Phase 6 Windows rebuild "
    "dispatched to the windows-release.yml workflow_dispatch on the pushed "
    "main (the frozen-backend release gate + the NSIS EXE + WiX MSI verdict "
    "riding that CI run's own evidence exactly as REMAINING_GAPS.md "
    "foretold); counter 540 -> 541"
)

data = json.loads(COUNTER.read_text(encoding="utf-8"))
assert data["runs_completed"] == 540, f"counter moved underneath: {data['runs_completed']}"
data["runs_completed"] = 541
data["last_run"] = "2026-12-23"
data["last_run_note"] = NOTE
COUNTER.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n",
                   encoding="utf-8")

text = WORKLOG.read_text(encoding="utf-8")
entry = ENTRY.read_text(encoding="utf-8")
if "## r745 —" not in text:
    if not text.endswith("\n"):
        text += "\n"
    WORKLOG.write_text(text + entry, encoding="utf-8")

print("counter:", data["runs_completed"])
print("worklog r745 appended:", "## r745 —" in WORKLOG.read_text(encoding="utf-8"))
