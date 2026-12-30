# MASTER_PROMPT part36 — Phase 0 Baseline Audit

Prepared: 2026-12-29 · Branch: `review/win-gui-parity` · HEAD:
`8082422c` (`feat(frontend): close Windows GUI parity gaps`) · Version:
`1.2.313` · Scope: `pharma-ml-toolkit/` desktop app only.

This is the Phase 0 deliverable of MASTER_PROMPT part36. No production code
was deleted or refactored in this phase. Every value below comes from a fresh
command run in this round; historical docs were used as leads only, except
where a committed document is explicitly named as stale.

## 1. Repository preflight

| Field | Observed value | Evidence |
| --- | --- | --- |
| Branch / HEAD | `review/win-gui-parity` at `8082422c` | `git log -3 --oneline` |
| Previous commit | `4d25af72` Table tools + heatmap explorer | `git log -3 --oneline` |
| Version | `1.2.313` | `pharma-ml-toolkit/VERSION` |
| Working tree | Clean for tracked files; only untracked `scratch/` screenshots and relay scripts | `git status --short` |
| Standing remote branches | Concurrent seats left untouched: `fix/ml-topk-derived-dataset-apply-2026-12-29`, `feat/ml-topk-derived-dataset-current-main-2026-12-29`, `audit/legacy-webgui-to-windows-2026-12-29`, `feat/windows-gui-legacy-parity-2026-12-30`, `fix/windows-statplots-sample-selector-label-2026-12-29`, `docs/sync-readme-release-v1.2.313-2026-12-29` | `worklog.md` tail + `git branch -r` |
| Base | Branch sits on top of `8082422c`; no pull/merge of concurrent branches in this phase | `git log` |

Untracked `scratch/` files are not part of this phase and must not be committed.

## 2. Environment and verification boundary

| Fact | Value |
| --- | --- |
| OS / kernel | Linux (gVisor) x86_64 |
| CPUs / memory | 4 CPUs; 16 GiB RAM |
| Python | 3.12.3 |
| Test stack present | fastapi 0.168.4, pydantic 2.14.4, numpy 2.6.0, pandas 3.1.2, scikit-learn 1.10.0, scipy 1.18.1, matplotlib 3.11.2, torch 2.16.0+cu132, rdkit 2026.09.3, psutil 7.2.2, joblib 1.6.0, httpx 0.29.0 |
| Optional engines absent | `xgboost`, `lightgbm`, `catboost`; AutoDock tools (`vina`, `autogrid4`, `autodock4`) not launchable |
| GPU | `nvidia-smi` absent; PyTorch build reports CUDA 13.2 but `cudaAvailable=false`, `deviceCount=0` |
| Temperature sensor | No CPU sensor exposed on this host |
| Windows / Tauri | No Windows host, no Rust/Tauri toolchain, no WebView2 runtime, no frozen sidecar |

The following are **NOT RUN / BLOCKED** in this sandbox and must not be
reported as verified: Windows EXE/MSI clean install, launch, and soak; real
NVIDIA/CUDA execution; Windows WMI CPU temperature; installed Tauri/WebView2
UI checks; unsigned-installer behavior. All UI/runtime claims below are from
source inspection, focused unit/component tests, and Linux-side HTTP/engine
probes.

## 3. Skills routing and usage record

Canonical router run from the repository root:

```bash
python3 .agents/skills/pharmaml-skill-router/scripts/route.py \
  "part36 phase 0 baseline audit architecture metrics connection audit performance baseline visualization retirement inventory issue register" \
  --files pharma-ml-toolkit/docs/QA/PART36_PHASE0_BASELINE.md
```

Router selection for the Phase 0 full-audit task: `architecture-audit`,
`scientific-ml-validation`, `integration-audit`, `python-engineering`,
`security-audit`, `regression-and-qa`, `performance-profiling`,
`codebase-onboarding`, `stage-visualization` (optional), `react-patterns`,
`frontend-a11y`, `export-pipeline` (optional). Doc-task routing selected
`living-docs-governance`.

