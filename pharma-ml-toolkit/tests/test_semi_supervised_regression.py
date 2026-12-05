"""part26 R21 — the semi-supervised REGRESSION lane.

Separate from the classification surface by design: the existing
``train_semi_supervised`` is probability-threshold pseudo-labeling
over ``SelfTrainingClassifier``; a continuous target needs its own
defensible method (ensemble-agreement self-training), its own honest
audit trail (per-iteration pseudo-labels + uncertainties + the
stopping reason) and the mandated supervised-baseline comparison on
the same held-out split.

The negative controls matter as much as the happy path: a garbage
unlabeled pool must not corrupt the fit silently, and leakage (a
held-out target ever reaching training) must be structurally
impossible — the engine takes only the labeled train + the unlabeled
features.
"""

from __future__ import annotations

import io

import numpy as np
import pytest
from fastapi.testclient import TestClient
from sklearn.linear_model import Ridge

from pharmaml.api import create_app
from pharmaml.exceptions import DataValidationError
from pharmaml.ml.semi_supervised_regression import (
    train_semi_supervised_regression,
)

TEST_TOKEN = "test-session-token-0123456789"


def _linear_pool(n: int = 60, seed: int = 0, noise: float = 0.0) -> tuple[np.ndarray, np.ndarray]:
    rng = np.random.default_rng(seed)
    X = rng.normal(size=(n, 3))
    y = 2.0 * X[:, 0] - 1.5 * X[:, 1] + 0.5 * X[:, 2] + 0.3
    if noise:
        y = y + noise * rng.normal(size=n)
    return X, y


class TestEngine:
    def test_self_training_improves_over_labeled_only(self) -> None:
        """The happy path on a deterministic fixture where the
        mechanism genuinely helps: a NOISY target with a high-variance
        kNN base — the ensemble-mean pseudo-labels smooth the label
        noise, so the augmented fit beats the noisy-labels-only
        baseline on the held-out split (pool seed 4, 20 labeled rows:
        semi 0.842 vs base 0.794 R², every seed pinned).  The route
        always reports BOTH numbers -- a comparison is data, never a
        uniform-win claim."""
        from sklearn.metrics import r2_score
        from sklearn.neighbors import KNeighborsRegressor

        X_all, y_all = _linear_pool(120, seed=4, noise=0.2)
        X_lab, y_lab = X_all[:20], y_all[:20]
        X_unl = X_all[20:90]  # targets never passed
        X_ho, y_ho = X_all[90:], y_all[90:]

        result = train_semi_supervised_regression(
            X_lab, y_lab, X_unl, KNeighborsRegressor(n_neighbors=3),
            random_state=3,
        )
        baseline = KNeighborsRegressor(n_neighbors=3).fit(X_lab, y_lab)
        r2_semi = r2_score(y_ho, result.model.predict(X_ho))
        r2_base = r2_score(y_ho, baseline.predict(X_ho))
        assert r2_semi > r2_base, (
            "the ensemble-mean pseudo-labels must smooth the label noise "
            f"on this fixture ({r2_semi:.3f} vs {r2_base:.3f})"
        )
        assert result.n_labeled_end > result.n_labeled_start

    def test_audit_trail_records_every_iteration(self) -> None:
        X_all, y_all = _linear_pool(40, seed=2)
        result = train_semi_supervised_regression(
            X_all[:12], y_all[:12], X_all[12:], Ridge(),
            ensemble_size=3, max_iter=4, random_state=5,
        )
        assert 1 <= len(result.iterations) <= 4
        for rec in result.iterations:
            assert rec.n_accepted + rec.n_rejected == rec.n_candidate_unlabeled
            assert len(rec.pseudo_values) == rec.n_accepted
            assert len(rec.uncertainties) == rec.n_accepted
            assert rec.accept_threshold >= 0.0
        accepted_total = sum(r.n_accepted for r in result.iterations)
        assert result.n_labeled_end == result.n_labeled_start + accepted_total
        assert result.stopping_reason in (
            "max-iterations", "no-accepts", "unlabeled-exhausted",
        )

    def test_deterministic_replay_same_seed(self) -> None:
        X_all, y_all = _linear_pool(30, seed=4)
        args = (X_all[:10], y_all[:10], X_all[10:], Ridge())
        r1 = train_semi_supervised_regression(*args, random_state=9)
        r2 = train_semi_supervised_regression(*args, random_state=9)
        assert r1.n_labeled_end == r2.n_labeled_end
        assert r1.stopping_reason == r2.stopping_reason
        assert [
            (r.n_accepted, r.pseudo_values) for r in r1.iterations
        ] == [
            (r.n_accepted, r.pseudo_values) for r in r2.iterations
        ]

    def test_garbage_unlabeled_pool_is_audited_not_hidden(self) -> None:
        """The negative control: an unlabeled pool from a DIFFERENT
        distribution still self-trains (auditable iterations) — the
        baseline comparison in the route layer is where the damage
        shows, never a silent success claim."""
        rng = np.random.default_rng(11)
        X_lab, y_lab = _linear_pool(20, seed=6)
        X_garbage = rng.uniform(50.0, 100.0, size=(25, 3))
        result = train_semi_supervised_regression(
            X_lab, y_lab, X_garbage, Ridge(), random_state=7,
        )
        assert len(result.iterations) >= 1
        assert result.n_labeled_end >= result.n_labeled_start

    def test_empty_unlabeled_pool_is_a_typed_error(self) -> None:
        X, y = _linear_pool(12, seed=8)
        with pytest.raises(DataValidationError, match="unlabeled pool is empty"):
            train_semi_supervised_regression(X, y, np.empty((0, 3)), Ridge())

    def test_non_finite_target_is_a_typed_error(self) -> None:
        X, y = _linear_pool(12, seed=9)
        y_bad = y.copy()
        y_bad[3] = np.nan
        with pytest.raises(DataValidationError, match="non-finite"):
            train_semi_supervised_regression(X, y_bad, X[:4], Ridge())

    def test_bad_hyperparameters_are_typed_errors(self) -> None:
        X, y = _linear_pool(12, seed=10)
        with pytest.raises(DataValidationError, match="ensemble_size"):
            train_semi_supervised_regression(
                X, y, X[:4], Ridge(), ensemble_size=1,
            )
        with pytest.raises(DataValidationError, match="accept_quantile"):
            train_semi_supervised_regression(
                X, y, X[:4], Ridge(), accept_quantile=0.0,
            )
        with pytest.raises(DataValidationError, match="max_iter"):
            train_semi_supervised_regression(
                X, y, X[:4], Ridge(), max_iter=0,
            )

    def test_unlabeled_features_never_carry_targets(self) -> None:
        """The engine's signature itself is the leakage guard: the
        unlabeled pool is features-only (the doctest's pool above
        passes y only for the labeled rows)."""
        import inspect

        sig = inspect.signature(train_semi_supervised_regression)
        params = list(sig.parameters)
        assert "y_labeled" in params
        assert "y_unlabeled" not in params, (
            "an unlabeled-target parameter would be the leakage hole"
        )


