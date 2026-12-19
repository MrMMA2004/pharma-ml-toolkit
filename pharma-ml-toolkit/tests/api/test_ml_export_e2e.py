"""part29 Phase C (r722) — the ML export lane's end-to-end reproduction.

The reported defect ("clicking Export does nothing") is reproduced at the
API level through the EXACT chain the GUI rides: dataset upload → train →
predict → ``POST /api/v1/visualization/table`` (the rows the GUI's own
``buildPredictionExportRows`` builds) → ``GET /api/v1/artifacts/{id}/download``
→ parse the real bytes back and verify columns/row counts/values/digest.

The contract under test (part29 §4 acceptance, everything verifiable
without the Windows GUI):

* CSV/TSV/XLSX all round-trip: non-empty bytes, the right columns, the
  right row count, the values preserved, SHA-256 parity between the
  registry's promise, the route's ``X-Artifact-SHA256``/``ETag`` and the
  downloaded bytes.
* the classification lane carries the ``probability_*`` columns the GUI's
  row builder emits.
* zero rows and the 5001-row over-cap are refused with a 422 (the route's
  own schema guards — the GUI's cap mirrors them client-side).
* Unicode cell values and ``None`` cells survive the round trip.
* a repeated export registers a SECOND distinct artifact (a retry never
  collides); the filename stem cannot smuggle a directory component.
"""

from __future__ import annotations

import csv
import io
import hashlib

import openpyxl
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


def _upload(client: TestClient, csv: bytes, name: str, target: str) -> dict:
    r = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": (name, csv, "text/csv")},
        data={"target": target, "mode": "sync"},
    )
    assert r.status_code == 200, r.text
    return r.json()["dataset"]


def _regression_csv() -> bytes:
    buf = io.StringIO()
    buf.write("x1,x2,y\n")
    for i in range(40):
        buf.write(
            f"{round(0.25 * i + 0.5, 3)},{(i * 3) % 7 * 0.5},"
            f"{round(2.0 * (0.25 * i + 0.5) + (i * 3) % 7 * 0.25 + 0.01 * i, 3)}\n"
        )
    return buf.getvalue().encode()


def _classification_csv() -> bytes:
    buf = io.StringIO()
    buf.write("x1,x2,y\n")
    for i in range(40):
        label = (i * 7) % 2
        buf.write(f"{round(0.21 * i + 0.3, 3)},{round(0.13 * i + 0.7, 3)},{label}\n")
    return buf.getvalue().encode()


def _train_sync(client: TestClient, dataset_id: str, model: str, task: str) -> str:
    r = client.post(
        "/api/v1/ml/train",
        headers=auth_headers(),
        json={
            "dataset_id": dataset_id,
            "model": model,
            "task": task,
            "mode": "sync",
        },
    )
    assert r.status_code == 200, r.text
    return r.json()["model"]["model_id"]


def _predict_sync(client: TestClient, model_id: str, rows: list[dict], predict_proba: bool = False) -> dict:
    r = client.post(
        "/api/v1/ml/predict",
        headers=auth_headers(),
        json={
            "model_id": model_id,
            "rows": rows,
            "mode": "sync",
            "predict_proba": predict_proba,
        },
    )
    assert r.status_code == 200, r.text
    return r.json()


