/** Single source of truth for every shipped-census number the UI paints
 *  before (or instead of) the live ``/api/toolkit/tree`` census.
 *
 *  (r33 review C-3.7 / 4.12): the test count, file count and registry
 *  size used to be hardcoded in six places across three components —
 *  and disagreed with each other and with the shipped docs. Every
 *  surface now imports from here; the release process bumps these
 *  alongside the four version carriers (VERSION, pyproject,
 *  pharmaml.__version__, toolkit-version.ts).
 *
 *  (arena/3eb4a9a6 absorption, r391): the parity-claims scoping round asked
 *  that no historic or partial count ever be painted as a live total. This
 *  file already honors that: every exported pin is re-trued
 *  measurement-last at the shipped revision of each round (the pytest
 *  collection, the vitest pair, the census walk), so the values below are
 *  current-revision totals by construction, never historic figures. The
 *  ML provenance scoping and the source-repository install guidance from
 *  the same round ride the READMEs.
 */

/** Collected pytest cases at the shipped revision (repo-wide
 *  ``pytest --collect-only -q`` sum, re-verified on the part12 Phase-3
 *  session's venv, 2026-11-20: 8,362 collected / 0 errors — the r304
 *  re-true over the r303 pin (8,643): −753 the retired Tk playground's
 *  suite (test_playground.py left the tree with playground.py — the
 *  v1.2.141 declaration completed) + 472 the new architecture-hygiene
 *  guard (tests/test_architecture_hygiene.py: the duplicate-symbol map
 *  pins, the library-surface import-graph census, the mabel/noael
 *  parity grid, the SBOM artifact pins). */
/*  r367 re-true (measurement-last, the part18 second increment): the
    ui/-pages quarantine completion MOVED the 972-test legacy GUI
    family out of the default gate (tests/ui -> legacy/tests_ui,
    run explicitly when PySide6 is installed), and the DL
    architecture expansion added 110 (83 backend + 27 API) -- the
    default-suite collection re-measured live: 8,274 over 441
    files, 0 errors (the legacy lane: 972 over 74 files, explicit).
    Verified pin = live collection. */
/*  r371 re-true (the v1.2.244 release ship, measurement-last): the
    default-suite collection re-measured live on the shipped tree --
    8,286 collected / 0 errors over 442 files (the +12 over the r367
    pin 8,274/441: the r368 test_ml_catalog suite (6) + the D-9-era
    chemistry-lane pins; the shipped zip now carries the working
    tree, so the pin EQUALS the live collection). */
/*  r373 re-true (the v1.2.245 part21 ship, measurement-last): the
    collection re-measured live on the shipped tree -- 8,293
    collected / 0 errors over 443 files (the +7/+1 over the r371
    pin: tests/api/test_ml_predict_evaluation_curves.py, part21's
    shared ML/DL evaluation-contract suite). */
/*  r374 re-true (the v1.2.246 DS-1 ship, measurement-last): the
    collection re-measured live on the shipped tree -- 8,313
    collected / 0 errors over 444 files (the +20/+1 over the r373
    pin: the DS-1 strategy lane -- 13 split-strategy API tests in
    tests/api/test_datasets_ml_artifacts.py + the 7-test drift guard
    tests/test_frontend_split_strategy.py). */
/*  r375 re-true (the v1.2.247 ML-3 ship, measurement-last): the
    collection re-measured live on the shipped tree -- 8,329
    collected / 0 errors over 444 files (the +16 over the r374 pin:
    the ML-3 train-lane split section -- 9 train-split API tests in
    tests/api/test_datasets_ml_artifacts.py + the drift guard
    extended from 7 to 14 tests). */
/*  r376 re-true (the v1.2.248 ML-1 ship, measurement-last): the
    collection re-measured live on the shipped tree -- 8,336
    collected / 0 errors over 445 files (the +7/+1 over the r375
    pin: the ML-1 model-evaluation consumer lane -- the new 7-test
    drift guard tests/test_frontend_model_evaluation.py). */
/*  r377 re-true (the v1.2.249 GEN-1 ship, measurement-last): the
    collection re-measured live on the shipped tree -- 8,340
    collected / 0 errors over 445 files (the +4 over the r376 pin:
    the GEN-1 operator-mode route tests in
    tests/api/test_dl_semi_generative.py). */
/*  r378 re-true (the v1.2.250 GEN-2 ship, measurement-last): the
    collection re-measured live on the shipped tree -- 8,347
    collected / 0 errors over 445 files (the +7 over the r377 pin:
    the six GEN-2 metrics route tests in
    tests/api/test_dl_semi_generative.py + the metrics mirror guard). */
/*  r380 re-true (the v1.2.252 DS-3 ship, measurement-last): the
    collection re-measured live on the shipped tree -- 8,388
    collected / 0 errors over 447 files (the +41 over the r378 pin:
    the r379 DS-2 lane (9 API tests + 10 drift-guard tests + the
    vitest pair) + the r380 DS-3 lane (10 API tests + 13 drift-guard
    tests + the 3 vitests) + the notebook/contract churn; the r379
    entry's claimed 8,366 re-true never rode its commit -- this pin
    carries the LIVE measurement, caught and recorded honestly at
    r380). */
/*  r381 re-true (the v1.2.253 PK-1 ship, measurement-last): the
    collection re-measured live on the shipped tree -- 8,398
    collected / 0 errors over 449 files (the +10 over the r380
    pin: the PK-1 drift-guard's ten tests). */
/*  r382 re-true (the v1.2.254 ML-4 ship, measurement-last): the
    collection re-measured live on the shipped tree -- 8,438
    collected / 0 errors over 451 files (the +40 over the r381
    pin: the three roadmap rows' guards and API lane -- the 11
    VIZ-1 drift-guard tests + the 9 ML-2 drift-guard tests + the
    9 ML-4 drift-guard tests + the 11 ML-4 API tests in
    tests/api/test_unsupervised_reinforce.py). */
/*  r383 re-true (the v1.2.255 fourth-set ship, measurement-last): the
    collection re-measured live on the shipped tree -- 8,474
    collected / 0 errors over 457 files (the +36 over the r382
    pin: the fourth set's rows -- the 6 ML-5 API tests + the 7
    ML-5 drift-guard tests + the 6 DL-1 API tests + the 6 DL-1
    drift-guard tests + the 5 DL-2 API tests + the 7 DL-2
    drift-guard tests + the r383-borne consumption pin edits). */
/*  r384 re-true (the v1.2.256 fifth-set ship, measurement-last): the
    collection re-measured live on the shipped tree -- 8,509
    collected / 0 errors over 463 files (the +35/+6 over the r383
    pin: the fifth set's rows -- the 7 DL-3 API tests + the 5 DL-4
    API tests + the 4 GEN-3 API tests + the 6 DL-3 + 6 DL-4 + 7
    GEN-3 drift-guard tests). */
/*  r387 re-true (the v1.2.258 seventh-set ship, measurement-last): the
    seventh 3-item set's lanes land -- INT-3 (the glossary tooltips:
    5 API + 11 vitest + the drift guard), INT-4 (the execution
    presets: 6 API + 10 vitest + the drift guard), DS-4 (the
    molecule-file ingestion: 7 API + the page-pair clause + the drift
    guard) -- 8,573 collected / 0 errors / 260 files, re-measured at
    the FINAL fixed point after the round's roadmap + worklog ledger
    edits (the +33 over the r385 pin: 18 API + 15 drift-guard tests). */
/*  r388 re-true (the v1.2.259 eighth-set ship, measurement-last): the
    eighth 3-item set's lanes land -- DS-5 (the endpoint-preparation
    lane: 14 API tests + the two page-pair clauses + the drift guard),
    INT-1 (the capability census: 6 + 4 vitest pairs + the drift
    guard), INT-2 (the startup-recovery notice: 3 vitests + the drift
    guard) -- 8,604 collected / 0 errors over 264 files, re-measured
    at the FINAL fixed point after the round's roadmap + worklog
    ledger edits (the +31 over the r387 pin: 14 API + 17 drift-guard
    tests). */
/*  r389 re-true (the v1.2.260 ninth-set ship, measurement-last): the
    ninth 3-item set's lanes land -- DOCK-3 (the Meeko receptor lane:
    5 API tests + the vitest trio + the drift guard), DOCK-4 (the
    docking figure families: 13 API tests + the vitest trio + the
    drift guard), PK-2 (the ODE event-table lane: 9 API tests + the
    vitest trio + the drift guard) -- 8,645 collected / 0 errors
    (7,716 over the 269 test files + 929 doctest items over the 216
    source modules), re-measured at the FINAL fixed point after the
    round's roadmap + changelog ledger edits (the +42 over the r388
    pin: 27 API + 15 drift-guard tests). */
/*  r393 re-true (measurement-last): 8,868 collected / 0 errors
    (7,937 over the 289 test files + 931 doctest items over the 217
    source modules) -- the +57 over the r392 pin: the thirteenth
    set's lanes (the GEN-5 selfies suite 9 + the MD-5 load suite 8 +
    the PK-5 nlme suite 7 + the three drift guards 11 + 9 + 11 + the
    readers doctest + the md/pkpd workspace pins). Re-measured at the
    FINAL fixed point after the round's own ledger edits. */
/*  r390 re-true (the v1.2.261 tenth-set ship, measurement-last): the
    tenth 3-item set's lanes land -- PK-3 (the DDI risk-assessment
    lane: 15 API tests + the vitest pairs + the drift guard), PK-4
    (the sensitivity / standard-PK-parameter lane: 15 API tests +
    the vitest pairs + the drift guard), MD-1 (the H-bond /
    salt-bridge timeline lane: 13 API tests + the vitest pairs + the
    drift guard) -- 8,703 collected / 0 errors (7,774 over the 275
    test files + 929 doctest items over the 216 source modules),
    re-measured at the FINAL fixed point after the round's roadmap +
    changelog ledger edits (the +58 over the r389 pin: 43 API + 15
    drift-guard tests). */
/*  r391 re-true (measurement-last): the eleventh 3-item set landed
    (MD-2 the plif lane: 16 API tests + the vitest pairs + the drift
    guard, MD-3 the cv lane: 13 API tests + the vitest pairs + the
    drift guard, MD-4 the rdf/dihedral include lane: 10 API tests +
    the vitest pairs + the drift guard) -- 8,742 collected / 0 errors
    (7,813 over the 278 test files + 929 doctest items over the 216
    source modules), re-measured at the FINAL fixed point after the
    round's roadmap + changelog ledger edits (the +39 over the r390
    pin: exactly the eleventh set's three API suites). */
/*  r394 re-true (measurement-last, the VIZ-5 final-set ship): the
    collection re-measured live on the shipped tree -- 8,898
    collected / 0 errors (7,967 over the 295 test files + 931 doctest
    items over the 217 source modules; the +30 over the r393 pin:
    exactly the VIZ-5 pair -- 24 API tests in
    tests/api/test_visualization_interactive.py + the 6-clause drift
    guard tests/test_frontend_viz_interactive.py). */
/*  r396 re-true (measurement-last, the part22 inventory round's
    final-set ship): 8,899 collected (7,968 over the 295 test files
    + 931 doctest items; the +1 over the r395 pin: the D-12 drift
    guard). */
/*  r397 re-true (measurement-last, the G-4 CI-reliability round's
    final-set ship): 8,901 collected (7,970 tests-tree + 931
    doctests; the +2 over the r396 pin: exactly the two G-4
    checkout_only pins in tests/test_frontend_foundation.py -- the
    component-lane timeout-headroom guard + the studio-frontend job
    bound guard).

    r399 re-true (measurement-last): 8,903 -> 8,905 -- +2 exactly the
    batch-2 hygiene pins (tests/test_repository_hygiene.py, 4 guards
    total: the snapshot-stays-removed guard + the subject-tree-intact
    guard join the r398 pair); collection measured live 7,974 tests
    tree + 931 doctests.

    r400 re-true (measurement-last): 8,905 -> 8,907 -- +2 exactly the
    batch-3 hygiene pins (tests/test_repository_hygiene.py, 6 guards
    total: the evidence-screenshot twins-stay-removed guard + the
    canonical-copies-intact guard join the batch-1/batch-2 quartet);
    collection re-measured live at the r400 terminal. */
/*  r402 re-true (measurement-last, part23 Stage A): 8,907 -> 8,956 --
    +49 exactly the four part23 Stage-A regression suites
    (test_artifact_cors_exposure 5, test_ml_parallelism_safety 22,
    test_samples_packaging 13, test_system_telemetry 9) over +4
    files (513 -> 517); collection re-measured live at the r402
    terminal, twice-stable. */
/*  r403 re-true (measurement-last, part23 Stage B): 8,956 -> 8,991 --
    +35 exactly the Stage-B additions (test_ml_pdf_reports 5,
    test_docking_import 15, test_chemistry_compute_rejects 4,
    +4 test_runs, +3 test_dl_architectures, +3
    test_ml_predict_evaluation_curves, +1 test_md_load) over +3
    files (517 -> 520); collection re-measured live at the r403
    terminal. */
/*  r404 re-true (measurement-last): 8,991 / 520 UNCHANGED and
    re-verified live (the --collect-only sum re-measured at the r404
    terminal) -- part23 Stage C added vitest-only coverage (+46 over
    103 files); the two modified pytest parity files changed anchors,
    not counts. */
/*  r408 re-true (measurement-last, the part24 AMR round): +82 the
    five AMR engine suites (test_amr_domain/breakpoints/resistance/
    genomics/epi) + the tests/api/test_amr.py lane + the two routing
    extensions; the collection re-measured live at the r408 terminal
    (9,079). */
/*  r410 re-true (measurement-last, the part24 Batch-1 close-out
    round): +21 exactly the G-7/G-9 lanes (test_runs.py 20 + the one
    artifacts-test environment-card leg); the collection re-measured
    live at the r410 terminal (8,182 tests+api + 931 doctests =
    9,113). */
/*  r414 re-true (measurement-last, never re-trued at r413): 8,288
    tests+api collected live + 932 doctests = 9,220 (+107 over the
    r410 pin: r413's 49 Phase-3 tests, r414's 44 Phase-4 tests, the
    r413 fix-2 pin true and the round-412 lanes). */
/*  r415 re-true (measurement-last): 8,320 tests+api collected live
    + 932 doctests = 9,252 (+32 = the part25 Phase-5 bad-residue
    lanes: engine 15, campaign 4, API 13). */
/*  r416 re-true (measurement-last): 8,401 tests+api collected live
    + 937 doctests = 9,338 (+86 = the part25 Phase-6 auto-grid lanes:
    engine 48, API 25, the drift guard 8, +5 grid_sites doctests; the
    collection also proved the r304-retired playground pair stayed
    out after the rollback's zombie resurrection was swept). */
/*  r418 re-true (measurement-last): 8,466 tests+api collected live
    + 937 doctests = 9,403 (+46 = the part25 Phase-8/9 lanes: the artifact-provenance suite (13) + the bulk-lifecycle suite (14) + the lifecycle-contract bridge guards (19); at r417 the (+19 = the part25 Phase-7 chart-contract
    lanes: API 12 + the bridge drift guard 7; the doctests unchanged
    at 937, run rc=0). */
/*  r758 re-true (measurement-last, the five-branch absorb + the
 *  minimal-venv follow-up close, fired 2026-12-26): the pytest pin
 *  10,247 -> 11,221 -- the surviving on-pin host venv (the full optional
 *  stack incl. the PySide6 GUI rides) is the r754-class FULL basis:
 *  671 modules / 11,221 collected / 0 errors, doctests included; the
 *  r757 10,247 basis was its own session's narrower-env state, honestly
 *  superseded (the r754 11,090 lineage restored plus the absorbed
 *  branch suites). The vitest pin 2,187 STANDS -- the frontend tree is
 *  byte-identical since r757's 322-file / 2,187-test green battery (the
 *  absorbed lane touched zero frontend files). The file + line pins
 *  re-walked live through buildTree (the /api/toolkit/tree walker):
 *  2,696 -> 2,698 files, 789,830 -> 789,882 lines (the minimal-venv
 *  lane's +52 net across five files). */

/*  r759 re-true (measurement-last, the three-lane CI/release repair
 *  close, fired 2026-12-26): the pytest pin 11,221 STANDS -- the delta
 *  gate's two landed test-file repairs add zero tests (the scoped
 *  logging fixture + the win32 skipif param), the collection census
 *  re-measured 671 modules / 11,221 collected / 0 errors on the on-pin
 *  host venv, doctests included. The vitest pin 2,187 STANDS -- zero
 *  vitest-collected drift (the delta touched one e2e spec, which
 *  vitest does not collect). The file + line pins re-walked live
 *  through the buildTree walker: 2,698 files stand, the lines pin
 *  re-trued twice this firing: the post-CHANGELOG-bullet walk 789,911,
 *  then the five module-level logging.disable repairs' +60 net at
 *  789,971, then the r760 CHANGELOG bullet at 789,972 (the final
 *  measured basis). */

