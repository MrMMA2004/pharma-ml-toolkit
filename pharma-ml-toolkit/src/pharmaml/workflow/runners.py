"""The step runners of the lightweight Scientific Workflow Engine
(part13 Phase 6, §8 — the round-322 API lane).

Every runner delegates to a REAL backend callable that already lives
in this tree — the JobManager's own rule ("no algorithm is
reimplemented here") applied to the workflow layer.  Heavy imports
(chemistry stacks, the explain lane) happen INSIDE the runner bodies,
so importing this module stays cheap.

Runner contract (uniform, engine-facing):

* input  — ``inputs: dict[str, Any]`` keyed by the step's input-port
  names (the engine has already resolved the wiring);
* tune   — ``params: dict[str, Any]`` (validated against the step's
  ``ParamSpec`` default vocabulary by the caller);
* output — ``dict[str, Any]`` keyed by the step's OUTPUT-port names.

Failures propagate: a backend's typed error becomes the node's
``FAILED`` record verbatim — the engine's partial-failure semantics
take over downstream.
"""

from __future__ import annotations

import hashlib
import tempfile
from collections.abc import Callable
from pathlib import Path
from typing import Any

from .contracts import STEP_REGISTRY

__all__ = ["STEP_RUNNERS"]

_MAX_REPORT_ROWS = 12


def _runner(step_id: str) -> Callable[[dict[str, Any], dict[str, Any]], dict[str, Any]]:
    return STEP_RUNNERS[step_id]


# -- dataset.import ---------------------------------------------------


def _run_dataset_import(
    inputs: dict[str, Any], params: dict[str, Any]
) -> dict[str, Any]:
    import pandas as pd

    rows = inputs["records"]
    if not isinstance(rows, (list, tuple)) or not rows:
        raise ValueError(
            "dataset.import needs a non-empty list of record rows."
        )
    smiles_column = str(params.get("smiles_column", "smiles"))
    target_column = str(params.get("target_column", "pIC50"))
    frame = pd.DataFrame(list(rows))
    for column in (smiles_column, target_column):
        if column not in frame.columns:
            raise ValueError(
                f"dataset.import: records carry no {column!r} column "
                f"(found {list(frame.columns)})"
            )
    frame[target_column] = pd.to_numeric(frame[target_column], errors="coerce")
    if frame[target_column].isna().any():
        raise ValueError(
            "dataset.import: the target column holds non-numeric or "
            "missing values -- every row needs a numeric target"
        )
    return {"dataset": frame}


# -- chem.standardize -------------------------------------------------


def _run_chem_standardize(
    inputs: dict[str, Any], params: dict[str, Any]
) -> dict[str, Any]:
    import pandas as pd

    from pharmaml.chem.csv_standardize import standardize_smiles

    frame: pd.DataFrame = inputs["dataset"]
    smiles_column = str(params.get("smiles_column", "smiles"))
    if smiles_column not in frame.columns:
        raise ValueError(
            f"chem.standardize: no {smiles_column!r} column to standardize"
        )
    outcomes = [standardize_smiles(str(s)) for s in frame[smiles_column]]
    statuses = [o.status for o in outcomes]
    keep = [i for i, o in enumerate(outcomes) if o.canonical is not None]
    standardized = frame.iloc[keep].copy()
    standardized[smiles_column] = [outcomes[i].canonical for i in keep]
    counts: dict[str, float] = {"total": float(len(outcomes))}
    for status in sorted(set(statuses)):
        counts[status] = float(statuses.count(status))
    errors = [
        {"row": i, "error": o.error or ""}
        for i, o in enumerate(outcomes)
        if o.canonical is None and o.error
    ]
    if errors:
        counts["invalid_rows_reported"] = float(len(errors))
    return {"dataset": standardized, "standardization": {
        "status_counts": counts,
        "invalid_rows": errors[:_MAX_REPORT_ROWS],
    }}


# -- chem.descriptors --------------------------------------------------


def _run_chem_descriptors(
    inputs: dict[str, Any], params: dict[str, Any]
) -> dict[str, Any]:
    from typing import Literal, cast

    import pandas as pd

    from pharmaml.chem.descriptors import compute_descriptors

    frame: pd.DataFrame = inputs["dataset"]
    smiles_column = str(params.get("smiles_column", "smiles"))
    descriptor_set = str(params.get("descriptor_set", "rdkit_all"))
    allowed = ("rdkit_all", "morgan", "mordred")
    if descriptor_set not in allowed:
        raise ValueError(
            f"chem.descriptors: unknown descriptor_set "
            f"{descriptor_set!r} (have: {', '.join(allowed)})"
        )
    descriptors = compute_descriptors(
        [str(s) for s in frame[smiles_column]],
        descriptor_set=cast(
            "Literal['rdkit_all', 'morgan', 'mordred']", descriptor_set
        ),
        progress=False,
    ).reset_index(drop=True)
    # the backend echoes the input molecules back as a 'SMILES'
    # column -- the pipeline's frame contract is numeric features
    # + the carried target, so the echo is dropped here (never a
    # silent string column leaking into the design matrix)
    if "SMILES" in descriptors.columns:
        descriptors = descriptors.drop(columns=["SMILES"])
    carried = frame.drop(columns=[smiles_column]).reset_index(drop=True)
    out = pd.concat([descriptors, carried], axis=1)
    return {"dataset": out}


# -- ml.split -----------------------------------------------------------


