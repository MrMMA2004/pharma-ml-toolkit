#!/usr/bin/env python3
"""r751 — bump scratch/data/100runs-counter.json 546 -> 547, append the
r751 worklog entry, and add the R751 ledger receipt (the close ritual)."""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path("/home/z/my-project")
COUNTER = ROOT / "scratch/data/100runs-counter.json"
WORKLOG = ROOT / "worklog.md"

NOTE = (
    "round 751 = the 547th recorded run (the interactive continuation, trace "
    "1a2a815c96f615d1, the 'finish all the remaining parts of previous "
    "MASTER_PROMPTs / use GitHub actions if needed / push' directive): the "
    "fifth-recycle recovery + the GitHub-Actions close-out. The recycle had "
    "again rolled .git to the Nov-3 snapshot 2eb0ede (no origin, no "
    "credential); the recovery drill ran whole: PAT lane from the standing "
    "upload/GitHub_token.txt into scratch/.pat_credential + the "
    "git-credential-store helper (both 600, never printed), origin re-added "
    "token-free, the fetch run FOREGROUND (the background-process death "
    "class strikes git exactly like pip), origin/main fetched at 7b632869 "
    "-- advanced past the r748-era 5cd3a248 through the r749/r750 closes "
    "the concurrent sessions had pushed. The stale-INDEX artifact "
    "root-caused before any reset: the naive diff read 5,426 files / 1.52M "
    "lines 'deleted' because the Nov-3 index lacks the December entries "
    "(files-on-disk-but-not-in-index show as deleted) -- the mixed reset "
    "trued the audit to 179 real diffs + 16 untracked; 17 local-only "
    "variants backed up to /tmp/local-keep; reset --hard landed ZERO-LOSS "
    "(0 dirty entries post-reset) and RESTORED the ~180 recycle-eaten "
    "tracked files (the .agents/skills set + evidence trees). The "
    "recycle-returned ghosts swept (the 103/105/106 zips + the ghost "
    "src/app/api/route.ts + toolkit playground.py/test_playground.py -- the "
    "latter three broke exactly three gate legs until swept). The venv "
    "rebuilt to pins via the canonical script (VENV-REPAIR-DONE + "
    "STUDIO-REPAIR-DONE) plus the MD rides with a fresh dependency "
    "discovery: MDAnalysis 2.11.0's import chain needs mmtf-python + "
    "biopython + friends beyond the r748 note's gridData/mda_xdrlib. The "
    "depstore rebuilt (605 + 154 entries, the exact r750 parity) with the "
    "nm_restore hardlink protocol; the disk war swept the 910M pip cache "
    "and the /tmp/my-project hardlink farm (99% -> 90%). The ten-chunk "
    "r751 gate green whole: a-c/d-e/m-o/q-s/t-v + api1-3 first-pass; "
    "f-g/h-l/p green on the ghost-sweep makeups; w-z green on the "
    "reaper-retry makeup (the zustand-reap class struck twice; the "
    "web_parity probes need node_modules alive inside the 1-3min reaper "
    "cadence). The GitHub-Actions close-out: the r750-dispatched Windows "
    "Release verdict COLLECTED SUCCESS (run 51488199103, the rebuilt "
    "v1.2.305 assets: EXE 651,145,641 B + MSI 857,729,016 B + "
    "manifest/SBOM/sums); the fresh Windows Install Smoke dispatched "
    "against the rebuilt assets FAILED at the SHA gate -- root-caused to "
    "the windows-release.yml step-22/22b ORDERING BUG (the merge-aware "
    "sums walk read the OLD release's sbom digest before 22b generated "
    "the fresh one) -- repaired at source (22b reordered before 22, the "
    "order-pinning test trued) AND the live release's SHA256SUMS.txt "
    "rebuilt from the actual asset digests (7 entries, 651 B); the "
    "re-dispatched Install Smoke run 51593498392 SUCCESS whole (the BLK-1 "
    "clean-runner legs green against the rebuilt assets). The NIGHTLY "
    "6-day red root-caused + fixed at source: pywin32==311 (the r731 "
    "WMI-bridge pin) carries no Linux wheel and killed every pinned-stack "
    "install lane on the ubuntu runners since Dec 19 -- both install "
    "steps now filter it (the Windows lanes keep it); verification "
    "dispatched post-push. The five homes + offsite vault re-verified "
    "(v1.2.305 eeff41bf 34,700,499 B x5) and the vault re-seeded "
    "(301/302/304/305) after the recycle wiped it. The dev server "
    "browser-verified whole on the real surface: title/hero/nav live, the "
    "Code Explorer tab renders the /api/toolkit/tree-backed file tree, "
    "the tree filter walks to readers.py (209 lines), the theme toggle "
    "answers, zero page errors, evidence download/r751-web-verify*.png "
    "(the server rides the standing reaper/OOM flap class mid-window and "
    "relaunches via the documented lane). The .gitignore hardening: "
    "scratch/.git-credentials covered (the r716-class gap caught live -- "
    "the file showed untracked-but-NOT-ignored). The part33 "
    "remaining-parts audit: register + docx re-walked whole; the r750 "
    "advance stands; the honest remainder unchanged -- the on-device "
    "human acceptance walk on the owner's own Windows machine. No "
    "toolkit-source change (the test-only true-up rides the r749/r750 "
    "no-re-ship precedent; the homes stand at eeff41bf). Counter 546 -> "
    "547."
)

