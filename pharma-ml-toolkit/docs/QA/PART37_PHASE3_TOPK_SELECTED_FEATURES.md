# Part 37 — Phase 3: Top-K and selected-feature workflow

**Status:** source implemented and merged to `main` in r785; focused backend suites pass locally (2027-01-03); same-SHA hosted CI evidence pending.  
**Branch:** `feat/part37-phase3-topk-selected-features-2027-01-01`  
**Base snapshot:** `main` at `80e5c6bdb8fe538d65ad6a7323b4a2d50fceb90c`.

## Scope and acceptance gates

Phase 3 implements the selected-feature workflow, not a visualization consolidation. Its core contract is a leakage-safe Top-K report bound to a specific registered dataset version, followed by an immutable, auditable derived dataset.

| Gate | Acceptance evidence | Current state |
|---|---|---|
| Task-aware supervised ranking | Classification uses stratified folds; regression uses KFold; invalid method/task and insufficient class counts are refused | Implemented; focused unit/API tests added; CI pending |
| Complete fold provenance | All feature scores per fold, stable set/frequency, train/validation row counts, SHA-256 split digests, aggregate split fingerprint; no raw row indices | Implemented; tests added; CI pending |
| Honest score table | Mean and spread of finite training-fold feature scores; non-finite values remain null | Implemented; frontend renders mean/spread; CI pending |
| Strict Top-K bounds | Integer-only `k`, max 5000, UI enforces available feature count; route rejects invalid bounds | Implemented; tests added; CI pending |
| Managed-job lifecycle | Job is the default UI mode; sync is explicitly selectable; progress and cancellation use JobManager | Implemented in UI; tests added; CI pending |
| Provenance-bound Apply | Browser submits complete report; backend re-computes on exact registered source and compares canonical report before creating a dataset | Implemented; API tamper test added; CI pending |
| Immutable derived dataset | New dataset ID/hash; selected feature order and target retained; row order and missing values preserved; source untouched | Existing implementation retained and extended with report provenance; API tests added |
| Frontend report/export | Task, split strategy/fingerprint, score mean/spread, fold digests and selection metadata are shown/exportable | Implemented at source level; CI pending |
| Existing descriptor catalog baseline | Stable IDs, catalog search/filter, family controls, estimate endpoint, RDKit descriptor compute lane and separate fingerprint/frame-registration workflows | Pre-existing baseline verified by Part25 Phase 3 (Round 413); not rewritten here |
| Catalog-driven fingerprint Apply integration | Map stable `fp.*` IDs and family-specific controls to the existing quick fingerprint and 20-family feature-frame registration paths; reject incompatible routes/controls; retain catalog IDs and parameters in provenance | Implemented at source level; backend/UI regression tests added; CI pending |

## Top-K protocol

- `f_classif` is classification-only.
- `mutual_info` resolves to classification or regression implementation based on the registered dataset task.
- Classification uses `StratifiedKFold(shuffle=False)`; every class must contain at least `cv` rows.
- Regression uses `KFold(shuffle=False)`.
- A supervised selector is fitted only on each training fold. Validation features and labels are not used to rank features.
- The report exposes finite training-fold score means and population spreads. `NaN` and infinite score values are serialized as null, not as misleading zeros.
- Per-fold train/validation row counts and index hashes are recorded. Raw row indices and row-level data are never exposed in the report.
- `selected_columns` is the intersection selected in every fold. Per-fold selections remain available to explain instability; Apply only accepts the stable selection set.

## Apply trust boundary

The Apply route does not trust a frontend-supplied selected set or score table. It re-runs the requested selection against the registered dataset, canonicalizes both reports, compares them exactly, checks the source-byte SHA-256 and accepts only the stable selection set. A mismatch returns 409 before any derived dataset is registered. The verified report and its SHA-256 are retained in the derived dataset provenance record.

The projected dataset is a new immutable dataset. The original remains unchanged; selected feature order, target, row order and missing cells are preserved. The full verified report and fold split fingerprint are attached to provenance.

## Files in this slice

