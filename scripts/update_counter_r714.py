#!/usr/bin/env python3
"""r714 — the ledger update: the worklog entry + the counter (508 -> 509)."""
import json
from pathlib import Path

ROOT = Path("/home/z/my-project")
COUNTER = ROOT / "scratch" / "100runs-counter.json"
WORKLOG = ROOT / "worklog.md"

ENTRY = """**R714 — the 509th recorded run** (the interactive "Do all the queued items from previous MASTER_PROMPTs and rounds (do as many runs as needed) / Push / Answer in English" firing, 2026-12-17 — the queued-items window, opening on the fourteenth rollback).

**THE ROLLBACK SHAPE — lighter, but with a SECURITY CATCH**: the sandbox arrived with a ghost UUID commit parked ONE AHEAD of the r713 close (clean worktree, disk ledger at 508, depstore + rdkit + the Qt payload + the offsite all SURVIVED — the lightest rollback of the era) — but the ghost checkpoint had COMMITTED THE PAT CREDENTIAL into its local commit (scratch/.pat_credential, +1 file). Verified NEVER PUSHED (origin/main = the r713 terminal c04e33cc; the r713 push predates the ghost), and the reset --hard swept the ref — with the drill note that such a reset DELETES the working-tree credential (it was tracked in the ghost, untracked at the target): the PAT re-spliced from the PDF two-line splice (MATCH vs GitHub_token.txt, 600-mode, API-validated 200, never printed).

**THE GIT GC CLOSED — the item carried since r710, closed with the security purge as its motive**: the reflogs expired (--expire=now --expire-unreachable=now --all), the unreachable objects pruned (the credential blob 3ee39539 AND the ghost commit BOTH verified GONE from the object store — cat-file fails on each; the 600-mode file is again the only copy), then the full gc --prune=now ran GREEN: loose objects 1,818 -> 0, the two packs consolidated to ONE, .git 1.8G -> 1.5G, git fsck CLEAN, 2.0G free (the 1.2G re-downloadable browser-cache sweep first, the r708 precedent). The carried item closes after four rounds.

**THE CI VERIFIED AT THE R713 TERMINAL** (part28 Phase 7's never-predict rule): CI #803 at c04e33cc completed/success + the "Push on main" required lane success + #802 at f941e1ac success — the r713 push's CI recorded at close, green whole.

**THE BATCHC/WAVE CONSOLIDATION CLOSED** (the SCRATCH_CLEANUP_AUDIT §7's "future window" item — the brief's CONSOLIDATE class): the manifest built (scratch/batchc_wave_manifest_r714.json — 46 directories / 147 files / 146 distinct contents, every entry path+bytes+sha256+class), the whole family secret-scanned (ZERO token patterns), NOTHING deleted (146 of 147 contents are unique per-round bilingual-flight evidence; the one duplicate pair fa.keys==en.keys stays per the r713 referenced-evidence rule) — the artifacts stand in place with the manifest as their index, the exact shape the brief prescribes. SCRATCH_CLEANUP_AUDIT.md §9 carries the record; AGENTS.md's scratch census trued to the live count in the same commit (measurement-last).

**THE CARRIERS**: SHIPPED_SOURCE_LINES 745,474 -> 745,507 (the census walk on the §9 tree: 2,529 files — the files hold; the manifest lives under scratch/, outside the toolkit walk); the test carrier holds at 10,785 and the component carrier at 2,041 (no new tests this round); the CHANGELOG r714 addendum + the RELEASE_READINESS R714 addendum carry the round.

**THE GATES**: the ten-chunk gate ALL TEN LEGS GREEN FIRST-FLIGHT — the third clean first-flight of the rollback era (a-c 64, d-e 35/105s, f-g 78/100s, h-l 15/19s, m-o 19/77s benign, p 22/94s, q-s 44/116s, t-v 16/50s, w-z 7/181s, api rc=0; [gate] ALL-LEGS rc=0, scratch/r714_gate_*.txt x10); the vitest battery 294 files / 2,041 tests ALL GREEN FIRST-FLIGHT rc=0 (scratch/r714_vitest_fg.txt) + the registry import 33.

**THE SAME-VERSION RE-SHIP**: the fresh build 1,873 files / 34,208,113 B, testzip OK, sha-256 697486d0 — distributed byte-identical across all six homes (the four tracked + upload + the offsite); NO-RELEASE stands — v1.2.296, no bump.

**THE LEDGER + SOURCES**: the counter 508 -> 509 (the note carries the whole window); the r714 evidence set committed (scratch/r714_gate_*.txt x10 + scratch/r714_vitest_fg.txt + scratch/batchc_wave_manifest_r714.json + scratch/manifest_build_r714.py + scratch/ci_verify_r714.py) beside scripts/update_counter_r714.py; the ledger guard (test_documentation_consistency.py::TestLedgerAgreement) re-proven green at close.

**NOT DONE / HONEST LEDGER**: the queued-items queue is now EMPTY on the engineering side — the carried gc closed, the §7 consolidation closed, the CI verified; what remains is the standing BLOCKED_EXTERNAL set (signing, GPU/CUDA, Figma, the owner physical-machine install, the Prisma 7 audit-branch decision — the owner's lanes, never predicted); the dev server green at close; the offsite carries the current artifact (the 34-zip historical mirror stays honestly recorded lost to the rollback era — recoverable only from git history per the r710 note, deferred under disk budget).

counter 508 -> 509.
"""

