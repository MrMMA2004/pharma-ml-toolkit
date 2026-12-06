# Task 2-b — part26 lane R15 (SHAP and missing ML/DL plots in result cards)

## Summary
Closed part26 register row R15 for the GUI: the ML and DL workflow RESULT cards (the
train-stage result views in `frontend/src/features/ml/MLPage.tsx` and
`frontend/src/features/dl/DLPage.tsx`) now expose the SHAP explainer and the engine's
chart gallery. Zero backend changes were needed — `POST /api/v1/ml/explain`
(`shap_summary` + the shap-importance/shap-beeswarm figure artifacts) already existed
and is fully route-tested; the gap was pure GUI wiring, exactly as the R430 traceability
row stated ("Engine coverage exists; the GUI gallery wiring is Phase 11 — queued").

## Engine support verified empirically (through the registry's own train path,
## preprocess=True pipeline included)
- Explained cleanly: decision_tree, random_forest, extra_trees, gradient_boosting,
  lightgbm, catboost (both tasks), xgboost REGRESSION.
- Refused by TreeExplainer: every non-tree family, `adaboost` (shap has no AdaBoost
  adapter), `xgboost` CLASSIFIERS (the registry's `_IntegerLabelClassifier` wrapper),
  and multiclass fits (shap_summary's own typed refusal).
- This empirical carve is mirrored client-side in `shapScope.ts` as a PRE-FLIGHT gate;
  the backend 422 remains the source of truth for gate-unknown refusals (rendered
  verbatim).

## Files created/modified (repo, mirrored byte-identical into /home/z/fe-r432)
New:
- frontend/src/components/explainability/shapScope.ts — the explainer-scope mirror
  (SHAP_TREE_FAMILIES task carve, SHAP_SUPPORTED_SCOPE sentence, refusal builders).
- frontend/src/components/explainability/ShapResultViews.tsx — ShapRankingBar /
  ShapStrip / ExplainResultCard extracted verbatim from MLPage (footer prop added so
  the ML workflow-artifacts card mounts from the page, not the shared component).
- frontend/src/features/ml/ResultExplainabilityLane.tsx — the ML train result card's
  "Explainability & plots" lane (SHAP runner over the just-trained model; CV
  fold-scores chart over the run's own cv_scores; honest pointers for the
  predict-pass families).
- frontend/src/features/dl/ResultExplainabilityLane.tsx — the DL train result card's
  lane (honest SHAP refusal for torch networks + the gnn-explain pointer; loss-curve
  chart family over the run's own training.history; no-CV-by-design note).
- frontend/src/features/ml/__tests__/ResultExplainabilityLane.test.tsx (5 tests).
- frontend/src/features/dl/__tests__/ResultExplainabilityLane.test.tsx (2 tests).

Modified:
- frontend/src/features/ml/MLPage.tsx — moved the three SHAP view components out;
  imports them from the shared module; stage 19 passes the workflow-artifacts footer;
  stage 7 renders the new lane after the carve block (verifiedDownload threaded in).
- frontend/src/features/dl/DLPage.tsx — stage 7 renders the new lane under
  DLModelCard/TrainingSummaryCard.
- frontend/src/components/training/LossCurveChart.tsx — optional ariaLabel prop
  (default unchanged: "the live train and validation loss per epoch"; the result card
  passes its own honest label).

## Endpoints used (all pre-existing, none added)
- POST /api/v1/ml/explain (sync, figure: true) — via the existing mlApi.explain.
- GET  /api/v1/artifacts/{id}/download — the existing verified-download lane
  (MLPage's verifiedDownload callback) for the SHAP figure artifacts.
- No new/changed backend routes; charts over data already in the train answers
  (cv_scores; DL training.history).

## Verification
- vitest (escape copy /home/z/fe-r432): new tests 7/7 pass; full regression of
  src/features/ml/__tests__ + src/features/dl/__tests__ +
  src/components/training/__tests__ + src/components/artifacts/__tests__ +
  src/components/evaluation/__tests__ = 37 files / 218 tests, all pass.
- npx tsc --noEmit: only remaining error is the PRE-EXISTING
  src/services/design/__tests__/canvasTokens.test.ts(80,73) (R07/R08 lane territory,
  file untouched and byte-identical in both trees). Zero errors introduced.
- Backend: pytest tests/api/test_datasets_ml_artifacts.py -k TestMLExplain = 8 passed
  (the wired endpoint); ruff check src/pharmaml/ clean apart from 56 pre-existing
  EXE002 filesystem-mode findings (no backend file touched;
  `--ignore EXE002` → "All checks passed!").

## Honest scope / limitations
- The pre-flight gate refuses known-unsupported families without firing the request;
  supported families can still be refused at run time (multiclass, evicted dataset)
  and the engine's 422 renders verbatim.
- The ML result-card gallery charts only the train run's own data (CV fold scores);
  parity/residuals/QQ/confusion/ROC/PR/calibration stay in the Evaluate stage's
  shared EvaluationCharts (already exposed — the lane points there instead of
  duplicating), and the leaderboard bars stay in Compare.
- The DL gallery charts the run's own loss history; the DL train path carries no CV
  scores by design (stated on the card). GNN/CNN/MPNN/autoencoder result cards keep
  their existing lanes (gnn-explain already surfaced in the DL page).
- Untouched per the lane rules: canvasTokens.ts, DesignDirectionsCard.tsx,
  globals.css, IntroductionPage.tsx, DeviceSelector/capability work,
  system.py/capabilities.py, worklog/docs, no git operations.