def _run_ml_split(
    inputs: dict[str, Any], params: dict[str, Any]
) -> dict[str, Any]:
    import pandas as pd

    from pharmaml.ml.preprocessing import make_train_test_split

    frame: pd.DataFrame = inputs["dataset"]
    target_column = str(params.get("target_column", "pIC50"))
    if target_column not in frame.columns:
        raise ValueError(
            f"ml.split: no {target_column!r} target column in the frame"
        )
    from pharmaml.ml.preprocessing import clean_numeric_frame

    # the REAL backend hygiene: non-numeric columns (a SMILES echo,
    # identifier columns) never enter the design matrix — the
    # backend's own warning names them; the drop rides the bundle
    cleaned = clean_numeric_frame(frame, target_col=target_column)
    dropped_non_numeric = [
        c for c in frame.columns if c not in cleaned.columns
    ]
    y = cleaned[target_column]
    X = cleaned.drop(columns=[target_column])
    if X.shape[1] == 0:
        raise ValueError(
            "ml.split: the frame carries no numeric feature columns "
            "beyond the target — featurize (chem.descriptors) before "
            "splitting (a SMILES-only column is never a feature)"
        )
    X_train, X_test, y_train, y_test = make_train_test_split(
        X,
        y,
        test_size=float(params.get("test_size", 0.2)),
        random_state=int(params.get("random_state", 42)),
        stratify=False,
    )
    return {"split": {
        "X_train": X_train,
        "X_test": X_test,
        "y_train": y_train if isinstance(y_train, pd.Series)
        else pd.Series(y_train),
        "y_test": y_test if isinstance(y_test, pd.Series)
        else pd.Series(y_test),
        "columns": list(X.columns),
        "target_column": target_column,
        "dropped_non_numeric_columns": dropped_non_numeric,
    }}


# -- ml.feature_selection ----------------------------------------------


def _run_ml_feature_selection(
    inputs: dict[str, Any], params: dict[str, Any]
) -> dict[str, Any]:
    import numpy as np

    from pharmaml.ml.preprocessing import select_kbest_union

    split_in: dict[str, Any] = inputs["split"]
    methods = params.get(
        "methods", ("f_regression", "mutual_info_regression")
    )
    if isinstance(methods, (list, tuple)):
        methods = tuple(str(m) for m in methods)
    else:
        methods = (str(methods),)
    X_train, X_test, kept = select_kbest_union(
        split_in["X_train"],
        split_in["y_train"],
        split_in["X_test"],
        k=int(params.get("k", 8)),
        methods=methods,
    )
    # Rank hygiene over the kept set — the leverage/Williams
    # backend's own full-rank contract, executed exactly as its
    # guard prescribes ("drop the collinear descriptors"): a kept
    # column survives only if it ADDS rank to [1 | X_kept].  This
    # catches exact duplicate columns (MaxAbsEStateIndex vs
    # MaxEStateIndex coincide on all-positive E-State sets), zero-
    # variance columns, and any exact linear combination — every
    # dropped name + reason rides the artifact, nothing is silently
    # dropped.
    import numpy.linalg as la

    current_rank = 1
    final: list[str] = []
    dropped: list[dict[str, str]] = []
    for idx, col in enumerate(kept):
        candidate = np.column_stack([
            np.ones(len(X_train)),
            X_train[final + [col]].to_numpy(dtype=float),
        ])
        if la.matrix_rank(candidate) > current_rank:
            final.append(col)
            current_rank += 1
        else:
            reason = (
                "exact duplicate of an earlier kept column"
                if float(
                    X_train[col].to_numpy(dtype=float).var()
                ) == 0.0
                else "exact linear combination of the kept columns"
            )
            if len(final) and np.allclose(
                X_train[col].to_numpy(dtype=float),
                X_train[final[-1]].to_numpy(dtype=float),
            ):
                reason = f"exact duplicate of {final[-1]!r}"
            dropped.append({"column": str(col), "reason": reason})
    X_train = X_train[final]
    X_test = X_test[final]
    return {"split": {
        **split_in,
        "X_train": X_train,
        "X_test": X_test,
        "columns": list(final),
        "selected_columns": list(final),
        "selection_methods": list(methods),
        "n_selected": len(final),
        "rank_hygiene": {
            "dropped": dropped,
            "note": (
                "the leverage/Williams backend's full-rank contract "
                "executed: a kept column survives only if it adds rank "
                "to [1 | X] — every dropped name + reason is recorded"
            ),
        } if dropped else None,
    }}


# -- ml.train ------------------------------------------------------------


def _run_ml_train(
    inputs: dict[str, Any], params: dict[str, Any]
) -> dict[str, Any]:
    from pharmaml.ml.models import build_model

    split: dict[str, Any] = inputs["split"]
    task = str(params.get("task", "regression"))
    model_name = str(params.get("model", "random_forest"))
    random_state = int(params.get("random_state", 42))
    estimator = build_model(
        model_name,
        task,
        {"random_state": random_state},
    )
    estimator.fit(split["X_train"], split["y_train"])
    return {"model": estimator}


# -- ml.evaluate ----------------------------------------------------------


def _run_ml_evaluate(
    inputs: dict[str, Any], params: dict[str, Any]
) -> dict[str, Any]:
    from pharmaml.ml.evaluation import evaluate_model

    split: dict[str, Any] = inputs["split"]
    task = str(params.get("task", "regression"))
    report = evaluate_model(
        inputs["model"],
        split["X_test"],
        split["y_test"],
        task,
        X_train=split["X_train"],
        y_train=split["y_train"],
    )
    fields = (
        "rmse", "mae", "r2", "max_error", "pearson_r",
        "train_rmse", "train_r2", "train_pearson_r", "r2_gap",
        "accuracy", "f1_macro",
    )
    metrics: dict[str, float] = {}
    for name in fields:
        value = getattr(report, name, None)
        if isinstance(value, (int, float)):
            metrics[name] = float(value)
    if not metrics:
        raise ValueError(
            "ml.evaluate: the report carried none of the expected "
            "numeric metric fields -- refusing to fabricate any"
        )
    return {"metrics": metrics}