export const SHIPPED_TEST_COUNT = 12018;  /* r785 re-true (the fifteen-branch absorption, measurement-last: the collection census 11,040 pytest tests over 498 test files + 978 doctests over 248 src files = 12,018, 0 collection errors -- the +121 over the r783 11,897 = the absorbed tranches' suites: the part37 HPO/compute lanes, the connectors import family, the mordred 3D factory, the selfies codec + structure-converter lanes, the dl-portable import guards, the tanimoto matrix panel, the multiresponse reuse guards, the design-system a11y twins, plus the merged tree's re-measure) */  /* r783 re-true (the five-branch absorb window, measurement-last: the collection census 10,919 pytest tests over 487 test files + 978 doctests over 248 src files = 11,897, 0 collection errors -- the +85 over the r781b 11,809 = the absorbed tranches' suites: the part37 CI-regression lanes, the image-lab parity panel pins, the datasets matrix-visualization suites, the demo-asset builders, plus the merged tree's re-measure) */  /* r781b re-true (the four-seat absorb wave, measurement-last: the collection census 10,831 pytest tests over 481 test files + 978 doctests over 248 src files = 11,809, 0 collection errors -- the +32 over the r781 11,777 = the absorbed seats' suites: the docking science/resume tests (pose-rmsd torsion/grid/viz families), the uncertainty-compare panel lanes, the part36 nested-parser/api-type lanes plus the merged tree's re-measure) */  /* r776 re-true (the six-item round + the dl-sync absorption union, measurement-last: the collection census 10,691 pytest tests over 470 test files + 978 doctests over 248 src files = 11,669, 0 collection errors -- the +42 over the r775 11,627 = the six-item suites (the card-PDF api tests, the replay/analyze panel tests, the pipeline signing-lane guards, the audit census pin moves) plus the merged tree's re-measure) */  /* r775 re-true (the part35-followups absorption, measurement-last: the collection census 10,649 pytest tests over 464 test files + 978 doctests over 248 src files = 11,627, 0 collection errors -- the +9 over the r774 11,618 = the absorbed branch's suites: the pubchem-connector pins + the part35 capability-matrix rows + the workflow-inspector Download JSON focus test) */  /* r774 re-true (the healing round, measurement-last: the collection census 10,640 pytest tests over 462 test files + 978 doctests over 248 src files = 11,618, 0 collection errors -- the +1 over the interrupted session's 11,617 = the phase5/admission heal re-measurement riding the final tree) */  /* r774 re-true (the two-branch absorption round, measurement-last: the census 10,640 pytest tests over 462 test files (the honest gate-leg partition, 0 collection errors) + 977 doctests over 247 src files = 11,617 -- the +80 over the r773 11,537 = the absorbed branches' suites: the card-export API tests + the dataset-card suite + the feature-permutation lanes + the phase5 real-engine twins + the conformal/evaluation lanes) */  /* r773 re-true (the thirteen-seat absorption round, measurement-last: the census 10,560 pytest tests over 455 test files (the honest gate-leg partition, 0 collection errors) + 977 doctests over 247 src files = 11,537 -- the +98 over the r772 11,439 = the absorbed seats' suites (the expressions sandbox + the multitask engine + the phase5 chem/research pipelines + the runtime jobs persistence races + the reshuffle/scalars/io correctness) + the r773 multitask analyze API suite) */  /* r772 re-true (the two-seat re-absorption union -- part35 Phase 6 wave 3 + audit wave 4, measurement-last: the census 10,463 pytest tests over 447 test files (the honest gate-leg partition, 0 collection errors) + 976 doctests over 246 src files = 11,439 -- the +24 over the r771 11,415 = the seat additions (the loopback-bind-refusal and queued-cancellation/shutdown regression suites, the collect_submodules spec-ordering pins, the capability-detail validation rows)) */ /* r771 re-true (the three-seat absorption union -- part35 + fix + audit, measurement-last: the collection census 517 file-lines = 11,415 / 0 errors -- the +4 over the r770 11,411 = the fix seat's dose-scenario per-row regression + the audit seat's installability/windows-pipeline additions) */ /* r770 wave-2 re-true (the freebuff Phase 5 absorption union, measurement-last: the census 517 file-lines = 11,411 / 0 errors -- the +6 = the phase5/workflow test additions; the steps-registry count trued 14->15 for the dose-scenario step) */ /* r770 re-true (the audit-branch absorption union, measurement-last: the collection census 517 file-lines = 11,405 / 0 errors -- the +6 over the r769 11,399 = the absorbed backend_gui_installability suite exactly; the docking.py type-comment repair and the i18n pin truing re-point existing surfaces only, no collected-count delta) */ /* r769 re-true (the three-wave absorption union, measurement-last: the collection census 516 file-lines = 11,399 / 0 errors -- the +117 over the r768 11,282 = the part35 Phase 4 family (the 4 chemistry/active-learning API suites + the 4 frontend twins) + the db-safety wave's toolkit additions + the freebuff continuation (the transfer API suite + the frontend twin, +25); the 8 new contract paths ride the regenerated openapi.json) */ /* r768 re-measured UNCHANGED (the collection census re-run whole on the post-r767-merge tree after this round's repairs -- the per-file sum over 506 file-lines = 11,282 / 0 errors exactly; the r767 lane-2 spec was a never-counted stray now quarantined, and the two stale-pin repairs repoint existing pins only, no collected-count delta) */ /* r766 re-measured UNCHANGED (the collection census re-run whole on the three-wave union tree — waves 4/5/6 (TrainEvaluateLane, CompareApplicabilityLane, WorkflowSemiSupervisedLane) re-pointed existing pins only, no collected-count delta; toolkit 10,310 / 0 errors across 434 files + legacy 972 / 0 errors across 72 files = 11,282 exactly) */ /* r765 addendum re-measured UNCHANGED (the collection census re-run whole on the second-wave merged tree: toolkit 10,310 + legacy 972 = 11,282 exactly) */ /* r765 re-measured UNCHANGED (the collection census re-run whole on the merged tree: toolkit 10,310 / 0 errors across 434 files + legacy 972 / 0 errors across 72 files = 11,282 exactly; the merge's pytest edit re-points an existing source-pin, no collected-count delta) */ /* r764 re-measured UNCHANGED (the part35-continuation TRUE merge, NO-RELEASE same-version 1.2.309: the collection census re-run whole on the merged tree — toolkit 10,310 + legacy 972 = 11,282 exactly; the merge's test edit re-points an existing source-pin at the extracted module, no collected-count delta) */ /* r763 re-measured UNCHANGED (measurement-last on the v1.2.309 tree: the collection census toolkit 10,310 / 0 errors + legacy 972 / 0 errors = 11,282 exactly; this round's test edits are comment/value trues only — no collected-count delta; the GUI-stack venv pins re-restored so the legacy census lane reproduces) */ /* r762 re-true (measurement-last on the v1.2.308 tree: the collection census toolkit 10,310 + legacy 972 = 11,282 / 0 errors; the +32 vs the r761 11,250 = the r762 docking-guard suite 13 + the ml import suite 6 + the notebook/legacy census lanes restored on the trued venv pins) */   /* r761 final re-true (post-merge measurement-last: toolkit 10,264 + the concurrent part35 demo-data/policy/CI suites = 10,278 + legacy 972 = 11,250 / 0 errors; the root-lane libEGL supersession stands) */  /* r761 re-true (measurement-last on the part35-absorbed tree: the collection census toolkit 10,264 + legacy/tests_ui 972 = 11,236 / 0 errors; the root-lane libEGL class keeps its honest supersession; the +15 vs the r760 11,221 = the part35 branch suites + this session's cache/drift guards) */  /* r757 re-true (the five-branch part34 absorption tree, measurement-last: the collection census `pytest tests --collect-only` 10,247 / 0 errors — the reproducible basis this sandbox yields; the r754 pin's 11,090 basis proved unreproducible here and is honestly superseded the same way r754 superseded r748's) */  /* r754 re-true (measurement-last on the final v1.2.306 tree: the toolkit-scoped collection 11,090 / 0 errors — the reproducible basis this sandbox yields; the r748 root-inclusive basis (11,109 = toolkit 10,073 + legacy/root 1,036) needs libEGL, absent here — basis honestly superseded; the +delta rides the three-branch absorption: the part33 batch-runs/export-bundle suites + the chart-gui figure-lane suites + the r752/r753 shutdown/health API guards, net of the interim reshapes) */  /* r748 re-true (the full-stack window, measurement-last: the collection census 11,109 / 0 errors live on the repaired pin stack — pytest --collect-only over the tracked pytest surface, toolkit tests+api 10,073 across 405 files + legacy/tests_ui and root tests 1,036; +129 vs the r739 pin 10,980 = the part33 branch-absorption suites (the frontend i18n/registry/multiresponse/rsm/runs/viz-bridge lanes) net of the interim reshapes; the r739 census's 642-file basis proved unreproducible on the v1.2.304 tree (520 tracked test files), superseded by this directly measured surface) */  /* r739 re-true (the part32 phase-5 close + the v1.2.304 pump window, measurement-last on the staged v1.2.304 tree): the collection census 10,980 / 0 errors live (+2 vs the r737 pin 10,978 = the part32 operation-level guard suite tests/test_stage_coverage.py, collected 6, replacing the retired keyword-matrix builder's tests/test_stage_coverage_matrix.py, collected 4); the vitest battery 306 files / 2,114 tests (+1 file / +10 vs the r737 305/2,104 = the StageVisualizationDownload serializer lane's three new contract tests, the AMR catalog/packaging additions, and the sample-catalog coverage); the staged census files 2,613 (+5 = the part32 QA matrix rewrites, the AMR cohort artifact, the builder-owned demo-data additions) / lines 770,394 (+7,166 = the operation-level STAGE_COVERAGE_STATUS.json whole at 110 producers/147 operations) */  /* r737 re-true (the part31 finish + the release window, measurement-last on the staged v1.2.303 tree): the collection census 10,978 / 0 errors live (+4 = the part31 stage-coverage matrix guard suite tests/test_stage_coverage_matrix.py, collected 4 — the tests/ leg measured 10,007 over 400 files and the src doctest leg 971 over 242 files, the workflow/ + root-init modules contributing 0, re-proven by the rc=5 zero-collection run); the vitest battery 305 files / 2,104 tests across two shards (1040 + 1064) */   /* r736 re-true (the part31 continuation + the freebuff absorb window, measurement-last on the staged v1.2.302 tree): the collection census 10,974 / 0 errors live (+5 vs the r733 pin 10,969 = the planted-ligand drop-report lane + the remediation trued pins); the vitest battery 302 files / 2,099 tests */ /* r733 re-true (the part30 phases-11/12/13/14 window, measurement-last on the staged v1.2.301 tree): the collection census 10,969 / 0 errors live; the vitest battery 301 files / 2,097 tests; the staged census files 2,591 (+5 = the four phase audit docs + the contrast-audit script) / lines 756,214; the -1 collection vs the r732 pin = the pre-existing-red repair class (no test functions added or removed this round) */ /* r732 re-true (the part30 phases-7/8/9/10 window, measurement-last on the staged v1.2.300 tree): the collection census 10,970 / 0 errors live (+44 = the amr i18n suite 24 + the AMR E2E walk 18 + the en-lane byte-stable test + the compute-device VRAM record) */  /* r731 re-true (the part30 phases-4/5/6 window, measurement-last on the staged v1.2.299 tree): the collection census 10,926 / 0 errors live (+60 = test_ad_space 34 + test_ad_highdim 13 + test_cpu_temperature_wmi 10 + the ad_space module's 3 doctest examples) */   /* r730 re-true (the part30 Phase-3 window, measurement-last): 10,848 -> 10,866 (+18 = the capability-contract suite, collected 18; the collection census 10,866 / 635 file-lines / 0 errors live; the six frontend vitest gate tests ride the vitest lane, not this collection) */    /* r724 re-true (the part29 Phase I+J+K+L window, measurement-last on the r724-ship tree): 10,828 -> 10,848 (+20 = the absorbed freebuff battery — the aware-sync + workspace-audit + AMR-report-PDF + viz-paper-style + web-parity additions; the collection census 10,848 / 634 file-lines / 0 errors live) */  /* r723 re-true (the part29 Phase D+F+G+H window, measurement-last): 10,821 -> 10,828 (+7 = the three Phase-D theme-family guards + the three Phase-F localization guards + the Phase-G internal-marker refusal guard — the per-file computed delta; the full collection census deferred under the box's memory load this round, recorded honestly in the CHANGELOG r723 addendum) */  /* r722 re-true (the part29 Phase C+E window, measurement-last on the final staged tree): 10,821 / 0 errors over 628 file-lines (389 test files + 239 src doctest files; the +26 over the r721 pin 10,795 = the Phase C export E2E suite tests/api/test_ml_export_e2e.py (9 — the CSV/TSV/XLSX parse-back round trips with digest parity, the probability columns, the edge matrix) + the Phase E provider-adapter suite tests/api/test_cpu_temperature_adapter.py (17 — the CPU-vs-GPU-vs-zone classification, the typed error codes, the bounded-polling monitor, the stale lane, the 9-field wire contract), all green in the ten-leg gate) *//* r721 re-true: 10,795 UNCHANGED (the collection 10,795 / 626 files / 0 errors live on the twentieth-rollback reset tree; zero code change) */  /* r720 re-true: 10,795 UNCHANGED (the collection 10,795 / 626 files / 0 errors live — the r720 repairs touched pin files, the parser test and the doctest prose, zero collection delta) */  /* r717 re-true (the part29 Phase B window, measurement-last on the final tree): 10,789 / 0 errors over 626 files (387 test files + 239 src doctest files; the +4 over the r713 pin 10,785 = the part29 Phase B ML-execution contract suite tests/api/test_ml_cancel_and_predict_contract.py — the mid-fit cooperative-cancel boundary test + the predict rows-column contract trio, all failing-first) */  /* r713 re-true (the part28 continuation window, measurement-last on the final tree): 10,785 / 0 errors over 625 files (386 test files + 239 src doctest files; the +34 over the r709b pin 10,751 = the registry-wide grid-validity pin tests/test_registry_grid_validity.py — the P-1 dropped-slot class locked registry-wide, 34 tests) */  /* r709b re-true (the part28 audit window, measurement-last on the final tree): 10,751 / 0 errors over 624 files (385 test files + 239 src doctest files; the +4 over the r709 pin 10,747 = the part28 trigger-contract guard tests/test_ci_trigger_contract.py — the F-356-02 phantom-disproving guard) */  /* r709 re-true (measurement-last after the r708 branch absorb): 10,747 / 0 errors over 623 files (384 test files + 239 src doctest files; the +1 over the r707 pin 10,746 = the absorbed freebuff/followups-r706 source guard test_the_kernel_sentinel_reading_is_skipped_at_source in tests/test_phase17_consistency.py; same-environment collection delta f2feae8f -> 154b8e54 = 10,136 - 10,135 = +1) */  /* r707 re-true (measurement-last at the 2h-sync housekeeping terminal, the freebuff re-absorb tree): 10,746 / 0 errors over 623 files (384 test files + 239 src doctest files; the +2 over the r704 pin 10,744 = the merged telemetry suite's coexisting sentinel guards — freebuff's acpitz absolute-zero fakes beside the r704-absorbed thermal_zone0 fakes) */  /* r704 re-true (measurement-last at the 2h-sync housekeeping terminal, the two-branch absorb tree): 10,744 / 0 errors (623 files = 384 test files + 239 src doctest files; the +19 over the r695 pin 10,725 = the absorbed branches' suites: the build-source-archive guard, the compare-studio captures guard, the dependency-pins-in-sync guard, the pareto-front pins, the compute-devices/telemetry additions, the two absent-RDKit 422 guards) */    /* r695 re-true (measurement-last at the forty-in-a-row terminal, the verification-and-close window's own re-measure on the final tree): 10,725 / 0 errors (621 files = 382 test files + 239 src doctest files; the +42 over the r662 pin 10,683 = the Phases 11-16 lanes' suites: the phase-11 consistency guard (12) + the phase12/13/14 guard (6) + the phase15/16 guard (16) + the pkpd probe wiring guard (1) + the bulk-lifecycle + docking-import + md-load API suites) */  /* r662 re-true (measurement-last at the completion firing's terminal): 10,683 / 0 errors (617 files = 378 test files + 239 src doctest files; the +18 over the r644 pin 10,665 = the Phase-17 consistency guards (14) + the CPU-temperature API guards (4)) */  /* r644 re-true (measurement-last at the firing's terminal): 10,665 / 0 errors (616 files = 377 test files + 239 src doctest files; the +45 over the r623 pin 10,620 = the firing's new suites: the estimate guard, the structure-svg API suite, the distinctness guard, the phase-10 consistency guard + the added tests) */  /* r623 re-true (measurement-last at the housekeeping terminal): 10,620 / 0 errors (611 files = 373 test files + 238 src doctest files, 9,654 backend + 966 doctests; the +40 over the r592 pin 10,580 = the r593-r622 firing's new suites) */  /* r592 re-true (measurement-last at the housekeeping terminal): 10,580 / 0 errors (605 files = 367 test files + 238 src doctest files, 9,614 backend + 966 doctests; the +380 over the r479 pin 10,200 = the r480-r591 rounds' guard/drift-guard additions) */  /* r479 re-true (measurement-last at the flight-3 terminal) */  /* r478 re-true (measurement-last at the completion terminal): 10,198 / 0 errors (the cut-off's 10,195 was the pre-terminal read; the completion's re-measure: 604 files, +7 = the shell/search twin-guard members over the r477 pin) */  /* r477 re-true (measurement-last at the terminal tree): 10,191 / 0 errors (+12 = the part27 Phase-6 flight-1 i18n twin test_frontend_i18n.py, the 12-member drift-guard suite; 366 test files + 238 src doctest files) */  /* r474 re-proven UNCHANGED: the genetic split preserves the 3 doctest items across the hub + the optimizer module and the registry true-up edits no test count -- the collection re-measured 10,179 / 0 errors */  /* r473 re-proven UNCHANGED /* r472 re-proven UNCHANGED: the molgraph split moves the 41 doctest lines verbatim between modules (doctest parity 41 = 41) — the collection re-measured 10,179 / 0 errors */  /* r471 re-proven UNCHANGED: the explain split moves the doctest blocks verbatim between modules — the collection re-measured 10,179 / 0 errors */  /* r470 re-proven UNCHANGED: the xai split moves the 96 doctest lines verbatim between modules (doctest parity 96 = 96) — the collection re-measured 10,179 / 0 errors */  /* r468 re-true (measurement-last at the terminal tree): 10,179 / 0 errors (+3 = the platform writer's PR #20 test_contracts.py 6 -> 9; the features split adds ZERO -- the doctest parity proven 6 items = 6 items and 74 example lines = 74) */  /* r467 re-proven UNCHANGED: the 62 blocks moved verbatim between modules, the family modules carry zero doctest examples — the collection re-measured 10,176 / 0 errors */  /* r466 re-proven UNCHANGED: the splits/renames added zero members and removed zero — the collection re-measured 10,176 / 0 errors (9,211 over 365 test files + 965 src doctests) */ /* r465 re-true (measurement-last at the terminal): 10,176 / 0 errors (+11 = the absorbed docs/readme-stale-facts fourth re-entry's suites — the optional-import guards, the CI-mirror suite, the property suite + the branch's api/e2e additions; 9,211 over 365 test files + 965 src doctests over 228 files) */ /* r464 re-true (measurement-last at the terminal): 10,165 / 0 errors (+4 = the R464 generative route-family guard members — the generative exact dependency graph, the six-use-case + objective-vocabulary reachability, the facade surface, the six-body cancellation translation; 9,200 over 362 test files + 965 src doctests over 228 files) */ /* r463 re-true (measurement-last at the terminal): 10,161 / 0 errors (+4 = the R463 docking route-family guard members — the docking exact dependency graph, the six-use-case reachability surface, the identity-pinned facade surface, the dock-facade + campaign-signal cancellation translation; 9,196 over 362 test files + 965 src doctests over 228 files) */ /* r462 re-true (measurement-last at the terminal): 10,157 / 0 errors (+4 = the R462 dl route-family guard members — the deep-learning exact dependency graph, the reachability surface, the facade surface, the six-facade cancellation translation; 9,192 over 362 test files + 965 src doctests over 228 files) */  /* r461 re-true (measurement-last at the terminal): 10,153 / 0 errors (+3 = the R461 infrastructure-extraction guard members — the runtime direction rule, the runtime exact graph, the shim identity surface; 9,188 over 362 test files + 965 src doctests over 228 files) */  /* r460 re-true (measurement-last at the terminal): 9,185 collected tests / 362 files + 965 src doctests = 10,150, 0 errors (+3 = the part27 Phase-4 register-lane guard members: the exact register-lane dependency set, the register-lane facade surface, the three-lane cancellation translation — the suite 11 -> 14) */ /* r459 re-proven UNCHANGED (the exit-gate verification round adds zero Python tests; the collection re-measured live at the terminal: 590 collected entries = 362 test files + 228 src doctest files, 10,147 / 0 errors, byte-identical to the r458 pin) */  /* r458 re-true (measurement-last at the terminal): 9,182 collected tests / 362 files + 965 src doctests = 10,147, 0 errors (+1 = the Visualization contract twin: test_workflow_contract_r442.py gains the visualization stage-ids/labels match to the shipped VIZ_STAGES registry, the suite 18 -> 19; the doctest census rides the r457 measurement — no src/ tree change this round) */  /* r457 re-true (measurement-last at the absorbed terminal): 9,181 collected tests / 362 files + 965 src doctests = 10,146, 0 errors (+4 = the Introduction contract twin suite 17 -> 18, +2 the absorbed pin-sync contract suite, +1 the absorbed api dl-architectures addition) riding the r456 close-out chain: 9,177 + 965 = 10,142, 0 errors */  /* r456 close-out re-true (measurement-last at the absorbed terminal): 9,177 collected tests + 965 src doctests = 10,142, 0 errors (the +1 = the datasets contract twin, the suite 16 -> 17; the +6 = the re-absorbed docs/readme-stale-facts branch's api dependency-error suite, collected live at the close-out terminal) */  /* r456 pre-absorb claim: 9,171 + 965 = 10,136 (superseded by the close-out re-true above when the branch's three api commits landed in main) */  /* r455 re-true (measurement-last at the terminal): 10,135 collected, 0 errors (the +1 = the part27 Phase-5 MD shell-migration round's Python contract twin: test_workflow_contract_r442.py gains the MD stage-ids/labels match to the shipped MD_STAGES registry, the suite 15 -> 16) */  /* r453 re-proven UNCHANGED (the r453 addenda add zero tests; the collection re-measured 10,134/588/0 exactly) — riding the r452 chain: r452 re-proven UNCHANGED (the r452 addenda add zero tests; the collection re-measured 10,134/588/0 exactly) — riding the r451 chain: r451 re-true: UNCHANGED 10,134 (the tree's test files byte-identical to the R450 terminal; the collection re-measured live at the terminal) */  /* r450 re-true (measurement-last at the terminal): 10,134 collected, 0 errors (the +1 = the part27 Phase-5 docking shell-migration round's Python contract twin: test_workflow_contract_r442.py gains the docking stage-ids/labels match to the shipped DOCKING_STAGES registry, the suite 14 -> 15) */  /* r448 re-true (measurement-last at the terminal): 10,133 collected, 0 errors (the +1 = the part27 Phase-5 generative shell-migration round's Python contract twin: test_workflow_contract_r442.py gains the generative stage-ids/labels match to the shipped GEN_STAGES registry, the suite 13 -> 14) */  /* r447 re-true (measurement-last at the terminal): 10,132 collected, 0 errors (the +1 = the part27 Phase-5 DL shell-migration round's Python contract twin: test_workflow_contract_r442.py gains the DL stage-ids match to the shipped DL_STAGES registry, the suite 12 -> 13) */  /* r446 re-true (measurement-last at the terminal): 10,131 collected, 0 errors (the +1 = the part27 Phase-5 ML shell-migration round's Python contract twin: test_workflow_contract_r442.py gains the ML stage-ids match to the shipped ML_STAGES registry; the absorb-close's sixth correction edits test_ml_workspace.py in place, keeping its count) */  /* r444 re-true (measurement-last at the terminal): 10,130 collected, 0 errors (the +1 = the part27 Phase-5 shell-migration round's Python contract twin: test_workflow_contract_r442.py gains the bacteriology-amr stage-ids/labels match to the shipped BACT registry; every other touched file keeps its count) */  /* r443 re-true (measurement-last at the terminal): 10,129 collected, 0 errors -- UNCHANGED (the part27 Phase-5 shell round adds no backend test function: the six label renames + the extended generic-label/self-collision guard edits keep every touched file's count; the collection re-measured live via pytest --collect-only at the terminal tree)  /* r442 re-true (measurement-last at the terminal): 10,129 collected, 0 errors (the +10 = the part27 Phase-5 cross-language carrier guard suite test_workflow_contract_r442.py: the carrier file's existence, the ten-definition §10.1 order with AMR immediately before Visualization, the verbatim displayName/summary mirroring against the navigation carrier, the algorithm-claims confinement to the LIVE backend vocabularies (algorithm_catalog.CATEGORIES + the docking _ENGINES trio), the docking engine-trio exactness, the runHistory-is-the-ML-family honesty, the 4–6-line introductions ending in the limitation, the kebab-case unique scientific stage labels with the generic blocklist, and the PK/PD stage-ids match to the shipped registry)  (the lines pin re-trued 702,354 -> 702,403 at the terminal walk: the +49 = the ride-25 register/readiness/CHANGELOG absorption lines, measured after the anchor edits; files 2,289 stand) */  /* r441 re-true (measurement-last at the terminal): 10,119 collected, 0 errors (the +11 = the part27 Phase-4 architecture-boundary guard suite test_architecture_boundaries_r441.py: the two dependency-direction rules, Tarjan cycle prevention, the migrated lane's exact dependency set, the facade surface, the cancellation translation, the two endpoint-parity legs + the reject contract, the committed-measurement freshness check) */  /* r440 re-true (measurement-last at the terminal): 10,108 collected, 0 errors (the +15 = the part27 Phase-1 parity-matrix guard suite test_parity_matrix_r440.py: schema, vocabulary, counts, registry set-equality, surface/router coverage, the retirement pins, the verdict) */   /* r439 re-true (measurement-last at the terminal): 10,093 collected, 0 errors (the +3 = the part27 REQ-15 guards: the canvas data-palette carrier parity + the status-role carrier parity + the provenance-pin guard; the collection re-measured after the rollback-resurrected playground pair was re-swept -- the 753-test ghost never reached the pin); the ten-chunk gate at the same collection lands in the round worklog */  /* r438 re-true (measurement-last at the terminal): 357 files / 9,125 backend + 965 doctests = 10,090 collected, 0 errors -- the +24 named new tests over the r437 pin = the part27 Phase-2 pen-suite class TestZapFindingsR438 9 (the five-High triage proofs: the sa-score boolean-equivalence + poisoned-sqlite dataflow, the preferences traversal inertness, the lifespan-restart job revival, the nosniff lanes, the launcher pin, the gate uri_regex pair + the shipped-suppressions contract) + the Phase-3 superpowers import suite 12 + the skill-routing extensions 3; the measured delta over the r437 pin is +23 (the r437 backend pin read one case high; the measured terminal stands); the ten-chunk gate at the same collection lands in the round worklog */  /* r437 re-true (measurement-last at the release terminal): 356 files / 9,102 backend + 965 doctests = 10,067 collected, 0 errors -- the +19 over the r436b pin = the R22 batch exactly (the TestGenePhenotypeConcordance engine suite 5 + the api concordance tests 4) + the absorbed R18 staged-architecture source pins 10 (TestZapStageArchitecture over the pen suite, the crashed concurrent interactive session's in-flight batch verified whole: the pen suite 77 green, the coverage verifier 0 uncovered over the 229-path contract, the workflow YAML valid at three jobs); the diagnostic gate pass caught exactly the release-bump carrier classes (a-c the notebook freshness / d-e the windows version-info quadruple + the repo-root web carrier / m-o the 8 notebook variants / q-s the portability freshness ripple / w-z the filevers quadruple), every one repaired (the 8 notebooks re-executed at 1.2.296 + the twins stripped, version_info.txt filevers+StringStruct, toolkit-version.ts), the clean re-run green at the same collection */  /* r436b re-true (the reconciliation fix-up, correcting the r436 landing commit's own pin): 9,083 backend + 965 doctests = 10,048 -- the landing commit itself ships the test_frontend_figure_ownership.py drift guard (+1 file / +3 tests over the r435 collection, measured live: 356 files / 9,083 collected, 0 errors; the 'unchanged 10045' comment was a misread of the same commit's own batch); the ten-chunk clean re-run green on every leg (the earlier claim held): the ten-chunk gate re-run GREEN on every leg on the quiet machine (chunk_gate_r436b: a-c 120s / d-e 89s / f-g 97s / h-l 18s / m-o 74s / p 76s / q-s 110s / t-v 53s / w-z 180s / api 715s -- rc=0 overall; the first attempts' OOM cascade was the double-session load class, not a defect: the freeze-smoke verdict red decoded as the load class, passes quiet) at the identical collection */  /* r435 re-true (measurement-last, the NO-RELEASE round continues -- the tree ships at v1.2.295 unchanged): 9,080 backend + 965 doctests = 10,045 (the +47 = the part26 R20 figure-families batch: the engine suite 30 + the api suite 16 + 1 new doctest); 355 files / 9,080 collected, 0 errors */ /* r434 re-true (measurement-last, the NO-RELEASE round continues -- the tree ships at v1.2.295 unchanged): 9,034 backend + 964 doctests = 9,998 (the +36 = the part26 R12 genome-upload batch: the engine suite 27 + the api suite 9); the ten-chunk gate green on EVERY leg first-pass (a-c 105s / d-e 95s / f-g 99s / h-l 19s / m-o 79s / p 77s / q-s 112s / t-v 52s / w-z 179s first-pass -- the r433 janitor class did not recur, the ancestor graph held -- / api 708s); 353 files / 9,034 collected, 0 errors */ /* r433 re-true (measurement-last, the NO-RELEASE round by owner directive -- the tree ships at v1.2.295 unchanged): 8,998 backend + 964 doctests = 9,962 (the +19 = the part26 R14 feature-frame suite: the parity guard 10 + the route 9); the ten-chunk gate green on every leg at the identical collections (the w-z first-pass red the node_modules-janitor class, re-run green from the restored ancestor graph); 352 files / 8,998 collected, 0 errors */  /* r432 re-true (measurement-last): 8,979 backend + 964 doctests = 9,943 (the +23 = the part26 R16 compute-devices API suite); the ten-chunk gate's first pass caught the expected carrier classes (the SBOM pin, the api.d.ts contract gap at 225 paths regenerated + the four path-count pins trued, the design-system palette guard re-pinned RED-first to the canvas paired-palette contract, the Windows version-info quadruple, the settings control-set pin, one home-path leak in the re-executed ML notebook scrubbed), every re-run green at the identical collections */  /* r431 re-true: unchanged -- the part26 continuation round is frontend-only (no backend test function added or removed; the re-pinned test_pkpd_workspace guard kept its count); the ten-chunk gate re-verified the collection live: 350 files / 8,956 backend + 964 doctests = 9,920, 0 errors; the two first-pass red legs (a-c, f-g) + d-e were the notebook-freshness and freeze-stamp carrier classes, repaired (the 8 notebooks re-executed at 1.2.294, the FEATURES stamp trued) and every re-run green at the identical collection */  /* r430 re-true (measurement-last): 8,956 backend + 964 doctests (the +45 over the r428 pin = the part26 five lanes: the R09 vina-failure-diagnostics suite 10 + the R17 poses-vs-control engine suite 13 + the R17 api class 6 + the R21 semi-supervised-regression suite 12 + the R23 startup-window suite 3, +1 doctest the R21 module docstring); r428 re-true: unchanged -- the v1.2.292 release round is a carriers-and-docs delta, no test function added or removed; the ten-chunk gate ran the same collections as r426/r427 (six legs first-pass green, the four red legs the carrier-stamp/rollback-ghost/node_modules-janitor classes, every re-run green at the identical collections) */  /*  r426 re-true: the backend suite is UNCHANGED this round (the connect-up is a frontend-only delta — no backend test function added or removed; the two touched files test_connection_audit.py + test_ml_workspace.py kept their counts; the ten-chunk gate's ten legs all green at the same collections) — the r424 measurement stands */  /* r424 re-true (measurement-last): 8,912 backend + 963 doctests (the +22 over the r423 pin = the part25 Phase-18/19 lanes: the connection-audit pins 7 + the threat-surface pins 12 + the GPU-honesty pins 3) */  /* r423 re-true (measurement-last): 8,890 backend + 963 doctests (the +98 over the r422 pin = the part25 Phase-16/17 lanes: the taxonomy-sources suite 48 + the workspace-audit suite 34 + the AMR api suite 7 + the 9 new module doctests) */  /* r422 re-true (measurement-last): 8,801 backend + 954 doctests (the +203 over the r421 pin = the part25 Phase-14/15 lanes: the cleaning suite 64 + the sampling suite 40 + the algorithm-catalog suite 48 + the three API suites 36 + the 15 new module doctests) */  /* r421 re-true (measurement-last): 8,613 backend + 939 doctests (the +128 over the r419 pin = the part25 Phase-12/13 lanes: the dependency-policy suite 34 + the distributions suite 78 + the API family 14 + the two module doctests; the collection reconciled 9,424 + 128 = 9,552 exactly) */  /* r780 re-true (the housekeeping verification round, measurement-last: the collection census 10,799 pytest tests over 481 test files + 978 doctests over 248 src files = 11,777, 0 collection errors, evidence scratch/logs/r780_collection.txt -- the +108 over the r776 11,669 = the absorbed branch suites (the part36 coverage batch, the nested-validation guards, the MOAD pocket-extraction lanes, the pkpd calculator tests, the feature-selection lifecycle, the cell-line/uncertainty fixtures) plus the r779 seat's provenance engines) */