Skills read completely this round:

- `architecture-audit` (plus its import-graph and metrics scripts)
- `integration-audit`
- `performance-profiling`
- `regression-and-qa`
- `scientific-ml-validation`
- `codebase-onboarding`
- `living-docs-governance`
- `repo-scan` (bootstrap pointer only — external install, not installed, not run)

Additional referenced skills were not needed for the Phase 0 docs-only
deliverable; no production source was changed.

## 4. Fresh baseline measurements

### 4.1 Architecture and route metrics

| Command (from `pharma-ml-toolkit/`) | Result |
| --- | --- |
| `python3 tools/architecture_metrics.py --pretty /tmp/part36_arch.json` | `files=420 modules=420 edges=1147 cycles=0 forbidden=0` |
| `python3 .agents/skills/specialized/architecture-audit/scripts/import_graph.py` | modules 420, hard edges 1090, hard cycles 0, lazy edges 278, all-scope cycles 8 (informational lazy-import seams) |
| `PYTHONPATH=src python3 tools/build_stage_coverage.py --check` | 110 producers / 10 workflows / 147 operations / PASS 106 / NOT_APPLICABLE 4; no drift |
| `PYTHONPATH=src python3 tools/route_inventory.py` | backend routes 281, frontend references 613; 2 unmatched: `/api/v1/amr/figures/` (`frontend/src/services/amr/client.ts:1243`) and `/api/v1/docking/figures/` (`frontend/src/services/docking/client.ts:1257`) |
| `PYTHONPATH=src python3 tools/connection_audit.py --check` | **FAIL (exit non-zero)**: committed report is stale. Live counts: `paths=271 ops=280 schemas=218 sites=324 connected=279 backend_only=1 unclassified=0 contract_gap=0 orphans=0 parity=True` |
| Host temperature probe | `available=false`, `celsius=null`, `provider=psutil`, `error_code=sensor-table-empty`, `reason="no CPU sensor exposed by this provider"`, `stale=false` |
| Compute-devices report | DL torch 2.16.0+cu132, `cudaAvailable=false`, `deviceCount=0`, tokens `["auto","cpu"]`, auto → cpu; boosting engines absent; docking engines no GPU mode; `gpuEnabled=false` |

The `connection_audit.py --check` failure is a committed-document drift, not
a live contract gap: parity is `True` and contract gaps/orphans/unclassified
are zero. The stale file is
`docs/QA/BACKEND_FRONTEND_CONNECTION_AUDIT_R436.md`. It is recorded as
P0-01 below; Phase 0 does not regenerate it because this phase is an audit
deliverable only.

### 4.2 Focused test battery (fresh)

Python (17 files; HPO, tuning, feature selection, DL tuning, GPU honesty, CPU
temperature adapters/WMI contract, compute devices, job shutdown, leakage,
splits, DL tune UI guard, part35 visualization applicability):

```bash
PYTHONPATH=src python3 -m pytest \
  tests/test_hpo.py tests/test_hpo_presets.py tests/test_hpo_resumability.py \
  tests/test_multiobjective_hpo.py tests/test_tuner.py \
  tests/test_ml_feature_selection.py tests/api/test_ml_feature_selection.py \
  tests/api/test_dl_tune.py tests/test_gpu_honesty.py \
  tests/api/test_cpu_temperature_adapter.py \
  tests/api/test_cpu_temperature_wmi.py \
  tests/api/test_system_compute_devices.py tests/test_runtime_jobs_shutdown.py \
  tests/test_leakage.py tests/test_splits_integrity.py \
  tests/test_frontend_dl_tune.py tests/test_part35_viz_applicability.py \
  -o addopts="" -q --disable-warnings
```

Result: **453 passed, 1 skipped, 169 warnings in 44.32s**, exit 0.

Frontend (10 focused Vitest files; feature selection lane + i18n, resource
monitor, DL tune lane, Visualization freeze caps, Docking progress cap,
Visualization plumbing, DL monitor telemetry cap, Generative iteration cap,
StatPlots dataset lane):

