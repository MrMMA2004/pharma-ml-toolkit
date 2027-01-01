"""Read-only experiment fingerprints and environment metadata.

A fingerprint documents file bytes, not the data actually used by a model.
These records are not signed, and differences do not prove the cause of drift.
"""
from __future__ import annotations

import hashlib
import importlib.metadata
import json
import os
import platform
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from pharmaml import __version__
from pharmaml.exceptions import DataValidationError


def environment_snapshot() -> dict[str, Any]:
    """Return observed versions and selected numerical-thread settings; change nothing."""
    versions: dict[str, str | None] = {}
    for name in ("numpy", "scipy", "pandas", "scikit-learn", "rdkit"):
        try:
            versions[name] = importlib.metadata.version(name)
        except importlib.metadata.PackageNotFoundError:
            versions[name] = None
    settings = ("OPENBLAS_CORETYPE", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS",
                "OMP_NUM_THREADS", "NPY_DISABLE_CPU_FEATURES")
    return {"toolkit": __version__, "python": sys.version.split()[0],
            "platform": platform.platform(), "machine": platform.machine(),
            "packages": versions, "numeric_environment": {k: os.environ.get(k) for k in settings}}


def _pkg_version(name: str) -> str | None:
    try:
        return importlib.metadata.version(name)
    except importlib.metadata.PackageNotFoundError:
        return None


def _gpu_capability() -> dict[str, Any]:
    """Observed CUDA capability only; never a fabricated value.

    The desktop ships CPU torch by default, so the honest answer is
    ``available: false`` with ``null`` driver/runtime fields — an
    absent GPU is a fact, not an error.
    """
    try:  # torch is a heavyweight import; keep it lazy and guarded
        import torch
    except Exception:  # noqa: BLE001 — any import failure is "unknown"
        return {"available": None, "driver_cuda": None,
                "device_count": None, "device_name": None,
                "note": "torch not importable; capability unknown"}
    try:
        available = bool(torch.cuda.is_available())
        return {
            "available": available,
            "driver_cuda": torch.version.cuda,
            "device_count": (
                torch.cuda.device_count() if available else 0
            ),
            "device_name": (
                torch.cuda.get_device_name(0) if available else None
            ),
        }
    except Exception:  # noqa: BLE001 — a broken CUDA probe is "unknown"
        return {"available": None, "driver_cuda": None,
                "device_count": None, "device_name": None,
                "note": "CUDA probe failed; capability unknown"}


def config_hash(config: Any) -> str:
    """Deterministic sha-256 over a canonical JSON rendering of ``config``.

    Accepts the run record's configuration blocks (dicts/lists/scalars);
    JSON-safe values only — the caller json_safe()s anything exotic.
    """
    payload = json.dumps(config or {}, sort_keys=True,
                         separators=(",", ":"), ensure_ascii=True,
                         default=str)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def build_environment_card(
    *, seed: int | None = None, config: Any = None
) -> dict[str, Any]:
    """The part24 G-9 environment card — one reproducible snapshot.

    Covers the gap-report fields the bare ``environment_snapshot`` does
    not: app version, git revision (injected by CI via
    ``PHARMAML_GIT_REVISION``; honest null elsewhere), Python
    implementation, OS, CPU count, GPU capability, the pinned package
    versions, the requirements lock hash (when resolvable), the seed,
    the config hash and the collection timestamp.

    Privacy rule (part24): secrets and machine-identifying data are
    never collected — no hostname, no user paths, no environment dump
    beyond the numeric-thread settings the snapshot already carries.
    """
    packages = {
        name: _pkg_version(name)
        for name in ("numpy", "scipy", "pandas", "scikit-learn",
                     "rdkit", "torch", "joblib", "pharmaml")
    }
    lock = Path(__file__).resolve().parents[2] / "requirements.txt"
    lock_sha: str | None = None
    try:
        if lock.is_file():
            lock_sha = hashlib.sha256(lock.read_bytes()).hexdigest()
    except OSError:
        lock_sha = None
    return {
        "schema": "pharmaml-environment-card/1",
        "app_version": __version__,
        "git_revision": os.environ.get("PHARMAML_GIT_REVISION") or None,
        "python": {
            "version": sys.version.split()[0],
            "implementation": platform.python_implementation(),
        },
        "platform": {
            "system": platform.system(),
            "release": platform.release(),
            "machine": platform.machine(),
        },
        "cpu": {"count": os.cpu_count(), "machine": platform.machine()},
        "gpu": _gpu_capability(),
        "packages": packages,
        "requirements_sha256": lock_sha,
        "requirements_note": (
            "hash of the source-tree requirements.txt; null when the "
            "card is built from a frozen/packaged layout without it"
        ),
        "frontend_version": None,
        "frontend_note": (
            "the desktop frontend version is not resolvable from the "
            "Python backend at runtime; carried by the frontend's own "
            "version.ts and the release manifest instead"
        ),
        "seed": seed,
        "config_hash": config_hash(config),
        "numeric_environment": {
            k: os.environ.get(k)
            for k in ("OPENBLAS_CORETYPE", "OPENBLAS_NUM_THREADS",
                      "MKL_NUM_THREADS", "OMP_NUM_THREADS",
                      "NPY_DISABLE_CPU_FEATURES")
        },
        "collected_at": datetime.now(timezone.utc).isoformat(),
    }


