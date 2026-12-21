---
name: desktop-release-qa
description: "Use when validating or changing PharmaML Studio's Tauri desktop host, FastAPI sidecar lifecycle, Windows EXE/MSI/NSIS packaging, clean install/uninstall, app data paths, backend handshake/health, or release verification. Do not use for root Next.js deployment only."
license: MIT
compatibility: "PharmaML repository; Python 3.10+; uses repository tools and optional science dependencies"
metadata:
  source: pharma-ml-custom
  category: desktop
  version: "1.0.0"
  owner: pharma-ml-engineering
---

# Desktop Release QA

Respect the existing production architecture: Tauri 2 host plus a loopback
FastAPI sidecar built with PyInstaller and packaged for Windows.

## Surfaces

- Tauri host: `pharma-ml-toolkit/src-tauri/` (`tauri.conf.json`, capabilities,
  `backend_manager.rs`, `security.rs`).
- Sidecar build: `pharma-ml-toolkit/packaging/windows/pharmaml.spec`,
  `pharmaml_backend.spec`, `backend_entry.py`, `installer-requirements.txt`.
- Installer: `installer.iss`, `nsis/`, `build_windows.ps1`,
  `verify_sidecar.py`, `packaging_validation.py`.
- CI: `.github/workflows/windows-release.yml`, `release.yml`,
  `windows-install-smoke.yml`, `uninstaller-matrix.yml`.
- Runtime health: `/api/v1/health` (version, instance id, loopback), event
  WebSocket `/api/v1/events`, session token handshake `PHARMAML-READY`.

## Procedure

1. Confirm the target platform and toolchain available. If no Windows host,
   label Windows-only checks "not runtime tested" instead of assuming.
2. Check sidecar startup handshake: valid port > 0, pid > 0, token never
   logged; startup timeout and kill-on-close Job Object behavior.
3. Check FastAPI lifespan startup/shutdown, job revival/reconnect, WebSocket
   closure, and clean process termination with no orphan backend.
4. Verify app data paths (local app data/config/cache), file permissions, and
   uninstall removal/retention policy.
5. Validate packaging inputs: specs include required modules/data but exclude
   dev-only `skills/`; version carriers agree (`VERSION`, Cargo, package.json).
6. Run local checks that are available, for example packaging validation or
   focused tests:
   `python3 -m pytest pharma-ml-toolkit/tests/test_windows_packaging_contracts.py -q`
   when present, or inspect `packaging/windows/packaging_validation.py`.
7. For a release, verify installer, clean install, launch, health check, core
   workflow smoke, close, uninstall, and no leftover process/files.

## Required Output

- Release checklist with each item passed/failed/not-run and evidence.
- Packaging and handshake verification notes.
- Risks or gaps that block a clean Windows install.

## Verification

- Every Windows claim cites a workflow run ID, local Windows command output, or
  is explicitly marked not runtime tested.
- Do not claim a release is ready from static inspection alone.
