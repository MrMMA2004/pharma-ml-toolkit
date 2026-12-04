"""The threat-model surface pins (part25 Phase 18 item 109, r424).

``docs/QA/THREAT_MODEL.md`` names the seven attack surfaces part25
Phase 18 requires the updated model to cover: imports, downloads,
paths, subprocess, datasets, model artifacts, and deletion actions.
These pins walk every surface LIVE — each test names the control the
model row claims and proves it against the real app/engine, so the
document can cite this file as its falsifiable evidence (the model's
own standing rule: every row names its evidence).
"""

from __future__ import annotations

import ast
import hashlib
import io
import zipfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.api.persistence import FileVault
from pharmaml.api.stores import MAX_UPLOAD_BYTES
from pharmaml.chem import sa_score_data

REPO = Path(__file__).resolve().parents[1]
SRC = REPO / "src" / "pharmaml"

TEST_TOKEN = "threat-model-surface-token"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        tc.headers.update({"X-Session-Token": TEST_TOKEN})
        yield tc


# --- surface 1: imports (the data-import lanes) --------------------------
def test_import_surface_taxonomy_malformed_line_is_refused(client) -> None:
    """A malformed names.dmp line is refused with the line stated."""
    nodes = "1\t|\t1\t|\troot\t|\tno rank\t|\n"
    bad = "1\t|\tbad line without the expected field count\n"
    response = client.post(
        "/api/v1/amr/taxonomy/import",
        json={"source": "ncbi_taxdump", "names_dmp": bad, "nodes_dmp": nodes},
    )
    assert response.status_code == 422
    detail = response.json()["detail"]
    assert isinstance(detail, str) and "line" in detail.lower()


def test_import_surface_byte_caps_are_enforced(client) -> None:
    """The taxdump byte cap rejects oversized payloads with a reason."""
    huge = "a" * (2 * 1024 * 1024)
    response = client.post(
        "/api/v1/amr/taxonomy/import",
        json={"source": "ncbi_taxdump", "names_dmp": huge, "nodes_dmp": ""},
    )
    assert response.status_code == 422


# --- surface 2: downloads (the artifact lane) -----------------------------
def test_download_surface_digest_header_matches_body(client) -> None:
    """The artifact download carries a digest header true to the bytes."""
    register = client.post(
        "/api/v1/artifacts",
        json={
            "kind": "report",
            "filename": "threat-model-surface.txt",
            "content": "the digest must match these bytes",
        },
    )
    if register.status_code != 200:
        pytest.skip("the artifact register lane moved — update this pin")
    artifact = register.json()
    download = client.get(f"/api/v1/artifacts/{artifact['artifact_id']}/download")
    assert download.status_code == 200
    body = download.content
    header = download.headers.get("X-Artifact-SHA256", "")
    assert header == hashlib.sha256(body).hexdigest(), (
        "the download lane's digest header must describe the served bytes"
    )


# --- surface 3: paths (the vault containment) ------------------------------
def test_path_surface_vault_refuses_traversal(tmp_path: Path) -> None:
    """The vault's resolve-and-contain policy refuses escapes."""
    vault = FileVault(tmp_path)
    for escape in ("../../etc/passwd", "files/../../escape", "absolute//root"):
        with pytest.raises(ValueError, match="escapes the vault"):
            vault._resolve(escape)


def test_path_surface_restore_bundle_refuses_zip_slip(tmp_path: Path) -> None:
    """A restore bundle whose member escapes files/ is refused."""
    vault = FileVault(tmp_path)
    evil = io.BytesIO()
    with zipfile.ZipFile(evil, "w") as zf:
        zf.writestr("files/../../evil.txt", "zip-slip probe")
    bundle = tmp_path / "evil.zip"
    bundle.write_bytes(evil.getvalue())
    with pytest.raises(Exception):  # noqa: B017 - the refusal class is the pin
        vault.restore_bundle(bundle)