def _export_table(client: TestClient, rows: list[dict], fmt: str, filename: str = "ml-predictions") -> dict:
    r = client.post(
        "/api/v1/visualization/table",
        headers=auth_headers(),
        json={"rows": rows, "format": fmt, "filename": filename},
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert "artifact" in body, body
    return body["artifact"]


def _download(client: TestClient, artifact: dict):
    r = client.get(
        f"/api/v1/artifacts/{artifact['artifact_id']}/download",
        headers=auth_headers(),
    )
    assert r.status_code == 200, r.text
    data = r.content
    assert len(data) > 0, "the export artifact served EMPTY bytes"
    # the digest promise: the route header, the ETag, the registry view
    header_sha = r.headers.get("x-artifact-sha256")
    etag = (r.headers.get("etag") or "").strip('"')
    assert header_sha == artifact["sha256"], (
        f"X-Artifact-SHA256 {header_sha} != the registry's {artifact['sha256']}"
    )
    assert etag == artifact["sha256"], f"ETag {etag} != the registry's sha"
    local = hashlib.sha256(data).hexdigest()
    assert local == artifact["sha256"], (
        f"the downloaded bytes hash {local} != the registry's promise"
    )
    return data


def _parse_csv(data: bytes, sep: str) -> list[dict]:
    text = data.decode("utf-8")
    return list(csv.DictReader(io.StringIO(text), delimiter=sep))


def _parse_xlsx(data: bytes) -> tuple[list[str], list[list]]:
    book = openpyxl.load_workbook(io.BytesIO(data))
    sheet = book.active
    rows = list(sheet.iter_rows(values_only=True))
    header = [str(cell) for cell in rows[0]]
    return header, rows[1:]


class TestRegressionExportRoundTrip:
    def test_csv_tsv_xlsx_all_round_trip(self, client: TestClient) -> None:
        ds = _upload(client, _regression_csv(), "export-e2e.csv", "y")
        model_id = _train_sync(client, ds["dataset_id"], "ridge", "regression")
        predict_rows = [
            {"x1": round(0.25 * i + 0.5, 3), "x2": (i * 3) % 7 * 0.5}
            for i in range(12)
        ]
        answer = _predict_sync(client, model_id, predict_rows)
        predictions = answer["predictions"]
        assert len(predictions) == 12
        assert answer.get("probabilities") is None  # regression: no prob block

        # the GUI's own row shape for a regression prediction block
        rows = [{"prediction": value} for value in predictions]

        # CSV
        art = _export_table(client, rows, "csv")
        assert art["filename"] == "ml-predictions.csv", art["filename"]
        data = _download(client, art)
        parsed = _parse_csv(data, ",")
        assert parsed[0].keys() == {"prediction"}, parsed[0]
        assert len(parsed) == 12
        for row, expected in zip(parsed, predictions):
            assert float(row["prediction"]) == pytest.approx(float(expected), rel=1e-9)

        # TSV
        art_tsv = _export_table(client, rows, "tsv")
        assert art_tsv["filename"] == "ml-predictions.tsv"
        data_tsv = _download(client, art_tsv)
        parsed_tsv = _parse_csv(data_tsv, "\t")
        assert len(parsed_tsv) == 12
        assert parsed_tsv[0].keys() == {"prediction"}
        for row, expected in zip(parsed_tsv, predictions):
            assert float(row["prediction"]) == pytest.approx(float(expected), rel=1e-9)

        # XLSX
        art_x = _export_table(client, rows, "xlsx")
        assert art_x["filename"] == "ml-predictions.xlsx"
        data_x = _download(client, art_x)
        header, body = _parse_xlsx(data_x)
        assert header == ["prediction"]
        assert len(body) == 12
        for cells, expected in zip(body, predictions):
            assert cells[0] == pytest.approx(float(expected), rel=1e-9)

        # the registry view's size/count meta is honest
        assert art["meta"]["rows"] == 12, art["meta"]


class TestClassificationProbabilitiesExport:
    def test_probability_columns_ride_the_export(self, client: TestClient) -> None:
        ds = _upload(client, _classification_csv(), "export-cls.csv", "y")
        model_id = _train_sync(client, ds["dataset_id"], "logistic_regression", "classification")
        predict_rows = [
            {"x1": round(0.21 * i + 0.3, 3), "x2": round(0.13 * i + 0.7, 3)}
            for i in range(10)
        ]
        answer = _predict_sync(client, model_id, predict_rows, predict_proba=True)
        classes = answer["probabilities"]["classes"]
        prob_rows = answer["probabilities"]["rows"]
        assert len(classes) == 2

        # the GUI's own builder: prediction + probability_{cls} per class
        rows = []
        for i, prediction in enumerate(answer["predictions"]):
            row = {"prediction": prediction}
            for j, cls in enumerate(classes):
                row[f"probability_{cls}"] = prob_rows[i][j]
            rows.append(row)

        art = _export_table(client, rows, "tsv")
        data = _download(client, art)
        parsed = _parse_csv(data, "\t")
        assert set(parsed[0].keys()) == {"prediction", "probability_0", "probability_1"}
        assert len(parsed) == 10
        for row, built in zip(parsed, rows):
            assert float(row["prediction"]) == pytest.approx(float(built["prediction"]))
            for cls in classes:
                assert float(row[f"probability_{cls}"]) == pytest.approx(
                    float(built[f"probability_{cls}"]), rel=1e-9
                )

        # the probability columns are real probabilities (0..1, sum ≈ 1)
        for row in parsed:
            total = float(row["probability_0"]) + float(row["probability_1"])
            assert total == pytest.approx(1.0, abs=1e-9)


class TestExportEdgeContracts:
    def test_zero_rows_refused_422(self, client: TestClient) -> None:
        r = client.post(
            "/api/v1/visualization/table",
            headers=auth_headers(),
            json={"rows": [], "format": "csv", "filename": "empty"},
        )
        assert r.status_code == 422, r.text

    def test_over_cap_refused_422(self, client: TestClient) -> None:
        rows = [{"prediction": i} for i in range(5001)]
        r = client.post(
            "/api/v1/visualization/table",
            headers=auth_headers(),
            json={"rows": rows, "format": "csv", "filename": "cap"},
        )
        assert r.status_code == 422, (
            "the 5001-row request must be refused by the route's own cap"
        )

    def test_at_cap_exactly_5000_accepted(self, client: TestClient) -> None:
        rows = [{"prediction": i} for i in range(5000)]
        r = client.post(
            "/api/v1/visualization/table",
            headers=auth_headers(),
            json={"rows": rows, "format": "csv", "filename": "cap-edge"},
        )
        assert r.status_code == 200, r.text
        art = r.json()["artifact"]
        assert art["meta"]["rows"] == 5000

    def test_unicode_and_none_cells_round_trip(self, client: TestClient) -> None:
        persian = "مولکول نمونه — ۵"
        rows = [
            {"prediction": persian, "note": "first", "extra": None},
            {"prediction": "β-blocker ✓", "note": "second", "extra": 1.5},
        ]
        for fmt, parse in (
            ("csv", lambda data: _parse_csv(data, ",")),
            ("tsv", lambda data: _parse_csv(data, "\t")),
        ):
            art = _export_table(client, rows, fmt, f"uni-{fmt}")
            data = _download(client, art)
            parsed = parse(data)
            assert len(parsed) == 2
            assert parsed[0]["prediction"] == persian, (
                f"the Persian cell lost its round trip under {fmt}"
            )
            assert parsed[1]["prediction"] == "β-blocker ✓"
            # a None cell serialises as the empty string in csv/tsv
            assert parsed[0]["extra"] == ""

        art_x = _export_table(client, rows, "xlsx", "uni-xlsx")
        data_x = _download(client, art_x)
        header, body = _parse_xlsx(data_x)
        assert header == ["prediction", "note", "extra"]
        assert body[0][0] == persian
        assert body[0][2] is None  # the None cell stays an empty xlsx cell
        assert body[1][2] == 1.5

    def test_repeated_export_registers_distinct_artifacts(self, client: TestClient) -> None:
        rows = [{"prediction": 1.0}, {"prediction": 2.0}]
        first = _export_table(client, rows, "csv", "again")
        second = _export_table(client, rows, "csv", "again")
        assert first["artifact_id"] != second["artifact_id"], (
            "a retried export must register a SECOND artifact, never collide"
        )
        for art in (first, second):
            data = _download(client, art)
            parsed = _parse_csv(data, ",")
            assert len(parsed) == 2
            assert float(parsed[0]["prediction"]) == pytest.approx(1.0)

    def test_filename_cannot_smuggle_a_directory(self, client: TestClient) -> None:
        rows = [{"prediction": 1.0}]
        art = _export_table(client, rows, "csv", "../../evil-name")
        assert "/" not in art["filename"] and "\\" not in art["filename"], (
            f"the registered filename carries a directory component: {art['filename']}"
        )
        assert art["filename"].endswith(".csv")

    def test_unknown_artifact_download_404(self, client: TestClient) -> None:
        r = client.get(
            "/api/v1/artifacts/does-not-exist/download",
            headers=auth_headers(),
        )
        assert r.status_code == 404
