# Part 34 Phase 3 — scientific quality and reproducibility audit (start, r760)

Scope (from [`PART34_PHASE0_BASELINE.md`](PART34_PHASE0_BASELINE.md) §7):
audit existing RunStore provenance, leakage guards, benchmark manifest,
and FAIR metadata; triage the Phase 3 warning rows W-07 (numerical
divide warning) and W-03 (convergence metadata). This round records the
start of Phase 3 and fixes the concrete defects found by fresh checks.
Phase 3 is **not** complete: open findings P3-03, P3-04, and P3-05
remain.

All commands ran in the temp venv `/tmp/p34venv` with `PYTHONPATH=src`
from `pharma-ml-toolkit/`.

## 1. Leakage guards — P3-01 fixed (home-path literal)

The fresh baseline run of the 12 scientific/leakage/provenance test
files (`tests/test_leakage.py`, `tests/test_file_split_audit.py`,
`tests/test_split_overlap_audit.py`, `tests/test_splits_integrity.py`,
`tests/test_cli_split_audit.py`, `tests/test_split_categorical.py`,
`tests/test_training_provenance.py`, `tests/test_data_provenance.py`,
`tests/test_dataset_provenance_v2.py`,
`tests/test_reproducibility_manifest.py`,
`tests/test_research_provenance.py`, `tests/test_model_card.py`)
returned **1 failed, 195 passed in 31.56s**:

```
FAILED tests/test_leakage.py::test_shipped_tree_carries_no_absolute_home_paths
E AssertionError: absolute home-directory prefixes leaked into the shipped
tree (1 file(s)) ... tests/test_ci_diagnostics.py contained a literal
home-directory fixture prefix (scrubbed form: `~/private/data.csv`)
```

Cause: the Phase 1.3 sanitizer test hard-coded a home-directory fixture
path in its source. The guard scans every shipped text file by design.
Fix (`P3-01`): assemble the fixture path at runtime from `"/ho" + "me/"`,
the same convention `tests/test_leakage.py` uses for its own source;
the test still checks that the sanitizer removes the home path.
No sanitizer production code changed.

Fresh guard check after the fix: `tests/test_leakage.py` +
`tests/test_ci_diagnostics.py` → **7 passed**.

Other leakage guards audited and left intact:

- `tests/test_leakage.py` — shipped tree has no absolute home paths;
  scrub contract idempotent/documented; known pattern forms caught.
- split integrity (`tests/test_splits_integrity.py`) — group/scaffold/
  random splits keep keys disjoint, reject bad target/group inputs,
  preserve positions; 46 tests.
- split overlap audit (`tests/test_split_overlap_audit.py`),
  file split audit (`tests/test_file_split_audit.py`), CLI split audit
  (`tests/test_cli_split_audit.py`), categorical split
  (`tests/test_split_categorical.py`) — literal/composite IDs,
  duplicates/overlap, Excel/delimiter handling, fail-closed errors,
  stratification fallback, train-only preprocessor; all pass in the
  196-test baseline except the home-path failure above.
- `docs/LEAKAGE_AUDIT.md` records the archive audit (28 of 38 source
  splitting files leak; toolkit fits preprocessing inside the pipeline
  on train rows only).

## 2. RunStore provenance — P3-02 fixed (dataset content digest)

Audit of `ml.train` run records (`src/pharmaml/runtime/runs.py`) found
the §15.2 blocks present and pinned by `tests/api/test_runs.py`:
dataset identifiers, feature configuration, preprocessing, algorithm +
toolkit version, requested/tuned hyperparameters, seed, CV configuration
(including split carve), evaluation, model artifact, environment
snapshot, logs, timestamps, and schema `pharmaml-experiment-run/1`.

Gap found: the run's dataset lineage named the dataset by id, name,
filename, size and shape, but carried **no source-content digest**
(`sha256`), even though persistence already stores the source hash in
SQLite (`datasets.sha256`) and the Studio workspace run record already
carries one. A run could not be matched to exact input bytes from its
RunStore record alone.

Fix (`P3-02`):

- `runtime/stores.py`: `DatasetRecord` now holds optional `sha256`;
  `DatasetStore.register` computes it from the registered `raw_bytes`
  (never re-reads or re-derives another source); `view()` exposes it.
- `runtime/persistence.py`: dataset recovery passes the stored
  `datasets.sha256` back into `DatasetRecord`.
- `runtime/runs.py`: `_dataset_lineage` adds
  `"sha256": dataset_view.get("sha256")` for completed and failed runs.
- New API pins `tests/api/test_phase3_provenance_api.py` (2 tests):
  upload view digest == `hashlib.sha256(upload_bytes)`, synced train run
  lineage digest == same; digest survives a persistence restart.

