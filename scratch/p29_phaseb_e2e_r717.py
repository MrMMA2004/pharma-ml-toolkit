#!/usr/bin/env python
"""part29 Phase B — the live ML-execution reproduction (r717, owner seat).

Drives the REAL route layer (the same /api/v1 routes MLPage.tsx calls) through
the part29 section-3 acceptance list, in-process through the FastAPI app
created exactly the way the shipped test-suite boots it (create_app + token):

  1. classification training (JOB mode, poll, metrics, parallelism advisory)
  2. regression training (SYNC mode, metrics)
  3. the trained model appears in the registry and reloads from the store
  4. prediction works with the trained model (rows + dataset lanes)
  5. split strategies (random/stratified/scaffold/group) carve BEFORE the fit,
     the group census + shared_groups leakage verdict reported
  6. cancellation mid-job -> typed cancelled state + honest 409 result lane
  7. typed error UX: unknown model, unknown dataset, negative-feature guard,
     cv-vs-rows guard, NaN target guard
  8. explicit n_jobs=-1 resolved memory-aware and REPORTED (never silent)

Honest scope: this is the API/JobManager layer the GUI calls; the real
Windows GUI acceptance stays the owner's physical-machine lane (recorded in
docs/audits/ML_FAILURE_ANALYSIS.md).
"""

from __future__ import annotations

import io
import sys
import time

import numpy as np
import pandas as pd
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"
OUT = open("scratch/p29_phaseb_e2e_r717.txt", "w", encoding="utf-8")


def log(msg: str = "") -> None:
    print(msg)
    OUT.write(msg + "\n")
    OUT.flush()


def auth() -> dict:
    return {"X-Session-Token": TEST_TOKEN}


def make_csv_frame(rare: bool = False) -> pd.DataFrame:
    """120 rows: numeric features w/ NaN, a categorical column, a SMILES
    column w/ two scaffold families, a binary target (+ optional rare third
    class with 3 rows — the checklist's hostile shape)."""
    rng = np.random.default_rng(42)
    n = 120
    f1 = rng.normal(size=n)
    f2 = rng.normal(size=n)
    f3 = rng.uniform(0, 10, size=n)
    f4 = rng.normal(size=n)
    f1[::17] = np.nan  # missing values
    cat = rng.choice(["a", "b", "c"], size=n)
    scaffolds = ["CC(=O)Oc1ccccc1C(=O)O"] * 60 + ["c1ccncc1CCN"] * 60
    smiles = [f"{s}{'C' * (i % 5)}" for i, s in enumerate(scaffolds)]
    y = (f2 > 0.1).astype(int)
    if rare:
        y[0:3] = 2  # the rare class
    return pd.DataFrame(
        {
            "smiles": smiles,
            "f1": f1,
            "f2": f2,
            "f3": f3,
            "f4": f4,
            "cat": cat,
            "activity": y,
        }
    )


def wait_job(client: TestClient, job_id: str, timeout: float = 180.0) -> dict:
    deadline = time.time() + timeout
    last = None
    while time.time() < deadline:
        r = client.get(f"/api/v1/jobs/{job_id}", headers=auth())
        assert r.status_code == 200, r.text
        last = r.json()
        if last["state"].lower() in ("completed", "failed", "cancelled"):
            return last
        time.sleep(0.4)
    raise AssertionError(f"job {job_id} timed out in {last and last['state']}")