# -- ml.applicability ------------------------------------------------------


def _run_ml_applicability(
    inputs: dict[str, Any], params: dict[str, Any]
) -> dict[str, Any]:
    import numpy as np

    from pharmaml.ml.applicability import leverage_williams

    split: dict[str, Any] = inputs["split"]
    result = leverage_williams(
        inputs["model"],
        split["X_train"],
        split["y_train"],
        split["X_test"],
        residual_limit=float(params.get("residual_limit", 3.0)),
    )

    def _bool_list(values: Any) -> list[bool]:
        return [bool(v) for v in np.asarray(values).tolist()]

    block: dict[str, Any] = {
        "n_train": int(result.n_train),
        "n_features": int(result.n_features),
        "leverage_threshold": float(result.leverage_threshold),
        "residual_limit": float(result.residual_limit),
        "train_inside": _bool_list(result.train_inside),
        "train_inside_count": int(np.asarray(result.train_inside).sum()),
        "train_leverage": [float(v) for v in
                           np.asarray(result.train_leverage).tolist()],
    }
    if result.test_leverage is not None:
        block["test_leverage"] = [
            float(v) for v in np.asarray(result.test_leverage).tolist()
        ]
    if result.test_inside is not None:
        block["test_inside"] = _bool_list(result.test_inside)
        block["test_inside_count"] = int(
            np.asarray(result.test_inside).sum()
        )
    return {"ad_report": block}


# -- ml.shap ----------------------------------------------------------------


def _run_ml_shap(
    inputs: dict[str, Any], params: dict[str, Any]
) -> dict[str, Any]:
    import numpy as np

    from pharmaml.ml.explain import shap_summary

    split: dict[str, Any] = inputs["split"]
    summary = shap_summary(inputs["model"], split["X_train"])
    mean_abs = np.asarray(summary.mean_abs).ravel().tolist()
    return {"shap_summary": {
        "names": list(summary.names),
        "mean_abs": [float(v) for v in mean_abs],
        "n_features": len(summary.names),
        "n_samples": int(np.asarray(summary.values).shape[0])
        if summary.values is not None else None,
        "note": (
            "the full SHAP values matrix stays in-process; the "
            "serialised answer carries the bar chart's own numbers"
        ),
    }}


# -- admet.scorecard ----------------------------------------------------------


def _run_admet_scorecard(
    inputs: dict[str, Any], params: dict[str, Any]
) -> dict[str, Any]:
    import pandas as pd

    from pharmaml.ml.admet import (
        LOW_PERFORMANCE_THRESHOLD,
        low_confidence_endpoints,
        summarize_molecule,
    )

    frame: pd.DataFrame = inputs["dataset"]
    smiles_column = str(params.get("smiles_column", "smiles"))
    if smiles_column not in frame.columns:
        raise ValueError(
            f"admet.scorecard: no {smiles_column!r} column to score"
        )
    molecules: list[dict[str, Any]] = []
    invalid: list[dict[str, Any]] = []
    physchem_rows: list[dict[str, float]] = []
    radial_rows: list[dict[str, float]] = []
    valid_count = 0
    for index, raw in enumerate(frame[smiles_column]):
        smiles = str(raw).strip()
        try:
            card = summarize_molecule(smiles)
        except Exception as exc:  # noqa: BLE001 — per-row verdict
            if len(invalid) < _MAX_REPORT_ROWS:
                invalid.append({
                    "row": index,
                    "smiles": smiles,
                    "error": f"{type(exc).__name__}: {exc}",
                })
            continue
        valid_count += 1
        physchem = {
            str(k): float(v) for k, v in card["physchem"].items()
            if isinstance(v, (int, float)) and not isinstance(v, bool)
        }
        radial = {
            str(k): float(v) for k, v in card["radial"].items()
            if isinstance(v, (int, float)) and not isinstance(v, bool)
        }
        if len(molecules) < _MAX_REPORT_ROWS:
            molecules.append({
                "smiles": smiles,
                "radial": radial,
                "low_confidence_endpoints": list(
                    card["low_confidence_endpoints"]
                ),
            })
        if physchem:
            physchem_rows.append(physchem)
        if radial:
            radial_rows.append(radial)

    def _mean(rows: list[dict[str, float]]) -> dict[str, float]:
        if not rows:
            return {}
        keys = sorted({k for row in rows for k in row})
        return {
            key: round(
                sum(row.get(key, 0.0) for row in rows) / len(rows), 6
            )
            for key in keys
        }

    n_total = len(frame)
    return {"admet_report": {
        "n_molecules": n_total,
        "n_valid": valid_count,
        "n_invalid": n_total - valid_count,
        "invalid_rows": invalid,
        "molecules": molecules,
        "molecules_note": (
            "the first "
            f"{_MAX_REPORT_ROWS} valid rows are listed verbatim; "
            "the means below cover every valid row"
        ),
        "physchem_mean": _mean(physchem_rows),
        "radial_mean": _mean(radial_rows),
        "radial_axes": {
            "logp": "lower is better",
            "qed": "higher is better",
        },
        "low_confidence_endpoints": low_confidence_endpoints(),
        "low_performance_threshold": LOW_PERFORMANCE_THRESHOLD,
        "provenance": {
            "backend": "pharmaml.ml.admet",
            "shipped_ensembles": 0,
            "note": (
                "the 41 TDC-trained chemprop ensembles are NOT shipped; "
                "the radial axes use the offline physchem stand-ins "
                "(logP/QED) and every value is a model estimate, never "
                "an experimental fact"
            ),
        },
    }}


# -- report.generate ---------------------------------------------------------


# -- docking.score -----------------------------------------------------

_MAX_MD_GROUPS = 8
_MAX_MD_METRICS = 8


