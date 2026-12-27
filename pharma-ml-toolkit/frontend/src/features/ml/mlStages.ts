import type { WorkflowStageDef } from "@/components/workflow/WorkflowShell";

/**
 * part27 Phase 5 (r446) — the shared-workflow-shell migration: the
 * 29 stage lanes (the 22 numbered workflow sections + the seven
 * annex lanes) ride the generic WorkflowShell. The stage
 * ids/labels/descriptions mirror the workflows/definitions.ts
 * registry verbatim (the parity pin in definitions.test.ts fails
 * the suite if either side drifts); every domain lane, input, API
 * call and result type stays in this page exactly as it shipped —
 * the shell owns only the chrome.
 */
export const ML_STAGES: readonly WorkflowStageDef[] = [
  {
    id: "select-dataset",
    label: "Select Dataset",
    description: "Pick the prepared dataset — the session registry, one dataset selected.",
  },
  {
    id: "target-features",
    label: "Target & Features",
    description:
      "The read-only target and feature columns, from " +
      "the registered dataset's own loader policy.",
  },
  {
    id: "preprocess",
    label: "Preprocess",
    description:
      "The training pipeline's own imputation and scaling " +
      "— fitted inside the split, never before it.",
  },
  {
    id: "configure-split-cv",
    label: "Configure Split / CV",
    description:
      "The CV folds, hyperparameter search, workers, and " +
      "seed — the guard against optimistic metrics.",
  },
  {
    id: "select-algorithm",
    label: "Select Algorithm",
    description:
      "Pick the estimator from the registry catalog, " +
      "task-synced to the dataset's own task.",
  },
  {
    id: "configure-hyperparameters",
    label: "Configure Hyperparameters",
    description:
      "The estimator's parameter overrides as JSON — " +
      "the route's own defaults unless overridden.",
  },
  {
    id: "train",
    label: "Train",
    description:
      "Fit the model as a real managed job — live progress, " +
      "cancellation, and a lineage run record.",
  },
  {
    id: "evaluate-predictions",
    label: "Evaluate — Inspect Predictions",
    description:
      "The model's predictions over the selected dataset — the parity scatter " +
      "with per-click sample metadata and the confusion heatmap.",
  },
  {
    id: "compare",
    label: "Compare",
    description: "The session's trained models side by side, ranked by CV mean.",
  },
  {
    id: "applicability-domain",
    label: "Applicability Domain",
    description:
      "The bounded column bridge + the bootstrap ensemble " +
      "— where the model may be trusted.",
  },
  {
    id: "admet-profile",
    label: "ADMET Profile",
    description: "The vendored admet_ai registry + the physchem panel — sync, per molecule.",
  },
  {
    id: "drug-target-interaction",
    label: "Drug–Target Interaction",
    description: "DeepDTA's alphabets + the paired ECFP/AAC featurization — sync, per pair.",
  },
  {
    id: "drug-repurposing",
    label: "Drug Repurposing",
    description:
      "The CaDRReS recommender over the seeded SYNTHETIC " +
      "screen — ranked candidates, sync.",
  },
  {
    id: "drug-response",
    label: "Cancer Cell-Line Drug Response",
    description:
      "The bilinear CaDRReS-style model over the seeded SYNTHETIC " +
      "screen — sensitivity ranking + biomarkers, sync.",
  },
  {
    id: "pharmacogenomics",
    label: "Pharmacogenomics",
    description:
      "The classic GDSC ANOVA over the seeded SYNTHETIC screen — " +
      "top associations + volcano + the guarded baseline, sync.",
  },
  {
    id: "multiobjective-optimization",
    label: "Multi-objective Optimization",
    description:
      "The Pareto HPO study over the seeded SYNTHETIC frame " +
      "— front + crowding + the 2-D indicator, sync.",
  },
  {
    id: "workflow-builder",
    label: "Workflow Builder",
    description:
      "The construct/save/reproduce surface over the in-tree engines — templates, " +
      "the editable spec, validation, sync + job runs, the ledger.",
  },
  {
    id: "semi-supervised-learning",
    label: "Semi-supervised Learning",
    description:
      "The classification lane + the semi-supervised regression " +
      "lane — each refuses the other's datasets by design.",
  },
  {
    id: "explainability",
    label: "Explainability & Uncertainty",
    description: "The real SHAP lane + the AD bootstrap's uncertainty surface.",
  },
  {
    id: "multiresponse-regression",
    label: "Multi-Response Regression",
    description:
      "The generic multi-output ML lane — per-target metrics, the " +
      "masked multi-task missing lane, ordered predictions.",
  },
  {
    id: "experimental-design",
    label: "Experimental Design & Response Surface",
    description:
      "The RSM engine — design generators, the second-order " +
      "fit, contours, desirability optimisation.",
  },
  {
    id: "export",
    label: "Export",
    description: "A registered table artifact + a digest-verified download.",
  },
  {
    id: "unsupervised-learning",
    label: "Unsupervised Learning",
    description:
      "Density, mode-seeking, graph clustering and anomaly detection over the REAL " +
      "backend — no target column, degenerate outcomes reported honestly.",
  },
  {
    id: "reinforcement-learning",
    label: "Reinforcement Learning",
    description: "The EXPERIMENTAL Q-learning / SARSA lane over the real engine.",
  },
  {
    id: "distributions",
    label: "Statistical Distributions",
    description:
      "The nine scipy-backed families — density/mass + CDF evaluation, PPF quantiles, " +
      "and the seeded sampling with goodness-of-fit diagnostics.",
  },
  {
    id: "cleaning-sampling",
    label: "Data Cleaning & Sampling",
    description:
      "The auditable cleaning pipeline with preview/apply/undo and per-row reasons, " +
      "plus the survey sampling designs with their honest statements.",
  },
  {
    id: "algorithm-catalog",
    label: "Algorithm Catalog",
    description:
      "The algorithm taxonomy over the live registry — categorised model " +
      "cards with the engine audit (native / external / reference).",
  },
  {
    id: "feature-selection",
    label: "Feature Selection",
    description:
      "The leakage-safe Top-K lane — supervised methods select INSIDE each " +
      "CV fold; unsupervised methods never claim predictive relevance.",
  },
  {
    id: "ad-method-catalog",
    label: "AD Method Catalog",
    description:
      "The applicability-domain method catalog — the registry's own answer " +
      "for the four AD entry points: engines, defaults, result columns.",
  },
];

export type MLStageId = "overview" | (typeof ML_STAGES)[number]["id"];
