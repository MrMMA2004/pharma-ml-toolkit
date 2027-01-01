# ROUND 411 FINAL AUDIT SUMMARY — the part25 program close-out

Created round 424 (the 217th recorded run) as the part25 Phase 19
item-1 deliverable: **ROUND_411_BASELINE_AND_RESULTS** (the Phase-0
baseline, r411) now has its companion **FINAL_AUDIT_SUMMARY** — the
program-level record of what MASTER_PROMPT part25's nineteen phases
actually delivered, with every claim citing its commit, its Actions
run, and its test evidence. Statuses use part25 §18's vocabulary
exactly (PASS / PARTIAL / FAIL / BLOCKED / NOT TESTED / NOT
APPLICABLE); "in_progress" is never PASS.

## 1. The program at a glance

| Fact | Value |
| --- | --- |
| Program | MASTER_PROMPT part25 — the PharmaML Studio audit/fix/develop program (19 phases + Phase 0) |
| Rounds | r411 (Phase 0) through r424 (Phases 18+19) — the 204th through 217th recorded runs |
| Versions | source 1.2.279 (r411 baseline) → **1.2.291** (r424); release ladder v1.2.276 → **v1.2.291** (the owner-directed EXE/MSI release) |
| Test census at close | measured at the r424 terminal tree (see the r424 worklog for the exact collection) |
| Contract | 223 paths / 230 operations / 167 schemas, byte-parity re-verified by `tools/connection_audit.py` |
| Phase results docs | `ROUND_412_PHASE1_PHASE2_RESULTS.md` … `ROUND_423_PHASE16_PHASE17_RESULTS.md`, `ROUND_424_PHASE18_19_RESULTS.md` (one per round, no gaps) |
| CI at the r423 close | run `47321693746` (CI) + `47321688727` (Push on main) both success at `b70010be`; the r424 push verified the same way (its run IDs in the worklog) |
| Pen-test | runs `46921860735` + `47176803009` both **cancelled = NOT TESTED** (the standing honesty rule); the r424 dispatch's final verdict recorded in the worklog |

## 2. The R01–R25 traceability matrix (r424 terminal state)

Part25 Phase 19 item 4: every request connected to **source, API, UI,
tests, evidence, status**. The "evidence" lane names the phase results
doc; the API/UI lanes reflect the r424 one-by-one connection audit
(`BACKEND_FRONTEND_CONNECTION_AUDIT_R424.md` — 217 of 230 operations
CONNECTED, 13 backend-only lanes each carrying its honest reason).

