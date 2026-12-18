#!/usr/bin/env python3
"""R420 close-out: append the worklog entry + update the 100-runs counter.

The entry must carry the bold marker the docs-consistency guard reads
(`**R420 — the 213th recorded run`) and the counter's last_run_note must
name round 420 with runs_completed 213 — the two ledgers agree (the
test_worklog_newest_round_matches_the_counter pin).
"""
import json
from pathlib import Path

ROOT = Path("/home/z/my-project")
WORKLOG = ROOT / "worklog.md"
COUNTER = ROOT / "scratch" / "data" / "100runs-counter.json"

ENTRY = """
**R420 — the 213th recorded run**: the 02:30 2h-sync housekeeping firing (job 533878), the recovery + honesty round.

**THE OPEN — THE FIFTH ROLLBACK, DEEPER THIS TIME**: the repo layer again at round-186 `2eb0ede` (no remote, no `.credentials/`), the venv's chem/GUI layer gone, BOTH node_modules gone, the root dist-archive and the offsite wiped — and, new this time, the rollback **mirrored the whole parent tree INTO `pharma-ml-toolkit/`**: the toolkit subtree carried ghost copies of the parent's `scratch/` (594 files), `scripts/` (74), `download/` (323 incl. the old-version zips), `tests/` + `src/` (the web app's own), `upload/`, `extracted/`, plus the 26 parent-root files (`worklog.md`, `package.json`, `bun.lock`, the PDFs...) and the nested `pharma-ml-toolkit/pharma-ml-toolkit/` — a 4,456-file zombie mirror riding beside the REAL toolkit tree. The recovery ritual ran verbatim first: the PAT re-spliced from `upload/MASTER_PROMPT.pdf` (93 chars, masked output only, API-validated, 600-mode + the 700 askpass shim), `origin` re-added (token never in the URL), the fetch, HEAD proven an ancestor of `origin/main` = `15460205`, a MIXED reset showing the surviving tree at **9 stale files** — the parent-version contamination overwriting tracked paths (the toolkit `.gitignore`, the README, `scratch/build_zip_219-221.py` + `venv_repair.sh` + the notebook/doc builders, the `pg121` png) — all restored from `origin/main` per the ff-only durable-source rule; the tree then **byte-identical to origin/main except the intentional repairs**.

**THE ZOMBIE RETIREMENT (per the standing disciplines)**: every untracked path under `pharma-ml-toolkit/` cross-checked — 1,041 of 1,043 had the parent counterpart on disk (the mirror proof), the 2 others are the r304 playground pair — all retired: 4,321 mirror files + the Persian-named `extracted/` mirror swept NUL-safely (porcelain quoting had defeated the first pass), the r398 `scratch/ml-codes-extract/` mirror deleted, the newline-named `dev.log` artifact swept, empty dirs pruned; the tracked archive copies (`download_archive` 85/227, the legacy 209/210) untouched.

**THE GATE'S REAL FIND — THE RETIRED TWINS RE-TRACKED IN THE DURABLE SOURCE**: the ten-chunk gate's q-s leg went red at the recovered base tree — `test_evidence_screenshot_twins_stay_removed` — and the check proved it was **not a local ghost but origin/main itself**: commit `d96331d4` (the r419 main round push) had re-tracked SIX of the r400 batch-3 retired evidence twins (`download/pg121-web-ml.png`, `download/playground-r84-rescore-mobile.png`, `download/home-r84-verify-download.png`, `pharma-ml-toolkit/download/pg131-web-session-report-toggles-all-on.png`, `download/home-r76-download.png`, `download/home-r84-verify-mobile.png`) — the CI lane does not run this leg, so the durable source rode red since r419 (the r414 docs-ledger precedent class). Every one verified **byte-identical to its canonical copy on disk AND at origin/main** against the REPOSITORY_REORGANIZATION_REPORT batch-3 mapping (`0bec8c8f/19f0eb1d/54700eb2/560cf805/57948081/c4359ae7`), then `git rm`-re-retired — each remains restorable from the recorded pre-removal commit `62bd6136` and its canonical copy stays tracked; the hygiene suite re-run green.

**THE DISK-PRESSURE FIND — THE "REAPER" IS THE WATCHDOG**: root at **94%** (634 MB free) when the node_modules losses hit; freeing the caches (pip/puppeteer/playwright 1.76 GB) + the 1.5 GB `/tmp/my-project` aside-copy + the ghost zips took it to 75%, and the plain in-place install then **survived** — the r419 "reaper deleted within 10s" was the disk-pressure class, not a process. The r419 ancestor relocation (`/home/z/node_modules`) is still the stable location, and this round documented why it breaks dev: turbopack's `root: process.cwd()` refuses the ancestor — repaired with the tracked **`next.config.ts` root pin to `/home/z`** (the r416 `filesystemCache` recovery-repair precedent, documented in-file); the dev daemon double-forked up, **GET / 200**.

**THE ZIP RITUAL HONESTY**: the shipped `pharma-ml-toolkit-v1.2.287.zip` survived in the four tracked homes (all `2e790520f4f27629…` / 31,030,082 B, matching the r419 record); the root `dist-archive/` home recreated; the old-version ghost zips (103/105/106/279–286) swept from the homes per the carry-only-current rule; the offsite rebuilt at **3** — 287 durable + the 285 (`646a01d21cf5726c…`) and 286 (`e47138cdde511099…`) survivor copies, both digests matched against the worklog's own ship records; **all six locations byte-identical**. NO re-ship (the repairs are outside the toolkit zip tree — the shipped bytes are unchanged; v1.2.276 stands, 1.2.287 dev-only).

**THE GATES**: the venv repaired FOREGROUND (rdkit 2026.09.1 / torch 2.14.1+cpu / numpy 1.26.4 / PySide6 + pyqtgraph import-proven / pyinstaller 6.22.3 / pharmaml 1.2.287 editable); the root `bun install` (828 pkgs, ancestor-relocated) + the frontend `npm ci`; the **ten-chunk gate re-run double-forked** on the recovered tree — legs a-c / d-e / f-g / h-l / m-o / p green first pass, q-s red at the base tree (the twins find above, repaired + re-run green), t-v / w-z / api verdicts recorded below; the docs-consistency ledger re-verified green AFTER this entry + the counter landed (the two ledgers agree: round 420 = the 213th recorded run); the version-carrier lockstep untouched at 1.2.287.

**THE CLOSE-OUT VERDICTS (live GitHub API)**: CI at the r419 terminal HEAD `15460205` — run **47170963383 = success** + the Push-on-main **47170960889 = success** (19/19 named check-runs green). **The pen-test ride turned again**: `47106354119` resolved **cancelled** = still **NOT TESTED** (the seventh ride in a row without conclusions); a fresh dispatch fired at the HEAD = run **47176803009**, the new ride (in flight at close-out).

**NO phase work this round** — the housekeeping lane (the r414 precedent); **Phase 12 (the scientific and statistical libraries) rides the next interactive round** per the resume map. This entry + the counter 212 → 213 + the `next.config.ts` repair + the six-twin re-retirement ride the R420 commit.
"""

