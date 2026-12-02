# ROUND 412 RESULTS — MASTER_PROMPT part25 Phases 1+2

Created round 412 (the 205th recorded run). Phase 0 was closed at r411
(`ROUND_411_BASELINE_AND_RESULTS.md`); this round executed **Phase 1
(architecture and quality, items 6–10)** and the reproducible core of
**Phase 2 (ML worker termination, items 11–17)**. Statuses use part25
§18's vocabulary exactly.

## Phase 1 — Architecture (items 6–10): PASS

| Item | Deliverable / evidence | Verdict |
| --- | --- | --- |
| 6 — data-flow documentation | `docs/ARCHITECTURE/DATA_FLOW.md`: the full UI → typed client → FastAPI route → domain service → JobManager → result/artifact → visualization/export trace, three lanes (ML training, dataset upload, figures) with live-verified file:line evidence at HEAD `b55e57ba`; the layer doc cross-links it (dated r412 note) | PASS |
| 7 — science in `pharmaml/<domain>/`, thin routes | Verified: routes orchestrate (validation, store wiring, job bodies) and import the science (`pharmaml.ml.training.train_model` et al.); no frontend transformation duplicates backend math (throwing DTO parsers only); honest caveat recorded — route modules are large orchestration files, the science is never re-implemented in them | PASS |
| 8 — API/OpenAPI ↔ TS drift guards | `tests/api/test_contracts.py` + `tests/test_frontend_foundation.py`: **14/14 dots to [100%], rc=0** at round open; re-run after the Phase 2 payload change: contract **6/6 rc=0** (the `parallelism` block is free-form — additive keys cannot drift the schema) | PASS |
| 9 — file moves | No file move this round — no ADR due; policy stands (`AMR_WORKSPACE_ADR.md` is the precedent) | NOT APPLICABLE |
| 10 — two programs separate | Verified unchanged: the root Next.js console reads only the documented version/stat carriers (boundary 3) | PASS |

## Phase 2 — ML worker termination (items 11–17)

| Item | Deliverable / evidence | Verdict |
| --- | --- | --- |
| 11 — reproduce the user's settings | `tests/test_ml_parallelism_reproduction.py::TestUserSettingsReproduction`: `n_jobs=14`, CV=3, HPO on, seeded fixture, across random-forest/extra-trees/XGBoost/LightGBM/CatBoost — all complete with real fold scores and honest telemetry (`requested=14`; `executed` ≤ 14 and, when clamped, WITH a stated reason). **Honest limitation**: the user's original dataset and exact model/CV/HPO configuration are not in the repository — the fixture reproduces the *settings class*, recorded here and in the module docstring | PASS (fixture scope) |
| 12 — one concurrency budget | Pre-existing (r402 Stage A): outer CV n_jobs + estimator-internal parameter + threadpoolctl native budget all ride `resolve_training_parallelism`; re-pinned by the new five-family internal-param tests (user pins win untouched) | PASS |
| 13 — telemetry | New report fields on every training run: `cpu_cores`, `matrix_bytes`, `matrix_kind` (dense/sparse), `matrix_dtype`, `folds`, `peak_rss_bytes` (main-process ru_maxrss — the loky pool is invisible to it, honestly documented), `sampled_rss_bytes` (one post-fit RSS sample over process + live children); `None` where the platform lacks the instrument | PASS |
| 14 — shared policy, sequential default | Pre-existing; unchanged and re-verified by the pin suites | PASS |
| 15 — over-budget reject/clamp | Pre-existing memory-aware clamp (concurrency only — never rows/folds/search space); the clamp-reason assertion rides the new reproduction tests | PASS |
| 16 — OOM vs native-crash separation | `_translate_worker_death` now classifies by EVIDENCE: an available-memory probe at translation time (< 10 % of total ⇒ memory-pressure-likely, else native-crash/external-kill-likely; "memory probe unavailable" when psutil is absent) — a hint riding the message, never a verdict; three forensic branch tests. No automatic retry exists: the sequential lever stays the user's explicit choice (identical seed/params by construction) | PASS |
| 17 — stress suite | The five-family n_jobs=14/CV=3/HPO lanes above + the telemetry/forensics guards: **13 new tests, 13/13 rc=0**; the neighboring pin suites (`test_ml_worker_termination`, `test_ml_parallelism_safety`, `test_runs`): **69 tests rc=0**; doctests on the changed modules rc=0; ruff green; mypy clean (2 files) | PASS |

## Round gates and ship

| Gate | Result |
| --- | --- |
| New regression file | 13/13, rc=0 |
| Neighboring pin suites | 69 tests, rc=0 |
| Contract guards | 14/14 at open; 6/6 after the payload change — zero drift |
| Notebook freshness ship-gate | 8/8 re-executed at pharmaml 1.2.280 (212 s, error-outputs=0, home-path-survivors=0) + 7 stripped twins; `test_notebook_variants` 48 dots rc=0 |
| Lint/types | root `bun run lint` clean; frontend `tsc` 0; ruff green; mypy clean on the changed files |
| Twelve-carrier bump | 1.2.279 → **1.2.280** (VERSION, pyproject, `__init__`, frontend package.json + version.ts, Cargo.toml, tauri.conf.json, version_info.txt, sbom.cdx.json, root README badge+checkout line, `src/lib/toolkit-version.ts`, FEATURES.md) + the CHANGELOG 1.2.280 entry |
| The ship | `pharma-ml-toolkit-v1.2.280.zip` = **30,771,792 B**, sha256 `a0883acc3f9be9e8…`, **six homes byte-identical** + the offsite mirror at **43** zips |
| Web console | dev server restarted after the r411 cache-purge aftermath; GET / **200** (183,255 B); zip-size API **30,771,792 B exact:true v1.2.280** |
| Pen-test `46921860735` | still **in_progress**, conclusion null at round close — **NOT TESTED** (in_progress ≠ PASS); rides the next round |
| Release/tag | **NONE** — the part25 rule; v1.2.276 stands as the published release |

## Resume map (next round, part25 Phase 3)

Phase 3 — explicit descriptors/fingerprints + Top-K (items 18–24): the
descriptor catalog with stable IDs, family-specific fingerprint
controls with 422 validation, the pre-run column/memory estimate, the
leakage-safe Top-K lane (supervised selection fit inside each CV fold),
and the persisted feature provenance. The pen-test verdict rides again.

— recorded round 412, the 205th run, at the 1.2.280 tree
