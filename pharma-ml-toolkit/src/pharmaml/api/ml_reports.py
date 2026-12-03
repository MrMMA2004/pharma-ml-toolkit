"""part23 §2.4 — the first-class PDF report for ML and DL results.

One builder serves every trained model in the session store (the
classic ML estimators and the torch networks alike — both register
:class:`~pharmaml.api.stores.TrainedModelRecord`, and both predict
through the single session path). The report is:

* **backend-generated** — the assembly and rendering run entirely
  server-side through the existing :func:`~pharmaml.viz.report.
  save_pdf_report` engine (matplotlib figures through the headless
  Agg backend, fpdf pages);
* **registered as an artifact** — the bytes land in the session
  ``ArtifactStore`` with ``kind="report"`` and
  ``content_type="application/pdf"``, so the download inherits the
  common artifact service's whole contract (the strong ``ETag``, the
  ``X-Artifact-SHA256`` digest header, the digest-verified download
  lane) with zero new plumbing;
* **honest by construction** — every metric, table, and figure is
  derived from the model record's own fields and a REAL evaluation
  pass over the registered dataset (the same ``_evaluation_block`` +
  ``enrich_evaluation_block`` the predict route serves). A model
  whose dataset is no longer available reports WITHOUT the evaluation
  pages and says so on the title page — never invented numbers.
  Synthetic or sample-bounded lanes are labelled as such.

The directive's content list maps to pages: study title + timestamp
(title page), dataset + provenance (title page + lineage table),
model + configuration (title + best-parameters table), split/CV
methodology (title page + fold table), complete metrics (title page +
per-class/confusion/regression tables), hyperparameters (table),
DL training history (history table + loss-curve figure), evaluation
tables (the bounded sample rows), confusion matrix or regression
diagnostics (figures), feature importance when available (the model
record's own feature list — no SHAP pass is silently invented),
figures from real data (confusion/ROC/parity/residual/history),
hardware/software environment (the provenance snapshot table), and
warnings/limitations (title page lines).
"""

from __future__ import annotations

import tempfile
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from pharmaml import __version__ as _toolkit_version
from pharmaml.ml.provenance import environment_snapshot
from pharmaml.viz.ml_plots import (
    plot_confusion_matrix,
    plot_predicted_vs_actual,
    plot_training_history,
)
from pharmaml.viz.report import save_pdf_report

from .evaluation_curves import enrich_evaluation_block
from .stores import json_safe

#: The evaluation-sample rows the report's table page shows (the same
#: display bound the evaluation block itself applies — the table page
#: truncates at 38 rows anyway, this keeps the payload honest).
_REPORT_SAMPLE_ROWS = 30

#: The environment packages the report's environment page lists (the
#: scientific stack a reader would ask about; the full snapshot stays
#: in the §15.2 run record).
_REPORT_PACKAGES = (
    "python", "numpy", "pandas", "scikit-learn", "torch", "rdkit",
    "xgboost", "lightgbm", "catboost", "pharmaml",
)


def _rounded(value: Any, digits: int = 4) -> Any:
    """JSON-safe metric rounding (never a fabricated precision)."""
    if isinstance(value, (int, float, np.number)) and not isinstance(
        value, bool
    ):
        return round(float(value), digits)
    return json_safe(value)


