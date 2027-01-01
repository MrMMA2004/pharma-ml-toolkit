# Round 422 — part25 Phases 14 + 15 (two phases in one round): the auditable cleaning pipeline + survey sampling, and the algorithm taxonomy (1.2.288 → 1.2.289)

**Status: PASS** — both phases implemented, tested, gated and shipped;
the honest ledger (what is proven, what is stated, what is refused)
rides every section below.

## 1. The phase texts and what they demanded

**Phase 14 (CLEANING/SAMPLING)**: the cleaning operations (rename,
duplicates, range, missing, outliers, reverse/recode, dummy encoding,
score scaling) each with preview/dry-run, raw source preservation,
derived-dataset registration, changed/dropped rows with reasons and
undo; transforms fitted only within training folds; the probability
sampling designs (simple random, systematic, stratified, cluster,
multistage) separated from the non-probability ones (convenience,
snowball, quota, purposive); weights/inclusion probabilities/strata/
cluster IDs preserved; non-probability never presented as
representative; sampling never confused with model splits.

**Phase 15 (ALGORITHMS/DL)**: the algorithms categorised (supervised
classification, regression, unsupervised clustering, dimensionality
reduction, anomaly, RL, evolutionary optimization); the requested
list included only after auditing the current catalog; the model card
carries task/schema/hyperparameters/validation/resources/limitations/
persistence; MDP is a framework, clustering is unsupervised, t-SNE is
visualization, GAN/Diffusion are generative; current engines reused.

## 2. Phase 14 — the implementation

`src/pharmaml/ml/data_cleaning.py` (the nine operation kinds):

| Requirement | The implementation | The proof |
|---|---|---|
| rename | `RenameOp` — collision/self-map validation | `TestRename` (4) |
| duplicates | `DuplicatesOp` — first/last/none keep policies, the keeper named per dropped row, NaN-key rows still get reasons (the mask walk drives the drop list; pandas groupby drops NaN keys — the honest repair) | `TestDuplicates` (6) |
| range | `RangeOp` — drop (reasons carry the bound) or clip | `TestRange` (5) |
| missing | `MissingOp` — drop rows / fill median / mean / constant; the statistic LEARNS on the fit frame | `TestMissing` (7) |
| outliers | `OutlierOp` — IQR or z-score fences learned on the fit frame; drop or flag (`<col>_outlier` boolean) | `TestOutliers` (5) |
| reverse/recode | `RecodeOp` (unmapped values pass through and are LISTED) + `ReverseCodeOp` (the Likert flip `low + high - old`; out-of-scale values rejected) | `TestRecodeAndReverse` (4) |
| dummy encoding | `DummyOp` — categories frozen from the fit frame; unseen values encode as all zeros and are reported per row | `TestDummy` (3) |
| score scaling | `ScaleOp` — zscore/minmax learned on the fit frame; rank is a per-frame ordering (nothing learned, the report says so) | `TestScale` (5) |
| preview/dry-run | `apply_cleaning(..., dry_run=True)` — the FULL report, `frame=None` | `TestPreviewDryRunAndProvenance` (4) |
| raw preservation | every op returns new frames; the raw is assert-equal after the chain | ibid. |
| derived registration | `DerivedDatasetRegistry` — name, source, op chain, both fingerprints; duplicate names need explicit `replace=True`; dry-run results refuse registration | `TestTheDerivedDatasetRegistry` (5) |
| undo | `undo_cleaning(..., steps=N)` — deterministic replay of the chain's head; steps > chain rejected; full undo returns the raw | `TestUndo` (5) |
| fit on training folds | `fit_frame=` lane + `fit_cleaning`/`CleaningPlan` (frozen params never refit — the plan-apply over a different frame reuses the frozen mean/sd/categories); `fit_scope` names the choice in the provenance | `TestTheFittedPlan` (2) + the fit-frame tests per op |

`src/pharmaml/ml/sampling.py` (the nine designs):

| Design | Inclusion probability | Honesty |
|---|---|---|
| simple_random | `n/N` exactly | seeded, reproducible |
| systematic | `1/interval` (start uniform over `0..k-1` makes it exact for every row); the realized count reported when `N % k != 0` | the note says "reported, never silently rounded" |
| stratified | `n_h/N_h` per stratum (largest-remainder allocation summing to `n` exactly) | per-stratum population/target/selected in the report |
| cluster | `c/C` (whole clusters enter) | per-cluster report |
| multistage | `(c/C) * (m_h/N_h)` — the two-stage product | small clusters' realized counts reported |
| convenience | **none exist** | `representative=False`, `inclusion_prob=None`, the statement says order-of-arrival |
| snowball | **none exist** | network expansion through the caller's link map, per-wave report |
| quota | **none exist** | fills in frame order; UNFILLED quotas reported, never padded |
| purposive | **none exist** | the caller's criterion, recorded not invented |

Weights are exactly `1/pi` for probability designs. The
sampling-vs-splits separation is asserted LIVE (the test imports
`pharmaml.ml.splits.SPLIT_STRATEGIES` and checks the
random/stratified/scaffold/group/temporal strategies) — the note
rides every draw's report.

## 3. Phase 15 — the implementation

`src/pharmaml/ml/algorithm_catalog.py` — 37 cards:

* **34 requested names present** (the audit list) + ridge/lasso/
  elastic_net carried as cards beyond the literal one-line list
  (`catalog_audit()["beyond_the_requested_list"]` states it).
