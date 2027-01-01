# ROUND 411 BASELINE AND RESULTS — MASTER_PROMPT part25 Phase 0

Created round 411 (the 204th recorded run — the part25 opening round).
This document is the Phase-0 deliverable of part25 §6 Phase 0 (baseline
and traceability): live-HEAD reconciliation of the seven named QA
documents, the R01–R25 traceability matrix, and the bounded baseline
test re-establishment. Statuses use part25 §18's vocabulary exactly
(PASS / PARTIAL / FAIL / BLOCKED / NOT TESTED / NOT APPLICABLE) —
"in_progress" is never PASS.

## 1. Baseline verification (part25 Phase 0 item 1)

| Fact | Live evidence (2026-12-02T19:0xZ) | Verdict |
| --- | --- | --- |
| HEAD | `9bc2ddec09d89a95f197d19f357eeb85c0f767a4` = origin/main, tree clean after the r411 rollback recovery (PAT re-spliced never-printed 93 chars 0600; token-free remote re-added; mixed reset with ZERO modified tracked files; 14 ghosts swept; offsite rebuilt 42/42 from git history) | VERIFIED — matches part25 §2's audited baseline exactly |
| Source version | `pharma-ml-toolkit/VERSION` = 1.2.279; `src/lib/toolkit-version.ts` = 1.2.279; live web banner renders v1.2.279 | VERIFIED |
| Latest published release | GitHub API `releases/latest` = **v1.2.276** (published 2026-12-02T06:27:34Z), five assets intact | VERIFIED — source version ≠ release version, per part25 §2's warning |
| Pen-test run `46921860735` | Actions API: **in_progress**, conclusion null (dispatched 2026-12-02T16:02Z at tree `345e82db`, 360-min budget) | **NOT TESTED** — in_progress is not PASS (part25 §2); verdict rides the round after budget expiry |
| CI at r410 content | run 485 (CI, `6ebf4aee`) SUCCESS; run 232 (Push, `f171acb3`) SUCCESS — the repaired push trigger live | VERIFIED |
| Sandbox environment | The eleventh-class rollback recovery executed this round (HEAD on the mangled-UUID r186-era husk, no remote, `.credentials/` gone, offsite wiped, root dist-archive gutted, node_modules swept); venv repaired to pins (torch 2.14.1+cpu / rdkit 2026.09.1 / numpy 1.26.4 / pharmaml 1.2.279 editable / PySide6 headless / pyqtgraph 0.13.7); frontend 828 pkgs reinstalled | RECOVERED — disk 66% after the 1.15 G cache purge (the r410 disk-ceiling lesson applied) |

## 2. The seven-document reconciliation (part25 Phase 0 item 2)

Living-docs-governance discipline (the skill this round's router
matched): one canonical owner per fact, dated corrections — never
silent rewrites. Each document below received a dated r411
reconciliation note where materially stale; none was rewritten.

| Document | Claimed state | Live reconciliation | Action taken |
| --- | --- | --- | --- |
| `FINAL_AUDIT_SUMMARY.md` | part23 ledger, r406 snapshot (Stages A–F) | Stands as the part23 record; r407–r410 (part24: the release ladder, the AMR-ML lanes, the G-7/G-8/G-9 lanes, versions 1.2.277–1.2.279) post-date it | Dated note appended; current truth → this doc + `worklog.md` |
| `FEATURE_GAP_AND_IMPROVEMENT_REPORT.md` | part22 Phase-7 standing layer, r396 | Its gap rows pre-date part23/part24 execution; several gaps closed since (see per-row notes) | Dated note appended |
| `DEFECT_REGISTER.md` | D-1…D-11, part14-era; D-4/D-5 "compile-blocked" | D-4/D-5's Rust legs were compiled and tested green on the release ladder (runs `46811710943` / `46819855953` — the RELEASE_BLOCKERS r408 reconciliation's B-1 clearing) | Dated note appended — the compile-block status is superseded |
| `RELEASE_BLOCKERS.md` | r340 snapshot + r408 reconciliation table; verdict "v1.2.276 published" | Re-verified live at r411: `releases/latest` = v1.2.276, no re-publish since; B-4 signing / B-5 PySide6 retirement / B-6 low-disk / owner-desktop legs unchanged | Dated note appended — verdict still holds |
| `TEST_EXECUTION_REPORT.md` | part15-era standing executed-vs-carried ledger | The r410/r411 gate numbers appended (below §4) as the current executed-set | Dated note appended |
| `WORKFLOW_ENHANCEMENT_ROADMAP.md` | 42 rows; execution logs through r394 | **VERIFIED COMPLETE**: "all 42 of the 42 rows are Implemented", the fourteenth 3-item set closed it at r394/v1.2.265, "No next row" | Dated note appended — the roadmap is closed, retired from the per-round form |
| `PART23_CHART_INTEGRATION_MATRIX.md` | r393-era workflow-by-workflow chart matrix (Stage C evidence r404) | No chart-contract changes since Stage C (part24 touched no chart lanes); matrix stands | Dated note appended |

