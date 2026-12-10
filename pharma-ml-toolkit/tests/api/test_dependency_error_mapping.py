"""part28 (the runtime probe) — an absent optional wheel is an honest 422.

The probe found three sync lanes answering a bare 500 without torch:
``/dl/autoencoder-train``, ``/generative/gan/train`` and
``/generative/diffusion/train``.  Their sync ``except`` tuples name
``DataValidationError``/``ModelError``/``ValueError`` but not
``DependencyError``, and the app mapped only the first two.  The app
now maps ``DependencyError`` to 422 with its pip hint.
"""

from __future__ import annotations

import time

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.application import deep_learning as deep_learning_use_cases
from pharmaml.application import generative as generative_use_cases
from pharmaml.exceptions import DependencyError

TEST_TOKEN = "test-session-token-0123456789"

TORCH_HINT = (
    "deep learning models require torch — from the toolkit package root "
    "run: python -m pip install -e '.[deep]'"
)

# (module, the builder the sync body constructs, path, extra fields)
#
# R462 (the r460 collision-truing class, behavioral variant): the dl
# autoencoder lane's constructor call site moved with the train body to
# ``pharmaml.application.deep_learning`` — the monkeypatch target is the
# OWNING module now.
# R464 (the same class, the generative rows follow): the GAN and
# diffusion train bodies moved with their constructors to
# ``pharmaml.application.generative`` — the generative rows' patch
# targets re-scoped to the owning module too.
SYNC_TRAINING_LANES = [
    (deep_learning_use_cases, "TabularAutoencoder",
     "/api/v1/dl/autoencoder-train", {"epochs": 1}),
    (generative_use_cases, "FeatureSpaceGAN",
     "/api/v1/generative/gan/train", {"epochs": 1}),
    (generative_use_cases, "FeatureSpaceDiffusion",
     "/api/v1/generative/diffusion/train", {"epochs": 1, "timesteps": 2}),
]


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


@pytest.fixture()
def dataset_id(client) -> str:
    rows = ["x1,x2,y"] + [
        f"{round(0.1 * i + 0.5, 3)},{(i * 7) % 5 * 0.25},{i % 2}"
        for i in range(24)
    ]
    r = client.post(
        "/api/v1/datasets",
        files={"file": ("d.csv", ("\n".join(rows) + "\n").encode(),
                        "text/csv")},
        data={"target": "y", "mode": "sync"},
        headers=auth_headers(),
    )
    assert r.status_code == 200, r.text
    return r.json()["dataset"]["dataset_id"]


def _absent_torch(*_args, **_kwargs):
    raise DependencyError(TORCH_HINT)


@pytest.mark.parametrize(
    ("module", "builder", "path", "extra"),
    SYNC_TRAINING_LANES,
    ids=[lane[2].rsplit("/", 1)[-1] for lane in SYNC_TRAINING_LANES],
)
def test_missing_torch_is_the_pip_hinted_422(
    client, dataset_id, monkeypatch, module, builder, path, extra
) -> None:
    monkeypatch.setattr(module, builder, _absent_torch)

    r = client.post(
        path,
        json={"dataset_id": dataset_id, "mode": "sync", **extra},
        headers=auth_headers(),
    )

    assert r.status_code == 422, r.text
    assert r.json() == {"detail": TORCH_HINT}


@pytest.mark.parametrize(
    ("module", "builder", "path", "extra"),
    SYNC_TRAINING_LANES,
    ids=[lane[2].rsplit("/", 1)[-1] for lane in SYNC_TRAINING_LANES],
)
def test_missing_torch_in_job_mode_names_the_wheel(
    client, dataset_id, monkeypatch, module, builder, path, extra
) -> None:
    """The UI trains in job mode; the failed job must carry the hint."""
    monkeypatch.setattr(module, builder, _absent_torch)

    r = client.post(
        path,
        json={"dataset_id": dataset_id, "mode": "job", **extra},
        headers=auth_headers(),
    )
    assert r.status_code == 200, r.text

    job_id = r.json()["job"]["job_id"]
    view = {}
    for _ in range(100):
        view = client.get(
            f"/api/v1/jobs/{job_id}", headers=auth_headers()
        ).json()
        if view["state"] in ("COMPLETED", "FAILED", "CANCELLED"):
            break
        time.sleep(0.05)

    assert view["state"] == "FAILED"
    assert TORCH_HINT in view["error"]
