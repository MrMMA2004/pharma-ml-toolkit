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
    # The tag-only publish job downloads the build artifact into
    # release/windows before attaching files; it is intentionally not
    # the absolute workspace path used by the build job upload above.
    assert "files: release/windows/*" in src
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
        "7d. Parse the installed GUI acceptance",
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
        "20b. Code-sign the installers (when the certificate is provided)",
        "20c. Record the signing status",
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


def test_windows_release_parses_the_installed_acceptance_scripts() -> None:
    workflow = _read(WORKFLOWS / "windows-release.yml")
    step = workflow.split(
        'name: "7d. Parse the installed GUI acceptance and process-restart scripts"',
        1,
    )[1].split('name: "8. Frontend type check', 1)[0]
    for token in (
        "node --check frontend/scripts/installed-studio-acceptance.mjs",
        "[System.Management.Automation.Language.Parser]::ParseFile",
        "frontend/scripts/restart-installed-studio-host.ps1",
        "Installed host restart helper has a PowerShell syntax error",
    ):
        assert token in step, (
            f"the Windows build must parse both acceptance scripts before tests: {token}"
        )


def test_no_workflow_pins_a_nonexistent_rust_toolchain() -> None:
    """r781: the 1.120.0 corruption class — guarded, not just repaired.

    The dependabot ``rust-toolchain`` bump re-landed the nonexistent
    1.120.0 pin THREE times (the r676 original, the r718 re-landing, the
    r777-r780 absorption) — each time the runner 404'd the toolchain
    download and the release lane died at step 6. The comments did not
    hold; this guard must: no workflow may pin ``dtolnay/rust-toolchain``
    to a known-nonexistent version, and the Windows release lane's
    ``uses:`` pin must stay in lockstep with its own ``RUST_TOOLCHAIN``
    env (the tauri 2.13 MSRV the workflow documents).
    """
    import re

    known_nonexistent = {"1.120.0"}
    pin_re = re.compile(r"dtolnay/rust-toolchain@([0-9][0-9A-Za-z.\-]*)")
    for wf in sorted(WORKFLOWS.glob("*.yml")):
        src = _read(wf)
        for version in pin_re.findall(src):
            assert version not in known_nonexistent, (
                f"{wf.name} pins dtolnay/rust-toolchain@{version} — a "
                "NONEXISTENT rust version (the runner 404s the toolchain "
                "download; the r394 pin @1.92.0 is tauri 2.13's MSRV)"
            )
    release_src = _read(WORKFLOWS / "windows-release.yml")
    env_match = re.search(r'RUST_TOOLCHAIN:\s*"?([0-9.]+)"?', release_src)
    assert env_match is not None, "the release lane must define RUST_TOOLCHAIN"
    pin_match = pin_re.search(release_src)
    assert pin_match is not None, "the release lane must pin the rust toolchain"
    assert pin_match.group(1) == env_match.group(1), (
        "the release lane's rust-toolchain @pin drifted from its own "
        f"RUST_TOOLCHAIN env ({pin_match.group(1)} != {env_match.group(1)})"
    )


def test_the_release_lane_carries_the_honest_signing_lane() -> None:
    """r776: the code-signing lane — optional, explicit, never silent.

    The Windows release workflow signs the installers only when the
    certificate secret is provided, records the verdict either way in
    ``signing-status.json``, merges it into the release manifest, and
    orders the signing BEFORE the checksum walk so the sums cover the
    signed bytes; the Install Smoke reports the signature status
    honestly (Valid and NotSigned both pass; anything else fails).
    """
    src = _read(WORKFLOWS / "windows-release.yml")
    # the gating secret + its explicit skip
    assert "secrets.WINDOWS_SIGNING_CERT_B64" in src
    assert "SIGNING SKIPPED" in src, (
        "the unsigned path must be an EXPLICIT skip with the reason, "
        "never a silent one"
    )
    # SHA-256 file digest + RFC-3161 timestamp + verification
    assert "/fd SHA256" in src and "/tr $timestamp" in src
    assert "verify /pa" in src, "a signed artifact is verified before it ships"
    # the status artifact + the manifest merge
    assert "signing-status.json" in src
    assert "signing = (" in src, "RELEASE_MANIFEST.json carries the verdict"
    # ordering: sign BEFORE the sums walk (the checksums cover signed bytes)
    assert src.index("20b. Code-sign") < src.index("22. Generate SHA256SUMS.txt")
    # the cert-without-password class fails the build rather than guessing
    assert "WINDOWS_SIGNING_CERT_B64 is set but WINDOWS_SIGNING_PASSWORD is missing" in src
    # the honest closing note reports the signing state either way
    assert "SIGNING: the installers are UNSIGNED" in src
    assert "Authenticode-signed" in src

    smoke = _read(WORKFLOWS / "windows-install-smoke.yml")
    assert "Get-AuthenticodeSignature" in smoke
    assert "NotSigned" in smoke and "Valid" in smoke, (
        "the smoke lane records both honest signature states"
    )