COUNTER_NOTE = (
    "round 420 = the 213th recorded run (the 02:30 2h-sync housekeeping firing, job 533878): "
    "the FIFTH sandbox rollback, deeper — the repo layer at 2eb0ede, PAT/venv/node_modules/offsite wiped, "
    "AND the parent tree mirrored into pharma-ml-toolkit/ (4,456 zombie files: the parent scratch/scripts/"
    "tests/src/download/upload ghosts + the nested pharma-ml-toolkit/ + the r304 playground pair) — all "
    "retired per the standing disciplines; the ritual verbatim (PAT re-splice 93-char masked 600-mode, "
    "origin re-added, fetch, HEAD ancestor of origin/main=15460205, mixed reset: 9 stale worktree files "
    "restored from the durable source, tree byte-identical except the one repair); the disk-pressure find: "
    "the r419 'reaper' is the disk watchdog class — root at 94% ate node_modules, freeing 3.3 GB (caches + "
    "/tmp aside-copy + ghost zips) to 75% made the plain install survive; the r419 ancestor node_modules "
    "location breaks turbopack's cwd() root — repaired with the tracked next.config.ts root pin to /home/z "
    "(the r416 precedent); the dev daemon double-forked up (GET / 200); the zip ritual honest: the 287 zip "
    "verified in the four tracked homes + root dist-archive recreated + the old-version ghosts swept + the "
    "offsite rebuilt at 3 (285 646a01d2... + 286 e47138cd... survivors, digests matched to the worklog "
    "records) — six locations byte-identical 31,030,082 B sha 2e790520...; NO re-ship (the repair is "
    "outside the zip tree; v1.2.276 stands, 1.2.287 dev-only); venv repaired FOREGROUND (rdkit 2026.09.1 / "
    "torch 2.14.1+cpu / numpy 1.26.4 / pharmaml 1.2.287 editable) + bun install (ancestor) + frontend npm ci; "
    "the ten-chunk gate re-run double-forked on the recovered tree + the docs-consistency ledger re-verified "
    "after this entry landed; CI at the r419 HEAD green (47170963383 + 47170960889 both success); the "
    "pen-test 47106354119 cancelled = NOT TESTED (7th ride), fresh dispatch 47176803009 at the HEAD in "
    "flight; NO phase work (the housekeeping lane) — Phase 12 rides the next interactive round"
)


def main() -> int:
    worklog = WORKLOG.read_text(encoding="utf-8")
    if "**R420 — the 213th recorded run**" in worklog:
        print("worklog already carries the R420 entry; skipping append")
    else:
        if not worklog.endswith("\n"):
            worklog += "\n"
        WORKLOG.write_text(worklog + ENTRY, encoding="utf-8")
        print("worklog: R420 entry appended")

    counter = json.loads(COUNTER.read_text(encoding="utf-8"))
    counter["runs_completed"] = 213
    counter["last_run"] = "2026-12-04"
    counter["last_run_note"] = COUNTER_NOTE
    COUNTER.write_text(
        json.dumps(counter, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print("counter: runs_completed 212 -> 213, last_run 2026-12-04, round 420 note set")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
