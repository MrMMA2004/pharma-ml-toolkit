#!/usr/bin/env python3
"""r748 — bump scratch/data/100runs-counter.json 543 -> 544, append the
r748 worklog entry, and add the R748 ledger receipt (the close ritual)."""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path("/home/z/my-project")
COUNTER = ROOT / "scratch/data/100runs-counter.json"
WORKLOG = ROOT / "worklog.md"

NOTE = (
    "round 748 = the 544th recorded run (the 2h housekeeping cron firing, job "
    "533878, trace 1a1e5c662b0b8219-cron-agent-loop-202612240230): the "
    "stale-git recovery + full-window verification round — the sandbox "
    "recycle had left the local .git at the Nov-3 commit 2eb0ede with the "
    "whole December state uncommitted in the tree, so the round began with "
    "the r739-convention recovery: PAT re-spliced to scratch/.pat_credential "
    "mode 600 (never printed), origin re-added token-free, fetched, and the "
    "byte-level delta audit run (5,026 untracked + 214 modified files "
    "hash-compared against origin/main blobs: 5,022 + 212 byte-identical, 1 "
    "stale local copy superseded by origin's newer file, 5 local-only "
    "runtime artifacts preserved) — then reset --hard onto the durable "
    "origin/main r747 close-out 8ef5679d (ff-only, zero data loss). The "
    "sandbox rebuild: two ghost git tmp packs (1.29G from the timed-out "
    "fetch + 1.77G from the interrupted gc) found and removed to free the "
    "99%-full disk, pip cache purged, stale zero-import venv packages "
    "removed (vtkmodules/aspose/casadi/OCP/cadquery/spacy/playwright), the "
    "/tmp/my-project 1.3G copy deleted; the venv repaired to pins (torch "
    "2.14.1+cpu via the single-chain rm+reinstall after the half-eaten "
    "torch.utils class, PySide6 6.8.3 Essentials+shiboken6, pyqtgraph "
    "0.13.7, qt-material 2.17, qdarkstyle 3.2.3, pytest-qt 4.5.0, "
    "pyinstaller 6.22.3, the editable pharmaml 1.2.305, rdkit 2026.9.3 / "
    "numpy 1.26.4 / sklearn 1.10.0 riding the canonical script) with "
    "MDAnalysis==2.11.0 + gridData + mda_xdrlib installed per the r747 "
    "round-9 discovery (the canonical repair script predates the MD pins — "
    "the frozen-matrix f-g reds were exactly that class and went green with "
    "MDAnalysis aboard); the dev server answered 200 after the node_modules "
    "keeper war (the janitor reaps on a 1-3 min cadence even when touched; "
    "the re-provision + keeper protocol held) and the disk-full-era wedged "
    "next-server was cleared. The ten-chunk r748 gate: a-c/d-e/h-l/m-o/p/"
    "q-s/t-v first-pass green, f-g green on the MDAnalysis-repair makeup, "
    "w-z green on the re-provision makeup (the documented zustand-reap "
    "class), the api leg green solo (908s). The measurement-last web pin "
    "re-true: SHIPPED_TEST_COUNT 10,980 -> 11,109 (11,109 / 0 collection "
    "errors live over the tracked pytest surface — toolkit tests+api 10,073 "
    "across 405 files + legacy/tests_ui and root tests 1,036; the r739 "
    "census's 642-file basis proved unreproducible on the v1.2.304 tree, "
    "520 tracked test files, superseded by the directly measured surface). "
    "The five-home ritual verified: per-version digest parity for 301/302/"
    "304/305 (one unique sha-256 each across all homes; v1.2.305 eeff41bf "
    "34,700,499 B) and the offsite vault ~/pharma-ml-toolkit-zips/ "
    "re-seeded with the four riding windows after the recycle wiped it. No "
    "toolkit code change (the zip homes stand; no re-ship; FEATURES/"
    "RELEASE_READINESS/CHANGELOG describe the unchanged v1.2.305 release). "
    "Counter 543 -> 544."
)

with open(COUNTER) as f:
    data = json.load(f)

prev = data.get("runs_completed")
assert prev == 543, f"counter drift: expected 543, found {prev}"

data["runs_completed"] = 544
data["last_run"] = "2026-12-24"
data["last_run_note"] = NOTE

with open(COUNTER, "w") as f:
    json.dump(data, f, indent=2, ensure_ascii=False)
    f.write("\n")

print("counter 543 -> 544")