```bash
cd frontend && bunx vitest run \
  src/features/ml/__tests__/FeatureSelectionLane.test.tsx \
  src/features/ml/__tests__/MLFeatureSelection.i18n.test.ts \
  src/components/system/__tests__/ResourceMonitor.test.tsx \
  src/features/dl/__tests__/TuneLane.test.tsx \
  src/features/visualization/__tests__/VizFreezeCaps.test.tsx \
  src/features/docking/__tests__/DockProgressCap.test.tsx \
  src/features/visualization/__tests__/VizPagePlumbing.test.tsx \
  src/features/dl/__tests__/MonitorTelemetryCap.test.tsx \
  src/features/generative/__tests__/OptimizeIterationsCap.test.tsx \
  src/features/visualization/__tests__/StatDatasetLane.test.tsx
```

Result: **10 files passed, 67 tests passed in 14.04s**, exit 0.
`cd frontend && bun run typecheck` (`tsc --noEmit`): exit 0.

### 4.3 Performance fences (fresh)

Command:

```bash
PYTHONPATH=src python3 tools/performance_benchmark.py --fences \
  --report /tmp/part36_benchmark.md
```

Result: exit 0, all 7 lanes PASS.

| Lane | Observed | Fence | Result |
| --- | ---: | ---: | --- |
| `csv_150k` — pandas read_csv 150k × 4 | 0.03s | 25s | PASS |
| `wide_profile_5kx512` — describe + 64-col corr + 128-col SVD | 0.69s | 30s | PASS |
| `fit_cv_rf` — RandomForest(60), 5-fold CV, 4k × 64, n_jobs=1 | 29.28s | 120s | PASS |
| `parallel_fit_njobs2` — same CV, n_jobs=2 (executed=2) | 14.87s | 120s | PASS |
| `predict_150k` — 150k predict batch | 0.84s | 60s | PASS |
| `scatter_150k` — 150k scatter → PNG (Agg) | 0.38s | 30s | PASS |
| `heatmap_64` — 64×64 heatmap → PNG (Agg) | 0.08s | 30s | PASS |

`PYTHONPATH=src` was required in this sandbox; without it the benchmark fails
inside the parallel lane with `ModuleNotFoundError: No module named
'pharmaml'`. This is an environment/tool invocation detail, not a performance
failure.

### 4.4 Reproducible 20-cycle computation baseline

An inline Python probe ran 20 cycles of four real engines: fold-aware
`top_k_report(mutual_info, k=3, cv=3)` on a seeded 120×8 regression frame,
`train_model("ridge", tune=False, cv=3)`, `compute_descriptors(rdkit_all)` on
4 SMILES (218 columns), and `plot_histogram` to a PNG. It asserted outputs each
cycle and ran with `-W error::RuntimeWarning`.

| Metric | Observed |
| --- | ---: |
| Cycles | 20 |
| Wall time | 6.07s |
| Cycle time min / mean / max | 0.2157s / 0.2978s / 1.1759s |
| First / tenth / last cycle | 1.1759s / 0.2231s / 0.2400s |
| RSS start / end / peak | 275.92 / 376.20 / 376.20 MiB |
| RSS delta over 20 cycles | +100.28 MiB |
| RSS cycle 1 / 10 / 20 | 353.46 / 369.88 / 376.20 MiB |
| Threads start / end | 7 / 7 |
| Child processes start / end | 0 / 0 |

Interpretation: most RSS growth happens on first use of imports and engines;
after cycle 1 the growth is about +22.7 MiB across 19 cycles and is flattening.
A 20-cycle process probe is a smoke baseline, not proof of leak-free long-run
behavior. The UI/Tauri soak remains blocked in this Linux sandbox.

### 4.5 Freeze/cap baseline (source + tests)