def _run_docking_score(
    inputs: dict[str, Any], params: dict[str, Any]
) -> dict[str, Any]:
    import math

    import numpy as np
    import pandas as pd

    from pharmaml.docking.scoring import (
        consensus_rescore,
        ligand_efficiency_series,
    )

    frame: pd.DataFrame = inputs["dataset"]
    label_column = str(params.get("label_column", "ligand"))
    affinity_column = str(params.get("affinity_column", "best_lowest_energy"))
    atoms_column = str(params.get("atoms_column", "num_heavy_atoms"))
    evidence_columns = [
        c.strip()
        for c in str(params.get("evidence_columns", "")).split(",")
        if c.strip()
    ]
    missing = [
        c for c in (affinity_column, atoms_column) if c not in frame.columns
    ]
    if missing:
        raise ValueError(
            f"docking.score: missing columns {missing} "
            f"(found {list(frame.columns)})"
        )
    absent = [c for c in evidence_columns if c not in frame.columns]
    if absent:
        raise ValueError(
            f"docking.score: evidence columns {absent} not in the frame "
            f"(found {list(frame.columns)})"
        )
    if label_column in evidence_columns:
        raise ValueError(
            f"docking.score: the label column {label_column!r} cannot be "
            "an evidence column"
        )

    invalid_rows: list[dict[str, Any]] = []
    n_invalid = 0
    n_duplicate_rows = 0
    first_index: dict[str, int] = {}
    first_scores: dict[str, tuple[float, int]] = {}
    labels_in_frame = (
        [str(v) for v in frame[label_column]]
        if label_column in frame.columns else None
    )

    def _invalid(index: int, label: str, reason: str) -> None:
        nonlocal n_invalid
        n_invalid += 1
        if len(invalid_rows) < _MAX_REPORT_ROWS:
            invalid_rows.append(
                {"row": index, "ligand": label, "reason": reason}
            )

    affinities = frame[affinity_column].tolist()
    atoms_values = frame[atoms_column].tolist()
    for index, (raw_affinity, raw_atoms) in enumerate(
        zip(affinities, atoms_values, strict=False)
    ):
        label = (
            labels_in_frame[index]
            if labels_in_frame is not None else f"row-{index}"
        )
        try:
            affinity = float(raw_affinity)
        except (TypeError, ValueError):
            _invalid(index, label, "affinity is not a number")
            continue
        if not math.isfinite(affinity):
            _invalid(index, label, "affinity is not finite")
            continue
        try:
            atom_value = float(raw_atoms)
        except (TypeError, ValueError):
            _invalid(index, label, "heavy-atom count is not a number")
            continue
        if (
            not math.isfinite(atom_value)
            or atom_value != int(atom_value)
            or int(atom_value) <= 0
        ):
            _invalid(
                index, label,
                "heavy-atom count must be a positive whole number, "
                f"got {raw_atoms!r}",
            )
            continue
        atoms = int(atom_value)
        if label in first_index:
            previous = first_scores[label]
            if previous == (affinity, atoms):
                n_duplicate_rows += 1
            else:
                _invalid(
                    index, label,
                    f"conflicting repeat for ligand {label!r} (first "
                    f"score {previous[0]:.3f} kcal/mol, {previous[1]} atoms)",
                )
            continue
        first_index[label] = index
        first_scores[label] = (affinity, atoms)

    if not first_index:
        raise ValueError(
            "docking.score: no valid ligand rows to score "
            f"({n_invalid} invalid)"
        )
    labels = sorted(first_index, key=lambda name: first_index[name])
    indices = [first_index[name] for name in labels]
    scored_frame = pd.DataFrame(
        {
            "ligand": labels,
            affinity_column: [first_scores[name][0] for name in labels],
            atoms_column: [first_scores[name][1] for name in labels],
        }
    )
    for column in evidence_columns:
        if column in scored_frame.columns:
            continue  # affinity/atoms columns are already numeric here
        scored_frame[column] = pd.to_numeric(
            frame[column].iloc[indices], errors="coerce"
        ).to_numpy()
    efficiencies = ligand_efficiency_series(
        scored_frame, affinity_column, atoms_column
    )
    consensus = None
    if evidence_columns:
        consensus = consensus_rescore(scored_frame, evidence_columns)

    rows: list[dict[str, Any]] = []
    for position, label in enumerate(labels):
        entry: dict[str, Any] = {
            "ligand": label,
            "affinity_kcal_mol": float(first_scores[label][0]),
            "num_heavy_atoms": int(first_scores[label][1]),
            "ligand_efficiency": float(efficiencies.iloc[position]),
        }
        if consensus is not None:
            value = float(consensus.iloc[position])
            entry["consensus"] = value if math.isfinite(value) else None
        rows.append(entry)
    ordered = sorted(
        rows,
        key=lambda row: (-row["ligand_efficiency"], str(row["ligand"])),
    )
    le_values = [row["ligand_efficiency"] for row in rows]
    scalars: dict[str, Any] = {
        "best_ligand_efficiency": float(max(le_values)),
        "mean_ligand_efficiency": float(np.mean(le_values)),
        "median_ligand_efficiency": float(np.median(le_values)),
        "best_affinity_kcal_mol": float(
            min(row["affinity_kcal_mol"] for row in rows)
        ),
    }
    if consensus is not None:
        consensus_values = [
            row["consensus"] for row in rows if row.get("consensus") is not None
        ]
        scalars["max_consensus"] = (
            float(max(consensus_values)) if consensus_values else None
        )
        scalars["mean_consensus"] = (
            float(np.mean(consensus_values)) if consensus_values else None
        )
    return {"docking_report": {
        "schema": "pharmaml-docking-score/1",
        "backend": "pharmaml.docking.scoring.ligand_efficiency_series",
        "columns": {
            "label": label_column,
            "affinity": affinity_column,
            "atoms": atoms_column,
        },
        "n_rows": int(frame.shape[0]),
        "n_ligands": len(rows),
        "n_invalid": int(n_invalid),
        "n_duplicate_rows": int(n_duplicate_rows),
        "invalid_rows": invalid_rows,
        "evidence_columns": evidence_columns,
        "top_ligands": ordered[:_MAX_REPORT_ROWS],
        "scalars": scalars,
        "notes": [
            ("ligand efficiency = |affinity| / heavy-atom count "
            "(kcal/mol per heavy atom)"),
            ("consensus scores use the scoring backend's min-max "
            "normalisation; energy/affinity-named columns default to "
            "lower-is-better"),
            ("invalid rows and conflicting ligand repeats are counted and "
            "listed; identical repeats are deduplicated"),
            ("no docking engine binary runs here: the table is the "
            "exported campaign summary"),
        ],
    }}