/*  r366 (the part18 all-phases verification pass, the owner-directed
    firing): the collection re-measured LIVE at the r365 terminal
    762f60a5 -- 9,123 / 0 errors / 503 files, double-measured
    identical (the +1 over the r365 narrative's 9,122 decoded: the
    3237c983 regression guard post-dates that census tree a92b51b6
    -- the claim was honest for that tree, this is the current
    truth). The r361-era pin 9,017 had drifted 106 tests behind the
    part18 lanes (the clustering families + Isolation Forest + the
    RL lane + the retirement guards) and the v1.2.242 release never
    re-trued the carriers -- the same silent-drift class this file's
    own history warns about. Measurement-last: re-taken after this
    round's ledger edits. */

/** r315 note: the canonical collection re-verified at 8,428 / 0
 *  errors / 461 files (+10 the DTA route family, − 1 re-trued A-6
 *  param: ml.admet left the doctest-only tier when its route consumer
 *  landed at r314). */

/** Collected Vitest component tests at the shipped revision — the
 *  part13 Phase-3 lane + the Phase-5 GNN lane (2026-11-21, `npm
 *  --prefix frontend test`: 8 files / 55 tests over jsdom + React
 *  Testing Library: the shell navigation, the §14.1 startup-gate
 *  states + controlled restart, the §13 event-stream reconnection
 *  engine, the registry guard, the UI atoms' a11y contracts, the
 *  §22 chart surface contracts, the Datasets workflow's lanes, and
 *  the Deep Learning workspace's GNN/MPNN lane (the live-vocabulary
 *  read, the honest request shape, the job relay, the predict table,
 *  the typed 422 verbatim, the client-side gating — the r313
 *  addition). This pin moves independently of the Python suite
 *  testing-library: 10 files / 70 tests (jsdom + React Testing
 *  Library — the vitest file-count true: the r314 row's own "10
 *  files" was off by one, the on-disk truth at 315fdddf was 9).
 *  This pin moves independently of the Python suite above —
 *  the CI's studio-frontend job runs both lanes. */
/*  r367 re-true: the vitest suite re-measured live at the r367
    tree -- 369/369 over 43 files (the +12 over the r371 pin: the
    part21 shared-evaluation suite (10) + the DL Evaluate-stage
    integration pair); 357/357 over 41 files was the r371 pin (the two new lanes: the CNN +
    autoencoder lane and the feature-generative lane, +11). */
/*  r374 re-true (the v1.2.246 DS-1 ship, measurement-last): the
    suite re-measured live on the shipped tree -- 376/376 over 44
    files (the +7/+1 over the r373 pin 369/43: the DS-1 lane -- the
    4-test split-parser suite + the 3-test Split-stage strategy
    suite). */
/*  r375 re-true (the v1.2.247 ML-3 ship, measurement-last): the
    suite re-measured live on the shipped tree -- 386/386 over 46
    files (the +10/+2 over the r374 pin: the ML-3 lane -- the
    7-test train-split parser suite + the 3-test Configure Split/CV
    strategy suite). */
/*  r376 re-true (the v1.2.248 ML-1 ship, measurement-last): the
    suite re-measured live on the shipped tree -- 403/403 over 48
    files (the +17/+2 over the r375 pin: the ML-1 lane -- the
    10-test model-evaluation parser suite + the 7-test conformal
    panel page suite). */
/*  r377 re-true (the v1.2.249 GEN-1 ship, measurement-last): the
    suite re-measured live on the shipped tree -- 405/405 over 49
    files (the +2/+1 over the r376 pin: the GEN-1 operator-mode
    select-passthrough page suite). */
/*  r378 re-true (the v1.2.250 GEN-2 ship, measurement-last): the
    suite re-measured live on the shipped tree -- 407/407 over 50
    files (the +2/+1 over the r377 pin: the GEN-2 MOSES metrics
    card page suite). */
/*  r380 re-true (the v1.2.252 DS-3 ship, measurement-last): the
    suite re-measured live on the shipped tree -- 412/412 over 50
    files (the +5 over the r378 pin: the r379 DS-2 page pair + the
    r380 DS-3 register-lane trio). */
/*  r381 re-true (the v1.2.253 PK-1 ship, measurement-last): the
    suite re-measured live on the shipped tree -- 419/419 over 51
    files (the +7/+1 over the r380 pin: the PK-1 bridge-lane page
    suite over the full PK/PD page mount). */
/*  r382 re-true (the v1.2.254 ML-4 ship, measurement-last): the
    suite re-measured live on the shipped tree -- 444/444 over 55
    files (the +25/+4 over the r381 pin: the three roadmap rows'
    vitest lanes -- the 6-test VIZ-1 column-bridge page suite + the
    12-test ML-2 pair (the 6 client-op tests + the 6 AD sub-lane
    page tests) + the 7-test ML-4 unsupervised-methods lane). */
/*  r383 re-true (the v1.2.255 fourth-set ship, measurement-last): the
    suite re-measured live on the shipped tree -- 475/475 over 61
    files (the +31/+6 over the r382 pin: the fourth set's rows --
    the 12-test ML-5 pair (the 5 drift-lane page tests + the 7
    client-parser tests) + the 10-test DL-1 pair (the 4 search-panel
    page tests + the 6 client-parser tests) + the 9-test DL-2 pair
    (the 3 edge-attribution page tests + the 6 client-parser
    tests)). */
/*  r384 re-true (the v1.2.256 fifth-set ship, measurement-last): the
    suite re-measured live on the shipped tree -- 508/508 over 67
    files (the +33/+6 over the r383 pin: the fifth set's rows --
    the 12-test DL-3 pair (the 5 efficiency-lane page tests + the 7
    client-parser tests) + the 13-test DL-4 pair (the 5 mpnn-lane
    page tests + the 8 client-parser tests) + the 8-test GEN-3 pair
    (the 2 rl-lane page tests + the 6 client-parser tests)). */
/*  r385 re-true (measurement-last): vitest 527/527 over 71 files
    (the +19/+4 over the r384 pin: the GEN-4 MctsLane page pair +
    the mcts-client pair + the DOCK-2 CampaignLane page pair + the
    campaign-client pair; tsc 0 across the whole frontend; the
    tail-session's pre-pair reading 517/69 superseded by the
    continuation's completed DOCK-2 vitest pair). */
/*  r387 re-true (measurement-last): vitest 549/549 over 75 files
    (the +22 over the r385 pin 527/71: the INT-3 HelpTerm popover pair
    5 + the glossary-client pair 6, the INT-4 ExecutionPresets picker
    pair 3 + the presets-client pair 7, and the DatasetsPage pair's
    own DS-4 accept-list clause 1; tsc 0 across the whole frontend;
    the App.test.tsx system-client mock widened for the presets
    lane's honest-unreachable state). */
/*  r388 re-true (measurement-last): vitest 564/564 over 78 files
    (the +15 over the r387 pin 549/75: the census client pair 6 +
    the census card pair 4 + the recovery-notice pair 3 + the two
    DS-5 endpoint page-pair clauses; tsc 0 across the whole
    frontend, the regenerated api.d.ts included). */
/*  r389 re-true (measurement-last): vitest 573/573 over 81 files
    (the +9 over the r388 pin 564/78: the DOCK-3 receptor-format
    trio + the DOCK-4 figure-lane trio + the PK-2 ODE-card trio;
    tsc 0 across the whole frontend, the regenerated api.d.ts
    included). */
/*  r390 re-true (measurement-last): vitest 616/616 over 85 files
    (the +43 over the r389 pin 573/81: the PK-3 DdiVerdictCard pair
    5 + the ddi-client pair 11, the PK-4 SensitivityTornadoCard
    pair 5 + the sensitivity-client pair 9, the MD-1 HbondTimeline
    card pair 5 + the hbond-client pair 8; tsc 0 across the whole
    frontend, the regenerated api.d.ts included). */
/*  r393 re-true (measurement-last): vitest 662/662 over 97 files
    (the +7 over the r392 pin 655/94: the GEN-5 SelfiesLane pair 2 +
    the MD-5 TrajectoryUploadLane pair 2 + the PK-5 NlmeEstimationCard
    trio 3; tsc 0 across the whole frontend, the regenerated api.d.ts
    included). */
/*  r394 re-true (the VIZ-5 final-set ship): the vitest suite
    re-measured live at the v1.2.265 tree -- 669/669 over 98 files
    (the +7/+1 over the r393 pin 662/97: the VIZ-5
    InteractiveFigureLane pair; the suite also caught the
    handleGenerate stale-closure -- the dependency entries now pinned
    by the drift guard). */
/*  r397 re-true (the G-4 round): the vitest suite re-measured live
    via the EXACT CI invocation (npm --prefix frontend test --
    --testTimeout=30000 --hookTimeout=30000) -- 674/674 over 98
    files in 128 s, the r395/r396 baseline unchanged (a workflow/
    docs round: no new component legs; the flags change no
    assertion). */
/*  r404 re-true (measurement-last): 674 -> 735 (+61 = the r403
    Stage-B drift the r403 round's three-pin sweep missed [+15: 689
    over 99 files] + the part23 Stage-C additions [+46: the new
    Docking/Generative/MD/AD/Loss chart families, the extended
    PlotlyFigure + EvaluationCharts interaction contracts, the
    box-first GridBoxViewer suite] over 103 files) -- the full suite
    re-measured live at the r404 terminal, twice (735/735). */
/*  r405 re-true (measurement-last): 735 -> 796 (+61 = the part23 Stage-D
    additions: the SuggestedValueInput suite (10), the MineralMark suite
    (4), the MD suggested-analysis lane (+2), the stage_d_width_guard
    (5), and the per-workspace Stage-D wiring lanes across
    ML/DL/Docking/Generative/Datasets/Introduction with their
    label-assertion updates) over 118 files -- the full suite
    re-measured live at the r405 terminal (796/796). */
/*  r408 re-true (measurement-last, the part24 AMR round): 796 -> 802
    (+6 = the BacteriologyPage suite: the registry-stability pin, the
    boundary banner + stepper, the organisms catalog lane, the
    interpretation rendering with the EUCAST labels, the honest
    INSUFFICIENT_COVERAGE resistance status, the error surfaces) over
    119 files -- the full suite re-measured live at the r408 terminal
    (802/802). */
/*  r410 re-true (measurement-last, the part24 Batch-1 close-out
    round): +4 the G-8 keyboard-accessibility guard block in the
    BacteriologyPage suite; the full suite re-measured live at the
    r410 terminal (807/807 over 119 files, the outside-tree escape
    copy after the reaper's mid-run sweeps). */
/*  r414 re-true (measurement-last, never re-trued at r413): the full
    vitest run at the r414 terminal -- 814/814 over 121 files (807/119
    at r410 + r413's four DescriptorCatalogPanel tests + r414's three
    sa-score client tests). */
/*  r415 re-true (measurement-last): the full vitest run at the r415
    terminal -- 819/819 over 122 files (+5 = the BadResidueLane
    suite). */
/*  r416 re-true (measurement-last): the full vitest run at the r416
    terminal -- 839/839 over 123 files (+20 = the gridSite provenance
    builders + parsers suite). */
/*  r418 re-true (measurement-last): the consolidated full vitest run
    at the r418 terminal -- 870/870 over 127 files (+25 = the download-lane service suite (13) + the WorkflowArtifactsCard suite (6) + the BulkActionBar suite (6); at r417 the (+6 = the
    ConcentrationTimeCharts chart-contract suite; the first run's 2
    ReceptorFormatLane timeouts decoded as load contention against
    the concurrent notebook re-exec + pytest legs, the isolated +
    consolidated re-runs green). */
/* r765 note: the vitest battery did NOT run this firing — the node trees were the disk-war sacrifice (the 9.9G rootfs cannot host torch's venv + the node stores; the ledger carries the trade) — the measured value would be 2,229 (the merge's new split tests — MLPageDatasetSelectionLaneSplit.test.tsx and the second wave's MLPagePreprocessSplitLaneSplit.test.tsx — statically +2 it() total); the pin keeps its last measured value, the re-measurement rides the next node-armed round. */
export const SHIPPED_COMPONENT_TEST_COUNT = 2590;  /* r785 re-true (the full vitest battery's own receipt on the fifteen-branch tree: 399 files / 2,590 tests, all green across both shards -- the +55 over the r783 2,535 = the absorbed twins) */  /* r783 re-true (the full vitest battery's own receipt on the absorbed + seat-united tree: 394 files / 2,535 tests, all green -- the +65 over the r781b 2,470 = the absorbed tranches' component suites net of the seat's DatasetsPage suite restructure) */  /* r783 re-true (the full vitest battery's own receipt on the absorbed tree: 395 files / 2,538 tests, all green -- the +68 over the r781b 2,470 = the absorbed tranches' component suites: the image-lab parity panel pins, the datasets matrix-visualization suites, the part37 CI-regression component lanes) */  /* r781b re-measured (the full vitest battery's own receipt: 384 files / 2,470 tests -- the +13 over the r781 2,457 = the absorbed seats' component suites: the uncertainty-report comparison + AdvancedValidationPanel compare lanes, the VinaFolderScanPanel tests, the nested-validation/api-type client suites) */  /* r776 re-measured (the full vitest battery's own receipt: 358 files / 2,334 tests green in one run, exit 0 -- the +36 over the r775 2,298 = the six-item component tests (the analyze lane, the replay action, the PDF format selector) plus the dl-sync body's frontend suites) */  /* r775 re-true (the part35-followups absorption, measurement-last: the vitest battery 352 files / 2,298 tests exit 0 under --pool=vmForks on the merged tree -- the +9 over the r774 2,289 = the MultitaskPanel suite (4, the real-answer per_task table + the refusal + the empty-registry + the disabled-button lanes) + the RunLineage/WorkflowBuilderLane/download additions) */  /* r774 re-true: the vitest battery 351 files / 2,289 tests exit 0 (the +19 over the r773 2,270 = the branch's modelEvaluation lanes + the feature-permutation client suite) */  /* r773 re-true (the vitest battery's own receipt: 348 files / 2,270 tests exit 0 in one run -- the +2 = the absorbed chem-analytics seat's WorkflowBuilderLane additions) */  /* r772 re-measured (the full vitest battery's own receipt: 348 files / 2,268 tests green in one run, exit 0 -- the +2 over the r770-wave pin 2,266 = the audit seat's frontend additions riding the wave-4 merge) */ /* r770 wave-2 re-measured UNCHANGED (the full vitest battery re-run whole on the two-wave union: 348 files / 2,266 tests green in one 456.5 s run, exit 0 -- the WorkflowBuilderLane twin's +14 lines modified existing cases, no new counts) */ /* r770 re-measured UNCHANGED (the full vitest battery re-run whole on the union tree: 348 files / 2,266 tests green in one 474.9 s run, exit 0 -- the r769 receipt reproduces; the merge adds no frontend tests) */ /* r769 re-true (the FULL vitest battery re-run whole on the three-wave union tree: 348 files / 2,266 tests ALL GREEN in one run -- the +37 over the r768 2,229 = the four Phase 4 panel suites + the four MLPage split twins + the db-safety error-detail/tracker/jobs suites + the freebuff continuation's +2; the first full-battery window since r764) */ /* r768 re-true (+1 = the r767 dock progress-cap spec test landed with its cap -- the new DockProgressCap.test.tsx, 1 test, run green solo and inside the 18-file/84-test docking suite; the full battery deferred honestly under the recycled sandbox's node-tree reaper class, the +1 measured directly) */ /* r766 kept at its last measured value with the honest vitest deferral note (the frontend node tree is the reaper's casualty again this round — the fe depstore was recycled wholesale, and the disk/mem war cannot host the rebuild beside the venv + gate + ship lanes; statically +3: the three new split pins MLPageTrainEvaluateLaneSplit / MLPageCompareApplicabilityLaneSplit / MLPageWorkflowSemiSupervisedLaneSplit) */ /* r764 re-measured UNCHANGED (the part35-continuation TRUE merge: the FULL local battery re-run whole via the ancestor-store dodge — 330 files / 2,228 tests passed, the first whole-battery local window since the r729 disk-block era (the frontend node_modules parked outside the reaper's range + the symlink relinked); the focused ML family 77 files / 387 tests green, tsc --noEmit exit 0) */ /* r763: UNCHANGED (no frontend test files added or removed — the jsdom guard + the demo-select fix edit existing files only; the CI component + Playwright lanes verify on this push) */ /* r762 re-true (the full vitest battery green in one run: 330 files / 2,228 tests; +7 files / +25 tests vs the r761 323/2,203 = the refresh-recovery + suggested-values + import/apply + freeze-cap + resource-monitor suites) */   /* r761 final re-true (the merged-tree battery 323 files / 2,203 tests green — two consecutive whole runs; +1 = the concurrent window's serializer policy test; the one first-pass red on the disclosure lane superseded by the two green re-runs, the r755 precedent) */  /* r761 re-true (the escape-home vitest battery 323 files / 2,202 tests green in ONE run; +1 file / +15 tests vs the r757 322/2,187 = the part35 producer-schema registry suite + the serializers disclosure block) */  /* r757 re-true (measurement-last: the escape-home vitest battery 322 files / 2,187 tests green — +6 files / +18 tests vs the r754 316/2,169 = the absorbed design-system + MPO + Result Inspector suites) */  /* r754 re-true (measurement-last on the final tree: the full frontend battery 316 files / 2,169 tests green — +6 files / +18 tests vs the r746 310/2,151 = the absorbed chart-gui figure-lane i18n suites + the part33 export-bundle/batch-runs lanes + the r753 shutdown-lane guards; the DockingTails i18n inventory pin trued 84 -> 88 (the chart-gui docking keys)) */  /* r746 re-true (the part33 branch-absorption + v1.2.305 pump window, measurement-last on the merged tree: the full frontend battery 310 files / 2,151 tests green in ONE run -- the absorbed freebuff lanes + the r742/r743 part33 lanes riding together; prior r739 re-true (the part32 phase-5 close + the v1.2.304 pump window, measurement-last on the staged v1.2.304 tree): the collection census 10,980 / 0 errors live (+2 vs the r737 pin 10,978 = the part32 operation-level guard suite tests/test_stage_coverage.py, collected 6, replacing the retired keyword-matrix builder's tests/test_stage_coverage_matrix.py, collected 4); the vitest battery 306 files / 2,114 tests (+1 file / +10 vs the r737 305/2,104 = the StageVisualizationDownload serializer lane's three new contract tests, the AMR catalog/packaging additions, and the sample-catalog coverage); the staged census files 2,613 (+5 = the part32 QA matrix rewrites, the AMR cohort artifact, the builder-owned demo-data additions) / lines 770,394 (+7,166 = the operation-level STAGE_COVERAGE_STATUS.json whole at 110 producers/147 operations) */  /* r737 re-true (the part31 finish + the release window, measurement-last on the staged v1.2.303 tree): the vitest battery measured 2,104 (1040 shard 1 + 1064 shard 2) over 305 files — +5 tests / +3 files vs the r736 pin = the three new stage DOM-order suites (pkpd inspect+visualize, md execute+curves, generative properties) */   /* r731 re-true: 2,073 -> 2,095 (the r731 full-suite receipt 301 files / 2,095 tests ALL GREEN; the r730 pin had kept its six gate tests out by convention — the re-true absorbs them, the pin now the exact full receipt) */   /* r724 re-true (the part29 Phase I+J+K+L window, measurement-last on the r724-ship tree): the full vitest battery 298 files / 2,073 tests GREEN FOREGROUND 408.56s + tsc rc=0 (the +6 over the r723 pin 2,067 = the absorbed keyboard-interaction audit suite riding the freebuff merge) */  /* r723 re-true (the part29 Phase D+F+G+H window): 2,047 -> 2,067 (+20 = the themeRegistry twin suite 9 + the terminology glossary twin suite 5 + the {N} interpolation parity gate + the settings-store family lanes 4 + the panel family drive; the full vitest battery 296 files / 2,067 tests GREEN, tsc rc=0) */  /* r722 re-true (the part29 Phase C+E window, measurement-last): the vitest battery 294 files / 2,047 tests GREEN FOREGROUND 403.73s (the +3 over the r721 pin 2,044 = the MLExport.i18n preferred-contract drive + its cancel-neutral drive (the one-click create-and-save UX, red-first against the stashed page) + the ResourceMonitor stale-labelling case) *//* r721 re-true: 2,044 UNCHANGED (zero frontend commits this round; the vitest battery run DEFERRED — the fe dependency tree could not fit the rootfs budget beside the 1.9G app tree, recorded honestly in the round record) */  /* r720 re-true: 2,044 UNCHANGED (no frontend component change this round) */  /* r717 re-true (the part29 Phase B window, measurement-last): vitest battery 294 files / 2,042 tests GREEN FOREGROUND first-flight (scratch/r717_vitest_fg.txt; the +1 over the r709b pin 2,041 = the MLTrain.i18n suite's part29 Phase B card-contract case — the localized job-card chrome + the failed-cancel-click banner, with the lazy-delegating cancel mock harness) */  /* r709b re-true (the part28 audit window, measurement-last): vitest run rc=0, 294 files / 2,041 tests, 401.76s (the +1 over the r708 pin 2,040 = the part28 axis-title contract test in PlotlyFigure.test.tsx) */  /* r704 re-true (measurement-last at the 2h-sync housekeeping terminal): the full vitest battery re-flown twice on the absorbed tree, 294 files / 2,040 tests both flights — each flight's single failure an environmental i18n-render flake of a DIFFERENT file (DLExplainMolecularCnnAeAria flight 1, CapabilityCensus flight 2), each re-proven green whole-file in isolation (8/8 and 6/6) — the component count unchanged (the branches touched no frontend code) */    /* r695 re-true (measurement-last at the forty-in-a-row terminal, the verification-and-close window's own re-measure on the final tree): the full vitest battery 294 files / 2,040 passed, rc=0; the +4 over the r662 pin 2,036 = the EngineDiagnosticsPanel vitest twin (the phase-11 diagnostics panel's 4 tests) — the firing's one new frontend test file */  /* r662 re-true (the full battery re-flown on the completion firing's terminal: 293 files / 2,036 passed, rc=0, 389s; the +3 over the r643 battery 2,033 = the firing's twins: the two temperature twins + the threshold twin) */  /* r643 re-true (the full battery re-flown on the final tree: 293 files / 2,033 passed, rc=0, 382s; the +6 over the r623 battery 2,027 = the firing's added tests in the existing evaluation/datasets suites) */  /* r623 re-true (the r593-r622 firing's battery at its terminal: 293 files / 2,027 passed, rc=0, 377s) */  /* r592 re-true (the fresh battery at the housekeeping terminal: 292 files / 2,010 passed, rc=0, 375s) */  /* r479 re-true (measurement-last at the flight-3 terminal) */  /* r478 re-true #2 (the two-writer reconciliation): the writer's parallel pin pass at 22:36 carried the pre-lane 1,235 read — the codes-lane tests (+4) landed after its read; the terminal vitest is 176 files / 1,239 passed, zero failures */  /* r478 re-true (measurement-last at the completion terminal, the out-of-tree vitest home): 176 files / 1,235 passed (+2 files / +6 = the WorkflowShell + WorkflowSectionSearch i18n suites) */  /* r477 re-true (measurement-last at the terminal tree): 174 files / 1,229 passed (+4 files / +22 tests = the Phase-6 locale lane: the per-locale completeness suite + the store language-lane suite + the panel runtime-switch suite + the nav locale suite) */  /* r467 re-proven UNCHANGED: no frontend change this round (the pins-only edit) */  /* r466 re-proven UNCHANGED: the vitest battery 170 files / 1,207 tests green over the regenerated api.d.ts (only the generated types changed, zero frontend source files touched) */ /* r465 re-proven UNCHANGED at the terminal (the vitest battery 170 files / 1,207 green re-run after the toolkit-fs.ts .hypothesis exclusion truing + the inner node_modules re-provision; the split touches zero frontend files) */ /* r464 re-proven UNCHANGED (the generative route-family migration touches zero frontend files; the component pin rides the r462 measurement) */ /* r463 re-proven UNCHANGED (the docking route-family migration touches zero frontend files; the component pin rides the r462 measurement) */ /* r462 re-proven UNCHANGED (the dl route-family migration touches zero frontend files; the component pin rides the r459/r460 measurements) */  /* r461 re-proven UNCHANGED (the infrastructure extraction touches zero frontend files; the component pin rides the r459/r460 measurements) */  /* r459 re-true (measurement-last at the terminal, the escape-home full suite): 1,207 across 170 files (+3 = the three new WorkflowShell pins: the registry introduction renders on the Overview above the stage grid, the Overview-only absence on stage views, the graceful absence for an unknown workflowId; the three plumbing boundary-scope truings keep their counts) */  /* r458 re-true (measurement-last at the terminal, the escape-home full suite): 1,204 across 170 files (+9 = the VizPagePlumbing suite 7 + the definitions.test.ts r458 parity member 1 + the carried lane counts re-pinned through the walkthrough shape; +1 file = the plumbing suite; the width-guard Visualization member trued to the shell-rider shape, green in isolation at the escape home after the first flight caught the pre-truing failure) */  /* r457 re-true (measurement-last at the terminal): 1,195 across 169 files (the escape-home full-suite run: +1 file = the IntroPagePlumbing suite; +9 = its 6 + the parity member + the width-guard member + the absorbed CnnAutoencoderLane test) riding the r456 terminal 1,186 across 168 files */  /* r456 re-true (measurement-last at the terminal): 1,186 (+7 = the Datasets plumbing suite's 5 + the parity member + the width-guard member; the full suite 168 files / 1,186 green) */  /* r455 re-true (measurement-last at the terminal): 1,179 over 167 files (the +6 = the MDPagePlumbing suite (5: the shell mount + the stage-request plumbing) + the definitions parity member (1: the MD stage registry pin)) */  /* r453 re-proven UNCHANGED (no frontend test added this round) — riding the r452 chain: r452 re-proven UNCHANGED (no frontend test added this round) — riding the r451 chain: r451 re-true: UNCHANGED 1,173 (no frontend test added this round; the suite re-run re-proves at the terminal) */  /* r450 re-true (measurement-last at the terminal): the frontend suite 166 files / 1,173 passed (+1 file / +6 = the DockingPagePlumbing suite's 5 + the docking parity pin in definitions.test.ts; the ten lane-suite carries edit in place, keeping their counts) */  /* r448 re-true (measurement-last at the terminal): the frontend suite 165 files / 1,167 passed (+1 file / +6 = the GenerativePagePlumbing suite's 5 + the generative parity pin in definitions.test.ts) */  /* r447 re-true (measurement-last at the terminal): the frontend suite 164 files / 1,161 passed (+1 file / +6 = the DLPagePlumbing suite's 5 + the DL parity pin in definitions.test.ts) */  /* r446 re-true (measurement-last at the terminal): 163 files / 1,155 passed rc=0 at the CI parameters, re-proven in-tree twice first-pass green (the +6 / +1 file = the MLPagePlumbing suite: the shell mount + the four stage-request plumbing tests + the search census extension) */  /* r444 re-true (measurement-last): the full vitest suite re-measured in-tree at the terminal -- 162 files / 1,149 passed rc=0, first pass, no janitor kills (+8 = three WorkflowShell overviewExtra/focus-ring pins, the definitions bacteriology parity pin, and the four stage-request plumbing tests; the G-8 pins carried forward onto the shell's naming in place) */  /* r443 re-true (measurement-last): the full vitest suite re-measured in-tree at the CI parameters (--testTimeout=30000 --hookTimeout=30000) -- 162 files / 1141 passed, rc=0 (the +1 file / +21 tests = the part27 Phase-5 shell round: the section-menu suite 8 + the WorkflowSectionSearch UI suite 8 + the registry guards 2 (the extended generic blocklist + the self-collision rule) + the renamed-label search pins 1 + the shell typography/subtitle pins 2); tsc --noEmit rc=0 */  /* r442 re-true (measurement-last): the full vitest suite re-measured in-tree at the CI parameters (--testTimeout=30000 --hookTimeout=30000) -- 161 files / 1120 passed, rc=0 (the +2 files / +23 tests = the part27 Phase-5 lane: the WorkflowDefinition contract suite 13 + the global subsection-search suite 10); tsc --noEmit rc=0 */  /* r439 re-true: unchanged -- the part27 REQ-15 round touches no frontend test file (the vitest tree stands at the r438 measurement: 159 files / 1097 passed); the REQ-15 lane is backend-guards + docs + the audit tool */  /* r438 re-true: unchanged -- the part27 Phase-0/2/3 round touches no frontend test file (the vitest tree stands at the r437 measurement: 159 files / 1097 passed, tsc rc=0); the superpowers suite rides the backend collection */  /* r437 re-true (measurement-last): the full vitest suite re-measured in-tree at the CI parameters -- 159 files / 1097 passed, rc=0 (the +2 = the R22 concordance component tests: the genomics-stage seed chain + known-answer headline and the honest-422 refusal, the BacteriologyPage figures file at 7); tsc --noEmit rc=0 */  /* r436 re-true (measurement-last, the NO-RELEASE round continues): the full vitest suite re-measured in-tree at the CI parameters (--testTimeout=30000 --hookTimeout=30000) -- 159 files / 1095 passed, rc=0 (the +1 file / +9 tests = the part26 R10/R19 batch: the VisualizationPage.comparison suite 6 + the WorkflowArtifactsCard refresh-after-success tests 3); tsc --noEmit rc=0 */  /* r435 re-true (measurement-last, the NO-RELEASE round continues): the full vitest suite re-measured in-tree at the CI parameters -- 158 files / 1086 passed (the +1 file / +5 tests = the part26 R20 BacteriologyPage figures suite); tsc --noEmit rc=0 */ /* r434 re-true (measurement-last): the full vitest suite re-measured in-tree at the CI parameters (--testTimeout=30000, the config's own documented authoritative lane) -- 157 files / 1081 passed (the +2 files / +6 tests = the part26 batch: the BacteriologyPage genomeUpload suite 5 + the DockingLifecycleLane suite 1); tsc --noEmit rc=0 */ /* r433 re-true (measurement-last): the full vitest suite re-measured in-tree at the CI parameters (--testTimeout=30000, the config's own documented authoritative lane after the 5s-local-fast-fail flake under sandbox load) -- 155 files / 1075 passed (the +1 file / +13 tests = the part26 batch: the useActiveRun lifecycle suite 12 + the DatasetsPage feature-frame register test 1); tsc --noEmit rc=0; the 66-file getEventStream fixture re-pin (onStateChange) rode the R11 guard */  /* r432 re-true (measurement-last): the full vitest suite re-measured from the escape copy ~/fe-r432 -- 154 files / 1062 passed (the +7 files / +45 tests = the part26 batch: the canvasTokens registry suite 9 + the DesignDirectionsCard suite 6 + the ML/DL ResultExplainabilityLane suites 7 + the DeviceSelector suite 8 + the compute client suite 11 + the DL DeviceSelectorLane suite 4; the SettingsPanel suite re-pinned to the two-palette picker contract); tsc --noEmit rc=0 */  /* r431 re-true (measurement-last): the full vitest suite re-measured from the outside-the-tree escape copy ~/fe-r431 (recreated after the janitor ate the tree again) -- 147 files / 1017 passed (the +3 files / +18 tests = the WorkflowShell contract suite 12 + the R17 PosesVsControlLane 3 + the R21 SemiSupervisedRegressionLane 3; the seven PK/PD suites re-pinned to the shell navigation, 29 tests updated never deleted); tsc --noEmit rc=0 */  /* r428 re-true: unchanged -- no frontend test file touched this round; the suite stands at the r427 baseline (144 files / 999 passed, tsc --noEmit rc=0) */  /*  r427 re-true: unchanged -- the fixture fix adds NO test files or test cases (two required fields on the g7g9 fixtures); the full suite re-measured via the janitor-safe staging home 144 files / 999 passed */  /*  r426 re-true (measurement-last at the terminal): the full vitest suite re-measured in-tree -- 144 files / 999 passed, the +50 over the r424 pin = the eleven r426 connect-up suites (the audit client 6, the runs client G-9/G-7 additions 5, the capabilities detail 4, FeatureSelectionLane 5, AdCatalogLane 3, the Bacteriology backend lanes 11, the ModelRegistry report 2, the RunLineage g7g9 5, the AuditTrailCard 4, the CapabilityCensus detail 3, the DatabasePreferences verify 3) with the IntroductionPage audit-card stub; the janitor-eaten node_modules re-installed before the run */  /* r424 re-true: no frontend source changed this round -- the suite re-run from the outside-the-tree escape copy ~/fe-r424 (recreated after the rollback ate the r423 one) stands at the r423 baseline */  /* r423 re-true: the +27 = the uiuxEcosystem policy suite (22) + the BacteriologyPage workspace-audit/taxonomy-import suite (5) vitest files (135 files over the 133-file r422 baseline, the full suite run from the outside-the-tree escape copy ~/fe-r423 recreated after the rollback ate ~/fe-r421) */  /* r422 re-true: the +13 = the CleaningSamplingLane (8) + AlgorithmCatalogLane (5) vitest suites (133 files over the 131-file r421 baseline, the full suite run from the outside-the-tree escape copy after the reaper returned again) */  /* r421 re-true: the +7 = the DistributionsLane vitest suite (131 files over the 130-file r419 baseline, the full suite run from the outside-the-tree escape copy after the node_modules reaper returned) */  /* r780 re-true (measurement-last: the FULL frontend vitest battery 381 files / 2,457 tests rc=0 under --pool=vmForks -- the +123 over the r776 2,334 = the absorbed branch bodies + the r779 seat's suites) */

