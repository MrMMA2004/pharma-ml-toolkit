# Remaining Gaps — r737 (part31 finish)

The honest register of what this round did NOT close.  Nothing here
is hidden behind a PASS claim; each item names its owner lane and the
next concrete step.

## Demo data (part31 Phase 8)

1. **The four producer-notebook conversion gaps are CLOSED** (the
   r734 register items 1–2).  Every producer notebook's data cell
   now loads the shipped repaired CSV instead of embedding the old
   generation code — verified live on this round's tree
   (`pharmaml_walkthrough.ipynb` cell 3 loads `walkthrough_compounds.csv`
   through `load_dataset`), and the whole set re-executed at the
   shipped 1.2.304 (250 s across the two batches, error-outputs 0, home-path survivors 0)
   with the no-output twins re-stripped and the 119-test freshness
   gate green.  Nothing remains on this lane.

## Stage-level visualization matrix (part31 Phases 6/7)

2. **`docs/QA/STAGE_COVERAGE_STATUS.json` is now a standing,
   guard-tested artifact** (the r734 register item 3 closed, then
   trued to the part32 §1 operation-level model).  The authoritative
   builder is `tools/build_stage_coverage.py`: 110 producers / 147
   operations across 10 workflows (106 PASS / 4 NOT_APPLICABLE),
   PASS gated on the serializer + DOM-order Vitest lane actually
   pinning the producer→Visualization→Download order and the part32
   §2.1 run-scoped fallback contract.  `tests/test_stage_coverage.py`
   re-derives the stage registries from the same sources and fails on
   untracked stages, stale rows, and off-vocabulary statuses (the
   retired keyword-based predecessor `scripts/` +
   `tests/test_stage_coverage_matrix.py` was removed with its
   false-positive 115-row/106-PASS model — see
   `STAGE_LEVEL_VISUALIZATION_TEST_REPORT.md`).  The companion
   deliverables ship beside it
   (`STAGE_LEVEL_VISUALIZATION_DOWNLOAD_MATRIX.md`,
   `ARTIFACT_FORMAT_SUPPORT_MATRIX.md`,
   `STAGE_LEVEL_VISUALIZATION_TEST_REPORT.md`).

## Skills ecosystem (part31 Phases 1/2)

3. **Cross-agent runtime testing beyond the current state stays
   Untested.**  The repo's `.agents/skills/` curated set (28 ECC
   copies, hash-verified) is the Codex-compatible surface and the
   AGENTS.md + router contract is tested; the part31 §3.6
   Codex/Claude/Cursor/Gemini per-agent runtime discovery checks
   need the respective CLIs which this sandbox does not carry —
   configuration compatibility stands, runtime-tested does not.

## Windows validation (part31 Phase 12)

4. **The v1.2.302 Windows Release lane's five gate failures are
   repaired at source; the v1.2.303 lane verdict rides its own run.**
   The v1.2.302 EXE/MSI builds died at the backend unit gate on the
   r736 pump's carrier misses (the SBOM root component, the
   version_info quadruple + strings, the frontend diagnostics
   version carrier), the missing R736 worklog receipt, and the
   freebuff-absorbed preview lane violating the Blob-URL ownership
   invariant — all five repaired this round, so the v1.2.303 tag
   dispatch (the owner's explicit release directive) is the first
   Windows build over a clean gate.  Per the never-predict rule the
   lane's verdict is collected, not claimed here.  The owner-side
   clean-machine offline install/upgrade check for the r737 changes
   still is not recorded (no native Windows hardware in this
   window); installer signing remains certificate-gated.

## Local-lane honesty (the standing sandbox record)

5. **The dev-server lane stayed disk-blocked this window** (the root
   web-console `node_modules` reaped by the re-provision; the
   r731/R729/R733 record stands) — the CI web-console lane
   substitutes.  The frontend battery itself ran in-window this
   round after a `bun install` into the toolkit frontend (305 files /
   2,104 tests across two shards, typecheck clean after the unused
   import repair).

## Verification boundary of THIS round

Verified in this window: the notebook freshness gate + the
stage-coverage guard (123 tests), the download-service invariant and
the three new stage DOM-order suites plus the workflow-component
lanes (94 tests), the full frontend battery over two shards
(2,104 tests) with typecheck clean, the 8 notebooks re-executed at
1.2.303, and the carrier/ census re-trues.  Not verified here: the
full backend ten-chunk gate verdict (rides this round's gate run,
recorded in the worklog), the collection-census final number
(detached live run, recorded measurement-last), the CI dispatch and
Windows Release verdicts (ride their own runs).

## Part 33 remediation (Phases 3–5 source; Phase 6 blocked)

6. **Phases 3–5 source work is implemented and focused-tested; the
   installed Windows acceptance stays BLOCKED.**  The branch
   `freebuff/part33-phase3-5` adds the dataset batch-columns contract,
   server-side x_test assembly (including the reported 1,433 × 1,000
   shape, verified in the API test), dataset-backed analyze/Williams,
   the six-kind Imported dataset StatPlots lane with field-specific
   validation/diagnostics, richer catalog rows + the SHAP/heatmap
   owner family, and the tab-anchored section menu with wrapped
   workspace navigation.     Verified here: focused Python suites, typecheck, the stage-coverage
   guard (110 producers / 147 operations; 106 PASS / 4 NOT_APPLICABLE),
   the skill validator, the full frontend Vitest suite (308 files /
   2,127 tests passed, including the 1,433 × 1,000 single-request UI
   path and AD/StatDataset busy/cancel/retry lanes), and the full
   backend ten-chunk gate (11,002 passed / 18 skipped / 1 failed) — see
   `PART33_REMEDIATION_REPORT.md` for exact chunk counts. The single
   backend failure was
   `test_repository_hygiene.py::test_owner_research_mirror_stays_removed`:
   workspace-snapshot commit `847b0b92` (branch-only, absent from
   `origin/main`) tracked the 118-file duplicate mirror under
   `scratch/ml-codes-extract/`. It was fixed by untracking those paths
   from the branch index (`git rm -r --cached`) without deleting the
   files on disk; the canonical `extracted/` and `upload/extracted_*`
   copies stay tracked, and the hygiene suite now passes 6/6. Phase 6.1
   source audit is recorded in `PART33_BACKEND_VISUALIZATION_AUDIT.md`.
   Not verified / blocked here: the clean Windows EXE/MSI rebuild,
   installed-GUI acceptance (CPU/WMI, frozen MDAnalysis, docking +
   Vina, installed six-kind charts/downloads, native responsiveness),
   browser viewport screenshots at the five widths, and a fresh
   exhaustive Phase 3.4/3.5 operation-by-operation visualization/
   download and exported-byte audit.  No native Windows hardware/
   toolchain exists in this sandbox; the CI Windows Release/Install
   Smoke lanes must produce that evidence on the pushed branch.
## Part 33 Phase 6 — the r750 advance (the executable half of the remainder)

7. **The r750 interactive continuation closed the browser-verifiable
   remainder and dispatched the Windows rebuild.**  The five-width
   workspace-navigation verification is now GREEN on the real studio
   surface (FastAPI backend + Vite dev frontend with the startup
   handshake token): at all of 1920/1440/1024/768/375 the 10-workspace
   nav flex-wraps with no overflow and zero clipped buttons, the
   tab-anchored section menu opens from the active tab (5 stages) and
   closes on Escape at every width, normal vertical scrolling works, and
   the pages carry zero console/page errors — evidence
   `download/r750-studio-verify-w{width}.png`.  The §3.4/§3.5
   export-contract audit re-ran fresh-green (4 passed,
   `tests/api/test_export_contract_audit.py`: exported bytes, file
   headers, MIME type, filename extension, provenance, and SHA-256).
   The clean Windows EXE/MSI rebuild at the current commit was
   dispatched through the tag-re-point lane (v1.2.305 re-tagged onto the
   r750 close, the same-version re-ship precedent) — the Windows
   Release workflow re-runs every Linux-compatible gate plus the
   Tauri/PyInstaller/NSIS/WiX packaging on a clean windows-2022 runner
   and attaches the fresh assets to the published release, with the
   Windows Install Smoke lane to follow against the published assets
   (the BLK-1 clean-machine mechanics: asset digests, Defender scan,
   both installers' silent install, the installed sidecar's live
   handshake/health, host launch, uninstall, and the in-place upgrade
   leg).  Still BLOCKED, honestly: the on-device human acceptance walk
   on the owner's own Windows machine (CPU telemetry on real firmware,
   the NVIDIA-capable host, the desktop-stability lane) — a runner
   cannot substitute for the owner's hardware.

## Desktop host close path and installer metadata — the r753 advance