def card_from_environment(
    environment: dict[str, Any],
    *,
    seed: int | None = None,
    config: Any = None,
    collected_at: str | None = None,
) -> dict[str, Any]:
    """Rebuild the card FROM a stored run's environment block.

    The reproducibility direction (part24): the card is derived from
    the stored provenance, never re-sampled from the live machine —
    a card read years later must describe the run's environment, not
    the reader's.  Blocks the stored snapshot does not carry (gpu
    capability, the requirements lock hash, the git revision) stay
    honestly null with the gap named.
    """
    env = dict(environment or {})
    return {
        "schema": "pharmaml-environment-card/1",
        "app_version": env.get("toolkit"),
        "git_revision": os.environ.get("PHARMAML_GIT_REVISION") or None,
        "python": {"version": env.get("python"), "implementation": None},
        "platform": {"platform_string": env.get("platform"),
                     "machine": env.get("machine")},
        "cpu": None,
        "gpu": None,
        "packages": env.get("packages"),
        "requirements_sha256": None,
        "frontend_version": None,
        "seed": seed,
        "config_hash": config_hash(config),
        "numeric_environment": env.get("numeric_environment"),
        "collected_at": collected_at,
        "source": "stored run record (not re-sampled)",
        "derived_nulls": (
            "cpu/gpu/requirements_sha256/frontend_version are null "
            "because the stored environment snapshot predates the "
            "card schema; the live builder carries them"
        ),
    }


def fingerprint_file(data: Path | str) -> dict[str, Any]:
    """Hash file bytes; assumes a stable file while reading."""
    path = Path(data)
    digest = hashlib.sha256()
    size = 0
    try:
        with path.open("rb") as handle:
            while block := handle.read(1024 * 1024):
                digest.update(block)
                size += len(block)
    except OSError as exc:
        raise DataValidationError(f"cannot read dataset: {exc}") from exc
    return {"name": path.name, "sha256": digest.hexdigest(), "size_bytes": size}


