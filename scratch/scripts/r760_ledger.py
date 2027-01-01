#!/usr/bin/env python
"""r760 close: append the R760 worklog entry + bump the 100runs counter
555 -> 556 (the verification + install-smoke dispatch firing)."""
from __future__ import annotations

import json
from pathlib import Path

REPO = Path("/home/z/my-project")
WORKLOG = REPO / "worklog.md"
COUNTER = REPO / "scratch/data/100runs-counter.json"

ENTRY = (
    "\n**R760 — the 556th recorded run (the MASTER_PROMPT-2h-sync-100x cron firing, "
    "2026-12-26 04:30 +08:00, job 533878 — the verification + the install-smoke dispatch "
    "firing):** (1) **The state whole:** HEAD == origin/main == `04cc4021` post-fetch (the "
    "r759 close-out standing as the tip, zero new commits from the concurrent writer), "
    "origin/main the only branch (zero new arena/* refs — the absorb-then-delete invariant "
    "holds), the PAT lane verified (93-char fine-grained token in `scratch/.pat_credential`, "
    "mode 600, never printed — the askpass helper's durable exec bit riding the r759 "
    "close-out commit), the on-pin host venv probed whole (rdkit 2026.09.3 / torch "
    "2.14.1+cpu / MDAnalysis 2.11.0 / pharmaml importable) — no drift, no repair. (2) **The "
    "archive parity:** the v1.2.307 archive verified BYTE-IDENTICAL (sha256 `b6ba754e` "
    "43,494,438 B) across all FIVE homes + the offsite vault — the r307 no-tree-change "
    "rule holding (the tree unchanged since the r759 close; the `04cc4021` ledger commit "
    "touched no toolkit content, so no re-ship and no pins churn). (3) **The verification "
    "pass:** the focused seven-file session (the r759 repairs' whole surface: "
    "test_cli_predict_card + test_phase6_observability_durability + the five converted "
    "logging suites) green rc=0 on the on-pin host venv; the collection census pin 11,221 "
    "standing (no tree delta); the vitest pin 2,187 standing (zero frontend drift). (4) "
    "**The dev-server leg:** the dev_daemon.py double-fork boot green, the front page HTTP "
    "200 (5.4 s warm), then the intentional stop + the .next reap (the disk handed back at "
    "89%). (5) **The install-smoke dispatch:** the Windows Install Smoke workflow_"
    "dispatched on main (run 51844034770 at `04cc4021`) against the published assets (the "
    "v1.2.307 release carrying PharmaML_Studio_Setup_v1.2.307.exe 651,387,009 B + "
    "PharmaML_Studio_v1.2.307.msi 857,938,034 B + manifest + SBOM + checksums per the r759 "
    "close-out) — the release-acceptance lane the standing protocol foretells riding its "
    "own run. Counter 555 -> 556."
)


def main() -> int:
    wl = WORKLOG.read_text(encoding="utf-8")
    if "R760 — the 556th recorded run" not in wl:
        if not wl.endswith("\n"):
            wl += "\n"
        wl += ENTRY + "\n"
        WORKLOG.write_text(wl, encoding="utf-8")
        print("worklog.md: R760 entry appended")

    c = json.loads(COUNTER.read_text(encoding="utf-8"))
    assert c["runs_completed"] == 555, f"counter at {c['runs_completed']}, expected 555"
    c["runs_completed"] = 556
    c["last_run"] = "2026-12-26"
    c["last_run_note"] = (
        "round 760 = the 556th recorded run (the 04:30 cron firing, job 533878): the "
        "verification + install-smoke dispatch firing — HEAD == origin/main == 04cc4021 "
        "post-fetch with zero new commits and zero new arena/* refs (the absorb-then-"
        "delete invariant holds); the venv on-pin (rdkit 2026.09.3 / torch 2.14.1+cpu / "
        "MDAnalysis 2.11.0 / pharmaml importable, no repair); the v1.2.307 archive "
        "verified byte-identical b6ba754e 43,494,438 B across the five homes + the "
        "offsite vault (no tree change since the r759 close — no re-ship, no pins churn); "
        "the focused seven-file session green rc=0 (the r759 repairs' whole surface) with "
        "the 11,221 / 2,187 pins standing; the dev-daemon HTTP 200 boot (5.4 s warm) then "
        "the intentional stop + .next reap; the Windows Install Smoke dispatched on main "
        "(run 51844034770) against the published v1.2.307 assets (EXE 651,387,009 B + MSI "
        "857,938,034 B) — the verdict rides its own run. Counter 555 -> 556."
    )
    COUNTER.write_text(json.dumps(c, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print("counter: 555 -> 556, live note trued")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
