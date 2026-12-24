# MASTER_PROMPT part34 — Phase 2 Architecture Findings (r758)

Date: 2026-12-24 · Branch: `freebuff/part34-phase0` · Starting commit:
`3ecba001` · Owner: part34 Phase 2 (architecture/maintainability).

This document starts Phase 2 and records the evidence, actions, and fresh
verification for the tracked architecture findings from
[`PART34_PHASE0_BASELINE.md`](PART34_PHASE0_BASELINE.md) §6 (R-03, R-04,
R-05). It also records the companion W-04 source fix requested in the same
round (details in [`PART34_WARNING_INVENTORY.md`](PART34_WARNING_INVENTORY.md)).

## 1. Fresh architecture measurements

Commands (from `pharma-ml-toolkit/`):

```bash
python tools/architecture_metrics.py --pretty /tmp/arch_after.json
python3 ../.agents/skills/specialized/architecture-audit/scripts/import_graph.py
PYTHONPATH=src python tools/connection_audit.py --check
```

| Measure | r757 baseline | r758 after changes |
| --- | --- | --- |
| Measured Python files / modules | 401 / 401 | 401 / 401 |
| `architecture_metrics.py` internal edges | 1068 | 1071 |
| Module-scope cycles (ADR authority) | 0 | 0 |
| Forbidden-direction edges | 0 | 0 |
| Metric lazy import edges | 239 | 239 |
| Duplicate route helper names | `{'__getattr__': ['chemistry.py', 'samples.py']}` | `{}` |
| `import_graph.py` hard (module-scope) edges / cycles | not separated (1280 edges / 9 simple cycles) | 1047 edges / 0 cycles |
| `import_graph.py` lazy edges | not separated | 236 |
| `import_graph.py` all-scope edges / cycles (informational) | 1280 / 9 simple cycles | 1283 / 7 SCC cycles |
| Connection audit | 245 paths, 252 ops, 251 connected, `backend_only=1`, 0 unclassified/gaps/orphans, parity true | unchanged (see §2) |

The three new internal edges are the module-scope `ml.preprocessing`
imports added by the W-04 fix in `ml/applicability.py`,
`ml/conformal.py`, and `ml/conformal_classification.py`. No new module was
added, so the committed `R441_ARCHITECTURE_MEASUREMENTS.json`
`measured_files=401` stays current.

Scope note: `architecture_metrics.py` counts absolute `pharmaml.` imports in
all scopes as `internal_edges` (1071) and applies its cycle gate to the
module-scope subset; the audit skill's `import_graph.py` also resolves
relative imports (hard: 1047 edges, 0 cycles; all-scope: 1283 edges, 7
informational SCC cycles). Both agree on the ADR cycle count: **0**.

## 2. R-03 — backend-only lane identified and documented

- Finding: `connection_audit.py --check` reports `backend_only=1`.
- Identified lane: `POST /api/v1/system/shutdown`.
- Why it has no SPA caller: it is the desktop-host lifecycle control. The
  Tauri sidecar supervisor calls it on app close/restart
  (`src-tauri/src/backend_manager.rs`); it is not a SPA workflow action.
- Documentation and pins already present: `BACKEND_ONLY_REASONS` in
  `tools/connection_audit.py`, `tests/test_connection_audit.py` (exact
  census pin), `tests/api/test_system_shutdown.py`, and
  `tests/test_phase2_architecture_findings.py`.
- Disposition: no new SPA wiring (deliberate host lane). The audit check
  stays green (`backend_only=1`, `unclassified=0`). The historical R424
  report snapshot is left untouched (the tool writes per-round reports
  without rewriting older files); this document is the r758 record.

## 3. R-04 — import graph tool aligned with the ADR cycle definition

Root cause: the audit skill's `import_graph.py` mixed module-scope and
function-local lazy imports into one graph and used its own resolution of
relative imports, so it printed cycles that are sanctioned lazy
cycle-breakers. `tools/architecture_metrics.py` applies the ADR rule:
module-scope graph is the cycle authority; lazy imports are measured and
exempt from cycles.

Changed (both identical copies):
`.agents/skills/specialized/architecture-audit/scripts/import_graph.py` and
`.claude/skills/architecture-audit/scripts/import_graph.py`.

- `hard`: module-scope (`tree.body`) imports, relative imports resolved;
  Tarjan SCC cycle count; `graph` JSON key keeps this dependency map.
- `lazy`: non-module-scope edges (`all_scope - hard`), listed separately.
- `all_scope`: union graph with informational SCC cycles only, explicitly
  labeled in text output (`all-scope cycle (informational): ...`).
- Current output: `modules: 401  hard (module-scope) edges: 1047  hard
  cycles: 0  lazy edges: 236  all-scope edges: 1283  all-scope cycles
  (informational, lazy seams): 7`.

Pinned by `tests/test_phase2_architecture_findings.py::
test_r04_import_graph_separates_hard_cycles_from_lazy_edges` (hard cycle
count and cycle list equal `architecture_metrics.py`; edge union identity;
lazy seams stay visible only as all-scope cycles).

## 4. R-05 — duplicate helper probe and `__getattr__`

Inspected both bodies:

- `api/routes/chemistry.py::__getattr__` (PEP 562): lazily returns the
  historical compatibility aliases (`_frame_to_payload`,
  `frame_to_payload`, `_fp_to_payload`, `fingerprint_payload`,
  `reject_accounting`, `generate_descriptors`) from
  `pharmaml.application.descriptors`.
- `api/routes/samples.py::__getattr__` (PEP 562): resolves `SAMPLES_DIR`
  dynamically per access from `_samples_root()` so the frozen lane honors
  `sys._MEIPASS` after import.

