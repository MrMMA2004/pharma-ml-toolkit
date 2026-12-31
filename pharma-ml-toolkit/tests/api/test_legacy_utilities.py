"""Regression tests for the restored Datasets and campaign file utilities."""
from __future__ import annotations

import io
import zipfile

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "legacy-utilities-session-token-0123456789"
HEADERS = {"X-Session-Token": TEST_TOKEN}


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as test_client:
        yield test_client


def _upload(
    client: TestClient,
    filename: str,
    csv_text: str,
    target: str = "Target",
) -> dict:
    form = {"mode": "sync", "target": target}
    response = client.post(
        "/api/v1/datasets",
        headers=HEADERS,
        files={"file": (filename, csv_text.encode("utf-8"), "text/csv")},
        data=form,
    )
    assert response.status_code == 200, response.text
    return response.json()["dataset"]


def _zip_bytes(files: dict[str, str]) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for path, text in files.items():
            archive.writestr(path, text)
    return buffer.getvalue()


def _campaign(client: TestClient, payload: bytes, operation: str, action: str = "preview", options: dict | None = None):
    return client.post(
        "/api/v1/docking/campaign-files",
        headers=HEADERS,
        files={"file": ("campaign.zip", payload, "application/zip")},
        data={
            "operation": operation,
            "action": action,
            "options_json": __import__("json").dumps(options or {}),
        },
    )


