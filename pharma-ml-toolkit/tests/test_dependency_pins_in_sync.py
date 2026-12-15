"""The dependency pins stay in sync across their carriers.

The same versions live in several files: ``requirements.txt`` (the
verified core), ``packaging/windows/installer-requirements.txt`` (the
full distribution stack), and ``pyproject.toml`` (the extras that name
a capability).  Drift between them is not theoretical: the resource
monitor's ``psutil`` pin was missing from the dev extra, so the API
telemetry tests failed only in a fresh environment.

These tests pin the contract, not the numbers: a deliberate upgrade must
touch every carrier together.
"""

from __future__ import annotations

import re
from pathlib import Path

import tomllib

ROOT = Path(__file__).resolve().parents[1]
CORE = ROOT / "requirements.txt"
INSTALLER = ROOT / "packaging" / "windows" / "installer-requirements.txt"
PYPROJECT = ROOT / "pyproject.toml"

#: ``name==version``, with inline comments and environment markers
#: stripped -- the installer file uses both.
_PIN = re.compile(r"^([A-Za-z0-9][A-Za-z0-9_.\-]*)==([^\s;#]+)")


def _normalise(name: str) -> str:
    return name.lower().replace("_", "-")


def pins(path: Path) -> dict[str, str]:
    found: dict[str, str] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        candidate = line.split("#", 1)[0].strip()
        match = _PIN.match(candidate)
        if match:
            found[_normalise(match.group(1))] = match.group(2)
    return found


def test_core_pins_are_carried_unchanged_by_the_installer():
    core = pins(CORE)
    installer = pins(INSTALLER)
    assert core, "requirements.txt carries no exact pins"
    drift = {
        name: (version, installer.get(name))
        for name, version in core.items()
        if installer.get(name) != version
    }
    assert drift == {}, (
        "requirements.txt and the Windows installer set disagree "
        f"(name: core, installer): {drift}"
    )


def _optional_pins(path: Path) -> dict[str, str]:
    """Pins that requirements.txt carries commented out (optional feature sets)."""
    found: dict[str, str] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        stripped = line.strip()
        if not stripped.startswith("#"):
            continue
        match = _PIN.match(stripped.lstrip("#").strip())
        if match:
            found[_normalise(match.group(1))] = match.group(2)
    return found


def _release(version: str) -> tuple[int, ...]:
    """Compare ``2026.09.1`` and ``2026.9.1`` as the same build."""
    return tuple(int(part) for part in version.split("."))


def test_optional_rdkit_pin_matches_the_installer():
    """rdkit is commented in requirements.txt and shipped by the installer.

    The two drifted once: the installer carried 2026.9.3 while every CI
    lane, the verified numeric spot-checks and the QA record used
    2026.9.1. The Nightly heavy lane then produced a different pareto
    front (8 of 35 against 7 of 36) from the rest of CI.
    """
    optional = _optional_pins(CORE)
    installer = pins(INSTALLER)
    assert "rdkit" in optional, "requirements.txt no longer records the rdkit pin"
    assert _release(optional["rdkit"]) == _release(installer["rdkit"]), (
        "requirements.txt and installer-requirements.txt name different "
        f"rdkit builds: {optional['rdkit']} against {installer['rdkit']}"
    )


def test_api_extra_names_the_server_and_the_dev_extra_the_client():
    extras = tomllib.loads(PYPROJECT.read_text(encoding="utf-8"))["project"][
        "optional-dependencies"
    ]
    api = {_normalise(re.split(r"[<>=!~\[ ]", dep, 1)[0]) for dep in extras["api"]}
    # the four wheels the installer's "part11 API server" block ships
    assert {"fastapi", "uvicorn", "python-multipart", "websockets"} <= api

    dev = {_normalise(re.split(r"[<>=!~\[ ]", dep, 1)[0]) for dep in extras["dev"]}
    # fastapi's TestClient (tests/api) needs httpx
    assert "httpx" in dev