8. **The desktop close/restart path now asks the sidecar to stop gracefully.**
   The Tauri supervisor previously only waited for a sidecar that was never
   told to stop: every app close and every user-initiated backend restart
   burned the full 10-second `GRACEFUL_WINDOW` and then hard-killed a healthy
   backend (no shutdown envelope to WebSocket clients, no JobManager drain).
   r753 adds a token-guarded loopback endpoint
   (`POST /api/v1/system/shutdown`, armed only by the real runner
   `pharmaml.api.server.serve`) and the host's `terminate` now sends that
   request before the bounded wait; the forced-kill fallback is unchanged.
   The connection audit records the lane as the one deliberate
   BACKEND-ONLY operation (the Tauri host is its caller, not the SPA).
   Two more installable-GUI improvements ride the same change: a native
   error dialog when the backend fails to start (the Windows GUI build has
   no console, so the failure used to exit silently), and bundle metadata
   in `src-tauri/tauri.conf.json` (publisher, copyright, category, short and
   long description, homepage) validated against the live
   `schema.tauri.app/config/2` schema. README and the web console's Download
   tab now link the versioned EXE and MSI directly.
   Verified here (Linux): the live runner exits 0 on the authenticated
   shutdown request (`tests/api/test_system_shutdown.py`, 4 passed); the
   contract regenerated at 238 paths / 179 schemas with `api.d.ts` and the
   path-count pins updated; `test_windows_pipeline.py` pins the new host
   behavior and metadata; the new Rust helper compiles and runs standalone
   with rustc 1.92.
   Not run here: the full Tauri/Rust crate build (the `tauri-build` crate
   and WebView2 system libraries are not available in this sandbox — the
   Windows Release lane is the compile gate), a clean-machine install of a
   build carrying these changes, and the on-device owner walk.

## Part 34 Phase 5 — workflow Inspector, comparison, ADMET triage (r764)

9. **The workflow Result Inspector and same-spec run comparison are delivered
   over the in-session ledger; several capability candidates stay open.**
   `python3 .agents/skills/pharmaml-skill-router/scripts/route.py` selected
   security-audit, test-driven-development, verification-before-completion,
   react-patterns, frontend-a11y, python-engineering (read completely).
   Delivered: `admet.scorecard` step + `admet-triage` template (9 nodes over
   real backends), artifact edge provenance (`step_id`/`run_id`/
   `schema_version`/bounded `summary`), `GET /api/v1/workflow/runs/{run_id}/inspect`,
   `POST /api/v1/workflow/compare` (same workflow + spec digest only; 422
   names the mismatch), and the Workflow Builder inspect button + compare
   checkboxes/table. Verified: 58 backend pins, focused frontend Python pins,
   Vitest 15 + 4 parser pins, `bun run typecheck` clean, `ruff` clean,
   `connection_audit.py --check` green (247 paths / 254 ops / 188 schemas;
   253 connected + 1 documented backend-only), architecture metrics 402
   files / 1075 edges / 0 cycles. NOT verified here: full ten-chunk gate,
   full frontend battery, browser E2E, Tauri/Rust build, Windows Release /
   Install Smoke, on-device walk. Still open: Phase 6 start (observability,
   trust-boundary and data-durability audits, final same-SHA release
   evidence); roadmap Missing items from `PART34_PHASE5_WORKFLOWS.md` §3
   (scaffold networks, R-group decomposition, transporter DDI, batch virtual
   screening, docking→MD pipeline steps, exposure-response); external
   ChEMBL/PubChem/DepMap/GDSC connectors (offline-first, not implemented).

## Part 34 Phase 6 — observability, boundary review, durability, release acceptance (r765)

10. **Local diagnostics bundle, request correlation and restore-bundle
    hardening delivered; Windows and same-SHA release evidence stay open.**
    Router selected security-audit, desktop-release-qa,
    living-docs-governance, verification-before-completion, python-engineering
    (read completely). Delivered: `api/observability.py` (sanitized bounded
    recent-log ring + 16-hex request IDs), `X-Request-ID` response header,
    `GET /api/v1/system/diagnostics` as local bundle (bundle_schema,
    generated_at, platform, recent_logs, recent_jobs) with a frontend
    **Download diagnostic bundle** button and recent-log rendering;
    `Persistence.restore_bundle` bounds (entries 1024, entry 512 MiB, total
    2 GiB, no duplicates, safe names, hard-read cap, validate-before-write);
    truthful `PRAGMA journal_mode`; secret-scan fixture fix in
    `tests/test_ci_diagnostics.py`; OpenTelemetry rejected (offline-first).
    Verified: 1167 passed / 2 skipped / 1 deselected (28-file focused gate;
    deselected = torch functional-probe test, temp venv has no torch);
    27 new Phase 6 pins; frontend typecheck clean + 31 focused Vitest;
    ruff clean; connection audit green (247/254/188, parity true);
    architecture 403 files / 1075 edges / 0 cycles; packaging static 30/31
    (the 1 FAIL is pinned-stack importability in this incomplete venv).
    NOT run: full ten-chunk backend gate, full frontend battery, browser
    E2E, Tauri/Rust build, Windows EXE/MSI/install-smoke/uninstaller lanes,
    same-SHA CI + Windows evidence, on-device walk. Windows/CI evidence must
    come from the pushed branch's lanes; no release-ready claim is made from
    this Linux sandbox. Phase 5 roadmap Missing items and external connectors
    stay open as recorded in `PART34_PHASE5_WORKFLOWS.md` §3.

## Part 34 close-out — R-09 pin realignment, R-07 lifespan migration (r766)

11. **CI and installer API-stack pins are aligned and the legacy FastAPI
    lifecycle is migrated; the Windows/same-SHA evidence and the PR verdict
    stay with their own runs.** Router selected desktop-release-qa,
    living-docs-governance, windows-desktop-e2e, verification-before-completion,
    python-engineering, fastapi-patterns, ci-cd-recovery (read completely).
    Delivered: `.github/workflows/ci.yml` (3 install steps) and
    `tools/setup_ci_env.sh` pin `fastapi==0.168.3`, `uvicorn==0.58.0`,
    `python-multipart==0.0.37` like `installer-requirements.txt`; new guard
    `tests/test_dependency_pins_in_sync.py::test_ci_workflow_api_stack_pins_match_the_installer`;
    `api/__init__.py` uses one `lifespan` context manager instead of the two
    deprecated `@app.on_event` handlers (restart revival + shutdown/prune
    behavior preserved); `tests/test_warning_budget.py` forbids `on_event` and
    requires the lifespan hook; docs (REPRODUCIBLE_GATES §1, baseline register
    R-07/R-09 + §17, warning inventory W-01/W-02/§3/§5) updated in the same
    change. Verified: focused guard/lifecycle suites and the API/lifecycle
    batch on the aligned stack (counts in worklog r766); NOT run: full
    ten-chunk backend gate, full frontend battery, browser E2E, Tauri/Rust
    build, Windows EXE/MSI/install-smoke/uninstaller lanes, same-SHA CI +
    Windows evidence, on-device walk. The PR (`freebuff/5606c65543e27cfcf0b108f5-part34`
    → `freebuff/part34-phase0`) is opened; its CI verdict rides that run and
    is not claimed here.

## Part 34 warning-inventory close-out — W-08, W-09 (r767)

12. **The two remaining source-fixable warning rows are fixed; CI/Windows
    same-SHA evidence stays owner-driven.** Router selected
    systematic-debugging, test-driven-development, verification-before-completion,
    living-docs-governance, python-engineering, regression-and-qa,
    performance-profiling (read completely). Red-first pins in
    `tests/test_phase3_scientific_audit.py` failed 3/3 before the fix. Fixed:
    `viz/figures.py::render_matplotlib` calls `legend()` only when a trace has
    a label (W-08); `data_profiling.py::_infer_kind` uses
    `pd.to_datetime(sample, format="mixed", errors="coerce")` (W-09). Verified:
    172 passed (`test_phase3_scientific_audit.py` + `test_csv_standardize.py`
    + `api/test_datasets_ml_artifacts.py`); `tests/test_viz.py` 387 passed,
    6 skipped, 5 failed, 3 errors — all missing optional wheels (`torch`,
    `nbformat`) in the temp venv. NOT run: full ten-chunk gate, frontend
    battery/build, browser E2E, Tauri/Rust build, Windows lanes. PR #88
    targets `freebuff/part34-phase0`; `ci.yml` triggers only on `main`, so
    no CI run is queued (GitHub API: 0 runs). Same-SHA CI evidence needs the
    final PR into `main` or an owner `workflow_dispatch`; Windows Release /
    Install Smoke are tag/dispatch-driven and remain not runtime tested.

## Part 34 Phase 5 roadmap close-out — scaffold networks, exposure-response, docking→MD pipeline (r768)