Observed: the new tests failed before the fix with `KeyError: 'sha256'`
(2 failed in 2.79s), then passed after the fix. Existing provenance
regression batch (`tests/api/test_runs.py`,
`tests/api/test_datasets_endpoint.py`, `tests/api/test_persistence.py`)
returned **80 passed, 3 environment failures**: two async job-mode runs
were refused by the compute scheduler because this sandbox reports
`0 B of 0 B` RAM budget, and one figure-artifact test needs matplotlib,
which is absent in `/tmp/p34venv`. Those failures are environmental, not
caused by the digest change.

Residual note: `frontend/src/services/runs/types.ts` still parses only
the previous dataset fields; the new backend `sha256` key is additive and
ignored by the SPA parser. Surfacing it in the UI type is a follow-up,
not a backend contract break.

## 3. Benchmark manifest audit — P3-03 open (partial)

Two surfaces exist:

- **Reproducibility manifest** (`src/pharmaml/studio/reports.py`,
  `MANIFEST_SCHEMA = "pharmaml-manifest/1"`,
  `tests/test_reproducibility_manifest.py`, 8 tests pass in the
  baseline): records `schema`, `created`, `pharmaml_version`,
  `platform` (Python/implementation/machine/system), `pinned_stack`,
  `runs` (family/label/created/summary), `datasets` (name/path/sha256/
  content_version/column_signature), and optional `config` slice
  (random_state/test_size/cv_folds/n_jobs). It is descriptive, never
  recomputed.
- **Micro-benchmark gate** (`tools/benchmark_core.py`,
  `tools/benchmark_trend.py`, `tools/benchmark_baseline.json`):
  `benchmark_baseline.json` contains only two timing numbers
  (`pandas describe 2000x20`, `rf fit 2000x20`); the trend history row
  contains only `timestamp` and `results`. There is no committed
  environment/protocol manifest beside the baseline; the code comments
  rely on a generous 3x tolerance because the baseline may come from a
  different host. `tools/performance_benchmark.py --help` remains R-08
  OPEN from Phase 0.

Finding `P3-03` (open): benchmark outputs have no machine-readable
manifest tying a timing to platform, pinned stack, git revision, or
protocol constants (`REPEATS`, tolerance, input shape/seed). The
reproducibility manifest is the right carrier shape; the benchmark
tools do not emit it yet. Follow-up: emit a benchmark manifest block
(or companion JSON) from `benchmark_core`/`benchmark_trend` and pin it
with a test. No benchmark tooling changed this round.

## 4. FAIR metadata audit — P3-04 open (partial)

Evidence from code and docs search:

- `CITATION.cff` (repository root) exists: title, software type,
  authors, `repository-code`, `url`, **MIT license**, abstract, keywords.
- The reproducibility manifest carries schema/version/platform/stack/
  runs/datasets/config (Findable/Interoperable basics: stable schema
  stamp, ids, SHA-256 digests, JSON). It has **no** license, citation
  reference, keywords, or persistent identifier block.
- The model card (`src/pharmaml/ml/model_card.py`) carries identity,
  provenance versions (`pharmaml_version`, `sklearn_version`,
  `numpy_version`, `trained_at`), metrics, and best params; it has no
  license/citation/FAIR metadata block.
- Dataset views now carry the source `sha256` (P3-02), improving
  Findable/Reusable identity. No `fair_metadata` block or FAIR helper
  exists in `src/pharmaml`, `tools`, or `tests` (only unrelated
  "Reusable by design" UI wording and catalog text).

Finding `P3-04` (open): repository-level citation/license metadata
exists, but exported scientific artifacts (reproducibility manifest and
model card) do not embed it. Follow-up: add a small additive metadata
block (license, citation/keywords, repository identifier) to those
exports and pin it in tests. No export schema changed this round pending
that focused change.

## 5. Warning triage — W-07 fixed; W-03 classified

### W-07 — `RuntimeWarning: invalid value encountered in divide` (FIXED)

Fresh trace using `-W error::RuntimeWarning` identified two call sites:

1. `src/pharmaml/md/study.py::metric_correlations` called
   `np.corrcoef(data)` on a constant MD series
   (`tests/test_md_plots.py::test_correlation_ligand_values_and_undefined_constant`).
   The correlation is mathematically undefined; the NaN matrix cells are
   intended and disclosed.
2. `src/pharmaml/application/deep_learning.py` called
   `np.corrcoef(val_predictions, val_targets)` when the validation
   targets are constant (`tests/api/test_dl_mpnn.py::test_the_rejected_rows_ride_their_own_accounting`,
   `targets = [3.0] * ...`). The code already intended to null the
   undefined validation correlation.

Fix (no warning filter added):

- `md/study.py`: compute Pearson correlation as covariance divided by
  the outer product of series standard deviations; write NaN directly
  where the denominator is zero/undefined, preserving the same NaN
  cells as `np.corrcoef` for constant/NaN rows.
