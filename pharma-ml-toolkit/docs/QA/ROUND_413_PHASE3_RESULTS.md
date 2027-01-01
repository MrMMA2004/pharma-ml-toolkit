# ROUND 413 RESULTS — MASTER_PROMPT part25 Phase 3 (+ the r412 CI repair)

Created round 413 (the 206th recorded run). The round opened on the
r412 push-trigger CI verdict: **run 46955845248 completed FAILURE**
(Studio frontend, the contract-guard step) — repaired first, then
part25 **Phase 3 (explicit descriptors/fingerprints + Top-K, items
18–23)** executed. Statuses use part25 §18's vocabulary.

## 0. The r412 CI repair (the round's first commit)

| Fact | Evidence |
| --- | --- |
| The failure | `test_windows_pipeline::test_the_version_carriers_stay_in_lockstep` red at `a8f8f2ee`: the r412 carrier sed matched the dotted `1.2.279` strings but NOT the comma-form `filevers/prodvers (1, 2, 279, 0)` quadruple in `packaging/windows/version_info.txt` |
| The fix | both tuple lines (and the stale structural comment) trued 279 → 280; `test_windows_pipeline` 9/9; the full 65-test CI guard lane rc=0 locally |
| The re-ship | the shipped 1.2.280 zip carried the drifted carrier — same-version re-ship at the corrected tree: **30,775,099 B `0613f963…`**, six homes byte-identical + offsite |
| The verification | the repair push `a899c2f9`: **CI completed success** + Push-on-main success (the live GitHub verdict) |

## 1. Phase 3 deliverables (items 18–23): PASS

