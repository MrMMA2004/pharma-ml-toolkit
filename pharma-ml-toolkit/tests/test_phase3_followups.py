"""part34 Phase 3 follow-ups — P3-03, P3-04, P3-05.

Pins the three open Phase 3 audit findings:
* P3-03 — benchmark manifests carry environment + protocol metadata;
* P3-04 — reproducibility manifest and model card include FAIR metadata;
* P3-05 — MLP convergence warnings stay visible and their metadata lands
  in the RunStore experiment-run provenance.
"""

from __future__ import annotations

import importlib.util
import json
import sys
import warnings
from pathlib import Path

import numpy as np
import pandas as pd
from fastapi.testclient import TestClient
from sklearn.exceptions import ConvergenceWarning
from sklearn.linear_model import LinearRegression

from pharmaml.api import create_app
from pharmaml.ml.model_card import build_model_card, model_card_html, model_card_markdown
from pharmaml.ml.persistence import save_model

ROOT = Path(__file__).resolve().parents[1]
TOOLS = ROOT / "tools"
TEST_TOKEN = "test-session-token-0123456789"


def _auth() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


def _load_tool(name: str):
    path = TOOLS / f"{name}.py"
    spec = importlib.util.spec_from_file_location(f"part34_{name}", path)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


def _upload_classification(client: TestClient) -> dict:
    rng = np.random.default_rng(11)
    x1 = rng.normal(size=40)
    x2 = rng.normal(size=40)
    y = (x1 + 0.5 * x2 > 0.0).astype(int)
    csv = pd.DataFrame({"x1": x1, "x2": x2, "y": y}).to_csv(index=False).encode()
    r = client.post(
        "/api/v1/datasets",
        headers=_auth(),
        files={"file": ("conv.csv", csv, "text/csv")},
        data={"target": "y", "mode": "sync"},
    )
    assert r.status_code == 200, r.text
    return r.json()["dataset"]


# -- P3-03 benchmark manifest metadata --------------------------------------


def test_benchmark_manifest_builder_has_environment_and_protocol():
    core = _load_tool("benchmark_core")
    manifest = core.build_manifest()
    assert manifest["schema"] == core.MANIFEST_SCHEMA
    assert manifest["created"]
    for key in ("python", "implementation", "machine", "system"):
        assert key in manifest["platform"]
    for package in ("numpy", "pandas", "scikit-learn", "scipy"):
        assert package in manifest["packages"]
    assert "git_revision" in manifest
    protocol = manifest["protocol"]
    assert protocol["repeats"] == core.REPEATS
    assert protocol["tolerance"] == core.TOLERANCE
    assert protocol["warmup"] is True
    assert set(protocol["operations"]) == {
        "pandas describe 2000x20",
        "rf fit 2000x20",
    }
    assert protocol["operations"]["rf fit 2000x20"]["seed"] == 0
    assert protocol["operations"]["rf fit 2000x20"]["n_estimators"] == 50


def test_new_baseline_writes_companion_manifest(tmp_path, monkeypatch):
    core = _load_tool("benchmark_core")
    baseline_path = tmp_path / "benchmark_baseline.json"
    manifest_path = tmp_path / "benchmark_baseline.manifest.json"
    fixed = {"pandas describe 2000x20": 1.0, "rf fit 2000x20": 2.0}
    monkeypatch.setattr(core, "BASELINE", baseline_path)
    monkeypatch.setattr(core, "_measure", lambda: fixed)
    assert core.main() == 0
    assert json.loads(baseline_path.read_text(encoding="utf-8")) == fixed
    assert manifest_path.is_file(), "new baseline must write its companion manifest"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    assert manifest["schema"] == core.MANIFEST_SCHEMA
    assert manifest["baseline_file"] == "benchmark_baseline.json"
    assert manifest["results"] == fixed
    assert manifest["protocol"] == core.PROTOCOL
    assert manifest["platform"]["python"]
    assert "numpy" in manifest["packages"]


def test_committed_baseline_manifest_is_honest():
    core = _load_tool("benchmark_core")
    manifest_path = TOOLS / "benchmark_baseline.manifest.json"
    assert manifest_path.is_file(), "legacy baseline needs an explicit manifest"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    assert manifest["schema"] == core.MANIFEST_SCHEMA
    assert manifest["baseline_file"] == "benchmark_baseline.json"
    assert manifest["protocol"] == core.PROTOCOL
    # The legacy baseline's host/stack were not captured; never fabricate them.
    assert manifest["platform"] is None
    assert manifest["packages"] is None
    assert "not recorded" in manifest["environment_note"].lower()


