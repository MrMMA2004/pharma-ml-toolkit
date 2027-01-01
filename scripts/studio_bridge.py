#!/usr/bin/env python3
"""Studio-parity bridge for the Next.js `/api/studio` route.

One stdin -> stdout JSON action dispatcher that wires the remaining retired
GUI features to the public pharmaml APIs:

  dl_train, structures, descriptors, similarity, selfies, scoring,
  pose_rmsd, pocket, receptor_prep, campaign_plan, genetic, rl,
  validation, uncertainty, environment, manifest (build|compare),
  export_docx.

The browser never gets a raw traceback: every expected error returns
{"error": "..."} on stdout with exit code 2. Optional dependencies (torch,
Meeko, python-docx, RDKit, selfies) are imported lazily so an environment
without one reports the actionable toolkit message instead of crashing the
whole bridge.
"""

from __future__ import annotations

import base64
import csv
import io
import json
import math
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

EXIT_OK = 0
EXIT_ERROR = 2
MAX_MOLECULES = 30


def _clean(value: Any) -> Any:
    """Recursively convert numpy/pandas scalars and NaN/inf to strict JSON."""
    if isinstance(value, dict):
        return {str(k): _clean(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_clean(v) for v in value]
    if isinstance(value, float):
        return value if math.isfinite(value) else None
    if isinstance(value, (int, str, bool)) or value is None:
        return value
    # numpy scalars and other exotic objects
    try:
        item = value.item()  # type: ignore[attr-defined]
        if item is value:
            return str(value)
        return _clean(item)
    except Exception:  # noqa: BLE001
        return str(value)


def _require_list(value: Any, name: str) -> list[Any]:
    if not isinstance(value, list):
        raise ValueError(f"{name} must be a list")
    return value


def _require_text(value: Any, name: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{name} must be a non-empty string")
    return value


def _read_csv_text(text: str, name: str = "csv"):
    import pandas as pd

    try:
        frame = pd.read_csv(io.StringIO(text))
    except Exception as exc:  # noqa: BLE001
        raise ValueError(f"{name} is not a readable CSV table: {exc}") from exc
    if frame.empty or frame.columns.empty:
        raise ValueError(f"{name} has no rows or columns")
    if not frame.columns.is_unique:
        raise ValueError(f"{name} has duplicate column names")
    return frame


# --------------------------------------------------------------------------- #
# deep learning
# --------------------------------------------------------------------------- #
def action_dl_train(req: dict[str, Any]) -> dict[str, Any]:
    import numpy as np

    task = req.get("task") or "regression"
    if task not in ("regression", "classification"):
        raise ValueError("task must be 'regression' or 'classification'")
    frame = _read_csv_text(_require_text(req.get("csv"), "csv"))
    target = req.get("target") or str(frame.columns[-1])
    if target not in frame.columns:
        raise ValueError(f"target column {target!r} is not in the CSV")
    raw_features = req.get("features")
    if isinstance(raw_features, list) and raw_features:
        features = [str(f) for f in raw_features]
    else:
        features = []
        for col in frame.columns:
            if col == target:
                continue
            converted = _to_numeric(frame[col])
            if converted.notna().sum() > 0:
                features.append(str(col))
    if not features:
        raise ValueError("no numeric feature columns found")
    missing = [f for f in features if f not in frame.columns]
    if missing:
        raise ValueError("missing feature columns: " + ", ".join(missing))

    X = frame[features].apply(_to_numeric)
    if task == "regression":
        y = _to_numeric(frame[target]).to_numpy(dtype=float)
        keep = np.isfinite(X.to_numpy(dtype=float)).all(axis=1) & np.isfinite(y)
    else:
        y_all = frame[target].astype(str).str.strip()
        keep = np.isfinite(X.to_numpy(dtype=float)).all(axis=1) & (y_all.to_numpy() != "")
        y = y_all.to_numpy()
    X = X.loc[keep].to_numpy(dtype=float)
    y = y[keep]
    if len(y) < 8:
        raise ValueError(f"deep learning needs at least 8 usable rows, got {len(y)}")

    test_size = float(req.get("testSize", 0.2))
    if not 0.0 < test_size < 0.9:
        raise ValueError("testSize must be between 0 and 0.9")
    n_test = max(1, int(round(len(y) * test_size)))
    n_test = min(n_test, len(y) - 2)
    rng = np.random.default_rng(int(req.get("seed", 42)))
    order = rng.permutation(len(y))
    test_idx, train_idx = order[:n_test], order[n_test:]
    X_train, y_train = X[train_idx], y[train_idx]
    X_test, y_test = X[test_idx], y[test_idx]

    hidden_raw = req.get("hiddenLayers") or [32, 16]
    if not isinstance(hidden_raw, list) or not hidden_raw:
        raise ValueError("hiddenLayers must be a non-empty list")
    hidden = tuple(int(v) for v in hidden_raw)
    if any(v < 1 or v > 1024 for v in hidden) or len(hidden) > 8:
        raise ValueError("hiddenLayers must hold 1-8 widths in 1..1024")

    model_kind = req.get("model") or "mlp"
    if model_kind not in ("mlp", "residual"):
        raise ValueError("model must be 'mlp' or 'residual'")
    activation = req.get("activation") or "relu"
    optimizer = req.get("optimizer") or "adam"
    epochs = int(req.get("epochs", 60))
    if not 1 <= epochs <= 1000:
        raise ValueError("epochs must be between 1 and 1000")
    patience = int(req.get("patience", 10))
    batch_size = int(req.get("batch_size", req.get("batchSize", 32)))
    learning_rate = float(req.get("learningRate", 0.001))
    weight_decay = float(req.get("weightDecay", 0.0))
    dropout = float(req.get("dropout", 0.05))
    val_split = float(req.get("valSplit", 0.15))
    batchnorm = bool(req.get("batchnorm", False))
    seed = int(req.get("seed", 42))

    try:
        import torch  # noqa: F401

        torch_available = True
    except Exception:  # noqa: BLE001
        torch_available = False

    engine = "numpy-mlp"
    if torch_available:
        from pharmaml.ml.neural import (
            DeepMLPClassifier,
            DeepMLPRegressor,
            ResidualMLPClassifier,
            ResidualMLPRegressor,
        )

        cls = {
            ("mlp", "regression"): DeepMLPRegressor,
            ("mlp", "classification"): DeepMLPClassifier,
            ("residual", "regression"): ResidualMLPRegressor,
            ("residual", "classification"): ResidualMLPClassifier,
        }[(model_kind, task)]
        model = cls(
            hidden_layers=hidden,
            dropout=dropout,
            activation=activation if activation in ("relu", "tanh", "sigmoid", "gelu") else "relu",
            batchnorm=batchnorm,
            epochs=epochs,
            batch_size=max(2, batch_size) if batchnorm else max(1, batch_size),
            learning_rate=learning_rate,
            weight_decay=weight_decay,
            patience=patience,
            val_split=val_split,
            random_state=seed,
            device="cpu",
        )
        engine = "pytorch-" + ("residual" if model_kind == "residual" else "mlp")
    else:
        if model_kind == "residual":
            raise ValueError(
                "the residual network needs PyTorch; install the toolkit's .[deep] extra "
                "or select the feed-forward MLP"
            )
        if activation not in ("relu", "tanh", "sigmoid", "gelu"):
            raise ValueError("activation must be relu, tanh, sigmoid or gelu")
        if optimizer not in ("adam", "adamw", "sgd", "rmsprop", "adagrad"):
            raise ValueError("optimizer must be adam, adamw, sgd, rmsprop or adagrad")
        from pharmaml.ml.numpy_neural import NumpyMLPClassifier, NumpyMLPRegressor

        cls = NumpyMLPRegressor if task == "regression" else NumpyMLPClassifier
        model = cls(
            hidden_layers=hidden,
            activation=activation,
            optimizer=optimizer,
            learning_rate=learning_rate,
            weight_decay=weight_decay,
            batch_size=max(1, batch_size),
            epochs=epochs,
            patience=patience,
            val_split=val_split,
            dropout=dropout,
            random_state=seed,
        )
        engine = "numpy-mlp"

    started = time.perf_counter()
    model.fit(X_train, y_train)
    elapsed = time.perf_counter() - started
    pred = model.predict(X_test)
    history = _clean(model.history_ if hasattr(model, "history_") else [])
    if not isinstance(history, list):
        history = []
    best_epoch = None
    if history:
        with_val = [h for h in history if isinstance(h, dict) and h.get("val_loss") is not None]
        pool = with_val or history
        best = min(pool, key=lambda h: h.get("val_loss") if h.get("val_loss") is not None else h.get("train_loss", 0.0))
        best_epoch = best.get("epoch")

    metrics: dict[str, Any]
    if task == "regression":
        truth = y_test.astype(float)
        pred_f = pred.astype(float)
        ss_res = float(np.sum((truth - pred_f) ** 2))
        ss_tot = float(np.sum((truth - truth.mean()) ** 2))
        metrics = {
            "r2": 1.0 - ss_res / ss_tot if ss_tot > 0 else 0.0,
            "rmse": float(np.sqrt(np.mean((truth - pred_f) ** 2))),
            "mae": float(np.mean(np.abs(truth - pred_f))),
        }
    else:
        truth = y_test.astype(str)
        pred_s = pred.astype(str)
        metrics = {"accuracy": float(np.mean(truth == pred_s))}
        try:
            classes = [str(c) for c in model.classes_]
            metrics["classes"] = classes
        except Exception:  # noqa: BLE001
            classes = sorted(set(truth.tolist()))
        try:
            proba = model.predict_proba(X_test)
            metrics["meanMaxProbability"] = float(np.mean(np.max(proba, axis=1)))
        except Exception:  # noqa: BLE001
            pass

    preview = []
    for i in range(min(40, len(y_test))):
        row: dict[str, Any] = {"actual": _clean(y_test[i]), "predicted": _clean(pred[i])}
        if task == "classification":
            try:
                row["probability"] = _clean(float(np.max(model.predict_proba(X_test[i:i + 1])[0])))
            except Exception:  # noqa: BLE001
                pass
        preview.append(row)

    return {
        "task": task,
        "engine": engine,
        "torchAvailable": torch_available,
        "model": model_kind,
        "hiddenLayers": list(hidden),
        "features": features,
        "target": target,
        "nTotal": int(len(y)),
        "nTrain": int(len(y_train)),
        "nTest": int(len(y_test)),
        "epochsRun": len(history),
        "bestEpoch": best_epoch,
        "history": history,
        "metrics": metrics,
        "predictions": preview,
        "elapsedSeconds": elapsed,
    }


def _to_numeric(series: Any) -> Any:
    import pandas as pd

    return pd.to_numeric(series, errors="coerce")


# --------------------------------------------------------------------------- #
# RDKit chemistry
# --------------------------------------------------------------------------- #
def _rdkit():
    from rdkit import Chem

    return Chem


def _parse_input_records(text: str) -> list[tuple[str, Any, str | None]]:
    """Return (name, mol_or_None, input_smiles_or_error) records."""
    Chem = _rdkit()
    raw = text.strip()
    if not raw:
        raise ValueError("input text is empty")
    records: list[tuple[str, Any, str | None]] = []
    if "$$$$" in raw or "M  END" in raw:
        blocks = [b for b in raw.split("$$$$") if b.strip()]
        for i, block in enumerate(blocks[:MAX_MOLECULES]):
            block = block.lstrip("\r\n")
            lines = block.splitlines()
            name = lines[0].strip() if lines and "V2000" not in lines[0] and "V3000" not in lines[0] else f"mol_{i + 1}"
            try:
                mol = Chem.MolFromMolBlock(block, sanitize=True)
            except Exception:  # noqa: BLE001
                mol = None
            records.append((name or f"mol_{i + 1}", mol, None))
        return records
    first = raw.splitlines()[0]
    if "," in first and "smiles" in first.lower():
        rows = list(csv.reader(io.StringIO(raw)))
        header = [c.strip().lower() for c in rows[0]]
        s_idx = header.index("smiles") if "smiles" in header else 0
        n_idx = header.index("name") if "name" in header else None
        for i, row in enumerate(rows[1:MAX_MOLECULES + 1]):
            if not row or not any(c.strip() for c in row):
                continue
            smi = row[s_idx].strip() if s_idx < len(row) else ""
            name = row[n_idx].strip() if n_idx is not None and n_idx < len(row) else f"mol_{i + 1}"
            if not smi:
                records.append((name or f"mol_{i + 1}", None, "blank SMILES"))
                continue
            mol = Chem.MolFromSmiles(smi)
            records.append((name or f"mol_{i + 1}", mol, None if mol is not None else f"cannot parse SMILES {smi!r}"))
        return records
    for i, line in enumerate(raw.splitlines()[:MAX_MOLECULES]):
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        parts = line.split(None, 1)
        if len(parts) == 2 and ("," in line or "\t" in line) and "," in parts[0]:
            pass
        smi, _, name = line.partition(" ")
        smi = smi.strip()
        name = name.strip() or f"mol_{i + 1}"
        if not smi:
            continue
        mol = Chem.MolFromSmiles(smi)
        records.append((name, mol, None if mol is not None else f"cannot parse SMILES {smi!r}"))
    return records


def action_structures(req: dict[str, Any]) -> dict[str, Any]:
    import numpy as np
    from rdkit.Chem import AllChem

    Chem = _rdkit()
    text = _require_text(req.get("data"), "data")
    output = req.get("output") or "smiles"
    if output not in ("smiles", "tautomer", "sdf3d"):
        raise ValueError("output must be 'smiles', 'tautomer' or 'sdf3d'")
    records = _parse_input_records(text)
    if not records:
        raise ValueError("no molecule records found in input")

    rows: list[dict[str, Any]] = []
    output_parts: list[str] = []
    n_models = 0

    if output == "sdf3d":
        num_confs = int(req.get("numConfs", 3))
        if not 1 <= num_confs <= 20:
            raise ValueError("numConfs must be between 1 and 20")
        canonicalize = bool(req.get("canonicalize", False))
        total_cap = 30
        for i, (name, mol, err) in enumerate(records):
            if mol is None:
                rows.append({"index": i, "name": name, "input": "", "ok": False, "error": err or "invalid record", "conformers": 0, "atoms": 0})
                continue
            try:
                smi_in = Chem.MolToSmiles(mol)
                work = Chem.MolFromSmiles(smi_in)
                if canonicalize:
                    from pharmaml.chem.standardize import canonicalize_tautomer

                    taut = canonicalize_tautomer(smi_in)
                    work = Chem.MolFromSmiles(taut) or work
                work = Chem.AddHs(work)
                params = AllChem.ETKDGv3()
                params.randomSeed = 0xF00D + i
                cids = list(AllChem.EmbedMultipleConfs(work, numConfs=num_confs, params=params))
                if not cids:
                    raise ValueError("RDKit could not embed any 3D conformer")
                try:
                    AllChem.MMFFOptimizeMoleculeConfs(work, maxIters=200)
                except Exception:  # noqa: BLE001
                    try:
                        AllChem.UFFOptimizeMoleculeConfs(work, maxIters=200)
                    except Exception:  # noqa: BLE001
                        pass
                written = 0
                for cid in cids:
                    if n_models >= total_cap:
                        break
                    work.SetProp("_Name", f"{name}_conf{written + 1}")
                    block = Chem.MolToMolBlock(work, confId=cid)
                    output_parts.append(block.rstrip() + "\n$$$$")
                    written += 1
                    n_models += 1
                rows.append({"index": i, "name": name, "input": smi_in, "ok": True, "error": None, "conformers": written, "atoms": work.GetNumAtoms()})
            except Exception as exc:  # noqa: BLE001
                rows.append({"index": i, "name": name, "input": "", "ok": False, "error": str(exc), "conformers": 0, "atoms": 0})
    else:
        for i, (name, mol, err) in enumerate(records):
            if mol is None:
                rows.append({"index": i, "name": name, "input": "", "output": None, "ok": False, "error": err or "invalid record"})
                continue
            try:
                canonical = Chem.MolToSmiles(mol)
                if output == "smiles":
                    out = canonical
                else:
                    from pharmaml.chem.standardize import canonicalize_tautomer

                    out = canonicalize_tautomer(canonical)
                rows.append({"index": i, "name": name, "input": canonical, "output": out, "ok": True, "error": None})
                output_parts.append(out)
            except Exception as exc:  # noqa: BLE001
                rows.append({"index": i, "name": name, "input": "", "output": None, "ok": False, "error": str(exc)})

    return {
        "output": output,
        "nInput": len(records),
        "nValid": sum(1 for r in rows if r["ok"]),
        "nModels": n_models if output == "sdf3d" else 0,
        "rows": rows,
        "outputText": "\n".join(output_parts) + ("\n" if output_parts else ""),
    }


def action_descriptors(req: dict[str, Any]) -> dict[str, Any]:
    import pandas as pd
    from pharmaml.chem.descriptors import compute_descriptors, compute_maccs

    smiles = [str(s) for s in _require_list(req.get("smiles"), "smiles")]
    if not smiles:
        raise ValueError("pass at least one SMILES")
    if len(smiles) > MAX_MOLECULES:
        raise ValueError(f"at most {MAX_MOLECULES} molecules per request")
    kind = req.get("kind") or "rdkit"
    if kind not in ("rdkit", "maccs"):
        raise ValueError("kind must be 'rdkit' or 'maccs'")
    rows: list[dict[str, Any]] = []
    if kind == "rdkit":
        frame = compute_descriptors(pd.Series(smiles), descriptor_set="rdkit_all", progress=False)
        columns = [str(c) for c in frame.columns if str(c) != "SMILES"]
        kept = set(int(i) for i in frame.index)
        for original_index, row in frame.iterrows():
            values = [_clean(row[c]) for c in columns]
            rows.append({"inputIndex": int(original_index), "smiles": str(row["SMILES"]), "values": values})
        dropped = [i for i in range(len(smiles)) if i not in kept]
    else:
        matrix, valid_idx = compute_maccs(smiles)
        columns = [f"maccs_{i + 1}" for i in range(167)]
        kept = set(int(i) for i in valid_idx)
        for row_i, original_index in enumerate(valid_idx):
            values = [int(v) for v in matrix[row_i].tolist()]
            rows.append({"inputIndex": int(original_index), "smiles": smiles[int(original_index)], "values": values})
        dropped = [i for i in range(len(smiles)) if i not in kept]
    return {
        "kind": kind,
        "nInput": len(smiles),
        "nValid": len(rows),
        "nColumns": len(columns),
        "columns": columns,
        "rows": rows,
        "dropped": [{"index": i, "smiles": smiles[i]} for i in dropped],
    }


def action_similarity(req: dict[str, Any]) -> dict[str, Any]:
    from pharmaml.chem.descriptors import compute_fingerprints
    from pharmaml.chem.similarity import tanimoto_matrix

    smiles = [str(s) for s in _require_list(req.get("smiles"), "smiles")]
    if len(smiles) < 2:
        raise ValueError("similarity needs at least two SMILES")
    if len(smiles) > 60:
        raise ValueError("at most 60 molecules per request")
    threshold = float(req.get("threshold", 0.7))
    if not 0.0 <= threshold <= 1.0:
        raise ValueError("threshold must be between 0 and 1")
    matrix, valid_idx = compute_fingerprints(smiles, kind="morgan", radius=2, n_bits=2048)
    if len(valid_idx) < 2:
        raise ValueError("fewer than two SMILES parsed; nothing to compare")
    sim = tanimoto_matrix(matrix, matrix)
    labels = [smiles[int(i)] for i in valid_idx]
    n = len(labels)
    off_diagonal: list[float] = []
    pairs: list[dict[str, Any]] = []
    for i in range(n):
        for j in range(i + 1, n):
            value = float(sim[i, j])
            off_diagonal.append(value)
            if value >= threshold:
                pairs.append({"i": i, "j": j, "a": labels[i], "b": labels[j], "similarity": value})
    pairs.sort(key=lambda p: p["similarity"], reverse=True)
    return {
        "labels": labels,
        "matrix": [[float(v) for v in row] for row in sim.tolist()],
        "n": n,
        "threshold": threshold,
        "pairs": pairs[:200],
        "nPairs": len(pairs),
        "stats": {
            "min": min(off_diagonal) if off_diagonal else 1.0,
            "max": max(off_diagonal) if off_diagonal else 1.0,
            "mean": float(sum(off_diagonal) / len(off_diagonal)) if off_diagonal else 1.0,
        },
        "dropped": [{"index": i, "smiles": smiles[i]} for i in range(len(smiles)) if i not in set(int(v) for v in valid_idx)],
    }


def action_selfies(req: dict[str, Any]) -> dict[str, Any]:
    from pharmaml.chem.selfies_codec import (
        batch_smiles_to_selfies,
        selfies_roundtrip_report,
        selfies_to_smiles,
    )

    smiles = [str(s) for s in _require_list(req.get("smiles"), "smiles")]
    if not smiles:
        raise ValueError("pass at least one SMILES")
    if len(smiles) > 50:
        raise ValueError("at most 50 molecules per request")
    batch = batch_smiles_to_selfies(smiles)
    rows: list[dict[str, Any]] = []
    for i, smi in enumerate(smiles):
        encoded = batch.selfies[i] if i < len(batch.selfies) else None
        decoded = None
        error = None
        if encoded is None:
            for idx, err_smi, message in batch.errors:
                if idx == i:
                    error = f"{err_smi}: {message}" if err_smi != smi else message
                    break
            if error is None:
                error = "encoder rejected the SMILES"
        else:
            try:
                decoded = selfies_to_smiles(encoded)
            except Exception as exc:  # noqa: BLE001
                error = str(exc)
        rows.append({"index": i, "smiles": smi, "selfies": encoded, "decoded": decoded, "ok": encoded is not None and decoded is not None, "error": error})
    audit = selfies_roundtrip_report(smiles)
    audit_dict = {
        "nInput": audit.n_input,
        "nParsed": audit.n_parsed,
        "nEncoded": audit.n_encoded,
        "nDecoded": audit.n_decoded,
        "nCanonicalMatch": audit.n_canonical_match,
        "fidelity": audit.fidelity,
        "alphabetSize": audit.alphabet_size,
        "maxSelfiesLen": audit.max_selfies_len,
        "meanSelfiesLen": audit.mean_selfies_len,
        "encodeErrors": [list(x) for x in audit.encode_errors],
        "mismatchExamples": [list(x) for x in audit.mismatch_examples],
    }
    return {
        "nInput": batch.n_input,
        "nEncoded": batch.n_encoded,
        "nFailed": batch.n_failed,
        "rows": rows,
        "audit": audit_dict,
    }


def action_scoring(req: dict[str, Any]) -> dict[str, Any]:
    from rdkit import Chem
    from pharmaml.chem.standardize import reinvent_standardize_smiles
    from pharmaml.generative.scoring_transforms import (
        CustomAlertsObjective,
        RAW_COMPONENTS,
        RawComponentObjective,
        TRANSFORM_REGISTRY,
        make_transform,
    )

    smiles = [str(s) for s in _require_list(req.get("smiles"), "smiles")]
    if not smiles:
        raise ValueError("pass at least one SMILES")
    if len(smiles) > 50:
        raise ValueError("at most 50 molecules per request")
    component = req.get("component") or "qed"
    if component not in RAW_COMPONENTS:
        raise ValueError(f"unknown component {component!r}; choose one of: " + ", ".join(sorted(RAW_COMPONENTS)))
    transform_name = req.get("transform") or "Sigmoid"
    params = req.get("params") or {}
    if not isinstance(params, dict):
        raise ValueError("params must be an object of numeric transform parameters")
    clean_params: dict[str, float] = {}
    for key, value in params.items():
        try:
            clean_params[str(key)] = float(value)
        except (TypeError, ValueError) as exc:
            raise ValueError(f"transform parameter {key!r} must be a number") from exc
    transform = make_transform(str(transform_name), **clean_params)
    objective = RawComponentObjective(component, transform)
    alerts_raw = req.get("alerts") or []
    if isinstance(alerts_raw, str):
        alerts = [line.strip() for line in alerts_raw.splitlines() if line.strip()]
    elif isinstance(alerts_raw, list):
        alerts = [str(line).strip() for line in alerts_raw if str(line).strip()]
    else:
        raise ValueError("alerts must be a newline string or list of SMARTS")
    alert_queries = []
    for smarts in alerts:
        query = Chem.MolFromSmarts(smarts)
        if query is None:
            raise ValueError(f"alert SMARTS could not be parsed: {smarts!r}")
        alert_queries.append((smarts, query))
    custom_alerts = CustomAlertsObjective([s for s, _ in alert_queries]) if alert_queries else None

    rows: list[dict[str, Any]] = []
    for i, smi in enumerate(smiles):
        raw: float | None = None
        score: float | None = None
        error: str | None = None
        try:
            raw_value = objective.raw_value(smi)
            raw = _clean(raw_value)
            score = _clean(objective.score(smi))
        except Exception as exc:  # noqa: BLE001
            error = str(exc)
        standardized = None
        try:
            standardized = reinvent_standardize_smiles(smi)
        except Exception:  # noqa: BLE001
            standardized = None
        matched_alerts: list[str] = []
        mol = Chem.MolFromSmiles(smi)
        if mol is not None:
            for smarts, query in alert_queries:
                if mol.GetSubstructMatches(query):
                    matched_alerts.append(smarts)
        alert_score = None
        if custom_alerts is not None:
            try:
                alert_score = _clean(custom_alerts.score(smi))
            except Exception:  # noqa: BLE001
                alert_score = None
        rows.append({
            "index": i,
            "smiles": smi,
            "raw": raw,
            "score": score,
            "standardized": standardized,
            "changed": standardized is not None and standardized != smi,
            "alerts": matched_alerts,
            "alertScore": alert_score,
            "ok": score is not None,
            "error": error,
        })
    return {
        "component": component,
        "transform": transform_name,
        "params": clean_params,
        "alerts": alerts,
        "components": sorted(RAW_COMPONENTS.keys()),
        "transforms": sorted(TRANSFORM_REGISTRY.keys()),
        "rows": rows,
        "rdkitVersion": _rdkit_version(),
    }


def _rdkit_version() -> str | None:
    try:
        import rdkit

        return str(rdkit.__version__)
    except Exception:  # noqa: BLE001
        return None


# --------------------------------------------------------------------------- #
# docking extras
# --------------------------------------------------------------------------- #
def action_pose_rmsd(req: dict[str, Any]) -> dict[str, Any]:
    import numpy as np
    from pharmaml.docking.pose_rmsd import best_pose_rmsd, pose_evaluation_report

    Chem = _rdkit()
    smiles = _require_text(req.get("smiles"), "smiles")
    mol = Chem.MolFromSmiles(smiles)
    if mol is None:
        raise ValueError(f"cannot parse SMILES {smiles!r}")
    ref = np.asarray(req.get("ref"), dtype=float)
    poses_raw = _require_list(req.get("poses"), "poses")
    if ref.ndim != 2 or ref.shape[1] != 3:
        raise ValueError("ref must be a list of [x, y, z] rows")
    if not poses_raw:
        raise ValueError("poses must contain at least one pose")
    poses = [np.asarray(p, dtype=float) for p in poses_raw]
    for i, p in enumerate(poses):
        if p.ndim != 2 or p.shape[1] != 3:
            raise ValueError(f"pose {i + 1} must be a list of [x, y, z] rows")
    if len(ref) != mol.GetNumAtoms():
        raise ValueError(
            f"reference has {len(ref)} atoms but the SMILES has {mol.GetNumAtoms()} heavy atoms; "
            "coordinates must use the SMILES heavy-atom order"
        )
    if any(len(p) != len(ref) for p in poses):
        raise ValueError("every pose must have the same atom count as the reference")
    threshold = float(req.get("threshold", 2.0))
    if threshold <= 0:
        raise ValueError("threshold must be positive")
    report = pose_evaluation_report(mol, ref, poses, cluster_threshold=threshold)
    rmsds = best_pose_rmsd(mol, ref, poses, minimize=False)
    return {
        "nPoses": report.n_poses,
        "rmsdMean": report.rmsd_mean,
        "rmsdMedian": report.rmsd_median,
        "below2Fraction": report.rmsd_below_2_fraction,
        "below5Fraction": report.rmsd_below_5_fraction,
        "p25": report.rmsd_p25,
        "p75": report.rmsd_p75,
        "bestRmsd": report.best_rmsd,
        "centroidMean": report.centroid_mean,
        "centroidBelow2Fraction": report.centroid_below_2_fraction,
        "minIntraDistance": report.min_intra_distance_min,
        "selfClashFraction": report.self_clash_fraction,
        "clusters": [list(map(int, c)) for c in report.clusters],
        "clusterThreshold": report.cluster_threshold,
        "rmsds": [float(v) for v in rmsds],
        "summary": report.summary(),
    }


def action_pocket(req: dict[str, Any]) -> dict[str, Any]:
    from pharmaml.docking.pose_rmsd import extract_pocket

    pdb_text = _require_text(req.get("pdb"), "pdb")
    ligand = [[float(v) for v in row] for row in _require_list(req.get("ligand"), "ligand")]
    if not ligand:
        raise ValueError("ligand must contain at least one [x, y, z] row")
    cutoff = float(req.get("cutoff", 10.0))
    report = extract_pocket(
        pdb_text,
        ligand_coords=ligand,
        residue_cutoff=cutoff,
        keep_whole_chains=bool(req.get("keepWholeChains", True)),
        include_hetatm=bool(req.get("includeHetatm", False)),
    )
    residues = [[str(r[0]), str(r[1]), str(r[2]) if len(r) > 2 else ""] for r in report.residues]
    return {
        "residues": residues,
        "chains": list(report.chains),
        "nAtoms": report.n_atoms,
        "minLigandDistance": report.min_ligand_distance,
        "pdbText": report.pdb_text,
        "residueCutoff": cutoff,
    }


def action_receptor_prep(req: dict[str, Any]) -> dict[str, Any]:
    from pharmaml.docking.receptor import prepare_protein

    pdb_text = _require_text(req.get("pdbText"), "pdbText")
    filename = req.get("filename") or "receptor.pdb"
    if not filename.endswith((".pdb", ".pdbqt", ".cif", ".mmcif")):
        filename = "receptor.pdb"
    with tempfile.TemporaryDirectory(prefix="web_receptor_") as tmp:
        root = Path(tmp)
        src = root / filename
        src.write_text(pdb_text, encoding="utf-8")
        out = root / (src.stem + "_clean.pdbqt")
        report = prepare_protein(
            src,
            out,
            remove_waters=bool(req.get("removeWaters", True)),
            keep_hetatm=bool(req.get("keepHetatm", False)),
            chain=(req.get("chain") or None),
            default_altloc="first",
            strip_hydrogens=bool(req.get("stripHydrogens", True)),
            allow_bad_res=bool(req.get("allowBadRes", False)),
        )
        pdbqt_text = out.read_text(encoding="utf-8", errors="replace") if out.is_file() else ""
        data = report.as_dict()
        data["source"] = Path(str(data.get("source", filename))).name
        data["output_pdbqt"] = Path(str(data.get("output_pdbqt", out.name))).name
        return {"report": _clean(data), "pdbqtText": pdbqt_text}


def action_campaign_plan(req: dict[str, Any]) -> dict[str, Any]:
    from pharmaml.docking.campaign_preview import preview_vina_campaign

    names = req.get("ligandNames") or []
    if isinstance(names, str):
        names = [line.strip() for line in names.splitlines() if line.strip()]
    if not isinstance(names, list) or not names:
        raise ValueError("paste at least one ligand file name (one per line)")
    names = [str(n).strip() for n in names if str(n).strip()]
    for name in names:
        if "/" in name or "\\" in name or name in (".", ".."):
            raise ValueError(f"ligand name must be a plain file name, got {name!r}")

    def num(key: str, default: float) -> float:
        try:
            value = float(req.get(key, default))
        except (TypeError, ValueError) as exc:
            raise ValueError(f"{key} must be a number") from exc
        if not math.isfinite(value):
            raise ValueError(f"{key} must be finite")
        return value

    center = [num("centerX", 0.0), num("centerY", 0.0), num("centerZ", 0.0)]
    size = [num("sizeX", 20.0), num("sizeY", 20.0), num("sizeZ", 20.0)]
    if any(v <= 0 for v in size):
        raise ValueError("box size must be positive")
    vina_bin = str(req.get("vinaBin") or "vina")
    extra = {
        "exhaustiveness": req.get("exhaustiveness"),
        "num_modes": req.get("numModes"),
        "seed": req.get("seed"),
        "cpu": req.get("cpu"),
    }
    receptor_name = "receptor.pdbqt"
    lines = [
        f"receptor = {receptor_name}",
        f"center_x = {center[0]}",
        f"center_y = {center[1]}",
        f"center_z = {center[2]}",
        f"size_x = {size[0]}",
        f"size_y = {size[1]}",
        f"size_z = {size[2]}",
    ]
    for key, value in extra.items():
        if value is not None and str(value).strip() != "":
            lines.append(f"{key} = {str(value).strip()}")
    config_text = "\n".join(lines) + "\n"

    with tempfile.TemporaryDirectory(prefix="web_campaign_") as tmp:
        root = Path(tmp)
        lig_dir = root / "ligands"
        lig_dir.mkdir()
        out_dir = root / "output"
        config_path = root / "vina.conf"
        config_path.write_text(config_text, encoding="utf-8")
        receptor = root / receptor_name
        receptor.write_text("REMARK receptor placeholder for plan review\n", encoding="utf-8")
        ligand_files = []
        for name in names:
            file_name = name if name.lower().endswith(".pdbqt") else name + ".pdbqt"
            path = lig_dir / file_name
            path.write_text("REMARK ligand placeholder for plan review\n", encoding="utf-8")
            ligand_files.append(file_name)
        preview = preview_vina_campaign(config_path, lig_dir, out_dir, vina_bin=vina_bin)
        commands = []
        for file_name in ligand_files:
            stem = file_name[:-6] if file_name.lower().endswith(".pdbqt") else file_name
            cmd = [vina_bin, "--config", "vina.conf", "--ligand", f"ligands/{file_name}", "--out", f"output/{stem}_out.pdbqt", "--log", f"output/{stem}.log"]
            commands.append(" ".join(cmd))
        return {
            "preview": _clean(preview),
            "configText": config_text,
            "ligandFiles": ligand_files,
            "commands": commands,
            "executed": False,
            "note": "This is a review plan only. The browser does not start external docking executables or write to local folders.",
        }


# --------------------------------------------------------------------------- #
# generative optimizers
# --------------------------------------------------------------------------- #
def _objective_from_request(req: dict[str, Any]) -> Any:
    from pharmaml.generative import (
        LogPBandObjective,
        MolecularWeightBandObjective,
        QedObjective,
        SAScoreObjective,
        TpsaBandObjective,
    )

    kind = req.get("objective") or "qed"
    if kind == "qed":
        return QedObjective()
    if kind == "sa":
        return SAScoreObjective()
    if kind == "logp":
        return LogPBandObjective()
    if kind == "mw":
        return MolecularWeightBandObjective()
    if kind == "tpsa":
        return TpsaBandObjective()
    raise ValueError("objective must be one of: qed, sa, logp, mw, tpsa")


def _generation_response(result: Any, elapsed: float) -> dict[str, Any]:
    history = _clean(getattr(result, "history", []) or [])
    rows = []
    for i in range(len(result.smiles)):
        rows.append({
            "smiles": result.smiles[i],
            "score": _clean(result.scores[i]) if i < len(result.scores) else None,
            "breakdown": _clean(result.breakdown[i]) if i < len(result.breakdown) else None,
        })
    return {
        "best": result.best,
        "bestScore": _clean(result.best_score),
        "nMolecules": len(result.smiles),
        "history": history,
        "metadata": _clean(getattr(result, "metadata", {}) or {}),
        "rows": rows[:50],
        "elapsedSeconds": elapsed,
    }


def action_genetic(req: dict[str, Any]) -> dict[str, Any]:
    from pharmaml.generative import run_genetic_optimization

    objective = _objective_from_request(req)
    seeds = req.get("seeds")
    if isinstance(seeds, str):
        seeds = [line.strip() for line in seeds.splitlines() if line.strip() and not line.strip().startswith("#")]
    if seeds is not None and not isinstance(seeds, list):
        raise ValueError("seeds must be a newline string or list of SMILES")
    kwargs: dict[str, Any] = {
        "population_size": int(req.get("populationSize", 16)),
        "generations": int(req.get("generations", 5)),
        "mutation": req.get("mutation") or "uniform",
        "crossover": req.get("crossover") or "splice",
        "operator_selection": req.get("operatorSelection") or "uniform",
        "seed": int(req.get("seed", 42)),
    }
    if not 2 <= kwargs["population_size"] <= 128:
        raise ValueError("populationSize must be between 2 and 128")
    if not 1 <= kwargs["generations"] <= 50:
        raise ValueError("generations must be between 1 and 50")
    if kwargs["operator_selection"] not in ("uniform", "adaptive"):
        raise ValueError("operatorSelection must be uniform or adaptive")
    if kwargs["crossover"] not in ("splice", "scaffold_hop"):
        raise ValueError("crossover must be splice or scaffold_hop")
    if kwargs["mutation"] not in ("uniform", "scaffold"):
        raise ValueError("mutation must be uniform or scaffold")
    started = time.perf_counter()
    result = run_genetic_optimization(objective, seed_smiles=seeds or None, **kwargs)
    response = _generation_response(result, time.perf_counter() - started)
    response["operatorStats"] = _clean((getattr(result, "metadata", {}) or {}).get("operator_stats"))
    return response


def action_rl(req: dict[str, Any]) -> dict[str, Any]:
    from pharmaml.generative import run_rl_optimization

    objective = _objective_from_request(req)
    corpus = req.get("corpus")
    if isinstance(corpus, str):
        corpus = [line.strip() for line in corpus.splitlines() if line.strip() and not line.strip().startswith("#")]
    if corpus is not None and not isinstance(corpus, list):
        raise ValueError("corpus must be a newline string or list of SMILES")
    iterations = int(req.get("iterations", 5))
    batch_size = int(req.get("batchSize", 12))
    prior_epochs = int(req.get("priorEpochs", 2))
    if not 1 <= iterations <= 60:
        raise ValueError("iterations must be between 1 and 60")
    if not 4 <= batch_size <= 128:
        raise ValueError("batchSize must be between 4 and 128")
    if not 1 <= prior_epochs <= 20:
        raise ValueError("priorEpochs must be between 1 and 20")
    started = time.perf_counter()
    result = run_rl_optimization(
        objective,
        corpus=corpus or None,
        iterations=iterations,
        batch_size=batch_size,
        prior_epochs=prior_epochs,
        seed=int(req.get("seed", 42)),
    )
    return _generation_response(result, time.perf_counter() - started)


# --------------------------------------------------------------------------- #
# Studio diagnostics / reproducibility / report export
# --------------------------------------------------------------------------- #
def action_validation(req: dict[str, Any]) -> dict[str, Any]:
    from pharmaml.ml.nested_classification import nested_logistic_validation
    from pharmaml.ml.validation_workbench import nested_ridge_validation

    task = req.get("task") or "regression"
    if task not in ("regression", "classification"):
        raise ValueError("task must be 'regression' or 'classification'")
    frame = _read_csv_text(_require_text(req.get("csv"), "csv"))
    features = [str(f) for f in _require_list(req.get("features"), "features")]
    target = _require_text(req.get("target"), "target")
    group = req.get("group") or None
    if group is not None:
        group = str(group).strip() or None
    missing = [c for c in [*features, target] + ([group] if group else []) if c not in frame.columns]
    if missing:
        raise ValueError("missing columns: " + ", ".join(missing))
    for col in features:
        frame[col] = pd_to_numeric_strict(frame[col], col)
    if task == "regression":
        frame[target] = pd_to_numeric_strict(frame[target], target)
        result = nested_ridge_validation(
            frame,
            features=features,
            target=target,
            group=group,
            outer_folds=int(req.get("outerFolds", 3)),
            inner_folds=int(req.get("innerFolds", 2)),
            seed=int(req.get("seed", 42)),
        )
    else:
        frame[target] = frame[target].astype(str).str.strip()
        result = nested_logistic_validation(
            frame,
            features=features,
            target=target,
            group=group,
            outer_folds=int(req.get("outerFolds", 3)),
            inner_folds=int(req.get("innerFolds", 2)),
            seed=int(req.get("seed", 42)),
        )
    return _clean(result)


def pd_to_numeric_strict(series: Any, name: str) -> Any:
    import pandas as pd

    converted = pd.to_numeric(series, errors="coerce")
    if converted.isna().any() and series.notna().any():
        raise ValueError(f"column {name!r} must be numeric")
    return converted


def action_uncertainty(req: dict[str, Any]) -> dict[str, Any]:
    from pharmaml.ml.uncertainty_workbench import (
        classification_uncertainty_from_files,
        regression_uncertainty_from_files,
    )

    task = req.get("task") or "regression"
    if task not in ("regression", "classification"):
        raise ValueError("task must be 'regression' or 'classification'")
    features = [str(f) for f in _require_list(req.get("features"), "features")]
    target = _require_text(req.get("target"), "target")
    key = _require_text(req.get("key"), "key")
    group = req.get("group") or None
    if group is not None:
        group = str(group).strip() or None
    alpha = float(req.get("alpha", 0.1))
    if not 0.0 < alpha < 1.0:
        raise ValueError("alpha must be between 0 and 1")
    texts = {
        "train": _require_text(req.get("trainCsv"), "trainCsv"),
        "calibration": _require_text(req.get("calibrationCsv"), "calibrationCsv"),
        "test": _require_text(req.get("testCsv"), "testCsv"),
    }
    with tempfile.TemporaryDirectory(prefix="web_uncertainty_") as tmp:
        paths = {}
        for name, text in texts.items():
            path = Path(tmp) / f"{name}.csv"
            path.write_text(text, encoding="utf-8")
            paths[name] = path
        evaluate = regression_uncertainty_from_files if task == "regression" else classification_uncertainty_from_files
        report = evaluate(
            paths["train"],
            paths["calibration"],
            paths["test"],
            features=features,
            target=target,
            key=key,
            group=group,
            alpha=alpha,
            diagnostics=bool(req.get("diagnostics", False)),
        )
    return _clean(report)


def action_environment(req: dict[str, Any]) -> dict[str, Any]:
    from pharmaml.ml.provenance import build_environment_card, environment_snapshot

    config = req.get("config") if isinstance(req.get("config"), dict) else {}
    card = build_environment_card(seed=int(req.get("seed", 42)), config=config)
    card["snapshot"] = environment_snapshot()
    return _clean(card)


def action_manifest(req: dict[str, Any]) -> dict[str, Any]:
    from pharmaml.ml.provenance import compare_manifests, experiment_manifest

    mode = req.get("mode") or "compare"
    if mode == "build":
        csv_text = _require_text(req.get("csv"), "csv")
        split_strategy = _require_text(req.get("splitStrategy"), "splitStrategy")
        parameters = req.get("parameters") if isinstance(req.get("parameters"), dict) else {}
        if not all(isinstance(k, str) and isinstance(v, str) for k, v in parameters.items()):
            raise ValueError("parameters must be an object of string values")
        with tempfile.TemporaryDirectory(prefix="web_manifest_") as tmp:
            path = Path(tmp) / "dataset.csv"
            path.write_text(csv_text, encoding="utf-8")
            manifest = experiment_manifest(path, parameters=parameters, split_strategy=split_strategy)
            return _clean({"manifest": manifest})
    if mode == "compare":
        first = req.get("first")
        second = req.get("second")
        if isinstance(first, str):
            try:
                first = json.loads(first)
            except json.JSONDecodeError as exc:
                raise ValueError(f"first manifest is not valid JSON: {exc}") from exc
        if isinstance(second, str):
            try:
                second = json.loads(second)
            except json.JSONDecodeError as exc:
                raise ValueError(f"second manifest is not valid JSON: {exc}") from exc
        return _clean(compare_manifests(first, second))
    raise ValueError("manifest mode must be 'build' or 'compare'")


def action_export_docx(req: dict[str, Any]) -> dict[str, Any]:
    from pharmaml.viz.report import export_docx

    frame = _read_csv_text(_require_text(req.get("csv"), "csv"))
    max_rows = req.get("maxRows")
    if max_rows is not None:
        max_rows = int(max_rows)
        if max_rows < 1:
            raise ValueError("maxRows must be positive")
        if max_rows > 5000:
            raise ValueError("maxRows must be at most 5000")
    with tempfile.TemporaryDirectory(prefix="web_docx_") as tmp:
        path = Path(tmp) / "table.docx"
        export_docx(frame, path, max_rows=max_rows)
        data = path.read_bytes()
    return {
        "fileName": "pharmaml-table.docx",
        "rowCount": int(min(len(frame), max_rows) if max_rows is not None else len(frame)),
        "columnCount": int(len(frame.columns)),
        "sizeBytes": len(data),
        "docxBase64": base64.b64encode(data).decode("ascii"),
    }


ACTIONS = {
    "dl_train": action_dl_train,
    "structures": action_structures,
    "descriptors": action_descriptors,
    "similarity": action_similarity,
    "selfies": action_selfies,
    "scoring": action_scoring,
    "pose_rmsd": action_pose_rmsd,
    "pocket": action_pocket,
    "receptor_prep": action_receptor_prep,
    "campaign_plan": action_campaign_plan,
    "genetic": action_genetic,
    "rl": action_rl,
    "validation": action_validation,
    "uncertainty": action_uncertainty,
    "environment": action_environment,
    "manifest": action_manifest,
    "export_docx": action_export_docx,
}


def main() -> int:
    try:
        request = json.load(sys.stdin)
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        print(json.dumps({"error": f"bridge request is not valid JSON: {exc}"}))
        return EXIT_ERROR
    if not isinstance(request, dict):
        print(json.dumps({"error": "bridge request must be a JSON object"}))
        return EXIT_ERROR
    action = request.get("action")
    handler = ACTIONS.get(str(action))
    if handler is None:
        print(json.dumps({"error": f"unknown studio bridge action {action!r}"}))
        return EXIT_ERROR
    try:
        result = handler(request)
    except Exception as exc:  # noqa: BLE001 - surfaced to the web UI verbatim
        print(json.dumps({"error": str(exc)}, ensure_ascii=False))
        return EXIT_ERROR
    print(json.dumps(_clean(result), ensure_ascii=False, allow_nan=False))
    return EXIT_OK


if __name__ == "__main__":
    raise SystemExit(main())