def _regression_csv(rows: int = 48) -> bytes:
    """A regression dataset: y = 2*x1 - 1.5*x2 + noise."""
    buf = io.StringIO()
    buf.write("x1,x2,y\n")
    rng = np.random.default_rng(21)
    for _ in range(rows):
        x1, x2 = rng.normal(), rng.normal()
        buf.write(f"{x1:.4f},{x2:.4f},{2.0 * x1 - 1.5 * x2 + 0.1:.4f}\n")
    return buf.getvalue().encode()


class TestRegressionRoute:
    @pytest.fixture()
    def client(self):
        app = create_app(token=TEST_TOKEN)
        with TestClient(app, base_url="http://127.0.0.1") as tc:
            yield tc

    def _upload(self, client) -> str:
        r = client.post(
            "/api/v1/datasets",
            headers={"X-Session-Token": TEST_TOKEN},
            files={"file": ("reg.csv", _regression_csv(), "text/csv")},
            data={"target": "y", "mode": "sync"},
        )
        assert r.status_code == 200, r.text
        return r.json()["dataset"]["dataset_id"]

    def test_train_with_mask_and_baseline_comparison(self, client):
        dataset_id = self._upload(client)
        r = client.post(
            "/api/v1/semi-supervised/regression/train",
            headers={"X-Session-Token": TEST_TOKEN},
            json={
                "dataset_id": dataset_id,
                "mask_fraction": 0.5,
                "random_state": 7,
                "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        view = r.json()["semi_supervised_regression"]
        assert view["method"] == "ensemble_self_training_regression"
        assert view["n_pseudo_labeled"] >= 0
        assert view["stopping_reason"] in (
            "max-iterations", "no-accepts", "unlabeled-exhausted",
        )
        assert len(view["iterations"]) >= 1
        # the mandated baseline comparison on the same held-out split
        baseline = view["baseline_comparison"]
        assert baseline["holdout_size"] >= 2
        for lane in ("supervised", "semi_supervised"):
            for metric in ("mae", "rmse", "r2"):
                assert isinstance(baseline[lane][metric], (int, float))
        assert view["model_id"].startswith("mdl-")

    def test_classification_dataset_is_refused(self, client):
        """The classification lane refuses regression datasets and this
        lane refuses classification datasets — both honestly."""
        buf = io.StringIO()
        buf.write("x1,y\n")
        for i in range(24):
            buf.write(f"{0.1 * i},{i % 2}\n")
        r = client.post(
            "/api/v1/datasets",
            headers={"X-Session-Token": TEST_TOKEN},
            files={"file": ("cls.csv", buf.getvalue().encode(), "text/csv")},
            data={"target": "y", "mode": "sync"},
        )
        assert r.status_code == 200, r.text
        cls_id = r.json()["dataset"]["dataset_id"]
        r = client.post(
            "/api/v1/semi-supervised/regression/train",
            headers={"X-Session-Token": TEST_TOKEN},
            json={"dataset_id": cls_id, "mode": "sync"},
        )
        assert r.status_code == 422
        assert "regression dataset" in r.json()["detail"]

    def test_unknown_dataset_404(self, client):
        r = client.post(
            "/api/v1/semi-supervised/regression/train",
            headers={"X-Session-Token": TEST_TOKEN},
            json={"dataset_id": "no-such", "mode": "sync"},
        )
        assert r.status_code == 404

    def test_marker_encoded_target_without_mask(self, client):
        """Marker-encoded unlabeled rows (the no-mask path)."""
        buf = io.StringIO()
        buf.write("x1,x2,y\n")
        rng = np.random.default_rng(5)
        for i in range(40):
            x1, x2 = rng.normal(), rng.normal()
            y = -1 if i >= 20 else 2.0 * x1 - 1.5 * x2
            buf.write(f"{x1:.4f},{x2:.4f},{y if y == -1 else round(y, 4)}\n")
        r = client.post(
            "/api/v1/datasets",
            headers={"X-Session-Token": TEST_TOKEN},
            files={"file": ("marked.csv", buf.getvalue().encode(), "text/csv")},
            data={"target": "y", "mode": "sync"},
        )
        assert r.status_code == 200, r.text
        r = client.post(
            "/api/v1/semi-supervised/regression/train",
            headers={"X-Session-Token": TEST_TOKEN},
            json={"dataset_id": r.json()["dataset"]["dataset_id"],
                  "mode": "sync"},
        )
        assert r.status_code == 200, r.text