data = json.loads(COUNTER.read_text(encoding="utf-8"))
assert data["runs_completed"] == 508, f"unexpected counter state {data['runs_completed']}"

note = (
    "round 714 = the 509th recorded run (the interactive 'do all the queued "
    "items' firing, 2026-12-17 — the queued-items window, opening on the "
    "fourteenth rollback: the lightest shape (ledger/env/offsite survived, a "
    "ghost UUID commit parked one ahead) BUT the ghost had committed the PAT "
    "credential locally — verified never pushed, the reset swept the ref, the "
    "credential re-spliced 600-mode MATCH never printed after the reset "
    "deleted the working-tree copy; THE GIT GC CLOSED (carried r710-r713, "
    "four rounds): reflogs expired + unreachable objects pruned (the "
    "credential blob AND the ghost commit verified gone from the object "
    "store) + the full gc --prune=now green (loose 1,818 -> 0, packs 2 -> 1, "
    ".git 1.8G -> 1.5G, fsck clean, 2.0G free after the 1.2G cache sweep); "
    "THE CI VERIFIED AT THE R713 TERMINAL (never-predict rule): CI #803 at "
    "c04e33cc success + Push-on-main success; THE BATCHC/WAVE CONSOLIDATION "
    "CLOSED (the audit §7 deferred item): the manifest "
    "scratch/batchc_wave_manifest_r714.json (46 dirs / 147 files / 146 "
    "distinct, every entry path+bytes+sha256), the family secret-scanned "
    "zero hits, nothing deleted (146 unique contents; the referenced "
    "fa.keys==en.keys pair stays), SCRATCH_CLEANUP_AUDIT.md §9 + AGENTS.md "
    "trued measurement-last; the carriers: SHIPPED_SOURCE_LINES 745,474 -> "
    "745,507 (files hold 2,529), the test/component carriers unchanged "
    "(10,785 / 2,041); the ten-chunk gate ALL TEN LEGS GREEN FIRST-FLIGHT "
    "(the third clean first-flight of the rollback era; scratch/r714_gate_"
    "*.txt x10); the vitest 294 files / 2,041 tests ALL GREEN FIRST-FLIGHT "
    "rc=0 + the registry 33; the same-version re-ship: fresh 1,873 files / "
    "34,208,113 B testzip OK sha 697486d0, six homes byte-identical; "
    "NO-RELEASE stands — v1.2.296, no bump; the ledger guard green at "
    "close; the engineering queue now EMPTY (the standing BLOCKED_EXTERNAL "
    "set is the owner's lanes); counter 508 -> 509"
)

wl = WORKLOG.read_text(encoding="utf-8")
if not wl.endswith("\n"):
    wl += "\n"
wl += "\n" + ENTRY
WORKLOG.write_text(wl, encoding="utf-8")

data["runs_completed"] = 509
data["last_run"] = "2026-12-17"
data["last_run_note"] = note
COUNTER.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n",
                   encoding="utf-8")
print("worklog entry appended (R714) + counter updated: 508 -> 509,",
      "note bytes:", len(note))
