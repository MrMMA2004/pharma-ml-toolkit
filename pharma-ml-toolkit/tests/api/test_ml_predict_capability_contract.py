"""part30 Phase 3 (r730) — the predict_proba capability contract.

The reported defects: ``deep_mlp_regressor does not expose
predict_proba`` / ``svm does not expose predict_proba`` answered with
422s the GUI itself provoked — the ML page's ``predictProba`` toggle
defaulted to ON with no knowledge of whether the fitted estimator
truly exposes ``predict_proba``.

This is the red-first pin of the fix's three rails:

(a) the capability derivation — one shared helper derives
    ``predict_proba`` / ``decision_function`` support from the FITTED
    estimator (never the family name: SVC without ``probability=True``
    has no attribute; the deep MLP regressor has none; a Pipeline
    proxies the final step);

(b) the typed metadata on the trained-model responses — both
    ``GET /api/v1/ml/trained`` and ``GET /api/v1/ml/trained/{id}``
    carry a ``capabilities`` block the GUI can gate on, derived from
    the fitted estimator at view time (the same source of truth the
    predict route consults);

(c) the honest refusal STAYS for malformed direct API calls (the 422
    detail naming the model), and the shipped probability matrix is
    validated before it rides the response (class order, finite
    values, shape, row sums) — a NaN/shape-corrupt ``predict_proba``
    must be refused, never fabricated through.
"""

from __future__ import annotations

import io

import numpy as np
import pytest
from fastapi.testclient import TestClient
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC, SVR

from pharmaml.api import create_app
from pharmaml.ml._estimator_compat import predict_capabilities
from pharmaml.runtime.stores import TrainedModelRecord

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


# ---------------------------------------------------------------- the
# helper contract: capability derived from the FITTED estimator
# ----------------------------------------------------------------

class TestCapabilityDerivation:
    """§3.1/§3.2 — every fitted estimator answers honestly."""

    def test_logistic_regression_has_both(self):
        est = LogisticRegression().fit([[0.0], [1.0]], [0, 1])
        caps = predict_capabilities(est)
        assert caps["predict_proba"] is True
        assert caps["decision_function"] is True

    def test_svr_has_no_predict_proba(self):
        est = SVR().fit([[0.0], [1.0]], [0.0, 1.0])
        caps = predict_capabilities(est)
        assert caps["predict_proba"] is False
        # SVR has no decision_function either (margins are a
        # classifier lane in sklearn 1.10) — the derived block says so
        # honestly rather than inventing a margin score
        assert caps["decision_function"] is False

    def test_svc_probability_disabled_has_no_predict_proba(self):
        # the fitted-SVC class: probability=False (the sklearn default)
        # means the attribute genuinely does not exist — never a
        # silent retrain to enable it
        est = SVC(probability=False).fit([[0.0], [1.0]], [0, 1])
        caps = predict_capabilities(est)
        assert caps["predict_proba"] is False
        assert caps["decision_function"] is True

    def test_svc_probability_enabled_has_predict_proba(self):
        est = SVC(probability=True).fit([[0.0], [1.0]], [0, 1])
        caps = predict_capabilities(est)
        assert caps["predict_proba"] is True

    def test_random_forest_classifier(self):
        est = RandomForestClassifier(n_estimators=5).fit(
            [[0.0], [1.0]], [0, 1]
        )
        caps = predict_capabilities(est)
        assert caps["predict_proba"] is True
        assert caps["decision_function"] is False

    def test_ridge_has_neither(self):
        est = Ridge().fit([[0.0], [1.0]], [0.0, 1.0])
        caps = predict_capabilities(est)
        assert caps["predict_proba"] is False
        assert caps["decision_function"] is False

    def test_pipeline_proxies_the_final_step(self):
        ok = Pipeline(
            [("scale", StandardScaler()), ("clf", LogisticRegression())]
        ).fit([[0.0], [1.0]], [0, 1])
        assert predict_capabilities(ok)["predict_proba"] is True
        no = Pipeline(
            [("scale", StandardScaler()), ("reg", SVR())]
        ).fit([[0.0], [1.0]], [0.0, 1.0])
        assert predict_capabilities(no)["predict_proba"] is False

    def test_deep_mlp_regressor_has_no_predict_proba(self):
        # the reported defect's own family: torch present or absent,
        # the regressor must answer False (the classifier's counter is
        # pinned in its own test when torch imports)
        try:
            from pharmaml.ml.neural import DeepMLPClassifier, DeepMLPRegressor
        except (ImportError, OSError):  # pragma: no cover - torch-less CI
            pytest.skip("torch unavailable — the deep-MLP lanes skip as in CI")
        X = np.random.default_rng(7).random((24, 3))
        y = X[:, 0] * 2.0 + 1.0
        reg = DeepMLPRegressor(hidden_layers=[8], epochs=2).fit(X, y)
        assert predict_capabilities(reg)["predict_proba"] is False
        clf = DeepMLPClassifier(hidden_layers=[8], epochs=2).fit(
            X, (X[:, 0] > 0.5).astype(int)
        )
        assert predict_capabilities(clf)["predict_proba"] is True

    def test_unknown_estimator_fails_closed(self):
        # an object with no predict/predict_proba at all: the helper
        # must not invent a capability
        class _Bare:
            pass

        caps = predict_capabilities(_Bare())
        assert caps["predict_proba"] is False