13. **The remaining Phase 5 roadmap capabilities are implemented (or shown
    to already exist); external connectors stay open.** Re-audit of
    `PART34_PHASE5_WORKFLOWS.md` §3: R-group decomposition (`ml/sar.py`),
    transporter-mediated P-gp/ABCB1/ABCG2 DDI (`pkpd/ddi.py`) and batch
    virtual screening (docking campaign lane) already exist — r764 probes
    were false negatives. Delivered in r768: `ml/scaffold_network.py`
    (Murcko + generic scaffold graph with invalid-row accounting),
    `pharma/exposure_response.py` (Emax family fits over `pharma.pd`),
    workflow steps `docking.score` + `md.timeseries`, new port kinds
    `docking_report` / `md_report`, and the `docking-md` template
    (import → docking.score + md.timeseries → report; `metrics` input now
    optional, optional report kinds wired into the PDF report and Result
    Inspector). Verified: new pins in `tests/test_phase5_remaining.py` plus
    workflow engine/phase-5/API workflow suites, guard suites and
    architecture metrics on the temp venv stack (counts in worklog r768).
    NOT run: full ten-chunk backend gate, frontend battery/build (no
    frontend change), browser E2E, Tauri/Rust build, Windows
    EXE/MSI/install-smoke lanes, same-SHA CI/Windows evidence. Honest
    scope: the docking-MD steps score an inline handoff table (no docking
    engine binary, no trajectory read, no MDAnalysis); external connectors
    (ChEMBL, PubChem, DepMap, GDSC) remain NOT implemented (offline-first).

## Part 35 Phase 4 — scientific capability and research workflow gaps

Started 2026-12-26 with the §4.1 capability discovery audit; the full
classification matrix is in `docs/QA/PART35_PHASE4_CAPABILITY_MATRIX.md`.