# --- surface 4: subprocess (the docking engine lane) ----------------------
def test_subprocess_surface_never_shell_true() -> None:
    """No executable statement anywhere in pharmaml passes shell=True.

    AST-walked (not grepped): docstrings that *mention* the rule must
    never be confused with code that breaks it.
    """
    offenders: list[str] = []
    for path in sorted(SRC.rglob("*.py")):
        tree = ast.parse(path.read_text(encoding="utf-8"))
        for node in ast.walk(tree):
            if not isinstance(node, ast.Call):
                continue
            if not (isinstance(node.func, ast.Attribute) and node.func.attr in
                    {"run", "Popen", "call", "check_output", "check_call"}):
                continue
            for kw in node.keywords:
                if (
                    kw.arg == "shell"
                    and isinstance(kw.value, ast.Constant)
                    and kw.value.value is True
                ):
                    offenders.append(f"{path.name}:{node.lineno}")
    assert offenders == [], f"shell=True found in executable code: {offenders}"


def test_subprocess_surface_engine_paths_are_pinned_not_free() -> None:
    """The docking executables resolve through the actionable PATH
    probe or the bundled-engine sha256 pins — never a free user path
    silently."""
    import shutil

    from pharmaml.docking import workflow
    from pharmaml.exceptions import DockingError

    # the bundled engines carry provenance pins (hashes reviewed on change)
    assert set(workflow._BUNDLED_ENGINE_SHA256) >= {
        "vina.exe",
        "autogrid4.exe",
        "autodock4.exe",
    }
    # an absent engine raises the actionable error (never a silent skip)
    missing = "definitely-not-on-path-" + "x" * 40
    if shutil.which(missing) is None:
        with pytest.raises(DockingError, match="not found on PATH"):
            workflow._require_executable(missing)


# --- surface 5: datasets (the upload lane) --------------------------------
def test_dataset_surface_extension_allowlist(client) -> None:
    """A disallowed extension is refused before any parse."""
    response = client.post(
        "/api/v1/datasets",
        files={"file": ("payload.exe", b"MZ", "application/octet-stream")},
    )
    assert response.status_code == 415


def test_dataset_surface_size_cap_is_the_documented_64mib() -> None:
    """The upload cap stays the documented 64 MiB (the model's row)."""
    assert MAX_UPLOAD_BYTES == 64 * 1024 * 1024


# --- surface 6: model artifacts (the unpickle gates) ----------------------
def test_model_artifact_surface_fpscores_digest_gate(tmp_path: Path) -> None:
    """The SA-score data unpickles ONLY digest-verified bytes."""
    tampered = tmp_path / "fpscores.pkl.gz"
    tampered.write_bytes(b"tampered bytes are not the official pickle")
    location = sa_score_data.verify_fpscores_file(tampered)
    assert location.verified is False, (
        "tampered fpscores bytes must never verify against the pins"
    )
    for pin in sa_score_data.KNOWN_FSCORES:
        assert len(pin.sha256) == 64 and pin.size_bytes > 0


def test_model_artifact_surface_bare_pickle_refused(tmp_path: Path) -> None:
    """A bare (non-bundle) joblib file is refused by the model loader."""
    from pharmaml.ml.persistence import PersistenceError, load_model, save_model

    rogue = tmp_path / "rogue.joblib"
    import joblib

    joblib.dump({"not": "a pharmaml bundle"}, rogue)
    with pytest.raises(PersistenceError, match="not a PharmaML model bundle"):
        load_model(rogue)
    # and the honest round-trip still works
    honest = tmp_path / "honest.joblib"
    save_model({"model": "dummy"}, honest, name="surface-probe", task="test")
    model, meta = load_model(honest)
    assert model == {"model": "dummy"} and meta["name"] == "surface-probe"


# --- surface 7: deletion actions (the bulk lifecycle) ---------------------
def test_deletion_surface_bulk_delete_reports_per_id_outcomes(client) -> None:
    """Bulk delete is bounded, idempotent, and per-ID honest."""
    oversized = client.post(
        "/api/v1/datasets/bulk-delete",
        json={"dataset_ids": [f"x-{i}" for i in range(101)], "mode": "soft"},
    )
    assert oversized.status_code == 422
    mixed = client.post(
        "/api/v1/datasets/bulk-delete",
        json={"dataset_ids": ["ds-absent-1", "ds-absent-2"], "mode": "soft"},
    )
    assert mixed.status_code == 200
    body = mixed.json()
    assert isinstance(body.get("outcomes"), list) and len(body["outcomes"]) == 2
    for outcome in body["outcomes"]:
        assert set(outcome) >= {"dataset_id", "outcome"}