| ID | Request | Source | API | UI | Tests | Evidence | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| R01 | Audit prior stages | the 7-doc + 5-doc reconciliation lane (`docs/QA/*` dated notes) | — | — | the docs-consistency gate (CI) | r411 §2 + the r424 notes | **PASS** (continuous) |
| R02 | Fix problems, improve architecture | domain-modular `pharmaml/<domain>/`, thin routes | — | — | the full suite green every round | `ROUND_412_PHASE1_PHASE2_RESULTS.md` | **PASS** |
| R03 | Descriptor/fingerprint exact + Top-K | `chem/descriptor_catalog.py` + the stable-ID registry | `POST /api/v1/chemistry/descriptor-catalog` (GET called), `POST /api/v1/ml/feature-selection` (backend-only, classified) | the featurization cards ride the frames-register lane | catalog + leakage-safe Top-K suites | `ROUND_413_PHASE3_RESULTS.md` | **PASS** (the standalone feature-selection endpoint honestly backend-only — connection audit §5) |
| R04 | TerminatedWorkerError n_jobs=14 | `ml/parallelism.py` (the shared policy) | the training routes' advisory metadata | the resource monitor's worker display | the nested-parallelism + stress suites; `PERFORMANCE_BASELINE_R424.md` re-measured | `ROUND_412_PHASE1_PHASE2_RESULTS.md` | **PASS** |
| R05 | Back to Top | the shared accessible BackToTop component | — | every long workflow page | vitest | `ROUND_419_PHASE10_PHASE11_RESULTS.md` | **PASS** |
| R06 | SVG themes/features | the theme tokens + `tools/audit_tracked_svgs.py` | — | Light/Dark/System + the chart palette | the SVG token audit | `ROUND_419_PHASE10_PHASE11_RESULTS.md` + `TRACKED_SVG_TOKEN_AUDIT.md` | **PASS** |
| R07 | Digest verified but no download | the artifact download lane (digest header true to bytes — r424 live pin) | `GET /api/v1/artifacts/{id}/download` (CONNECTED) | the download buttons + the verified-digest state | the provenance suite + the r424 surface pin | `ROUND_418_PHASE8_PHASE9_RESULTS.md` | **PASS** |
| R08 | Visualization under each workflow | the per-workflow figure registry | the viz routes (all CONNECTED) | the context-specific plot cards | the chart suites | `ROUND_418_PHASE8_PHASE9_RESULTS.md` | **PASS** |
| R09 | Resource Monitor | the floating panel + `utils/resources.py` | the system diagnostics lane (CONNECTED) | the monitor card | the monitor suites | `ROUND_419_PHASE10_PHASE11_RESULTS.md` | **PASS** |
| R10 | SA Score fpscores | `chem/sa_score_data.py` (digest-pinned, r424 tamper pin) | `POST /api/v1/chemistry/sa-score` (CONNECTED) | the SA-score card | the freeze probe 7/7 + the r424 surface pin | `ROUND_414_PHASE4_RESULTS.md` | **PASS** (source + Linux frozen) / **NOT TESTED** (installed Windows app — the v1.2.291 release carries it) |
| R11 | Meeko bad residue | the `allow_bad_res` lane end to end | `POST /api/v1/docking/receptor/prepare` (CONNECTED) | the Confirm/Cancel gate | 32 backend + 5 vitest | `ROUND_415_PHASE5_RESULTS.md` | **PASS** |
| R12 | Auto Grid Box | `docking/grid_sites.py` (four sources) | `POST /api/v1/docking/grid-site/preview` (CONNECTED) | the stage-4 auto-grid card | the grid-site suite | `ROUND_416_PHASE6_RESULTS.md` | **PASS** |
| R13 | PK/PD Stage 4 charts | the chart contract module | the pkpd routes (CONNECTED) | the Stage-4 card | the fixture reproduction suite | `ROUND_417_PHASE7_RESULTS.md` | **PASS** |
| R14 | Bulk delete | the bulk lifecycle (`bulk_delete_datasets`) | `POST /api/v1/datasets/bulk-delete` (CONNECTED) | the multi-select delete UI | the bulk-lifecycle suite + the r424 deletion pin | `ROUND_418_PHASE8_PHASE9_RESULTS.md` | **PASS** |
| R15 | Uninstall data delete | the active-Tauri uninstaller hooks | — | the data-choice uninstall flow | the uninstaller matrix (Actions) | `ROUND_419_PHASE10_PHASE11_RESULTS.md` | **PASS** (CI-verified) / owner-machine smoke **NOT TESTED** |
| R16 | Suggested values dropdown | `SuggestedValueInput` | — | the full form coverage incl. Generative stage 3 | vitest | `ROUND_419_PHASE10_PHASE11_RESULTS.md` | **PASS** |
| R17 | Libraries | the pinned stack + `DependencyPolicy` (executable) | — | — | the policy suites | `ROUND_421_PHASE12_PHASE13_RESULTS.md` | **PASS** |
| R18 | Statistical distributions | `ml/distributions.py` (the 9-family toolbox) | the distributions routes (CONNECTED) | the distribution cards | the distributions suites | `ROUND_421_PHASE12_PHASE13_RESULTS.md` | **PASS** |
| R19 | Data cleaning | `ml/data_cleaning.py` (the auditable pipeline) | the cleaning routes (CONNECTED) | the preview/undo UI | the cleaning suites | `ROUND_422_PHASE14_PHASE15_RESULTS.md` | **PASS** |
| R20 | Sampling | `ml/sampling.py` (the survey designs) | the sampling routes (CONNECTED) | the sampling cards | the sampling suites | `ROUND_422_PHASE14_PHASE15_RESULTS.md` | **PASS** |
| R21 | Clustering | the clustering catalog | the unsupervised routes (CONNECTED) | the clustering cards | the clustering suites | `ROUND_422_PHASE14_PHASE15_RESULTS.md` | **PASS** |
| R22 | Algorithms | the algorithm taxonomy | `GET /api/v1/algorithms*` (CONNECTED) | the catalog UI | the taxonomy suites | `ROUND_422_PHASE14_PHASE15_RESULTS.md` | **PASS** |
| R23 | Neural types | the DL catalog (CNN/GNN/Transformer/AE/generative) | the dl routes (CONNECTED) | the DL cards | the DL suites + the r424 GPU-honesty pins | `ROUND_422_PHASE14_PHASE15_RESULTS.md` | **PASS** |
| R24 | UI/UX sources | `frontend/src/lib/uiuxEcosystem.ts` (governance as code) | — | the registries (scoped/marketing/gallery/illustration/research) | 22 vitest | `ROUND_423_PHASE16_PHASE17_RESULTS.md` | **PASS** |
| R25 | Bacteriology/AMR | `amr/workspace_audit.py` + `amr/taxonomy_sources.py` | the amr routes (workspace-audit + taxonomy/import CONNECTED; the history GET backend-only, classified) | the eleventh stage (the audit board) + the taxonomy import card | 82 backend + 9 doctests + 7 api + 5 vitest | `ROUND_423_PHASE16_PHASE17_RESULTS.md` | **PASS** (9 pass + 1 pass_with_notes, honest gaps surfaced) |