- **SAR analytics — slice delivered (2026-12-26).** `pharmaml.ml.sar` is
  now wired end to end: `POST /api/v1/chemistry/sar/mmp` and
  `POST /api/v1/chemistry/sar/rgroups` (thin routes; R-groups returns the
  engine's typed RDKit refusal as a 422 when RDKit is absent),
  `contracts/openapi.json` + `api.d.ts` refreshed, typed
  `chemistryApi.sarMmp`/`sarRgroups` parsers, and `SarPanel.tsx` mounted in
  the Datasets Clean stage. Evidence: `tests/api/test_chemistry_sar.py`,
  `tests/test_frontend_sar.py`, `SarPanel.test.tsx`,
  `tests/test_frontend_services.py`, `tools/connection_audit.py --check`.
  Residual: R-group success path needs RDKit, so the no-RDKit test
  environment skips the real decomposition test; no browser run was done.
- **Scaffold network — slice delivered (2026-12-27).**
  `pharmaml.ml.scaffold_network` is now wired end to end:
  `POST /api/v1/chemistry/scaffold-network` (thin route; the engine's typed
  RDKit refusal is a 422 when RDKit is absent), `contracts/openapi.json` +
  `api.d.ts` refreshed, typed `chemistryApi.scaffoldNetwork` parser, and
  `ScaffoldNetworkPanel.tsx` mounted in the Datasets Clean stage. Evidence:
  `tests/api/test_chemistry_scaffold_network.py`,
  `tests/test_frontend_scaffold.py`, `ScaffoldNetworkPanel.test.tsx`,
  `tests/test_frontend_services.py`, `tools/connection_audit.py --check`.
  Residual: the real RDKit network path skips where RDKit is absent (local
  environment); no browser run was done.
- **Similarity scan/campaign — slice delivered (2026-12-27).**
  `pharmaml.chem.similarity` is now wired end to end:
  `POST /api/v1/chemistry/similarity/scan` (direct scan and chunked
  campaign modes; the engine's typed RDKit refusal is a 422 when RDKit is
  absent), `contracts/openapi.json` + `api.d.ts` refreshed, typed
  `chemistryApi.similarityScan` parser, and `SimilarityPanel.tsx` mounted in
  the Datasets Clean stage. Evidence:
  `tests/api/test_chemistry_similarity.py`, `tests/test_frontend_similarity.py`,
  `SimilarityPanel.test.tsx`, `tests/test_frontend_services.py`,
  `tools/connection_audit.py --check`. Residual: the real RDKit scan path
  skips where RDKit is absent (local environment); checkpoint persistence is
  not exposed by the synchronous route; no browser run was done.
- **Active learning — slices delivered (2026-12-27).**
  `pharmaml.ml.active_learning` is wired end to end:
  `POST /api/v1/ml/active-learning/query` (thin route over one labeled
  dataset + one pool dataset; real query path, no RDKit) and
  `POST /api/v1/ml/active-learning/import-labels` (verifies exported IDs
  through the server-side `ActiveLearningRunStore`, then calls the engine's
  `import_experimental_labels`; null labels are skipped, never guessed), and
  `POST /api/v1/ml/active-learning/retrain` (calls `loop.retrain()` on the
  stored loop after new imported labels; refuses a run with no imported labels
  or no new labels since the last retrain, so a plain refit is not labeled as
  a new round). `contracts/openapi.json` + `api.d.ts` refreshed, typed
  `mlApi.activeLearningQuery` / `mlApi.importActiveLearningLabels` /
  `mlApi.retrainActiveLearning` parsers, and `ActiveLearningPanel.tsx` in the
  Datasets Clean stage with query results, run ID, label-import box, and the
  retrain button. Evidence:
  `tests/api/test_active_learning_api.py` (real engine path, no skips),
  `tests/test_frontend_active_learning.py`, `ActiveLearningPanel.test.tsx`,
  `tests/test_ml_workspace.py`, `tools/connection_audit.py --check`; manual
  dev-server browser view of the Datasets Clean stage exercised query, import,
  and the unexported-ID refusal alert (slice 5). Residual: the run store is
  in-memory and session-scoped (evicts oldest at 32); a retrained loop cannot
  run another query through the route with the same run (a new query starts a
  new run); the pool dataset must be uploaded through the dataset loader (its
  own target column is ignored); no automated Playwright spec and no Windows
  run.
- **Transporter prediction and interaction analysis are missing (P1, data
  blocked).** `api/routes/admet.py` exposes only `/endpoints` and `/score`;
  no transporter endpoint definition or labelled data policy exists. Do not
  add a transporter predictor without a defensible endpoint and data source.
- **Multi-task learning is missing (P3).** No engine module; add only with a
  missing-label mask contract and per-task metrics.
- **Cross-workspace research pipeline contract — CLOSED (2026-12-27).**
  `research-pipeline` is now a built-in template
  (`pharmaml.workflow.templates`): import -> standardize -> docking.score +
  md.timeseries + pkpd.nca + pkpd.scenario + admet.scorecard -> report.
  Every wiring edge is declared with its port kind in
  `metadata["edge_contracts"]` (derived by `_edge_contracts`, checked against
  `STEP_REGISTRY` port kinds), and the handoff columns are named in
  `metadata["handoff_note"]`. Evidence:
  `tests/test_phase5_research_pipeline.py` (contract, end-to-end execution
  over the real backends, inspector tables/lineage, verbatim failure,
  missing-column handling). The chain still scores exported tables only:
  no docking binary, no trajectory read, no ODE/NLME engine.
- **Chemistry-analytics workflow steps + template — delivered (2026-12-27).**
  Five steps now wrap the existing Phase-4 engines in the Scientific Workflow
  Engine: `chem.similarity` (`pharmaml.chem.similarity.similarity_scan`),
  `chem.scaffold_network` (`pharmaml.ml.scaffold_network.build_scaffold_network`),
  `chem.sar` (`pharmaml.ml.sar.matched_pairs`, `activity_cliffs`,
  `mmp_deltas`), `ml.mpo` (`pharmaml.ml.mpo.score_mpo`) and
  `ml.active_learning` (`pharmaml.ml.active_learning.ActiveLearningLoop.query`).
  The `chem-analytics` template chains them: import -> standardize ->
  similarity + scaffold network + SAR + MPO + active-learning query -> PDF
  report, with explicit typed edge contracts in
  `metadata["edge_contracts"]`. `PORT_KINDS` gains five report kinds
  (`similarity_report`, `scaffold_report`, `sar_report`, `mpo_report`,
  `active_learning_report`) and the report step/inspector render them.
  Evidence: `tests/test_phase5_chem_analytics.py` (contract, end-to-end over
  the real backends with RDKit, invalid-activity failure, single-row
  active-learning refusal, malformed MPO constraint payload). Honest scope:
  the similarity scan and scaffold network need RDKit and fail their nodes
  verbatim when absent; the active-learning step is a one-shot query, not a
  retrain loop; no docking binary, trajectory read, or assay label is
  fabricated. Also hardened `_edge_contracts` to raise an explicit
  `ValueError` on a kind mismatch instead of an `assert` (which `python -O`
  strips).
- **External connectors are not implemented (P3, offline-first).** No ChEMBL,
  PubChem, DepMap, or GDSC connector exists in `src/pharmaml`.

## Part 35 Phase 3 — residual architecture/performance gaps

- **Windows native memory provider not executed on real Windows (P2).** The
  `GlobalMemoryStatusEx` fallback in `pharmaml.utils.resources` is unit-tested
  through the provider chain, but this Linux sandbox cannot call the Windows
  API. Run the resource/provider tests on the Windows runner before treating
  the cross-platform claim as device-verified.
- **GPU memory is not probed by the admission lane (P2).** Workload profiles
  mark GPU-capable jobs (`dl.*`, generative training) and record the honest
  limitation; CPU worker and RAM reservations are enforced. No VRAM metric is
  fabricated. Device compatibility remains with the existing DL device policy.
- **Frontend startup/render performance still not runtime-measured; MLPage split partly done (P2).**
  No browser runtime in this sandbox. Workspace pages are lazy chunks
  (`frontend/src/app/workspacePages.ts` + `Suspense` in `App.tsx`), and
  `npx vite build` measured the initial production JS graph falling from
  8,130.13 kB (gzip 2,312.75 kB) to 1,171.36 kB (gzip 349.99 kB), with Plotly
  and Three.js no longer preloaded. Actual time-to-first-usable-UI, Plot/3D
  rendering, and interaction latency are NOT-MEASURED. Six specialist lanes
  moved verbatim out of `MLPage.tsx` into focused modules (ADMET/MPO, DTA,
  repurposing, drug response, pharmacogenomics, multi-objective). A follow-up
  moved the shared `ErrorBanner` into `MLPageHelperViews.tsx` and the
  `select-dataset` / `target-features` stages into `DatasetSelectionLane.tsx`;
  further follow-ups moved the preprocess/split-CV, algorithm/hyperparameters,
  and train/evaluate stages into `PreprocessSplitLane.tsx`,
  `AlgorithmHyperparametersLane.tsx`, and `TrainEvaluateLane.tsx`
    (with `JobRunCard` in `MLPageHelperViews.tsx`); further follow-up moved
  the `compare` and `applicability-domain` stages into
  `CompareApplicabilityLane.tsx` as `CompareStage` and
  `ApplicabilityDomainStage`; further follow-up moved the `workflow-builder`
  and `semi-supervised-learning` stages into `WorkflowSemiSupervisedLane.tsx`
  as `WorkflowBuilderStage` and `SemiSupervisedLearningStage`; further
  follow-up moved the `explainability` and `multiresponse-regression` stages
  into `ExplainabilityMultiresponseLane.tsx` as `ExplainabilityStage` and
  `MultiresponseRegressionStage`; further follow-up moved the
  `experimental-design` and `export` stages into
  `ExperimentalDesignExportLane.tsx` as `ExperimentalDesignStage` and
  `ExportStage`; a further follow-up moved the stage-result builder (the
  `useMemo` switch that builds rows, figures, and artifacts) and its two
  prediction helpers into `mlPageStageResult.ts` as `buildMlStageResult`; a
  further follow-up moved the pure input parsers, validators, and editable
  samples into `mlPageParsers.ts`; a final follow-up moved the `ML_STAGES`
  registry and the `MLStageId` type into `mlStages.ts` (the five Python
  registry-order pins now read that module). The page is now 4,166 lines /
  152,259 bytes, `mlPageStageResult.ts` is 1,222 lines / 42,568 bytes,
  `mlPageParsers.ts` is 211 lines / 6,686 bytes, and `mlStages.ts` is 205
  lines / 6,707 bytes. The ML lazy chunk is 422.01 kB (gzip 88.23 kB) with the
  initial graph unchanged, so the split is source structure only. All stage
  bodies, the stage-result builder, the parsers, and the stage registry are
  now in focused modules; `MLPage.tsx` keeps state, effects, handlers, the
  stage gates/mounts, and the workflow shell. The source-structure split leg
  is complete; browser runtime profiling, the Windows memory provider, the
  GPU probe, and the CSV/Excel large-file limits remain open as documented
  above.
- **CSV/Excel large-file limits remain documented, not changed (P3).**
  `read_table_with_progress` still collects chunks before concatenation and
  Excel loads the workbook in memory. The bounded 150k-row CSV lane is well
  inside its fence (0.03 s), so no dependency or reader rewrite was justified
  in this pass; re-measure with realistic Windows files before changing them.

## Part 34 Phase 5 — docking-md UI wiring and molecule MPO (r769)

14. **The docking-MD template is wired through the Workflow Builder UI and
    the next roadmap gap (molecule-level MPO) is implemented as a module.**
    Router selected brainstorming, cheminformatics-validation,
    scientific-ml-validation, python-engineering, test-driven-development,
    regression-and-qa, writing-plans, verification-before-completion,
    react-patterns, ci-cd-recovery, frontend-a11y, react-testing (read
    completely). UI wiring: `MLPage.tsx` `wfTableSummaryText` formats the
    `docking_report` and `md_report` Result Inspector tables instead of
    dumping raw JSON; the data-driven template selector already exposes
    `docking-md`; frontend lane pins trued to 13 steps / 11 port kinds +
    `docking-md` with new cases for template selection and inspector
    tables. MPO: new `ml/mpo.py` (`PropertyConstraint`, `score_mpo`,
    schema `pharmaml-mpo/1`) with maximize/minimize/target/range goals,
    Derringer-Suich desirabilities, weighted geometric mean, required
    acceptance gates, properties from frame columns or
    `admet.physchem_panel`, and invalid-row accounting; lazy exports in
    `ml/__init__.py`; new `TestMoleculeMpo` pins + doctest. Verified:
    focused backend workflow suites 73 passed; doctest 1 passed; `ruff`
    clean; `bun run typecheck` exit 0; focused Vitest 16 passed; guard +
    focused gate counts recorded in worklog r769; connection audit green
    (OpenAPI unchanged); architecture metrics 406 files / 1084 edges /
    0 cycles; docs index regenerated (991 symbols). NOT run: full ten-chunk
    backend gate, frontend production build and full Vitest battery,
    browser E2E, Tauri/Rust build, Windows EXE/MSI/install-smoke lanes,
    same-SHA CI/Windows evidence, on-device walk.     MPO is now wired as `/api/v1/mpo/registry` + `/api/v1/mpo/score`
    over `pharmaml.ml.mpo.score_mpo`, with a constraint-editor card in the
    ADMET Profile stage; §3 row moves from Partial to Existing. External
    connectors remain NOT implemented (offline-first).

## Part 35 Phase 6 — release acceptance (r769+)

Phase 6 applied the Part 34 Phase 6 security/observability/durability/docs/
release audit to the Part 35 surfaces. No new code was required; the
`pkpd.nca` and `pkpd.scenario` workflow steps inherit the existing
observability (X-Request-ID, diagnostics bundle), durability (restore_bundle
bounds), trust boundary (loopback + token + CORS), and docs governance
controls. Full record: `docs/QA/PART35_PHASE6_RELEASE_AUDIT.md`.

Verified here: connection audit 257 paths / 264 ops / 199 schemas, parity
True, 0 gaps, 0 orphans; architecture metrics 408 files / 408 modules /
1094 edges / 0 cycles / 0 forbidden; Phase 6 durability pins 27 passed;
threat-model and CORS pins passed. NOT run: full ten-chunk backend gate,
full frontend battery, browser E2E, Tauri/Rust build, Windows
EXE/MSI/install-smoke lanes, same-SHA CI/Windows evidence, on-device
walk, and RDKit/psutil-dependent pins (environment-blocked in this venv).

## Part 35 follow-up — brainstorm items 3–5 (2026-12-27)

- **Multi-task learning engine — delivered (item 3; engine module only).**
  New `pharmaml.ml.multitask` (no API route, no UI):
  `label_mask` / `label_mask_summary` define the missing-label mask
  contract (a label is present only when the cell parses to a finite
  number; `None`, blank or non-numeric text, NaN and infinity are
  missing and are never imputed or guessed; per-task and complete/any/
  none row counts are reported). `train_multitask` fits one cloned
  pipeline per task (Ridge / LogisticRegression by default, or a
  caller-supplied `base_estimator`) on that task's own labelled
  training rows only, so missing labels in one task never drop rows
  from another task; per-task test metrics are R2/RMSE/MAE for
  regression and ROC-AUC/accuracy/F1 for classification, and a task
  with no labelled test row reports `None`, never a number. The
  per-task fits are independent — no shared trunk or cross-task label
  transfer is claimed. Exported through the lazy `pharmaml.ml` surface;
  evidence `tests/test_multitask.py` (18 pins) + module doctest.
  Transporter prediction stays data-blocked and external connectors
  stay not implemented (offline-first): no predictor, label or connector
  was invented for this item.
- **Evidence and verification gaps — partly closed (item 4).** The
  Windows Release run `52155531982` verdict is collected: completed
  **failure** on branch `feat/scientific-platform-modernization-part35-phase6`,
  job `Build the Windows installer (NSIS EXE + MSI)`, failed step
  `10. Backend unit tests`. Its five failures are stale pins on that
  branch (architecture measurement 408 vs 409 files; `App` no longer
  imports `DLPage`/`DockingPage` directly after the lazy
  `workspacePages` split; `HelpTerm` import pin; `adStrings.driftHeader`
  pin), not runtime defects. This branch re-runs
  `tools/architecture_metrics.py` and `tools/build_docs_index.py` so the
  committed measurements match the tree. The current branch is pushed
  and a PR to `main` is opened. The local venv carries RDKit 2026.09.3,
  so the RDKit-dependent workflow/chemistry tests run here (see the
  focused check record). Still open and NOT done in this Linux sandbox:
  Windows native memory provider, GPU memory probe, browser runtime
  performance, CSV/Excel large-file limits, on-device walk.
- **Research-pipeline honest-scope limits — real engine steps (item 2).**
  Four new steps over real engines (STEP_REGISTRY 20 -> 24, PORT_KINDS
  18 -> 21):
  - `docking.vina` launches the real Vina executable through
    `docking.workflow.run_vina` (explicit path, `engine_dir`, PATH or a
    verified bundled binary) and parses Vina's own output PDBQT with
    `parse_vina_output` into a ranked pose table (`vina_report` kind).
    When no executable resolves, the backend's typed `DockingError`
    fails the node verbatim -- no pose is invented. The pre-launch
    PDBQT preflight still refuses a missing or PDB-content input first.
  - `md.trajectory` reads a real topology/trajectory file pair with
    `md.readers.load_trajectory` (MDAnalysis wheel; typed
    `DependencyError` when absent) and computes per-frame RMSD to the
    first frame and radius of gyration (`md_report` kind, same
    inspector/report lane as `md.timeseries`).
  - `pkpd.ode` integrates a one-compartment IV or oral model with real
    bolus dosing events through `pkpd.ode.solve_ode` (`ode_report`
    kind: Cmax, Tmax, trapezoidal AUC, trough, grid series).
  - `pkpd.nlme` fits the FOCEi-lite population model
    (`pkpd.population.fit_nlme`) to a concentration-time table with one
    group per subject (`nlme_report` kind: fixed-effect estimates,
    omega/sigma, objective, AIC/BIC).
  The `research-pipeline` template now includes the two real PK/PD
  engines (`pkpd_ode` + `pkpd_nlme` nodes, 10 nodes total) and wires
  their reports into the PDF report and Result Inspector. Honest scope
  still recorded in the template metadata: the docking score and MD
  timeseries nodes score exported tables; `docking.vina` and
  `md.trajectory` are separate steps that need a Vina executable or
  trajectory files. Evidence: `tests/test_phase5_real_engines.py` (17
  pins: stub-executable Vina invocation + missing-binary refusal +
  preflight refusal, real multi-model PDB read over MDAnalysis, ODE
  analytic check + refusals, NLME fit + refusals, pipeline end-to-end
  with ODE/NLME lineage and inspector tables). The Vina step was NOT
  run against the real Vina binary here (none is installed in this
  Linux sandbox): the test uses a stub executable to verify the
  invocation argument path and output parsing; the Windows release
  lane must exercise the real binary.
- **Workflow Builder inspector polish — delivered (item 5).**
  `MLPage.tsx` `wfTableSummaryText` now formats the five new report
  kinds (`similarity_report`, `scaffold_report`, `sar_report`,
  `mpo_report`, `active_learning_report`) as readable one-line
  summaries instead of raw JSON; the WorkflowBuilderLane Vitest stub
  was trued to the real 20-step / 18-port-kind registry and a new test
  covers the chem-analytics inspector tables. Not browser-verified
  here (no browser run on the new tables).

## Part 35 follow-ups — workflow preflight, assets, persisted runs, covariates (2026-12-28)

- **Workflow asset upload lane + preflight (delivered).**
  `pharmaml.workflow.assets` stores uploaded receptor/ligand/topology/
  trajectory files under a private temp folder (PDB/PDBQT/GRO/PSF/TPR/
  XTC/DCD/TRR only, bare file names, 64 MiB cap) and returns an
  `asset:<id>` ref.  `POST /api/v1/workflow/assets` is the bounded
  multipart lane; `resolve_asset_refs` replaces `asset:<id>` params with
  the stored path after id/format/traversal checks, so the file-based
  steps no longer need free-text server paths.  `pharmaml.workflow.preflight`
  + `POST /api/v1/workflow/preflight` report per-node readiness (feeds,
  optional RDKit/MDAnalysis dependencies, input files, Vina executable)
  without running any step.  The Workflow Builder gained the preflight
  button, the file upload input and saved-spec save/load controls
  (`mlApi.workflowPreflight/workflowUploadAsset/workflowSaveSpec/
  workflowListSpecs/workflowGetSpec/workflowDeleteSpec`).  Honest limit:
  the asset store is process-local (temp folder, not in the database
  backup); the Workflow Builder upload writes the ref to the result line
  for the user to paste into the spec params; no browser run was made.
- **Persisted workflow runs + custom saved specs (delivered).**
  Migration v5 adds `workflow_runs` (bounded 200) and `workflow_specs`.
  Finished runs persist when the app has persistence on, and run detail,
  Result Inspector, compare and the runs list read them after a restart;
  `POST/GET/DELETE /api/v1/workflow/specs` save, list, read and delete
  validated custom specs (with an in-memory fallback when persistence is
  off).  Honest limit: live artifacts stay in-process — a persisted run
  serves its record/inspector metadata, never raw frames or fitted
  models.
- **Node cache, telemetry and provenance (delivered).**
  `POST /api/v1/workflow/run` accepts `use_cache` (default false); the
  `WorkflowEngine` keeps a bounded in-session output cache keyed by step
  + params + input digests, so a re-run reuses completed nodes and a
  changed node recomputes only itself and downstream.  Each node record
  now carries `cached`, `workload` and `peak_rss_bytes` (the OS process
  peak, honest process-wide measure).  `docking.vina` records the
  resolved executable path and sha-256 of the receptor/ligand/output
  files; `md.trajectory` records the topology/trajectory sha-256 and the
  installed MDAnalysis version; the run reproducibility block lists the
  installed engine library versions.
- **Multi-subject PK demo + NLME covariates (delivered).**
  New shipped synthetic `examples/data/pk_population.csv` (8 subjects, 10
  time points, `dose_mg` and `weight_kg` columns; catalog id
  `pk-population`) generated by `tools/build_example_data.py`.  The
  `pkpd.nlme` step gained `dose_column` (exact dose normalization for the
  linear models), `weight_column` (iv route only; allometric volume ~
  weight and clearance ~ weight**0.75) and `reference_weight_kg`.  The
  oral-route weight covariate is refused explicitly, not approximated.
- **Multi-task learning API + client (delivered; no UI panel).**
  `POST /api/v1/ml/multitask/train` wraps `pharmaml.ml.multitask` over a
  registered dataset (404 unknown dataset, 422 engine refusals), with
  `mlApi.multitaskTrain` in the typed client.  No React panel was added:
  the capability matrix row stays partial (engine + API + client, no UI).
- **Golden scientific corpus + Vina acceptance lane (delivered).**
  `tests/fixtures/golden_science.json` + `tests/test_golden_science.py`
  pin ODE, NLME, MD-read and Vina-parse numbers.  `.github/workflows/
  vina-acceptance.yml` (manual dispatch) installs `autodock-vina` and runs
  `tools/vina_acceptance.py` on PDBQT fixtures (same-seed determinism,
  negative finite affinity, optional pinned baseline).  NOT run here: the
  real Vina binary is still absent from the Linux sandbox, so the lane
  itself is unverified until dispatched on the runner; the probe refuses
  a missing binary instead of faking a result.
- **Still open (honest):** no browser run of the new Workflow Builder
  controls (only typecheck + focused Vitest + source pins); the
  multi-task panel; the full backend ten-chunk gate, full frontend
  battery, Windows EXE/MSI and Install Smoke lanes; real-Vina acceptance
  run; the Windows-only probes recorded above; transporter prediction and
  external connectors stay data-blocked / offline-first.

## Part 35 follow-ups — audit report guard, card route collapse, card export UI (2026-12-28)

- **Audit report synced and guarded.** `tools/connection_audit.py --check`
  now fails when the committed `BACKEND_FRONTEND_CONNECTION_AUDIT_R424.md`
  differs from a fresh render (the HEAD stamps are normalized so a new
  commit alone does not make it stale). `tests/test_connection_audit.py`
  pins the same invariant. The report is regenerated: 265 paths / 274 ops
  / 204 schemas / 272 connected / 2 backend-only (`workflow replay`,
  `system shutdown`) / 0 unclassified.
- **Card export routes collapsed (12 → 2).** The duplicate alias, global
  POST and per-id POST variants are removed. The two canonical lanes are
  `GET /api/v1/datasets/{dataset_id}/dataset-card` and
  `GET /api/v1/ml/trained/{model_id}/model-card` (both accept
  `fmt=md|html|json` and return the card plus a registered artifact).
  `ModelCardRequest` is removed from the contract.
- **Card export wired into the UI.** `ModelRegistry.tsx` has a model-card
  export button and `DatasetsPage.tsx` Inspect rows have a dataset-card
  export button; both call the typed client (`mlApi.modelCard`,
  `datasetsApi.datasetCard`), download the artifact through
  `artifactsApi.download`, and save it through `saveDownloadedBlob`.
  Pinned by `ModelRegistry.test.tsx`, `client.test.ts` (datasets) and
  `tests/test_frontend_part35_followups.py`.
- **Still open:** no browser run of the two new buttons; the workflow replay
  route stays backend-only.

## Part 35 follow-ups — card format choice, multi-task panel truthing (2026-12-28)

- **Card export format choice (delivered).** Both card export surfaces now
  carry a Card format selector (Markdown / HTML / JSON, default Markdown) and
  pass the chosen format to the existing routes: `DatasetsPage.tsx`
  (`exportDatasetCard(entry, cardFormat)`) and `ModelRegistry.tsx`
  (`exportCard` sends `fmt: cardFormat`). New i18n keys exist in both locales.
  Evidence: `ModelRegistry.test.tsx` (selecting JSON sends `fmt: "json"`),
  updated pins in `tests/test_frontend_part35_followups.py`.
- **Multi-task panel recorded as wired (delivered earlier, audit truthed).**
  The capability matrix row moved from P to V: the Datasets Clean stage
  mounts `MultitaskPanel.tsx` over `POST /api/v1/ml/multitask/train`; a new
  component test (`MultitaskPanel.test.tsx`) pins the request body, the
  disabled state, the answer, and the typed refusal.
- **Still open:** no browser run of the format selectors or the multi-task
  panel; the panel shows the route's answer as JSON (no per-task table);
  cross-workflow comparison export (matrix §4.9) stays partial; transporter
  prediction stays data-blocked; external connectors stay not implemented.

## The r776 six-item follow-up round — the r775 brainstorm, implemented (2026-12-29)

The r775 brainstorm's six items, delivered at source:

- **Item 1 — the seated dl-sync absorption: SHIPPED.** The owner's
  directive ("implement all 6 items") authorized absorbing the seat:
  `fix/dl-sync-response-envelope-2026-12-29` (110 commits — the Torch
  Integrated Gradients + fold-isolated CV body, tip settled at
  9800e91a with its OpenAPI types synced) merged as ONE TRUE merge
  (3dcf6f23, six conflicts resolved union-true), with the subsumed
  `validation/full-ci-2026-12-29` (106 ancestor commits) riding along
  — both refs deleted post-push, plus the leftover
  `fix/cpu-temperature-wire-contract-and-ruff-cleanup` ref (its work
  already an ancestor). The absorption heals landed in the same round:
  the R441 DL-boundary graph trued to the measured union, the two new
  cross-validation job operations given their workload profiles, the
  contract/schema/path pins trued (271/218), and the torn
  `test_torch_tabular_ig.py` import repaired.
- **Item 2 — the workflow-replay SPA action: SHIPPED.** The ledger
  drill-down carries a Replay action (`mlApi.workflowReplayRun` over
  `POST /api/v1/workflow/runs/{run_id}/replay`) with optional
  seed/synthetic overrides, sync answers seeding the detail cache,
  and job mode riding the JobRunCard relay. The
  BACKEND_ONLY_REASONS entry removed; the census stands at ONE lane
  (the desktop-host shutdown).
- **Item 3 — the MultitaskPanel-analyze SPA panel: SHIPPED.** The
  panel's second lane (`mlApi.multitaskAnalyze` over
  `POST /api/v1/ml/multitask/analyze`) renders the label-mask
  verdict (per-task labelled/missing/label-rate, the row-coverage
  counts, the split record) plus the per-task estimator table and
  the engine notes. The r773 registration closed.
