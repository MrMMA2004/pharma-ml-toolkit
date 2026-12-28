# PART 35 — Implementation Report (in progress)

- **Branch**: `feat/scientific-platform-modernization-part35`
- **Base / starting SHA**: `60f46fd0448f88c7214431a2c8b7d078936788c5` (origin/main, r760)
- **Date**: 2026-12-25
- **Scope completed in this delivery**: PART 0 (preflight, skill routing,
  baseline/issue register), PART 1 (stat-matrix input safety, the
  capability-to-producer matrix, aligned 9-column stat matrix cap across
  UI/client/server/tests/docs, shared stage-block applicability guards,
  producer chart policy, the bounded 200×9 pairgrid/clustermap benchmark,
  and the dedicated Phase 1 Playwright CI job), and the start of PART 2
  (demo-data catalog honesty and Visualization workspace demo coverage).
  Parts 3–4 are not started; the remaining Phase 1 verification items are
  listed as explicit gaps below.

## 1. Starting repository state

- `origin/main` fetched at `60f46fd0` (r760). The prompt's observed HEAD
  `5baf63c5` (r758) is an ancestor; 123 commits landed between the prompt's
  observation and the fetched main.
- A new branch `feat/scientific-platform-modernization-part35` was created
  from `origin/main`.
- Working tree: only untracked earlier-session scratch artifacts
  (`scratch/*.png`, `scratch/screenshots_r725/`, `scratch/studio_relay_r725.mjs`);
  they were not committed.
- Skills routed with the canonical router
  (`python3 .agents/skills/pharmaml-skill-router/scripts/route.py ...`):
  `architecture-audit`, `writing-plans`, `test-driven-development`,
  `verification-before-completion`, `stage-visualization` (optional),
  `react-patterns`, `frontend-a11y` (recommended), `react-performance`
  (optional), `performance-profiling`.
  Completely read for this delivery: `stage-visualization`,
  `export-pipeline`, `architecture-audit`, `performance-profiling`,
  `demo-data-validation`.

### Baseline defects named in the prompt

Both named baseline CI failures are already resolved on current `origin/main`
(verified from source and CI configuration; not re-run in this sandbox):

1. **Studio Playwright destructive button dark-mode colour**:
   `frontend/e2e/fullstack-datasets.spec.ts` now compares the confirm button
   background against the resolved `--color-destructive` token in both themes
   and polls (`expect.poll`, 2 s) for the `transition-colors` interpolation to
   settle before asserting. The token itself is `#e56a71` in `.dark`
   (`frontend/src/styles/globals.css`). The assertion is not weakened.
2. **Tauri Windows `resources\backend` missing**:
   `.github/workflows/ci.yml` has a dedicated "Stage the Tauri resources
   placeholder" step (creates `src-tauri/resources/backend`) before the
   compile-only `cargo build`; the release lane stages the real sidecar at
   step 14 (`windows-release.yml`).

CI on main is recorded green in the r759/r760 close-out commit messages
(CI run 51835044430, Windows Release run 51834883872). These were not
independently executed here.

## 2. Phase 1 visualization improvements (this increment)

### Changes

