# Cron firing receipt — 2026-12-21 (the part31 continuation close, round 736, Job 533878's task family; the label note: the pushed commits carry r736, the sequence's next was r735 — recorded honestly, never rewritten)

The interactive continuation session (the owner's directive: "Continue MASTER_PROMPT
part31 (all requests are approved) / Use GitHub actions if needed / Answer in English /
Push") opened into the deepest recovery state of the standing series and closed the
part31 leftover whole (the counter's 531st-run note: "NO version pump — the pump +
notebook re-execution + ship ride the next firing" — this firing).

## The legs

1. **PAT recovery** — `scripts/pat_recover_r729.py`: `upload/GitHub_token.txt` 93
   chars, shape-valid, stored to `scratch/.pat_credential` (mode 600) + the second
   home `.credentials/github_pat`; the askpass exec bit restored (the re-provision had
   stripped it). The secret was never printed, logged, or embedded; the remote re-added
   with a clean URL (header-based auth, no token in any URL/argv).
2. **Fetch + reset-forward** — `origin/main` fetched; the local `.git` ghost
   (`2eb0ede`, Nov-era, 1,195 behind) reset-forward mixed onto the surviving working
   tree (strictly forward, zero local-only commits — the tree == `33a8111b`, the part31
   window's pushed tip; CI there: 21/21 SUCCESS collected). **No `arena/*` refs.** The
   stray `freebuff/followups-r706` re-push (5 new stage-results commits, 171 files,
   +5,846/-533) absorbed by the REAL MERGE `1f3adf69` (three conflicts resolved at
   source), pushed, and the remote ref deleted — origin/main the only branch again.
3. **Venv drift** — DRIFTED beyond coverage (torch/rdkit/PySide6-stack/pyinstaller/
   pytest-xdist/pharmaml-editable ALL missing; numpy 2.1.3 vs the 1.26.4 pin):
   `scratch/shell/venv_repair.sh` run FOREGROUND, the second pass completing the whole
   (VENV-REPAIR-DONE + STUDIO-REPAIR-DONE; pins held: numpy 1.26.4 / rdkit 2026.9.3 /
   torch 2.14.1+cpu / sklearn 1.10.0 / pharmaml editable). The disk funded through the
   pip-cache purges, the nvidia-nccl-cu12 uninstall (384M dead weight under the CPU
   pin), and the browser-cache clears.
4. **Dev server** — PHYSICALLY BLOCKED (the standing r731/R729/R733 record): the root
   web-console `node_modules` was reaped MID-SESSION (observed alive, then gone); the
   `bun install` died ENOSPC at 100% disk at better-sqlite3's prebuild. The CI
   web-console lane is the substitute.
5. **Zip ritual (four homes + offsite)** — `pharma-ml-toolkit-v1.2.302.zip`
   (42,255,384 B, sha-256 `22124bbbe66fdbeb25c740cde2f37fde07513c74afb82a6429cf46034de3409d`,
   2,460 tracked files, leak gate 0) shipped byte-identical across root `download/` +
   the RECREATED `dist-archive/` (wiped whole by the re-provision) + the toolkit
   `download/` + `upload/`; the offsite `~/pharma-ml-toolkit-zips` rebuilt whole
   (298/299/301/302); v1.2.298 retired from the four homes per the three-window
   discipline (the independent offsite backup in place).
6. **Test gate (the ten-chunk ritual, closed whole)** — eleven groups GREEN
   (one/two/qrs/tuv/six/four-a..f); the tests/api family green in four letter
   sub-batches; the w-x web-parity lane's 12 failures all environmental (the wiped
   root node_modules — the honest no-fork record); the frontend battery 302 files /
   2,099 tests + tsc 0 + types drift 0 + ruff clean + mypy 399 green in-window.
   The gate's red-first catches: the ghost sweeps (playground twins, the `.github`
   ghost, the stale archives, the dead scaffold route), the four path-count pins,
   the six i18n render-gate extractors, the seven onResult render pins, the
   known-answer re-probes over the remediated tables, the doctor's 19-check trueing.
7. **Docs truing** — the CHANGELOG [1.2.302] section, the FEATURES inventory line, the
   worklog r736 entry, the web pins (tests 10,974 / files 2,600 / lines 756,684,
   measurement-last), both READMEs' release-record links.
8. **Counter** — 531 -> 532 recorded by this firing.

## The release (the directive's "Use GitHub actions if needed")

The v1.2.302 release record created (id 491277413) with the re-shipped source zip
asset; the tag dispatch fired the **Windows Release lane** (EXE/MSI — the lifted
installer directive), the **Release lane**, and the **Windows Install Smoke**; the CI
lane dispatched on the push. The verdicts ride their own runs (the never-predict rule);
the terminal addendum below collects what completed at close.

## Carried forward

- the bb50b99e merge-close push's CI red (the Studio frontend lane's workspace-guard
  step — the docking/md table-request pins) is repaired at source in the later pushes;
  the re-dispatched CI verdict rides the final push's run.
- the scheduled penetration-test run's failure at 12:12 (the nightly's domain) rides
  its own lane's record.
- the deep-history offsite rolling-window backfill (the standing carry).
- the dev-daemon start once the disk frees (the standing carry).

## Terminal addendum (the close-time verdicts, never-predicted)

- Collected at close: the lanes still in flight — the verdicts ride their own runs
  (collect at the next firing per the standing cadence).
