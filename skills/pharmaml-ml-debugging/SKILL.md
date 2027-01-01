---
name: pharmaml-ml-debugging
description: Debug the PharmaML ML execution lanes (classification/regression job routes, predict, splits, cancellation) against the live API contract before touching code — reproduce, pin with a failing test, then fix.
---

# Skill: pharmaml-ml-debugging

Project-specific debugging skill for the **ML execution surfaces** of
PharmaML Studio (the Web Console ML workflow pages, the FastAPI
`/api/v1` ML routes, and the engine layer). Written from the r717
Phase-B evidence (`pharma-ml-toolkit/docs/audits/ML_FAILURE_ANALYSIS.md`).

## Triggers

- An ML classification or regression job fails, hangs, or returns
  wrong metrics from the GUI or API.
- Predict/reload behaves inconsistently (422s, mismatched feature
  lists, stale registry rows).
- Splitting, `n_jobs`, rare-class folds, or mid-fit cancellation
  misbehave.
- A user reports "the model card shows an error but the job said
  COMPLETED" or similar status contradictions.

## Non-triggers

- Export of trained artifacts (→ `pharmaml-export-pipeline`).
- Hardware/CPU telemetry panels (→ `pharmaml-hardware-telemetry`).
- Pure frontend chrome (localization, themes) — route only here when
  the API chain itself is implicated.

## Source inspection (read first, in order)

1. `pharma-ml-toolkit/docs/audits/ML_FAILURE_ANALYSIS.md` — the
   four fixed defects and their contracts.
2. `pharma-ml-toolkit/tests/api/test_ml_cancel_and_predict_contract.py`
   — the pinned contract suite (cancel + predict 422 shape).
3. The route layer the frontend actually calls — reproduce via the
   harness pattern in `scratch/p29_phaseb_e2e_r717.py` (the E2E
   driver that exercised the live routes: job create/poll, metrics,
   regression sync, registry reload, predict, the four split
   strategies, typed errors).
4. The frontend chain: `MLPage.tsx` → the typed client → the
   `/api/v1` routes (trace the exact call site before concluding).

## Step-by-step workflow

1. **Reproduce at the route layer first** — call the live route with
   the same payload the GUI sends (poll a job to completion; capture
   status transitions and the typed error table). Never diagnose from
   a screenshot alone.
2. **Classify the defect** against the four known contract families:
   - *status lifecycle*: CANCELLATION_REQUESTED must never flip to
     COMPLETED; a cancel landing mid-fit ends at CANCELLED with
     nothing registered (the stage-boundary check).
   - *predict contract*: a rows/column mismatch must return the typed
     422 naming BOTH sides (the trained feature list + the
     extra/missing lists), not sklearn's raw mismatch; dict key
     order is out of the contract (reindex before compare).
   - *splitting*: shared-group splits with EMPTY `shared_groups`,
     the degenerate-fold NaN contract for rare classes (a fold with no
     positive class is an honest NaN row, not a crash).
   - *resource envelope*: `n_jobs=-1` resolves memory-aware (-1 → the
     detected core count) and is reported back, never silently.
3. **Write the failing test before the fix** — extend the contract
   suite; run it red against the live tree.
4. **Fix the narrowest layer** (engine, route, or frontend card) and
   re-run the suite green; then run the ML chunk of the gate battery
   (the api leg) so no sibling lane regressed.
5. **Update the audit doc + CHANGELOG** with the exact reproduction
   payload, root cause, and the red→green receipt.

## Safety constraints

- Never register a partially trained model to dodge a cancel.
- Never widen a 422 into a 500 or swallow an error to make a card
  render.
- Preserve scientific correctness: leakage guards, scaffold/group
  splits, seed pinning, and REAL/SYNTHETIC provenance markers are
  non-negotiable.
- `n_jobs=-1` must remain memory-aware, not literal.

## Tests

- `pharma-ml-toolkit/tests/api/test_ml_cancel_and_predict_contract.py`
  (the four contract cases) must stay green.
- Route-level E2E: the `scratch/p29_phaseb_e2e_r717.py` harness shape
  (create → poll → metrics → predict → cancel) against a live
  sidecar.
- The api leg of the ten-chunk gate.

## Deliverables

Root-cause note in `docs/audits/ML_FAILURE_ANALYSIS.md` (append a
dated addendum), the red→green test receipt, and the touched-file
list with exact commits.

## Links

- scikit-learn model selection:
  https://scikit-learn.org/stable/model_selection.html
- scikit-learn common pitfalls (leakage, clone, n_jobs):
  https://scikit-learn.org/stable/common_pitfalls.html
- joblib (parallelism + nesting):
  https://joblib.readthedocs.io/
- FastAPI (route/testing):
  https://fastapi.tiangolo.com/

## Limitations

- Windows GUI acceptance (the Desktop Studio Tauri surface) is a
  separate acceptance lane — see
  `pharmaml-tauri-windows-debugging` when the desktop, not the API,
  is implicated.
- Hardware-dependent timing flakiness in CI (the cooperative-cancel
  patience window) is a CI-grid reality, not a product defect.

## Escalation rules

- If a fix would change a public API shape (field names, status
  codes), record it in the CHANGELOG and the audit doc first, and
  mirror EN/FA user-facing strings.
- If the root cause sits below the route layer (sklearn version
  behavior), pin the observation with the version string and defer
  to the pin-guard battery owner.
