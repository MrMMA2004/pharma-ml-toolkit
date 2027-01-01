#!/usr/bin/env python3
"""r715 — the ledger update: the worklog entry + the counter (509 -> 510)."""
import json
from pathlib import Path

ROOT = Path("/home/z/my-project")
COUNTER = ROOT / "scratch" / "100runs-counter.json"
WORKLOG = ROOT / "worklog.md"

ENTRY = """**R715 — the 510th recorded run** (the 02:30 cron 2h-sync housekeeping firing, 2026-12-18 — the fifteenth rollback).

**THE ROLLBACK SHAPE — the heavy-venv class, ledger intact**: HEAD parked at the OLD absorbed ghost 2eb0ede (the r712-era UUID commit — verified ALREADY AN ANCESTOR of origin/main and credential-free via ls-tree, so no security purge owed this time), the remote config wiped, .credentials/ eaten (the git_auth.sh wrapper's copy gone) while scratch/.pat_credential SURVIVED (the r714 re-splice held: 600-mode, 93+newline, content MATCH vs GitHub_token.txt and the scratch copy by hash, never printed) — .credentials/github_pat restored from the surviving store, .gitignore coverage re-verified (the leak-history lines), the wrapper green for fetch and push; the FRONTEND node_modules wiped whole (0 entries — vitest rc=1 ERR_MODULE_NOT_FOUND at first flight) while the root's held; the offsite mirror wiped; the venv heavy-drift (numpy 2.1.3, rdkit/torch/shap/PySide6/pharmaml MISSING, fastapi 0.128, matplotlib 3.9.2).

**THE SYNC**: the clean-URL remote re-added; fetch origin --prune rc=0 (first attempt hit the 120s tool window and left a tmp_pack — swept, the retry clean); origin/main = 4e72cced the r714 close; the disk worklog + counter verified BYTE-IDENTICAL to origin (sha16 c96ba5cad2d37d65 / 54ba80cba77e7f00); reset --hard ff-only landed HEAD at 4e72cced (5,088 files materialized); ZERO arena/* refs on the remote (only the owner-lane audit/project-health-20261215 + the dependabot set — untouched per the standing protocol, the Prisma 7 decision stays the owner's).

**THE GHOST SWEEP (the r713 drill re-run, the r715 script)**: 39 untracked arrivals = the credential + the owner's upload/MASTER_PROMPT part29.md + 36 ghosts; 35 swept under the full proof chain (deletion-commit evidence at b8a79c69 the r709 set / byte-identical twin / the codified audit-own-record exception for p27_r487_gate_w-z.txt + p27_r493_vitest_intree.txt whose sole citations are SCRATCH_CLEANUP_AUDIT §3/§8's own deletion records): the 32 r709-deleted p27/census/chunkgate evidence ghosts + the two resurrected quarantine_r455 v1.2.295 zip extras (the r713 triplicate disposition, ~63.5 MB freed again). KEPT: scripts/pat_recover_r333.py + scripts/recover_pat_r308.py (disk == the deleted ece6672f blobs, secret-free, but cited by the live REPOSITORY_FILE_INVENTORY.md keep-rows + the worklog ledger -> KEEP_EVIDENCE per the referenced-duplicate rule), the credential, the part29 upload (secret-scanned zero hits, committed per the tracked-MASTER_PROMPT convention), sweep_r715.py.

**THE VENV REPAIRED FOREGROUND** (scratch/venv_repair.sh, rc=0): VENV-REPAIR-DONE numpy 1.26.4 / torch 2.14.1+cpu / matplotlib 3.10.9 / openpyxl 3.1.5 / pharmaml 1.2.296 / fastapi 0.166.0 / uvicorn 0.56.0; STUDIO-REPAIR-DONE PySide6 OK pyqtgraph 0.13.7 — the Essentials payload probe first-pass (the r712 codified fix holding).

**THE GATES**: the ten-chunk gate ALL TEN LEGS GREEN (a-c 64 files/110s, d-e 35/100s, f-g 78/102s, h-l 15/19s, m-o 19/78s, p 22/95s, q-s 44/116s, t-v 16/52s, w-z 7/177s + bun install, api 590s; rc=0 x10) — run FOREGROUND in batches (three letter batches + the api leg solo in its own window: the r712 reaper lesson applied, zero detached exposure; scratch/r715_gate_*.txt x10, the evidence byte-shape matches the r714 precedent); the vitest battery FIRST FLIGHT rc=1 — 1 failed / 2,040 passed over 294 files (StartupGate.i18n reconnecting-lane Persian attempt-count rendered the ready-lane instead), diagnosed: solo re-run 3/3 green, tree byte-identical to the all-green baseline -> load-timing flake, recorded honestly; SECOND FLIGHT FOREGROUND GREEN: 294 files / 2,041 tests rc=0 (scratch/r715_vitest_fg.txt) + the registry import 33.

**THE ZIP RITUAL**: NO re-ship owed (zero toolkit delta — the tree byte-identical to origin/main); all six homes verified byte-identical 34,208,113 B / sha-256 697486d0 (the r714 artifact stands; testzip OK), the offsite mirror rebuilt after the wipe -> six homes byte-identical again; NO-RELEASE stands — v1.2.296, no bump.

**THE CI VERIFIED AT THE R714 TERMINAL** (never-predict): CI #804 at 4e72cced completed/success + the "Push on main" lane success + Schedule watchdog/Nightly success (scratch/ci_verify_r715.py, the PAT API-validated 200 twice via urllib, never on a command line).

**THE CARRIERS**: no toolkit-scope delta -> no truing owed; the pins verified current (SHIPPED_TEST_COUNT 10,785 / SHIPPED_SOURCE_LINES 745,507 / the component carrier 2,041 / the v1.2.296 pins across FEATURES.md, RELEASE_READINESS, CHANGELOG, toolkit-stats.ts).

**THE LEDGER + SOURCES**: the counter 509 -> 510 (the note carries the whole window); the r715 evidence set committed (scratch/r715_gate_*.txt x10 + scratch/r715_vitest_fg.txt) beside the r715 scripts (scratch/chunk_gate_r715.py, scratch/sweep_r715.py, scratch/ci_verify_r715.py) and scripts/update_counter_r715.py; the ledger guard (test_documentation_consistency.py::TestLedgerAgreement) re-proven green at close.

**NOT DONE / HONEST LEDGER**: the vitest first-flight flake is recorded (the green verdict rests on the second flight + the solo diagnostic, not on a hidden retry); the two scripts/ KEEP_EVIDENCE ghosts stay on disk untracked with their citations; the standing BLOCKED_EXTERNAL set unchanged (signing, GPU/CUDA, Figma, the owner physical-machine install, the Prisma 7 audit-branch decision — the owner's lanes, never predicted); the dev server green at close; the offsite carries the current artifact only (the 34-zip historical mirror stays lost to the rollback era per the r710 note).

counter 509 -> 510.
"""