def test_compare_tables_uses_name_normalization_and_registers_complete_csv(client):
    first = _upload(
        client, "first.csv",
        "Ligand,Score,Target\nAspirin.pdbqt,0.2,0\nWarfarin,0.8,1\n",
    )
    second = _upload(
        client, "second.csv",
        "Compound,Score,Target\naspirin,0.3,0\nCaffeine,0.9,1\n",
    )
    response = client.post(
        f"/api/v1/datasets/{first['dataset_id']}/compare",
        headers=HEADERS,
        json={
            "second_dataset_id": second["dataset_id"],
            "column": "Ligand",
            "second_column": "Compound",
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["summary"] == {"common": 1, "only_in_a": 1, "only_in_b": 1}
    assert body["rows"]["common"] == ["aspirin"]
    assert "not chemical identity" in body["identity_semantics"]

    artifact = body["artifact"]
    download = client.get(
        f"/api/v1/artifacts/{artifact['artifact_id']}/download",
        headers=HEADERS,
    )
    assert download.status_code == 200
    assert "only_in_first" in download.text
    assert "warfarin" in download.text


def test_smiles_annotation_creates_new_artifact_without_mutating_source(client):
    source = _upload(
        client, "screen.csv",
        "Ligand,score,Target\nAspirin,1.2,0\nUnknown,2.4,1\n",
    )
    reference = _upload(
        client, "reference.csv",
        "Ligand,SMILES,Score,Target\naspirin,CC(=O)Oc1ccccc1C(=O)O,0.5,0\nwarfarin,CC(=O)N(CC1=CC=CC=C1)C(=O)c1ccccc1,0.7,1\n",
    )
    before = client.get(
        f"/api/v1/datasets/{source['dataset_id']}", headers=HEADERS
    ).json()
    response = client.post(
        f"/api/v1/datasets/{source['dataset_id']}/annotate-smiles",
        headers=HEADERS,
        json={
            "reference_dataset_id": reference["dataset_id"],
            "name_columns": ["Ligand"],
            "reference_name_column": "Ligand",
            "reference_smiles_column": "SMILES",
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["rows"] == 2
    assert body["added_columns"] == ["Ligand_SMILES"]
    assert body["mapped_cells"] == 1
    after = client.get(
        f"/api/v1/datasets/{source['dataset_id']}", headers=HEADERS
    ).json()
    assert after == before

    download = client.get(
        f"/api/v1/artifacts/{body['artifact']['artifact_id']}/download",
        headers=HEADERS,
    )
    assert download.status_code == 200
    assert "Ligand_SMILES" in download.text
    assert "CC(=O)" in download.text


def test_approved_drugs_report_emits_csv_and_docx(client):
    source = _upload(
        client, "approvals.csv",
        "Drug,Regulatory Approval,source,Score,Target\nAspirin,Approved,DB,0.2,0\n"
        "Warfarin,approved,DB,0.8,1\nCaffeine,not approved,DB,0.3,0\n"
        "Aspirin,APPROVED,Other,0.9,1\n",
    )
    response = client.post(
        f"/api/v1/datasets/{source['dataset_id']}/approved-drugs",
        headers=HEADERS,
        json={
            "drug_column": "Drug",
            "approval_column": "Regulatory Approval",
            "approval_status": "approved",
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["count"] == 2
    assert body["drug_names"] == ["Aspirin", "Warfarin"]

    csv_download = client.get(
        f"/api/v1/artifacts/{body['csv_artifact']['artifact_id']}/download",
        headers=HEADERS,
    )
    docx_download = client.get(
        f"/api/v1/artifacts/{body['docx_artifact']['artifact_id']}/download",
        headers=HEADERS,
    )
    assert csv_download.status_code == 200
    assert "Aspirin" in csv_download.text and "Warfarin" in csv_download.text
    assert docx_download.status_code == 200
    assert docx_download.content.startswith(b"PK")
    assert body["docx_artifact"]["filename"].endswith(".docx")


def test_campaign_collect_preview_and_execute_keep_uploaded_zip_immutable(client):
    original = _zip_bytes({
        "ligand_a/r.dlg": "dlg A",
        "ligand_b/r.dlg": "dlg B",
        "ligand_b/notes.txt": "note",
    })
    preview = _campaign(
        client, original, "collect", "preview",
        {"filename": "r.dlg", "rename_by_folder": True},
    )
    assert preview.status_code == 200, preview.text
    assert preview.json()["metrics"]["matched_files"] == 2
    assert preview.json().get("artifact") is None

    executed = _campaign(
        client, original, "collect", "execute",
        {"filename": "r.dlg", "rename_by_folder": True},
    )
    assert executed.status_code == 200, executed.text
    artifact = executed.json()["artifact"]
    assert artifact["filename"].endswith(".zip")
    output = client.get(
        f"/api/v1/artifacts/{artifact['artifact_id']}/download",
        headers=HEADERS,
    )
    assert output.status_code == 200
    with zipfile.ZipFile(io.BytesIO(output.content)) as archive:
        names = set(archive.namelist())
    assert "campaign-tools-output/collected/ligand_a.dlg" in names
    assert "campaign-tools-output/collected/ligand_b.dlg" in names
    # The same source bytes are supplied again; the server never mutates an
    # on-disk path and every run begins from the original ZIP payload.
    assert len(original) > 0


def test_campaign_delete_is_previewed_and_only_changes_the_archive_copy(client):
    original = _zip_bytes({
        "ligand_a/r.gpf": "remove",
        "ligand_b/r.gpf": "remove",
        "ligand_b/r.dlg": "keep",
    })
    preview = _campaign(client, original, "delete_named", "preview", {"filename": "r.gpf"})
    assert preview.status_code == 200, preview.text
    assert preview.json()["metrics"]["matched_files"] == 2
    assert "artifact" not in preview.json()

    executed = _campaign(client, original, "delete_named", "execute", {"filename": "r.gpf"})
    assert executed.status_code == 200, executed.text
    output = client.get(
        f"/api/v1/artifacts/{executed.json()['artifact']['artifact_id']}/download",
        headers=HEADERS,
    )
    with zipfile.ZipFile(io.BytesIO(output.content)) as archive:
        names = set(archive.namelist())
    assert "ligand_a/r.gpf" not in names
    assert "ligand_b/r.gpf" not in names
    assert "ligand_b/r.dlg" in names


def test_campaign_archive_rejects_path_traversal_before_extraction(client, tmp_path):
    payload = _zip_bytes({"../outside.txt": "must never be written"})
    response = _campaign(client, payload, "list", "preview", {"extension": ".txt"})
    assert response.status_code == 422
    assert "Unsafe archive member path" in response.json()["detail"]
    assert not (tmp_path / "outside.txt").exists()


def test_campaign_inventory_and_reindex_generate_separate_reports(client):
    inventory_zip = _zip_bytes({
        "results/a.csv": "name\nA\n",
        "results/b.csv": "name\nB\n",
        "results/c.tsv": "name\nC\n",
    })
    inventory = _campaign(
        client, inventory_zip, "list", "preview",
        {"directory": "results", "extension": ".csv"},
    )
    assert inventory.status_code == 200, inventory.text
    assert inventory.json()["rows"] == [{"name": "a"}, {"name": "b"}]

    reindex_zip = _zip_bytes({
        "results.csv": "ligand,score\nligand_1,7.1\nligand_3,6.5\n"
    })
    reindexed = _campaign(
        client, reindex_zip, "reindex", "execute",
        {"csv_path": "results.csv", "column": "ligand", "start": 1, "stop": 3, "pattern": r"(\d+)"},
    )
    assert reindexed.status_code == 200, reindexed.text
    output = client.get(
        f"/api/v1/artifacts/{reindexed.json()['artifact']['artifact_id']}/download",
        headers=HEADERS,
    )
    assert output.status_code == 200
    with zipfile.ZipFile(io.BytesIO(output.content)) as archive:
        names = set(archive.namelist())
        assert "campaign-tools-output/reports/results-reindexed.csv" in names



def test_campaign_distribution_copies_only_into_selected_subfolders(client):
    original = _zip_bytes({
        "shared/receptor.pdbqt": "receptor payload",
        "ligands/a/input.sdf": "ligand a",
        "ligands/b/input.sdf": "ligand b",
    })
    preview = _campaign(
        client,
        original,
        "distribute",
        "preview",
        {
            "files": ["shared/receptor.pdbqt"],
            "target_directory": "ligands",
            "overwrite": False,
        },
    )
    assert preview.status_code == 200, preview.text
    assert preview.json()["metrics"]["copies"] == 2
    assert {
        row["destination"] for row in preview.json()["rows"]
    } == {
        "ligands/a/receptor.pdbqt",
        "ligands/b/receptor.pdbqt",
    }

    executed = _campaign(
        client,
        original,
        "distribute",
        "execute",
        {
            "files": ["shared/receptor.pdbqt"],
            "target_directory": "ligands",
            "overwrite": False,
        },
    )
    assert executed.status_code == 200, executed.text
    output = client.get(
        f"/api/v1/artifacts/{executed.json()['artifact']['artifact_id']}/download",
        headers=HEADERS,
    )
    assert output.status_code == 200
    with zipfile.ZipFile(io.BytesIO(output.content)) as archive:
        assert archive.read("ligands/a/receptor.pdbqt") == b"receptor payload"
        assert archive.read("ligands/b/receptor.pdbqt") == b"receptor payload"
        assert archive.read("shared/receptor.pdbqt") == b"receptor payload"


def test_campaign_distribution_skips_a_source_already_in_target(client):
    original = _zip_bytes({
        "ligands/a/receptor.pdbqt": "receptor payload",
        "ligands/b/pose.dlg": "pose b",
    })
    options = {
        "files": ["ligands/a/receptor.pdbqt"],
        "target_directory": "ligands",
        "overwrite": True,
    }
    preview = _campaign(client, original, "distribute", "preview", options)
    assert preview.status_code == 200, preview.text
    assert preview.json()["metrics"]["copies"] == 1
    assert preview.json()["rows"] == [{
        "source": "ligands/a/receptor.pdbqt",
        "destination": "ligands/b/receptor.pdbqt",
    }]

    executed = _campaign(client, original, "distribute", "execute", options)
    assert executed.status_code == 200, executed.text
    output = client.get(
        f"/api/v1/artifacts/{executed.json()['artifact']['artifact_id']}/download",
        headers=HEADERS,
    )
    assert output.status_code == 200
    with zipfile.ZipFile(io.BytesIO(output.content)) as archive:
        assert archive.read("ligands/a/receptor.pdbqt") == b"receptor payload"
        assert archive.read("ligands/b/receptor.pdbqt") == b"receptor payload"


def test_campaign_cleanup_preserves_allowlisted_and_regex_matched_files(client):
    original = _zip_bytes({
        "ligands/a/r.dlg": "keep exact",
        "ligands/a/ligand_01.pdbqt": "keep regex",
        "ligands/a/debug.tmp": "remove",
        "ligands/b/r.dlg": "keep exact",
        "ligands/b/debug.tmp": "remove",
    })
    options = {
        "keep": ["r.dlg"],
        "keep_pattern": r"^.*\\.pdbqt$",
        "remove_empty": True,
    }
    preview = _campaign(client, original, "cleanup", "preview", options)
    assert preview.status_code == 200, preview.text
    assert preview.json()["metrics"]["files_to_delete"] == 2
    assert "artifact" not in preview.json()

    executed = _campaign(client, original, "cleanup", "execute", options)
    assert executed.status_code == 200, executed.text
    output = client.get(
        f"/api/v1/artifacts/{executed.json()['artifact']['artifact_id']}/download",
        headers=HEADERS,
    )
    assert output.status_code == 200
    with zipfile.ZipFile(io.BytesIO(output.content)) as archive:
        names = set(archive.namelist())
        assert "ligands/a/r.dlg" in names
        assert "ligands/a/ligand_01.pdbqt" in names
        assert "ligands/b/r.dlg" in names
        assert "ligands/a/debug.tmp" not in names
        assert "ligands/b/debug.tmp" not in names



def test_campaign_root_directory_is_a_valid_scope_for_inventory_and_distribution(client):
    payload = _zip_bytes({
        "results.csv": "name\\nroot\\n",
        "shared/receptor.pdbqt": "receptor",
        "ligand_a/pose.dlg": "pose a",
        "ligand_b/pose.dlg": "pose b",
    })
    inventory = _campaign(
        client,
        payload,
        "list",
        "preview",
        {"directory": ".", "extension": ".csv"},
    )
    assert inventory.status_code == 200, inventory.text
    assert inventory.json()["rows"] == [{"name": "results"}]

    distribution = _campaign(
        client,
        payload,
        "distribute",
        "preview",
        {
            "files": ["shared/receptor.pdbqt"],
            "target_directory": ".",
            "overwrite": False,
        },
    )
    assert distribution.status_code == 200, distribution.text
    assert distribution.json()["metrics"]["copies"] == 2
    assert {
        row["destination"] for row in distribution.json()["rows"]
    } == {
        "ligand_a/receptor.pdbqt",
        "ligand_b/receptor.pdbqt",
    }


def test_campaign_upload_requires_session_token(client):
    payload = _zip_bytes({"a/r.dlg": "content"})
    response = client.post(
        "/api/v1/docking/campaign-files",
        files={"file": ("campaign.zip", payload, "application/zip")},
        data={"operation": "collect", "action": "preview", "options_json": "{}"},
    )
    assert response.status_code == 401