# -- md.timeseries -----------------------------------------------------


def _run_md_timeseries(
    inputs: dict[str, Any], params: dict[str, Any]
) -> dict[str, Any]:
    import math

    import numpy as np
    import pandas as pd

    from pharmaml.md.study import metric_correlations
    from pharmaml.md.xvg import XvgSeries

    frame: pd.DataFrame = inputs["dataset"]
    time_column = str(params.get("time_column", "time"))
    group_column = str(params.get("group_column", "ligand"))
    requested = [
        c.strip()
        for c in str(params.get("metric_columns", "")).split(",")
        if c.strip()
    ]
    if time_column not in frame.columns:
        raise ValueError(
            f"md.timeseries: missing time column {time_column!r} "
            f"(found {list(frame.columns)})"
        )
    if frame.shape[0] < 2:
        raise ValueError("md.timeseries: at least two frame rows are needed")
    has_group = bool(group_column) and group_column in frame.columns
    excluded = {time_column}
    if has_group:
        excluded.add(group_column)
    if requested:
        absent = [c for c in requested if c not in frame.columns]
        if absent:
            raise ValueError(
                f"md.timeseries: metric columns {absent} not in the frame "
                f"(found {list(frame.columns)})"
            )
        metric_columns = [c for c in requested if c not in excluded]
    else:
        metric_columns = []
        for column in frame.columns:
            name = str(column)
            if name in excluded:
                continue
            numeric = pd.to_numeric(frame[column], errors="coerce")
            values = numeric.to_numpy(dtype=float)
            if int(np.isfinite(values).sum()) > 0:
                metric_columns.append(name)
    metric_columns = metric_columns[:_MAX_MD_METRICS]
    if not metric_columns:
        raise ValueError(
            "md.timeseries: no numeric metric column found besides the time "
            "and group columns"
        )
    time_values = pd.to_numeric(
        frame[time_column], errors="coerce"
    ).to_numpy(dtype=float)
    finite_time = np.isfinite(time_values)
    n_time_missing = int((~finite_time).sum())
    if has_group:
        group_keys = [str(v) for v in frame[group_column]]
        groups: list[str] = []
        for key in group_keys:
            if key not in groups:
                groups.append(key)
        n_groups_total = len(groups)
        analysed = groups[:_MAX_MD_GROUPS]
        masks = {
            group: np.asarray(
                [key == group for key in group_keys], dtype=bool
            ) & finite_time
            for group in analysed
        }
    else:
        n_groups_total = 1
        analysed = ["all"]
        masks = {"all": finite_time}

    metric_arrays = {
        column: pd.to_numeric(frame[column], errors="coerce").to_numpy(
            dtype=float
        )
        for column in metric_columns
    }
    group_reports: list[dict[str, Any]] = []
    for group in analysed:
        mask = masks[group]
        n_frames = int(mask.sum())
        if n_frames == 0:
            group_reports.append({
                "group": group,
                "n_frames": 0,
                "series": [],
                "correlations": None,
                "correlation_note": (
                    "no rows with a finite time value in this group"
                ),
            })
            continue
        times = time_values[mask]
        order = np.argsort(times, kind="stable")
        times = times[order]
        series_entries: list[dict[str, Any]] = []
        series_map: dict[str, XvgSeries] = {}
        for column in metric_columns:
            values = metric_arrays[column][mask][order]
            finite = np.isfinite(values)
            n_finite = int(finite.sum())
            if n_finite == 0:
                series_entries.append({
                    "name": column,
                    "n_finite": 0,
                    "n_missing": int(values.size),
                    "mean": None,
                    "std": None,
                    "min": None,
                    "max": None,
                    "final": None,
                })
                continue
            finite_values = values[finite]
            series_entries.append({
                "name": column,
                "n_finite": n_finite,
                "n_missing": int(values.size - n_finite),
                "mean": float(np.mean(finite_values)),
                "std": float(np.std(finite_values)),
                "min": float(np.min(finite_values)),
                "max": float(np.max(finite_values)),
                "final": float(finite_values[-1]),
            })
            series_map[column] = XvgSeries(
                time=times,
                values=np.where(finite, values, np.nan),
                source=group,
                label=column,
            )
        correlation = None
        correlation_note = (
            "guarded Pearson correlation across the group's frames; null "
            "entries are constant or NaN-bearing series (undefined, not zero)"
        )
        result = metric_correlations(series_map)
        if result is None:
            correlation_note = (
                "no correlation block: fewer than two metrics with finite "
                "values in this group"
            )
        else:
            labels_out, matrix = result
            correlation = {
                "labels": [str(label) for label in labels_out],
                "matrix": [
                    [
                        None if not math.isfinite(float(v)) else float(v)
                        for v in row
                    ]
                    for row in np.asarray(matrix, dtype=float)
                ],
            }
        group_reports.append({
            "group": group,
            "n_frames": n_frames,
            "series": series_entries,
            "correlations": correlation,
            "correlation_note": correlation_note,
        })
    return {"md_report": {
        "schema": "pharmaml-md-timeseries/1",
        "backend": "pharmaml.md.study.metric_correlations",
        "time_column": time_column,
        "group_column": group_column if has_group else None,
        "n_rows": int(frame.shape[0]),
        "n_time_missing": n_time_missing,
        "n_groups_total": n_groups_total,
        "groups_analyzed": list(analysed),
        "groups_truncated": n_groups_total > len(analysed),
        "metrics": metric_columns,
        "groups": group_reports,
        "notes": [
            ("per-series stats use finite observations only; std is the "
            "population standard deviation (ddof=0) and final is the last "
            "finite value in time order"),
            ("correlations are guarded Pearson values across a group's "
            "frames; constant or NaN-bearing series yield null, never zero"),
            ("no trajectory file is read and no MDAnalysis engine runs "
            "here: the table is the exported per-frame analysis"),
        ],
    }}


