"""The PharmaML Studio backend-sidecar entry (part11/part11_2 §5).

This is the entry the Windows PyInstaller spec freezes for the Tauri
2 sidecar: the FastAPI backend alone — NOT the retired-era PySide6
GUI (``studio.py`` stays the legacy entry until the part11 §23 parity
gate retires it; the production installer must not bundle the Qt
stack with the backend sidecar).

Frozen behavior (mirrors ``python -m pharmaml.api``):

* binds loopback only, on a port-0 socket the server itself owns;
* prints the single machine-readable ``PHARMAML-READY {port, token,
  pid, version}`` line on stdout — the Tauri host's ``backend_manager``
  parses exactly this line and forwards the endpoint to the WebView
  through the protected IPC bridge;
* diagnostics go to stderr only (stdout stays machine-clean);
* SIGTERM/CTRL_CLOSE_EVENT runs the graceful shutdown (the shutdown
  envelope reaches connected WebSocket clients before the sockets
  close — pinned by ``TestGracefulShutdownPush``).

``multiprocessing.freeze_support()`` runs first: the docking pool is
spawn-context and the JobManager's process workers must not re-enter
the server startup on Windows spawn (part9 §13's rule, preserved).

part33 Phase 1.5 — the ``--feature-probe <matrix.json>`` argv mode:
the frozen feature-matrix probe (packaging/windows/
frozen_feature_probe.py --dist) launches THIS exe with that argv so
every declared feature's import probe executes inside the FROZEN
runtime (the source-green/frozen-422 MD-01 class can never ride the
release again).  The mode prints ``PROBE-OK/PROBE-FAIL`` lines and
exits 0/1 without starting the server.
"""

from __future__ import annotations

import multiprocessing
import sys



def _run_module_inventory_probe(inventory_path: str) -> int:
    """Import every backend module and resolve every package asset in the frozen runtime."""
    import importlib
    import importlib.resources
    import json
    from pathlib import PurePosixPath

    try:
        inventory = json.loads(open(inventory_path, encoding="utf-8").read())
        modules = inventory["modules"]
        assets = inventory.get("assets", [])
    except Exception as exc:  # noqa: BLE001 — malformed evidence is a hard failure
        print(f"MODULE-INVENTORY-FAIL invalid inventory: {type(exc).__name__}: {exc}")
        return 1

    failures = 0
    for name in modules:
        try:
            imported = importlib.import_module(name)
            if imported is None:
                raise ImportError(f"{name} resolved to None")
            print(f"MODULE-INVENTORY-OK {name}")
        except Exception as exc:  # noqa: BLE001 — a missing frozen module is the verdict
            print(f"MODULE-INVENTORY-FAIL {name}: {type(exc).__name__}: {exc}")
            failures += 1

    for asset in assets:
        package = asset.get("package", "")
        relative = asset.get("path", "")
        try:
            resource = importlib.resources.files(package).joinpath(
                *PurePosixPath(relative).parts
            )
            if not resource.is_file():
                raise FileNotFoundError(relative)
            print(f"PACKAGE-ASSET-OK {package}/{relative}")
        except Exception as exc:  # noqa: BLE001 — missing bundled data is the verdict
            print(
                f"PACKAGE-ASSET-FAIL {package}/{relative}: "
                f"{type(exc).__name__}: {exc}"
            )
            failures += 1

    print(
        f"MODULE-INVENTORY-SUMMARY modules={len(modules)} "
        f"assets={len(assets)} failures={failures}"
    )
    return 1 if failures else 0


def _run_feature_probe(matrix_path: str) -> int:
    """Execute the feature matrix's declared probes inside THIS frozen
    runtime (stdout stays machine-clean: one verdict line per feature)."""
    import importlib.resources
    import json
    from pathlib import Path

    try:
        matrix = json.loads(Path(matrix_path).read_text(encoding="utf-8"))
    except Exception as exc:  # noqa: BLE001 — the miss is the answer
        print(f"PROBE-FAIL matrix {type(exc).__name__}: {exc}")
        return 1
    failures = 0
    for row in matrix.get("features", []):
        feature = row.get("feature", "<unnamed>")
        status = row.get("status", "required")
        if status != "required":
            print(f"PROBE-SKIP {feature} ({status})")
            continue
        probe = row.get("importProbe", "")
        try:
            if not probe:
                raise ValueError("the importProbe statement is empty")
            exec(compile(probe, f"<feature-probe:{feature}>", "exec"), {})  # noqa: S102
            print(f"PROBE-OK {feature}")
        except Exception as exc:  # noqa: BLE001 — the failure IS the answer
            print(f"PROBE-FAIL {feature} {type(exc).__name__}: {exc}")
            failures += 1
            continue
        for asset in row.get("assets", []):
            package = asset.get("package", "")
            rel = asset.get("path", "")
            try:
                base = importlib.resources.files(package)
                resolved = base / rel
                if not resolved.exists():
                    raise FileNotFoundError(str(resolved))
            except Exception as exc:  # noqa: BLE001
                print(
                    f"PROBE-FAIL {feature} asset {package}/{rel} "
                    f"{type(exc).__name__}"
                )
                failures += 1
    return 1 if failures else 0


if __name__ == "__main__":
    multiprocessing.freeze_support()
    if len(sys.argv) == 3 and sys.argv[1] == "--feature-probe":
        sys.exit(_run_feature_probe(sys.argv[2]))
    if len(sys.argv) == 3 and sys.argv[1] == "--module-inventory-probe":
        sys.exit(_run_module_inventory_probe(sys.argv[2]))
    from pharmaml.api.server import main

    main()