def main() -> None:
    import pharmaml

    log("PHASE B E2E — r717 owner seat — the live route-layer reproduction")
    log(f"pharmaml {pharmaml.__version__} at {pharmaml.__file__}")
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as client:
        # ---------- 0. health + catalog ----------
        r = client.get("/api/v1/health", headers=auth())
        log(f"[health] {r.status_code}")
        r = client.get("/api/v1/ml/models", headers=auth())
        names = {e["name"] for e in r.json()["models"]}
        assert "logistic_regression" in names, "logistic_regression missing"
        assert "ridge" in names, "ridge missing"
        log(f"[catalog] {len(names)} models available")

        # ---------- 1. dataset upload (sync) ----------
        frame = make_csv_frame(rare=False)  # clean binary target for metrics
        buf = io.StringIO()
        frame.to_csv(buf, index=False)
        r = client.post(
            "/api/v1/datasets",
            headers=auth(),
            files={"file": ("cls.csv", buf.getvalue().encode(), "text/csv")},
            data={"mode": "sync", "target": "activity"},
        )
        assert r.status_code == 200, r.text
        ds = r.json()["dataset"]
        ds_id = ds["dataset_id"]
        log(f"[upload] ds={ds_id} rows={ds.get('rows')} task={ds.get('task')}")
        assert ds["task"] == "classification"

        # regression dataset: continuous target
        reg = frame.drop(columns=["activity"]).copy()
        reg["potency"] = 0.5 * frame["f3"] + np.nan_to_num(frame["f2"]) * 0.8
        buf2 = io.StringIO()
        reg.to_csv(buf2, index=False)
        r = client.post(
            "/api/v1/datasets",
            headers=auth(),
            files={"file": ("reg.csv", buf2.getvalue().encode(), "text/csv")},
            data={"mode": "sync", "target": "potency"},
        )
        assert r.status_code == 200, r.text
        reg_id = r.json()["dataset"]["dataset_id"]
        log(f"[upload-reg] ds={reg_id}")

        # ---------- 2. classification training, JOB mode ----------
        r = client.post(
            "/api/v1/ml/train",
            headers=auth(),
            json={
                "dataset_id": ds_id,
                "model": "logistic_regression",
                "task": "classification",
                "tune": True,
                "cv": 5,
                "n_jobs": 1,
                "mode": "job",
            },
        )
        assert r.status_code == 200, r.text
        job_id = r.json()["job"]["job_id"]
        rec = wait_job(client, job_id)
        log(f"[train-cls job] state={rec['state']} progress={rec['progress']}")
        assert rec["state"].lower() == "completed", rec.get("error")
        r = client.get(f"/api/v1/jobs/{job_id}/result", headers=auth())
        assert r.status_code == 200, r.text
        result = r.json()["result"]
        model_view = result["model"]
        cv_mean = model_view.get("cv_mean")
        log(
            f"[train-cls result] model_id={model_view['model_id']} "
            f"cv_mean={cv_mean} cv_scores={model_view.get('cv_scores')} "
            f"n_train_rows={model_view.get('n_train_rows')}"
        )
        par = result.get("parallelism", {})
        log(
            f"[parallelism advisory] requested={par.get('requested')} "
            f"executed={par.get('executed')} reason={par.get('reason')!r} "
            f"native_thread_limit={par.get('native_thread_limit')} "
            f"peak_rss={par.get('peak_rss_bytes')} sampled_rss={par.get('sampled_rss_bytes')}"
        )
        assert cv_mean is not None and np.isfinite(cv_mean), "no valid cv metrics"
        cls_model_id = model_view["model_id"]

        # ---------- 3. regression training, SYNC mode ----------
        r = client.post(
            "/api/v1/ml/train",
            headers=auth(),
            json={
                "dataset_id": reg_id,
                "model": "ridge",
                "task": "regression",
                "tune": True,
                "cv": 5,
                "n_jobs": 1,
                "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        payload = r.json()
        mv = payload["model"]
        log(
            f"[train-reg sync] model_id={mv['model_id']} cv_mean={mv.get('cv_mean')}"
        )
        assert mv.get("cv_mean") is not None and np.isfinite(mv["cv_mean"])
        reg_model_id = mv["model_id"]

        # ---------- 4. registry + reload + predict ----------
        r = client.get("/api/v1/ml/trained", headers=auth())
        listed = {m["model_id"]: m for m in r.json()["models"]}
        assert cls_model_id in listed and reg_model_id in listed
        log(f"[registry] {len(listed)} trained models listed")
        r = client.get(f"/api/v1/ml/trained/{cls_model_id}", headers=auth())
        assert r.status_code == 200, r.text
        view = r.json()
        assert view["task"] == "classification"
        log(f"[reload view] name={view['name']} features={len(view['features'])}")

        # predict with the reloaded model (rows lane) — the model's own
        # feature list is the contract (the loader excluded smiles/cat)
        row = {"f1": 0.5, "f2": 1.0, "f3": 5.0, "f4": -0.2}
        r = client.post(
            "/api/v1/ml/predict",
            headers=auth(),
            json={
                "model_id": cls_model_id,
                "rows": [row] * 4,
                "predict_proba": True,
                "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        pred = r.json()
        preds = pred.get("predictions")
        log(f"[predict rows] keys={sorted(pred)[:8]}")
        assert preds is not None and len(preds) == 4, pred
        # predict over the full dataset lane
        r = client.post(
            "/api/v1/ml/predict",
            headers=auth(),
            json={"model_id": reg_model_id, "dataset_id": reg_id, "mode": "sync"},
        )
        assert r.status_code == 200, r.text
        p2 = r.json()
        log(f"[predict dataset] n={len(p2['predictions'])}")
        assert len(p2["predictions"]) == 120

        # ---------- 5. split strategies carve BEFORE the fit ----------
        for strategy, extra in (
            ("random", {}),
            ("stratified", {}),
            ("scaffold", {}),
            ("group", {"group_column": "smiles"}),
        ):
            r = client.post(
                "/api/v1/ml/train",
                headers=auth(),
                json={
                    "dataset_id": ds_id,
                    "model": "logistic_regression",
                    "tune": False,
                    "n_jobs": 1,
                    "mode": "sync",
                    "split": {
                        "strategy": strategy,
                        "test_size": 0.25,
                        **extra,
                    },
                },
            )
            assert r.status_code == 200, r.text
            body = r.json()
            sp = body.get("split") or {}
            sides = (sp.get("sides") or {})
            census = sp.get("group_census")
            log(
                f"[split {strategy}] train_rows={sides.get('train', {}).get('rows')} "
                f"heldout_rows={sides.get('heldout', {}).get('rows')} "
                f"shared_groups={(census or {}).get('shared_groups') if census else 'n/a'}"
            )
            if census is not None:
                assert census["shared_groups"] == [], "leakage: shared groups"
            assert sides["train"]["rows"] + sides["heldout"]["rows"] == 120
            # the model the fit saw is the CARVED train side
            assert body["model"]["n_train_rows"] == sides["train"]["rows"]
            assert body["model"]["n_train_rows"] < 120

        # ---------- 6. cancellation mid-job ----------
        r = client.post(
            "/api/v1/ml/train",
            headers=auth(),
            json={
                "dataset_id": ds_id,
                "model": "random_forest",
                "tune": True,
                "cv": 10,
                "n_jobs": 1,
                "mode": "job",
            },
        )
        job_id = r.json()["job"]["job_id"]
        time.sleep(1.5)
        r = client.post(f"/api/v1/jobs/{job_id}/cancel", headers=auth())
        assert r.status_code == 200, r.text
        log(f"[cancel] ack={r.json().get('cancel_acknowledged')}")
        rec = wait_job(client, job_id, timeout=120)
        log(f"[cancel final] state={rec['state']}")
        assert rec["state"].lower() == "cancelled", rec
        r = client.get(f"/api/v1/jobs/{job_id}/result", headers=auth())
        assert r.status_code == 409, r.text
        log(f"[cancel result lane] {r.status_code} {r.json()['detail']}")

        # ---------- 7. typed error UX ----------
        cases = []
        r = client.post(
            "/api/v1/ml/train",
            headers=auth(),
            json={"dataset_id": ds_id, "model": "not_a_model", "mode": "sync"},
        )
        cases.append(("unknown model", r.status_code, str(r.json().get("detail"))[:160]))
        r = client.post(
            "/api/v1/ml/train",
            headers=auth(),
            json={"dataset_id": "ds-nope", "model": "ridge", "mode": "sync"},
        )
        cases.append(("unknown dataset", r.status_code, str(r.json().get("detail"))[:160]))
        # negative features + multinomial_nb (count-contract guard)
        neg = frame.copy()
        neg["f2"] = -neg["f2"].abs() - 1.0
        buf3 = io.StringIO()
        neg.to_csv(buf3, index=False)
        r = client.post(
            "/api/v1/datasets",
            headers=auth(),
            files={"file": ("neg.csv", buf3.getvalue().encode(), "text/csv")},
            data={"mode": "sync", "target": "activity"},
        )
        neg_id = r.json()["dataset"]["dataset_id"]
        r = client.post(
            "/api/v1/ml/train",
            headers=auth(),
            json={"dataset_id": neg_id, "model": "multinomial_nb", "mode": "sync"},
        )
        cases.append(("negative features", r.status_code, str(r.json().get("detail"))[:200]))
        # cv exceeds rows (tiny dataset, tune=True): 4 rows < cv=5 folds
        tiny = frame.head(4)
        buf4 = io.StringIO()
        tiny.to_csv(buf4, index=False)
        r = client.post(
            "/api/v1/datasets",
            headers=auth(),
            files={"file": ("tiny.csv", buf4.getvalue().encode(), "text/csv")},
            data={"mode": "sync", "target": "activity"},
        )
        tiny_id = r.json()["dataset"]["dataset_id"]
        r = client.post(
            "/api/v1/ml/train",
            headers=auth(),
            json={
                "dataset_id": tiny_id,
                "model": "logistic_regression",
                "tune": True,
                "cv": 5,
                "mode": "sync",
            },
        )
        cases.append(("cv > rows", r.status_code, str(r.json().get("detail"))[:200]))
        # NaN target guard
        nan_y = frame.copy()
        nan_y.loc[3, "activity"] = np.nan
        buf5 = io.StringIO()
        nan_y.to_csv(buf5, index=False)
        r = client.post(
            "/api/v1/datasets",
            headers=auth(),
            files={"file": ("nany.csv", buf5.getvalue().encode(), "text/csv")},
            data={"mode": "sync", "target": "activity"},
        )
        nan_id = r.json()["dataset"]["dataset_id"]
        r = client.post(
            "/api/v1/ml/train",
            headers=auth(),
            json={"dataset_id": nan_id, "model": "ridge", "mode": "sync"},
        )
        cases.append(("NaN target", r.status_code, str(r.json().get("detail"))[:200]))
        for name, code, detail in cases:
            log(f"[error UX] {name}: HTTP {code} — {detail}")

        # ---------- 8. explicit n_jobs=-1 resolved + reported ----------
        r = client.post(
            "/api/v1/ml/train",
            headers=auth(),
            json={
                "dataset_id": reg_id,
                "model": "ridge",
                "task": "regression",
                "tune": True,
                "cv": 3,
                "n_jobs": -1,
                "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        par = r.json().get("parallelism", {})
        log(
            f"[n_jobs=-1 advisory] requested={par.get('requested')} "
            f"executed={par.get('executed')} reason={par.get('reason')!r}"
        )
        assert par.get("requested") == -1 and par.get("executed") >= 1

        # ---------- 9. evict lane ----------
        r = client.delete(f"/api/v1/ml/trained/{reg_model_id}", headers=auth())
        assert r.status_code == 200, r.text
        log(f"[evict] remaining={r.json()['remaining']}")
        r = client.get(f"/api/v1/ml/trained/{reg_model_id}", headers=auth())
        assert r.status_code == 404

        # predict row with EXTRA columns (the raw-API mistake shape):
        # record the CURRENT behavior honestly — the error-UX audit entry
        r = client.post(
            "/api/v1/ml/predict",
            headers=auth(),
            json={
                "model_id": cls_model_id,
                "rows": [{"f1": 0.5, "f2": 1.0, "f3": 5.0, "f4": -0.2, "cat": "a"}],
                "mode": "sync",
            },
        )
        cases.append(
            ("predict extra columns", r.status_code, str(r.json().get("detail"))[:220])
        )

        # ---------- 10. hostile rare-class contract: degenerate folds are
        # EXPLICIT (NaN cv_mean + the documented warning), never a crash or
        # a fabricated number ----------
        hostile = make_csv_frame(rare=True)
        bufh = io.StringIO()
        hostile.to_csv(bufh, index=False)
        r = client.post(
            "/api/v1/datasets",
            headers=auth(),
            files={"file": ("rare.csv", bufh.getvalue().encode(), "text/csv")},
            data={"mode": "sync", "target": "activity"},
        )
        rare_id = r.json()["dataset"]["dataset_id"]
        r = client.post(
            "/api/v1/ml/train",
            headers=auth(),
            json={
                "dataset_id": rare_id,
                "model": "logistic_regression",
                "tune": True,
                "cv": 5,
                "n_jobs": 1,
                "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        hv = r.json()["model"]
        log(
            f"[rare-class contract] HTTP 200, cv_mean={hv.get('cv_mean')} "
            f"cv_scores={hv.get('cv_scores')} — degenerate folds explicit, no crash"
        )
        assert hv.get("cv_mean") is None or not np.isfinite(hv["cv_mean"]), (
            "rare-class folds should surface NaN honestly, not a number"
        )

    log("PHASE B E2E — ALL ASSERTIONS PASSED")


if __name__ == "__main__":
    try:
        main()
    except AssertionError as exc:
        log(f"FAILED ASSERTION: {exc}")
        sys.exit(1)
    finally:
        OUT.close()