def _run_pkpd_nca(
    inputs: dict[str, Any], params: dict[str, Any]
) -> dict[str, Any]:
    import math

    import numpy as np
    import pandas as pd

    from pharmaml.pharma.pk import nca_summary

    frame: pd.DataFrame = inputs["dataset"]
    time_column = str(params.get("time_column", "time"))
    conc_column = str(params.get("conc_column", "conc"))
    group_column = str(params.get("group_column", ""))
    if time_column not in frame.columns:
        raise ValueError(
            f"pkpd.nca: missing time column {time_column!r} "
            f"(found {list(frame.columns)})"
        )
    if conc_column not in frame.columns:
        raise ValueError(
            f"pkpd.nca: missing concentration column {conc_column!r} "
            f"(found {list(frame.columns)})"
        )
    if frame.shape[0] < 2:
        raise ValueError("pkpd.nca: at least two rows are needed")
    has_group = bool(group_column) and group_column in frame.columns
    time_values = pd.to_numeric(
        frame[time_column], errors="coerce"
    ).to_numpy(dtype=float)
    conc_values = pd.to_numeric(
        frame[conc_column], errors="coerce"
    ).to_numpy(dtype=float)
    if has_group:
        group_keys = [str(v) for v in frame[group_column]]
        groups: list[str] = []
        for key in group_keys:
            if key not in groups:
                groups.append(key)
        n_groups_total = len(groups)
        analysed = groups[:_MAX_MD_GROUPS]
    else:
        n_groups_total = 1
        analysed = ["all"]
        group_keys = ["all"] * len(frame)
    group_reports: list[dict[str, Any]] = []
    for group in analysed:
        mask = np.asarray(
            [key == group for key in group_keys], dtype=bool
        )
        times = time_values[mask]
        concs = conc_values[mask]
        finite = np.isfinite(times) & np.isfinite(concs)
        n_samples = int(finite.sum())
        if n_samples < 2:
            group_reports.append({
                "group": group,
                "n_samples": n_samples,
                "auc": None,
                "aucm": None,
                "mrt": None,
                "c_max": None,
                "t_max": None,
                "half_life_terminal": None,
                "note": "fewer than two finite (time, conc) samples",
            })
            continue
        try:
            summary = nca_summary(
                times[finite].tolist(), concs[finite].tolist()
            )
        except Exception as exc:  # noqa: BLE001
            group_reports.append({
                "group": group,
                "n_samples": n_samples,
                "error": f"{type(exc).__name__}: {exc}",
            })
            continue
        group_reports.append({
            "group": group,
            "n_samples": n_samples,
            "auc": float(summary.auc),
            "aucm": float(summary.aucm),
            "mrt": (
                float(summary.mrt)
                if math.isfinite(float(summary.mrt)) else None
            ),
            "c_max": float(summary.c_max),
            "t_max": float(summary.t_max),
            "half_life_terminal": (
                float(summary.half_life_terminal)
                if math.isfinite(float(summary.half_life_terminal))
                else None
            ),
        })
    return {"pkpd_report": {
        "schema": "pharmaml-pkpd-nca/1",
        "backend": "pharmaml.pharma.pk.nca_summary",
        "time_column": time_column,
        "conc_column": conc_column,
        "group_column": group_column if has_group else None,
        "n_rows": int(frame.shape[0]),
        "n_groups_total": n_groups_total,
        "groups_analyzed": list(analysed),
        "groups_truncated": n_groups_total > len(analysed),
        "groups": group_reports,
        "notes": [
            ("NCA uses the backend's own trapezoidal AUC (linear) and "
            "the terminal-phase secant through the last two positive "
            "samples"),
            ("groups with fewer than two finite samples are reported, "
            "never silently dropped"),
            ("no ODE or NLME engine runs here: the table is the "
            "exported concentration-time data"),
        ],
    }}


