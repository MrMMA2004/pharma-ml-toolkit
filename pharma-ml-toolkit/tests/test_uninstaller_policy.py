"""part25 Phase 10 — the uninstaller data policy's cross-pins.

The policy lives in docs/QA/UNINSTALLER_DATA_POLICY.md; the NSIS layer
in packaging/windows/nsis/uninstaller-hooks.nsh; the runner lane in
.github/workflows/uninstaller-matrix.yml. These tests pin the three to
EACH OTHER and to the resolving source code, so no side can drift
alone:

* the purge paths in the hook == the backend's own data homes
  (persistence.default_data_dir's APP_DIR_NAME; the studio workspace
  family's ~/.pharmaml);
* the tauri.conf.json actually wires the hook (and keeps the
  production targets nsis+msi with the currentUser install mode);
* the retired Inno Setup lane stays marked retired;
* the runner lane carries every leg the policy table promises;
* the policy document states the exact paths, the keep-default, the
  backup warning, the owned-only rule, the upgrade rule and the
  MSI/NSIS parity constraint.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

TOOLKIT = Path(__file__).resolve().parents[1]
HOOKS = TOOLKIT / "packaging" / "windows" / "nsis" / "uninstaller-hooks.nsh"
TAURI_CONF = TOOLKIT / "src-tauri" / "tauri.conf.json"
POLICY = TOOLKIT / "docs" / "QA" / "UNINSTALLER_DATA_POLICY.md"
WORKFLOW = TOOLKIT.parent / ".github" / "workflows" / "uninstaller-matrix.yml"
INNO_SCRIPT = TOOLKIT / "packaging" / "windows" / "installer.iss"
INNO_BUILDER = TOOLKIT / "packaging" / "windows" / "build_windows.ps1"

NSIS_LOCALAPPDATA_HOME = '"$LOCALAPPDATA\\PharmaML Studio"'
NSIS_PROFILE_HOME = '"$PROFILE\\.pharmaml"'


def test_hooks_file_exists_and_defines_the_two_macros() -> None:
    text = HOOKS.read_text(encoding="utf-8")
    assert "!macro NSIS_HOOK_PREUNINSTALL" in text
    assert "!macro NSIS_HOOK_POSTUNINSTALL" in text
    # the install-side hooks stay out of scope by design
    assert "!macro NSIS_HOOK_PREINSTALL" not in text
    assert "!macro NSIS_HOOK_POSTINSTALL" not in text


def test_purge_paths_match_the_backend_data_homes() -> None:
    """The NSIS purge targets must be the backend's own resolved homes."""
    from pharmaml.api.persistence import APP_DIR_NAME

    assert APP_DIR_NAME == "PharmaML Studio"
    text = HOOKS.read_text(encoding="utf-8")
    assert f'"$LOCALAPPDATA\\{APP_DIR_NAME}"' in text
    assert NSIS_PROFILE_HOME in text


def test_purge_paths_match_the_studio_workspace_home() -> None:
    """The ~/.pharmaml home is the studio workspace family's own."""
    from pharmaml.studio.workspace import workspace_path

    default = workspace_path()
    assert default == Path.home() / ".pharmaml" / "studio-workspace.json"
    # and the hook purges exactly that parent home
    assert NSIS_PROFILE_HOME in HOOKS.read_text(encoding="utf-8")


def test_tauri_conf_wires_the_hook_and_keeps_the_targets() -> None:
    conf = json.loads(TAURI_CONF.read_text(encoding="utf-8"))
    bundle = conf["bundle"]
    assert set(bundle["targets"]) == {"nsis", "msi"}
    windows = bundle["windows"]
    nsis = windows["nsis"]
    assert nsis["installMode"] == "currentUser"
    # the hook wiring: relative to src-tauri (the tauri CLI chdirs to
    # the tauri dir before bundling — build.rs set_current_dir)
    assert nsis["installerHooks"] == "../packaging/windows/nsis/uninstaller-hooks.nsh"
    assert (TOOLKIT / "src-tauri" / nsis["installerHooks"]).resolve() == HOOKS.resolve()


def test_inno_setup_lane_stays_retired() -> None:
    """The old reference must keep its retirement markers (r368)."""
    builder = INNO_BUILDER.read_text(encoding="utf-8")
    assert "RETIRED PACKAGING LANE" in builder
    iss = INNO_SCRIPT.read_text(encoding="utf-8", errors="replace")
    assert iss.strip(), "installer.iss stays archived, not deleted"


def test_policy_document_states_the_contract() -> None:
    text = POLICY.read_text(encoding="utf-8")
    # the exact paths
    assert "%LOCALAPPDATA%\\PharmaML Studio" in text
    assert "%USERPROFILE%\\.pharmaml" in text
    # the keep-default + the backup warning + the owned-only rule
    assert "Keep my data is the default" in text
    assert "backup warning" in text.lower()
    assert "Only PharmaML-owned paths" in text
    # the upgrade rule
    assert "never runs the uninstall section" in text
    # the MSI/NSIS parity constraint (the honest statement)
    assert "no installer hooks" in text
    assert "Not offered" in text


def test_runner_lane_carries_every_promised_leg() -> None:
    text = WORKFLOW.read_text(encoding="utf-8")
    for needle in (
        "/DELETEAPPDATA",  # the opt-in purge leg
        "locked",  # the locked-file leg
        "Uninstall",  # the uninstall legs
        "upgrade",  # the upgrade-preservation leg
        "msiexec",  # the MSI parity leg
        "Ünïcode",  # the Unicode profile leg
        "uninstaller-hooks.nsh",  # the hook rides the build
    ):
        assert needle in text, f"the uninstaller matrix lane lost its {needle!r} leg"


def test_validator_tool_is_green() -> None:
    """The structural gate runs green from the test suite too."""
    import subprocess
    import sys

    result = subprocess.run(
        [sys.executable, str(TOOLKIT / "tools" / "validate_uninstaller_hooks.py")],
        capture_output=True,
        check=False,
        text=True,
        timeout=60,
    )
    assert result.returncode == 0, result.stdout + result.stderr


def test_stock_template_facts_documented_in_the_hook_header() -> None:
    """The hook header records the verified template facts (the audit trail)."""
    text = HOOKS.read_text(encoding="utf-8")
    assert "tauri-v2.13.0" in text
    assert "uninstall-confirm.nsh" in text
    assert '"Delete the application data"' in text
    assert "/DELETEAPPDATA" in text


def test_hook_purge_never_touches_non_owned_paths() -> None:
    """Every RmDir in the hook is on the owned allow-list (defense in
    depth on top of tools/validate_uninstaller_hooks.py)."""
    text = HOOKS.read_text(encoding="utf-8")
    code = "\n".join(
        line.split(";", 1)[0] if not line.lstrip().startswith(";") else ""
        for line in text.splitlines()
    )
    targets = re.findall(r"^\s*RmDir\s+/r\s+(\"[^\"]+\")", code, re.MULTILINE)
    assert set(targets) == {NSIS_LOCALAPPDATA_HOME, NSIS_PROFILE_HOME}