# ---------------------------------------------------------------- the
# trained-model responses carry the typed capability metadata
# ----------------------------------------------------------------

def _upload(client: TestClient, csv: bytes, name: str, target: str) -> dict:
    r = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": (name, csv, "text/csv")},
        data={"target": target, "mode": "sync"},
    )
    assert r.status_code == 200, r.text
    return r.json()["dataset"]


def _small_reg_csv() -> bytes:
    buf = io.StringIO()
    buf.write("x1,x2,y\n")
    for i in range(40):
        buf.write(
            f"{round(0.25 * i + 0.5, 3)},{(i * 3) % 7 * 0.5},"
            f"{round(2.0 * (0.25 * i + 0.5) + (i * 3) % 7 * 0.25 + 0.01 * i, 3)}\n"
        )
    return buf.getvalue().encode()


def _small_cls_csv() -> bytes:
    buf = io.StringIO()
    buf.write("x1,x2,y\n")
    for i in range(40):
        label = i % 2
        buf.write(f"{round(0.1 * i, 3)},{round(0.3 * i % 5, 3)},{label}\n")
    return buf.getvalue().encode()


def _train_sync(client: TestClient, ds: dict, model: str, task: str) -> dict:
    r = client.post(
        "/api/v1/ml/train",
        headers=auth_headers(),
        json={
            "dataset_id": ds["dataset_id"],
            "model": model,
            "task": task,
            "mode": "sync",
        },
    )
    assert r.status_code == 200, r.text
    return r.json()


class TestTrainedViewCapabilities:
    def test_regression_model_view_says_no_proba(self, client):
        ds = _upload(client, _small_reg_csv(), "reg.csv", "y")
        body = _train_sync(client, ds, "ridge", "regression")
        model_id = body["model"]["model_id"]

        # the single view
        r = client.get(f"/api/v1/ml/trained/{model_id}", headers=auth_headers())
        assert r.status_code == 200, r.text
        caps = r.json()["capabilities"]
        assert caps["predict_proba"] is False
        assert caps["predict"] is True

        # the listing carries the same block
        r = client.get("/api/v1/ml/trained", headers=auth_headers())
        assert r.status_code == 200, r.text
        entry = next(
            m for m in r.json()["models"] if m["model_id"] == model_id
        )
        assert entry["capabilities"] == caps

    def test_classifier_model_view_says_yes_proba(self, client):
        ds = _upload(client, _small_cls_csv(), "cls.csv", "y")
        body = _train_sync(client, ds, "random_forest", "classification")
        model_id = body["model"]["model_id"]
        r = client.get(f"/api/v1/ml/trained/{model_id}", headers=auth_headers())
        assert r.status_code == 200, r.text
        caps = r.json()["capabilities"]
        assert caps["predict_proba"] is True
        assert caps["predict"] is True


# ---------------------------------------------------------------- the
# predict lane: honest refusal stays, prediction-only works, and the
# shipped probability matrix is validated
# ----------------------------------------------------------------