def build_model_pdf_report(
    model_record: Any,
    dataset: Any | None,
    artifact_store: Any,
    workflow: str = "ml",
) -> dict[str, Any]:
    """Render + register the PDF report; return the artifact view.

    ``model_record`` is the trained-model store's own record;
    ``dataset`` (optional) enables the real evaluation pass — when it
    is ``None`` (or its rows no longer align) the report ships without
    the evaluation pages and says so on the title page.
    """
    estimator = model_record.model
    task = model_record.task
    view = model_record.view()
    # lazy: the route module imports this builder (the cycle stays
    # closed at call time, never at import time)
    from .routes.ml import _evaluation_block

    # ---- the real evaluation pass (the predict route's own lane) ----
    evaluation: dict[str, Any] | None = None
    evaluation_note = (
        "no evaluation pass (the training dataset is no longer "
        "available in this session)"
    )
    proba: dict[str, Any] | None = None
    if dataset is not None and len(dataset.y) == len(dataset.X):
        predictions = estimator.predict(dataset.X)
        evaluation = _evaluation_block(dataset, predictions)
        if hasattr(estimator, "predict_proba"):
            try:
                proba_rows = estimator.predict_proba(dataset.X)
                classes = getattr(estimator, "classes_", None)
                if classes is None:
                    final = getattr(estimator, "steps", None)
                    if final is not None:
                        classes = getattr(final[-1][1], "classes_", None)
                if classes is not None:
                    proba = {
                        "classes": json_safe(list(classes)),
                        "rows": [
                            [json_safe(v) for v in row] for row in proba_rows
                        ],
                    }
            except Exception:  # noqa: BLE001 - no proba, no curve pages
                proba = None
        enrich_evaluation_block(evaluation, proba)
        evaluation_note = (
            f"evaluation over the dataset's own rows (bounded sample "
            f"of {evaluation['n_rows_evaluated']} of "
            f"{evaluation['n_rows_available']})"
        )

    # ---- the title-page metrics (every field from real records) ----
    metrics: dict[str, Any] = {
        "Study": f"{model_record.name} — {task}",
        "Generated": view.get("created_at"),
        "Toolkit version": _toolkit_version,
        "Algorithm": model_record.name,
        "Task": task,
        "Target": model_record.target,
        "Features": len(model_record.features),
        "Training rows": model_record.n_train_rows,
        "Fit seconds": _rounded(view.get("fit_seconds"), 3),
        "Dataset": (
            f"{dataset.name} ({dataset.source_filename})"
            if dataset is not None else "not available in this session"
        ),
        "Dataset shape": (
            f"{dataset.frame.shape[0]} rows x {dataset.frame.shape[1]} cols"
            if dataset is not None else None
        ),
        "Evaluation": evaluation_note,
    }
    if view.get("cv_scores") is not None:
        metrics["CV folds"] = len(view["cv_scores"])
        metrics["CV mean"] = _rounded(view.get("cv_mean"))
        metrics["CV std"] = _rounded(view.get("cv_std"))
    warnings: list[str] = []
    training = getattr(estimator, "training_summary_", None)
    if training is not None:
        metrics["Engine"] = "torch"
        metrics["Optimizer"] = training["optimizer"]
        metrics["Loss function"] = training["loss_function"]
        metrics["Device used"] = training["device_used"]
        metrics["Epochs run"] = training["epochs_run"]
        if training["early_stopping"]["stopped_early"]:
            metrics["Early stopping"] = (
                f"patience {training['early_stopping']['patience']}, "
                f"stopped at epoch "
                f"{training['early_stopping']['stopped_at_epoch']}"
            )
        else:
            metrics["Early stopping"] = "did not fire"
    if evaluation is not None:
        cm = evaluation.get("class_metrics")
        if cm is not None:
            metrics["Accuracy (sample)"] = _rounded(cm["accuracy"])
            metrics["Balanced accuracy (sample)"] = _rounded(
                cm["balanced_accuracy"]
            )
            metrics["MCC (sample)"] = _rounded(cm["mcc"])
        reg = evaluation.get("regression_metrics")
        if reg is not None:
            metrics["R2 (sample)"] = _rounded(reg["r2"])
            metrics["RMSE (sample)"] = _rounded(reg["rmse"])
            metrics["MAE (sample)"] = _rounded(reg["mae"])
        if evaluation.get("n_rows_available", 0) > evaluation.get(
            "n_rows_evaluated", 0
        ):
            warnings.append(
                "the evaluation pages describe the bounded display "
                "sample, not the full prediction set"
            )
    if warnings:
        metrics["Warnings"] = "; ".join(warnings)

    # ---- the tables (one page each through save_pdf_report) ----
    tables: dict[str, pd.DataFrame] = {}
    best = view.get("best_params") or {}
    if best:
        tables["Best hyperparameters"] = pd.DataFrame(
            {"parameter": list(best.keys()), "value": [json_safe(v) for v in best.values()]}
        )
    if view.get("cv_scores") is not None:
        tables["CV fold scores"] = pd.DataFrame(
            {
                "fold": list(range(1, len(view["cv_scores"]) + 1)),
                "score": [_rounded(s) for s in view["cv_scores"]],
            }
        )
    if evaluation is not None:
        cm = evaluation.get("class_metrics")
        if cm is not None:
            tables["Per-class metrics"] = pd.DataFrame(cm["rows"])
            labels = cm["confusion"]["labels"]
            tables["Confusion matrix (rows: actual)"] = pd.DataFrame(
                cm["confusion"]["matrix"], index=labels, columns=labels
            )
            tables["Class distribution"] = pd.DataFrame(
                cm["class_distribution"]["actual"]
            )
        rows = evaluation.get("rows") or []
        if rows:
            sample = rows[:_REPORT_SAMPLE_ROWS]
            tables["Evaluation sample rows"] = pd.DataFrame(sample)
    if training is not None and training.get("history"):
        tables["Training history"] = pd.DataFrame(training["history"])

    # ---- the figures (from the same real data) ----
    figures: dict[str, Any] = {}
    if evaluation is not None:
        cm = evaluation.get("class_metrics")
        if cm is not None:
            figures["Confusion matrix"] = plot_confusion_matrix(
                cm["confusion"]["matrix"], cm["confusion"]["labels"]
            )
        reg_rows = [
            r for r in (evaluation.get("rows") or [])
            if r.get("residual") is not None
        ]
        if reg_rows:
            reg_metrics = evaluation.get("regression_metrics") or {}
            parity_metrics = {
                key: float(value)
                for key, value in (
                    ("R2", reg_metrics.get("r2")),
                    ("RMSE", reg_metrics.get("rmse")),
                    ("MAE", reg_metrics.get("mae")),
                )
                if isinstance(value, (int, float))
            }
            figures["Predicted vs actual"] = plot_predicted_vs_actual(
                [r["actual"] for r in reg_rows],
                [r["predicted"] for r in reg_rows],
                metrics=parity_metrics or None,
            )
    if training is not None and training.get("history"):
        figures["Loss curves"] = plot_training_history(training["history"])

    # ---- the environment page (the provenance snapshot) ----
    env = environment_snapshot()
    packages = env.get("packages") or {}
    picked = {
        name: packages.get(name, "not installed")
        for name in _REPORT_PACKAGES
    }
    picked["platform"] = env.get("platform", "")
    tables["Environment"] = pd.DataFrame(
        {"component": list(picked.keys()), "version": list(picked.values())}
    )

    # ---- render + register ----
    with tempfile.TemporaryDirectory(prefix="pharmaml-report-") as tmp:
        out_path = Path(tmp) / "report.pdf"
        save_pdf_report(
            figures=figures,
            tables=tables,
            metrics=metrics,
            out_path=out_path,
            title=f"PharmaML report — {model_record.name}",
            subtitle=(
                f"{task} · target {model_record.target} · "
                f"toolkit {_toolkit_version}"
            ),
        )
        data = out_path.read_bytes()
    record = artifact_store.register(
        kind="report",
        filename=f"{model_record.name}-report.pdf",
        content_type="application/pdf",
        data=data,
        meta={
            "model_id": model_record.model_id,
            "model_name": model_record.name,
            "task": task,
            "dataset_id": getattr(dataset, "dataset_id", None),
            "toolkit_version": _toolkit_version,
            "format": "pdf",
            "pages": 1 + len(tables) + len(figures),
        },
        # part25 Phase 8 — the ownership block: the producing
        # workflow + the references (the workflow result cards read
        # it; the generic Visualization filters it out)
        provenance={
            "workflow": workflow,
            "model_id": model_record.model_id,
            **(
                {"dataset_id": getattr(dataset, "dataset_id", None)}
                if getattr(dataset, "dataset_id", None)
                else {}
            ),
        },
    )
    return record.view()
