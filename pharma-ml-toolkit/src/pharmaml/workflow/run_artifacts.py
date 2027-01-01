"""Raw node-output storage for persisted workflow runs.

The run ledger keeps bounded summaries and digests only.  When a run is
saved with persistence on, the raw node outputs are written to the
persistence vault so a later process can download them through
``GET /api/v1/workflow/runs/{run_id}/nodes/{node_id}/artifacts/{port}/
download`` (one artifact) or ``GET /api/v1/workflow/runs/{run_id}/raw``
(the whole run as a zip archive).

Supported raw kinds:

- tabular frames as CSV;
- fitted estimators as the standard joblib bundle written by
  :func:`pharmaml.ml.persistence.save_model`;
- plain JSON report/metric outputs as JSON (bounded size, plain scalars
  and containers only; anything holding a dataframe or an opaque object
  stays summary-only and answers a typed 404).

Raw files of runs that drop out of the bounded run ledger are deleted by
:meth:`pharmaml.runtime.persistence.Persistence.save_workflow_run`.
"""

from __future__ import annotations

import hashlib
import io
import json
import math
import re
import tempfile
import zipfile
from pathlib import Path
from typing import Any

import pandas as pd

__all__ = [
    "RAW_ARTIFACT_SCHEMA",
    "RAW_JSON_MAX_BYTES",
    "build_run_raw_archive",
    "load_run_raw_artifact",
    "store_run_raw_artifacts",
]

RAW_ARTIFACT_SCHEMA = "pharmaml-workflow-raw/1"
RAW_ARCHIVE_SCHEMA = "pharmaml-workflow-raw-archive/1"
RAW_JSON_MAX_BYTES = 5 * 1024 * 1024

_VAULT_CATEGORY = "workflow-run-raw"
_SAFE_RE = re.compile(r"[^A-Za-z0-9._-]+")


def _safe_token(text: str, fallback: str) -> str:
    cleaned = _SAFE_RE.sub("_", str(text or "")).strip("._")
    return cleaned or fallback


def _json_plain(value: Any) -> Any:
    """Return a plain JSON-safe copy, or raise TypeError.

    Only dicts with scalar keys, lists/tuples, strings, booleans, finite
    numbers, None and numpy scalars are accepted.  A dataframe, array,
    bytes object or other opaque value raises, so the caller keeps that
    artifact summary-only instead of stringifying raw data.
    """
    if value is None or isinstance(value, (bool, str)):
        return value
    if isinstance(value, int):
        return value
    if isinstance(value, float):
        if math.isnan(value) or math.isinf(value):
            return None
        return value
    if isinstance(value, dict):
        out: dict[str, Any] = {}
        for key, item in value.items():
            if not isinstance(key, (str, int, float, bool)) or key is None:
                raise TypeError("JSON output has a non-scalar key")
            out[str(key)] = _json_plain(item)
        return out
    if isinstance(value, (list, tuple)):
        return [_json_plain(item) for item in value]
    shape = getattr(value, "shape", None)
    item = getattr(value, "item", None)
    if shape == () and callable(item):
        return _json_plain(item())
    raise TypeError(f"not a plain JSON value: {type(value).__name__}")


def _serialize(
    value: Any, kind: str, params: dict[str, Any]
) -> dict[str, Any] | None:
    """Serialize one raw output value, or None for an unsupported value."""
    if isinstance(value, pd.DataFrame):
        return {
            "raw_kind": "frame",
            "extension": ".csv",
            "content_type": "text/csv",
            "data": value.to_csv(index=False).encode("utf-8"),
        }
    if kind == "model" or (
        hasattr(value, "predict") and hasattr(value, "get_params")
    ):
        from pharmaml.ml.persistence import save_model

        with tempfile.TemporaryDirectory(prefix="pharmaml-wfraw-") as tmp:
            target = Path(tmp) / "model.joblib"
            save_model(
                value,
                target,
                name=str(params.get("model") or type(value).__name__),
                task=str(params.get("task") or "regression"),
            )
            data = target.read_bytes()
        return {
            "raw_kind": "model",
            "extension": ".joblib",
            "content_type": "application/octet-stream",
            "data": data,
        }
    try:
        plain = _json_plain(value)
        encoded = json.dumps(
            plain, sort_keys=True, allow_nan=False
        ).encode("utf-8")
    except (TypeError, ValueError):
        return None
    if len(encoded) > RAW_JSON_MAX_BYTES:
        return None
    return {
        "raw_kind": "json",
        "extension": ".json",
        "content_type": "application/json",
        "data": encoded,
    }