## 3. R01–R25 traceability matrix (part25 Phase 0 item 3)

Built from part25 §4's audit table with live-tree verification this
round. "Remaining work" quotes part25's phase program (the phase number
in parens). Status = the honest current state of the *user request*,
not the phase plan.

| ID | Request | Live evidence (verified r411) | Status | Remaining (part25 phase) |
| --- | --- | --- | --- | --- |
| R01 | Audit prior stages | The 7-doc reconciliation above; worklog.md current through r410; CI green at HEAD | **PARTIAL** → this round's reconciliation advances it | Continuous (§6 Phase 0) |
| R02 | Fix problems, improve architecture | Modular domain layout (`pharmaml/<domain>/`), thin routes; DEFECT_REGISTER D-1…D-11 all dispositioned | **PARTIAL** | Root-cause discipline continues per phase (Phase 1) |
| R03 | Descriptor/fingerprint exact + Top-K | Fingerprint radius/n_bits live in `chem/bit_highlights.py` (r409); `chem/descriptors.py` family-level only; no Top-K feature-selection lane (grep: no non-DL hits) | **PARTIAL** | Descriptor catalog + exact IDs + leakage-safe Top-K (Phase 3) |
| R04 | TerminatedWorkerError n_jobs=14 | `ml/parallelism.py` — the shared policy, default=1, factory fixes (r402 Stage A) | **PARTIAL** | Reproduce w/ real settings, nested-parallelism audit, stress suite (Phase 2) |
| R05 | Back to Top | grep over `frontend/src`: no common component | **NOT TESTED / NOT IMPLEMENTED** | Accessible BackToTop per workflow (Phase 11) |
| R06 | SVG themes/features | Mineral identity + Light/Dark/System + chart palette shipped r405 (Stage D PASS); no tracked source SVG found | **PARTIAL** | Find the real tracked SVG or record absence honestly (Phase 11) |
| R07 | Digest verified but no download | Artifact digest verification shipped (Stage A RC-4 + §10.2 suite) | **PARTIAL** | Prove real post-hash save (browser/Tauri) end-to-end (Phase 8) |
| R08 | Visualization under each workflow | Chart/artifact infra + workflow charts (Stage C r404; VIZ-2..VIZ-5 rows) | **PARTIAL** | Trace operation→result→download per workflow (Phase 8) |
| R09 | Resource Monitor | Floating/draggable/resizable/collapsible panel + psutil lane (Stage A RC-3) | **PARTIAL** | Hierarchy/meters/a11y/units improvements (Phase 11) |
| R10 | SA Score fpscores | v1.2.282 (r414, Phase 4): `chem/sa_score_data.py` pins the official `fpscores.pkl.gz` (sha256 `10dcef9340c8…`, 3,848,394 B, BSD-3-Clause provenance); the single digest-gated unpickle site; the `rdkit.__file__`-relative resolver (source / PyInstaller / installed sidecar, no hardcoded `_internal`); `build_guard()` in both specs; `packaging_validation.py` static 31/31 + the dist sha check; `POST /api/v1/chemistry/sa-score`; `verify_sidecar.py` leg 2b; the Linux frozen probe PASS 7/7 (`evidence/freeze-sa-score-r414.json`) | **PASS** (source + Linux frozen-equivalent) / **NOT TESTED** (installed Windows app — wired into `windows-release.yml` step 13 + `windows-install-smoke.yml` step 7) | `ROUND_414_PHASE4_RESULTS.md` |
| R11 | Meeko bad residue | v1.2.283 (r415, Phase 5): `allow_bad_res` wired UI → API (`ReceptorPrepareRequest` + the import lane's Form field) → engine → campaign (the plan option + the old-plan strict normalization), OFF by default at every layer; the removal audit (ids + per-residue atom counts) in the report/artifact meta/campaign record/UI; the binding-site proximity warning + the typed 422 `confirmation_required` gate (Confirm/Cancel in the UI); the never-overwrite rule test-pinned; A:972/973/976/992/1014 fixtures = 1CRN with template-unmatchable truncations (32 backend + 5 vitest) | **PASS** | `ROUND_415_PHASE5_RESULTS.md` |
| R12 | Auto Grid Box | v1.2.284 (r416, Phase 6): the four valid auto sources wired end to end — `docking/grid_sites.py` (the co-crystal ligand / known ligand coordinates / curated residues / the documented LIGSITE-style pocket detector: a step-Å lattice, vdW protein cells, 7-direction burial, 6-connected clusters ranked by volume, a 12M-cell guard) → `POST /docking/grid-site/preview` (typed `method_requires` 422s, the full per-candidate preview: center/size/margin/Å/chain/source/method/confidence/atom coverage, the ambiguity flag) → the stage-4 auto-grid card (the accessible four-source picker, per-candidate Apply, the multi-pocket ambiguity banner, the live provenance readout) → `DockRequest.grid_provenance` riding the run record; the manual override preserved (any edit downgrades the provenance honestly); the protein centroid NEVER offered (the pinned refusal note everywhere, a schema 422 on the method, an inspect-source guard) | **PASS** | `ROUND_416_PHASE6_RESULTS.md` |
| R13 | PK/PD Stage 4 charts | Sensitivity tornado + ODE charts + dedicated tests (`test_frontend_pkpd_sensitivity.py` etc., PK-2..PK-4 rows) | **PARTIAL** | Reproduce the exact Stage-4 card w/ fixture; field-mapping audit (Phase 7) |
| R14 | Bulk delete | Single-row Dataset delete only (live grep) | **NOT IMPLEMENTED** | Bulk dataset + analysis-result deletion w/ dependency safety (Phase 9) |
| R15 | Uninstall data delete | Smoke lane `46825073855` verified both uninstalls + upgrade data-retention; the opt-in delete option in production NSIS/MSI unverified | **PARTIAL** | Active-Tauri uninstaller data-choice (Phase 10) |
| R16 | Suggested values dropdown | `SuggestedValueInput` live in DatasetsPage/DLPage/DockingPage (grep) | **PARTIAL** | Full form coverage incl. Generative AI stage 3 (Phase 11) |
| R17 | Libraries | Core stack pinned in requirements (numpy/pandas/scipy/sklearn/matplotlib/torch) | **PARTIAL** | Relevance matrix + optional-extras policy (Phase 12) |
| R18 | Statistical distributions | No scipy.stats distribution lane found (not in routes) | **NOT IMPLEMENTED** | The 9-distribution toolbox (Phase 13) |
| R19 | Data cleaning | Preprocessing exists (csv_standardize, DS-2 standardize lane r375) | **PARTIAL** | Full audit-pipeline ops w/ preview/undo (Phase 14) |
| R20 | Sampling | Splits engine group-aware (DS-1/ML-3 rows); sampling-vs-split separation un-audited | **PARTIAL** | Probability/non-probability separation (Phase 14) |
| R21 | Clustering | `ml/clustering.py` + hierarchical (ML-4 row); DBSCAN/MeanShift/Spectral reach un-audited | **PARTIAL** | Clustering catalog UI + methods (Phase 15) |
| R22 | Algorithms | ML catalog broadly present (classification/regression/unsupervised routes) | **PARTIAL** | Family categorization audit (Phase 15) |
| R23 | Neural types | ML/DL modules incl. CNN/GNN/Transformer/Autoencoder/generative (DL-1..DL-4 rows) | **PARTIAL** | Gap analysis vs §13 table (Phase 15) |
| R24 | UI/UX sources | Sources catalogued in part25 §14/§17 tables | **PARTIAL** | License/a11y/per-asset review (Phase 17) |
| R25 | Bacteriology/AMR | `api/routes/amr.py` + `frontend/src/features/bacteriology/` (BacteriologyPage.tsx + __tests__) + the AMR-ML lanes (r409/r410: Batch 5, G-8 a11y, G-9 env card, G-7 comparison) | **PARTIAL** | The 10-module audit + gap development, no duplicate workspace (Phase 16) |

## 4. Bounded baseline re-establishment (part25 Phase 0 item 4)

The r411 quiet-window baseline, run in bounded legs with
contention/disk-pressure separated from code regression (part25 §2's
rule — the r410 contention flake class is not a defect):

| Leg | Result | Notes |
| --- | --- | --- |
| chunk-m-p (29 files) | **rc=0, 117 s** | The r410 re-run ledger ride closed; glob bug in r410's runner (`test_-p]` missing the `m`) fixed in `scratch/scripts/chunk_rerun_r411.py` and honestly recorded |
| chunk-r-z (52 files) | **rc=0, 354 s** | The second r410 ride closed green in the quiet window |
| Collection census | **9,113 = 8,182 tests+api + 931 doctests** (312 + 217 files) | Exactly the r410 pins — zero drift |
| doctests | **rc=0** (full dot-run to 100%, 1 skip; the -q summary line absent in the captured log — rc and the 100% dot record honestly quoted) | |
| mypy | **clean, 331 source files** | The r410 pin |
| ruff whole-tree | **green** | After the recurring rollback mode drill: 636 files normalized to index modes + ONE real catch — `tools/amr_engine_smoke.py` EXE001 (shebang vs 100644); fixed at source via `git update-index --chmod=+x` (the r409-added file's latent mode debt, masked at r410 by the rollback's 0777 disk modes; tools/ carries zero zip entries) |
| Web stack | **GET / 200 (183,250 B), zip-size API 30,753,848 B exact:true v1.2.279, download streams byte-identical, tree API live, zero turbopack panics** | The r410 BLOCKED web re-verification ride closed — the r410 diagnosis (disk pressure, not config) confirmed: after the 1.15 G cache purge the one-call install→boot window landed first try |
| Six-home zip parity | all homes 30,753,848 B `7edfc7ed6e903879…` byte-identical; offsite rebuilt **42/42** (825,740,476 B) | v1.2.279 stands; no re-ship this round (docs/QA carries zero zip entries — QA-doc-only rounds don't bump, the r410 addendum precedent) |
| vitest / tsc | **NOT TESTED this round** (no frontend change; the r410 record 807/807 over 119 files + tsc 0 stands at the unchanged frontend tree) | Full gate re-runs per part25 Phase 18 at round close |

## 5. Round verdict

Phase 0 items 1–4 executed; item 5 honored (no broad refactor begun).
The part25 program continues per-phase in subsequent rounds — Phase 1
(architecture documentation) next, per the phase order. **NO
release/tag** (the part25 rule; v1.2.276 stands). The pen-test verdict
and the pen-test-budget expiry ride the next round's resume map.

— recorded round 411, the 204th run, at the recovered 1.2.279 tree
(`9bc2ddec` + this round's QA-doc/worklog/scratch commits).