* **Statuses**: 34 native, 1 external (XGBoost — wired through the
  registry with the thread policy), 2 reference (GAN, Diffusion —
  `engine: "none (…)"`, the card says "no engine is shipped …
  taxonomy, not a claim").
* **The engine audit is live**: the parametrized test imports every
  named module (`pharmaml.ml.models`, `unsupervised`, `hierarchical`,
  `clustering`, `manifold`, `anomaly`, `reinforce`, `sequences`,
  `cnn`, `transformer`, `gnn`, `autoencoder`, `multiobjective`) and
  asserts the card names it; the registry card asserts the
  33-family `MODEL_REGISTRY` itself.
* **The semantic corrections stated in the cards** (tested): MDP's
  `categories == ("framework",)` and its limitations say "not an
  algorithm"; every clustering entry is tagged unsupervised and its
  schema has no `-> y`; t-SNE's task says VISUALIZATION and its
  limitations say "not a prediction classifier" (plus the classic
  over-read warning); GAN/Diffusion carry the generative tag with
  reference status.
* **Every card has the seven fields non-empty** (task, schema,
  hyperparameters, validation, resources, limitations, persistence)
  — the test walks all 37.

## 4. The API families and the frontend lanes

* `/api/v1/cleaning` — catalog GET, preview POST, apply POST (with
  `fit_columns` = the training-fold table through the wire, and
  `register_derived` + `register_name` for the registry), undo POST,
  derived GET. `tests/api/test_cleaning.py` (12).
* `/api/v1/sampling` — catalog GET + draw POST.
  `tests/api/test_sampling.py` (12).
* `/api/v1/algorithms` — catalog/category GET + search GET + card
  GET. `tests/api/test_algorithms.py` (12).
* The contract: **220 paths / 166 schemas**, export verified stable
  across processes AND hash seeds (the r421 anti-collision rule
  held: every DTO carries the `Cleaning*`/`Sampling*` prefix); the
  six frontend contract pins re-trued (210 -> 220 paths,
  161 -> 166 schemas); `api.d.ts` regenerated (16,482 lines).
* The frontend: `services/ml/dataCleaning.ts` +
  `services/ml/algorithmCatalog.ts` (the narrowing parsers; a
  non-probability draw's null probabilities are never coerced) +
  `features/ml/CleaningSamplingLane.tsx` (the op chain with
  preview/apply/undo, the per-row reasons, the frozen-parameter
  lines, the registry listing, the probability/non-probability draws
  with the honest statements and the always-visible splits note) +
  `features/ml/AlgorithmCatalogLane.tsx` (the category chips with
  counts, the search, the full cards with the status badges and the
  reference-card no-engine honesty) mounted in the ML page.

## 5. The gates

| Gate | Verdict |
|---|---|
| ruff (the new modules/routes/suites + whole `src/pharmaml/`) | clean (the PERF102 + I001 classes auto-fixed; no unsafe fix needed) |
| mypy (the 6 new/changed sources) | clean (the pandas Optional stub arms asserted honestly) |
| the new backend suites | 64 + 40 + 48 = 152 tests, all green |
| the new API suites | 36 tests, all green |
| the module doctests | 6 + 2 + 7 = 15, green |
| the consolidated vitest | **922/922 over 133 files** (+13 over r421's 909/131), tsc 0 — from the outside-the-tree escape copy (the reaper returned again: the toolkit frontend's node_modules is dead; `~/fe-r421` still alive) |
| the six contract pins | re-trued 220/166, green |
| the contracts + foundation suites | 14 green |
| the version-carrier lockstep | green at 1.2.289 (the quadruples `(1, 2, 289, 0)` bumped FIRST this time — the r417/r421 lesson applied proactively) |
| the collection | **8,801 backend + 954 doctests = 9,755** (r421: 8,613 + 939) |
| the 8-notebook battery | re-executed at 1.2.289 (see §7) |

## 6. The ship

Version **1.2.288 -> 1.2.289** across every carrier: the ten text
carriers (`__init__.py`, `pyproject.toml`, `Cargo.toml`,
`tauri.conf.json`, `frontend/package.json`, `frontend/src/lib/version.ts`,
`VERSION`, the SBOM `pharmaml` component, the FEATURES freeze stamp,
the root README badge + checkout line — the r421 CI-caught carrier),
the `version_info.txt` strings AND the spaced quadruples, and the web
console's `src/lib/toolkit-version.ts`.

The zip: `pharma-ml-toolkit-v1.2.289.zip` = **31,165,901 B** (the
size fixed point verified to reproduce itself in the built bytes); the
sha256 lives in the worklog/counter outside the archive (the §6
self-reference rule: a digest claimed inside its own container can
never converge).

## 7. The notebook battery

The 8 notebooks re-executed at 1.2.289 (the r395 battery pattern,
double-forked): the version stamps in the executed outputs carry
1.2.289, the twins stripped.

## 8. The honest ledger

* The pen-test ride: `46921860735` cancelled = **NOT TESTED** (the
  standing); `47176803009` in_progress at the round's open = **NOT
  TESTED** (the tenth ride without a conclusion).
* v1.2.276 remains the only published release; 1.2.289 is a dev-only
  carrier bump.
* The cleaning API is deliberately bounded to inline tables (200
  rows x 50 columns, 12 ops; the sampling lane 500 rows) — the
  sync-only light-compute precedent; large tables ride the dataset
  stores, not this lane.
* The vitest ran from the escape copy because the toolkit
  frontend's node_modules died again (the r419/r421 reaper class);
  the suite and tsc are the real verdicts over the real sources
  (rsync-verified).