- **Item 4 — the unsigned-installer signing lane: SHIPPED.** The
  Windows release workflow carries steps 20b/20c: with
  `WINDOWS_SIGNING_CERT_B64` + `WINDOWS_SIGNING_PASSWORD` present,
  both installers are Authenticode-signed (SHA-256 + RFC-3161
  timestamp) and verified before the checksum walk; without them the
  lane skips explicitly and `signing-status.json` + the manifest
  record `signed: false` with the reason. The Install Smoke reports
  the signature status honestly (Valid and NotSigned both pass;
  anything else fails). TAURI_RELEASE_PIPELINE.md documents the
  secrets and the SmartScreen reputation reality.
- **Item 5 — the card-export PDF variant: SHIPPED.** Both card routes
  accept `fmt=pdf`; the shared `ml/card_pdf.py` renders the card's
  own markdown through fpdf2 with the bundled Vazirmatn faces (no
  latin-1 `?` degradation); the bytes ride the digest-verified
  artifacts lane (`application/pdf`), never JSON. Both SPA format
  selectors offer PDF.
- **Item 6 — the i18n coverage for the new card strings: SHIPPED.**
  The MultitaskPanel is bilingual end-to-end (both lanes, the mask
  table, the notes), the card format selectors carry `cardFormatPdf`
  in both locales, and the replay action's strings ride
  `mlWorkflowBuilder` in en + fa with the same `{N}` placeholders.

