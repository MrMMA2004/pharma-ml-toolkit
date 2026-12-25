# MASTER_PROMPT part34 — Phase 1.2 Warning and Deprecation Inventory

Prepared: 2026-12-24 · Branch: `freebuff/part34-phase0` · Base main:
`89653f89` (plus the Phase 0 and Phase 1.1 commits on this branch).

This is the Phase 1.2 deliverable. It inventories every warning class observed
in the available evidence, assigns an owner, severity, action, and target
release, and records the warning-budget policy and its test guard.

## 1. Method and evidence boundary

- **Fresh focused run (this round):**
  `PYTHONPATH=src /tmp/p34venv/bin/python -m pytest
  tests/test_architecture_boundaries_r441.py tests/test_architecture_hygiene.py
  tests/test_connection_audit.py -q` — 148 passed; its warnings summary is the
  fresh source of W-01 and W-02.
- **Prior-round gate logs (r754, tracked workspace evidence):**
  `scratch/p27_r754*_t-v.txt`, `scratch/p27_r754_gate_api1.txt`,
  `scratch/p27_r754_final_t-v.txt` — warning-summary lines for the API/test
  lanes (W-03..W-09). These are historical logs, not fresh runs of the full
  suite.
- **Source scan (this round):** AST/text scan of `src/pharmaml` for
  `warnings.warn`, `filterwarnings`, `simplefilter`, `catch_warnings`, and
  warning classes; scan of `.github/workflows/` for warning flags; scan of
  `frontend/src` for `console.warn`; scan of notebooks for warning filters.
- **Not measured this round:** the full backend suite, Studio Vitest/build,
  browser E2E, notebooks, and Windows packaging logs (environment/blocked:
  no pinned full stack, no `node_modules`/Browser run, no Windows host).
  Their rows say so explicitly.

The temporary venv used here is not the CI pin set: it carried
`fastapi 0.168.4`, `starlette 1.11.2`, `httpx 0.29.0`, `numpy 2.5.5`,
`pandas 3.1.2`, `scikit-learn 1.10.0`, `rdkit 2026.9.3`, `pytest 9.2.0`.
CI pins live in `.github/workflows/ci.yml` (see `docs/REPRODUCIBLE_GATES.md`).

## 2. Warning inventory