def store_run_raw_artifacts(persistence: Any, record: Any) -> None:
    """Store raw outputs of one run in the vault.

    Sets ``artifact.raw`` metadata on the in-memory record; the caller
    persists ``record.public()`` afterwards so the metadata survives a
    restart.  Runs without captured outputs or persistence are a no-op.
    """
    if persistence is None or not getattr(record, "raw_outputs", None):
        return
    for node in record.nodes:
        params = node.params if isinstance(node.params, dict) else {}
        for artifact in node.artifacts:
            key = (node.node_id, artifact.port)
            if key not in record.raw_outputs:
                continue
            serialized = _serialize(
                record.raw_outputs[key], artifact.kind, params
            )
            if serialized is None:
                continue
            saved = persistence.vault.save(
                _VAULT_CATEGORY,
                serialized["data"],
                serialized["extension"],
            )
            filename = (
                f"{_safe_token(record.run_id, 'run')}-"
                f"{_safe_token(node.node_id, 'node')}-"
                f"{_safe_token(artifact.port, 'port')}"
                f"{serialized['extension']}"
            )
            artifact.raw = {
                "schema": RAW_ARTIFACT_SCHEMA,
                "kind": serialized["raw_kind"],
                "filename": filename,
                "content_type": serialized["content_type"],
                "storage_rel": saved["storage_rel"],
                "sha256": saved["sha256"],
                "size_bytes": saved["size_bytes"],
            }


def load_run_raw_artifact(
    persistence: Any, artifact: Any
) -> tuple[bytes, dict[str, Any]]:
    """Read one stored raw artifact's bytes + metadata from the vault."""
    raw = getattr(artifact, "raw", None)
    if not isinstance(raw, dict) or not raw.get("storage_rel"):
        raise ValueError("this artifact has no stored raw output")
    data = persistence.vault.read(raw["storage_rel"])
    if hashlib.sha256(data).hexdigest() != raw.get("sha256"):
        raise ValueError("the stored raw output failed its sha256 check")
    return data, raw


def build_run_raw_archive(
    persistence: Any, record: Any
) -> tuple[bytes, dict[str, Any]]:
    """Bundle every stored raw output of one run into a deterministic zip.

    Returns ``(zip_bytes, manifest)``.  Each member keeps its own raw
    bytes unchanged; ``manifest.json`` lists member names, identities,
    sizes and sha256 digests.  Raises ``ValueError`` when the run has no
    stored raw artifact.
    """
    files: list[tuple[str, bytes]] = []
    manifest_files: list[dict[str, Any]] = []
    used: set[str] = set()
    for node in record.nodes:
        for artifact in node.artifacts:
            if not isinstance(artifact.raw, dict) or not artifact.raw.get(
                "storage_rel"
            ):
                continue
            data, raw = load_run_raw_artifact(persistence, artifact)
            suffix = Path(str(raw.get("filename") or "")).suffix
            base = (
                f"{_safe_token(node.node_id, 'node')}__"
                f"{_safe_token(artifact.port, 'port')}__"
                f"{_safe_token(artifact.kind, 'kind')}"
            )
            member = f"{base}{suffix}"
            counter = 1
            while member in used:
                member = f"{base}-{counter}{suffix}"
                counter += 1
            used.add(member)
            files.append((member, data))
            manifest_files.append(
                {
                    "name": member,
                    "node_id": node.node_id,
                    "port": artifact.port,
                    "artifact_kind": artifact.kind,
                    "raw_kind": raw.get("kind"),
                    "sha256": raw.get("sha256"),
                    "size_bytes": len(data),
                }
            )
    if not files:
        raise ValueError("this run has no stored raw outputs")
    manifest = {
        "schema": RAW_ARCHIVE_SCHEMA,
        "run_id": record.run_id,
        "workflow_name": record.workflow_name,
        "state": record.state,
        "files": manifest_files,
    }
    encoded_manifest = (
        json.dumps(manifest, sort_keys=True, indent=2) + "\n"
    ).encode("utf-8")
    buffer = io.BytesIO()
    with zipfile.ZipFile(
        buffer, "w", compression=zipfile.ZIP_DEFLATED
    ) as archive:
        fixed_time = (1980, 1, 1, 0, 0, 0)
        archive.writestr(
            zipfile.ZipInfo("manifest.json", date_time=fixed_time),
            encoded_manifest,
        )
        for member, data in files:
            info = zipfile.ZipInfo(member, date_time=fixed_time)
            archive.writestr(info, data)
    return buffer.getvalue(), manifest