- Engine: `src/pharmaml/ml/feature_selection.py`
- API: `src/pharmaml/api/routes/ml.py`, `src/pharmaml/api/routes/datasets.py`
- Studio: `frontend/src/features/ml/FeatureSelectionLane.tsx`
- Clients: `frontend/src/services/ml/client.ts`, `frontend/src/services/datasets/client.ts`
- Tests: `tests/test_ml_feature_selection.py`, `tests/api/test_ml_feature_selection.py`, `tests/api/test_dataset_feature_projection.py`, `frontend/src/features/ml/__tests__/FeatureSelectionLane.test.tsx`

## Verification boundary

No local checkout or project runtime is available in this session. Do not treat source inspection or test presence as a passing run. Phase 3 remains in progress until the branch PR runs focused Python tests, API tests, Studio type-check/build and frontend component tests on the same HEAD. Descriptor and fingerprint catalog Apply paths are implemented at source level; they remain unverified until those CI gates complete.

The canonical Skill router source, routing policy and the six relevant Skill files were read for this continuation. The router command itself was **NOT RUN** because this session has no checked-out repository shell; source review is not represented as successful router execution. GitHub Actions is the remote verification path. At the last check the current-head CI, skills validation, Windows Release and API/QA refresh workflows were queued or pending, so no passing result is claimed.

## Part 37 Phase 3 continuation — 2027-01-01

The following defects were found and corrected on the existing Phase 3 branch:

- Restored `src/pharmaml/chem/descriptor_catalog.py` after the preceding branch commit had truncated the module to a two-entry fragment. The full catalog was restored from its immediate parent revision; catalog search, stable IDs, estimates and engine-family mappings are retained.
- Applying an exact `rdkit.*` catalog selection now switches the compute lane to `rdkit_all`, the only descriptor engine that consumes those exact IDs. Manually changing the engine to Morgan while exact IDs remain selected shows the localized explanation and disables the compute action instead of silently dropping the selection. The localized component test now asserts the auto-switch, request columns, mismatch guard and re-enable behavior.
- Top-K projection now restores the source DataFrame index on the registered derived `frame`, `X` and `y` views after the CSV round-trip. The source index name/type and the SHA-256 of the exact registered derived bytes are included in provenance. The row-count refusal is checked before index assignment so a malformed loader result returns the typed 422 path.
- Top-K projection retains source identifier / metadata columns (for example compound IDs and SMILES) in the derived table while excluding them from the derived model matrix. `X` contains only the explicitly selected features, in requested order; the source dataset is not mutated. API tests cover custom row identifiers, metadata retention, model-column exclusion and the derived-byte digest.
- The stable catalog now exposes backend-owned `engine_family`, `apply_route` and (for quick fingerprints) `compute_kind` metadata. The resolver validates IDs, route membership, declared parameter types/ranges, duplicate entries/families and shared-control conflicts.
- The existing quick fingerprint registration and the 20-family feature-frame registration accept a validated `catalog_selection`; the application use cases preserve its canonical IDs and effective controls in the derived dataset provenance. No second fingerprint engine or registration lifecycle was introduced.
- The Datasets catalog panel now retains selected IDs and parameter values, exposes family-declared controls, sends those values to the existing estimate endpoint, requires a registered source/SMILES column, and routes Apply through the existing registration workflow. Manual changes to route or registration knobs clear the catalog-bound metadata. A page-level regression test covers selection through the Morgan registration payload.

The focused API and frontend tests were added/updated but have **not yet been observed passing**. The latest-head GitHub Actions matrix was queued at the last check; CI must complete before the test gate can be marked PASS.

## Descriptor/fingerprint baseline clarification

The descriptor catalog is not a missing subsystem. Part25 Phase 3 / Round 413 already records the stable descriptor/fingerprint catalog, family-specific controls, pre-run estimate endpoint, RDKit exact-column compute lane and frontend catalog panel. The Datasets workspace also already has a distinct fingerprint compute lane and immutable feature-frame registration path.

The selected-feature continuation connects the catalog to those existing paths without duplicating scientific engines:

