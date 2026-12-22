"""part33 Phase 1.5 — the frozen-backend feature-matrix probe runner.

The deterministic two-surface gate over
``packaging/windows/frozen_backend_feature_matrix.json``:

* **``--source``** (the Linux CI / ten-chunk lane): every ``required``
  row matching the current platform is probed in a FRESH interpreter
  with the repo's ``src`` on ``sys.path`` — the import probe executes
  exactly as declared, and every declared data/native asset resolves
  through the installed packages (``importlib.resources``). This is
  the source-level mirror the ``tests/test_frozen_feature_matrix.py``
  guard runs on every push.

* **``--dist <onedir>``** (the Windows release gate, step 13b): the
  REAL frozen ``pharmaml-backend.exe`` is launched with
  ``--feature-probe <matrix>`` (backend_entry.py's own mode) so every
  import probe executes inside the frozen runtime — the honest
  MD-01-class check (source green means nothing; the onedir tree is
  what the installed GUI rides). The runner then structurally verifies
  every declared asset exists under the dist's ``_internal`` tree.

Exit code 0 = every required feature imports and every declared asset
is present; nonzero = a loud, itemized failure (the release must not
ship a sidecar that 422s on a declared feature).

Usage::

    python packaging/windows/frozen_feature_probe.py --source
    python packaging/windows/frozen_feature_probe.py --dist <path-to-onedir>

Never prints secrets: the matrix is static repository content (the
PAT never rides this lane) and the probes import declared scientific
packages only.
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

TOOLKIT = Path(__file__).resolve().parents[2]
MATRIX = Path(__file__).resolve().parent / "frozen_backend_feature_matrix.json"


def load_matrix() -> dict:
    try:
        return json.loads(MATRIX.read_text(encoding="utf-8"))
    except Exception as exc:  # a malformed matrix IS the failure
        print(f"FAIL: the feature matrix does not parse ({type(exc).__name__}: {exc})")
        raise SystemExit(2) from exc


def _platform_matches(row: dict) -> bool:
    platforms = row.get("platforms", ["all"])
    if "all" in platforms:
        return True
    return sys.platform in platforms


def probe_source() -> int:
    """The source-level mirror: fresh-interpreter import probes + the
    declared assets resolved through the installed packages."""
    matrix = load_matrix()
    failures: list[str] = []
    env_note = f"python {sys.version_info.major}.{sys.version_info.minor} on {sys.platform}"
    print(f"== frozen feature matrix -- source lane ({env_note}) ==")
    for row in matrix["features"]:
        feature = row.get("feature", "<unnamed>")
        status = row.get("status", "required")
        if status != "required":
            print(f"  SKIP  {feature} ({status})")
            continue
        if not _platform_matches(row):
            print(f"  SKIP  {feature} (platform {row.get('platforms')})")
            continue
        probe = row.get("importProbe", "")
        if not probe:
            failures.append(f"{feature}: empty importProbe")
            continue
        proc = subprocess.run(  # the declared probe, fixed text
            [sys.executable, "-c", probe],
            cwd=str(TOOLKIT),
            capture_output=True,
            text=True,
            timeout=600,
            check=False,
        )
        if proc.returncode != 0:
            tail = (proc.stderr or "").strip().splitlines()[-1][:120] if (proc.stderr or "").strip() else ""
            print(f"  FAIL  {feature}: probe exited {proc.returncode} {tail}")
            failures.append(f"{feature}: import probe failed")
            continue
        print(f"  OK    {feature}")
        # the declared assets resolve through the installed packages
        import importlib.resources

        for asset in row.get("assets", []):
            package = asset.get("package", "")
            rel = asset.get("path", "")
            try:
                base = importlib.resources.files(package)
                resolved = base / rel
                if not resolved.exists():
                    raise FileNotFoundError(str(resolved))
                print(f"  OK      asset {package}/{rel}")
            except Exception as exc:  # noqa: BLE001 — the miss is the answer
                print(f"  FAIL    asset {package}/{rel} ({type(exc).__name__})")
                failures.append(f"{feature}: asset {package}/{rel} absent")
    total = len(matrix["features"])
    print(f"== source lane: {total - len(failures)}/{total} required features green ==")
    if failures:
        print("FAILURES:")
        for item in failures:
            print(f"  - {item}")
        return 1
    return 0


def probe_dist(onedir: Path) -> int:
    """The frozen lane: the real exe's ``--feature-probe`` mode (every
    import probe executed inside the frozen runtime) + the structural
    asset presence under the onedir ``_internal`` tree."""
    matrix = load_matrix()
    exe = onedir / "pharmaml-backend.exe"
    if not exe.is_file():
        print(f"FAIL: the frozen sidecar exe is missing ({exe})")
        return 2
    print(f"== frozen feature matrix -- dist lane ({onedir}) ==")
    proc = subprocess.run(  # the repo's own frozen exe
        [str(exe), "--feature-probe", str(MATRIX)],
        capture_output=True,
        text=True,
        timeout=1800,
        check=False,
    )
    stdout_lines = [ln for ln in (proc.stdout or "").splitlines() if ln]
    for ln in stdout_lines:
        print(f"  {ln}")
    if proc.returncode != 0:
        print(
            f"FAIL: the frozen feature probe exited {proc.returncode} "
            "(a declared feature does not import in the frozen runtime)"
        )
        if (proc.stderr or "").strip():
            for ln in (proc.stderr or "").strip().splitlines()[:20]:
                print(f"    stderr: {ln[:160]}")
        return 1
    # the structural asset lane: every declared asset present under
    # _internal (the PyInstaller 6 onedir layout)
    internal = onedir / "_internal"
    internal = internal if internal.is_dir() else onedir
    failures: list[str] = []
    checked = 0
    for row in matrix["features"]:
        if row.get("status", "required") != "required":
            continue
        if not _platform_matches(row):
            continue
        for asset in row.get("assets", []):
            package = asset.get("package", "")
            rel = asset.get("path", "")
            checked += 1
            candidate = internal / package / rel
            if candidate.exists():
                print(f"  OK    frozen asset {package}/{rel}")
            else:
                print(f"  FAIL  frozen asset {package}/{rel} absent at _internal")
                failures.append(f"{row.get('feature')}: {package}/{rel}")
    print(
        f"== dist lane: frozen probe exit {proc.returncode}; "
        f"{checked - len(failures)}/{checked} declared assets present =="
    )
    if failures:
        print("FAILURES:")
        for item in failures:
            print(f"  - {item}")
        return 1
    return 0


def main() -> int:
    args = sys.argv[1:]
    if args and args[0] == "--source":
        return probe_source()
    if len(args) == 2 and args[0] == "--dist":
        return probe_dist(Path(args[1]).resolve())
    print(
        "usage: frozen_feature_probe.py --source | --dist <path-to-onedir>",
        file=sys.stderr,
    )
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