They are different responsibilities, not copied helpers — hoisting to
`_helpers.py` would be unsafe. Fix: `tools/architecture_metrics.py` now
excludes Python module protocol dunders (`__...__`) from the
duplicate-responsibility probe. Fresh output:
`duplicate_route_helper_names = {}`.

Pinned by `tests/test_phase2_architecture_findings.py::
test_r05_duplicate_probe_ignores_module_protocol_hooks`.

## 5. Large-module evidence audit (scope discipline)

Fresh `largest_files` (lines): `ml/catalog_data.py` 8513,
`ml/hpo_presets.py` 1996, `ml/drugresponse.py` 1994,
`api/routes/ml.py` 1944, `chem/csv_standardize.py` 1893.
Fresh `route_complexity` (top 5): `ml.py` 1944 lines / 11 endpoints,
`dl.py` 1842 / 12, `docking.py` 1682 / 18, `md.py` 1614 / 12,
`system.py` 1575 / 8.

`ml/catalog_data.py` is a generated data table (ADR R441: "size is content,
not coupling"); no evidence of coupling/duplication justifies a move.
The duplicate-responsibility probe is now empty, and no route module was
changed in this round. The OpenAPI contract remains byte-identical
(`tests/test_connection_audit.py::test_contract_parity_holds` passes;
`connection_audit.py --check` prints `parity=True`).

## 6. Companion W-04 fix (same round)

W-04 (`PART34_WARNING_INVENTORY.md`) is fixed at source without warning
suppression:

- `ml/preprocessing.py::_align_model_input(estimator, X)` wraps bare 2-D
  arrays in a DataFrame named from the fitted estimator's
  `feature_names_in_`; called by `ml/applicability.py`
  (`_probe_prediction_kind`, `bootstrap_uncertainty`, `leverage_williams`),
  `ml/conformal.py`, and `ml/conformal_classification.py`.
- `ml/semi_supervised.py::_named_features(X, matrix)` preserves DataFrame
  column names; `self_training` and the label-propagation/spreading fits
  now fit on the named frame, so `/api/v1/ml/predict` receives a matching
  schema.
- Focused engine tests: `tests/test_feature_name_warnings.py` (7 tests).
- Focused API-level pins (r759): `tests/api/test_feature_name_warnings_api.py`
  (7 tests) exercise the applicability-domain analyze + Williams routes,
  conformal regression + split/label classification routes, and the
  semi-supervised train + `/ml/predict` path; all 7 fail on the pre-fix
  `3ecba001` source with feature-name warnings and pass on the fixed source.
- Fresh API checks: `tests/api/test_ad_highdim.py` (13 passed), the two
  conformal-classification route tests (2 passed), and
  `test_train_with_mask_fraction_and_predict_path` (1 passed) show zero
  `feature names` warnings in `-W always::UserWarning` output.

## 7. Verification (fresh this round, temp venv `/tmp/p34venv`)

| Command | Result |
| --- | --- |
| `PYTHONPATH=src python -m pytest tests/test_feature_name_warnings.py tests/test_phase2_architecture_findings.py -q` | 10 passed |
| `PYTHONPATH=src python -m pytest tests/api/test_feature_name_warnings_api.py -q` | 7 passed; same 7 fail on `3ecba001` source with feature-name warnings |
| `PYTHONPATH=src python -m pytest tests/test_architecture_boundaries_r441.py tests/test_architecture_hygiene.py tests/test_connection_audit.py -q` | 508 passed |
| `PYTHONPATH=src python -m pytest tests/test_semi_supervised.py tests/test_semi_supervised_distinctness.py tests/test_conformal.py tests/test_conformal_classification.py tests/test_label_conditional_conformal.py tests/test_applicability.py tests/test_applicability_schema.py tests/test_warning_budget.py tests/test_reproducible_gates.py -q` | all passed (see CI gate output) |
| `tests/api/test_ad_highdim.py` + two conformal-classification tests + semi-supervised predict test with `-W always::UserWarning` | passed; no feature-name warnings |
| `python tools/architecture_metrics.py --pretty /tmp/arch_after.json` | `files=401 modules=401 edges=1071 cycles=0 forbidden=0`; duplicate probe `{}` |
| `python3 ../.agents/skills/specialized/architecture-audit/scripts/import_graph.py` | hard: 1047 edges / 0 cycles; lazy: 236; all-scope: 1283 / 7 informational cycles |
| `PYTHONPATH=src python tools/connection_audit.py --check` | `backend_only=1` (documented `system/shutdown`), `contract_gap=0`, `orphans=0`, `unclassified=0`, `parity=True`; CHECK PASSED |
| `python -m ruff check src/pharmaml` | All checks passed |
| `tests/test_documentation_consistency.py tests/test_docs_index.py` | passed |

## 8. Honest boundary and rollback

- Not run here: full unit/API suites, Studio Vitest/build, browser E2E,
  wheel smoke, Windows EXE/MSI/frozen-sidecar, and GitHub CI/Windows
  workflows (no full pinned stack, `node_modules`, or Windows here).
- W-04 fix scope: traced named-fit/array-predict paths and semi-supervised
  DataFrame fits. It does not claim a repository-wide audit of every
  scikit-learn estimator call; other callers that keep names on both sides
  are unchanged.
- R-04 does not change `architecture_metrics.py`'s edge-scope formula or the
  historical R441 committed file; it aligns the audit script's output with
  the ADR cycle definition and documents the edge-count scope difference.
- Rollback: revert this commit; no data/schema migration and no OpenAPI
  contract change.