**Still open (honest):** no browser run of the new actions (replay,
analyze, the PDF format) — component tests + typecheck + the audit
regeneration only; the signing lane is pipeline-ready but
unexercised against a real certificate (no certificate exists in
this environment — the honest unsigned default); the dl-sync
absorption waits for its seat to finish.

## The r781 v1.2.314 release window (2026-12-30/31)

The release-firing status on the shipped tree:

- **Resolved this round:** the native save-dialog InvokePattern drift (healed at source to the owner's 6d2374c7 contract pin — the ENTER-only submit); the twin-generation drift (the canonical `tools/strip_notebook_outputs.py` re-run, the `variant-note` id contract green); the notebooks' version freshness (all 8 re-executed at 1.2.314, the ml notebook's sandbox-path warning streams suppressed per the archive leak discipline).
- **Resolved in the absorb wave (this firing's continuation):** all four seated tips absorbed and their refs deleted (feat/studio-offline-uncertainty-compare-r780, feat/windows-uncertainty-report-compare, fix/docking-workflow-science-and-resume, fix/part36-ci-nested-parser-and-api-types — the seat-absorption open item above is closed); the seats' five WIP self-inconsistency classes healed at the merge (the parser duplicate, the duplicate summary render, the two-ligand stop fixture, the four unpinned docking rewords, the unregistered ml.uncertainty_compare capability); the stale-measurement strike closed (contract 302 paths / 244 schemas re-exported, the audit re-rendered parity True, the R441 graph re-measured, the pins re-trued 11,809 / 2,470 / 2,929 / 838,242).
- **Resolved at the window's close:** the v1.2.314 EXE/MSI landed — run 52852490780 completed success (22:24-23:14Z) and the published release carries PharmaML_Studio_Setup_v1.2.314.exe (653,772,925 B) + PharmaML_Studio_v1.2.314.msi (860,570,457 B) + the manifest/sbom/signing verdict/SHA256SUMS (the ten-dispatch saga: every strike healed at source, the tag riding the healed tip each time).
- **Still open (honest):** the Windows Install Smoke on the published assets (owner-side clean machine) (six dispatches in the window — every strike healed at source, the tag rides the healed tip; the lane itself is the proven v1.2.313 pipeline — the same builder, the same signing verdict); real code-signing stays owner-side (no certificate secret exists here — the lane records `signed: false` honestly); the SPA reproducibility panel for the r779 backend-first provenance APIs remains the seated next step; no browser run of the r776-era actions changed status this round (component tests + typecheck only).


## r782 Windows GUI parity continuation — provenance and reconciled gaps (2026-12-31)

This addendum supersedes the r781 note that the SPA reproducibility panel was still queued.

- **ML provenance SPA — implemented on the PR branch:** \`frontend/src/services/ml/provenance.ts\` consumes the four existing \`/api/v1/ml/provenance/*\` routes. \`ExperimentProvenancePanel\` is mounted in Machine Learning → Export. It reads the runtime environment card, creates a user-declared manifest for a registered dataset with a source-byte SHA-256, saves the registered manifest artifact through the verified Save lane, and compares two bounded JSON manifest or CLI training-record objects. Each local JSON file is capped at 5 MiB, must be a JSON object, and is never executed or loaded as a model. The unsigned/declaration-only limitation is rendered in the UI.
- **Best-of-ML privacy budget — resolved in the current backend:** the local SQLite ledger persists across restart; the first release fixes the epsilon limit; an identical idempotency key replays the stored noisy release without a second charge; exhausted budgets are rejected; interrupted/failed reservations remain charged. The restart/idempotency/exhaustion cases are covered in \`tests/api/test_best_of_ml.py\`. It remains a single-user local ledger, not a tamper-proof or centrally administered production privacy service. The RDP/DP-SGD calculation remains a planning preview and is not an executed model.
- **Ligand identity — resolved for molecular identity:** the reconciliation endpoint uses exact full Standard InChI 1S equality generated by RDKit and returns invalid structures as explicit rejects. It does not perform salt stripping, neutralization, tautomer enumeration, substructure matching, or similarity matching. Fuzzy display-name reconciliation remains intentionally out of scope because names do not establish molecular identity.
- **Image Lab cell-line/plate semantics — still deferred:** the numeric matrix/ROI workflow does not assume plate maps, replicate grouping, control wells, normalization convention, or response units. No source-data schema in this task establishes those fields; implementing a guessed convention would silently alter scientific meaning. A future domain lane needs explicit column mapping and user-selected control/replicate/normalization semantics.
- **Installed nested-validation lifecycle — process-restart acceptance now implemented on the PR branch; CI proof pending:** the installed MSI runner starts a real nested-CV job, waits for a committed outer-fold checkpoint, cancels at the fold boundary, closes the installed Tauri host through its native window, waits for the backend sidecar and WebView2 CDP listener to stop, and starts the same installed executable again with the same \`PHARMAML_STUDIO_DATA\` and WebView2 user-data directory. It then reconnects to the new WebView2 process, reloads the persisted run history, verifies the exact checkpoint fold count survived restart, resumes and waits for completion. The workflow records the replacement PID before readiness checks so cleanup still closes the new process after a failed reconnect. This is source-level implementation only until the current MSI acceptance run passes.
- **Owner-side release checks — still open:** clean Windows 10/11 install smoke on a separately provisioned machine and real Authenticode signing with owner-provided certificate material. CI runner installation is not a substitute for owner-side clean-machine verification or certificate acquisition.

**Verification state:** this addendum records source-level behavior and the intended acceptance boundary. The new provenance panel, its frontend contract tests, and the revised installed lifecycle gate remain subject to the current PR's full CI and MSI acceptance run; they are not represented as passed until those results are available.

## MASTER_PROMPT part37 — Phase 0 baseline (2026-12-31)

The source-backed Phase 0 baseline is recorded in [PART37_PHASE0_BASELINE.md](PART37_PHASE0_BASELINE.md), pinned to branch commit `d8bc66441855db810a7718a07f8a2d6ad169d256` and main `aeb00f5df7374e42d560007520d1b648e5ac2f0b`.

- **Phase 0: PARTIAL.** Current source maps, the three distinct feature-selection operations, ML/DL HPO protocols, the seven Visualization stages, Results Explorer ownership proposal, and the test/acceptance boundary are documented. The local router/test baseline and current installed runtime measurements were not available.
- **Phase 1: BLOCKED.** No current installed Windows 45-minute soak report or repeatable freeze/resource reproduction exists in this session. The previous v1.2.314 release workflow completed its 34-step release lane, but that is not a substitute for the installed-app soak.
- **HPO parity remains open.** Classical ML still uses registry-grid `GridSearchCV`; tabular DL uses `HPOStudy` over one seeded 80/20 selection holdout. Subsequent integration must unify observability, resume/cancel and provenance without conflating evaluation protocols. The branch's zero-objective correction has regression tests, but those tests have not been run here.
- **Top-K/descriptor semantics are separate.** Descriptor catalog Apply stages exact RDKit descriptor IDs for descriptor computation; Top-K calculates a selection report; applying that report creates an immutable SHA-bound derived dataset. The API/component tests cover the projection, but the installed soak does not yet exercise the derived-dataset apply step.
- **Visualization retirement remains open.** The current seven-stage Visualization workspace still exists; Results Explorer must consume the existing ArtifactStore/RunStore/JobManager authorities and preserve all producer ownership, digests, provenance and cancellation semantics before the old navigation entry is removed.
- **GPU acceptance remains blocked** until an actual supported NVIDIA workload and device/VRAM telemetry are recorded.

Verification boundary: Skills ecosystem validation passed on this snapshot commit (run 52869544139). The CI push run 52869533825 reported failure with zero job records, so it produced no Python/frontend/Windows test result. No current pytest, Vitest, typecheck, build, browser, Windows soak, clean-install or GPU test is claimed.

## Part37 Phase 1 entry — CI acceptance restored (2026-12-31)

Phase 1 has entered its **acceptance/bootstrap** step; production lifecycle remediation remains **BLOCKED** pending a reproducible freeze and repeatable measured resource baseline, as required by the master execution gate.

- **CI workflow repair:** commit `021a47f0ab60529152e4e966ca5d4789448096b1` removes six unresolved merge-conflict marker lines from the repository-root `.github/workflows/ci.yml`. The Windows PowerShell 5.1 SHA-256 compatibility check, installed MSI + WebView2 acceptance command, 45-minute soak, graceful shutdown/orphan-sidecar checks, and unconditional evidence artifact upload were preserved.
- **Regression guard:** `pharma-ml-toolkit/tests/test_windows_pipeline.py` now rejects unresolved merge-conflict markers in root GitHub Actions workflow files. It is marked `checkout_only` and has not yet run.
- **Fresh workflow scheduling:** PR CI run [52872559058](https://github.com/MrMMA2004/pharma-ml-toolkit/actions/runs/52872559058) registered 24 jobs; at this entry checkpoint, several Linux/API/Python/NSIS jobs were running and the Windows Tauri installed-app job was queued. Skills validation run [52872561184](https://github.com/MrMMA2004/pharma-ml-toolkit/actions/runs/52872561184) was queued.
- **Evidence boundary:** no new test is yet reported PASS; the Windows installed-app soak has not run and no resource report exists. A successful build or CI parse is not a freeze reproduction. Phase 1 remains blocked until the packaged-app workflow produces its report. If it fails, preserve the report and identify the first failing operation/process layer before changing production lifecycle code.


## Part37 Phase 1 — first installed soak and focused remediation (2026-12-31)

The first complete packaged-app soak now exists. Its 45-minute user-interaction sequence completed, but the Windows acceptance job correctly returned **FAIL** because the host CPU-utilization sensor produced no samples. The report is evidence for diagnosis, not a passing Phase 1 gate.

- **Installed user journeys:** run [52872665514](https://github.com/MrMMA2004/pharma-ml-toolkit/actions/runs/52872665514) attached Playwright to the installed MSI/WebView2 app. The report recorded 88 workspace-navigation cycles, 22 repeated scientific fingerprint runs, 22 Top-K report runs, and 4 PK/PD ODE simulations. Dataset import/inspection, six statistical plot types, descriptor calculation (ethanol MolWt 46.069 g/mol), invalid-SMILES accounting, Morgan fingerprints, and native save-dialog digest verification all completed. API failures, page errors, and console errors were all zero.
- **Resource evidence:** 257 samples were captured across 45m21s. Free RAM remained above 12 GiB. Backend private-memory growth was about 126 MiB (below the existing 512 MiB delta gate); backend thread count did not grow monotonically. The same backend PID's handle count rose from 1,196 to 7,740 (+6,544); 237 of 256 adjacent sample transitions increased, 19 decreased, and none were unchanged. This is a strong handle-retention signal, but this run did not demonstrate a GUI freeze and does not prove causality.
- **CPU sensor failure:** all 257 host CPU samples were null. The runner silently swallowed `Get-Counter` errors, so the report could not identify the provider failure. RAM readings were available. The acceptance failure is therefore a telemetry-provider gap, not evidence of a failed scientific workflow or a reproduced UI lockup.
- **Leading leak hypothesis — not yet confirmed:** the shipped Resource Monitor defaults to visible with a 2-second interval. The backend resource route invokes the CPU-temperature monitor; on Windows, psutil's platform-unsupported response takes the WMI thermal-zone fallback, which initializes COM on a dedicated worker thread. The WMI bridge/zone proxies were still referenced when `CoUninitialize` ran. That lifetime ordering is a plausible source of repeated COM handle retention at the monitor's cadence. The next run now records the system-resource and compute-scheduler request counts so the correlation can be measured directly.
- **Focused remediation committed for verification:** WMI bridge/zone proxies are explicitly released before COM apartment teardown, with a regression test that asserts release order. The Windows sampler now tries `Get-Counter`, then `Win32_PerfFormattedData_PerfOS_Processor`, then `Win32_Processor.LoadPercentage`; it records the actual provider, fallback notes, or typed failure instead of silently discarding errors. Resource/handle summaries are preserved in the JSON report even when CPU sampling remains unavailable, including handle-growth transition counts.
- **Still open:** the focused Python test has not yet run in this API-only workspace; the new Windows acceptance job must build/install the patched app and repeat the soak. Compare Resource Monitor request counts against backend handle growth. Do not mark the WMI leak fixed until the same installed workload shows stable handles and the CPU provider gate passes. The 20+ Top-K cycle evidence is present, but HPO, model-train/cancel/retry and a deliberate idle interval remain to be added to the complete Phase 1 stress sequence. The root freeze remains **not reproduced**.

The preceding Phase 1 bootstrap paragraph described a soak as not yet available; this dated entry supersedes that status. The runtime root cause and Phase 1 exit gate remain open pending fresh same-branch CI evidence.


## Part37 Phase 1 — soak 2 evidence and next diagnostic (2026-12-31)

The latest installed MSI/WebView2 run is **PASS** at [CI run 52936564218](https://github.com/MrMMA2004/pharma-ml-toolkit/actions/runs/52936564218). Its uploaded `installed-studio-acceptance.json` records a 45m19s soak, 233 process/resource samples, all 233 CPU samples supplied by `Get-Counter`, CPU median 1.31% / peak 7.24%, minimum free RAM approximately 12.0 GiB, zero API failures, zero page errors, and zero console errors. The desktop interactions completed 88 navigation cycles, 22 scientific fingerprint runs, 22 Top-K runs and 4 PK/PD ODE runs; all six imported-dataset statistical plot types and the native save-dialog SHA-256 check also passed.

**The COM-release hypothesis was not sufficient.** The backend sidecar kept the same PID and its raw Windows handle count rose from 1,196 to 7,776 (+6,580); backend threads ended below their starting count, and private-memory growth stayed around 123 MiB. The app issued 1,331 `GET /api/v1/system/resources` calls and 1,331 compute-scheduler calls during the soak. The median-window handle delta in the acceptance summary was +6,374.5. This reproduces the handle-growth signature under a fully passing workload, but it does not reproduce a GUI freeze.

The resource route combines four stages that had not previously been measured separately: JobManager list, host/CPU telemetry (including the Windows temperature-provider fallback), backend-process telemetry, and GPU telemetry. The next CI-only run enables `PHARMAML_RESOURCE_PROFILE_HANDLES=1` for the installed backend. The route then reports per-stage `GetProcessHandleCount` deltas in the acceptance artifact; the measurement uses the current-process pseudo-handle and does not open another process handle. The flag is absent in normal launches and normal API responses. This is instrumentation, not a claimed fix.

The latest run also confirmed the Windows CPU sampler fallback works: 233/233 samples came from `Get-Counter`, with no provider failures. The WMI COM-wrapper release and its regression test remain in place, but **must not be described as resolving the handle leak**. The next decision will be based on which route stage accumulates handles in the per-request profiler. The original freeze is still not reproduced.


## Part37 Phase 1 — second installed soak and stage-level profiler (2026-12-31)

The updated Windows MSI/WebView2 acceptance job [52936564218](https://github.com/MrMMA2004/pharma-ml-toolkit/actions/runs/52936564218) completed its **45m19s installed soak successfully**. The report contains 233 resource samples and 233 CPU samples, all supplied by `Get-Counter` (median 1.31%, peak 7.24%). Minimum free RAM was approximately 12.0 GiB. The workload completed 88 workspace navigations, 22 scientific fingerprint runs, 22 Top-K reports, 4 PK/PD ODE simulations, six statistical plot types, descriptor/fingerprint checks and the native save-dialog SHA-256 verification. API failures, page errors and console errors were all zero; the Windows job also completed the generated MSI installation, installed-backend audit, graceful shutdown and orphan-sidecar check.

**The resource handle leak is still present and the first WMI cleanup did not fix it.** The backend PID remained stable; raw handles rose from 1,196 to 7,776 (+6,580) over 233 samples. The 10-sample median-window comparison reported a +6,374.5 handle delta. Backend private-memory growth was approximately 123 MiB and thread count did not show monotonic growth. The monitor made 1,331 `GET /api/v1/system/resources` calls and 1,331 compute-scheduler calls. This reproduces handle growth under a passing scientific workload, not a GUI freeze.

**New source instrumentation (pending same-branch CI):** the installed Windows job now sets `PHARMAML_RESOURCE_PROFILE_HANDLES=1` only in its child environment. When (and only when) that environment flag is enabled on Windows, the resource route records `GetProcessHandleCount` around the JobManager list, host sampling, CPU-temperature probe, backend-process sampling and GPU probe. It uses the `GetCurrentProcess` pseudo-handle and does not create a new process handle per sample. The installed acceptance artifact captures each request's stage deltas and summarizes positive/negative/zero samples and median/mean/max delta per stage. The environment flag is not set for normal user launches; normal resource API responses therefore do not gain the diagnostic field.

The WMI COM-proxy release and its regression test remain in place, and the Windows CPU sampler fallback is now verified, but **the leak must not be declared fixed**. The next installed run must identify which resource substage accumulates handles. If all stages are flat while the whole backend still grows, widen instrumentation to the API middleware/WSGI/ASGI lifetime and background timer/task paths. The original GUI freeze remains unreproduced.

The previous CI docstring failure was the weighted consensus example's binary-float display (`0.8750000000000001` vs `0.875`); the example is now rounded to three decimals. The only unrelated overall-CI failure on run 52936564218 is root Next.js web-console lint in `frontend/src/hooks/useJobTracking.ts` (the root web console, not the nested Tauri Studio frontend). The Studio frontend, API tests and Windows Tauri compile/install/soak lanes passed on that run.


The stage-profile gate is fail-closed: on an installed soak with the CI flag enabled, at least one system-resource response must exist, every response must have one captured profile, and all seven stage boundaries must be numeric. A passing report can no longer silently omit the resource-route attribution data.

## Part37 Phase 1 — resource-profile capture wiring correction (2026-12-31)

The 45m19s installed-app artifact from run
[52936564218](https://github.com/MrMMA2004/pharma-ml-toolkit/actions/runs/52936564218)
is valid evidence of repeated handle growth (backend raw handles 1,196 → 7,776),
but it is **not** a stage-attribution run. Its source SHA was
\`b8b3d2dbc39900e287c285d78775798796bf7f09\`, before the CI-only route profiler
was added; the archived acceptance JSON contains 1,331 resource responses
but no per-response \`resource_profile\` samples. The installed workload itself
reported 45m19s, 233 resource samples, 22 scientific cycles and 22 Top-K
cycles, with no API, page or console errors.

Inspection of the newer profiler path found a separate evidence-collection
defect: the backend route emitted \`resource_profile\`, and the CI workflow
set \`PHARMAML_RESOURCE_PROFILE_HANDLES=1\`, but the installed Playwright
response listener neither incremented the current \`systemApiRequests\`
counters nor decoded the resource response body. Consequently the new
\`resourceHandleProfileSamples\` array could never be populated, so the
fail-closed stage-attribution gate could not succeed.

This change restores response counting for both resource and compute-scheduler
endpoints, decodes each successful resource response, captures its seven
boundary values, and records explicit errors for missing/invalid profile
payloads. The Windows acceptance gate now waits for either a captured profile
or an explicit capture error for every resource response and fails with the
recent error details. An API test pins the Windows-only route response shape;
a checkout-only source guard pins the browser response-to-report wiring.

**Verification boundary:** the canonical router CLI, RED/GREEN pytest cycle,
and local Node/pytest checks could not run because this GitHub connector session
has no repository checkout or execution environment. The router and selected
Skills were read; the required fresh Python/Windows CI run is still pending.
No handle-leak root cause is claimed, and Phase 1 remains **BLOCKED** until a
new installed 45-minute run captures complete per-stage deltas and the
responsible resource-route stage is identified.

## Part37 Phase 1 — first installed per-stage handle attribution (2027-01-01)

The installed MSI acceptance artifact from run
[53176284015](https://github.com/MrMMA2004/pharma-ml-toolkit/actions/runs/53176284015)
contains 122 per-request Windows resource profiles. The backend handle count
rose from 929 at the first `before_job_manager` sample to 1,729 at the final
`after_gpu` sample (+800). The same report records zero API failures, page
errors and console errors; the run stopped later at the nested-validation
first-fold UI wait, so it is not a completed installed soak.

The stage deltas localize the repeated growth:

| Resource-route stage | Samples | Positive / negative / zero | Median handle delta | Mean handle delta |
|---|---:|---:|---:|---:|
| JobManager listing | 122 | 0 / 0 / 122 | 0 | 0 |
| Host sampling before temperature | 122 | 1 / 0 / 121 | 0 | 0.78 |
| CPU-temperature probe path | 122 | 121 / 0 / 1 | +9 | +9.62 |
| Remaining system response | 122 | 0 / 0 / 122 | 0 | 0 |
| Backend process sampling | 122 | 0 / 121 / 1 | -4 | -3.97 |
| GPU probe | 122 | 0 / 1 / 121 | 0 | -0.02 |

The CPU-temperature stage is the only repeatedly positive stage. On Windows,
the adapter falls back from psutil's unsupported CPU sensor API to the WMI
thermal-zone probe. The profile therefore identifies the CPU-temperature
probe path as the current source of handle growth; it does not yet identify
which internal COM/WMI object or runtime operation retains the handles.

**Mitigation added on the installed-Windows branch:** the default CPU-temperature
probe cadence is now 60 seconds on Windows, while Linux/macOS keeps the existing
2-second cadence. Explicit caller-supplied intervals remain respected. A
regression test pins the Windows cadence and verifies two resource-monitor
polls inside that interval invoke the WMI fallback only once.

**Verification boundary:** this is a cadence mitigation, not a claim that the
COM/WMI handle leak is fixed. The latest installed MSI must be rebuilt and
profiled again. The next acceptance report must show the same per-stage
breakdown across the full soak; if positive CPU-temperature stage deltas remain,
investigate persistent WMI/COM provider lifetime rather than widening the
polling interval again. The original GUI freeze remains unreproduced.
