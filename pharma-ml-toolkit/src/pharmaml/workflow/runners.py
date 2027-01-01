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

    import pandas as pd

    from pharmaml.pkpd.compartments import scenario_summary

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
        try:
            summary = scenario_summary(
                dose, tau, n_doses,
                ka=ka, ke=ke, volume=volume,
                t_end=t_end, dt=dt,
            )
        except Exception as exc:  # noqa: BLE001
            scenario_reports.append({
                "scenario": name,
                "tau": tau,
                "n_doses": n_doses,
                "error": f"{type(exc).__name__}: {exc}",
            })
            continue
        scenario_reports.append({
            "scenario": name,
            "dose": summary.dose,
            "tau": summary.tau,
            "n_doses": summary.n_doses,
            "ka": summary.ka,
            "ke": summary.ke,
            "volume": summary.volume,
            "t_end": summary.t_end,
            "c_max": summary.c_max,
            "t_max": summary.t_max,
            "auc": summary.auc,
            "trough": summary.trough,
        })
    return {"scenario_report": {
        "schema": "pharmaml-pkpd-scenario/1",
        "backend": "pharmaml.pkpd.compartments.scenario_summary",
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


def _file_fingerprint(path: Any) -> dict[str, Any] | None:
    """Bounded provenance fingerprint of one input/output file."""
    import hashlib

    try:
        target = Path(str(path))
        if not target.is_file():
            return None
        digest = hashlib.sha256()
        with target.open("rb") as handle:
            for chunk in iter(lambda: handle.read(1024 * 1024), b""):
                digest.update(chunk)
        return {
            "path": str(target),
            "bytes": int(target.stat().st_size),
            "sha256": digest.hexdigest(),
        }
    except OSError:
        return None


def _run_docking_vina(
    inputs: dict[str, Any], params: dict[str, Any]
) -> dict[str, Any]:
    import math
    import uuid

    from pharmaml.docking.parsing import parse_vina_output
    from pharmaml.docking.workflow import engine_argv, run_vina

    receptor = str(params.get("receptor", "")).strip()
    ligand = str(params.get("ligand", "")).strip()
    if not receptor or not ligand:
        raise ValueError(
            "docking.vina: receptor and ligand PDBQT paths are required"
        )
    out_path = str(params.get("out_path", "")).strip()
    if not out_path:
        out_dir = Path(tempfile.gettempdir()) / "pharmaml-workflow-vina"
        out_dir.mkdir(parents=True, exist_ok=True)
        out_path = str(out_dir / f"vina-{uuid.uuid4().hex[:12]}.pdbqt")
    center = (
        float(params.get("center_x", 0.0)),
        float(params.get("center_y", 0.0)),
        float(params.get("center_z", 0.0)),
    )
    size = (
        float(params.get("size_x", 20.0)),
        float(params.get("size_y", 20.0)),
        float(params.get("size_z", 20.0)),
    )
    if any(not math.isfinite(v) for v in (*center, *size)):
        raise ValueError("docking.vina: the search box values must be finite")
    if any(v <= 0 for v in size):
        raise ValueError("docking.vina: the search box sizes must be positive")
    exhaustiveness = int(params.get("exhaustiveness", 8))
    num_modes = int(params.get("num_modes", 9))
    timeout_s = float(params.get("timeout_s", 3600.0))
    if exhaustiveness < 1:
        raise ValueError("docking.vina: exhaustiveness must be >= 1")
    if num_modes < 1:
        raise ValueError("docking.vina: num_modes must be >= 1")
    if timeout_s <= 0:
        raise ValueError("docking.vina: timeout_s must be positive")
    seed = int(params.get("seed", 42))
    vina_bin = str(params.get("vina_bin", "vina")).strip() or "vina"
    engine_dir = str(params.get("engine_dir", "")).strip() or None

    result = run_vina(
        receptor,
        ligand,
        out_path,
        center=center,
        size=size,
        exhaustiveness=exhaustiveness,
        num_modes=num_modes,
        seed=seed,
        vina_bin=vina_bin,
        timeout_s=timeout_s,
        engine_dir=engine_dir,
    )
    if not result.ok:
        raise ValueError(
            f"docking.vina: {result.error or 'the Vina run failed'}"
        )
    if result.log_file is None:
        raise ValueError(
            "docking.vina: successful Vina execution did not provide an output pose path"
        )
    poses = parse_vina_output(result.log_file)
    ordered = sorted(poses, key=lambda p: (p.affinity, p.mode))
    best = ordered[0]
    executable: str | None = None
    try:
        prefix = engine_argv(vina_bin, engine_dir)
        executable = str(prefix[0]) if prefix else None
    except Exception:  # noqa: BLE001 - provenance stays None, not invented
        executable = None
    return {"vina_report": {
        "provenance": {
            "executable": executable,
            "receptor": _file_fingerprint(receptor),
            "ligand": _file_fingerprint(ligand),
            "output": _file_fingerprint(result.log_file),
            "note": (
                "sha-256 of the exact bytes read/written; the executable "
                "path is what the docking backend resolved"
            ),
        },
        "schema": "pharmaml-workflow-vina/1",
        "backend": (
            "pharmaml.docking.workflow.run_vina, "
            "pharmaml.docking.parsing.parse_vina_output"
        ),
        "receptor": receptor,
        "ligand": ligand,
        "out_path": str(result.log_file),
        "n_poses": len(poses),
        "best_affinity": float(best.affinity),
        "poses": [
            {
                "mode": int(p.mode),
                "affinity": float(p.affinity),
                "rmsd_lb": float(p.rmsd_lb),
                "rmsd_ub": float(p.rmsd_ub),
            }
            for p in ordered[:_MAX_REPORT_ROWS]
        ],
        "seconds": float(result.seconds),
        "box": {"center": list(center), "size": list(size)},
        "settings": {
            "exhaustiveness": exhaustiveness,
            "num_modes": num_modes,
            "seed": seed,
        },
        "notes": [
            ("the real Vina executable was launched; the pose table is "
             "Vina's own output parsed verbatim"),
            ("affinities are Vina's predicted estimates in kcal/mol, never "
             "experimental facts; no pose validity or docking accuracy is "
             "claimed"),
        ],
    }}


def _run_md_trajectory(
    inputs: dict[str, Any], params: dict[str, Any]
) -> dict[str, Any]:
    import math

    import numpy as np

    from pharmaml.md.metrics import (
        radius_of_gyration_trajectory,
        rmsd_trajectory,
    )
    from pharmaml.md.readers import load_trajectory
    from pharmaml.md.study import metric_correlations
    from pharmaml.md.xvg import XvgSeries

    topology_path = str(params.get("topology_path", "")).strip()
    if not topology_path:
        raise ValueError("md.trajectory: topology_path is required")
    trajectory_path = str(params.get("trajectory_path", "")).strip() or None
    max_frames = int(params.get("max_frames", 1000))
    if max_frames < 1:
        raise ValueError("md.trajectory: max_frames must be >= 1")
    traj = load_trajectory(
        topology_path, trajectory_path, max_frames=max_frames
    )
    try:
        from importlib import metadata

        mda_version: str | None = metadata.version("MDAnalysis")
    except Exception:  # noqa: BLE001 - version unknown is recorded as None
        mda_version = None
    times = np.asarray(traj.time, dtype=float)
    n_frames = int(traj.coords.shape[0])
    n_atoms = int(traj.coords.shape[1])
    arrays = {
        "rmsd": np.asarray(rmsd_trajectory(traj), dtype=float),
        "rg": np.asarray(radius_of_gyration_trajectory(traj), dtype=float),
    }
    series_entries: list[dict[str, Any]] = []
    series_map: dict[str, XvgSeries] = {}
    for name, values in arrays.items():
        finite = np.isfinite(values)
        n_finite = int(finite.sum())
        if n_finite == 0:
            series_entries.append({
                "name": name,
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
            "name": name,
            "n_finite": n_finite,
            "n_missing": int(values.size - n_finite),
            "mean": float(np.mean(finite_values)),
            "std": float(np.std(finite_values)),
            "min": float(np.min(finite_values)),
            "max": float(np.max(finite_values)),
            "final": float(finite_values[-1]),
        })
        if values.size == times.size:
            series_map[name] = XvgSeries(
                time=times,
                values=np.where(finite, values, np.nan),
                source="all",
                label=name,
            )
    correlation = None
    correlation_note = (
        "guarded Pearson correlation across the trajectory's frames; "
        "null entries are constant or NaN-bearing series (undefined, "
        "not zero)"
    )
    if len(series_map) < 2 or n_frames < 2:
        correlation_note = (
            "no correlation block: fewer than two metrics with finite "
            "values or fewer than two frames"
        )
    else:
        result = metric_correlations(series_map)
        if result is None:
            correlation_note = (
                "no correlation block: fewer than two metrics with finite "
                "values"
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
    return {"md_report": {
        "schema": "pharmaml-md-trajectory/1",
        "backend": "pharmaml.md.readers.load_trajectory",
        "topology_path": topology_path,
        "trajectory_path": trajectory_path,
        "provenance": {
            "files": [
                fp for fp in (
                    _file_fingerprint(topology_path),
                    _file_fingerprint(trajectory_path)
                    if trajectory_path else None,
                ) if fp is not None
            ],
            "mdanalysis_version": mda_version,
            "note": (
                "sha-256 of the exact trajectory/topology files read "
                "and the installed MDAnalysis version"
            ),
        },
        "n_atoms": n_atoms,
        "n_frames": n_frames,
        "n_rows": n_frames,
        "n_groups_total": 1,
        "groups_analyzed": ["all"],
        "groups_truncated": False,
        "metrics": ["rmsd", "rg"],
        "groups": [{
            "group": "all",
            "n_frames": n_frames,
            "series": series_entries,
            "correlations": correlation,
            "correlation_note": correlation_note,
        }],
        "notes": [
            ("the trajectory files are read by the MD readers over "
             "MDAnalysis; no synthetic positions are substituted"),
            ("RMSD is measured against the first frame after optimal "
             "superposition; Rg is the unweighted geometric radius of "
             "gyration"),
            ("guarded Pearson correlations across frames; constant or "
             "NaN-bearing series yield null, never zero"),
        ],
    }}


def _run_pkpd_ode(
    inputs: dict[str, Any], params: dict[str, Any]
) -> dict[str, Any]:
    import numpy as np

    from pharmaml.pkpd.ode import DosingEvent, solve_ode

    route = str(params.get("route", "iv")).strip().lower()
    if route not in ("iv", "oral"):
        raise ValueError("pkpd.ode: route must be 'iv' or 'oral'")
    cl = float(params.get("cl", 3.0))
    volume = float(params.get("volume", 20.0))
    ka = float(params.get("ka", 1.0))
    dose = float(params.get("dose", 100.0))
    tau = float(params.get("tau", 12.0))
    n_doses = int(params.get("n_doses", 3))
    t_end = float(params.get("t_end", 48.0))
    dt = float(params.get("dt", 0.5))
    if cl <= 0 or volume <= 0:
        raise ValueError("pkpd.ode: cl and volume must be positive")
    if route == "oral" and ka <= 0:
        raise ValueError(
            "pkpd.ode: ka must be positive for the oral route"
        )
    if dose <= 0 or tau <= 0:
        raise ValueError("pkpd.ode: dose and tau must be positive")
    if n_doses < 1:
        raise ValueError("pkpd.ode: n_doses must be >= 1")
    if t_end <= 0 or dt <= 0:
        raise ValueError("pkpd.ode: t_end and dt must be positive")
    last_dose_time = (n_doses - 1) * tau
    if last_dose_time > t_end + 1e-12:
        raise ValueError(
            f"pkpd.ode: the last dose at t={last_dose_time:g} h lies "
            f"after t_end={t_end:g} h"
        )
    n_points = int(np.floor(t_end / dt + 1e-9)) + 1
    if n_points > 2000:
        raise ValueError(
            f"pkpd.ode: the output grid has {n_points} points -- the cap "
            "is 2000 (raise dt or lower t_end)"
        )
    times = np.arange(n_points, dtype=float) * dt
    ke = cl / volume
    events = [
        DosingEvent(time=float(i * tau), amount=dose, compartment=0)
        for i in range(n_doses)
    ]
    if route == "iv":
        y0: list[float] = [0.0]

        def rhs(t: float, y: Any) -> list[float]:
            return [-ke * y[0]]

        model = "one_compartment_iv"
        parameters: dict[str, float] = {
            "cl": cl, "volume": volume, "ke": ke,
        }
        state_index = 0
    else:
        y0 = [0.0, 0.0]

        def rhs(t: float, y: Any) -> list[float]:
            return [-ka * y[0], ka * y[0] - ke * y[1]]

        model = "one_compartment_oral"
        parameters = {"cl": cl, "volume": volume, "ke": ke, "ka": ka}
        state_index = 1
    solution = solve_ode(rhs, times, y0, events)
    conc = np.asarray(solution.states[:, state_index], dtype=float) / volume
    c_max = float(np.max(conc))
    t_max = float(times[int(np.argmax(conc))])
    from pharmaml.pharma.pk import auc_trapezoid

    auc = float(auc_trapezoid(times, conc, method="linear"))
    trough = float(conc[-1])
    return {"ode_report": {
        "schema": "pharmaml-workflow-ode/1",
        "backend": "pharmaml.pkpd.ode.solve_ode",
        "model": model,
        "route": route,
        "parameters": parameters,
        "regimen": {"dose": dose, "tau": tau, "n_doses": n_doses},
        "t_end": t_end,
        "dt": dt,
        "n_points": int(times.size),
        "n_steps": int(solution.n_steps),
        "n_rejected": int(solution.n_rejected),
        "method": solution.method,
        "c_max": c_max,
        "t_max": t_max,
        "auc": auc,
        "trough": trough,
        "series": [
            {"time": float(t), "conc": float(c)}
            for t, c in zip(times, conc, strict=False)
        ],
        "notes": [
            ("the PK/PD backend's own ODE integrator runs with real "
             "dosing events (bolus doses on the output grid)"),
            ("linear one-compartment model; exposure numbers are model "
             "outputs, never measured patient data"),
            ("AUC is the trapezoidal integral over the output grid and "
             "trough is the last grid concentration"),
        ],
    }}


def _run_pkpd_nlme(
    inputs: dict[str, Any], params: dict[str, Any]
) -> dict[str, Any]:
    import math

    import numpy as np
    import pandas as pd

    from pharmaml.pkpd.population import SubjectObservations, fit_nlme

    frame: pd.DataFrame = inputs["dataset"]
    time_col = str(params.get("time_column", "time"))
    conc_col = str(params.get("conc_column", "conc"))
    subject_col = str(params.get("subject_column", "ligand"))
    for col, name in (
        (time_col, "time"), (conc_col, "concentration"),
        (subject_col, "subject"),
    ):
        if col not in frame.columns:
            raise ValueError(
                f"pkpd.nlme: missing {name} column {col!r} "
                f"(found {list(frame.columns)})"
            )
    route = str(params.get("route", "iv")).strip().lower()
    if route not in ("iv", "oral"):
        raise ValueError("pkpd.nlme: route must be 'iv' or 'oral'")
    dose = float(params.get("dose", 20.0))
    volume = float(params.get("volume", 20.0))
    if dose <= 0 or volume <= 0:
        raise ValueError("pkpd.nlme: dose and volume must be positive")
    error_model = str(params.get("error_model", "additive")).strip().lower()
    if error_model not in ("additive", "proportional", "combined"):
        raise ValueError(
            "pkpd.nlme: error_model must be 'additive', 'proportional' "
            "or 'combined'"
        )
    outer_maxiter = int(params.get("outer_maxiter", 200))
    if outer_maxiter < 1:
        raise ValueError("pkpd.nlme: outer_maxiter must be >= 1")

    def _floats(raw: Any) -> list[float]:
        if isinstance(raw, (list, tuple)):
            return [float(v) for v in raw]
        text = str(raw).strip()
        if not text:
            return []
        return [float(v) for v in text.split(",")]

    if route == "iv":
        default_theta = [math.log(2.0)]
        default_omega = [0.05]
    else:
        default_theta = [math.log(1.0), math.log(3.0)]
        default_omega = [0.05, 0.05]
    default_sigma = [0.05, 0.05] if error_model == "combined" else [0.05]
    theta0 = _floats(params.get("theta0", "")) or default_theta
    omega0 = _floats(params.get("omega0", "")) or default_omega
    sigma0 = _floats(params.get("sigma0", "")) or default_sigma
    if len(theta0) != len(default_theta) or len(omega0) != len(default_omega):
        raise ValueError(
            f"pkpd.nlme: the {route} route needs {len(default_theta)} "
            f"theta0 value(s) and {len(default_omega)} omega0 value(s)"
        )

    dose_column = str(params.get("dose_column", "")).strip()
    weight_column = str(params.get("weight_column", "")).strip()
    reference_weight_kg = float(params.get("reference_weight_kg", 70.0))
    if not math.isfinite(reference_weight_kg) or reference_weight_kg <= 0:
        raise ValueError(
            "pkpd.nlme: reference_weight_kg must be a positive number"
        )
    for col, name in ((dose_column, "dose"), (weight_column, "weight")):
        if col and col not in frame.columns:
            raise ValueError(
                f"pkpd.nlme: missing {name} column {col!r} "
                f"(found {list(frame.columns)})"
            )
    if weight_column and route != "iv":
        raise ValueError(
            "pkpd.nlme: weight_column uses the iv allometric scaling "
            "(volume ~ weight, clearance ~ weight**0.75) and is not "
            "implemented for the oral route"
        )
    dose_raw = (
        pd.to_numeric(frame[dose_column], errors="coerce").to_numpy(dtype=float)
        if dose_column else None
    )
    weight_raw = (
        pd.to_numeric(frame[weight_column], errors="coerce").to_numpy(dtype=float)
        if weight_column else None
    )
    raw_times = pd.to_numeric(frame[time_col], errors="coerce").to_numpy(
        dtype=float
    )
    raw_concs = pd.to_numeric(frame[conc_col], errors="coerce").to_numpy(
        dtype=float
    )
    raw_subjects = [str(v) for v in frame[subject_col]]
    order: list[str] = []
    rows_by_subject: dict[str, list[int]] = {}
    for i, subj in enumerate(raw_subjects):
        if subj not in rows_by_subject:
            order.append(subj)
            rows_by_subject[subj] = []
        rows_by_subject[subj].append(i)

    def _subject_value(
        raw: Any, idx: list[int], label: str, subj: str
    ) -> float:
        finite = [float(raw[i]) for i in idx if math.isfinite(float(raw[i]))]
        if not finite:
            raise ValueError(
                f"pkpd.nlme: subject {subj!r} has no finite {label} value"
            )
        if any(abs(v - finite[0]) > 1e-9 for v in finite[1:]):
            raise ValueError(
                f"pkpd.nlme: subject {subj!r} has conflicting {label} values "
                "across its rows"
            )
        if finite[0] <= 0:
            raise ValueError(
                f"pkpd.nlme: subject {subj!r} {label} must be positive"
            )
        return finite[0]

    subjects: list[SubjectObservations] = []
    skipped_subjects: list[str] = []
    n_invalid_rows = 0
    for subj in order:
        idx = [
            i for i in rows_by_subject[subj]
            if math.isfinite(raw_times[i]) and math.isfinite(raw_concs[i])
        ]
        n_invalid_rows += len(rows_by_subject[subj]) - len(idx)
        if len(idx) < 2:
            skipped_subjects.append(subj)
            continue
        ordered = sorted(idx, key=lambda i: raw_times[i])
        subj_dose = (
            _subject_value(dose_raw, ordered, "dose", subj)
            if dose_raw is not None else dose
        )
        subj_weight = (
            _subject_value(weight_raw, ordered, "weight", subj)
            if weight_raw is not None else reference_weight_kg
        )
        times_s = raw_times[ordered].copy()
        values_s = raw_concs[ordered].copy()
        if dose_raw is not None or weight_raw is not None:
            scale = dose / subj_dose
            if weight_raw is not None:
                rel_weight = subj_weight / reference_weight_kg
                times_s = times_s * (rel_weight ** -0.25)
                scale = scale * rel_weight
            values_s = values_s * scale
        subjects.append(SubjectObservations(
            times=times_s,
            values=values_s,
            covariates={
                "dose": float(subj_dose),
                "weight_kg": float(subj_weight),
            },
        ))
    if not subjects:
        raise ValueError(
            "pkpd.nlme: no subject has at least two finite samples "
            f"(subjects seen: {order})"
        )

    if route == "iv":
        def predict(theta: Any, eta: Any, times: Any) -> Any:
            t = np.asarray(times, dtype=float)
            ke = np.exp(theta[0] + eta[0]) / volume
            return dose / volume * np.exp(-ke * t)
    else:
        def predict(theta: Any, eta: Any, times: Any) -> Any:
            t = np.asarray(times, dtype=float)
            ka = np.exp(theta[0] + eta[0])
            cl = np.exp(theta[1] + eta[1])
            ke = cl / volume
            gap = ka - ke
            if abs(gap) < 1e-9:
                return dose * ka * t * np.exp(-ke * t) / volume
            return (
                dose * ka / (volume * gap)
                * (np.exp(-ke * t) - np.exp(-ka * t))
            )

    fit = fit_nlme(
        predict,
        subjects,
        theta0,
        omega0,
        error_model=error_model,
        sigma0=sigma0,
        outer_maxiter=outer_maxiter,
    )
    if route == "iv":
        estimates = {"cl": float(np.exp(fit.theta[0]))}
    else:
        estimates = {
            "ka": float(np.exp(fit.theta[0])),
            "cl": float(np.exp(fit.theta[1])),
        }
    return {"nlme_report": {
        "schema": "pharmaml-workflow-nlme/1",
        "backend": "pharmaml.pkpd.population.fit_nlme",
        "route": route,
        "model": (
            "one_compartment_iv" if route == "iv"
            else "one_compartment_oral"
        ),
        "error_model": error_model,
        "n_subjects": int(fit.n_subjects),
        "n_obs": int(fit.n_obs),
        "n_subjects_skipped": len(skipped_subjects),
        "n_invalid_rows": int(n_invalid_rows),
        "covariates": {
            "dose_column": dose_column or None,
            "weight_column": weight_column or None,
            "reference_weight_kg": (
                reference_weight_kg if weight_column else None
            ),
            "dose_normalized": bool(dose_column),
            "allometric": (
                "volume ~ weight, clearance ~ weight**0.75 (iv only)"
                if weight_column else None
            ),
            "note": (
                "per-subject dose scales the observations by dose/D_i "
                "(exact for the linear models); the iv weight covariate "
                "uses allometric scaling of volume and clearance"
                if (dose_column or weight_column)
                else "no per-subject covariates supplied"
            ),
        },
        "estimates": estimates,
        "theta": [float(v) for v in fit.theta],
        "omega_diag": [float(v) for v in fit.omega_diag],
        "sigma": [float(v) for v in fit.sigma],
        "objf": float(fit.objf),
        "log_lik": float(fit.log_lik),
        "aic": float(fit.aic),
        "bic": float(fit.bic),
        "standard_errors": (
            None if fit.standard_errors is None
            else [float(v) for v in fit.standard_errors]
        ),
        "notes": [
            ("the fit is the PK/PD backend's own FOCEi-lite population "
             "engine over the rows present in the table"),
            ("diagonal IIV only, finite-difference eta gradients, no "
             "censoring: the backend's documented honest boundary"),
            ("estimates are model estimates over the supplied data, "
             "never experimental facts; rows with non-finite time or "
             "concentration are dropped per subject and counted"),
            ("per-subject dose is an exact dose-normalization for the "
             "linear models; the weight covariate (iv route only) uses "
             "volume ~ weight and clearance ~ weight**0.75"),
        ],
    }}


def _clean_records(frame: Any) -> list[dict[str, Any]]:
    """JSON-safe records: numpy scalars to Python, NaN/inf to None."""
    import math

    import numpy as np

    out: list[dict[str, Any]] = []
    for row in frame.to_dict("records"):
        clean: dict[str, Any] = {}
        for key, value in row.items():
            if isinstance(value, (float, np.floating)):
                value = float(value)
                if not math.isfinite(value):
                    value = None
            elif hasattr(value, "item"):
                value = value.item()
            clean[str(key)] = value
        out.append(clean)
    return out


# -- chem.similarity ---------------------------------------------------


def _run_chem_similarity(
    inputs: dict[str, Any], params: dict[str, Any]
) -> dict[str, Any]:
    from pharmaml.chem.similarity import similarity_scan

    frame = inputs["dataset"]
    smiles_column = str(params.get("smiles_column", "smiles"))
    if smiles_column not in frame.columns:
        raise ValueError(
            f"chem.similarity: no {smiles_column!r} column in the frame "
            f"(found {list(frame.columns)})"
        )
    raw_refs = params.get("reference_smiles", "")
    if isinstance(raw_refs, (list, tuple)):
        reference = [str(s).strip() for s in raw_refs if str(s).strip()]
    else:
        reference = [
            s.strip() for s in str(raw_refs).split(",") if s.strip()
        ]
    if not reference:
        raise ValueError(
            "chem.similarity: reference_smiles is empty -- give one or "
            "more comma-separated SMILES to scan for"
        )
    threshold = float(params.get("threshold", 0.9))
    if not 0.0 <= threshold <= 1.0:
        raise ValueError(
            "chem.similarity: threshold must be within [0, 1]"
        )
    fingerprint = str(params.get("fingerprint", "rdkit"))
    if fingerprint not in ("rdkit", "morgan"):
        raise ValueError(
            "chem.similarity: fingerprint must be 'rdkit' or 'morgan'"
        )
    n_bits = int(params.get("n_bits", 2048))
    radius = int(params.get("radius", 2))
    target = [str(s) for s in frame[smiles_column]]
    pairs = similarity_scan(
        reference,
        target,
        threshold=threshold,
        fingerprint=fingerprint,  # type: ignore[arg-type]
        n_bits=n_bits,
        radius=radius,
    )
    preview = (
        _clean_records(pairs.head(_MAX_REPORT_ROWS))
        if len(pairs) else []
    )
    return {"similarity_report": {
        "schema": "pharmaml-similarity-scan/1",
        "backend": "pharmaml.chem.similarity.similarity_scan",
        "settings": {
            "smiles_column": smiles_column,
            "n_reference": len(reference),
            "threshold": threshold,
            "fingerprint": fingerprint,
            "n_bits": n_bits,
            "radius": radius,
        },
        "counts": {
            "n_reference": len(reference),
            "n_target": len(target),
            "n_pairs": len(pairs),
        },
        "top_pairs": preview,
        "notes": [
            ("Tanimoto similarity over the backend's own fingerprints; "
             "pairs below the threshold are dropped by the backend"),
            ("the report carries the pair count and a bounded preview of "
             "the top pairs, not the whole matrix"),
            ("RDKit is required; its typed DependencyError fails this "
             "node verbatim"),
        ],
    }}


# -- chem.scaffold_network ---------------------------------------------


def _run_chem_scaffold_network(
    inputs: dict[str, Any], params: dict[str, Any]
) -> dict[str, Any]:
    from pharmaml.ml.scaffold_network import (
        build_scaffold_network,
        scaffold_network_summary,
    )

    frame = inputs["dataset"]
    smiles_column = str(params.get("smiles_column", "smiles"))
    if smiles_column not in frame.columns:
        raise ValueError(
            f"chem.scaffold_network: no {smiles_column!r} column in the "
            f"frame (found {list(frame.columns)})"
        )
    network = build_scaffold_network(frame[smiles_column].tolist())
    summary = scaffold_network_summary(network)
    return {"scaffold_report": {
        "schema": summary["schema"],
        "backend":
            "pharmaml.ml.scaffold_network.build_scaffold_network",
        "n_input": summary["n_input"],
        "n_valid": summary["n_valid"],
        "n_acyclic": summary["n_acyclic"],
        "n_invalid": summary["n_invalid"],
        "n_murcko_nodes": summary["n_murcko_nodes"],
        "n_generic_nodes": summary["n_generic_nodes"],
        "n_edges": summary["n_edges"],
        "top_scaffolds": summary["top_scaffolds"],
        "top_edges": summary["top_edges"],
        "invalid_rows": summary["invalid_rows"],
        "notes": [summary["note"]],
    }}


# -- chem.sar -----------------------------------------------------------


def _run_chem_sar(
    inputs: dict[str, Any], params: dict[str, Any]
) -> dict[str, Any]:
    import math

    import pandas as pd

    from pharmaml.ml.sar import activity_cliffs, matched_pairs, mmp_deltas

    frame = inputs["dataset"]
    smiles_column = str(params.get("smiles_column", "smiles"))
    activity_column = str(params.get("activity_column", "pIC50"))
    for name, column in (
        ("smiles", smiles_column), ("activity", activity_column),
    ):
        if column not in frame.columns:
            raise ValueError(
                f"chem.sar: missing {name} column {column!r} "
                f"(found {list(frame.columns)})"
            )
    min_shared = int(params.get("min_shared", 0))
    min_delta = float(params.get("min_delta", 1.0))
    min_pairs = int(params.get("min_pairs", 1))
    # honest invalid-row accounting: rows the backend's documented
    # contract drops (empty/non-string SMILES or non-finite activity)
    activities = pd.to_numeric(
        frame[activity_column], errors="coerce"
    ).to_numpy(dtype=float)
    n_invalid = 0
    for smiles, activity in zip(
        frame[smiles_column].tolist(), activities, strict=False
    ):
        if (
            not isinstance(smiles, str)
            or not smiles.strip()
            or not math.isfinite(float(activity))
        ):
            n_invalid += 1
    pairs = matched_pairs(
        frame, smiles_column, activity_column, min_shared=min_shared
    )
    cliffs = activity_cliffs(
        frame, smiles_column, activity_column, min_delta=min_delta
    )
    deltas = mmp_deltas(
        frame, smiles_column, activity_column, min_pairs=min_pairs
    )
    return {"sar_report": {
        "schema": "pharmaml-sar/1",
        "backend":
            "pharmaml.ml.sar.matched_pairs, activity_cliffs, mmp_deltas",
        "settings": {
            "smiles_column": smiles_column,
            "activity_column": activity_column,
            "min_shared": min_shared,
            "min_delta": min_delta,
            "min_pairs": min_pairs,
        },
        "n_rows": int(frame.shape[0]),
        "n_invalid_rows": int(n_invalid),
        "n_pairs": len(pairs),
        "n_cliffs": len(cliffs.pairs),
        "n_transformations": len(deltas),
        "summary": cliffs.summary(),
        "top_pairs": (
            _clean_records(pairs.head(_MAX_REPORT_ROWS))
            if len(pairs) else []
        ),
        "top_cliffs": (
            _clean_records(cliffs.pairs.head(_MAX_REPORT_ROWS))
            if len(cliffs.pairs) else []
        ),
        "top_deltas": (
            _clean_records(deltas.head(_MAX_REPORT_ROWS))
            if len(deltas) else []
        ),
        "notes": [
            ("MMP/cliffs/deltas use the backend's pure-Python "
             "fragmentation over the toolkit molecular graph (no RDKit)"),
            ("rows with empty/unparsable SMILES or non-finite activity "
             "are dropped by the backend contract and counted here"),
        ],
    }}


# -- ml.mpo -------------------------------------------------------------


def _run_ml_mpo(
    inputs: dict[str, Any], params: dict[str, Any]
) -> dict[str, Any]:
    import json

    from pharmaml.ml.mpo import score_mpo

    frame = inputs["dataset"]
    smiles_column = str(params.get("smiles_column", "smiles"))
    raw = params.get("constraints", "")
    if isinstance(raw, str):
        text = raw.strip()
        if not text:
            raise ValueError(
                "ml.mpo: constraints is empty -- give a JSON list of "
                "property constraints"
            )
        try:
            constraints = json.loads(text)
        except json.JSONDecodeError as exc:
            raise ValueError(
                f"ml.mpo: constraints is not valid JSON ({exc})"
            ) from exc
    else:
        constraints = raw
    if not isinstance(constraints, list) or not constraints:
        raise ValueError(
            "ml.mpo: constraints must be a non-empty JSON list"
        )
    result = score_mpo(
        frame, constraints, smiles_column=smiles_column
    )
    return {"mpo_report": {
        "schema": result["schema"],
        "backend": result["backend"],
        "smiles_column": smiles_column,
        "constraints": result["constraints"],
        "n_rows": result["n_rows"],
        "n_valid": result["n_valid"],
        "n_invalid": result["n_invalid"],
        "n_feasible": result["n_feasible"],
        "invalid_rows": result["invalid_rows"],
        "rows_truncated": result["rows_truncated"],
        "best": result["best"],
        "top_rows": result["rows"][:_MAX_REPORT_ROWS],
        "notes": result["notes"],
    }}


# -- ml.active_learning -------------------------------------------------


def _run_ml_active_learning(
    inputs: dict[str, Any], params: dict[str, Any]
) -> dict[str, Any]:
    import pandas as pd

    from pharmaml.ml.active_learning import (
        QUERY_STRATEGIES,
        ActiveLearningLoop,
    )

    frame = inputs["dataset"]
    smiles_column = str(params.get("smiles_column", "smiles"))
    target_column = str(params.get("target_column", "pIC50"))
    id_column = str(params.get("id_column", "ligand"))
    strategy = str(params.get("strategy", "uncertainty"))
    if strategy not in QUERY_STRATEGIES:
        raise ValueError(
            f"ml.active_learning: unknown strategy {strategy!r}; one of "
            f"{QUERY_STRATEGIES}"
        )
    if target_column not in frame.columns:
        raise ValueError(
            f"ml.active_learning: missing target column "
            f"{target_column!r} (found {list(frame.columns)})"
        )
    pool_fraction = float(params.get("pool_fraction", 0.5))
    if not 0.0 < pool_fraction < 1.0:
        raise ValueError(
            "ml.active_learning: pool_fraction must be within (0, 1)"
        )
    n_query = int(params.get("n_query", 5))
    if n_query < 1:
        raise ValueError("ml.active_learning: n_query must be >= 1")
    random_state = int(params.get("random_state", 42))
    requested = [
        c.strip()
        for c in str(params.get("feature_columns", "")).split(",")
        if c.strip()
    ]
    excluded = {target_column}
    if smiles_column in frame.columns:
        excluded.add(smiles_column)
    if id_column and id_column in frame.columns:
        excluded.add(id_column)
    if requested:
        absent = [c for c in requested if c not in frame.columns]
        if absent:
            raise ValueError(
                f"ml.active_learning: feature columns {absent} not in the "
                f"frame (found {list(frame.columns)})"
            )
        feature_columns = [c for c in requested if c not in excluded]
    else:
        feature_columns = [
            str(c) for c in frame.columns
            if str(c) not in excluded
            and pd.api.types.is_numeric_dtype(frame[c])
        ]
    if not feature_columns:
        raise ValueError(
            "ml.active_learning: no numeric feature column found besides "
            "the target and identity columns"
        )
    if len(frame) < 2:
        raise ValueError(
            "ml.active_learning: at least two rows are needed (a labeled "
            "set and a pool)"
        )
    shuffled = frame.sample(
        frac=1.0, random_state=random_state
    ).reset_index(drop=True)
    n_pool = max(1, round(len(shuffled) * pool_fraction))
    n_pool = min(n_pool, len(shuffled) - 1)
    pool = shuffled.iloc[:n_pool].copy()
    labeled = shuffled.iloc[n_pool:].reset_index(drop=True)
    if target_column in pool.columns:
        pool = pool.drop(columns=[target_column])
    loop = ActiveLearningLoop(
        labeled,
        pool,
        feature_columns=list(feature_columns),
        target_column=target_column,
        smiles_column=(
            smiles_column if smiles_column in frame.columns else None
        ),
        id_column=(
            id_column
            if id_column and id_column in frame.columns else None
        ),
        random_state=random_state,
    )
    batch = loop.query(n_query=n_query, strategy=strategy)
    candidates = _clean_records(batch)
    return {"active_learning_report": {
        "schema": "pharmaml-active-learning/1",
        "backend":
            "pharmaml.ml.active_learning.ActiveLearningLoop.query",
        "strategy": strategy,
        "settings": {
            "smiles_column": smiles_column,
            "target_column": target_column,
            "id_column": id_column,
            "feature_columns": list(feature_columns),
            "n_query": n_query,
            "pool_fraction": pool_fraction,
            "random_state": random_state,
        },
        "counts": {
            "n_rows": int(frame.shape[0]),
            "n_labeled": int(labeled.shape[0]),
            "n_pool": int(pool.shape[0]),
            "n_candidates": len(batch),
        },
        "n_candidates": len(batch),
        "candidates": candidates,
        "notes": [
            ("labels come only from the labeled rows; the pool target "
             "column is ignored and no experimental label is fabricated"),
            "the pool split is a deterministic seeded holdout",
            ("importing assay labels and retraining is the engine's "
             "separate interactive loop, not run by this one-shot query "
             "step"),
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
    similarity = inputs.get("similarity_report")
    if isinstance(similarity, dict):
        counts = similarity.get("counts") or {}
        tables["similarity_scan"] = pd.DataFrame(
            [
                ("n_reference", counts.get("n_reference")),
                ("n_target", counts.get("n_target")),
                ("n_pairs", counts.get("n_pairs")),
            ],
            columns=["field", "value"],
        )
        top = similarity.get("top_pairs") or []
        if top:
            tables["similarity_top_pairs"] = pd.DataFrame(
                top[:_MAX_REPORT_ROWS]
            )
    scaffold = inputs.get("scaffold_report")
    if isinstance(scaffold, dict):
        tables["scaffold_network"] = pd.DataFrame(
            [
                ("n_input", scaffold.get("n_input")),
                ("n_valid", scaffold.get("n_valid")),
                ("n_acyclic", scaffold.get("n_acyclic")),
                ("n_invalid", scaffold.get("n_invalid")),
                ("n_murcko_nodes", scaffold.get("n_murcko_nodes")),
                ("n_generic_nodes", scaffold.get("n_generic_nodes")),
                ("n_edges", scaffold.get("n_edges")),
            ],
            columns=["field", "value"],
        )
        top = scaffold.get("top_scaffolds") or []
        if top:
            tables["scaffold_top_nodes"] = pd.DataFrame(
                top[:_MAX_REPORT_ROWS]
            )
    sar = inputs.get("sar_report")
    if isinstance(sar, dict):
        tables["sar_matched_pairs"] = pd.DataFrame(
            [
                ("n_rows", sar.get("n_rows")),
                ("n_invalid_rows", sar.get("n_invalid_rows")),
                ("n_pairs", sar.get("n_pairs")),
                ("n_cliffs", sar.get("n_cliffs")),
                ("n_transformations", sar.get("n_transformations")),
            ],
            columns=["field", "value"],
        )
        top = sar.get("top_deltas") or []
        if top:
            tables["sar_top_transformations"] = pd.DataFrame(
                top[:_MAX_REPORT_ROWS]
            )
    mpo = inputs.get("mpo_report")
    if isinstance(mpo, dict):
        tables["mpo_summary"] = pd.DataFrame(
            [
                ("n_rows", mpo.get("n_rows")),
                ("n_valid", mpo.get("n_valid")),
                ("n_invalid", mpo.get("n_invalid")),
                ("n_feasible", mpo.get("n_feasible")),
            ],
            columns=["field", "value"],
        )
        top = mpo.get("top_rows") or []
        if top:
            tables["mpo_top_rows"] = pd.DataFrame([
                {
                    "smiles": row.get("smiles"),
                    "score": row.get("score"),
                    "feasible": row.get("feasible"),
                }
                for row in top[:_MAX_REPORT_ROWS]
            ])
    vina = inputs.get("vina_report")
    if isinstance(vina, dict):
        tables["vina_summary"] = pd.DataFrame(
            [
                ("n_poses", vina.get("n_poses")),
                ("best_affinity", vina.get("best_affinity")),
                ("seconds", vina.get("seconds")),
            ],
            columns=["field", "value"],
        )
        poses = vina.get("poses") or []
        if poses:
            tables["vina_poses"] = pd.DataFrame(poses[:_MAX_REPORT_ROWS])
    ode = inputs.get("ode_report")
    if isinstance(ode, dict):
        tables["ode_summary"] = pd.DataFrame(
            [
                ("model", ode.get("model")),
                ("route", ode.get("route")),
                ("c_max", ode.get("c_max")),
                ("t_max", ode.get("t_max")),
                ("auc", ode.get("auc")),
                ("trough", ode.get("trough")),
                ("n_steps", ode.get("n_steps")),
            ],
            columns=["field", "value"],
        )
        series = ode.get("series") or []
        if series:
            tables["ode_series"] = pd.DataFrame(series[:_MAX_REPORT_ROWS])
    nlme = inputs.get("nlme_report")
    if isinstance(nlme, dict):
        rows = [
            ("n_subjects", nlme.get("n_subjects")),
            ("n_obs", nlme.get("n_obs")),
            ("error_model", nlme.get("error_model")),
            ("objf", nlme.get("objf")),
            ("aic", nlme.get("aic")),
            ("bic", nlme.get("bic")),
        ]
        estimates = nlme.get("estimates") or {}
        rows.extend((f"estimate_{k}", v) for k, v in estimates.items())
        tables["nlme_summary"] = pd.DataFrame(
            rows, columns=["field", "value"]
        )
    active = inputs.get("active_learning_report")
    if isinstance(active, dict):
        counts = active.get("counts") or {}
        tables["active_learning_summary"] = pd.DataFrame(
            [
                ("strategy", active.get("strategy")),
                ("n_labeled", counts.get("n_labeled")),
                ("n_pool", counts.get("n_pool")),
                ("n_candidates", active.get("n_candidates")),
            ],
            columns=["field", "value"],
        )
        top = active.get("candidates") or []
        if top:
            tables["active_learning_candidates"] = pd.DataFrame([
                {
                    "id": row.get("id"),
                    "smiles": row.get("smiles"),
                    "predicted": row.get("predicted"),
                    "uncertainty": row.get("uncertainty"),
                    "rationale": row.get("rationale"),
                }
                for row in top[:_MAX_REPORT_ROWS]
            ])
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
    "docking.vina": _run_docking_vina,
    "md.trajectory": _run_md_trajectory,
    "pkpd.ode": _run_pkpd_ode,
    "pkpd.nlme": _run_pkpd_nlme,
    "chem.similarity": _run_chem_similarity,
    "chem.scaffold_network": _run_chem_scaffold_network,
    "chem.sar": _run_chem_sar,
    "ml.mpo": _run_ml_mpo,
    "ml.active_learning": _run_ml_active_learning,
    "report.generate": _run_report_generate,
}

# keep the registry <-> runner tables honest against each other
assert set(STEP_RUNNERS) == set(STEP_REGISTRY), (
    "every registered step must carry exactly one runner"
)