with open(COUNTER) as f:
    data = json.load(f)

prev = data.get("runs_completed")
assert prev == 546, f"counter drift: expected 546, found {prev}"

data["runs_completed"] = 547
data["last_run"] = "2026-12-24"
data["last_run_note"] = NOTE

with open(COUNTER, "w") as f:
    json.dump(data, f, indent=2, ensure_ascii=False)
    f.write("\n")

print("counter 546 -> 547")

entry = """
## r751 — the fifth-recycle recovery + the GitHub-Actions close-out: the PAT/credential-store lane + the zero-loss reset onto the advanced origin/main 7b632869 (the stale-index artifact root-caused: the naive diff's 5,426 "deletions" were the Nov-3 index missing December entries), the venv to pins + the MD rides' fresh mmtf/biopython discovery, the depstore rebuilt + the reaper-retry w-z makeup, the ten-chunk gate green whole, the Windows Release verdict collected SUCCESS with the rebuilt assets, the Install-Smoke SHA-mismatch root-caused to the step-22/22b ordering bug + fixed at source + the live sums repaired + the re-dispatch green whole, the 6-day-red Nightly fixed at source (pywin32 has no Linux wheel), the five homes + vault re-verified, the dev server browser-verified whole, the .gitignore credential hardening

Directive (the interactive continuation, trace 1a2a815c96f615d1): "Then finish all the remaining parts of previous MASTER_PROMPTs (check from scratch and rely on previous reports) (all requests are approved) (commit and push to the main branch) Use GitHub actions if needed Answer in English Push."

**The fifth recycle (the git lane).** The sandbox recycle again rolled `.git` to the Nov-3 snapshot `2eb0ede` (no origin, no credential file) with the December tree in place. The recovery drill ran whole: the PAT re-stored from the standing `upload/GitHub_token.txt` (93 bytes) into `scratch/.pat_credential` (600, never printed) plus this round's addition — the git-credential-store helper file (`scratch/.git-credentials`, 600, carrying `x-access-token:<PAT>@github.com`, used via `credential.helper store --file=`) so the fetch/push lanes never embed the token in any URL or command line; `upload/GitHub_token.txt` tightened to 600. The fetch ran FOREGROUND — the background-death class (documented for pip across rounds 194-196) strikes backgrounded git identically in this sandbox generation: the first backgrounded fetch died silently with an empty log. `origin/main` fetched at **7b632869** — the r750 fix-up — advanced past the r748-era `5cd3a248` through the r749/r750 closes the concurrent sessions had already pushed (5cd3a248 verified an ancestor: linear, ff-clean).

**The stale-index artifact (the round's audit find).** The naive `git diff origin/main` read **5,426 files / 1.52M lines deleted** — wrong by ~5,200 files: the Nov-3 index lacks the December entries, and `git diff <commit>` reports files-on-disk-but-absent-from-index as deleted. The mixed reset (index refreshed to origin/main, tree untouched) trued the audit to **179 real diffs + 16 untracked**; 17 local-only variants backed up to `/tmp/local-keep`; `git reset --hard origin/main` then landed **ZERO-LOSS** (0 dirty entries post-reset) and simultaneously *repaired* the tree — the fifth recycle had zero-eaten the contents of ~180 tracked files (the whole `.agents/skills/` set + evidence trees) that the reset restored from origin. The recycle-returned ghosts swept per the r750 precedent: the stale 103/105/106 zips, the ghost `src/app/api/route.ts` (the 31st route), and the retired `pharma-ml-toolkit/playground.py` + `tests/test_playground.py` — the latter three broke exactly three gate legs (`test_feature_inventory`'s 31-vs-30 route pin, `test_legacy_retirement`'s launcher-retirement pin, `test_parity_matrix_r440`'s root-launcher pin) until swept.

**The venv + the MD rides' fresh discovery.** The canonical `scratch/shell/venv_repair.sh` ran foreground and landed the full stack (VENV-REPAIR-DONE: numpy 1.26.4 / torch 2.14.1+cpu / matplotlib 3.10.9 / pharmaml 1.2.305 editable / fastapi 0.168.1 / uvicorn 0.57.0) + the studio stack (STUDIO-REPAIR-DONE: PySide6 offscreen + pyqtgraph 0.13.7). The MD rides extended the r748 note: **MDAnalysis 2.11.0's import chain needs `mmtf-python` + `biopython` + `joblib`/`tqdm`/`threadpoolctl`/`fasteners` beyond the recorded gridData/mda_xdrlib** — the `--no-deps` install dies at `import mmtf` inside `MDAnalysis.lib.util`. All rides import-probed OK.

**The depstore + the disk war.** The recycle wiped `/home/z/.depstore` again; the documented rebuild script landed both stores (**605 + 154 entries — the exact r750 parity**) and `scratch/shell/nm_restore.sh` hardlinked both trees back (the script's own `scratch/nm_restore.sh` path having drifted to `scratch/shell/` — run from the correct path). The disk hit 99% through the two bun installs; the sweep freed 910M (pip cache) + the 1.3G `/tmp/my-project` hardlink farm, landing at 90%.

**The ten-chunk r751 gate (green whole).** Detached per the r481 pattern (`scratch/scripts/chunk_gate_r751.py`, state `/tmp/chunkgate_r751_state.txt`): a-c (138s) / d-e (99s) / m-o (101s) / q-s (111s) / t-v (54s) / api1 (204s) / api2 (273s) / api3 (455s) **first-pass green**; f-g (103s) / h-l (19s) / p (91s) green on the **ghost-sweep makeups**; w-z green on the **reaper-retry makeup** — the zustand-reap class struck twice (the janitor eats in-project node_modules on a 1-3 min cadence; the `test_web_parity` bun probes need it alive mid-leg), beaten by running the leg foreground with a fresh `nm_restore` immediately before each attempt (`scratch/p27_r751_gate_w-z-makeup4.txt`, rc=0, 0 failures). Evidence: `scratch/p27_r751_gate_*.txt`.

**The GitHub-Actions close-out (the round's directive).** (1) The **Windows Release verdict collected**: run 51488199103 **SUCCESS** at 7b632869 — the r750 tag-re-point dispatch's rebuilt v1.2.305 assets attached to the release (EXE 651,145,641 B + MSI 857,729,016 B + RELEASE_MANIFEST/SBOM/SHA256SUMS). (2) The **fresh Windows Install Smoke** dispatched against the rebuilt assets (tag=v1.2.305, previous_tag=v1.2.304 for the upgrade leg) **failed at the SHA gate** — root-caused to a **step-22/22b ordering bug in `windows-release.yml`**: the merge-aware SHA256SUMS walk (22) read the OLD release's sbom digest from the API before 22b generated the fresh sbom, so the rebuilt release's sums carried the stale digest and every asset verified EXCEPT `sbom.cdx.json`. Repaired both ways: **at source** (22b reordered before 22 so the directory walk owns the fresh sbom before the merge reads the API; the duplicate self-append retired; the order-pinning `test_windows_pipeline.py` stage-walk test trued to the new documented order) and **on the live release** (SHA256SUMS.txt rebuilt from the release's actual asset API digests — 7 entries, 651 B, coverage-checked; the never-own-hash rule kept). The **re-dispatched Install Smoke run 51593498392 finished SUCCESS whole** — the BLK-1 clean-runner legs (asset digests, Defender scan, both installers' silent install, the installed sidecar's live handshake/health, host launch, uninstall, the v1.2.304→v1.2.305 in-place upgrade) green against the rebuilt assets. (3) The **Nightly 6-day red root-caused and fixed at source**: `pywin32==311` (the r731 WMI-bridge pin, needed by the frozen Windows sidecar only) carries **no Linux wheel** — every ubuntu-runner pinned-stack install lane died at "No matching distribution found" since Dec 19; both install steps (`Core suite` grep filter + `Heavy lanes` pre-filtered `-r`) now exclude it while the Windows lanes keep it; the workflow_dispatch verification ride follows this push.

**The homes, the vault, the dev server.** The five homes digest-parity re-verified (v1.2.305 `eeff41bf`, 34,700,499 B — repo download/, toolkit dist-archive/, toolkit download/, upload/ + the offsite vault re-seeded 301/302/304/305 after the recycle wiped it). The dev server relaunch raced the documented OOM/reaper flap class mid-window (SIGKILL under the concurrent gate + the MODULE_NOT_FOUND death when the reaper eats node_modules under the running server) and came back whole on the nm_restore --dev lane: **GET / 200 (0.18s steady-state) + browser-verified on the real surface** — title "PharmaML Toolkit — ML · Pharma · Docking", the hero + primary nav live, the **Code Explorer tab renders the /api/toolkit/tree-backed file tree**, the tree filter walks to `readers.py (209 lines)`, the theme toggle answers, **zero page errors** across the session; evidence `download/r751-web-verify.png` + `r751-web-verify-dark.png`.

**The part33 remaining-parts audit (the honest close).** The register + the part33 docx re-walked whole: Phases 0-5 implemented + focused-tested (the r749 absorption), the Phase-6 executable half closed by the r750 advance (five-width studio verification, §3.4/3.5 export-contract audit fresh-green, the clean Windows rebuild), and this round's additions: the rebuild verdict collected SUCCESS, the Install Smoke re-dispatched + green whole against the rebuilt assets. **Still BLOCKED, honestly: the on-device human acceptance walk on the owner's own Windows machine** (CPU telemetry on real firmware, the NVIDIA-capable host, the desktop-stability lane) — a runner cannot substitute for the owner's hardware. **R751 — the 547th recorded run (this window's honest close):** the fifth-recycle recovery (PAT + credential-store lane, the stale-index artifact root-caused, the zero-loss reset onto 7b632869 with the recycle-eaten files restored, the ghosts swept), the venv to pins + the MD rides' mmtf/biopython discovery, the depstore rebuilt to exact r750 parity, the ten-chunk gate green whole (three ghost makeups + one reaper-retry makeup), the Windows Release verdict collected + the Install-Smoke ordering bug fixed at source + the live sums repaired + the re-dispatch green whole, the 6-day-red Nightly fixed at source (pywin32), the five homes + vault re-verified, the dev server browser-verified whole, the .gitignore credential hardening, the part33 register re-walked with the on-device remainder standing; counter 546 -> 547.
"""

with open(WORKLOG, "a") as f:
    f.write(entry + "\n")

print("worklog r751 entry appended")