| Surface | Cap / guard observed | Evidence |
| --- | --- | --- |
| Docking progress | keeps last 200 envelopes (`.slice(-200)`) | source + `DockProgressCap.test.tsx` PASS |
| Visualization report progress | keeps last 50 envelopes (`.slice(-50)`) | source + `VizFreezeCaps.test.tsx` PASS |
| DL live metrics | keeps last 400 entries (`.slice(-400)`) | source + `MonitorTelemetryCap.test.tsx` PASS |
| Generative iterations | keeps last 200 updates (`.slice(-200)`) | source + `OptimizeIterationsCap.test.tsx` PASS |
| PK/PD population progress | keeps last 200 entries (`.slice(-200)`) | source |
| MD study progress | keeps last 200 entries (`.slice(-200)`) | source |
| JobManager terminal retention | `_MAX_IN_MEMORY_JOBS=500` terminal eviction, executor shutdown/drain | `test_runtime_jobs_shutdown.py` PASS |
| WebSocket client | singleton, subscribe/unsubscribe sets, idle/liveness timers | source inspection |

## 5. Issue register (source-backed)

Severity: P0 = release/correctness gate blocker before implementation phases;
P1 = required part36 behavior with a source-confirmed gap; P2 = audit/tooling
hygiene, no immediate correctness impact.

| ID | Sev | Finding | Source evidence | Phase 0 disposition |
| --- | --- | --- | --- | --- |
| P0-01 | P0 | Committed connection audit report is stale; `connection_audit.py --check` fails even though live parity holds (`parity=True`, 0 gaps/orphans/unclassified) | live command output vs `docs/QA/BACKEND_FRONTEND_CONNECTION_AUDIT_R436.md` | Record; regenerate in a separate docs-only fix at start of implementation, not silently in this audit |
| P1-01 | P1 | Feature selection UI requests `mode: "sync"` and only handles `response.mode === "sync"`; any non-sync response is ignored with no report and no error | `frontend/src/features/ml/FeatureSelectionLane.tsx:135-137`; backend `POST /api/v1/ml/feature-selection` accepts `mode: sync\|job` (`api/routes/ml.py`, feature-selection request schema) | Phase 3 scope: handle job responses/errors explicitly or pin sync-only contract with typed refusal |
| P1-02 | P1 | No "apply selected features / create derived dataset" action in feature selection. The lane only shows the report/table. Descriptor panel's Apply selected columns only narrows visible catalog columns (`setCatalogColumns(ids)`); no compute or derived-dataset handoff from selection | `FeatureSelectionLane.tsx`; `frontend/src/features/datasets/DescriptorCatalogPanel.tsx`; `DatasetsPage.tsx:2976-2980`; registration path exists in `application/registration.py`; chemistry feature frame registration `POST /chemistry/frames/register` | Phase 3 scope: add selection → derived dataset registration/handoff with provenance |
| P1-03 | P1 | ML tuning uses sklearn `GridSearchCV` inside `train_model(tune=True)` rather than the `HPOStudy` sampler/trial engine; `/ml/train` exposes only a `tune` boolean; UI offers suggested-value overrides + raw JSON, no trial table, resume, or apply-best | `ml/training.py` (`GridSearchCV` around line 637); `ml/hpo.py` (`HPOStudy`, TPE/random, brackets, resume/cancel); `api/routes/ml.py` train request; `AlgorithmHyperparametersLane.tsx` | Phase 2 scope: unify on HPO study path, expose trials/resume/apply-best |
| P1-04 | P1 | DL tuning uses `HPOStudy` loop but optimizes a single seeded 80/20 holdout, refits winner on full data, cancels only between trials, and has no resume, no failed/pruned trial states, no CV folds, and no untouched test evaluation | `application/deep_learning.py::tune_tabular_network` (`strategy="seeded_random_holdout"`, winner full refit); `frontend/src/features/dl/DLPage.tsx` | Phase 2 scope: CV objective, explicit failed/pruned trials, resume, honest final test evaluation |
| P1-05 | P1 | Compute/GPU honesty exists for DL (`auto\|cpu\|cuda` moves tensors; telemetry reports unavailable CUDA honestly), but boosting engines are absent/unprobed in ML train route, GPU selectors are not surfaced in the ML route, and packaging has only CPU installers with no GPU variant/add-on | `ml/neural.py`, `transformer.py`, `cnn.py`, `autoencoder.py`; `api/routes/system.py` compute report; `ml/models.py` / `api/routes/ml.py`; `packaging/` + workflows (CPU-only requirements, CUDA tree not fetched) | Phase 4 scope: route-level device selection where applicable, honest unavailable states, explicit packaging decision (no fabricated GPU support) |
| P1-06 | P1 | Windows release/Tauri soak, real WMI CPU temperature, and real CUDA execution cannot be verified here; only Linux engine/API/component tests ran | environment boundary §2 | Phase 6 execution needs a Windows/GPU-capable runner or owner-side evidence; keep blocked status explicit |
| P2-01 | P2 | Host CPU temperature reports an honest unavailable state with `sensor-table-empty`; adapters and WMI contract tests pass but real Windows WMI read is unverified | probe output; `test_cpu_temperature_adapter.py`, `test_cpu_temperature_wmi.py` PASS | Keep UI honest state unchanged; verify on Windows in Phase 6 |
| P2-02 | P2 | `route_inventory.py` reports 2 unmatched frontend route references: `/api/v1/amr/figures/` and `/api/v1/docking/figures/` | `frontend/src/services/amr/client.ts:1243`, `docking/client.ts:1257` | Inventory finding; confirm dynamic template/prefix handling before changing any route reference |
| P2-03 | P2 | `import_graph.py` reports 8 all-scope cycles caused by lazy non-scope imports; `architecture_metrics.py` reports 0 module-scope cycles | tool outputs | Informational, same definition gap documented in part34 |
| P2-04 | P2 | Performance benchmark's printed reproduce command omits the `PYTHONPATH=src` needed in a non-installed sandbox | benchmark failure/retry | Tooling note only; no source change this phase |

