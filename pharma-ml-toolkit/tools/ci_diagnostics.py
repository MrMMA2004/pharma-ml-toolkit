#!/usr/bin/env python3
"""Write a small, sanitized CI failure-diagnostics bundle.

part34 Phase 1.3 — failure artifact collection.  The bundle holds:

* ``manifest.json`` — git/run identity, platform, Python/Node/Rust toolchain
  versions, lockfile SHA-256 digests, and an explicit allowlist of installed
  scientific package versions.  It never dumps the environment;
* every ``--include`` file (for example a JUnit XML or a captured log), copied
  as ``included-<name>`` after scrubbing secrets and user/home paths.

Usage (from the toolkit directory)::

    python tools/ci_diagnostics.py --out-dir "$RUNNER_TEMP/ci-diagnostics" \\
        --include "$RUNNER_TEMP/junit-api.xml"

No network, no secrets, no raw datasets.  Missing include files are recorded
with status ``missing`` rather than failing the diagnostic step.
"""

from __future__ import annotations

import argparse
import datetime as _dt
import hashlib
import json
import platform
import re
import shutil
import subprocess
import sys
from importlib import metadata
from pathlib import Path

TOOLKIT_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = TOOLKIT_ROOT.parent
SCHEMA = "pharmaml-ci-diagnostics/1"
MAX_INCLUDE_BYTES = 5 * 1024 * 1024

LOCKFILES = (
    ("requirements.txt", TOOLKIT_ROOT / "requirements.txt"),
    ("requirements.lock", TOOLKIT_ROOT / "requirements.lock"),
    (
        "packaging/windows/installer-requirements.txt",
        TOOLKIT_ROOT / "packaging" / "windows" / "installer-requirements.txt",
    ),
    ("frontend/package-lock.json", TOOLKIT_ROOT / "frontend" / "package-lock.json"),
    ("frontend/bun.lock", TOOLKIT_ROOT / "frontend" / "bun.lock"),
    ("package-lock.json", REPO_ROOT / "package-lock.json"),
)

PACKAGES = (
    "pytest",
    "fastapi",
    "uvicorn",
    "httpx",
    "numpy",
    "pandas",
    "scikit-learn",
    "scipy",
    "rdkit",
    "torch",
)

_PATH_PATTERNS = (
    (re.compile(r"(?:/home|/Users)/[^/\s\"']+"), "<path>"),
    (re.compile(r"/root(?=/|\b)"), "<path>"),
    (re.compile(r"[A-Za-z]:\\Users\\[^\\\s\"']+"), "<path>"),
)
_SECRET_PATTERNS = (
    (re.compile(r"github_pat_[A-Za-z0-9_]{20,}"), "<redacted>"),
    (re.compile(r"gh[pousr]_[A-Za-z0-9]{20,}"), "<redacted>"),
    (re.compile(r"(?i)(authorization\s*[:=]\s*)(?:bearer\s+)?[^\s\"']+"), r"\1<redacted>"),
    (re.compile(r"(?i)(x-session-token\s*[:=]\s*)[^\s\"']+"), r"\1<redacted>"),
    (
        re.compile(r"(?i)((?:session[_-]?)?token\s*[:=]\s*)[\"']?[A-Za-z0-9._-]{12,}[\"']?"),
        r"\1<redacted>",
    ),
)


def sanitize_text(text: str) -> str:
    """Remove checkout/home paths and token-shaped secrets from ``text``."""
    for raw in {str(TOOLKIT_ROOT), str(REPO_ROOT), str(Path.home())}:
        if raw and raw not in {"/"}:
            text = text.replace(raw, "<path>")
    for pattern, replacement in _PATH_PATTERNS:
        text = pattern.sub(replacement, text)
    for pattern, replacement in _SECRET_PATTERNS:
        text = pattern.sub(replacement, text)
    return text


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _command_version(command: list[str]) -> str | None:
    if shutil.which(command[0]) is None:
        return None
    try:
        done = subprocess.run(
            command, capture_output=True, text=True, timeout=5, check=False
        )
    except (OSError, subprocess.SubprocessError):
        return None
    output = (done.stdout or done.stderr).strip().splitlines()
    return output[0] if output else None


def _git_value(args: list[str]) -> str | None:
    if shutil.which("git") is None:
        return None
    try:
        done = subprocess.run(
            ["git", *args],
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    value = done.stdout.strip()
    return value or None


def _lock_digest(path: Path) -> dict[str, object] | None:
    if not path.is_file():
        return None
    return {"sha256": _sha256(path), "bytes": path.stat().st_size}


def _package_version(name: str) -> str | None:
    try:
        return metadata.version(name)
    except metadata.PackageNotFoundError:
        return None


def collect_manifest(includes: list[str], out_dir: Path) -> dict[str, object]:
    git = {
        "sha": _git_value(["rev-parse", "HEAD"]),
        "ref": _git_value(["rev-parse", "--abbrev-ref", "HEAD"]),
    }
    for env_key, key in (
        ("GITHUB_SHA", "sha"),
        ("GITHUB_REF_NAME", "ref"),
        ("GITHUB_WORKFLOW", "workflow"),
        ("GITHUB_RUN_ID", "run_id"),
        ("GITHUB_RUN_ATTEMPT", "run_attempt"),
        ("GITHUB_JOB", "job"),
    ):
        value = __import__("os").environ.get(env_key)
        if value:
            git[key] = value

    included: list[dict[str, object]] = []
    for raw in includes:
        source = Path(raw)
        name = source.name or "include"
        entry: dict[str, object] = {"source": name}
        if not source.is_file():
            entry["status"] = "missing"
            included.append(entry)
            continue
        original_bytes = source.stat().st_size
        if original_bytes > MAX_INCLUDE_BYTES:
            entry.update(status="too-large", bytes=original_bytes)
            included.append(entry)
            continue
        text = source.read_text(encoding="utf-8", errors="replace")
        cleaned = sanitize_text(text)
        target = out_dir / f"included-{name}"
        target.write_text(cleaned, encoding="utf-8")
        entry.update(
            status="collected",
            bytes=len(cleaned.encode("utf-8")),
            original_bytes=original_bytes,
            output=target.name,
            sha256=hashlib.sha256(cleaned.encode("utf-8")).hexdigest(),
        )
        included.append(entry)

    return {
        "schema": SCHEMA,
        "generated_at": _dt.datetime.now(_dt.timezone.utc).isoformat(),
        "git": git,
        "platform": {
            "system": platform.system(),
            "release": platform.release(),
            "machine": platform.machine(),
        },
        "tools": {
            "python": platform.python_version(),
            "node": _command_version(["node", "--version"]),
            "npm": _command_version(["npm", "--version"]),
            "rustc": _command_version(["rustc", "--version"]),
            "cargo": _command_version(["cargo", "--version"]),
        },
        "lockfiles": {label: _lock_digest(path) for label, path in LOCKFILES},
        "packages": {name: _package_version(name) for name in PACKAGES},
        "included": included,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out-dir", required=True, help="directory for the bundle")
    parser.add_argument(
        "--include", action="append", default=[], help="failure log/XML to sanitize (repeatable)"
    )
    args = parser.parse_args(argv)

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    manifest = collect_manifest(args.include, out_dir)
    (out_dir / "manifest.json").write_text(
        json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    collected = sum(1 for item in manifest["included"] if item["status"] == "collected")
    print(f"diagnostics written: {out_dir} (manifest.json, {collected} included file(s))")
    return 0


if __name__ == "__main__":
    sys.exit(main())