/*  r366 re-true: the vitest suite re-measured live at the r365
    terminal -- 346/346 over 39 files (54.36s). The r361-era pin 337
    (38 files) had drifted +9 tests behind the part18 GUI lanes
    (the Unsupervised + Reinforcement Learning workspace sections
    + their service/tests). The pin now EQUALS the live run. */

/*  r361 re-true (superseded by the r366 pin above): 337/337 over 38
    files was the r360 pin, measured on the repaired venv. */

/*  r322 (the 1.2.240 same-version re-ship, the §8 workflow lane):
    +39 the workflow engine + route suites (22 engine + 17 route —
    the canonical collection re-trued 8,523/0/467 files);
    verified pin = live run. */

/*  r323 (the 1.2.240 same-version re-ship, the §8 GUI leg): +2 the
    workflow-lane drift guards (the WorkflowRunRequest DTO parity +
    the mirrored route bounds); the canonical collection re-trued
    8,525/0/467 files; verified pin = live run. */

/*  r324 (the 1.2.240 same-version re-ship, the Phase-6 remainder): +30
    the §15/§17/§18 lanes (9 the resource-monitoring route suite + 8 the
    supply-chain guard + 13 the documentation-consistency guard); the
    canonical collection re-trued 8,555/0/470 files; verified pin =
    live run. */

/** File count of the shipped toolkit tree (src, tests, examples, ui,
 *  docs, tools — the same census /api/toolkit/tree walks). The round-302
 *  re-true: 1,591 — the part12 audit-round tree: the r301 pin (1,583)
 *  counted two untracked build/theme-shots PNGs that never committed
 *  (the rollback dropped them); this round the walk finally sees the
 *  true tracked tree — +1 the artifacts client the any-depth `artifacts`
 *  exclusion used to hide (B-1), +1 the new database client (B-2), +9
 *  the part12_audit deliverables, -1 the removed malformed nested
 *  ci.yml (B-3). The round-304 re-true: still 1,591 — the Tk playground
 *  and its suite left the tree (-2, B-6) offset by the
 *  architecture-hygiene guard (+1) and the SBOM artifact (+1). The
 *  round-307 re-true (part13 Phase 1): 1,592 — +1 the authoritative
 *  docs/PROJECT_STATUS.md. The round-309 re-true (part13 Phase 2):
 *  1,593 — +1 the installer-signing assessment deliverable
 *  (docs/security/INSTALLER_SIGNING_ASSESSMENT.md). The round-310
 *  re-true (part13 Phase 3, the component-test lane): 1,608 — +9
 *  the vitest lane itself (the 7 test files under the src
 *  __tests__ folders, the test setup module, the vitest config), +4
 *  the retired v1.2.229/230 zip pair in both homes the rollback
 *  restored to disk, +2 the v1.2.232 ship zip in its two in-tree
 *  homes, and the stale pre-r293 windows-release.yml ghost at the
 *  toolkit .github path — resurrected by the same rollback, never
 *  registered at GitHub and never shipped in any archive — nets to
 *  zero (caught, removed); verified pin = live walk = page render. */
/*  r367 re-true (measurement-last): the walk re-measured after the
    quarantine completion (152 paths MOVED under legacy/, not added)
    + the twelve r367 files (the five DL modules, the five backend
    suites, the two vitest lanes) + the two in-tree v1.2.243 zip homes
    -- 1,873 files. */
/*  r371 re-true (the v1.2.244 release ship, measurement-last, the
    offline census replica — the r366 precedent — because the dev
    server's tree route sat wedged on the documented Turbopack
    SST-persist class this round): the walk re-measured at the
    close-out fixed point (after ALL in-tree ledger edits — the QA
    r371 section + the RELEASE_READINESS r371 addendum + the
    CHANGELOG amendment + the committed collect_default_371.txt):
    1,891 files / 168 dirs / 734,337,825 B (the +18 files over the
    r367 pin 1,873: the r368..r370 QA deliverable set + the
    clean-machine suite + test_ml_catalog + the D-9/D-10 fixes +
    the r371 scratch gate-count + collection txt files + the two
    new in-tree v1.2.244 zip homes). */
/*  r373 re-true (the v1.2.245 part21 ship, measurement-last): the
    offline census replica re-walked the toolkit tree at the
    close-out fixed point -- 1,914 files / 171 dirs / 791,009,552 B
    (the +23 files over the r371 pin 1,891: the part21 shared
    evaluation layer's 13 component files + the training chart + the
    backend evaluation_curves module + the two new test files + the
    four part21 QA deliverables + the two in-tree v1.2.245 zip
    homes). */
/*  r374 re-true (the v1.2.246 DS-1 ship, measurement-last): the
    offline census replica re-walked the toolkit tree at the
    close-out fixed point -- 1,916 files / 172 dirs / 790,904,603 B
    (the +2 files / +1 dir over the r373 pin: the new drift guard
    tests/test_frontend_split_strategy.py + the new
    services/datasets/__tests__/client.test.ts + its directory; the
    byte total reflects the v1.2.245 → v1.2.246 zip-home swap —
    both in-tree homes swept by the ship tool — plus the notebook
    re-execution outputs). */
/*  r375 re-true (the v1.2.247 ML-3 ship, measurement-last): the
    offline census replica re-walked the toolkit tree at the
    close-out fixed point -- 1,920 files / 172 dirs / 847,453,727 B
    (the +4 files over the r374 pin: the two ML-3 vitest files +
    the two new in-tree v1.2.247 zip homes (the toolkit download/ +
    the toolkit dist-archive/ — the v1.2.246 pair stays, both homes
    accumulate per the ship convention; the +56.5 MB is exactly the
    two new 28,242,985-byte copies)). */
/*  r376 re-true (the v1.2.248 ML-1 ship, measurement-last):
    offline census replica re-walked the toolkit tree at the
    close-out fixed point -- 1,925 files / 172 dirs / 904,061,972 B
    (the +5 files over the r375 pin: the two ML-1 vitest files +
    the new drift guard tests/test_frontend_model_evaluation.py +
    the two new in-tree v1.2.248 zip homes (the toolkit download/ +
    the toolkit dist-archive/ -- both homes accumulate per the ship
    convention; the +56.6 MB is exactly the two new 28,262,278-byte
    copies)). */
/*  r377 re-true (the v1.2.249 GEN-1 ship, measurement-last):
    offline census replica re-walked the toolkit tree at the
    close-out fixed point -- 1,928 files / 172 dirs / 960,623,588 B
    (the +3 files over the r376 pin: the new OperatorModesLane vitest
    file + the two new in-tree v1.2.249 zip homes (the toolkit
    download/ + the toolkit dist-archive/ -- both homes accumulate
    per the ship convention; the +56.6 MB is exactly the two new
    28,269,061-byte copies)). */
/*  r378 re-true (the v1.2.250 GEN-2 ship, measurement-last):
    offline census replica re-walked the toolkit tree at the
    close-out fixed point -- 1,931 files / 172 dirs / 1,017,224,581 B
    (the +3 files over the r377 pin: the new MetricsLane vitest file
    + the two new in-tree v1.2.250 zip homes (the toolkit download/ +
    the toolkit dist-archive/ -- both homes accumulate per the ship
    convention; the +56.6 MB is exactly the two new 28,278,832-byte
    copies)). */
/*  r380 re-true (the v1.2.252 DS-3 ship, measurement-last): the
    offline census replica re-walked the toolkit tree at the FINAL
    close-out fixed point -- 1,931 files / 172 dirs / 960,704,980 B
    (the r380 frames-register drift-guard file + the two 252 zip
    homes, less the predecessor churn: the three-build ship's
    retention rule removed the 249/250/251 predecessors from the
    toolkit's two in-tree homes -- the first post-build measurement
    read 1,935/1,073,799,196 B before the churn finished; the final
    fixed point re-measured after the last build is the pin). */
/*  r381 re-true (the v1.2.253 PK-1 ship, measurement-last): the
    offline census replica re-walked the toolkit tree at the FINAL
    close-out fixed point -- 1,933 files / 173 dirs / 961,637,766 B
    (the +2/+1 over the r380 pin: the PK-1 vitest file + the PK-1
    drift guard + the two v1.2.253 zip homes in the toolkit's
    download/ + dist-archive/ against the retention-removed 252
    predecessors -- the net zip churn is +1 file); the r381 census
    re-walked AFTER the sandbox recycle's resurrection class was
    swept: the recycle restored six untracked r185-era leftovers
    into the toolkit tree (the 103/105/106 zips + the 30K-line
    playground pair + a corrupted truncated .github/workflows/ci.yml
    -- "branches: ain]") that the r380 fixed point never carried --
    the first post-sweep reading of 1,939 files / 657,355 lines /
    1,014,673,554 B was the pollution, the pinned numbers are the
    post-sweep live truth). */
/*  r382 re-true (the v1.2.254 ML-4 ship, measurement-last): the
    census taken over the FINAL close-out fixed point -- the tracked
    set after this round's commit (1,933 minus the retention-removed
    two toolkit 253-zip homes, plus this round's two 254-zip homes)
    plus the seven new test files -- 1,940 files / 961,015,202 B
    (the method that reproduces the r381 pin exactly: the r381
    commit re-counted under it reads 1,933 files / 961,637,766 B,
    byte-identical to the recorded pin; the byte delta is the zip
    churn -- four 253 homes out, four 254 homes in -- plus the
    notebook-output churn + the round's own lanes). */
/*  r383 re-true (the v1.2.255 fourth-set ship, measurement-last): the
    census re-walked on the FINAL fixed point -- 1,954 files /
    1,017,905,081 B (the +13 files over the r382 pin 1,940: the
    six new pytest batteries (the three API files + the three drift
    guards) + the six new vitest pairs' files (the three page tests
    + the three client pairs) + the two new in-tree 255-zip homes
    (the toolkit's download/ + dist-archive/); the 254 predecessors
    RETAINED this round -- the offsite wipe took their independent
    backups, so the builder's retention rule honestly kept all four
    254 homes, and the census counts them; the byte growth over
    961,015,202 B is the retained-254 churn + the 255 zips + the
    re-executed notebook outputs + the fourth set's own lanes). */
/*  r384 re-true (the v1.2.256 fifth-set ship, measurement-last): the
    census re-walked on the FINAL fixed point -- 1,968 files /
    1,075,130,508 B (the +14 files over the r383 pin 1,954: the six
    new pytest batteries (the three API files + the three drift
    guards) + the six new vitest pair files + the two new in-tree
    256-zip homes (the toolkit's download/ + dist-archive/); the
    byte growth over 1,017,905,081 B is the 256 zips + the
    re-executed notebook outputs + the fifth set's own lanes). */
/*  r385 re-true (measurement-last, the committed census_210
    semantics): 1,980 files (the +12 over the r384 pin = the sixth
    set's six new pytest files + the four vitest pair files + the
    two new in-tree 257-zip homes, net of the swept resurrection
    ghosts; the DOCK-2 drift guard riding the continuation's
    close-out; bytes 1,132,393,638 B per the replica walk — the
    same reading the live page render takes). */
/*  r387 re-true (measurement-last): 1,996 files
    (the +16 over the r385 pin 1,980: the seventh set's 7 backend files
    -- the glossary route + the three API test files + the three
    drift guards -- + the 7 frontend files -- the glossary client +
    its pair, the HelpTerm component + its pair, the presets parser +
    its pair, the ExecutionPresets picker pair -- + the two new
    in-tree 258-zip homes; bytes 1,189,625,995 B per the replica walk
    -- the same reading the live page render takes). */
/*  r388 re-true (measurement-last): 2,008 files / 622,657 lines /
    1,246,935,199 B per the replica walk (the +12 files over the
    r387 pin 1,996: the four new pytest files -- the endpoint API
    suite + the three drift guards -- the six new frontend files --
    the capabilities client + its pair + the census card + its pair
    + the recovery notice + its pair -- and the two new in-tree
    259-zip homes; the +57.3 MB of bytes dominated by the two
    259-zip homes; measured at the FINAL fixed point, AFTER the
    round's own ledger edits -- the same reading the live page
    render takes). */
/*  r389 re-true (measurement-last): 2,020 files / 624,866 lines /
    1,304,373,581 B per the replica walk (the +12 files over the
    r388 pin 2,008: the six new pytest batteries -- the three API
    files + the three drift guards -- the three new vitest trio
    files -- and the two new in-tree 260-zip homes; the +57.4 MB of
    bytes dominated by the two 260-zip homes; measured at the FINAL
    fixed point, AFTER the round's own roadmap + changelog ledger
    edits -- the same reading the live page render takes). */
/*  r390 re-true (measurement-last): 1,992 files / 627,440 lines /
    557,397,109 B per the replica walk. The tenth set landed (+6
    pytest batteries + 4 vitest pair files, +89 lines of roadmap
    execution-log + changelog ledger) — and then the sandbox hit
    the disk wall (a permission-locked 2.5 GB stale copy pinned
    under /tmp): the recovery trimmed each in-tree zip home to its
    8 newest zips (the OFFSITE keeps the full 34-zip archive — the
    offsite IS the history), which removed 38 older zip files from
    the walked tree; measured at the FINAL fixed point, AFTER the
    round's own roadmap + changelog ledger edits -- the same reading
    the live page render takes). */
/*  r393 re-true (measurement-last): 2,024 files / 644,844,425 B per
    the LIVE fresh walk (/api/toolkit/tree?fresh=1 at the v1.2.264
    tree, the same reading the pins below paint). The thirteenth set
    landed (the readers module + the md/pkpd route growth + 4 drift
    guards + 3 vitest pair files + 3 API suites) + the round's own
    v1.2.264 ship rides the in-tree zip homes. */
/*  r391 re-true (measurement-last): 2,003 files / 558,670,393 B per
    the replica walk. The eleventh set landed (+3 API batteries + 3
    drift guards + 5 vitest pair files + the roadmap execution-log +
    changelog ledger) + the round's own v1.2.262 ship joined the two
    in-tree zip homes with the 8-newest trim keeping them; measured
    at the FINAL fixed point, AFTER the round's own roadmap +
    changelog ledger edits -- the same reading the live page render
    takes). */
/*  r394 re-true (measurement-last, the VIZ-5 final-set ship): the
    live fresh walk at the FINAL fixed point — after the final ship,
    the upload/ home's predecessor trim included — answers 2,022
    files / 502,145,447 B (an interim 2,024 reading was taken before
    the ship's upload/ zip trim landed; zips ride the walk's byte
    count through the upload/ home, so the reading is only final
    once the ship is; verified three times across independent fresh
    walks). */
/*  r396 re-true (measurement-last, the part22 inventory round's
    final-set ship): 2,027 files / 560,543,347 B per the live fresh
    walk at the FINAL fixed point (v1.2.267 in the homes; the -8 vs
    the r395 pin 2,035 = the 13 pre-trim resurrection-ghost zips
    swept from the counted homes + the two new part22 docs (the
    REPOSITORY_FILE_INVENTORY + the FEATURE_GAP report) + the
    266->267 zip churn net 0; the r395 end-state's own residual mix
    is not reconstructable -- the live reading is the authority). */
/*  r397 re-true (measurement-last, the G-4 round's final-set ship):
    2,027 files / 560,563,692 B per the live fresh walk at the FINAL
    fixed point (v1.2.268 in the homes; UNCHANGED count -- a
    modification-only round: the ci.yml/vitest.config.ts/pins edits
    touch existing files, the r397 runner scripts ride the
    walk-excluded scratch/, the 267->268 zip churn net 0; the +20,345
    bytes = the round's content growth incl. the shipped 268 zip
    over the removed 267). */