def test_trend_history_records_carry_manifest(tmp_path, monkeypatch):
    core = _load_tool("benchmark_core")
    trend = _load_tool("benchmark_trend")
    history = tmp_path / "benchmark_history.jsonl"
    fixed = {"pandas describe 2000x20": 1.0, "rf fit 2000x20": 2.0}
    monkeypatch.setitem(sys.modules, "benchmark_core", core)
    monkeypatch.setattr(core, "_measure", lambda: fixed)
    monkeypatch.setattr(trend, "HISTORY", history)
    assert trend.main(check=False) == 0
    row = json.loads(history.read_text(encoding="utf-8").splitlines()[0])
    assert row["timestamp"]
    assert row["results"] == fixed
    assert row["manifest"]["schema"] == core.MANIFEST_SCHEMA
    assert row["manifest"]["protocol"] == core.PROTOCOL
    assert row["manifest"]["platform"]["python"]
    assert "git_revision" in row["manifest"]


# -- P3-04 FAIR metadata in manifest and model card -------------------------


def test_reproducibility_manifest_has_fair_metadata(tmp_path):
    from pharmaml.studio import write_manifest

    out = tmp_path / "manifest.json"
    write_manifest(out)
    manifest = json.loads(out.read_text(encoding="utf-8"))
    fair = manifest["fair_metadata"]
    assert fair["schema"] == "pharmaml-fair/1"
    assert fair["license"] == "MIT"
    assert fair["repository"] == "https://github.com/MrMMA2004/pharma-ml-toolkit"
    assert fair["citation"]["file"] == "CITATION.cff"
    assert "cheminformatics" in fair["keywords"]
    assert fair["persistent_identifier"] is None


def test_model_card_has_fair_metadata_and_renders_it(tmp_path):
    rng = np.random.default_rng(0)
    frame = pd.DataFrame(rng.normal(size=(60, 3)), columns=["a", "b", "c"])
    model = LinearRegression().fit(frame, 2.0 * frame["a"] - frame["b"])
    path = tmp_path / "lin.joblib"
    save_model(model, path, name="lin", task="regression", features=["a", "b", "c"])
    card = build_model_card(path)
    fair = card["fair_metadata"]
    assert fair["license"] == "MIT"
    assert fair["citation"]["file"] == "CITATION.cff"
    assert "QSAR" in fair["keywords"]
    markdown = model_card_markdown(card)
    assert "## FAIR metadata" in markdown
    assert "MIT" in markdown
    assert "CITATION.cff" in markdown
    assert "https://github.com/MrMMA2004/pharma-ml-toolkit" in markdown
    html = model_card_html(card)
    assert "FAIR metadata" in html and "MIT" in html


# -- P3-05 W-03 convergence metadata in run provenance ---------------------


def test_mlp_convergence_warning_stays_visible_and_lands_in_run_provenance():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as client:
        dataset = _upload_classification(client)
        with warnings.catch_warnings(record=True) as caught:
            warnings.simplefilter("always")
            r = client.post(
                "/api/v1/ml/train",
                headers=_auth(),
                json={
                    "dataset_id": dataset["dataset_id"],
                    "model": "ann",
                    "task": "classification",
                    "tune": False,
                    "cv": 2,
                    "n_jobs": 1,
                    "preprocess": True,
                    "random_state": 42,
                    "model_params": {"max_iter": 1},
                    "mode": "sync",
                },
            )
        assert r.status_code == 200, r.text
        assert any(
            issubclass(item.category, ConvergenceWarning) for item in caught
        ), "the MLP ConvergenceWarning must stay visible, not be suppressed"
        runs = client.get("/api/v1/runs", headers=_auth()).json()["runs"]
        assert runs
        record = client.get(
            f"/api/v1/runs/{runs[0]['run_id']}", headers=_auth()
        ).json()
        convergence = record["algorithm"]["convergence"]
        assert convergence["estimator"] == "MLPClassifier"
        assert convergence["max_iter"] == 1
        assert convergence["n_iter"] == 1
        assert convergence["n_iter"] == convergence["max_iter"]
        assert convergence["converged"] is False
        assert isinstance(convergence["tol"], float)
        assert isinstance(convergence["n_iter_no_change"], int)