def test_windows_install_smoke_waits_for_successful_release_asset_promotion() -> None:
    """Do not race the Windows release publisher when the large assets attach.

    The release-created event can precede EXE/MSI promotion. The automatic
    clean-runner smoke must therefore consume the completed tag-push Windows
    Release workflow, while retaining manual dispatch for recovery/testing.
    """
    smoke = _read(WORKFLOWS / "windows-install-smoke.yml")
    triggers = smoke.split("permissions:", 1)[0]
    assert 'workflows: ["Windows Release"]' in triggers
    assert "workflow_run:" in triggers
    assert "types: [completed]" in triggers
    assert "  workflow_dispatch:" in triggers
    assert "  release:" not in triggers

    job = smoke.split("  install-smoke:", 1)[1].split("    steps:", 1)[0]
    for token in (
        "github.event.workflow_run.conclusion == 'success'",
        "github.event.workflow_run.event == 'push'",
        "startsWith(github.event.workflow_run.head_branch, 'v')",
    ):
        assert token in job, f"automatic install smoke must gate on {token!r}"

    resolve = smoke.split(
        'name: "0. Resolve the smoke targets',
        1,
    )[1].split('name: "1. Checkout the release tag', 1)[0]
    assert "github.event.workflow_run.head_branch" in resolve
    for token in (
        "--jq '.[] | select(.draft == false and .prerelease == false) | .tag_name'",
        "could not list published releases",
        "[Array]::IndexOf($tags, $tag)",
        "$tags[$idx + 1]",
    ):
        assert token in resolve, f"upgrade target resolution must include {token!r}"
    assert "$tags.IndexOf(" not in resolve

    download = smoke.split(
        'name: "2. Download the published release assets"',
        1,
    )[1].split('name: "3. Verify SHA256SUMS.txt', 1)[0]
    for token in (
        'releases/tags/$tag',
        "$assetNames -notcontains $_",
        "Start-Sleep -Seconds 15",
        "$attempt -le 12",
        "gh release download $tag",
        "release $tag is still missing required installer assets",
    ):
        assert token in download, (
            "install smoke must wait for promoted assets before downloading: "
            f"{token!r}"
        )
    assert download.index("releases/tags/$tag") < download.index(
        "gh release download $tag"
    ), "asset inventory must be checked before downloading multi-gigabyte installers"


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
    for token in (
        "chromium.connectOverCDP",
        "WORKSPACES",
        "installedDatasetDemoImport",
        "installedVisualizationAndDownloadSurfaces",
        "installedRdkitDescriptors",
        "descriptorMolecularWeightReference",
        "runOdeSmoke",
        "installedPkpdOdeSimulation",
        "pkpdOdeReference",
        "analytical_reference_checks",
        "referenceC2",
        "/api/v1/pkpd/ode",
        "rdkit_all",
        "source: \"installed /api/v1/jobs/{job_id}/result response\"",
        "invalidSmilesReportedForDescriptors",
        "installedMorganFingerprints",
        "fingerprintDimensions",
        "runInstalledNestedValidationRecovery",
        "installedNestedValidationRecovery",
        "restartInstalledStudioHost",
        "restart-installed-studio-host.ps1",
        "application_process_restarted: true",
        "host_process_before_restart",
        "host_process_after_restart",
        "backend_sidecar_stopped_before_restart",
        "webview2_cdp_reconnected",
        "hostPidFile",
        "Cancel after current fold",
        "Resume from last checkpoint",
        "Saved nested-CV runs",
        'option[value="${runId}"]',
        "state_after_cancel",
        "checkpoint_folds_before_resume",
        "state_after_resume",
        "runInstalledExperimentProvenanceSmoke",
        "installedExperimentProvenance",
        "Runtime environment card",
        "Create declared manifest",
        "Save manifest JSON",
        "Compare records",
        "matching records do not prove reproducibility",
        "pharmaml-installed-provenance-manifest.json",
        "nativeSaveDialogInvoked",
        "nativeArtifactSave",
        "startNativeSaveDialogAutomation",
        "windows-native-save-dialog.ps1",
        "table → dataset",
        "registered dataset ",
        "soakScientificRuns",
        "cpuSampleCount",
        "Get-Counter",
        "46.069",
        "2 × 2048 matrix",
        "windowsProcessSnapshot",
        "webview2-runtime",
        "resourceSamples",
        "systemResourceSummary",
        "soakCompleted",
    ):
        assert token in source, f"installed GUI acceptance runner is missing {token!r}"
    assert "name: /Fit\\/Simulate/i" in source
    assert "name: /^Fit\\/Simulate$/i" not in source
    assert "playwright.fullstack.config" not in source, (
        "the installed GUI acceptance runner must not silently fall back to Vite"
    )
    restart_helper = FRONTEND / "scripts" / "restart-installed-studio-host.ps1"
    assert restart_helper.is_file(), "installed host restart helper is missing"
    restart_source = _read(restart_helper)
    for token in (
        "CloseMainWindow()",
        "WaitForExit(",
        "pharmaml-backend",
        "Test-TcpListener",
        "Test-WebViewEndpoint",
        "Start-Process -FilePath $exePath",
        "new_host_pid",
        "persistent_data_directory_reused",
        "PHARMAML_STUDIO_DATA",
        "WEBVIEW2_USER_DATA_FOLDER",
        "persistent_data_directory",
        "webview2_user_data_directory_reused",
        "HostPidFile",
        "webview2_cdp_ready",
    ):
        assert token in restart_source, (
            f"installed host restart helper is missing {token!r}"
        )

    native_save = FRONTEND / "scripts" / "windows-native-save-dialog.ps1"
    assert native_save.is_file(), "native Windows save-dialog automation is missing"
    native_source = _read(native_save)
    for token in (
        "UIAutomationClient",
        "AutomationElement",
        "ValuePattern",
        "GetCurrentPattern",
        "[System.Windows.Automation.PropertyCondition]::new",
        # Windows 11 may not expose File name as a UIA Edit; the helper
        # must use the dialog access key and explicitly reject SearchEditBox.
        'SendWait("%n")',
        "SearchEditBox",
        # The installed host invokes powershell.exe / Windows PowerShell 5.1.
        # Use .NET Framework crypto APIs, not pwsh-only or FileHash-module APIs.
        "[System.Security.Cryptography.SHA256]::Create()",
        "[System.BitConverter]::ToString($hashBytes)",
        "[System.IO.File]::OpenRead($target)",
        "sha256.Dispose()",
        "stream.Dispose()",
    ):
        assert token in native_source, f"native save-dialog automation is missing {token!r}"
    assert "InvokePattern" not in native_source, (
        "the helper must not depend on an InvokePattern absent from the native common dialog"
    )
    assert "Get-FileHash" not in native_source, (
        "the installed helper must not depend on the optional FileHash module"
    )

    workspaces_source = _read(FRONTEND / "src" / "app" / "workspaces.ts")
    workspace_labels = re.findall(
        r'^\s*label:\s*"([^"]+)"',
        workspaces_source,
        flags=re.MULTILINE,
    )
    runner_workspaces = re.search(
        r"const WORKSPACES = \[(.*?)\];",
        source,
        flags=re.DOTALL,
    )
    assert runner_workspaces is not None, "installed GUI runner has no workspace inventory"
    runner_labels = re.findall(r'"([^"]+)"', runner_workspaces.group(1))
    assert runner_labels == workspace_labels, (
        "installed GUI navigation inventory must match the shipped workspace registry"
    )