def _run_pkpd_scenario(
    inputs: dict[str, Any], params: dict[str, Any]
) -> dict[str, Any]:
    import math

    import numpy as np
    import pandas as pd

    from pharmaml.pkpd.compartments import bateman, superposition

    frame: pd.DataFrame = inputs["dataset"]
    scenario_column = str(params.get("scenario_column", "scenario"))
    dose_column = str(params.get("dose_column", "dose"))
    tau_column = str(params.get("tau_column", "tau"))
    n_doses_column = str(params.get("n_doses_column", "n_doses"))
    ka = float(params.get("ka", 1.0))
    ke = float(params.get("ke", 0.1))
    volume = float(params.get("volume", 1.0))
    t_end = float(params.get("t_end", 48.0))
    dt = float(params.get("dt", 0.5))
    if t_end <= 0:
        raise ValueError("pkpd.scenario: t_end must be positive")
    if dt <= 0:
        raise ValueError("pkpd.scenario: dt must be positive")
    if volume <= 0:
        raise ValueError("pkpd.scenario: volume must be positive")
    for col, name in (
        (dose_column, "dose"), (tau_column, "tau"),
        (n_doses_column, "n_doses"),
    ):
        if col not in frame.columns:
            raise ValueError(
                f"pkpd.scenario: missing {name} column {col!r} "
                f"(found {list(frame.columns)})"
            )
    if frame.shape[0] < 1:
        raise ValueError("pkpd.scenario: at least one scenario row is needed")
    times = np.arange(0.0, t_end + dt / 2.0, dt, dtype=float)
    has_scenario = (
        scenario_column in frame.columns and bool(scenario_column)
    )
    doses = pd.to_numeric(
        frame[dose_column], errors="coerce"
    ).to_numpy(dtype=float)
    taus = pd.to_numeric(
        frame[tau_column], errors="coerce"
    ).to_numpy(dtype=float)
    n_dosess = pd.to_numeric(
        frame[n_doses_column], errors="coerce"
    ).to_numpy(dtype=float)
    scenario_reports: list[dict[str, Any]] = []
    for i in range(len(frame)):
        if has_scenario:
            name = str(frame[scenario_column].iloc[i])
        else:
            name = f"scenario-{i + 1}"
        dose = float(doses[i])
        tau = float(taus[i])
        n_doses = round(n_dosess[i]) if math.isfinite(n_dosess[i]) else 0
        if not math.isfinite(dose) or dose <= 0:
            scenario_reports.append({
                "scenario": name,
                "n_doses": n_doses,
                "error": "dose must be a finite positive number",
            })
            continue
        if not math.isfinite(tau) or tau <= 0:
            scenario_reports.append({
                "scenario": name,
                "n_doses": n_doses,
                "error": "tau must be a finite positive number",
            })
            continue
        if n_doses < 1:
            scenario_reports.append({
                "scenario": name,
                "tau": tau,
                "n_doses": n_doses,
                "error": "n_doses must be >= 1",
            })
            continue
        dose_per_volume = dose / volume

        def single(t_arr, _dose_per_volume: float = dose_per_volume):
            arr = np.asarray(t_arr, dtype=float).reshape(-1)
            out = np.zeros_like(arr, dtype=float)
            mask = arr >= 0
            if mask.any():
                out[mask] = np.asarray(
                    bateman(_dose_per_volume, ka, ke, arr[mask]), dtype=float
                ).reshape(-1)
            return out

        try:
            profile = np.asarray(
                superposition(times, single, tau, n_doses), dtype=float
            ).reshape(-1)
        except Exception as exc:  # noqa: BLE001
            scenario_reports.append({
                "scenario": name,
                "tau": tau,
                "n_doses": n_doses,
                "error": f"{type(exc).__name__}: {exc}",
            })
            continue
        finite_profile = np.isfinite(profile)
        if not finite_profile.any():
            scenario_reports.append({
                "scenario": name,
                "tau": tau,
                "n_doses": n_doses,
                "error": "non-finite profile",
            })
            continue
        cmax = float(np.nanmax(profile))
        tmax = float(times[int(np.nanargmax(profile))])
        # Equivalent composite trapezoidal rule without depending on the
        # NumPy stub exposing a version-specific trapezoid alias.
        auc = float(np.sum((profile[:-1] + profile[1:]) * np.diff(times)) / 2.0)
        trough = float(profile[-1]) if math.isfinite(float(profile[-1])) else None
        scenario_reports.append({
            "scenario": name,
            "dose": dose,
            "tau": tau,
            "n_doses": n_doses,
            "ka": ka,
            "ke": ke,
            "volume": volume,
            "t_end": t_end,
            "c_max": cmax,
            "t_max": tmax,
            "auc": auc,
            "trough": trough,
        })
    return {"scenario_report": {
        "schema": "pharmaml-pkpd-scenario/1",
        "backend": "pharmaml.pharma.pk.scenario_summary",
        "ka": ka,
        "ke": ke,
        "volume": volume,
        "t_end": t_end,
        "dt": dt,
        "n_scenarios": len(frame),
        "scenarios": scenario_reports,
        "notes": [
            ("comparison uses the backend's own one-compartment oral "
            "(Bateman) model with superposition"),
            ("scenarios with non-positive tau or n_doses < 1 are "
            "reported, never silently dropped"),
            ("no ODE solver or NLME engine runs here"),
        ],
    }}