class TestPredictLane:
    def test_regression_predict_proba_true_still_refuses_honestly(
        self, client
    ):
        """§3.6 — the malformed direct API call keeps its typed 422."""
        ds = _upload(client, _small_reg_csv(), "reg.csv", "y")
        body = _train_sync(client, ds, "ridge", "regression")
        model_id = body["model"]["model_id"]
        r = client.post(
            "/api/v1/ml/predict",
            headers=auth_headers(),
            json={
                "model_id": model_id,
                "dataset_id": ds["dataset_id"],
                "predict_proba": True,
                "mode": "sync",
            },
        )
        assert r.status_code == 422, r.text
        detail = str(r.json()["detail"])
        assert "does not expose" in detail
        assert "predict_proba" in detail
        assert "ridge" in detail

    def test_regression_predict_proba_false_answers_200(self, client):
        ds = _upload(client, _small_reg_csv(), "reg.csv", "y")
        body = _train_sync(client, ds, "ridge", "regression")
        model_id = body["model"]["model_id"]
        r = client.post(
            "/api/v1/ml/predict",
            headers=auth_headers(),
            json={
                "model_id": model_id,
                "dataset_id": ds["dataset_id"],
                "predict_proba": False,
                "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        payload = r.json()
        assert "probabilities" not in payload
        assert payload["n_rows"] > 0

    def test_classifier_predict_proba_ships_validated_block(self, client):
        ds = _upload(client, _small_cls_csv(), "cls.csv", "y")
        body = _train_sync(client, ds, "random_forest", "classification")
        model_id = body["model"]["model_id"]
        r = client.post(
            "/api/v1/ml/predict",
            headers=auth_headers(),
            json={
                "model_id": model_id,
                "dataset_id": ds["dataset_id"],
                "predict_proba": True,
                "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        proba = r.json()["probabilities"]
        classes = list(proba["classes"])
        assert len(classes) == 2
        for row in proba["rows"]:
            assert len(row) == 2
            assert all(np.isfinite(v) for v in row)
            assert abs(sum(row) - 1.0) < 1e-6


# ---------------------------------------------------------------- the
# probability-matrix validation: corrupted predict_proba outputs are
# refused, never shipped
# ----------------------------------------------------------------

class _FakeClassifier:
    """A minimal estimator the route can register and predict with.

    ``bad`` selects the corruption: ``'nan'`` (a NaN entry), ``'shape'``
    (wrong column count) and ``'sum'`` (rows that do not sum to 1).
    """

    def __init__(self, bad: str) -> None:
        self.bad = bad
        self.classes_ = np.array([0, 1])
        self._fit_X = None

    def fit(self, X, y):
        self._fit_X = np.asarray(X, dtype=float)
        return self

    def predict(self, X):
        return np.zeros(len(X), dtype=int)

    def predict_proba(self, X):
        n = len(X)
        if self.bad == "nan":
            rows = np.full((n, 2), 0.5)
            rows[0, 0] = np.nan
        elif self.bad == "shape":
            rows = np.full((n, 3), 1.0 / 3.0)
        else:  # 'sum'
            rows = np.full((n, 2), 0.7)
        return rows


def _register_fake(client: TestClient, bad: str) -> str:
    from sklearn.base import BaseEstimator, ClassifierMixin

    class _Fake(BaseEstimator, ClassifierMixin):
        def __init__(self, bad: str = "nan"):
            self.bad = bad
            self.classes_ = np.array([0, 1])

        def fit(self, X, y=None):
            return self

        def predict(self, X):
            return np.zeros(len(X), dtype=int)

        def predict_proba(self, X):
            n = len(X)
            if self.bad == "nan":
                rows = np.full((n, 2), 0.5)
                rows[0, 0] = np.nan
            elif self.bad == "shape":
                rows = np.full((n, 3), 1.0 / 3.0)
            else:  # 'sum'
                rows = np.full((n, 2), 0.7)
            return rows

    model = _Fake(bad=bad)
    record = TrainedModelRecord(
        model_id=f"fake-{bad}",
        model=model,
        name=f"fake_{bad}",
        task="classification",
        dataset_id=None,
        target=None,
        features=["x1", "x2"],
        n_train_rows=4,
        best_params={},
        cv_scores=None,
        cv_mean=None,
        cv_std=None,
        fit_seconds=0.0,
    )
    client.app.state.model_store.register(record)
    return record.model_id


class TestProbabilityMatrixValidation:
    @pytest.mark.parametrize("bad", ["nan", "shape", "sum"])
    def test_corrupt_probability_matrix_refused(self, client, bad):
        model_id = _register_fake(client, bad)
        r = client.post(
            "/api/v1/ml/predict",
            headers=auth_headers(),
            json={
                "model_id": model_id,
                "rows": [
                    {"x1": 1.0, "x2": 2.0},
                    {"x1": 3.0, "x2": 4.0},
                ],
                "predict_proba": True,
                "mode": "sync",
            },
        )
        assert r.status_code == 422, r.text
        detail = str(r.json()["detail"])
        # the refusal names the violated rail (shape / class order /
        # finite / row sums) — never a shipped corrupt matrix
        assert (
            "predict_proba" in detail
            or "classes_" in detail
            or "sum to 1" in detail
        ), detail

    def test_corrupt_matrix_prediction_only_still_answers(self, client):
        """The corruption lives in the probability lane only — with
        predict_proba off the prediction must still answer."""
        model_id = _register_fake(client, "nan")
        r = client.post(
            "/api/v1/ml/predict",
            headers=auth_headers(),
            json={
                "model_id": model_id,
                "rows": [{"x1": 1.0, "x2": 2.0}],
                "predict_proba": False,
                "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        assert "probabilities" not in r.json()
