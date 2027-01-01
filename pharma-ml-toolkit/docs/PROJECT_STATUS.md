# PROJECT_STATUS — historical status snapshot

This report records the project state at its dated Part13 audit baseline; it is
not the current product or release-status source. Its older UI, PySide6 and
blocked-migration statements must be read as historical. The supported desktop
is React + TypeScript hosted by Tauri 2, the Next.js console is separate, and
the PySide6 interface is retired. Use the [repository README](../../README.md)
and [frontend guide](../frontend/README.md) for current user-facing scope.

- **Audit date**: 2026-11-21 (round 307, the 98th recorded run;
  Phase-2 addendum round 309; Phase-3 addendum round 310 — the
  interactive part13 continuation, trace 1a1fb0a0b935472d; Phase-4
  addendum + the Phase-3 browser-E2E close round 311 — the interactive
  part13 continuation, trace 1a1fc9a07e081d59; the Phase-4 close +
  Phase-5 open addendum round 312 — the interactive part13
  continuation, trace 1a1fd0516a6c330d, over the PARTIAL sixth
  rollback; the Phase-5 GNN-GUI addendum round 313 — the interactive
  part13 continuation, trace 1a1fd63a737e7e29, over the seventh
  rollback; the Phase-5 ADMET addendum round 314 — the interactive
  part13 continuation, trace 1a1fd9525b9d5b89, over the post-session
  machinery ghost-zip commit reset away per the r312 precedent; the
  Phase-5 DTA addendum round 315 — the interactive part13
  continuation, trace 1a1fdc2da50cd529, over the post-session
  machinery ghost-zip commit reset away per the same precedent; the
  Phase-5 Drug Repurposing addendum round 316 — the interactive
  part13 continuation, trace 1a1fe5e3bc4ba0f5, over the ninth
  arrival's stale-summary reconciliation — the venv SURVIVED this
  rollback (zero repair), the machinery ghost-zip commit reset away
  unpushed per the same precedent, the r315 push's CI verdict closed
  GREEN on arrival; the Phase-5 Cancer Cell-Line Drug Response
  addendum round 317 — the interactive part13 continuation, trace
  1a1fe97d37b3b40d, over the tenth arrival's stale-summary
  reconciliation — the venv survived again (zero repair), the
  machinery ghost-zip commit `9e42c69e` reset away unpushed per the
  same precedent (five-home sha parity `6fc0d25e` restored), the
  r316 push-3 CI verdict closed GREEN on arrival: `74b81167`
  19/19 check-runs success; the Phase-5 Pharmacogenomics addendum
  round 318 — the interactive part13 continuation, trace
  1a1fed8994f477c1, over the eleventh arrival's stale-summary
  reconciliation — the venv survived again (zero repair, the third
  rollback in a row), the machinery ghost-zip commit `c07a8a12` reset
  away unpushed per the same precedent (five-home sha parity
  `455cf00b` restored), the r317 push-2 CI verdict closed GREEN on
  arrival: `7df1806d` 19/19 check-runs success; the Phase-5
  Multi-objective addendum round 321 — the interactive part13
  continuation, trace 1a20009805cb138d, over the r320 verify-only
  terminal (`2df658ae`, counter 112, the tree clean, the
  four-sentinel check green) — the domain's CLOSE: the GUI leg
  over the r319-gated API family). The Phase-6 OPENING addendum
  round 322 — the interactive part13 continuation, trace
  1a201bea8763ac3d, over the THIRTEENTH rollback (the deepest class
  again: git history reset to the round-186 checkpoint `2eb0ede4`,
  origin detached, the PAT credential gone, the venv gutted at 9
  missing modules incl. rdkit/torch/pharmaml, the frontend
  node_modules wiped — recovered per the r306–r313 playbook before
  any lane work: PAT re-spliced masked and API-validated, origin
  re-attached, fetched, reset onto the r321 terminal `c9df2a5d`,
  the 14 ghost-residue paths swept — the tree 0/0 clean, the venv
  re-pinned foreground, the frontend npm ci) — the §8 evaluation
  + the lightweight workflow engine's API lane EXECUTED. The
  Phase-6 GUI addendum round 323 — the interactive part13
  continuation, trace 1a2022c2d26dbc05, over the fourteenth
  (lightest) arrival: the venv + the Studio frontend survived
  intact (zero repair), the root web node_modules wiped and
  reinstalled in the same tool-call window, one unpushed machinery
  UUID commit reset away per the r312 precedent — the §8 GUI leg
  (the Workflow Builder stage) EXECUTED; the Phase-6 REMAINDER
  addendum round 324 — the interactive part13 continuation, trace
  1a20277c05a55795, over the fifteenth (deepest-class) rollback —
  §15/§17/§18 EXECUTED, Phase 6 CLOSED. The Phase-7 addendum round
  325 — the interactive part13 continuation, trace
  1a202a6b96f48379, the FIRST clean (zero-rollback) arrival in the
  recorded era: HEAD == origin/main, the tree 0/0, the counter
  aligned at 116 — the release-gate verification round EXECUTED
  (every gate re-run from the exact release commit + the published
  artifacts verified live; the version-increment/build/publish legs
  stay honestly BLOCKED on the three §4 lanes). The part14 ARRIVAL
  round 326 — the interactive part14 continuation, trace
  1a203001d56e82d9, over the sixteenth (deepest-class) rollback
  (history reset to `2eb0ede4`, origin detached, the PAT gone, the
  venv gutted then re-pinned, the frontend node_modules wiped) —
  part14 §18's nine opening tasks executed READ-ONLY: the
  `docs/QA/PART14_PHASE1_AUDIT.md` deliverable, the critical
  Tauri/WebView2 ↔ FastAPI origin incident REPRODUCED from current
  source (D-1/D-2 live: the eight-leg probe), nothing
  committed/pushed (part14 §16.24). The part14 Phase-2/4 round 327
  — the interactive part14 continuation, trace 1a20321350ff75d1,
  over the seventeenth arrival (the lightest class: the venv pins
  verified intact — zero repair; the r326 ledger + Phase-1 audit
  deliverable + probe evidence all survived) — the incident FIXES
  EXECUTED: D-1 (the `TRUSTED_APP_ORIGINS` policy in `security.py`),
  D-2 (the scoped CORS preflight lane in `create_app()`), D-3 (the
  typed `StartupFailureCause` classification in `startup.ts` + the
  cause-aware gate headline), D-4/D-5 (`backend_manager.rs` redaction
  + handshake field validation), with the 34-test regression matrix
  `tests/api/test_trusted_origins.py` + the 9-test frontend
  classification suite green over vitest 119/119 + tsc clean +
  ruff/mypy clean. The §16.24-AUTHORIZED RECOVERY + PUSH round 328 —
  the interactive part14 continuation, trace 1a2033f36c411301, over
  the eighteenth rollback (light class — the venv pins intact zero
  repair; the root web node_modules reaper-wiped thrice, each
  recovered by the one-window makeup; the Studio frontend
  node_modules an empty shell recovered via npm ci): the owner's
  explicit "Push" received as the §16.24 authorization — origin
  re-attached, the branch reset onto the r325 terminal `ad5f00a7`
  (the 528/2 machinery divergence closed), the Tk ghost pair swept
  (census re-trued 8,589/471/0 = the terminal + the 34), every
  gate re-pinned at this arrival (trusted-origins 34/34, tests/api
  449+1s, vitest 119/119 + tsc clean, ruff/mypy clean, the web
  console render 200 + the r328 pins pair), the payload committed
  over `ad5f00a7` + the push ATTEMPTED — the lane
  credential-BLOCKED (PAT absent), riding the PAT restoration. The
  PUSH-SUCCESS round 329 — the interactive part14 continuation,
  trace 1a20356f/1a203639, over the nineteenth arrival (the
  machinery residue checkpoint reset away per convention; the
  reaper wiped the root web node_modules five times this round,
  each recovered by the one-window makeup): **the credential lane
  RESTORED and the first successful pushes of the part14 era** —
  the owner's first token channel (the PDF) arrived TRUNCATED at
  74/93 chars (the upload pipeline's redaction marker at the cut
  point; diagnosed, four-lane-tested, evidence
  `scratch/logs/p14_r329_token_analysis.txt`); the owner's second
  channel (the plain-text file) delivered the complete 93-char
  PAT — API-validated as MrMMA2004 with push permission, spliced
  to `.credentials/github_pat` (600, masked discipline, never in
  argv/env/logs) — the r328 payload PUSHED `ad5f00a7..a75f98eb`;
  the first push attempt was REFUSED by GitHub push protection
  (a machinery UUID commit had swept the token upload into
  history) — the ghost reset away, `upload/GitHub_token.{pdf,txt}`
  + `.credentials/` gitignored disk-only (the recurrence
  hardening, committed `013b3ff4`, pushed); every sandbox gate
  re-pinned at this arrival (trusted-origins 34/34 in 5.67s,
  tests/api 449+1s in 107.05s, the census 8,589/471/0 at r328
  byte-parity, vitest 119/119, tsc clean, ruff/mypy clean, the
  web console render 200 + the zip-size API 22,449,138
  exact:true + the r329 pins pair + the footer geometry measured
  bottom==docHeight) + **the part14 §13 QA deliverable set seeded
  (all ten documents)** + CI live at both pushed commits (19
  check-runs). The part14 verification round 330 — the interactive
  part14 continuation, trace 1a203891ebfdbdf9, over the twentieth
  arrival (light class — the machinery residue checkpoint
  `9fe19bd0` with its 19 residue paths reset away unpushed per the
  established convention, NO token material in it, the `013b3ff4`
  hardening holding; the venv + the Studio frontend surviving, the
  root web node_modules reaper-wiped once mid-round and recovered by
  the one-window makeup): the standing verification/maintenance leg
  — every gate re-pinned at r329 parity (trusted-origins 34/34 in
  5.90s, tests/api 449+1s in 107.21s, vitest 119/119, tsc clean,
  the web console render 200 + the zip-size API 23,489,390
  exact:true on the r329 terminal bytes at both restores, the
  agent-browser E2E zero page/console errors + the Playground
  ten-tab surface + the footer geometry exact bottom==docHeight +
  the r330 pins pair) + the r329 CI verdicts closed GREEN (both
  pushed commits 19/19 check-runs success) + the r330 ledger
  committed and pushed over `a75cabe7`. The part14 recovery round
  331 — the interactive part14 continuation, trace
  1a203c9ed7cf77c5, over the twenty-first arrival (**deepest-class
  rollback again**: history reset to the r186 checkpoint `2eb0ede4`,
  origin detached, the PAT + the venv gutted at 9+ feature modules
  with the surviving core rolled back to stale pins, the Studio
  frontend node_modules wiped, AND a new damage class — the system
  `libEGL.so.1` gone): the r322 playbook executed in full before any
  gate work (PAT re-spliced masked + API-validated as MrMMA2004;
  origin re-attached, fetched, reset onto the r330 terminal
  `a6cc830b`; the Tk ghost pair + the old-layout `.github` duplicate
  + the stale counter copy swept; the venv rebuilt pin-exact over
  three legs with the numpy-1.x wheel class documented; the libEGL
  user-mode deb-extract workaround at `~/.local/lib/egl`; the
  101-file mode wall restored) — then the queued items closed: the
  r330 CI verdict GREEN (`a6cc830b` 19/19), every gate re-pinned
  (trusted-origins 34/34 in 5.83s, tests/api 449+1s in 108.88s, the
  census re-trued 8,589/0 with `--doctest-modules`, vitest 119/119 +
  tsc clean, ruff + mypy clean, the console + zip-size API exact at
  23,489,390 B, the browser E2E zero errors + the footer geometry
  exact + the r331 pins pair) + the three living QA docs re-pinned
  (the release report's G/D gates, the BLK-6 rollback-class row + the
  r331 unblockings, the baselines' measured rows) + the r331 ledger
  committed and pushed over `a6cc830b`. The part14 verification
  round 332 — the interactive part14 continuation, trace
  1a203df0897e1065, over the twenty-second arrival (light class —
  the machinery UUID ghost `c22a421d` with its 22 residue paths
  reset away unpushed per the established convention, NO token
  material in it, the `013b3ff4` hardening holding; `origin` at
  the r331 terminal `74c31594`, the venv + the libEGL workaround
  surviving intact; the reaper wiping root node_modules five-plus
  times at a denser cadence than any prior round, the dev server
  dying with each spawning-command's end — countered by the
  atomic-window doctrine, the whole verification battery run
  inside one command window): the standing verification/maintenance
  leg — the natural queued item closed (the r331 CI verdict GREEN:
  `74c31594` 19/19 check-runs success via the authenticated API)
  + the gates re-pinned (trusted-origins 34/34 in 5.76s live; the
  console render 200 + the zip-size API 23,489,390 exact:true on
  the terminal bytes across the makeup restores; the agent-browser
  E2E zero page/console errors + the Playground ten-tab surface +
  the footer geometry exact bottom==docHeight + the r332 pins
  pair; the heavier battery — tests/api, the census, vitest, tsc,
  ruff/mypy — standing on the r331 runs over the identical terminal
  bytes, the venv verified importable and pin-exact at this
  arrival) + the r332 ledger committed and pushed over `74c31594`.
  The part14 release round 333 — the interactive continuation, traces
  1a2040a587fd6291/1a1e5c662b0b8219/1a20432a67a3244d, over the
  owner's explicit release directive ("Release the new exe and msi
  files" — the §5 publish-leg authorization): the **v1.2.240 Windows
  installer set BUILT AND PUBLISHED by the CI pipeline** (the
  `windows-release.yml` tag build, run 45047077848, all 53 steps
  success: NSIS EXE + WiX MSI, the WebView2 offline installer, the
  manifest + SHA256SUMS + the CycloneDX SBOM, the release attach —
  the release live with the EXE at 558,022,042 B and the MSI at
  710,553,078 B, the manifest's recorded commit byte-verified as the
  r333 terminal `661e3f65`; CI 20/20 at the release terminal) after
  the first attempt's two unit-gate failures were fixed at the source
  (the worklog's dropped bold ledger format r326–332 — the seven
  `**Rn — the Xth recorded run**` markers restored; the r331/r332
  recovery prose carrying absolute home prefixes into two shipped QA
  docs — scrubbed to the tilde convention; the freeze-policy leg
  repaired over the runner's own pins locally) — with the
  twenty-third deepest-class rollback recovered mid-build (history
  reset to the r186 checkpoint, the PAT + the venv + the libEGL
  workaround gutted, origin detached): the r322 playbook in full
  (PAT re-spliced masked + validated as MrMMA2004; origin
  re-attached, reset onto `661e3f65` 0/0; the resurrected residue
  swept; `venv_repair.sh` foreground exit 0; both EGL legs standing)
  — the build succeeding on GitHub's infrastructure through the
  sandbox outage + the five-home zip parity re-verified with the
  offsite re-seeded (one unique sha `0fadb6e5…`, the shipped fixed
  point standing) + every gate re-pinned over the repaired stack (37
  passed: trusted-origins + the three fix legs; the console 200 +
  the zip-size API 23,489,390 exact:true; the browser E2E zero
  errors + the footer geometry exact 3967==3967 + the live v1.2.240
  header + the pins pair) + the §5 rule honored (the version
  unchanged at 1.2.240 — the owner's directive opened the publish
  leg, not a new version; the clean-machine smoke, Stage-5
  retirement and signing lanes standing per the workflow's own
  honest closing note) + the r333 ledger committed and pushed over
  `661e3f65`.
  The part14 housekeeping round 334 — the 2h-sync cron firing
  (04:30 +08:00, job 533878, trace
  1a1e5c662b0b8219-cron-agent-loop-202611230430), over the
  twenty-fourth deepest-class arrival — the SECOND rollback wave of
  the r333 window: the sandbox recycle gutted the git lane again
  AFTER the r333 ledger push (history reset to the r186 checkpoint
  `2eb0ede4` under a machinery UUID child, `.credentials/` gone,
  origin detached, the `661e3f65`/`8d92e9e0` objects absent locally,
  the venv + the offsite + the deb-extract EGL leg wiped) with the
  working tree surviving at the r333 terminal (VERSION 1.2.240, the
  R333 worklog entry, counter 125 — the disk blobs byte-identical
  to origin/main for all six ledger files, proven BEFORE any
  destructive step): the r322 playbook re-run in full (the 93-char
  PAT re-spliced masked from `upload/MASTER_PROMPT.pdf` +
  API-validated as MrMMA2004; origin re-attached, the tags restored,
  `git reset --hard` onto the durable terminal `8d92e9e0`
  divergence 0/0; the residue swept — the retired zip strays
  v1.2.229/230/235–239 + the stale `pharma-ml-toolkit/.github/`
  workflow duplicate + the scratch strays; the offsite re-seeded,
  five homes one unique sha `0fadb6e5…`; `venv_repair.sh`
  FOREGROUND exit 0 — numpy 1.26.4 / rdkit 2026.9.1 / torch
  2.14.1+cpu / PySide6 6.8.3 with the wheel EGL stub / pyinstaller
  6.22.3 / mordred 1.2.0 with the runner-parity networkx 2.8.8
  downgrade; the BLK-6 deb-extract leg re-applied at
  `~/.local/lib/egl`, both EGL legs verified importable) + the
  published release verified directly asset-by-asset via the
  authenticated API (run 45047077848 completed/success at
  `661e3f65`; the five release assets byte-verified: EXE
  558,022,042 B, MSI 710,553,078 B, manifest 510 B, SHA256SUMS
  368 B, SBOM 23,634 B; no arena refs) + the round's NEW catch —
  the post-ledger push run 45056299925 went 18/19 with the Studio
  frontend leg FAILED on a runner-load timing flake (the
  StartupGate live-update health-strip test lost both stream
  emissions to the useSyncExternalStore pre-subscribe
  passive-effect window; frontend bytes identical to `661e3f65`
  where the job passed within the release run's 20/20) — fixed at
  source in two pieces with the assertions unchanged (the test
  drains the passive effect queue with an empty async act before
  the first emission; `useEventStreamState` resyncs its snapshot
  cache from the live store on (re)subscribe so a pre-subscribe
  transition self-heals through React's post-subscribe consistency
  check — the production edge the flake exposed), verified 5×6
  single-file + the full 16-file/119-test suite + `tsc --noEmit`
  clean + the docs-consistency suite 12/12 + the console 200 + the
  zip-size API 23,489,390 exact:true + the zip-freeze ruling (the
  five-home zip stays byte-frozen at the published release —
  `source:"release"`, `exact:true`; the r334 fix rides main past
  the tag, a re-ship would desynchronize the homes from the
  immutable release manifest; the next owner-directed bump carries
  it) + the r334 ledger committed and pushed over `8d92e9e0` — and
  the r334 CI verdict closed GREEN on arrival: `67da10dc` 19/19
  check-runs success (both the CI and the push workflows), the
  Studio frontend leg green over the fix on the runner; the part14
  ECC-installation addendum round 335 — the interactive continuation,
  trace 1a205414c4658099, over the twenty-fifth arrival (the THIRD
  rollback wave of the r333 window) recovered via the r322 playbook
  in full (the 93-char PAT re-spliced masked + API-validated
  MrMMA2004; origin re-attached + reset onto the r334 addendum
  terminal `494a7ab5` 0/0 after the six-file disk-vs-origin blob
  parity proof; the resurrected residue swept; the offsite re-seeded
  five homes one sha `0fadb6e5`; venv_repair.sh FOREGROUND exit 0;
  both EGL legs standing) + THE OWNER'S STANDING ECC DIRECTIVE
  INSTALLED (`upload/skill.txt`, disk-only + gitignored): the full
  clone at `~/ECC` (`4adeee67`, v2.2.3, 328 skills) + the
  harness install at `~/.claude` (core profile no-hooks + the four
  project-relevant capabilities machine-learning/research/security/
  documentation-governance — 14 modules, 196 skills, 628 operations)
  with the standing round-check `scratch/shell/ecc_check.sh` GREEN — and
  the r334-addendum CI verdict closed GREEN on arrival: `494a7ab5`
  19/19 check-runs success; the release assets re-verified
  byte-exact via the authenticated API; counter 126 -> 127 — and the
  r335 CI verdict closed GREEN on arrival: `58f7dcbd` 19/19 check-runs
  success (both the CI and the push workflows) — and the part14
  CI-lane round 336 (the interactive continuation, the owner's
  "check if you can do the blocked items through GitHub Actions"
  directive): **`windows-install-smoke.yml` added at the repository
  root** — the BLK-1 installer-mechanics legs CI-executed against
  the PUBLISHED release assets (the SHA256SUMS verification + the
  RELEASE_MANIFEST cross-check incl. the build-commit == the
  tag-checkout proof, the Windows Defender scan, both silent installs
  + the installed-tree verification, the INSTALLED sidecar's live
  handshake/health/guard/shutdown contract, the host launch + the
  no-orphan lifecycle, both uninstalls + removal, and the
  v1.2.231 → v1.2.240 in-place upgrade with the user-data retention
  marker); the desktop legs stay honestly BLOCKED (the GUI
  click-through, the offline WebView2 bootstrap, sleep/resume, DPI/
  multi-monitor, GPU, the 45–60-min desktop lane, consumer-edition
  fidelity — all recorded in the lane's own closing note); BLK-3/
  BLK-4 untouched; the first dispatch's verdict rode the round's
  addendum; the version unchanged at 1.2.240 (§5 no-silent-bumps);
  counter 127 -> 128 — and the verdict LANDED on arrival: nine
  dispatches total (each early failure a REAL catch fixed at the
  source — the sumfile-coverage sweep, the GITHUB_SHA-vs-checkout
  comparison, two pwsh parse hazards, the read-only `$HOME` loop
  variable, the Cargo-name host-binary discovery, the NSIS
  async-uninstaller mechanics), the ninth (run 45086526069) **GREEN
  END-TO-END — all 16 steps** on the published v1.2.240 assets; the
  round's REAL INSTALLER FINDINGS from the lane: (1) the
  v1.2.231-era MSI installs PER-USER (the `%LOCALAPPDATA%\PharmaML
  Studio` home) while the v1.2.240 MSI installs PER-MACHINE (`Program
  Files\PharmaML Studio`) — the upgrade is a cross-scope major
  upgrade landing in the previous per-user location (the empirical
  verdict); (2) the NSIS currentUser install home is ALSO the
  backend's default data dir (`APP_DIR_NAME`) — the data dir and
  the install dir COLLIDE on the per-user lane (the launched app
  writes `studio.db` + `files/` into the install tree, falsifying
  the §10 leg-4 claim — the pipeline doc trued this round); the CI
  verdict at the round terminal `3d1d9e08` closed GREEN on arrival:
  **20/20 check-runs success** (the standard 19 + the green smoke
  dispatch), every intermediate commit honestly carrying its own
  in-flight catch (19/19 standard + the dispatch's failure) — and the part14 rollback-recovery
  + release-verification round 337 (the interactive "Continue /
  Release the version that has passed the smoke tests / Push"
  directive): the FOURTH rollback wave of the r333 window recovered
  (history reset to the r186 checkpoint `2eb0ede`, remote detached,
  venv gutted, offsite wiped — the working tree captured as the
  `recovery-snap` commit BEFORE any destructive step, the tree delta
  vs `origin/main` enumerated exactly, then `git reset --hard
  origin/main` onto the durable r336-addendum terminal `a43b0554`;
  five-home sha-256 parity `0fadb6e5...63e2cb3` at 23,489,390 B
  (no re-ship, the r334 ruling); the venv fully repaired; the
  un-ledgered cut-off session's playground pair (30,047 + 16,370
  lines) preserved at `scratch/r337-wip/` for the next round's
  absorption) — THE RELEASE DIRECTIVE ANSWERED LIVE: v1.2.240 IS the
  released version that passed the smoke tests (the release PUBLISHED
  with all five assets: EXE 558,022,042 B / MSI 710,553,078 B /
  SHA256SUMS / RELEASE_MANIFEST / sbom; the smoke lane's ninth
  dispatch run 45086526069 GREEN END-TO-END all 16 steps against the
  published assets; CI at HEAD `a43b0554` 19/19 check-runs success —
  both re-verified via the authenticated API this round); the gates
  re-pinned (console 200 + the zip-size API 23,489,390 exact:true
  source:release + the 108-test quick chunk green over the repaired
  venv); the version unchanged at 1.2.240; counter 128 -> 129 — and
  the part14 retirement-confirmation round 338 (the interactive
  "Continue / Playground.py is retired (check the worklog) / Push"
  directive): the worklog retirement lineage CONFIRMED at its three
  anchors (declared v1.2.141, the TRUE retirement EXECUTED at r304
  with the collection dropping 8,643 → 7,890, the r328 ghost sweep
  of the rollback-resurrected pair) — the owner's directive
  superseding the r337 absorption plan: the playground pair is
  RETIRED, not absorbed; the un-ledgered UUID commit `96796a93`
  (exactly one commit ahead of `origin/main` = `bceb959d`, never
  pushed — the r289 cut-off pattern; it had tracked the playground
  pair + `scratch/part14.txt` into the push lane) swept per the
  r312/r318 precedent: sha-256 parity verified first (tree-path pair
  == `scratch/r337-wip/` preservation, byte-exact at
  `b81faf62...`/`c743ff6d...`, exact counts 30,026/16,317 trued),
  the `/tmp/r338-backup/` safety copies laid down, then
  `git reset --hard bceb959d` — the tree-path pair deleted with
  ZERO byte loss (the durable preservation standing at
  `scratch/r337-wip/`, tracked + pushed since r337) and
  `scratch/part14.txt` restored disk-only per the upload-ignore
  convention; the gates re-pinned (console 200 + the zip-size API
  23,489,390 exact:true source:release + the 108-test quick chunk
  exit 0 over the surviving venv + CI at HEAD `bceb959d` 19/19
  check-runs success re-verified via the authenticated API); the
  standing release verdict re-confirmed with NO re-ship (the r334
  byte-frozen ruling — v1.2.240 remains the published smoke-passed
  release); the version unchanged at 1.2.240; counter 129 -> 130 — and
  the part15 opening round 339 (the interactive "Continue MASTER_PROMPT
  part15 / Push" directive; the campaign's §17 feature-branch discipline
  honored — `part15-campaign` created off the r338 terminal after one
  more un-ledgered UUID commit swept per the r312/r318 precedent):
  Phase A discovery (HEAD == origin at `df7d6d8c`; the defect register
  read — D-1..D-3 FIXED, D-4/D-5 source-fixed cargo-blocked, D-6 OPEN;
  cargo/rustc absent in the sandbox, those legs ride the new SS11
  scripts); **the D-6 WebSocket Origin validation REMEDIATED** — the
  headline recheck answered FAIL-FIRST (12 regression tests written
  first, 6 red witnessed pre-fix, 12/12 post): the WS handshake now
  holds a present Origin/Referer to the exact REST-lane policy
  (untrusted → close 4403 before accept, VALID TOKEN INCLUDED — a
  leaked token no longer opens the event stream from a hostile page;
  absent Origin stays the non-browser lane, zero consumer breakage —
  the Rust host opens no WS itself, the smoke lane is REST-only);
  `security.py` exported `origin_is_trusted` (the REST predicate, zero
  policy change); the unchanged lanes re-pinned (full tests/api exit 0,
  ruff clean after the 101-file EXE002 mode-bit sweep, mypy 296 files
  clean, vitest 119/119, tsc clean, console 200 + the zip-size API
  23,489,390 exact:true source:release); the register's D-6 row
  converted to FIXED with executed evidence; the SS11 Windows script
  set delivered (nine PowerShell 5.1-compatible scripts at
  scripts/windows/ — doctor, test-backend, test-frontend, test-rust
  (the D-4/D-5 carrier), test-tauri, test-api-security,
  test-persistence, test-installers, collect-diagnostics —
  source-delivered, honestly execution-blocked in the sandbox, riding
  the owner's Windows box); the remaining SS13 QA doc set rides the
  campaign's next rounds; the version unchanged at 1.2.240; counter
  130 -> 131 — and the part15 continuation round 340 (the interactive
  "Continue MASTER_PROMPT part15 / Push" directive): the r337-class
  rollback recovered FIRST (history reset to the r186 checkpoint,
  remote + credentials + venv + node_modules + both zip mirrors + the
  ECC install wiped while the working tree survived at the r339
  terminal — the r322 playbook: PAT lane re-spliced from
  upload/GitHub_token.txt, origin re-attached + fetched, the
  working tree captured as the recovery-snap commit BEFORE any
  destructive step, reset onto the durable `0132d409`, the disk-only
  strays restored [part14.txt/part15.txt/.env/dev.pid], the mirrors
  re-seeded — six-home parity `0fadb6e5…a63e2cb3` at 18 zips, the
  venv FULLY repaired in one foreground window, the ECC standing
  directive re-installed GREEN [clone 4adeee67/2.2.3 + harness 14
  modules/196 skills]); the gates re-pinned (collection **8,601/0/472**
  live [the shipped pin 8,555 = the frozen v1.2.240 release + the
  46-test r327/r339 regression additions], quick chunk 108/108, ruff
  clean after the 101-file EXE002 sweep, mypy 296 clean, vitest
  119/119, tsc clean, console 200 + zip-size exact, CI at HEAD
  `0132d409` **19/19** via the authenticated API, census 1,744/569,595
  == the r339 pin via the offline replica); **D-7 found+fixed** (the
  ordinal-blind ledger-agreement guard — the failing guard its own
  reproduction, 13/13 post); **the SS13 QA doc set DELIVERED**
  (COMPREHENSIVE_REPOSITORY_AUDIT with the §3.2 verification matrix,
  BACKEND_AUDIT, FRONTEND_AUDIT incl. the root-console §6 review,
  SECURITY_AUDIT, TEST_EXECUTION_REPORT, the MANUAL_TEST_CHECKLIST
  part15 A–H extension, WINDOWS_VALIDATION_GUIDE, RELEASE_BLOCKERS,
  IMPROVEMENT_ROADMAP — every status evidence-tied, the blocked legs
  named); the version unchanged at 1.2.240 (no-silent-bumps); counter
  131 -> 132 — and the part15 round 341 (the interactive "Continue
  MASTER_PROMPT part15 / Push" directive; no rollback wave this
  round — the history intact at the r340 evidence terminal, only the
  reaper's node_modules wipe + daemon kill, carried per-call):
  **D-8 found+fixed fail-first** (the roadmap's own #2 sandbox lane,
  the D-6 frontend client half — the WS client treated every close as
  transient, so the 4403/4401 pre-accept policy closes ran the full
  reconnect ladder into a silent terminal; the minimal fix:
  `onclose` reads the close code, `POLICY_CLOSE_REASONS` makes
  4401/4403 terminal with the named cause surfaced on
  `status.terminalReason`, `connect()` clears the stale reason; the
  ConnectionBanner names the cause beside the REST-fallback notice);
  6 red witnessed pre-fix, vitest **126/126** post (was 119); the
  Python drift guard `test_ws_client_treats_policy_close_codes_as_terminal`
  added (the 4401/4403 pair pinned on both sides of the wire); the
  collection re-trued **8,602/0/472**; the SS13 QA surface trued
  (the report, the audit matrix, the roadmap #2 DELIVERED, the
  register D-8 row); the gates re-pinned (quick chunk 108/108, ruff +
  mypy 296 clean, the consistency + supply-chain suites green, tsc
  clean, console 200 + zip-size 23,489,390 exact, CI at HEAD
  `8a14c06b` **19/19** closed on arrival, the browser pass with the
  live walk 1,752/570,308/8,555 + the footer geometry exact + mobile
  390×844 zero-overflow + the evidence pair); the version unchanged
  at 1.2.240 (no-silent-bumps); counter 132 -> 133 — and the part15
  round 342 (the interactive "Continue MASTER_PROMPT part15 / Push"
  directive; no rollback wave — the history intact at the r341
  evidence terminal, the reaper escalated to between-window wipes
  carried per-call): **the roadmap's #3 + #4 both DELIVERED — the
  sandbox backlog EMPTY** — #3 the PowerShell-safe dev script set
  (dev:portable / build:portable / start:portable over the two ESM
  `.mjs` scripts — pure-Node cpSync, in-process NODE_ENV, faithful
  exit passthrough; the POSIX defaults untouched; the first CJS cut
  rejected by the root lint gate and re-landed ESM, lint clean;
  executed fake-target verification; the §6 root-console caveat
  CLOSED in FRONTEND_AUDIT) and #4 the performance baselines refresh
  (PERFORMANCE_BASELINES.md re-pinned at the v1.2.240 tree: the
  release-era rows re-measured + the NEW backend lanes — startup
  4.138 s spawn→PHARMAML-READY, health first 82.5 ms / warm
  0.9 ms, idle RSS 228.4 MiB zero-drift via the r324 read-only
  instrument, graceful shutdown 0.665 s exit 0 — with the re-runnable
  driver; the desktop matrix rows stay NOT-MEASURED by rule); the
  round's own find — the ruff full-tree sweep beyond the CI scope:
  15 permission-bit realignments (the r340 class) + 7 pre-existing
  code findings in two out-of-scope dev scripts fixed minimally
  (no semantic change, py_compile both, ruff clean both scopes);
  the gates re-pinned (quick chunk 108/108, mypy 296 clean,
  supply-chain 8/8, root console lint clean true-exit-0, console
  200 + zip-size 23,489,390 exact at 0.308 s, the API suite
  461+1 skip/462 exit 0 + the trusted-origin 34/34 + the census
  8,602/0/472 as the measurement gates; vitest 126/126 + tsc
  carried unchanged — no frontend source changed), the CI verdict
  for `9ff53b63` closed GREEN on arrival **19/19**; the browser
  pass with the live walk 1,752/570,378/8,555 + the footer geometry
  exact + the evidence pair; the SS13 QA surface trued; the version
  unchanged at 1.2.240 (no-silent-bumps); counter 133 -> 134 — and
  the part15 round 343 (the interactive "Continue MASTER_PROMPT
  part15 / Push" directive; **the SIXTH rollback wave of the part15
  era, the deepest class — the history reset to the r186 checkpoint
  (`2eb0ede`, a strict ancestor of origin/main — nothing
  local-only to sweep, rev-list 563/0); remote + PAT + venv + both
  node_modules + ECC + the offsite home wiped; the working tree
  survived at the r342 terminal content**): the r322 playbook
  re-run in full — the PAT re-spliced (the askpass + curl-config
  channels), origin re-attached (main == `84b24f5c` confirmed), the
  recovery-snap `943ce622` captured before any destructive step,
  the reset clean, 21 rollback-resurrection ghosts swept, the
  disk-only stray `scratch/part15.txt` restored, the venv fully
  repaired (all pins + the studio stack + the rdkit-stub patch),
  the frontend node_modules rebuilt, **ECC reinstalled GREEN at the
  exact r335 pins — the honest find: the plain `--profile core`
  run resolves only 7 modules/54 skills; the pins require the
  combined `--profile core --modules machine-learning,research-apis,
  security,documentation-governance` invocation → 14 modules/196
  skills**, the offsite `~/pharma-ml-toolkit-zips/` rebuilt (18
  zips, cmp-parity ok=18/bad=0, v1.2.240 sha `0fadb6e5` — the
  r340 pin), the four on-repo homes' v1.2.240 byte parity verified;
  **the round's own find — the permission-bit realignment at
  full-tree scale: 1,498 realignments (the r340/r342 reaper class
  ×100 — the rollback restored old-era disk bits on files the reset
  never rewrote; `git ls-files -s` the source of truth) + the 7
  EXE001 shebang +x restores (the r342-terminal disk parity) —
  ruff clean over the FULL tree and the CI scope after (116 → 0)**;
  **the walk re-trued (+55): 1,752 files / 570,433 LOC / 8,555
  tests — the offline replica proves 570,433 is the TRUE walk of
  the 84b24f5c tree (569,252 tracked raw newlines + 1,181
  newline-terminated counted files of 1,242 viewable; untracked
  viewables 0; the r342-recorded 570,378 was its pass-time
  undercount)**; the reaper striking ≥6 times (the node_modules
  wipe + daemon kill between windows — once between an install and
  its own lint); the gates re-pinned fresh (collection 8,602/472,
  quick chunk 108/108, ruff both scopes clean, mypy 296 clean,
  supply-chain 8/8, the drift guards 17/17, the consistency 12/12,
  vitest 126/126 + tsc clean, root lint clean true-exit-0, console
  200 + zip-size 23,489,390 exact, the ECC check GREEN, the CI
  verdict at `84b24f5c` closed GREEN on arrival 19/19); the
  browser pass with the live walk 1,752/570,433/8,555 + the footer
  geometry exact (3967/7882) + mobile 390×844 zero overflow + the
  evidence pair (the blank mobile first frame caught by the
  geometry check and re-shot fresh); the SS13 QA surface trued;
  the version unchanged at 1.2.240 (no-silent-bumps; the
  byte-frozen r334 ruling stands, NO re-ship); counter 134 -> 135 —
  and the part16 opening round 344 (the interactive "MASTER_PROMPT
  part16 / Push" directive): the SEVENTH rollback wave recovered
  pre-work (the r343 class: history at the r186 checkpoint
  `2eb0ede`, remote + PAT + venv + node_modules + ECC + both zip
  mirrors wiped, the tree survived at the r343 terminal; the r322
  playbook in full — the recovery-snap `fae6c1c2` captured before
  any destructive step, 21 ghosts swept, the mirrors rebuilt
  18/18 at the `0fadb6e5` six-home parity, ECC GREEN at the exact
  r335 pins, the one-window node_modules dance); the part16
  Phase-2 TerminatedWorkerError fix delivered at source FAIL-FIRST
  (the conservative `n_jobs=1` default across the API schema + the
  GUI form, the `-1` passthrough preserved; the typed
  worker-death translation with the original chained; the §5.3
  memory-aware clamp — concurrency reduced, never the science, the
  `parallelism` advisory always reported; 8 regression tests,
  6 red pre-fix; the OpenAPI re-exported at the 1-line default
  diff); the part16 Phase-0 audit delivered
  (`docs/QA/COMPREHENSIVE_CURRENT_STATE_AUDIT.md` — the 9-class
  phase map, the missing lanes named honestly: demo data, settings,
  the new-app resource monitor, the Phase-12 sub-lanes, the
  Phase-15 retirement stone); the QA surface trued (the r344
  executed table, the roadmap re-cut as the part16 campaign queue);
  the gates re-pinned (quick chunk 108/108, the affected ML +
  contract lanes exit 0, ruff full-tree clean, mypy 296 clean,
  vitest 126/126 + tsc clean, console 200 + the zip-size exact);
  the version unchanged at 1.2.240 (no-silent-bumps; the
  byte-frozen r334 ruling stands, NO re-ship); counter 135 -> 136 —
  and the part16 second round 345 (the interactive "Continue
  MASTER_PROMPT part16 / Push" directive): the Phase-5
  demo-data lane DELIVERED (the campaign queue's #3, the
  Phase-0 audit's MISSING row closed) — the backend
  `routes/samples.py` (the curated catalog over the 17 REAL
  shipped examples/data files, runtime
  available/size/sha256-guarded, preview-before-load, the
  one-click load with four honest payload kinds: tabular
  through the REAL loader + a FRESH store record, series →
  the times/conc arrays, library → the name+SMILES columns,
  text_file → the sha256-pinned content; no-overwrite
  structural) + the round's own NCA zero-row fix at source
  (fail-first: the shipped pk_profile.csv's pre-dose t=0 row
  the route's blanket positive-only validation wrongly
  rejected — NcaRequest now mirrors the steady-state
  precedent, negatives still rejected) + the shared frontend
  DemoDataSection wired into all NINE workspaces (the
  Introduction global entry, the registry-refresh callbacks,
  the series/library/text one-click fills into the
  PK/PD/Generative/Docking/Visualization inputs) + the
  three test lanes (test_samples.py 26/26 — the
  catalog-reality guard and the per-workflow usability
  proofs; the component suite 5/5; the drift guard 18/18);
  the gates re-pinned (collection 8,637/474, quick chunk
  108/108, the affected lanes exit 0, ruff full-tree clean,
  mypy 297 clean, vitest 131/131 + tsc clean, console 200 +
  the zip-size exact; the contract re-exported at 112
  paths/72 schemas); the version unchanged at 1.2.240
  (no-silent-bumps; the byte-frozen r334 ruling stands, NO
  re-ship); counter 136 -> 137 — and the part16 third round
  346 (the interactive "Continue MASTER_PROMPT part16 / Push"
  directive): the EIGHTH rollback wave recovered pre-work
  (the r343/r344 class: history at the r186 checkpoint
  `2eb0ede` + an unlogged UUID commit, origin + PAT + venv +
  both node_modules + ECC-at-both-legs + both zip mirrors
  wiped, the counter surviving at 137 — the r322 playbook in
  full: the recovery-snap `8524245e`, 20 ghosts swept, the
  disk-only strays restored, the venv repaired foreground,
  ECC reinstalled GREEN at the r335 pins, the mirrors
  re-seeded at the six-home `0fadb6e5` parity) — then THE
  PHASE-7 SETTINGS LANE DELIVERED (the campaign queue's #4,
  the Phase-0 audit's second MISSING row closed):
  `frontend/src/services/settings/` (the typed §10 schema +
  the framework-free store on the house useSyncExternalStore
  pattern; the schema-versioned localStorage persistence
  `pharmaml.studio.settings.v1`; validate-before-apply —
  invalid candidates rejected whole with the errors listed,
  the snapshot/document/storage untouched; validate-on-read —
  corrupt storage degrades to defaults; unknown keys
  rejected per the no-unsafe-values rule; reset-to-default)
  + the §10 inventory APPLIED (theme light/dark/system
  persistent over the `.dark` class protocol with the system
  lane following prefers-color-scheme live; density
  comfortable/compact over the root font-size scale; the
  colorblind-safe Okabe-Ito palette class re-defining
  --chart-1..5 with the live charts re-theming through the
  existing PlotlyFigure observer; the default chart export
  png/svg riding plotly's toImageButtonOptions; the
  job-completion toast watcher over the REAL event stream —
  the terminal three, dedup by event id, 6 s auto-dismiss,
  the preference gating it; the ML form's n_jobs prefill
  from the execution default with the r344 conservative 1
  unchanged; the resource-monitor preferences persisted for
  the Phase-8 lane; the diagnostics block over the version
  carriers + getLastStartupInfo) + the compact popover on
  the app header (every workspace's reach, Escape +
  outside-click close) + the tests (the three vitest suites
  26 green fail-first; the App header integration test; the
  Python drift guard `tests/test_frontend_settings.py`
  13/13 — the inventory keys, the bounds literals, the
  unknown-key rejection, the storage contract, the surface
  set, the DOM applications, the ML prefill, the toast
  vocabulary mirror, the version-carrier lockstep); the
  gates re-pinned (collection 8,650/475, quick chunk
  108/108, the affected lanes exit 0, ruff full-tree clean
  after the exec-bit residue swept — 109 EXE002 realigned +
  the 7 EXE001 restored, mypy 297 clean, vitest 158/158
  over 20 files + tsc clean + the root workspace lint clean,
  console 200 + the zip-size exact; the contract UNCHANGED —
  a frontend-only lane, the r345 stale-types incident class
  avoided by construction); the version unchanged at 1.2.240
  (no-silent-bumps; the byte-frozen r334 ruling stands, NO
  re-ship); counter 137 -> 138 — and the part16 fourth round
  348 (the interactive "Continue MASTER_PROMPT part16 / Push"
  directive): the NINTH rollback wave recovered pre-work
  (the same deepest class: history at the r186 checkpoint
  `2eb0ede` + the stale Nov-3 UUID child, origin detached,
  the PAT + the venv + the frontend node_modules + the ECC
  clone-at-both-legs + the offsite + the root dist-archive
  wiped, the counter surviving at 139 — the r322 playbook:
  the /tmp recovery snap, the ghost playground pair swept
  sha-256-verified against the r337-wip retention, the
  reset --hard to the durable `580da84c`, the venv repaired
  foreground at the exact pins, ECC reinstalled GREEN at the
  r335 pins with the sql.js dependency satisfied, the
  mirrors re-seeded at the six-home `0fadb6e5` parity, the
  console raised on the supervisor daemon) — then THE
  PHASE-8 FLOATING RESOURCE MONITOR DELIVERED (the campaign
  queue's #5, the Phase-0 audit's third MISSING row closed):
  `frontend/src/services/system/` (the typed
  ResourceSnapshot DTOs mirroring the §15 route
  field-for-field + the strict parser with the honest nulls
  preserved; the one-operation client over the EXISTING
  `GET /api/v1/system/resources` — the JobManager queue
  depth consumed, no parallel monitoring architecture; the
  geometry pocket `pharmaml.studio.resmon.v1` —
  validate-on-read, clamp-on-write, the §10 schema
  untouched) + `ResourceMonitor.tsx` (the compact floating
  panel: compact summary + detailed view with the
  System-host vs Application-process separation, drag +
  keyboard move, clamped 280–480px resize by handle AND
  arrows, the persisted visible-preference open/close,
  position + preferred size remembered across remounts, GPU
  degrading to its stated line, the absent numbers as the
  honest dash — never simulated, the cadence = the §10
  interval at the same 250ms floor, skipped while hidden,
  stopped while closed, Escape scoped to the panel's focus)
  + the header entry beside the gear (every workspace's
  reach) + the tests (four vitest suites 20 green
  fail-first — the client 4, the geometry pocket 4, the
  panel 11, the App header integration 1; the Python drift
  guard `tests/test_frontend_resource_monitor.py` 14/14);
  the gates re-pinned (collection 8,664/476, quick chunk
  108/108, the affected lanes exit 0, ruff full-tree clean
  after the 101-file EXE002 residue realigned to the index
  modes, mypy 297 clean, vitest 178/178 over 23 files + tsc
  clean + the root workspace lint true-exit-0 — the first
  cut's render-time ref mutation fixed at source; the
  contract UNCHANGED — a frontend-only lane); the version
  unchanged at 1.2.240 (no-silent-bumps; the byte-frozen
  r334 ruling stands, NO re-ship); counter 139 -> 140 — and the
  part16 fifth round 349 (the interactive "Continue MASTER_PROMPT
  part16 / Push" directive; the session split across a context
  handoff — the tenth-rollback recovery + the runs-lane code + the
  gate scripts landed pre-handoff, the full gate verification +
  the evidence pair + this ledger closed in the continuation):
  the tenth rollback found already-recovered at open (HEAD ==
  origin/main == `1ea3cc9a` — the r348 addendum terminal, pushed,
  0/0 divergence, the counter intact at 140; the PAT channel
  intact — the 93-B 600-mode credential + the askpass script 700,
  the token never in argv/URL/log; the venv zero-drift 13/13 at
  the exact pins, no repair) — then THE PHASE-12
  EXPERIMENT-TRACKING LANE DELIVERED (the campaign queue's #6
  first sub-lane, the audit's experiment-tracking MISSING row
  closed): `api/runs.py` (the `ExperimentRunRecord` joining the
  full §15.2 checklist in one queryable view — the dataset
  identifiers + version fields, the feature configuration, the
  preprocessing pipeline, the algorithm + toolkit version, the
  hyperparameters requested AND tuned, the random seed, the CV
  configuration with the parallelism advisory, the evaluation
  metrics, the environment snapshot, the model-artifact
  reference, the execution timestamps, the job-reference log
  pointer — recorded at BOTH training exits in `routes/ml.py`
  (completed + failed/cancelled) from the very objects the route
  already holds, never re-derived; the bounded `RunStore` (64,
  oldest-first evict) + the MIGRATIONS-v3 SQLite durability + the
  JSON-only rehydration on startup) + `routes/runs.py` (the
  `GET /api/v1/runs` lineage table, filterable, + `GET
  /api/v1/runs/{run_id}` the full record; 422 on bad
  status/limit, 404 on unknown run_id) + the contract
  re-exported at 114 paths/72 schemas + the generated `api.d.ts`
  re-grown + the frontend projection (`services/runs/` — the
  typed DTOs + the one-operation client; `components/runs/
  RunLineage.tsx` — the Experiment log card mounted in the ML
  Compare stage: the lineage table, the on-demand cached detail,
  the honest dash, the honest error banner) + the tests (the API
  suite 15/15, the vitest pair 20 — 198/198 over 25 files, the
  drift guard 14/14); the gates re-pinned (collection
  8,693/478 — +29 the runs lane; quick chunk 108/108; the
  affected lanes exit 0 — 73 + 26 dots, the contracts suite
  green over the changed pair; ruff full-tree clean; mypy 299
  clean — +2 the runs modules; tsc clean; the root workspace
  lint true-exit-0; the ten-chunk gate green with the one
  standing deviation decoded — chunk-5's whole-file
  nine_card_first rc=-9/137, the six-class split ALL SIX
  exit=0 23/23, the sixth verdict; console 200 + the title pin
  on the supervisor daemon — the 202,047-B body, the first
  boot's 500s recovered by the targeted subtree reinstall of the
  reaper-damaged nested-package class; the zip-size API exact;
  the six-home zip parity re-verified byte-identical
  `0fadb6e5`/23,489,390 B); the version unchanged at 1.2.240
  (no-silent-bumps; the byte-frozen r334 ruling stands, NO
  re-ship — the backend tree changes ride the next
  owner-approved ship lane); counter 140 -> 141 — and the part16 sixth
  round 350 (the interactive "Continue MASTER_PROMPT part16 / Push"
  directive; the session split across a context handoff — the
  registry-lane code + the QA truthing landed pre-handoff, the full
  gate verification + the evidence pair + this ledger closed in the
  continuation): the round opened at the pushed `39cd55c9` (0/0
  divergence, the channels intact — the PAT 93-B credential + the
  askpass script, the venv zero-drift 13/13 at the exact pins, no
  repair) — then THE PHASE-12 MODEL-REGISTRY GUI PROJECTION DELIVERED
  (the campaign queue's #6 second sub-lane, the audit's
  model-registry BACKEND row closed): `DELETE /api/v1/ml/trained/
  {model_id}` (the deletion lane riding the bounded store's own
  evict — the persisted row + vault payload gone, the honest 404 on
  an unknown id, the scope rails pinned: the §15.2 run lineage and
  the exported joblib artifacts outlive the row) + the ml client's
  `catalog(undefined)` full listing + `evictTrained` +
  `exportTrained` (the POST /api/v1/artifacts/model export — the
  one-DTO rule honored, no duplicate registry DTOs) +
  `components/registry/ModelRegistry.tsx` (the joined registry card
  in the ML Compare stage: the catalog with the per-row availability
  + the honest `requires` line, the trained registry newest-first
  with the derived version column, the on-demand cached record, the
  digest-verified joblib export, the two-click evict confirm) + the
  tests (the API suite 9/9, the vitest pair 20 — 218/218 over 27
  files, the drift guard 11/11); the gates re-pinned (collection
  8,713/480 — +20 the registry lane; quick chunk 108/108; the
  affected lanes exit 0 — 84 + 26 dots, the contracts suite green
  over the changed pair; ruff full-tree clean; mypy 299 clean; tsc
  clean; the root workspace lint true-exit-0; the ten-chunk gate
  green with the one standing deviation decoded — chunk-2's
  whole-file nine_card_first rc=-9 (the envelope leg moved from
  chunk-5), the six-class split ALL SIX exit=0 23/23, the seventh
  verdict; console 200 + the title pin on the supervisor daemon —
  the 202,052-B body, one clean boot; the zip-size API exact; the
  six-home zip parity re-verified byte-identical
  `0fadb6e5`/23,489,390 B — the two reaper-wiped homes re-seeded);
  the version unchanged at 1.2.240 (no-silent-bumps; the
  byte-frozen r334 ruling stands, NO re-ship — the backend tree
  changes ride the next owner-approved ship lane); counter 141 -> 142
  — and the part16 seventh round 351 (the interactive "Continue
  MASTER_PROMPT part16 / Push" directive): the ELEVENTH rollback
  wave recovered pre-work (HEAD at the r186 checkpoint `2eb0ede` +
  the remote + the credential gone, the venv gutted, ECC RED at
  both legs, two zip homes wiped — the PAT re-spliced + validated,
  the askpass channel rebuilt, the reset --hard to the durable
  r350 terminal `969fa0bd`, the venv repaired foreground at the
  exact pins, the disk-full cleared, the corrupted turbopack cache
  cleaned to ONE supervisor boot, ECC reinstalled GREEN at the r335
  pins via the COMBINED invocation) — then THE PHASE-12
  DATA-QUALITY LANE DELIVERED (the campaign queue's #6 third
  sub-lane, the audit's data-quality PARTIAL row closed):
  `pharmaml/data_quality.py` (the §15.4 engine: the two-stage
  SMILES validation — grammar parse, then sanitization — + the
  canonical-form duplicate census + the missing-value /
  duplicate-row / non-finite-descriptor reports + the leakage
  family [target leakage, duplicate columns, the ID-like advisory,
  the train/test overlap advisory] + the class-imbalance warning +
  the pinned unit-range vocabulary, every check read-only — the
  report describes, it never edits a user-provided cell) +
  `POST /api/v1/datasets/{id}/quality` (sync + job modes, the
  honest 404) at contract 115 paths/73 schemas + the generated
  api.d.ts re-grown + the frontend projection `services/quality/`
  + `components/quality/DataQualityCard.tsx` in the Datasets
  Validate stage (the severity chips, the pinned-code findings,
  the executed/skipped §15.4 check list, the advisory line, NO
  mutation control by design) + the tests (the API suite 22/22,
  the vitest pair 16 — 234/234 over 29 files, the drift guard
  9/9); the gates re-pinned (collection 8,746/483 — +33 the lane;
  quick chunk 108/108; the affected lanes exit 0 — 93 + 26 dots;
  ruff full-tree clean after the 101-file EXE002 residue realigned
  + the 7-file EXE001 parity set; mypy 300 clean; tsc clean; the
  root workspace lint true-exit-0; the ten-chunk gate failures=3
  all decoded honest — the stale 114-path pin trued to 115, the
  qt-doctor's real find [the PySide6 dist-info wipe] force-
  reinstalled 7/7 solo-green, the datasets REST-coverage guard
  trued to the lane-split truth — plus the six-class split ALL SIX
  exit=0 23/23, the eighth verdict; console 200 + the title pin —
  the 202,049-B body; the browser pass zero errors with the footer
  LIVE walk 1,800/576,696 + geometry exact + mobile 390 clean +
  the zip-size API exact; the six-home zip parity byte-identical
  `0fadb6e5`/23,489,390 B; CI at `969fa0bd` 19/19 pre-push); the
  version unchanged at 1.2.240 (no-silent-bumps; the byte-frozen
  r334 ruling stands, NO re-ship — the backend tree changes ride
  the next owner-approved ship lane); counter 142 -> 143
  — and the part16 eighth round 352 (the interactive "Continue
  MASTER_PROMPT part16 / Push" directive): the TWELFTH rollback
  wave recovered pre-work (HEAD at the r186 checkpoint `2eb0ede` +
  the remote + the credential gone, the venv gutted — the PAT
  re-spliced + validated via the r349-class drill, the askpass
  channel rebuilt, the origin re-attached [origin/main = the r351
  terminal `4f73c907`], the /tmp tree backup captured with its
  sha-256 manifest BEFORE the reset, the `git reset --hard 4f73c907`
  clean; the venv repaired foreground — with the round's own NEW
  find: the mirror's `PySide6` wheel is a bindings-only shim whose
  RECORD carries zero plugin entries, so the studio leg needed the
  `PySide6_Essentials==6.8.3` payload wheel re-fetched — the 95-MB
  wheel that actually ships `Qt/plugins/platforms/libqoffscreen.so`;
  the qt-doctor solo re-probe 7/7 green; the frontend npm ci + the
  root bun install re-run; the disk pressure [the 2.4-G raw backup
  gzipped to 1.6 G] cleared) — then THE PHASE-12
  DIAGNOSTICS/RECOVERY LANE DELIVERED (the campaign queue's #6
  fourth and final sub-lane, the audit's diagnostics PARTIAL row
  closed — the #6 queue now EMPTY): `GET /api/v1/system/diagnostics`
  in routes/system.py (the §15.5 checklist: the dependency
  availability block — the 21-probe requirements.txt vocabulary
  with import + version + the required/optional tier, a broken
  probe a REPORTED state never a 500 — + the scientific-tool
  functional probes [rdkit's §15.4 grammar parse reused, torch's
  tiny tensor op, the selfies round-trip; absent tools the honest
  null] + the storage health [the persistence status + the data-dir
  disk block + the database/vault sizes, or the honest ephemeral
  note] + the crash diagnostics [the ten most recent FAILED jobs
  with their errors, from the SQLite history when persistent] + the
  log configuration report [read-only] + the recoverable job state
  [the persisted history vs the in-session manager, honestly split
  — QUEUED/RUNNING rows from a dead process are NOT resumed,
  checkpointing stays queued scope]) + `POST /api/v1/system/cache/cleanup`
  (the safe cleanup over the enumerated derived cache only — the
  samples stats cache via its own new public `clear_stats_cache()`,
  every user-data surface named preserved, §15.5's verbatim rule
  riding both sources; the tests pin the guarantee by seeding user
  data, priming the cache, cleaning, and asserting every surface
  survives byte-for-byte) at contract 117 paths/73 schemas + the
  generated api.d.ts re-grown + the frontend projection
  `services/system/diagnostics.ts` (the typed DTOs + the strict
  parser + the two operations on the EXISTING systemApi — no
  parallel system service) + `components/system/DiagnosticsCard.tsx`
  mounted in the Introduction workspace beside the studio-database
  section it completes (the ONE mutation control is the safe
  cleanup — the diagnostics read-only by design); the tests (the
  API suite 19/19 incl. the user-data-survives-the-cleanup
  fail-first proof, the vitest pair 20 — 254/254 over 31 files, the
  drift guard 11/11); the gates re-pinned (collection
  8,776/0/485 — +30 the lane; the affected lanes exit 0; ruff
  full-tree clean after the 108-file EXE001/EXE002 mode residue
  realigned to the git-index modes + the 7-file EXE001 shebang
  parity set restored; mypy 300 clean; tsc clean; the root
  workspace lint true-exit-0); the version unchanged at 1.2.240
  (no-silent-bumps; the byte-frozen r334 ruling stands, NO
  re-ship — the backend tree changes ride the next owner-approved
  ship lane); counter 143 -> 144
  — and the part16 ninth round 353 (the 02:30 cron firing): the
  THIRTEENTH rollback wave recovered pre-work (HEAD back at the
  r186 checkpoint `2eb0ede`, the remote + `.credentials/` gone, the
  venv gutted [rdkit/torch/shap/PySide6 MISSING, numpy drifted to
  2.1.3] — the PAT re-spliced + API-validated via the r352-class
  short-circuit drill, the askpass channel rebuilt, the origin
  re-attached [origin/main = the r352 terminal `57ffa9c9`], the /tmp
  tree backup captured with its sha-256 manifest BEFORE the reset
  [157 modified tracked files], the `git reset --hard 57ffa9c9`
  clean with ZERO untracked ghosts [no arena refs, no stashes], the
  108-flag EXE001/EXE002 file-mode residue realigned to the
  git-index modes, the venv repaired foreground at the exact pins
  [numpy 1.26.4 / torch 2.14.1+cpu / rdkit 2026.9.1 / PySide6 6.8.3
  / pharmaml 1.2.240, the Studio EGL leg green], the rolled-back
  root `dist-archive/` home + the offsite mirror re-seeded
  byte-identical) — then THE PHASE-9 GRID-BOX VISUALIZATION LANE
  DELIVERED (the roadmap's #7, the LAST numbered item — the
  campaign queue now FULLY EMPTY): `components/docking/
  GridBoxViewer.tsx` — the synchronized protein + box + ligand 3D
  view in ONE Three.js scene in the receptor's own coordinate frame
  (the receptor CPK point cloud with the round-sprite shader, the
  unit-edge box wireframe + translucent faces re-positioned/
  re-scaled from the SAME six state variables the stage-6 dock
  request serializes — the numeric inputs the ONE mutation surface
  so the view can never drift from the submitted request, the
  binding-site census cloud rebuilt per config, the reference
  ligand ball-and-stick over the page's own parsed bonds, the XYZ
  reference-frame triad, orbit/zoom/pan, the camera fitted to the
  combined protein ∪ box ∪ ligand sphere; the readouts — center/
  size in Å, volume, the in-box censuses; the four visibility
  toggles; the six-code validation vocabulary over
  `services/docking/gridBox.ts`'s pure lane [describe-never-gate]
  with the pinned reference-frame + spacing notes rendered verbatim
  [the backend DockRequest carries NO spacing field — stated, not
  an imagined control]; the honest no-receptor/WebGL fallbacks; the
  full disposal + resource-aware rendering discipline; Three.js =
  the house's own Phase-Eighteen dependency, zero new packages) +
  the stage-4 mount; the tests (the vitest pair 33 [12 component +
  21 logic — 287/287 over 33 files], the drift guard
  `tests/test_frontend_gridbox.py` 13/13 — the synchronization
  pin, the never-shift rule verbatim, the three-way spacing honesty
  [the lane note + the rendered note + the schema really carries no
  spacing field], the props-only never-fabricate scan, the
  one-mutation-surface scan); the gates re-pinned (collection
  8,789/0/486 exact [+13 the guard], ruff full-tree clean, mypy 300
  clean, tsc clean, the frontend production build green, the root
  workspace lint true-exit-0); the version unchanged at 1.2.240
  (no-silent-bumps; the byte-frozen r334 ruling stands, NO
  re-ship); counter 144 -> 145
  — and the part17 opening round 356 (the interactive
  "MASTER_PROMPT part17 / Push" directive): the SIXTEENTH rollback
  recovered pre-work (HEAD back at the r186 checkpoint `2eb0ede`,
  the remote + `.credentials/` wiped, the venv gutted, both ECC legs
  wiped, the root dist-archive + the offsite wiped — the PAT
  re-spliced + API-validated via the r352-class drill, the origin
  re-attached [origin/main = the r355 terminal `97551e76`, exactly
  the part17 mandate's stated inspection SHA], the /tmp/r356-backup
  tree snapshot with its sha-256 manifest [158 modified tracked
  files] BEFORE the reset, the `git reset --hard 97551e76` clean
  with zero ghosts, the six-home zip parity re-seeded ALL SIX
  `0fadb6e5` x 23,489,390 B, the venv repaired foreground at the
  exact pins [VENV-REPAIR-DONE + STUDIO-REPAIR-DONE], the frontend
  npm ci [210], ECC REINSTALLED GREEN at the r335 pins, the mode
  residue realigned) — then the part17 §2 re-audit delivered
  (`docs/QA/ROUND356_COMPREHENSIVE_AUDIT.md`: the live repository
  state re-inspected [CI 19/19 at `97551e76`, the v1.2.240 release
  assets], the previous-phase verification table, the honest gap
  table [the penetration-testing program, the generic Multi-Response
  ML, and the RSM engine all genuinely NOT_IMPLEMENTED — the
  worklog's zero-mention proof], and the four-lane campaign queue
  recorded) + the §3.3 Plotly contradiction TRUED with the dated
  addendum (the part11-era "zero imports" prose stands as the
  historical record, the r291 adoption is the live truth) + THE
  §3.1 DATASET-DELETION LANE CLOSED (the campaign's first lane):
  the Datasets · Inspect per-row Delete action behind the two-step
  confirmation (name + metadata + the scope note) over the EXISTING
  typed `datasetsApi.remove` (no duplicate client, no new endpoint)
  with the honest 404 lane, the registry refresh, the
  deleted-selection clear, and the propagation guard; the vitest
  §3.1 flows (15 over the page suite) + the drift guard
  `tests/test_frontend_datasets_delete.py` 14/14; the
  capability-matrix row trued PARTIAL -> PASS (the census 66/5).
  The version unchanged at 1.2.240 (no-silent-bumps; NO re-ship);
  counter 147 -> 148. The campaign's next lanes: P1 the
  penetration-testing program, M1 the Multi-Response ML, R1 the
  RSM engine, G1 the remaining §3.2 UI consumers.
  — and round 357 (the interactive "Continue MASTER_PROMPT part17 /
  Push" directive, the first P1 lane): the SEVENTEENTH rollback
  recovered pre-work (the remote + `.credentials/` gone again over
  the r186-checkpoint HEAD while the working tree carried the pushed
  r356 terminal — the PAT re-spliced + API-validated via the
  r352-class drill, the origin re-attached [origin/main = the pushed
  r356 terminal `dce99b1b`, the session's own push verified LANDED],
  the ghost sweep over the checkpoint residue [playground.py +
  test_playground.py + the nested ci.yml + the three retired
  v103/105/106 zips — the parity delta EXACTLY zero after the
  sweep, census 1,813 == 1,813], the venv repaired at the exact
  pins [rdkit 2026.9.1 / shap / the PySide6 stack / mordred /
  meeko / gemmi / selfies / torch 2.14.1+cpu / numpy 1.26.4 /
  matplotlib 3.10.9 / ruff 0.17.1 + mypy 2.4.0, the 101-file EXE002
  mode residue realigned, the two bundled rdkit-stub `None`-member
  annotations patched locally]) — then **THE P1 PENETRATION-TESTING
  PROGRAM DELIVERED** (the campaign's first queued lane, part17 §4):
  the focused automated security suite
  `tests/api/test_penetration_security.py` (**67 tests**, the §4.3
  list against the real stack, OWASP-mapped, complementing the
  standing 34-leg origin matrix + the 12/12 WS lanes + the 8/8
  supply-chain guard) + the four program documents
  (`THREAT_MODEL.md`, `PENETRATION_TEST_PLAN.md`,
  `PENETRATION_TEST_REPORT.md`, `SECURITY_REMEDIATION_REGISTER.md`)
  + the isolated ZAP lane (`.github/workflows/penetration-test.yml`
  scheduled Monday 04:30 UTC + dispatch, `tools/zap_target.py` the
  disposable seeded loopback target, the Automation-Framework config
  + the Replacer-rule token injection, the severity gate
  `tools/zap_gate.py` + the documented suppression channel with
  justification + expiry) + **the F-356-01 find FIXED** (the
  Content-Disposition injection via artifact filenames —
  `safe_filename` at the three registration sites + the
  defense-in-depth header strip, retested 3/3) + the F-356-02
  hygiene observation recorded OPEN (the root ci.yml `branches:
  ain]` cosmetic defect — pushes to main still fire CI, verified via
  the Actions API; the register documents why the fix is left to the
  owner) + the remote evidence re-verified (CI **19/19 at `dce99b1b`**
  via the authenticated poll, the v1.2.240 release assets intact).
  The gates re-pinned: the collection **8,870/0/488 exact** [= the
  r356 pin 8,803/0/487 + 67 + 1 file], ruff full-tree clean, mypy
  src 300 clean, the neighbors green, CI 19/19 at the terminal
  pre-push. The version unchanged at 1.2.240 (no-silent-bumps; NO
  re-ship); counter 148 -> 149. The campaign's next lanes: M1 the
  Multi-Response ML, R1 the RSM engine, G1 the remaining §3.2 UI
  consumers.
- **Audited base**: `origin/main` = `5446e89b` (the r306 close-out);
  Phase-2 addendum on `19effec8` (the r308 close-out); the Phase-3
  addendum verifies `ca1accc9` (the r309 close-out) clean and lands
  with the round-310 commit; the Phase-4 addendum verifies `1bbe7316`
  (the r310 terminal) — NOT clean: three latent r310 close-out
  defects found and fixed at the source (the 18/19 Studio MD
  segfault, the stale FEATURES.md freeze stamp, the twin note-cell
  regression) — and lands with the round-311 commit (the fifth
  rollback recovered first: PAT/origin/reset/venv per the r306–r308
  playbook).
- **Scope**: whole repository — source, tests, docs, release
  artifacts, web pins, archive ritual.
- **Status labels** (part13 §22): PASS / PARTIAL / FAIL / BLOCKED /
  NOT APPLICABLE. Nothing here converts absence of evidence into a
  pass; every row names its evidence.
- **r365 addendum (2026-11-26, the part18 campaign, trace
  1a218363342face5):** the first executed part18 increment -- the
  unsupervised clustering lane (DBSCAN / Mean Shift / Spectral with
  the shared honest diagnostics), the Isolation Forest anomaly lane,
  and the EXPERIMENTAL RL lane (Q-Learning / SARSA / compact DQN /
  REINFORCE / Actor-Critic over GridWorldEnv+MDPSpec, the §6
  separation rule enforced by test) all VERIFIED_COMPLETE with the
  full Python->API->contract->frontend->test chain (the contract
  128->134 paths; the generated types re-grown; the drift gates
  trued); the MANDATORY studio.py retirement EXECUTED (the launcher
  quarantined at legacy/studio.py with the banner, the README launch
  commands replaced, the tools' paths updated, 12 retirement guards
  in tests/test_legacy_retirement.py; the ui/-pages quarantine
  completion honestly OPEN); docs/DESIGN.md created (§12.4); the
  eighteenth-class rollback recovered pre-work per the r306-r364
  playbook; the v1.2.242 ship (notebooks re-executed, the six-home
  zip + the offsite mirror).


## 1. Where to look for what

- **This file** = the authoritative current-state summary. Where a
  per-audit doc (`docs/part12_audit/*`) disagrees on status, this file
  wins (their stale rows were trued at the r307 reconciliation; the
  audits' original findings are preserved as history in git).
- Release gates: `docs/RELEASE_READINESS.md` (generated + addenda).
- Integration tiers: `docs/CAPABILITY_INTEGRATION_MATRIX.md` +
  `docs/part12_audit/BACKEND_GUI_INTEGRATION_MATRIX.md`.
- Per-round engineering ledger: `CHANGELOG.md` + repo-root `worklog.md`
  + `PROJECT_AUDIT_PROGRESS.md`.

## 2. Verified current state (evidence gathered this round)

| Item | Value | Evidence (this session) |
| --- | --- | --- |
| Repository | public, default branch `main` | GitHub API, authenticated |
| HEAD | r307 audited at `5446e89b`; the Phase-2 addendum verified `19effec8`; the Phase-3 addendum verifies `ca1accc9`; the Phase-4 addendum verifies `1bbe7316`; the Phase-5 addenda verify the r312 push-2 terminal (`e28ea93c`), the r313 push-2 terminal (`ac5bcd6b`), the r315 push (`b8f2e1cf`), the r316 push-3 (`74b81167` — the r317 continuation opened on it, the post-session machinery ghost-zip commit `9e42c69e` reset away unpushed per the r312 precedent, the disk homes restored with five-home sha parity `6fc0d25e` exact), and this round's r317 push
  (the r318 continuation opened on its push-2 re-ship `7df1806d`, the
  post-session machinery ghost-zip commit `c07a8a12` reset away
  unpushed per the r312 precedent, the disk homes restored with
  five-home sha parity `455cf00b` exact), and this round's r318
  push | fetch + reset --hard + ghost sweep (r307–r318); the
  Phase-6 remainder closed at the r324 terminal `08331ee7`
  (pushed, CI 19/19) and the Phase-7 verification round opened on
  it CLEAN — the first zero-rollback arrival: HEAD == origin/main,
  the tree 0/0, nothing recovered — riding its own push |
| CI at HEAD | the r324 push `08331ee7` re-verified live at the
  Phase-7 opening: **19/19 — all check-runs success** (the
  authenticated check-runs poll, this round); this round's push
  re-verifies all jobs | the live check-runs poll (this round) |
| Published release | v1.2.231 (not draft): EXE 557,655,583 B · MSI 710,122,853 B · RELEASE_MANIFEST.json · SHA256SUMS.txt — the v1.2.240 SOURCE archive shipped (four homes + offsite, 18 zips) but the Windows release lane stays gated on the clean machine (§4); no silent release claims | `releases/tags/v1.2.231` |
| Version carriers | VERSION · pyproject · `pharmaml.__version__` · TS carrier · CHANGELOG · tauri.conf.json · version_info.txt — all 1.2.240 | read directly this session, lockstep guard green |
| Test surface | 8,555 collected / 0 errors (`tests/` + `src/pharmaml` `--doctest-modules`, 470 files — the r324 re-true: +30 the Phase-6 remainder lanes over the r323 8,525 — 9 the §15 resource-monitoring route suite + 8 the §17 supply-chain guard + 13 the §18 documentation-consistency guard) — PLUS the component-test lane: 110 Vitest tests / 15 files over the Studio frontend (+8 the r323 Workflow Builder suite: the registry line, the template chain, the validate/run round trips, the 422 verbatim, the client-side gate, the job relay, the runs ledger) — the r325 Phase-7 verification re-ran the FULL ten-chunk gate over the collection (all legs green incl. the two makeup legs: the quiet-container Qt makeup + the one-window web-parity makeup) + ruff/mypy/tsc + vitest 110/110 + the contract drift gate | fresh collection + vitest this round |
| Census | 1,706 files / 567,800 lines / v1.2.240 (the r325 re-true over the r324 1,704/567,706: +2 files — the r325 pins pair — +94 the round's counted doc deltas — live-walk semantics; the Python replica's +98 counts the four 0-byte `__init__.py` files as 1 line each, the r309-documented bias; the pin equals the live walk; verified three-way: walk = live API = page render) | this round's census walk |
| Source archive | v1.2.240 — re-shipped same-version at r319, r321, r322, r323, r324 AND r325 (the r303/r304/r317 convention: the §15/§17/§18 remainder lanes + this row's re-true ride the r324 rebuilt archive — terminal-of-record `19aa2d3f` at 22,092,317 B, six-home parity ALL OK + the offsite mirror at 18 zips; the r325 Phase-7 verification round re-shipped at the trued fixed point — the terminal sha/bytes live in the repo-root worklog per the §7/r312 convention, never in-archive) | sha256 across the homes + offsite |
| venv pins | numpy 1.26.4 · torch 2.14.1+cpu · rdkit 2026.09.1 · sklearn 1.5.2 · pandas 2.2.3 · pharmaml 1.2.240 — zero drift vs `requirements.txt` (re-probed at the r325 Phase-7 opening — all pins exact, zero repair, the first clean venv arrival) | import probes (r319: rdkit was found missing after the eleventh rollback's partial hydration — `venv_repair.sh` ran FOREGROUND and the full import surface + the Studio GUI stack verified) |
| part14 trusted-origin incident (D-1..D-5) | **FIXED at r327** (the r326 audit's Gate B FAIL closed at source level): the packaged WebView2 origin `http(s)://tauri.localhost` is a scheme-strict host-exact trusted app origin (`security.py` `TRUSTED_APP_ORIGINS`); the scoped CORS lane answers preflights for the trusted + loopback-dev origins only (anchored regex, exact-origin echo, `allow_credentials=False`); the health-failure classification is typed (`StartupFailureCause`: auth/network/http/protocol) with a cause-aware gate headline; the Rust handshake path redacts the raw line and field-validates port/token/pid/version. Auth NOT bypassed (the 401 lane pinned), Host stays loopback-only (P7/P8 pinned), lookalikes/subdomains/ports stay 403 + no-CORS-grant. Rust compile verification BLOCKED (no cargo in this sandbox) — the `#[cfg(test)]` malformed-handshake suite rides the first Rust toolchain | `tests/api/test_trusted_origins.py` (34 green), `scratch/logs/p14_r327_origin_probe_postfix.txt` (P1/P2 403→200, P3/P4 405→200, P5–P8 unchanged), vitest 119/119 incl. the 9-test D-3 suite, tsc clean, ruff/mypy clean |

## 3. The six previously-open audit items — CLOSED (re-verified in-tree this round)

1. **Standalone Leverage/Williams AD** — CLOSED r303:
   `ml/applicability.py::leverage_williams` (hat-matrix leverage,
   h\* = 3(p+1)/n, standardized-residual band, regression-only guards)
   + `plot_williams` + `/api/v1/applicability-domain/leverage-williams`
   (job/sync + figure artifact + the four-entry catalog) + the ML
   workspace's Williams lane; 23 unit + 3 figure + 7 route tests.
2. **Fingerprint chirality configuration** — CLOSED r303:
   `include_chirality` through `compute_fingerprints` /
   `FeatureConfig` / `/api/v1/chemistry/fingerprints` + the Datasets
   card (morgan-only, default OFF — byte-identical history);
   8 descriptor + 8 factory + 3 route tests.
3. **Semi-supervised `/evaluate` GUI integration** — CLOSED r303: the
   GUI consumer of `POST /semi-supervised/evaluate` landed.
4. **Semi-supervised job-mode argument correction** — CLOSED r303: the
   route's job mode passed a spurious `manager` kwarg (every job
   submission raised TypeError while sync masked it); fixed and pinned
   (the COMPLETION pin rides RELEASE_READINESS).
5. **Tk playground retirement** — CLOSED r304: `playground.py`
   (30,047 lines) + `tests/test_playground.py` (16,370 lines) left the
   tree; the v1.2.141 declaration executed; the zip builder's NEGATIVE
   gate pins the pair's absence; collection re-trued 8,643 → 8,362.
6. **SBOM generation + release attachment** — CLOSED r304:
   `packaging/sbom/sbom.cdx.json` (CycloneDX 1.6, 40 components,
   validated + reproducible) ships in the archive; the Windows
   workflow's step 22b regenerates it on the runner and self-registers
   its hash into SHA256SUMS.txt.

## 4. The three honest BLOCKED lanes (unchanged gates; Phase 2 executed around them)

- **C-3/C-5 clean-machine smoke test** — a genuine Windows 10/11 x64
  machine (physical or fresh VM, no dev tools) is required; a GitHub
  Windows runner is not a clean machine. BLOCKED.
- **Stage-5 PySide6 retirement** — gated behind the clean-machine pass
  + demonstrated feature parity (the rule the campaign set). BLOCKED.
  Phase-2 decision record (round 309): retirement does NOT proceed this
  phase — the parity ledger (§3.5: 65/73 PASS React rows, 6 PARTIAL)
  plus the machine gate both stand; the decision is now explicit, not
  implicit.
- **Installer digital signing** — certificate-gated (Authenticode +
  timestamping; secrets in GitHub Actions, never in the repository).
  BLOCKED. Phase-2 deliverable: the exact requirement + staged lane now
  documented in `docs/security/INSTALLER_SIGNING_ASSESSMENT.md` (round
  309) — the gate opens the day the certificate exists in Actions
  secrets; nothing about the current unsigned state was embellished.

## 5. Release posture (part13 §5)

- The published v1.2.231 binaries were built from an earlier commit
  than `main` — do not assume they include later source changes.
- Source-tree changes re-ship the archive at the SAME version (the
  r303/r304 same-version convention; superseding shas recorded in the
  CHANGELOG/worklog per the r301 three-sha convention). The published
  Windows assets are never overwritten by source re-ships.
- A NEW version (v1.2.232+) ships only after the applicable release
  gates pass (part13 Phase 7) — which requires the BLOCKED lanes to
  clear first. No silent version bumps, ever.
- **part14 §16.24 supersedes the part13 push-per-round protocol**: no
  commit, push, publish, tag, or branch deletion without explicit
  authorization — **RECEIVED at round 328, EXECUTED at round 329,
  and EXERCISED standing at round 330+**: the r328 payload pushed
  `ad5f00a7..a75f98eb` after the PAT
  restoration (the token API-validated masked; the truncated-PDF
  channel diagnosed + the complete plain-text channel accepted);
  the token-sweep ghost refused by GitHub push protection was
  reset away (reflog-resident, never pushed) and the credential
  paths gitignored disk-only (hardening commit `013b3ff4`, pushed).
  The same-version re-ship rides this push-success round per the
  shipped-fixed-point convention (the §5 bullets above). The r330
  maintenance push (the ledger payload over `a75cabe7`) rides the
  same standing authorization — the owner's "Push" directive
  re-received every round; the r329 CI verdicts closed GREEN at
  r330's close (both commits 19/19 check-runs success).

## 6. Next-campaign priorities (part13 Phases 2–7, in order)

- **Phase 2** — EXECUTED (round 309, the interactive continuation):
  the six items each got their in-tree leg (the offline-runtime config
  audit — offlineInstaller WebView2 + frozen-own-Python sidecar +
  compiled host; the upgrade/uninstall + user-data design proof —
  `%LOCALAPPDATA%` data home outside the install dir + 67-test
  backup/restore surface; the PySide6 decision record; the signing
  assessment deliverable). The machine/certificate legs stay honestly
  BLOCKED — full evidence table in
  `docs/part12_audit/WINDOWS_CLEAN_INSTALL_REPORT.md` § "part13
  Phase 2".
- **Phase 3** — EXECUTED (round 310, the interactive continuation,
  trace 1a1fb0a0b935472d): the component-test lane is real — Vitest
  5.1 + jsdom 31 + React Testing Library 16.3 + user-event 14.6 +
  jest-dom 8 as pinned devDependencies (npm-locked for the CI's
  `npm ci`), `vitest.config.ts` + the setup module, and 7 test files /
  48 tests over the REAL component tree: the shell navigation, the
  §14.1 startup-gate states + §14.2 controlled restart, the §13
  event-stream reconnection engine (hello/replay/backoff/liveness/
  shutdown), the nine-workspace registry guard, the UI atoms'
  a11y contracts, the §22 chart-surface contracts (hovermode pin,
  point identity, purge), and the Datasets workflow's first stage
  end-to-end (file selection, upload submission, typed API errors,
  job progress + cancellation, the COMPLETED relay, the registry
  table + row limit, the registry failure state). The CI
  studio-frontend job runs the lane after the build. **CLOSED by the
  round-311 continuation** (trace 1a1fc9a07e081d59): the queued
  browser-E2E lanes executed over the vite proxy (the r290/r291
  daemon pattern — the double-forked FastAPI backend on 8017 + Vite
  on 5174 with the dev-same-origin token channel, both surviving the
  sandbox reaper): the §14.1 app boot, the Generative AI workspace's
  full §11.4 workflow (the genetic-optimization job + verdict, the
  descriptor-engine validation Valid—10/Invalid—0, Filter/Rank),
  the honest error-handling lane (the similarity objective's own 422
  verbatim), the Visualization workspace's stat/md-series/report
  lanes + the artifact registry with the backend's sha256 digests,
  and the visual-regression baselines (desktop + 390px mobile, zero
  overflow + dark) — zero page/console errors across the run, 10
  evidence screenshots under `docs/gui/screenshots/r311-*`.
- **Phase 4** — CLOSED (rounds 311 + 312): the r311 §9.3 leg (the
  scaffold-aware coverage bridge, `ml/scaffold_coverage.py`, 18
  tests/doctests) + the r312 API connection — the r311-queued
  Model-Evaluation/Applicability-Domain row EXECUTED: the
  `/api/v1/model-evaluation` family over the REAL backend —
  `conformal-regression` (`calibrate_split_conformal` +
  `predict_interval` + empirical coverage + optional
  groups/scaffold-aware diagnostics), `conformal-classification`
  (split | label-conditional + per-class coverage rows), and
  `coverage-diagnostics` (the standalone Wilson report, groups |
  scaffold-aware) — 17 route tests, the OpenAPI contract re-exported
  (90 paths). The remaining §9.1/§9.2/§9.4/Report-Builder/Model-Card
  queued remainders stay queued, each with its honest status:
  **§9.1 Active Learning** REAL in-tree (the chemical-space
  integration queued); **§9.2 Chemical Space Explorer** scattered-real
  (the integrated workspace queued); **§9.4 Automated Benchmarking**
  real (the shared-protocol comparison surface queued); **Report
  Builder** `viz/report.py` real (§12's checklist queued); **Model
  Cards** `ml/model_card.py` real (§13's field audit queued).
- **Phase 5** — OPENED (round 312, the first item's API leg): the
  GNN/MPNN API lane EXECUTED — `POST /api/v1/dl/gnn-train` (the REAL
  `GraphClassifier` over inline graph specs or the synthetic motif
  fixture, sync/job, honest stage-level telemetry — the torch GNN
  trainer has no live per-epoch callback, loss_history_ lands after
  the fit, no fabricated epoch stream) + `POST /api/v1/dl/gnn-predict`
  (the graph models' own prediction path; `/api/v1/ml/predict` and
  `/ml/explain` refuse graph models up front with the pointer), 13
  lane tests + the node-feature width guards. **Round 313 closed the
  first remainder item — the GNN GUI card in the Deep Learning
  workspace** (the frontend lane over the API): the graph-lane section
  with the live vocabulary selects off the catalog's `gnn` block, the
  synthetic/inline source switch with client-side validation before
  any request, the full trainer controls, the job-mode COMPLETED
  relay into the graph model card, and the predict lane on the
  graph models' own path — 7 component tests + the browser-E2E golden
  path (zero page/console errors, evidence screenshots r313-*).
  The REMAINDER rides the next continuation: **Round 314 EXECUTED the
  ADMET item — both legs in one round** (trace 1a1fd9525b9d5b89): the
  API lane (`GET /api/v1/admet/endpoints` — the vendored
  swansonk14/admet_ai 52-endpoint registry with the quality joins,
  the low-confidence warning set, the radial axes with directionality
  and the honest provenance block; `POST /api/v1/admet/score` — the
  per-molecule scorecard over a SMILES batch: the 11-property
  physchem panel with the PAINS/BRENK/NIH FilterCatalog counters, the
  five-axis radial summary on the DrugBank quantile grid, the
  low-confidence list — sync-only light compute, batch cap 100,
  invalid rows reported per-row, the §11.1 disclaimer riding every
  answer; 8 route tests) + the GUI lane (the "ADMET Profile" stage
  in the Machine Learning workspace — the registry vocabulary line,
  the SMILES textarea with client-side validation before any
  request, the per-molecule scorecard cards with the radial bars,
  the honest verdict + provenance + disclaimer lines; 7 component
  tests + the browser-E2E golden path). §11.1's own rules held: the
  41 TDC-trained ensembles are NOT shipped and never invented — the
  provenance block states the absence; predicted values are model
  estimates, never experimental facts. **Round 315 EXECUTED the DTA
  item — both legs in one round** (trace 1a1fdc2da50cd529): the API
  lane over the REAL in-tree backend `ml/dta.py` (`GET
  /api/v1/dta/registry` — DeepDTA's three alphabets verbatim, the AAC
  arithmetic, the honest 0-checkpoints provenance; `POST
  /api/v1/dta/features` — the paired featurization, per-row verdicts,
  the backend's own hard 422s) + the GUI lane (the "Drug–Target
  Interaction" stage, stage 12) + the browser-E2E golden path. **Round
  316 EXECUTED the Drug Repurposing item — both legs in one round**
  (trace 1a1fe5e3bc4ba0f5): the API lane over the REAL in-tree
  backend `ml/response_model.py` (`GET /api/v1/repurposing/registry`
  — DeepResponse's split ladder verbatim + the CaDRReS formulation +
  the ten-key metric contract + the honest 0-checkpoints provenance
  with the SYNTHETIC-screen honesty; `POST
  /api/v1/repurposing/screen` — the full real round trip: the seeded
  screen → the CaDRReS fit → the predicted IC50 matrix → the metric
  contract on the observed entries → the ranked candidates per
  profile, non-finite metrics as null) + the GUI lane (the "Drug
  Repurposing" stage, stage 13) + the browser-E2E golden path (zero
  page/console errors, the r316 evidence pair). **Round 317 EXECUTED
  the Cancer Cell-Line Drug Response item — both legs in one round**
  (trace 1a1fe97d37b3b40d): the API lane over the REAL in-tree
  backend `ml/drugresponse.py` (`GET /api/v1/drugresponse/registry`
  — the bilinear CaDRReS-style formulation with its sigmoid link +
  the five-key metric contract + the sensitivity-ranking and
  biomarker schemas + the cross-cell-line fold rule + the
  one-response-scale harmonisation note + the honest 0-checkpoints
  provenance with the SYNTHETIC-screen honesty; `POST
  /api/v1/drugresponse/analyze` — the full real round trip: the
  seeded screen → the bilinear fit → the predicted response-score
  matrix → the metric contract on the observed entries → the
  per-cell sensitivity ranking (most-responsive first) → the
  per-drug biomarker weights (the composed `W w_d` readout) → the
  cross-cell-line validation folds with their across-fold summary)
  + the GUI lane (the "Cancer Cell-Line Drug Response" stage, stage
  14, the later stages renumbered) + the browser-E2E golden path
  (zero page/console errors, the r317 evidence pair). **Round 318
  EXECUTED the Pharmacogenomics item — both legs in one round**
  (trace 1a1fed8994f477c1): the API lane over the REAL in-tree
  backend `ml/pharmacogenomics.py` (`GET
  /api/v1/pharmacogenomics/registry` — the module's own vocabulary
  verbatim: the classic GDSC ANOVA design matrix `[1 | tissue
  dummies | msi | feature]` with its sequential QR F-test + the four
  feasibility gates, the 18-key row schema, the effect-size contract,
  the λ-grid Storey-Tibshirani q-values + the BH FDR with gdsctools'
  percent convention, the volcano transforms + the default hit rule,
  the drevalpy degenerate-input guards + the additive mean-effects
  ruler + the normalized metric, the cBioPortal vocabularies (the
  CNA codes, the diploid z-scores, the co-expression closed form, the
  enrichment dispatchers), and the honest 0-tables/0-checkpoints
  provenance with the SYNTHETIC-screen honesty; `POST
  /api/v1/pharmacogenomics/analyze` — the full real round trip: the
  seeded screen → the real GDSC ANOVA over every feasible drug ×
  feature pair → the q-value/FDR columns → the volcano verdict census
  → the top associations table → the tissue-aware mean-effects ruler
  evaluated through the guarded family with the normalized score
  beyond the naive drug-mean ruler; 15 route tests) + the GUI lane
  (the "Pharmacogenomics" stage, stage 15, the later stages
  renumbered) with client-side validation + 8 component tests + the
  browser-E2E golden path over the REAL backend (zero page/console
  errors, the r318 evidence pair). The guards trued in the same
  commit (the ml client REST-surface module set + the §11.2 stage
  chain carry the pharmacogenomics rows; the CI guard lane 129 passed
  locally BEFORE the push); the OpenAPI contract re-exported (100
  paths / 68 schemas) + the types regen byte-identical; the 8
  notebooks re-executed at v1.2.240. The remaining domain
  (multi-objective molecular optimization `ml/multiobjective.py` —
  a real backend already in-tree) awaited its API + GUI lanes.
  **Round 321 EXECUTED the Multi-objective Optimization item — the
  domain's CLOSE (trace 1a20009805cb138d)**: the API lane the r319
  absorption had gated (`GET /api/v1/multiobjective/registry` —
  the module's own vocabulary verbatim: the optuna minimize
  convention + the Pareto order, the exact 2-D hypervolume with the
  WFG reference contract, NSGA-II's crowding with the
  +inf-boundary-null convention, the MOEA/D Tchebycheff
  decomposition, the Das-Dennis/random weight supply, the
  tunable-objective ledger, and the honest scope block; `POST
  /api/v1/multiobjective/optimize` — the full real round trip over
  the seeded SYNTHETIC 80x6 frame: the request's own search space,
  the real cross-validated study over the sklearn registry model,
  the front + the aligned crowding + the 2-D indicator + the
  per-objective corners + the crowding-pruned shortlist) + this
  round's GUI lane (the "Multi-objective Optimization" stage, stage
  16, the later stages renumbered 17/18/19) with client-side
  validation before any request + 8 component tests + the
  browser-E2E golden path over the REAL backend (zero page/console
  errors, the r321 evidence pair). The guards trued in the same
  commit (the §11.2 stage chain carries the new row — 19 stages;
  the ml REST-surface module row had carried `multiobjective.py`
  since the r319 push-3); the vitest lane 102/102 over 14 files.
  **Phase 5 is CLOSED — every domain lane (GNN/MPNN, ADMET, DTA,
  Drug Repurposing, Cancer Cell-Line Drug Response,
  Pharmacogenomics, Multi-objective Optimization) carries both its
  API + GUI legs; the campaign rides on to Phase 6.**
- **Phase 6** — architecture hardening: **OPENED (round 322) — the
  §8 GUI leg EXECUTED (round 323, the interactive part13
  continuation, trace 1a2022c2d26dbc05, over the fourteenth —
  lightest — rollback: the venv + the Studio frontend survived, the
  root node_modules reinstalled in the same window, one machinery
  UUID commit reset away per the r312 precedent)**: the Workflow
  Builder stage (stage 17, the later stages renumbered 18/19/20) —
  §8's construct/save/reproduce surface over the REAL in-tree
  engine: the template select seeding the editable spec JSON canvas
  from the REAL templates answer (guided-qsar with its honest
  leakage note + the minimal core), the validate gate (the verdict +
  the executor's order + the canonical digest), the run lane (sync
  bounded + job mode over the EXISTING JobManager through the §13
  JobRunCard relay), the REAL parsed run record rendering (the
  per-node states, the artifact lineage with the honest
  digest_kinds, the reproducibility block with the determinism
  note), and the bounded runs ledger with its honest lifetime note;
  the client family + the mirrored route bounds in the ml client
  (row-validated parsers, the one-DTO rule, the 12/24/seed caps
  mirrored beside the client); the guards trued (the §11.2 stage
  chain now 20 stages, the REST-surface module set + the five
  workflow paths, the two new drift guards — the DTO parity + the
  caps mirror); 8 component tests + the browser-E2E golden path
  over the REAL backend (zero page/console errors, the r323 evidence
  pair); the vitest lane 110/110 over 15 files; the collection
  re-trued 8,525/0/467. The r322 API lane's own record follows —
  EXECUTED as the directive itself orders ("Do not introduce a
  large workflow engine automatically. First assess whether the
  existing JobManager and capability registry can support a
  lightweight implementation. Keep the application fully local and
  offline-capable."): the evaluation document
  `docs/ARCHITECTURE_REVIEW.md` (the §21 deliverable #3, opened
  this round: Prefect / Knime / JupyterLab / marimo reviewed
  against the local/offline/no-heavy-deps constraints — the
  decision, the JobManager + capability-registry support verdict,
  now EXECUTED) + the lightweight in-tree engine
  `pharmaml.workflow` (contracts: the closed port-kind vocabulary,
  typed input/output ports, one REAL backend per step; runners:
  standardize_smiles, compute_descriptors, make_train_test_split,
  select_kbest_union, build_model, evaluate_model,
  leverage_williams, shap_summary, save_pdf_report — zero
  algorithms reimplemented, zero new dependencies; engine: the
  graph, the pre-execution dependency validation (kind-equality
  contracts, cycle detection, the full findings-at-once 422), the
  JSON round-trip serialization + canonical digest, the
  partial-failure semantics (the backend's own error verbatim,
  downstream SKIPPED, completed artifacts surviving), the
  cooperative between-node cancellation, the transitive artifact
  lineage with honest digest_kinds, the reproducibility block with
  the honest determinism scope — the mutual-info union member
  unseeded in the backend, the report PDF's fpdf creation
  timestamp, both stated never hidden; templates: §8's own example
  chain `guided-qsar` (10 nodes, the honest leakage reorder —
  split BEFORE selection, the toolkit's own rule) + the minimal
  6-node core) + the API lane `/api/v1/workflow` (steps / templates
  / validate / run sync+job over the EXISTING JobManager with
  progress + cancellation + the SQLite history / runs ledger;
  39 new tests — 22 engine + 17 route; the honest bounds: sync ≤ 12
  nodes/80 records, job ≤ 24/200; the rank hygiene executing the
  leverage/Williams backend's own prescription — a kept column
  survives only if it adds rank to [1|X], every dropped name +
  reason recorded). The GUI leg (the Workflow Builder stage) EXECUTED
  at round 323 (the record above); the Phase-6 remainder — resource
  monitoring, security scanning lanes, documentation automation —
  EXECUTED at round 324, each small reversible tested: **§15** the
  resource-monitoring API lane (`routes/system.py` — the READ-ONLY
  host/process/JobManager queue snapshot with psutil optional and the
  honest stdlib fallback, GPU deliberately absent per the optional-GPU
  rule, the scope block enumerating the queued §15 items; 9 route
  tests), **§17** the supply-chain guard (the CI-side
  `.github/workflows/security-scan.yml` — pip-audit + npm audit + the
  local guard on the runner, network-facing scanning in CI only per
  §17's own rule — plus the offline 8-test local suite over the SBOM's
  CycloneDX validity + its pinned-stack coverage, the exact-pin
  discipline, the strict full-pattern secret scan, the credential
  quarantine, and the workflow's CI-only posture), and **§18** the
  documentation-consistency guard (the 13-test suite pinning the
  version-carrier lockstep across all nine carriers, the §21
  twelve-deliverable existence set, the generated module index, and
  the worklog/counter ledger agreement — the stale-counter failure
  mode now machine-caught). The gates: the collection re-trued
  8,555/0/470, the contract re-exported at 109 paths, ruff+mypy clean,
  the census fixed point three-way 1,704/567,706/v1.2.240 with the
  pins pair captured, the same-version re-ship at six-home parity +
  the offsite at 18. **Phase 6 is CLOSED** — the workflow engine +
  its GUI leg (r322/r323) and the three remainder lanes all carry
  their tested surfaces.
- **Phase 7** — the new production release, from the exact release
  commit, with all gates recorded: **the release-gate verification
  EXECUTED (round 325, the 117th recorded run — the interactive
  part13 continuation, trace 1a202a6b96f48379, the first clean
  zero-rollback arrival in the recorded era)**. Every gate re-run
  from the exact release commit `08331ee7` and recorded — the
  GitHub-side legs live (CI 19/19 at HEAD; the v1.2.231 release
  assets intact at the exact ledger bytes — source/installer
  parity at the asset level, the published Windows assets never
  overwritten); the local gates (the canonical collection
  8,555/0/470; the ten-chunk gate all legs green incl. the two
  makeup legs — the quiet-container Qt makeup + the one-window
  web-parity makeup over the reaper-wiped root node_modules, the
  r320 precedent; ruff + mypy + the frontend tsc clean; vitest
  110/110; the OpenAPI contract current at 109 paths/71 schemas,
  byte-identical; the venv pins zero-drift); the census fixed
  point re-trued three-way + the pins pair captured
  zero-errors; the same-version re-ship at the converged fixed
  point (six-home parity + the offsite at 18 + the zip-size API
  exact). The version-increment / EXE-MSI build / publish legs
  stay honestly BLOCKED on the three §4 lanes (clean-machine
  smoke, Stage-5 PySide6 retirement, installer signing) — per
  §5 no silent version bumps: the new-version ship (v1.2.241+)
  opens the day the owner-side gates clear; the lane re-rides
  each continuation until then.

## 7. The r358 clause (the M1 lane — the generic Multi-Response ML)

- **Delivered (part17 §5, the campaign queue's M1 lane):**
  `src/pharmaml/ml/multiresponse.py` — the generic multi-output
  regression module (the strategy registry with each mechanism
  STATED: the native 2-D families — PLS2, MultiTaskElasticNet/Lasso,
  Ridge, OLS, KNN, the trees, MLP — the MultiOutputRegressor wrapper
  and RegressorChain over a chosen base; the §5.4 input contract: ≥2
  numeric targets, features, target weights, per-target scaling,
  preprocessing, split/CV/group-aware split, sample-weight capability
  stated per strategy; the complete_case and per_target missing lanes
  with the `PerTargetMultiOutput` masked multi-task wrapper and the
  usable-rows census; the §5.5 evaluation surface: per-target
  R2/RMSE/MAE/MSE/explained variance with the test-row counts, the
  uniform + user-weighted aggregates reported alongside, the bounded
  residual samples, the target correlation matrix, the k-fold CV
  over the same full leakage-safe procedure; the §5.6 persistence
  contract — target names/order/units, the scaler metadata, the
  feature names, the preprocessing, the estimator strategy +
  hyperparameters, the split strategy, the seed, the per-target
  metrics, the environment metadata) + `/api/v1/multiresponse`
  (registry/train/predict/models — sync-only light compute, the
  bundle registered in the session model store, the run recorded in
  the §15.2 lineage) + the §5.7 frontend section (stage 20 inside the
  EXISTING Machine Learning workspace — no tenth workspace) + the
  §5.8 mandated test families.
- **The gates this round:** the lane suites 38/38 (API) + 12/12 (the
  drift guard) + the vitest lane 6/6 (the full frontend suite
  300/300 over 34 files = the r357 pin 294/294 over 33 files +6/+1);
  the collection **8,920/0/490 exact** [= the r357 pin 8,870/0/488 +
  50 the lane / +2 files]; the OpenAPI contract **121 paths / 75
  schemas** (117/73 + the M1 quartet) with `api.d.ts` re-grown and
  the two path-count drift pins trued at source; ruff full-tree
  clean, mypy src 302 clean, tsc clean, the production build green.
  The version unchanged at 1.2.240 (no-silent-bumps; NO re-ship).
  Counter 149 -> 150. The campaign's remaining lanes: **R1 the RSM
  engine, G1 the remaining §3.2 UI consumers.**

## 8. Known limitations of this document

- Census/test numbers are as-of this round's runs; each round's ledger
  entries re-true them (the pins live in the web carrier
  `toolkit-stats.ts` + the live `/api/toolkit/tree` walk).
- The r307 same-version re-ship's sha/bytes are recorded in the
  CHANGELOG + worklog, not here — those move with each re-ship; this
  file records lanes and their statuses, not per-round bytes.

## 9. The r359 clause (the R1 lane — the Response Surface Methodology engine)

The campaign queue's R1 delivered over the r358 terminal: the backend
`src/pharmaml/ml/rsm.py` (the §6.3 design generators with the honest
rotatable-alpha disclosure; the §6.4 second-order fit with the ANOVA
nulls where no replicated design points exist, the hierarchy notes
flag-never-remove, the aliasing disclosure; the §6.5 zone-vocabulary
prediction + the contour / desirability grids; the §6.6 Derringer-Suich
optimiser confined to the declared ranges) + `/api/v1/rsm` (the
seven-path septet — the contract 121→128 paths / 75→83 schemas, the three
path-count drift pins trued at source) + the §6.7 frontend section
(stage 21 inside the EXISTING Machine Learning workspace — no tenth
workspace) + the §6.8 mandated test families.
- **The gates this round:** the lane suites 38/38 (API) + 16/16 (the
  drift guard) + the vitest lane 9/9 (the full frontend suite
  309/309 over 35 files = the r358 pin 300/300 over 34 files +9/+1);
  the collection **8,974/0/492 exact** [= the r358 pin 8,920/0/490 +
  54 the lane (38 API + 16 drift guard) / +2 files]; the OpenAPI contract **128 paths / 83
  schemas** (121/75 + the RSM septet) with `api.d.ts` re-grown; ruff
  full-tree clean, mypy src clean, tsc clean, the production build
  green. The version unchanged at 1.2.240 (no-silent-bumps; NO
  re-ship). Counter 150 -> 151. The campaign's remaining lane:
  **G1 the remaining §3.2 UI consumers** alone.

## 10. The r360 clause (the G1 lane — the remaining §3.2 UI consumers; the part17 campaign queue EMPTIED)

The campaign queue's fourth and FINAL lane delivered over the pushed
r359 terminal: **the global Job Center** (the Introduction workspace:
the `jobsApi.list` cross-workspace session ledger — the list lane
that had a typed, API-tested client and NO consumer — with the
authoritative per-row actions over the EXISTING typed
`jobsApi.result`/`jobsApi.cancel`: the COMPLETED-only result lane
with the 409/404 surfaced verbatim, the two-step cancellation for
the live states only, the armed-gate disarm, the
live-vs-persisted split stated) + **the durable preference manager**
(the `/database/preferences` quartet's FIRST consumer: the
`DatabasePreferences` card + the client quartet in
`services/database/client.ts`, with the client-side gates firing
BEFORE any request — the 1–128 key bound, the strict-JSON value —
the two-step delete, the honest 404 already-gone and 409
non-durable lanes) + **the artifacts view/delete consumers** (the
Visualization consumption hub: the per-row View over the EXISTING
`artifactsApi.view`, the two-step Delete over the EXISTING
`artifactsApi.delete` with the never-dangling derivative cleanup).
No new API surface (the contract stays 128 paths / 83 schemas);
NO duplicate clients (pinned by the guards).
- **The gates this round:** the vitest trio 9 + 11 + 8 (the full
  frontend suite **337/337 over 38 files** = the r359 pin 309/309
  over 35 + 28/+3) + the drift-guard trio
  `tests/test_frontend_job_center.py` 14 +
  `tests/test_frontend_database_preferences.py` 16 +
  `tests/test_frontend_artifacts_view_delete.py` 13 = **43 pins**;
  the collection **9,017/0/495 exact** [= the r359 pin 8,974/0/492 +
  43 the lane / +3 files]; the quick chunk 108/108; the neighbors
  120 (= the r359 pin 107 six-file set + 13 `test_ml_workspace`);
  the CI's own Studio-frontend pytest selection 133/133; ruff
  full-tree clean (the 2-file EXE001 mode residue realigned to the
  executable bit); mypy src clean (304); tsc clean; the production
  build green (25.61s); root lint true-exit-0. **The round's own
  find, decoded and FIXED at source:** the pre-gate commit's four
  latent vitest failures — the G1 cards' `describeError` dropped the
  status (trued to the house `API {status}: {detail}` convention of
  DatasetsPage), the two brace-typed JSON inputs tripped user-event's
  keyboard descriptor parser (the opening brace escaped `{{`, the
  closing brace is literal), and one matcher expected the entity
  form of an apostrophe the DOM renders typographically — the local
  suite 333/337 → **337/337**, and the pushed terminal's RED Studio
  frontend CI job (18/19 at `301fa42c`, the same four) rides THIS
  round's fix back to green. The version unchanged at 1.2.240
  (no-silent-bumps; NO re-ship). Counter 151 -> 152. The campaign
  queue: **EMPTY** — the next lane is upkeep alone.

## 11. The r361 clause (the upkeep lane — the fourteenth-class rollback recovery + the ten-chunk gate's three finds fixed at source + the carrier-truing debt settled; the 00:30 2h-sync firing)

The firing opened on the recovery class: the sandbox recycle had
regressed the local `.git` to the round-186-era machinery checkpoint
`2eb0ede` (**588 commits behind** the durable tip), wiped the origin
remote, the credential store and the root `node_modules`, gutted the
venv (rdkit MISSING entirely), and left the working tree a
121-modified / 1,006-untracked stale residue. The playbook (the
r324/r343/r351/r352/r353 precedent) executed end-to-end: the PAT
re-spliced from upload/MASTER_PROMPT.pdf (the two-line splice, 93
chars, stored 600-mode, never printed), the origin re-attached on the
clean HTTPS URL + fetched (`origin/main` = the durable r360 terminal
`4c86969d`; only `main` exists — no `arena/*` refs to absorb), the
untracked set analyzed (1,005 tracked-at-origin blockers swept, 1 own
tooling ghost kept), the ff-only `reset --hard` onto `4c86969d` clean
(the 2 deleted zips restored), the venv rebuilt FOREGROUND at the
exact pins (numpy 1.26.4 / rdkit 2026.9.1 / torch 2.14.1+cpu / the
Studio + FastAPI + freeze stacks / the rdkit-stub patch, the
`VENV-REPAIR-DONE` + `STUDIO-REPAIR-DONE` surfaces green), the root
`bun install` (828 packages) + the frontend `npm ci`, the corrupted
Turbopack cache cleaned to ONE supervisor boot (the r351 drill — the
`.sst`-missing panic decoded), the five-home zip ritual re-seeded
byte-identical (`0fadb6e5…` at exactly 23,489,390 B; the zip-size API
`exact:true source:release`).

The ten-chunk gate over the recovered tree (the r353 layout,
daemonized, the dev server DOWN per the OOM ritual): **failures=3,
all three decoded and fixed at source, all re-verified green**. (1)
chunk-3's leakage guard caught **r353 residue riding the durable tree
since that round**: the QA execution report's own r353 row quoted the
raw `/home/<user>/` prefix pattern it narrates — a report ABOUT the
scrub carrying the pattern (CI's narrower pytest selection never runs
test_leakage, so the leak survived five CI-green pushes); scrubbed to
the pattern-safe shape, the file 5/5 solo + the chunk-3-equivalent
group 32 files rc=0. (2) chunk-11's
`test_sql_payload_round_trips_as_data` — a **REAL r356-lane race**:
the test posts the route-default `mode=job` (the async JobManager
ThreadPool queue) and GETs the registry immediately, while its
sibling upload tests all pass `mode="sync"` — green at the r356/r357
gates, lost at r361 (the rows list came back empty); fixed to the
sibling convention (the name round-trip under test happens before the
mode dispatch), the class 3/3 solo + the FULL tests/api leg rc=0
(143s). (3) chunk-2's nine-card-first whole-file SIGKILL under the
gate's memory pressure — the r353 class-split drill: **5/5 classes
green solo**. Chunks 4-10 + 12 green first-pass. The collection
re-verified **9,017 / 0 errors / 495 files exact** (measured, not
inherited); vitest **337/337 over 38 files** post-`npm ci`.

The carrier-truing debt settled: `toolkit-stats.ts` had stood at the
r325 census moment (8,555 / 110 / 1,706 / 567,800) while the
r326..r360 lanes grew the tree with no re-true — re-trued to the
measured fixed point **9,017 / 337 / 1,842 / 589,728**, verified pin
= live walk = page render three-way (the `/api/toolkit/tree?fresh=1`
walk measured 1,842 files / 589,728 lines at the recovered terminal;
the SSR HTML paints the new four, the stale three absent); the
registry pins re-probed 33 / 24 unchanged; root lint exit-0. The
version unchanged at 1.2.240 (no-silent-bumps; NO re-ship — the
deltas are doc/test/carrier-only, the shipped archive untouched).
Counter 151 -> 153 (the r360 round was the 152nd per its own clause;
the counter file never rode that commit — reconciled here). The
queue: **upkeep alone** — and the upkeep found real work.

## 12. The r362 clause (the upkeep lane — the fifteenth-class rollback recovered with a partial-restore signature + the census-carrier debt settled; the 02:30 2h-sync firing)

- **The recovery**: the fourteenth-class playbook re-executed against a
  NEW residue signature — the recycle regressed the local `.git` to the
  round-186 checkpoint `2eb0ede` (589 commits behind the durable r361
  terminal `af15580c`), wiped the origin remote + the credentials +
  the venv (rdkit + torch) + the frontend `node_modules`, but this
  time restored a PARTIAL disk: 1,405 tracked files missing from the
  working tree (625,273 lines) with ZERO untracked residue, and every
  surviving file hash-matched the durable blobs byte-for-byte. The
  hash-object parity proof (worklog.md / CHANGELOG.md / the v1.2.240
  zip vs `origin/main`) preceded the ff-only `reset --hard origin/main`
  — 1,900 files restored, the tree 0/0 clean, the untracked sweep
  EMPTY (no blockers this round; the r361 "1,005 blockers + 1 ghost"
  set had no successor). The PAT re-spliced from
  `upload/MASTER_PROMPT.pdf` (the two-line splice, 93 chars, 600-mode,
  never printed, `scripts/recover_pat.py`), the venv repaired
  FOREGROUND at the exact pins, the frontend `npm ci`.
- **The round's find — the census-carrier debt settled**: the live
  walk measured +132 lines / +12,042 B over the committed carrier pin.
  Decode: the tree was byte-identical to `af15580c` (`git status` 0/0),
  so the drift was r361's own final ledger edits landing after its
  walk measurement — the committed pin rode stale by exactly those
  edits. Re-trued to the post-ledger measured fixed point with the
  measurement-last discipline (walk AFTER the round's own edits)
  recorded; pin = live walk = page render three-way re-verified.
- **The pins re-measured, all reproducing**: collection 9,017 / 0
  errors / 495 files; vitest 337/337 over 38 files; registry 33 / 24;
  walk 1,842 files / version 1.2.240; the six zip homes byte-identical
  `0fadb6e5…` at exactly 23,489,390 B (root dist-archive + offsite
  re-seeded); the zip-size API `exact:true source:release`.
- **Version**: unchanged at 1.2.240 — doc/carrier-only deltas, NO
  re-ship, NO silent bump. The counter 153 → 154 and RIDES the commit
  (the r360 lesson held).

## 13. The r363 clause (the upkeep lane — the sixteenth-class rollback recovered with the partial-restore signature + the r362 undecoded gate failure decoded and fixed at source + the nine-card-first whole-file fragility made structural; the 04:30 2h-sync firing)

- **The recovery**: the sixteenth-class playbook execution against the
  SAME partial-restore signature — the recycle regressed the local
  `.git` to the round-186 checkpoint `2eb0ede` (590 commits behind the
  durable tip, which had advanced to the r362 terminal `d8308db9`),
  wiped the origin remote + the credentials + the venv (rdkit) + the
  frontend `node_modules`, and restored a PARTIAL disk: 1,723 tracked
  files missing from the working tree (625,356 lines) + 2 survivor
  content mismatches (the transient pid + the corrupted nested
  `ci.yml` ghost — the same pair as r362) + 10 mode-only rows, every
  other surviving file hash-matched the durable blobs byte-for-byte.
  The PAT re-spliced (93 chars, 600-mode, never printed), the ff-only
  reset restored 1,900 files — the tree 0/0 clean, the untracked sweep
  emptied (the stale r362 one-shot ledger scripts + a duplicate PAT
  tooling removed), the venv rebuilt FOREGROUND at the exact pins, the
  frontend `npm ci`.
- **The round's find — the r362 `failures=1` decoded and fixed at
  source**: the chunk-2 stall reproduced; the 90s-per-file bisect
  isolated `tests/ui/test_nine_card_first.py`; solo-vs-sequence proved
  a cross-test deadlock; the faulthandler stack named the exact line —
  the `studio_app` fixture's per-test `qapp.setStyleSheet("")`
  (tests/ui/conftest.py:33), whose no-op reset re-polishes every live
  widget on every call and deadlocks Qt's style machinery after ~13
  MainWindow instantiate/teardown cycles. Fixed at source: the base
  style reset applies ONCE per process. With the deadlock bypassed the
  whole file OOM'd at test ~22 (exit 137) — the known r352 whole-file
  fragility — so the r352 six-class split was made STRUCTURAL in the
  new `scratch/scripts/run_suite_chunks_363.py` runner (the file excluded from
  the size-balanced chunks; its six classes run as chunk-9f1..f6 legs).
- **The gate**: `failures=0` — all 17 legs rc=0 (chunks 1–8; chunk-9;
  chunk-9f1..f6; chunk-10 doctests; chunk-11 api suite; chunk-12a/b
  github-page guards), the first full-clean gate verdict since the
  r353 lineage; the documentation-consistency guard green over the
  r362 ledger.
- **The pins re-measured, all reproducing**: collection 9,017 / 0
  errors / 495 files; vitest 337/337 over 38 files; registry 33 / 24;
  the census walk 1,842 files / 166 dirs / 589,961 lines /
  528,220,486 B / v1.2.240 via the canonical egg-info-aware replica
  (the older r302 variant's +4 egg-info counting decoded as a
  probe-semantics artifact — the carrier stood); the six zip homes
  byte-identical `0fadb6e5…` at exactly 23,489,390 B (root
  dist-archive + offsite re-seeded); the zip-size API
  `exact:true source:release`.
- **Version**: unchanged at 1.2.240 — doc/carrier/test-infra-only
  deltas, NO re-ship, NO silent bump. The counter 154 → 155 and RIDES
  the commit (the r360 lesson held).

## 14. The r364 clause (the owner-directed release round — the seventeenth-class rollback recovered + the v1.2.241 NEW-version ship: the nine-point carrier lockstep, the eight-notebook re-execution, the new zip across the six homes, and the tag-triggered EXE/MSI release)

- **The recovery**: the seventeenth-class playbook execution against the
  same partial-restore signature — the recycle regressed the local
  `.git` to the round-186 checkpoint `2eb0ede` (behind the durable
  r363 terminal `81e36045`), wiped the origin remote + the
  credentials + the venv (rdkit/torch) + the frontend
  `node_modules`; the `git diff origin/main` proof before any reset
  showed only the known transient pair (the pid + the corrupted
  nested `ci.yml` ghost, 52 insertions). The PAT re-spliced (93
  chars, 600-mode, never printed), the origin re-attached + fetched
  (no `arena/*` refs), the ff-only reset restored the tree 0/0
  clean, the venv rebuilt FOREGROUND at the exact pins, the frontend
  `npm ci`, the dev daemon restarted.
- **The version bump**: 1.2.240 → 1.2.241 across the full carrier
  set in one lockstep commit — `VERSION`, `pyproject.toml`,
  `src/pharmaml/__init__.py`, `frontend/package.json`,
  `src-tauri/tauri.conf.json`, the `version_info.txt` quadruple,
  `frontend/src/lib/version.ts`, the web
  `src/lib/toolkit-version.ts`, the `docs/FEATURES.md` freeze stamp,
  the SettingsPanel vitest pin, and the CHANGELOG lead — every
  carrier guard green at close-out.
- **The eight-notebook re-execution**: `scratch/scripts/reexec_notebooks_257.py`
  — 8/8 in 235s, home-path-survivors 0, every executed workflow
  printing `pharmaml 1.2.241`; the freshness + portability + twins
  guards re-run rc=0.
- **The gate**: the ten-chunk runner re-run on the recovered tree —
  `failures=4`, all four decoded as the new-version-ship legs the
  gate caught by design while the ship legs were in flight (two
  mid-bump carrier transients + two notebook-freshness legs + the
  github-page zip-missing leg), each re-run green at close-out;
  every other leg rc=0 (see the QA report's r364 section for the
  full leg table).
- **The ship**: the v1.2.241 zip built by `scratch/scripts/build_zip_364.py`
  and seeded byte-identical across the six homes + the offsite
  mirror; the lightweight tag `v1.2.241` re-pinned at the third
  build triggering the Windows release workflow — run 45789513105
  SUCCESS, the published release v1.2.241 carrying the EXE
  558,438,104 B + the MSI 710,970,870 B + the manifest + the
  checksums + the generated SBOM (the two failed builds + their
  at-source fixes recorded in the worklog R364 entry); the
  install-smoke lane GREEN (run 45797853957 — asset integrity,
  Defender, both installers, the lifecycle + uninstall + the
  1.2.240 -> 1.2.241 upgrade with the user-data marker retained);
  the penetration lane PARTIAL — the seven-layer maiden campaign all
  fixed at source + verified end-to-end (the target boots on the
  freeze stack, the OpenAPI imports, the scans run), the
  full-breadth deep scan honestly pending the 360-minute weekly
  slot. The clean-machine owner-side stages stay honestly BLOCKED
  (a hosted runner is a build env, not a clean machine).
- **Version**: NEW — 1.2.241 (the owner-directed release round). The
  counter 155 → 156 and RIDES the commit.

## 15. The r365 clause (the part18 release-completion firing — the stale-must-carry step-20 fix, the green fourth build, the published + smoke-tested v1.2.242 EXE/MSI, the fixed-tree zip re-ship)

- **The release completed**: the v1.2.242 Windows Release ladder closed
  on its fourth build (run 45864554708 SUCCESS at `3237c983`) — the
  published release carries the EXE 558,491,978 B + the MSI
  711,020,022 B + the manifest + the checksums + the generated SBOM.
  The third build died at step 20 on the packaging validator's stale
  must-carry tuple (it still demanded the retired root `studio.py`,
  the exact file part18 §10 forbids and the retirement guards pin
  against); the fix at source swapped the tuple to the real spec
  entries (`backend_entry.py` + `legacy/studio.py`) and added the
  regression guard, and the r364 re-ship precedent was applied to the
  zip (the fixed-tree archive re-shipped at 27,950,886 B, sha-256
  `9522afdf…`, byte-identical across the five homes + the offsite).
- **The functional + penetration lanes**: the install-smoke 17/17
  SUCCESS (both installers, the live installed-sidecar probe, the
  lifecycle + uninstall legs, the 1.2.241 -> 1.2.242 upgrade with the
  user-data marker retained); the API-side penetration suite 67
  passed locally + green in both builds' api gates; the ZAP deep scan
  rides the standing Monday slot.
- **Version**: 1.2.242 (the part18 campaign's release, completed). The
  counter 156 → 157 and RIDES the ledger commit. The standing BLOCKED
  lanes carry unchanged.

## 16. The r366 clause (the part18 all-phases verification pass — the owner-directed "check all phases from the beginning" firing: two staleness defects found + fixed at source)

- **The all-phases verdict**: every part18 phase (0–10) verified
  green over the closed r365 terminal `762f60a5` — the baseline
  (ECC engines, collection exit 0), the defect register, the
  backend/frontend traceability (drift guards 130 — corrected at the
  firing's continuation from the draft's unreproducible 202; the live
  set is the 16-file `tests/test_frontend_*.py` family), the supervised /
  unsupervised lanes (clustering + Isolation Forest + PCA/manifold),
  the Deep Learning lane (GNN + the DL workspace), the RL subsystem
  (the §6 separation enforced by test), the Multi-Response/RSM pair,
  the penetration lane (67 local + the security-scan CI green), the
  mandatory retirement (root `studio.py` absent, the quarantine
  guards 13/13, the packaging validator `--static` 27/27), the design
  lane (`docs/DESIGN.md`), and the final verification slice (the full
  gate set re-run this firing — see the QA r366 section).
- **The first find — the web census pins silently stale**: the four
  web carriers in `src/lib/toolkit-stats.ts` had drifted behind the
  v1.2.242 release (9,017 vs the live 9,123 collected; 337 vs 346
  vitest; 1,844 vs 1,860 files; 590,301 vs 594,708 lines) — the
  part18 lanes added ~106 pytest cases and the release never re-trued
  them (the r361 lesson recurring). Fixed at source, measurement-last:
  all four re-trued to the double-measured values after this round's
  own ledger edits; the registry pins 33/24 re-verified live.
- **The second find — the web console's ten stale `studio.py`
  references** (the part18 §10 acceptance residual): the download
  panel still instructed `python studio.py`, the overview Interface
  row presented the retired launcher as the toolkit interface, and
  six web-lane limit messages pointed at it. Fixed at source: the
  supported-GUI step now names the React/Tauri 2 app (the shipped
  EXE/MSI installers bundling the frozen FastAPI sidecar), the limit
  messages point at the real CLI equivalents
  (`pharmaml docking prep-ligands / prep-protein / campaign /
  vina-scan`, `pharmaml chem descriptors`), and the zip-content note
  carries `legacy/studio.py`.
- **The release evidence re-verified live**: the v1.2.242 assets
  (EXE 558,491,978 B / MSI 711,020,022 B / the SBOM + manifest +
  checksums) all `state=uploaded`; CI at HEAD green; the six-home zip
  parity `9522afdf…` at 27,950,886 B; the browser E2E re-run over
  both viewports with zero errors and the evidence screenshots
  committed.
- **Version**: unchanged 1.2.242 (doc + root-web-console-only
  deltas — the r361–r363 no-re-ship precedent). The counter 157 →
  158 and RIDES the commit.

## 17. The r367 clause (the part18 second executed increment — the DL ARCHITECTURE EXPANSION shipped + the ui/-pages quarantine COMPLETED; the nineteenth-class rollback recovered; the v1.2.243 ship)

- **The DL architecture expansion (part18 §5 — the r365 addendum's
  recorded OPEN item, closed with evidence)**: five new families
  with the full §9 chain (module → DTOs → routes → the regenerated
  142-path contract → api.d.ts → typed clients → the React lanes →
  the tests): the tabular Transformer (the same /dl/train lane,
  catalog 4→6, from scratch — no pretrained molecular claim), the
  sequence CNN (3-D-only inputs — the §5.2 no-fake-images rule
  enforced by the estimator's own 422 — the motif fixture, its own
  cnn-predict path), the tabular autoencoder (the unsupervised
  train/encode pair: latent, reconstruction errors, the honest
  outlier ranking), and the feature-space GAN + DDPM diffusion in
  the Generative family (adversarial/DDPM telemetry, the seeded
  reverse chain, the distributional parity report — FEATURE-space
  rows, never molecules, stated in every docstring, every route
  note and the registry pin).
- **The quarantine completion (the other recorded OPEN item,
  closed)**: the legacy PySide6 tree moved to legacy/ (ui/ +
  tests/ui/, 152 git-renamed paths, the conftest/freeze/
  release-readiness/venv/registry/doc surfaces re-aimed, the
  retirement guards 13→21) while the Qt-free pharmaml.studio
  persistence modules stayed in src/ serving the FastAPI backend
  (pinned by a guard).  The default gate's collection re-trued
  8,274/441 with the 972-test legacy lane explicit.
- **The nineteenth-class rollback** recovered before any work (the
  .git recycle to the round-186 checkpoint, the remote/PAT/venv/
  node_modules wipes): the PAT silently restored, the worktree
  verified identical to origin/main via the temp-index walk before
  the reset, the venv re-pinned, the strays swept.
- **The ship**: v1.2.243 across the eleven carriers (VERSION,
  pyproject, the dunder, the web pin, package.json + lockfile +
  version.ts, tauri.conf, the Windows metadata, the SBOM root);
  the eight notebooks re-executed; the zip re-shipped across the
  four disk homes + the offsite mirror; the v1.2.243 tag pushed and
  the Windows Release ladder dispatched (the EXE/MSI build +
  install-smoke); the penetration API suite 67 green locally, the
  ZAP deep scan stays on the Monday slot.
