"""The installable Studio's GROMACS multi-ligand folder-import contract.

The route accepts only bounded text exports and delegates scientific
normalization/statistics to pharmaml.md.study. It never extracts
archives, trusts client paths as filesystem paths, or executes uploads.
"""
from __future__ import annotations

import hashlib

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


def _multipart_body(
    rows: list[tuple[str, str, bytes]], smooth_hbonds: bool
) -> tuple[bytes, str]:
    """Build the multipart body explicitly.

    httpx 0.28 (the venv's TestClient transport) dropped the
    list-of-tuples ``files=``/``data=`` encoding for repeated multipart
    fields, so the helper assembles the body by hand — the same wire
    format the browser's directory picker produces (repeated ``files``
    parts each paired with its ``paths`` form field).
    """
    boundary = "----pharmaml-gromacs-test"
    chunks: list[bytes] = []
    for filename, relative_path, payload in rows:
        chunks.append(
            (
                f"--{boundary}\r\n"
                f'Content-Disposition: form-data; name="files"; '
                f'filename="{filename}"\r\n'
                "Content-Type: text/plain\r\n\r\n"
            ).encode()
            + payload
            + b"\r\n"
        )
        chunks.append(
            (
                f"--{boundary}\r\n"
                'Content-Disposition: form-data; name="paths"\r\n\r\n'
                f"{relative_path}\r\n"
            ).encode()
        )
    chunks.append(
        (
            f"--{boundary}\r\n"
            'Content-Disposition: form-data; name="smooth_hbonds"\r\n\r\n'
            f"{str(smooth_hbonds).lower()}\r\n"
        ).encode()
    )
    chunks.append(f"--{boundary}--\r\n".encode())
    return b"".join(chunks), f"multipart/form-data; boundary={boundary}"


def _upload(client: TestClient, rows: list[tuple[str, str, bytes]], **form):
    body, content_type = _multipart_body(
        rows, bool(form.get("smooth_hbonds", True))
    )
    return client.post(
        "/api/v1/md/study/import",
        headers={**auth_headers(), "Content-Type": content_type},
        content=body,
    )


RMSD_A = b"# time rmsd\n0 0.1\n1000 0.2\n2000 0.3\n"
HBOND_A = b"0 1 0.5\n1000 2 0.6\n2000 3 0.7\n"
RMSD_B = b"# time rmsd\n0 0.3\n1000 0.9\n2000 1.5\n"


