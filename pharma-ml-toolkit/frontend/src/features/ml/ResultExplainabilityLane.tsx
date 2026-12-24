/**
 * part26 R15 — the ML workflow result card's "Explainability & plots"
 * lane: the explainer and the chart gallery the engine already
 * supports, surfaced ON the completed train run's result view.
 *
 * What renders is decided by what the run actually produced — never a
 * placeholder chart:
 *
 * * the EXPLAINER — the SHAP lane (`POST /api/v1/ml/explain`, the
 *   real ``pharmaml.ml.explain.shap_summary`` engine) over the
 *   trained model and its own training dataset.  Families the engine
 *   is known to refuse (the non-tree estimators, adaboost, xgboost
 *   classifiers) render the honest up-front refusal naming what IS
 *   covered (the ``shapScope`` mirror of explain.py's own contract);
 *   supported families run sync and render the shared
 *   ``ExplainResultCard`` (ranking bar, beeswarm preview, the
 *   digest-verified figure-artifact downloads).  A run-time refusal
 *   the gate cannot know (multiclass, an evicted dataset) surfaces
 *   the engine's own 422 detail verbatim.
 * * the GALLERY — the chart families of ``viz/ml_plots.py`` that
 *   apply to THIS run's data: the per-fold CV scores chart
 *   (``plot_cv_scores``'s family) over the train answer's own
 *   ``cv_scores`` (no scores — no chart, an honest note instead),
 *   plus the pointers to the families that need the Evaluate stage's
 *   prediction pass (parity / residuals / Q–Q, confusion / ROC / PR /
 *   calibration) — those chart aligned actuals the train answer
 *   alone does not carry, so none is fabricated here.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Brain } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PlotlyFigure, type PlotTrace } from "@/components/charts/PlotlyFigure";
import { FigureFamilyLane } from "@/components/charts/FigureFamilyLane";
import { ExplainResultCard } from "@/components/explainability/ShapResultViews";
import {
  SHAP_REFUSAL_SIBLING_NOTE,
  shapRefusalMessage,
  shapSupportedForModel,
} from "@/components/explainability/shapScope";
import {
  EXPLAIN_MAX_ROWS,
  mlApi,
  type ExplainResult,
  type TrainedModelView,
} from "@/services/ml/client";
import type { ArtifactView } from "@/services/artifacts/client";
import { useTranslation } from "@/services/i18n";
import { ApiError } from "@/services/api/client";

function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    const detail =
      typeof error.detail === "object" && error.detail !== null
        ? JSON.stringify(error.detail)
        : String(error.detail);
    return `API ${error.status}: ${detail}`;
  }
  return error instanceof Error ? error.message : String(error);
}

/** A dismissible error banner (§8.3: clear, actionable errors). */
function ErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="rounded-md border border-[var(--color-destructive)] bg-[var(--color-destructive)]/10 px-3 py-2 text-sm text-[var(--color-foreground)]"
    >
      <span className="font-medium">Request failed:</span>{" "}
      <span className="text-[var(--color-muted-foreground)]">{message}</span>
    </div>
  );
}

/**
 * The per-fold CV scores chart — ``plot_cv_scores``'s chart family on
 * the house Plotly surface: one bar per fold score, the CV mean as a
 * dashed reference line, the ±std band stated in the caption (the
 * run's own numbers, nothing re-derived beyond the mean line the
 * answer itself reports).
 */
