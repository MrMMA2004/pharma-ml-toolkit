"""Workflow asset store for the file-based real-engine steps.

The two file-based steps (``docking.vina`` and ``md.trajectory``) need
real receptor/ligand/trajectory files.  This module is the small,
bounded upload lane that lets the app supply those files without
free-text server paths:

* :func:`save_workflow_asset` validates the file name suffix, the byte
  cap and the size, writes the bytes under a private temp folder and
  returns an ``asset:<id>`` reference plus the sha-256;
* :func:`resolve_asset_refs` replaces every string parameter value
  that starts with ``asset:`` with the stored file's absolute path,
  after checking the id format and that the path stays inside the
  asset root (no traversal);
* no asset is ever read from a caller-supplied path — only from the
  id-keyed store this module owns.

Honest scope: the store is process-local (the system temp folder) and
is not part of the database backup; an uploaded asset disappears when
the temp folder is cleaned.  The sha-256 rides the step provenance, so
a run record always names the exact bytes it read.
"""

from __future__ import annotations

import hashlib
import os
import re
import shutil
import uuid
from pathlib import Path
from typing import Any

__all__ = [
    "ASSET_REF_PREFIX",
    "MAX_ASSET_BYTES",
    "WORKFLOW_ASSET_SUFFIXES",
    "asset_root",
    "iter_asset_refs",
    "resolve_asset_refs",
    "save_workflow_asset",
    "stored_asset",
]

#: The parameter-value prefix that marks a stored asset reference.
ASSET_REF_PREFIX = "asset:"

#: The closed suffix list the file-based steps read: PDB/PDBQT receptor
#: and ligand files plus the MDAnalysis topology and trajectory formats.
WORKFLOW_ASSET_SUFFIXES: tuple[str, ...] = (
    ".pdb", ".pdbqt", ".gro", ".psf", ".tpr", ".xtc", ".dcd", ".trr",
)

#: Bounded upload size (64 MiB) — enough for a demo trajectory, small
#: enough to keep a request out of memory trouble.
MAX_ASSET_BYTES = 64 * 1024 * 1024

_ASSET_ID_RE = re.compile(r"^[a-f0-9]{32}$")


def asset_root() -> Path:
    """The folder holding every uploaded workflow asset.

    When ``PHARMAML_STUDIO_DATA`` is set (the shipped app's durable
    data directory) assets live beside the database and vault so they
    survive a restart and ride the backup bundle; otherwise they stay
    in the process-local temp folder used by tests and ephemeral apps.
    """
    override = os.environ.get("PHARMAML_STUDIO_DATA")
    if override:
        root = Path(override).expanduser() / "workflow-assets"
    else:
        # Durable by default: keep uploaded assets under the user's home
        # directory instead of the process-local temp folder, so they
        # survive a restart and a temp-folder cleanup. Tests and ephemeral
        # callers override this with ``root=`` or monkeypatch.
        root = Path.home() / ".pharmaml-studio" / "workflow-assets"
    root.mkdir(parents=True, exist_ok=True)
    return root


def _safe_name(filename: str) -> str:
    name = str(filename or "").strip()
    if not name:
        raise ValueError("asset: a file name is required")
    base = Path(name).name
    if base != name or base in {".", ".."}:
        raise ValueError(
            f"asset: the file name {filename!r} must be a bare file name"
        )
    return base


def save_workflow_asset(
    filename: str, data: bytes, *, root: Path | None = None
) -> dict[str, Any]:
    """Validate + store one uploaded file, returning its metadata.

    Raises :class:`ValueError` for a bad/empty name, an unsupported
    suffix, an empty body or a body above :data:`MAX_ASSET_BYTES`.
    """
    name = _safe_name(filename)
    suffix = Path(name).suffix.lower()
    if suffix not in WORKFLOW_ASSET_SUFFIXES:
        raise ValueError(
            f"asset: unsupported file type {suffix or '<none>'!r}; allowed: "
            f"{', '.join(WORKFLOW_ASSET_SUFFIXES)}"
        )
    if not data:
        raise ValueError("asset: the uploaded file is empty")
    if len(data) > MAX_ASSET_BYTES:
        raise ValueError(
            f"asset: the upload is {len(data)} bytes -- the cap is "
            f"{MAX_ASSET_BYTES} bytes"
        )
    target_root = (root or asset_root()).resolve()
    target_root.mkdir(parents=True, exist_ok=True)
    asset_id = uuid.uuid4().hex
    destination = (target_root / f"{asset_id}{suffix}").resolve()
    if not destination.is_relative_to(target_root):
        raise ValueError("asset: the resolved path escaped the asset root")
    destination.write_bytes(data)
    digest = hashlib.sha256(data).hexdigest()
    return {
        "asset_id": asset_id,
        "ref": f"{ASSET_REF_PREFIX}{asset_id}",
        "filename": name,
        "suffix": suffix,
        "size_bytes": len(data),
        "sha256": digest,
        "stored_name": destination.name,
    }


def stored_asset(asset_id: str, *, root: Path | None = None) -> Path:
    """Resolve one stored asset id to its file path (validated)."""
    text = str(asset_id or "").strip()
    if not _ASSET_ID_RE.fullmatch(text):
        raise ValueError(
            f"asset: invalid asset id {asset_id!r} (expected 32 hex chars)"
        )
    target_root = (root or asset_root()).resolve()
    matches = list(target_root.glob(f"{text}.*"))
    matches = [
        p for p in matches
        if p.is_file() and p.suffix.lower() in WORKFLOW_ASSET_SUFFIXES
        and p.resolve().is_relative_to(target_root)
    ]
    if len(matches) != 1:
        raise ValueError(
            f"asset: no stored asset {asset_id!r} (or the id is ambiguous)"
        )
    return matches[0].resolve()


def iter_asset_refs(spec: Any) -> list[tuple[str, str, str]]:
    """List every ``asset:<id>`` parameter reference in a spec."""
    found: list[tuple[str, str, str]] = []
    for node in sorted(spec.nodes.values(), key=lambda n: n.node_id):
        for key, value in sorted(node.params.items()):
            if isinstance(value, str) and value.startswith(ASSET_REF_PREFIX):
                found.append((node.node_id, str(key), value))
    return found


def resolve_asset_refs(spec: Any, *, root: Path | None = None) -> Any:
    """Return a copy of ``spec`` with ``asset:<id>`` params resolved.

    Every reference is validated BEFORE any replacement, so one bad id
    or a removed asset refuses the whole spec with the node and
    parameter named.  Parameters that do not start with ``asset:`` are
    left untouched (the step's own path validation applies to them).
    """
    resolved = type(spec).from_dict(spec.to_dict())
    for node_id, key, value in iter_asset_refs(resolved):
        asset_id = value[len(ASSET_REF_PREFIX):]
        try:
            path = stored_asset(asset_id, root=root)
        except ValueError as exc:
            raise ValueError(
                f"node {node_id!r} parameter {key!r}: {exc}"
            ) from exc
        resolved.nodes[node_id].params[key] = str(path)
    return resolved


def clean_workflow_assets(*, root: Path | None = None) -> int:
    """Remove the asset folder (tests / explicit cleanup); return count."""
    target_root = (root or asset_root()).resolve()
    if not target_root.exists():
        return 0
    count = sum(1 for p in target_root.iterdir() if p.is_file())
    shutil.rmtree(target_root, ignore_errors=True)
    return count