def test_imports_multi_ligand_campaign_and_registers_summary_artifact(client):
    response = _upload(
        client,
        [
            ("ligand_rmsd.xvg", "campaign/Ligand A/ligand_rmsd.xvg", RMSD_A),
            ("hbnum_intermolecular.ndx", "campaign/Ligand A/hbnum_intermolecular.ndx", HBOND_A),
            ("ligand_rmsd.xvg", "campaign/Ligand B/ligand_rmsd.xvg", RMSD_B),
        ],
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["study_name"] == "campaign"
    assert body["ligand_count"] == 2
    assert body["file_count"] == 3
    assert body["point_count"] == 9
    assert body["metric_keys"] == ["hbnum_intermolecular", "ligand_rmsd"]
    assert body["warnings"] == []

    ligands = {row["name"]: row for row in body["ligands"]}
    assert set(ligands) == {"Ligand A", "Ligand B"}
    rmsd = ligands["Ligand A"]["series"]["ligand_rmsd"]
    assert rmsd["time"] == [0.0, 1.0, 2.0]  # engine unit normalization: ps -> ns
    assert rmsd["values"] == pytest.approx([0.1, 0.2, 0.3])
    hbonds = ligands["Ligand A"]["series"]["hbnum_intermolecular"]
    assert hbonds["values"] == pytest.approx([1.0, 2.0, 5.0 / 3.0])
    assert len(ligands["Ligand A"]["correlations"]["matrix"]) == 2
    assert ligands["Ligand B"]["correlations"] is None

    artifact = body["summary_csv_artifact"]
    assert artifact["kind"] == "table"
    assert artifact["filename"] == "md-gromacs-study-summary.csv"
    assert artifact["provenance"]["workflow"] == "md"
    assert len(artifact["sha256"]) == 64

    downloaded = client.get(
        f"/api/v1/artifacts/{artifact['artifact_id']}/download",
        headers=auth_headers(),
    )
    assert downloaded.status_code == 200
    assert hashlib.sha256(downloaded.content).hexdigest() == artifact["sha256"]
    assert downloaded.headers["x-artifact-sha256"] == artifact["sha256"]
    assert downloaded.content.startswith(
        b"Folder,File,Mean,Stdev,Coefficient_of_Variation\n"
    )


def test_flat_folder_is_treated_as_one_ligand(client):
    response = _upload(
        client,
        [("ligand_rmsd.xvg", "single-run/ligand_rmsd.xvg", RMSD_A)],
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["ligand_count"] == 1
    assert body["ligands"][0]["name"] == "single-run"
    assert body["ligands"][0]["metric_keys"] == ["ligand_rmsd"]


def test_bad_metric_file_is_reported_and_valid_metrics_survive(client):
    response = _upload(
        client,
        [
            ("ligand_rmsd.xvg", "campaign/Ligand A/ligand_rmsd.xvg", RMSD_A),
            ("protein_rmsf.xvg", "campaign/Ligand A/protein_rmsf.xvg", b"# empty\n@ s0 legend \"RMSF\"\n"),
        ],
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["ligand_count"] == 1
    assert body["metric_keys"] == ["ligand_rmsd"]
    assert any("protein_rmsf.xvg" in warning for warning in body["warnings"])


def test_unknown_metric_files_are_skipped_with_a_warning(client):
    response = _upload(
        client,
        [
            ("notes.xvg", "campaign/Ligand A/notes.xvg", b"0 1\n1 2\n"),
            ("ligand_rmsd.xvg", "campaign/Ligand A/ligand_rmsd.xvg", RMSD_A),
        ],
    )
    assert response.status_code == 200, response.text
    assert response.json()["file_count"] == 1
    assert any("notes.xvg" in warning for warning in response.json()["warnings"])


def test_global_plots_folder_is_ignored_like_the_historical_pipeline(client):
    response = _upload(
        client,
        [
            ("ligand_rmsd.xvg", "campaign/Global_plots/ligand_rmsd.xvg", RMSD_A),
            ("correlation.png", "campaign/Global_plots/correlation.png", b"legacy figure bytes"),
            ("ligand_rmsd.xvg", "campaign/Ligand A/ligand_rmsd.xvg", RMSD_A),
        ],
    )
    assert response.status_code == 200, response.text
    assert response.json()["ligand_count"] == 1
    assert any("Global_plots" in warning for warning in response.json()["warnings"])


@pytest.mark.parametrize(
    "relative_path",
    [
        "../outside/ligand_rmsd.xvg",
        "campaign/../ligand_rmsd.xvg",
        "C:/campaign/ligand_rmsd.xvg",
        "campaign\\Ligand A\\ligand_rmsd.xvg",
        "/campaign/ligand_rmsd.xvg",
        "campaign/Ligand A/nested/ligand_rmsd.xvg",
        "campaign/Ligand?/ligand_rmsd.xvg",
        "campaign/CON/ligand_rmsd.xvg",
        "campaign/Ligand A./ligand_rmsd.xvg",
    ],
)
def test_refuses_path_traversal_absolute_and_nested_paths(client, relative_path):
    response = _upload(
        client,
        [("ligand_rmsd.xvg", relative_path, RMSD_A)],
    )
    assert response.status_code == 422, response.text


def test_refuses_duplicate_metric_keys_within_one_ligand(client):
    response = _upload(
        client,
        [
            ("ligand_rmsd.xvg", "campaign/Ligand A/ligand_rmsd.xvg", RMSD_A),
            ("ligand_rmsd.ndx", "campaign/Ligand A/ligand_rmsd.ndx", HBOND_A),
        ],
    )
    assert response.status_code == 422, response.text
    assert "More than one uploaded file resolves to metric" in response.json()["detail"]


def test_refuses_mixed_folder_roots(client):
    response = _upload(
        client,
        [
            ("ligand_rmsd.xvg", "campaign-a/Ligand A/ligand_rmsd.xvg", RMSD_A),
            ("ligand_rmsd.xvg", "campaign-b/Ligand B/ligand_rmsd.xvg", RMSD_B),
        ],
    )
    assert response.status_code == 422
    assert "same directory picker root" in response.json()["detail"]


def test_unsupported_extensions_are_rejected(client):
    response = _upload(
        client,
        [("run.exe", "campaign/Ligand A/run.exe", b"not an executable")],
    )
    assert response.status_code == 415


def test_per_file_size_cap_is_enforced(client, monkeypatch):
    monkeypatch.setattr("pharmaml.api.routes.md._MAX_MD_STUDY_FILE_BYTES", 32)
    response = _upload(
        client,
        [("ligand_rmsd.xvg", "campaign/Ligand A/ligand_rmsd.xvg", RMSD_A)],
    )
    assert response.status_code == 413
    assert "per-file limit" in response.json()["detail"]


def test_total_size_cap_is_enforced(client, monkeypatch):
    monkeypatch.setattr("pharmaml.api.routes.md._MAX_MD_STUDY_TOTAL_BYTES", 48)
    response = _upload(
        client,
        [
            ("ligand_rmsd.xvg", "campaign/Ligand A/ligand_rmsd.xvg", RMSD_A),
            ("ligand_rmsd.xvg", "campaign/Ligand B/ligand_rmsd.xvg", RMSD_B),
        ],
    )
    assert response.status_code == 413
    assert "total upload limit" in response.json()["detail"]


def test_smooth_hbonds_can_be_explicitly_disabled(client):
    response = _upload(
        client,
        [("hbnum_intermolecular.ndx", "campaign/Ligand A/hbnum_intermolecular.ndx", HBOND_A)],
        smooth_hbonds=False,
    )
    assert response.status_code == 200, response.text
    assert response.json()["smooth_hbonds"] is False
    values = response.json()["ligands"][0]["series"]["hbnum_intermolecular"]["values"]
    assert values == pytest.approx([1.0, 2.0, 3.0])