- `rdkit.*` IDs remain on the exact RDKit descriptor path; the panel pins the compatible `rdkit_all` engine and refuses silent engine mismatch.
- The four quick fingerprint IDs (`fp.morgan`, `fp.rdkit`, `fp.atom_pair`, `fp.avalon`) use the existing `POST /chemistry/frames/register` path. That path accepts one quick fingerprint entry per registration, because the existing engine computes one quick fingerprint kind per derived dataset.
- Other catalog families use the existing `POST /chemistry/feature-frames/register` path and its 20-family `FeatureConfig` engine. The backend maps stable catalog IDs to feature families; the client does not maintain a second ID-to-engine table.
- Family-specific controls are validated against the catalog schema. Shared engine controls must agree across selected families; conflicting or unsupported combinations are rejected before registration.
- The exact catalog IDs, engine-family mappings and effective declared controls are carried into the derived dataset's `derived.catalog_selection` provenance. The existing per-row reject accounting and source immutability contracts are preserved.

The UI exposes the declared controls and estimate for the current selection, requires a registered dataset and SMILES column before fingerprint Apply, and clears the pinned catalog metadata when the user subsequently changes registration settings manually.


## CI regression findings and corrective pass — 2027-01-01

The first complete CI attempt on the pre-correction source head found three independent source defects, now corrected on this branch:

1. `_feature_frames_body` in `src/pharmaml/api/routes/chemistry.py` was missing the closing signature parenthesis and return annotation. This made the chemistry route module unimportable and cascaded into API runtime-probe handshake failures, OpenAPI export failure and docstring-test collection errors. The adapter signature is now closed as `) -> dict:`.
2. The `fp.fcfp` / `fp.fcfp_count` blocks in `src/pharmaml/chem/descriptor_catalog.py` contained a malformed duplicate field fragment. Both are now separate `CatalogEntry` records with explicit row-drop behavior and only their declared shared radius/chirality controls. The resulting feature-frame catalog has 20 entries and 19 explicit IDs in the source file (RDKit descriptor IDs remain runtime-generated).
3. `DatasetsPage.tsx` indexed `entries[0]` without narrowing under strict TypeScript settings. The route is now guarded by an explicit `firstEntry === undefined` check and uses the narrowed value.

### Remote verification observed on source head `f70cc321`

- Python 3.10: lint and type-check completed successfully; the overall job completed successfully, including focused core tests and chart-export smoke.
- Python 3.11: lint, type-check, focused core tests and chart-export smoke completed successfully.
- Docking reconciliation frontend job: strict Studio TypeScript check and production frontend build completed successfully; the full component/service suite was still running at the time of this note.
- API/QA regeneration job: live OpenAPI export, TypeScript declaration generation, architecture measurements and connection audit all completed successfully. The workflow committed the four generated files as `d10ee7ee`.
- API surface tests, Windows Release and remaining CI matrix jobs were still running on `f70cc321` at the time of this note.

The generated-artifact commit `d10ee7ee` is the current branch head at the time of this note. GitHub reported its five PR workflow runs as `action_required` with no jobs created (the commit was authored by `github-actions[bot]`); those statuses are not PASS. This corrective documentation commit is authored on the branch to re-trigger the required checks on a normal branch commit. Do not mark Phase 3 complete until the required checks finish green on the exact current head.

No local tests are claimed. The canonical Skill router CLI remains unrun because there is no local repository checkout in this session.


## 2027-01-03 verification update

The Phase 3 source is merged to `main` (r785 absorption). Focused backend
suites ran green locally on the follow-up branch:

- `tests/test_ml_feature_selection.py`: 18 passed.
- `tests/api/test_ml_feature_selection.py`: 11 passed.
- `tests/api/test_dataset_feature_projection.py`: 11 passed.

No desktop-side rewrite of the catalog or fingerprint paths was made.
Hosted CI same-SHA evidence for the merged tree is still pending (see the
red `main` CI state in `OPEN_ITEMS.md`); this document's acceptance gate
is not marked PASS from hosted CI yet.