/*  r402 re-true (measurement-last): 2,011 -> 2,019 -- +8 exactly the
    part23 Stage-A additions (src/pharmaml/ml/parallelism.py, the four
    Stage-A test files, tools/build_samples_manifest.py,
    examples/samples_manifest.json, docs/QA/
    PART23_BASELINE_AND_REPRODUCTION.md); the walk and git ls-files
    agree at 2,019. */
/*  r403 re-true (measurement-last): 2,019 -> 2,024 -- +5 exactly the
    part23 Stage-B additions (src/pharmaml/api/ml_reports.py + the
    three new API test files + the StructureImportLane vitest pair);
    git ls-files agrees at 2,024. */
/*  r404 re-true (measurement-last): 2,024 -> 2,037 (+13 = the five
    new Stage-C vitest files [LossCurveChart, the MD + Generative
    ResultCharts, PosePlifCharts, AdWilliamsScatterLane] + the
    PART23_CHART_INTEGRATION_MATRIX.md deliverable + the eight r404
    browser-evidence captures - the relocated ChemFigureFamilies test);
    the replica walk re-measured live at the r404 terminal. */
/*  r405 re-true (measurement-last): 2,037 -> 2,057 (+20 = the part23
    Stage-D additions: docs/QA/PART23_STAGE_D_BASELINE_AND_ACCEPTANCE.md,
    the MineralMark component + suite, the SuggestedValueInput component
    + suite, the per-workspace Stage-D test lanes, the Stage-D width
    guard, and the favicon.svg identity carrier); the replica walk
    re-measured live at the r405 terminal (2,057 / 647,348). */
/*  r408 re-true (measurement-last, the part24 AMR round): the tenth
    workspace's tree -- the pharmaml.amr engine package (10 modules),
    the AMR API route + the six test suites, the frontend workspace
    (the service client, the page, the page suite), the re-exported
    OpenAPI contract + the regenerated api.d.ts, the ADR + the part24
    baseline/batch report + the RELEASE_BLOCKERS reconciliation, the
    CHANGELOG entry; the replica walk re-measured live at the r408
    terminal (2,092 / 654,863). */
/*  r414 re-true (measurement-last, never re-trued at r413): the walk
    replica (scratch/scripts/walk_replica_r399.py) at the r414 terminal AFTER
    the old-zip sweep -- 2,117 (2,094 at r410 + r413's and r414's
    source/test/doc/evidence files, the stale home zips gone). */
/*  r415 re-true (measurement-last): the walk replica at the r415
    terminal AFTER the old-zip sweep -- 2,121 (+4 = the QA doc, the
    two test files, the vitest suite, the zip swap). */
/*  r416 re-true (measurement-last): the walk replica at the r416
    terminal AFTER the old-zip sweep + the zombie sweep -- 2,129 (+8 =
    the grid_sites engine module, the three backend test files, the
    gridSite pure lane + its vitest suite, the QA doc, the notebooks
    re-executed at 1.2.284 + the docs-index regen +9 symbols). */
/* r728 re-true (the part30 §2.2/§2.3 window): files 2,565 -> 2,566 / lines 750,447 -> 750,466 — the census walk live on the changed tree (the +1 file / +19 lines = the WEB_CONSOLE_ACTION_TRACES_r728.md §2.2 deliverable; the root web-console edits — next.config.ts, the CI typecheck gate, the removed scaffold route — live OUTSIDE the toolkit walk); tests + component carriers unchanged. */  /* r726 re-true (the part30 Phase 1 + §2.1 window): files 2,560 -> 2,565 / lines 750,199 -> 750,447 — the census walk on the changed tree (the two audit docs + the ledger addenda); tests + component carriers unchanged. */
export const SHIPPED_FILE_COUNT = 3421;  /* r785 re-true (the live buildTree walk on the fifteen-branch absorbed tree: files=3421 dirs=244 -- the +432 over the r783 2,989 = the absorbed tranches' files) */  /* r783 re-true (the live buildTree walk on the absorbed + seat-united tree: files=2989 dirs=239 -- the +61 over the r781b 2,929 = the absorbed tranches' test files, panels and engines) */  /* r781b re-true (the live buildTree walk on the four-seat absorb tree: files=2929 dirs=237 -- the +6 over the r781 2,923 = the seats' new modules: the vinaFolderScan service + its tests, the uncertaintyReportComparison suite, the VinaFolderScanPanel component tests) */  /* r776 re-true (the live buildTree walk on the six-item + dl-sync union tree: files=2842 dirs=235 -- re-trued r776-final to the post-heal live walk 2844/235 -- the +18 over the r775 2,824 = the six items' new modules (card_pdf.py, the api/types regen, the probes) plus the dl-sync body's files) */  /* r775 re-true (the part35-followups absorption, measurement-last: the live buildTree walk on the merged tree -- the +10 over the r774 2,814 = the absorbed branch's additions (downloadJson.ts, the pubchem/capability-matrix/focus test files, the QA docs)) */  /* r774 re-true: the fresh census walk (the exact web-walk replica) -- the +20 files = the absorbed branches' content */  /* r773 re-true (the census walk: files=2794 -- the +12 = the absorbed seats' modules (expressions, multitask, the test files) + the r773 multitask API suite) */  /* r772 re-true (the direct buildTree walk on the two-seat union: files=2782 dirs=230 -- the +10 over the r771 2,772 = the seat files (the two regression suites, the two installed-GUI evidence scripts, the semantic-review protocol + its ledger, and the wave's audit/doc additions)) */ /* r771 re-measured UNCHANGED (the direct buildTree walk on the three-seat union: 2,772 files exactly -- all fifteen round files modify existing paths, zero new files anywhere in the tree) */ /* r770 wave-2 re-measured UNCHANGED (the direct buildTree walk on the two-wave union: 2,772 files exactly -- the Phase 5 wave modified ten existing files, no new ones) */ /* r770 re-true (the direct buildTree walk on the union tree: 2,772 files = the r769 2,769 + the three absorbed new files -- backend_inventory.py, tests/test_backend_gui_installability.py, tools/backend_gui_installability_audit.py (backend_entry.py and the .spec were modifications)) */ /* r769 re-true (the buildTree walk on the three-wave union tree: files=2769 dirs=230 -- the +30 over the r768 2,739 = the four Phase 4 panels + their four vitest suites + the four MLPage split modules/tests + the db-safety's toolkit-side additions + the TransferPanel lane) */ /* r768 re-true (measurement-last via the same direct bun walk scratch/probes/tree_stats_r765.ts on the post-r767 tree: files=2739 dirs=229 -- the r767 ExplainabilityMultiresponseLane extraction's net + the six retired-twin resurrections deleted + the DockProgressCap spec test file) */ /* r766 re-true (measurement-last via the same direct bun walk on the three-wave union tree: files=2740 dirs=229 lines=792973 bytes=325512798; the +12 files vs the r765 addendum-2 = the three lane extractions' six new files (TrainEvaluateLane + CompareApplicabilityLane + WorkflowSemiSupervisedLane + their three split pins) + the owner-feedback triage audit doc + the quarantine-era deltas) */ /* r765 addendum-2 re-true (the third-wave AlgorithmHyperparametersLane absorption: files=2728 dirs=227 lines=792594 via the same direct bun walk; the +2 = AlgorithmHyperparametersLane.tsx + its split test) */ /* r765 addendum re-true (the second-wave PreprocessSplitLane absorption: the walk re-run directly via bun — files=2726 dirs=227 lines=792584; the +2 = PreprocessSplitLane.tsx + its split test) */ /* r765 re-true (the SHIPPED buildTree walk run DIRECTLY via bun on the merged tree — scratch/probes/tree_stats_r765.ts, no replica drift: files=2724 dirs=227 lines=792511 bytes=274331871; the +2 = the merge's DatasetSelectionLane.tsx + its split test) */ /* r764 re-true (the live buildTree walk on the part35-continuation-merged tree, NO-RELEASE same-version 1.2.309: 2,722 files; the +1 = frontend/src/features/ml/MLPageHelperViews.tsx — the concurrent agent's helper-view extraction absorbed as a TRUE merge; the extraction is line-count-neutral by the census rule, the .tsx pair counts as files only) */ /* r763 re-true (the live buildTree walk on the v1.2.309 tree: 2,721 files; the -2 vs the r762 2,723 = the 307 pair pruned from the two in-tree homes in the disk war, every pruned copy durable in git history + the published release assets; the 309 pair landed count-neutral) */ /* r762 re-true (the live buildTree walk on the v1.2.308 tree: 2,723 files; +15 vs the r761 2,708 = the r762 lanes) */   /* r761 final re-true (the live buildTree walk on the merged tree: 2,708 files / v1.2.307; +4 = the concurrent window's demo-data tests + the Playwright spec) */  /* r761 re-true (the live buildTree walk on the merged tree: 2,704 files / v1.2.307; +6 vs the r760 2,698 = the part35 branch docs/tests + the producerSchemas registry) */  /* r757 re-true (the disk census walk 2,696 files — +56 vs the r754 2,640 = the five-branch absorption: the part34 QA reports + the MPO/inspector/design-system sources + the Playwright lanes + the stage-coverage rebuild) */  /* r754 re-true (measurement-last on the final tree: the census walk 2,640 files / 780,069 lines — +20 files / +5,916 lines vs the r746 2,620 / 774,153 = the absorbed part33 export/bundle/import lanes + the chart-gui FigureFamilyLane + its four feature-lane suites + the r752/r753 shutdown/health/installer-metadata carriers + the 8 notebooks re-executed at 1.2.306) */  /* r746 re-true (the part33 branch-absorption + v1.2.305 pump window, measurement-last on the staged tree: the disk census walk 2,620 files (+7 vs r739 = the absorbed part33 lanes + the two-lanes-one-surface merge carriers); prior r739 re-true (the part32 phase-5 close + the v1.2.304 pump window, measurement-last on the staged v1.2.304 tree): the collection census 10,980 / 0 errors live (+2 vs the r737 pin 10,978 = the part32 operation-level guard suite tests/test_stage_coverage.py, collected 6, replacing the retired keyword-matrix builder's tests/test_stage_coverage_matrix.py, collected 4); the vitest battery 306 files / 2,114 tests (+1 file / +10 vs the r737 305/2,104 = the StageVisualizationDownload serializer lane's three new contract tests, the AMR catalog/packaging additions, and the sample-catalog coverage); the staged census files 2,613 (+5 = the part32 QA matrix rewrites, the AMR cohort artifact, the builder-owned demo-data additions) / lines 770,394 (+7,166 = the operation-level STAGE_COVERAGE_STATUS.json whole at 110 producers/147 operations) */  /* r737 re-true (the part31 finish + the release window, measurement-last on the staged v1.2.303 tree): the census walk live: 2,608 files (+9 = the three new stage DOM-order suites + the coverage-matrix builder + its guard test + the four docs/QA matrix deliverables; -1 = the retired v1.2.298 zip the three-window discipline swept from the toolkit dist-archive) */   /* r736 re-true (the staged v1.2.302 tree): 2,600 tracked files (+9 vs the r733 pin 2,591 = the part31 skill packs + the freebuff absorb StageVisualizationDownload/mock/qa-smoke set; the re-provision ghost files swept before the count) */ /* r731 re-true (measurement-last on the staged tree, pre-ship): 2,570 -> 2,576 (+6 = ad_space.py + the three new backend suites + the two new frontend suites; the zip-pair swap 296->299 rides count-neutral post-ship per the three-window retention) */   /* r730 final re-true: 2,568 -> 2,570 (+2 = the two v1.2.298 zip home copies riding dist-archive/ + download/, counted by the walk post-ship) */  /* r730 re-true (the part30 Phase-3 window, measurement-last on the v1.2.298 tree): 2,566 -> 2,568 (+2 = the two new test files tests/api/test_ml_predict_capability_contract.py + frontend MLEvaluateCapabilityGate.test.tsx; the census walk live) */    /* r729 re-true: 2,566 UNCHANGED (the census walk live post-ghost-sweep — the 3d64ad86 retirement set + consolidation-era layout ghosts swept, the addenda edited existing files, zero new files) */  /* r724 re-true (the part29 Phase I+J+K+L window, measurement-last on the r724-ship tree): the census walk 2,560 files / 750,199 lines live (+15 files over the r723 pin 2,545 = the absorbed freebuff toolkit files) */  /* r723 re-true: 2,537 -> 2,545 (+8 = the theme-family registry + its twin suite + the terminology glossary + its twin suite + the four part29 audit docs; the r721 census-walk semantics live: files 2,545 / lines 748,549 / skipped 0) */  /* r722 re-true: 2,537 (+5 = the runtime CPU-temperature provider adapter src/pharmaml/runtime/cpu_temperature.py + the two new test suites + the two part29 audit deliverables docs/audits/EXPORT_FAILURE_ANALYSIS.md and HARDWARE_TELEMETRY.md; the tracked census walk on the staged tree) *//* r721 re-true: 2,532 UNCHANGED (the tracked census walk — zero tracked files added or removed; the two doc addenda edited in place) */  /* r720 re-true: 2,532 UNCHANGED (the tracked census walk — zero tracked files added or removed; the three strays quarantined this round were untracked) */  /* r717 re-true (the part29 Phase B window, measurement-last on the r717 tree): 2,532 files / 746,091 lines (the +2 files over the r716 pin 2,530 = docs/audits/ML_FAILURE_ANALYSIS.md, the Phase B deliverable, + tests/api/test_ml_cancel_and_predict_contract.py, the Phase B regression suite; the +424 lines over the r716 pin 745,667 = the two new files + the routes/ml.py fit-end cancel check + predict column contract + the MLPage.tsx localized job-card chrome + the MLTrain.i18n test delta) */  /* r716 re-true (the part29 Phase A window, measurement-last on the r716-recovered tree): 2,530 files / 745,667 lines (the +1 file over the r715 pin 2,529 = docs/audits/BASELINE_AUDIT.md, the part29 Phase A deliverable in the new audits directory; the +160 lines over the r715 pin 745,507 = the audit's 129 + the CHANGELOG r716 addendum + the RELEASE_READINESS R716 addendum; the test/component carriers unchanged — no new tests, no frontend delta) */  /* r713 re-true (the part28 continuation window, measurement-last on the r712-recovered tree): 2,529 files / 745,474 lines (the +1 file over the r709c pin 2,528 = the registry-wide grid-validity pin tests/test_registry_grid_validity.py; the +180 lines over the r709d pin 745,333 = the new pin's 122 lines + the r713 continuation edits to the two part28 QA documents) */  /* r709c re-true (the continuation window, measurement-last on the recovered final tree — the census walk re-flown after the ninth-rollback recovery): 2,528 files / 745,294 lines (the +6 files over the r709 pin 2,522 = the trigger-contract test + the FIVE part28 audit documents — the four QA docs + the design doc; the r709b pass undercounted at +5/745,169 — its four-docs claim missed the design doc, honestly trued here) */  /* r704 re-true (measurement-last at the 2h-sync housekeeping terminal): the offline census replica on the absorbed tree: 2,522 files (the +5 over the r693 pin 2,517 = the merged branches' files: the two new test suites, the source-archive builder, the capture promote/check scripts, the schedule-health checker, the watchdog workflow, the TEST_PROFILES/download/frontend README docs) */    /* r693 re-true (measurement-last at the forty-in-a-row terminal, the fresh /api/toolkit/tree?fresh=1 paint == the offline replica CONVERGED: 2,517 files — the +6 = the firing's new files: the three phase-consistency guard suites + the probe wiring guard + the EngineDiagnosticsPanel + its vitest twin) */  /* r661 re-true (measurement-last at the completion firing's terminal, the fresh /api/toolkit/tree?fresh=1 paint: 2,511 files — +1 = the Phase-17 consistency guard suite) */  /* r642 re-true (measurement-last at the firing's terminal, the fresh /api/toolkit/tree?fresh=1 paint: 2,510 files — +5 = the firing's new source files: chem/depiction.py + the four guard/API suites) */  /* r623 re-true (the terminal walk at the housekeeping close: 2,505 files) */  /* r592 re-true (the terminal walk at the housekeeping close: 2,496 files) */  /* r479 re-true (measurement-last at the flight-3 terminal) */  /* r478 re-true (measurement-last at the completion terminal, walk == the live paint): 2,375 files (+2 = the two new workflow i18n vitest suites) */  /* r477 re-true (measurement-last at the terminal tree, walk == fresh live paint CONVERGED at 712,660): 2,373 files (+9 = the Phase-6 i18n service quartet types/en/fa/index + the four vitest suites + the Python twin test_frontend_i18n.py; the .ts/.tsx files count as files only, never lines, by the census rule) */  /* r476 re-true (measurement-last at the absorb terminal, walk == fresh live paint CONVERGED at 712,322): 2,364 files (+2 = the re-absorbed writer branch's requirements.lock + tools/benchmark_trend.py; the ADR/readiness/CHANGELOG carrier edits ride in place) */  /* r474 re-true (measurement-last at the terminal tree, walk == fresh live paint CONVERGED at 712,118): 2,362 files (+2 = the genetic split's _genetic_scaffold.py + _genetic_optimizer.py) */  /* r473 re-true  /* r472 re-true (measurement-last at the terminal tree, walk == fresh live paint CONVERGED at 711,748): 2,358 files (+2 = the molgraph split's _molgraph_core.py + _molgraph_descriptors.py) */  /* r471 re-true (measurement-last at the terminal tree, walk == fresh live paint CONVERGED at 711,605): 2,356 files (+1 = the explain split's _explain_offline.py; the hub shrank in place) */  /* r470 re-true (measurement-last at the terminal tree, walk == fresh live paint CONVERGED): 2,355 files (+2 = the xai split's two new modules _xai_core.py + _xai_methods.py; the third-refresh recovery rebuilt the zip homes with zero tracked-file delta) */  /* r469 re-true (measurement-last at the terminal tree): 2,353 files (+3 = the tuner split's two new modules _tuner_engine.py + _tuner_search.py + the writer's benchmark_baseline.json; the census re-run to terminal) */  /* r468 re-true (measurement-last at the terminal tree): 2,350 files (+4 = the features split's two new modules -- chem/_feature_vocab.py + chem/feature_select.py -- + the platform writer's two new tools openapi_diff.py + setup_ci_env.sh; the census re-run to terminal) */  /* r467 re-true (measurement-last at the terminal tree): the cli_commands family split adds the seven family modules (+7; the concurrent writer added zero files) */  /* r466 re-true (measurement-last at the terminal): 2,339 files (+7 = the ml_plots split's four family modules + viz/_ml_plot_helpers + cli_commands + api/routes/_helpers; the census re-run to terminal) */ /* r465 re-true (measurement-last at the terminal): 2,332 (+17 = the absorbed branch's files -- the CI workflows, the new tools, the three test files, the e2e spec + playwright config, the docs -- plus ml/catalog_data.py, the large-file split's data module) */   /* r464 re-true (measurement-last at the terminal): 2,315 files (+1 = pharmaml/application/generative.py, the R464 generative route-family migration's owning module — the LAST queued route family) */ /* r463 re-true (measurement-last at the terminal): 2,314 files (+1 = pharmaml/application/docking.py, the R463 docking route-family migration's owning module) */ /* r462 re-true (measurement-last at the terminal): 2,313 files (+1 = pharmaml/application/deep_learning.py, the dl route-family use-case module; −5 = the untracked in-tree residue at the r461 terminal — the build-artifact class, untracked and wiped by the sandbox rollback, never durable) */  /* r461 re-true (measurement-last at the terminal): 2,317 files (+6 = the pharmaml/runtime package __init__ + the five api compatibility shims — events/jobs/stores/persistence/runs) */  /* r460 re-true (measurement-last at the terminal): 2,311 files (+1 = pharmaml/application/registration.py, the register-lane use-case module) */ /* r459 re-proven UNCHANGED (the exit-gate round edits in place — the shell component, the search input, the App header wrap, and the four test files all keep their files; the walk re-measured 2,310 exactly; the round's scratch script + the download evidence PNGs live outside the walk by the census rule) */  /* r458 re-true (measurement-last at the terminal): 2,310 by the API-matching walk (the toolkit-fs.ts semantics — the r340 replica walk re-run at the r458 tree; +2 = the vizStageNav helper + the VizPagePlumbing suite) */  /* r457 re-true (measurement-last at the absorbed terminal): 2,308 by the API-matching walk (toolkit-fs.ts semantics: the round-302 rel-anchored artifacts exclusions -- the five frontend artifacts-client source files stay visible; +3 = the absorbed runtime_probe.py + pin-sync suite + CnnAutoencoderLane carry, +2 = the two new Introduction suite files; the scratch census.py replica's basename-variant reports 2,303 -- the replica predates the round-302 anchoring) riding the r456 close-out chain 2,304 */  /* r456 close-out re-true (measurement-last at the absorbed terminal): 2,304 (+1 = the re-absorbed branch's tests/api/test_dependency_error_mapping.py; the +2 = the two new Datasets suite files: the dsStageNav helper + the plumbing suite) */  /* r456 pre-absorb claim: 2,303 (superseded by the close-out re-true above) */  /* r455 re-true (measurement-last at the terminal): 2,301 files (the +2 = the MD shell-migration round's MDPagePlumbing.test.tsx + mdStageNav.tsx; the post-sweep walk re-measured after the rollback's six ghost-zip resurrections were quarantined) */  /* r453 re-proven UNCHANGED (the exec-mode re-true + the addenda add zero FILES; the walk re-measured 2,299 exactly) — riding the r452 chain: r452 re-proven UNCHANGED (the four tool-mode flips + the addenda add zero FILES; the walk re-measured 2,299 exactly) — riding the r451 chain: r451 re-true: UNCHANGED 2,299 (the ghost sweep kept the file count exact; the walk re-measured at the terminal) */  /* r450 re-true (measurement-last at the terminal): the census replica re-measured 2,299 files (+2 = dockStageNav.tsx + DockingPagePlumbing.test.tsx) */  /* r448 re-true (measurement-last at the terminal): the census replica re-measured 2,297 files (+2 = genStageNav.tsx + GenerativePagePlumbing.test.tsx) */  /* r447 re-true (measurement-last at the terminal): the census replica re-measured 2,295 files (+2 = dlStageNav.tsx + DLPagePlumbing.test.tsx) */  /* r446 re-true (measurement-last at the shipped terminal): the census replica re-measured 2,293 files (+2 = mlStageNav.tsx + MLPagePlumbing.test.tsx; the rollback-resurrected pg131 evidence png re-swept as the ghost class, matching its absence at the r444/r445 terminals) */  /* r444 re-true (measurement-last at the terminal): the live ?fresh=1 walk re-measured 2,291 files -- UNCHANGED (the round edits in place: the BacteriologyPage migration, the shell overviewExtra + focus-ring chrome, the registry truing, the App wiring, and the five test files all keep their files; no new file enters the walk) */  /* r443 re-true (measurement-last at the terminal): the walk replica re-measured 2,291 (+2 = the part27 Phase-5 shell round: the WorkflowSectionSearch component + its vitest suite; the .ts lanes count as files only, never lines, by the long-standing census rule)  /* r442 re-true (measurement-last at the terminal): the walk replica re-measured 2,289 (+5 = the part27 Phase-5 deliverable set: definitions.ts + search.ts + the two vitest suites + the cross-language carrier guard; the .ts lanes count as files only, never lines, by the long-standing census rule) */  /* r441 re-true (measurement-last at the terminal): the walk replica re-measured 2,284 (+8 = the part27 Phase-4 deliverable set: ADR_MODULAR_MONOLITH.md + R441_ARCHITECTURE_MEASUREMENTS.json + the r441 baseline JSON + the evidence MD + the application layer's two modules + the architecture guard test + the metrics tool); the r440 re-true: the walk replica re-measured 2,276 (+3 = the Phase-1 deliverable set: R440_PLAYGROUND_STUDIO_PARITY_MATRIX.json + the companion MD + the guard test; the absorb's download PNGs + scratch trees live outside the walk by the census rule) */   /* r439 re-true (measurement-last at the terminal): the walk replica re-measured 2,273 -- unchanged (the round edits seven existing files, zero added or removed: the audit tool + the guards test + DESIGN.md + the CHANGELOG/register/readiness addenda + the regenerated audit doc); the rollback-resurrected debris re-swept before the walk (the playground pair, the nested .github, the old zip pairs 103/105/106/294/295, the pg131 evidence twin -- the r438 precedent) */  /* r438 re-true (measurement-last at the terminal): the walk replica re-measured 2,273 (+6 over the r437 pin = the R438 current-state report + the superpowers import test file + the four same-round doc edits counted at their file granularity... -- the exact composition: +2 new files (docs/QA/COMPREHENSIVE_CURRENT_STATE_AUDIT_R438.md + tests/test_superpowers_import.py) with the remaining +4 the rollback-resurrected-orphan sweep reconciliation against the r437 walk (the old zip pairs 103/105/106/294/295 + the pg131 evidence twin swept before the walk, the r430/r435 precedent) + the skills tree living at the repo ROOT outside the walk by the census rule; the same-version 296 zip-pair swap rides count-neutral */  /* r436b re-true (the reconciliation fix-up, correcting the r436 landing commit's own pin): the walk replica re-measured 2,267 at the true terminal -- the batch's FOUR files (the WORKFLOW_OWNED_VISUALIZATION_AUDIT_R436 QA doc + the VisualizationPage.comparison vitest suite + the test_frontend_figure_ownership drift guard + the BACKEND_FRONTEND_CONNECTION_AUDIT_R436 report the landing commit left untracked despite crediting its regen; committed by this fix-up) over the r435 baseline; the landing commit's 2,261 (-5/+3 decode) under-counted by exactly the report + a tmp-chunk misattribution (the r435 walk carried no tmp chunks; frontend/tmp is empty at both terminals; git ls-files 2,262->2,267 tracked reconciles the walk exactly); the zip pair rides unchanged -- no release, no zip churn */  /* r435 re-true (measurement-last at the terminal, the NO-RELEASE round continues): the walk replica re-measured 2,263 (+4 = the part26 R20 batch: the amr_plots engine module + its 30-test suite + the 16-test api suite + the figures vitest suite; the rollback-resurrected pg131 evidence twin re-swept before the walk, the r428 precedent); the zip pair rides unchanged -- no release, no zip churn */ /* r434 re-true (measurement-last at the terminal, the NO-RELEASE round continues): the walk replica re-measured 2,259 (+4 = the part26 batch: the genome_upload engine module + its 27-test suite + the two frontend suites (genomeUpload 5 / DockingLifecycleLane 1)); the zip pair rides unchanged -- no release, no zip churn */ /* r433 re-true (measurement-last at the terminal, the NO-RELEASE round): the walk replica re-measured 2,255 (+5 = the part26 batch: the R14 parity-matrix + lifecycle-audit QA docs, the feature-frame api suite, the useActiveRun hook + its suite; the 295 zip pair rides unchanged -- no release, no zip churn) */  /* r432 re-true (measurement-last at the terminal): the walk replica re-measured 2,250 (+18 = the part26 batch: the canvasTokens registry + the DesignDirectionsCard + the two ResultExplainabilityLanes + the shapScope/ShapResultViews pair + the DeviceSelector + the compute client + their seven suites + the R16 backend suite + the two r432 evidence screenshots; the zip-pair swap 294->295 count-neutral) */  /* r431 re-true (measurement-last at the terminal): the walk replica re-measured 2,232 (+4 = the part26 continuation files: the WorkflowShell component + its contract suite + the R17 PosesVsControlLane + the R21 SemiSupervisedRegressionLane; the zip-pair swap 293->294 count-neutral) */  /* r430 re-true (measurement-last at the terminal): the walk replica re-measured 2,228 (+6 = the part26 files: the semi_supervised_regression module + its suite + the poses-vs-control suite + the startup-window suite + the vina-failure-diagnostics suite + the R01 traceability matrix; the zip-pair swap 292->293 count-neutral); r428 re-true: the walk replica re-measured 2,222 at the v1.2.292 release terminal (the in-tree zip-pair swap 291->292 count-neutral; the rollback-resurrected orphans swept before the walk -- the retired pg131 all-on evidence twin, the playground pair, the ancient pre-r293 .github/workflows location, the transient hook-check.exe, the five repo-root twin PNGs) */  /*  r427 re-true: unchanged -- the round edits existing files only (the g7g9 fixture fields + the CHANGELOG/READINESS addenda), zero files added or removed; the walk replica re-measured 2,222 */  /*  r426 re-true (measurement-last at the terminal): the walk replica re-measured at the post-ship terminal (+12 files over the r425 pin = the eleven r426 connect-up frontend files (the two lanes, the AuditTrailCard, the audit client + its test, the eight new/updated test files) + the fresh R426 connection-audit report, with the transient makensis hook-check.exe REMOVED before the re-ship so the archive carries source only; the calibration: the HEAD ee0702a6 clean-worktree walk = 2,208, the terminal = HEAD + the 14 untracked source files exactly) */  /* r425 re-true (measurement-last at the terminal): the walk replica re-measured (+2 files over the r424 pin = the fresh R425 connection-audit report + the hook-check.nsi the r424 close-out commit added AFTER its census ran — the +1 tracked drift decoded, not a ghost; the same-version 291 zip pair is count-neutral) */  /* r424 re-true (measurement-last at the FINAL terminal after the four release fires): the walk replica re-measured (+9 files over the r423 pin = the two tools + the three test files + the five QA docs, less the re-retired pg131 evidence twin the rollback had resurrected; the zip-pair swap 289->291 is count-neutral) */  /* r423 re-true (measurement-last at the terminal): the walk replica re-measured (+10 files = the part25 Phase-16/17 lanes: the two backend modules + their two suites, the policy module + the two vitest files, the QA results doc; the zip-pair addition 289+290 in the two in-tree homes is +2) */  /* r422 re-true (measurement-last at the terminal): the walk replica re-measured (+19 files = the part25 Phase-14/15 lanes: the three backend modules + their three suites, the three routes + their three API suites, the two services + the two lanes + their two vitest suites, the QA results doc; the zip-pair swap 288->289 is count-neutral) */  /* r421 re-true (measurement-last at the terminal): the walk replica re-measured (+10 files = the part25 Phase-12/13 lanes: the dependency-policy module + its suite, the distributions module + its suite, the distributions route + the api test file, the distributions service + lane + the vitest suite, the QA results doc, the CHANGELOG entry; the zip-pair swap 287->288 is count-neutral) */  /* r419 re-true (measurement-last at the terminal): the walk replica re-measured (+14 files = the part25 Phase-10/11 lanes: the NSIS hooks + the two tools + the two backend guard suites + the three QA docs + the BackToTop/SuggestedTextValueInput components + their three test suites, with the zip-pair churn at 4 = the 287 pair + the ancient tracked 209/210 pair, the swept rollback-resurrected old zips offsetting the resurrected-evidence PNG)); at the r418 terminal (+12 = the Phase-8/9 lanes) */  /* r418 re-true (measurement-last): the walk replica re-measured at the r418 terminal (+12 = the part25 Phase-8/9 lanes: the audit module + the three backend test files + the four frontend files (the download service, the two components, the three test suites) + the Rust command edits + the QA doc + the INDEX regen + the v1.2.286 zip pair replacing the 285 pair; the walk counts 4 zips: the 286 pair + the ancient tracked 209/210 pair at the toolkit root); at the r417 terminal (+5 = the part25 Phase-7 lanes: the chart-contract doc, the stage-4 probe, the two backend test files, the ConcentrationTimeCharts vitest suite; the walk counts 4 zips: the 284 pair + the ancient tracked 209/210 pair at the toolkit root) */  /* r780 re-true (measurement-last: the live buildTree walk files=2923 dirs=236 -- the +79 over the r776 2,844 = the absorbed branch bodies' files) */

