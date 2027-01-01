"""DS-5 (the roadmap's row 24) — the pIC50 endpoint-preparation lane.

``POST /api/v1/datasets/{id}/endpoint`` over the REAL
``chem/converters.py`` engine — ``prepare_pic50_dataset`` +
``EndpointDatasetReport`` (the honest per-molecule convertibility
accounting): a raw SMILES + IC50/Ki/EC50 table becomes a NEW derived
dataset whose target column is the log-transformed pIC50/pKi/pEC50 —
exactly the regression target every QSAR model expects.

The honest clauses the roadmap pins:

* nM IC50 1000 -> pIC50 6.0 EXACTLY (the engine's exact
  decimal-powers guarantee — ``-log10(1e-6 M)`` lands on IEEE 6.0,
  never 5.999999…);
* an unconvertible row is REPORTED (``rows_unparsable`` /
  ``rows_missing_smiles`` / ``rows_out_of_range``), never silently
  dropped — every row that did not survive is accounted for by
  exactly one bucket;
* censored ``<``/``>`` magnitudes keep their value and are counted
  in ``rows_censored`` (inside ``rows_valid``), duplicate SMILES
  collapse under the requested aggregate rule with the count in the
  report;
* the derived dataset registers through the SAME
  ``load_dataset`` + ``DatasetRecord`` path every table upload takes,
  with ``target=out_col`` / ``task="regression"`` and the
  ``endpoint-prepared`` provenance riding its view — the source
  record never modified;
* the auto-detection uses the ENGINE's own candidate lists (the
  upload's ``Ligand SMILES`` / ``EC50 (nM)`` spellings), never a
  route-side re-declaration;
* the honest refusals: unknown ``dataset_id`` (404), a missing
  explicit column / a reserved ``out_col`` / no surviving rows / a
  non-positive ``upper_limit`` / a bad ``aggregate`` or ``unit``
  (422 — the engine's own messages), and the session guard (401
  without the token);
* the job mode submits the same body through the JobManager and the
  derived dataset lands on completion.
"""

from __future__ import annotations

import time

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _upload_csv(client, text: str, target: str = "IC50_nM") -> dict:
    response = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": ("potency.csv", text.encode("utf-8"), "text/csv")},
        data={"mode": "sync", "target": target},
    )
    assert response.status_code == 200, response.text
    return response.json()["dataset"]


def _endpoint(client, dataset_id: str, **body):
    payload: dict = {"mode": "sync"}
    payload.update(body)
    return client.post(
        f"/api/v1/datasets/{dataset_id}/endpoint",
        headers=auth_headers(),
        json=payload,
    )


def _wait_job(client, job_id: str, timeout: float = 60.0) -> dict:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        body = client.get(
            f"/api/v1/jobs/{job_id}", headers=auth_headers()
        ).json()
        if body["state"] in ("COMPLETED", "FAILED", "CANCELLED"):
            return body
        time.sleep(0.1)
    pytest.fail(f"job {job_id} timed out")


def _preview_row(client, dataset_id: str, column: str):
    view = client.get(
        f"/api/v1/datasets/{dataset_id}", headers=auth_headers()
    ).json()
    preview = view["preview"]
    index = preview["columns"].index(column)
    return preview["rows"][0][index]


# --------------------------------------------------------------- the lane


