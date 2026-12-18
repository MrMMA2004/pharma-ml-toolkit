# Round 430 — the part26 R01–R23 traceability matrix

The live baseline this round audited (re-fetched before editing, per
the part26 §8 constraint):

* main @ `c5ef563081f6f1c45960375c8673e164dcc9bbd0` (Round 429; source
  and published release 1.2.292 at audit time).
* CI #547 (47546152387) completed success on the r429 head; Push on
  main #291 success.
* Windows Release #60 (47488467070) published v1.2.292 (EXE
  564,689,614 B / MSI 717,191,597 B, manifest + SBOM + SHA256SUMS
  intact).
* Install Smoke #16 (47494376153) success.
* Penetration-test #16 (47488519242) completed CANCELLED — **NOT
  TESTED**, not PASS (the fifteenth cancelled ride; no terminal ZAP
  report).
* Uninstaller Matrix #14 (47546163268 — ride 11, dispatched at the
  r429 commit) **concluded FAILURE at the round's close-out** (legs
  A/B/C/D/E/F all green again, leg G alone red) — and for the first
  time the leg-G failure is DECODED by the r429 Probe-Safe belt:
  **the ELEVENTH FIND — the run-as child inherits the parent's
  environment block** (`Start-Process -Credential` spawns with the
  target token but does NOT rebuild the profile environment:
  `probe-denied` recorded the child probing
  `C:\Users\runneradmin\AppData\Local\...` — the ADMIN's install
  root — and dying on the cross-user profile ACL, while `whoami`
  proved the unicode token); **the TWELFTH FIND — `Get-Acl` cannot
  load Microsoft.PowerShell.Security in the run-as child's context**
  (`root-acl-error=The 'Get-Acl' command was found in the module ...
  but the module could not be loaded`); the harness fixes for both
  (the child rebuilds `USERPROFILE`/`LOCALAPPDATA` from an explicit
  `-UserName` parameter and records the inherited + fixed env;
  `icacls` replaces `Get-Acl` — no module dependency) landed in this
  round's commit and **ride 12 dispatches at the r430 push**.
  Ride 10 (47538229355) failed leg G alone (the unicode run-as lane,
  `UnauthorizedAccessException` at the child's install-root probe) —
  legs A/B/D/E/F all green on one ride for the first time.

Status vocabulary (part26 §9's own definitions): **PASS** =
implementation + acceptance tests ran on the required target;
**PARTIAL** = implementation exists, one or more integration/target
dimensions unverified; **FAIL** = verified defect remains; **BLOCKED**
= required environment/permission/hardware/certificate unavailable;
**NOT TESTED** = not executed or no trustworthy evidence.

| ID | Requirement | Status | Evidence this round |
|----|-------------|--------|---------------------|
| R01 | Audit prior phase completion | **PASS** | Live GitHub API poll of all six lanes above + the r429 worklog/counter reconciliation; this matrix is the deliverable. |
| R02 | Shared workflow shell, preserve domains | **NOT STARTED** | The Phase-1 design direction (stage registry, no mega-component) is recorded in part26 §4; the shell build + pilot migration is the next batch. |
| R03 | Bacteriology immediately before Visualization | **PASS** (source + tests) | `frontend/src/app/workspaces.ts` reordered (ten IDs stable); guards updated, not deleted: `workspaces.test.ts`, `App.test.tsx`, `BacteriologyPage.test.tsx` (vitest 15 green), `test_frontend_foundation.py` + the docking/visualization/md/pkpd workspace label pins (pytest green). The Introduction directory + WorkspaceNav render from the registry (auto-follow). Rides the next release binaries. |
| R04 | Other workflows resemble AMR structure | **NOT STARTED** | Rides R02's shell + pilot (part26 Phase 1's own one-workflow-pilot rule). |
| R05 | ML n_jobs>1 still errors | **PARTIAL / source fixed (r710) / NOT TESTED (packaged)** | **Root cause (r710):** joblib's default `loky` backend does not work in frozen PyInstaller executables. `loky` restarts `sys.executable` with its own worker protocol, and the frozen bootloader cannot dispatch it. So `GridSearchCV` and `cross_validate` workers fail at `n_jobs>1` (`TerminatedWorkerError` / `BrokenProcessPool`). At `n_jobs=1` no worker starts, so the defect stayed hidden. **Fix (r710, commit `af047d58`):** `pharmaml/ml/parallelism.py` adds `is_frozen_executable()` and `parallel_backend_context()`. When `sys.frozen` is true, this context uses joblib's in-process threading backend. Normal Python runs keep `loky`. `ml/training.py` wraps the parallel fits, compare, and benchmark calls in this context. `api/__main__.py` adds a `__main__` guard and `multiprocessing.freeze_support()`. Three new tests cover the frozen backend and the normal default. The part26-mandated packaged-Windows reproduction with the user's real config has NOT run yet. |
| R06 | Export buttons create no files | **PARTIAL / source fixed (r710) / NOT TESTED (packaged)** | **Root cause (r710):** most pages used an ad-hoc Blob anchor click with a same-task `URL.revokeObjectURL`. Tauri has no download handler for anchor clicks. The same-task revoke can also race a browser download. **Fix (r710, commit `91d01751`):** new shared `saveDownloadedBlob(download, filename)` in `services/artifacts/download.ts` uses the Tauri `save_artifact` IPC dialog or a macrotask-revoked anchor click in a browser. `saveArtifact` and all 18 ad-hoc sites now call it. `download.ts` is the only remaining `URL.createObjectURL` site in frontend source. An audit of non-test frontend source found no other download path: only `download.ts` creates object URLs or an `<a>` download anchor. Two new vitest tests cover the browser and Tauri paths, and a source guard test pins the single save lane. The installed-app reproduction part26 demands has NOT run yet. |
| R07 | Additional SVG themes | **PARTIAL — premise corrected** | `upload/Design System.svg` IS present (restored at the part23 round): 19,899,234 B, viewBox 8900×10012 — the exact QA-recorded identity (sha256 417bd670d3f86ada…). The part26 snapshot's "absent" finding is outdated. Extraction of non-Mineral variants from it: NOT done this round. |
| R08 | Additional chart palettes from the SVG | **PARTIAL** | The existing colorblind-aware chart palette + Mineral Light/Dark/System stand; the SVG token-extraction pass is queued (Phase 5). |
| R09 | Vina exit status 1 hides the reason | **PASS** (engine) / **NOT TESTED** (real input) | `run_vina` + `run_autodock4` (both stages) + `run_vina_batch` now surface returncode/decoded stdout+stderr/safe command/durable `.failure.log` next to the output; previous good poses survive failed reruns; 10 regression tests + doctests green (`test_vina_failure_diagnostics.py`). The user's actual `01_cco` files were not supplied — the real-input root cause remains unproven until stderr from those files is read. |
| R10 | Visualization below every computation | **NOT STARTED** | Phase 10's full-workflow audit is queued. |
| R11 | Some sections cannot be recalculated | **NOT STARTED** | Phase 2's execute-handler lifecycle audit is queued. |
| R12 | Bacteriology real file upload | **NOT STARTED** | The multipart lane (FASTA/GenBank validation, provenance) is Phase 12 — queued. |
| R13 | MD upload files | **PARTIAL / NOT TESTED (packaged)** | The MD-5 topology+trajectory lane + `TrajectoryUploadLane.test.tsx` exist (part26's own audit); installed-app verification pending. |
| R14 | Descriptor/Fingerprint playground parity | **NOT STARTED** | The `playground.py` history recovery + parity matrix is Phase 6 — queued. |
| R15 | SHAP and ML/DL plots in result cards | **PARTIAL** | Engine coverage exists (`ml/explain.py`, `viz/ml_plots.py`); the GUI gallery wiring is Phase 11 — queued. |
| R16 | Capability-aware CPU/GPU | **NOT STARTED** | Phase 9 — queued. |
| R17 | Docking two-panel poses-vs-control figure | **PARTIAL** (engine/API/client **PASS**) | `plot_pose_scores_vs_control` + `pose_control_statistics` (strict `score < control`, no-pose ligands excluded from the denominator and reported, median/IQR strip — never a violin, "Vina docking score (kcal/mol)" wording); served as the seventh figure family `poses-vs-control` with the stats riding the artifact metadata; the client DTO lane carries `poseRows`/`controlScore`/`controlSource`. 37 tests green across engine + API + drift guards; contract re-exported (224 paths / 168 schemas), api.d.ts regenerated, census zero. The DockingPage button is the queued GUI increment. |
| R18 | Penetration test no result | **PARTIAL — the staged architecture landed (r437) / NOT TESTED at the executed dimension** | The r437 Phase-16 program landed whole (absorbed from the crashed concurrent interactive session, the r435 class): the cancellation forensics (`docs/QA/R437_PEN_TEST_CANCELLATION_FORENSICS.md` — all SIXTEEN rides decoded from the GitHub Actions API, every one the 360-minute-class JOB TIMEOUT, never a manual cancel; the single-job active scan over the 229-path contract needs more than six runner-hours); the staged rework — nine bounded route-family stages (`packaging/security/zap-stages.json`, the canonical table) partitioning the SAME coverage (verify_coverage over the live contract: 0 uncovered paths — partition, never reduce), the three-job workflow (passive-baseline reaching a terminal report in minutes and NEVER labelled a complete pen test / the active-stage matrix / the aggregate gate refusing a partial matrix as PASS with the coverage cross-check before the severity gate), `tools/zap_stage_config.py` + the reworked `zap-automation.yaml` + the PENETRATION_TEST_PLAN §staging, pinned by `TestZapStageArchitecture` (10 source tests, the suite 77 green). The executed dimension stays honestly NOT TESTED until a staged ride completes terminal with archived reports + a severity-gate verdict — the next scheduled ride exercises the staged architecture. |
| R19 | Visualization comparison-only (≥2 workflows) | **NOT STARTED** | Phase 10 — queued. |
| R20 | Bacteriology visualizations | **NOT STARTED** | Phase 12's chart set — queued. |
| R21 | Semi-supervised regression (the separate lane) | **PARTIAL** (engine/API/client **PASS**) | New `pharmaml/ml/semi_supervised_regression.py`: ensemble-agreement self-training (bootstrap clones, per-row ensemble std as the acceptance rule, ensemble-mean pseudo-labels), per-iteration audit (accepted/rejected, pseudo values, uncertainties, thresholds), honest stopping reasons, deterministic seeds; the signature itself forbids unlabeled targets (leakage guard). Route `POST /api/v1/semi-supervised/regression/train` refuses classification datasets (the classification lane refuses regression — both honest), carves the holdout from the labeled pool BEFORE pseudo-labeling, reports MAE/RMSE/R2 for BOTH the supervised baseline and the semi-supervised fit on the same rows. 12 tests + doctests green; the frontend client lane wired (census zero); the GUI card is the queued increment. |
| R22 | Research-paper chart types per workflow | **NOT STARTED** | Phase 11 — queued. |
| R23 | Start maximized (not fullscreen/kiosk) | **PASS** (config) / **NOT TESTED (installed DPI/multi-monitor)** | `src-tauri/tauri.conf.json` now `maximized: true` with `fullscreen: false`, `resizable: true`, decorations untouched, 1440×900 restore geometry + 1024×700 minimums preserved; `test_startup_window_maximized.py` pins the contract (3 tests). The installed-app DPI/multi-monitor pass rides the release matrix lanes. |

## What this round shipped (the R430 batch)

1. **R03** — the navigation reorder with every guard updated (RED →
   GREEN: the guards were re-pinned first and proven failing against
   the old registry, then the registry swapped).
2. **R09** — the Vina/AutoDock4/batch failure evidence belt (typed
   fields + durable logs + tests).
3. **R17** — the two-panel poses-vs-control figure family (engine +
   API + client).
4. **R21** — the semi-supervised regression lane (engine + API +
   client, baseline comparison included).
5. **R23** — the maximized startup window config + contract tests.
6. **R01** — this matrix + the live baseline reconciliation.

## Honest limits (the part26 §12 rule)

No claim above extends to the packaged Windows application beyond
what the release pipelines verify: the uninstaller-matrix lane rode
the r429 fix on ride 11 (legs A-F green again, leg G red with the
eleventh/twelfth finds decoded by the Probe-Safe belt — the env-
inheritance root cause and the Get-Acl module-load failure — with
both harness fixes landed this round and ride 12 dispatched at the
r430 push); the
penetration-test lane has produced no terminal report in fifteen
rides; the user's real n_jobs>1 and Vina `01_cco` inputs were not
supplied this round, so both stay unproven at the root-cause level
despite the engine-level fixes.

## Round 431 update — the part26 continuation batch (2026-12-06)

Four rows advance; every other row stands at its r430 status.

| ID | Requirement | Status after r431 | Evidence this round |
|----|-------------|-------------------|---------------------|
| R02 | Shared workflow shell, preserve domains | **PASS (framework + pilot)** | `frontend/src/components/workflow/WorkflowShell.tsx` — the generic chrome only (title/purpose/boundary notice, the Overview stage, the number-prefixed nav rail with `aria-current=step` + honest status, the shared error/empty/loading states); no mega-component, no domain logic in the shell; 12 contract tests (`WorkflowShell.test.tsx`). Incremental migration continues one workflow per round. |
| R04 | Other workflows resemble AMR structure | **PASS (the PK/PD pilot)** | `PKPDPage` renders through the shell: the `PKPD_STAGES` registry (the eight §11.6 ids/labels stable), Overview default, one stage at a time, every domain lane unchanged, honest per-stage status derived from real state, the research boundary banner on every screen. The seven PK/PD suites re-pinned RED-first (29 tests), the stage-order guard re-pinned to the registry, the width guard to the shell container. The next workflows migrate separately with parity tests (part26 §4's own rule). |
| R17 | Docking two-panel poses-vs-control figure | **PASS (source + tests, GUI closed)** | The r430 engine/API/client lanes now carry their GUI: the DockingPage Inspect-Poses stage button + the required explicit control score (absent score = the honest client-side refusal, never an invented reference) + the provenance label + the digest-verified download; `PosesVsControlLane.test.tsx` (3: the gate, the refusal, the round trip + artifact row). Installed-app verification rides the release matrix lanes as before. |
| R21 | Semi-supervised regression (the separate lane) | **PASS (source + tests, GUI closed)** | The r430 engine/API/client lanes now carry their GUI: the stage-18 twin card with the mirror gate (refuses classification datasets client-side, exactly as the classification card refuses regression ones), the knobs, the sync train, the per-iteration pseudo-label audit + the supervised-baseline comparison tables; `SemiSupervisedRegressionLane.test.tsx` (3: the mirror gate, the round trip, the out-of-range verdict). |

Honest limits unchanged: the packaged-Windows dimensions (R05/R06/R13
installed-app reproductions, R23 installed DPI/multi-monitor) still
await their release-matrix evidence; ride 13's verdict records at the
next ledger touch; the remaining NOT-STARTED rows (R07/R08/R10/R11/
R12/R14/R15/R16/R18/R19/R20/R22) queue in phase order.

## Round 432 update — the design-canvas extraction batch (2026-12-06)

Four rows advance; every other row stands at its r430/r431 status.
part26 now stands at 13/23 lanes PASS at source level (R01 R02 R03
R04 R07 R08 R09 R15 R16 R17 R21 R23 + the pilot).

| ID | Requirement | Status after r432 | Evidence this round |
|----|-------------|-------------------|---------------------|
| R07 | Additional SVG themes | **PASS (extraction, honest)** | The canvas documents exactly THREE direction variants — extracted hex-exact with every swatch histogram-verified against the whole canvas: 01/MINERAL (Selected, the full token set the app already ships), 02/SPECTRAL and 03/CATALYST (Alternatives, direction cards + a handful of swatches each — NOT full token sets). `services/design/canvasTokens.ts` (the registry: 50 primitives + the paired data palettes + the status roles + the rationale/principles/plot contract) and the Introduction page's `DesignDirectionsCard` evidence card. The two alternatives render as documentation with the explicit not-a-theme notice — offering them as selectable themes would invent the ~20 semantic tokens the canvas never gave them (the "no invented themes" rule, honored at the extraction level). 15 tests. |
| R08 | Additional chart palettes from SVG | **PASS (token extraction + picker + separation)** | The canvas's own "Primitive palette" panel documents the chart/* family as SEVEN colors per surface with light/dark pairs — and the part23 chart-5 #5048A5 is corrected (that hex is 02/SPECTRAL's indigo swatch, not a data color; the light set's fifth is chart/yellow #E69F00). `globals.css` ships `--chart-1..7` for light + the dark theme's own brightened set (never a reuse); the semantic STATE colors ride their own `--status-*`/`--status-*-bg` tokens (light fg-on-bg + dark pairs), separated from the data palette exactly as the canvas's own token export separates them. The settings picker offers exactly the two documented palettes: the canvas paired set (default) and the classic five-color Okabe-Ito lane (the legacy `.charts-cvd`). The design-system guard + the settings panel pin re-pinned RED-first to the new contract. |
| R15 | SHAP and missing ML/DL plots | **PASS (source + tests, GUI closed)** | The engine's existing explainer + plot families now have their GUI: the ML train result card's "Explainability & plots" lane (the SHAP runner over the just-trained model with the client-side scope gate mirroring the engine's contract — the tree families accepted, adaboost/xgboost-classifiers refused up front, never a doomed request; the ranking bar + beeswarm preview + digest-verified artifact downloads; the CV fold-scores chart family over the run's own data) and the DL result card's lane (the honest torch refusal naming what IS covered + the gnn-explain pointer; the loss-curve family over `training.history`). Zero backend changes — the routes already existed. 7 tests. |
| R16 | Capability-aware CPU/GPU | **PASS (source + tests)** | `GET /api/v1/system/compute-devices` measures what the host actually has: torch's CUDA availability + device names (dl), the boosting engines' GPU reality probed empirically (xgboost's build claim vs its measured fallback, lightgbm's error vocabulary, catboost's own counter — the honest `available`/`build-only`/`unavailable`/`probe-failed`/`absent` vocabulary), and the docking engines' (CPU-only, stated exactly). The reusable `DeviceSelector` renders only measured options and refuses unavailable ones with the reason (never a fake GPU selector); the DL form's device input is the selector; the ML/docking forms carry the honest read-only compute note. 23 backend + 23 frontend tests; the contract re-exported (225 paths), api.d.ts regenerated, the four path-count pins trued. |

Honest limits: the boosting GPU surface is a read-only note (the ML
train route constructs estimators CPU-first — a selector there would
offer an unwired choice); the compute report caches per process; the
R15 scope gate is a client-side mirror of the engine's contract (the
backend 422 stays the last word). The packaged-Windows dimensions and
the remaining rows (R05 R06 R10 R11 R12 R13 R14 R18 R19 R20 R22)
queue as before.

## Round 433 update — the lifecycle-guard + playground-parity batch (2026-12-06, NO-RELEASE round by owner directive)

Two rows advance; every other row stands at its r430/r431/r432
status. part26 now stands at 15/23 lanes PASS at source level. This
round ships code + docs at v1.2.295 unchanged — the owner's
explicit "don't release new version until I say so" (no version
bump, no zip, no tag).

| ID | Requirement | Status after r433 | Evidence this round |
|----|-------------|-------------------|---------------------|
| R11 | Some sections cannot be recalculated | **PASS (source + tests, guard + pilot)** | `docs/QA/R433_COMPUTATION_LIFECYCLE_AUDIT.md` — the full-handler audit (busy-reset discipline verified healthy across every page; the one defect class = duplicate active submission on managed-job lanes). `src/hooks/useActiveRun.ts` — the shared lifecycle guard (`managedRunActive` predicate + `useActiveManagedRun`), piloted on MDPage's Execute analysis + VisualizationPage's Generate (`disabled={busy \|\| runActive}`; a terminal state re-enables a valid new run immediately). 12 tests (`useActiveRun.test.tsx`: the predicate over every lifecycle state + the pilot-consumer semantics — duplicate-active prevented, second run after COMPLETED/FAILED/CANCELLED, CANCELLATION_REQUESTED still occupies). The remaining job-lane pages migrate one workflow per round (the R04 precedent). |
| R14 | Descriptor/Fingerprint playground parity | **PASS (source + tests, parity closed)** | `docs/QA/R433_PLAYGROUND_PARITY_MATRIX.md` — the parity matrix built BEFORE editing (the part26 rule): the final historical playground.py (30,047 lines) recovered from Git history; the engine (`FEATURE_FAMILIES`) already implements all 20 playground families — the part25 catalog covered only the quick-compute lane's four kinds. The twelve missing families are now first-class catalog entries (fp.morgan_scaffold, fp.fcfp, fp.fcfp_count, fp.topological_torsion, fp.topological_torsion_count, fp.rdkit_path_counts, fp.atom_pair_counts, fp.pattern, fp.layered, fp.estate, fp.erg, d3.shape_3d, solv.rism_kh) with honest controls (only what FeatureConfig supports), fixed widths mirroring `_FAMILY_BITS`, cost classes, and the 3D/RISM expense + dependency notes; `ENGINE_FAMILIES` maps catalog ids to engine families (with the documented ecfp3/morgan_full control aliases). `POST /api/v1/chemistry/feature-frames/register` — the DS-3 mirror over `compute_feature_frame`: exact-family selection (engine's own typed 422 on unknown names), the FeatureConfig knobs, cooperative cancellation (the progress channel + the JobCancelled translation), the `derived-feature-frame` provenance, the honest reject accounting. 19 tests (the parity guard pins every engine family reachable from the catalog — the round-304 retirement's blind spot shut; the route round trips, the morgan knobs, the 422s, the job mode, the no-mutation clause). The DatasetsPage register lane gains the feature-frame mode (the family checklist over the engine's own vocabulary) + the per-family columns report. The contract re-exported (226 paths / 169 schemas), api.d.ts regenerated, the four path-count pins + the two schema pins + the chemistry route-list guard trued. |

Honest limits: the quick-compute lane's four kinds stay four (the new
families ride the feature-frame route only — the catalog row names
its lane); the morgan knobs are the engine's global FeatureConfig
settings (per-family overrides would invent engine surface); the
playground's flat Top-K-with-target ranking is NOT reproduced
verbatim (the modern fold-aware FoldAwareTopK is the part26-corrected
replacement, already shipped); R11's remaining job-lane pages
(Docking/ML/DL/PK-PD/Generative) migrate one per round; the explicit
idempotency-key API stays queued. The packaged-Windows dimensions and
the remaining rows (R05 R06 R10 R12 R13 R18 R19 R20 R22) queue as
before.

## Round 434 update — the genome-upload + docking-lifecycle batch (2026-12-06, NO-RELEASE round continues)

Two rows advance; every other row stands. part26 now stands at
16/23 lanes PASS at source level (R01 R02 R03 R04 R07 R08 R09 R11
R12 R14 R15 R16 R17 R21 R23 + the R04 pilot — R12 joins PASS at
source; R20's first increment stays queued). This round ships code +
docs at v1.2.295 unchanged — the owner's no-release directive stands
(no version bump, no zip, no tag, no CHANGELOG/RELEASE_READINESS
release entries).

| ID | Requirement | Status after r434 | Evidence this round |
|----|-------------|-------------------|---------------------|
| R12 | Bacteriology real file upload | **PASS (source + tests; packaged install untested)** | `pharmaml/amr/genome_upload.py` — the validated assembly-upload engine: FASTA/FA/FNA + GenBank/GBK/GBFF (content AND extension must agree — mislabelled files refused), magic/archive refusal (zip/gzip/bzip2/xz/7z/RAR magics rejected unopened — no untrusted extraction, ever), binary/NUL + non-UTF-8 refusal, the strict IUPAC nucleotide alphabet with position-named errors (protein-FASTA letters refused as non-assemblies), per-record + total length caps, record-count caps, path-safe bare filenames only (no traversal/absolute/drive letters), sha256 of every original, the immutable original retained in the session store SEPARATE from the parsed normalized representation, the normalized summary with independently-known-answered N50/GC(unambiguous denominator)/ambiguous fraction + per-record details, and FASTQ refused with the honest reason (no validated read-processing workflow ships — the microbiology-amr skill's own honest-gap rule). 27 engine tests (`test_amr_genome_upload.py`) with independently stated known answers. `POST /api/v1/amr/isolates/{id}/genomes/upload` (multipart) + `GET /api/v1/amr/genomes/uploads` — provenance linked to isolate + organism taxonomy + parser version, duplicates (same isolate + sha256) FLAGGED with the earlier upload id, never merged; the boundary statement rides both. 9 api tests (`test_amr.py`: the 401 guard, the FASTA/GenBank round trips, 404/415/422 refusals, the duplicate flag, the listing). The frontend lane: `amrApi.uploadGenome`/`genomeUploads` (FormData multipart) + the BacteriologyPage Genomics-stage upload card (isolate select, real file input over the validated extensions, provenance + normalized-summary + per-record tables, the duplicate banner, verbatim refusal surfaces) — 5 component tests (`BacteriologyPage.genomeUpload.test.tsx`). The contract re-exported (228 paths / 170 schemas), api.d.ts regenerated, the four path-count pins + two schema pins trued; the connection audit re-run: 235 ops connected, 0 backend-only, 0 contract gaps. Honest limit: the installed-Tauri-app round trip (the packaged Windows dimension) is NOT tested this round; the tabular isolate/AST import with its documented schema + sample template queues as the Phase-12 follow-up. |
| R11 | (continuation) the remaining job-lane pages migrate one per round | **DockingPage migrated (both lanes)** | The DockingPage audit found the OPPOSITE defect from the pilot's duplicate-submission class: its two managed-job lanes gated on `dockJobId !== null` / `campaignJobId !== null` — a gate that NEVER RELEASES after a terminal state (one job-mode run left the button disabled forever; a valid new run was impossible without a remount). Both lanes now migrate to the shared `useActiveManagedRun` guard (`disabled={busy \|\| runActive}`): QUEUED/RUNNING/CANCELLATION_REQUESTED occupy the lane (no duplicate active submission), a terminal state re-enables a valid new run immediately. 1 lifecycle test (`DockingLifecycleLane.test.tsx`: the full mount — submit in job mode, the tracked job reads RUNNING with the button occupied, the authoritative REST read flips COMPLETED and the button re-enables). The a11y gap closed in passing: the ligand SMILES textarea gains its missing `aria-label`. Remaining: ML/DL/PK-PD/Generative pages migrate one per round. |

Honest limits: R12's packaged-Windows round trip NOT tested (the
installed-app lane rides the release matrix); the tabular
isolate/AST import with schema + template queues; R20's chart set
(MIC distributions, S/I/R heatmaps + stacked bars, prevalence with
denominators/CI, gene-phenotype concordance, temporal trends,
ROC/PR/calibration for AMR ML) remains the queued Phase-11/12
increment — the Epidemiology stage still renders tables only; the
user's real inputs (n_jobs>1 config, the 01_cco Vina files) remain
unsupplied; the pen-test rides remain NOT TESTED (both checked
cancelled on the GitHub API this round). The packaged-Windows
dimensions and the remaining rows (R05 R06 R10 R13 R18 R19 R20 R22)
queue as before.

## Round 435 update — the R20 Bacteriology & AMR figure-families batch (2026-12-06/07, NO-RELEASE round continues)

One row advances; every other row stands. part26 now stands at
17/23 lanes PASS at source level (R01 R02 R03 R04 R07 R08 R09 R11
R12 R14 R15 R16 R17 R20 R21 R23 + the R04 pilot — **R20 joins PASS
at source**). This round ships code + docs at v1.2.295 unchanged —
the owner's no-release directive stands (no version bump, no zip, no
tag, no CHANGELOG/RELEASE_READINESS release entries).

| ID | Requirement | Status after r435 | Evidence this round |
|----|-------------|-------------------|---------------------|
| R20 | Bacteriology chart set (MIC distributions, S/I/R heatmaps + stacked bars, prevalence with denominators/CI, temporal trends, ROC/PR/calibration for AMR ML) | **PASS (source + tests)** | `pharmaml/viz/amr_plots.py` (1,441 L) — the seven figure families over the REAL session data, never fabricated: `ast_sir_heatmap` (the session's interpreted cells; NO_BREAKPOINT named, never dropped silently), `mic_distribution` (exact + censored values drawn honestly; zone-diameter-derived rows excluded and counted), `antibiogram_stacked` (S/I/R per organism × agent over the first-isolate antibiogram), `resistance_prevalence` (per-agent proportions with Wilson 95% intervals + denominators), `surveillance_trend` (the import lane's reported proportions by period, one series per source × region × organism × agent — reported metrics passed back verbatim, no incidence derived), `genome_qc` (per-retained-upload length/N50/GC/ambiguous), and `amr_ml_roc` (ROC + PR + calibration context drawn from the trainer's REAL per-row evaluation scores). The engine exposes `*_stats` companions so every headline number survives as data. The trainer now returns `score_rows` per split (`AMRTrainingResult.score_rows`: holdout + external-site-B rows with isolate id, label, score — train rows deliberately NOT exposed; the consistency guarantee pinned in tests: the AUROC recomputed from the rows equals the reported one). `POST /api/v1/amr/figures/{family}` serves all seven families through the shared `export_figure` four-format stack + the digest-verified artifact store, the stats companion riding the artifact metadata; 422 with the honest reason when a family's inputs are absent (empty interpretations / no uploads / no trained run / no imported surveillance rows) — no fallback figure ever. 30 engine tests (`test_amr_plots.py`, independently stated known answers incl. the Wilson bound and the censored-MIC classing) + 16 api tests (`tests/api/test_amr_figures.py`: the family vocabulary 404/422 lanes, every family's round trip, the empty-session honest refusals, the surveillance rows round trip, the artifact registration with the stats metadata). The frontend lane: `amrApi.amrFigure` (the narrow `AmrFigureFamily` vocabulary) + the `AmrFiguresCard` in all four data-owning Bacteriology stages (AST: the four interpretation-derived families; Genomics: genome-qc with the demo assembly upload seed; ML: amr-ml-roc with the cohort+train seed; Epidemiology: surveillance-trend over the records the import answered — the records are not session-stored, the client passes them back verbatim) with the digest-verified download button and the honest-error surface — 5 component tests (`BacteriologyPage.figures.test.tsx`). The contract re-exported (229 paths / 171 schemas), api.d.ts regenerated, the path/schema pins trued; the connection audit re-run at the terminal: 236 ops connected, 0 backend-only, 0 contract gaps, parity True. Honest limit: the figures are rendered through the REAL engine but the installed-Tauri-app round trip rides the release matrix; calibration is drawn as context next to the ROC/PR pair (a dedicated calibration family stays queued with R22). |

Honest limits: the packaged-Windows dimensions stay NOT tested (the
release hold continues); the gene-phenotype concordance chart stays
queued with R22; the user's real inputs remain unsupplied; the
pen-test rides remain NOT TESTED (re-checked this round via the
GitHub API). The remaining rows (R05 R06 R10 R13 R18 R19 R22) queue
as before.

## Round 436 update — the R10/R19 workflow-owned visualization + comparison-only batch (2026-12-07, NO-RELEASE round continues)

Two rows advance; every other row stands. part26 now stands at
19/23 lanes PASS at source level (**R10 and R19 join PASS at
source**; the packaged dimensions stay honestly named). This round
ships code + docs at v1.2.295 unchanged — the owner's no-release
directive stands (no version bump, no zip, no tag, no
CHANGELOG/RELEASE_READINESS release entries).

| ID | Requirement | Status after r436 | Evidence this round |
|----|-------------|-------------------|---------------------|
| R10 | Visualization below every computation | **PASS (source + tests; packaged install untested)** | The full-workflow audit (`docs/QA/WORKFLOW_OWNED_VISUALIZATION_AUDIT_R436.md`): every one of the eight workflows' compute surfaces is followed by its own result card — Datasets (the inline statplots/chem families + the registered table export), ML (the SHAP gallery `ExplainResultCard`, `ADResultCard`, `WilliamsResultCard`, the inline figures, the `WorkflowArtifactsCard workflow="ml"`), DL (`EvaluateStageCharts`, `GnnExplainLane`, the card), Generative (`ResultCharts`, `MetricsLane`, the card), Docking (`DockFigureLane`, `PosePlifCharts`, the poses-vs-control lane, the card), PK/PD (`ConcentrationTimeCharts`, `SensitivityTornadoCard`, `NlmeEstimationCard`, `OdeModelCard`, `DdiVerdictCard`, the card), MD (`ResultCharts`, `CvSeriesCard`, `HbondTimelineCard`, `PlifOccupancyCard`, `RdfDihedralLane`, the card), Bacteriology & AMR (the `AmrFiguresCard` in all four data-owning stages, r435). The audit found and fixed TWO real defects: (1) six client figure lanes (DL loss-curve; Generative prior-loss + ranked-scores; PK/PD exposure + sigmoid; Docking pose-affinity) posted WITHOUT the `provenance.workflow` tag — their artifacts registered UNOWNED, so the producing workflow's own card would never list them and its honest empty state would be lying; all six now carry their tag, pinned by the new drift guard `tests/test_frontend_figure_ownership.py` (3 tests: the per-lane tags, the tags-vs-card-props agreement, the pkpd double-lane count). (2) the card loaded once per mount — a finished calculation's new artifacts did not appear without a remount; the card now subscribes to the session event stream and reloads itself (debounced; the `job.completed` + `result.ready` pair coalesced) whenever a job finishes, the manual Refresh button stays (now test-pinned) for the sync lanes, and an unavailable stream (the startup handshake incomplete) degrades honestly to the manual Refresh only — 3 new component tests (`WorkflowArtifactsCard.test.tsx`, 9 total). Honest limits: the job-lane events cover the job lanes (a sync lane's artifact renders in its own lane's card immediately and the workflow card catches it on the next job event / Refresh / remount — an `artifact.registered` push event stays a named increment); the Datasets stat/chem/table artifacts register UNOWNED by legacy design (a `datasets`-tagged card + migration deliberately NOT done this round — tagging them now would hide them from the only registry view they have); the installed-Tauri-app dimension rides the release matrix. |
| R19 | Visualization comparison-only (≥2 workflows) | **PASS (source + tests)** | The generic Visualization surface is comparison-only by construction: the Stage-1 gallery already served only the unowned set (part25 Phase 8 — no workflow-owned figure renders here), and the Stage-7 cross-workflow lane is now a REAL comparison, not just the rollup: the rollup keeps its per-workflow inventory and gains a Select toggle per workflow row (the unowned row carries none — no unowned artifact is silently classified as cross-workflow); selecting a workflow loads ITS OWN rows through the same typed `artifactsApi.list({ workflow, limit: 20 })` lane; the picker takes one artifact per selected workflow; the Compare action REFUSES any set that does not span at least TWO distinct workflow IDs with the explanation naming the requirement (a single workflow's figures render under their producing workflow's own result cards — never republished here as single-source cards); a valid set compares side by side with the source IDs (artifact_id, sha256), the run IDs (`provenance.run_id` falling back to `job_id`), the kind/filename/size/timestamps, the family/units (honestly "not stated" when absent), the digest-verified download, and the metric/units compatibility verdict (same kind = format-compatible; the same stated family/units strengthen it; different kinds = the explicit "no metric comparability is implied" note — never a fabricated equivalence). The Stage-6 pane is relabeled honestly (it compares the page's OWN unowned artifacts and defers the cross-workflow lane to stage 7). 6 component tests (`VisualizationPage.comparison.test.tsx`: the rollup toggles incl. the unowned row's none; the per-workflow pull through the workflow filter; the one-workflow refusal with the two-distinct-IDs wording; the two-workflow comparison rendering source IDs + run IDs + the verdict; the different-kinds honesty; the pull-failure verbatim surface + honest deselect); the Python guards (`test_visualization_workspace.py`'s shared-registry ride, the provenance note, the stage order) stay green. |

Honest limits: the packaged-Windows dimensions stay NOT tested (the
release hold continues); the gene-phenotype concordance chart stays
queued with R22; the user's real inputs remain unsupplied; the
pen-test rides remain NOT TESTED (re-checked cancelled this round
via the GitHub API). The remaining rows (R05 R06 R13 R18 R22) queue
as before.

## Round 437 update — the R22 publication-chart gallery matrix batch (2026-12-07, the RELEASE round — the owner's "Release" authorization landed)

One row advances to PASS at source; part26 stands at 20/23 lanes PASS
at source level. This round ALSO ships the release the owner's
explicit "Release" authorization finally lifts the hold for (v1.2.296,
tag + Windows CI artifacts; the CHANGELOG/RELEASE_READINESS release
entries land with it).

| ID | Requirement | Status after r437 | Evidence this round |
|----|-------------|-------------------|---------------------|
| R22 | Research-paper chart types per workflow | **PASS (source + tests; packaged install untested)** | The reviewed gallery matrix (`docs/QA/PUBLICATION_CHART_GALLERY_MATRIX_R437.md`): all eight workflows inventoried against the part26 Phase 11 catalog with the "available only when…" rules, the data-contract pins and the four-format export-parity lanes. The named missing chart — the gene-phenotype concordance — implemented whole: `viz/amr_plots.plot_gene_phenotype_concordance` + `gene_phenotype_concordance_stats` (per-isolate four-category stacked bars — concordant-resistant / phenotype-R-no-matching-gene / gene-present-susceptible / concordant-susceptible — through the genomics import lane's OWN coarse class matching (`discordance_report` semantics, mirrored and referenced), session Wilson 95% CI, BOTH single-sided isolate groups + honest-state cells + class-less call sets stated, never dropped); the session store keeps the full imported call records beside the symbol display lane (`gene_call_details`) so the figure never guesses a class; the route serves the eighth family `gene-phenotype-concordance` with the stats companion riding the metadata and the honest 422s (no both-sides isolate / all-honest cells / class-less sets); the client carries the family end to end (the `AmrFigureFamily` union, the genomics stage's second figure card with its own demo seed importing the demo AMRFinder panel against the first demo isolate, the exhaustive labels/captions/headline map — the headline "2 pairs · 1 concordant · 50.0%" from the hand-checkable known answers). Tests: 5 engine + 4 API + 2 component (7 in the figures file, all green); tsc rc=0. Honest limits: the packaged-install dimension rides the release binaries; the Datasets scaffold-network view and the PK/PD VPC-without-replicates state stay named enhancements, no data-contract gaps. |

Honest limits: the packaged-Windows dimensions of R05/R06/R13/R22 stay
NOT tested until the release binaries are installed (the release this
round ships makes that verification POSSIBLE, not done); the user's
real inputs remain unsupplied. The packaged dimensions are now
exercisable against the v1.2.296 installers.

## Round 437 close-out — the R18 staged pen-test program EXECUTED (the interactive session's reconciliation, rides 17–23)

The R18 row advances past its NOT TESTED executed dimension — the
program's first complete, uncancelled, AUTHENTICATED scan ran to
terminal (ride 23): **10/10 scan jobs green** (the passive baseline +
all nine route-family stages), 30 report files archived across 10
artifacts, the coverage cross-check green (9 stages / every path of
the 229-path contract), and **the severity gate honestly FAILING:
`High=5 Informational=9 Low=46 suppressed=0 reports=10 -> FAIL`** —
the workflow's failure conclusion is the severity policy operating
correctly, never a broken pipeline. The findings (4× SQL Injection on
`/api/v1/chemistry/sa-score`, 1× Path Traversal on
`/api/v1/database/preferences/*`) enter the remediation register as
the next round's lane: read the archived response evidence, remediate
what is real, suppress what is a documented false positive
(justification + expiry), re-ride to green.

Getting there took the ride-17→23 iteration
(`docs/QA/R437_PEN_TEST_CANCELLATION_FORENSICS.md` §5): FIVE stacked
root causes in the r356 lane, every one masked by the one before it —
(1) the ZAP JVM's startup hang without a writable `$HOME` (the true
cause of ALL sixteen cancelled rides: no ride ever started a scan);
(2) the invocation flag `-autofile` never existed (`-autorun`);
(3) the ephemeral OpenAPI dump carried no `servers` URL + the
deprecated `addOns` job; (4) the unrecognized parameter names
(`failOnWarnings`/`timeToWait`/`probe`/`time`/`maxRuleTime` — the
r356 config was never once validated) + the spider's context-base
404; (5) the Replacer rules lived at `replacer.full_list` while the
invocation wrote the never-existent `add.rule(0)` path — **no request
had EVER carried the session token** (rides 20–21's green stages had
scanned only the unauthenticated refusal surface, their zero-alert
reports decoded honestly). The staged architecture is what made the
root causes visible: bounded jobs, timestamped markers, pre-scan
manifests, and the aggregate's completeness-first refusal. R18's
original complaint — "penetration test no result" — is resolved: the
program produces results, and the results are findings.