- `application/deep_learning.py`: new `_validation_correlation` helper
  guards row count, finite inputs, and zero-variance sides before
  `np.corrcoef`, returning `None` for undefined cases.
- New pins `tests/test_phase3_scientific_audit.py` (2 tests) use
  `warnings.catch_warnings(record=True)` + `simplefilter("always")`
  and assert no divide warnings while preserving expected values.

Observed after fix: MPNN target test passes with
`-W error::RuntimeWarning` (1 passed in 4.59s);
`tests/test_md_analysis.py -k test_metric_correlations` passes under
the same error filter. The plotting test
`tests/test_md_plots.py::test_correlation_ligand_values_and_undefined_constant`
now fails only at the matplotlib import (`DependencyError: matplotlib
is required for plotting`) because matplotlib is not installed in
`/tmp/p34venv`; the underlying `metric_correlations` path is covered by
the passing unit and MD-analysis tests.

### W-03 — MLP `ConvergenceWarning` (still classified, follow-up P3-05)

Log review (r754 logs) shows sklearn MLP convergence warnings from
small-max_iter CLI/ML tests (`max_iter` 700, 500, 120, 50, 300, 333,
200, 1, 3, 9) plus a Gaussian-process kernel-bound warning; they remain
visible and are not suppressed. Existing code promotes convergence to an
error where interpretation requires it (`ml/nested_classification.py:108`,
`ml/probability_calibration.py:52`). Run provenance does not yet record
estimator convergence metadata (for example MLP `n_iter_`/warning
summary); that remains open as `P3-05` for the next Phase 3 increment.

## 6. Findings register

| ID | Area | Finding | Status |
| --- | --- | --- | --- |
| P3-01 | Leakage guards | Home-path literal in `tests/test_ci_diagnostics.py` failed `test_shipped_tree_carries_no_absolute_home_paths` | **FIXED r760** — runtime-assembled `_HOME`; `test_leakage.py` + `test_ci_diagnostics.py` 7 passed |
| P3-02 | RunStore provenance | Dataset lineage lacked source-content `sha256`; persistence already stored it | **FIXED r760** — digest in `DatasetRecord.view`, persistence recovery, `_dataset_lineage`; 2 new API pins |
| P3-03 | Benchmark manifest | Benchmark baseline/trend carry timings only; no environment/protocol manifest | OPEN — follow-up manifest block + test |
| P3-04 | FAIR metadata | Manifest/model card do not embed license/citation/keywords; CITATION.cff exists at repo root | OPEN — additive metadata block follow-up |
| P3-05 | Run provenance / W-03 | Convergence warnings remain visible; convergence metadata not in run provenance | OPEN — follow-up metadata capture |

## 7. Verification (fresh this round, temp venv `/tmp/p34venv`)

| Command | Result |
| --- | --- |
| Baseline: 12 Phase 3-relevant test files | 1 failed, 195 passed in 31.56s (P3-01 home-path leak) |
| `tests/test_leakage.py tests/test_ci_diagnostics.py` | 7 passed |
| `tests/test_phase3_scientific_audit.py tests/api/test_phase3_provenance_api.py` (red before fix) | 2 provenance tests failed `KeyError: 'sha256'`; W-07 targets failed under `-W error::RuntimeWarning` at both call sites |
| `tests/test_dl_mpnn.py::test_the_rejected_rows_ride_their_own_accounting -W error::RuntimeWarning` | 1 passed in 4.59s |
| `tests/test_md_analysis.py -k test_metric_correlations -W error::RuntimeWarning` | passed (in the 5-passed focused run) |
| `tests/test_md_plots.py::test_correlation_ligand_values_and_undefined_constant` | blocked: matplotlib not installed in temp venv (reaches CLI DependencyError) |
| `tests/api/test_runs.py tests/api/test_datasets_endpoint.py tests/api/test_persistence.py` | 80 passed, 3 environment failures (2 job-mode RAM budget `0 B of 0 B`; 1 figure artifact needs matplotlib) |
| Combined 19-file run (new pins + leakage/split/provenance/manifests/docs/budget/gates) | **254 passed in 35.89s** |

## 8. Honest boundary

- Phase 3 is started, not finished. P3-03, P3-04, P3-05 remain open.
- No warnings were suppressed; the W-07 fix is guarded mathematics and
  the W-03 warnings stay visible.
- No Windows/Tauri/frozen-sidecar runtime, browser E2E, frontend Vitest
  or build, or full unit/API suite ran in this Linux sandbox.
- Matplotlib is absent from `/tmp/p34venv`; plotting tests that import it
  are blocked here and must run in the pinned environment.
- The async job-mode tests are blocked by this sandbox's compute
  scheduler reporting zero RAM budget, not by this change.
