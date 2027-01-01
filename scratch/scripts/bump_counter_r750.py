#!/usr/bin/env python3
"""r750 — bump scratch/data/100runs-counter.json 545 -> 546, append the
r750 worklog entry, and add the REMAINING_GAPS r750 addendum (the close
ritual, the bump_counter_r748 shape)."""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path("/home/z/my-project")
COUNTER = ROOT / "scratch/data/100runs-counter.json"
WORKLOG = ROOT / "worklog.md"
GAPS = ROOT / "pharma-ml-toolkit/docs/QA/REMAINING_GAPS.md"

NOTE = (
    "round 750 = the 546th recorded run (the interactive continuation, trace "
    "1a2a57c837123b7d, the 'finish all the remaining parts of previous "
    "MASTER_PROMPTs / use GitHub actions if needed / push' directive): the "
    "fourth-recycle recovery + the part33 Phase-6 advance. The recycle had "
    "again rolled .git to the Nov-3 snapshot 2eb0ede (no origin, no "
    "credential file) with the December r749-close state in the tree and the "
    "counter at 545; the codified scratch/recover_stale_git.sh --audit ran "
    "the drill whole: PAT lane from the standing upload/GitHub_token.txt "
    "into scratch/.pat_credential (mode 600, never printed, validated live "
    "HTTP 200), origin re-added token-free, fetched — origin/main had "
    "ADVANCED past the previous session's 5cd3a248 to b6489449 (the r749 "
    "final close-out: the r749 close was pushed whole), the sentinel green "
    "(ff-line), the byte-level audit: 6,827 origin-tracked files, 127 "
    "missing-on-disk (restorable), exactly 1 divergent (the recycle's stale "
    "pre-part25 skills/microbiology-amr/SKILL.md — origin's newer 148-line "
    "version kept, the stale copy backed up), the 139 local-only files "
    "backed up (86M tar), reset --hard origin/main landed ZERO-LOSS "
    "(post-reset status: 0 dirty entries) — and the reset itself swept the "
    "recycle-returned ghost zips (the stale 103/105/106 set, tracked at the "
    "Nov-3 snapshot, gone in origin/main). The runtime restoration: .env "
    "recreated from the tracked template (the DATABASE_URL line, "
    "db/custom.db present), the venv rebuilt to pins via the canonical "
    "repair script — VENV-REPAIR-DONE (numpy 1.26.4 / torch 2.14.1+cpu / "
    "pharmaml 1.2.305 / fastapi 0.168.1) — the PySide6_Essentials "
    "platforms-payload reinstall (the wheel had landed without "
    "Qt/plugins/platforms/, the probe's class) then STUDIO-REPAIR-DONE "
    "(pyqtgraph 0.13.7), the MDAnalysis 2.11.0 + gridData + mda_xdrlib "
    "rides re-installed per the requirements pin, pyinstaller 6.22.3 "
    "verified. The five-home digest parity for v1.2.305 re-verified "
    "(eeff41bf, 34,700,499 B) and the offsite vault ~/pharma-ml-toolkit-"
    "zips/ re-seeded (301/302/304/305) after the recycle wiped it. The "
    "node_modules war root-sharpenned: the per-call-boundary reaper eats "
    "every in-project node_modules tree at each tool-call boundary (the "
    "nm_restore.sh-documented class) and next dev's TS auto-install against "
    "a corrupted npm cache gutted the tree + wedged the server — the "
    "depstore itself had fallen to the recycle, so it was rebuilt (app-nm "
    "605 + fe-nm 154 hardlinked entries), the npm cache swept, and the "
    "dev server relaunched warm + browser-verified whole (title/h1/tabs "
    "interactive, hscroll absent, vertical scroll live, zero page errors). "
    "The part33 Phase-6 advance: the five-width studio verification GREEN "
    "on the real surface (backend 8017 + Vite 5174 with the dev handshake "
    "token, the r459 launch pattern) — all of 1920/1440/1024/768/375: the "
    "10-workspace nav flex-wraps with no overflow and zero clipped "
    "buttons, the tab-anchored section menu opens from the active tab (5 "
    "stages) and closes on Escape at every width, vertical page scrolling "
    "works, zero page errors — evidence download/r750-studio-verify-"
    "w{width}.png; the §3.4/3.5 export-contract audit re-run fresh green "
    "(4 passed, tests/api/test_export_contract_audit.py); and the clean "
    "Windows rebuild dispatched at the current commit through the tag-"
    "re-point lane (v1.2.305 re-tagged onto the r750 close, the same-"
    "version re-ship precedent) with the Install Smoke to follow on the "
    "published assets. The honest remainder unchanged: the on-device human "
    "acceptance walk (the owner's own Windows machine). Counter 545 -> "
    "546."
)

