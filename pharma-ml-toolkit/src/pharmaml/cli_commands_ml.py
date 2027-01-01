"""Machine-learning command bodies for the pharmaml CLI (the r467 split).

The 24 ``_cmd_ml_*`` handler bodies, the model-registry lister, the
research diagnostics command and their private helpers (the shared
``_load_cli_dataset`` loader, the train figure bundle, the tune
hypermodels, the conformal prediction plumbing), moved verbatim from the
r466 ``cli_commands`` module when it split along its command families;
:mod:`pharmaml.cli_commands` re-exports the surface.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import Any

from pharmaml.logger import get_logger

_LOG = get_logger("cli")


def _cmd_models(args: argparse.Namespace) -> int:
    from pharmaml.ml.models import list_models

    entries = list_models(only_available=False)
    print(f"{'model':<22} {'task':<16} {'available':<10} notes")
    print("-" * 78)
    for entry in entries:
        flag = "yes" if entry["available"] else f"needs {entry['requires']}"
        print(f"{entry['name']:<22} {entry['task']:<16} {flag:<10} {entry['notes']}")
    return 0


def _load_cli_dataset(args: argparse.Namespace):
    """Load the ``--data`` file via :mod:`pharmaml.data` with task inference.

    Both ``ml train`` and ``ml compare`` accept ``--task auto`` (the
    default), which lets :func:`pharmaml.data.load_dataset` decide
    classification (2+ classes) vs regression from the target column,
    and ``--keep-categorical`` to keep string feature columns for
    one-hot encoding.
    """
    from pharmaml.data import load_dataset

    task = None if getattr(args, "task", "auto") == "auto" else args.task
    return load_dataset(
        args.data,
        target=getattr(args, "target", None),
        task=task,
        keep_categorical=getattr(args, "keep_categorical", False),
    )


def _cmd_research(args: argparse.Namespace) -> int:
    """Print diagnostics only; the user may redirect the JSON themselves."""
    import json

    from pharmaml.exceptions import DataValidationError
    from pharmaml.ml.provenance import (
        compare_manifests,
        compare_uncertainty_reports,
        environment_snapshot,
        experiment_manifest,
    )

    if args.research_command == "checkpoint":
        from pharmaml.ml.checkpoint_diagnostics import inspect_checkpoint

        result = inspect_checkpoint(args.path, inputs=args.input)
    elif args.research_command == "environment":
        result = environment_snapshot()
    elif args.research_command == "manifest":
        parameters = {}
        for item in args.parameter:
            name, sep, value = item.partition("=")
            if not sep or not name.strip() or name in parameters:
                raise DataValidationError("parameters must have unique nonempty NAME=VALUE entries")
            parameters[name] = value
        result = experiment_manifest(args.data, parameters=parameters, split_strategy=args.split_strategy)
    else:
        with Path(args.first).open(encoding="utf-8") as handle:
            first = json.load(handle)
        with Path(args.second).open(encoding="utf-8") as handle:
            second = json.load(handle)
        if args.research_command == "compare-training":
            from pharmaml.ml.training_provenance import compare_training_records

            result = compare_training_records(first, second)
        elif args.research_command == "compare-uncertainty":
            result = compare_uncertainty_reports(first, second)
        else:
            result = compare_manifests(first, second)
    print(json.dumps(result, indent=2, allow_nan=False))
    if (args.research_command == "checkpoint"
            and (not result["valid_envelope"] or result["input_status"].startswith("changed")
                 or result["implementation_status"].startswith("changed"))):
        return 1
    return 0


def _cmd_ml_nested_ridge(args: argparse.Namespace) -> int:
    import json

    from pharmaml.ml.nested_classification import nested_logistic_from_file
    from pharmaml.ml.validation_workbench import nested_ridge_from_file

    evaluate = nested_logistic_from_file if args.ml_command == "nested-logistic" else nested_ridge_from_file
    result = evaluate(args.data, features=args.features, target=args.target,
                                    group=args.group, outer_folds=args.outer_folds,
                                    inner_folds=args.inner_folds, seed=args.seed)
    print(json.dumps(result, indent=2, allow_nan=False))
    return 0


def _cmd_ml_calibrate_binary(args: argparse.Namespace) -> int:
    import json

    from pharmaml.ml.probability_calibration import binary_probability_calibration_from_files

    report = binary_probability_calibration_from_files(
        args.train, args.calibration, args.test, features=args.features, target=args.target,
        key=args.key, positive_label=args.positive_label,
    )
    print(json.dumps(report, indent=2, allow_nan=False))
    return 0


def _cmd_ml_conformal_report(args: argparse.Namespace) -> int:
    """Evaluate a fixed model on independently supplied calibration and test files."""
    import json

    from pharmaml.ml.uncertainty_workbench import (
        classification_uncertainty_from_files,
        regression_uncertainty_from_files,
    )

    evaluate = (classification_uncertainty_from_files if args.ml_command == "conformal-classification"
                else regression_uncertainty_from_files)
    report = evaluate(
        args.train, args.calibration, args.test, features=args.features, target=args.target,
        key=args.key, group=args.group, alpha=args.alpha, diagnostics=args.diagnostics,
    )
    print(json.dumps(report, indent=2, default=str, allow_nan=False))
    return 0


def _train_figure_bundle(result, report, dataset, X_test, y_test):
    """Collect the standard figure/table set for ``ml train --plots``."""
    import pandas as pd

    from pharmaml.exceptions import DataValidationError
    from pharmaml.viz import metrics_to_dataframe, ml_plots

    figures: dict[str, Any] = {}
    tables: dict[str, Any] = {}

    if dataset.task == "classification":
        figures["confusion_matrix"] = ml_plots.plot_confusion_matrix(report)
        if hasattr(result.model, "predict_proba"):
            figures["roc_curves"] = ml_plots.plot_roc_curves(
                result.model, X_test, y_test
            )
        if dataset.class_counts:
            figures["class_distribution"] = ml_plots.plot_class_distribution(
                dataset.class_counts
            )
            tables["class_counts"] = pd.DataFrame(
                {"class": list(dataset.class_counts),
                 "count": list(dataset.class_counts.values())}
            )
    else:
        y_pred = result.model.predict(X_test)
        figures["predicted_vs_actual"] = ml_plots.plot_predicted_vs_actual(
            y_test, y_pred, metrics=report.as_dict()
        )
        figures["residuals"] = ml_plots.plot_residuals(y_test, y_pred)

    if result.cv_scores is not None:
        figures["cv_scores"] = ml_plots.plot_cv_scores(result)
    try:
        figures["feature_importance"] = ml_plots.plot_feature_importance(result.model)
    except DataValidationError:  # kernel SVM / KNN — importance plot simply skipped
        pass

    tables.setdefault(
        "held_out_metrics", metrics_to_dataframe(report)
    )
    return figures, tables


def _cmd_ml_train(args: argparse.Namespace) -> int:
    from pharmaml.config import PipelineConfig
    from pharmaml.ml.evaluation import evaluate_model
    from pharmaml.ml.persistence import save_model
    from pharmaml.ml.preprocessing import make_train_test_split
    from pharmaml.ml.training import train_model

    record_path = None
    before = None
    actual_stratification: list[bool] = []
    if args.run_record:
        from pharmaml.ml.provenance import fingerprint_file
        from pharmaml.ml.training_provenance import prepare_record_path

        record_path = prepare_record_path(args.run_record)
        before = fingerprint_file(args.data)
    dataset = _load_cli_dataset(args)
    if record_path is not None:
        from pharmaml.exceptions import DataValidationError

        after = fingerprint_file(args.data)
        if before != after:
            raise DataValidationError("training input changed while reading; retry with a stable file")
    X_train, X_test, y_train, y_test = make_train_test_split(
        dataset.X, dataset.y, test_size=args.test_size,
        on_split=actual_stratification.append if record_path is not None else None,
    )

    result = train_model(
        args.model, dataset.task, X_train, y_train, tune=not args.no_tune, cv=args.cv
    )
    report = evaluate_model(result.model, X_test, y_test, dataset.task)

    # (r13) the provenance the predict/card/drift/calibrate/decide/subgroup
    # subcommands consume: the training target column, the per-feature
    # training box, and the drift quantile sketch.
    from pharmaml.ml.drift import feature_distributions_from_frame
    from pharmaml.ml.persistence import feature_ranges_from_frame

    config = PipelineConfig()
    model_path = config.output_path(f"{result.name}_{dataset.task}.joblib")
    save_model(
        result.model,
        model_path,
        name=result.name,
        task=dataset.task,
        features=dataset.feature_names,
        best_params=result.best_params,
        metrics=report.as_dict(),
        target=dataset.target,
        feature_ranges=feature_ranges_from_frame(X_train, dataset.feature_names),
        feature_distributions=feature_distributions_from_frame(
            X_train, dataset.feature_names
        ),
    )
    print(f"dataset:  {dataset.n_samples} rows x {dataset.n_features} features")
    if dataset.class_counts:
        print(f"classes:  {dataset.class_counts}")
    print(f"task:     {dataset.task}")
    print(f"model:    {result.name}")
    print(f"best:     {result.best_params or '(defaults)'}")
    print(f"held-out: {report}")
    print(f"saved:    {model_path}")

    if args.plots or args.pdf_report:
        from pharmaml.viz import save_visual_bundle

        figures, tables = _train_figure_bundle(result, report, dataset, X_test, y_test)
        bundle_dir = Path(args.out) / "report"
        written = save_visual_bundle(
            figures,
            tables,
            metrics=report,
            out_dir=bundle_dir,
            title=f"pharmaml ml train — {result.name} ({dataset.task})",
            subtitle=str(args.data),
            pdf_report=args.pdf_report,
        )
        print(f"plots:    {bundle_dir / 'report.html'} (+{len(written) - 1} files)")
        if args.pdf_report:
            print(f"pdf:      {bundle_dir / 'report.pdf'}")
    if record_path is not None:
        from pharmaml.exceptions import DataValidationError
        from pharmaml.ml.training_provenance import make_training_record, write_new_record

        record = make_training_record(
            dataset=dataset, dataset_fingerprint=after, model_path=model_path, result=result, report=report,
            requested_model=args.model, requested_task=args.task, keep_categorical=args.keep_categorical,
            test_size=args.test_size, cv=args.cv, tune_requested=not args.no_tune,
            stratified=actual_stratification[0], X_train=X_train, X_test=X_test,
        )
        try:
            final_input = fingerprint_file(args.data)
            record["source_status_after_run"] = "match" if final_input == after else "changed"
        except DataValidationError:
            record["source_status_after_run"] = "unavailable"
        if record["source_status_after_run"] != "match":
            print("warning: training source changed or became unavailable after parsing; inspect run record",
                  file=sys.stderr)
        write_new_record(record_path, record)
        print(f"run record: {record_path}")
    return 0


def _cmd_ml_compare(args: argparse.Namespace) -> int:
    from pharmaml.ml.models import list_models
    from pharmaml.ml.training import compare_models

    dataset = _load_cli_dataset(args)
    if args.significance:
        return _compare_with_significance(args, dataset)

    leaderboard = compare_models(
        dataset.X, dataset.y, dataset.task, models=args.models, cv=args.cv
    )
    print(leaderboard.to_string(index=False))

    if args.out:
        from pharmaml.utils.io import write_table

        path = write_table(leaderboard, args.out)
        print(f"\nleaderboard -> {path}")

    if args.plot or args.pdf_report:
        from pharmaml.viz import ml_plots, save_visual_bundle

        figure = ml_plots.plot_model_comparison(leaderboard)
        written = save_visual_bundle(
            figures={"model_comparison": figure},
            tables={"leaderboard": leaderboard},
            out_dir=args.out_dir,
            title="pharmaml ml compare",
            subtitle=str(args.data),
            pdf_report=args.pdf_report,
        )
        print(f"plot:     {Path(args.out_dir) / 'report.html'} (+{len(written) - 1} files)")
        if args.pdf_report:
            print(f"pdf:      {Path(args.out_dir) / 'report.pdf'}")

    if not args.models:
        unavailable = [e["name"] for e in list_models(only_available=False) if not e["available"]]
        if unavailable:
            print(f"\n(skipped, optional deps missing: {', '.join(unavailable)})")
    return 0



#: Hypermodel registry for `ml tune`: (estimator token, task) -> builder.
def _tune_hypermodels() -> dict[tuple[str, str], Any]:
    """Lazily import the tuner hypermodels (keeps CLI import path lean).

    (100x-169) the five bespoke builders (ann / dnn / hsvr) plus a
    generated hypermodel for EVERY grid-bearing registry family --
    the "hyperparameter optimization is only available for limited
    models" report closed: the searchable space of a generated family
    IS its own ``MODEL_REGISTRY`` ``param_grid``.
    """
    from pharmaml.ml.tuner import (
        build_ann_classifier,
        build_ann_regressor,
        build_deep_classifier,
        build_deep_regressor,
        build_hsvr,
        registry_hypermodels,
    )

    merged: dict[tuple[str, str], Any] = {
        ("ann", "regression"): build_ann_regressor,
        ("ann", "classification"): build_ann_classifier,
        ("dnn", "regression"): build_deep_regressor,
        ("dnn", "classification"): build_deep_classifier,
        ("hsvr", "regression"): build_hsvr,
    }
    merged.update(registry_hypermodels())
    return merged


#: The resource slot each Hyperband-able family halves over --
#: ``max_iter`` for the sklearn ann, ``epochs`` for the torch dnn;
#: every other family declares none, so hyperband refuses up front.
_TUNE_RESOURCES: dict[str, str] = {"ann": "max_iter", "dnn": "epochs"}




def _compare_with_significance(args: argparse.Namespace, dataset) -> int:
    """The ``--significance`` branch of `ml compare`.

    Runs the richer §19 CV panel (:func:`compare_models_cv`, which keeps
    the per-fold scores), prints its leaderboard, then the paired verdict
    of every challenger against the leader — corrected across the
    challenger family so a model that looks ahead alone can be demoted.
    """
    from pharmaml.ml.comparison import model_comparison_test
    from pharmaml.ml.cv_results import compare_models_cv

    results, board = compare_models_cv(
        dataset.X, dataset.y, dataset.task, args.models, n_folds=args.cv
    )
    print(board.to_string(index=False))

    comparison = model_comparison_test(
        results,
        alpha=args.alpha,
        correction=args.correction,
        test=args.significance_test,
    )
    print()
    print(f"leader:   {comparison.leader}  ({comparison.label} {comparison.leader_mean:.4f})")
    print(
        f"{'model':<22} {'mean':>10}  {'diff':>9}  {'verdict':<8} q"
        f"   ({comparison.correction}, α {comparison.alpha:g})"
    )
    for row in comparison.rows:
        print(row.line())
    for note in comparison.notes:
        print(f"note: {note}")
    print(f"\n{comparison.summary()}")

    power_line: str | None = None
    if args.power:
        if comparison.test == "wilcoxon":
            print(
                "\nnote: the power figures assume the paired t-test; the "
                "signed-rank panel is a different curve — run 'paired_t' for a "
                "power reading"
            )
        else:
            report = comparison.power(target_power=args.target_power)
            power_line = report.line()
            print(f"\npower: {power_line}")
            if report.observed_effect is not None and not report.sufficient:
                print(
                    "       the observed effect is below the panel's detection "
                    "floor — an 'on par' verdict here is underpowered, not "
                    "evidence of equivalence"
                )

    if args.out:
        from pharmaml.utils.io import write_table

        path = write_table(board, args.out)
        print(f"\nleaderboard -> {path}")
        verdict_path = write_table(
            comparison.to_frame(), Path(args.out).with_name("verdicts.csv")
        )
        print(f"verdicts    -> {verdict_path}")

    if args.plot or args.pdf_report:
        from pharmaml.viz import ml_plots, save_visual_bundle

        figure = ml_plots.plot_model_comparison(board)
        subtitle = str(args.data)
        if power_line:
            subtitle = f"{subtitle} · {power_line}"
        written = save_visual_bundle(
            figures={"model_comparison": figure},
            tables={"leaderboard": board, "verdicts": comparison.to_frame()},
            out_dir=args.out_dir,
            title="pharmaml ml compare --significance",
            subtitle=subtitle,
            pdf_report=args.pdf_report,
        )
        print(f"plot:     {Path(args.out_dir) / 'report.html'} (+{len(written) - 1} files)")
        if args.pdf_report:
            print(f"pdf:      {Path(args.out_dir) / 'report.pdf'}")
    return 0


def _cmd_ml_check(args: argparse.Namespace) -> int:
    """`ml check` — the round-trip audit before inference.

    Prints the bundle's provenance block, then the feature-contract
    verdict; exit 1 when the audit fails (CI-friendly: run it between
    a regenerated CSV and a predict step).  ``--target`` drops the
    training-label column first, so re-checking the original training
    CSV works out of the box.
    """
    from pharmaml.ml.persistence import load_model, validate_bundle_input
    from pharmaml.utils.io import read_table

    _, metadata = load_model(args.model)
    print(f"model:    {metadata.get('name', '<unknown>')} ({metadata.get('task', '?')})")
    print(
        f"trained:  {metadata.get('trained_at', '?')} "
        f"(pharmaml {metadata.get('pharmaml_version', '?')}, "
        f"sklearn {metadata.get('sklearn_version', '?')})"
    )
    features = metadata.get("features")
    if isinstance(features, list) and features:
        preview = ", ".join(str(name) for name in features[:6])
        more = "…" if len(features) > 6 else ""
        print(f"features: {len(features)} ({preview}{more})")
    else:
        print("features: (not recorded — the count contract is checked)")

    frame = read_table(args.data)
    if args.target is not None:
        if args.target not in frame.columns:
            print(
                f"error: --target {args.target!r} is not a column of "
                f"{args.data} (columns: {', '.join(map(str, frame.columns))})",
                file=sys.stderr,
            )
            return 1
        frame = frame.drop(columns=[args.target])
    report = validate_bundle_input(args.model, frame)
    print(f"data:     {Path(args.data).name} — {len(frame):,} rows x "
          f"{len(frame.columns)} columns")
    print(report)
    if not report.ok and report.extra and args.target is None:
        print(
            "hint: if one of the extra columns is the training target, "
            "pass --target <column> to drop it before the audit"
        )
    return 0 if report.ok else 1


def _bundle_feature_frame(frame, metadata):
    """Select and order a raw table's columns to a bundle's feature contract.

    Returns ``(X, missing, extra)``.  ``missing`` columns are the bundle
    features absent from ``frame`` (a hard error at the call site);
    ``extra`` columns are present in ``frame`` but not used by the model
    (kept in the output table, never fed to the estimator).
    """
    features = metadata.get("features")
    if isinstance(features, list) and features:
        missing = [name for name in features if name not in frame.columns]
        extra = [name for name in frame.columns if name not in features]
        if missing:
            return frame, missing, extra
        return frame.loc[:, features], missing, extra
    # No recorded names (older bundle): fall back to the numeric columns,
    # which is exactly what training consumed by default.
    numeric = frame.select_dtypes(include="number")
    if numeric.shape[1] == 0:
        return numeric, list(frame.columns), []
    return numeric, [], [name for name in frame.columns if name not in numeric.columns]


def _cmd_ml_predict(args: argparse.Namespace) -> int:
    """`ml predict` — apply a saved bundle to a fresh table.

    Loads the bundle, aligns the input columns to the bundle's recorded
    feature contract (the same contract `ml check` audits), predicts, and
    writes a scored table.  ``--target`` optionally scores against a true
    label; ``--conformal`` adds split-conformal prediction intervals
    (regression) or prediction sets (classification) with a reported
    empirical coverage.
    """
    import numpy as np

    from pharmaml.ml.persistence import load_model
    from pharmaml.utils.io import read_table

    model, metadata = load_model(args.model)
    task = metadata.get("task", "regression")
    name = metadata.get("name", Path(args.model).stem)
    frame = read_table(args.data)

    truth = None
    # With --calibration-data, --target names the *calibration* label, so it
    # must not be validated against (or dropped from) the query table here.
    if args.calibration_data is None and args.target is not None:
        if args.target not in frame.columns:
            print(
                f"error: --target {args.target!r} is not a column of "
                f"{args.data} (columns: {', '.join(map(str, frame.columns))})",
                file=sys.stderr,
            )
            return 1
        truth = frame[args.target].to_numpy()
        frame = frame.drop(columns=[args.target])
    else:
        recorded = metadata.get("target")
        if recorded and recorded in frame.columns:
            frame = frame.drop(columns=[recorded])
            print(f"dropped:  {recorded!r} (the recorded training target)")

    X, missing, extra = _bundle_feature_frame(frame, metadata)
    if missing:
        print(
            f"error: the bundle needs feature(s) missing from {args.data}: "
            f"{', '.join(map(str, missing))}",
            file=sys.stderr,
        )
        return 1

    if args.conformal is None:
        predictions = np.asarray(model.predict(X))
        out = frame.copy()
        out["prediction"] = predictions
        if truth is not None:
            print(f"model:    {name} ({task})")
            print(f"rows:     {len(frame):,} x {X.shape[1]} feature(s)")
            _print_predict_metrics(model, X, truth, task)
        else:
            print(f"model:    {name} ({task})")
            print(f"rows:     {len(frame):,} x {X.shape[1]} feature(s)")
        _annotate_domain(out, metadata, frame, args)
        _annotate_drift(metadata, frame, args)
        if extra:
            print(f"note:     {len(extra)} input column(s) not used by the "
                  f"model kept in the output: {', '.join(map(str, extra[:6]))}"
                  + ("…" if len(extra) > 6 else ""))
        return _write_predictions(out, args)

    return _predict_with_conformal(args, model, metadata, X, frame, truth)


def _annotate_domain(out, metadata, frame, args) -> None:
    """Add an ``in_domain`` column and print the applicability verdict.

    Uses the box the bundle recorded at train time (``feature_ranges``);
    bundles saved before that get no column and no message, so the
    absence of a check is never mistaken for a passing one.
    """
    if getattr(args, "no_domain_check", False):
        return
    from pharmaml.ml.applicability import check_domain_box

    report = check_domain_box(metadata, frame)
    if report is None:
        return
    out["in_domain"] = report.in_domain
    print(f"{report}")


def _annotate_drift(metadata, frame, args) -> None:
    """Print the batch-level distribution-shift verdict, if recorded.

    The per-row ``in_domain`` flag says whether each compound sits inside
    the training box; this says whether the *batch* as a whole has drifted
    from the training distribution.  Uses the quantile sketch the bundle
    recorded (``feature_distributions``); bundles saved before that get no
    message, so the absence of a check is never mistaken for a passing one.
    """
    if getattr(args, "no_drift_check", False):
        return
    from pharmaml.ml.drift import drift_from_metadata

    report = drift_from_metadata(metadata, frame)
    if report is None:
        return
    print(f"{report}")


def _print_predict_metrics(model, X, truth, task) -> None:
    """Print held-out metrics for `--target` rows (best-effort)."""
    from pharmaml.ml.evaluation import evaluate_model

    try:
        report = evaluate_model(model, X, truth, task)
    except Exception as exc:  # noqa: BLE001 — scoring is a bonus, not the task
        print(f"metrics:  (skipped — {exc})")
        return
    print(f"metrics:  {report}")


def _write_predictions(out, args) -> int:
    """Write the scored table and return the exit code."""
    from pharmaml.utils.io import write_table

    if args.out:
        path = args.out
    else:
        source = Path(args.data)
        path = str(source.with_name(f"{source.stem}_predictions.csv"))
    written = write_table(out, path)
    print(f"scored:   {written}")
    return 0


def _predict_with_conformal(args, model, metadata, X, frame, truth) -> int:
    """The ``--conformal ALPHA`` branch of `ml predict`."""
    import numpy as np

    from pharmaml.ml.conformal import ConformalClassifier, ConformalRegressor
    from pharmaml.utils.io import read_table

    alpha = float(args.conformal)
    task = metadata.get("task", "regression")
    held_out_truth = None

    if args.calibration_data:
        cal_frame = read_table(args.calibration_data)
        # With --calibration-data, --target names the label in the
        # *calibration* table (per the parser help) — not the query's.
        if args.target is None or args.target not in cal_frame.columns:
            print(
                "error: --calibration-data needs the true label; pass "
                "--target naming the calibration table's label column",
                file=sys.stderr,
            )
            return 1
        y_cal = cal_frame[args.target].to_numpy()
        X_cal, cal_missing, _ = _bundle_feature_frame(cal_frame, metadata)
        if cal_missing:
            print(
                f"error: the bundle needs feature(s) missing from "
                f"{args.calibration_data}: {', '.join(map(str, cal_missing))}",
                file=sys.stderr,
            )
            return 1
        X_query = X
        if truth is not None:
            held_out_truth = truth
    else:
        if truth is None:
            print(
                "error: --conformal needs labelled rows to calibrate on — "
                "pass --target (naming the label column of --data) or "
                "--calibration-data",
                file=sys.stderr,
            )
            return 1
        from sklearn.model_selection import train_test_split

        # Keep the DataFrame (not a bare array) so a fitted sklearn
        # Pipeline sees the same feature names it was trained with.
        X_cal, X_query, y_cal, y_query = train_test_split(
            X, np.asarray(truth), test_size=0.5, random_state=args.seed
        )
        held_out_truth = y_query

    if task == "classification":
        classifier = ConformalClassifier(model, alpha=alpha).calibrate(X_cal, y_cal)
        sets = classifier.predict_set(X_query)
        coverage = (
            classifier.coverage(X_query, held_out_truth)
            if held_out_truth is not None else None
        )
        out = frame.loc[X_query.index].copy()
        out["prediction_set"] = [", ".join(map(str, s)) for s in sets]
        out["set_size"] = [len(s) for s in sets]
        width_note = f"mean set size: {np.mean([len(s) for s in sets]):.2f}"
    else:
        regressor = ConformalRegressor(model, alpha=alpha).calibrate(X_cal, y_cal)
        lower, upper = regressor.predict_interval(X_query)
        out = frame.loc[X_query.index].copy()
        out["prediction"] = np.asarray(model.predict(X_query))
        out["lower"] = lower
        out["upper"] = upper
        coverage = (
            regressor.coverage(X_query, held_out_truth)
            if held_out_truth is not None else None
        )
        width_note = f"mean width:   {np.mean(upper - lower):.3f}"

    print(f"model:    {metadata.get('name', Path(args.model).stem)} ({task})")
    print(f"conformal: alpha={alpha:.2f} (target coverage {1 - alpha:.0%})")
    if coverage is not None:
        print(f"coverage: {coverage:.1%} empirical on the held-out half")
    elif args.calibration_data:
        print("coverage: (not measured — the query is scored against a "
              "separate calibration table)")
    else:
        print("coverage: (not measured — the query carries no true labels; "
              "pass --target to check the guarantee)")
    print(f"{width_note}")
    if args.calibration_data:
        print(f"scored:   {len(out):,} row(s) "
              f"(calibrated on {len(y_cal):,} separate row(s))")
    else:
        print(f"scored:   {len(out):,} row(s) "
              f"(the calibration half is withheld from the output)")
    _annotate_domain(out, metadata, frame.loc[X_query.index], args)
    _annotate_drift(metadata, frame.loc[X_query.index], args)
    return _write_predictions(out, args)


def _cmd_ml_card(args: argparse.Namespace) -> int:
    """`ml card` — render a model card for a saved bundle."""
    from pharmaml.ml.model_card import write_model_card
    from pharmaml.ml.persistence import load_model
    from pharmaml.utils.io import read_table

    training_frame = None
    if args.train_data:
        frame = read_table(args.train_data)
        # Never let the label column leak into the applicability-domain box:
        # prefer the explicit --target, else the target the bundle recorded.
        _, metadata = load_model(args.model)
        target = args.target or metadata.get("target")
        if target is not None and target in frame.columns:
            frame = frame.drop(columns=[target])
        training_frame = frame

    out = args.out or str(Path(args.model).with_name(f"{Path(args.model).stem}_card.md"))
    written = write_model_card(args.model, out, training_frame=training_frame)
    print(f"card:     {written}")
    if training_frame is None:
        print("note:     pass --train-data to record the applicability-domain box")
    return 0


def _cmd_ml_drift(args: argparse.Namespace) -> int:
    """`ml drift` — distribution shift between a new batch and the training data.

    Two reference sources, mirroring `ml check`/`ml predict`:
    ``--model`` uses the per-feature quantile sketch the bundle recorded
    at train time (PSI only, no training frame needed); ``--train-data``
    compares against the raw training table (PSI + two-sample KS).  The
    exit code is 0 whether or not a shift is found — drift is a warning
    to act on, not an audit failure.
    """
    from pharmaml.ml.drift import detect_drift, drift_from_metadata
    from pharmaml.ml.persistence import load_model
    from pharmaml.utils.io import read_table

    if bool(args.model) == bool(args.train_data):
        print(
            "error: pass exactly one of --model (the bundle's sketch) or "
            "--train-data (the raw training table)",
            file=sys.stderr,
        )
        return 1

    frame = read_table(args.data)

    def _drop_target(table, target):
        if target is not None and target in table.columns:
            return table.drop(columns=[target]), str(target)
        return table, None

    if args.model:
        _, metadata = load_model(args.model)
        target = args.target or metadata.get("target")
        frame, dropped = _drop_target(frame, target)
        report = drift_from_metadata(
            metadata, frame, warn_psi=args.warn_psi, shift_psi=args.shift_psi
        )
        if report is None:
            print(
                "error: this bundle carries no distribution sketch — retrain "
                "with this version, or pass --train-data for the raw comparison",
                file=sys.stderr,
            )
            return 1
        label = f"bundle {metadata.get('name', Path(args.model).stem)}"
    else:
        reference = read_table(args.train_data)
        reference, _ = _drop_target(reference, args.target)
        frame, dropped = _drop_target(frame, args.target)
        report = detect_drift(
            reference,
            frame,
            bins=args.bins,
            warn_psi=args.warn_psi,
            shift_psi=args.shift_psi,
        )
        label = Path(args.train_data).name

    print(f"model:    {label}")
    print(f"batch:    {Path(args.data).name} — {report.n_rows:,} row(s)")
    if dropped:
        print(f"dropped:  '{dropped}' before comparing")
    print(f"{report}")

    if args.out:
        from pharmaml.utils.io import write_table

        written = write_table(report.to_frame(), args.out)
        print(f"table:    {written}")
    return 0


def _cmd_ml_calibrate(args: argparse.Namespace) -> int:
    """`ml calibrate` — measure (and optionally fix) probability calibration.

    Two flows, mirroring `ml drift`:

    * ``--model`` loads a bundle, predicts on ``--data`` (labelled) and
      reports Brier / ECE / MCE; with ``--out-model`` it fits a
      recalibration map (isotonic or Platt) on ``--calibration-data``
      (or ``--data``) and saves the wrapped estimator.
    * no ``--model`` trains a fresh classifier on ``--data`` and measures
      its calibration on a held-out split — the quick "is this family
      honest out of the box?" probe.

    Binary targets only (calibration is defined per class); the exit code
    is 0 whether or not the model is miscalibrated — this is a diagnostic.
    """
    from pharmaml.ml.calibration import calibration_report, recalibrate
    from pharmaml.ml.persistence import load_model, save_model
    from pharmaml.utils.io import read_table

    plot_model = plot_X = plot_y = None
    if args.model:
        model, metadata = load_model(args.model)
        if str(metadata.get("task", "regression")) != "classification":
            print(
                "error: calibration needs a classification bundle (this one "
                f"is {metadata.get('task', 'regression')!r})",
                file=sys.stderr,
            )
            return 1
        frame = read_table(args.data)
        target = args.target or metadata.get("target")
        if target is None or target not in frame.columns:
            print(
                f"error: the label column {target!r} is not in {args.data} — "
                "pass --target",
                file=sys.stderr,
            )
            return 1
        y_true = frame[target].to_numpy()
        features = metadata.get("features")
        X = frame[list(features)] if features else frame.select_dtypes("number")
        report = calibration_report(model, X, y_true, n_bins=args.bins)
        plot_model, plot_X, plot_y = model, X, y_true
        print(f"model:    {metadata.get('name', Path(args.model).stem)} (classification)")
        print(f"data:     {Path(args.data).name} — {report.n_samples:,} row(s)")
        print(f"{report}")

        if args.out_model:
            cal_frame = read_table(args.calibration_data) if args.calibration_data else frame
            if target not in cal_frame.columns:
                print(
                    f"error: --calibration-data has no {target!r} column",
                    file=sys.stderr,
                )
                return 1
            y_cal = cal_frame[target].to_numpy()
            X_cal = cal_frame[list(features)] if features else cal_frame.select_dtypes("number")
            calibrated = recalibrate(model, X_cal, y_cal, method=args.method)
            out = Path(args.out_model)
            save_model(
                calibrated, out,
                name=str(metadata.get("name", Path(args.model).stem)) + "_calibrated",
                task="classification",
                features=features,
                target=target,
                metrics={"calibration_method": args.method},
            )
            print(f"recal:    {args.method} map fitted on "
                  f"{len(cal_frame):,} row(s) -> {out}")
    else:
        if not args.data:
            print("error: pass --model or --data", file=sys.stderr)
            return 1
        dataset = _load_cli_dataset(args)
        if dataset.task != "classification":
            print(
                "error: calibration needs a classification target; "
                f"{args.data} was read as {dataset.task!r}",
                file=sys.stderr,
            )
            return 1
        from pharmaml.ml.preprocessing import make_train_test_split

        x_train, x_test, y_train, y_test = make_train_test_split(dataset.X, dataset.y)
        from pharmaml.ml.training import train_model

        trained = train_model(args.estimator, "classification", x_train, y_train,
                              tune=False, cv=2)
        report = calibration_report(trained.model, x_test, y_test, n_bins=args.bins)
        plot_model, plot_X, plot_y = trained.model, x_test, y_test
        print(f"model:    {args.estimator} (trained on the 80% split)")
        print(f"data:     {Path(args.data).name} — {report.n_samples:,} held-out row(s)")
        print(f"{report}")
        if args.out_model:
            # Fit the map on the held-out split: those are the only rows the
            # base model did not train on, so its predictions there are the
            # out-of-sample ones a calibration map must learn from.
            calibrated = recalibrate(
                trained.model, x_test, y_test, method=args.method
            )
            out = Path(args.out_model)
            save_model(
                calibrated, out,
                name=f"{args.estimator}_calibrated",
                task="classification",
                features=dataset.feature_names,
                target=dataset.target,
                metrics={"calibration_method": args.method},
            )
            print(f"recal:    {args.method} map fitted on the held-out split -> {out}")

    if args.out:
        from pharmaml.utils.io import write_table

        written = write_table(report.to_frame(), args.out)
        print(f"table:    {written}")
    if args.plot and plot_model is not None:
        from pharmaml.viz import close_figure, save_figure
        from pharmaml.viz.ml_plots import plot_calibration_curve

        figure = plot_calibration_curve(plot_model, plot_X, plot_y, n_bins=args.bins)
        written = save_figure(figure, args.plot)
        close_figure(figure)
        print(f"figure:   {written} (reliability diagram)")
    return 0


def _cmd_ml_decide(args: argparse.Namespace) -> int:
    """`ml decide` — decision-curve analysis: is acting on the model worth it?

    Loads a classification bundle, scores a labelled table, and reports the
    net benefit (net true positives per subject) against the "treat all"
    and "treat none" defaults — at one threshold, an explicit grid, or a
    swept grid.  The honest verdict is which threshold range, if any, the
    model's curve clears "treat all"; when it never does, the command says
    so.  `--criterion` adds the held-out optimal threshold.  Exit code 0
    either way — this is a diagnostic, like `ml drift` / `ml calibrate`.
    """
    import numpy as np

    from pharmaml.ml.decision import decision_curve_from_scores, optimal_threshold
    from pharmaml.ml.persistence import load_model
    from pharmaml.utils.io import read_table

    model, metadata = load_model(args.model)
    if str(metadata.get("task", "regression")) != "classification":
        print(
            "error: decision-curve analysis needs a classification bundle "
            f"(this one is {metadata.get('task', 'regression')!r})",
            file=sys.stderr,
        )
        return 1
    if not hasattr(model, "predict_proba"):
        print(
            "error: the bundle's model exposes no predict_proba — decision "
            "analysis needs calibrated probabilities",
            file=sys.stderr,
        )
        return 1

    frame = read_table(args.data)
    target = args.target or metadata.get("target")
    if target is None or target not in frame.columns:
        print(
            f"error: the label column {target!r} is not in {args.data} — "
            "pass --target",
            file=sys.stderr,
        )
        return 1
    features = metadata.get("features")
    X = frame[list(features)] if features else frame.select_dtypes("number")
    proba = np.asarray(model.predict_proba(X))
    if proba.ndim != 2 or proba.shape[1] != 2:
        print(
            "error: decision-curve analysis is binary; the model's "
            "predict_proba is not 2-column",
            file=sys.stderr,
        )
        return 1
    y_true = frame[target].to_numpy()
    classes = getattr(model, "classes_", None)
    positive = classes[1] if classes is not None and len(classes) == 2 else np.unique(y_true)[-1]
    y_binary = (y_true == positive).astype(int)
    scores = proba[:, 1]

    if args.threshold is not None and args.thresholds is not None:
        print("error: pass --threshold or --thresholds, not both", file=sys.stderr)
        return 1
    if args.threshold is not None:
        thresholds = [args.threshold]
    elif args.thresholds is not None:
        try:
            thresholds = [float(t) for t in args.thresholds.split(",") if t.strip()]
        except ValueError:
            print("error: --thresholds must be comma-separated numbers", file=sys.stderr)
            return 1
    else:
        thresholds = None

    curve = decision_curve_from_scores(
        y_binary, scores, thresholds=thresholds, n_points=args.points,
        cost_ratio=args.cost_ratio,
    )
    label = metadata.get("name", Path(args.model).stem)
    print(f"model:    {label} (classification)")
    print(f"data:     {Path(args.data).name} — {curve.n_samples:,} row(s)")
    print(f"{curve}")

    if args.criterion is not None:
        chosen = optimal_threshold(
            y_binary, scores, criterion=args.criterion, cost_ratio=args.cost_ratio
        )
        nb = curve.net_benefit_at(chosen)
        print(
            f"optimal:  {args.criterion} threshold {chosen:.4f} "
            f"(net benefit {nb:+.4f} at the nearest grid point)"
        )

    if args.out:
        from pharmaml.utils.io import write_table

        written = write_table(curve.to_frame(), args.out)
        print(f"table:    {written}")
    if args.plot:
        from pharmaml.viz import close_figure, save_figure
        from pharmaml.viz.ml_plots import plot_decision_curve

        figure = plot_decision_curve(
            curve, title=f"Decision curve — {label}"
        )
        written = save_figure(figure, args.plot)
        close_figure(figure)
        print(f"figure:   {written} (decision curve)")
    return 0




def _report_uniform(report, metric: str) -> None:
    """Note when every subgroup scored alike — so "no worst group" is explicit."""
    values = [
        group.metrics[metric]
        for group in report.subgroups
        if group.sufficient and group.metrics.get(metric) is not None
    ]
    if len(values) >= 2 and max(values) - min(values) < 1e-12:
        print(f"note:     every sufficient subgroup scored {metric}={values[0]:.4f} "
              "(no dispersion to report)")


#: Hypermodel registry for `ml tune`: (estimator token, task) -> builder.
def _cmd_ml_subgroup(args: argparse.Namespace) -> int:
    """`ml subgroup` — stratified performance: which groups does the model fail?

    Loads a bundle, scores a labelled table, and reports the headline
    metrics per value of ``--by`` alongside the overall row, so a subgroup
    that underperforms the aggregate is read off, not assumed.  ``--metric``
    names the worst group for that metric; ``--plot`` draws the bar chart.
    Exit code 0 either way — this is a diagnostic, like `ml drift`.
    """
    from pharmaml.exceptions import DataValidationError
    from pharmaml.ml.persistence import load_model
    from pharmaml.ml.subgroups import subgroup_report
    from pharmaml.utils.io import read_table

    model, metadata = load_model(args.model)
    task = str(metadata.get("task", "regression"))
    frame = read_table(args.data)
    target = args.target or metadata.get("target")
    if target is None or target not in frame.columns:
        print(
            f"error: the label column {target!r} is not in {args.data} — "
            "pass --target",
            file=sys.stderr,
        )
        return 1
    if args.by not in frame.columns:
        print(
            f"error: --by {args.by!r} is not a column of {args.data} "
            f"(columns: {', '.join(map(str, frame.columns))})",
            file=sys.stderr,
        )
        return 1

    features = metadata.get("features")
    X = frame[list(features)] if features else frame.select_dtypes("number")
    y_true = frame[target].to_numpy()
    groups = frame[args.by].to_numpy()
    report = subgroup_report(
        model, X, y_true, groups,
        task=task, min_group_size=args.min_group_size, column=args.by,
    )
    label = metadata.get("name", Path(args.model).stem)
    print(f"model:    {label} ({task})")
    print(f"data:     {Path(args.data).name} — {report.overall.get('n_samples'):,} row(s)")
    print(f"{report}")

    default_metric = "accuracy" if task == "classification" else "rmse"
    metric = args.metric or default_metric
    try:
        worst = report.worst_group(metric)
    except DataValidationError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    flag = "" if worst.sufficient else " (insufficient — n below --min-group-size)"
    print(f"worst:    {worst.value!r} by {metric} "
          f"({worst.metrics.get(metric):.4f}, n={worst.n}){flag}")
    _report_uniform(report, metric)

    if args.scan:
        from pharmaml.ml.subgroups import subgroup_gap_scan

        gaps = subgroup_gap_scan(
            model, X, y_true, groups,
            task=task, metric=metric, min_group_size=args.min_group_size,
            correction=args.correction,
        )
        print(f"scan:     {len(gaps)} subgroup(s), {args.correction} correction")
        for gap in gaps:
            print(f"  {gap}")
        survivors = [gap.value for gap in gaps if gap.fdr_significant]
        if survivors:
            print(f"  significant after correction: {', '.join(survivors)}")
        else:
            print("  no subgroup is significant after correction")

    if args.out:
        from pharmaml.utils.io import write_table

        written = write_table(report.to_frame(), args.out)
        print(f"table:    {written}")
    if args.plot:
        from pharmaml.viz import close_figure, save_figure
        from pharmaml.viz.ml_plots import plot_subgroup_performance

        figure = plot_subgroup_performance(report, metric, title=f"{metric} by {args.by}")
        written = save_figure(figure, args.plot)
        close_figure(figure)
        print(f"figure:   {written} (subgroup bars)")
    return 0
def _cmd_ml_tune(args: argparse.Namespace) -> int:
    """`ml tune` — keras-tuner-style hyperparameter search.

    Runs RandomSearch or Hyperband over the chosen hypermodel family,
    prints the leaderboard + best configuration, optionally writes the
    trials table (``--out``) and saves the refit best estimator as a
    ``ml check``-compatible bundle (``--save-best``).
    """
    from pharmaml.ml.persistence import save_model
    from pharmaml.ml.tuner import Hyperband, RandomSearch, TPESearch

    dataset = _load_cli_dataset(args)
    tune_task = dataset.task
    if args.task == "auto" and tune_task == "classification":
        # The loader's class-count heuristic calls small numeric targets
        # classification; a NON-INTEGER float target with > 10 distinct
        # values is a measurement column (pIC50-style), so the tuner
        # should search the regression hypermodel and score r2. Integer-
        # coded labels keep the loader's classification verdict.
        import numpy as np

        y_arr = np.asarray(dataset.y)
        if (
            np.issubdtype(y_arr.dtype, np.floating)
            and not bool(np.equal(np.mod(y_arr, 1), 0).all())
            and np.unique(y_arr).size > 10
        ):
            tune_task = "regression"
    hypermodels = _tune_hypermodels()
    tokens = sorted({key[0] for key in hypermodels})
    if args.estimator not in tokens:
        print(
            f"error: estimator {args.estimator!r} has no hypermodel (valid: "
            f"{', '.join(tokens)})",
            file=sys.stderr,
        )
        return 1
    key = (args.estimator, tune_task)
    hypermodel = hypermodels.get(key)
    if hypermodel is None:
        # (100x-169) the honest, general wording: which task the
        # family actually supports (hsvr is regression-only; a
        # classification-only family names classification).
        other = "classification" if tune_task == "regression" else "regression"
        print(
            f"error: estimator {args.estimator!r} has no hypermodel for task "
            f"{tune_task!r} (the family supports {other!r} only)",
            file=sys.stderr,
        )
        return 1

    objective = args.objective
    if objective == "auto":
        objective = "r2" if tune_task == "regression" else "accuracy"

    if args.searcher == "random":
        tuner: Any = RandomSearch(
            hypermodel,
            objective=objective,
            max_trials=args.max_trials,
            cv=args.cv,
            task=tune_task,
            seed=args.seed,
        )
    elif args.searcher == "tpe":
        # No pruner on the CLI this round — the playground GUI owns
        # the pruner choice (Task 6 wires it into the Tune card).
        tuner = TPESearch(
            hypermodel,
            objective=objective,
            max_trials=args.max_trials,
            cv=args.cv,
            task=tune_task,
            seed=args.seed,
        )
    else:
        # (100x-169) hyperband halves a DECLARED resource budget --
        # only ann (max_iter) and dnn (epochs) carry one; every other
        # family is refused up front instead of raising from inside
        # the first bracket.
        resource = _TUNE_RESOURCES.get(args.estimator)
        if resource is None:
            print(
                f"error: estimator {args.estimator!r} has no resource slot "
                "for hyperband to halve (ann: max_iter, dnn: epochs) -- use "
                "--searcher random or tpe instead",
                file=sys.stderr,
            )
            return 1
        tuner = Hyperband(
            hypermodel,
            objective=objective,
            resource=resource,
            max_resource=args.max_resource,
            min_resource=args.min_resource,
            eta=args.eta,
            cv=args.cv,
            task=tune_task,
            seed=args.seed,
        )

    results = tuner.search(dataset.X, dataset.y)
    print(f"dataset:  {dataset.n_samples} rows x {dataset.n_features} features")
    print(f"task:     {tune_task}")
    print(f"tuner:    {args.searcher} over {args.estimator} (objective={objective})")
    print(results.summary())
    print(f"best:     {results.best_params}")
    print(
        f"score:    {results.best_score:.4f} "
        f"+/- {results.best_trial.score_std:.4f} (cv={args.cv})"
    )

    if args.out:
        from pharmaml.utils.io import write_table

        path = write_table(results.trials_frame(), args.out)
        print(f"trials:   {path}")
    if args.save_best:
        model_path = Path(args.save_best)
        save_model(
            results.best_estimator,
            model_path,
            name=f"{args.estimator}_tuned",
            task=tune_task,
            features=dataset.feature_names,
            best_params=results.best_params,
            metrics={
                "objective": objective,
                "cv_score": results.best_score,
                "cv_std": results.best_trial.score_std,
            },
        )
        print(f"saved:    {model_path}")
    return 0


def _cmd_ml_ad(args: argparse.Namespace) -> int:
    """Applicability-domain analysis — the uploaded workflow as a command."""
    from pharmaml.ml import applicability_domain
    from pharmaml.ml.persistence import load_model
    from pharmaml.ml.preprocessing import make_train_test_split
    from pharmaml.ml.training import train_model

    if bool(args.data) == bool(args.bundle):
        print(
            "error: give exactly one of --data (train + judge the held-out "
            "rows) or --bundle (with --train-data/--test-data, the "
            "upload's flow)",
            file=sys.stderr,
        )
        return 1

    names: list[str] | None = None
    if args.bundle:
        if not args.train_data or not args.test_data:
            print(
                "error: --bundle needs --train-data and --test-data (the "
                "original tables the bundle was trained on / the query "
                "compounds)",
                file=sys.stderr,
            )
            return 1
        model, metadata = load_model(Path(args.bundle))
        from pharmaml.data import load_dataset
        from pharmaml.utils.io import read_table

        train = load_dataset(args.train_data, target=args.target)
        target = train.target
        features = metadata.get("features")
        if features:
            missing = [c for c in features if c not in train.X.columns]
            if missing:
                print(
                    f"error: --train-data is missing feature column(s): "
                    f"{', '.join(missing)}",
                    file=sys.stderr,
                )
                return 1
            x_train = train.X[list(features)]
        else:
            x_train = train.X
        y_train = train.y
        # the query table needs no target — only the feature columns
        test_frame = read_table(args.test_data)
        if features:
            missing = [c for c in features if c not in test_frame.columns]
            if missing:
                print(
                    f"error: --test-data is missing feature column(s): "
                    f"{', '.join(missing)}",
                    file=sys.stderr,
                )
                return 1
            x_test = test_frame[list(features)]
        else:
            x_test = test_frame.select_dtypes("number")
        # the name column: the query table's SMILES (the upload's
        # test_df.iloc[:, 0]) when it carries one
        smiles = next(
            (c for c in test_frame.columns if str(c).upper() == "SMILES"), None)
        if smiles is not None:
            names = test_frame[smiles].astype(str).tolist()
        label = str(metadata.get("name", Path(args.bundle).stem))
        task = str(metadata.get("task", "regression"))
        head = [
            ("bundle", str(args.bundle)),
            ("model", label),
            ("task", task),
            ("train", f"{len(x_train)} rows x {x_train.shape[1]} features"),
            ("query", f"{len(x_test)} rows"),
        ]
    else:
        dataset = _load_cli_dataset(args)
        x_train, x_test, y_train, _y_test = make_train_test_split(dataset.X, dataset.y)
        trained = train_model(
            args.model, dataset.task, x_train, y_train, tune=False, cv=2
        )
        model = trained.model
        target = dataset.target
        task = dataset.task
        smiles = next(
            (c for c in dataset.frame.columns if str(c).upper() == "SMILES"), None)
        if smiles is not None:
            names = dataset.frame.loc[x_test.index, smiles].astype(str).tolist()
        label = f"{args.model} (trained on the 80% split)"
        head = [
            ("dataset", f"{dataset.n_samples} rows x {dataset.n_features} features"),
            ("model", label),
            ("task", task),
            ("query", f"{len(x_test)} held-out rows"),
        ]

    result = applicability_domain(
        model, x_train, y_train, x_test,
        k=args.k, percentile=args.percentile,
        n_models=args.n_models, uncertainty=not args.no_uncertainty,
    )
    for key, value in head:
        print(f"{key + ':':9} {value}")
    print(
        f"domain:   k={result.k} distance threshold "
        f"{result.distance_threshold:.4g} (p{args.percentile:g})"
    )
    inside = int(result.inside_ad.sum())
    print(f"inside:   {inside}/{result.inside_ad.size} query compounds inside the domain")
    if result.reliable is not None:
        print(
            f"ensemble: {result.n_models} bootstrap members in "
            f"{result.fit_seconds:.1f} s ({result.uncertainty_kind})"
        )
        print(
            f"sigma:    uncertainty threshold {result.uncertainty_threshold:.4g}"
        )
        print(
            f"reliable: {int(result.reliable.sum())}/{result.reliable.size} "
            "compounds (inside AD & low uncertainty)"
        )
    else:
        print("ensemble: skipped (--no-uncertainty: distance-only verdict)")

    if args.out:
        from pharmaml.viz import export_table

        table = result.to_frame(names=names)
        written = export_table(table, args.out)
        print(f"table:    {written}")
    if args.plot:
        from pharmaml.viz import plot_applicability_domain, save_figure

        figure = plot_applicability_domain(
            result,
            y_label=f"predicted {target}" if task == "regression"
            else "predicted P(positive)",
            title=f"Applicability domain — {label}",
        )
        out = Path("ad_applicability_domain.png")
        save_figure(figure, out)
        print(f"figure:   {out}")
    return 0