## 6. Feature-selection map (current state)

| Layer | What exists now | Gap / note |
| --- | --- | --- |
| Engine | `ml/feature_selection.py`: `FoldAwareTopK` (supervised `f_classif` / `mutual_info`, fit inside each CV train fold), `top_k_report`; unsupervised `variance` / `redundancy` | Supervised methods only; `f_classif` is classification-only, continuous targets need `mutual_info` or appropriate scoring; no derived-dataset writer in this module |
| API | `POST /api/v1/ml/feature-selection` returns fold-aware report; request supports `mode: sync\|job` | Backend already supports job mode; UI does not handle job envelope (P1-01) |
| ML UI | `FeatureSelectionLane.tsx` submits sync request, shows report/table, clears busy in `finally` | No apply-selected, no create-derived-dataset, no retrain handoff (P1-02) |
| Datasets UI | Descriptor catalog Apply selected columns only filters displayed catalog columns; dataset has descriptor generation and column selection; chemistry frame registration route exists | No path from feature-selection report to derived dataset with selected columns and provenance (P1-02) |
| Training consumption | ML train route consumes a registered dataset (all columns in dataset frame); no selection artifact carried into training | Phase 3 must define whether selection produces a derived dataset, a feature mask artifact, or both, with provenance and auditability |

## 7. Seven-stage Visualization capability inventory and proposed owners

The standalone Visualization workspace remains registered in `WORKSPACE_ORDER`
and routed in `App.tsx`, with 7 stages in `VisualizationPage.tsx` (4,270
lines): `select-source`, `choose-visualization`, `variables`, `generate`,
`inspect`, `compare`, `export`. All `/api/v1/visualization/*` backend routes
remain present. The generic page already serves only the unowned artifact set
and the four general-purpose families (`stat`, `interactive`, `table`,
`report`); workflow-owned scientific figures already render in their producing
workspaces per `WORKFLOW_OWNED_VISUALIZATION_AUDIT_R436.md`.

