import { buildPredictionExportRows, buildEvaluationExportRows } from "@/components/evaluation/EvaluationCharts";
import type {
  StageFigureItem,
  StageResultPayload,
  StageResultRow,
} from "@/components/workflow/StageVisualizationDownload";
import {
  buildMrResidualCustomdata,
  buildDriftPsiTraces,
} from "@/features/ml/MLPageHelperViews";
import type { ArtifactView } from "@/services/artifacts/client";
import type { PredictResponse } from "@/services/ml/client";

/** The stage rows of one prediction answer (evaluation rows first). */
function mlPredictRows(result: PredictResponse): StageResultRow[] {
  const evaluation = buildEvaluationExportRows(result);
  if (evaluation.rows.length > 0) {
    return evaluation.rows;
  }
  return buildPredictionExportRows(result).rows;
}

/** The real evaluation figures: parity scatter or confusion heatmap. */
function mlEvaluationFigures(result: PredictResponse): StageFigureItem[] {
  const evaluation = result.evaluation;
  if (evaluation === null) {
    return [];
  }
  const figures: StageFigureItem[] = [];
  const confusion = evaluation.class_metrics?.confusion;
  if (confusion !== undefined && confusion.labels.length > 0) {
    figures.push({
      id: "ml-confusion",
      label: "Confusion matrix",
      description: "Actual against predicted class counts from the evaluation block.",
      plotly: {
        data: [
          {
            type: "heatmap",
            z: confusion.matrix.map((row) => [...row]),
            x: [...confusion.labels],
            y: [...confusion.labels],
            colorscale: "Viridis",
            hovertemplate:
              "actual %{y} · predicted %{x}: %{z}<extra></extra>",
          },
        ],
        layout: {
          xaxis: { title: { text: "predicted" } },
          yaxis: { title: { text: "actual" } },
        },
      },
    });
  }
  const points = evaluation.rows
    .map((row) => ({
      actual: typeof row.actual === "number" ? row.actual : null,
      predicted: typeof row.predicted === "number" ? row.predicted : null,
    }))
    .filter(
      (p): p is { actual: number; predicted: number } =>
        p.actual !== null &&
        p.predicted !== null &&
        Number.isFinite(p.actual) &&
        Number.isFinite(p.predicted),
    );
  if (points.length > 0) {
    const values = points.flatMap((p) => [p.actual, p.predicted]);
    const min = Math.min(...values);
    const max = Math.max(...values);
    figures.push({
      id: "ml-parity",
      label: "Actual vs predicted",
      description: "One point per evaluated sample, with the identity line.",
      plotly: {
        data: [
          {
            type: "scatter",
            mode: "markers",
            name: "samples",
            x: points.map((p) => p.actual),
            y: points.map((p) => p.predicted),
            hovertemplate:
              "actual %{x:.4g} · predicted %{y:.4g}<extra></extra>",
            marker: { color: "var(--chart-1)", size: 6 },
          },
          {
            type: "scatter",
            mode: "lines",
            name: "identity",
            x: [min, max],
            y: [min, max],
            line: { color: "var(--chart-3)", width: 1, dash: "dash" },
            interactive: false,
          },
        ],
        layout: {
          xaxis: { title: { text: "actual" } },
          yaxis: { title: { text: "predicted" } },
        },
      },
    });
  }
  return figures;
}

export type MlStageResultInput = {
  readonly adCatalogResult: any;
  readonly advancedValidationResult: StageResultPayload | null;
  readonly adResult: any;
  readonly admetLaneResult: any;
  readonly algorithmCatalogResult: any;
  readonly bestOfMlResult: StageResultPayload | null;
  readonly boxResult: any;
  readonly catalog: any;
  readonly conformalStageResult: StageResultPayload | null;
  readonly sensitivityStageResult: StageResultPayload | null;
  readonly integratedGradientsStageResult: StageResultPayload | null;
  readonly mlCrossValidationStageResult: StageResultPayload | null;
  readonly nestedValidationStageResult: StageResultPayload | null;
  readonly cleaningResult: any;
  readonly cv: any;
  readonly datasets: any;
  readonly distributionsResult: any;
  readonly driftResult: any;
  readonly drugResponseLaneResult: any;
  readonly dtaLaneResult: any;
  readonly exResult: any;
  readonly exportArtifact: any;
  readonly featureSelectionResult: any;
  readonly knnResult: any;
  readonly modelParamsText: any;
  readonly mrExportArtifact: any;
  readonly mrPredictResult: any;
  readonly mrResidualTarget: any;
  readonly mrResult: any;
  readonly multiobjectiveLaneResult: any;
  readonly nJobs: any;
  readonly pharmacogenomicsLaneResult: any;
  readonly predictResult: any;
  readonly preprocess: any;
  readonly randomState: any;
  readonly reinforceResult: any;
  readonly repurposingLaneResult: any;
  readonly rsmContourResult: any;
  readonly rsmDesignResult: any;
  readonly rsmExportArtifact: any;
  readonly rsmFitResult: any;
  readonly rsmOptimizeResult: any;
  readonly rsmPredictResult: any;
  readonly selected: any;
  readonly selectedModel: any;
  readonly selectedTrained: any;
  readonly selectedTrainedId: any;
  readonly splitGroupColumn: any;
  readonly splitSmilesColumn: any;
  readonly splitStrategy: any;
  readonly splitTestSize: any;
  readonly ssEvalResult: any;
  readonly ssResult: any;
  readonly ssrResult: any;
  readonly stage: any;
  readonly trainedModel: any;
  readonly trainedModels: any;
  readonly trainedSplit: any;
  readonly tune: any;
  readonly unsupervisedResult: any;
  readonly wfRun: any;
  readonly wfRuns: any;
  readonly wfValidate: any;
  readonly williamsResult: any;
};

