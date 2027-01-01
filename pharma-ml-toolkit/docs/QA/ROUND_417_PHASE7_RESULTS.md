# Round 417 — part25 Phase 7 QA results (the PK/PD Stage-4 chart contract)

**The 210th recorded run (the interactive "Continue MASTER_PROMPT part25" firing).**
Tree: `91f46cfe` (the r416 Phase-6 close) + this round's work; shipped as **v1.2.285**.

## §0 The round's standing checks (no rollback this time)

| Check | Verdict |
| --- | --- |
| Worktree at `91f46cfe` (= `origin/main`, byte-identical, clean) | OK — no rollback recovery needed |
| CI for the r416 push | run **47063084698 completed success** (+ Push-on-main 47063082501 + both dependabot graph runs green) |
| The pen-test ride | `47050352463` still `in_progress` (= no conclusions = **NOT TESTED**; every predecessor cancelled) |
| Release discipline | **v1.2.276 stands** — no new release/tag (the part25 rule) |

## §1 Phase 7 (items 40–45) — the reproduction and the defects found

The probe (`tools/pkpd_stage4_probe.py`, the item-40/41 discipline):
every chart family's raw API JSON traced through the real app
(TestClient on the same routes the UI calls). The evidence table:

| Family | The chart's X source (before) | The defect |
| --- | --- | --- |
| iv-bolus / bateman / superposition | the UI's request-side grid (`grid?.[i] ?? i`) | the answer carried NO time grid; the mutable grid drifts while a call runs; the index fallback fabricates an X |
| population (sync + job relay) | the same mutable grid | the job completes long after the grid may have been edited — the chart could draw wrong times or indices |
| PD | `pdResult.effect[i] ?? 0` | a missing Y was fabricated as `0` |
| pbpk | `rows[i].time` (per-row) | honest already — kept |
| sensitivity (the tornado) | the backend's own signed rows | honest rows, but no zero baseline and no dimensionless/units statement on the axes |

## §2 The corrections (the science, not the style)

1. **The chart's own X rides the answer** — `POST /iv-bolus`,
   `/bateman`, `/superposition` and `_population_body` (the sync body
   AND the job REST relay) now carry `times`: the exact grid the
   backend evaluated. The strict client parsers require it and refuse
   mismatched series lengths as transport errors (`the chart draws
   exact pairs only`).
2. **The honest pair zipper** (`pairsFromSeries`) — exact (x, y) pairs
   from the response's own arrays; `grid?.[i] ?? i` retired at every
   site (activeCurve, the three sim renders, the population envelope,
   the p5/p95 table, the subject-profile chart, the midpoint note, the
   exposure/export lanes); `effect[i] ?? 0` retired. Pairs sort
   ascending by X for the line (a documented presentation order —
   every point keeps its own measured Y; the API stays verbatim).
3. **Units + model on every chart** — `time (h)`, `concentration
   (mg/L)`, `C_plasma (mg/L)`, `concentration (mg/L)` → `effect
   (model units)`, the ODE column in `model units`; each caption names
   the model family and the endpoint.
4. **The population envelope** — three real series (mean solid, p5/p95
   dashed, legend) over the response's OWN grid; the shared
   `CurveFigure` gained the named multi-series lane.
5. **The tornado** — the signed elasticity on X with the dimensionless
   axis title, `zeroline` + an explicit full-height zero-baseline line
   at elasticity 0, the |Value| ranking (biggest at the top), the
   strengthened aria label.
6. **Single-point honesty** — a one-point answer draws the two-point
   minimum message (no fabricated curve); an empty grid is the route's
   own 422.

## §3 The registered chart contract (item 45)

`docs/QA/PKPD_CHART_CONTRACT.md` — the endpoint / field-mapping /
units / series / scale / chart-type table for all eight lanes + the
unit-convention statement (CL L/h · V L · dose mg ⇒ h and mg/L) + the
no-fabrication rules + the tornado's signed-effect schema. Pinned from
three sides:

- `tests/api/test_pkpd_chart_contract.py` — **12 tests**: every
  family's own-grid/verbatim rule, the unsorted-grid passthrough, the
  single-point answer, the empty 422, the PBPK per-row time, the PD
  pair series, the population sync body, the iv-bolus AUC anchors
  (CL→−1, V→0), the bateman C_max signed mix (F→+1), the sa.csv
  schema fields.
- `tests/test_pkpd_chart_contract.py` — **7 bridge drift guards**: the
  route's own-grid carriers, the client's exact-pairs checks, the
  page's no-fabrication rules (the retired patterns asserted absent),
  the units on the axes, the three-series envelope, the zero baseline,
  the contract doc's registration.