Proposed owner abbreviations:
- **Datasets** — Datasets workspace (data exploration/export).
- **Producer cards** — each producing workflow's own result cards
  (ML, DL, Generative AI, Docking, PK/PD, MD, Bacteriology & AMR; Datasets for
  chemistry/statplots/table artifacts).
- **Shared registry** — a shared artifact registry surface (component/panel,
  no new service) hosted from Datasets and reusable by workspace cards.
- **Shared figure/report builder** — shared UI hosted from Datasets/ML compare;
  backend routes stay in place.

| Stage | Capability (source-backed) | Current owner / route | Proposed owner after retirement | Required preservation / action |
| --- | --- | --- | --- | --- |
| 1 select-source | Unowned artifact registry gallery (`artifactsApi.list({unowned:true})`), digest-verified download, full record view, delete with confirmation | Visualization page; `/api/v1/artifacts` | **Shared registry** (hosted from Datasets) | Keep parity/explicit ownership: workflow figures stay in producer cards; unowned datasets artifacts get a Datasets home or tag migration |
| 1 select-source | Paste lanes for values/x/y/pairs/matrix/labels + sample values | Visualization page (`SAMPLE_*` constants) | **Datasets** (exploration/demo lane) | Keep sample/demo lane or mark demo-only; do not present as scientific result |
| 1 select-source | Registered dataset bridge: dataset/column lists, aligned column fetch (`datasetsApi.columnsBatch`), stat lane handoff | Visualization page; `/api/v1/datasets/{id}/columns` | **Datasets** (already has StatDataset lane precedent) | Move/reuse bridge to Datasets statplots lane; no duplicate client |
| 2 choose-visualization | Backend catalog inventory (`GET /api/v1/visualization/catalog`) with modules and report themes | Visualization page | **Producer cards + Shared figure builder** | Each family shows only where owned; catalog inventory remains discoverable from Datasets/workspace lanes |
| 2 choose-visualization | Family selection: stat / interactive / table / report with family notes | Visualization page | **Datasets** for stat/table; **Shared figure/report builder** for interactive/report | Retire the standalone 7-stage shell without losing family entry points |
| 3 variables | Stat configuration: kind (histogram, box, ecdf, regression, pairgrid, clustermap), bins, whiskers, bootstrap, seed, color, PNG/SVG | Visualization page | **Datasets** | Preserve bounds/validation and 5000-point refusal; keep StatDataset lane parity |
| 3 variables | Interactive configuration: traces JSON or dataset-express mode, title/layout/x/y labels, template, log axes | Visualization page | **Datasets** (dataset-driven exploration) | Preserve bounds (`assertInteractiveBounds`) and actual figure/HTML export |
| 3 variables | Table configuration: filename + CSV/TSV/JSON formats, 5000-row cap | Visualization page | **Datasets** | Already present in Datasets rows-based export/StatDataset lane; reuse one path |
| 3 variables | Report configuration: title/subtitle, theme, include metrics/tables/stat toggles, job vs sync mode, progress, cancel | Visualization page | **Shared report builder** (hosted in Datasets/ML compare) | Preserve job-mode authoritative REST result and CANCELLED-not-FAILED semantics |
| 4 generate | Run lane POSTs `/visualization/stat`, `/interactive`, `/table`, `/report`; job progress via WebSocket (`file.progress`, capped last 50); validation errors/diagnostics | Visualization page | **Datasets / Shared builder** | Keep real backend calls only; keep error diagnostics; report job cancellation |
| 5 inspect | Stat stats dict table + Plotly echo traces; interactive trace summary + digest + Plotly preview; table row count/artifact; report title/figure/stage summary; empty state | Visualization page | **Producer cards / Shared registry** | Move stat/table inspect into Datasets; interactive/report inspect into shared builder; keep honest empty states |
| 5 inspect | Heatmap explorer panel (`HeatmapExplorerPanel`) | Visualization page (recent part35 addition) | **Producer cards** (result inspection) | Ensure accessible wherever heatmaps are shown; do not orphan it in retirement |
| 6 compare | Registry kind filter (All + kind chips) and Compare of last two generated artifacts (pair roles, download, compare) | Visualization page | **Producer cards** (same-workflow comparison) + **Shared registry** (artifact filtering) | Preserve only over what actually arrived; no fabricated metrics |
| 7 compare | Cross-workflow rollup: per-workflow inventory (count/kinds/bytes/newest), workflow selection, one artifact per selected workflow, Compare gated to ≥2 distinct workflow IDs, source/run IDs, digest downloads, metric/units compatibility verdict | Visualization page (`workflowSummary`, `compareWorkflows`, `comparePicks`, `compareView`) | **Shared registry** (hosted from Datasets) | Preserve two-distinct-workflow refusal and no fabricated equivalence; do not classify unowned artifacts as cross-workflow |
| 7 export | Selected registry artifact digest-verified download; last table export summary | Visualization page; `saveDownloadedBlob` | **Shared registry + Datasets** | Keep token-header download, SHA-256 re-computation where secure context allows |
| 7 export | Workflow-owned figure/table/report downloads in result cards | Producer cards (`WorkflowArtifactsCard`, stage download lanes) | **Producer cards** (already owned) | Unchanged; ensure all artifact-producing cards retain download parity |
| Cross-cutting | Refresh after job completion (`WorkflowArtifactsCard` event subscription), artifact deletion from registry, i18n strings | Shared artifacts + Visualization i18n branch | **Shared registry / Producer cards** | Keep event debounce, manual refresh fallback, locale coverage tests after retirement |

