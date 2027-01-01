"""Exact-resume proofs for the tabular Deep Learning HPO use case.

The application proof complements the generic HPOStudy engine proof:
the exact seeded objective split, DL objective, constructor parameters,
trial history, and sampler RNG must survive a cooperative stop.
"""
from __future__ import annotations

from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import pytest

from pharmaml.application import deep_learning
from pharmaml.application.descriptors import UseCaseCancelled
from pharmaml.ml.hpo import SearchSpace
from pharmaml.utils.checkpoints import CheckpointManager
from pharmaml.utils.checkpoint_schema import OPERATION_REGISTRY


class _TinyEstimator:
    """Fast deterministic stand-in for a registered tabular network."""

    def __init__(
        self,
        *,
        learning_rate: float = 0.1,
        epochs: int = 1,
        batch_size: int = 4,
    ) -> None:
        self.learning_rate = float(learning_rate)
        self.epochs = int(epochs)
        self.batch_size = int(batch_size)

    def fit(self, X, y, *, on_epoch=None):
        self.fitted_rows = len(X)
        return self

    def score(self, X, y) -> float:
        optimum = 0.23 + 0.05 * float(X.iloc[:, 0].mean())
        return 1.0 - (self.learning_rate - optimum) ** 2


class _Record:
    def __init__(self, **kwargs: Any) -> None:
        self.kwargs = kwargs

    def view(self) -> dict[str, Any]:
        return {
            "model_id": self.kwargs["model_id"],
            "best_params": self.kwargs["best_params"],
            "n_train_rows": self.kwargs["n_train_rows"],
        }


class _Store:
    def __init__(self) -> None:
        self.records: list[_Record] = []

    def register(self, record: _Record) -> None:
        self.records.append(record)


class _CancelAfterTwoTrials:
    """The application checks once before entry and before each trial."""

    def __init__(self) -> None:
        self.calls = 0

    def is_set(self) -> bool:
        self.calls += 1
        return self.calls >= 4


def _inputs() -> tuple[pd.DataFrame, pd.Series]:
    rng = np.random.default_rng(91)
    X = pd.DataFrame(rng.normal(size=(30, 3)), columns=["a", "b", "c"])
    y = pd.Series((X["a"] - X["b"] > 0).astype(int), name="target")
    return X, y


def _prepare(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        deep_learning,
        "NETWORKS",
        {**deep_learning.NETWORKS, "checkpoint_test": (_TinyEstimator, "classification")},
    )
    monkeypatch.setattr(
        deep_learning,
        "resolve_hyperparams",
        lambda _params, _network: {"epochs": 2, "batch_size": 4},
    )
    monkeypatch.setattr(deep_learning, "TrainedModelRecord", _Record)
    monkeypatch.setattr(
        deep_learning, "_attach_training_summary", lambda _view, _model: None
    )


def _run(
    X: pd.DataFrame,
    y: pd.Series,
    checkpoint_dir: Path | None,
    *,
    seed: int = 17,
    cancel_event=None,
    checkpoint_resume: bool = True,
) -> tuple[dict[str, Any] | None, _Store]:
    store = _Store()
    kwargs: dict[str, Any] = {}
    if checkpoint_dir is not None:
        kwargs["checkpoint_dir"] = checkpoint_dir
    kwargs["checkpoint_resume"] = checkpoint_resume
    result = deep_learning.tune_tabular_network(
        dataset_id="dataset-hpo-resume",
        dataset_X=X,
        dataset_y=y,
        target="target",
        network_name="checkpoint_test",
        hyperparams={"epochs": 2, "batch_size": 4},
        space=SearchSpace.uniform("learning_rate", 0.01, 0.5),
        n_trials=14,
        sampler="tpe",
        seed=seed,
        model_store=store,
        cancel_event=cancel_event,
        **kwargs,
    )
    return result, store


def _trial_identity(report: dict[str, Any]) -> list[tuple[int, dict[str, Any], float]]:
    return [
        (int(row["number"]), dict(row["params"]), float(row["value"]))
        for row in report["tune"]["trials"]
    ]


def test_resumed_dl_hpo_study_is_bit_exact(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A cancelled DL search resumes at the next trial with identical RNG state."""
    _prepare(monkeypatch)
    X, y = _inputs()
    checkpoint_dir = tmp_path / "resume"

    with pytest.raises(UseCaseCancelled, match="after 2 of 14") as caught:
        _run(
            X,
            y,
            checkpoint_dir,
            cancel_event=_CancelAfterTwoTrials(),
        )

    partial = caught.value.partial_results
    assert partial is not None
    assert partial["partial"] is True
    assert partial["tune"]["n_trials"] == 2
    assert len(partial["tune"]["trials"]) == 2
    assert partial["tune"]["hpo_report"]["schema"] == "pharmaml-hpo-report/1"
    assert partial["tune"]["hpo_report"]["trial_counts"]["completed"] == 2
    assert partial["tune"]["hpo_report"]["protocol"]["kind"] == "objective_holdout"

    saved_paths = list(checkpoint_dir.glob("*/dl-hpo-study.step-*.json"))
    assert saved_paths, "the cancelled run must persist a checkpoint"
    saved = CheckpointManager(saved_paths[0].parent, "dl-hpo-study").latest()
    assert saved is not None and saved.step == 2
    assert saved.resumable

    resumed, resumed_store = _run(X, y, checkpoint_dir)
    uninterrupted, uninterrupted_store = _run(
        X, y, tmp_path / "uninterrupted", checkpoint_resume=False
    )

    assert resumed is not None and uninterrupted is not None
    assert len(resumed_store.records) == len(uninterrupted_store.records) == 1
    assert _trial_identity(resumed) == _trial_identity(uninterrupted)
    assert resumed["tune"]["best_params"] == uninterrupted["tune"]["best_params"]
    assert resumed["tune"]["best_score"] == uninterrupted["tune"]["best_score"]
    assert resumed["tune"]["n_trials"] == uninterrupted["tune"]["n_trials"] == 14


def test_dl_hpo_resume_refuses_changed_dataset(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A changed dataset must not reuse even a same-seed partial study."""
    _prepare(monkeypatch)
    X, y = _inputs()
    checkpoint_dir = tmp_path / "stale"

    with pytest.raises(UseCaseCancelled):
        _run(
            X,
            y,
            checkpoint_dir,
            seed=17,
            cancel_event=_CancelAfterTwoTrials(),
        )

    changed_X = X.copy()
    changed_X["a"] = changed_X["a"] + 5.0
    restarted, _ = _run(changed_X, y, checkpoint_dir, seed=17)
    clean, _ = _run(
        changed_X, y, tmp_path / "changed-data-clean",
        seed=17, checkpoint_resume=False,
    )

    assert restarted is not None and clean is not None
    assert _trial_identity(restarted) == _trial_identity(clean)
    assert restarted["tune"]["best_params"] == clean["tune"]["best_params"]
    assert restarted["tune"]["n_trials"] == 14


def test_dl_hpo_checkpoint_class_is_registered_with_this_exact_restore_proof() -> None:
    entry = OPERATION_REGISTRY["deep_learning_hpo"]
    assert entry.implementation == "pharmaml.application.deep_learning"
    assert entry.partial_results_policy == "preserve"
    assert entry.exact_restore_proof == (
        "tests/api/test_dl_hpo_resumability.py::test_resumed_dl_hpo_study_is_bit_exact"
    )
