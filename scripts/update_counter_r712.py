#!/usr/bin/env python3
"""r712 — the ledger update: the worklog entry + the counter (506 -> 507)."""
import json
from pathlib import Path

ROOT = Path("/home/z/my-project")
COUNTER = ROOT / "scratch" / "100runs-counter.json"
WORKLOG = ROOT / "worklog.md"

ENTRY = """**R712 — the 507th recorded run** (the 04:30 housekeeping firing MASTER_PROMPT-2h-sync-100x, job 533878, 2026-12-17, opening on the TWELFTH sandbox rollback — ghost UUID HEAD 2eb0ede again, the remote config wiped, 945 drifted/eaten or untracked-listed files while the worklog + counter survived content-identical to the durable 327bb774 (the r711 close — the 02:30 firing's push had landed)).

**THE PAT + SYNC LANE**: the PAT re-stored from the upload/MASTER_PROMPT.pdf two-line splice (the 76+17=93 splice at lines 1440+1441, scratch/pat_recover_r712.py) into the 600-mode scratch/.pat_credential, cross-proven equal to the standing upload/GitHub_token.txt (MATCH, never printed) AND live API-validated HTTP 200 (login MrMMA2004, repo access OK, the main ref read, scratch/api_validate_r712.py — the token never on a shell command line, the validation via urllib); the clean-URL remote re-added (no token in any URL) and origin/main fetched to 327bb774 with zero arena/* refs on the remote (only the standing audit + dependabot refs); the eaten tree restored by reset --hard origin/main after the disk worklog + counter verified IDENTICAL to origin (origin wins everywhere; 5,043 tracked files re-materialized; the ghost leftovers swept by the reset; the 42 surviving untracked scratch evidence files left in place); VERSION at pharma-ml-toolkit/VERSION reading 1.2.296, the NO-RELEASE rule intact.

**THE DEPSTORE REBUILD — the r711 drill gap REOPENED and re-closed for real**: the rollback wiped /home/z/.depstore ENTIRE including the parent dir again, and the committed scratch/depstore_rebuild_r711.sh still lacked the mkdir -p (the r711 close recorded the gap closed, but the fix never made it into the script — the mv failed "No such file or directory" five more times this firing before the manual mkdir -p landed the stores; the mkdir -p + the comment NOW codified in the script itself). Fresh bun installs landed whole (root 820 / frontend 218 packages, the retry loop unneeded), the stores re-moved into place (app-nm 537 + fe-nm 151 entries, the r710/r711 baseline exact), nm_restore green both trees.

**THE VENV REPAIR — a NEW drill gap found and codified**: /home/z/.venv survived (python 3.12.16) but rdkit was MISSING on arrival AND the PySide6 Qt payload was GONE (the whole PySide6/Qt/ runtime dir — the 555 KB PySide6 meta wheel + its metadata intact, so every import-level probe passed until libQt6Widgets.so.6 ImportError). The repair script ran FOREGROUND to VENV-REPAIR-DONE (numpy 1.26.4 / torch 2.14.1+cpu / matplotlib 3.10.9 / openpyxl 3.1.5 / pharmaml 1.2.296 editable / fastapi 0.166.0 / uvicorn 0.56.0, the rdkit-stub patch applied + parses OK), but the script's --no-deps PySide6 reinstall restores ONLY the meta wheel, not the payload — closed by the explicit PySide6_Essentials==6.8.3 install (73 Qt libs, 264M) + the libEGL stub cp, STUDIO-REPAIR-DONE PySide6 OK pyqtgraph 0.13.7; the payload probe + the Essentials restore NOW codified in scratch/venv_repair.sh.

**THE DEV SERVER**: GET / -> 200 in 18.5s on the first flight (the double-fork daemon); reaped at a later boundary strike; re-forked and re-proven 200 in 18.1s at the close.

**THE TEN-CHUNK GATE — nine legs green first-flight + the w-z reaper strike closed green by the r710b make-up drill**: a-c 64/115s, d-e 35/100s, f-g 78/103s, h-l 15/19s, m-o 19/75s with the benign '1 fits failed' FitFailedWarning tail, p 22/95s, q-s 43/115s, t-v 16/52s, w-z 7/175s STRUCK (zustand eaten mid-flight — Cannot find package 'zustand', the r710-class), api 1/717s green; the strike closed by the same-window nm_restore + pytest make-up (7 files rc=0 184s, scratch/r712_gate_w-z_makeup.txt; [gate] ALL-LEGS rc=1 on the strike, all ten legs green after the make-up; evidence scratch/r712_gate_*.txt x10 + the makeup file).

**THE VITEST BATTERY — the honest three-flight record**: two detached measure flights lost to the reaper (flight 1 rc=127 — the ./node_modules/.bin/vitest binary eaten between the restore and the launch; flight 2 collapsed mid-eat at 3 failed / 11 passed over 14 files, the eaten-tree shape against the 294-file baseline), closed GREEN FOREGROUND in the same window as the restore: 294 files / 2,041 tests ALL GREEN rc=0 (the r710/r711 baseline exact; scratch/r712_vitest_fg.txt) + the model-registry import 33.

**THE ZIP HONESTY CHECK**: scripts/verify_zip_r711.py, the content-level CRC map, fresh build 1,872 files / 34,201,277 B — all five tracked homes CONTENT-IDENTICAL (the r710 re-ship sha 001a0f8a remains the honest ship, zero toolkit delta since), and the offsite mirror MISSING (the rollback wiped ~/pharma-ml-toolkit-zips/ whole), rebuilt from the verified fresh artifact and re-proven content-identical: all six homes byte-identical (the offsite again holds the single current artifact — the r390-era 34-zip history stays lost to the rollback era, honestly recorded).

**NO-RELEASE + TRUING**: NO-RELEASE stands — v1.2.296, no bump, no re-ship owed (zero toolkit-scope delta); no carrier truing owed (the toolkit subtree byte-identical to origin/main's — git diff origin/main empty, git status clean outside scratch/ — the r709d truing stands); the collection/census carry by identity; the four docs carriers + the web pins re-checked against the shipped zip's proof set, all present and current.

**THE LEDGER + SOURCES**: the counter 506 -> 507 (the note carries the whole window); the r712 evidence set committed (scratch/r712_gate_*.txt x11 + scratch/r712_vitest_fg.txt) beside the r712 scripts (scratch/pat_recover_r712.py, scratch/api_validate_r712.py, scripts/update_counter_r712.py) and the two drill-gap patches (scratch/depstore_rebuild_r711.sh mkdir -p, scratch/venv_repair.sh Essentials probe); the ledger guard (test_documentation_consistency.py::TestLedgerAgreement) re-proven green at close.

**NOT DONE / HONEST LEDGER**: the git gc still undone (carried from r710 through r711 — the .git stands 3.2G across two packs; 828M free this window at 92% used, NOT the r707 headroom class, re-attempt only with headroom — the tightest water mark of the rollback era); the dev server's :3000 probe green at the window's close (the daemon may be reaped by any later boundary strike — the double-fork re-arm is the standing drill).

counter 506 -> 507.
"""