Retirement rule for Phase 5: remove the standalone workspace from navigation and
routing only after every row above has a verified destination and parity test.
Backend `/visualization/*` routes used by producer workflows must remain until
their callers are migrated or proven unused.

## 8. Phase 1 entry conditions and blockers

Phase 1 (repeated-computation freeze) can start after this baseline is accepted,
with these conditions:

1. P0-01 stale connection-audit report is regenerated in its own docs-only
   change and `connection_audit.py --check` returns exit 0.
2. Cap behavior stays test-pinned; Phase 1 adds bounds only where a repeated
   stream or collection has no tested cap. Current caps in §4.5 are already
   present and must not regress.
3. JobManager terminal retention and WebSocket lifecycle tests stay green;
   any new freeze logic must use the existing runtime primitives, not a new
   service.
4. Long-duration UI/Tauri soak and Windows-specific checks remain blocked until
   a Windows/Tauri runner is available; Phase 1 verification in this sandbox is
   limited to focused tests and bounded process probes.
5. Phase 2 (HPO), Phase 3 (feature selection/derived datasets), Phase 4
   (compute/GPU), Phase 5 (Visualization retirement), and Phase 6 (Windows
   release) are **not started** by this document.

## 9. Verification commands and receipts

- Architecture: `python3 tools/architecture_metrics.py --pretty /tmp/part36_arch.json`
- Import graph: `python3 .agents/skills/specialized/architecture-audit/scripts/import_graph.py`
- Stage coverage: `PYTHONPATH=src python3 tools/build_stage_coverage.py --check`
- Route inventory: `PYTHONPATH=src python3 tools/route_inventory.py`
- Connection audit: `PYTHONPATH=src python3 tools/connection_audit.py --check`
  (expected stale-report failure, P0-01)
- Performance fences: `PYTHONPATH=src python3 tools/performance_benchmark.py --fences --report /tmp/part36_benchmark.md`
- Python focused battery: see §4.2 — 453 passed, 1 skipped
- Frontend focused battery: see §4.2 — 10 files, 67 tests passed
- TypeScript: `cd frontend && bun run typecheck` — exit 0
- 20-cycle probe: inline Python command recorded in §4.4; fresh output above

No production code, package manifests, route contracts, or generated
artifacts were modified in Phase 0.
