"""Fixed-configuration, fold-isolated classical ML cross-validation."""

from __future__ import annotations

import time
from typing import Any

import numpy as np
import pandas as pd
from sklearn.metrics import (
    accuracy_score,
    balanced_accuracy_score,
    f1_score,
    get_scorer,
    mean_absolute_error,
    mean_squared_error,
    precision_score,
    r2_score,
    recall_score,
)
from sklearn.model_selection import GroupKFold, KFold, StratifiedKFold
from sklearn.pipeline import Pipeline

from pharmaml.application.descriptors import UseCaseCancelled
from pharmaml.exceptions import DataValidationError
from pharmaml.ml.cv_provenance import build_cv_provenance
from pharmaml.ml.models import (
    MODEL_REGISTRY,
    NO_SCALE_MODELS,
    build_model,
    resolve_model_name,
)
from pharmaml.ml.parallelism import apply_internal_parallelism
from pharmaml.ml.preprocessing import build_preprocessor, has_categorical_columns
from pharmaml.ml.splits import scaffold_groups
from pharmaml.runtime.events import EventType

__all__ = ["cross_validate_classical_model"]


def cross_validate_classical_model(
    dataset_id: str,
    dataset_X: pd.DataFrame,
    dataset_y,
    model_name: str,
    task: str,
    model_params: dict[str, Any] | None,
    preprocess: bool,
    folds: int,
    strategy: str,
    seed: int,
    groups=None,
    smiles=None,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
) -> dict[str, Any]:
    """Evaluate one fixed classical estimator using immutable outer folds.

    A fresh estimator and preprocessing pipeline are created for every
    fold. The validation partition is reserved for scoring only. No
    hyperparameter search occurs in this lane; the same sklearn scorer,
    splitter defaults and provenance builder are used by the DL-CV lane.
    """
    if isinstance(folds, bool) or not isinstance(folds, int) or not 2 <= folds <= 10:
        raise DataValidationError("folds must be an integer between 2 and 10")
    if task not in {"classification", "regression"}:
        raise DataValidationError("task must be classification or regression")
    if len(dataset_X) != len(dataset_y):
        raise DataValidationError("feature matrix and target row counts do not match")
    n_rows = len(dataset_X)
    if n_rows < folds * 2:
        raise DataValidationError(
            f"{folds}-fold CV needs at least {folds * 2} rows; received {n_rows}"
        )
    if dataset_X.shape[1] < 1:
        raise DataValidationError("CV requires at least one model feature")

    key = resolve_model_name(model_name)
    spec = MODEL_REGISTRY[key]
    if spec.task not in {"both", task}:
        raise DataValidationError(
            f"model {model_name!r} does not support task {task!r}"
        )
    if not spec.available:
        raise DataValidationError(
            f"model {model_name!r} is unavailable; install its optional dependency"
        )
    requested_params = dict(model_params or {})
    probe = build_model(model_name, task)
    unknown = sorted(set(requested_params) - set(probe.get_params()))
    if unknown:
        raise DataValidationError(
            f"model_params for {model_name!r} contain unknown parameter(s): "
            + ", ".join(unknown)
        )
    effective_params, _parallel_applied = apply_internal_parallelism(
        key, requested_params, 1
    )
    if effective_params:
        probe.set_params(**effective_params)
    primary_scorer_name = (
        "roc_auc_ovo"
        if task == "classification" and hasattr(probe, "predict_proba")
        else "balanced_accuracy"
        if task == "classification"
        else "neg_root_mean_squared_error"
    )
    primary_scorer = get_scorer(primary_scorer_name)

    y_values = np.asarray(dataset_y).reshape(-1)
    if bool(pd.isna(y_values).any()):
        raise DataValidationError("CV requires one non-missing target value per row")
    if task == "regression":
        try:
            y_values = np.asarray(y_values, dtype=float)
        except (TypeError, ValueError) as exc:
            raise DataValidationError(
                f"regression target must be numeric: {exc}"
            ) from exc
        if not np.isfinite(y_values).all():
            raise DataValidationError("regression target contains non-finite values")

    grouping_unit = None
    group_values = None
    if strategy == "auto":
        strategy = "stratified" if task == "classification" else "kfold"
    if strategy == "stratified":
        if task != "classification":
            raise DataValidationError("stratified CV is only valid for classification")
        counts = pd.Series(y_values).value_counts(dropna=True).to_numpy()
        if counts.size < 2 or int(counts.min()) < folds:
            raise DataValidationError(
                f"stratified {folds}-fold CV needs at least {folds} rows in every class"
            )
        splitter = StratifiedKFold(
            n_splits=folds, shuffle=True, random_state=seed
        )
        split_iter = splitter.split(dataset_X, y_values)
    elif strategy == "kfold":
        if task != "regression":
            raise DataValidationError("plain KFold is reserved for regression")
        splitter = KFold(n_splits=folds, shuffle=True, random_state=seed)
        split_iter = splitter.split(dataset_X, y_values)
    elif strategy in {"group", "scaffold"}:
        if strategy == "group":
            if groups is None or len(groups) != n_rows:
                raise DataValidationError("group CV needs exactly one group label per row")
            group_values = np.asarray(groups, dtype=object).reshape(-1)
            if bool(pd.isna(group_values).any()):
                raise DataValidationError("group CV refuses missing group labels")
            group_values = np.asarray(
                [str(value).strip() for value in group_values], dtype=object
            )
            if any(not value for value in group_values):
                raise DataValidationError("group CV refuses blank group labels")
            grouping_unit = "group"
        else:
            if smiles is None or len(smiles) != n_rows:
                raise DataValidationError("scaffold CV needs one SMILES string per row")
            group_values = np.asarray(scaffold_groups(smiles), dtype=object)
            grouping_unit = "bemis_murcko_scaffold"
        n_groups = int(np.unique(group_values).size)
        if n_groups < folds:
            raise DataValidationError(
                f"{strategy} CV has {n_groups} distinct groups; at least {folds} are required"
            )
        splitter = GroupKFold(n_splits=folds)
        split_iter = splitter.split(dataset_X, y_values, group_values)
    else:
        raise DataValidationError(
            "CV strategy must be auto, stratified, kfold, group, or scaffold"
        )

    splits = list(split_iter)
    if len(splits) != folds:
        raise DataValidationError(
            f"split engine returned {len(splits)} folds, expected {folds}"
        )
    n_classes = (
        int(pd.Series(y_values).nunique(dropna=True))
        if task == "classification"
        else None
    )
    for fold_number, (train_idx, validation_idx) in enumerate(splits, start=1):
        if train_idx.size < 3 or validation_idx.size < 2:
            raise DataValidationError(f"fold {fold_number} is degenerate")
        if task == "classification":
            train_classes = int(pd.Series(y_values[train_idx]).nunique(dropna=True))
            validation_classes = int(
                pd.Series(y_values[validation_idx]).nunique(dropna=True)
            )
            if train_classes != n_classes:
                raise DataValidationError(
                    f"fold {fold_number} training partition contains "
                    f"{train_classes} of {n_classes} classes"
                )
            if validation_classes != n_classes:
                raise DataValidationError(
                    f"fold {fold_number} validation partition contains "
                    f"{validation_classes} of {n_classes} classes"
                )

    provenance = build_cv_provenance(
        splits,
        row_indices=np.arange(n_rows, dtype=np.int64),
        source_rows=n_rows,
        feature_names=[str(column) for column in dataset_X.columns],
        target=y_values,
    )
    provenance.update({
        "cv_strategy": type(splitter).__name__,
        "metric_contract": "pharmaml-ml-grid-cv/1",
        "metric_name": primary_scorer_name,
        "metric_implementation": (
            f"sklearn.metrics.get_scorer({primary_scorer_name!r})"
        ),
        "metric_direction": "maximize",
        "hyperparameter_selection": False,
    })

    fold_results: list[dict[str, Any]] = []
    metric_rows: list[dict[str, float]] = []
    for fold_number, (train_idx, validation_idx) in enumerate(splits, start=1):
        if cancel_event is not None and cancel_event.is_set():
            raise UseCaseCancelled(
                f"ML CV cancelled before fold {fold_number}/{folds}"
            )
        estimator = build_model(model_name, task)
        params, _ = apply_internal_parallelism(key, requested_params, 1)
        if "random_state" in estimator.get_params() and "random_state" not in params:
            params["random_state"] = (
                int(seed) + fold_number - 1
            ) % (2**31 - 1)
        if params:
            estimator.set_params(**params)

        X_train = dataset_X.iloc[train_idx]
        y_train = (
            dataset_y.iloc[train_idx]
            if hasattr(dataset_y, "iloc")
            else np.asarray(dataset_y)[train_idx]
        )
        X_validation = dataset_X.iloc[validation_idx]
        y_validation = y_values[validation_idx]
        encode = has_categorical_columns(X_train)
        steps = (
            [(
                "prep",
                build_preprocessor(
                    encode_categorical=encode,
                    scale=key not in NO_SCALE_MODELS,
                ),
            )]
            if preprocess
            else []
        )
        step_name = "clf" if task == "classification" else "reg"
        pipeline = Pipeline(steps + [(step_name, estimator)])

        started = time.perf_counter()
        pipeline.fit(X_train, y_train)
        fit_seconds = time.perf_counter() - started
        if cancel_event is not None and cancel_event.is_set():
            raise UseCaseCancelled(
                f"ML CV cancelled during fold {fold_number}/{folds}; "
                "the in-progress fit has finished and its fold result was discarded"
            )
        predicted = np.asarray(pipeline.predict(X_validation)).reshape(-1)
        primary_score = float(
            primary_scorer(pipeline, X_validation, y_validation)
        )
        if task == "classification":
            metrics = {
                primary_scorer_name: primary_score,
                "accuracy": float(accuracy_score(y_validation, predicted)),
                "balanced_accuracy": float(
                    balanced_accuracy_score(y_validation, predicted)
                ),
                "precision_macro": float(
                    precision_score(
                        y_validation, predicted, average="macro", zero_division=0
                    )
                ),
                "recall_macro": float(
                    recall_score(
                        y_validation, predicted, average="macro", zero_division=0
                    )
                ),
                "f1_macro": float(
                    f1_score(
                        y_validation, predicted, average="macro", zero_division=0
                    )
                ),
            }
        else:
            predicted = np.asarray(predicted, dtype=float)
            rmse = float(np.sqrt(mean_squared_error(y_validation, predicted)))
            metrics = {
                "neg_root_mean_squared_error": primary_score,
                "r2": float(r2_score(y_validation, predicted)),
                "mae": float(mean_absolute_error(y_validation, predicted)),
                "rmse": rmse,
            }
        if not all(np.isfinite(value) for value in metrics.values()):
            raise DataValidationError(
                f"fold {fold_number} produced non-finite metrics"
            )

        fold_result: dict[str, Any] = {
            "fold": fold_number,
            "seed": int(seed),
            "train_rows": int(train_idx.size),
            "validation_rows": int(validation_idx.size),
            "fit_seconds": float(fit_seconds),
            "metrics": metrics,
            "training": {
                "device_used": "cpu",
                "epochs_requested": None,
                "epochs_run": None,
                "best_internal_validation_loss": None,
                "stopped_early": False,
            },
        }
        if group_values is not None:
            train_groups = set(group_values[train_idx].tolist())
            validation_groups = set(group_values[validation_idx].tolist())
            if train_groups & validation_groups:
                raise DataValidationError(f"fold {fold_number} split a {grouping_unit}")
            fold_result.update({
                "group_count_train": len(train_groups),
                "group_count_validation": len(validation_groups),
                "groups_disjoint": True,
            })
        fold_results.append(fold_result)
        metric_rows.append(metrics)
        del pipeline
        if manager is not None and job_id is not None:
            manager.report_progress(
                job_id,
                min(99, int(100 * fold_number / folds)),
                f"ML cross-validation fold {fold_number}/{folds}",
                event=EventType.TRAINING_PROGRESS,
            )

    if cancel_event is not None and cancel_event.is_set():
        raise UseCaseCancelled(
            "ML CV cancelled before aggregate metrics were finalized"
        )
    names = list(metric_rows[0])
    metric_mean = {
        name: float(np.mean([row[name] for row in metric_rows]))
        for name in names
    }
    metric_std = {
        name: float(np.std([row[name] for row in metric_rows], ddof=1))
        for name in names
    }
    return {
        "dataset_id": dataset_id,
        "model": model_name,
        "task": task,
        "strategy": strategy,
        "folds": folds,
        "seed": int(seed),
        "metric_mean": metric_mean,
        "metric_std": metric_std,
        "fold_results": fold_results,
        "protocol": {
            "estimator_per_fold": "fresh_instance",
            "preprocessing_fit_scope": "outer_training_fold_only",
            "outer_validation_used_for_fitting_or_preprocessing": False,
            "hyperparameter_policy": "fixed_across_folds_no_tuning",
            "selection_warning": (
                "Use nested CV when selecting hyperparameters; these fold "
                "scores are not an untouched-test estimate."
            ),
            "grouping_unit": grouping_unit,
            "group_splits_disjoint": strategy in {"group", "scaffold"},
            "fold_execution": "sequential_single_estimator",
            "cancellation_granularity": "after_in_progress_fit_at_fold_boundary",
            **provenance,
        },
    }