function CvScoresChart({ model }: { model: TrainedModelView }) {
  const scores = model.cv_scores ?? [];
  const traces = useMemo<readonly PlotTrace[]>(() => {
    const mean = model.cv_mean;
    return [
      {
        type: "bar",
        name: "fold score",
        x: scores.map((_, i) => `fold ${i + 1}`),
        y: scores.map((score) => score),
        customdata: scores.map((score, i) => [
          `fold ${i + 1}`,
          score,
          mean === null ? null : score - mean,
        ]),
        hovertemplate:
          "%{customdata[0]}: %{y:.4f}" +
          "<extra></extra>",
        marker: { color: "var(--chart-2)", opacity: 0.9 },
      },
      ...(mean === null
        ? []
        : [
            {
              type: "scatter",
              mode: "lines",
              name: `CV mean ${mean.toFixed(4)}`,
              x: ["fold 1", `fold ${scores.length}`],
              y: [mean, mean],
              hovertemplate: `CV mean ${mean.toFixed(4)}<extra></extra>`,
              line: { color: "var(--chart-1)", width: 1.5, dash: "dash" },
              // a reference line, never an inspectable sample point
              interactive: false,
            } satisfies PlotTrace,
          ]),
    ];
  }, [scores, model.cv_mean]);
  if (scores.length === 0) {
    return null;
  }
  return (
    <div className="mt-3">
      <p className="mb-2 text-xs font-medium text-[var(--color-foreground)]">
        CV fold scores (Plotly) — {scores.length} fold
        {scores.length === 1 ? "" : "s"} · mean{" "}
        {model.cv_mean === null ? "—" : model.cv_mean.toFixed(4)} ±{" "}
        {model.cv_std === null ? "—" : model.cv_std.toFixed(4)}
      </p>
      <PlotlyFigure
        data={traces}
        layout={{
          xaxis: { title: { text: "fold" } },
          yaxis: { title: { text: "score" } },
          margin: { l: 56, r: 12, t: 8, b: 40 },
        }}
        height={200}
        ariaLabel={`the cross-validation fold scores bar chart over ${scores.length} folds with the mean reference line`}
      />
    </div>
  );
}

/**
 * The completed train run's explainability + plots lane.  The
 * verified-download callback is the page's own shared lane
 * (``artifactsApi.download`` + digest check); the lane threads each
 * figure artifact through it and renders the per-artifact status.
 */
