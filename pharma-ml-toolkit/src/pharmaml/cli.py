"""Command-line interface — the scaffolding entry point of PharmaML.

Replaces the legacy workflow of "open a per-algorithm .py file, edit
the hardcoded CSV filename at the bottom, run it".  One command covers
training, comparison, splitting, conversion, PK analysis and docking
scans::

    pharmaml ml train    --data qsar.csv --target Target --model rf --plots
    pharmaml ml train    --data qsar.csv --pdf-report           # bundle + report.pdf
    pharmaml ml train    --data qsar.csv --task auto        # infer classification/regression
    pharmaml ml train    --data qsar.csv --keep-categorical  # one-hot string features
    pharmaml ml compare  --data qsar.csv --target Target --task classification --plot
    pharmaml ml compare  --data qsar.csv --pdf-report         # leaderboard + report.pdf
    pharmaml ml check   --model artifacts/x.joblib --data new.csv  # round-trip audit
    pharmaml data inspect --data qsar.csv                  # audit your own file
    pharmaml data split  --data qsar.csv --test-size 0.2 --val-size 0.1
    pharmaml data audit-splits --partition train=train.csv --partition test=test.csv --key compound_id
    pharmaml data convert --data ligands.csv --to sdf      # .smi/.csv/.sdf round-trip
    pharmaml chem pic50  --data activity.xlsx --column "IC50 (nM)"
    pharmaml pharma pk   --data profile.csv --time time_h --conc conc_ng_ml
    pharmaml docking prep-ligands --ligands ligands.csv --out ligand_folders/
    pharmaml docking prep-protein --protein protein.pdb --out r.pdbqt
    pharmaml docking scan --directory docking_run/
    pharmaml docking dpf --ligand ligand_folders/1/l.pdbqt --ga-runs 50
    pharmaml docking collect --dir docking_run/ --pattern '^\\d+\\.pdbqt$'
    pharmaml docking torsion --dir ligand_folders/
    pharmaml docking gpf-scan --dir docking_run/
    pharmaml docking vina-scan --dir vina_results/
    pharmaml docking rescore --data summary.csv --columns best_lowest_energy,cluster_size
    pharmaml biology response-audit --data screen.csv --metric LN_IC50
    pharmaml biology top-biomarkers --expression expr.csv --response resp.csv --response-column pIC50
    pharmaml generative run --recipe qed --method ga --iterations 20 --seed 42
    pharmaml generative run --recipe similar --seeds examples/data/seed_molecules.csv
    pharmaml generative run --method ga --recipe novel --scaffold --seed 42
    pharmaml generative run --method ga --recipe qed --scaffold-hop --seed 42
    pharmaml generative run --method ga --adaptive-operators --plot operators.png
    pharmaml generative run --method rl --recipe qed --plot drift.png
    pharmaml generative run --recipe druglike --pareto --pareto-plot front.png
    pharmaml generative run --recipe druglike --pareto --pareto-keep 8
    pharmaml generative corpus
    pharmaml models list

``--model`` accepts registry names and their aliases (``rf``,
``logistic``, ``xgb`` ... — see ``pharmaml.ml.MODEL_ALIASES``).
"""

from __future__ import annotations

import argparse
import logging
import sys
from pathlib import Path

from pharmaml import __version__
from pharmaml.logger import configure_logging, get_logger

_LOG = get_logger("cli")