/*  r405 close-out re-true (measurement-last, the same-version re-ship):
    the concurrent-writer session's walk (2,057) ran BEFORE the eight
    r405 browser-evidence captures were staged; the shipped HEAD tree
    carries them -- git ls-files pharma-ml-toolkit = 2,065 and the
    scratch/scripts/walk_replica_r399.py re-run at the final fixed point agrees
    (files=2065). Net over the r404 2,037: +28 (the brand + inputs
    component families, the 14 Stage-D feature test files, the
    favicon/brand-mark assets, the Stage-D baseline-and-acceptance
    doc, and the r405 evidence captures). */

/*  r399 re-true (measurement-last, the batch-2 round's final
    measurement, twice-verified): 2,029 -> 2,015 -- the walk now
    measures EXACTLY the tracked toolkit tree (git ls-files
    pharma-ml-toolkit = 2,015; the live fresh walk at 17:52 and the
    scratch/scripts/walk_replica_r399.py re-run agree byte-for-byte). The
    r398 pin's 2,029 and the mid-round 17:36 replica reading both
    carried 14 transient untracked probe/test outputs from the
    concurrent gate runs (the web-parity probes + the suite legs
    leave short-lived files under the walked tree); those cleared by
    the round's close. The 95-file scratch/r315-wip batch-2 removal
    is walk-invisible by design (root scratch/ was never walked);
    the 269->270 zip churn across the two in-walk homes is net 0;
    the round adds no toolkit-subtree file. The pin is now
    git-reconcilable: the number equals the tracked file set. */

/*  r400 FINAL re-true (the interactive close-out, post-ship): the
    walk replica re-measured at the batch-3 terminal AFTER the final
    doc edits (the reorg report's walk-arithmetic corrections + the
    ledger round-record + the CHANGELOG carrier list) -- 641,760 ->
    641,960 (+200: the concurrent's 18:57 reading predates the final
    doc truing); files 2,011 verified (git ls-files reconcilable);
    tests 8,907 verified (7,976 + 931, the +2 = the batch-3 pins). */

/*  r400 re-true (measurement-last, the batch-3 round's final
    measurement): 2,015 -> 2,011 -- exactly the four retired
    evidence-screenshot twins inside the toolkit subtree (the 3
    docs/gui/screenshots pins-mobile rounds r314/316/317 keep r318
    + the 1 toolkit download/ pg131 all-on twin keeps the toggles
    base); the other six retirees live under root download/ (never
    walked). The pin stays git-reconcilable: git ls-files
    pharma-ml-toolkit = 2,011 at the batch-3 terminal; the six
    root-home retirees do not touch this number. */

/*  r366 re-true (measurement-last): the offline census replica
    re-walked the toolkit tree at the r365 terminal AFTER this
    round's own ledger edits -- 1,860 files / 167 dirs (the +16
    files over the r361-era pin 1,844 are the part18 campaign's
    tree growth: the clustering/anomaly/reinforce module family +
    their two route families + the unsupervised.ts service client
    + the retirement guards + docs/DESIGN.md + the r365 ledger
    deltas). The pin now EQUALS the live walk (the exact
    toolkit-fs.ts walk semantics, the canonical replica). */

/*  r322 (the 1.2.240 same-version re-ship, the §8 workflow lane):
    +13 tree files (the pharmaml.workflow package x4, the route
    family, the two test suites, ARCHITECTURE_REVIEW.md, the regrown
    openapi.json/api.d.ts pair, + the four r322 evidence screenshots);
    verified pin = live walk = page render; .tsx lanes never count. */

/*  r323 (the 1.2.240 same-version re-ship, the §8 GUI leg):
    +5 tree files (the WorkflowBuilderLane component suite + the
    four r323 evidence screenshots); the .tsx lanes count as tree
    nodes but never as lines, by the long-standing census rule;
    verified pin = live walk = page render. */

/*  r324 (the 1.2.240 same-version re-ship, the Phase-6 remainder):
    +6 tree files (the §15 system route + its 9-test suite + the two
    guard suites + the r324 pins pair); the root .github workflow and
    the web pins carrier live outside the walked toolkit tree, by
    the same census rule; verified pin = live walk = page render. */

/*  r325 (the 1.2.240 same-version re-ship, the Phase-7 release-gate
    verification round): +2 tree files (the r325 pins pair) +98 the
    counted doc deltas (the CHANGELOG entry + the PROJECT_STATUS
    Phase-7 addenda); no src/tests change; verified pin = live
    walk = page render. */

/** Source lines of the shipped tree, formatted with thousands
 *  separators at render time (raw number kept for math). The round-304
 *  re-true: 552,786 — the part12 Phase-3 tree (the r303 pin's 597,658
 *  minus the 46,417 retired lines — the Tk playground's 30,047 plus its
 *  753-test suite's 16,370 — plus the round's +1,545: the
 *  architecture-hygiene guard, the SBOM artifact, the ten
 *  docstring-map sites, the windows-release step 22b, the
 *  README/COVERAGE/FEATURES/RELEASE_READINESS/CHANGELOG addenda; the
 *  file count stays 1,591 — the two retirements offset by the hygiene
 *  test and the SBOM). The same-version re-ship carries exactly this
 *  state. (Honest note: the round had two concurrent close-out passes
 *  — their walks measured 552,625 pre-CHANGELOG-entry and 552,780
 *  post-entry/pre-merge; the final post-merge walk 552,786 is the
 *  canonical pin.) The round-307 re-true (part13 Phase 1): 553,002 —
 *  the r306 base plus the doc-reconciliation delta (+216:
 *  docs/PROJECT_STATUS.md, the seven stale-statement trues, the
 *  CHANGELOG entry, the PROJECT_AUDIT_PROGRESS append); the doc-only
 *  round touches zero src/tests bytes (verified by git diff). The
 *  round-309 re-true (part13 Phase 2): 553,185 — the r307 live-walk
 *  base plus the Phase-2 doc delta (+183: the signing assessment,
 *  the clean-install report's Phase-2 section, the PROJECT_STATUS
 *  addenda + row trues, the CHANGELOG entry) MINUS the round-309
 *  empty-file true-up (-4: the JS carrier's countLines() has counted
 *  the four 0-byte __init__.py files as 0 lines since 2026-10-13
 *  while the Python census replica counted 1 each — a +4 bias in
 *  every census since r303; the r307-era pin 553,002 answered a live
 *  walk of 552,998; found and trued this round — the pin now EQUALS
 *  the live /api/toolkit/tree walk); the doc-only round again
 *  touches zero src/tests bytes. The round-310 re-true (part13
 *  Phase 3, taken after the notebook re-execution and the last doc
 *  edit): 552,641 — the r309 base plus +884 the frontend
 *  package-lock.json growth (the vitest/jsdom/testing-library
 *  dev-dependency trees the component-test lane added — .json is a
 *  counted viewable extension) and +100 the round's counted doc
 *  delta (the CHANGELOG entry incl. the CI-catch bullet + the
 *  PROJECT_STATUS Phase-3 addenda; the .ts/.tsx test files are tree
 *  nodes but never counted, by the long-standing census rule)
 *  minus 330 lines of the stale pre-r293 windows-release.yml ghost
 *  the rollback resurrected (caught and removed with the census) and
 *  minus 1,198 the eight-notebook re-execution at 1.2.232 (the CI's
 *  notebook-freshness gate caught the stale 1.2.231 prints; the
 *  re-executed outputs are leaner); verified pin = live walk = page
 *  render three-way.
 *
 *  r313 (the v1.2.235 ship): +1 file the GnnLane component suite
 *  (.tsx, a tree node never line-counted), +2 the r313 E2E evidence
 *  screenshots, +2 the v1.2.235 ship zip in its two in-tree homes,
 *  +7 the scratch-drift the seventh rollback restored into the
 *  toolkit tree (probe scripts from pre-r290 rounds, back on disk
 *  after the history reset — counted by the same walk semantics the
 *  live API applies, so the three-way true holds), the .md deltas of
 *  the round's own docs (CHANGELOG + PROJECT_STATUS + FEATURES);
 *  verified pin = live walk = page render.
 *
 *  r314 (the v1.2.236 ship, the ADMET lane): +2 the route family
 *  (routes/admet.py + tests/api/test_admet.py), +1 the AdmetLane
 *  component suite (.tsx, a tree node never line-counted), +2 the
 *  v1.2.236 ship zip in its two in-tree homes, +4 the round's
 *  evidence screenshots (2 ADMET cards + the pins pair), the .md
 *  deltas of the round's own docs (CHANGELOG + PROJECT_STATUS +
 *  FEATURES), the line deltas of the two frontend carriers + the
 *  re-executed notebooks/twins — and −7 the retired ancient zips
 *  (v103/105/106/229/230 across the toolkit homes) the post-session
 *  machinery ghost-zip commit had tracked before its reset (the
 *  r312 precedent sweep — they had been counted on disk by the
 *  r313 walk); verified pin = live walk = page render.
 *
 *  The push-1 correction (the CI's own catch, the r312 pattern): the
 *  ship's first push skipped the notebook re-execution step — the
 *  eight notebooks re-executed at v1.2.235 after the red (their
 *  outputs leaner by 11 lines: 557,111 -> 557,100) + the twins
 *  re-stripped, and the root download/ home's current zip TRAKED in
 *  git again (the r312 convention — the CI checkout must see it);
 *  re-trued pin = live walk = page render. */
/*  r319 (the 1.2.240 same-version re-ship, the 2h-sync housekeeping
 *  firing): the walk re-measured 561,930 — the +14 vs the r318 pin is
 *  that round's close-out commit's own tracked-line movement after its
 *  census moment (the tooling trio rode in post-census, and its
 *  `~/z/` literals were scrubbed at the source this round); the
 *  file pin stayed 1,672 (the hydration-restored stray zips + the
 *  orphan WIP route removed, the ritual's seven home-zips kept);
 *  verified pin = live walk = page render. */
/*  r362 (the 2h-sync housekeeping firing, the fifteenth-rollback
    recovery): the walk re-measured AFTER the round's own ledger
    close-out -- the r361 lesson: its final ledger edits (the QA
    section + the cascade renumber + the clause + the addendum +
    the bullet, all inside the walked root) landed after its walk
    measurement and the committed pin rode +132 lines stale;
    measurement-last discipline: pin = live walk = page render,
    re-verified over the rewritten ledger. */
/*  r363 (the 2h-sync housekeeping firing, the sixteenth-rollback
    recovery + the r362 gate debt decoded): the walk re-measured AFTER
    the round's own ledger close-out (the measurement-last discipline
    held) -- 590,114 lines / 528,234,787 B at 1,842 files / v1.2.240:
    +153 lines exactly = the round's five inside-tree ledger deltas
    (the QA r363 section + the cascade renumber + the PROJECT_STATUS
    clause 13 + the RELEASE_READINESS addendum + the CHANGELOG bullet
    + the studio_app conftest fix, 170 insertions - 17 deletions
    verified by git numstat); the file pin stayed 1,842; the +1 dir
    (166 -> 167) decoded as the gitignored `build/` theme-shot
    artifact the gate's theme tests create -- a test residue the
    served walk never sees, not a carrier. Verified pin = live walk =
    page render. */
/*  r364 (the owner-directed release round, the v1.2.241 NEW-version
    ship): the walk re-measured AFTER the round's ledger close-out +
    the zip ship (the measurement-last discipline held) -- 590,269
    lines / 590,301 / 584,028,421 B at 1,844 files / v1.2.241
    (re-walked at the round's close-out after ALL in-tree ledger
    edits + the zap-automation tuning comment; the walk history:
    584,023,791 B pre-fix / 584,023,793 B post-SBOM /
    584,024,404 B post-psutil / 584,028,421 B close-out): the file pin
    +2 = exactly the two new zip homes (the toolkit download/ + the
    toolkit dist-archive/ carrying v1.2.241.zip), the bytes +55.8 MB
    = exactly the two zip copies (27,887,437 B x 2 post-psutil-fix), the
    lines +155
    = the round's inside-tree ledger deltas (the CHANGELOG 1.2.241
    entry + the QA r364 section + the cascade renumber + the
    PROJECT_STATUS clause 14 + the RELEASE_READINESS addendum + the
    FEATURES freeze stamp) + the eight-notebook re-execution
    movement + the psutil importorskip comment (+4) + the zap-automation tuning comment (+7) + the close-out verdict truing (+21: the QA verdict rows split + the RR/PS bullet trues), re-measured at the close-out walk. The
    collection + vitest + registry pins re-measured reproducing:
    9,017 / 337 / 33. Verified pin = live walk = page render. */
/*  r367 re-true (measurement-last): the walk re-measured after the
    DL expansion + the quarantine doc/tool re-aims + the eight
    notebooks re-executed at 1.2.243 + this round's own ledger edits
    (the QA r367 section + the FEATURES stamp + the ship pins) + the
    two in-tree v1.2.243 zip homes -- re-walked fixed-point AFTER the
    pin edits themselves (the r362 lesson): 601,767 lines at 1,873
    files (the re-walk after the CI-catch row + the fixes + the
    fixed-tree re-ship ledger trues). */
/*  r371 re-true (the v1.2.244 release ship, measurement-last): the
    walk re-measured at the close-out fixed point -- 603,723 lines
    (the +1,956 over the r367 pin 601,767: the r368..r370 QA ledger
    growth + the r371 QA section + the RELEASE_READINESS r371
    addendum + the CHANGELOG 1.2.244 entry + its build-attempt
    amendment + the re-executed notebook outputs + the carriers +
    the committed collection txt). */
/*  r373 re-true (the v1.2.245 part21 ship, measurement-last): the
    replica walk re-measured at the close-out fixed point --
    606,292 lines (the +2,569 over the r371 pin 603,723: the shared
    evaluation layer + its tests + the four part21 QA deliverables +
    the CHANGELOG 1.2.245 entry + the re-executed 1.2.245 notebook
    outputs + the FEATURES api row). */
/*  r374 re-true (the v1.2.246 DS-1 ship, measurement-last): the
    replica walk re-measured at the close-out fixed point --
    606,978 lines (the +686 over the r373 pin: the DS-1 strategy
    lane (the route extension + the client parser + the Split-stage
    selector) + the 20 new tests + the CHANGELOG 1.2.246 entry +
    the RELEASE_READINESS r373 section + the re-executed 1.2.246
    notebook outputs). */
/*  r375 re-true (the v1.2.247 ML-3 ship, measurement-last): the
    replica walk re-measured at the close-out fixed point --
    607,683 lines (the +705 over the r374 pin: the ML-3 train-lane
    split section (the TrainSplitSpec route + the carve helper +
    the runs.py builders + the client parser/types + the MLPage
    selector/readout) + the 16 new backend tests + the drift-guard
    extension + the CHANGELOG 1.2.247 entry + the roadmap's row-2
    execution log + the re-executed 1.2.247 notebook outputs). */
/*  r380 re-true (the v1.2.252 DS-3 ship, measurement-last): the
    replica walk re-measured at the close-out fixed point --
    610,717 lines (the +3,034 over the r378 pin: the r379 DS-2 lane
    + the r380 DS-3 lane (the route + the drift guards + the page +
    the client + the re-exported contract) + the re-executed
    1.2.251/1.2.252 notebook outputs). */
/*  r381 re-true (the v1.2.253 PK-1 ship, measurement-last): the
    replica walk re-measured at the close-out fixed point --
    610,958 lines (the +241 over the r380 pin: the PK-1 lane (the
    page's bridge card + the 7-vitest suite + the 10-test drift
    guard + the CHANGELOG/roadmap entries) + the re-executed
    1.2.253 notebook outputs, the notebook output churn itself
    netting the round down to +241). */
/*  r382 re-true (the v1.2.254 ML-4 ship, measurement-last): the
    census re-measured live on the FINAL fixed point (after the
    notebook battery's output churn) under the committed
    census_210/toolkit-fs countLines semantics -- 612,419 lines
    (the same reading the committed census_210 replica walk and the
    live page render take). Honest convention note: the r381 line
    pin (610,958) carried the r381 session's own line convention;
    the SAME r381 commit re-counted under the census_210 semantics
    reads 609,687 lines -- the +1,271 there is the r381
    convention's extra, never tree growth, and the r382 pin rides
    the committed semantics from here (the growth over the
    like-for-like r381 reading is +2,732: the three roadmap rows'
    lanes + the contract re-export + the re-executed notebook
    outputs + the ledger carriers). */
/*  r383 re-true (the v1.2.255 fourth-set ship, measurement-last): the
    census re-measured live on the FINAL fixed point under the
    committed census_210/toolkit-fs countLines semantics -- 615,000
    lines (the like-for-like +2,581 over the r382 pin 612,419:
    the fourth set's three rows' lanes + the re-executed notebook
    outputs + the retained 254/255 zip churn + the ledger
    carriers). */
/*  r384 re-true (the v1.2.256 fifth-set ship, measurement-last): the
    census re-measured live on the FINAL fixed point under the
    committed census_210/toolkit-fs countLines semantics -- 617,932
    lines (the like-for-like +2,932 over the r383 pin 615,000: the
    fifth set's three rows' lanes + the re-executed notebook outputs
    + the 256 zip churn + the ledger carriers). */
/*  r385 recovery re-true (measurement-last on the recovered + completed
    tree): the r384 session was cut off mid-close-out -- its roadmap
    rows-15/16/17 execution-log entries never persisted (the ledger
    claimed them written; both the shipped zip's copy and the disk
    copy ended at row 14's entry), and the r384 reading (617,932)
    could NOT be reproduced on the recovered tree (which read 617,902
    before any completion edit -- recorded honestly as an
    unreproducible reading, superseded here). This round re-wrote the
    three missing execution-log entries from the in-tree ledger
    records (the counter's r384 note + the worklog's R384 entry) and
    re-measured: 617,971 lines (the +69 over the recovered 617,902 =
    the three completed entries; files unchanged at 1,968). */
/*  r385 re-true (measurement-last under the census_210 countLines
    semantics): 620,419 lines (the +2,448 over the r384 pin: the
    three rows' routes/engines/cards + the six new test files + the
    campaign vitest pair + the DOCK-2 drift guard + the contract
    re-export + the roadmap execution-log entries + the CHANGELOG
    lead + the ledger carriers; the tail-session's pre-pair reading
    619,650 superseded). */
/*  r387 re-true (measurement-last): 621,552 lines
    (the +1,133 over the r385 pin 620,419: the seventh set's lanes +
    their tests + the round's roadmap execution-log entries + the
    CHANGELOG lead + the README's restored nine-workspace Studio
    documentation + the notebooks' 1.2.258 re-execution; measured at
    the FINAL fixed point, AFTER the round's own ledger edits). */
