"""r762 — the trained-model import lane (the save/import/apply ask).

The user's ask: a section that SAVES the trained model (the artifacts'
export lane already rides ``pharmaml.ml.persistence.save_model``) and
another section that IMPORTS a trained model and applies it to a NEW
dataset.  This suite pins the import lane's contract end-to-end:

* a real round trip — fit → ``save_model`` → ``POST /api/v1/ml/import``
  → the registry → ``POST /api/v1/ml/predict`` on a freshly
  registered dataset (the apply-to-new-dataset flow, one lane);
* the honesty rails — a non-PharmaML joblib, a bundle without its
  feature contract, a bundle with a task the predict lane cannot
  serve, a wrong-suffix upload: each the typed 422 with its own words,
  never a silent failure;
* the version-skew warning rides the answer verbatim (never silently).
"""

from __future__ import annotations

import tempfile
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from sklearn.linear_model import Ridge

from pharmaml.api import create_app
from pharmaml.ml.persistence import save_model
from pharmaml.ml.gnn import GraphClassifier, synthetic_motif_graphs
from pharmaml.ml.cnn import SequenceCNNClassifier
from pharmaml.ml.autoencoder import TabularAutoencoder
from pharmaml.ml.mpnn import DMPNN

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _ridge_bundle(tmp_path: Path, **overrides) -> bytes:
    """A REAL fitted Ridge bundle saved through the persistence engine."""
    model = Ridge(alpha=1.0)
    X = [[0.0, 0.0], [1.0, 1.0], [2.0, 2.0], [3.0, 3.0]]
    y = [0.0, 1.0, 2.0, 3.0]
    model.fit(X, y)
    kwargs = {
        "features": ["a", "b"],
        "task": "regression",
        "best_params": {"alpha": 1.0},
        "metrics": {"cv_mean": 0.99},
        "target": "c",
    }
    kwargs.update(overrides)
    target = tmp_path / "ridge.joblib"
    save_model(
        model,
        target,
        name="ridge-import-test",
        **kwargs,
    )
    return target.read_bytes()


def _register_dataset(client, csv_text: str) -> str:
    response = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": ("new_batch.csv", csv_text.encode("utf-8"), "text/csv")},
        data={"mode": "sync", "target": "c"},
    )
    assert response.status_code == 200, response.text
    return response.json()["dataset"]["dataset_id"]


def test_import_round_trip_then_predict_on_new_dataset(
    client, tmp_path: Path
):
    """THE user flow: import a saved model, apply it to a new dataset."""
    bundle = _ridge_bundle(tmp_path)
    response = client.post(
        "/api/v1/ml/import",
        headers=auth_headers(),
        files={"file": ("ridge.joblib", bundle, "application/octet-stream")},
    )
    assert response.status_code == 200, response.text
    answer = response.json()
    assert answer["imported"] is True
    view = answer["model"]
    assert view["name"] == "ridge-import-test"
    assert view["task"] == "regression"
    assert view["features"] == ["a", "b"]
    assert view["dataset_id"] is None
    assert answer["bundle"]["target"] == "c"
    assert answer["bundle"]["best_params"] == {"alpha": 1.0}
    assert answer["bundle"]["metrics"]["cv_mean"] == 0.99
    assert answer["version_warning"] is None

    # the apply lane: a NEW registered dataset (a,b,c) predicted on
    csv = "a,b,c\n4.0,4.0,4.0\n5.0,5.0,5.0\n6.0,6.0,6.0\n7.0,7.0,7.0\n"
    dataset_id = _register_dataset(client, csv)
    predict = client.post(
        "/api/v1/ml/predict",
        headers=auth_headers(),
        json={"model_id": view["model_id"], "dataset_id": dataset_id},
    )
    assert predict.status_code == 200, predict.text
    payload = predict.json()
    assert payload["n_rows"] == 4
    assert len(payload["predictions"]) == 4
    assert "evaluation" in payload  # the target rides the new dataset


def test_import_refuses_the_wrong_suffix(client):
    response = client.post(
        "/api/v1/ml/import",
        headers=auth_headers(),
        files={"file": ("model.txt", b"not a bundle", "text/plain")},
    )
    assert response.status_code == 422
    assert ".joblib/.pkl" in response.json()["detail"]


def test_import_refuses_a_non_pharmaml_joblib(client):
    import joblib

    with tempfile.TemporaryDirectory() as tmp:
        raw = Path(tmp) / "junk.joblib"
        joblib.dump({"junk": 1}, raw)
        response = client.post(
            "/api/v1/ml/import",
            headers=auth_headers(),
            files={"file": ("junk.joblib", raw.read_bytes(), "application/octet-stream")},
        )
    assert response.status_code == 422
    assert "not a PharmaML model bundle" in response.json()["detail"]