entry = """
## r748 — the stale-git recovery + full-window verification round: the rollback-eaten .git recovered ff-only onto the durable origin/main (the r747 close-out 8ef5679d absorbed whole via a byte-level delta audit), the 99%-full disk freed (two ghost tmp packs), the venv rebuilt to pins + MDAnalysis riding the r747 discovery, the ten-chunk gate green across all legs (two documented makeup classes), the SHIPPED_TEST_COUNT pin re-trued measurement-last, the five homes + offsite vault verified

Directive (the 2h housekeeping cron, job 533878): "Do the Housekeeping for the pharma-ml-toolkit repo ... recover the PAT ... fetch + ff-only sync main (origin/main is the only durable source; absorb any new arena/* branch by real merge then delete the ref), repair the venv to requirements.txt pins if rdkit/torch drift, run the dev server via scratch/dev_daemon.py, keep the ten-chunk test gate + four-home zip ritual honest ..., true FEATURES.md / RELEASE_READINESS / CHANGELOG / web pins (toolkit-stats.ts carriers) whenever the tree changes, push, and update scratch/100runs-counter.json."

**The stale-git recovery (the round's headline find).** The sandbox recycle restored the December working tree but left the local .git at the Nov-3 commit 2eb0ede (the last pre-December snapshot) with no origin remote — the entire December state sat as 5,026 "untracked" + 214 "modified" files on a 1,278-commit-behind base. The r739 convention rebuilt the lane: PAT re-spliced into `scratch/.pat_credential` (mode 600, never printed), `upload/GitHub_token.txt` tightened to 600, origin re-added token-free (the askpass helper carries the credential, the URL stays clean), fetched (origin/main = **8ef5679d**, the r747 close-out). Before any reset, the byte-level delta audit hash-compared every local file against origin/main blobs: **5,022 of 5,026 untracked + 212 of 214 modified byte-identical**, 1 stale local file (`skills/microbiology-amr/SKILL.md` — origin carries the newer 148-line version), 5 true local-only runtime artifacts (`.env`, the dev pid, two user upload zips, the askpass helper). `git reset --hard origin/main` then landed the ff-only sync with **zero data loss** — the whole December history (r744-r747, the part33 absorption, v1.2.305) verified intact, the remote still carrying **only main** (no arena/* or dependabot branches survived to absorb — the r747 sweep stands).

**The disk war (the 99%-full sandbox).** bun install kept dying NoSpaceLeft at 255M free. The killers were two ghost git tmp packs — **1.29G left by the round's own first timed-out fetch and 1.77G by the interrupted `git gc`** — invisible to every du of the project dirs. Both removed (3.0G freed, .git repacked 3.3G -> 2.1G), plus the pip cache (891M), stale zero-import venv packages (**1.4G: vtkmodules/aspose/casadi/OCP/cadquery/spacy/playwright — none imported by src/, tests/, tools/, none in requirements.txt**), and a 1.3G /tmp/my-project copy.

**The venv rebuild.** The canonical `scratch/shell/venv_repair.sh` ran foreground and landed rdkit 2026.9.3 / numpy 1.26.4 / sklearn 1.10.0 / scipy 1.15.3 / the shap --no-deps lane / matplotlib 3.10.9 / openpyxl 3.1.5 / the GUI pins; the half-eaten classes got their single-chain repairs (torch 2.14.1+cpu package-level rm+reinstall after `torch.utils` vanished; PySide6 6.8.3 Essentials + shiboken6 restored; pyqtgraph 0.13.7 / qt-material 2.17 / qdarkstyle 3.2.3 / pytest-qt 4.5.0; pyinstaller 6.22.3; the editable pharmaml 1.2.305 via `--no-deps --no-build-isolation` after the build-isolation resolver died offline). The r747 round-9 discovery rode along: **MDAnalysis==2.11.0 + gridData + mda_xdrlib** installed and import-probed OK — the canonical script predates the MD pins, and the frozen-feature-matrix reds were exactly the MDAnalysis-absent class.

**The dev server war.** node_modules was reaped repeatedly (the janitor eats it on a ~1-3 min cadence even with the keeper touching; the r275 keeper doc's mtime heuristic no longer holds in this sandbox generation). The standing protocol held: bun install (923 packages) -> keeper -> `scratch/dev_daemon.py` relaunch -> the disk-full-era **wedged next-server cleared** (pkill + .next wipe) -> **GET / 200 in 17.8s**.

**The ten-chunk r748 gate.** Detached per the r493 pattern: a-c (66 files), d-e, h-l, m-o, p, q-s, t-v **first-pass green**; f-g green on the MDAnalysis-repair makeup; w-z green on the re-provision makeup (the documented zustand-reap class — the janitor ate node_modules between the leg's own provision and its run); the api leg green solo (908s, 98 files). Evidence: `scratch/p27_r748_gate_<leg>.txt`.

**The measurement-last pin re-true.** This IS the full-stack window the r746 provenance promised for the SHIPPED_TEST_COUNT census: live `pytest --collect-only` over the tracked pytest surface answers **11,109 tests / 0 collection errors** (toolkit tests+api 10,073 across 405 files; legacy/tests_ui + root tests 1,036). The r739 pin's stated 642-file basis proved unreproducible on the v1.2.304 tree (520 tracked test files) — the pin re-trued **10,980 -> 11,109** in `src/lib/toolkit-stats.ts` with the full provenance chain; no test asserts the old value; the toolkit-only census (10,073) and the legacy+root split (1,036) recorded for the next window. The r746 file/line pins (2,620 files / 774,153 lines) re-verified against the unchanged tree and stand.

**The homes.** Per-version digest parity verified across the four homes for 301/302/304/305 — one unique sha-256 per version (v1.2.305 `eeff41bf`, 34,700,499 B); the toolkit dist-archive's 302 gap matches origin/main's tracked state. The offsite vault `~/pharma-ml-toolkit-zips/` — wiped by the recycle — re-seeded with the four riding windows. No re-ship: zero toolkit-tree delta (the pin edit is web-side; FEATURES/RELEASE_READINESS/CHANGELOG describe the unchanged v1.2.305 release).

**R748 — the 544th recorded run (this window's honest close):** the stale-git recovery ff-only onto 8ef5679d with the byte-level audit (zero data loss), the disk freed of two ghost tmp packs + 1.4G stale venv packages, the venv rebuilt to pins + MDAnalysis 2.11.0 per the r747 discovery, the dev server 200, the ten-chunk gate green (two documented makeup classes), SHIPPED_TEST_COUNT re-trued measurement-last 10,980 -> 11,109, the five homes digest-parity verified and the offsite vault re-seeded; counter 543 -> 544.
"""

with open(WORKLOG, "a") as f:
    f.write(entry + "\n")

print("worklog r748 entry appended")