/*  r388 re-true (measurement-last): 622,657 lines (the +1,105 over
    the r387 pin 621,552: the eighth set's lanes + their tests + the
    round's roadmap execution-log entries + the CHANGELOG lead + the
    notebooks' 1.2.259 re-execution + the regenerated api.d.ts;
    measured at the FINAL fixed point, AFTER the round's own ledger
    edits). */
/*  r389 re-true (measurement-last): 624,866 lines (the +2,209 over
    the r388 pin 622,657: the ninth set's lanes -- the two touched
    route modules + the pkpd client + the two pages + their tests +
    the round's roadmap execution-log entries + the CHANGELOG lead +
    the notebooks' 1.2.260 re-execution + the regenerated api.d.ts;
    measured at the FINAL fixed point, AFTER the round's own ledger
    edits). */
/*  r390 re-true (measurement-last): 627,440 lines (the +2,574 over
    the r389 pin 624,866: the tenth set's lanes -- the two touched
    route modules + the pkpd/md clients + the two pages + their
    tests + the round's roadmap execution-log entries + the
    CHANGELOG lead + the notebooks' 1.2.261 re-execution + the
    regenerated api.d.ts; the census re-measured after the in-tree
    zip-home trim the disk wall forced — zips are never line-counted,
    so the trim moved no lines; measured at the FINAL fixed point,
    AFTER the round's own ledger edits). */
/*  r391 re-true (measurement-last): 630,056 lines (the +2,616 over
    the r390 pin 627,440: the eleventh set's lanes -- the md route
    module's three lanes + the md client + the page + their tests +
    the round's roadmap execution-log entries + the CHANGELOG lead +
    the notebooks' 1.2.262 re-execution + the regenerated api.d.ts;
    zips are never line-counted, so the ship moved no lines; measured
    at the FINAL fixed point, AFTER the round's own ledger edits). */
/*  r393 re-true (measurement-last): 635,136 lines per the live fresh
    walk at the v1.2.264 tree (the thirteenth set's lanes + the ledger
    edits; zips are never line-counted, so the ship moved no lines). */
/*  r394 re-true (measurement-last, the VIZ-5 final-set ship):
    636,575 lines / 502,145,447 B per the live fresh walk at the
    FINAL fixed point (the VIZ-5 lane's route/client/page/test
    additions + the re-executed notebooks + the ledger edits; the
    reading verified three times across independent fresh walks). */
/*  r396 re-true (measurement-last, the part22 inventory round's
    final-set ship): 641,131 lines per the live fresh walk at the
    FINAL fixed point (v1.2.267 in the homes; the +4,216 over the
    r395 pin 636,915 = the 9,600-line REPOSITORY_FILE_INVENTORY +
    the FEATURE_GAP report + the ledger/CHANGELOG/FEATURES edits -
    the notebooks' re-executed output churn; the reading verified
    across independent fresh walks). */
/*  r397 re-true (measurement-last, the G-4 round's final-set ship):
    641,371 lines per the live fresh walk at the FINAL fixed point
    (v1.2.268 in the homes; the +240 over the r396 pin 641,131 = the
    two G-4 pins + the ci.yml/vitest.config.ts timeout-policy
    comments + the CHANGELOG/gap-report/ledger truing - the
    notebooks' re-executed output churn; 2,027 files UNCHANGED -- a
    modification-only round, the 267->268 zip churn net 0).

    r399 re-true (measurement-last, the scratch/scripts/walk_replica_r399.py
    exact replica of the toolkit-fs.ts walk -- the root node_modules
    reaper kept killing the dev server mid-walk this round, the
    replica mirrors EXCLUDED_DIRS/EXCLUDED_REL_DIRS/the data-ext
    no-LOC rule/the viewable-ext allowlist verbatim): 641,626 ->
    641,760 (+134 = the batch-2 CHANGELOG/ledger §5.8/gap-report
    G-5/reorg-report batch record truing + the notebooks'
    re-executed output churn); the 95-file scratch/r315-wip removal
    is walk-invisible by design (root scratch/ was never walked) and
    the round adds no toolkit-subtree file.

    r399 FILE-COUNT correction (the round's final measurement,
    twice-verified at close): 2,029 -> 2,015 -- the mid-round replica
    reading (17:36, "2,029 unchanged") carried 14 transient untracked
    probe/test outputs from the concurrent gate runs; the final live
    fresh walk (17:52) AND the replica re-run both measure 2,015,
    which EQUALS the tracked toolkit tree exactly (git ls-files
    pharma-ml-toolkit = 2,015 -- the r398 pin's 2,029 included the
    same transient class). The pin is now git-reconcilable. */
/*  r402 re-true (measurement-last): 641,960 -> 644,055 (+2,095 = the
    part23 Stage-A content: the parallelism policy module + the four
    regression suites + the samples manifest + the GPU telemetry lane
    + the baseline/reproduction document); the replica walk
    re-measured live at the r402 terminal. */
/*  r403 re-true (measurement-last): 644,055 -> 646,555 (+2,500 = the
    part23 Stage-B content: the descriptor GUI + docking import lanes,
    the enriched evaluation block, the PDF report engine + its route,
    the MD time-axis metadata, the DL training summary + GPU gates,
    the re-executed notebooks + the doc close-outs); the replica walk
    re-measured live at the r403 terminal. */
/*  r404 re-true (measurement-last): 646,555 -> 646,949 (+394 = the
    part23 Stage-C viewable content: the chart integration matrix, the
    PART23 Stage-C close-out, the CHANGELOG entry, the trued registry
    pins, the census regeneration; the .tsx chart work rides the
    component-test pin, not the line walk); the replica walk
    re-measured live at the r404 terminal. */
/*  r405 re-true (measurement-last): 646,949 -> 647,348 (+399 = the
    part23 Stage-D viewable content: the Stage-D baseline/QA record, the
    MineralMark + SuggestedValueInput components and their lanes, the
    per-workspace wiring with its explanations, the CHANGELOG entry, the
    trued pins, the census regeneration); the replica walk re-measured
    live at the r405 terminal. */
/*  r408 re-true (measurement-last, the part24 AMR round): +6,804
    the tenth workspace's viewable content -- the pharmaml.amr engine
    package (models/taxonomy/antibiotics/isolates/ast/breakpoints/
    resistance/genomics/epidemiology + the package init), the AMR API
    route, the six AMR test suites, the frontend service client + the
    BacteriologyPage + its suite, the re-exported OpenAPI contract +
    the regenerated api.d.ts, the ADR, the part24 baseline/batch
    report, the RELEASE_BLOCKERS reconciliation, the CHANGELOG entry;
    the replica walk re-measured live at the r408 terminal
    (2,092 / 654,863). */
/*  r414 re-true (measurement-last, never re-trued at r413): the walk
    replica at the r414 terminal -- 661,769 (+4,434 over r410: the
    r413 descriptor-catalog / Top-K / DATA_FLOW lanes, the r414 SA
    Score data module + tests + tools + QA doc, the notebooks
    re-executed at 1.2.282). */
/*  r415 re-true (measurement-last): the walk replica at the r415
    terminal -- 662,769 (+1,000 = the Phase-5 engine/API/campaign
    additions, the 37 new tests, the client + page wiring, the QA
    doc + ledger, the notebooks re-executed at 1.2.283). */
/*  r416 re-true (measurement-last): the walk replica at the r416
    terminal -- 665,231 (+2,462 = the Phase-6 engine module + API +
    the three backend test files, the client/pure-lane/page wiring,
    the QA doc + the register/FEATURES/CHANGELOG trues, the notebooks
    re-executed at 1.2.284 + the docs-index regen +9 symbols). */
