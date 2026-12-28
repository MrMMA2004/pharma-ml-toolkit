"""part11_2's Windows release pipeline — the deliverable drift guards.

The addendum's §13 required deliverables exist as REAL files, and
these guards keep them honest (a rename/move/regression anywhere in
the pipeline turns this suite red before the claim drifts):

* ``.github/workflows/windows-release.yml`` — the Windows GitHub
  Actions release workflow exists at the REPOSITORY root (round 293:
  the ONLY path GitHub Actions registers — the live repo's checkout
  nests the toolkit under ``pharma-ml-toolkit/``, so a workflow filed
  inside the subtree is invisible to Actions; verified against the
  live repo's ``/actions/workflows`` API, which listed no such
  workflow before the move), runs on a Windows runner, walks the
  documented 25-step order, pins action versions, carries
  least-privilege permissions, executes its ``run:`` steps from the
  toolkit subtree (the ``defaults: run: working-directory`` rule) with
  every workspace-root-relative ``uses:`` path explicitly prefixed,
  and never treats a build as a clean-machine verification (§12's
  honest labels);
* ``src-tauri/`` — the Tauri 2 host skeleton: the conf (offline
  WebView2 installer mode, NSIS + MSI targets, the loopback CSP),
  the least-privilege capability, and the Rust modules (the sidecar
  supervisor implementing the TESTED PHARMAML-READY handshake
  contract, the security boundary, the single IPC command);
* ``packaging/windows/pharmaml_backend.spec`` — the backend-sidecar
  PyInstaller spec: the backend entry (NOT the legacy studio.py GUI
  entry) and the Qt excludes (part11_2 §5: no PySide6 in the
  sidecar);
* ``packaging/windows/backend_entry.py`` + ``verify_sidecar.py`` —
  the sidecar entry + its live verification driver;
* the version carriers stay in lockstep (VERSION ==
  tauri.conf.json.version == frontend package.json.version) — the
  workflow's step 2 enforces this at build time; the guard enforces
  it between builds too.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent


def _repo_root() -> Path:
    """The git repository root holding ``.git`` (round 293).

    The live checkout nests the toolkit at ``<repo>/pharma-ml-toolkit``
    so the repository root is an ancestor — not the toolkit itself.
    Walk up until ``.git`` appears; the standalone archive (no Git
    metadata) is guarded by the ``checkout_only`` markers below.
    """
    for candidate in (ROOT, *ROOT.parents):
        if (candidate / ".git").exists():
            return candidate
    return ROOT


REPO_ROOT = _repo_root()
WORKFLOWS = REPO_ROOT / ".github" / "workflows"
SRC_TAURI = ROOT / "src-tauri"
PACKAGING = ROOT / "packaging" / "windows"
FRONTEND = ROOT / "frontend"


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


@pytest.mark.checkout_only
def test_windows_release_workflow_exists_and_is_windows_only() -> None:
    workflow = WORKFLOWS / "windows-release.yml"
    assert workflow.is_file(), (
        "part11_2 §3's named deliverable is missing at the REPOSITORY "
        "root: .github/workflows/windows-release.yml — GitHub Actions "
        "registers ONLY root-level workflow files, so a copy filed "
        "inside pharma-ml-toolkit/.github/ is invisible to the runner "
        "(the round-293 registration fix)"
    )
    src = _read(workflow)
    assert "runs-on: windows-2022" in src, (
        "the release workflow must run on a supported Windows x64 runner "
        "(part11_2 §3)"
    )
    # manual dispatch + tag builds (the two honest triggers)
    assert "workflow_dispatch:" in src and 'tags:' in src


@pytest.mark.checkout_only
def test_windows_release_workflow_is_registered_for_the_repo_topology() -> None:
    """The round-293 registration fix: the workflow must execute its
    ``run:`` steps from the toolkit subtree and prefix every
    workspace-root-relative ``uses:`` path — the repository checkout
    nests the toolkit under ``pharma-ml-toolkit/``, so the authored
    toolkit-relative paths (``VERSION``, ``frontend/``, ``src-tauri/``,
    ``packaging/windows/``) only resolve from inside the subtree."""
    src = _read(WORKFLOWS / "windows-release.yml")
    # the job-level working-directory keeps every run: step's authored
    # toolkit-relative paths correct
    assert "working-directory: pharma-ml-toolkit" in src, (
        "the run: steps execute from the toolkit subtree — without the "
        "defaults block every VERSION/frontend/src-tauri reference "
        "resolves against the repository root and the build dies"
    )
    # uses: steps ignore that default — their path inputs must carry
    # the explicit prefix
    assert "cache-dependency-path: pharma-ml-toolkit/frontend/package-lock.json" in src, (
        "setup-node resolves its cache path against the workspace root "
        "— the frontend lockfile lives under the toolkit subtree"
    )
    assert "workspaces: pharma-ml-toolkit/src-tauri -> target" in src, (
        "rust-cache resolves its workspaces against the workspace root"
    )
    # the upload/release paths ride the workspace-anchored env so both
    # the run: steps (working-directory) and the uses: steps
    # (workspace root) resolve the SAME directory
    assert "RELEASE_DIR: ${{ github.workspace }}/pharma-ml-toolkit/release/windows" in src
    assert "path: ${{ env.RELEASE_DIR }}" in src
    assert "files: ${{ env.RELEASE_DIR }}/*" in src
    # and no unprefixed leftover of the old relative form remains
    assert "path: release/windows/" not in src, (
        "upload-artifact resolves paths against the workspace root — the "
        "unprefixed form would upload nothing and fail with "
        "if-no-files-found: error"
    )


@pytest.mark.checkout_only
def test_windows_release_workflow_walks_the_documented_order() -> None:
    src = _read(WORKFLOWS / "windows-release.yml")
    # §4's numbered stages in FILE order (Node 4 precedes restore 3
    # by design: the setup-node cache config must exist before npm ci
    # can use it — annotated in the workflow itself)
    ordered = [
        "1. Checkout the exact source revision",
        "2. Validate the version across every carrier",
        "4. Set up Node.js",
        "3. Restore frontend dependencies",
        "5. Set up Python",
        "6. Set up the Rust toolchain",
        "7. Install the pinned backend stack",
        "8. Frontend type check",
        "9. Frontend contract tests",
        "10. Backend unit tests",
        "11. API + database tests",
        "12. Freeze the backend sidecar",
        "13. Verify the frozen sidecar",
        "14. Stage the sidecar into the Tauri resources",
        "15. Build the frontend",
        "16-19. Build the Tauri app",
        "20. Validate the installer artifacts",
        "21. Generate the release manifest",
        # r751 reorder: the SBOM (22b) precedes the sums walk (22) — the
        # merge-aware step 22 must find the fresh sbom already owned in
        # RELEASE_DIR, else it merges the OLD release's stale sbom digest
        # (the v1.2.305 r750-rebuild Install-Smoke SHA-mismatch class,
        # run 51591870392, fixed at source + the release sums repaired)
        "22b. Generate the backend SBOM (CycloneDX 1.6)",
        "22. Generate SHA256SUMS.txt",
        "23. Upload the release artifacts",
    ]
    positions = [src.find(step) for step in ordered]
    assert all(pos >= 0 for pos in positions), (
        f"a required stage name is missing: {ordered[positions.index(-1)] if -1 in positions else '?'}"
    )
    assert positions == sorted(positions), (
        "the workflow stages must appear in the documented §4 order"
    )
    # §4's hard rules
    assert "permissions:" in src and "contents: write" in src
    assert "persist-credentials: false" in src, (
        "least-privilege: the checkout must not persist its token"
    )
    for pinned in ("actions/checkout@v4", "actions/setup-node@v4",
                   "actions/setup-python@v5", "actions/upload-artifact@v4",
                   "dtolnay/rust-toolchain@", "Swatinem/rust-cache@v2",
                   "softprops/action-gh-release@v2"):
        assert pinned in src, f"the action version must be pinned: {pinned}"
    # §10/§12: the workflow never claims clean-machine verification
    assert "BLOCKED: clean-Windows-10/11 installation test" in src, (
        "the closing note must label the clean-machine stages BLOCKED — "
        "a runner build is not a clean-machine verification"
    )


def test_tauri_conf_ships_offline_webview2_and_the_loopback_csp() -> None:
    conf = json.loads(_read(SRC_TAURI / "tauri.conf.json"))
    assert conf["version"] == _read(ROOT / "VERSION").strip()
    assert conf["build"]["frontendDist"] == "../frontend/dist", (
        "the production frontend is the Vite-built static assets, no "
        "remote URL (part11 §4.1)"
    )
    assert conf["build"].get("devUrl"), "the dev server is dev-only config"
    bundle = conf["bundle"]
    assert bundle["targets"] == ["nsis", "msi"]
    # r753: installer metadata shown by Windows (Add/Remove Programs,
    # MSI properties, NSIS finish page) — schema-valid BundleConfig keys.
    assert bundle["publisher"] == "PharmaML contributors"
    assert bundle["copyright"] == "Copyright (c) 2026 PharmaML contributors"
    assert bundle["category"] == "Education"
    assert bundle["shortDescription"] and len(bundle["shortDescription"]) <= 120
    assert len(bundle["longDescription"]) > len(bundle["shortDescription"])
    assert bundle["homepage"] == (
        "https://github.com/MrMMA2004/pharma-ml-toolkit"
    )
    # §7: the offline WebView2 deployment — no online bootstrapper
    assert bundle["windows"]["webviewInstallMode"] == {
        "type": "offlineInstaller"
    }
    # §15: the CSP scopes connect-src to self + loopback only
    csp = conf["app"]["security"]["csp"]
    assert "connect-src" in csp and "http://127.0.0.1:*" in csp
    assert "ws://127.0.0.1:*" in csp
    assert "default-src 'self'" in csp
    assert "http://" not in csp.replace("http://127.0.0.1", "").replace(
        "http://ipc.localhost", ""
    ), "the CSP must not name any non-loopback http endpoint"


def test_tauri_capability_is_least_privilege() -> None:
    caps = json.loads(_read(SRC_TAURI / "capabilities" / "default.json"))
    assert caps["permissions"] == ["core:default"], (
        "the window's ONLY capability is the core set — no shell, no "
        "arbitrary fs, no dialog passthrough (part11 §9.3)"
    )


def test_the_rust_host_implements_the_tested_handshake_contract() -> None:
    manager = _read(SRC_TAURI / "src" / "backend_manager.rs")
    # the TESTED wire contract (tests/api/test_backend_service.py)
    assert 'PHARMAML-READY ' in manager and "port" in manager
    # §14.1: the token is NOT passed through argv — no arguments
    assert "NO arguments" in manager
    # §14.2: the bounded startup timeout + clear failure paths
    assert "STARTUP_TIMEOUT" in manager
    assert "TIMED OUT" in manager and "FAILED during startup" in manager
    # §14.3: graceful window then forced kill
    assert "GRACEFUL_WINDOW" in manager
    # r753: the host ASKS the sidecar to stop gracefully through its
    # token-guarded loopback shutdown endpoint before the bounded wait
    # (previously the sidecar was never told to stop and every close
    # burned the full window before a hard kill)
    assert "/api/v1/system/shutdown" in manager
    assert "fn request_graceful_shutdown(" in manager
    terminate = manager.split("pub fn terminate(", 1)[1]
    assert "request_graceful_shutdown(&handle.endpoint)" in terminate, (
        "terminate must request the graceful stop before the wait/kill ladder"
    )
    # the loopback-only assertion (§15) lives in security.rs
    security = _read(SRC_TAURI / "src" / "security.rs")
    assert "assert_loopback" in security and "127.0.0.1" in security
    # §9.1 + part22 §7.3 (D-12): the two protected IPC bridges — the
    # endpoint handoff + the user-initiated controlled restart
    commands = _read(SRC_TAURI / "src" / "commands.rs")
    assert "backend_endpoint" in commands
    assert "backend_restart" in commands
    assert "tauri::command" in commands
    # the entry wires the supervisor + both protected commands
    lib = _read(SRC_TAURI / "src" / "lib.rs")
    assert "spawn_backend" in lib and "backend_endpoint" in lib
    assert "backend_restart" in lib, (
        "the invoke handler must register the D-12 restart bridge"
    )
    # r753: the Windows GUI has no console — a startup failure must reach
    # the user as a native error dialog, never a silent exit
    assert "rfd::MessageDialog::new()" in lib
    assert "report_startup_failure" in lib and "start_backend" in lib
    main = _read(SRC_TAURI / "src" / "main.rs")
    assert "pharmaml_studio_lib::run()" in main
    # the lib name matches Cargo.toml (main.rs must link)
    cargo = _read(SRC_TAURI / "Cargo.toml")
    assert 'name = "pharmaml_studio_lib"' in cargo


def test_the_backend_sidecar_spec_excludes_the_qt_stack() -> None:
    spec = _read(PACKAGING / "pharmaml_backend.spec")
    # part11_2 §5: the sidecar entry is the BACKEND, not the GUI
    assert "backend_entry.py" in spec
    assert 'TOOLKIT / "studio.py"' not in spec
    # the Qt stack never rides the sidecar
    for banned in ("PySide6", "pyqtgraph", "qt_material", "qdarkstyle"):
        assert f'"{banned}"' in spec.split("excludes = [", 1)[1], (
            f"the sidecar spec must exclude {banned}"
        )
    # ...while the scientific stack stays (§5: preserve Qt-independent
    # scientific dependencies — matplotlib's non-Qt export backends)
    assert "matplotlib.backends.backend_agg" in spec
    assert "backend_qtagg" not in spec.split("hiddenimports", 1)[1].split("datas", 1)[0]
    # the sidecar is a CONSOLE subprocess (stdout carries the handshake)
    assert "console=True" in spec


def test_the_backend_sidecar_spec_collects_every_pharmaml_submodule() -> None:
    """part35 from-scratch backend-presence audit: the sidecar spec must
    collect every pharmaml submodule so lazy/dynamically-loaded backend
    code is present in the installable Windows GUI."""
    spec = _read(PACKAGING / "pharmaml_backend.spec")
    assert 'collect_submodules("pharmaml")' in spec, (
        "the sidecar spec must collect all pharmaml submodules"
    )
    hidden = spec.split("hiddenimports = [", 1)[1].split("]", 1)[0]
    assert "_pharmaml_submodules" in hidden, (
        "the collected pharmaml submodules must ride hiddenimports"
    )


def test_the_sidecar_entry_and_verifier_exist() -> None:
    entry = _read(PACKAGING / "backend_entry.py")
    assert "freeze_support" in entry, (
        "the Windows spawn context needs freeze_support first (part9 §13)"
    )
    assert "from pharmaml.api.server import main" in entry
    verifier = _read(PACKAGING / "verify_sidecar.py")
    assert "PHARMAML-READY " in verifier
    assert "/api/v1/health" in verifier
    assert "SIDECAR-VERIFIED" in verifier
    # §4: never print the session token in build logs
    assert "redacted" in verifier


def test_the_version_carriers_stay_in_lockstep() -> None:
    version = _read(ROOT / "VERSION").strip()
    package = json.loads(_read(FRONTEND / "package.json"))
    assert package["version"] == version, (
        "frontend/package.json drifted from VERSION — the workflow's "
        "step 2 will refuse to build; re-align the carriers"
    )
    conf = json.loads(_read(SRC_TAURI / "tauri.conf.json"))
    assert conf["version"] == version
    # (r301: the EIGHTH carrier — the Windows version resource. The
    # first v1.2.231 tag build (run 44681637758) died at the runner's
    # step-20 packaging validation because round 300's seven-carrier
    # bump missed packaging/windows/version_info.txt (the quadruple
    # stayed 1.2.230 while VERSION went 1.2.231). The guard now enforces
    # it between builds too — same parsing semantics as the runner's
    # --static gate (space-stripped tuple needles) plus the two string
    # fields the EXE properties dialog paints.
    vi = _read(PACKAGING / "version_info.txt")
    vi_flat = vi.replace(" ", "")
    quad = "(" + version.replace(".", ",") + ",0)"
    assert f"filevers={quad}" in vi_flat, (
        "version_info.txt filevers drifted from VERSION — the runner's "
        "packaging validation --static gate fails the release on "
        "exactly this (run 44681637758, step 20); bump the quadruple "
        "in lockstep with the seven carriers"
    )
    assert f"prodvers={quad}" in vi_flat, (
        "version_info.txt prodvers drifted from VERSION — the runner's "
        "packaging validation --static gate fails the release on "
        "exactly this; bump the quadruple in lockstep"
    )
    assert f"'FileVersion','{version}.0'" in vi_flat, (
        "version_info.txt FileVersion string drifted from VERSION — "
        "the EXE properties dialog paints it; keep it in lockstep"
    )
    assert f"'ProductVersion','{version}'" in vi_flat, (
        "version_info.txt ProductVersion string drifted from VERSION — "
        "the EXE properties dialog paints it; keep it in lockstep"
    )


@pytest.mark.checkout_only
def test_pr_ci_freezes_and_stages_the_real_windows_sidecar() -> None:
    """A Tauri compile must carry the actual frozen backend, never an empty placeholder.

    The PR CI lane independently proves that PyInstaller builds the
    production FastAPI sidecar, its runtime handshake succeeds, every
    declared frozen feature/asset is present, and that exact tree is
    staged into Tauri's configured resource directory before cargo build.
    """
    src = _read(WORKFLOWS / "ci.yml")
    marker = "  studio-tauri-windows:\n"
    assert marker in src, "the Windows Tauri PR gate is missing"
    job = src.split(marker, 1)[1]
    # The next top-level job begins with exactly two leading spaces.
    import re

    match = re.search(r"(?m)^  [a-z0-9_-]+:\s*$", job)
    if match is not None:
        job = job[: match.start()]

    required = (
        "runs-on: windows-2022",
        "packaging/windows/installer-requirements.txt",
        "WMI/pywin32",
        "python -m PyInstaller packaging/windows/pharmaml_backend.spec",
        "build/windows-backend/pharmaml-backend",
        "packaging/windows/verify_sidecar.py",
        "packaging/windows/frozen_feature_probe.py --dist",
        "src-tauri/resources/backend/pharmaml-backend",
        "Copy-Item -Recurse -Force",
        "cargo tauri build --target x86_64-pc-windows-msvc --bundles msi",
    )
    for token in required:
        assert token in job, (
            "the PR's Windows Tauri job must build and verify the actual "
            f"sidecar before compiling the host; missing: {token}"
        )
    assert "Stage the Tauri resources placeholder" not in job, (
        "an empty resource placeholder is not evidence that the installable "
        "GUI contains the backend"
    )


@pytest.mark.checkout_only
def test_windows_ci_probes_every_backend_module_in_frozen_and_staged_sidecar() -> None:
    """The 26-family matrix must be complemented by the complete module inventory."""
    src = _read(WORKFLOWS / "ci.yml")
    marker = "  studio-tauri-windows:\n"
    assert marker in src, "the Windows Tauri CI job is missing"
    job = src.split(marker, 1)[1]
    import re

    match = re.search(r"(?m)^  [a-z0-9_-]+:\s*$", job)
    if match is not None:
        job = job[: match.start()]

    required = (
        "tools/backend_gui_installability_audit.py --source --report build/backend-gui-installability/source-windows.json",
        "tools/backend_gui_installability_audit.py --dist build/windows-backend/pharmaml-backend --report build/backend-gui-installability/frozen.json",
        "tools/backend_gui_installability_audit.py --dist $destination --report build/backend-gui-installability/tauri-staged.json",
        "name: Upload full backend module and resource audit evidence",
        "backend-gui-installability-${{ github.sha }}",
    )
    for token in required:
        assert token in job, (
            "the Windows Tauri job must audit every backend source module and package "
            f"resource in the frozen and staged sidecars; missing: {token}"
        )


@pytest.mark.checkout_only
def test_installed_acceptance_runner_tolerates_numbered_stage_navigation():
    runner = _read(FRONTEND / "scripts" / "installed-studio-acceptance.mjs")
    assert 'name: /Descriptor \/ Fingerprint Generation/i' in runner
    assert 'name: /^Descriptor \/ Fingerprint Generation$/i' not in runner


def test_installed_acceptance_runs_all_six_imported_dataset_statplots():
    runner = _read(FRONTEND / "scripts" / "installed-studio-acceptance.mjs")
    for token in (
        "runImportedStatPlotsSmoke",
        "qsar_regression.csv",
        "Imported dataset for StatPlots",
        "StatPlots values column",
        "StatPlots x column",
        "StatPlots y column",
        "Load aligned columns",
        "installedImportedDatasetStatPlots",
    ):
        assert token in runner
    assert 'new RegExp("^" + kind + " stats — [0-9]+ points$")' in runner
    assert "if (index > 0)" in runner
    for kind in ("box", "histogram", "ecdf", "regression", "pairgrid", "clustermap"):
        assert f'"{kind}"' in runner

def test_statplots_acceptance_returns_to_overview_before_loading_demo():
    runner = _read(FRONTEND / "scripts" / "installed-studio-acceptance.mjs")
    helper = runner.split("async function runImportedStatPlotsSmoke", 1)[1].split(
        "function startNativeSaveDialogAutomation", 1
    )[0]
    assert 'name: /^Overview$/i' in helper
    assert "DemoDataSection is mounted in WorkflowShell's Overview extra" in helper


def test_pkpd_ode_acceptance_uses_unanchored_numbered_stage_locator():
    runner = _read(FRONTEND / "scripts" / "installed-studio-acceptance.mjs")
    assert "name: /Fit" in runner
    assert "Simulate/i" in runner
    assert "name: /^Fit" not in runner

def test_pr_ci_runs_the_installed_webview2_gui_and_resource_soak() -> None:
    """The MSI gate must automate the installed WebView2 host, not Vite."""
    workflow = _read(WORKFLOWS / "ci.yml")
    marker = "  studio-tauri-windows:\n"
    assert marker in workflow
    job = workflow.split(marker, 1)[1]
    import re

    match = re.search(r"(?m)^  [a-z0-9_-]+:\s*$", job)
    if match is not None:
        job = job[: match.start()]

    for token in (
        "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
        "WEBVIEW2_USER_DATA_FOLDER",
        "PHARMAML_STUDIO_DATA",
        "node frontend/scripts/installed-studio-acceptance.mjs",
        "--soak-minutes 45",
        "--sample-interval-seconds 10",
        "logs/installed-studio-acceptance.json",
        "Installed MSI + WebView2 GUI + 45-minute resource soak: PASS",
    ):
        assert token in job, f"installed WebView2 acceptance gate is missing {token!r}"

    runner = FRONTEND / "scripts" / "installed-studio-acceptance.mjs"
    assert runner.is_file(), "the installed WebView2 acceptance runner is missing"
    source = _read(runner)
    assert "name: /Fit\\/Simulate/i" in source
    assert "name: /^Fit\\/Simulate$/i" not in source

    for token in (
        "chromium.connectOverCDP",
        "WORKSPACES",
        "installedDatasetDemoImport",
        "installedVisualizationAndDownloadSurfaces",
        "installedPkpdOdeSimulation",
        "pkpdOdeReference",
        "runOdeSmoke",
        "the ODE model source",
        "the ODE dosing event list",
        "Simulate ODE",
        "NCA over C2",
        "soakOdeRuns",
        "installedRdkitDescriptors",
        "descriptorMolecularWeightReference",
        "invalidSmilesReportedForDescriptors",
        "installedMorganFingerprints",
        "fingerprintDimensions",
        "nativeSaveDialogInvoked",
        "nativeArtifactSave",
        "startNativeSaveDialogAutomation",
        "windows-native-save-dialog.ps1",
        "46.0700",
        "2 × 2048 matrix",
        "windowsProcessSnapshot",
        "webview2-runtime",
        "resourceSamples",
        "systemResourceSummary",
        "soakCompleted",
    ):
        assert token in source, f"installed GUI acceptance runner is missing {token!r}"
    assert "playwright.fullstack.config" not in source, (
        "the installed GUI acceptance runner must not silently fall back to Vite"
    )
    native_save = FRONTEND / "scripts" / "windows-native-save-dialog.ps1"
    assert native_save.is_file(), "native Windows save-dialog automation is missing"
    native_source = _read(native_save)
    for token in (
        "UIAutomationClient",
        "AutomationElement",
        "ValuePattern",
        "InvokePattern",
        "Get-FileHash",
    ):
        assert token in native_source, f"native save-dialog automation is missing {token!r}"