# the one externally-observed private name (tests/test_generative_sa_cli
# imports it from pharmaml.cli) rides the seam import as a re-export.
from pharmaml.cli_commands import (  # noqa: F401 re-export surface
    _cmd_biology_response_audit,
    _cmd_biology_top_biomarkers,
    _cmd_chem_compare,
    _cmd_chem_descriptors,
    _cmd_chem_merge,
    _cmd_chem_pic50,
    _cmd_chem_rism,
    _cmd_data_audit_splits,
    _cmd_data_convert,
    _cmd_data_inspect,
    _cmd_data_split,
    _cmd_docking_campaign,
    _cmd_docking_campaign_status,
    _cmd_docking_check,
    _cmd_docking_collect,
    _cmd_docking_dpf,
    _cmd_docking_gpf_scan,
    _cmd_docking_prep_ligands,
    _cmd_docking_prep_protein,
    _cmd_docking_rescore,
    _cmd_docking_scan,
    _cmd_docking_torsion,
    _cmd_docking_vina_scan,
    _cmd_generative_corpus,
    _cmd_generative_run,
    _cmd_ml_ad,
    _cmd_ml_calibrate,
    _cmd_ml_calibrate_binary,
    _cmd_ml_card,
    _cmd_ml_check,
    _cmd_ml_compare,
    _cmd_ml_conformal_report,
    _cmd_ml_decide,
    _cmd_ml_drift,
    _cmd_ml_nested_ridge,
    _cmd_ml_predict,
    _cmd_ml_subgroup,
    _cmd_ml_train,
    _cmd_ml_tune,
    _cmd_models,
    _cmd_pharma_approvals,
    _cmd_pharma_dose,
    _cmd_pharma_pk,
    _cmd_research,
    _generative_objective,
)


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="pharmaml",
        description="PharmaML toolkit — QSAR ML, pharma calculations, docking.",
    )
    parser.add_argument("--version", action="version", version=f"pharmaml {__version__}")
    parser.add_argument(
        "-v", "--verbose", action="store_true", help="enable debug logging"
    )
    parser.add_argument(
        "--log-file", type=Path, default=None, help="also write logs to this file"
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    # ---- models list ------------------------------------------------
    models_parser = subparsers.add_parser("models", help="model registry utilities")
    models_parser.add_argument("action", choices=["list"], help="list available models")

    # ---- data --------------------------------------------------------
    data_parser = subparsers.add_parser(
        "data", help="bring-your-own-data utilities (inspect user files)"
    )
    data_sub = data_parser.add_subparsers(dest="data_command", required=True)

    inspect = data_sub.add_parser(
        "inspect", help="audit a user CSV/Excel file before training"
    )
    inspect.add_argument("--data", required=True, help="CSV/TSV/Excel file to inspect")
    inspect.add_argument(
        "--target", default=None, help="target column (auto-detected when omitted)"
    )
    inspect.add_argument(
        "--head", type=int, default=0, metavar="N",
        help="also print the first N rows of the table",
    )

    split = data_sub.add_parser(
        "split",
        help="split a table into stratified train/val/test files "
        "(upgrades 'Split CSV file.py')",
    )
    split.add_argument("--data", required=True, help="CSV/TSV/Excel file to split")
    split.add_argument(
        "--target", default=None,
        help="column to stratify on (auto-detected when omitted)",
    )
    split.add_argument("--test-size", type=float, default=0.2, metavar="FRAC")
    split.add_argument(
        "--val-size", type=float, default=None, metavar="FRAC",
        help="also carve a validation set of this fraction",
    )
    split.add_argument(
        "--no-stratify", action="store_true",
        help="plain random split (no class balancing)",
    )
    split.add_argument("--seed", type=int, default=42)
    split.add_argument(
        "--out-dir", default=None,
        help="output directory (default: alongside --data)",
    )
    split.add_argument(
        "--prefix", default=None,
        help="output filename prefix (default: input file stem)",
    )

    audit_splits = data_sub.add_parser(
        "audit-splits", help="audit exact identifier overlap across named split files",
    )
    audit_splits.add_argument(
        "--partition", action="append", required=True, metavar="NAME=PATH",
        help="named CSV/TSV/Excel split file; repeat for at least two partitions",
    )
    audit_splits.add_argument(
        "--key", action="append", required=True, metavar="COLUMN",
        help="identifier column; repeat for a composite key",
    )
    audit_splits.add_argument(
        "--delimiter", choices=("comma", "tab", "semicolon"), default=None,
        help="delimiter for text files (default: tab for .tsv, comma otherwise)",
    )
    audit_splits.add_argument(
        "--details-json", default=None, metavar="PATH",
        help="write shared raw identifiers to a new JSON file (may contain sensitive data)",
    )

    convert = data_sub.add_parser(
        "convert",
        help="convert molecular file formats (.smi / .csv / .tsv / .xlsx / .sdf)",
    )
    convert.add_argument(
        "--data", required=True,
        help="input file: .smi, a CSV/TSV/Excel table, or .sdf",
    )
    convert.add_argument(
        "--to", required=True, choices=("csv", "sdf", "smi"),
        help="target format",
    )
    convert.add_argument("--smiles-col", default="SMILES", help="SMILES column name")
    convert.add_argument(
        "--name-col", default=None,
        help="molecule name column (default: none -> ligand_N titles)",
    )
    convert.add_argument(
        "--no-3d", action="store_true",
        help="skip 3D embedding + UFF optimisation (table -> SDF only)",
    )
    convert.add_argument(
        "--out", default=None,
        help="output path (default: input stem + target extension)",
    )

    # ---- research diagnostics (read-only output) ----------------------
    research_parser = subparsers.add_parser("research", help="read-only provenance and environment diagnostics")
    research_sub = research_parser.add_subparsers(dest="research_command", required=True)
    manifest = research_sub.add_parser("manifest", help="fingerprint a dataset and declare a run setup")
    manifest.add_argument("--data", required=True)
    manifest.add_argument("--split-strategy", required=True)
    manifest.add_argument("--parameter", action="append", default=[], metavar="NAME=VALUE")
    comparison = research_sub.add_parser("compare", help="compare two saved manifest JSON documents")
    comparison.add_argument("first")
    comparison.add_argument("second")
    run_comparison = research_sub.add_parser("compare-uncertainty", help="compare two file-based uncertainty reports")
    run_comparison.add_argument("first")
    run_comparison.add_argument("second")
    training_comparison = research_sub.add_parser("compare-training", help="compare two observed CLI training records")
    training_comparison.add_argument("first")
    training_comparison.add_argument("second")
    research_sub.add_parser("environment", help="print selected runtime and numerical environment details")
    checkpoint = research_sub.add_parser("checkpoint", help="read-only checkpoint and input fingerprint inspection")
    checkpoint.add_argument("path", help="existing checkpoint JSON")
    checkpoint.add_argument("--input", action="append", default=[], help="complete set of recorded input files; repeat")

    # ---- ml ----------------------------------------------------------
    ml_parser = subparsers.add_parser("ml", help="machine-learning workflows")
    ml_sub = ml_parser.add_subparsers(dest="ml_command", required=True)

    for name, description in (("nested-ridge", "nested ridge regression cross-validation"),
                              ("nested-logistic", "nested logistic classification cross-validation")):
        nested = ml_sub.add_parser(name, help=description)
        nested.add_argument("--data", required=True)
        nested.add_argument("--features", nargs="+", required=True)
        nested.add_argument("--target", required=True)
        nested.add_argument("--group", default=None, help="optional leakage-unit grouping column")
        nested.add_argument("--outer-folds", type=int, default=3)
        nested.add_argument("--inner-folds", type=int, default=3)
        nested.add_argument("--seed", type=int, default=42)

    for command, description in (
        ("conformal-report", "held-out ridge regression intervals and subgroup coverage"),
        ("conformal-classification", "held-out logistic prediction sets and subgroup coverage"),
    ):
        uncertainty = ml_sub.add_parser(command, help=description)
        for split_name in ("train", "calibration", "test"):
            uncertainty.add_argument(f"--{split_name}", required=True, help=f"{split_name} CSV/TSV/Excel")
        uncertainty.add_argument("--features", nargs="+", required=True, help="numeric feature columns")
        uncertainty.add_argument("--target", required=True)
        uncertainty.add_argument("--key", required=True, help="exact leakage-unit ID; must be disjoint")
        uncertainty.add_argument("--group", default=None, help="optional prespecified test subgroup column")
        uncertainty.add_argument("--alpha", type=float, default=0.1)
        uncertainty.add_argument("--diagnostics", action="store_true",
                                 help="include optional held-out probability and kNN distance diagnostics")

    recalibrate = ml_sub.add_parser("calibrate-binary", help="held-out binary probability recalibration report")
    for part in ("train", "calibration", "test"):
        recalibrate.add_argument(f"--{part}", required=True, help=f"independent {part} CSV/TSV/Excel")
    recalibrate.add_argument("--features", nargs="+", required=True, help="numeric feature columns")
    recalibrate.add_argument("--target", required=True)
    recalibrate.add_argument("--key", required=True, help="exact leakage-unit ID; must be disjoint")
    recalibrate.add_argument("--positive-label", required=True, help="exact text of positive class")

    train = ml_sub.add_parser("train", help="train one model end-to-end")
    train.add_argument("--data", required=True, help="CSV/Excel with features+target")
    train.add_argument("--target", default=None, help="target column (auto-detected)")
    train.add_argument(
        "--model", default="random_forest",
        help="registry model name or alias (rf, logistic, xgb, ...)",
    )
    train.add_argument(
        "--task", choices=["classification", "regression", "auto"], default="auto",
        help="task type; 'auto' infers it from the target column (default)",
    )
    train.add_argument("--test-size", type=float, default=0.2)
    train.add_argument("--cv", type=int, default=5)
    train.add_argument("--no-tune", action="store_true", help="skip grid search")
    train.add_argument("--run-record", default=None, metavar="NEW_JSON",
                       help="opt in to an observed training record at a new JSON path (never replaces it)")
    train.add_argument(
        "--keep-categorical", action="store_true",
        help="keep string feature columns and one-hot encode them "
        "(default: numeric columns only)",
    )
    train.add_argument(
        "--plots", action="store_true",
        help="emit the full visual bundle (report.html + figures + "
        "tables) into <out>/report/ — requires local .[reports] extra (install from the toolkit package root)",
    )
    train.add_argument(
        "--pdf-report", action="store_true",
        help="with the visual bundle, also write report.pdf — the "
        "multi-page document (one page per table/figure); implies "
        "--plots — requires local .[reports] extra (install from the toolkit package root)",
    )
    train.add_argument(
        "--out", default="artifacts",
        help="plots/report output directory (the trained model itself is "
        "always saved under ./artifacts/)",
    )

    compare = ml_sub.add_parser("compare", help="cross-validated model leaderboard")
    compare.add_argument("--data", required=True)
    compare.add_argument("--target", default=None)
    compare.add_argument(
        "--task", choices=["classification", "regression", "auto"], default="auto"
    )
    compare.add_argument("--cv", type=int, default=5)
    compare.add_argument("--models", nargs="*", default=None, help="subset of models")
    compare.add_argument(
        "--keep-categorical", action="store_true",
        help="keep string feature columns and one-hot encode them",
    )
    compare.add_argument(
        "--out", default=None,
        help="write the leaderboard table to this path (csv/tsv/md/json/html)",
    )
    compare.add_argument(
        "--plot", action="store_true",
        help="save the leaderboard bar chart + report bundle into <out-dir>/ "
        "— requires local .[reports] extra (install from the toolkit package root)",
    )
    compare.add_argument(
        "--pdf-report", action="store_true",
        help="with the report bundle, also write report.pdf — the "
        "multi-page document; implies --plot — requires local .[reports] extra (install from the toolkit package root)",
    )
    compare.add_argument(
        "--out-dir", default="reports", help="directory for --plot artifacts"
    )
    compare.add_argument(
        "--significance", action="store_true",
        help="also test every model against the leaderboard leader, paired on "
        "the per-fold scores and corrected for multiplicity — is the lead real?",
    )
    compare.add_argument(
        "--significance-test", choices=["paired_t", "wilcoxon"], default="paired_t",
        help="with --significance: the paired test (default: paired_t)",
    )
    compare.add_argument(
        "--correction", choices=["fdr_bh", "bonferroni", "holm"], default="fdr_bh",
        help="with --significance: the multiplicity correction across the "
        "challenger family (default: fdr_bh)",
    )
    compare.add_argument(
        "--alpha", type=float, default=0.05,
        help="with --significance: the family-wide significance level "
        "(default: 0.05)",
    )
    compare.add_argument(
        "--power", action="store_true",
        help="with --significance: also report the fold-count power — the "
        "minimum detectable effect and whether the panel had the power to "
        "resolve what it saw (answers 'how many folds would I need?')",
    )
    compare.add_argument(
        "--target-power", type=float, default=0.8,
        help="with --power: the power the minimum detectable effect is read "
        "at (default: 0.8)",
    )


    check = ml_sub.add_parser(
        "check", help="audit a saved model against a new dataset"
    )
    check.add_argument(
        "--model", required=True,
        help="a .joblib bundle written by a previous `ml train` run",
    )
    check.add_argument(
        "--data", required=True,
        help="the new CSV/Excel to validate against the bundle's feature "
        "contract before inference",
    )
    check.add_argument(
        "--target", default=None,
        help="drop this column (the training target) before the audit — "
        "handy when re-checking the very CSV the model was trained on",
    )

    predict = ml_sub.add_parser(
        "predict", help="apply a saved model to new data (batch scoring)"
    )
    predict.add_argument(
        "--model", required=True,
        help="a .joblib bundle written by a previous `ml train` run",
    )
    predict.add_argument(
        "--data", required=True,
        help="the CSV/Excel to score (feature columns only)",
    )
    predict.add_argument(
        "--target", default=None,
        help="optional true-label column to also score against (adds the "
        "held-out metrics for that column); dropped before prediction. "
        "With --calibration-data it instead names the label column of the "
        "calibration table",
    )
    predict.add_argument(
        "--out", default=None,
        help="write the scored table to this path (csv/xlsx); "
        "default <data-stem>_predictions.csv beside the input",
    )
    predict.add_argument(
        "--conformal", type=float, default=None, metavar="ALPHA",
        help="also emit split-conformal prediction intervals/sets at "
        "miscoverage ALPHA (e.g. 0.1 for 90%%): --data is split into "
        "calibration/query halves, the intervals are calibrated on one "
        "and the empirical coverage is measured on the other",
    )
    predict.add_argument(
        "--calibration-data", default=None,
        help="with --conformal: a separate labelled CSV/Excel to calibrate "
        "on (target required) instead of splitting --data",
    )
    predict.add_argument("--seed", type=int, default=42, help="split seed")
    predict.add_argument(
        "--no-domain-check", action="store_true",
        help="skip the applicability-domain check (the bundle records the "
        "training feature box; by default rows outside it are flagged in an "
        "in_domain column)",
    )
    predict.add_argument(
        "--no-drift-check", action="store_true",
        help="skip the distribution-shift check (the bundle records a "
        "per-feature training sketch; by default the batch's PSI drift "
        "against it is printed)",
    )

    card = ml_sub.add_parser(
        "card", help="generate a model card (provenance + limitations) for a bundle"
    )
    card.add_argument(
        "--model", required=True,
        help="a .joblib bundle written by a previous `ml train` run",
    )
    card.add_argument(
        "--out", default=None,
        help="write the card to this path (.md/.html/.json); default "
        "<model-stem>_card.md beside the bundle",
    )
    card.add_argument(
        "--train-data", default=None,
        help="optional training CSV/Excel: records the per-feature "
        "applicability-domain box and the training row count",
    )
    card.add_argument("--target", default=None, help="target column (auto-detected)")

    drift = ml_sub.add_parser(
        "drift",
        help="distribution shift — has a new batch moved away from the training data?",
    )
    drift.add_argument(
        "--model", default=None,
        help="a .joblib bundle: compare --data against the per-feature "
        "sketch it recorded at train time (PSI only, no training frame "
        "needed)",
    )
    drift.add_argument(
        "--train-data", default=None,
        help="the original training table: compare --data against it "
        "directly (PSI + two-sample KS); give either this or --model",
    )
    drift.add_argument(
        "--data", required=True,
        help="the new batch to check (CSV/Excel)",
    )
    drift.add_argument(
        "--target", default=None,
        help="target column to drop from both sides before comparing "
        "(auto-dropped when --model recorded one)",
    )
    drift.add_argument(
        "--bins", type=int, default=10,
        help="PSI quantile bins over the reference (default 10)",
    )
    drift.add_argument(
        "--warn-psi", type=float, default=0.1,
        help="PSI at or above which a feature reads 'moderate' (default 0.1)",
    )
    drift.add_argument(
        "--shift-psi", type=float, default=0.2,
        help="PSI at or above which a feature reads 'shifted' (default 0.2)",
    )
    drift.add_argument(
        "--out", default=None,
        help="write the per-feature drift table to this path (csv/tsv/md/json/html)",
    )

    calibrate = ml_sub.add_parser(
        "calibrate",
        help="probability calibration — are a classifier's probabilities honest?",
    )
    calibrate.add_argument(
        "--model", default=None,
        help="a .joblib bundle written by a previous `ml train` run; the "
        "calibration is measured on --data (or --calibration-data) and, "
        "with --out-model, the bundle is recalibrated and re-saved",
    )
    calibrate.add_argument(
        "--data", default=None,
        help="labelled CSV/Excel to measure calibration on (and, without "
        "--calibration-data, the rows the recalibration is fitted on)",
    )
    calibrate.add_argument(
        "--estimator", default="random_forest",
        help="without --model: the classifier family to train on --data and "
        "measure on a held-out split (default random_forest)",
    )
    calibrate.add_argument(
        "--calibration-data", default=None,
        help="with --model: a separate labelled table to fit the "
        "recalibration on, so the report stays on held-out --data",
    )
    calibrate.add_argument(
        "--target", default=None,
        help="the label column (auto-detected from the bundle, or the "
        "last column when training a fresh model)",
    )
    calibrate.add_argument(
        "--method", choices=["isotonic", "sigmoid"], default="isotonic",
        help="recalibration map (isotonic needs a few hundred rows; "
        "sigmoid/Platt is steadier on small sets)",
    )
    calibrate.add_argument(
        "--bins", type=int, default=10,
        help="equal-width probability bins for the reliability table (default 10)",
    )
    calibrate.add_argument(
        "--out", default=None,
        help="write the reliability table to this path (csv/tsv/md/json/html)",
    )
    calibrate.add_argument(
        "--out-model", default=None,
        help="write a recalibrated bundle to this path (.joblib)",
    )
    calibrate.add_argument(
        "--plot", default=None,
        help="save the reliability diagram (predicted vs observed) to this "
        "path (.png/.svg/.pdf)",
    )

    decide = ml_sub.add_parser(
        "decide",
        help="decision-curve analysis — does acting on the model beat the defaults?",
    )
    decide.add_argument(
        "--model", required=True,
        help="a .joblib classification bundle written by a previous `ml train` run",
    )
    decide.add_argument(
        "--data", required=True,
        help="labelled CSV/Excel to score and analyse (CSV/Excel)",
    )
    decide.add_argument(
        "--target", default=None,
        help="the label column (auto-detected from the bundle)",
    )
    decide.add_argument(
        "--cost-ratio", type=float, default=1.0,
        help="false-positive : true-positive cost ratio (default 1; e.g. 5 "
        "means one missed positive is worth five false alarms)",
    )
    decide.add_argument(
        "--threshold", type=float, default=None,
        help="report the net benefit at this single threshold probability "
        "instead of a swept grid",
    )
    decide.add_argument(
        "--thresholds", default=None,
        help="comma-separated explicit threshold grid (each in [0, 1))",
    )
    decide.add_argument(
        "--points", type=int, default=100,
        help="number of grid points when neither --threshold nor "
        "--thresholds is given (default 100)",
    )
    decide.add_argument(
        "--criterion", choices=["youden", "f1", "cost"], default=None,
        help="also report the held-out optimal threshold for this criterion "
        "(youden: sensitivity+specificity-1; f1; cost: expected value)",
    )
    decide.add_argument(
        "--out", default=None,
        help="write the net-benefit table to this path (csv/tsv/md/json/html)",
    )
    decide.add_argument(
        "--plot", default=None,
        help="save the decision curve (net benefit vs threshold) to this path",
    )

    subgroup = ml_sub.add_parser(
        "subgroup",
        help="stratified performance audit — which subgroups does the model fail?",
    )
    subgroup.add_argument(
        "--model", required=True,
        help="a .joblib bundle written by a previous `ml train` run",
    )
    subgroup.add_argument(
        "--data", required=True,
        help="labelled CSV/Excel to score and stratify (CSV/Excel)",
    )
    subgroup.add_argument(
        "--by", required=True,
        help="the column to stratify by (e.g. assay, series, site, batch)",
    )
    subgroup.add_argument(
        "--target", default=None,
        help="the label column (auto-detected from the bundle)",
    )
    subgroup.add_argument(
        "--min-group-size", type=int, default=10,
        help="subgroups smaller than this are reported but flagged "
        "insufficient (default 10)",
    )
    subgroup.add_argument(
        "--metric", default=None,
        help="also name the worst group for this metric (e.g. accuracy, "
        "rmse); default is chosen per task",
    )
    subgroup.add_argument(
        "--scan", action="store_true",
        help="test every subgroup's gap versus the rest and correct for "
        "multiple comparisons (reports raw and adjusted p-values)",
    )
    subgroup.add_argument(
        "--correction", default="fdr_bh",
        choices=["fdr_bh", "bonferroni", "holm"],
        help="multiple-comparison method for --scan (default fdr_bh)",
    )
    subgroup.add_argument(
        "--out", default=None,
        help="write the per-subgroup table to this path (csv/tsv/md/json/html)",
    )
    subgroup.add_argument(
        "--plot", default=None,
        help="save the subgroup bar chart for --metric (or the task default)",
    )


    tune = ml_sub.add_parser(
        "tune", help="keras-tuner-style hyperparameter search (RandomSearch/Hyperband)"
    )
    tune.add_argument("--data", required=True, help="CSV/Excel with features+target")
    tune.add_argument("--target", default=None, help="target column (auto-detected)")
    tune.add_argument(
        "--task", choices=["classification", "regression", "auto"], default="auto",
        help="task type; 'auto' infers it from the target column (default)",
    )
    tune.add_argument(
        "--estimator", default="ann",
        help="hypermodel family: ann (sklearn MLP), dnn (PyTorch deep "
        "network, batchnorm searchable), hsvr (hierarchical SVR, "
        "regression only), or ANY grid-bearing registry family "
        "(random_forest, svm, knn, xgboost, ridge, ... -- its declared "
        "param_grid becomes the searchable space)",
    )
    tune.add_argument(
        "--searcher", choices=["random", "hyperband", "tpe"], default="random",
        help="search strategy: uniform random sampling, successive-halving "
        "Hyperband over the resource hyperparameter, or tpe = Optuna-style "
        "Tree-structured Parzen Estimator",
    )
    tune.add_argument(
        "--max-trials", type=int, default=10,
        help="trial count for --searcher random (default 10)",
    )
    tune.add_argument(
        "--objective", default="auto",
        help="sklearn scorer name ('r2', 'accuracy', 'roc_auc', ...) or 'auto' "
        "(r2 for regression, accuracy for classification)",
    )
    tune.add_argument("--cv", type=int, default=3, help="cross-validation folds")
    tune.add_argument("--seed", type=int, default=42, help="sampling/seed")
    tune.add_argument(
        "--min-resource", type=int, default=1,
        help="hyperband: smallest resource budget (default 1)",
    )
    tune.add_argument(
        "--max-resource", type=int, default=27,
        help="hyperband: largest resource budget (default 27)",
    )
    tune.add_argument(
        "--eta", type=int, default=3,
        help="hyperband: promotion factor between rungs (default 3)",
    )
    tune.add_argument(
        "--out", default=None,
        help="write the trials table to this path (csv/tsv/md/json/html)",
    )
    tune.add_argument(
        "--save-best", default=None,
        help="save the best estimator as a .joblib bundle (ml check compatible)",
    )

    ad = ml_sub.add_parser(
        "ad",
        help="applicability-domain analysis — is a prediction reliable?",
    )
    ad.add_argument(
        "--data", default=None,
        help="single CSV/Excel: split 80/20, train --model, judge the "
        "held-out rows (the convenient mode)",
    )
    ad.add_argument(
        "--bundle", default=None,
        help="a .joblib bundle written by a previous `ml train` run — "
        "with --train-data/--test-data this is the uploaded "
        "Applicability_domain_analysis.py flow verbatim",
    )
    ad.add_argument(
        "--train-data", default=None,
        help="with --bundle: the original training table (target column "
        "required — the bootstrap ensemble refits on it)",
    )
    ad.add_argument(
        "--test-data", default=None,
        help="with --bundle: the query table to judge inside/outside the "
        "domain",
    )
    ad.add_argument("--target", default=None, help="target column (auto-detected)")
    ad.add_argument(
        "--model", default="random_forest",
        help="registry model name for the --data mode (default random_forest)",
    )
    ad.add_argument(
        "--task", choices=["classification", "regression", "auto"], default="auto",
        help="task type; 'auto' infers it from the target column (default)",
    )
    ad.add_argument(
        "--keep-categorical", action="store_true",
        help="keep string feature columns and one-hot encode them",
    )
    ad.add_argument(
        "--k", type=int, default=5,
        help="nearest neighbours of the distance domain (default 5, the "
        "upload's value)",
    )
    ad.add_argument(
        "--percentile", type=float, default=95.0,
        help="percentile of the training distances AND the training-side "
        "ensemble spread both thresholds are cut at (default 95)",
    )
    ad.add_argument(
        "--n-models", type=int, default=30,
        help="bootstrap ensemble size for the uncertainty half (default "
        "30, the upload's value; every member predicts on the query AND "
        "training rows in one pass — half the upload's 2 x n fits)",
    )
    ad.add_argument(
        "--no-uncertainty", action="store_true",
        help="skip the bootstrap half — a kNN-distance-only quick pass",
    )
    ad.add_argument(
        "--out", default=None,
        help="write the reliability table to this path (csv/tsv/md/json/"
        "html); the upload's Applicability_Domain_Results.csv",
    )
    ad.add_argument(
        "--plot", action="store_true",
        help="save the combined two-panel AD figure into the current "
        "directory (ad_applicability_domain.png) — requires "
        "local .[reports] extra (install from the toolkit package root)",
    )

    # ---- chem --------------------------------------------------------
    chem_parser = subparsers.add_parser("chem", help="cheminformatics utilities")
    chem_sub = chem_parser.add_subparsers(dest="chem_command", required=True)

    pic50 = chem_sub.add_parser("pic50", help="add a pIC50 column to a table")
    pic50.add_argument("--data", required=True)
    pic50.add_argument("--column", default="IC50 (nM)")
    pic50.add_argument("--unit", default="nM", choices=["M", "mM", "uM", "nM", "pM"])
    pic50.add_argument("--out", default=None, help="output path (default: <stem>_pic50.csv)")

    descriptors = chem_sub.add_parser(
        "descriptors", help="compute RDKit descriptors for a SMILES table"
    )
    descriptors.add_argument("--data", required=True)
    descriptors.add_argument("--smiles-col", default="SMILES")
    descriptors.add_argument(
        "--set", dest="descriptor_set",
        choices=["rdkit_all", "morgan", "mordred"], default="rdkit_all",
    )
    descriptors.add_argument("--out", default=None)

    rism = chem_sub.add_parser(
        "rism",
        help="compute 3D-RISM-KH-inspired solvation descriptors for a SMILES table",
    )
    rism.add_argument("--data", required=True)
    rism.add_argument("--smiles-col", default="SMILES")
    rism.add_argument(
        "--solvent", choices=["spc", "tip3p"], default="spc",
        help="solvent site model for the pairwise KH surrogate",
    )
    rism.add_argument(
        "--temperature", type=float, default=298.15,
        help="absolute temperature in kelvin (default 298.15)",
    )
    rism.add_argument("--out", default=None)

    chem_compare = chem_sub.add_parser(
        "compare", help="reconcile a ligand column across two tables"
    )
    chem_compare.add_argument("--data-a", required=True, help="first table (csv/xlsx)")
    chem_compare.add_argument("--data-b", required=True, help="second table (csv/xlsx)")
    chem_compare.add_argument("--column", required=True, help="ligand-name column")
    chem_compare.add_argument(
        "--keep-case", action="store_true",
        help="do not fold names to lowercase before comparing",
    )
    chem_compare.add_argument(
        "--keep-extension", action="store_true",
        help="do not strip file extensions (.pdbqt, ...) before comparing",
    )
    chem_compare.add_argument(
        "--out", default=None, help="optional CSV path for the differences report"
    )
    chem_compare.add_argument(
        "--figure", default=None,
        help="optional figure path (png/svg/pdf) for the overlap breakdown",
    )

    chem_merge = chem_sub.add_parser(
        "merge", help="merge every table of one folder into a single file"
    )
    chem_merge.add_argument("--dir", required=True, help="folder to scan (non-recursive)")
    chem_merge.add_argument("--extension", default=".csv")
    chem_merge.add_argument(
        "--first-columns", default=None,
        help="comma-separated column names to move to the front",
    )
    chem_merge.add_argument("--out", default=None, help="output path (default: <dir>/merged_output.csv)")

    # ---- pharma ------------------------------------------------------
    pharma_parser = subparsers.add_parser("pharma", help="pharmaceutical calculations")
    pharma_sub = pharma_parser.add_subparsers(dest="pharma_command", required=True)

    pk = pharma_sub.add_parser("pk", help="non-compartmental PK summary")
    pk.add_argument("--data", required=True, help="CSV with time & concentration columns")
    pk.add_argument("--time", default="time", help="time column name")
    pk.add_argument("--conc", default="conc", help="concentration column name")
    pk.add_argument("--out", default=None, help="optional JSON output path")

    dose = pharma_sub.add_parser("dose", help="design a dosing regimen")
    dose.add_argument("--cl", type=float, required=True, help="clearance (L/h)")
    dose.add_argument("--vd", type=float, required=True, help="volume (L)")
    dose.add_argument("--target-css", type=float, required=True, help="target avg Css")
    dose.add_argument("--tau", type=float, default=12.0, help="interval (h)")
    dose.add_argument("--f", type=float, default=1.0, help="bioavailability fraction")

    approvals = pharma_sub.add_parser(
        "approvals", help="collect approved drug names from DGIdb-style exports"
    )
    approvals.add_argument(
        "--data", required=True, action="append",
        help="csv/tsv export (repeat the flag for several files)",
    )
    approvals.add_argument("--drug-column", default="drug")
    approvals.add_argument("--approval-column", default="regulatory approval")
    approvals.add_argument("--status", default="approved")
    approvals.add_argument("--out", default=None, help="optional single-column CSV output")

    # ---- docking -----------------------------------------------------
    docking_parser = subparsers.add_parser("docking", help="docking utilities")
    docking_sub = docking_parser.add_subparsers(dest="docking_command", required=True)

    scan = docking_sub.add_parser("scan", help="summarise a docking run directory")
    scan.add_argument("--directory", required=True)
    scan.add_argument("--log-name", default="r.dlg")
    scan.add_argument("--out", default=None, help="output CSV path")

    check = docking_sub.add_parser("check", help="audit docking completion")
    check.add_argument("--directory", required=True)
    check.add_argument("--log-name", default="r.dlg")
    check.add_argument("--out", default=None)

    prep_ligands = docking_sub.add_parser(
        "prep-ligands",
        help="import a ligand CSV and prepare PDBQT folders",
    )
    prep_ligands.add_argument("--ligands", required=True, help="ligand table (CSV/TSV/Excel)")
    prep_ligands.add_argument("--out", required=True, help="campaign output directory")
    prep_ligands.add_argument("--smiles-col", default=None, help="SMILES column (auto-detected)")
    prep_ligands.add_argument("--name-col", default=None, help="ligand name column (auto-detected)")
    prep_ligands.add_argument(
        "--naming",
        default="index_name",
        choices=("index", "index_name", "name"),
        help="folder naming scheme (index reproduces the legacy scripts)",
    )

    prep_protein = docking_sub.add_parser(
        "prep-protein",
        help="import a protein PDB and prepare a receptor PDBQT",
    )
    prep_protein.add_argument("--protein", required=True, help="protein file (.pdb or .pdbqt)")
    prep_protein.add_argument("--out", default=None, help="receptor PDBQT path (default <stem>.pdbqt)")
    prep_protein.add_argument("--keep-hetatm", action="store_true", help="keep non-water HETATM records")
    prep_protein.add_argument("--chain", default=None, help="keep only this chain (e.g. A)")
    prep_protein.add_argument(
        "--altloc",
        default="first",
        help="alternate-location conformer: 'first' or a letter like A",
    )

    dpf = docking_sub.add_parser(
        "dpf",
        help="write an AutoDock4 docking parameter file (r.dpf) for a ligand",
    )
    dpf.add_argument("--ligand", required=True, help="ligand PDBQT to dock")
    dpf.add_argument(
        "--receptor", default="r.pdbqt",
        help="receptor PDBQT filename (parity with the GPF generator)",
    )
    dpf.add_argument("--ga-runs", type=int, default=100, help="number of GA runs (ga_run)")
    dpf.add_argument("--out", default=None, help="DPF path (default <ligand_dir>/r.dpf)")

    collect = docking_sub.add_parser(
        "collect",
        help="collect matching files (r.dlg dialogs, numbered PDBQTs) into one folder",
    )
    collect.add_argument("--dir", required=True, help="campaign directory to scan recursively")
    collect.add_argument(
        "--filename",
        default=None,
        help="exact filename to collect (default r.dlg when no pattern is given)",
    )
    collect.add_argument(
        "--pattern",
        default=None,
        help="regex the filename must match, e.g. '^\\d+\\.pdbqt$'",
    )
    collect.add_argument("--out", default=None, help="output folder (default <dir>/collected)")
    collect.add_argument(
        "--dry-run", action="store_true",
        help="report the copies without performing them",
    )

    torsion = docking_sub.add_parser(
        "torsion",
        help="audit TORSDOF / active REMARK / BRANCH consistency of ligand PDBQTs",
    )
    torsion.add_argument("--dir", required=True, help="directory tree with .pdbqt ligands")

    gpf_scan = docking_sub.add_parser(
        "gpf-scan",
        help="report the ligand_types line of every sub-directory's r.gpf",
    )
    gpf_scan.add_argument("--dir", required=True, help="campaign directory")

    vina_scan = docking_sub.add_parser(
        "vina-scan",
        help="rank Vina .log files of a results tree by best affinity",
    )
    vina_scan.add_argument("--dir", required=True, help="directory tree with Vina logs")

    rescore = docking_sub.add_parser(
        "rescore",
        help="combine evidence columns of a summary CSV into a 0-1 consensus",
    )
    rescore.add_argument(
        "--data", required=True,
        help="docking summary table (CSV/TSV; scan --out or vina-scan exports)",
    )
    rescore.add_argument(
        "--columns", required=True,
        help="comma-separated evidence columns to combine",
    )
    rescore.add_argument(
        "--weights", default=None,
        help="comma-separated per-column weights (uniform when omitted)",
    )
    rescore.add_argument(
        "--higher", default=None,
        help="comma-separated columns to treat as higher-is-better (override)",
    )
    rescore.add_argument(
        "--lower", default=None,
        help="comma-separated columns to treat as lower-is-better (override)",
    )
    rescore.add_argument(
        "--out", default=None,
        help="output CSV (default <stem>_rescored.csv next to the input)",
    )
    rescore.add_argument(
        "--top", type=int, default=15,
        help="leaderboard rows to print (default 15)",
    )
    rescore.add_argument(
        "--plots", action="store_true",
        help="emit the visual bundle (report.html + consensus ranking "
        "figure + the breakdown table) into --out-dir — requires "
        "local .[reports] extra (install from the toolkit package root)",
    )
    rescore.add_argument(
        "--pdf-report", action="store_true",
        help="with the visual bundle, also write report.pdf — the "
        "multi-page document (one page per table/figure); implies "
        "--plots — requires local .[reports] extra (install from the toolkit package root)",
    )
    rescore.add_argument(
        "--out-dir", default="reports",
        help="visual bundle output directory (default ./reports)",
    )

    status = docking_sub.add_parser("campaign-status", help="read-only reviewed Vina campaign inspection")
    status.add_argument("--dir", required=True, help="reviewed Vina campaign output directory")
    status.add_argument("--check-originals", action="store_true",
                        help="also read/hash original input and engine paths recorded in the manifest")

    campaign = docking_sub.add_parser(
        "campaign",
        help="campaign-tree file management (distribute / cleanup / delete-named / list / reindex)",
    )
    campaign_sub = campaign.add_subparsers(dest="campaign_command", required=True)

    campaign_list = campaign_sub.add_parser(
        "list", help="list file stems of one folder (optionally to a CSV)"
    )
    campaign_list.add_argument("--dir", required=True, help="folder whose files are listed")
    campaign_list.add_argument(
        "--ext", default=".csv", help="file extension to filter by (default .csv)"
    )
    campaign_list.add_argument(
        "--out", default=None, help="optional single-column CSV (name header)"
    )

    campaign_distribute = campaign_sub.add_parser(
        "distribute",
        help="copy files into every immediate sub-directory (receptor/binaries push)",
    )
    campaign_distribute.add_argument(
        "--dir", required=True, help="target directory whose sub-directories receive copies"
    )
    campaign_distribute.add_argument(
        "--file",
        action="append",
        required=True,
        dest="files",
        help="source file to distribute (repeatable)",
    )
    campaign_distribute.add_argument(
        "--overwrite", action="store_true", help="replace existing destination files"
    )

    campaign_cleanup = campaign_sub.add_parser(
        "cleanup",
        help="delete every file not on the keep-list (allowlist + regex)",
    )
    campaign_cleanup.add_argument("--dir", required=True, help="tree to clean")
    campaign_cleanup.add_argument(
        "--keep",
        action="append",
        default=[],
        help="filename to preserve (repeatable)",
    )
    campaign_cleanup.add_argument(
        "--keep-pattern",
        default=None,
        help="regex filenames must match to survive, e.g. '^\\d+\\.pdbqt$'",
    )
    campaign_cleanup.add_argument(
        "--remove-empty",
        action="store_true",
        help="also remove directories left (or already) empty",
    )
    campaign_cleanup.add_argument(
        "--dry-run", action="store_true", help="preview without deleting anything"
    )

    campaign_delete = campaign_sub.add_parser(
        "delete-named",
        help="delete every file with one name anywhere under a tree",
    )
    campaign_delete.add_argument("--dir", required=True, help="tree to sweep")
    campaign_delete.add_argument("--name", required=True, help="filename to remove")
    campaign_delete.add_argument(
        "--dry-run", action="store_true", help="count without deleting"
    )

    campaign_reindex = campaign_sub.add_parser(
        "reindex",
        help="reindex a results table onto the full ligand-number range "
        "(missing ligands appear as blank rows instead of silently absent)",
    )
    campaign_reindex.add_argument(
        "--data", required=True, help="results table to reindex (CSV/XLSX)"
    )
    campaign_reindex.add_argument(
        "--column",
        required=True,
        help="column whose values embed the ligand number (e.g. '5_result.dlg')",
    )
    campaign_reindex.add_argument(
        "--start", type=int, default=0, help="first ligand number (default 0)"
    )
    campaign_reindex.add_argument(
        "--stop", type=int, default=300, help="last ligand number (default 300)"
    )
    campaign_reindex.add_argument(
        "--pattern",
        default=r"(\d+)",
        help="regex whose first capture group extracts the number (default r'(\\d+)')",
    )
    campaign_reindex.add_argument(
        "--out",
        default=None,
        help="optional output CSV/XLSX (index written as a 'number' column)",
    )

    # ---- biology -----------------------------------------------------
    biology_parser = subparsers.add_parser(
        "biology", help="cell line data utilities (drug-response screens, omics)"
    )
    biology_sub = biology_parser.add_subparsers(
        dest="biology_command", required=True
    )

    bio_audit = biology_sub.add_parser(
        "response-audit",
        help="audit a GDSC/CCLE-style drug-response table",
    )
    bio_audit.add_argument(
        "--data", required=True,
        help="long-format response table (CSV/TSV/Excel), one row per "
        "(cell line, compound) pair",
    )
    bio_audit.add_argument(
        "--cell-column", default="cell_line", help="cell line column name",
    )
    bio_audit.add_argument(
        "--compound-column", default="compound", help="compound column name",
    )
    bio_audit.add_argument(
        "--tissue-column", default=None,
        help="optional tissue annotation column (kept out of the metrics)",
    )
    bio_audit.add_argument(
        "--metric", default=None,
        help="metric for the per-compound summary (default: first metric)",
    )
    bio_audit.add_argument(
        "--replicate-cv", action="store_true",
        help="also report the pre-collapse spread of duplicated "
        "(cell line, compound) pairs: replicate count, median, mean, "
        "std, spread and CV%% (std / |mean|)",
    )

    bio_top = biology_sub.add_parser(
        "top-biomarkers",
        help="correlate gene expression with one drug's response",
    )
    bio_top.add_argument(
        "--expression", required=True,
        help="expression table: rows = cell lines, columns = genes "
        "(first column may hold the cell-line identifiers)",
    )
    bio_top.add_argument(
        "--response", required=True,
        help="long-format response table (cell line, compound, metric)",
    )
    bio_top.add_argument(
        "--response-column", required=True,
        help="metric column in the response table (e.g. pIC50 or LN_IC50)",
    )
    bio_top.add_argument(
        "--compound", default=None,
        help="compound to analyse (required when the table holds several)",
    )
    bio_top.add_argument(
        "--cell-column", default="cell_line",
        help="cell line column name in both tables",
    )
    bio_top.add_argument(
        "--compound-column", default="compound",
        help="compound column name in the response table",
    )
    bio_top.add_argument(
        "--method", choices=("spearman", "pearson"), default="spearman",
        help="correlation method (default spearman)",
    )
    bio_top.add_argument(
        "--lower-is-sensitive", action="store_true",
        help="low response values mean sensitive (LN_IC50 style, default)",
    )
    bio_top.add_argument(
        "--higher-is-sensitive", action="store_true",
        help="high response values mean sensitive (pIC50 style)",
    )
    bio_top.add_argument(
        "--top", type=int, default=15, metavar="N",
        help="number of biomarkers to report (default 15)",
    )
    bio_top.add_argument(
        "--out", default=None,
        help="write the hits table to this path (csv/tsv/xlsx)",
    )

    generative_parser = subparsers.add_parser(
        "generative",
        help="de novo molecule generation (genetic algorithm / reinforcement learning)",
    )
    generative_sub = generative_parser.add_subparsers(
        dest="generative_command", required=True
    )

    gen_run = generative_sub.add_parser(
        "run",
        help="optimise molecules toward a recipe objective",
    )
    gen_run.add_argument(
        "--method", choices=("ga", "rl"), default="ga",
        help="optimiser: 'ga' = SMILES genetic algorithm (CPU-strong, no torch "
        "needed), 'rl' = REINVENT-style reinforcement learning (requires torch)",
    )
    gen_run.add_argument(
        "--recipe", choices=("qed", "logp", "druglike", "similar", "novel"),
        default="qed",
        help="objective preset: qed (QED drug-likeness), logp (LogP 1-3 window), "
        "'druglike' (QED x MW x TPSA multi-objective), 'novel' (druglike x "
        "structural novelty vs the bundled corpus), 'similar' (similarity to "
        "your seed molecules -- requires --seeds/--seed-smiles)",
    )
    gen_run.add_argument(
        "--sa-weight", type=float, default=None, metavar="WEIGHT",
        help="opt in to the SA reward during GA or RL optimization, with this "
        "positive weight relative to the recipe's existing objective weights. "
        "The sa_score breakdown is a 0-1 reward (not the raw 1-10 SA score); "
        "this is not a synthesis guarantee or an independent hard filter",
    )
    gen_run.add_argument(
        "--scaffold", action="store_true", default=False,
        help="GA only: scaffold-preserving mutations -- keep each parent's "
        "Murcko framework verbatim and resample its decorations from the "
        "corpus-derived vocabulary (lead-optimisation mode; the character "
        "splice crossover is bypassed -- pair with --scaffold-hop for "
        "structural recombination)",
    )
    gen_run.add_argument(
        "--scaffold-hop", action="store_true", default=False,
        help="GA only: BREED-style scaffold-hop crossover -- cut two parents "
        "at a pair of homologous single bonds and recombine them "
        "(fragments swapped, rings merged, a two-ended linker -- a "
        "single atom or a short acyclic path -- transplanted into a cut "
        "ring bond, a whole ring excised between its two anchor bonds "
        "and spliced across the cut into a fused bicyclic, a whole "
        "ring spliced INTO a cut acyclic bond as the linker, or a "
        "two-point segment swap exchanging one parent's bounded "
        "acyclic middle for the other's homologous middle -- the "
        "linker / bioisostere exchange), so ring "
        "systems survive and the offspring's "
        "framework can differ from both parents",
    )
    gen_run.add_argument(
        "--topology", action="store_true", default=False,
        help="GA only: ring-topology mutations -- each offspring undergoes "
        "one ring contraction (an atom removed from a saturated ring, "
        "its ring neighbours rejoined) or expansion (a methylene "
        "inserted into a saturated single ring bond) within the 5..8 "
        "ring-size window (piperidine <-> pyrrolidine/azepane, decalin "
        "-> hydrindane); acyclic or aromatic-only parents fall back to "
        "character mutation -- pair with --scaffold-hop for the full "
        "structural move set",
    )
    gen_run.add_argument(
        "--adaptive-operators", action="store_true", default=False,
        help="GA only: adaptive operator selection -- the crossover-vs-clone "
        "choice, every scaffold-hop recombination geometry and the "
        "mutation family draw themselves by per-operator credit (a "
        "sliding-window reward against the parents' mean score, softmax "
        "selection with an exploration floor) instead of staying at fixed "
        "rates; the run reports per-operator statistics in its metadata",
    )
    gen_run.add_argument(
        "--seeds", default=None,
        help="seeded mode: CSV/TSV/Excel table with a SMILES column (a "
        "smiles/smile/canonical_smiles-style header is auto-detected; other "
        "columns such as 'name' are ignored); initialises the GA population "
        "from your molecules and biases the RL prior's corpus toward them",
    )
    gen_run.add_argument(
        "--seed-smiles", default=None, metavar="SMILES",
        help="seeded mode: comma-separated SMILES (e.g. \"CCO,CCN\"); combined "
        "with --seeds when both are given",
    )
    gen_run.add_argument(
        "--iterations", type=int, default=20, metavar="N",
        help="GA generations or RL iterations (default 20)",
    )
    gen_run.add_argument(
        "--population", type=int, default=48, metavar="N",
        help="GA population size (default 48)",
    )
    gen_run.add_argument(
        "--batch-size", type=int, default=32, metavar="N",
        help="RL: molecules sampled per iteration (default 32)",
    )
    gen_run.add_argument(
        "--prior-epochs", type=int, default=8, metavar="N",
        help="RL: epochs for the on-the-fly corpus prior (default 8)",
    )
    gen_run.add_argument(
        "--seed", type=int, default=42,
        help="random seed (two runs with the same seed are identical)",
    )
    gen_run.add_argument(
        "--top", type=int, default=10, metavar="N",
        help="leaderboard rows to print (default 10)",
    )
    gen_run.add_argument(
        "--out", default=None,
        help="write the full ranked leaderboard to this path (csv/tsv/xlsx)",
    )
    gen_run.add_argument(
        "--plot", default=None, metavar="PATH",
        help="save the run's own learning-curve figure to this path "
        "(png/svg/pdf): GA + --adaptive-operators -> the operator-trajectory "
        "figure (the run's score curve plus the per-generation operator mix "
        "learning its way, plot_operator_trajectory); RL -> the prior-drift "
        "introspection (agent-vs-prior log-probabilities, the squared drift "
        "the anchor penalises, the exploration entropy — "
        "plot_rl_introspection)",
    )
    gen_run.add_argument(
        "--pareto", action="store_true", default=False,
        help="multi-objective recipes (druglike/novel/similar), or qed/logp "
        "with --sa-weight: after "
        "the leaderboard, extract and print the Pareto front -- the "
        "non-dominated molecules (improving one objective necessarily "
        "sacrifices another; front members can sit arbitrarily deep in "
        "the leaderboard -- the trade-offs the blended ranking hides)",
    )
    gen_run.add_argument(
        "--pareto-plot", default=None, metavar="PATH",
        help="with --pareto: save the trade-off scatter (dominated molecules "
        "muted, the non-dominated front highlighted over the recipe's "
        "first two objectives, plot_pareto_front) to this path (png/svg/pdf)",
    )
    gen_run.add_argument(
        "--pareto-keep", default=None, metavar="N", type=int,
        help="with --pareto: prune the front to the N most isolated members "
        "(NSGA-II crowding distance -- the trade-off corners always "
        "survive; real three-objective runs can leave 40+ non-dominated "
        "molecules, and rank-truncation would drop the very corners the "
        "front exists to show). The un-pruned size is kept in the summary",
    )

    gen_corpus = generative_sub.add_parser(
        "corpus",
        help="print the bundled generation corpus (canonical drug-like SMILES)",
    )
    gen_corpus.add_argument(
        "--out", default=None,
        help="write the corpus to this path (csv/tsv/xlsx)",
    )

    return parser



_HANDLERS = {
    ("models", None): _cmd_models,
    ("data", "inspect"): _cmd_data_inspect,
    ("data", "split"): _cmd_data_split,
    ("data", "audit-splits"): _cmd_data_audit_splits,
    ("data", "convert"): _cmd_data_convert,
    ("research", "manifest"): _cmd_research,
    ("research", "compare"): _cmd_research,
    ("research", "compare-uncertainty"): _cmd_research,
    ("research", "compare-training"): _cmd_research,
    ("research", "environment"): _cmd_research,
    ("research", "checkpoint"): _cmd_research,
    ("ml", "nested-ridge"): _cmd_ml_nested_ridge,
    ("ml", "nested-logistic"): _cmd_ml_nested_ridge,
    ("ml", "calibrate-binary"): _cmd_ml_calibrate_binary,
    ("ml", "conformal-report"): _cmd_ml_conformal_report,
    ("ml", "conformal-classification"): _cmd_ml_conformal_report,
    ("ml", "train"): _cmd_ml_train,
    ("ml", "compare"): _cmd_ml_compare,
    ("ml", "check"): _cmd_ml_check,
    ("ml", "predict"): _cmd_ml_predict,
    ("ml", "card"): _cmd_ml_card,
    ("ml", "drift"): _cmd_ml_drift,
    ("ml", "calibrate"): _cmd_ml_calibrate,
    ("ml", "decide"): _cmd_ml_decide,
    ("ml", "subgroup"): _cmd_ml_subgroup,
    ("ml", "tune"): _cmd_ml_tune,
    ("ml", "ad"): _cmd_ml_ad,
    ("chem", "pic50"): _cmd_chem_pic50,
    ("chem", "descriptors"): _cmd_chem_descriptors,
    ("chem", "rism"): _cmd_chem_rism,
    ("chem", "compare"): _cmd_chem_compare,
    ("chem", "merge"): _cmd_chem_merge,
    ("pharma", "pk"): _cmd_pharma_pk,
    ("pharma", "dose"): _cmd_pharma_dose,
    ("pharma", "approvals"): _cmd_pharma_approvals,
    ("docking", "scan"): _cmd_docking_scan,
    ("docking", "check"): _cmd_docking_check,
    ("docking", "prep-ligands"): _cmd_docking_prep_ligands,
    ("docking", "prep-protein"): _cmd_docking_prep_protein,
    ("docking", "dpf"): _cmd_docking_dpf,
    ("docking", "collect"): _cmd_docking_collect,
    ("docking", "torsion"): _cmd_docking_torsion,
    ("docking", "gpf-scan"): _cmd_docking_gpf_scan,
    ("docking", "vina-scan"): _cmd_docking_vina_scan,
    ("docking", "rescore"): _cmd_docking_rescore,
    ("docking", "campaign"): _cmd_docking_campaign,
    ("docking", "campaign-status"): _cmd_docking_campaign_status,
    ("biology", "response-audit"): _cmd_biology_response_audit,
    ("biology", "top-biomarkers"): _cmd_biology_top_biomarkers,
    ("generative", "run"): _cmd_generative_run,
    ("generative", "corpus"): _cmd_generative_corpus,
}


class _NoConsoleCliError(logging.Filter):
    """Suppress the console echo of ``pharmaml.cli`` ERROR records.

    ``main()`` already prints one plain ``error: ...`` line to stderr for
    every failure; without this filter the ``pharmaml`` console handler
    echoes the same ``_LOG.error`` record a second time -- two copies of
    every CLI failure on stderr.  Only console handlers are filtered:
    ``--log-file`` handlers keep the record.
    """

    def filter(self, record: logging.LogRecord) -> bool:
        return not (record.name == "pharmaml.cli" and record.levelno >= logging.ERROR)


def _attach_cli_error_filter() -> None:
    """Attach :class:`_NoConsoleCliError` to pharmaml console handlers.

    Idempotent: repeated ``main()`` calls in one process (tests, REPLs)
    never stack duplicate filters.  Console handlers are ``StreamHandler``
    instances that are not file-backed (``--log-file`` adds a rotating
    file handler, which must keep seeing the records).
    """
    for handler in logging.getLogger("pharmaml").handlers:
        is_console = isinstance(handler, logging.StreamHandler) and not isinstance(
            handler, logging.FileHandler
        )
        if is_console and not any(
            isinstance(flt, _NoConsoleCliError) for flt in handler.filters
        ):
            handler.addFilter(_NoConsoleCliError())


def main(argv: list[str] | None = None) -> int:
    """CLI entry point (returns a process exit code)."""
    parser = _build_parser()
    args = parser.parse_args(argv)

    configure_logging(
        level=10 if args.verbose else 30,  # DEBUG / INFO
        log_file=args.log_file,
    )
    _attach_cli_error_filter()

    sub = getattr(args, f"{args.command}_command", None)
    handler = _HANDLERS.get((args.command, sub))
    if handler is None:  # pragma: no cover - argparse guards this
        parser.error("unknown command combination")
    try:
        return handler(args)
    except Exception as exc:
        _LOG.error("%s", exc)
        if args.verbose:
            raise
        print(f"error: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