## 3. The Phase 18 gate ledger (r424)

| Item | Gate | Status |
| --- | --- | --- |
| 109 | Threat model updated over the seven surfaces, live-pinned | **PASS** — `tests/test_threat_model_surfaces.py` (12 tests) + `THREAT_MODEL.md` §7 |
| 110 | Pen-test to final verdict; in_progress ≠ PASS | the standing runs cancelled = NOT TESTED; the r424 dispatch's final verdict in the worklog (never laundered) |
| 111 | Responsive 390/768/1280/1920 + keyboard-only + screen reader + reduced motion + chart a11y | the r424 browser walk (evidence in `ROUND_424_PHASE18_19_RESULTS.md` §) |
| 112 | Performance: large CSV, descriptor matrices, parallel models, charts, disk/CPU/RAM | **PASS** — `PERFORMANCE_BASELINE_R424.md` (7 measured lanes inside fences) + the standing stress suite |
| 113 | GitHub Actions: Windows build, Tauri compile, sidecar freeze, EXE/MSI, install/uninstall/upgrade, hashes | the v1.2.291 tag build (windows-release.yml) + the uninstaller-matrix/install-smoke lanes — run IDs in the worklog |
| 114 | GPU only on a self-hosted GPU runner; the no-GPU runner validates the honest unavailable path | **PASS** — `tests/test_gpu_honesty.py` (3 tests: auto→cpu, explicit cuda→actionable error, presets never claim GPU) |
| 115 | Offline WebView2/DPI/multi-monitor/sleep-resume/AV/long-stability + owner-side smoke | **NOT TESTED** (no clean-Windows environment — recorded, never fabricated) |
| 116 | Code signing BLOCKED until certificate; release only on authorization | signing **BLOCKED** (no certificate); the v1.2.291 release ships UNSIGNED with that stated — authorized by the owner's explicit directive this round |

## 4. The honest residue (carried forward)

* The pen-test verdict ledger (item 110) — whatever the final verdict
  of the r424 dispatch is, it is recorded as-is in the worklog.
* The installed-Windows lanes (clean-machine install/upgrade, the
  owner-side smoke) stay **NOT TESTED** until run on a real machine.
* Code signing stays **BLOCKED** until a certificate is provided.
* The AMR honest gaps stand as r423 recorded them (synthetic demo
  tables, CARD/RGI license-gated, FASTQ not implemented). **r722:
  the PDF report lane is no longer queued — `amr/report.py` + the
  export route register the PDF artifact and the Reports stage offers
  the digest-verified download; see `PART24_RESIDUE_CLOSURE_R722.md`.**
* The research/education boundary rides every lane (never clinical
  diagnosis, treatment-selection or dosing).

## 5. The verdict vocabulary applied

Every status above is one of part25 §18's six: **PASS** (evidence
cited), **PARTIAL** (none remaining — the matrix rows above that were
PARTIAL at r411 closed through their phases), **FAIL** (none),
**BLOCKED** (signing), **NOT TESTED** (the environment-honest lanes),
**NOT APPLICABLE** (the API/UI lanes where a request has no surface).
No status was upgraded without its evidence; none is exaggerated.