@pytest.mark.checkout_only
def test_windows_release_pr_gate_runs_the_installed_webview2_acceptance_suite() -> None:
    """The MSI PR gate must exercise the actual installed WebView2 host.

    The process-only launch smoke is not enough: the installed bundle must
    navigate the shipped workspace registry, load a demo Dataset, exercise
    the scientific calculation and native save paths, and emit evidence
    before the candidate is uninstalled.
    """
    src = _read(WORKFLOWS / "windows-release.yml")
    step = src.split(
        'name: "23e. Launch the installed host and run the installed WebView2 acceptance suite"',
        1,
    )[1].split('name: "23f. Uninstall candidate MSI and verify removal"', 1)[0]

    for token in (
        "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
        "WEBVIEW2_USER_DATA_FOLDER",
        "PHARMAML_STUDIO_DATA",
        "node frontend/scripts/installed-studio-acceptance.mjs",
        "--soak-minutes 0",
        "--sample-interval-seconds 5",
        "--report $acceptanceReport",
        "--host-exe $env:CANDIDATE_HOST_EXE",
        "--host-cwd $env:CANDIDATE_INSTALL_ROOT",
        "--host-pid-file $hostPidFile",
        "Get-Content $hostPidFile -Raw | ConvertFrom-Json",
        "Final cleanup will close restarted installed host PID",
        "gracefulHostClose",
        "hostWasAliveBeforeClose",
        "remainingSidecarsBeforeCleanup",
        "if ($acceptanceExit -ne 0)",
        "if (-not $gracefulClose)",
        "if ($orphanCount -ne 0)",
    ):
        assert token in step, (
            f"the installed WebView2 acceptance lane is missing {token!r}"
        )

    evidence = src.split(
        'name: "23g. Upload candidate Windows installation evidence"',
        1,
    )[1].split("retention-days:", 1)[0]
    assert "pharmaml-candidate-installed-acceptance.json" in evidence
    assert "pharmaml-installed-smoke-export.csv" in evidence
    assert "pharmaml-installed-provenance-manifest.json" in evidence
    assert "pharmaml-candidate-host-after-restart.json" in evidence