def test_import_refuses_a_bundle_without_the_feature_contract(
    client, tmp_path: Path
):
    bundle = _ridge_bundle(tmp_path, features=None)
    response = client.post(
        "/api/v1/ml/import",
        headers=auth_headers(),
        files={"file": ("ridge.joblib", bundle, "application/octet-stream")},
    )
    assert response.status_code == 422
    assert "feature contract" in response.json()["detail"]


def test_import_refuses_a_task_the_predict_lane_cannot_serve(
    client, tmp_path: Path
):
    bundle = _ridge_bundle(tmp_path, task="autoencoder")
    response = client.post(
        "/api/v1/ml/import",
        headers=auth_headers(),
        files={"file": ("ridge.joblib", bundle, "application/octet-stream")},
    )
    assert response.status_code == 422
    assert "'autoencoder'" in response.json()["detail"]


def test_import_round_trips_the_version_skew_warning(client, tmp_path: Path):
    """A bundle whose recorded sklearn version differs from the runtime
    imports WITH the explicit warning — never silently, never refused."""
    bundle = _ridge_bundle(tmp_path)
    import joblib

    with tempfile.TemporaryDirectory() as tmp:
        staged = Path(tmp) / "skewed.joblib"
        bundle_dict = joblib.load(__import__("io").BytesIO(bundle))
        bundle_dict["metadata"]["sklearn_version"] = "0.0.0-fake"
        joblib.dump(bundle_dict, staged, compress=3)
        skewed = staged.read_bytes()
    response = client.post(
        "/api/v1/ml/import",
        headers=auth_headers(),
        files={"file": ("skewed.joblib", skewed, "application/octet-stream")},
    )
    assert response.status_code == 200, response.text
    warning = response.json()["version_warning"]
    assert warning is not None
    assert "0.0.0-fake" in warning
    assert "re-validate" in warning


def test_import_accepts_gnn_bundle_and_keeps_its_own_predict_lane(
    client, tmp_path: Path
):
    """A portable GNN stays a graph model after import; never tabular predict."""
    graphs, labels = synthetic_motif_graphs(12, seed=17)
    model = GraphClassifier(
        hidden=8, layers=1, conv="gcn", pool="mean", epochs=2, seed=17
    ).fit(graphs, labels)
    bundle_path = tmp_path / "graph.joblib"
    save_model(
        model,
        bundle_path,
        name="gnn-import-test",
        task="classification",
        features=[],
        best_params={"network": "gnn", "hidden": 8, "layers": 1},
    )

    response = client.post(
        "/api/v1/ml/import",
        headers=auth_headers(),
        files={
            "file": (
                "graph.joblib",
                bundle_path.read_bytes(),
                "application/octet-stream",
            )
        },
    )
    assert response.status_code == 200, response.text
    imported = response.json()
    assert imported["imported"] is True
    assert imported["model_family"] == "graph"
    assert imported["model"]["model_family"] == "graph"
    assert imported["model"]["features"] == []

    # The graph family continues through its native prediction contract.
    predict = client.post(
        "/api/v1/dl/gnn-predict",
        headers=auth_headers(),
        json={
            "model_id": imported["model"]["model_id"],
            "graphs": [
                {"x": graph.x.tolist(), "edge_index": graph.edge_index.tolist()}
                for graph in graphs[:3]
            ],
            "probabilities": True,
        },
    )
    assert predict.status_code == 200, predict.text
    answer = predict.json()
    assert answer["n_graphs"] == 3
    assert len(answer["predictions"]) == 3
    assert len(answer["probabilities"]) == 3

    # The tabular endpoint must not accidentally accept this imported model.
    tabular = client.post(
        "/api/v1/ml/predict",
        headers=auth_headers(),
        json={
            "model_id": imported["model"]["model_id"],
            "rows": [{"feature": 1.0}],
        },
    )
    assert tabular.status_code == 422
    assert "graph" in tabular.json()["detail"].lower()