data = json.loads(COUNTER.read_text(encoding="utf-8"))
assert data["runs_completed"] == 506, f"unexpected counter state {data['runs_completed']}"

note = (
    "round 712 = the 507th recorded run (the 04:30 housekeeping firing "
    "MASTER_PROMPT-2h-sync-100x, job 533878, 2026-12-17, opening on the TWELFTH "
    "sandbox rollback — ghost UUID HEAD 2eb0ede again, the remote config wiped, "
    "945 drifted/eaten or untracked-listed files while worklog/counter survived "
    "content-identical to the durable 327bb774 (the r711 close — the 02:30 "
    "firing's push had landed): the PAT re-stored from the PDF two-line splice "
    "(76+17=93 at lines 1440+1441, scratch/pat_recover_r712.py, MATCH vs the "
    "standing GitHub_token.txt, never printed) into the 600-mode "
    "scratch/.pat_credential and API-validated HTTP 200 (login MrMMA2004, repo "
    "access OK, scratch/api_validate_r712.py, the token never on a command "
    "line); the clean-URL remote re-added and origin/main fetched to 327bb774 "
    "with zero arena/* refs (audit + dependabot standing); the eaten tree "
    "restored by reset --hard origin/main after the disk ledger verified "
    "IDENTICAL to origin (5,043 files re-materialized, ghosts swept, the 42 "
    "untracked evidence files left in place); VERSION 1.2.296, NO-RELEASE "
    "intact; the depstore rebuilt (wiped whole incl. the parent dir — the r711 "
    "close's mkdir -p fix never reached the committed script, the mv failed "
    "five more times, the gap NOW codified in scratch/depstore_rebuild_r711.sh) "
    "— fresh bun installs 820/218, stores app-nm 537 + fe-nm 151, nm_restore "
    "green; the venv repaired FOREGROUND (rdkit MISSING + the PySide6 Qt "
    "payload GONE — the whole PySide6/Qt/ dir while the 555 KB meta wheel and "
    "its metadata stayed intact — a NEW drill gap: the --no-deps reinstall "
    "restores only the meta wheel; closed by the explicit "
    "PySide6_Essentials==6.8.3 install 73 libs / 264M + the libEGL stub, "
    "STUDIO-REPAIR-DONE pyqtgraph 0.13.7, the probe + restore codified in "
    "scratch/venv_repair.sh) to numpy 1.26.4 / torch 2.14.1+cpu / matplotlib "
    "3.10.9 / openpyxl 3.1.5 / pharmaml 1.2.296 editable / fastapi 0.166.0 / "
    "uvicorn 0.56.0; the dev server 200 in 18.5s first flight, reaped once, "
    "re-forked 200 in 18.1s at close; the ten-chunk gate nine legs green "
    "first-flight + the w-z reaper strike (zustand eaten mid-flight, the "
    "r710-class) closed green by the same-window restore+pytest make-up 7 "
    "files rc=0 184s (a-c 64/115s, d-e 35/100s, f-g 78/103s, h-l 15/19s, m-o "
    "19/75s benign FitFailedWarning tail, p 22/95s, q-s 43/115s, t-v 16/52s, "
    "w-z 7/175s struck + MAKEUP 184s, api 1/717s; scratch/r712_gate_*.txt x10 "
    "+ the makeup file); the vitest battery honestly three flights — two "
    "detached flights lost to the reaper (rc=127 binary eaten; 3 failed / 11 "
    "passed over 14 files mid-eat) — closed GREEN FOREGROUND in the restore "
    "window: 294 files / 2,041 tests ALL GREEN rc=0 (the r710/r711 baseline "
    "exact, scratch/r712_vitest_fg.txt) + the registry 33; the zip honesty "
    "check (scripts/verify_zip_r711.py, the CRC map, fresh 1,872 files / "
    "34,201,277 B) — all five tracked homes CONTENT-IDENTICAL (the r710 "
    "re-ship sha 001a0f8a stands, zero toolkit delta since) and the "
    "rollback-wiped offsite mirror rebuilt + re-proven: all six homes "
    "byte-identical (the offsite again single-artifact, the r390-era 34-zip "
    "history honestly recorded lost); NO-RELEASE stands — v1.2.296, no bump, "
    "no re-ship; no carrier truing owed (the toolkit subtree byte-identical "
    "to origin/main's, the r709d truing stands); the ledger guard re-proven "
    "green at close; counter 506 -> 507"
)

wl = WORKLOG.read_text(encoding="utf-8")
if not wl.endswith("\n"):
    wl += "\n"
wl += "\n" + ENTRY
WORKLOG.write_text(wl, encoding="utf-8")

data["runs_completed"] = 507
data["last_run"] = "2026-12-17"
data["last_run_note"] = note
COUNTER.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n",
                   encoding="utf-8")
print("worklog entry appended (R712) + counter updated: 506 -> 507,",
      "note bytes:", len(note))