def _run_report_generate(
    inputs: dict[str, Any], params: dict[str, Any]
) -> dict[str, Any]:
    import uuid

    import pandas as pd

    from pharmaml.viz.report import save_pdf_report

    metrics: dict[str, float] = dict(inputs.get("metrics") or {})
    tables: dict[str, pd.DataFrame] = {}
    if metrics:
        tables["metrics"] = pd.DataFrame(
            sorted(metrics.items(), key=lambda kv: kv[0]),
            columns=["metric", "value"],
        )
    shap = inputs.get("shap_summary")
    if isinstance(shap, dict) and shap.get("names"):
        frame = pd.DataFrame({
            "feature": shap["names"],
            "mean_abs_shap": shap["mean_abs"],
        }).sort_values("mean_abs_shap", ascending=False)
        tables["shap_top"] = frame.head(_MAX_REPORT_ROWS).reset_index(
            drop=True
        )
    ad = inputs.get("ad_report")
    if isinstance(ad, dict):
        tables["applicability_domain"] = pd.DataFrame(
            [
                ("n_train", ad.get("n_train")),
                ("n_features", ad.get("n_features")),
                ("leverage_threshold h*", ad.get("leverage_threshold")),
                ("train_inside_count", ad.get("train_inside_count")),
                ("test_inside_count", ad.get("test_inside_count")),
            ],
            columns=["field", "value"],
        )
    admet = inputs.get("admet_report")
    if isinstance(admet, dict):
        tables["admet_scorecard"] = pd.DataFrame(
            [
                ("n_molecules", admet.get("n_molecules")),
                ("n_valid", admet.get("n_valid")),
                ("n_invalid", admet.get("n_invalid")),
                (
                    "low_performance_threshold",
                    admet.get("low_performance_threshold"),
                ),
            ],
            columns=["field", "value"],
        )
    docking = inputs.get("docking_report")
    if isinstance(docking, dict):
        scalars = docking.get("scalars") or {}
        summary_rows = [
            ("n_rows", docking.get("n_rows")),
            ("n_ligands", docking.get("n_ligands")),
            ("n_invalid", docking.get("n_invalid")),
            ("n_duplicate_rows", docking.get("n_duplicate_rows")),
        ]
        summary_rows.extend(
            (key, scalars.get(key))
            for key in (
                "best_ligand_efficiency",
                "mean_ligand_efficiency",
                "median_ligand_efficiency",
                "best_affinity_kcal_mol",
                "max_consensus",
            )
            if scalars.get(key) is not None
        )
        tables["docking_score"] = pd.DataFrame(
            summary_rows, columns=["field", "value"]
        )
        top = docking.get("top_ligands") or []
        if top:
            tables["docking_top_ligands"] = pd.DataFrame(
                top[:_MAX_REPORT_ROWS]
            )
    md = inputs.get("md_report")
    if isinstance(md, dict):
        md_rows: list[dict[str, Any]] = []
        for group in md.get("groups") or []:
            for series in group.get("series") or []:
                md_rows.append({
                    "group": group.get("group"),
                    "metric": series.get("name"),
                    "n_finite": series.get("n_finite"),
                    "mean": series.get("mean"),
                    "std": series.get("std"),
                    "final": series.get("final"),
                })
        if md_rows:
            tables["md_timeseries"] = pd.DataFrame(
                md_rows[:_MAX_REPORT_ROWS]
            )
    pkpd = inputs.get("pkpd_report")
    if isinstance(pkpd, dict):
        pkpd_rows: list[dict[str, Any]] = []
        for group in pkpd.get("groups") or []:
            pkpd_rows.append({
                "group": group.get("group"),
                "n_samples": group.get("n_samples"),
                "auc": group.get("auc"),
                "mrt": group.get("mrt"),
                "c_max": group.get("c_max"),
                "t_max": group.get("t_max"),
                "half_life_terminal": group.get("half_life_terminal"),
            })
        if pkpd_rows:
            tables["pkpd_nca"] = pd.DataFrame(
                pkpd_rows[:_MAX_REPORT_ROWS]
            )
    scenario = inputs.get("scenario_report")
    if isinstance(scenario, dict):
        scenario_rows: list[dict[str, Any]] = []
        for row in scenario.get("scenarios") or []:
            scenario_rows.append({
                "scenario": row.get("scenario"),
                "dose": row.get("dose"),
                "tau": row.get("tau"),
                "n_doses": row.get("n_doses"),
                "c_max": row.get("c_max"),
                "t_max": row.get("t_max"),
                "auc": row.get("auc"),
                "trough": row.get("trough"),
            })
        if scenario_rows:
            tables["pkpd_scenario"] = pd.DataFrame(
                scenario_rows[:_MAX_REPORT_ROWS]
            )
    out_dir = Path(tempfile.gettempdir()) / "pharmaml-workflow-reports"
    out_dir.mkdir(parents=True, exist_ok=True)
    scratch = out_dir / f"build-{uuid.uuid4().hex}.pdf"
    written = save_pdf_report(
        figures={},
        tables=tables,
        metrics=metrics,
        out_path=scratch,
        title=str(params.get("title", "PharmaML workflow report")),
        subtitle="the lightweight workflow engine's run record",
    )
    digest = hashlib.sha256(written.read_bytes()).hexdigest()
    # content-addressed: the backend's PDF builds are byte-
    # deterministic for equal inputs, so the same content lands at
    # the same path — the artifact digest is stable across same-seed
    # runs and the bytes PERSIST (a temp-dir context would leave a
    # ghost path pointing at deleted bytes)
    final = out_dir / f"workflow-report-{digest[:16]}.pdf"
    if final.exists():
        final.unlink()
    scratch.rename(final)
    size = final.stat().st_size
    return {"report": {
        "path": str(final),
        "sha256": digest,
        "bytes": int(size),
        "note": (
            "the artifact's bytes persist at a content-addressed path "
            "under the session's tempdir (the local/offline guarantee "
            "keeps the file off the wire); the digest + size ride the "
            "lineage"
        ),
    }}


#: The runner table (step_id -> the uniform runner contract).
STEP_RUNNERS: dict[
    str, Callable[[dict[str, Any], dict[str, Any]], dict[str, Any]]
] = {
    "dataset.import": _run_dataset_import,
    "chem.standardize": _run_chem_standardize,
    "chem.descriptors": _run_chem_descriptors,
    "ml.split": _run_ml_split,
    "ml.feature_selection": _run_ml_feature_selection,
    "ml.train": _run_ml_train,
    "ml.evaluate": _run_ml_evaluate,
    "ml.applicability": _run_ml_applicability,
    "ml.shap": _run_ml_shap,
    "admet.scorecard": _run_admet_scorecard,
    "docking.score": _run_docking_score,
    "md.timeseries": _run_md_timeseries,
    "pkpd.nca": _run_pkpd_nca,
    "pkpd.scenario": _run_pkpd_scenario,
    "report.generate": _run_report_generate,
}

# keep the registry <-> runner tables honest against each other
assert set(STEP_RUNNERS) == set(STEP_REGISTRY), (
    "every registered step must carry exactly one runner"
)