data = json.loads(COUNTER.read_text(encoding="utf-8"))
assert data["runs_completed"] == 509, f"unexpected counter state {data['runs_completed']}"

note = (
    "round 715 = the 510th recorded run (the 02:30 cron 2h-sync housekeeping "
    "firing, 2026-12-18 — the fifteenth rollback: HEAD parked at the OLD "
    "absorbed ghost 2eb0ede (verified already an ancestor of origin/main and "
    "credential-free), the remote config + .credentials/ + the FRONTEND "
    "node_modules + the offsite wiped, the venv heavy-drift (rdkit/torch/"
    "shap/PySide6/pharmaml missing) — but scratch/.pat_credential SURVIVED "
    "600-mode (content MATCH vs GitHub_token.txt by hash, never printed) and "
    "the wrapper copy was restored from it; THE SYNC: the clean-URL remote "
    "re-added, fetch rc=0 (a tmp_pack from the first 120s window swept), "
    "origin/main = 4e72cced the r714 close, disk worklog+counter verified "
    "byte-identical, reset --hard ff-only landed, ZERO arena/* refs (the "
    "owner-lane audit + dependabot refs untouched); THE GHOST SWEEP (the "
    "r713 drill re-run): 35 of 36 ghosts swept under the full proof chain "
    "(the 32 r709-deleted evidence ghosts + the two quarantine_r455 v1.2.295 "
    "zip extras, ~63.5 MB freed again), scripts/pat_recover_r333.py + "
    "recover_pat_r308.py KEEP_EVIDENCE (cited by the live file inventory), "
    "the part29 upload secret-scanned and committed per convention; THE VENV "
    "REPAIRED FOREGROUND to the exact pins (numpy 1.26.4 / torch 2.14.1+cpu "
    "/ matplotlib 3.10.9 / openpyxl 3.1.5 / pharmaml 1.2.296 / fastapi "
    "0.166.0 / uvicorn 0.56.0, STUDIO-REPAIR-DONE pyqtgraph 0.13.7, the "
    "Essentials probe first-pass); THE GATES: the ten-chunk gate ALL TEN "
    "LEGS GREEN rc=0 x10 run FOREGROUND in batches + api solo (the r712 "
    "reaper lesson; scratch/r715_gate_*.txt x10), the vitest first flight "
    "1 failed / 2,040 (StartupGate.i18n reconnecting-lane timing flake, "
    "solo 3/3 green, tree byte-identical to the baseline) — SECOND FLIGHT "
    "GREEN 294 files / 2,041 tests rc=0 + the registry 33; THE ZIP RITUAL: "
    "no re-ship owed (zero toolkit delta), six homes byte-identical "
    "34,208,113 B sha 697486d0 (testzip OK), the offsite rebuilt; THE CI "
    "VERIFIED AT THE R714 TERMINAL (never-predict): CI #804 at 4e72cced "
    "success + Push-on-main success; the carriers hold by identity (10,785 "
    "/ 745,507 / 2,041); NO-RELEASE stands — v1.2.296, no bump; the ledger "
    "guard green at close; counter 509 -> 510"
)

wl = WORKLOG.read_text(encoding="utf-8")
if not wl.endswith("\n"):
    wl += "\n"
wl += "\n" + ENTRY
WORKLOG.write_text(wl, encoding="utf-8")

data["runs_completed"] = 510
data["last_run"] = "2026-12-18"
data["last_run_note"] = note
COUNTER.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n",
                   encoding="utf-8")
print("worklog entry appended (R715) + counter updated: 509 -> 510,",
      "note bytes:", len(note))