WORKLOG_ENTRY = """
## r750 — the fourth-recycle recovery + the part33 Phase-6 advance: the PAT lane + the zero-loss reset onto the r749 final close b6489449 (the byte audit: 6,827 tracked / 1 stale divergent superseded / 127 restored), the venv to pins + MDAnalysis rides, the depstore rebuilt after the recycle (the per-call-boundary reaper root-sharpenned), the five-width studio verification GREEN whole, the §3.4/3.5 export-contract audit fresh-green, and the clean Windows rebuild dispatched through the tag re-point

Directive (the interactive continuation, trace 1a2a57c837123b7d): "finish all the remaining parts of previous MASTER_PROMPTs (check from scratch and rely on previous reports) / use GitHub actions if needed / answer in English / push."

**The recovery whole (the fourth firing of the class).** The recycle again left the tree at the December state with .git at the Nov-3 snapshot `2eb0ede` (no origin, no credential file); the counter survived in the tree at 545 — the r749 close had been pushed whole, so the drill's fetch found `origin/main` ADVANCED to `b6489449` (the r749 final close-out) past the `5cd3a248` the prior session's probe had seen. The codified `scratch/recover_stale_git.sh --audit` ran the whole lane: PAT stored to `scratch/.pat_credential` (mode 600, never printed, validated live HTTP 200), origin re-added token-free, fetch clean, sentinel green (ff-line). The byte-level audit: 6,827 origin-tracked files — 127 missing-on-disk (restored by the reset), exactly ONE divergent (the recycle's stale pre-part25 `skills/microbiology-amr/SKILL.md`, superseded by origin's newer 148-line version, the stale copy backed up), 139 local-only files backed up (86M tar). `reset --hard origin/main` landed ZERO-LOSS — the post-reset status: 0 dirty entries — and the reset itself swept the recycle-returned ghost zips (the stale 103/105/106 set, tracked at the Nov-3 snapshot, absent from origin/main).

**The runtime restoration.** `.env` recreated from the tracked template (the `DATABASE_URL=file:./db/custom.db` line; `db/custom.db` present). The venv rebuilt to pins via the canonical `scratch/shell/venv_repair.sh` — VENV-REPAIR-DONE (numpy 1.26.4 / torch 2.14.1+cpu / matplotlib 3.10.9 / openpyxl 3.1.5 / pharmaml 1.2.305 / fastapi 0.168.1 / uvicorn 0.57.0) — the PySide6_Essentials wheel had landed WITHOUT its `Qt/plugins/platforms/` payload (the probe caught the class; the force-reinstall restored the full plugin set) then STUDIO-REPAIR-DONE (PySide6 6.8.3, pyqtgraph 0.13.7), the MDAnalysis 2.11.0 + gridData + mda_xdrlib rides re-installed per the requirements pin, pyinstaller 6.22.3 verified. Five-home digest parity for v1.2.305 re-verified (`eeff41bf`, 34,700,499 B — repo download/, toolkit download/, toolkit dist-archive/, upload/, and the offsite vault `~/pharma-ml-toolkit-zips/` re-seeded with the riding 301/302/304/305 after the recycle wiped it).

**The node_modules war, root-sharpenned.** The per-call-boundary reaper eats every in-project node_modules tree at EACH tool-call boundary (the `nm_restore.sh`-documented class) — and this recycle had also wiped the `/home/z/.depstore` hardlink store the protocol depends on. The depstore was rebuilt from fresh installs (app-nm 605 + fe-nm 154 hardlinked entries), the corrupted npm cache swept (its EEXIST/ENOENT state had made next dev's TS auto-install gut the tree and wedge the server), and the dev server relaunched warm and browser-verified whole: title/h1 render, the tab set interactive, no horizontal scroll, vertical scrolling live, zero page errors.

**The part33 Phase-6 advance (the honest remainder's executable half).** (1) The five-width studio verification on the REAL surface — backend 8017 (the `pharmaml.api.server` serve lane) + Vite 5174 with the dev handshake token, the r459 launch pattern: at ALL of 1920/1440/1024/768/375 — the 10-workspace nav flex-wraps with no overflow and zero clipped buttons, the tab-anchored section menu opens from the active tab (5 stages) and closes on Escape at every width, vertical page scrolling works, zero page errors — evidence `download/r750-studio-verify-w{width}.png`. (2) The §3.4/3.5 export-contract audit re-run fresh-green (4 passed, `tests/api/test_export_contract_audit.py` — the exported bytes/headers/MIME/provenance/SHA-256 contract). (3) The clean Windows EXE/MSI rebuild at the CURRENT commit dispatched through the tag-re-point lane — v1.2.305 re-tagged onto the r750 close (the same-version re-ship precedent, r721) — which re-runs the full Windows Release pipeline (all Linux gates + the Tauri/NSIS/MSI build) on a clean windows-2022 runner and attaches the fresh assets to the published release; the Windows Install Smoke dispatch on the published assets follows. The web frontend typecheck lane rode the r749 close's green; the local web preview verified whole. The genuinely human half — the on-device acceptance walk on the owner's own Windows machine — stays BLOCKED, honestly.

**R750 — the 546th recorded run (this window's close):** the fourth-recycle recovery whole (PAT lane, zero-loss reset, ghost sweep, five homes + vault, venv to pins + rides, depstore rebuilt, dev server warm + browser-verified), the part33 §6.2 web five-width verification GREEN, the §3.4/3.5 export audit fresh-green, the clean Windows rebuild dispatched through GitHub Actions at the current commit; counter 545 -> 546.
"""