- **Bounded matrix work for the stat family** — Phase 1 §1.5/§1.9:
  - `src/pharmaml/api/routes/visualization.py`: added
    `_MAX_STAT_MATRIX_COLUMNS = 9`; `/visualization/stat` returns a typed
    422 when a `clustermap`/`pairgrid` matrix is wider than 9 columns,
    matching the frontend Imported-dataset column bridge and preventing
    O(columns²) pair-grid panels / unbounded UPGMA seriation from a pasted or
    API-crafted matrix. Updated the catalog prerequisite text to
    "2–200 rows x 2–9 columns".
  - `frontend/src/services/visualization/client.ts`: added
    `STAT_MATRIX_MAX_COLUMNS = 9` and a matching pre-flight check in
    `assertStatMatrixBounds`.
  - **Cap alignment across all carriers** (this increment):
    - `frontend/src/features/visualization/VisualizationPage.tsx`: the
      registered-dataset matrix bridge no longer slices to 8 columns
      (`picked.slice(0, 8)` removed); the multi-select, the batch request,
      the checkbox disable threshold, the lane pre-flight and the fieldset
      legend all use `STAT_MATRIX_MAX_COLUMNS`. The Imported-dataset lane
      keeps its 2–9 numeric-column selection with the 10th checkbox disabled.
    - `frontend/src/services/i18n/en.ts` and `fa.ts`: the bridge hint now
      says "2–9 numeric columns" / "۲ تا ۹" instead of 2–8.
    - `frontend/src/components/workflow/StageVisualizationDownload.tsx`:
      the shared stage block now bounds its backend stat matrix to
      `STAT_MATRIX_MAX_COLUMNS` columns × `STAT_MATRIX_MAX_ROWS` rows and
      discloses any clamp ("Using the first 9 of 12 complete numeric
      columns and the first 200 of 205 rows (the stat matrix cap: …)").
      The matrix orientation was corrected to one matrix row per result row
      (rows are observations, columns are the selected numeric columns),
      with matched row/column labels; before this, the block transposed the
      matrix and >9 result rows would have tripped the server's width cap.
- **Shared stage-block applicability guards** — Phase 1 §1.4:
  - `StageVisualizationDownload.tsx` now offers a backend stat chart only
    when the producer result carries the fields the engine requires:
    - histogram/box/ecdf: at least 4 finite numeric values in the selected
      numeric column (not merely 4 table rows);
    - regression: two distinct numeric columns and at least 4 aligned finite
      x/y pairs; rows with a null in either column are excluded from the
      pair instead of independently filtered (which could misalign x and y);
    - pairgrid/clustermap: at least 2 complete numeric columns and 2 rows
      within the 9 × 200 cap.
  - Inapplicable charts are not listed; a view that becomes inapplicable
    after rows change states the missing field requirement honestly.
- **Producer chart policy** — Phase 1 §1.1/§1.4: `StageVisualizationDownload`
  now blocks backend distribution/regression/matrix charts for selection,
  catalog and configuration producers (`NON_OBSERVATIONAL_STAGE_SUFFIXES`:
  e.g. `select-dataset`, `select-algorithm`, `select-architecture`,
  `configure-*`, `engine`, `target-features`, `preprocess`). Their rows are
  registry/catalog/config records, not observations. Table and local charts
  remain; observation producers such as `machine-learning:train` keep the
  guarded backend charts.
- **Capability-to-producer matrix** — Phase 1 §1.4:
  `docs/QA/PART35_VISUALIZATION_CAPABILITY_MATRIX.md` maps each plot family /
  route to its legitimate producer operations and applicability conditions,
  grounded in the `viz/*` engines, `routes/visualization.py`, the frontend
  stage registries, and `STAGE_COVERAGE_STATUS.json` (110 producers / 147
  operations; 106 PASS, 4 NOT_APPLICABLE). Appendix A now accounts for every
  producer and every operation: producers listed in §§1–9 carry dedicated
  capability rows, and the remaining operations are marked shared-block only
  under the §1 result-field guards or informational (NOT_APPLICABLE).
- **Tests added/updated**:
  - `tests/api/test_visualization_stat_matrix.py` — 9-column matrix accepted
    for both kinds; 10-column matrix refused 422 with "at most 9 columns,
    got 10" / "bounded pairwise work".
  - `frontend/src/services/visualization/__tests__/client.test.ts` —
    boundary test for the client constant/pre-flight and classifier mapping
    of the server cap message to the matrix lane.
  - `frontend/src/features/visualization/__tests__/DatasetColumnBridge.test.tsx`
    — bridge selects all 10 columns, state clamps to 9, batch request carries
    9 columns, and the note reports "9 columns × 4 of 4 rows".
  - `frontend/src/features/visualization/__tests__/StatDatasetLane.test.tsx`
    — Imported-dataset lane legend says 2–9, the 10th checkbox is disabled at
    9 selected, and the 9-column matrix pull succeeds.
  - `frontend/src/components/workflow/__tests__/StageVisualizationDownload.serializers.test.tsx`
    — 4 applicability tests: 9-column clamp + orientation + disclosure;
    200-row clamp + disclosure; regression aligned-pair exclusion and
    distinct-column default; inapplicable charts hidden and explained.
  - `tests/test_part35_viz_applicability.py` (new, 7 tests) — source-drift
    guard for the 9-column cap across server/client/page/shared block/i18n/
    docs, capability-matrix producer/operation references against
    `STAGE_COVERAGE_STATUS.json`, full producer/operation coverage (all 110
    producers and 147 operations named), all six stat kinds/engines,
    stage-inventory operation completeness, the shared block's applicability
    guards, and drift between the non-observational producer policy, the
    inventory, and the capability-matrix policy rows.
  - `StatDatasetLane.test.tsx` also pins regression missing-cell alignment
    and the disclosure text "4 aligned pairs · 1 row(s) excluded for
    incomplete/non-numeric pairs".

### Re-verified existing Phase 1 contracts (no change needed)

- Stage coverage builder: `python3 tools/build_stage_coverage.py --check`
  → "stage coverage current: 110 producers across 10 workflows; 147
  operations; {'PASS': 106, 'NOT_APPLICABLE': 4}".
- Imported-dataset stat lane (six families, aligned batch columns, null
  exclusion, truncated pairing, non-finite 422s) — 24 pre-existing tests,
  now 28 passed with the 4 cap tests.
- `tests/test_frontend_viz_stat_kinds.py` drift guard — 6 passed.

### Bounded matrix benchmark (Phase 1 §1.5 evidence)

Run in the Linux sandbox with the temporary venv (Python 3.12, numpy 2.5.5,
matplotlib 3.11.2, seaborn 0.13.2). Direct engine call with `path=` set (PNG
render included), seed 7, `rng.normal(size=(200, 9))` matrix and labels:

| Kind | Shape | Elapsed | PNG bytes | Max RSS before → after |
| --- | --- | --- | --- | --- |
| `plot_pairgrid` | 200 rows × 9 cols (81 panels) | 4.257 s | 822,273 | 128,756 → 259,604 KB |
| `plot_clustermap` | 200 rows × 9 cols | 1.732 s | 141,797 | 259,604 → 259,604 KB |

The pairgrid run includes first-call matplotlib warm-up and raised the
process peak RSS by ~128 MB; the clustermap run added no new peak. This is a
single-run bounded observation in the sandbox, not a Windows frozen-runtime
measurement and not a before/after speedup claim.

### Commands run and results

| Command | Result |
| --- | --- |
| `PYTHONPATH=src /tmp/p35venv/bin/python -m pytest tests/test_part35_viz_applicability.py tests/api/test_visualization_stat_matrix.py tests/api/test_statplots_imported_dataset.py tests/test_frontend_viz_stat_kinds.py -q -o addopts=""` | 41 passed (7 new applicability/cap guard tests) |
| `ruff check tests/test_part35_viz_applicability.py src/pharmaml/api/routes/visualization.py tests/api/test_visualization_stat_matrix.py` | All checks passed |
| `npx vitest run src/services/visualization/__tests__/client.test.ts src/features/visualization/__tests__/DatasetColumnBridge.test.tsx src/features/visualization/__tests__/StatDatasetLane.test.tsx src/features/visualization/__tests__/StatMatrixKinds.test.tsx src/components/workflow/__tests__/StageVisualizationDownload.serializers.test.tsx src/features/datasets/__tests__/DatasetsPagePlumbing.test.tsx` | 55 passed across 6 files (StageVisualizationDownload serializers 14, incl. producer policy test) |
| `npx tsc --noEmit` (frontend) | exit 0 |
| `python3 tools/build_stage_coverage.py --check` | exit 0 |
| Bounded benchmark script (200×9 pairgrid/clustermap, PNG render) | recorded in table above |

Environment: Linux sandbox, Python 3.12, Node 24, temporary venv
`/tmp/p35venv` with `pytest`, `httpx`, `matplotlib 3.11.2`, `seaborn 0.13.2`
over system FastAPI 0.168.4 / pandas 3.1.2 / numpy 2.5.5. Pin drift from
`requirements.txt` (FastAPI/pandas/numpy/matplotlib versions) is a
limitation of this verification run.

## 3. Demo Data improvements (Phase 2 complete)

A fresh audit of the shipped demo data and catalog found no CSV byte drift:
`tools/build_example_data.py --check` exits 0 (47 files byte-identical, 49
owned, no orphans; the two docking audit cases remain the documented
`08_benzocaine` MISSING_LOG and `10_nicotine` INCOMPLETE). The audit found
catalog honesty and discoverability gaps, fixed in
`src/pharmaml/api/routes/samples.py` and the regenerated
`examples/samples_manifest.json`:

- Disclosed synthetic origin and anonymised `descr_*` features (not computed
  from structures) for `qsar-regression`, `qsar-multiclass`,
  `walkthrough-classification`, `walkthrough-multiclass`,
  `cellline-expression`, `cellline-screen`, and `pk-profile`.
- Corrected the AMR cohort description: 8 isolates, 16 AST observations
  across 8 antimicrobials (variable per-isolate panels), not "8 x 8".
- Disclosed the two planted invalid SMILES rows in `screening-library`.
- Tagged nine tabular demos plus the `pk-profile` series with the
  `visualization` workflow so the Visualization demo picker offers table and
  series data, not only PDB/PDBQT text files.

Pinned by `tests/test_part35_demo_data.py` (4 new tests). The manifest was
regenerated with `tools/build_samples_manifest.py` (20 entries). Phase 2 was
completed with the full 48-file audit, negative-fixture guards, and the
scaffold-diversity fix recorded in §8a, §8b, and
`docs/QA/DEMO_DATA_SCIENTIFIC_QA.md`.

## 4. Architecture improvements (Phase 3 started and verified)

Baseline fresh measurement before this increment: 407 modules / 1085 edges /
0 cycles / 0 forbidden-direction edges; connection audit paths 249 / ops 256 /
schemas 190 / sites 300 / connected 255 / backend_only 1 / unclassified 0 /
contract_gap 0 / orphans 0 / parity True. After: **408 modules / 1087 edges /
0 cycles / 0 forbidden-direction edges**, same connection-audit counts and
parity. The one new module is `pharmaml.runtime.workloads` (stdlib workload
profile table); `runtime.jobs` now resolves a profile for every manager
submit, and `runtime.compute_scheduler` shares the unified memory probe in
`utils.resources`. Full tables, large-module review, frontend review, and
resource-provider notes are in `docs/QA/ARCHITECTURE_METRICS.md` and §8b.

## 5. Performance improvements (Phase 3 measured, no speedup claimed)

The matrix cap is an input-safety bound, not a measured speedup. In this
increment no performance optimization was made; the existing bounded
benchmark battery was re-run at the 4-CPU / 8 GiB / no-GPU sandbox and all 7
lanes pass their fences (`csv_150k` 0.03 s, `wide_profile_5kx512` 0.69 s,
`fit_cv_rf` 28.67 s, `parallel_fit_njobs2` 15.00 s, `predict_150k` 0.81 s,
`scatter_150k` 0.40 s, `heatmap_64` 0.08 s); stress suite 9 passed, 1
skipped. No before/after speedup claim is made; details and limits are in
`docs/QA/ARCHITECTURE_METRICS.md` and §8b.

## 6. Scientific capability improvements

Phase 4 started (2026-12-26) with the §4.1 capability discovery audit, then
slice 1 delivered the SAR vertical. `pharmaml.ml.sar` (matched molecular
pairs, activity cliffs, transformation deltas, R-group decomposition) is
now wired through `POST /api/v1/chemistry/sar/mmp` and
`POST /api/v1/chemistry/sar/rgroups`, the refreshed OpenAPI contract and
generated TypeScript types, typed `chemistryApi.sarMmp`/`sarRgroups` parsers,
and `SarPanel.tsx` mounted in the Datasets Clean stage. R-group decomposition
returns the engine's typed RDKit refusal as a 422 when RDKit is absent — the
route never returns an empty table on refusal. Verified with
`tests/api/test_chemistry_sar.py` (9 passed, 1 RDKit-only skipped),
`tests/test_frontend_sar.py`, `tests/test_frontend_services.py`,
`SarPanel.test.tsx` (3 passed), `npx tsc --noEmit`, `npm run build`, and
`tools/connection_audit.py --check` (zero gaps, zero orphans). No browser run
was done. The audit is in `docs/QA/PART35_PHASE4_CAPABILITY_MATRIX.md`: it classifies every 4.2-4.10
area from actual source (engine, API, UI, tests) and finds the highest-value
gaps are existing engine-only capabilities that lack API/UI wiring — SAR
(`ml/sar.py`, 33 tests), scaffold network (`ml/scaffold_network.py`),
similarity scan/campaign (`chem/similarity.py`), and active learning
(`ml/active_learning.py`). Missing at source: transporter prediction,
multi-task learning, chemosensitizer prioritisation, and external
connectors. The implementation queue starts with the SAR vertical slice.

Slice 2 (2026-12-27) delivered the scaffold-network vertical.
`pharmaml.ml.scaffold_network` (Bemis–Murcko exact scaffolds plus generic
topologies, honest invalid and acyclic accounting) is now wired through
`POST /api/v1/chemistry/scaffold-network`, the refreshed OpenAPI contract
(252 paths, 193 schemas) and generated TypeScript types, typed
`chemistryApi.scaffoldNetwork` parser, and `ScaffoldNetworkPanel.tsx` mounted
in the Datasets Clean stage next to `SarPanel`. The route returns the engine's
typed RDKit refusal as a 422 when RDKit is absent, never an empty network.
Verified with `tests/api/test_chemistry_scaffold_network.py` (5 passed, 1
RDKit-only skipped), `tests/test_frontend_scaffold.py`,
`tests/test_frontend_services.py`, `ScaffoldNetworkPanel.test.tsx`,
`npx tsc --noEmit`, `npm run build`, and `tools/connection_audit.py --check`
(zero gaps, zero orphans). No browser run was done.

Slice 3 (2026-12-27) delivered the similarity scan/campaign vertical.
`pharmaml.chem.similarity` (Tanimoto scan and chunked campaign) is now wired
through `POST /api/v1/chemistry/similarity/scan` (the target is an explicit
SMILES list or one dataset's SMILES column; `mode=scan` calls
`similarity_scan` and `mode=campaign` calls `run_similarity_campaign`), the
refreshed OpenAPI contract (253 paths, 194 schemas) and generated TypeScript
types, typed `chemistryApi.similarityScan` parser, and `SimilarityPanel.tsx`
mounted in the Datasets Clean stage. The route returns the engine's typed
RDKit refusal as a 422 when RDKit is absent, never an empty result. Verified
with `tests/api/test_chemistry_similarity.py` (10 passed, 1 RDKit-only
skipped), `tests/test_frontend_similarity.py`, `tests/test_frontend_services.py`,
`SimilarityPanel.test.tsx`, `npx tsc --noEmit`, `npm run build`, and
`tools/connection_audit.py --check` (zero gaps, zero orphans). No browser run
was done; checkpoint persistence is not exposed by the synchronous route.

Slice 4 (2026-12-27) delivered the active-learning vertical.
`pharmaml.ml.active_learning` (the §14.1 query loop) is now wired through
`POST /api/v1/ml/active-learning/query`, the refreshed OpenAPI contract
(254 paths, 195 schemas) and generated TypeScript types, typed
`mlApi.activeLearningQuery` parser, and `ActiveLearningPanel.tsx` mounted in
the Datasets Clean stage. The route takes one labeled dataset and one pool
dataset, ranks candidates with a real query strategy, and returns the
retention set plus per-molecule rationale; it never fabricates labels.
Because the engine runs without RDKit, `tests/api/test_active_learning_api.py`
(12 passed, 0 skipped) exercises the real query path end to end. Verified
also with `tests/test_frontend_active_learning.py`,
`ActiveLearningPanel.test.tsx` (3 passed), `tests/test_ml_workspace.py`,
`npx tsc --noEmit`, `npm run build`, and `tools/connection_audit.py --check`
(zero gaps, zero orphans). No browser run was done; label import and retrain
remain a library API.

Slice 5 (2026-12-27) added the active-learning label-import vertical over a
server-side run store. `POST /api/v1/ml/active-learning/import-labels` takes
`run_id` from a real query answer plus measured labels for that run's
exported IDs; `ActiveLearningRunStore` (`runtime/stores.py`,
`app.state.active_learning_runs`) keeps the live loop and the exported-ID
ledger, and the route checks every ID before calling the engine's
`import_experimental_labels`. Unexported, cross-run, duplicate, and
already-imported IDs are typed 422 refusals with no row moved; a null label
is skipped. The contract was refreshed (255 paths, 197 schemas), the typed
`mlApi.importActiveLearningLabels` parser and the panel's run-ID + label
import UI were added, and API tests cover the real engine path with no
skips. `npx tsc --noEmit`, `npm run build`, focused Vitest suites, contract
and source-pin tests, and `tools/connection_audit.py --check` passed. A
manual dev-server view in the preview browser showed all four Datasets Clean
stage panels, returned 10 real candidates with a run ID, imported one
measured label plus one blank value (reporting 25 labeled / 19 pool rows),
and showed the API 422 refusal for an unexported ID. Retrain after import
remains a library API; no automated Playwright spec was added.

Slice 6 (2026-12-27) closed the active-learning loop with
`POST /api/v1/ml/active-learning/retrain`. The route calls the engine's own
`loop.retrain()` on the live loop stored in `ActiveLearningRunStore`; the
store records the retrained round and the imported-label count at that
retrain. A run with no imported labels yet, or with no new labels since the
last retrain, gets a typed 422 refusal. The contract was refreshed (256
paths, 198 schemas), `mlApi.retrainActiveLearning` and the panel's retrain
button/summary/refusal were added, and the docs updated. Verified: API tests
(28 passed, no skips; includes a follow-up query in round 1 that sees the
imported class), `ActiveLearningPanel.test.tsx` (7 passed),
`tests/test_frontend_active_learning.py`, contract/services/ML workspace
tests, `npx tsc --noEmit`, `npm run build`, focused Vitest suites, and
`tools/connection_audit.py --check` (zero gaps, zero orphans). No browser or
Windows run was done for this slice.

## 7. Integrated research workflows

Phase 4 started (2026-12-26). The audit recorded in
`docs/QA/PART35_PHASE4_CAPABILITY_MATRIX.md` classifies the workflow engine,
templates (including `docking-md`), run/lineage records, and report exports
as present, and records the remaining gap: there is no single typed
cross-workspace compound -> docking -> MD -> PK/PD -> report contract yet.

## 8. Testing and verification

See the command table above. Phase 1 browser verification now has a dedicated
GitHub Actions job, `studio-playwright-phase1` in `.github/workflows/ci.yml`.
It installs Chromium with `npx playwright install --with-deps chromium`, builds
the frontend, runs the boot and full-stack Playwright configs, and uploads
failure traces/screenshots. A new full-stack spec,
`frontend/e2e/fullstack-phase1-visualization.spec.ts`, visits all ten
workspaces without page errors and checks that the Datasets Inspect stage
renders the shared visualization + download block with CSV export. Pinned by
`tests/test_part35_ci_playwright.py` (2 tests). The job has not run yet in
this session.

Not executed here:

- Playwright browser runs (`libnspr4`/`libGL` absent in this sandbox; the CI job
  above is the runner for them).
- Windows frozen sidecar / installer builds and installed-GUI checks.
- Full toolkit and full frontend batteries (only focused lanes run).

Phase 2 checks run in this session:

| Command | Result |
| --- | --- |
| `python tools/build_example_data.py --check` | exit 0 (47 byte-identical files, verify pins passed) |
| `python tools/build_samples_manifest.py --check` | wrote 20 entries, exit 0 |
| `PYTHONPATH=src /tmp/p35venv/bin/python -m pytest tests/test_part35_ci_playwright.py tests/test_ci_trigger_contract.py tests/test_reproducible_gates.py -q -o addopts=""` | 12 passed |
| `PYTHONPATH=src /tmp/p35venv/bin/python -m pytest tests/test_part35_demo_data.py tests/test_database_audit.py tests/test_cellline_examples.py tests/test_data_provenance.py tests/api/test_samples.py tests/api/test_samples_packaging.py -q -o addopts=""` | 93 passed (4 new catalog tests; meeko/gemmi installed in the temp venv) |
| `ruff check src/pharmaml/api/routes/samples.py tests/test_part35_demo_data.py tests/test_part35_ci_playwright.py` | clean |
| `npx tsc --noEmit` (frontend, includes the new e2e spec) | exit 0 |

## 8a. Phase 2 — Demo Data Quality, Diversity, and Reproducibility (complete)

Status: **implemented and verified on the shipped assets** (2026-12-25).
All 48 files under `examples/data/` were audited with RDKit 2026.09.3,
the builder's `--check`, biology response audit/loader, docking completion
scanner, and the manifest check. Full per-asset before/after table (rows,
columns, missing, duplicates, unique canonical SMILES, invalid molecules,
target distributions, units, generator/seed, provenance, workflow usability,
tests) is in `docs/QA/DEMO_DATA_SCIENTIFIC_QA.md`.

Key findings and fixes in this phase:

- Catalog honesty + workflow tagging (commit `9cae7a28`): synthetic
  disclosure, AMR count correction (16 observations / 8 isolates / 8
  antimicrobials), screening-library planted rows disclosed, visualization
  tags, manifest regenerated (20 entries).
- New `tests/test_part35_demo_audit.py` (7 tests) pins: planted cell-line
  fixture trips `audit_response_table` and collapses to 184 rows; screening
  library drops rows 78/79 verbatim; shipped docking campaign is 12 OK +
  `08_benzocaine` MISSING_LOG + `10_nicotine` INCOMPLETE (`scan_docking_directory`
  never returns OK for it); AMR rows all `SYNTHETIC_DEMO` with method-specific
  units; canonical 23-line/11-tissue panel is distinct from the auxiliary
  24-line/10-tissue generator (documented, not merged); molecular/cell-line
  diversity baselines.
- Audited distinction: `examples/make_synthetic_cellline_data.py` is an
  intentionally separate standalone generator (24 lines / 10 tissues; default
  planted run 193 rows), not a second conflicting generator of shipped data.
  Canonical shipped files are owned by `tools/build_example_data.py`.
- **Scaffold diversity limitation found in Phase 2, fixed in Phase 3**: `qsar_classification.csv`
  had only 2 Bemis-Murcko scaffolds; the decorated generator now samples 18
  aromatic cores round-robin, giving 18 scaffolds in both
  `qsar_classification.csv` and `walkthrough_compounds.csv`. Shipped data,
  manifest, and affected notebook outputs/twins were regenerated (§8b).

Phase 2 verification commands (final run):

| Command | Result |
| --- | --- |
| `PYTHONPATH=src /tmp/p35venv/bin/python -m pytest tests/test_part35_demo_audit.py tests/test_part35_demo_data.py tests/test_database_audit.py tests/test_cellline_examples.py tests/test_data_provenance.py tests/test_notebook_variants.py tests/test_amr_domain.py tests/test_docking.py -q -o addopts=""` | 242 passed |
| `PYTHONPATH=src /tmp/p35venv/bin/python -m pytest tests/test_features.py -q -o addopts=""` | 126 passed, 3 skipped |
| `PYTHONPATH=src /tmp/p35venv/bin/python -m pytest tests/api/test_samples.py tests/api/test_samples_packaging.py -q -o addopts=""` | 39 passed |
| `/tmp/p35venv/bin/python tools/build_example_data.py --check` | exit 0 (47 byte-identical files, verify pins pass) |
| `/tmp/p35venv/bin/python tools/build_samples_manifest.py --check` | 20 entries, exit 0 |
| `ruff check tests/test_part35_demo_audit.py` | clean |

Not executed in the Phase 2 pass: full notebook re-execution; the three
notebooks affected by the Phase 3 data change were re-executed in Phase 3
(§8b). The Phase 1 browser and Windows gaps below remain open.

## 8b. Phase 3 — Architecture and Performance (implemented in this increment)

Status: **implemented and verified on this sandbox** (2026-12-25; frontend
lazy-page increment, docstring alignment, and MLPage specialist lane split
added 2026-12-26). Detailed baseline/after tables, submit-site
classification, frontend/large-module review, and benchmark details are in
`docs/QA/ARCHITECTURE_METRICS.md`.

Changes:

- **Scaffold diversity**: `tools/build_example_data.py` now uses 18 aromatic
  cores and round-robin candidate streams (mono- then di-substituted), so
  `qsar_classification.csv` and `walkthrough_compounds.csv` each span
  **18 Bemis-Murcko scaffolds** (was 2 and 7). Builder verify pins >= 10
  scaffolds; data + `samples_manifest.json` regenerated; `complete_ml_workflow`,
  `complete_deep_learning_workflow`, and `pharmaml_walkthrough` re-executed
  and their no-output twins re-synced; `tests/test_part35_demo_audit.py`
  updated to require >= 15 scaffolds.
- **Workload-aware resource admission**: new
  `src/pharmaml/runtime/workloads.py` classifies all **43 `manager.submit` sites
  (41 distinct operations)** into 7 workload classes with per-profile default
  workers and conservative RAM reserves. `JobManager.submit` resolves the
  profile when no explicit `requested_workers` hint is given (ML/DL explicit
  hints still win and are clamped); `ComputeScheduler.admit` accepts
  `base_memory_bytes`, `workload`, and `gpu_capable`, records honest GPU
  limitations in telemetry, and keeps visible clamp/refusal behavior.
- **Unified cross-platform memory probe**: `pharmaml.utils.resources` is now
  the single provider chain (cgroup/meminfo → POSIX sysconf → Windows
  `GlobalMemoryStatusEx` via stdlib ctypes → `unknown`/None).
  `ComputeScheduler` delegates to it and no longer duplicates a Linux-only
  probe; provider ordering and partial failures are tested.
- **Architecture/connection checks**: 408 modules / 1087 internal edges /
  0 cycles / 0 forbidden edges (was 407 / 1085 / 0 / 0); connection audit
  unchanged and passing; `docs/QA/R441_ARCHITECTURE_MEASUREMENTS.json`
  regenerated; runtime exact-graph boundary tests updated for
  `runtime.workloads` and the shared probe dependency.
- **Docstring alignment**: `runtime/jobs.py` (module, `JobManager`, `submit`)
  and `runtime/compute_scheduler.py` (module, `admit`) now describe automatic
  workload-profile admission, explicit hint override, conservative base-memory
  reserve, workload/GPU-limitation telemetry, and the shared memory probe.
- **Large modules/routes**: reviewed with responsibility evidence; no route
  split was justified (adapters already delegate to application use cases).
  `MLPage.tsx` was partially split in the follow-up lane increments below
  (14,254 -> 10,000 lines; six specialist lanes, helper views, and the
  select-dataset/target-features stages extracted verbatim).
- **Frontend lazy workspace pages (measured bundle reduction)**:
  `frontend/src/app/workspacePages.ts` defines one `React.lazy` dynamic import
  per workspace page and `App.tsx` wraps the active page in `Suspense` with a
  localized loading status. `vite build` exit 0; initial production JS graph
  fell from **8,130.13 kB (gzip 2,312.75 kB)** to **1,171.36 kB (gzip
  349.99 kB)**; Plotly (4,840.90 kB) and Three.js (532.81 kB) are now lazy
  chunks not preloaded by the shell. This is bundle size only; browser
  startup/render profiling was not possible in this sandbox.
- **MLPage specialist lane split (source structure, no behavior change)**:
  `AdmetProfileLane.tsx`, `DtaLane.tsx`, `RepurposingLane.tsx`,
  `DrugResponseLane.tsx`, `PharmacogenomicsLane.tsx`, and
  `MultiobjectiveLane.tsx` now own their input/result state, handlers, and
  stage-result rows; `mlLaneParams.ts` shares the `ParamSpec` type.
  `MLPage.tsx` keeps stage gating, registry state/mount effects, and the
  workflow shell, and passes each `onResult` callback with the existing
  stage-result pattern. Production `vite build` (exit 0 before and after):
  ML lazy chunk 400.95 kB (gzip 83.11 kB) -> **405.63 kB (gzip 83.24 kB)**;
  initial JS graph unchanged at **1,171.36 kB (gzip 349.99 kB)**. The split
  is not a bundle-size or speed claim. New `MLPageLaneSplit.test.tsx` pins
  the imports/mounts; existing lane Vitest/i18n/ARIA tests and Python source
  pins were updated where they read moved source text.

- **MLPage helper-views and dataset-selection split (source structure, no
  behavior change)**: the shared `ErrorBanner` moved from `MLPage.tsx` into
  `MLPageHelperViews.tsx`; the `select-dataset` and `target-features` stage
  bodies moved into `DatasetSelectionLane.tsx` as `DatasetSelectionStage` and
  `TargetFeaturesStage`. `MLPage.tsx` keeps stage gating, registry state/mount
  effects, and the workflow shell, and passes the existing props/state through.
  Production `vite build` (exit 0 before and after): ML lazy chunk
  405.63 kB (gzip 83.24 kB) -> **406.98 kB (gzip 83.30 kB)**; initial JS
  graph unchanged at **1,171.36 kB (gzip 349.99 kB)**. Source size:
  434,773 bytes / 10,072 lines -> **430,985 bytes / 10,000 lines**.
  `MLPageHelperViews.tsx` is 49,436 bytes / 1,263 lines and
  `DatasetSelectionLane.tsx` is 6,422 bytes / 150 lines. New
  `MLPageDatasetSelectionLaneSplit.test.tsx` pins the imports and mounts;
  existing lane suites and Python source pins were updated where they read
  moved source text. Verification: `npx tsc --noEmit` exit 0; focused Vitest
  21 files / 105 tests passed; focused Python source pins 496 passed;
  `npx vite build` exit 0.

- **MLPage preprocess/split-CV, algorithm/hyperparameters, and train/evaluate
  split (source structure, no behavior change)**: the `preprocess` and
  `configure-split-cv` stages moved into `PreprocessSplitLane.tsx` as
  `PreprocessStage` and `SplitCvStage`; the `select-algorithm` and
  `configure-hyperparameters` stages moved into `AlgorithmHyperparametersLane.tsx`
  as `SelectAlgorithmStage` and `ConfigureHyperparametersStage`; and the
  `train` and `evaluate-predictions` stages moved into `TrainEvaluateLane.tsx`
  as `TrainStage` and `EvaluateStage`. `JobRunCard` moved into
  `MLPageHelperViews.tsx`. `MLPage.tsx` keeps stage gating, registry
  state/mount effects, and the workflow shell, and passes the existing
  props/state through. Production `npm run build` (exit 0 before and after):
  ML lazy chunk 406.97 kB (gzip 83.59 kB) -> **408.35 kB (gzip 84.02 kB)**;
  initial JS graph unchanged at **1,171.36 kB (gzip 349.99 kB)**. Source
  size: 417,265 bytes / 9,723 lines -> **395,689 bytes / 9,307 lines**.
  `TrainEvaluateLane.tsx` is 23,212 bytes / 488 lines. New
  `MLPageTrainEvaluateLaneSplit.test.tsx` pins the imports and mounts;
  existing lane suites and Python source pins were updated where they read
  moved source text. Verification: `npx tsc --noEmit` exit 0; focused Vitest
  79 files / 384 tests passed; focused Python source pins 6 passed;
  `npm run build` exit 0.

- **MLPage split completion (source structure, no behavior change)**: the
  remaining stage bodies (`explainability` + `multiresponse-regression` ->
  `ExplainabilityMultiresponseLane.tsx`; `experimental-design` + `export` ->
  `ExperimentalDesignExportLane.tsx`), the stage-result builder
  (`mlPageStageResult.ts`), the pure parsers/validators/samples
  (`mlPageParsers.ts`), and the `ML_STAGES` registry + `MLStageId` type
  (`mlStages.ts`) now live in focused modules. `MLPage.tsx` is 4,166 lines /
  152,259 bytes (was 14,254 lines when Phase 3 started). All stage bodies,
  the result builder, the parsers, and the stage registry are outside the
  page; it keeps state, effects, handlers, the stage gates/mounts, and the
  workflow shell. Each increment passed `npx tsc --noEmit`, focused Vitest and
  Python source pins, and `npm run build`; the ML lazy chunk is 422.01 kB
  (gzip 88.23 kB), so this is source structure only. Remaining Phase 3 gaps
  (browser profiling, Windows memory provider, GPU probe, CSV/Excel limits)
  stay open in `docs/QA/REMAINING_GAPS.md`.

Phase 3 verification commands (final run):

| Command | Result |
| --- | --- |
| `PYTHONPATH=src /tmp/p35venv/bin/python -m pytest tests/test_part35_phase3_admission.py tests/test_compute_scheduler.py tests/test_architecture_boundaries_r441.py tests/test_phase5_backends.py tests/test_phase4_performance.py tests/test_part35_demo_audit.py tests/test_database_audit.py tests/test_data_provenance.py tests/test_notebook_variants.py tests/api/test_contracts.py tests/api/test_compute_scheduler.py tests/test_connection_audit.py -q -o addopts=""` | 254 passed |
| `PYTHONPATH=src /tmp/p35venv/bin/python -m pytest tests/test_workflow_pipelines.py -q -o addopts=""` | 20 passed |
| `PYTHONPATH=src /tmp/p35venv/bin/python -m pytest tests/test_part35_phase3_admission.py tests/api/test_contracts.py tests/test_connection_audit.py -q -o addopts=""` | 29 passed |
| `PYTHONPATH=src /tmp/p35venv/bin/python -m pytest tests/test_notebook_variants.py tests/test_data_provenance.py -q -o addopts=""` | 129 passed |
| `/tmp/p35venv/bin/python tools/performance_benchmark.py --fences --report /tmp/phase3_performance.md` | exit 0, 7/7 lanes PASS |
| `PYTHONPATH=src /tmp/p35venv/bin/python -m pytest tests/test_stress_performance.py -q -o addopts=""` | 9 passed, 1 skipped |
| `/tmp/p35venv/bin/python tools/build_example_data.py --check` | exit 0 (verify pins pass) |
| `/tmp/p35venv/bin/python tools/build_samples_manifest.py --check` | 20 entries, exit 0 |
| `tools/architecture_metrics.py --pretty docs/QA/R441_ARCHITECTURE_MEASUREMENTS.json` | 408 files, 408 modules, 1087 edges, 0 cycles, 0 forbidden |
| `PYTHONPATH=src /tmp/p35venv/bin/python tools/connection_audit.py --check` | CHECK PASSED (parity True) |
| `ruff check` on changed Python files/tests | clean |
| `PYTHONPATH=src /tmp/p35venv/bin/python -m pytest tests/test_compute_scheduler.py tests/test_part35_phase3_admission.py -q -o addopts=""` | 23 passed |
| Focused Python App-shell/i18n source pins (`test_frontend_i18n.py`, `test_frontend_startup.py`, `test_frontend_resource_monitor.py`, `test_frontend_settings.py` with `-k`) | 6 passed, 400 deselected |
| `npx tsc --noEmit` (frontend) | exit 0 |
| `npx vitest run src/app/__tests__/App.test.tsx src/app/__tests__/workspaces.test.ts src/app/__tests__/stage_d_width_guard.test.tsx` | 18 passed |
| `npx vite build` (frontend) | exit 0; initial JS graph 1,171.36 kB (gzip 349.99 kB) vs 8,130.13 kB (gzip 2,312.75 kB) before; MLPage lane-split chunk 400.95 -> 405.63 kB (gzip 83.11 -> 83.24 kB), initial graph unchanged |
| `npx tsc --noEmit` after lane split | exit 0 |
| Focused MLPage lane Vitest suite (lanes, param tables, i18n/ARIA, `MLPageLaneSplit.test.tsx`, keyboard audit) | 20 files, 104 passed |
| Focused Python source pins after lane split (`test_frontend_i18n.py`, `test_chart_gui_wiring.py`, `test_ml_workspace.py`, `test_phase10_consistency.py`, `test_frontend_registry.py`, `test_frontend_glossary.py`, `test_frontend_multiresponse.py`, `test_frontend_rsm.py`, `test_frontend_model_evaluation.py`, `test_frontend_runs.py`, `test_frontend_settings.py`, `test_frontend_ml_ad_lanes.py`, `test_frontend_ml_drift.py`, run with `--noconftest`) | 496 passed |

Not executed here: real Windows memory-provider calls, GPU VRAM detection
(not probed by design), browser/frontend startup/render profiling, and the
full ten-chunk backend/frontend batteries. Residual items are tracked in
`docs/QA/REMAINING_GAPS.md`.

## 9. Remaining gaps (Phase 1 incomplete)

| Priority | Component | Evidence | Blocker | Next action |
| --- | --- | --- | --- | --- |
| P1 | Installed Windows GUI visualization verification (§1.11) | No EXE/MSI or frozen sidecar in this Linux environment | No Windows runner/PyInstaller build | Run Windows Release lane + `frozen_feature_probe.py --dist`; record per-family smoke results |
| P1 | Browser verification of the ten workflows (§1.10) | Playwright could not launch locally; dedicated `studio-playwright-phase1` CI job + `fullstack-phase1-visualization.spec.ts` added | Missing `libGL`/`libnspr4` and no root locally | Wait for a CI run of `studio-playwright-phase1` and record its per-workspace result |
| ~~P2~~ | Per-producer field-level applicability enforcement | **PARTIAL CLOSE 2026-12-26 (both windows unioned)**: (a) the non-observational producer policy (`NON_OBSERVATIONAL_STAGE_SUFFIXES` + `backendChartsAllowedForProducer`) blocks backend stat charts for selection/catalog/configuration stages whose rows are not observations, with its component test; (b) the source-verified producer result-schema registry (`frontend/src/services/visualization/producerSchemas.ts`, 21 producers) + shared-block disclosure/pre-selection + the drift guard in `tests/test_part35_viz_applicability.py` — the registry discloses the emission shape on every registered producer (catalog stages state their text-only shape while the charts stay policy-blocked), and the pre-selection applies only to observational producers whose rows carry the registered column | The remaining unregistered producers keep the generic §1 guards | Extend the registry producer-by-produducer as their row shapes are verified in the emitting pages' source |
| P3 | Regression row exclusion count disclosure verified in component tests only, not in a live browser | `StatDatasetLane.test.tsx` now asserts "4 aligned pairs · 1 row(s) excluded for incomplete/non-numeric pairs" and aligned x/y payload | Browser lane unavailable | Confirm in Playwright/fullstack lane |

## 10. Delivery

- Branch: `feat/scientific-platform-modernization-part35` (Phase 0-1),
  then absorbed into `main` on 2026-12-26 (merge `1f7d938b`, the
  absorb-then-delete invariant — the branch ref deleted post-merge).
- Commit/push: see the commit associated with this report (this delivery).
- Pull Request: not opened in this session (only commit + push requested).
- Release recommendation: do not treat Phase 1 as fully accepted until the
  Windows frozen-runtime and browser verifications above are executed.

## 11. The 2026-12-26 merge-tree increment (absorbed on main)

Delivered after the absorption, on the merged tree, in one session:

- **The P2 partial close — the per-producer result-schema registry**:
  `frontend/src/services/visualization/producerSchemas.ts` declares the
  emission shape of 21 source-verified producers (every entry verified
  against the emitting page's row assembly on the merge tree):
  per-model (`machine-learning:train` — cv_mean/cv_std/n_train_rows/
  fit_seconds), catalogs (`select-algorithm`, `algorithm-catalog`,
  `ad-method-catalog`, `pkpd:select-model`), metric-lists (`datasets:clean`,
  `datasets:split-leakage-audit`, `visualization:inspect`, DL
  `preprocess`/`validate`), configs (`deep-learning:configure-training`),
  dataset previews (`datasets:import/export/inspect/validate`,
  `pkpd:export`), registries (`machine-learning:select-dataset`,
  `deep-learning:select-dataset`), artifact lists (`visualization:compare`),
  predictions (`machine-learning:export`), and artifacts-only
  (`visualization:export`). The shared block discloses the shape
  (`data-producer-schema`) and pre-selects the producer's own numeric
  column when present. Tests:
  `frontend/src/services/visualization/__tests__/producerSchemas.test.ts`
  (4) + the serializers' disclosure block (3) + the Python drift guard
  `test_producer_schema_registry_pins_the_shared_block_only_producers`.
- **The stat-render digest cache (part34 Phase 4 §4.3 — large
  visualization paths)**: `routes/visualization.py` now carries a bounded
  per-app LRU (`_StatRenderCache`, 32 entries / 64 MiB) keyed by the
  canonical digest of every render-relevant request field. A repeat
  request re-registers the cached bytes as a fresh artifact (honest
  `render: cache-hit` meta) and skips the engine + PNG write. Measured on
  the 200×9 bounded matrix (single-process TestClient, Linux sandbox,
  Python 3.12): clustermap cold 1270 ms → hit ~10 ms (**127.9×**), pairgrid
  cold 2613 ms → hit ~10 ms (**249.5×**); the stats and sha256 are
  byte-identical between cold and hit. Tests:
  `tests/api/test_stat_render_cache.py` (6: hit identity, 422
  re-validation, stats-only no-cache, counters, digest coverage, bounds).
- **Architecture metrics regenerated (part34 Phase 2 §2.5)**:
  `tools/architecture_metrics.py` re-measured on the merged tree (407
  files / 407 modules / 1085 internal edges / 0 cycles / 0 forbidden
  edges — the stale `ml.py` line counts trued 1945 → 1948) and committed
  as `docs/QA/R441_ARCHITECTURE_MEASUREMENTS.json`; the
  `TestCommittedMeasurements` guard green.

## 3. Phase 4 closure note (2026-12-27)

Phase 4 vertical slices 2–6 are delivered and pushed (SAR, scaffold
network, similarity scan/campaign, active learning query/import/retrain).
The remaining queue items were re-audited against the actual engines:

- Transporter endpoints: no transporter model or labelled data policy
  exists; not fabricated.
- Multi-task learning: no engine module exists; not fabricated.
- Transfer/domain adaptation: delivered as a dataset vertical slice
  (Phase 4 follow-up). `POST /api/v1/ml/transfer/evaluate` wraps
  `ml/metalearn.py` over a family of >=2 registered datasets sharing
  one feature space, with one held-out task scored zero-shot / K-shot /
  from-scratch. Client (`mlApi.transferEvaluate`), `TransferPanel.tsx`
  in the Datasets Clean stage, generated contract/types, and tests
  (`tests/api/test_transfer_api.py`, `tests/test_frontend_transfer.py`)
  ship with it. Engine remains pure NumPy (no RDKit gate).
- External connectors: no connector client exists; offline-first cached
  import only, no mandatory online calls and no restricted data.

No further Phase 4 candidate has a real engine available in this
repository, so Phase 4 stops here rather than relabelling an existing
refit or fabricating a predictor.

## 11. Phase 5/6 close-out (2026-12-27)

Phase 5 (integrated research workflows) delivered on this branch:
`pkpd.nca` step + `pkpd.nca`-aware `docking-md-pkpd` template,
`pkpd.scenario` step + `pkpd-scenario` template, and
`ScenarioSummary`/`scenario_summary` in `pharmaml.pkpd.compartments`.
Phase 6 (security/observability/durability/docs/release) applied the Part 34
Phase 6 controls to those surfaces with no new code required; the full
record is in `docs/QA/PART35_PHASE6_RELEASE_AUDIT.md`. Verification:
connection audit 257 paths / 264 ops / 199 schemas, parity True, 0 gaps,
0 orphans; architecture metrics 408 files / 408 modules / 1094 edges /
0 cycles / 0 forbidden; Phase 6 durability pins 27 passed; threat-model and
CORS pins passed. RDKit/psutil-dependent pins remain environment-blocked
in this venv and are not treated as regressions.

## 12. Cross-workspace research pipeline contract (2026-12-27)

The part35 Phase 4 P2 gap is closed: `research-pipeline` is a built-in
workflow template chaining compound intake (import + standardization) ->
`docking.score` -> `md.timeseries` -> `pkpd.nca` + `pkpd.scenario` ->
`admet.scorecard` -> `report.generate`. Each edge is declared with its
port kind under `metadata["edge_contracts"]`; the handoff columns are
named in `metadata["handoff_note"]`. Evidence:
`tests/test_phase5_research_pipeline.py`. The template pins in
`test_workflow_engine.py`, `test_phase5_remaining.py`, and
`tests/api/test_workflow.py` were updated for the seventh template.
The backend presence audit also gained `collect_submodules("pharmaml")`
in the Windows sidecar spec plus its spec pin (see
`docs/QA/BACKEND_PRESENCE_AUDIT.md`).


## 13. Multi-task learning Studio connection (2026-12-28; r774)

The r773 backend-first multi-task delivery is now connected to the Studio
Machine Learning workspace. The Multi-Response Regression stage mounts a
dedicated masked-label panel without adding a redundant workflow stage.

Delivered:
- The frontend ML client consumes the generated MultitaskAnalyzeRequest DTO
  and strictly narrows the synchronous response, including the per-task
  mask, split counts, regression/classification metric keys, and nullable
  metric values.
- The panel selects one registered dataset, numeric feature columns, two or
  more numeric task columns, per-task regression/classification types, a
  test fraction, and a seed. Feature/task overlap is prevented in the UI.
- The result presents observed/missing label counts, complete/any/none row
  counts, per-task train/test label counts, and each task's own metrics.
  A task with zero labelled test rows is shown as not scored; null metrics
  remain null and are never rendered as invented zeroes.
- The UI states the scientific boundary: labels are not imputed, each task
  is fit independently, classification requires integer class codes, and
  the route's random row split is not scaffold/group/temporal/external
  validation. No shared-trunk or cross-task transfer claim is made.
- The connection audit no longer classifies the multi-task analyze operation
  as backend-only; the sole deliberate backend-only operation remains the
  Tauri host's authenticated shutdown route.

Added regression coverage:
- Frontend service tests pin the endpoint, generated request DTO, strict
  metric response parser, nullable metrics, and rejection of malformed
  metric values.
- Component tests exercise selection, request payload, result rendering,
  no-test-label disclosure, API refusals, and the empty-dataset state.
- Connection-audit and architecture pins now assert that only the Tauri
  shutdown operation remains backend-only.

Verification boundary: the repository connector can read and write GitHub
content but cannot execute the local Python, Vitest, TypeScript, Vite, Rust,
or Windows installer toolchains. The tests are committed for the branch CI
run; no local test result, browser acceptance, Windows install, or MSI
verification is claimed.

Skills read for this increment: pharmaml-skill-router (router instructions
read; CLI execution unavailable in this connector-only environment),
react-patterns, react-testing, and mle-workflow.
