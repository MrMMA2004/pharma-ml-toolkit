"""Raw node-output storage for persisted workflow runs.

The run ledger keeps bounded summaries and digests only.  When a run is
saved with persistence on, the raw dataframe and fitted-model outputs
are written to the persistence vault so a later process can download
them through ``GET /api/v1/workflow/runs/{run_id}/nodes/{node_id}/
artifacts/{port}/download``.

Scope: tabular frames (CSV) and fitted estimators (the standard joblib
bundle written by :func:`pharmaml.ml.persistence.save_model`).  Other
artifact kinds keep their summaries only; their raw download answers a
typed 404.
"""

from __future__ import annotations

import logging
import re
import tempfile
from pathlib import Path
from typing import Any

__all__ = [
    "RAW_ARTIFACT_SCHEMA",
    "load_run_raw_artifact",
    "store_run_raw_artifacts",
]

RAW_ARTIFACT_SCHEMA = "pharmaml-workflow-raw/1"

_VAULT_CATEGORY = "workflow-run-raw"
_SAFE_RE = re.compile(r"[^A-Za-z0-9._-]+")

_logger = logging.getLogger(__name__)


def _safe_token(text: str, fallback: str) -> str:
    cleaned = _SAFE_RE.sub("_", str(text or "")).strip("._")
    return cleaned or fallback


def _serialize(
    value: Any, kind: str, params: dict[str, Any]
) -> dict[str, Any] | None:
    """Serialize one raw output value, or None for an unsupported kind."""
    try:
        import pandas as pd

        if isinstance(value, pd.DataFrame):
            return {
                "raw_kind": "frame",
                "extension": ".csv",
                "content_type": "text/csv",
                "data": value.to_csv(index=False).encode("utf-8"),
            }
    except Exception:  # pragma: no cover - pandas is a core dependency
        _logger.debug("DataFrame CSV serialization failed; falling back", exc_info=True)
    if kind == "model" or hasattr(value, "predict") and hasattr(
        value, "get_params"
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
    return None


def store_run_raw_artifacts(persistence: Any, record: Any) -> None:
    """Store raw dataframe/model outputs of one run in the vault.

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
    import hashlib

    data = persistence.vault.read(raw["storage_rel"])
    if hashlib.sha256(data).hexdigest() != raw.get("sha256"):
        raise ValueError("the stored raw output failed its sha256 check")
    return data, raw