GAPS_ADDENDUM = """
## Part 33 Phase 6 — the r750 advance (the executable half of the remainder)

7. **The r750 interactive continuation closed the browser-verifiable
   remainder and dispatched the Windows rebuild.**  The five-width
   workspace-navigation verification is now GREEN on the real studio
   surface (FastAPI backend + Vite dev frontend with the startup
   handshake token): at all of 1920/1440/1024/768/375 the 10-workspace
   nav flex-wraps with no overflow and zero clipped buttons, the
   tab-anchored section menu opens from the active tab (5 stages) and
   closes on Escape at every width, normal vertical scrolling works, and
   the pages carry zero console/page errors — evidence
   `download/r750-studio-verify-w{width}.png`.  The §3.4/§3.5
   export-contract audit re-ran fresh-green (4 passed,
   `tests/api/test_export_contract_audit.py`: exported bytes, file
   headers, MIME type, filename extension, provenance, and SHA-256).
   The clean Windows EXE/MSI rebuild at the current commit was
   dispatched through the tag-re-point lane (v1.2.305 re-tagged onto the
   r750 close, the same-version re-ship precedent) — the Windows
   Release workflow re-runs every Linux-compatible gate plus the
   Tauri/PyInstaller/NSIS/WiX packaging on a clean windows-2022 runner
   and attaches the fresh assets to the published release, with the
   Windows Install Smoke lane to follow against the published assets
   (the BLK-1 clean-machine mechanics: asset digests, Defender scan,
   both installers' silent install, the installed sidecar's live
   handshake/health, host launch, uninstall, and the in-place upgrade
   leg).  Still BLOCKED, honestly: the on-device human acceptance walk
   on the owner's own Windows machine (CPU telemetry on real firmware,
   the NVIDIA-capable host, the desktop-stability lane) — a runner
   cannot substitute for the owner's hardware.
"""

COUNTER_NOTE_KEY = "last_run_note"


def main() -> None:
    data = json.loads(COUNTER.read_text())
    assert data["runs_completed"] == 545, data["runs_completed"]
    data["runs_completed"] = 546
    data["last_run"] = "2026-12-24"
    data[COUNTER_NOTE_KEY] = NOTE
    COUNTER.write_text(json.dumps(data, indent=2) + "\n")

    with WORKLOG.open("a") as f:
        f.write(WORKLOG_ENTRY.strip() + "\n")

    with GAPS.open("a") as f:
        f.write(GAPS_ADDENDUM.strip() + "\n")

    print("bump: 545 -> 546, worklog r750 appended, REMAINING_GAPS addendum appended")


if __name__ == "__main__":
    main()