def _import_saved_bundle(client, path: Path, filename: str) -> dict:
    response = client.post(
        "/api/v1/ml/import",
        headers=auth_headers(),
        files={
            "file": (
                filename,
                path.read_bytes(),
                "application/octet-stream",
            )
        },
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_import_accepts_sequence_cnn_and_uses_sequence_predict(
    client, tmp_path: Path
):
    rng = np.random.default_rng(17)
    X = rng.normal(size=(16, 8, 2)).astype(np.float32)
    y = np.asarray([0, 1] * 8)
    model = SequenceCNNClassifier(
        channels=2, kernel=3, n_layers=1, epochs=2,
        batch_size=4, learning_rate=0.01, weight_decay=0.0,
        patience=2, val_split=0.25, random_state=17, device="cpu",
    ).fit(X, y)
    bundle = tmp_path / "sequence.joblib"
    save_model(
        model, bundle, name="sequence-cnn-import-test",
        task="classification", features=[],
        best_params={"network": "sequence_cnn", "channels": 2},
    )

    imported = _import_saved_bundle(client, bundle, "sequence.joblib")
    model_id = imported["model"]["model_id"]
    assert imported["model_family"] == "sequence_cnn"
    assert imported["model"]["model_family"] == "sequence_cnn"

    response = client.post(
        "/api/v1/dl/cnn-predict",
        headers=auth_headers(),
        json={
            "model_id": model_id,
            "sequences": [
                {"steps": X[0].tolist()},
                {"steps": X[1].tolist()},
            ],
            "probabilities": True,
        },
    )
    assert response.status_code == 200, response.text
    assert len(response.json()["predictions"]) == 2
    assert len(response.json()["probabilities"]) == 2

    tabular = client.post(
        "/api/v1/ml/predict",
        headers=auth_headers(),
        json={"model_id": model_id, "rows": [{"x": 1.0}]},
    )
    assert tabular.status_code == 422


def test_import_accepts_dmpnn_and_uses_molecular_predict(
    client, tmp_path: Path
):
    smiles = [
        "C", "CC", "CCC", "CCCC", "CCO", "CCCO",
        "c1ccccc1", "Cc1ccccc1", "CC(=O)O", "CCN", "CCCl", "CCBr",
    ]
    targets = np.asarray([float(i % 5) for i in range(len(smiles))])
    model = DMPNN(hidden_size=8, depth=2, seed=17)
    model.fit(
        smiles, targets, epochs=2, lr=0.02, batch_size=12,
        standardize=True, seed=17,
    )
    bundle = tmp_path / "dmpnn.joblib"
    save_model(
        model, bundle, name="dmpnn-import-test",
        task="regression", features=["smiles"], target="pIC50",
        best_params={"network": "dmpnn", "hidden_size": 8, "depth": 2},
    )

    imported = _import_saved_bundle(client, bundle, "dmpnn.joblib")
    model_id = imported["model"]["model_id"]
    assert imported["model_family"] == "dmpnn"
    assert imported["model"]["features"] == ["smiles"]

    response = client.post(
        "/api/v1/dl/mpnn-predict",
        headers=auth_headers(),
        json={"model_id": model_id, "smiles": ["CCO", "c1ccccc1"]},
    )
    assert response.status_code == 200, response.text
    assert response.json()["n_valid"] == 2
    assert len(response.json()["predictions"]) == 2

    tabular = client.post(
        "/api/v1/ml/predict",
        headers=auth_headers(),
        json={"model_id": model_id, "rows": [{"smiles": "CCO"}]},
    )
    assert tabular.status_code == 422
    assert "molecular D-MPNN" in tabular.json()["detail"]


def test_import_accepts_autoencoder_and_validates_new_dataset_features(
    client, tmp_path: Path
):
    training = pd.DataFrame({
        "a": np.linspace(0.0, 1.0, 12),
        "b": np.linspace(1.0, 2.0, 12),
    })
    model = TabularAutoencoder(
        hidden_layers=(4,), latent_dim=2, epochs=2, batch_size=4,
        patience=2, val_split=0.25, random_state=17, device="cpu",
    ).fit(training)
    bundle = tmp_path / "autoencoder.joblib"
    save_model(
        model, bundle, name="autoencoder-import-test",
        task="unsupervised", features=["a", "b"],
        best_params={"network": "tabular_autoencoder", "latent_dim": 2},
    )

    imported = _import_saved_bundle(client, bundle, "autoencoder.joblib")
    model_id = imported["model"]["model_id"]
    assert imported["model_family"] == "tabular_autoencoder"

    # Column order differs from training but the same named features are aligned.
    reordered_id = _register_dataset(
        client,
        "b,a,c\n1.5,0.5,0\n1.6,0.6,1\n1.7,0.7,0\n",
    )
    encoded = client.post(
        "/api/v1/dl/autoencoder-encode",
        headers=auth_headers(),
        json={"model_id": model_id, "dataset_id": reordered_id, "top_k": 2},
    )
    assert encoded.status_code == 200, encoded.text
    assert encoded.json()["n_rows"] == 3

    # Matching width is insufficient when a trained feature is missing.
    mismatched_id = _register_dataset(
        client,
        "a,c\n0.5,0\n0.6,1\n0.7,0\n",
    )
    mismatch = client.post(
        "/api/v1/dl/autoencoder-encode",
        headers=auth_headers(),
        json={"model_id": model_id, "dataset_id": mismatched_id, "top_k": 2},
    )
    assert mismatch.status_code == 422
    assert "feature contract does not match" in mismatch.json()["detail"]