def test_nm_ic50_1000_becomes_pic50_six_exactly(client):
    source = _upload_csv(client, "SMILES,IC50_nM\nCCO,1000\nCC,500\n")
    response = _endpoint(
        client, source["dataset_id"],
        value_column="IC50_nM", unit="nM", out_col="pIC50",
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["source_dataset_id"] == source["dataset_id"]

    # the derived dataset: the log-transformed column IS the target,
    # and it is the regression the QSAR models expect
    derived = body["dataset"]
    assert derived["target"] == "pIC50"
    assert derived["task"] == "regression"
    assert derived["shape"] == [2, 4]
    assert derived["columns"] == [
        "SMILES", "n_measurements", "endpoint_median", "pIC50",
    ]
    assert derived["derived"]["kind"] == "endpoint-prepared"
    assert derived["derived"]["unit"] == "nM"
    assert derived["derived"]["out_col"] == "pIC50"
    assert derived["derived"]["endpoint_column"] == "IC50_nM"

    report = body["report"]
    assert report["rows_in"] == 2
    assert report["rows_valid"] == 2
    assert report["rows_out"] == 2

    # the acceptance's own pin: 1000 nM == 1 uM == 1e-6 M -> exactly 6.0
    value = _preview_row(client, derived["dataset_id"], "pIC50")
    assert value == 6.0, value


def test_the_unconvertible_row_is_reported_not_dropped(client):
    # Ki_nM rides along as the loader's numeric target so the mixed
    # IC50_nM column (the lane's actual input) stays free to carry
    # junk / censored / blank cells verbatim.
    text = (
        "SMILES,IC50_nM,Ki_nM\n"
        "CCO,1000,10\n"       # the one usable row
        "C,junk,20\n"         # unparsable endpoint
        ",10,30\n"            # blank SMILES
        "CC,100000,40\n"      # above the cap
    )
    source = _upload_csv(client, text, target="Ki_nM")
    response = _endpoint(
        client, source["dataset_id"],
        value_column="IC50_nM", unit="nM", out_col="pIC50",
        upper_limit=1e4,
    )
    assert response.status_code == 200, response.text
    report = response.json()["report"]
    assert report["rows_in"] == 4
    assert report["rows_unparsable"] == 1
    assert report["rows_missing_smiles"] == 1
    assert report["rows_out_of_range"] == 1
    assert report["rows_valid"] == 1
    # every row that did not survive is accounted for by exactly one bucket
    assert (
        report["rows_valid"]
        + report["rows_missing_smiles"]
        + report["rows_unparsable"]
        + report["rows_out_of_range"]
    ) == report["rows_in"]
    assert report["rows_out"] == 1


def test_censored_magnitudes_are_kept_and_counted(client):
    # "<50" keeps its magnitude (50 nM) and rides rows_censored;
    # Ki_nM gives the loader its numeric target.
    source = _upload_csv(
        client, "SMILES,IC50_nM,Ki_nM\nCCO,<50,250\nCC,60,300\n", target="Ki_nM"
    )
    response = _endpoint(
        client, source["dataset_id"],
        value_column="IC50_nM", unit="nM", out_col="pIC50",
    )
    assert response.status_code == 200, response.text
    report = response.json()["report"]
    assert report["rows_censored"] == 1
    assert report["rows_valid"] == 2
    value = _preview_row(client, response.json()["dataset"]["dataset_id"], "pIC50")
    assert value == pytest.approx(7.30103, abs=1e-4)


def test_duplicates_collapse_under_the_requested_rule(client):
    text = "SMILES,IC50_nM\nCCO,100\nCCO,200\n"
    source = _upload_csv(client, text)
    response = _endpoint(
        client, source["dataset_id"],
        value_column="IC50_nM", unit="nM", out_col="pIC50",
        aggregate="median",
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["dataset"]["shape"] == [1, 4]
    report = body["report"]
    assert report["duplicates_collapsed"] == 1
    assert report["rows_valid"] == 2
    view = client.get(
        f"/api/v1/datasets/{body['dataset']['dataset_id']}",
        headers=auth_headers(),
    ).json()
    preview = view["preview"]
    row = dict(zip(preview["columns"], preview["rows"][0]))
    assert row["n_measurements"] == 2
    assert row["endpoint_median"] == 150.0
    # pIC50 of 150 nM = 6.8239... (median(100, 200) = 150)
    assert row["pIC50"] == pytest.approx(6.82391, abs=1e-4)

    # aggregate="keep": no collapse, two rows out
    response = _endpoint(
        client, source["dataset_id"],
        value_column="IC50_nM", unit="nM", out_col="pIC50_2",
        aggregate="keep",
    )
    assert response.status_code == 200, response.text
    assert response.json()["dataset"]["shape"] == [2, 4]
    assert response.json()["report"]["duplicates_collapsed"] == 0


def test_the_auto_detection_uses_the_engine_candidates(client):
    text = "Ligand SMILES,EC50 (nM)\nCCO,1000\nCC,500\n"
    source = _upload_csv(client, text, target="EC50 (nM)")
    response = _endpoint(client, source["dataset_id"], unit="nM")
    assert response.status_code == 200, response.text
    report = response.json()["report"]
    assert report["smiles_col"] == "Ligand SMILES"
    assert report["endpoint_col"] == "EC50 (nM)"


def test_the_source_dataset_is_untouched(client):
    source = _upload_csv(client, "SMILES,IC50_nM\nCCO,1000\nC,500\n")
    before = client.get(
        f"/api/v1/datasets/{source['dataset_id']}", headers=auth_headers()
    ).json()
    response = _endpoint(
        client, source["dataset_id"],
        value_column="IC50_nM", unit="nM", out_col="pIC50",
    )
    assert response.status_code == 200, response.text
    after = client.get(
        f"/api/v1/datasets/{source['dataset_id']}", headers=auth_headers()
    ).json()
    assert before == after, "the source record must never be mutated"
    assert after["shape"] == [2, 2]


# ------------------------------------------------------------ the refusals


def test_unknown_dataset_is_a_404(client):
    response = _endpoint(client, "ds-does-not-exist", unit="nM")
    assert response.status_code == 404


def test_a_missing_explicit_column_is_the_engine_422(client):
    source = _upload_csv(client, "SMILES,IC50_nM\nCCO,1000\nCC,500\n")
    response = _endpoint(
        client, source["dataset_id"], value_column="Ki_uM", unit="nM",
    )
    assert response.status_code == 422
    assert "not found" in response.json()["detail"]


def test_a_reserved_out_col_is_refused(client):
    source = _upload_csv(client, "SMILES,IC50_nM\nCCO,1000\nCC,500\n")
    for reserved in ("SMILES", "n_measurements", "endpoint_median"):
        response = _endpoint(
            client, source["dataset_id"],
            value_column="IC50_nM", unit="nM", out_col=reserved,
        )
        assert response.status_code == 422, reserved
        assert "reserved" in response.json()["detail"]


def test_no_surviving_rows_is_the_engine_422(client):
    source = _upload_csv(
        client, "SMILES,IC50_nM,Ki_nM\nC,junk,10\nC,junk,20\n", target="Ki_nM"
    )
    response = _endpoint(
        client, source["dataset_id"], value_column="IC50_nM", unit="nM",
    )
    assert response.status_code == 422
    assert "no usable rows survived" in response.json()["detail"]


def test_a_bad_upper_limit_is_the_engine_422(client):
    source = _upload_csv(client, "SMILES,IC50_nM\nCCO,1000\nCC,500\n")
    response = _endpoint(
        client, source["dataset_id"],
        value_column="IC50_nM", unit="nM", upper_limit=-1.0,
    )
    assert response.status_code == 422
    assert "positive finite" in response.json()["detail"]


def test_a_bad_aggregate_or_unit_is_a_422(client):
    source = _upload_csv(client, "SMILES,IC50_nM\nCCO,1000\nCC,500\n")
    bad_aggregate = _endpoint(
        client, source["dataset_id"], aggregate="sum",
    )
    assert bad_aggregate.status_code == 422
    bad_unit = _endpoint(client, source["dataset_id"], unit="fM")
    assert bad_unit.status_code == 422


def test_the_lane_sits_behind_the_session_guard():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        response = tc.post(
            "/api/v1/datasets/ds-any/endpoint", json={"mode": "sync"},
        )
        assert response.status_code == 401


# --------------------------------------------------------------- the job lane


def test_job_mode_submits_the_derived_lane(client):
    source = _upload_csv(client, "SMILES,IC50_nM\nCCO,1000\nCC,500\n")
    response = client.post(
        f"/api/v1/datasets/{source['dataset_id']}/endpoint",
        headers=auth_headers(),
        json={
            "value_column": "IC50_nM", "unit": "nM",
            "out_col": "pIC50", "mode": "job",
        },
    )
    assert response.status_code == 200, response.text
    job = response.json()["job"]
    assert job["state"] in {"PENDING", "RUNNING", "COMPLETED"}
    done = _wait_job(client, job["job_id"])
    assert done["state"] == "COMPLETED", done
    payload = client.get(
        f"/api/v1/jobs/{job['job_id']}/result", headers=auth_headers()
    )
    assert payload.status_code == 200, payload.text
    result = payload.json()["result"]
    assert result["dataset"]["target"] == "pIC50"
    assert result["report"]["rows_out"] == 2
