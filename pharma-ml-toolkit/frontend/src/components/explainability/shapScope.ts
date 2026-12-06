/**
 * part26 R15 — the SHAP explainer's own scope, mirrored once for the
 * ML and the DL workflow result cards.
 *
 * The engine's lane is `POST /api/v1/ml/explain` →
 * `pharmaml.ml.explain.shap_summary` → `shap.TreeExplainer`, and its
 * honest scope is stated in `ml/explain.py`'s own contract: tree
 * estimators only (LightGBM / XGBoost / CatBoost / sklearn's tree
 * families), regression and binary classification — never a silent
 * KernelSHAP fallback for anything else.
 *
 * This module mirrors that scope client-side so a result card can
 * refuse a KNOWN-unsupported family up front (never firing the doomed
 * request) exactly the way the frontend mirrors the routes' own
 * bounds (`EXPLAIN_MAX_ROWS`, the conformal slice minimums).  The
 * mirror is empirical, verified through the registry's own train path
 * (the impute+scale Pipeline the trainer wraps every estimator in):
 *
 * * explained cleanly — decision_tree, random_forest, extra_trees,
 *   gradient_boosting, lightgbm, catboost (both tasks) and xgboost
 *   on REGRESSION;
 * * refused by TreeExplainer — every non-tree family (svm, knn, the
 *   linear/naive-bayes/GP/PLS families, ann/dnn, voting, stacking…)
 *   AND `adaboost` (shap's sklearn loader has no AdaBoost adapter)
 *   AND `xgboost` CLASSIFIERS (the registry registers them behind the
 *   `_IntegerLabelClassifier` label-encoding wrapper, which the tree
 *   explainer cannot unwrap);
 * * refused by `shap_summary` itself — multiclass classifiers
 *   (regression and binary only; a per-class SHAP summary is a
 *   different figure).
 *
 * The map is a PRE-FLIGHT gate only: a supported family can still be
 * refused at run time (a multiclass fit, an evicted dataset) and the
 * engine's own 422 answer — surfaced verbatim by the cards — stays
 * the source of truth; the backend refusal, never this mirror, is
 * the last word.
 */

/**
 * The registry families the SHAP lane explains, per task.  Keys are
 * `MODEL_REGISTRY` names (the trained-model view's own `name`); the
 * `null` task value marks a family the engine explains on BOTH
 * tasks.
 */
const SHAP_TREE_FAMILIES: Readonly<
  Record<string, "regression" | null>
> = {
  decision_tree: null,
  random_forest: null,
  extra_trees: null,
  gradient_boosting: null,
  lightgbm: null,
  catboost: null,
  // the registry's xgboost CLASSIFIER hides behind the
  // _IntegerLabelClassifier wrapper — only the regressor explains
  xgboost: "regression",
};

/** The engine's own scope sentence (explain.py's stated contract). */
export const SHAP_SUPPORTED_SCOPE =
  "LightGBM, XGBoost (regression), CatBoost and sklearn's tree " +
  "families (decision tree, random forest, extra trees, gradient " +
  "boosting) — regression and binary classification (multiclass is " +
  "refused; a per-class SHAP summary is a different figure)";

/**
 * Whether the SHAP lane explains this trained model.  The task-aware
 * carve: `xgboost` explains only its regressor (the registry's
 * classifier wraps the estimator in a label encoder TreeExplainer
 * cannot unwrap), and `adaboost` is refused outright (shap's sklearn
 * loader has no AdaBoost adapter) — both verified against the real
 * engine through the registry's own train path.
 */
export function shapSupportedForModel(
  name: string,
  task: string,
): boolean {
  const carve = SHAP_TREE_FAMILIES[name];
  if (carve === undefined) {
    return false;
  }
  return carve === null || carve === task;
}

/**
 * The honest refusal for a family the lane does not cover — the
 * engine's own scope, never a vague "unavailable".
 */
export function shapRefusalMessage(name: string, task: string): string {
  if (name === "xgboost" && task === "classification") {
    return (
      `${name} (task ${task}) is not explainable on this lane: the ` +
      "registry registers xgboost classifiers behind a label-encoding " +
      "wrapper the tree explainer cannot unwrap — the SHAP lane covers " +
      "the xgboost regressor. "
    );
  }
  return (
    `${name} (task ${task}) is not one of the families the SHAP ` +
    "explainer covers — the lane runs pharmaml.ml.explain.shap_summary " +
    "(shap.TreeExplainer), which covers " +
    `${SHAP_SUPPORTED_SCOPE}. `
  );
}

/**
 * The suffix both refusal messages share: the model-agnostic sibling
 * the engine's own error names (explain.py refuses non-tree models
 * by pointing at `pharmaml.ml.permutation_feature_importance`, which
 * works for ANY fitted estimator — it answers the importance question
 * in the backend library/CLI, it has no GUI lane today).
 */
export const SHAP_REFUSAL_SIBLING_NOTE =
  "The engine refuses honestly instead of falling back to a slow " +
  "approximation: the model-agnostic sibling it names is " +
  "pharmaml.ml.permutation_feature_importance (any fitted estimator, " +
  "backend library / CLI surface — no GUI lane rides it today).";