@pytest.mark.checkout_only
def test_root_workflow_files_have_no_unresolved_merge_conflict_markers() -> None:
    """Keep broken conflict syntax out of the Actions workflow registry."""
    marker_prefixes = ("<<<<<<<", "=======", ">>>>>>>")
    workflow_files = sorted(WORKFLOWS.glob("*.yml")) + sorted(WORKFLOWS.glob("*.yaml"))
    assert workflow_files, "the repository-root GitHub Actions workflow directory is missing"

    unresolved = []
    for workflow in workflow_files:
        for line_number, line in enumerate(_read(workflow).splitlines(), start=1):
            if line.lstrip().startswith(marker_prefixes):
                unresolved.append(f"{workflow.relative_to(REPO_ROOT)}:{line_number}: {line.strip()}")

    assert not unresolved, "unresolved merge-conflict markers in GitHub Actions workflows:\\n" + "\\n".join(unresolved)

@pytest.mark.checkout_only
def test_installed_resource_route_handle_profiles_are_captured() -> None:
    """The Windows soak must collect the API profile, not only count requests."""
    source = _read(
        FRONTEND / "scripts" / "installed-studio-acceptance.mjs"
    )
    for token in (
        'url.includes("/api/v1/system/resources")',
        "report.systemApiRequests.resources += 1",
        'url.includes("/api/v1/system/compute-scheduler")',
        "report.systemApiRequests.computeScheduler += 1",
        "payload.resource_profile",
        "report.resourceHandleProfileSamples.push",
        "resourceHandleProfileErrors",
        "resourceHandleProfileComplete",
    ):
        assert token in source, (
            f"installed resource handle profiling is missing {token!r}"
        )

