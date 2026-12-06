/**
 * part26 R15 — the DL workflow result card's "Explainability & plots"
 * lane: the explainer status and the chart gallery for a completed
 * tabular torch train run, decided by what the run actually produced
 * — never a placeholder chart.
 *
 * * the EXPLAINER — the honest refusal.  The SHAP lane
 *   (`POST /api/v1/ml/explain` → `pharmaml.ml.explain.shap_summary` →
 *   `shap.TreeExplainer`) covers tree estimators only; a torch
 *   network (DeepMLP / ResidualMLP / the tabular Transformer) is
 *   never one, so the card refuses up front — never firing the
 *   doomed request — and names what IS covered plus the lanes that
 *   DO explain deep models here (the GNN lane's own
 *   `POST /api/v1/dl/gnn-explain` edge-attribution card; graph /
 *   sequence / autoencoder models are refused by the SHAP route with
 *   their own pointers).
 * * the GALLERY — the chart families of ``viz/ml_plots.py`` that
 *   apply to THIS run's data: the loss curves
 *   (``plot_training_history``'s family) over the train answer's own
 *   per-epoch history — the same points the Monitor stage's live
 *   stream carried, charted here from the FINAL answer (no history,
 *   or fewer than two epochs — no chart, an honest note instead).
 *   The DL train path carries no CV scores by design ("no CV in this
 *   path — honest, not faked", routes/dl.py) so no fold chart exists
 *   to draw, and the diagnostic families (parity / residuals /
 *   confusion / ROC / PR / calibration) ride the Evaluate stage's
 *   prediction pass, whose aligned actuals the train answer alone
 *   does not carry.
 */
import { useMemo } from "react";

import { LossCurveChart } from "@/components/training/LossCurveChart";
import {
  SHAP_REFUSAL_SIBLING_NOTE,
  shapRefusalMessage,
  shapSupportedForModel,
} from "@/components/explainability/shapScope";
import type {
  DLModelView,
  TrainingMetricsPoint,
} from "@/services/dl/client";

/**
 * The run's own history rows as the shared chart's point contract:
 * one point per epoch, the running best validation loss derived from
 * the series itself (the same running-minimum definition the
 * estimator's per-epoch `best_val` envelope carries), and the
 * early-stop staleness counter as the epochs since that running
 * best — every value derived from the answer's own numbers, nothing
 * invented.
 */
function historyAsPoints(model: DLModelView): readonly TrainingMetricsPoint[] {
  const history = model.training?.history ?? [];
  const epochs = model.training?.epochs_run ?? history.length;
  let best: number | null = null;
  let bestEpoch = 0;
  return history.map((row) => {
    if (row.val_loss !== null && Number.isFinite(row.val_loss)) {
      if (best === null || row.val_loss < best) {
        best = row.val_loss;
        bestEpoch = row.epoch;
      }
    }
    return {
      epoch: row.epoch,
      epochs,
      train_loss: row.train_loss,
      val_loss: row.val_loss,
      best_val: best,
      stale: row.epoch - bestEpoch,
    };
  });
}

/**
 * The completed DL train run's explainability + plots lane (the
 * tabular lane's result card, beside the model card and the training
 * summary).
 */
export function ResultExplainabilityLane({ model }: { model: DLModelView }) {
  const points = useMemo(() => historyAsPoints(model), [model]);
  const shapSupported = shapSupportedForModel(model.name, model.task);
  const hasHistory =
    model.training !== null && model.training.history.length >= 2;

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
        <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
          This model registers on the SHAP lane — run it from the
          Machine Learning workspace&apos;s Explainability &amp; Uncertainty
          stage.
        </p>
      ) : (
        <p className="mt-2 rounded-md border border-dashed border-[var(--color-border)] px-3 py-3 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
          {shapRefusalMessage(model.name, model.task)} The deep models
          this workspace explains carry their own lane: the GNN
          stage&apos;s edge-attribution card (POST /api/v1/dl/gnn-explain —
          GNNExplainer / SubgraphX / attention / PGExplainer, with
          fidelity and sparsity verdicts); graph, sequence-CNN and
          autoencoder models are refused by the SHAP route up front
          with their own pointers. {SHAP_REFUSAL_SIBLING_NOTE}
        </p>
      )}

      {/* ---- the chart gallery ------------------------------------- */}
      <p className="mt-4 text-xs font-medium text-[var(--color-foreground)]">
        Chart gallery — only the charts this run&apos;s own data carries
      </p>
      {hasHistory ? (
        <div className="mt-3">
          <p className="mb-2 text-xs text-[var(--color-foreground)]">
            Loss curves — the run&apos;s own per-epoch history (
            {model.training?.history.length ?? 0} epochs, the same points
            the Monitor stage&apos;s live stream carried, charted from the
            final answer)
          </p>
          <LossCurveChart
            points={points}
            ariaLabel="the completed run's train and validation loss per epoch (the training history)"
          />
        </div>
      ) : (
        <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
          {model.training === null
            ? "No training bundle in this train answer — no loss curve is drawn."
            : "The training bundle carries fewer than two epochs — no loss curve is drawn."}
        </p>
      )}
      <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
        The DL train path carries no CV scores by design (routes/dl.py:
        &quot;no CV in this path — honest, not faked&quot;) — no fold-scores
        chart exists to draw. The diagnostic families ride the Evaluate
        stage&apos;s prediction pass (POST /api/v1/ml/predict, the single
        session path), which charts the aligned actuals this train
        answer does not carry: parity / residual distribution / normal
        Q–Q for regression, the confusion matrix / per-class metrics /
        ROC / PR / reliability diagram for classification (stage 9).
        The publication-figure artifact of the loss curves rides the
        Visualize stage&apos;s export stack (stage 10). Nothing here
        fabricates a chart the run did not produce.
      </p>
    </div>
  );
}