| ID | Warning / message | Location | Owner | Severity | Action | Target release | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| W-01 | `DeprecationWarning: on_event is deprecated, use lifespan dependencies instead.` | `src/pharmaml/api/__init__.py:256` (`@app.on_event("startup")`) and `:263` (`@app.on_event("shutdown")`); wrapper `fastapi/applications.py` | Backend API | Medium (deprecated lifecycle API; future FastAPI removal) | Migrate to the `lifespan` context manager ONLY after the lifecycle checks in §5 pass; keep exact restart-revival and shutdown/prune behavior | Next minor after lifecycle tests (planned ≥ v1.2.307) | FIXED r766 — migrated to one `lifespan` context manager in `api/__init__.py` (`lifespan=_lifespan`); restart revival and shutdown `prune_jobs()` preserved; budget pin now forbids `on_event` handlers |
| W-02 | `StarletteDeprecationWarning: Using httpx with starlette.testclient is deprecated; install httpx2 instead.` | `fastapi/testclient.py:1` via FastAPI TestClient (fresh venv fastapi 0.168.4 / starlette 1.11.2; also seen in r754 logs through `ddtrace`) | Test/dev environment | Low | Review at the next FastAPI/Starlette/httpx upgrade; do not change pins blindly; CI pins fastapi 0.168.3 (aligned with the installer in r766) + httpx 0.28.1 | Next dependency bump | OPEN (version-dependent) |
| W-03 | `sklearn.exceptions.ConvergenceWarning: Stochastic Optimizer: Maximum iterations (...) reached and the optimization hasn't converged yet.` | `sklearn/neural_network/_multilayer_perceptron.py:783` in ML tests (r754 API gate logs; several max_iter values) | ML | Informational (scientific) | Keep visible. Where convergence affects interpretation, existing code already promotes it to an error: `ml/nested_classification.py:108`, `ml/probability_calibration.py:52`. Convergence metadata recorded in run provenance (Phase 3) | Phase 3 | FIXED r761 — `TrainingResult.convergence` recorded as `algorithm.convergence` in RunStore (failed runs `None`) and `training.convergence` in CLI provenance; warnings stay visible; pinned by `tests/test_phase3_followups.py` (P3-05 closed) |
| W-04 | `UserWarning: X does not have valid feature names, but SimpleImputer was fitted with feature names` and `UserWarning: X has feature names, but SelfTrainingClassifier was fitted without feature names` | `tests/api/test_ad_highdim.py` (4), `tests/api/test_model_evaluation.py` (6), `tests/api/test_dl_semi_generative.py::TestSemiSupervisedRoutes::test_train_with_mask_fraction_and_predict_path`; confirmed source paths: `ml/applicability.py` (`_probe_prediction_kind`, `bootstrap_uncertainty`, `leverage_williams`), `ml/conformal.py`, `ml/conformal_classification.py`, `ml/semi_supervised.py` | ML / API routes | Medium (feature-name alignment can hide column-order drift) | FIXED at source (r758): `ml/preprocessing.py::_align_model_input` labels bare array inputs with the fitted estimator's `feature_names_in_`; `ml/semi_supervised.py::_named_features` keeps DataFrame column names for `self_training` and the graph methods; no warning filter added | v1.2.307 | FIXED r758 — regression tests `tests/test_feature_name_warnings.py` (7); API-level pins `tests/api/test_feature_name_warnings_api.py` (7, r759); route tests pass with zero feature-name warnings |
| W-05 | `UserWarning: Explicit initial positions passed: performing only one init of the MDS instead of 4` and `UserWarning: The number of connected components of the neighbors graph is 3 > 1. Completing the graph to fit Isomap might be slow...` | `sklearn/manifold/_mds.py:374`, `_isomap.py:378` (r754 logs; small synthetic test inputs) | ML / manifold | Low | Keep visible; expected for tiny synthetic fixtures. Do not add a broad filter | Ongoing | CLASSIFIED |
| W-06 | `scipy.sparse.SparseEfficiencyWarning: Changing the sparsity structure of a csr_matrix is expensive.` | `scipy/sparse/_index.py:168` (r754 logs) | ML / graph / preprocessing | Low (performance advisory) | Keep visible; no local sparse matrix construction path exists to rewrite safely | Phase 4 | CLASSIFIED — profiled r762: origin is third-party sklearn `_fix_connected_components` writing to its own csr graph for disconnected Isomap; `ml/manifold.py` constructs no sparse matrix; bounded 180x3 profile 24.9ms; no filter added |
| W-07 | `RuntimeWarning: invalid value encountered in divide` | `numpy/lib/function_base.py:2897,2898` (r754 logs); traced r760 to `md/study.py::metric_correlations` (`np.corrcoef` on constant MD series) and `application/deep_learning.py` (`np.corrcoef` on constant MPNN validation targets) | MD / DL scientific modules | Medium (numerical edge) | Fixed at source (r760) with guarded Pearson math returning intended NaN/None; no warning filter added | Phase 3 | FIXED r760 — `tests/test_phase3_scientific_audit.py` (2 pins); MPNN target passes with `-W error::RuntimeWarning`; `test_md_analysis.py -k test_metric_correlations` passes; `test_md_plots` plot test blocked by missing matplotlib in temp venv |
| W-08 | `UserWarning: No artists with labels found to put in legend...` | `src/pharmaml/viz/figures.py:717` (r754 logs: `test_export_contract_audit.py` 8, `test_penetration_security.py` 2) | Visualization | Low | Call `legend()` only when labeled artists exist | Next patch | FIXED r767 — `render_matplotlib` draws the legend only when `ax.get_legend_handles_labels()[1]` is non-empty; labeled figures keep the legend; pinned by `tests/test_phase3_scientific_audit.py::test_render_matplotlib_skips_empty_legend_and_keeps_labeled_legend` |
| W-09 | `UserWarning: Could not infer format, so each element will be parsed individually, falling back to dateutil...` | `src/pharmaml/data_profiling.py:78` (r754 log) | Datasets / profiling | Low | Specify or validate the date format consistently; avoid ambiguous per-element parsing | Next patch | FIXED r767 — `_infer_kind` calls `pd.to_datetime(sample, format="mixed", errors="coerce")` (explicit opt-in to per-element parsing; pandas >= 2.0 is the declared floor). Plain string columns stay `categorical`, ISO dates stay `datetime`, the >0.9 parse bar is unchanged; pinned by `tests/test_phase3_scientific_audit.py::test_profile_column_plain_strings_has_no_date_inference_warning` + `test_profile_column_mixed_or_bad_dates_stay_categorical_without_warning` |
| W-10 | Broad test filter: `pytest.mark.filterwarnings("ignore::DeprecationWarning")` | `tests/test_stress_performance.py:31` | QA tests | Low | Budget-tracked legacy exception; narrow to the specific warning class when this suite is next touched | Next QA touch | TRACKED exception (allowlisted by `tests/test_warning_budget.py`) |
| W-11 | Production suppression audit (all sites): scoped `ConstantInputWarning` ignores at `chem/interpret.py:633` and `biology/omics.py:461`; `ConvergenceWarning` promoted to error at `ml/nested_classification.py:108` and `ml/probability_calibration.py:52`; `catch_warnings(record=True)` + `simplefilter("always")` to detect xgboost GPU fallback at `api/routes/system.py:1163`; two positional `simplefilter("ignore")` calls at `ml/umap.py:299` (`find_ab_params`) and `:318` (`_spectral_init`) inside `catch_warnings()` | see location | Respective module owners | Low–Medium | Keep the scoped exceptions; the two `umap.py` positional ignores are the only broad production suppressions and are allowlisted in the budget with review due at the next patch | Next patch (umap review) | TRACKED — guarded by `tests/test_warning_budget.py` |
| W-12 | Frontend, notebook, and packaging lanes | `frontend/src` production scan: no `console.warn` calls (only UI validation warning chips); Vite chunk-size advisory recorded historically (r370); notebooks `complete_docking_workflow.ipynb` and `complete_tuning_workflow.ipynb` (and their `_no_output` twins) contain warning filters; `.github/workflows/*.yml` contain no `-W ignore`, `PYTHONWARNINGS=ignore`, or `--disable-warnings` | Frontend / Docs-examples / Release | Low | Re-run the Studio build/Vitest on Node 22 and record Vite warnings; review whether the notebook filters hide scientific convergence warnings; collect PyInstaller/Windows warnings through the new `ci_diagnostics.py` artifact on the next Windows run | Next frontend/Windows run (Phase 1.3/6) | NOT_MEASURED this round (environment); workflow/workflow source scanned clean |