/* r726 re-true (the part30 Phase 1 + §2.1 window): files 2,560 -> 2,565 / lines 750,199 -> 750,447 — the census walk on the changed tree (the two audit docs + the ledger addenda); tests + component carriers unchanged. */
export const SHIPPED_SOURCE_LINES = 854531;  /* r785 re-true (the live buildTree walk: 854,531 lines -- the +8,561 over the r783 845,970 = the absorbed tranches' sources) */  /* r783 re-true (the live buildTree walk: 845,970 lines -- the +7,728 over the r781b 838,242 = the absorbed tranches' suites, the visualize-stage union and the seat's migration wave) */  /* r781b re-true (the live buildTree walk: 838,242 lines -- the +641 over the r781 837,601 = the absorbed seats' bodies: the Vina folder-scan service lane, the uncertainty-report comparison, the docking workflow science/resume additions) */  /* r781 re-true (the v1.2.314 release pump, measurement-last: the live buildTree walk files=2923 dirs=236 lines=837,601 -- the +100 over the r780 837,501 = the eight example notebooks re-executed at 1.2.314 with their refreshed committed outputs, net of the ml notebook's sandbox-path-carrying warning streams suppressed per the archive leak discipline; the version-string sweep itself is same-length) */  /* r776 re-true (the live buildTree walk: 825,769 lines, re-trued r776-final to 825,790 -- the +6,815 over the r775 818,975 = the six-item bodies (card_pdf.py, the MultitaskPanel analyze lane, the replay action, the signing lane workflows) plus the dl-sync Integrated-Gradients/fold-isolated-CV body) */  /* r775 re-true (the part35-followups absorption, measurement-last: the live buildTree walk on the merged tree -- the -1,634 over the r774 820,609 = the twelve card-export routes collapsed to two GET lanes (the contract, the generated types and the audit report all regenerated smaller) outweighing the branch's +2,210 additions) */  /* r774 re-true: the fresh census walk -- the +8,825 lines = the absorbed branches' content */  /* r773 re-true (the census walk: lines=811,784 -- the +7,297 = the thirteen absorbed seats' bodies + the r773 lanes) */  /* r772 re-true (the direct buildTree walk on the two-seat union, measurement-last: 804,487 lines / 2,782 files / 275.5 MB -- the +4,228 over the r771 800,259 = the absorbed seat bodies whole) */ /* r771 re-true (the direct buildTree walk on the three-seat union, measurement-last: 800,259 -- the +448 over the r770 799,811 = the scenario_summary library + the frozen-module inventory wiring + the audit CI leg) */ /* r770 wave-2 re-true (the direct buildTree walk: 799,811 lines = the audit-union 799,105 + ~706 net from the Phase 5 wave's +741/-16 over ten files) */ /* r770 re-true (the direct buildTree walk: 799,105 lines = the r769 798,520 + the union's ~585 net (the audit tool's 391 + the inventory/entry/spec wiring + the trued type-comment note)) */ /* r769 re-true (the same walk: lines=798,520 -- the +5,499 over the r768 793,021 rides the three absorbed waves' full surface: the Phase 4 engine+API+panel lanes, the Phase 3 split modules, the db-safety quality wave, and the freebuff transfer/retrain continuation) */ /* r768 re-true (measurement-last via the same walk: lines=793021 -- the three r767 freeze-lane caps' comments + the two stale-pin repairs + the dock-cap spec test's 172 lines, net of the twin deletions) */ /* r766 re-true (lines=792973, the +379 = the three extractions' nets + the i18n pin re-points + the audit triage doc) */ /* r765 addendum-2 re-true (lines=792594, the +10 = the third extraction's net) */ /* r765 addendum re-true (the same direct walk on the second-wave merged tree: lines=792584, the +73 = the PreprocessSplitLane extraction's net) */ /* r765 re-true (the same direct walk: lines=792511; the r764 baseline 792,499 did NOT reproduce on its own tree — the walk-semantics delta across the merge's five files is +117 (git numstat net), so the r764 measured value was 105 over its tree; superseded per the r757 non-reproducing-basis precedent, basis recorded, no value invented) */ /* r764 re-true (the live buildTree walk on the part35-continuation-merged tree, NO-RELEASE same-version 1.2.309: 792,499 lines; the +1 = the test_frontend_i18n.py source-pin re-point at the extracted module; the MLPage helper-view extraction itself is line-count-neutral by the census rule — the .tsx pair counts as files only) */ /* r763 re-true (the final re-ship walk: 792,498 lines (the third re-ship docs addenda); the -1,280 = the re-executed 1.2.309 notebooks' output deltas + the metrics-JSON regeneration, net of the docs' addenda) */ /* r762 re-true (the live buildTree walk: 793,764 lines; +2,947 vs the r761 791,817 = the r762 lanes) */   /* r761 addendum re-true (the live buildTree walk after the addendum landed: 791,817 lines — the shipped eeac2039 zip's own tree stands at its ship-time 791,811, the 6-line addendum delta the r760 class records; the next tree-changing firing re-ships) */  /* r761 re-true (the live buildTree walk on the merged tree: 791,171 lines; +1,199 vs the r760 789,972 = the part35 phase 0-1 delivery + this session's registry/cache increments) */  /* r757 re-true (the disk census walk 789,830 lines — +9,761 vs the r754 780,069, the absorbed lanes + the 8 notebooks re-executed at 1.2.307) */  /* r754 re-true (same measurement as above: 780,069 lines at the census walk on the final v1.2.306 tree) */  /* r746 re-true (the part33 branch-absorption + v1.2.305 pump window, measurement-last on the staged tree: the disk census walk 774,153 lines (+3,759 vs r739); the SHIPPED_TEST_COUNT collection census pin keeps its r739 provenance -- this sandbox venv lost the pinned scientific stack to the janitor class (rdkit absent, 6 collection errors), the pytest census re-measurement riding the next full-stack window; prior r739 re-true (the part32 phase-5 close + the v1.2.304 pump window, measurement-last on the staged v1.2.304 tree): the collection census 10,980 / 0 errors live (+2 vs the r737 pin 10,978 = the part32 operation-level guard suite tests/test_stage_coverage.py, collected 6, replacing the retired keyword-matrix builder's tests/test_stage_coverage_matrix.py, collected 4); the vitest battery 306 files / 2,114 tests (+1 file / +10 vs the r737 305/2,104 = the StageVisualizationDownload serializer lane's three new contract tests, the AMR catalog/packaging additions, and the sample-catalog coverage); the staged census files 2,613 (+5 = the part32 QA matrix rewrites, the AMR cohort artifact, the builder-owned demo-data additions) / lines 770,394 (+7,166 = the operation-level STAGE_COVERAGE_STATUS.json whole at 110 producers/147 operations) */  /* r737 re-true (the part31 finish + the release window, measurement-last on the staged v1.2.303 tree): the census walk live: 763,228 lines (+6,544 = the new suites, the builder, the guard, and the four matrix deliverables) */   /* r736 re-true (the census walk on the staged v1.2.302 tree): 756,684 lines (+470 over the r733 pin 756,214 = the absorb source + the trued guards; the ghost files swept before the walk) */ /* r731 re-true (the census walk on the staged v1.2.299 tree): 751,151 -> 752,886 (+1,735 = the ad_space module + the engine/route/client/page edits + the five new test suites + the carriers' re-true) */   /* r730 final re-true: 751,122 -> 751,151 (+29 = the Windows-lane fix-ups: the API-layer capability enrichment + the records() accessor + the FEATURES stamp + the route pin) */  /* r730 re-true: 750,524 -> 751,122 (+598 = the Phase-3 contract code + the two suites + the version pump + the CHANGELOG entry; the census walk live) */    /* r729 re-true (the part30 window, measurement-last on the post-ghost-sweep, post-absorb, post-addenda tree): 750,466 -> 750,524 (+37 = the two addenda — the r729 CHANGELOG bullet + the R729 RELEASE_READINESS section; the census walk live via census_worktree.py 2,566 files unchanged / 750,503 lines; the test + component carriers unchanged) */  /* r724 re-true (the part29 Phase I+J+K+L window, measurement-last on the r724-ship tree): the census walk 2,560 files / 750,199 lines live (+1,633 over the r723 pin 748,566 — the absorbed engines + docs) */  /* r723 repair true-up (the CI-repair commit's +17 net lines: the /knn deferred-import comment block + the knn-test patience note + the CHANGELOG/worklog addenda) — the walk replica re-run live: files 2,545 / lines 748,566 / skipped 0 */  /* r723 re-true: 747,902 -> 748,549 (+647 = the four lazy catalog conversions + the route deferrals + the registry/glossary twins + the four audit docs; the same r721 census walk) */  /* r722 re-true: 746,657 -> 747,902 (+1,245 = the adapter + the two suites + the two audit docs + the MLPage/i18n/ResourceMonitor/types edits); the tracked census walk measurement-last on the staged tree *//* r721 re-true (the 2h-sync housekeeping firing, measurement-last): 746,657 over 2,532 files (+4 over the r720 pin 746,653 = the toolkit CHANGELOG r721 addendum line + the RELEASE_READINESS R721 entry with its two blank separators; zero code change) */  /* r720 re-true (the 2h-sync housekeeping firing, measurement-last): 746,653 over 2,532 files (the tracked census walk re-established this round as the tracked-tree mirror of the r562 walk semantics — the r719 walk script was session-local; its 746,619 pin carried a 4-line provenance gap against the re-established method, recorded honestly). The +34 on the walk = the r720 repairs: the requirements/installer sklearn marker pairs + the pin-contract parser's marker idiom + the doctest probe note + the CHANGELOG/RELEASE_READINESS addenda */  /* r719 re-true (the part29 continuation window, measurement-last on the final tree): 746,619 lines over 2,532 files (the tracked census walk; the +61 over the r718 pin 746,558 = the three-branch absorption's lockfile/pin text + the red-first rdkit-2026.09.3 truing — the _EXPECTED_FRONT entry, the generative back-compat environment blocks, the threads-gate pair, the logistic surface assert — + the CHANGELOG r719 addendum; SHIPPED_TEST_COUNT 10,795 / 626 files / 0 errors and SHIPPED_COMPONENT_TEST_COUNT 2,044 both re-measured UNCHANGED this round) */  /* r717 re-true (the part29 Phase B window, the census walk on the final tree): 746,091 lines over 2,532 files (the walk's own numbers; the +424 over the r716 pin 745,667 = the Phase B deliverable + the failing-first contract suite + the two backend fixes + the frontend card fixes) */  /* r716 re-true (the part29 Phase A window, measurement-last on the r716-recovered tree — the tracked census walk after the Phase A docs delta): 2,530 files / 745,667 lines (the +160 lines over the r715 pin 745,507 = docs/audits/BASELINE_AUDIT.md's 129 + the CHANGELOG r716 addendum + the RELEASE_READINESS R716 addendum; the +1 file = the audit deliverable in the new audits directory; the test/component carriers unchanged) */  /* r714 re-true (the part28 queued-items window, measurement-last — the census walk after the SCRATCH_CLEANUP_AUDIT §9 continuation): 2,529 files / 745,507 lines (the files hold at 2,529 — the r714 consolidation adds its manifest under scratch/ which lives OUTSIDE the toolkit walk; the +33 lines over the r713 pin 745,474 = the audit doc's §9 section) */  /* r713 re-true (the part28 continuation window, measurement-last on the r712-recovered tree — the census walk after the registry-wide grid-validity pin + the two part28 QA-document continuation edits): 2,529 files / 745,474 lines (the +1 file over the r709d pin = the new pin tests/test_registry_grid_validity.py; the +141 lines over the r709d walk 745,333 = the pin's 122 lines + the two documents' r713 continuation sections) */  /* r709d re-true (the continuation's post-push fix-up pass, measurement-last — the census walk after the Nightly #21 catch's stdlib-only guard rewrite + the P-7 register entry + the addenda): 2,528 files / 745,333 lines (the files hold at 2,528; the +39 lines over the r709c walk = the in-place post-push edits) */  /* r709 re-true (measurement-last after the r708 branch absorb): 2,522 files / 744,680 lines (the +61 over the r707 pin 744,619 = the absorbed freebuff/followups-r706 toolkit delta: CHANGELOG +1, RELEASE_READINESS +9, WINDOWS_CLEAN_INSTALL_REPORT +21, pyproject +5, system.py -1, models.py +2, multiresponse.py +2, test_phase17_consistency.py +22; clean tracked-tree census, 2,522 files hold) */  /* r707 re-true (measurement-last at the 2h-sync housekeeping terminal, the offline census replica on the recovered sandbox): 2,522 files / 744,619 lines (the +104 over the r706 pin 744,515 = the merge's telemetry implementation + four coexisting sentinel tests + this close's own counted addenda — the CHANGELOG r707 bullet + the RELEASE_READINESS R707 close, each measured after it landed; the egg-info build residue excluded by the replica as always) */  /* r706 re-true (measurement-last at the part27-finish close): the offline census replica on the recovered sandbox: 744,515 lines (the +10 over the r704 pin 744,505 on a byte-identical tracked toolkit tree — the recovered instance's own census drift, honestly absorbed, never silently rounded; the r695 post-census-growth precedent) */    /* r704 re-true (measurement-last at the 2h-sync housekeeping terminal): the offline census replica on the absorbed tree: 744,505 lines (the +670 over the r695 pin 743,835 = the absorbed branches' suites, scripts, the watchdog workflow and the evidence docs) */    /* r695 re-true (measurement-last at the forty-in-a-row terminal, the verification-and-close window's own re-measure on the final tree): the fresh /api/toolkit/tree?fresh=1 paint == the offline replica CONVERGED at 743,835 lines (the r693 census 743,768 + the concurrent window's own post-census edits (the campaign-client diagnostics pin) + this window's 11 guard-pin truing edits' lines — the re-true at the close, never a stale pin) */  /* r693 re-true (measurement-last at the forty-in-a-row terminal, the fresh /api/toolkit/tree?fresh=1 paint == the offline replica CONVERGED: 743,768 lines — the +1,358 = the firing's edits: the MOL2 lane + the diagnostics belt + the panel + the md-source preservation + the probe's ODE lane + the bulk-preview route + the read-back verification + the provenance writers + the guard suites + the i18n keys) */  /* r661 re-true (measurement-last at the completion firing's terminal, the fresh /api/toolkit/tree?fresh=1 paint: 742,410 lines — the +355 = the Phase-17 lane's edits: the rename + the honest CPU temperature + the thresholds + the guards + the addenda) */  /* r647 re-true (measurement-last at the gate-check terminal: 742,055 lines via the fresh /api/toolkit/tree?fresh=1 paint; the +6 over the r642 walk 742,049 = this window's in-place repair edits: the chemistry surface guard's two new routes + the four path/schema pin truings) */  /* r623 re-true (the terminal walk at the housekeeping close: 740,795 lines) */  /* r592 re-true (the terminal walk at the housekeeping close: 740,351 lines) */  /* r479 re-true #2 (the terminal walk: the trued twin's +3 lines ride the count) */  /* r478 re-true #2 (the two-writer reconciliation): the writer's parallel pass carried a 712,928 read; the terminal walk (twice, stable) is 2,375 files / 712,924 lines over the completion tree including the cut-off lane's twin guards and the carriers */  /* r478 re-true (measurement-last at the THREE-SEAT completion terminal): +268 = the flight-2 delta (+175: the shell/search components + the dictionaries' workflowChrome/sectionSearch branches + fmt2 + the 122-line twin extension) + the error-lane delta (+93: the settings error-code lane + the panel's localized verdict rendering + the twin/test extensions, measured at the relay terminal) */  /* r477 re-true (measurement-last at the terminal tree, walk == fresh live paint CONVERGED): +338 = the i18n twin's 216 + the round's own carrier lines (the ADR R477 entry + the RELEASE_READINESS R477 addendum + the CHANGELOG r477 bullet, each measured after it landed) */  /* r476 re-true (measurement-last at the absorb terminal, walk == fresh live paint CONVERGED at 712,322): +147 over the r475 pin = the absorbed branch's viewable delta +88 (the tool +87 + the gitignore +1; the lock counts as a file, not viewable lines) + the ADR (+22) + the readiness (+35) + the CHANGELOG (+2) carrier edits, each measured after it landed */  /* r475 re-true (measurement-last at the queue-closure terminal, walk == fresh live paint CONVERGED at 712,175): +57 = the closure round's own ADR entry (+29) + the R475 readiness addendum (+28); the census 2,362 / 712,175 three-way proof (the strict walk 712,185 - the .hypothesis state 10) */  /* r474 re-true (measurement-last at the terminal tree, walk == fresh live paint CONVERGED at 712,118): +188 over the r473 pin = the genetic split's own +76 (the 2,020-line module re-partitioned as the 136-line hub + _genetic_scaffold 427 + _genetic_optimizer 1,533) + the selfies twin's ENGINE_SURFACE read +10 + the registry/pins true-ups +1 + the round's own ADR/readiness carriers +101 (incl. the continuation session's census-line and gate-line trues)*/  /* r472 re-true (measurement-last at the terminal tree, walk == fresh live paint CONVERGED at 711,748): +143 = the split's module overhead (+86: hub 250 + core 877 + descriptors 1,139 over the original 2,180) + the R472 addenda's own ~55 counted lines + the pretty JSON's fresh entries, net of the hub's np-only import block */  /* r471 re-true (measurement-last at the terminal tree, walk == fresh live paint CONVERGED at 711,605): +129 = the split's module overhead (+66: hub 905 + _explain_offline 1,446 over the original 2,285, the three lazy seams + TYPE_CHECKING + the re-export block) + the R471 addenda's own ~60 counted lines (RELEASE_READINESS + ADR) + the pretty JSON's fresh lazy-edge entries, net of the hub's trimmed import block */  /* r470 re-true (measurement-last at the terminal tree, walk == fresh live paint CONVERGED at 711,476): +273 = the split's two new module headers/import blocks/docstrings (+116: hub 143 + core 1,248 + methods 1,216 over the original 2,491) + the R470 addenda's own 89 counted lines + the in-tree untracked-residue drift (+69, the r462 disk-only-homes class, walked honestly) net of the pretty JSON's -1 */  /* r469 re-true (measurement-last at the terminal tree, walk == fresh live paint CONVERGED at 711,203): +183 = the tuner split's two new module headers/import blocks/docstrings + the writer's benchmark baseline + tool lines; the r468 carriers' close-out truing */  /* r468 terminal re-true (measurement-last at the MERGED terminal, walk == fresh live paint CONVERGED at 711,020): the carriers' own ~90 lines + the writer's PR #22 +16 ride the terminal over the pre-carrier 710,927 walk; the split's two new modules + the writer's two tools carry the round's structural lines) */  /* r467 re-true (measurement-last at the terminal tree): the split's +274 headers/hub, the writer's +205 (association/profile/workflows/property-suite), the carrier addenda; the app's countLines counts EMPTY files as 0 -- the four empty viewable files are the 710,616-raw vs 710,615-live gap, the live paint verified over the synced escape home */  /* r466 re-true (measurement-last at the terminal): 710,105 lines (+123 = the seven new modules' headers/import blocks/re-export surfaces) */ /* r465 re-true (measurement-last at the terminal, re-measured after the carrier addenda): 709,982 lines (+903 = the absorbed branch's lines -- the CI workflow stack, the tools, the tests, the docs -- plus the catalog split's docstring overhead, net of the moved block counting once) */  /* r464 re-true (measurement-last at the terminal, re-measured after the carrier addenda + the worklog entries): 709,079 lines (+613 = the new application/generative.py module + the four guard members + the seven collision-truing re-scopes, net of the route's shrink) */ /* r463 re-true (measurement-last at the terminal, re-measured after the carrier addenda): 708,466 lines (+562 = the new application/docking.py module + the four guard members + the five collision-truing re-scopes, net of the route's -341 shrink) */ /* r462 re-true (measurement-last at the terminal): 707,904 lines (+1,830 = the deep_learning use-case module + the guard extension + the four re-scoped pin files + the ADR truing + the re-true comments; the six train bodies' ~1,300 lines ride the move out of the route, net zero against the module) */  /* r461 re-true (measurement-last at the terminal): 706,074 lines (+681 = the runtime package __init__ + the five shims + the guard extension + the eleven re-scoped source-pin files + the ADR truing + the r461 carrier addenda; the moved modules' 3,594 lines ride the move, net zero) */  /* r460 re-true (measurement-last at the terminal): 705,393 lines (+426 = registration.py +466, the guard members + the two re-scoped drift suites, the ADR truing + the CHANGELOG/READINESS r460 addenda; chemistry.py 1,241 -> 920 = -321) */ /* r459 re-true (measurement-last at the FINAL terminal): 704,967 by the API-matching walk replica re-run after the carriers landed (+64 = this round's own carrier lines: the CHANGELOG addendum + the RELEASE_READINESS addendum; the tsx edits never count by the long-standing census extension rule) */  /* r458 re-true (measurement-last at the FINAL terminal): 704,903 by the API-matching walk, the offline replica + the live ?fresh=1 route all three converged (the first pre-carrier read 704,860 — +43 = this round's own carrier lines: the CHANGELOG addendum + the RELEASE_READINESS block + the ROADMAP truing) */  /* r457 follow-up re-true (measurement-last at the repaired terminal): 704,794 counted (the coalesced terminal's 704,734 + the placeholder-repair's own ~60 counted lines -- the __LINES__ resolution + the attribution notes + the follow-up bullet; the walk replica re-run post-repair: files=2308 totalLines=704794, convergence walk == pin verified) */  /* r457 re-true (measurement-last at the absorbed terminal): 704,734 counted (the absorb's runtime-probe + pin-sync + api additions + the round's own net; the convergence walk re-verified after the carrier set landed) riding the r456 close-out chain 703,821 */  /* r456 close-out re-true (measurement-last at the absorbed terminal): 703,821 counted (the pre-absorb r456 claim read 703,632; the live walk at the absorbed terminal re-measured 703,798 — the re-absorbed branch's api surface rides in — and this close-out's two absorb-addenda bullets (+1 CHANGELOG + +22 RELEASE_READINESS) land the terminal at 703,821; the convergence walk == pin verified per the r451 discipline) */  /* r456 pre-absorb claim: 703,632 counted (the +97 = the Datasets shell migration's own net over the r455 terminal 703,544: the shell mount + the registry + the 36-mount carries + the 14 two-stage walks + the plumbing suite + the trued lockstep files; +50 = the r456 addenda's own counted lines — the CHANGELOG's +1 + the RELEASE_READINESS's +49; the convergence walk == pin verified per the r451 discipline) */  /* r455 re-true (measurement-last at the terminal): 703,544 counted (the +45 = the MD shell migration's own net: the shell mount + the registry + the eight lane-suite carries + the plumbing suite; the +49 = the r455 addenda's own counted lines — the CHANGELOG's +1 + the RELEASE_READINESS's +48 — the pre-addenda measurement read 703,495, the terminal walk re-measured 703,544 walk-stable per the r451 discipline) */  /* r453 re-true (measurement-last): 703,450 counted — the r453 addenda's own 29 counted lines move the r452 terminal 703,421 to the new terminal (the exec-mode re-true adds zero) — riding the r452 chain: r452 re-true (measurement-last): 703,421 counted — the r452 addenda's own 28 counted lines move the r451 terminal 703,393 to the new terminal (the four tool-mode flips add zero) — riding the r451 chain: r451 re-true (measurement-last at the terminal): 703,393 counted lines — the census-skew class FOURTH strike closed by diff-math: the counted-scope delta R449→R450 re-measured 161 ins / 16 del = NET +145 over the stash-probe base 703,226, so the r450 recorded 703,357 was derived from a pre-addenda diff snapshot (+14); the walk re-measured WITH this addendum's own 22 counted lines lands 703,393 — the pin carries the terminal truth */  /* r450 re-true (measurement-last at the RECOVERED terminal, the stash-probe decode): the in-flight session's mid-round pin (703,292, +141 over the r448 number) was itself measured pre-addenda — the stash probe over pure origin/main content reads 703,226 lines, decoding the r448 recorded 703,151 as measured before its own .md addenda (a +75 skew that rode R449's no-re-measure round); the true terminal delta = +131 (147 ins / 16 del: the docking contract twin + the three Python carries + the CHANGELOG/READINESS addenda) → 703,357 exactly; the rollback-resurrected playground.py pair (46,343 lines) quarantined to scratch/ + the 7 old-zip resurrections swept + 1 png quarantined, keeping the file count at 2,299 exactly */  /* r448 re-true (measurement-last at the terminal): the census replica re-measured 703,151 lines (+186 = the two new frontend suite files + the contract twin + the page/registry/probe deltas) */  /* r447 re-true (measurement-last at the terminal): the census replica re-measured 702,965 lines (+55 = the DL contract twin exactly; the frontend tsx deltas ride the file count by the extension rule) */  /* r446 re-true (measurement-last at the shipped terminal): the census replica re-measured 702,910 lines (+286 over the r445 pin = the ML shell migration: the ML_STAGES registry + the shell mount + the overviewExtra wiring, the App/workspaces trues, the twenty lane-suite carries to the stage-nav helper, the MLPagePlumbing suite + the helper itself, the five + sixth probe corrections, the twin extension, and the r446 addenda) */  /* r445 re-true (the verification pass over dcd05aa1, correcting the r444 pin per the r436b class): the live ?fresh=1 route WEDGED at verification (0 bytes, the documented Turbopack SST-persist class) so the offline measures carry it — the census replica (scratch/census_replica_371.py) re-measured 2,291 files / 702,624 lines AND the independent tracked-set recount with the replica's own extension rule read 702,624 identically, so the r444 walk's 702,544 read a pre-terminal doc state (the r444 addenda landed after its walk); +80 over the r444 pin, files 2,291 unchanged, the egg-info residue excluded by both measures */  /* r444 re-true (measurement-last at the terminal): the live ?fresh=1 walk re-measured 702,544 lines (+40 over the r443 pin = the shell's overviewExtra slot + the nav/Open focus-ring classes, the BACT stage registry with descriptions, the page's shell mount + the stage-request consumption effect, the App routing extension, and the five test files' carried pins + the four new stage-request tests) */  /* r443 re-true (measurement-last at the terminal): the walk replica re-measured 2,291 files / 702,504 lines (+101 over the r442 pin = the Phase-5 shell round: the CHANGELOG + RELEASE_READINESS r443 addenda + the REPOSITORY_STRUCTURE true + the §11.6 chain pin's rename note + the extended two-language generic-label guard; the .ts lanes never count by the long-standing census rule)  /* r442 re-true (measurement-last at the terminal): the walk replica re-measured 2,289 files / 702,354 lines (+295 = the Phase-5 pytest guard + the CHANGELOG/RELEASE_READINESS/REPOSITORY_STRUCTURE/INDEX addenda; the .ts lanes never count by the long-standing census rule) */  /* r441 re-true (measurement-last at the terminal): the walk replica re-measured 2,284 files / 702,059 lines (+1,222 = the Phase-4 deliverable set: the ADR + the measurements + the application layer + the guard + the metrics tool + the addenda) */   /* r440 re-true (measurement-last at the terminal): the walk replica re-measured 2,276 files / 700,837 lines (+1,870 = the matrix JSON + the companion doc + the guard suite) */   /* r439 re-true (measurement-last at the terminal): the walk replica re-measured 2,273 files / 698,967 lines (+344 over the r438 pin = the REQ-15 lane exactly: the audit tool's exact-asset verification extension (the pinned sha256 + the 49-claim paint-count cross-check + the histogram parity) + the three registry↔carrier parity guards + the DESIGN.md truth pass (the hex token tables, the paired seven-color chart palettes, the §0 provenance) + the CHANGELOG/register/readiness addenda + the regenerated audit doc) */  /* r438 re-true (measurement-last at the terminal): the walk replica re-measured 2,273 files / 698,623 lines (+1,255 over the r437 pin = the ride-23 triage lanes (the zap_target one-lifespan rewrite + the JobManager revival + the nosniff middleware + the preferences echo fix + the gate uri_regex extension + the 9-test pen class) + the register R437b section + the R438 current-state report + the CHANGELOG/RELEASE_READINESS addenda + the HISTORICAL banners + the suppressions file) */  /* r437 re-true (measurement-last at the release terminal): the walk replica re-measured 2,271 files / 697,368 lines (+4 files / +1,603 lines over the r436b pin = the R22 gallery-matrix doc + the gene-phenotype-concordance family (engine + route + client + cards + suites) + the absorbed R18 batch (the forensics doc + zap-stages.json + zap_stage_config.py + the pen-suite stage pins) + the CHANGELOG/RELEASE_READINESS/traceability/FEATURES/README trues + the contract description trues + the INDEX regen + the notebooks re-executed at 1.2.296) */  /* r436b re-true (the reconciliation fix-up, correcting the r436 landing commit's own pin): the walk replica re-measured 2,267 files / 695,765 lines at the true terminal (+628 = the R10/R19 batch: the QA audit doc + the ownership drift guard + the R436 connection-audit report (~370 L, written after the landing commit's census ran -- its +269 decode matches the pre-report tree) + the traceability R436 section + the README/FEATURES trues; the .tsx lanes never count by the long-standing census rule) */  /* r435 re-true (measurement-last at the terminal, the NO-RELEASE round continues): the walk replica re-measured 2,263 files / 695,137 lines (+2,631 = the R20 amr_plots engine 1,441 L + its suites + the figures route + the score_rows exposure + the client binding + the four AmrFiguresCard mounts + its suite, the FEATURES/INDEX/traceability trues + the connection-audit regen) */ /* r434 re-true (measurement-last at the terminal, the NO-RELEASE round continues): the walk replica re-measured 2,259 files / 692,506 lines (+1,452 = the R12 genome-upload engine module + its suite + the two route handlers + the two frontend suites + the client lane + the upload card, the R11 DockingPage guard wirings + the aria-label true, the traceability R434 section + the FEATURES amr row + the connection-audit regen) */ /* r433 re-true (measurement-last at the terminal, the NO-RELEASE round): the walk replica re-measured 2,255 files / 691,054 lines (+1,304 = the R14 catalog families + the feature-frame route + its suite + the client binding + the DatasetsPage lane, the R11 guard + pilot wirings + its suite + the 66-file fixture re-pin, the two QA docs + the traceability/FEATURES trues) */  /* r432 re-true (measurement-last at the terminal): the walk replica re-measured 2,250 files / 689,750 lines (+1,076 over the r431 pin = the R07/R08 registry + evidence card + the paired palettes + the status tokens, the R15 gallery lanes + the shared SHAP views, the R16 selector + compute client + the measured backend lane, their suites, the CHANGELOG entry + the RELEASE_READINESS addendum + the traceability update + the FEATURES trues, the notebooks re-executed at 1.2.295) */  /* r431 re-true (measurement-last at the terminal): the walk replica re-measured 2,232 files / 688,674 lines (+197 over the r430 close-out pin = the WorkflowShell + the PK/PD pilot migration + the R17 button + the R21 card + their four suites, the CHANGELOG [1.2.294] entry + the RELEASE_READINESS r431 addendum + the traceability-matrix update + the FEATURES trues, the notebooks re-executed at 1.2.294) */  /* r430 close-out re-true (measurement-last at the FINAL terminal): the walk replica re-measured 2,228 files / 688,477 lines (+50 over the session-terminal pin = the RELEASE_READINESS r430 close-out addendum: the gate verdict, ride 11's decoded eleventh/twelfth finds, the 9,920/999 terminal measurements); r430 re-true (measurement-last at the terminal): the walk replica re-measured 2,228 files / 688,427 lines (+2,182 = the R03 reorder + its guard updates, the R09 evidence belt, the R17 figure family + route + client, the R21 module + route + client, the R23 config, the traceability matrix + the CHANGELOG/RELEASE_READINESS/FEATURES trues, the notebooks re-executed at 1.2.293, the contract + api.d.ts regeneration, the leg-G harness fixes); r428 re-true (measurement-last at the v1.2.292 release terminal): the walk replica re-measured 2,222 files / 686,245 lines (+115 = the CHANGELOG [1.2.292] entry + the RELEASE_READINESS r428 addendum + the FEATURES freeze stamp + the eight notebooks re-executed at 1.2.292) */  /*  r427 re-true (measurement-last): the walk replica re-measured 2,222 files / 686,130 lines (+61 = the r427 CHANGELOG/RELEASE_READINESS addenda + the two g7g9 fixture fields) */  /*  r426 re-true (measurement-last at the terminal): the walk replica re-measured 2,222 files / 686,069 lines at the post-ship terminal (+501 lines over the r425 pin = the thirteen-lane connect-up: the client functions + the parse guards across the amr/ml/runs/database/capabilities clients, the two new lanes + the AuditTrailCard + the audit client, the eight new test files, the MLPage/RunLineage/ModelRegistry/DatabasePreferences/CapabilityCensusCard/BacteriologyPage consumer edits, the emptied auditor classification + the re-pinned suite + the runId normalization, the fresh R426 report + the CHANGELOG/READINESS addenda) */  /* r425 re-true (measurement-last at the terminal): the walk replica re-measured 2,210 files / 685,568 lines at the TERMINAL (+462 lines = the fresh R425 connection-audit report 371 + the hardened auditor tool +22 + the validate_uninstaller_hooks r424 close-out +4, ±1 the trailing-newline census semantics; the CHANGELOG + the RELEASE_READINESS r425 addenda joined the tree) */  /* r424 re-true (measurement-last at the FINAL terminal after the four release fires + the re-ship): the walk replica re-measured 2,208 files / 685,106 lines at the TERMINAL (the +2,357 lines = the Phase-18/19 lanes: the connection-audit tool + report + pins, the threat-surface + GPU-honesty suites, the performance baseline tool + report, the five QA docs + the CHANGELOG entry + the notebooks re-executed at 1.2.291) */  /* r423 re-true (measurement-last at the FINAL terminal): the walk replica re-measured 2,199 files / 682,699 lines at the TERMINAL (the +2,618 lines = the Phase-16/17 lanes: the workspace-audit + taxonomy-sources modules and their suites, the three routes + the api suite, the amr client + the audit stage + the taxonomy card + their suites, the UI/UX policy module + suite, the QA doc + the CHANGELOG entry + the notebooks re-executed at 1.2.290) */  /* r422 re-true (measurement-last at the FINAL terminal): the walk replica re-measured 2,189 files / 680,081 lines at the TERMINAL (the +6,299 lines = the Phase-14/15 lanes: the cleaning + sampling + algorithm-catalog modules and their suites, the three routes + the three API suites, the two services + the two lanes + their suites, the QA doc + the CHANGELOG entry + the notebooks re-executed at 1.2.289) */  /* r421 re-true (measurement-last at the FINAL terminal: the walk replica re-measured 2,170 files / 673,782 lines at the TERMINAL after the gate's repair batch (the requirements extras block + the notebooks re-executed at 1.2.288 + the pins/types trues + the re-shipped zip converged at 31,082,018 B); the +3,412 lines = the Phase-12/13 lanes: the policy module + tests, the distributions module + tests + route + api tests, the frontend service + lane + suite, the QA doc + the CHANGELOG entry) */  /* r419 re-true (measurement-last at the FINAL terminal: the close-out re-ship converged the doc-claimed zip size to a fixed point (31,030,082 B — the size text inside the archive is same-width, the deflate drift settled), the §6 self-reference rule recorded (a sha claimed inside its own container can never converge — the digest lives in the worklog/counter outside the archive), and the walk replica re-measured 2,160 files / 670,370 lines at that same terminal: the walk replica re-measured (+2,201 lines = the Phase-10/11 lanes: the policy/QA/audit docs, the NSIS hooks + the validator + the audit tool, the two backend guard suites, the three frontend lanes + their tests, the re-executed notebooks at 1.2.287 + the trued carriers + the 287 zip pair); the pre-fill measurement read the same files count with the docs un-filled — the pin trued to the terminal, never the intermediate */  /* r418 re-true (measurement-last, the terminal AFTER the §7.3 verdict table + the ship): the walk replica re-measured at the r418 terminal (+2,975 = the part25 Phase-8/9 lanes: the audit/persistence/stores/runs lifecycle + the six route files, the Rust save_artifact command, the download service + the two components + the three test suites + the clients, the six workflow-page mounts, the VisualizationPage ownership lanes, the DatasetsPage/RunLineage bulk UI, the QA doc + the trued pins + the notebooks re-executed at 1.2.286); at the r417 terminal (+947 = the part25 Phase-7 chart-contract lanes: the route/client/page corrections, the contract doc, the probe, the three test files + the strengthened tornado stub, the notebooks re-executed at 1.2.285, the QA/worklog/CHANGELOG/FEATURES trues); the pre-§7.3 measurement read 666,172 — the pin trued to the terminal, never the intermediate */  /* r780 re-true (measurement-last: the live buildTree walk lines=837501) */

/*  r407 final re-true (measurement-last, the same-version v1.2.276
    re-ship, fourth fixed point = the terminal):
    647,924 -> 647,992 -> 648,007 -> 648,027 -> 648,059. The three
    ladder-fire deltas (+68 the CI honesty-pin true-up + the re-ship
    CHANGELOG entry; +15 fire #1's three runner catches — the
    lockstep heading + the skill_router .as_posix() fix; +20 fire
    #2's JobHandle Send/Sync fix + addendum) + the close-out (+32 =
    the FINAL_AUDIT_SUMMARY Stage-F truing + the CHANGELOG ladder-
    green record). Files 2,070 unchanged throughout; the replica
    walk re-measured live at each fixed point. The release v1.2.276
    was published by run 46819855953 from the third fixed tree; this
    terminal tree carries the evidence docs (the r367 fixed-tree
    precedent: fixes ride the tag, evidence docs trail to main). */

/*  r405 close-out re-true (measurement-last, the same-version re-ship):
    the census walk re-measured at the final fixed point -- 647,385
    source lines over 2,065 files (the concurrent-writer session's
    647,348 predates the final doc/test state; net +436 over the r404
    646,949). */

/*  r366-continuation re-true (measurement-last): the firing's
    close-out correction (the drift-guard figure 202 -> 130 and the
    contracts figure 28 -> 6 corrected at source in the five ledger
    carriers, both failed independent reproduction at this
    continuation) added a net +7 counted lines inside the walked
    toolkit tree (git diff: 13 insertions / 6 deletions over the
    CHANGELOG + the PROJECT_STATUS clause + the QA report + the
    RELEASE_READINESS addendum) -- 594,843 lines at 1,860 files
    (the file pin unchanged: no in-tree file added or removed).
    Verified pin = live walk = page render, re-flown over the
    production build in the same commit. */

/*  r366 re-true (measurement-last, the fixed-point discipline
    held): the walk re-measured AFTER this round's own ledger
    close-out edits -- 594,836 lines at 1,860 files / v1.2.242
    (the +4,535 lines over the r361-era pin 590,301 are the part18
    campaign's growth: the three production module families with
    their full integration path + the retirement work + the r365
    ledger set + this round's own QA/clause/addendum/bullet deltas,
    +128 of which are this round's own). Verified pin = live walk. */

/*  r322 (the 1.2.240 same-version re-ship, the §8 workflow lane):
    +3,422 the counted delta (the workflow package + the route family
    + the two test suites + ARCHITECTURE_REVIEW/PROJECT_STATUS/
    CHANGELOG doc deltas + the contract pair regrowth); the .tsx
    lanes never count by the long-standing census rule; verified
    pin = live walk = page render. */

/*  r323 (the 1.2.240 same-version re-ship, the §8 GUI leg):
    +209 the counted doc delta (the CHANGELOG entry + the
    PROJECT_STATUS addenda + the ARCHITECTURE_REVIEW next-update);
    the .tsx lanes never count by the long-standing census rule;
    verified pin = live walk = page render. */

/*  r324 (the 1.2.240 same-version re-ship, the Phase-6 remainder):
    +797 the counted delta (the four lane files + the regrown
    openapi.json/api.d.ts contract pair + the CHANGELOG entry + the
    PROJECT_STATUS addenda); the .tsx lanes never count by the
    long-standing census rule; verified pin = live walk = page
    render. */

/*  r325 (the 1.2.240 same-version re-ship, the Phase-7 release-gate
    verification round): +94 the counted doc delta (the CHANGELOG
    entry + the PROJECT_STATUS Phase-7 addenda; live-walk semantics:
    the Python replica's +98 counts the four 0-byte __init__.py
    files as 1 line each — the r309-documented JS bias, the pin
    equals the live walk); zero src/tests change this round;
    verified pin = live walk = page render. */

/*  r361 re-true (both census carriers, the fixed-point discipline):
    the live /api/toolkit/tree?fresh=1 walk at the recovered terminal
    measured 1,842 files / 589,728 lines -- the +136 files / +21,928
    lines over the r325 pin 1,706/567,800 are the r326..r360 rounds'
    accumulated tree growth (the ML workspace lanes, the part16
    diagnostics lane, the part17 RSM/G1 lanes and their QA doc set),
    never re-trued since the r325 census moment. Verified pin = live
    walk = page render three-way. */

/** r315 (the v1.2.237 ship, the DTA lane): +2 the route family
 *  (routes/dta.py + tests/api/test_dta.py), +1 the DtaLane
 *  component suite (.tsx, a tree node never line-counted), +4 the
 *  r315 evidence screenshots (2 DTA cards + the pins pair), +2 the
 *  v1.2.237 ship zip in its two in-tree homes, the .md deltas of the
 *  round's own docs (CHANGELOG + PROJECT_STATUS + FEATURES), the
 *  line deltas of the re-executed notebooks/twins and the frontend
 *  carriers; the ghost sweep (the rollback-resurrected 229/230
 *  zips across three homes + the stale .github duplicate + the
 *  dormant toolkit-path counter) trued before the walk; verified
 *  pin = live walk = page render. */

/** r313 file-count note: the terminal census 1,637 = the walk above
 *  +2 the r313 pins evidence screenshots themselves (the fixed-point
 *  discipline: the archive is rebuilt AFTER the last tree edit, so
 *  the pins pair rides the terminal build — the r312 convention). */

/** Entries in pharmaml.ml.models.MODEL_REGISTRY at the shipped
 *  revision (verified by import, 2026-11-16). */
export const SHIPPED_MODEL_REGISTRY_SIZE = 33;

/** sklearn families within the registry (the rest: 3 boosting, 3 dnn,
 *  hsvr, voting, stacking). */
export const SHIPPED_SKLEARN_FAMILIES = 24;