export function ResultExplainabilityLane({
  model,
  onDownloadArtifact,
}: {
  readonly model: TrainedModelView;
  readonly onDownloadArtifact: (artifact: ArtifactView) => Promise<string>;
}) {
  const { t } = useTranslation();
  const xaiStrings = t.mlExplainability;
  const [maxRows, setMaxRows] = useState(200);
  const [figure, setFigure] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ExplainResult | null>(null);
  const [artifactStatuses, setArtifactStatuses] = useState<
    Record<string, string>
  >({});

  // a NEW completed run resets the lane's own state — a stale SHAP
  // answer must never survive into the next model's card
  useEffect(() => {
    setResult(null);
    setError(null);
    setArtifactStatuses({});
  }, [model.model_id]);

  const shapSupported = shapSupportedForModel(model.name, model.task);

  const handleExplain = useCallback(async () => {
    if (
      !Number.isInteger(maxRows) ||
      maxRows < 1 ||
      maxRows > EXPLAIN_MAX_ROWS
    ) {
      setError(
        `max_rows must be an integer in [1, ${EXPLAIN_MAX_ROWS}] (the route's own bound)`,
      );
      return;
    }
    setError(null);
    setResult(null);
    setArtifactStatuses({});
    setBusy(true);
    try {
      const response = await mlApi.explain({
        modelId: model.model_id,
        datasetId: null, // the model's own training dataset
        maxRows,
        figure,
        mode: "sync",
      });
      if (response.mode === "sync") {
        setResult(response.explain);
      }
    } catch (explainError) {
      setError(describeError(explainError));
    } finally {
      setBusy(false);
    }
  }, [model.model_id, maxRows, figure]);

  const handleDownload = useCallback(
    async (artifactId: string) => {
      const artifact = result?.artifacts.find(
        (a) => a.artifact_id === artifactId,
      );
      if (artifact === undefined || result === null) {
        return;
      }
      setArtifactStatuses((prev) => ({ ...prev, [artifactId]: "…" }));
      try {
        const status = await onDownloadArtifact(artifact);
        setArtifactStatuses((prev) => ({ ...prev, [artifactId]: status }));
      } catch (downloadError) {
        setArtifactStatuses((prev) => ({
          ...prev,
          [artifactId]: describeError(downloadError),
        }));
      }
    },
    [result, onDownloadArtifact],
  );

  return (
    <div
      data-testid="result-explainability"
      className="mt-4 rounded-lg border border-[var(--color-border)] p-4"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-[var(--color-foreground)]">
          Explainability &amp; plots
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          explainer: shap.TreeExplainer (shap_summary)
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          gallery: viz/ml_plots
        </span>
      </div>

      {/* ---- the explainer ---------------------------------------- */}
      <p className="mt-2 text-xs font-medium text-[var(--color-foreground)]">
        SHAP explainer — the engine&apos;s own lane over this trained model
      </p>
      {shapSupported ? (
        <>
          <div className="mt-2 flex flex-wrap items-end gap-3">
            <label className="text-xs text-[var(--color-muted-foreground)]">
              max rows
              <input
                type="number"
                min={1}
                max={EXPLAIN_MAX_ROWS}
                value={maxRows}
                aria-label={xaiStrings.maxRowsAria}
                onChange={(event) => setMaxRows(Number(event.target.value))}
                className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
              <input
                type="checkbox"
                checked={figure}
                aria-label={xaiStrings.figureArtifactsAria}
                onChange={(event) => setFigure(event.target.checked)}
                className="h-4 w-4"
              />
              figure artifacts
            </label>
            <Button
              size="sm"
              disabled={busy}
              onClick={() => void handleExplain()}
            >
              <Brain aria-hidden className="h-4 w-4" />
              {busy ? "Explaining…" : "Explain this model with SHAP"}
            </Button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
            POST /api/v1/ml/explain over the model&apos;s own training
            dataset (the first max_rows rows, the bound reported in the
            answer) — the per-feature mean |SHAP| ranking, the bounded
            beeswarm preview, and the optional importance + beeswarm
            figure artifacts. A multiclass fit is refused by the engine
            itself and its 422 detail renders verbatim below.
          </p>
          {error !== null ? (
            <div className="mt-3">
              <ErrorBanner message={error} />
            </div>
          ) : null}
          {result !== null ? (
            <ExplainResultCard
              result={result}
              artifactStatuses={artifactStatuses}
              onDownload={(artifactId) => void handleDownload(artifactId)}
            />
          ) : null}
        </>
      ) : (
        <p className="mt-2 rounded-md border border-dashed border-[var(--color-border)] px-3 py-3 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
          {shapRefusalMessage(model.name, model.task)}{" "}
          {SHAP_REFUSAL_SIBLING_NOTE}
        </p>
      )}

      {/* ---- the chart gallery ------------------------------------- */}
      <p className="mt-4 text-xs font-medium text-[var(--color-foreground)]">
        Chart gallery — only the charts this run&apos;s own data carries
      </p>
      {model.cv_scores !== null && model.cv_scores.length > 0 ? (
        <CvScoresChart model={model} />
      ) : (
        <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
          No CV fold scores in this train answer — the fold-scores chart
          (the engine&apos;s plot_cv_scores family) draws nothing.
        </p>
      )}
      <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
        The diagnostic families ride the Evaluate stage&apos;s prediction
        pass, which charts the aligned actuals this train answer does
        not carry: parity / residual distribution / normal Q–Q for
        regression, the confusion matrix / per-class metrics / ROC /
        PR / reliability diagram for classification (stage 8, Inspect
        predictions). The model-leaderboard bars (the engine&apos;s
        plot_model_comparison family) ride the Compare stage&apos;s
        session registry (stage 9). Nothing here fabricates a chart
        the run did not produce.
      </p>
      {shapSupported ? (
        <FigureFamilyLane
          title="Extended SHAP & importance panels"
          description="POST /api/v1/ml/figure over this model's registered training dataset — waterfall/force use the same bounded max_rows sample; dependence uses the top-ranked feature."
          families={[
            { id: "feature-importance", label: "Feature importance" },
            { id: "permutation-importance", label: "Permutation importance" },
            { id: "shap-waterfall", label: "SHAP waterfall (sample 0)" },
            { id: "shap-dependence", label: "SHAP dependence (top feature)" },
            { id: "shap-heatmap", label: "SHAP heatmap" },
            { id: "shap-force", label: "SHAP force (sample 0)" },
            { id: "shap-group-difference", label: "SHAP group difference (target split)" },
            { id: "permutation-heatmap", label: "Permutation heatmap" },
            { id: "signed-correlations", label: "Signed correlations" },
            { id: "correlation-heatmap", label: "Correlation heatmap" },
          ]}
          onRender={async (family) => {
            const response = await mlApi.figure({
              family,
              model_id: model.model_id,
              max_rows: maxRows,
              ...(family === "shap-dependence" && result?.ranking[0] !== undefined
                ? { feature: result.ranking[0].feature }
                : {}),
            });
            return response.artifact;
          }}
        />
      ) : null}
    </div>
  );
}