def experiment_manifest_from_fingerprint(
    dataset: dict[str, Any], *,
    parameters: dict[str, str],
    split_strategy: str,
) -> dict[str, Any]:
    """Build a declared manifest from an already-verified dataset fingerprint.

    The caller must supply a fingerprint produced from the exact bytes
    registered by the dataset store. This keeps the API/WebView path
    independent of arbitrary filesystem access.
    """
    if not split_strategy.strip():
        raise DataValidationError("split strategy must not be blank")
    name = dataset.get("name")
    digest = dataset.get("sha256")
    size = dataset.get("size_bytes")
    if (
        not isinstance(name, str) or not name.strip()
        or not isinstance(digest, str)
        or len(digest) != 64
        or any(char not in "0123456789abcdef" for char in digest)
        or isinstance(size, bool) or not isinstance(size, int) or size < 0
    ):
        raise DataValidationError("dataset fingerprint must include a name, lowercase sha256 and non-negative byte size")
    if not isinstance(parameters, dict) or any(
        not isinstance(key, str) or not key.strip() or not isinstance(value, str)
        for key, value in parameters.items()
    ):
        raise DataValidationError("parameters must be non-empty string keys with string values")
    return {
        "schema": "pharmaml-experiment-manifest/1",
        "dataset": {"name": name, "sha256": digest, "size_bytes": size},
        "parameters": dict(parameters),
        "split_strategy": split_strategy.strip(),
        "environment": environment_snapshot(),
        "notice": (
            "User-declared metadata, not proof of what was actually trained or evaluated. "
            "This manifest does not observe or execute a model run."
        ),
    }


def experiment_manifest(data: Path | str, *, parameters: dict[str, str],
                        split_strategy: str) -> dict[str, Any]:
    """Hash a supplied file and record user-declared setup, without executing a run."""
    return experiment_manifest_from_fingerprint(
        fingerprint_file(data),
        parameters=parameters,
        split_strategy=split_strategy,
    )


def compare_manifests(first: dict[str, Any], second: dict[str, Any]) -> dict[str, Any]:
    """Compare recorded dataset bytes, declared setup and captured environment."""
    for record in (first, second):
        if (not isinstance(record, dict) or record.get("schema") != "pharmaml-experiment-manifest/1"
                or not isinstance(record.get("dataset"), dict)
                or not isinstance(record["dataset"].get("sha256"), str)
                or not isinstance(record.get("parameters"), dict)
                or not isinstance(record.get("split_strategy"), str)
                or not isinstance(record.get("environment"), dict)):
            raise DataValidationError("invalid or unsupported experiment manifest")
    return {"same_dataset_sha256": first["dataset"]["sha256"] == second["dataset"]["sha256"],
            "same_parameters": first["parameters"] == second["parameters"],
            "same_split_strategy": first["split_strategy"] == second["split_strategy"],
            "same_environment": first["environment"] == second["environment"],
            "notice": "Differences are descriptive; matching records do not prove reproducibility."}


def compare_uncertainty_reports(first: dict[str, Any], second: dict[str, Any]) -> dict[str, Any]:
    """Compare captured setup, input fingerprints, environment and empirical summaries.

    These reports are unsigned, input hashes assume stable files, and neither
    matching metadata nor similar metrics establish reproducibility or validity.
    """
    provenance = []
    for report in (first, second):
        if not isinstance(report, dict) or not isinstance(report.get("provenance"), dict):
            raise DataValidationError("report lacks uncertainty-run provenance")
        record = report["provenance"]
        files = record.get("inputs")
        if (record.get("schema") != "pharmaml-uncertainty-run/1" or not isinstance(files, dict)
                or any(not isinstance(files.get(part), dict)
                       or not isinstance(files[part].get("sha256"), str)
                       for part in ("train", "calibration", "test"))
                or not isinstance(record.get("parameters"), dict)
                or not isinstance(record["parameters"].get("workflow"), str)
                or not isinstance(record.get("environment"), dict)):
            raise DataValidationError("invalid or unsupported uncertainty-run provenance")
        provenance.append(record)
    a, b = provenance
    same_inputs = {part: a["inputs"][part]["sha256"] == b["inputs"][part]["sha256"]
                   for part in ("train", "calibration", "test")}
    same_workflow = a["parameters"]["workflow"] == b["parameters"]["workflow"]
    return {"same_input_bytes_by_partition": same_inputs, "same_workflow": same_workflow,
            "same_parameters": a["parameters"] == b["parameters"],
            "same_environment": a["environment"] == b["environment"],
            "metrics": ({key: {"first": first.get(key), "second": second.get(key)}
                         for key in ("coverage", "mean_width", "mean_set_size", "n_empty_sets", "n_test")}
                        if same_workflow else None),
            "notice": "Unsigned records; matching metadata does not prove reproducibility, independence or validity."}
