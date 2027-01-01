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


#: Optional lines in requirements.txt that are starting hints, not the
#: shipped pin.  They name plotting, reporting and UI helpers; their version
#: does not change a numeric test result, and the installer file is the
#: source of truth for the shipped stack (it receives the dependency bumps).
#: Every other optional pin shared with the installer -- the science stack
#: (rdkit, mordred, meeko, gemmi) and the model families -- must match it.
_HINT_ONLY = frozenset(
    {"fpdf2", "httpx", "matplotlib", "numba", "pillow", "pyqtgraph",
     "pyside6", "selfies"}
)


def test_optional_pins_named_by_the_installer_match_it():
    """A science pin that is optional in requirements.txt must match the installer.

    rdkit drifted once: the installer carried 2026.9.3 while every CI
    lane, the verified numeric spot-checks and the QA record used
    2026.9.1, and the Nightly heavy lane produced a different pareto
    front (8 of 35 against 7 of 36). The gradient-boosting pins lagged on
    the same carriers, so they were aligned too. Only the helper hints in
    ``_HINT_ONLY`` may lag, and a new shared pin that differs fails here
    until someone decides which side it belongs to.
    """
    optional = _optional_pins(CORE)
    installer = pins(INSTALLER)
    shared = sorted(set(optional) & set(installer))
    assert shared, "no optional requirements.txt pin is also an installer pin"
    drift = {
        name: (optional[name], installer[name])
        for name in shared
        if _release(optional[name]) != _release(installer[name])
    }
    unexpected = {name: pair for name, pair in drift.items() if name not in _HINT_ONLY}
    assert unexpected == {}, (
        "requirements.txt optional pins and installer-requirements.txt name "
        f"different builds (name: requirements, installer): {unexpected}"
    )


WORKFLOWS = ROOT.parent / ".github" / "workflows"
_RDKIT_PIN = re.compile(r"rdkit==([0-9][0-9A-Za-z.]*)")


def test_ci_workflow_rdkit_pins_match_the_installer():
    """Every literal rdkit pin in CI must name the shipped build.

    rdkit is optional in requirements.txt, so the workflow steps that
    exercise chemistry repeat the pin by hand. The Nightly heavy lane
    installs the installer file and the shards repeated rdkit==2026.9.1,
    so the two must agree with the installer's pin.
    """
    installer = pins(INSTALLER)
    expected = _release(installer["rdkit"])
    found: dict[str, list[str]] = {}
    for path in sorted(WORKFLOWS.glob("*.yml")):
        for version in _RDKIT_PIN.findall(path.read_text(encoding="utf-8")):
            found.setdefault(version, []).append(path.name)
    assert found, "no workflow carries a literal rdkit pin"
    drift = {v: files for v, files in found.items() if _release(v) != expected}
    assert drift == {}, (
        f"CI workflow rdkit pins differ from installer-requirements.txt "
        f"({installer['rdkit']}): {drift}"
    )


_API_STACK = ("fastapi", "uvicorn", "python-multipart")
_ANY_PIN = re.compile(r"(?<![\w.-])([A-Za-z][A-Za-z0-9_.-]*)==([0-9][0-9A-Za-z.]*)")


def test_ci_workflow_api_stack_pins_match_the_installer():
    """Every literal API-stack pin in CI must name the shipped build.

    Risk R-09: the API jobs pinned fastapi 0.168.1 / uvicorn 0.57.0 /
    python-multipart 0.0.34 while installer-requirements.txt pinned
    0.168.3 / 0.58.0 / 0.0.37, so CI tested a slightly different server
    stack than ships. Aligned in the part34 close-out (r766); this guard
    keeps every workflow literal equal to the installer pin.
    """
    installer = pins(INSTALLER)
    found: dict[str, dict[str, list[str]]] = {name: {} for name in _API_STACK}
    for path in sorted(WORKFLOWS.glob("*.yml")):
        for line in path.read_text(encoding="utf-8").splitlines():
            candidate = line.split("#", 1)[0]
            for name, version in _ANY_PIN.findall(candidate):
                key = _normalise(name)
                if key in found:
                    found[key].setdefault(version, []).append(path.name)
    missing = [name for name, versions in found.items() if not versions]
    assert missing == [], f"no CI workflow carries a literal pin for {missing}"
    drift: dict[str, tuple[dict[str, list[str]], str | None]] = {}
    for name, versions in found.items():
        bad = {
            version: files
            for version, files in versions.items()
            if _release(version) != _release(installer[name])
        }
        if bad:
            drift[name] = (bad, installer.get(name))
    assert drift == {}, (
        "CI workflow API-stack pins differ from installer-requirements.txt "
        f"(name: (ci versions, installer)): {drift}"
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