| Item | Deliverable | Verdict |
| --- | --- | --- |
| 18 — descriptor catalog | `pharmaml/chem/descriptor_catalog.py`: stable IDs (`rdkit.<name>` × 217, `fp.morgan/rdkit/atom_pair/avalon`, `maccs`, `mordred.all`), kind/family/description (upstream RDKit docstrings — never invented), units ONLY where chemically documented (else honestly "undocumented"), cost class, missing behavior; `GET /api/v1/chemistry/descriptor-catalog` (family/kind/free-text search); the exact-column compute lane (`columns` on `POST /chemistry/descriptors` → engine names; unknown/non-rdkit ids are typed 422s); the engine subset lane (`compute_descriptors(columns=...)`); the frontend `DescriptorCatalogPanel` (search + filters + checkbox selection + live estimate) wired into the Datasets workspace | PASS |
| 19 — family-specific controls | declared per family in the catalog: radius ONLY for Morgan, counts only Morgan/Avalon, chirality only Morgan, MACCS fixed 166; an undeclared control on a family (e.g. radius on `fp.rdkit`) is a typed 422 at the estimate boundary | PASS |
| 20 — pre-run estimate | `POST /api/v1/chemistry/descriptor-estimate`: honest columns × rows × itemsize arithmetic (float64/uint8/uint32), per-entry breakdown, no fabricated wall-clock numbers; JobManager/progress/cancel unchanged on the compute lane | PASS |
| 21 — leakage-safe Top-K | `pharmaml/ml/feature_selection.py`: `FoldAwareTopK` (a fold-fit sklearn pipeline step — CV refits it per train fold by construction) + `top_k_report` (explicit per-fold selection, each fold's set + scores persisted); the two-halves leakage probe pins that folds select DIFFERENT features where a global prefit launders both signals into one ranking; `POST /api/v1/ml/feature-selection` | PASS |
| 22 — unsupervised only without target | `variance` / `redundancy` (honest fewer-than-k reporting); `claims_predictive_relevance: False`; supervised-with-no-target is a typed rejection | PASS |
| 23 — provenance persists | method, k, cv, seed, full feature-id list, selected columns, per-fold (supervised) or full (unsupervised) scores, engine version, dataset id | PASS |
| 24 — alignment | the compute lane's per-row reject accounting unchanged (row/input/reason); the selection report's stored feature schema is what inference consumes | PASS (pre-existing accounting re-verified) |

## 2. Round gates

| Gate | Result |
| --- | --- |
| New tests | catalog 17 + engine-subset 5 + feature-selection 13 + catalog-API 9 + selection-API 5 = **49 new, all green** |
| Contract | regenerated **193 paths / 147 schemas**; the six count pins trued (190→193, 145→147); drift guards **14/14 rc=0** |
| Pin suites | runs/rsm/registry/multiresponse **53 rc=0** |
| Chemistry API neighbors | 13 rc=0 |
| Full vitest | **811/811 over 120 files** (807/119 at r410 + the 4 panel tests) |
| Types/lint | tsc 0; ruff green (4 auto-fixed import/order nits); mypy clean; doctests rc=0 |
| Notebook freshness | 8/8 re-executed at pharmaml 1.2.281 (215 s, zero errors, zero home-path survivors) + 7 stripped twins; variants guard 47 rc=0 |
| Twelve-carrier bump | 1.2.280 → **1.2.281** — the comma-form tuple included THIS time (the r413 lesson applied); lockstep guard 9/9 |
| The ship | `pharma-ml-toolkit-v1.2.281.zip` = **30,801,509 B `90c283b0…`**, six homes byte-identical + offsite **44** |
| Web console | GET / **200** (183,252 B); zip-size API **exact:true v1.2.281**; browser-verified: the page renders, carries the 1.2.281 stamp, the footer rides the document end (3,967 px page, natural push) |
| Environment | the node_modules reaper struck THREE times this round (frontend deps, then root deps twice) — each recovered; the final boot used the one-call install→boot window |
| Pen-test `46921860735` | still **in_progress**, conclusion null at round close — **NOT TESTED**; rides |
| Release/tag | **NONE** — the part25 rule; v1.2.276 stands |

## 3. Honest ledger

- The frontend wiring caught one real defect before merge: invoking the
  page's side-effecting `resolveComputeLines()` during render caused a
  re-render loop — replaced with the pure state values; the page suite
  then 42/42.
- The mordred family entry is family-level (`mordred.all`) by design:
  mordred's ~1,800 column names are version-dependent — the catalog
  declares the family + its honest missing behavior rather than
  pinning a volatile name list.
- Phases 4–19 ride the phase order.

## Resume map (next round, part25 Phase 4)

Phase 4 — RDKit SA Score packaging (items 25–29): the
`fpscores.pkl.gz` frozen-app lane, provenance/SHA-256 packaging, the
runtime path resolution without hardcoded `_internal`, the fail-loud
build check, and the reference-molecule tests. The pen-test verdict
rides again.

— recorded round 413, the 206th run, at the 1.2.281 tree

## Addendum — the second session (the verification pass + the CI catch, same run number per the r410 precedent)

The round's own push-trigger CI caught what the local gates missed:
**run `46964397806` (CI at `e33be118`) completed FAILURE** — the
Studio-frontend "Run frontend and workspace contract guards" step, all
13 sibling jobs green. The single red:
`tests/test_frontend_services.py::test_chemistry_rest_surface_covered`
— the chemistry REST-surface pin still expected the pre-Phase-3 route
set; the two new lanes (`GET /api/v1/chemistry/descriptor-catalog`,
`POST /api/v1/chemistry/descriptor-estimate`) moved the surface and
the pin was not trued (the six trued count pins covered paths/schemas,
not this route-inventory pin).

The repair (second session): the pin trued with the two routes +
provenance comment; the exact CI lane re-run locally
(`test_frontend_foundation + test_frontend_services +
test_frontend_startup + test_*_workspace + test_windows_pipeline`):
**137 dots, rc=0**. Because `tests/` rides the zip (324 entries), the
same-version re-ship rule applied (the r413-fix precedent): the
1.2.281 zip rebuilt at the corrected tree = **30,805,013 B
`11b30471…`**, six homes byte-identical + offsite; the web console
re-verified after the node_modules reaper struck AGAIN (third strike
this round; the daemon restart window): GET / **200**, zip-size API
**30,805,013 B exact:true v1.2.281**.

Everything else re-verified live from this session: the 49 new Phase 3
tests rc=0; the combined guard lane (contract + foundation + lockstep
+ notebook-variants + runs/rsm/registry/multiresponse pins) **195 dots
rc=0**; vitest **811/811 over 120 files rc=0** (the first attempt's
rc=1 was the `--reporter=basic` flag — not a test failure, zero tests
ran — honestly recorded); tsc 0; ruff/mypy clean on the Phase 3 files;
the pen-test `46921860735` still **in_progress** at this session's
API check — **NOT TESTED**, rides. **NO release/tag** (the part25
rule; v1.2.276 stands).

— addendum recorded by the second session of the 206th run