- `frontend/src/features/pkpd/__tests__/ConcentrationTimeCharts.test.tsx`
  — **6 vitest**: the response-grid proof (an answer whose 3-point
  grid deliberately differs from the UI's 49-point grid), the PD
  ascending sort with paired Y, the three-series population envelope
  (names/dashes), the single-point minimum message, and the two
  strict-parser refusals.
- `SensitivityTornadoCard.test.tsx` strengthened: the stub now probes
  the layout — the dimensionless axis title, `zeroline`, the
  zero-baseline shape, and the aria label pinned.

## §4 The gates (all green)

| Gate | Verdict |
| --- | --- |
| The neighboring PK/PD suites (10 files) | 193 passed |
| `test_docking_pkpd_md_viz_ad.py` + `test_contracts.py` | 72 passed (the population job relay carries `times`; the OpenAPI contract unchanged — the responses stay generic objects, 195 paths / 151 schemas) |
| The vitest PK/PD lanes | 51 passed over 8 files (45 prior + 6 new) |
| tsc / eslint / ruff / mypy | clean (the one `noUncheckedIndexedAccess` fix and the two ruff `noqa` sweeps in-round) |
| The version-carrier lockstep | 19 passed — the bump 1.2.284 → **1.2.285** over all carriers (VERSION, pyproject, `__init__`, tauri.conf, frontend package, version_info quadruple — the spaced tuple caught in-round, CHANGELOG lead, FEATURES stamp, APP_VERSION, the root README badge + statement, toolkit-version.ts, Cargo.toml, sbom) |
| `pip install -e .` | 1.2.285 editable |
| The ten-chunk gate | see the ship appendix (this file's §7) |
| The notebook freshness | re-executed at 1.2.285 (8 notebooks + the 7 twins regenerated) — the version-print guard green |

## §5 The honest ledger

- The **MD workspace's** own `xLabel="time"` chart (no units) is OUT
  of Phase-7 scope (the PK/PD workspace is the phase's lane) — left
  as-is, noted for the Phase-8 visualization lane.
- The strict length checks in the parsers are transport guards; the
  backend always answers exact pairs (pinned by the API tests) — the
  guards exist so corruption can never silently truncate a chart.
- The `times` additions do not change the OpenAPI contract (the
  response schemas are generic objects) — 195 paths / 151 schemas
  unchanged, no contract re-export needed (pinned by
  `test_contracts.py` passing verbatim).
- **No release/tag** — v1.2.276 stands (the part25 rule); 1.2.285 is a
  dev-only carrier bump.

## §6 The pen-test / CI verdicts

- CI at the r416 HEAD: green (§0). This round's own push verdict rides
  the close-out commit — recorded in the worklog after the API check.
- The pen-test `47050352463`: `in_progress` all round = **NOT TESTED**
  (the standing verdict; every completed predecessor cancelled).

## §7 The ship appendix

Recorded after the build/vendor/offsite steps complete (the sha256 and
the six homes + offsite byte-verification, the ten-chunk verdict, the
browser verification of the web console at 1.2.285).

### §7.1 The r416 rollback resurrection found and re-retired (in-round)

The r416 commit `91f46cfe` re-tracked two retired sets the sandbox
rollback had resurrected as untracked files (its `git add -A` ran
after that round's gates): the r398 batch-1 mirror
`scratch/ml-codes-extract/` (118 files) and 6 of the r400 batch-3
evidence-screenshot twins. The q-s leg caught both this round. The
r398/r400 discipline ran verbatim: the `g5_preflight_r398.py` re-run —
**SAFE, zero mirror-only content** (every on-disk mirror file
sha-identical to a canonical copy under `extracted/`/`upload/`); the
focused 6-twin preflight — **SAFE** (every twin sha-identical to its
keep-side AND a tracked blob at HEAD, byte-for-byte restorable); both
sets `git rm`'d again; `tests/test_repository_hygiene.py` **6 passed**.
The honest ledger: `91f46cfe` shipped with the hygiene guard red (the
resurrection was committed after the r416 gates ran — that round's
green q-s verdict predated its own final `git add -A`).

### §7.2 The vitest full-run timeouts (the load decode)

The first full vitest run (845 collected) reported 2 failures — both
`TestTimeoutError: Test timed out in 5000ms` in
`ReceptorFormatLane.test.tsx`, which ran concurrently with the
notebook re-execution (8 sklearn-heavy notebooks) AND the chunk gate's
pytest legs. The isolated re-run: **3 passed**. The consolidated
re-run (on the quiet machine, after all other gates) is the verdict of
record in §7.3.

### §7.3 The consolidated verdicts

| Gate | Verdict |
| --- | --- |
| The ten-chunk gate | every leg closed; the four red legs (a-c/d-e/m-o/q-s) were the notebook-race ×2 + the mid-gate counter fix + the §7.1 resurrection — **the consolidated re-run 161 passed** (checkpoint-tooling + documentation-consistency + notebook-variants + repository-hygiene); the api leg rc=0 (643s) first-try |
| The consolidated vitest | **845/845 over 124 files, rc=0** (§7.2's timeouts decoded as load contention) |
| The collection | 8,420 tests+api + 937 doctests = **9,357** (the pin trued measurement-last) |
| The census walk | **2,134 files / 666,172 lines** (measured twice, identical) |
| The notebook re-execution | 8 notebooks at 1.2.285 (473s, zero error-outputs, zero home-path survivors) + the 7 twins re-stripped; the variants gate 119 passed |
| The ship | the zip sha256 + the six-homes + offsite byte-verification ride the worklog + the counter (the round's terminal record) |