Also observed but intentional and user-facing (keep, do not suppress):
`RuntimeWarning` for non-converged `steady_state_amounts` at
`pharma/events.py:580` (scientific convergence warning), and `UserWarning`
at `docking/preparation.py:381,744` (grid-box / charge-hint warnings).
Record them in run metadata where they affect interpretation (Phase 3).

## 3. scikit-learn feature-name warning investigation (W-04)

Evidence from the r754 API gate logs:

- `tests/api/test_ad_highdim.py: 4 warnings` and
  `tests/api/test_model_evaluation.py: 6 warnings` —
  `X does not have valid feature names, but SimpleImputer was fitted with
  feature names` (`sklearn/utils/validation.py:2830`).
- `tests/api/test_dl_semi_generative.py::TestSemiSupervisedRoutes::test_train_with_mask_fraction_and_predict_path`
  — `X has feature names, but SelfTrainingClassifier was fitted without
  feature names` (`sklearn/utils/validation.py:2823`).

Root cause confirmed (r758): the preprocessing pipeline is fitted on a named
DataFrame, then production code predicts with a bare numpy array. The API
constructs query rows as arrays in the applicability-domain routes
(`_matrix_wide` / `_assemble_x_test`), in the conformal routes
(`_matrix(req.x_cal)`), and the semi-supervised estimator was fitted after
`_numeric_features` converted the dataset DataFrame to an array. That is an
input-consistency issue, not noise.

Resolution (r758): `ml/preprocessing.py::_align_model_input` wraps a bare
2-D array in a DataFrame named by the fitted estimator's
`feature_names_in_` (positional rows unchanged; DataFrames pass through;
unfitted/width-mismatch inputs stay untouched). The applicability,
conformal, conformal-classification, and semi-supervised engines use it.
`ml/semi_supervised.py::_named_features` keeps the original DataFrame column
names for `self_training` and the label-propagation/spreading fits, so the
shared `/api/v1/ml/predict` DataFrame path matches the fit schema. No warning
filter was added.

Verification: `tests/test_feature_name_warnings.py` (7 tests: applicability,
Williams, split-conformal regression, both conformal classifiers, the
`ConformalClassifier` wrapper, and both semi-supervised methods) and
`tests/api/test_feature_name_warnings_api.py` (7 API-level route tests:
applicability analyze + Williams, conformal regression + split/label
classification, and semi-supervised train + predict for both methods).
Fresh API runs of `tests/api/test_ad_highdim.py`, the two
conformal-classification route tests, and
`test_train_with_mask_fraction_and_predict_path` pass with no
`feature names` warning in the warnings summary. The API-level pins were
verified red on `3ecba001` source (all 7 failed with feature-name warnings)
and green on the fixed source.