/** Build the shell's stage-result payload (rows, figures, artifacts) for the
 * active ML stage. Pure function moved out of MLPage's useMemo; behavior is
 * unchanged. */
export function buildMlStageResult({
  adCatalogResult,
  advancedValidationResult,
  adResult,
  admetLaneResult,
  algorithmCatalogResult,
  bestOfMlResult,
  boxResult,
  catalog,
  conformalStageResult,
  sensitivityStageResult,
  integratedGradientsStageResult,
  mlCrossValidationStageResult,
  nestedValidationStageResult,
  cleaningResult,
  cv,
  datasets,
  distributionsResult,
  driftResult,
  drugResponseLaneResult,
  dtaLaneResult,
  exResult,
  exportArtifact,
  featureSelectionResult,
  knnResult,
  modelParamsText,
  mrExportArtifact,
  mrPredictResult,
  mrResidualTarget,
  mrResult,
  multiobjectiveLaneResult,
  nJobs,
  pharmacogenomicsLaneResult,
  predictResult,
  preprocess,
  randomState,
  reinforceResult,
  repurposingLaneResult,
  rsmContourResult,
  rsmDesignResult,
  rsmExportArtifact,
  rsmFitResult,
  rsmOptimizeResult,
  rsmPredictResult,
  selected,
  selectedModel,
  selectedTrained,
  selectedTrainedId,
  splitGroupColumn,
  splitSmilesColumn,
  splitStrategy,
  splitTestSize,
  ssEvalResult,
  ssResult,
  ssrResult,
  stage,
  trainedModel,
  trainedModels,
  trainedSplit,
  tune,
  unsupervisedResult,
  wfRun,
  wfRuns,
  wfValidate,
  williamsResult,
}: MlStageResultInput): StageResultPayload | null {
    const rows: StageResultRow[] = [];
    const figures: StageFigureItem[] = [];
    const artifacts: ArtifactView[] = [];
    let title: string | undefined;

    switch (stage) {
      case "select-dataset": {
        if (datasets.length === 0) return null;
        title = "Dataset registry";
        for (const ds of datasets) {
          rows.push({
            dataset_id: ds.dataset_id,
            name: ds.name,
            rows: ds.shape[0],
            columns: ds.shape[1],
            target: ds.target,
            task: ds.task,
            created_at: ds.created_at,
          });
        }
        break;
      }
      case "target-features": {
        if (selected === null) return null;
        title = "Target and features";
        rows.push({
          dataset_id: selected.dataset_id,
          name: selected.name,
          target: selected.target,
          task: selected.task,
          n_features: selected.n_features,
          feature_names: selected.feature_names.join(", "),
          dropped_columns: selected.dropped_columns.join(", "),
          categorical_columns: selected.categorical_columns.join(", "),
        });
        break;
      }
      case "preprocess": {
        if (selected === null) return null;
        title = "Preprocessing policy";
        rows.push({
          dataset: selected.name,
          target: selected.target,
          preprocess,
          n_features: selected.n_features,
          dropped_columns: selected.dropped_columns.join(", "),
          categorical_columns: selected.categorical_columns.join(", "),
        });
        break;
      }
      case "configure-split-cv": {
        title = nestedValidationStageResult === null
          ? "Split and cross-validation configuration"
          : "Split configuration and nested validation";
        rows.push({
          cv,
          tune,
          split_strategy: splitStrategy,
          split_test_size: splitTestSize,
          split_smiles_column: splitSmilesColumn,
          split_group_column: splitGroupColumn,
          n_jobs: nJobs,
          random_state: randomState,
        });
        if (nestedValidationStageResult !== null) {
          rows.push(...(nestedValidationStageResult.rows ?? []));
          figures.push(...(nestedValidationStageResult.figures ?? []));
          artifacts.push(...(nestedValidationStageResult.artifacts ?? []));
        }
        break;
      }
      case "select-algorithm": {
        if (catalog.length === 0 && selectedModel === "") return null;
        title = "Algorithm catalog";
        if (catalog.length > 0) {
          for (const entry of catalog) {
            rows.push({
              name: entry.name,
              task: entry.task,
              available: entry.available,
              requires: entry.requires,
              notes: entry.notes,
              selected: entry.name === selectedModel,
            });
          }
        } else {
          rows.push({ model: selectedModel });
        }
        break;
      }
      case "configure-hyperparameters": {
        title = "Hyperparameter configuration";
        rows.push({
          model: selectedModel === "" ? "—" : selectedModel,
          params: modelParamsText.trim() === "" ? "{}" : modelParamsText,
        });
        break;
      }
      case "train": {
        if (trainedModel === null && trainedSplit === null) return null;
        title = "Training result";
        if (trainedModel !== null) {
          rows.push({
            model_id: trainedModel.model_id,
            name: trainedModel.name,
            task: trainedModel.task,
            dataset_id: trainedModel.dataset_id,
            target: trainedModel.target,
            n_train_rows: trainedModel.n_train_rows,
            cv_mean: trainedModel.cv_mean,
            cv_std: trainedModel.cv_std,
            fit_seconds: trainedModel.fit_seconds,
            best_params: JSON.stringify(trainedModel.best_params),
            features: trainedModel.features.join(", "),
          });
          if (
            trainedModel.cv_scores !== null &&
            trainedModel.cv_scores.length > 0
          ) {
            figures.push({
              id: "ml-cv-scores",
              label: "CV fold scores",
              description: "The model's own cross-validation fold scores.",
              plotly: {
                data: [
                  {
                    type: "bar",
                    name: "cv score",
                    x: trainedModel.cv_scores.map((_: any, i: any) => i + 1),
                    y: [...trainedModel.cv_scores],
                    hovertemplate:
                      "fold %{x} · score %{y:.4g}<extra></extra>",
                    marker: { color: "var(--chart-1)" },
                  },
                ],
                layout: {
                  xaxis: { title: { text: "fold" } },
                  yaxis: { title: { text: "score" } },
                },
              },
            });
          }
        }
        if (trainedSplit !== null) {
          rows.push({
            model_id: "split",
            name: trainedSplit.strategy,
            task: "split carve",
            n_train_rows: trainedSplit.sides.train.rows,
            cv_mean: null,
            cv_std: null,
            fit_seconds: null,
            best_params: null,
            features: ``,
            heldout_rows: trainedSplit.sides.heldout.rows,
            test_size: trainedSplit.test_size,
            random_state: trainedSplit.random_state,
          });
          figures.push({
            id: "ml-split-sizes",
            label: "Split sizes",
            description: "Train and held-out row counts from the carve.",
            plotly: {
              data: [
                {
                  type: "bar",
                  name: "rows",
                  x: ["train", "held-out"],
                  y: [
                    trainedSplit.sides.train.rows,
                    trainedSplit.sides.heldout.rows,
                  ],
                  hovertemplate: "%{x}: %{y} rows<extra></extra>",
                  marker: {
                    color: ["var(--chart-1)", "var(--chart-4)"],
                  },
                },
              ],
              layout: {
                xaxis: { title: { text: "" } },
                yaxis: { title: { text: "rows" } },
              },
            },
          });
        }
        break;
      }
      case "evaluate-predictions": {
        if (
          predictResult === null &&
          mlCrossValidationStageResult === null &&
          advancedValidationResult === null
        ) {
          return null;
        }
        title = "Evaluation, predictions and advanced validation";
        if (predictResult !== null) {
          rows.push(...mlPredictRows(predictResult));
          figures.push(...mlEvaluationFigures(predictResult));
        }
        for (const result of [mlCrossValidationStageResult, advancedValidationResult]) {
          if (result !== null) {
            rows.push(...(result.rows ?? []));
            figures.push(...(result.figures ?? []));
            artifacts.push(...(result.artifacts ?? []));
          }
        }
        break;
      }
      case "compare": {
        if (trainedModels.length === 0 && selectedTrained === null) return null;
        // data-descriptive payload title — the i18n-migrated selector
        // phrase stays off the payload title
        title = "Model comparison";
        const listed =
          trainedModels.length > 0
            ? trainedModels
            : selectedTrained !== null
              ? [selectedTrained]
              : [];
        for (const model of listed) {
          rows.push({
            model_id: model.model_id,
            name: model.name,
            task: model.task,
            dataset_id: model.dataset_id,
            target: model.target,
            n_train_rows: model.n_train_rows,
            cv_mean: model.cv_mean,
            cv_std: model.cv_std,
            fit_seconds: model.fit_seconds,
            created_at: model.created_at,
            selected: model.model_id === selectedTrainedId,
          });
        }
        break;
      }
      case "applicability-domain": {
        title = "Applicability domain result";
        if (adResult !== null) {
          const analysis = adResult.analysis;
          rows.push({
            kind: "ad_analysis",
            k: analysis.k,
            percentile: analysis.percentile,
            distance_threshold: analysis.distance_threshold,
            n_train: analysis.n_train,
            n_test: analysis.n_test,
            inside_ad: analysis.inside_ad,
            n_models: analysis.n_models,
            uncertainty_threshold: analysis.uncertainty_threshold,
            low_uncertainty: analysis.low_uncertainty,
            reliable: analysis.reliable,
            fit_seconds: analysis.fit_seconds,
          });
          for (const frameRow of analysis.frame) {
            rows.push({
              kind: "ad_frame",
              name: frameRow.name,
              predicted: frameRow.predicted,
              prediction_sd: frameRow.prediction_sd,
              knn_distance: frameRow.knn_distance,
              inside_ad: frameRow.inside_ad,
              low_uncertainty: frameRow.low_uncertainty,
              reliable: frameRow.reliable,
            });
          }
          if (adResult.artifact !== null) artifacts.push(adResult.artifact);
        }
        if (williamsResult !== null) {
          const analysis = williamsResult.analysis;
          rows.push({
            kind: "williams_analysis",
            n_train: analysis.n_train,
            n_features: analysis.n_features,
            leverage_threshold: analysis.leverage_threshold,
            residual_limit: analysis.residual_limit,
            rmse: analysis.rmse,
            train_inside: analysis.train_inside,
            n_train_outlier_leverage: analysis.n_train_outlier_leverage,
            n_train_outlier_residual: analysis.n_train_outlier_residual,
            n_test: analysis.n_test,
            test_inside: analysis.test_inside,
          });
          for (const frameRow of analysis.frame) {
            rows.push({
              kind: "williams_train",
              name: frameRow.name,
              leverage: frameRow.leverage,
              std_residual: frameRow.std_residual,
              inside: frameRow.inside,
            });
          }
          for (const testRow of analysis.test_frame) {
            rows.push({
              kind: "williams_test",
              leverage: testRow.leverage,
              inside: testRow.inside,
              predicted: testRow.predicted,
            });
          }
          if (analysis.frame.length > 0) {
            figures.push({
              id: "ml-williams",
              label: "Williams plot",
              description: "Training leverage against standardized residual.",
              plotly: {
                data: [
                  {
                    type: "scatter",
                    mode: "markers",
                    name: "training rows",
                    x: analysis.frame.map((r: any) => r.leverage),
                    y: analysis.frame.map((r: any) => r.std_residual),
                    hovertemplate:
                      "%{text} · leverage %{x:.4g} · std residual %{y:.4g}<extra></extra>",
                    text: analysis.frame.map((r: any) => r.name),
                    marker: { color: "var(--chart-1)", size: 5 },
                  },
                ],
                layout: {
                  xaxis: { title: { text: "leverage h(i)" } },
                  yaxis: { title: { text: "standardized residual" } },
                },
              },
            });
          }
          if (williamsResult.artifact !== null) {
            artifacts.push(williamsResult.artifact);
          }
        }
        if (knnResult !== null) {
          rows.push({
            kind: "knn_analysis",
            k: knnResult.k,
            percentile: knnResult.percentile,
            distance_threshold: knnResult.distance_threshold,
            train_knn_mean: knnResult.train_knn_mean,
            n_train: knnResult.n_train,
            n_test: knnResult.n_test,
            n_inside: knnResult.n_inside,
          });
          for (const frameRow of knnResult.frame) {
            rows.push({
              kind: "knn_frame",
              name: frameRow.name,
              knn_distance: frameRow.knn_distance,
              inside_ad: frameRow.inside_ad,
            });
          }
        }
        if (boxResult !== null) {
          rows.push({
            kind: "box_report",
            checked: boxResult.checked,
            reason: boxResult.reason,
            n_rows: boxResult.n_rows,
            n_out: boxResult.n_out,
            fraction_out: boxResult.fraction_out,
            below: boxResult.below === null ? null : JSON.stringify(boxResult.below),
            above: boxResult.above === null ? null : JSON.stringify(boxResult.above),
          });
        }
        if (driftResult !== null) {
          rows.push({
            kind: "drift_summary",
            reference: driftResult.reference.kind,
            n_features: driftResult.n_features,
            n_drifted: driftResult.n_drifted,
            drift_share: driftResult.drift_share,
            warn_psi: driftResult.warn_psi,
            shift_psi: driftResult.shift_psi,
            summary: driftResult.summary,
          });
          for (const feature of driftResult.features) {
            rows.push({
              kind: "drift_feature",
              feature: feature.feature,
              psi: feature.psi,
              ks_statistic: feature.ks_statistic,
              ks_pvalue: feature.ks_pvalue,
              reference_mean: feature.reference_mean,
              current_mean: feature.current_mean,
              mean_direction: feature.mean_direction,
              verdict: feature.verdict,
            });
          }
          if (driftResult.features.length > 0) {
            figures.push({
              id: "ml-drift-psi",
              label: "Feature drift (PSI)",
              description: "Per-feature population stability index.",
              plotly: {
                data: buildDriftPsiTraces(driftResult.features),
                layout: {
                  xaxis: { title: { text: "PSI" } },
                  yaxis: { title: { text: "feature" } },
                },
              },
            });
          }
        }
        if (rows.length === 0 && figures.length === 0 && artifacts.length === 0) {
          return null;
        }
        break;
      }
      case "admet-profile":
        return admetLaneResult;
      case "drug-target-interaction":
        return dtaLaneResult;
      case "drug-repurposing":
        return repurposingLaneResult;
      case "drug-response":
        return drugResponseLaneResult;
      case "pharmacogenomics":
        return pharmacogenomicsLaneResult;
      case "multiobjective-optimization":
        return multiobjectiveLaneResult;
      case "workflow-builder": {
        if (wfValidate === null && wfRun === null && wfRuns === null) {
          return null;
        }
        title = "Workflow builder result";
        if (wfValidate !== null) {
          rows.push({
            kind: "validation",
            valid: wfValidate.valid,
            node_count: wfValidate.node_count,
            spec_digest: wfValidate.spec_digest,
            topological_order: wfValidate.topological_order?.join(" → ") ?? null,
            errors: wfValidate.errors.join("; "),
          });
        }
        if (wfRun !== null) {
          rows.push({
            kind: "run",
            run_id: wfRun.run_id,
            workflow_name: wfRun.workflow_name,
            state: wfRun.state,
            seed: wfRun.seed,
            spec_digest: wfRun.spec_digest,
            started_at: wfRun.started_at,
            completed_at: wfRun.completed_at,
            node_counts: JSON.stringify(wfRun.node_counts),
          });
          for (const node of wfRun.nodes) {
            rows.push({
              kind: "node",
              run_id: wfRun.run_id,
              node_id: node.node_id,
              step_id: node.step_id,
              state: node.state,
              duration_ms: node.duration_ms,
              error: node.error,
              skipped_reason: node.skipped_reason,
              artifacts:
                node.artifacts
                  .map((a: any) => `${a.port} (${a.kind})`)
                  .join("; ") || null,
            });
          }
        }
        if (wfRuns !== null) {
          for (const run of wfRuns.runs) {
            rows.push({
              kind: "ledger_row",
              run_id: run.run_id,
              workflow_name: run.workflow_name,
              state: run.state,
              seed: run.seed,
              started_at: run.started_at,
              completed_at: run.completed_at,
              node_counts: JSON.stringify(run.node_counts),
            });
          }
        }
        break;
      }
      case "semi-supervised-learning": {
        if (
          ssResult === null &&
          ssEvalResult === null &&
          ssrResult === null
        ) {
          return null;
        }
        title = "Semi-supervised result";
        if (ssResult !== null) {
          rows.push({
            kind: "classification_train",
            method: ssResult.method,
            dataset_id: ssResult.dataset_id,
            target: ssResult.target,
            n_labeled: ssResult.n_labeled,
            n_unlabeled: ssResult.n_unlabeled,
            n_pseudo_labeled: ssResult.n_pseudo_labeled,
            n_labels: ssResult.n_labels,
            classes: ssResult.classes.join(", "),
            fit_seconds: ssResult.fit_seconds,
            model_id: ssResult.model_id,
            confidence_summary: JSON.stringify(ssResult.confidence_summary),
          });
          ssResult.labels_preview.forEach((label: any, index: any) => {
            rows.push({ kind: "label_preview", index, label });
          });
        }
        if (ssEvalResult !== null) {
          rows.push({
            kind: "classification_evaluation",
            method: ssEvalResult.method,
            dataset_id: ssEvalResult.dataset_id,
            n_repeats: ssEvalResult.n_repeats,
            heldout_accuracy: ssEvalResult.heldout_accuracy,
            heldout_f1_macro: ssEvalResult.heldout_f1_macro,
            baseline_accuracy: ssEvalResult.baseline_accuracy,
            baseline_f1_macro: ssEvalResult.baseline_f1_macro,
            train_accuracy_on_labeled: ssEvalResult.train_accuracy_on_labeled,
            delta_vs_baseline: ssEvalResult.delta_vs_baseline,
          });
        }
        if (ssrResult !== null) {
          rows.push({
            kind: "regression_train",
            method: ssrResult.method,
            dataset_id: ssrResult.datasetId,
            target: ssrResult.target,
            n_labeled_start: ssrResult.nLabeledStart,
            n_labeled_end: ssrResult.nLabeledEnd,
            n_pseudo_labeled: ssrResult.nPseudoLabeled,
            stopping_reason: ssrResult.stoppingReason,
            fit_seconds: ssrResult.fitSeconds,
            model_id: ssrResult.modelId,
            baseline_comparison: JSON.stringify(ssrResult.baselineComparison),
          });
          for (const iteration of ssrResult.iterations) {
            rows.push({
              kind: "iteration",
              iteration: iteration.iteration,
              n_candidate_unlabeled: iteration.nCandidateUnlabeled,
              n_accepted: iteration.nAccepted,
              n_rejected: iteration.nRejected,
              mean_uncertainty: iteration.meanUncertainty,
              accept_threshold: iteration.acceptThreshold,
            });
          }
        }
        break;
      }
      case "explainability": {
        if (
          exResult === null &&
          conformalStageResult === null &&
          sensitivityStageResult === null &&
          integratedGradientsStageResult === null
        ) {
          return null;
        }
        title = "Explainability and uncertainty";
        if (exResult !== null) {
          rows.push({
            kind: "explain_summary",
            model_id: exResult.model_id,
            model_name: exResult.model_name,
            task: exResult.task,
            engine: exResult.engine,
            n_rows_available: exResult.n_rows_available,
            n_samples: exResult.n_samples,
            n_features: exResult.n_features,
            base_value: exResult.base_value,
          });
          for (const row of exResult.ranking) {
            rows.push({
              kind: "shap_ranking",
              feature: row.feature,
              mean_abs_shap: row.mean_abs_shap,
            });
          }
          for (const artifact of exResult.artifacts) {
            artifacts.push(artifact);
          }
          if (exResult.ranking.length > 0) {
            const top = [...exResult.ranking]
              .sort((a, b) => a.mean_abs_shap - b.mean_abs_shap)
              .slice(-25);
            figures.push({
              id: "ml-shap-ranking",
              label: "SHAP feature ranking",
              description: "Mean absolute SHAP value per feature.",
              plotly: {
                data: [
                  {
                    type: "bar",
                    orientation: "h",
                    name: "mean |SHAP|",
                    x: top.map((r) => r.mean_abs_shap),
                    y: top.map((r) => r.feature),
                    hovertemplate:
                      "%{y}: mean |SHAP| %{x:.4g}<extra></extra>",
                    marker: { color: "var(--chart-1)" },
                  },
                ],
                layout: {
                  xaxis: { title: { text: "mean |SHAP|" } },
                  yaxis: { title: { text: "feature" } },
                },
              },
            });
          }
        }
        for (const payload of [
          conformalStageResult,
          sensitivityStageResult,
          integratedGradientsStageResult,
        ]) {
          if (payload === null) continue;
          rows.push(...(payload.rows ?? []));
          figures.push(...(payload.figures ?? []));
          artifacts.push(...(payload.artifacts ?? []));
        }
        break;
      }
      case "multiresponse-regression": {
        if (
          mrResult === null &&
          mrPredictResult === null &&
          mrExportArtifact === null
        ) {
          return null;
        }
        title = "Multi-response regression result";
        if (mrResult !== null) {
          rows.push({
            kind: "model_summary",
            model_id: mrResult.model.model_id,
            name: mrResult.model.name,
            strategy: mrResult.configuration.strategy,
            mechanism: mrResult.configuration.mechanism,
            dataset_name: mrResult.provenance.dataset_name,
            n_rows: mrResult.data.n_rows,
            train_rows: mrResult.data.split.train_rows,
            test_rows: mrResult.data.split.test_rows,
          });
          for (const [target, metrics] of Object.entries(
            mrResult.per_target_metrics as Record<string, any>,
          )) {
            rows.push({
              kind: "target_metrics",
              target,
              r2: metrics.r2,
              rmse: metrics.rmse,
              mae: metrics.mae,
              mse: metrics.mse,
              explained_variance: metrics.explained_variance,
              n_test_rows: metrics.n_test_rows,
            });
          }
          rows.push({
            kind: "aggregate_metrics",
            uniform: JSON.stringify(mrResult.aggregate_metrics.uniform),
            weighted: JSON.stringify(mrResult.aggregate_metrics.weighted),
          });
          for (const [target, cv] of Object.entries(
            mrResult.cv.per_target as Record<string, any>,
          )) {
            rows.push({
              kind: "cv_r2",
              target,
              r2_mean: cv.r2_mean,
              r2_std: cv.r2_std,
            });
          }
          for (const [target, block] of Object.entries(
            mrResult.residuals.per_target as Record<string, any>,
          )) {
            for (let i = 0; i < block.actual.length; i++) {
              rows.push({
                kind: "residual",
                target,
                actual: block.actual[i] ?? null,
                predicted: block.predicted[i] ?? null,
                residual: block.residual[i] ?? null,
              });
            }
          }
          const targetNames = Object.keys(mrResult.residuals.per_target);
          const chartTarget =
            mrResidualTarget !== null &&
            mrResult.residuals.per_target[mrResidualTarget] !== undefined
              ? mrResidualTarget
              : targetNames[0];
          const block =
            chartTarget === undefined
              ? undefined
              : mrResult.residuals.per_target[chartTarget];
          if (chartTarget !== undefined && block !== undefined && block.actual.length > 0) {
            const values = [...block.actual, ...block.predicted];
            const min = Math.min(...values);
            const max = Math.max(...values);
            figures.push({
              id: "ml-mr-residual",
              label: `Predicted vs actual — ${chartTarget}`,
              description:
                "Predicted against actual values for one target, with the identity line.",
              plotly: {
                data: [
                  {
                    type: "scatter",
                    mode: "markers",
                    name: chartTarget,
                    x: [...block.actual],
                    y: [...block.predicted],
                    customdata: buildMrResidualCustomdata(block),
                    hovertemplate:
                      "test row %{customdata[0]}" +
                      "<br>actual %{x:.4g}" +
                      "<br>predicted %{y:.4g}" +
                      "<br>residual %{customdata[3]:.4g}<extra></extra>",
                    marker: { size: 5, color: "var(--chart-1)" },
                  },
                  {
                    type: "scatter",
                    mode: "lines",
                    name: "identity",
                    x: [min, max],
                    y: [min, max],
                    line: { color: "var(--chart-3)", width: 1, dash: "dash" },
                    interactive: false,
                  },
                ],
                layout: {
                  xaxis: { title: { text: "actual" } },
                  yaxis: { title: { text: "predicted" } },
                },
              },
            });
          }
        }
        if (mrPredictResult !== null) {
          mrPredictResult.predictions.forEach((prediction: any, index: any) => {
            rows.push({
              kind: "prediction",
              model_id: mrPredictResult.model_id,
              index,
              ...prediction,
            });
          });
        }
        if (mrExportArtifact !== null) artifacts.push(mrExportArtifact);
        break;
      }
      case "experimental-design": {
        if (
          rsmDesignResult === null &&
          rsmFitResult === null &&
          rsmPredictResult === null &&
          rsmContourResult === null &&
          rsmOptimizeResult === null &&
          rsmExportArtifact === null
        ) {
          return null;
        }
        title = "Experimental design result";
        if (rsmDesignResult !== null) {
          rows.push({
            kind: "design",
            type: rsmDesignResult.design.type,
            alpha: rsmDesignResult.design.alpha,
            alpha_type: rsmDesignResult.design.alpha_type,
            n_factors: rsmDesignResult.design.n_factors,
            runs: rsmDesignResult.design.runs,
            center_points: rsmDesignResult.design.center_points,
            replicates: rsmDesignResult.design.replicates,
            randomized: rsmDesignResult.design.randomized,
            seed: rsmDesignResult.design.seed,
            blocks: rsmDesignResult.design.blocks,
          });
          for (const run of rsmDesignResult.runs) {
            rows.push({
              kind: "design_run",
              run_id: run.run_id,
              run_order: run.run_order,
              block: run.block,
              run_type: run.run_type,
              coded: JSON.stringify(run.coded),
              actual: JSON.stringify(run.actual),
            });
          }
        }
        if (rsmFitResult !== null) {
          rows.push({
            kind: "fit",
            model_id: rsmFitResult.model.model_id,
            name: rsmFitResult.model.name,
            target: rsmFitResult.model.target,
            n_train_rows: rsmFitResult.data.n_runs,
            dropped_rows: rsmFitResult.data.dropped_rows,
            fit_seconds: rsmFitResult.fit_seconds,
          });
          for (const [response, stats] of Object.entries(
            rsmFitResult.fit_statistics as Record<string, any>,
          )) {
            rows.push({
              kind: "fit_statistics",
              response,
              n_runs: stats.n_runs,
              df_residual: stats.df_residual,
              rank: stats.rank,
              r2: stats.r2,
              adj_r2: stats.adj_r2,
              pred_r2: stats.pred_r2,
              rmse: stats.rmse,
              press: stats.press,
              outliers_flagged: stats.outliers_flagged,
              influential_flagged: stats.influential_flagged,
            });
          }
          for (const [response, coefficients] of Object.entries(
            rsmFitResult.coefficients as Record<string, any>,
          )) {
            for (const coefficient of coefficients) {
              rows.push({
                kind: "coefficient",
                response,
                term: coefficient.term,
                label: coefficient.label,
                term_kind: coefficient.kind,
                estimate: coefficient.estimate,
                std_error: coefficient.std_error,
                t: coefficient.t,
                p: coefficient.p,
                ci_low: coefficient.ci_low,
                ci_high: coefficient.ci_high,
              });
            }
          }
        }
        if (rsmPredictResult !== null) {
          for (const row of rsmPredictResult.rows) {
            rows.push({
              kind: "prediction",
              model_id: rsmPredictResult.model_id,
              run: row.run,
              zone: row.zone,
              coded: JSON.stringify(row.coded),
              actual: JSON.stringify(row.actual),
            });
          }
        }
        if (rsmContourResult !== null) {
          rows.push({
            kind: "contour",
            model_id: rsmContourResult.model_id,
            z_name: rsmContourResult.z_name,
            factor_x: rsmContourResult.factor_x.name,
            factor_y: rsmContourResult.factor_y.name,
            grid_points: rsmContourResult.grid_points,
          });
          figures.push({
            id: "ml-rsm-contour",
            label: `Contour — ${rsmContourResult.z_name}`,
            description: "The modelled response over the two surface factors.",
            plotly: {
              data: [
                {
                  type: "contour",
                  x: [...rsmContourResult.factor_y.actual],
                  y: [...rsmContourResult.factor_x.actual],
                  z: rsmContourResult.z.map((row: any) => [...row]),
                  hovertemplate:
                    `${rsmContourResult.factor_y.name} %{x:.4g}` +
                    `<br>${rsmContourResult.factor_x.name} %{y:.4g}` +
                    `<br>${rsmContourResult.z_name} %{z:.4g}<extra></extra>`,
                  colorscale: "Viridis",
                  colorbar: {
                    title: { text: rsmContourResult.z_name, side: "right" },
                  },
                },
              ],
              layout: {
                xaxis: {
                  title: {
                    text: `${rsmContourResult.factor_y.name}${rsmContourResult.factor_y.unit !== null ? ` (${rsmContourResult.factor_y.unit})` : ""}`,
                  },
                },
                yaxis: {
                  title: {
                    text: `${rsmContourResult.factor_x.name}${rsmContourResult.factor_x.unit !== null ? ` (${rsmContourResult.factor_x.unit})` : ""}`,
                  },
                },
                margin: { t: 40, r: 0, b: 40, l: 40 },
              },
            },
          });
        }
        if (rsmOptimizeResult !== null) {
          rows.push({
            kind: "optimum",
            model_id: rsmOptimizeResult.model_id,
            x_coded: JSON.stringify(rsmOptimizeResult.candidate.x_coded),
            x_actual: JSON.stringify(rsmOptimizeResult.candidate.x_actual),
            combined_desirability:
              rsmOptimizeResult.candidate.combined_desirability,
            weights: JSON.stringify(rsmOptimizeResult.weights),
            total_weight: rsmOptimizeResult.total_weight,
          });
          for (const [response, block] of Object.entries(
            rsmOptimizeResult.candidate.responses as Record<string, any>,
          )) {
            rows.push({
              kind: "optimum_response",
              response,
              goal: block.goal,
              prediction: block.prediction,
              individual_desirability: block.individual_desirability,
              weight: block.weight,
              exponent: block.exponent,
            });
          }
        }
        if (rsmExportArtifact !== null) artifacts.push(rsmExportArtifact);
        break;
      }
      case "export": {
        if (exportArtifact === null && predictResult === null) return null;
        title = "Export result";
        if (predictResult !== null) rows.push(...mlPredictRows(predictResult));
        if (exportArtifact !== null) {
          rows.push({
            kind: "artifact",
            filename: exportArtifact.filename,
            content_type: exportArtifact.content_type,
            size_bytes: exportArtifact.size_bytes,
            sha256: exportArtifact.sha256,
          });
          artifacts.push(exportArtifact);
        }
        break;
      }
      case "unsupervised-learning":
        return unsupervisedResult;
      case "reinforcement-learning":
        return reinforceResult;
      case "distributions":
        return distributionsResult;
      case "cleaning-sampling":
        return cleaningResult;
      case "algorithm-catalog": {
        if (algorithmCatalogResult === null) return bestOfMlResult;
        if (bestOfMlResult === null) return algorithmCatalogResult;
        return {
          title: "Algorithm catalog and Best-of-ML",
          rows: [
            ...(algorithmCatalogResult.rows ?? []),
            ...(bestOfMlResult.rows ?? []),
          ],
          figures: [
            ...(algorithmCatalogResult.figures ?? []),
            ...(bestOfMlResult.figures ?? []),
          ],
          artifacts: [
            ...(algorithmCatalogResult.artifacts ?? []),
            ...(bestOfMlResult.artifacts ?? []),
          ],
        };
      }
      case "feature-selection":
        return featureSelectionResult;
      case "ad-method-catalog":
        return adCatalogResult;
      default:
        return null;
    }

    if (rows.length === 0 && figures.length === 0 && artifacts.length === 0) {
      return null;
    }
    return { title, rows, figures, artifacts };
  return { title, rows, figures, artifacts };
}