## 4. Warning budget policy

1. **No global hiding.** Production code, pytest config, and workflows must
   not silence warnings globally (`filterwarnings = [...]` in pyproject,
   `PYTHONWARNINGS=ignore`, `-W ignore`, `--disable-warnings`). Pinned by
   `tests/test_reproducible_gates.py::test_no_workflow_or_pytest_config_hides_warnings_globally`.
2. **Tracked exceptions only.** A broad suppression in production or tests
   must be an explicit row here with owner, rationale, severity, and expiry
   target. The current budget allowlist is the two `ml/umap.py` calls and the
   one `tests/test_stress_performance.py` module filter; any change to those
   sets fails `tests/test_warning_budget.py`.
3. **New legacy deprecations fail the budget.** No FastAPI `on_event` handler
   may return: the two r438 handlers were migrated to the `lifespan` context
   manager (r766), and `test_legacy_on_event_handlers_are_counted` fails if an
   `on_event` handler reappears or the `lifespan=_lifespan` hook disappears.
4. **High-severity warnings fail CI.** A new warning in a production route or
   a broad suppression fails the budget tests in the Python matrix. New
   warnings are never added to the allowlist without a reviewed inventory row.
5. **Scientific numerical warnings stay visible.** Convergence / steady-state
   runtime warnings that affect interpretation are preserved and captured in
   run metadata where applicable; they are not silenced to make CI green.
6. **Review cadence.** Each part34 phase round reviews open rows. A tracked
   row whose target release passes must be fixed or re-approved with a new
   rationale and target in the same change.

## 5. Lifespan migration gate (completed r766)

`on_event` migration to FastAPI's `lifespan` context manager is intentionally
NOT performed in the inventory round (r757). It landed in the part34 close-out
(r766) on one `lifespan` context manager; the gate checks below were followed:

1. startup ordering and shared-state initialization in `create_app`
   (`api/__init__.py`);
2. the restart-revival behavior (`_revive_jobs_after_lifespan_restart`: a
   restarted lifespan replaces a shut-down `JobManager` while keeping the same
   `bus`/`persistence`/`compute_scheduler`);
3. JobManager shutdown and persistence `prune_jobs()` on graceful stop,
   including the swallow-and-log prune failure path;
4. WebSocket close behavior in `api/server.py` (drain after live connections
   close);
5. error rollback on startup failure;
6. focused tests for both the normal and restart-revival lifecycles plus the
   existing `tests/api/test_system_shutdown.py` and
   `tests/test_connection_audit.py`.

Landed in r766: `api/__init__.py` registers `lifespan=_lifespan`; the startup
phase revives a shut-down `JobManager` on the shared `bus`/`persistence`/
`compute_scheduler`, the shutdown phase (in `finally`, so a serving exception
still shuts down) closes the current manager and calls `persistence.prune_jobs()`
(swallow-and-log preserved). W-01, the budget pin in
`tests/test_warning_budget.py::test_legacy_on_event_handlers_are_counted`, and
this document were updated in the same change; lifecycle behavior verified via
the focused guard/lifecycle suites in worklog r766.

## 6. Verification commands

```bash
cd pharma-ml-toolkit
# focused warning summary (fresh run this round; 148 passed)
PYTHONPATH=src python -m pytest \
  tests/test_architecture_boundaries_r441.py \
  tests/test_architecture_hygiene.py \
  tests/test_connection_audit.py -q
# the warning budget guards
PYTHONPATH=src python -m pytest tests/test_warning_budget.py -q
# W-04 source regression pins (r758)
PYTHONPATH=src python -m pytest tests/test_feature_name_warnings.py -q
# W-07 source regression pins (r760; no warning filter)
PYTHONPATH=src python -m pytest tests/test_phase3_scientific_audit.py tests/api/test_phase3_provenance_api.py -q
PYTHONPATH=src python -m pytest tests/api/test_dl_mpnn.py::test_the_rejected_rows_ride_their_own_accounting -W error::RuntimeWarning -q
# W-03 convergence metadata + P3-03/P3-04 pins (r761)
PYTHONPATH=src python -m pytest tests/test_phase3_followups.py -q
# Phase 4 performance CLI + scheduler fallback pins (r762)
PYTHONPATH=src python -m pytest tests/test_phase4_performance.py tests/test_compute_scheduler.py tests/api/test_compute_scheduler.py -q
python tools/performance_benchmark.py --help
```

— prepared 2026-12-24 on `freebuff/part34-phase0`.
